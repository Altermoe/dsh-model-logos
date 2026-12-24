/**
 * Render the logo set into a static HTML page and capture it with headless Edge.
 *
 * This is a design-iteration aid, not part of the shipped plugin: it imports the
 * artwork modules directly and screenshots them at shipped sizes (20px in the
 * composer label, 22px on Settings surfaces, 36px in the picker preview) plus larger
 * reference sizes, on light and dark surfaces, next to a mock of the composer
 * trigger and model menu (`--only-set vendors` swaps those for a mock of the
 * Settings → Models provider rows, where vendor marks actually appear).
 *
 * Usage:
 *   pnpm run preview                                                # full sheet and compact README sample
 *   pnpm exec tsx scripts/preview-logos.ts --out docs/preview.png   # also copy the png to docs/
 *   pnpm exec tsx scripts/preview-logos.ts --only openai            # one logo, large -> .preview/openai.png
 *   pnpm exec tsx scripts/preview-logos.ts --only-set vendors       # vendor marks -> .preview/logos-vendors.png
 *   pnpm exec tsx scripts/preview-logos.ts --only-set composer      # composer + model menu -> .preview/composer.png
 *   pnpm run preview --only-set showcase                            # market gallery cover -> .preview/showcase.png
 *   pnpm run preview --only-set appearance                          # transparent/tile × brand/grayscale on both themes
 *   pnpm exec tsx scripts/preview-logos.ts --no-shot                # only write the html
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DSHML_APPEARANCE_DEFAULTS, dshmlStyledBrandSvg } from '../src/appearance';
import { letterTile } from '../src/artwork';
import { DSHML_BRAND_ARTWORK_CSS } from '../src/brand-artwork';
import { LOGOS, groupLogoEntries } from '../src/logos';
import { LOGO_RANKS } from '../src/logos/ranking';
import { LOGO_KEYS } from '../src/match';
import { DSHML_NAV_ICON_SVG } from '../src/nav-icon';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PREVIEW = join(ROOT, '.preview');
mkdirSync(PREVIEW, { recursive: true });

const args = process.argv.slice(2);
const valueAfter = (flag: string): string | null => {
  const at = args.indexOf(flag);
  if (at < 0) return null;
  const value = args[at + 1];
  return value === undefined ? null : value;
};
const only = valueAfter('--only');
const rawOnlySet = valueAfter('--only-set');
const outFile = valueAfter('--out');
const noShot = args.includes('--no-shot');
const numeric = (flag: string): number | null => {
  const at = args.indexOf(flag);
  const value = at >= 0 ? Number(args[at + 1]) : NaN;
  return Number.isFinite(value) && value > 0 ? value : null;
};
const scale = numeric('--scale') ?? (only || rawOnlySet === 'showcase' ? 2 : 1);
const forcedWidth = numeric('--width');
const forcedHeight = numeric('--height');

const GROUPS = groupLogoEntries(LOGOS, LOGO_RANKS);
const GROUP_KEYS: Readonly<Record<'vendor' | 'model', readonly string[]>> = {
  vendor: GROUPS.vendor.map((entry) => entry.key),
  model: GROUPS.model.map((entry) => entry.key),
};
type OnlySet = 'vendor' | 'model' | 'composer' | 'showcase' | 'appearance';
const isOnlySet = (value: string): value is OnlySet =>
  value === 'vendor' || value === 'model' || value === 'composer' || value === 'showcase' || value === 'appearance';
// Keep the historical `vendors` spelling used by the docs.
const normalizedOnlySet = rawOnlySet === 'vendors' ? 'vendor' : rawOnlySet;
if (normalizedOnlySet !== null && !isOnlySet(normalizedOnlySet)) {
  console.error(`error: unknown --only-set "${rawOnlySet}" (expected: vendor, model, composer, showcase, appearance)`);
  process.exit(1);
}
const onlySet: OnlySet | null = normalizedOnlySet !== null && isOnlySet(normalizedOnlySet) ? normalizedOnlySet : null;

const allKeys = Object.keys(LOGOS).sort();
const keys = onlySet === null ? allKeys : onlySet === 'model' || onlySet === 'vendor' ? GROUP_KEYS[onlySet] : [];
const missing = LOGO_KEYS.filter((key) => !(key in LOGOS));
const unused = allKeys.filter((key) => !LOGO_KEYS.includes(key));

if (missing.length > 0) console.warn('warning: matcher keys without artwork: ' + missing.join(', '));
if (unused.length > 0) console.warn('warning: artwork keys the matcher never returns: ' + unused.join(', '));

const SAMPLES: ReadonlyArray<readonly [string, string]> = [
  ['deepseek', 'DeepSeek-V4.1-Flash'],
  ['gpt', 'GPT-5.2'],
  ['claude', 'Claude Sonnet 4.5'],
  ['gemini', 'Gemini 3 Pro'],
  ['qwen', 'Qwen3-Max'],
  ['glm', 'GLM-5.3-Flash'],
  ['kimi', 'Kimi K2 Thinking'],
  ['llama', 'Llama 4 Maverick'],
  ['mistral', 'Mistral Large 3'],
  ['grok', 'Grok 4.1'],
  ['doubao', 'Doubao-Seed-1.8'],
  ['ernie', 'ERNIE 5.0'],
  ['hunyuan', 'Hunyuan-T1'],
  ['minimax', 'MiniMax-M2'],
  ['stepfun', 'Step-3'],
  ['yi', 'Yi-Large'],
  ['command', 'Command R+'],
  ['perplexity', 'Sonar Pro'],
  ['nemotron', 'Nemotron-4'],
  ['phi', 'Phi-4'],
  ['nova', 'Nova Pro'],
  ['huggingface', 'HF Inference'],
  ['ollama', 'Ollama'],
  ['groq', 'Groq'],
  ['openrouter', 'OpenRouter'],
];

/** Official channel rows, as they are titled in the provider directory. */
const PROVIDERS: ReadonlyArray<readonly [string, string]> = [
  ['xiaomi', 'Xiaomi MiMo'],
  ['opencode', 'OpenCode Zen'],
  ['cerebras', 'Cerebras'],
  ['cloudflare', 'Cloudflare AI Gateway'],
  ['together', 'Together AI'],
  ['fireworks', 'Fireworks'],
  ['github', 'GitHub Copilot'],
  ['vercel', 'Vercel AI Gateway'],
  ['baseten', 'Baseten'],
  ['azure', 'Microsoft Azure'],
  ['antgroup', 'Ant Ling'],
  ['radius', 'Radius'],
  ['typesafe', 'TypeSafe'],
];

