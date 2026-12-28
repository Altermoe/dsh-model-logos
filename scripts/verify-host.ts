/**
 * Offline GUI smoke for a built @deepseek-ai/dsh package. DSH owns a disposable
 * home, workspace and web profile. Never connect to the user's running GUI.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium, type Browser, type Locator } from 'playwright-core';
import { selectHosts, type DomHost } from './dom-fixtures.ts';

const ROOT = resolve(import.meta.dirname, '..');
const patch = `- id: ui-settings-general
  config:
    welcomeNoticeVersion: 2026-09-28.1
- id: ui-settings-models
  config:
    credentialOnboarding: false
- id: llm-pi-ai
  config:
    providers:
      local-test:
        displayName: Fixture Lab
        api: openai-completions
        baseURL: http://127.0.0.1:1/v1
        models:
          - id: claude-sonnet-4.5
            name: Claude Sonnet
          - id: gemini-2.5-pro
            name: Gemini test
- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    provider: local-test
    model: gemini-2.5-pro
`;

function isolatedEnvironment(home: string) {
  return {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    HOME: home,
    USERPROFILE: home,
    DSH_HOME: home,
    TMPDIR: home,
    TMP: home,
    TEMP: home,
    LANG: 'C.UTF-8',
    DSH_TELEMETRY_DISABLED: '1',
    DO_NOT_TRACK: '1',
  };
}

function startHost(cli: string, home: string) {
  const profile = join(home, 'profiles', 'web');
  const workspace = join(home, 'workspace');
  mkdirSync(workspace);
  mkdirSync(join(profile, 'node_modules'), { recursive: true });
  const manifest = {
    name: 'dsh-profile-web',
    private: true,
    dependencies: { 'dsh-model-logos': 'link:' + ROOT },
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-model-logos'] } },
  };
  writeFileSync(join(profile, 'package.json'), JSON.stringify(manifest));
  writeFileSync(join(profile, 'cordis.patch.yml'), patch);
  symlinkSync(ROOT, join(profile, 'node_modules', 'dsh-model-logos'), 'junction');

  const child = spawn(process.execPath, [cli, '--profile', 'web', '--no-open', '--host', '127.0.0.1', '--port', '0'], {
    cwd: workspace,
    env: isolatedEnvironment(home),
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });
  const exited = new Promise<void>((done) => child.once('close', () => done()));
  // The startup URL is a login credential. Keep it out of logs and error messages.
  const ready = new Promise<string>((fulfill, reject) => {
    const lines = createInterface({ input: child.stdout });
    const timeout = setTimeout(() => reject(new Error('Timed out starting DSH')), 45000);
    child.once('error', reject);
    child.once('close', (code) => {
      clearTimeout(timeout);
      reject(new Error('DSH exited before startup (' + code + ')'));
    });
    lines.on('line', (line) => {
      const url = line.match(/dsh web:\s+(http:\/\/127\.0\.0\.1:\d+\/\S+)/)?.[1];
      if (!url) return;
      clearTimeout(timeout);
      fulfill(url);
    });
  });
  return {
    ready,
    async stop() {
      child.kill();
      const force = setTimeout(() => child.kill('SIGKILL'), 5000);
      await exited;
      clearTimeout(force);
    },
  };
}

function visible(locator: Locator): Promise<void> {
  return locator.waitFor({ state: 'visible' });
}

async function svg(locator: Locator): Promise<string> {
  await visible(locator);
  return locator.evaluate((node) => node.outerHTML);
}

async function checkMark(locator: Locator, expected: string): Promise<void> {
  assert((await svg(locator)) === expected, 'Unexpected model artwork in ' + locator.toString());
}

async function probe(browser: Browser, url: string, host: DomHost): Promise<void> {
  const origin = new URL(url).origin;
  const viewport = { width: 1440, height: 950 };
  const context = await browser.newContext({
    locale: 'en-US',
    viewport,
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  let errors = 0;
  page.on('pageerror', () => errors++);
  const client = readFileSync(join(ROOT, 'client.js'));
  assert(client.length > 0, 'Build client.js before running the smoke test');
  const loaded = page
    .waitForResponse(
      (response) =>
        response.ok() && response.url().includes('/plugins/') && response.url().includes('dsh-model-logos/client.js'),
    )
    .then(async (response) => (await response.body()).includes(client))
    .catch(() => false);
  await page.goto(url);
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await visible(button('Account menu'));
  assert(await loaded, 'The GUI must load this checkout’s client.js');

  const composer = button(/^Select model/);
  await visible(composer.or(page.getByText(/Unable to create default workspace/)).first());
  if (!(await composer.isVisible())) {
    await button('Choose workspace').click();
    await button('workspace').click();
    await button('Open').click();
  }
  await composer.click();
  const claude = page.getByRole('menuitemradio', { name: 'Claude Sonnet' });
  const gemini = page.getByRole('menuitemradio', { name: 'Gemini test' });
  const submenu = page.getByRole('menuitem', { name: /^Model / });
  await visible(submenu.or(claude).first());
  if (await submenu.isVisible()) await submenu.click();
  const claudeMark = await svg(claude.locator('.dshml-mark[title=Claude] > svg'));
  const geminiMark = await svg(gemini.locator('.dshml-mark[title=Gemini] > svg'));
  assert(claudeMark !== geminiMark, 'Expected distinct model artwork');
  const changeToGemini = (await claude.getAttribute('aria-checked')) === 'true';
  await (changeToGemini ? gemini : claude).click();
  const mark = composer.locator(
    '.dshml-trigger > .dshml-mark[title=' + (changeToGemini ? 'Gemini' : 'Claude') + '] > svg',
  );
  const expected = changeToGemini ? geminiMark : claudeMark;
  await checkMark(mark, expected);

  // Let InputBar measure the row and switch its own compact variables.
  const label = composer.locator('.dshml-text');
  await visible(label);
  await page.setViewportSize({ ...viewport, width: 280 });
  await checkMark(page.locator('[data-model-compact]').locator(mark), expected);
  assert.equal((await mark.boundingBox())?.width, 16);
  assert(await label.isHidden());
  await page.setViewportSize(viewport);
  await visible(label);
  assert.equal((await mark.boundingBox())?.width, 20);

  await button('Account menu').click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  await button('Models').click();
  await visible(page.locator('button[data-dshml-vendor=deepseek-official] > svg'));
  await visible(page.locator('button[data-dshml-seat-provider=local-test].dshml-vendor-empty'));
  await button(/^Edit Fixture Lab/).click();
  const models = page.locator('[data-dshml-model-row="1"]');
  const icon = 'button[data-dshml-kind=model] .dshml-model-mark:not(.dshml-model-placeholder) > svg';
  await checkMark(models.filter({ hasText: 'Claude Sonnet' }).locator(icon), claudeMark);
  await checkMark(models.filter({ hasText: 'Gemini test' }).locator(icon), geminiMark);
  assert.equal(await models.count(), 2);
  await button('Cancel').click();

  await button('Add model provider').click();
  const combo = page.locator('[data-dshml-combo="1"] [role=combobox]');
  await visible(combo.locator('.dshml-combo-mark > svg'));
  await combo.click();
  const option = page.getByRole('option', { name: 'openai', exact: true });
  await visible(option.locator('.dshml-combo-mark > svg'));
  await option.click();
  await visible(combo.filter({ hasText: 'openai' }).locator('.dshml-combo-mark > svg'));
  assert.equal(await page.locator('select[data-dshml-hidden="1"]').inputValue(), 'openai');
  await button('Cancel').click();

  const auxiliary = button('Default auxiliary model');
  if (host.template === 'shared') {
    await auxiliary.click();
    const choice = page.getByRole('menuitem', { name: /^Claude Sonnet/ });
    const automatic = page.getByRole('menuitem', { name: /^Automatic/ });
    await checkMark(choice.locator('.dshml-aux-mark > svg'), claudeMark);
    await checkMark(page.getByRole('menuitem', { name: /^Gemini test/ }).locator('.dshml-aux-mark > svg'), geminiMark);
    assert.equal(await automatic.locator('.dshml-aux-mark').count(), 0);
    await choice.click();
    await checkMark(auxiliary.filter({ hasText: 'Claude Sonnet' }).locator('.dshml-aux-mark > svg'), claudeMark);
    await auxiliary.click();
    await automatic.click();
    await visible(auxiliary.filter({ hasText: 'Automatic' }));
    await auxiliary.locator('.dshml-aux-mark').waitFor({ state: 'detached' });

    // The same selector also lives outside Settings on a built-in task page.
    await page.keyboard.press('Escape');
    await button('Plugins').click();
    await button('Session titles').click();
    const task = page.locator('[data-plugin-models]').getByRole('button', { name: 'Session titles', exact: true });
    await task.click();
    await checkMark(choice.locator('.dshml-aux-mark > svg'), claudeMark);
    await choice.click();
    await checkMark(task.filter({ hasText: 'Claude Sonnet' }).locator('.dshml-aux-mark > svg'), claudeMark);
  } else {
    assert.equal(await auxiliary.count(), 0);
    assert.equal(await page.locator('.dshml-aux-mark').count(), 0);
  }
  assert.equal(errors, 0, 'uncaught page errors');
}

async function main(): Promise<void> {
  const target = process.argv[2];
  assert(target && process.argv.length === 3, 'Usage: pnpm run verify:host <path to built @deepseek-ai/dsh>');
  const folder = resolve(target);
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { name: string; version: string };
  assert.equal(pkg.name, '@deepseek-ai/dsh');
  const [host] = selectHosts(pkg.version, false);
  assert(host);
  console.log('DSH ' + host.version + ' real GUI smoke');
  const home = mkdtempSync(join(tmpdir(), 'dshml-host-'));
  try {
    const server = startHost(join(folder, 'lib', 'bin.js'), home);
    try {
      const url = await server.ready;
      const browser = await chromium.launch({
        ...(process.env.EDGE ? { executablePath: process.env.EDGE } : { channel: 'msedge' }),
        env: isolatedEnvironment(home),
      });
      try {
        await probe(browser, url, host);
      } finally {
        await browser.close();
      }
    } finally {
      await server.stop();
    }
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
  const extra = host.template === 'shared' ? 'auxiliary menus and plugin task' : 'no auxiliary controls';
  console.log('PASS client.js, composer, providers, model rows, native select sync, ' + extra);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.replace(/https?:\/\/\S+/g, '[redacted URL]'));
  process.exitCode = 1;
});