/** Names that exercise the deterministic letter-tile fallback (Latin + CJK). */
const LETTER_SAMPLES = ['Qwen3-Max', '通义千问', 'Claude Sonnet 4.5', 'llama-3.1-70b', 'kiro', 'OpenCode Zen', ''];

const escape = (value: unknown): string =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const mark = (key: string, size: number): string => {
  const entry = LOGOS[key];
  if (!entry) return `<span class="missing">?</span>`;
  return `<span class="mark" style="width:${size}px;height:${size}px">${entry.svg}</span>`;
};

const composerTriggers = (compact: boolean): string =>
  SAMPLES.slice(0, 6)
    .map(
      ([key, name]) => `
      <span class="trigger" title="${escape(name)}">
        ${mark(key, compact ? 16 : 20)}
        ${compact ? '' : `<span class="trigger-label">${escape(name)}</span>`}
        <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </span>`,
    )
    .join('');

const composerMock = (theme: 'light' | 'dark'): string => `
<section class="mock mock-${theme}">
  <h3>${theme === 'light' ? 'Light surface' : 'Dark surface'} — composer trigger (13px text, 20px mark)</h3>
  <div class="trigger-row">${composerTriggers(false)}</div>
  <h3>Compact composer trigger (16px mark)</h3>
  <div class="trigger-row">${composerTriggers(true)}</div>
  <h3>Model menu rows (13px text, 20px mark)</h3>
  <div class="menu">
    ${SAMPLES.slice(2, 12)
      .map(
        ([key, name], index) => `
      <div class="option">
        <span class="option-copy">${mark(key, 20)}<span class="option-name">${escape(name)}</span></span>
        <span class="check">${index === 1 ? '✓' : ''}</span>
      </div>`,
      )
      .join('')}
  </div>
</section>`;

const providerMock = (theme: 'light' | 'dark'): string => `
<section class="mock mock-${theme}">
  <h3>${theme === 'light' ? 'Light surface' : 'Dark surface'} — Settings → Models provider rows (14px text, 22px vendor mark)</h3>
  <div class="providers">
    ${PROVIDERS.map(
      ([key, name]) => `
    <div class="provider-row">
      ${mark(key, 22)}
      <span class="provider-name">${escape(name)}</span>
    </div>`,
    ).join('')}
  </div>
</section>`;

/** Shipped-style 16 px nav glyphs, so the plugin glyph can be judged beside them. */
const SHIPPED_NAV_GLYPHS: ReadonlyArray<readonly [string, string]> = [
  ['General', '<path d="M3 4h10M3 8h10M3 12h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'],
  [
    'Models',
    '<rect x="2.5" y="2.5" width="11" height="11" rx="3" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 8h5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  ],
];

const navMock = (theme: 'light' | 'dark'): string => `
<section class="mock mock-${theme}">
  <h3>${theme === 'light' ? 'Light surface' : 'Dark surface'} — Settings navigation rows (16px glyph, currentColor)</h3>
  <div class="nav-list">
    ${SHIPPED_NAV_GLYPHS.map(
      ([label, paths]) => `
    <div class="nav-cell">
      <svg class="nav-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">${paths}</svg>
      <span class="nav-label">${escape(label)}</span>
    </div>`,
    ).join('')}
    <div class="nav-cell nav-cell-active">
      ${DSHML_NAV_ICON_SVG.replace('<svg ', '<svg class="nav-icon" ')}
      <span class="nav-label">Model icons</span>
    </div>
  </div>
</section>`;

const letterMock = (): string => {
  const rows = LETTER_SAMPLES.map((name) => {
    const entry = letterTile(name);
    const svg = entry.svg;
    return `
    <div class="letter-row">
      <span class="mark" style="width:36px;height:36px">${svg}</span>
      <span class="mark" style="width:22px;height:22px">${svg}</span>
      <span class="mark" style="width:20px;height:20px">${svg}</span>
      <span class="letter-label">${escape(name || '(empty)')} → “${escape(entry.title)}”</span>
    </div>`;
  }).join('');
  return `
<section class="mock mock-light">
  <h3>Deterministic letter-tile fallback (src/artwork.ts) — 36px + 22px + 20px</h3>
  <div class="letters">${rows}</div>
</section>`;
};

const artworkCard = (key: string): string => {
  const entry = LOGOS[key];
  const rank = LOGO_RANKS[key];
  const meta = entry === undefined ? 'MISSING' : `${entry.group} #${rank ?? '?'}`;
  return `
  <figure class="card">
    <div class="sizes">
      <span class="on-light">${mark(key, 96)}</span>
      <span class="on-dark">${mark(key, 96)}</span>
    </div>
    <div class="small">
      ${[36, 22, 20].map((size) => `<span class="on-light">${mark(key, size)}</span>`).join('')}
      ${[36, 22, 20].map((size) => `<span class="on-dark">${mark(key, size)}</span>`).join('')}
    </div>
    <figcaption><b>${escape(key)}</b><span>${escape(entry ? entry.title : 'MISSING')}</span><span>${escape(meta)}</span></figcaption>
  </figure>`;
};

const mockBlock = (): string =>
  onlySet === 'vendor'
    ? providerMock('light') + providerMock('dark') + letterMock()
    : onlySet === 'composer'
      ? composerMock('light') + composerMock('dark')
      : composerMock('light') + composerMock('dark') + navMock('light') + navMock('dark');

const sheetTitle =
  onlySet === 'composer'
    ? 'Composer and model menu — shipped sizes'
    : onlySet !== null
      ? `${onlySet} artwork — ${keys.length} marks`
      : `Artwork sheet — ${keys.length} marks`;

const body = only
  ? `
${mockBlock()}
<section class="sheet"><h2>${escape(only)}</h2>${artworkCard(only)}</section>`
  : onlySet === 'composer'
    ? mockBlock()
    : `
${mockBlock()}
<section class="sheet"><h2>${sheetTitle}</h2><div class="grid">${keys.map(artworkCard).join('')}</div></section>`;

const sheetHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>dsh-model-logos preview</title>
<style>
  ${DSHML_BRAND_ARTWORK_CSS}
  :root { color-scheme: light dark; font-family: "Segoe UI", system-ui, sans-serif; }
  body { margin: 0; padding: 24px; background: #f3f4f7; color: #1b1f27; }
  h2 { font-size: 15px; margin: 26px 0 10px; font-weight: 600; }
  h3 { font-size: 12px; font-weight: 600; margin: 14px 0 8px; color: #5b6270; }
  .mock { border-radius: 14px; padding: 14px 16px 18px; margin-bottom: 16px; }
  .mock-light { background: #fff; border: 1px solid #e3e5ea; color: #1b1f27; }
  .mock-dark { background: #1b1f27; border: 1px solid #2c313c; color: #e8ebf2; }
  .mock-dark h3 { color: #a2a9b6; }
  .trigger-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .trigger { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 6px 0 8px;
    border-radius: 6px; font-size: 13px; line-height: 20px; }
  .mock-light .trigger { background: #f6f7f9; color: #3d4450; }
  .mock-dark .trigger { background: #262b35; color: #c9cfda; }
  .trigger-label { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chevron { width: 16px; height: 16px; opacity: .55; }
  .menu { max-width: 330px; display: flex; flex-direction: column; gap: 2px;
    border-radius: 10px; padding: 4px; }
  .mock-light .menu { background: #fff; border: 1px solid #e3e5ea; box-shadow: 0 8px 24px rgba(20,24,32,.10); }
  .mock-dark .menu { background: #222731; border: 1px solid #2f3542; box-shadow: 0 8px 24px rgba(0,0,0,.35); }
  .option { display: flex; align-items: center; gap: 6px; min-height: 34px; padding: 5px 7px; border-radius: 8px; }
  .option-copy { display: inline-flex; align-items: center; gap: 6px; flex: 1; min-width: 0; }
  .option-name { font-size: 13px; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .check { flex: 0 0 14px; opacity: .8; font-size: 12px; }
  .providers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 24px; }
  .provider-row { display: flex; align-items: center; gap: 8px; min-height: 30px; }
  .provider-name { font-size: 14px; line-height: 22px; }
  .letters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 24px; }
  .nav-list { display: flex; flex-direction: column; gap: 4px; width: 210px; }
  .nav-cell { display: flex; align-items: center; gap: 8px; height: 40px; padding: 9px 16px 9px 12px;
    border-radius: 8px; font-size: 14px; line-height: 22px; }
  .mock-light .nav-cell { color: #1b1f27; }
  .mock-dark .nav-cell { color: #e8ebf2; }
  .mock-light .nav-cell-active { background: #eef0f4; }
  .mock-dark .nav-cell-active { background: #2a2f3a; }
  .nav-icon { flex: none; width: 16px; height: 16px; display: block; }
  .nav-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }  .letter-row { display: flex; align-items: center; gap: 8px; }
  .letter-label { font-size: 12px; color: #5b6270; }
  .mark { display: inline-block; line-height: 0; flex: none; }
  .mark > svg { display: block; width: 100%; height: 100%; }
  .sheet { margin-top: 8px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .card { margin: 0; border-radius: 12px; background: #fff; border: 1px solid #e3e5ea; padding: 12px; }
  .sizes { display: flex; align-items: center; gap: 10px; }
  .sizes .on-light, .sizes .on-dark { display: inline-flex; align-items: center; justify-content: center;
    width: 112px; height: 112px; border-radius: 10px; }
  .on-light { background: #fff; }
  .on-dark { background: #1b1f27; }
  .sizes .on-light { border: 1px solid #eceef2; }
  .small { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
  .small .on-light, .small .on-dark { display: inline-flex; align-items: center; justify-content: center;
    width: 40px; height: 40px; border-radius: 8px; }
  figcaption { display: flex; align-items: baseline; gap: 8px; margin-top: 10px; font-size: 12px; }
  figcaption b { font-size: 12px; }
  figcaption span { color: #7a8290; }
  .missing { color: #d64545; font-weight: 700; }
</style></head>
<body>${body}
<p style="font-size:11px;color:#8b93a1;margin-top:24px">Default sizes are 16px in the compact composer, 20px in the expanded composer, 22px in Settings and 36px in the icon picker.</p>
</body></html>`;

function renderShowcase(): string {
  const template = readFileSync(join(ROOT, 'examples', 'market-showcase.html'), 'utf8');
  return template.replace(/{{logo:([^{}]*)}}/g, (_token, key: string) => {
    const svg = LOGOS[key]?.svg;
    if (!svg) throw new Error(`Unknown logo in the market showcase: ${key}`);
    return svg;
  });
}

const appearanceLabels = (modes: readonly { label: string }[]): string =>
  modes.map(({ label }) => `<div>${label}</div>`).join('');

function renderAppearance(): string {
  const examples = ['deepseek', 'qwen', 'openai', 'google'].map((key) => {
    const logo = LOGOS[key];
    if (!logo) throw new Error(`Unknown README sample: ${key}`);
    return { key, logo };
  });
  const colorModes = [
    { plate: 'tile', color: 'brand', sizing: 'original', label: 'Tile · Brand colors' },
    { plate: 'none', color: 'brand', sizing: 'original', label: 'Transparent · Brand colors' },
    { plate: 'tile', color: 'mono', sizing: 'original', label: 'Tile · Grayscale' },
    { plate: 'none', color: 'mono', sizing: 'original', label: 'Transparent · Grayscale' },
  ] as const;
  const sizingModes = [
    { plate: 'none', color: 'brand', sizing: 'original', label: 'Original proportions' },
    { plate: 'none', color: 'brand', sizing: 'optical', label: 'Optimize per icon' },
  ] as const;
  const headings = examples.map(({ logo }) => `<span>${escape(logo.title)}</span>`).join('');
  const rows = (modes: typeof colorModes | typeof sizingModes): string =>
    modes
      .map(({ plate, color, sizing }) => {
        const appearance = { ...DSHML_APPEARANCE_DEFAULTS, plate, color, sizing, icons: {} };
        const icons = examples.map(({ key, logo }) => dshmlStyledBrandSvg(appearance, key, logo.svg));
        return `<div class="row">${icons.join('')}</div>`;
      })
      .join('');
  const panel = (theme: 'Light' | 'Dark'): string => `
    <section class="${theme.toLowerCase()}">
      <h2>${theme}</h2>
      <header>${headings}</header>
      ${rows(colorModes)}
      <div class="divider"></div>
      ${rows(sizingModes)}
    </section>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Built-in icon appearance</title>
<style>
  ${DSHML_BRAND_ARTWORK_CSS}
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.3 "Segoe UI", system-ui, sans-serif; }
  main { display: grid; grid-template-columns: 190px 1fr 1fr; height: 100vh; }
  section { display: grid; grid-template-rows: 30px 26px repeat(4, 1fr) 32px 28px 28px; padding: 14px 16px 12px; }
  .labels { background: #f3f4f6; color: #323843; }
  .light { color-scheme: light; --dsw-alias-bg-layer-1: #fff; --dsw-alias-label-primary: #20242c; }
  .dark { color-scheme: dark; --dsw-alias-bg-layer-1: #1b1e25; --dsw-alias-label-primary: #e9ebef; }
  .light, .dark { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); text-align: center; }
  h2 { font-size: 17px; font-weight: 600; margin: 0; }
  header, .row { display: grid; grid-template-columns: repeat(4, 1fr); align-items: center; justify-items: center; }
  header { font-size: 12px; }
  .labels div { align-self: center; font-size: 13px; }
  .divider { align-self: end; border-top: 1px solid #8885; height: 26px; padding-top: 6px; }
  .labels .divider { align-self: end; font-weight: 600; }
  .row > svg { display: block; width: 30px; height: 30px; }
  .divider ~ .row > svg { width: 20px; height: 20px; }
</style></head>
<body><main><section class="labels"><h2>Appearance</h2><div></div>
  ${appearanceLabels(colorModes)}
  <div class="divider">Optical sizing · 20px</div>
  ${appearanceLabels(sizingModes)}</section>${panel('Light')}${panel('Dark')}</main></body></html>`;
}

const appearanceSheet = { name: 'appearance', width: 760, height: 316, html: renderAppearance() };
const sheet = only
  ? { name: only, width: 720, height: 900, html: sheetHtml }
  : onlySet === 'appearance'
    ? appearanceSheet
    : onlySet === 'showcase'
      ? { name: 'showcase', width: 1200, height: 750, html: renderShowcase() }
      : onlySet === 'composer'
        ? { name: 'composer', width: 1000, height: 1500, html: sheetHtml }
        : {
            name: onlySet ? `logos-${onlySet}` : 'logos',
            width: 1280,
            height: 500 + Math.max(1, Math.ceil(keys.length / 4)) * 340,
            html: sheetHtml,
          };
async function writePreview(preview: typeof sheet, destination: string | null): Promise<void> {
  const htmlPath = join(PREVIEW, `${preview.name}.html`);
  writeFileSync(htmlPath, preview.html);
  console.log('wrote ' + htmlPath);

  if (noShot) return;
  const edgeCandidates = [
    process.env.EDGE,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter((candidate): candidate is string => typeof candidate === 'string' && candidate !== '');
  const edge = edgeCandidates.find((candidate) => existsSync(candidate));
  if (!edge) {
    console.error('error: Edge not found; set EDGE=<msedge.exe path>');
    process.exit(1);
  }
  const width = forcedWidth ?? preview.width;
  const height = forcedHeight ?? preview.height;
  const pngPath = join(PREVIEW, `${preview.name}.png`);
  const profileDir = join(PREVIEW, `edge-profile-${preview.name}-${process.pid}`);
  mkdirSync(profileDir, { recursive: true });
  const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
  try {
    rmSync(pngPath, { force: true });
  } catch {
    // A missing file is the expected starting point.
  }
  try {
    execFileSync(
      edge,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--no-first-run',
        '--no-default-browser-check',
        '--force-device-scale-factor=' + scale,
        `--user-data-dir=${profileDir}`,
        `--window-size=${width},${height}`,
        `--screenshot=${pngPath}`,
        fileUrl,
      ],
      { stdio: 'ignore', timeout: 120000 },
    );
  } catch (error) {
    console.error('error: headless Edge failed: ' + (error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
  // Edge may hand the URL to an already-running browser process and return
  // before the screenshot lands, so wait for the artifact instead of trusting exit.
  const deadline = Date.now() + 20000;
  while (!existsSync(pngPath) && Date.now() < deadline) {
    await new Promise<void>((resolveWait) => {
      setTimeout(resolveWait, 200);
    });
  }
  if (!existsSync(pngPath)) {
    console.error('error: no screenshot produced');
    process.exit(1);
  }
  console.log(`wrote ${pngPath} (${statSync(pngPath).size} bytes)`);
  if (destination) {
    const target = resolve(ROOT, destination);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(pngPath, target);
    console.log(`copied to ${target} (${statSync(target).size} bytes)`);
  }
}

await writePreview(sheet, outFile);
if (args.length === 0) await writePreview(appearanceSheet, 'docs/preview-appearance.png');
