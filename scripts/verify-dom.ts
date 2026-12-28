/**
 * Headless-Edge verification of the generated `client.js` against the faithful
 * Settings → Models DOM fixture.
 *
 * The fixture (`test/fixtures/settings-models.html`) reproduces the shipped page's
 * DOM: the Settings dialog shell from `@deepseek-ai/dsh-client-ui-settings-general`
 * wrapping the Models section from `@deepseek-ai/dsh-client-ui-settings-models`
 * (provider rows, an open provider editor with three model rows, the add-provider
 * catalog card with its native `<select>`).
 *
 * This script loads that fixture in headless Edge, adds React/ReactDOM 18 UMD,
 * a stub `window.__ModuleLoader__`, the real generated `client.js`, and a fake
 * plugin context (slots / locale / effect / on / inject / configForms / remote)
 * that records registrations, settings mutations, and disposers. It then drives
 * the same interactions a user would:
 *
 *   - vendor logo before the official provider row name (and none on the custom one)
 *   - model-logo buttons on both editable fields and collapsed model summaries
 *   - the custom combobox painted over the native provider `<select>`
 *   - auxiliary model triggers and their portaled menus in Settings and Plugins
 *   - clicking a model-row logo opens the picker modal
 *   - picking a brand writes the nested override through `configForms.mutate`
 *   - the custom-icon editor creates, applies, renames and deletes a local icon
 *     (type tabs, real cropper, settings write, row mark, fallback after delete)
 *   - the Settings navigation row of this plugin's section draws the plugin glyph
 *   - dispose removes the nav slot contribution and restores the native select
 *
 * Usage:
 *   pnpm run verify:dom                                         # all supported fixtures
 *   pnpm run verify:dom --dsh-version 0.3.0-rc.1                 # one host
 *   pnpm exec tsx scripts/verify-dom.ts --json .preview/dom.json # also save the raw result
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-settings.png
 *                                                                # decorated page screenshot
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-settings.png --open picker
 *                                                                # ... with the picker modal open
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-custom-icon-demo.png --open custom
 *                                                                # ... with the custom-icon editor open
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-custom-icon-demo.png --open custom \
 *     --custom-image docs/preview-custom-sample.webp \
 *     --custom-zoom 2.57 --custom-focus 0.5185,0.5              # ... with real artwork, framed
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-motion-studio-demo.png --open motion \
 *     --motion-gif docs/preview-motion-sample.gif                # ... sampling a committed GIF
 *   pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-motion-studio-demo.png --open motion \
 *     --motion-gif docs/preview-motion-sample.gif --motion-pause # ... parked on the in point
 *   pnpm exec tsx scripts/verify-dom.ts --harness <path>         # keep the generated page
 *
 * Requires Edge (`EDGE` env var may point at msedge.exe).
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDirectoryFixture, hostMarkup, readFixture, selectHosts, type DomHost } from './dom-fixtures.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = join(ROOT, 'client.js');
// A checkout hosted in WSL is driven by the Windows Edge binary (that is the
// browser this gate targets), and Windows cannot follow pnpm's symlinks over
// `\\wsl.localhost`. Point these two at copies of the UMD builds when the
// node_modules links are unreadable for the browser's host:
//   DSHML_REACT_UMD=<path to react.development.js>
//   DSHML_REACT_DOM_UMD=<path to react-dom.development.js>
const REACT_UMD = process.env.DSHML_REACT_UMD ?? join(ROOT, 'node_modules', 'react', 'umd', 'react.development.js');
const REACT_DOM_UMD =
  process.env.DSHML_REACT_DOM_UMD ?? join(ROOT, 'node_modules', 'react-dom', 'umd', 'react-dom.development.js');

const args = process.argv.slice(2);
const valueAfter = (flag: string): string | null => {
  const at = args.indexOf(flag);
  if (at < 0) return null;
  const value = args[at + 1];
  if (value === undefined || value.startsWith('--')) return null;
  return value;
};
const hasFlag = (flag: string): boolean => args.includes(flag);
const screenshotPath = valueAfter('--screenshot');
const openMode = valueAfter('--open') ?? 'combobox';

const requireBuild = hasFlag('--require-build');
const scale = Number(valueAfter('--scale') ?? 2) || 2;
const motionGifPath = valueAfter('--motion-gif');
const motionPause = hasFlag('--motion-pause');
const customImagePath = valueAfter('--custom-image');
const customZoomRaw = valueAfter('--custom-zoom');
const customFocusRaw = valueAfter('--custom-focus');
const perfJsonPath = valueAfter('--perf-json');

/* -------------------------------------------------------------------------- */
/* Harness data                                                               */
/* -------------------------------------------------------------------------- */

/** One row of the fake provider directory. */
interface DirectoryEntry {
  provider: string;
  displayName: string;
  declared?: boolean;
  settingsNs: string;
  settingsPath: string[];
}

/** One option of the add-provider catalog `<select>`. */
interface SelectOption {
  value: string;
  label: string;
}

/** The serialized configuration handed to the in-page driver. */
interface DriverConfig {
  lang: string;
  providerRows: number;
  modelRows: number;
  directory: DirectoryEntry[];
  options: SelectOption[];
  officialProvider: { id: string; displayName: string };
  accountProvider: { id: string; displayName: string };
  customProvider: { id: string; displayName: string };
  firstModel: { providerId: string; modelId: string; displayName: string };
  /** Models the Host-generation catalog advertises for the signed-in account route. */
  accountModels: Array<{ id: string; name: string }>;
  /** Base64 of a real GIF for `--open motion` screenshots; absent uses the synthetic test clip. */
  motionGifBase64?: string;
  /** File name shown by the motion studio for the injected GIF. */
  motionGifName?: string;
  /** Park the studio on its in point before the `--open motion` capture, so the preview is reproducible. */
  motionPauseToIn?: boolean;
  /** Base64 of the real image `--custom-image` feeds the static editor. */
  customImageBase64?: string;
  /** File name and MIME type the injected custom image is decoded from. */
  customImageName?: string;
  customImageType?: string;
  /** Cropper framing requested by `--custom-zoom` / `--custom-focus`, applied after the image loads. */
  customZoom?: number;
  customFocus?: { x: number; y: number };
}

/**
 * Directory returned by `remote.llm.listConfigurableProviders()`; mirrors the fixture.
 *
 * Real catalog entries carry the route id as their display name (`llm-pi-ai`'s
 * `directoryEntries()` calls `declare(provider, provider)` for every installed
 * catalog route), while a saved profile may override it (`displayName`), which is
 * how the hand-declared 火山 Coding Plan row is named. The one localized outlier
 * is `deepseek-account`, whose row text is the page's `deepSeekAccount` copy.
 */
const DIRECTORY: DirectoryEntry[] = [
  {
    provider: 'deepseek-account',
    displayName: 'DeepSeek Account',
    settingsNs: 'llm-deepseek-account',
    settingsPath: [],
  },
  {
    provider: 'anthropic',
    displayName: 'anthropic',
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'anthropic'],
  },
  {
    provider: 'volcengine',
    displayName: '火山 Coding Plan',
    declared: true,
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'volcengine'],
  },
  { provider: 'openai', displayName: 'openai', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'openai'] },
  { provider: 'google', displayName: 'google', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'google'] },
  {
    provider: 'moonshotai',
    displayName: 'moonshotai',
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'moonshotai'],
  },
  { provider: 'xai', displayName: 'xai', settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'xai'] },
  {
    provider: 'openrouter',
    displayName: 'openrouter',
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'openrouter'],
  },
];

/** The add-provider catalog `<select>` options, in fixture order (text = display name). */
const SELECT_OPTIONS: SelectOption[] = [
  { value: 'openai', label: 'openai' },
  { value: 'google', label: 'google' },
  { value: 'moonshotai', label: 'moonshotai' },
  { value: 'xai', label: 'xai' },
  { value: 'openrouter', label: 'openrouter' },
];

const DRIVER_CONFIG: DriverConfig = {
  lang: 'zh',
  providerRows: 3,
  modelRows: 3,
  directory: DIRECTORY,
  options: SELECT_OPTIONS,
  officialProvider: { id: 'anthropic', displayName: 'anthropic' },
  accountProvider: { id: 'deepseek-account', displayName: 'DeepSeek 账号' },
  customProvider: { id: 'volcengine', displayName: '火山 Coding Plan' },
  firstModel: { providerId: 'anthropic', modelId: 'claude-sonnet-4.5', displayName: 'Claude Sonnet 4.5' },
  // The account route has no settings-document model list: these are what the
  // Host-generation catalog advertises, and the only names the Model icons page
  // can show for it.
  accountModels: [
    { id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
    { id: 'deepseek-v4-pro', name: 'DeepSeek-V4.1-Pro' },
  ],
};

/* -------------------------------------------------------------------------- */
/* In-page driver result types                                                */
/* -------------------------------------------------------------------------- */

/** One assertion recorded by the in-page driver. */
interface Assertion {
  name: string;
  required: boolean;
  ok: boolean;
  detail: string;
}

/** Counts of the inserted decoration (screenshot mode diagnostics). */
interface DecoratedCounts {
  vendor: number;
  modelRows: number;
  combobox: boolean;
  picker: boolean;
}

/** What the in-page driver reports for `--screenshot` runs. */
interface ScreenshotResult {
  mode: 'screenshot';
  open: string;
  decorated: DecoratedCounts;
  /** `--open motion` only: the studio finished sampling and produced a savable icon. */
  motionReady?: boolean;
  /**
   * `--open custom` only, when a real image or framing was requested: the injected
   * image decoded and the requested zoom / pan actually landed on the cropper.
   * A failed frame is reported so the run discards the capture instead of
   * shipping a preview of an empty editor.
   */
  framingApplied?: boolean;
  /** `--open motion` only, with `--motion-pause`: the transport really parked on the in point. */
  motionPaused?: boolean;
  pageErrors: string[];
  consoleIssues: string[];
}

/** What the in-page driver reports for `--verify` runs. */
interface VerifyResult {
  ok: boolean;
  mode: 'verify';
  lang: string;
  assertions: Assertion[];
  pageErrors: string[];
  consoleIssues: string[];
  mutateCalls: unknown[];
  setCalls: Array<[unknown, unknown]>;
  slotRequests: string[];
  injected: string[];
  overrides: OverrideMap;
  // Diagnostics: where every inserted vendor mark landed.
  vendorMarkers: Array<{ provider: string | null; parent: string; inCombo: boolean }>;
  modelRowMarkers: number;
}

type DriverResult = VerifyResult | ScreenshotResult;

/** `modelIcons[providerId][modelId] = icon key` as the plugin persists it. */
type OverrideMap = Record<string, Record<string, string>>;

/** A cleanup returned by a plugin effect / slot registration. */
type Cleanup = () => void;

/** One slot registration recorded by the fake context. */
interface RecordedRegistration {
  options: Record<string, unknown> | undefined;
  component: unknown;
  slot: unknown;
}

/** What the bundle factory hands back: its `apply` mount point. */
interface BundleExports {
  apply(context: unknown): unknown;
}

/** The loader definition `client.js` hands to `window.__ModuleLoader__.load`. */
interface BundleDefinition {
  factory(requireModule: (id: string) => unknown): unknown;
}

/** The subset of the React UMD build the harness page uses. */
interface ReactUmd {
  createElement(type: unknown, props?: Record<string, unknown> | null): unknown;
  Fragment: unknown;
}

/** A React root as this harness drives it. */
interface ReactRootLike {
  render(node: unknown): void;
  unmount(): void;
}

/** The subset of the ReactDOM UMD build the harness page uses. */
interface ReactDomUmd {
  createRoot(container: Element): ReactRootLike;
}

/** One settings document value the fake config form stores. */
interface SettingsValue {
  modelIcons: OverrideMap;
  /** User-created icons; written by the picker's create/rename/delete editor. */
  customIcons?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Snapshot the fake settings form serves. */
interface FormSnapshot {
  status: string;
  value: SettingsValue;
  base: Record<string, never>;
  user: SettingsValue;
  revision: number;
  writable: boolean;
}

/** One menu item of the custom provider combobox. */
interface MenuItem {
  value: string | undefined;
  label: string;
  node: HTMLElement;
}

/** The mutable harness bookkeeping the driver asserts against. */
interface HarnessState {
  cleanups: Cleanup[];
  registrations: RecordedRegistration[];
  slotRequests: string[];
  injected: string[];
  mutateCalls: unknown[];
  setCalls: Array<[unknown, unknown]>;
  formListeners: Array<(snapshot: FormSnapshot) => void>;
  // The persisted nested dict: modelIcons[providerId][modelId] = icon key.
  overrides: OverrideMap;
  revision: number;
  errors: string[];
}

declare global {
  interface Window {
    /** Fixture harness global: the loader stub parks the bundle definition here. */
    __dshmlModule: BundleDefinition | null;
    /** React 18 UMD build injected by the fixture harness. */
    React: ReactUmd;
    /** ReactDOM 18 UMD build injected by the fixture harness. */
    ReactDOM: ReactDomUmd;
  }
}

/* -------------------------------------------------------------------------- */
/* In-page driver                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Runs inside headless Edge. Must stay a pure browser function: it is serialized
 * with `Function.prototype.toString` and injected into the harness page.
 */
async function browserDriver(
  config: DriverConfig,
  fixtureHost: DomHost,
  makeDirectories: typeof createDirectoryFixture,
): Promise<void> {
  'use strict';

  /** JSON round-trip used to snapshot recorded operations. */
  const cloneJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  /** True for any non-null object (arrays included). */
  const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';

  /** The stack of anything thrown in the page. */
  const errorText = (error: unknown): string => {
    if (isRecord(error) && typeof error.stack === 'string') return error.stack;
    return String(error);
  };

  /** True when a cleanup returned by the bundle is callable. */
  const isCleanup = (value: unknown): value is Cleanup => typeof value === 'function';

  /** True when the factory returned the bundle's `{ apply }` exports. */
  const isBundleExports = (value: unknown): value is BundleExports =>
    isRecord(value) && typeof value.apply === 'function';

  // Keep the dumped DOM small: React's development UMD builds are ~1MB each and
  // they are already executing safely by the time this last script runs.
  document.querySelectorAll('script').forEach((scriptTag) => scriptTag.remove());

  const params = new URLSearchParams(location.search);
  const MODE = params.get('mode') || 'verify';
  const OPEN = params.get('open') || '';

  const pageErrors: string[] = [];
  const consoleIssues: string[] = [];

  window.addEventListener('error', (event: ErrorEvent) => {
    pageErrors.push('window.error: ' + (event.message || String(event.error)));
  });
  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason: unknown = event.reason;
    pageErrors.push(
      'unhandledrejection: ' + (isRecord(reason) && typeof reason.stack === 'string' ? reason.stack : String(reason)),
    );
  });
  for (const level of ['error', 'warn'] as const) {
    const original = console[level].bind(console);
    console[level] = (...parts: unknown[]): void => {
      consoleIssues.push(
        level +
          ': ' +
          parts
            .map((part) => {
              try {
                return typeof part === 'string' ? part : JSON.stringify(part);
              } catch {
                return String(part);
              }
            })
            .join(' '),
      );
      original(...parts);
    };
  }

  /* ------------------------------ tiny helpers ----------------------------- */

  const sleep = (ms: number): Promise<void> =>
    new Promise<void>((done) => {
      setTimeout(done, ms);
    });
  const now = (): number => performance.now();
  const waitFor = async <T>(probe: () => T | null | undefined, timeoutMs?: number): Promise<NonNullable<T> | null> => {
    const startedAt = now();
    const limit = timeoutMs === undefined ? 4000 : timeoutMs;
    for (;;) {
      let value: T | null | undefined = null;
      try {
        value = probe();
      } catch {
        value = null;
      }
      if (value) return value as NonNullable<T>;
      if (now() - startedAt >= limit) return null;
      await sleep(30);
    }
  };
  const q = <T extends Element = HTMLElement>(selector: string, root?: ParentNode | null): T | null =>
    (root ?? document).querySelector<T>(selector);
  const qa = <T extends Element = HTMLElement>(selector: string, root?: ParentNode | null): T[] =>
    Array.from((root ?? document).querySelectorAll<T>(selector));
  const text = (node: Element | null | undefined): string =>
    node
      ? String(node.textContent || '')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  const visible = (node: Element | null | undefined): boolean => {
    if (!node || !node.isConnected) return false;
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      parseFloat(style.opacity) > 0.01
    );
  };
  /**
   * Rasterize one mark SVG into a square canvas and return the alpha at the
   * rounded corner, both mid-edges and the centre.
   *
   * The playing mark must paint a full square frame (opaque mid-edges) inside the
   * rounded tile (transparent corner). A clip-path percentage evaluated against
   * the atlas-wide nested viewport instead of the square root box turns the clip
   * into a capsule and leaves transparent wedges along the top/bottom.
   */
  const rasterAlphaProbe = async (
    html: string,
    size: number,
  ): Promise<{ corner: number; topCenter: number; bottomCenter: number; center: number } | null> => {
    if (html.indexOf('<svg') < 0) return null;
    const url = URL.createObjectURL(new Blob([html], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      image.width = size;
      image.height = size;
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (context === null) return null;
      context.drawImage(image, 0, 0, size, size);
      const data = context.getImageData(0, 0, size, size).data;
      const alpha = (x: number, y: number): number => data[(y * size + x) * 4 + 3] ?? 0;
      return {
        corner: alpha(1, 1),
        topCenter: alpha(size >> 1, 2),
        bottomCenter: alpha(size >> 1, size - 3),
        center: alpha(size >> 1, size >> 1),
      };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const describeNode = (node: Element | null | undefined): string => {
    if (!node) return 'null';
    const id = node.id ? '#' + node.id : '';
    const rawClass: unknown = node.className;
    const className =
      typeof rawClass === 'string' && rawClass.trim() !== '' ? '.' + rawClass.trim().replace(/\s+/g, '.') : '';
    return node.tagName.toLowerCase() + id + className;
  };
  const isBefore = (first: Element | null, second: Element | null): boolean =>
    first !== null &&
    second !== null &&
    (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  const assertions: Assertion[] = [];
  const add = (name: string, required: boolean, ok: boolean, detail?: unknown): boolean => {
    assertions.push({
      name,
      required: required !== false,
      ok: ok === true,
      detail: detail === undefined || detail === null ? '' : String(detail),
    });
    return ok === true;
  };

  /* --------------------------- fake plugin context -------------------------- */

  const H: HarnessState = {
    cleanups: [],
    registrations: [],
    slotRequests: [],
    injected: [],
    mutateCalls: [],
    setCalls: [],
    formListeners: [],
    overrides: {},
    revision: 1,
    errors: [],
  };

  /** A four-frame 32×32 GIF (white block stepping right, 200 ms per frame). */
  const MOTION_GIF_BASE64 =
    config.motionGifBase64 ??
    'R0lGODlhIAAgAPAAABEVHfX3+iH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAIAAgAAACMISPqcvtD6OctNqLs96chw9+XgiOZGCSabiW2ym+cBtrMCqfNN71/g8MCofEopFRAAAh+QQAFAAAACwAAAAAIAAgAAACMISPqcvtD6OctNqLs968qwCGICeKZDluaKqtwYnCpWyqKx3ibOZ6/g8MCofEovFXAAAh+QQAFAAAACwAAAAAIAAgAAACMISPqcvtD6OctNqLs968xwCGICeKZDluaKqtwYnCpWyqKx3ibOZ6/g8MCofEojFTAAAh+QQAFAAAACwAAAAAIAAgAAACL4SPqcvtD6OctNqLs9684wCGQSeGZDlyaLqtZ/mKsamiM3izmuv1/g8MCofEoqQAADs=';
  const makeGifFile = (name: string): File => {
    const binary = atob(MOTION_GIF_BASE64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new File([bytes], config.motionGifName ?? name, { type: 'image/gif' });
  };

  // What `form.getSnapshot().value` returns: the settings document value with the
  // host plugin's `modelIcons` volatile field on top. Path ops arrive relative to
  // this root (`['modelIcons', providerId, modelId]`), so the harness applies
  // them here — `H.overrides` always stays the inner dict the plugin reads.
  const settingsValue: SettingsValue = { modelIcons: H.overrides, customIcons: {} };

  function setPath(root: Record<string, unknown>, path: readonly unknown[], value: unknown): void {
    let node: Record<string, unknown> = root;
    for (let index = 0; index < path.length - 1; index++) {
      const key = String(path[index]);
      const existing = node[key];
      if (existing === null || typeof existing !== 'object') node[key] = {};
      node = node[key] as Record<string, unknown>;
    }
    node[String(path[path.length - 1])] = value;
  }

  function unsetPath(root: Record<string, unknown>, path: readonly unknown[]): void {
    const parents: Array<[Record<string, unknown>, string]> = [];
    let node: Record<string, unknown> = root;
    for (let index = 0; index < path.length - 1; index++) {
      const key = String(path[index]);
      const child = node[key];
      if (child === null || typeof child !== 'object') return;
      parents.push([node, key]);
      node = child as Record<string, unknown>;
    }
    delete node[String(path[path.length - 1])];
    // Prune emptied inner buckets, but never the top-level settings field: the
    // harness keeps a live reference to `settingsValue.modelIcons` (`H.overrides`),
    // and deleting/recreating that key would silently detach the reference the
    // model-override count reads.
    for (let index = parents.length - 1; index >= 1; index--) {
      const parent = parents[index];
      if (parent === undefined) continue;
      const [target, key] = parent;
      const value = target[key];
      if (value && typeof value === 'object' && Object.keys(value).length === 0) delete target[key];
      else break;
    }
  }

  /**
   * The persisted `providerIcons` document the fake settings form serves.
   *
   * It has no dedicated harness field (unlike `modelIcons`, which the store keeps
   * a live reference to): the plugin writes it as a top-level settings field
   * through the generic `setPath`, so it only appears once a provider override
   * has been written and disappears again when the last one is unset.
   */
  function dshmlProviderIconsDoc(): Record<string, unknown> {
    const value = settingsValue.providerIcons;
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  /** Non-empty model overrides currently persisted in `modelIcons`. */
  function dshmlModelOverrideCount(): number {
    let count = 0;
    for (const providerId of Object.keys(H.overrides)) {
      const bucket = H.overrides[providerId];
      if (bucket === null || typeof bucket !== 'object') continue;
      for (const modelId of Object.keys(bucket)) if (bucket[modelId] !== '') count += 1;
    }
    return count;
  }

  /**
   * The first recorded `providerIcons[providerId]` operation of one kind.
   *
   * `from` skips the calls a previous probe already consumed: the harness keeps
   * every `mutate` call for the whole run, so a fresh write has to be matched
   * against the tail, not against history.
   */
  function dshmlProviderOp(providerId: string, op: 'set' | 'unset', from?: number): Record<string, unknown> | null {
    const calls = H.mutateCalls.slice(from === undefined ? 0 : from);
    for (const call of calls) {
      for (const candidate of Array.isArray(call) ? call : []) {
        if (!isRecord(candidate)) continue;
        const path = candidate.path;
        if (candidate.op !== op || !Array.isArray(path)) continue;
        if (path[0] === 'providerIcons' && path[1] === providerId) return candidate;
      }
    }
    return null;
  }

  /** The first recorded `modelIcons[providerId][modelId]` operation of one kind. */
  function dshmlModelOp(
    providerId: string,
    modelId: string,
    op: 'set' | 'unset',
    from?: number,
  ): Record<string, unknown> | null {
    const calls = H.mutateCalls.slice(from === undefined ? 0 : from);
    for (const call of calls) {
      for (const candidate of Array.isArray(call) ? call : []) {
        if (!isRecord(candidate)) continue;
        const path = candidate.path;
        if (candidate.op !== op || !Array.isArray(path)) continue;
        if (path[0] === 'modelIcons' && path[1] === providerId && path[2] === modelId) return candidate;
      }
    }
    return null;
  }

  const fieldPath = (field: unknown): unknown[] => (Array.isArray(field) ? field : String(field).split('.'));

  let cachedSnapshot: FormSnapshot | null = null;
  const buildSnapshot = (): FormSnapshot => ({
    status: 'ready',
    value: settingsValue,
    base: {},
    user: settingsValue,
    revision: H.revision,
    writable: true,
  });
  const notifyForm = (): void => {
    cachedSnapshot = buildSnapshot();
    const snapshot = cachedSnapshot;
    for (const listener of H.formListeners.slice()) {
      try {
        listener(snapshot);
      } catch (error) {
        H.errors.push('form listener: ' + errorText(error));
      }
    }
  };

  const form = {
    // The settings namespace the plugin owns; any other id is not a form.
    getSnapshot(): FormSnapshot {
      if (cachedSnapshot === null) cachedSnapshot = buildSnapshot();
      return cachedSnapshot;
    },
    subscribe(listener: (snapshot: FormSnapshot) => void): () => void {
      H.formListeners.push(listener);
      return () => {
        const at = H.formListeners.indexOf(listener);
        if (at >= 0) H.formListeners.splice(at, 1);
      };
    },
    mutate(operations: unknown): boolean {
      H.mutateCalls.push(cloneJson(operations));
      try {
        for (const candidate of Array.isArray(operations) ? operations : []) {
          if (!isRecord(candidate)) continue;
          const path = candidate.path;
          if (!Array.isArray(path) || path.length === 0) continue;
          if (candidate.op === 'set') setPath(settingsValue, path, candidate.value);
          else if (candidate.op === 'unset') unsetPath(settingsValue, path);
        }
      } catch (error) {
        H.errors.push('form.mutate: ' + errorText(error));
      }
      H.revision += 1;
      notifyForm();
      return true;
    },
    set(field: unknown, value: unknown): boolean {
      H.setCalls.push([cloneJson(field), cloneJson(value)]);
      setPath(settingsValue, fieldPath(field), value);
      H.revision += 1;
      notifyForm();
      return true;
    },
    unset(field: unknown): boolean {
      H.setCalls.push([cloneJson(field), '<unset>']);
      unsetPath(settingsValue, fieldPath(field));
      H.revision += 1;
      notifyForm();
      return true;
    },
  };

  const configForms = {
    get(id: string): typeof form | null {
      return id === 'dsh-model-logos' ? form : null;
    },
    // The settings mirror: the plugin calls ensure()/getSnapshot()/subscribe()
    // and reads view.namespaces for the model catalog. This deployment has no
    // extra namespaces to contribute.
    describe(): {
      ensure(): Promise<void>;
      getSnapshot(): { view: { namespaces: unknown[] } };
      subscribe(): () => void;
    } {
      return {
        ensure(): Promise<void> {
          return Promise.resolve();
        },
        getSnapshot(): { view: { namespaces: unknown[] } } {
          return { view: { namespaces: [] } };
        },
        subscribe(): () => void {
          return () => {};
        },
      };
    },
  };

  const llm = {
    listConfigurableProviders(): Promise<DirectoryEntry[]> {
      return Promise.resolve(config.directory.map((entry) => Object.assign({}, entry)));
    },
    listProviders(): Promise<Array<{ id: string; name: string }>> {
      return Promise.resolve([{ id: 'deepseek-account', name: 'DeepSeek Account' }]);
    },
    discoverModels(): Promise<unknown[]> {
      return Promise.resolve([]);
    },
  };
  const modelsService = {
    /** The Host-generation catalog: the only source for the account model list. */
    catalog(): Promise<unknown> {
      const provider = config.accountProvider.id;
      const models = config.accountModels.map((model) => ({ id: model.id, name: model.name }));
      return Promise.resolve({
        default: { provider, model: models[0]?.id ?? '' },
        routableProviders: models.length > 0 ? [provider] : [],
        groups: models.length > 0 ? [{ id: provider, name: 'DeepSeek Account', models }] : [],
        failures: [],
      });
    },
  };
  const { service: modelDirectories, picker: sharedPicker } = makeDirectories(fixtureHost.template, config);
  const remote = {
    llm,
    models: modelsService,
    settings: {
      get(): Promise<undefined> {
        return Promise.resolve(undefined);
      },
    },
  };

  const localeListeners: Array<() => void> = [];
  const locale = {
    getSnapshot(): { active: string; locales: string[] } {
      return { active: config.lang, locales: [config.lang] };
    },
    subscribe(listener: () => void): () => void {
      localeListeners.push(listener);
      return () => {
        const at = localeListeners.indexOf(listener);
        if (at >= 0) localeListeners.splice(at, 1);
      };
    },
  };

  const slots = {
    inject(name: string, callback: () => unknown): () => void {
      H.slotRequests.push(name);
      // Only slots the fixture declares would resolve in the real app.
      if (
        name === 'conversation.input.model.label' ||
        name === 'settings.section' ||
        name === 'settings.section.icon'
      ) {
        try {
          callback();
        } catch (error) {
          H.errors.push('slots.inject(' + name + '): ' + errorText(error));
        }
      }
      return () => {};
    },
    register(options: unknown, component: unknown): { dispose(): void } {
      const record = isRecord(options) ? options : undefined;
      const registration = { options: record, component, slot: record?.name };
      H.registrations.push(registration);
      const dispose = (): void => {
        const index = H.registrations.indexOf(registration);
        if (index >= 0) H.registrations.splice(index, 1);
      };
      H.cleanups.push(dispose);
      return { dispose };
    },
  };

  const services: Record<string, unknown> = {
    slots,
    locale,
    modelDirectories,
    configForms,
    remote,
    // Cordis projects service namespaces as their own injected keys: the plugin
    // injects `remote.llm` (not `remote`) because property reads of a folded name
    // are refused on a context that did not inject it. Resolve the exact key.
    'remote.llm': llm,
    'remote.models': modelsService,
    llm,
    models: modelsService,
    theme: {
      getSnapshot(): { mode: string; appearance: string } {
        return { mode: 'light', appearance: 'light' };
      },
      subscribe(): () => void {
        return () => {};
      },
    },
    connection: {
      getSnapshot(): { status: string } {
        return { status: 'connected' };
      },
      subscribe(): () => void {
        return () => {};
      },
    },
  };

  function effect(callback: () => unknown, label?: string): () => void {
    try {
      const dispose = callback();
      if (isCleanup(dispose)) H.cleanups.push(dispose);
      else if (Array.isArray(dispose)) {
        for (const candidate of dispose) if (isCleanup(candidate)) H.cleanups.push(candidate);
      }
    } catch (error) {
      H.errors.push('effect(' + (label || 'unlabelled') + '): ' + errorText(error));
    }
    return () => {};
  }

  /** Resolve a service by the exact key the bundle asks for (`remote.llm` included). */
  function getService(name: unknown): unknown {
    if (typeof name !== 'string') return undefined;
    if (Object.prototype.hasOwnProperty.call(services, name)) return services[name];
    // Tolerate a dotted read that was requested as a property chain.
    if (name.includes('.')) {
      let node: unknown = services;
      for (const part of name.split('.')) {
        if (node === null || typeof node !== 'object') return undefined;
        node = (node as Record<string, unknown>)[part];
      }
      return node;
    }
    return undefined;
  }

  const on = (): (() => void) => () => {};

  function inject(dependencies: unknown, callback: (scope: unknown) => unknown): () => void {
    const requested: unknown[] = Array.isArray(dependencies)
      ? dependencies
      : dependencies === undefined
        ? []
        : [dependencies];
    H.injected.push(...requested.map((name) => String(name)));
    try {
      const dispose = callback(makeContext());
      if (isCleanup(dispose)) H.cleanups.push(dispose);
    } catch (error) {
      H.errors.push('inject(' + JSON.stringify(requested) + '): ' + errorText(error));
    }
    return () => {};
  }

  function makeContext(): Record<string, unknown> {
    return {
      slots,
      locale,
      modelDirectories,
      configForms,
      remote,
      // Convenience properties mirroring the injected namespaces; the bundle reads
      // `remote.llm` through get(), but a property read must stay harmless.
      llm,
      theme: services.theme,
      connection: services.connection,
      effect,
      on,
      inject,
      get: getService,
    };
  }

  /* ----------------------------- bundle loading ---------------------------- */

  function makeJsxRuntime(): Record<string, unknown> {
    const React = window.React;
    const create = (type: unknown, config: unknown, maybeKey?: unknown): unknown => {
      const props: Record<string, unknown> = {};
      let key = maybeKey;
      if (config !== null && config !== undefined) {
        for (const name in config) {
          const value = (config as Record<string, unknown>)[name];
          if (name === 'key') key = value;
          else props[name] = value;
        }
      }
      if (key !== undefined) props.key = key;
      return React.createElement(type, props);
    };
    return { Fragment: React.Fragment, jsx: create, jsxs: create, jsxDEV: create };
  }

  function makeRequire(): (id: string) => unknown {
    // The platform module table returns the same React component on every read.
    const primitives = {
      Tag: ({ tone, className, children }: Record<string, unknown>) =>
        window.React.createElement('span', { 'data-tone': tone, className, children }),
    };
    return (id: string): unknown => {
      if (id === 'react') return window.React;
      if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives;
      if (id === 'react-dom') return window.ReactDOM;
      if (id === 'react-dom/client') {
        return { createRoot: window.ReactDOM.createRoot };
      }
      if (id === 'react/jsx-runtime' || id === 'react/jsx-dev-runtime') return makeJsxRuntime();
      throw new Error('harness has no module for require(' + JSON.stringify(id) + ')');
    };
  }

  let exported: BundleExports | null = null;
  try {
    const definition = window.__dshmlModule;
    if (!definition || typeof definition.factory !== 'function') {
      throw new Error('client.js did not call window.__ModuleLoader__.load({ factory })');
    }
    const factoryResult = definition.factory(makeRequire());
    if (!isBundleExports(factoryResult)) throw new Error('the bundle factory did not return { apply }');
    exported = factoryResult;
  } catch (error) {
    H.errors.push('factory: ' + errorText(error));
  }

  // The shipped dialog markup as the page renders it, before any decoration: the
  // "dialog opens after the plugin started" probe below mounts this clone, which
  // is exactly what React does when the user reaches Settings later.
  const pristineSettingsRoot = q('[data-shortcut-modal="settings"]')?.cloneNode(true) as HTMLElement | null;

  let applyDispose: unknown = null;
  if (exported !== null) {
    try {
      applyDispose = exported.apply(makeContext());
      if (isCleanup(applyDispose)) H.cleanups.push(applyDispose);
    } catch (error) {
      H.errors.push('apply: ' + errorText(error));
    }
  }

  const root = q('[data-shortcut-modal="settings"]');
  const navIconSlot = 'settings.section.icon';
  const navRows = qa<HTMLButtonElement>('nav button[data-fixture-section-id]', root).flatMap((button) => {
    const outlet = q<HTMLElement>('[data-slot="settings.section.icon"]', button);
    const fallback = outlet === null ? null : q<SVGSVGElement>(':scope > svg', outlet);
    return outlet === null || fallback === null
      ? []
      : [{ button, outlet, fallback, mounted: null as ReactRootLike | null }];
  });
  // Emulate the shell's `only: row.id` projection and the renderer's inline slot
  // item. The fixture retains each fallback SVG until its row has a contribution.
  function renderNavIcons(): void {
    for (const row of navRows) {
      const contribution = H.registrations.find(
        (entry) => entry.slot === navIconSlot && entry.options?.id === row.button.dataset.fixtureSectionId,
      );
      if (contribution !== undefined && window.React && window.ReactDOM) {
        row.mounted ??= window.ReactDOM.createRoot(row.outlet);
        const icon = window.React.createElement(contribution.component, {
          size: 16,
          active: row.button.getAttribute('aria-current') === 'true',
        });
        row.mounted.render(
          window.React.createElement('span', { 'data-slot-item': '', style: { display: 'contents' }, children: icon }),
        );
      } else if (row.mounted !== null) {
        row.mounted.unmount();
        row.mounted = null;
        row.outlet.replaceChildren(row.fallback);
      }
    }
  }
  renderNavIcons();

  const rowCards = root ? qa('li.jrmgQW_rowCard', root) : [];
  const modelEntries = root ? qa('.jrmgQW_modelEntry', root) : [];
  const modelRows = modelEntries
    .map((entry) => q('.jrmgQW_modelRow', entry))
    .filter((row): row is HTMLElement => row !== null);
  // Decorations this plugin inserts itself, captured before the first `await`
  // below: `apply()` is synchronous, so a pass deferred to a timer shows up here
  // as zero and would let the first painted frame show un-seated rows.
  const seatsAtApply = qa('[data-dshml-seat="1"]').length;
  const modelSeatsAtApply = qa('[data-dshml-kind="model"]').length;
  // The provider seats reserved in the same task as `apply()` have no provider
  // identity yet: the directory is still loading, so the decorator must keep them
  // inert — a disabled, unfocusable button that still holds the 22px column —
  // rather than a live control that would write an override under a guessed route
  // id. Captured before the first await, because the resolved mark replaces this
  // state a few tasks later and nothing in the DOM would remember it.
  const unresolvedSeats = qa<HTMLButtonElement>('[data-dshml-seat="1"]').map((seat) => {
    const box = seat.getBoundingClientRect();
    return {
      label: text(seat.nextElementSibling),
      type: seat.type,
      owner: seat.getAttribute('data-dshml-owner'),
      disabled: seat.disabled,
      tabIndex: seat.getAttribute('tabindex'),
      ariaHidden: seat.getAttribute('aria-hidden'),
      vendor: seat.getAttribute('data-dshml-vendor'),
      seatProvider: seat.getAttribute('data-dshml-seat-provider'),
      hasSvg: q('svg', seat) !== null,
      box: Math.round(box.width) + '×' + Math.round(box.height),
    };
  });

  /* -------------------------- decoration locators -------------------------- */

  const vendorMarkers = (): HTMLElement[] => qa('[data-dshml-vendor]');

  function findProviderRow(displayName: string): HTMLElement | null {
    return rowCards.filter((row) => text(q('.jrmgQW_rowName', row)) === displayName)[0] ?? null;
  }

  /** Selector matching the provider-icon seat this module reserves. */
  const SEAT_SELECTOR = '[data-dshml-seat="1"]';

  /** The provider-icon seat immediately preceding one row name / editor title. */
  function seatBefore(target: Element | null): HTMLButtonElement | null {
    if (target === null) return null;
    const previous = target.previousElementSibling;
    if (previous === null || !(previous instanceof HTMLButtonElement)) return null;
    return previous.matches(SEAT_SELECTOR) ? previous : null;
  }

  /** The shape of one provider-icon seat, as the assertions read it. */
  interface SeatState {
    node: HTMLButtonElement;
    tag: string;
    type: string;
    owner: string | null;
    cls: string;
    vendor: string | null;
    seatProvider: string | null;
    hasSvg: boolean;
    innerHTML: string;
    disabled: boolean;
    tabIndex: string | null;
    ariaHidden: string | null;
    box: { width: number; height: number } | null;
  }

  /** Snapshot one seat: presence, identity attributes, mark and interactivity. */
  function seatState(node: HTMLButtonElement | null): SeatState | null {
    if (node === null) return null;
    const box = node.getBoundingClientRect();
    return {
      node,
      tag: node.tagName.toLowerCase(),
      type: node.type,
      owner: node.getAttribute('data-dshml-owner'),
      cls: typeof node.className === 'string' ? node.className : '',
      vendor: node.getAttribute('data-dshml-vendor'),
      seatProvider: node.getAttribute('data-dshml-seat-provider'),
      hasSvg: q('svg', node) !== null,
      innerHTML: node.innerHTML,
      disabled: node.disabled,
      tabIndex: node.getAttribute('tabindex'),
      ariaHidden: node.getAttribute('aria-hidden'),
      box: { width: Math.round(box.width), height: Math.round(box.height) },
    };
  }

  /** Whether a seat is a live control (the "declared but unmarked" state). */
  function seatClickable(state: SeatState | null): boolean {
    return (
      state !== null &&
      state.tag === 'button' &&
      state.type === 'button' &&
      state.disabled === false &&
      state.tabIndex !== '-1' &&
      state.ariaHidden === 'false'
    );
  }

  /** Compact one-line rendering of a seat snapshot for assertion details. */
  function seatSummary(state: SeatState | null): string {
    if (state === null) return 'no seat';
    return (
      '<' +
      state.tag +
      ' type=' +
      state.type +
      ' classes="' +
      state.cls +
      '" owner=' +
      String(state.owner) +
      ' vendor=' +
      String(state.vendor) +
      ' seat-provider=' +
      String(state.seatProvider) +
      ' svg=' +
      String(state.hasSvg) +
      ' disabled=' +
      String(state.disabled) +
      ' tabindex=' +
      String(state.tabIndex) +
      ' aria-hidden=' +
      String(state.ariaHidden) +
      ' ' +
      (state.box === null ? 'no box' : state.box.width + '×' + state.box.height + 'px') +
      '>'
    );
  }

  /**
   * Decorated rows carry [data-dshml-model-row] on a model-ID field or summary;
   * the button is `.dshml-model-icon-btn`.
   */
  function modelRowNodes(): HTMLElement[] {
    return root ? qa('[data-dshml-model-row]', root) : [];
  }

  function findModelRowButton(index: number): HTMLButtonElement | null {
    const row = modelRowNodes()[index];
    if (!row) return null;
    return q<HTMLButtonElement>('.dshml-model-icon-btn', row);
  }

  function findComboboxFace(select: Element | null): HTMLElement | null {
    if (!select) return null;
    const field = select.closest('.jrmgQW_field');
    const scopes: ParentNode[] = [field, root].filter((scope): scope is HTMLElement => scope !== null);
    for (const scope of scopes) {
      for (const button of qa('.dshml-combo-button', scope)) {
        if (button !== select && visible(button)) return button;
      }
      for (const node of qa('[role="combobox"]', scope)) {
        if (node !== select && visible(node)) return node;
      }
    }
    return null;
  }

  /** The open `.dshml-combo-menu` (hidden while the combobox is closed). */
  function findComboMenu(): HTMLElement | null {
    const direct =
      qa('.dshml-combo .dshml-combo-menu, [data-dshml-combo="1"] [role="listbox"]').filter(visible)[0] ?? null;
    if (direct) return direct;
    // Fallback: the smallest visible element that carries every option label.
    const labels = config.options.map((option) => option.label);
    const candidates = qa('body *').filter((node) => {
      if (node === document.body || node.closest('select')) return false;
      if (!visible(node)) return false;
      const content = text(node);
      if (content === '') return false;
      for (const label of labels) if (content.indexOf(label) < 0) return false;
      return true;
    });
    candidates.sort((left, right) => text(left).length - text(right).length);
    return candidates[0] ?? null;
  }

  /** Menu entries carry `data-value`; fall back to matching their label text. */
  function findMenuItems(menu: Element | null): MenuItem[] {
    if (!menu) return [];
    const items = qa('.dshml-combo-item[data-value]', menu);
    if (items.length > 0) {
      return items.map((node) => ({
        value: node.dataset.value,
        label: text(q('.dshml-combo-item-label', node)) || text(node),
        node,
      }));
    }
    const fallback: MenuItem[] = [];
    for (const option of config.options) {
      const candidates: HTMLElement[] = qa('*', menu).filter((node) => text(node) === option.label);
      let smallest: HTMLElement | null = null;
      for (const candidate of candidates) if (smallest === null || smallest.contains(candidate)) smallest = candidate;
      if (smallest) fallback.push({ value: option.value, label: option.label, node: smallest });
    }
    return fallback;
  }

  function clickable(node: HTMLElement): HTMLElement {
    return node.closest<HTMLElement>('button, [role="option"], [role="menuitem"], [role="menuitemradio"], li') || node;
  }

  /**
   * Dispatch one wheel gesture at a node and report whether the page default was
   * prevented — i.e. whether the crop consumed it to zoom instead of letting the
   * dialog scroll. Deltas follow the DOM sign: negative scrolls up (zoom in).
   */
  function wheelCrop(target: Element, deltaY: number, modifiers: { ctrlKey?: boolean } = {}): boolean {
    const event = new WheelEvent('wheel', {
      deltaX: 0,
      deltaY,
      deltaMode: 0,
      bubbles: true,
      cancelable: true,
      ctrlKey: modifiers.ctrlKey === true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  /** Current zoom of a range slider, or null when it is not mounted. */
  function zoomValue(selector: string, root: ParentNode | null): number | null {
    const range = q<HTMLInputElement>(selector, root);
    if (range === null) return null;
    const value = Number(range.value);
    return Number.isFinite(value) ? value : null;
  }

  /** Write a controlled React input the way a real keystroke would. */
  function setInputValue(input: HTMLInputElement, value: string): void {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (descriptor?.set) descriptor.set.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** The icon picker modal root is `[data-dshml-picker]` (portaled into body). */
  function findPicker(): HTMLElement | null {
    // The inner dialog has its own opacity during the backdrop's fade-in.
    // Backdrop-click probes need the layer that actually handles the event.
    return qa('[data-dshml-picker]').find(visible) ?? null;
  }

  function pickerTitle(picker: Element | null): string {
    const title = picker ? q('.dshml-picker-title', picker) : null;
    return title ? text(title) : '';
  }

  function pickerTab(picker: Element, group: 'vendor' | 'model' | 'custom'): HTMLButtonElement | null {
    return q<HTMLButtonElement>('[role="tab"][id$="-tab-' + group + '"]', picker);
  }

  function pickerPanel(tab: HTMLButtonElement | null): HTMLElement | null {
    return document.getElementById(tab?.getAttribute('aria-controls') ?? '');
  }

  async function openPickerCustomTab(picker: HTMLElement): Promise<HTMLElement | null> {
    const tab = pickerTab(picker, 'custom');
    if (tab === null) return null;
    if (tab.getAttribute('aria-selected') !== 'true') tab.click();
    return await waitFor(() => {
      const panel = pickerPanel(tab);
      return panel?.hidden === false ? panel : null;
    }, 2000);
  }

  /** Option buttons inside one group grid. */
  function pickerOptionsInGrid(grid: Element | null): HTMLElement[] {
    return grid ? qa('.dshml-picker-option', grid) : [];
  }

  function pickerOptionLabel(node: HTMLElement | null): string {
    if (!node) return '';
    return (node.getAttribute('aria-label') || node.getAttribute('title') || text(node)).trim();
  }

  /** Expected picker label of a brand: official Chinese name in zh, artwork title in en. */
  function brandLabel(zhName: string, officialTitle: string): string {
    return config.lang === 'zh' ? zhName : officialTitle;
  }

  function pickerGroupHas(grid: Element | null, label: string): boolean {
    return pickerOptionsInGrid(grid).some((node) => pickerOptionLabel(node) === label);
  }

  function findPickerOption(picker: Element | null, label: string): HTMLElement | null {
    if (!picker) return null;
    const nodes = qa('.dshml-picker-option, [aria-label], [title], button, [role="option"]', picker);
    for (const node of nodes) {
      const name = (node.getAttribute('aria-label') || node.getAttribute('title') || text(node)).trim();
      if (name === label) return node;
    }
    const labelled = qa('*', picker).filter((node) => text(node) === label);
    let smallest: HTMLElement | null = null;
    for (const node of labelled) if (smallest === null || smallest.contains(node)) smallest = node;
    return smallest;
  }

  async function chooseInCombobox(
    face: HTMLElement | null,
    select: HTMLSelectElement | null,
    value: string,
  ): Promise<boolean> {
    if (!face || !select) return false;
    if (face.getAttribute('aria-expanded') !== 'true') face.click();
    const menu = await waitFor(findComboMenu, 3000);
    if (!menu) return false;
    const item = findMenuItems(menu).filter((candidate) => candidate.value === value)[0];
    if (!item) return false;
    clickable(item.node).click();
    const selected = await waitFor(() => select.value === value, 3000);
    return !!selected;
  }

  /* ------------------------------ preview framing ------------------------------ */

  /** A File built from the base64 a screenshot run injected for the static editor. */
  function injectedImageFile(base64: string, name: string, type: string): File {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new File([bytes], name, { type });
  }

  /** The translate() offsets react-easy-crop writes on its media element. */
  function cropperOffset(image: HTMLImageElement | null): { x: number; y: number } | null {
    if (image === null) return null;
    const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/u.exec(image.style.transform || '');
    if (match === null) return null;
    const x = Number(match[1]);
    const y = Number(match[2]);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  /**
   * Frame the cropper on a normalized point of the image.
   *
   * The zoom slider is a controlled React range; `setInputValue` is the same
   * path a keystroke takes. The pan is a real mousedown + mousemove on the
   * `.reactEasyCrop_Container`, which is the only element the library listens
   * on — a synthetic drag therefore runs through its own rAF, clamping and
   * `onCropChange`, not through a state poke that the preview could not show.
   * Returns whether the crop centre landed on the requested point.
   */
  async function frameCropper(
    scope: ParentNode,
    zoomSelector: string,
    zoom: number,
    focus: { x: number; y: number },
  ): Promise<boolean> {
    const container = q<HTMLElement>('.reactEasyCrop_Container', scope);
    const image = q<HTMLImageElement>('.reactEasyCrop_Image', scope);
    const area = q('.reactEasyCrop_CropArea', scope);
    const zoomInput = q<HTMLInputElement>(zoomSelector, scope);
    if (container === null || image === null || area === null || zoomInput === null) return false;
    if (image.naturalWidth <= 0 || image.naturalHeight <= 0) return false;
    setInputValue(zoomInput, String(zoom));
    await sleep(150);
    const rect = image.getBoundingClientRect();
    const baseWidth = rect.width / zoom;
    const baseHeight = rect.height / zoom;
    if (!(baseWidth > 0) || !(baseHeight > 0)) return false;
    const scale = baseWidth / image.naturalWidth;
    if (!(scale > 0)) return false;
    const target = {
      x: (0.5 - focus.x) * image.naturalWidth * scale * zoom,
      y: (0.5 - focus.y) * image.naturalHeight * scale * zoom,
    };
    const current = cropperOffset(image) ?? { x: 0, y: 0 };
    const delta = { x: target.x - current.x, y: target.y - current.y };
    const bounds = container.getBoundingClientRect();
    const startX = bounds.left + bounds.width / 2;
    const startY = bounds.top + bounds.height / 2;
    container.dispatchEvent(
      new MouseEvent('mousedown', { clientX: startX, clientY: startY, button: 0, bubbles: true, cancelable: true }),
    );
    // The library applies one drag step per animation frame; four steps keep the
    // gesture readable in a trace and give each rAF a frame to run.
    for (let step = 1; step <= 4; step += 1) {
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          clientX: startX + (delta.x * step) / 4,
          clientY: startY + (delta.y * step) / 4,
          bubbles: true,
        }),
      );
      await sleep(40);
    }
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await sleep(150);
    const landed = cropperOffset(image);
    if (landed === null) return false;
    return Math.abs(landed.x - target.x) <= 1.5 && Math.abs(landed.y - target.y) <= 1.5;
  }

  /* -------------------------------- routing -------------------------------- */

  if (MODE === 'screenshot') {
    await waitFor(() => qa('[data-dshml-model-row]').length >= config.modelRows || vendorMarkers().length > 0, 6000);
    document.documentElement.setAttribute('data-dshml-screenshot', '1');
    await sleep(150);
    /** Outcome of the injected-image framing, reported so a failed frame aborts the capture. */
    let customFraming: boolean | undefined;
    /** Outcome of `--motion-pause`, same reason. */
    let motionPaused: boolean | undefined;
    if (OPEN === 'motion') {
      const style = document.createElement('style');
      style.id = 'dshml-motion-preview-style';
      style.textContent =
        '[data-dshml-screenshot] .dshml-picker-layer{align-items:flex-start;overflow-y:auto;padding:16px;}\n' +
        '[data-dshml-screenshot] .dshml-picker-dialog-wide{max-height:none;}\n';
      document.head.appendChild(style);
    }
    if (OPEN === 'combobox' || OPEN === 'menu') {
      const select = q<HTMLSelectElement>('.jrmgQW_addPanel select', root);
      const face = select ? findComboboxFace(select) : null;
      if (face) face.click();
      await waitFor(findComboMenu, 3000);
    } else if (OPEN === 'picker') {
      // Show a saved icon with its rename and delete actions next to New on the Custom tab.
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (context !== null) {
        context.fillStyle = '#3b6ef0';
        context.fillRect(0, 0, 128, 128);
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(64, 64, 34, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#3b6ef0';
        context.beginPath();
        context.arc(64, 64, 18, 0, Math.PI * 2);
        context.fill();
      }
      form.mutate([
        {
          op: 'set',
          path: ['customIcons', 'c-preview'],
          value: {
            name: '本地模型',
            kind: 'image',
            image: canvas.toDataURL('image/png'),
            createdAt: Date.now(),
          },
        },
      ]);
      const button = findModelRowButton(0);
      if (button) button.click();
      const picker = await waitFor(findPicker, 5000);
      if (picker !== null) await openPickerCustomTab(picker);
    } else if (OPEN === 'custom') {
      // The custom-icon editor, with a cropped image already in place so the
      // screenshot shows the tabs, the real cropper and the zoom slider.
      const button = findModelRowButton(0);
      if (button) button.click();
      const customPicker = await waitFor(findPicker, 5000);
      const customPanel = customPicker !== null ? await openPickerCustomTab(customPicker) : null;
      const createCell = customPanel !== null ? q<HTMLButtonElement>('.dshml-picker-create', customPanel) : null;
      if (createCell) createCell.click();
      const editor = customPicker !== null ? await waitFor(() => q('.dshml-custom-editor', customPicker), 3000) : null;
      const nameInput = editor !== null ? q<HTMLInputElement>('.dshml-custom-input', editor) : null;
      const fileInput = editor !== null ? q<HTMLInputElement>('.dshml-custom-file', editor) : null;
      if (nameInput) setInputValue(nameInput, '我的本地模型');
      if (fileInput) {
        let file: File | null = null;
        if (config.customImageBase64 !== undefined) {
          file = injectedImageFile(
            config.customImageBase64,
            config.customImageName ?? 'preview.png',
            config.customImageType ?? 'image/png',
          );
        } else {
          const canvas = document.createElement('canvas');
          canvas.width = 128;
          canvas.height = 96;
          const context = canvas.getContext('2d');
          if (context !== null) {
            context.fillStyle = '#3b6ef0';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = '#ffffff';
            context.beginPath();
            context.arc(64, 48, 30, 0, Math.PI * 2);
            context.fill();
            context.fillStyle = '#3b6ef0';
            context.beginPath();
            context.arc(64, 48, 16, 0, Math.PI * 2);
            context.fill();
          }
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
          if (blob !== null) file = new File([blob], 'preview.png', { type: 'image/png' });
        }
        if (file !== null) {
          const transfer = new DataTransfer();
          transfer.items.add(file);
          fileInput.files = transfer.files;
          fileInput.dispatchEvent(new Event('change', { bubbles: true }));
          await waitFor(() => (editor !== null ? q('.reactEasyCrop_CropArea', editor) : null), 4000);
          if (config.customImageBase64 !== undefined && editor !== null) {
            const decoded = await waitFor(() => {
              const image = q<HTMLImageElement>('.dshml-custom-cropper .reactEasyCrop_Image', editor);
              return image !== null && image.complete && image.naturalWidth > 0 ? image : null;
            }, 4000);
            if (decoded !== null && config.customZoom !== undefined) {
              customFraming = await frameCropper(
                editor,
                '.dshml-custom-zoom-range',
                config.customZoom,
                config.customFocus ?? { x: 0.5, y: 0.5 },
              );
            } else {
              customFraming = decoded !== null;
            }
          }
        }
      }
    } else if (OPEN === 'motion') {
      // The motion sampling studio with a real four-frame GIF already decoded,
      // framed and sampled, so the preview shows the timeline, strip and meter.
      const button = findModelRowButton(0);
      if (button) button.click();
      const motionPicker = await waitFor(findPicker, 5000);
      const customPanel = motionPicker !== null ? await openPickerCustomTab(motionPicker) : null;
      const createCell = customPanel !== null ? q<HTMLButtonElement>('.dshml-picker-create', customPanel) : null;
      if (createCell) createCell.click();
      const editor = motionPicker !== null ? await waitFor(() => q('.dshml-custom-editor', motionPicker), 4000) : null;
      const nameInput = editor !== null ? q<HTMLInputElement>('.dshml-custom-input', editor) : null;
      if (nameInput) setInputValue(nameInput, '我的本地模型');
      const motionTab = editor !== null ? qa<HTMLButtonElement>('.dshml-custom-tab', editor)[1] : null;
      if (motionTab) motionTab.click();
      const motionFile =
        editor !== null
          ? await waitFor(() => q<HTMLInputElement>('.dshml-motion .dshml-custom-file', editor), 3000)
          : null;
      if (motionFile) {
        const transfer = new DataTransfer();
        transfer.items.add(makeGifFile('preview-motion.gif'));
        motionFile.files = transfer.files;
        motionFile.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await waitFor(() => (editor !== null ? q('.dshml-motion-ready', editor) : null), 12000);
      // The first sample may run past the 128 KiB atlas budget (the default 24
      // frames on a ~2 s source often does). Wait until the encode has settled,
      // then run the studio's own auto-slim so the preview shows a savable icon
      // rather than the over-budget warning.
      const settled = await waitFor(() => {
        const save =
          editor !== null ? q<HTMLButtonElement>('.dshml-custom-actions .dshml-custom-btn-primary', editor) : null;
        if (save !== null && save.disabled === false) return { kind: 'save' as const };
        const slim = editor !== null ? q<HTMLButtonElement>('.dshml-motion-slim', editor) : null;
        if (slim !== null) return { kind: 'slim' as const, slim };
        return null;
      }, 20000);
      if (settled !== null && settled.kind === 'slim') {
        settled.slim.click();
        await waitFor(() => {
          const save =
            editor !== null ? q<HTMLButtonElement>('.dshml-custom-actions .dshml-custom-btn-primary', editor) : null;
          return save !== null && save.disabled === false ? save : null;
        }, 30000);
      }
      if (config.motionPauseToIn === true) {
        // A live capture lands on whatever frame real time reached, so the same
        // command could document an open-mouthed frame one run and a closed one
        // the next. Park the transport on the in point: the screenshot then shows
        // the first sampled frame every time, and the strip still shows the loop.
        const transport = editor !== null ? qa<HTMLButtonElement>('.dshml-motion-transport button', editor) : [];
        const toggle = transport[1] ?? null;
        const pauseIcon = toggle !== null ? q<SVGPathElement>('path', toggle) : null;
        if (toggle !== null && pauseIcon !== null && pauseIcon.getAttribute('d') === 'M8 5v14M16 5v14') {
          toggle.click();
          await sleep(120);
        }
        const toIn = transport[0] ?? null;
        if (toIn !== null) toIn.click();
        const parked = await waitFor(
          () => (editor !== null && text(q('.dshml-motion-time', editor)).startsWith('0.00s') ? true : null),
          3000,
        );
        motionPaused = parked === true;
        // Let the paused draw land before the capture reads the canvas.
        await sleep(250);
      }
    } else if (OPEN === 'playback') {
      // The playback group lives on the plugin's own Model icons page; the
      // screenshot fixture only opens Settings → Models, so mount the real
      // registration in a full-screen panel and scroll to the group.
      const registration = H.registrations.find((entry) => entry.options?.name === 'settings.section');
      if (registration !== undefined && window.React && window.ReactDOM) {
        form.mutate([{ op: 'set', path: ['providerIcons', 'anthropic'], value: 'anthropic' }]);
        const panel = document.createElement('div');
        panel.id = 'dshml-playback-preview';
        panel.style.cssText =
          'position:fixed;inset:0;z-index:2000;overflow-y:auto;padding:24px 28px 32px;background:var(--dsw-alias-bg-layer-1,#ffffff);';
        document.body.appendChild(panel);
        const root = window.ReactDOM.createRoot(panel);
        root.render(window.React.createElement(registration.component, {}));
        await waitFor(() => q('[data-dshml-playback-settings="1"]', panel), 8000);
        await sleep(200);
        panel.scrollTop = panel.scrollHeight;
        await sleep(250);
      }
    }
    await sleep(350);
    // The driver fills the name field, which leaves a focus ring in the capture.
    // No control is mid-interaction at this point, so drop focus first: the
    // screenshot then shows the resting UI instead of an automation artifact.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await sleep(120);
    // The true-size tiles loop through SMIL in real time (as does any playing
    // mark on the playback preview), so the same command captured different
    // frames from run to run. Park every SVG animation on time zero: the
    // generated preview then documents one reproducible phase of the loop.
    for (const svg of qa<SVGSVGElement>('svg')) {
      svg.pauseAnimations();
      svg.setCurrentTime(0);
    }
    const motionEditor = OPEN === 'motion' ? q('.dshml-custom-editor') : null;
    const screenshotResult: ScreenshotResult = {
      mode: 'screenshot',
      open: OPEN,
      decorated: {
        vendor: vendorMarkers().length,
        modelRows: qa('[data-dshml-model-row]').length,
        combobox: !!findComboboxFace(q<HTMLSelectElement>('.jrmgQW_addPanel select', root)),
        picker: !!findPicker(),
      },
      motionReady:
        OPEN !== 'motion'
          ? undefined
          : motionEditor !== null &&
            q('.dshml-motion-ready', motionEditor) !== null &&
            qa('.dshml-motion-thumb', motionEditor).length > 0 &&
            (() => {
              const save = q<HTMLButtonElement>('.dshml-custom-actions .dshml-custom-btn-primary', motionEditor);
              return save !== null && save.disabled === false;
            })(),
      framingApplied: customFraming,
      motionPaused,
      pageErrors,
      consoleIssues,
    };
    const pre = document.createElement('pre');
    pre.id = 'dshml-result';
    pre.textContent = JSON.stringify(screenshotResult, null, 2);
    pre.style.display = 'none';
    document.body.appendChild(pre);
  } else {
    /* ------------------------------ assertions ------------------------------ */

    // A thrown assertion step would otherwise leave the dumped DOM without a
    // result block, which tells the caller nothing. The watchdog publishes the
    // assertions completed so far plus the page errors when the regular write
    // never happens (thrown driver step or an exhausted virtual-time budget).
    const incomplete = (): void => {
      if (document.getElementById('dshml-result') !== null) return;
      add('driver completed all checks through disposal', true, false, pageErrors.at(-1) ?? 'timed out');
      const watchdogResult: VerifyResult = {
        ok: false,
        mode: 'verify',
        lang: config.lang,
        assertions,
        pageErrors,
        consoleIssues,
        mutateCalls: H.mutateCalls,
        setCalls: H.setCalls,
        slotRequests: H.slotRequests,
        injected: H.injected,
        overrides: H.overrides,
        vendorMarkers: [],
        modelRowMarkers: qa('[data-dshml-model-row]').length,
      };
      const pre = document.createElement('pre');
      pre.id = 'dshml-result';
      pre.dataset.watchdog = '1';
      pre.textContent = JSON.stringify(watchdogResult, null, 2);
      pre.style.display = 'none';
      document.body.appendChild(pre);
    };
    window.addEventListener('unhandledrejection', incomplete);
    window.setTimeout(incomplete, 90000);

    /* ------------- motion-studio paint/encode probe (structural) ------------ */
    // These counters are what turn the plan's "no encoding inside the drag
    // window" promise into a gate: the sampler moved its WebP encoding to
    // `toBlob` and then to an inline worker, so the probe counts all three ways
    // a painted canvas can leave the page (synchronous data URL, async blob, and
    // the worker's ImageBitmap message) plus the still object URLs the cropper
    // receives. They are call counters, not timings: absolute milliseconds are
    // tracked by the manual `verify:motion-perf` probe instead.
    const canvasPrototype = HTMLCanvasElement.prototype;
    const nativeCanvasDataUrl = canvasPrototype.toDataURL;
    const nativeCanvasToBlob = canvasPrototype.toBlob;
    const nativeWorkerPostMessage = Worker.prototype.postMessage;
    const nativeCreateObjectUrl = URL.createObjectURL;
    const nativeRevokeObjectUrl = URL.revokeObjectURL;
    const canvasEncodes: Array<{ api: 'toDataURL' | 'toBlob' | 'worker'; width: number; height: number }> = [];
    const liveStillUrls = new Set<string>();
    canvasPrototype.toDataURL = function patchedToDataUrl(type?: string, quality?: number): string {
      canvasEncodes.push({ api: 'toDataURL', width: this.width, height: this.height });
      return nativeCanvasDataUrl.call(this, type, quality);
    };
    canvasPrototype.toBlob = function patchedToBlob(callback: BlobCallback, type?: string, quality?: number): void {
      canvasEncodes.push({ api: 'toBlob', width: this.width, height: this.height });
      nativeCanvasToBlob.call(this, callback, type, quality);
    };
    Worker.prototype.postMessage = function patchedPostMessage(
      this: Worker,
      message: unknown,
      transfer?: Transferable[],
    ): void {
      const bitmap = (message as { bitmap?: { width?: unknown; height?: unknown } } | null | undefined)?.bitmap;
      if (
        bitmap !== undefined &&
        bitmap !== null &&
        typeof bitmap.width === 'number' &&
        typeof bitmap.height === 'number'
      ) {
        canvasEncodes.push({ api: 'worker', width: bitmap.width, height: bitmap.height });
      }
      if (transfer === undefined) (nativeWorkerPostMessage as (value: unknown) => void).call(this, message);
      else (nativeWorkerPostMessage as (value: unknown, list: Transferable[]) => void).call(this, message, transfer);
    } as Worker['postMessage'];
    URL.createObjectURL = function patchedCreateObjectUrl(blob: Blob): string {
      const url = nativeCreateObjectUrl.call(URL, blob);
      if (typeof blob.type === 'string' && blob.type.startsWith('image/')) liveStillUrls.add(url);
      return url;
    };
    URL.revokeObjectURL = function patchedRevokeObjectUrl(url: string): void {
      nativeRevokeObjectUrl.call(URL, url);
      liveStillUrls.delete(url);
    };

    /** The fixture's source is 32×32, so the still work canvas is exactly that. */
    const stillEncodes = (): Array<{ api: string; width: number; height: number }> =>
      canvasEncodes.filter((record) => record.width === 32 && record.height === 32);
    /**
     * Classify one encode by canvas size: the atlas is `frames × edge` wide and
     * `edge` high (128 in the fixture), the poster is one edge square, and the 48
     * px timeline thumbnails or the 32 px still fall outside both.
     */
    const encodeSnapshot = (): {
      atlas: number;
      atlasSync: number;
      poster: number;
      still: number;
      stillSync: number;
      stillWidth: number;
      stillHeight: number;
    } => {
      const atlas = canvasEncodes.filter((record) => record.height === 128 && record.width > 128);
      const poster = canvasEncodes.filter((record) => record.width === 128 && record.height === 128);
      const still = stillEncodes();
      const lastStill = still[still.length - 1];
      return {
        atlas: atlas.length,
        atlasSync: atlas.filter((record) => record.api === 'toDataURL').length,
        poster: poster.length,
        still: still.length,
        stillSync: still.filter((record) => record.api === 'toDataURL').length,
        stillWidth: lastStill === undefined ? 0 : lastStill.width,
        stillHeight: lastStill === undefined ? 0 : lastStill.height,
      };
    };
    const resetEncodeProbe = (): void => {
      canvasEncodes.length = 0;
    };
    /** One pointer event placed at `fraction` of the timeline track. */
    const pointerAt = (track: HTMLElement, fraction: number): PointerEventInit => {
      const rect = track.getBoundingClientRect();
      return {
        clientX: rect.left + rect.width * fraction,
        clientY: rect.top + rect.height / 2,
        pointerId: 1,
        isPrimary: true,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true,
      };
    };

    add(
      'fixture: the browser allows motion for the playback checks',
      true,
      window.matchMedia('(prefers-reduced-motion: no-preference)').matches,
    );
    add(
      'fixture: settings dialog root present',
      true,
      !!root,
      root ? describeNode(root) : 'missing [data-shortcut-modal="settings"]',
    );
    add(
      'fixture: three saved provider rows (account + official + declared) and three model rows',
      true,
      rowCards.length === config.providerRows && modelRows.length === config.modelRows,
      'provider rows=' + rowCards.length + ', model rows=' + modelRows.length,
    );

    add(
      'DSH ' + fixtureHost.version + ' exposes its own directory service and model selectors',
      true,
      fixtureHost.template === 'shared'
        ? !!q('#dshml-fixture-auxiliary') && sharedPicker?.listeners.size === 1
        : !q('#dshml-fixture-auxiliary') &&
            !('catalogState' in modelDirectories) &&
            !('pickerGroups' in modelDirectories),
    );

    const domProbe = globalThis.__dshModelLogos?.inspectDom();
    add(
      'the read-only DOM probe reports the current Settings targets and directory capability',
      true,
      domProbe?.settingsModels === true &&
        domProbe.providerNames === config.providerRows + 1 &&
        domProbe.modelRows === config.modelRows &&
        domProbe.providerSelect &&
        domProbe.sharedPicker === (fixtureHost.template === 'shared') &&
        domProbe.auxiliaryChoices === 0,
      JSON.stringify(domProbe),
    );

    // The first decoration pass runs synchronously inside `apply()`. If it were
    // deferred to a timer (as it used to be), an already-open dialog — an HMR
    // reload, or the fixture — would paint at least one frame with no seats and
    // then shift every row's text sideways when the seats arrived.
    add(
      'apply() decorates synchronously: the seats exist before any timer can run',
      true,
      seatsAtApply > 0 && modelSeatsAtApply === config.modelRows,
      'provider-name seats=' + seatsAtApply + ', model-row seats=' + modelSeatsAtApply + '/' + config.modelRows,
    );

    // The reported flash happens when Settings is opened after the plugin has been
    // running: the shell mounts the dialog into the body, and the decorator only
    // learns about it from the MutationObserver. Mount the undecorated fixture clone
    // the way React would (in its own task) and require the seats before the next
    // task — a debounced pass would let the browser paint the bare dialog first.
    let mountProbe: { seats: number; modelSeats: number } | null = null;
    if (pristineSettingsRoot !== null && root !== null && root.parentElement !== null) {
      const dialogParent = root.parentElement;
      const nextSibling = root.nextSibling;
      root.remove();
      dialogParent.insertBefore(pristineSettingsRoot, nextSibling);
      await new Promise<void>((done) => {
        setTimeout(done, 0);
      });
      mountProbe = {
        seats: qa('[data-dshml-seat="1"]', pristineSettingsRoot).length,
        modelSeats: qa('[data-dshml-kind="model"]', pristineSettingsRoot).length,
      };
      // Swap the live, already-decorated dialog back for the remaining probes.
      pristineSettingsRoot.remove();
      dialogParent.insertBefore(root, nextSibling);
      await new Promise<void>((done) => {
        setTimeout(done, 0);
      });
    }
    add(
      'a dialog mounted after the plugin starts is seated before the next task',
      true,
      mountProbe !== null && mountProbe.seats > 0 && mountProbe.modelSeats === config.modelRows,
      mountProbe === null
        ? 'no pristine dialog clone to mount'
        : 'provider-name seats=' +
            mountProbe.seats +
            ', model-row seats=' +
            mountProbe.modelSeats +
            '/' +
            config.modelRows,
    );

    // Give the decorator's async directory fetch time to land. It no longer needs
    // an observer debounce: the catalogue subscription paints the open dialog
    // synchronously, so the marks replace the reserved seats in the same frame.
    await waitFor(() => vendorMarkers().length > 0, 6000);
    await sleep(150);

    // The decorator re-runs on a MutationObserver over document.body, and writing
    // into its inserted nodes is a mutation as well. An unconditional re-write
    // would feed the observer and re-decorate forever: the marks flash in devtools
    // and a timer runs ~25 times a second for as long as the page is open. A
    // settled page must stay quiet.
    const settleProbe = await (async (): Promise<{ inserted: number; other: number }> => {
      let inserted = 0;
      let other = 0;
      const probe = new MutationObserver((records) => {
        for (const record of records) {
          const target = record.target;
          if (target instanceof Element && target.closest('[data-dshml-owner="1"]') !== null) inserted += 1;
          else other += 1;
        }
      });
      probe.observe(document.body, { childList: true, subtree: true });
      await sleep(500);
      probe.disconnect();
      return { inserted, other };
    })();
    add(
      'decoration settles: no inserted mark is rewritten while the page is idle',
      true,
      settleProbe.inserted === 0,
      'self-writes=' + settleProbe.inserted + ', other mutations=' + settleProbe.other + ' in 500ms',
    );

    // Other settings pages and third-party footer contributions can repeat the
    // same model row markup, field labels and provider ids as the Models page.
    const footerOutlet = q('[data-slot="settings.models.footer"]', root);
    const foreignControls = document.createElement('div');
    foreignControls.innerHTML = `<ul><li><div class="test_rowHead"><span class="test_rowIdentity">
      <span class="test_rowName">anthropic</span></span></div></li></ul>
      <div class="test_modelEntry"><div class="test_modelRow"><label><input aria-label="Model ID 1"></label></div></div>
      <select><option value="openai">openai</option></select>`;
    footerOutlet?.parentElement?.before(foreignControls);
    const contributedControls = foreignControls.cloneNode(true) as HTMLElement;
    footerOutlet?.append(contributedControls);
    await sleep(0);
    add(
      'only the built-in Models controls receive decorations',
      true,
      foreignControls.isConnected &&
        contributedControls.isConnected &&
        [foreignControls, contributedControls].every(
          (node) => node.querySelector('[data-dshml-owner], [data-dshml-model-row], [data-dshml-hidden]') === null,
        ),
    );
    foreignControls.remove();
    contributedControls.remove();

    // Ignoring the decorator's own records must not swallow page mutations: when
    // React removes an inserted mark it has to come back on the next pass.
    const lostMarker = vendorMarkers()[0] ?? null;
    const lostParent = lostMarker !== null ? lostMarker.parentElement : null;
    const lostProvider = lostMarker !== null ? lostMarker.getAttribute('data-dshml-vendor') : null;
    lostMarker?.remove();
    const restoredMarker =
      lostParent !== null && lostProvider !== null
        ? await waitFor(() => q('[data-dshml-vendor="' + lostProvider + '"]', lostParent), 3000)
        : null;
    add(
      'a page mutation still wakes the decorator (removed vendor mark is re-inserted)',
      true,
      restoredMarker !== null,
      restoredMarker !== null ? 'restored ' + describeNode(restoredMarker) : 'the removed marker did not come back',
    );

    // The observer pass is synchronous. A page mutation inside the open dialog is
    // decorated from the MutationObserver callback — a microtask, i.e. before the
    // next macrotask and therefore before the browser paints that frame. If the
    // pass were still deferred by the 40ms debounce, the seat would still be
    // missing when this 0ms timer fires (and the row text would move on screen).
    const immediateRow = q<HTMLElement>('[data-dshml-model-row="1"]', root);
    const immediateSeat = immediateRow ? q<HTMLButtonElement>('.dshml-model-icon-btn', immediateRow) : null;
    immediateSeat?.remove();
    await new Promise<void>((done) => {
      setTimeout(done, 0);
    });
    const immediateRestored = immediateRow ? q<HTMLButtonElement>('.dshml-model-icon-btn', immediateRow) : null;
    add(
      'page mutations are decorated in the observer callback, before the next task',
      true,
      immediateRestored !== null,
      immediateRestored !== null
        ? 'seat restored in the observer microtask (no timer wait)'
        : 'seat still missing one task after the mutation (the pass is still debounced)',
    );

    // The model-row icon seat is what reserves the 22px column: if page state
    // removes it, the decorator has to put it back, otherwise the row's inputs
    // jump sideways the next time an icon renders.
    const seatRow = q<HTMLElement>('[data-dshml-model-row="1"]', root);
    const seatButton = seatRow ? q<HTMLButtonElement>('.dshml-model-icon-btn', seatRow) : null;
    seatButton?.remove();
    const restoredSeat = seatRow
      ? await waitFor(() => q<HTMLButtonElement>('.dshml-model-icon-btn', seatRow), 3000)
      : null;
    const restoredSeatBox = restoredSeat ? restoredSeat.getBoundingClientRect() : null;
    add(
      'the 22px model-row icon seat is re-inserted when page state drops it',
      true,
      restoredSeat !== null &&
        restoredSeatBox !== null &&
        Math.round(restoredSeatBox.width) === 22 &&
        Math.round(restoredSeatBox.height) === 22,
      restoredSeatBox !== null
        ? 'restored ' + describeNode(restoredSeat) + ' seat ' + Math.round(restoredSeatBox.width) + 'px'
        : 'the removed icon seat did not come back',
    );

    const pluginNavRow = navRows.find((row) => row.button.dataset.fixtureSectionId === 'model-logos');
    const pluginNavIcon =
      pluginNavRow === undefined
        ? null
        : await waitFor(() => q<SVGSVGElement>('[data-slot-item] svg', pluginNavRow.outlet), 4000);
    add(
      'the Model icons nav outlet renders one contributed glyph in place of the gear',
      true,
      H.slotRequests.includes(navIconSlot) &&
        pluginNavRow !== undefined &&
        pluginNavIcon !== null &&
        pluginNavIcon.querySelectorAll('rect').length === 4 &&
        pluginNavRow.button.querySelectorAll('svg').length === 1 &&
        !pluginNavRow.fallback.isConnected,
      pluginNavRow?.outlet.innerHTML ?? 'no Model icons nav outlet',
    );
    const otherNavRows = navRows.filter((row) => row !== pluginNavRow);
    add(
      'the other Settings nav outlets keep their shell glyphs',
      true,
      otherNavRows.length > 0 &&
        otherNavRows.every((row) => row.outlet.firstElementChild === row.fallback && visible(row.fallback)),
      'visible fallbacks=' + otherNavRows.filter((row) => visible(row.fallback)).length + '/' + otherNavRows.length,
    );
    const navIconBox = pluginNavIcon?.getBoundingClientRect();
    const navButton = pluginNavRow?.button;
    navButton?.style.setProperty('color', 'rgb(29, 74, 119)');
    const outlinedTile = pluginNavIcon?.querySelector('rect[stroke="currentColor"]');
    const filledTile = pluginNavIcon?.querySelector('rect[fill="currentColor"]');
    const tileStroke =
      outlinedTile === undefined || outlinedTile === null ? null : getComputedStyle(outlinedTile).stroke;
    const tileFill = filledTile === undefined || filledTile === null ? null : getComputedStyle(filledTile).fill;
    navButton?.style.removeProperty('color');
    add(
      'the Settings nav glyph occupies 16×16px and inherits the button colour',
      true,
      visible(pluginNavIcon) &&
        navIconBox?.width === 16 &&
        navIconBox.height === 16 &&
        tileStroke === 'rgb(29, 74, 119)' &&
        tileFill === tileStroke,
      JSON.stringify({ width: navIconBox?.width, height: navIconBox?.height, tileStroke, tileFill }),
    );
    add(
      'the Settings nav button preserves the localized accessible name',
      true,
      text(navButton) === '模型图标' &&
        pluginNavRow?.outlet.parentElement?.getAttribute('aria-hidden') === 'true' &&
        pluginNavIcon?.getAttribute('aria-hidden') === 'true',
      'label="' + text(navButton) + '"',
    );

    // The DeepSeek account row: the page renders the localized `deepSeekAccount`
    // copy ("DeepSeek 账号"), not the directory display name ("DeepSeek Account"),
    // so only the display-name alias can resolve it. It has no Edit/Delete button
    // (the page suppresses Edit for the account route and it is not removable),
    // yet the vendor mark must still land before its row name.
    const accountRow = findProviderRow(config.accountProvider.displayName);
    const accountName = accountRow ? q('.jrmgQW_rowName', accountRow) : null;
    const accountMarker =
      (accountName
        ? qa('[data-dshml-vendor="' + config.accountProvider.id + '"]', accountRow).filter(
            (marker) => marker.parentElement === accountName.parentElement,
          )[0]
        : null) ?? null;
    add(
      'vendor logo before localized account row name (deepseek-account alias)',
      true,
      !!accountMarker && !!q('svg', accountMarker) && isBefore(accountMarker, accountName),
      accountMarker
        ? 'marker ' + describeNode(accountMarker) + ' precedes ' + describeNode(accountName)
        : 'no [data-dshml-vendor="' +
            config.accountProvider.id +
            '"] beside "' +
            config.accountProvider.displayName +
            '"; row buttons=' +
            (accountRow ? qa('button[aria-label]', accountRow).length : 'row missing'),
    );

    const officialRow = findProviderRow(config.officialProvider.displayName);
    const officialName = officialRow ? q('.jrmgQW_rowName', officialRow) : null;
    const rowMarker =
      (officialName
        ? qa('[data-dshml-vendor="' + config.officialProvider.id + '"]', officialRow).filter(
            (marker) => marker.parentElement === officialName.parentElement,
          )[0]
        : null) ?? null;
    add(
      'vendor logo before official provider row name (' + config.officialProvider.displayName + ')',
      true,
      !!rowMarker && !!q('svg', rowMarker) && isBefore(rowMarker, officialName),
      rowMarker
        ? 'marker ' + describeNode(rowMarker) + ' precedes ' + describeNode(officialName)
        : 'no [data-dshml-vendor="' +
            config.officialProvider.id +
            '"] beside .jrmgQW_rowName; markers=' +
            JSON.stringify(qa('[data-dshml-vendor]').map((node) => node.getAttribute('data-dshml-vendor'))),
    );
    if (rowMarker) {
      const box = rowMarker.getBoundingClientRect();
      add(
        'vendor mark is drawn at the shared 22px base',
        false,
        Math.round(box.width) === 22 && Math.round(box.height) === 22,
        'marker box ' + Math.round(box.width) + '×' + Math.round(box.height) + 'px',
      );
    }

    const editorTitle = officialRow ? q('.jrmgQW_editorHeader .jrmgQW_editorTitle', officialRow) : null;
    const titleMarker =
      (editorTitle
        ? qa('[data-dshml-vendor="' + config.officialProvider.id + '"]', officialRow).filter(
            (marker) => marker.parentElement === editorTitle.parentElement && isBefore(marker, editorTitle),
          )[0]
        : null) ?? null;
    add(
      'vendor logo before the provider editor title',
      true,
      !!titleMarker && !!q('svg', titleMarker),
      titleMarker
        ? 'marker ' + describeNode(titleMarker) + ' precedes ' + describeNode(editorTitle)
        : 'editor title ' + describeNode(editorTitle) + ' has no preceding vendor marker',
    );

    const customRow = findProviderRow(config.customProvider.displayName);
    add(
      'no vendor logo on the hand-declared provider (' + config.customProvider.id + ')',
      true,
      !!customRow &&
        qa('[data-dshml-vendor]', customRow).length === 0 &&
        qa('[data-dshml-vendor="' + config.customProvider.id + '"]').length === 0,
      customRow
        ? 'markers inside custom row=' + qa('[data-dshml-vendor]', customRow).length
        : 'custom provider row not found',
    );
    // The name seat is not a logo: a declared provider keeps the reserved 22px
    // width (so names line up) but never gets an invented vendor mark.
    const customSeat = customRow ? q<HTMLElement>('[data-dshml-seat="1"]', customRow) : null;
    const customSeatBox = customSeat ? customSeat.getBoundingClientRect() : null;
    add(
      'hand-declared provider keeps the empty 22px name seat (reserved width, no logo)',
      true,
      customSeat !== null &&
        customSeat.getAttribute('data-dshml-vendor') === null &&
        q('svg', customSeat) === null &&
        customSeatBox !== null &&
        Math.round(customSeatBox.width) === 22,
      customSeatBox !== null
        ? 'seat ' +
            Math.round(customSeatBox.width) +
            'px, vendor attr=' +
            String(customSeat?.getAttribute('data-dshml-vendor'))
        : 'no [data-dshml-seat] inside the custom provider row',
    );

    /* ------------------- provider-icon seats (configurable) ------------------ */
    // The seat is not just a drawing slot any more: it is the control that opens
    // the provider-scope picker. Three states are pinned here, and each one is a
    // distinct regression: an unresolved seat that writes under a guessed route
    // id, a declared seat that cannot be configured at all, and a mark that
    // ignores the stored override.

    const officialSeat = seatBefore(officialName);
    const officialSeatState = seatState(officialSeat);
    add(
      'provider-name seat is a 22×22 type=button owned by the plugin',
      true,
      officialSeatState !== null &&
        officialSeatState.tag === 'button' &&
        officialSeatState.type === 'button' &&
        officialSeatState.owner === '1' &&
        officialSeatState.cls.split(/\s+/).includes('dshml-insert') &&
        officialSeatState.cls.split(/\s+/).includes('dshml-vendor') &&
        officialSeatState.cls.split(/\s+/).includes('dshml-vendor-btn') &&
        officialSeatState.box !== null &&
        officialSeatState.box.width === 22 &&
        officialSeatState.box.height === 22,
      seatSummary(officialSeatState),
    );
    add(
      'official provider seat carries its vendor mark and identity',
      true,
      officialSeatState !== null &&
        officialSeatState.hasSvg &&
        officialSeatState.vendor === config.officialProvider.id &&
        officialSeatState.seatProvider === config.officialProvider.id &&
        officialSeatState.disabled === false &&
        officialSeatState.ariaHidden === 'false' &&
        officialSeatState.tabIndex === null,
      seatSummary(officialSeatState) +
        ', preceded-by-name=' +
        String(isBefore(officialSeat, officialName)) +
        ', editor-title-seat=' +
        seatSummary(seatState(seatBefore(editorTitle))),
    );
    add(
      'official provider seat precedes the row name and the editor title',
      true,
      isBefore(officialSeat, officialName) && isBefore(seatBefore(editorTitle), editorTitle),
      'row seat=' +
        String(isBefore(officialSeat, officialName)) +
        ', title seat=' +
        String(isBefore(seatBefore(editorTitle), editorTitle)),
    );

    // A hand-declared provider has an identity but no automatic mark. That seat
    // must stay empty yet clickable: choosing an icon for it is the whole point,
    // so disabling it would make the case that needs the picker most unreachable.
    const declaredSeat = seatBefore(customRow ? q('.jrmgQW_rowName', customRow) : null);
    const declaredSeatState = seatState(declaredSeat);
    add(
      'declared provider seat is an empty but clickable seat with its identity',
      true,
      declaredSeatState !== null &&
        declaredSeatState.seatProvider === config.customProvider.id &&
        declaredSeatState.vendor === null &&
        !declaredSeatState.hasSvg &&
        declaredSeatState.innerHTML === '' &&
        declaredSeatState.cls.split(/\s+/).includes('dshml-vendor-empty') &&
        declaredSeatState.box !== null &&
        declaredSeatState.box.width === 22 &&
        declaredSeatState.box.height === 22 &&
        seatClickable(declaredSeatState),
      seatSummary(declaredSeatState),
    );

    // Before the directory resolves, the seat has no identity at all: it must be
    // inert. A live seat here would open a picker and write `providerIcons[?]`
    // under a route id the plugin only guessed.
    add(
      'seats reserved before the directory resolves are inert, not fake controls',
      true,
      unresolvedSeats.length > 0 &&
        unresolvedSeats.every(
          (seat) =>
            seat.type === 'button' &&
            seat.owner === '1' &&
            seat.disabled === true &&
            seat.tabIndex === '-1' &&
            seat.ariaHidden === 'true' &&
            seat.vendor === null &&
            seat.seatProvider === null &&
            !seat.hasSvg &&
            seat.box === '22×22',
        ),
      'seats=' +
        unresolvedSeats.length +
        ' ' +
        JSON.stringify(
          unresolvedSeats.map((seat) => ({
            on: seat.label,
            disabled: seat.disabled,
            tabindex: seat.tabIndex,
            ariaHidden: seat.ariaHidden,
            box: seat.box,
          })),
        ),
    );

    // The `providerIcons` document does not exist in the settings mirror until the
    // first provider override is written: the assertion below proves the write
    // creates that top-level field through the generic path rather than reading a
    // field the harness pre-seeded.
    add(
      'providerIcons is absent until the first provider write',
      true,
      !Object.prototype.hasOwnProperty.call(settingsValue, 'providerIcons'),
      'settings fields=' + JSON.stringify(Object.keys(settingsValue)),
    );

    // Clicking the official seat opens the provider-scope picker. The provider
    // scope is distinguishable from the model scope by its title and, crucially,
    // by its subtitle: one channel identity (`name · routeId`) and never a model
    // id, which is what makes the write unambiguous.
    const providerWriteStart = H.mutateCalls.length;
    const officialMarkBefore = officialSeatState !== null ? officialSeatState.innerHTML : '';
    let providerPicker: HTMLElement | null = null;
    if (officialSeat !== null) {
      officialSeat.click();
      providerPicker = await waitFor(() => {
        const candidate = findPicker();
        if (candidate === null) return null;
        const title = pickerTitle(candidate);
        return title.indexOf('选择厂商图标') >= 0 || title.indexOf('Choose vendor icon') >= 0 ? candidate : null;
      }, 5000);
    }
    add(
      'clicking the official provider seat opens the provider-scope picker',
      true,
      providerPicker !== null,
      providerPicker !== null
        ? 'root ' + describeNode(providerPicker) + ' title "' + pickerTitle(providerPicker) + '"'
        : 'no provider-scope picker after clicking ' +
            describeNode(officialSeat) +
            '; open title=' +
            JSON.stringify(pickerTitle(findPicker())),
    );
    if (providerPicker !== null) {
      const pickerNode = providerPicker;
      const vendorTab = pickerTab(pickerNode, 'vendor');
      const subtitleNode = q('.dshml-picker-subtitle', pickerNode);
      const subtitle = text(subtitleNode);
      add(
        'provider picker names the channel (name + route id) and no model id',
        true,
        subtitle.indexOf(config.officialProvider.id) >= 0 &&
          subtitle.indexOf(config.officialProvider.displayName) >= 0 &&
          subtitle.indexOf(config.firstModel.modelId) < 0 &&
          subtitle.indexOf('·') >= 0,
        'subtitle "' + subtitle + '" (must not contain "' + config.firstModel.modelId + '")',
      );
      // The provider picker still offers the full brand set: the write has to be
      // possible from the empty declared seat as much as from an official one.
      add(
        'provider picker opens on the vendor tab',
        true,
        vendorTab?.getAttribute('aria-selected') === 'true' &&
          pickerPanel(pickerTab(pickerNode, 'model'))?.hidden === true &&
          pickerPanel(pickerTab(pickerNode, 'custom'))?.hidden === true,
        pickerTitle(pickerNode),
      );
      const customPanel = await openPickerCustomTab(pickerNode);
      add(
        'the provider picker offers New in its Custom tab',
        true,
        customPanel !== null && visible(q('.dshml-picker-create', customPanel)),
        'panel=' + describeNode(customPanel),
      );
      vendorTab?.click();
      await waitFor(() => vendorTab?.getAttribute('aria-selected') === 'true', 2000);
      const providerBrandOption = findPickerOption(pickerNode, 'OpenAI');
      add(
        'provider picker offers brand options to pick from',
        true,
        providerBrandOption !== null && providerBrandOption.classList.contains('dshml-picker-option'),
        providerBrandOption !== null
          ? 'found ' + describeNode(providerBrandOption)
          : 'no OpenAI option inside the provider picker',
      );
      if (providerBrandOption !== null) {
        clickable(providerBrandOption).click();
        const providerWrite = await waitFor(
          () => dshmlProviderOp(config.officialProvider.id, 'set', providerWriteStart),
          5000,
        );
        const writePath =
          providerWrite !== null && Array.isArray(providerWrite.path) ? (providerWrite.path as unknown[]) : null;
        add(
          'picking a brand in the provider picker writes providerIcons[provider] through configForms.mutate',
          true,
          writePath !== null &&
            writePath.length === 2 &&
            writePath[0] === 'providerIcons' &&
            writePath[1] === config.officialProvider.id &&
            typeof providerWrite?.value === 'string' &&
            providerWrite.value !== '' &&
            providerWrite.value !== 'none',
          providerWrite !== null
            ? 'op=' + JSON.stringify(providerWrite)
            : 'mutate calls=' + JSON.stringify(H.mutateCalls.slice(providerWriteStart)),
        );
        add(
          'picked provider brand key is OpenAI and lands in the settings document',
          true,
          providerWrite?.value === 'openai' && dshmlProviderIconsDoc()[config.officialProvider.id] === 'openai',
          'providerIcons=' + JSON.stringify(dshmlProviderIconsDoc()),
        );
      }
      const providerClosed = await waitFor(() => !pickerNode.isConnected || !visible(pickerNode), 4000);
      add(
        'provider picker closes after a successful write and the seat repaints',
        true,
        !!providerClosed,
        providerClosed ? 'modal removed' : 'provider modal still visible',
      );
    }

    // The seat must show the stored override, not the automatic artwork: the
    // `dshml-vendor-custom` marker is set exactly when the resolution came from
    // `providerIcons`, so this cannot pass by simply repainting the same mark.
    const repaintedSeat = await waitFor(() => {
      const state = seatState(seatBefore(officialName));
      if (state === null) return null;
      return state.innerHTML !== officialMarkBefore && state.cls.split(/\s+/).includes('dshml-vendor-custom')
        ? state
        : null;
    }, 4000);
    add(
      'provider seat repaints from the stored override after the picker write',
      true,
      repaintedSeat !== null &&
        repaintedSeat.hasSvg &&
        repaintedSeat.vendor === config.officialProvider.id &&
        repaintedSeat.seatProvider === config.officialProvider.id,
      repaintedSeat !== null
        ? seatSummary(repaintedSeat) +
            ' (was ' +
            officialMarkBefore.length +
            ' bytes, now ' +
            repaintedSeat.innerHTML.length +
            ')'
        : 'seat markup did not change from ' + officialMarkBefore.length + ' bytes',
    );

    // An explicit `none` must win over the automatic vendor mark while keeping the
    // seat clickable — the user has to be able to undo it from the same control.
    form.mutate([{ op: 'set', path: ['providerIcons', config.officialProvider.id], value: 'none' }]);
    const clearedSeat = await waitFor(() => {
      const state = seatState(seatBefore(officialName));
      return state !== null && !state.hasSvg ? state : null;
    }, 4000);
    add(
      'providerIcons[provider]="none" hides the mark but keeps the seat clickable',
      true,
      clearedSeat !== null &&
        clearedSeat.vendor === null &&
        clearedSeat.innerHTML === '' &&
        clearedSeat.seatProvider === config.officialProvider.id &&
        seatClickable(clearedSeat) &&
        clearedSeat.box !== null &&
        clearedSeat.box.width === 22 &&
        clearedSeat.box.height === 22,
      seatSummary(clearedSeat),
    );

    // Unsetting restores the automatic official mark, which is what the row showed
    // before any override existed.
    form.mutate([{ op: 'unset', path: ['providerIcons', config.officialProvider.id] }]);
    const providerSeatRestored = await waitFor(() => {
      const state = seatState(seatBefore(officialName));
      return state !== null && state.hasSvg && state.vendor === config.officialProvider.id ? state : null;
    }, 4000);
    add(
      'unsetting providerIcons[provider] restores the official vendor mark',
      true,
      providerSeatRestored !== null &&
        providerSeatRestored.seatProvider === config.officialProvider.id &&
        !providerSeatRestored.cls.split(/\s+/).includes('dshml-vendor-custom'),
      seatSummary(providerSeatRestored),
    );

    // The declared provider is configurable too — this is the case the empty seat
    // exists for: `providerIcons['<declared>']='qwen'` has to draw a real mark on
    // it, and clearing it has to return to an empty (still clickable) seat.
    form.mutate([{ op: 'set', path: ['providerIcons', config.customProvider.id], value: 'qwen' }]);
    const declaredMarked = await waitFor(() => {
      const state = seatState(seatBefore(customRow ? q('.jrmgQW_rowName', customRow) : null));
      return state !== null && state.hasSvg && state.vendor === config.customProvider.id ? state : null;
    }, 4000);
    add(
      'declared provider accepts a configured mark (providerIcons[volcengine]="qwen")',
      true,
      declaredMarked !== null &&
        declaredMarked.seatProvider === config.customProvider.id &&
        declaredMarked.cls.split(/\s+/).includes('dshml-vendor-custom') &&
        seatClickable(declaredMarked) &&
        declaredMarked.vendor === config.customProvider.id,
      seatSummary(declaredMarked),
    );
    form.mutate([{ op: 'unset', path: ['providerIcons', config.customProvider.id] }]);
    const declaredCleared = await waitFor(() => {
      const state = seatState(seatBefore(customRow ? q('.jrmgQW_rowName', customRow) : null));
      return state !== null && !state.hasSvg && state.seatProvider === config.customProvider.id ? state : null;
    }, 4000);
    add(
      'clearing the declared override returns to the empty but clickable seat',
      true,
      declaredCleared !== null &&
        declaredCleared.vendor === null &&
        declaredCleared.innerHTML === '' &&
        seatClickable(declaredCleared) &&
        declaredCleared.box !== null &&
        declaredCleared.box.width === 22,
      seatSummary(declaredCleared),
    );

    const select = q<HTMLSelectElement>('.jrmgQW_addPanel select', root);
    const optionPollution = select
      ? qa<HTMLOptionElement>('option', select).filter(
          (option) => option.children.length > 0 || qa('[data-dshml-vendor]', option).length > 0,
        )
      : [];
    add(
      'no decoration inserted inside native <select> options',
      true,
      !!select && optionPollution.length === 0 && qa('[data-dshml-vendor]', select || root).length === 0,
      optionPollution.length === 0
        ? 'options untouched'
        : 'polluted options: ' + optionPollution.map((option) => option.value).join(', '),
    );

    // The 0.2.2-alpha.3+ Models page wraps each input in the host's column-flex
    // `.modelField` label, so the decorated row is that label (the model-ID field)
    // and the seat becomes a flex sibling of the input. The five-track row grid
    // around it is left untouched.
    const fieldRows = qa<HTMLElement>('.jrmgQW_modelEntry [data-dshml-model-row="1"]', root);
    const rowStates = fieldRows.map((field, index) => {
      const first = field.firstElementChild;
      const button =
        first !== null && first.classList.contains('dshml-model-icon-btn') ? first : q('.dshml-model-icon-btn', field);
      const mark = button ? q('.dshml-model-mark', button) : null;
      const idInput = q<HTMLInputElement>('input[aria-label^="模型 ID"]', field);
      return {
        index,
        field,
        first,
        marked: field.getAttribute('data-dshml-model-row') === '1',
        button,
        idInput,
        childCount: field.children.length,
        hasSvg: !!mark && !!q('svg', mark),
        placeholder: !!button && !!q('.dshml-model-placeholder', button),
        ariaLabel: button ? button.getAttribute('aria-label') || '' : '',
      };
    });
    add(
      'model-logo buttons lead the model-ID field on all three model rows',
      true,
      rowStates.length === config.modelRows &&
        rowStates.every(
          (state) =>
            state.marked &&
            state.button !== null &&
            state.first === state.button &&
            state.idInput !== null &&
            state.childCount === 2 &&
            state.ariaLabel !== '',
        ),
      JSON.stringify(
        rowStates.map((state) => ({
          row: state.index + 1,
          first: state.first
            ? state.first.tagName.toLowerCase() +
              '.' +
              (typeof state.first.className === 'string' ? state.first.className.split(' ')[0] : '')
            : 'none',
          marked: state.marked,
          children: state.childCount,
          ariaLabel: state.ariaLabel,
        })),
      ),
    );
    add(
      'every model row shows a brand mark (heuristic initial icon, not the placeholder)',
      true,
      rowStates.length === config.modelRows && rowStates.every((state) => state.hasSvg && !state.placeholder),
      JSON.stringify(
        rowStates.map((state) => ({ row: state.index + 1, svg: state.hasSvg, placeholder: state.placeholder })),
      ),
    );
    const seatBoxes = rowStates.map((state) => {
      if (state.button === null) return 'missing';
      const box = state.button.getBoundingClientRect();
      return Math.round(box.width) + '×' + Math.round(box.height);
    });
    add(
      'each model row reserves a 22px icon seat (the mark never moves the text)',
      true,
      rowStates.length === config.modelRows && seatBoxes.every((value) => value === '22×22'),
      'seat boxes=' + JSON.stringify(seatBoxes),
    );
    const rowLayouts = fieldRows.map((field) => {
      const style = getComputedStyle(field);
      return style.display + '/' + style.flexDirection + '/' + style.alignItems;
    });
    add(
      'the model-ID field is a flex row so the icon seat sits beside the input',
      true,
      fieldRows.length === config.modelRows && rowLayouts.every((layout) => layout === 'flex/row/center'),
      'field layouts=' + JSON.stringify(rowLayouts),
    );

    // The mark and the model-ID input must share one horizontal centre line
    // even when the host's field sets `flex-direction:column`.
    const markInputPairs = fieldRows.map((field) => {
      const button = q<HTMLElement>('.dshml-model-icon-btn', field);
      const input = q<HTMLElement>('input[aria-label^="模型 ID"]', field);
      if (button === null || input === null) return null;
      const mark = button.getBoundingClientRect();
      const box = input.getBoundingClientRect();
      return {
        beside: mark.right <= box.left + 0.5,
        centreDelta: Math.abs(mark.top + mark.height / 2 - (box.top + box.height / 2)),
      };
    });
    add(
      'the model mark and the model-ID input sit on one horizontally centred line',
      true,
      markInputPairs.length === config.modelRows &&
        markInputPairs.every((pair) => pair !== null && pair.beside && pair.centreDelta <= 1),
      'mark/input pairs=' +
        JSON.stringify(
          markInputPairs.map((pair) =>
            pair === null ? 'missing' : { beside: pair.beside, centreDelta: pair.centreDelta },
          ),
        ),
    );

    // The host's Models CSS is installed by the renderer after the plugin's own
    // stylesheet and can also be more specific than the plugin's attribute
    // selector. Reproduce that cascade — a later, child-combinator column rule for
    // the field label — and require the tagged field to stay a row, then drop the
    // probe.
    const lateHostStyle = document.createElement('style');
    lateHostStyle.textContent = '.jrmgQW_modelRow .jrmgQW_modelField{display:flex;flex-direction:column;gap:6px}';
    document.head.appendChild(lateHostStyle);
    const lateLayouts = fieldRows.map((field) => {
      const style = getComputedStyle(field);
      return style.display + '/' + style.flexDirection + '/' + style.alignItems;
    });
    lateHostStyle.remove();
    add(
      'a later, more specific host field rule cannot stack the mark',
      true,
      fieldRows.length === config.modelRows && lateLayouts.every((layout) => layout === 'flex/row/center'),
      'late-host field layouts=' + JSON.stringify(lateLayouts),
    );

    // Mount the collapsed 0.2.3-alpha.3 row without any model-ID inputs. Its
    // summary click unfolds the row, while the adjacent host control does the
    // same through an accessible button. Keep the older row for the other probes.
    const legacyEntry = modelEntries[0];
    const foldedTemplate = q<HTMLTemplateElement>('#dshml-fixture-folded-model');
    const foldedEntry = foldedTemplate?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
    const foldedRow = foldedEntry ? q('.jrmgQW_modelRow', foldedEntry) : null;
    const summary = foldedRow ? q('.jrmgQW_modelSummary', foldedRow) : null;
    const id = summary ? q('.jrmgQW_modelSummaryId', summary) : null;
    const grip = foldedEntry ? q('.jrmgQW_modelGrip', foldedEntry) : null;
    const toggle = foldedRow ? q<HTMLButtonElement>('button[aria-expanded]', foldedRow) : null;
    const fields = foldedTemplate
      ? qa('.jrmgQW_modelField', foldedTemplate.content).map((field) => field.cloneNode(true) as HTMLElement)
      : [];
    if (legacyEntry && foldedEntry && foldedRow && summary && id && grip && toggle && fields.length === 2) {
      const pristineSummary = summary.cloneNode(true) as HTMLElement;
      let activeSummary = summary;
      const paintedMark = '.dshml-model-icon-btn .dshml-model-mark:not(.dshml-model-placeholder) svg';
      const summaryMark = () => q(paintedMark, activeSummary);
      const toggleModel = (): void => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!expanded));
        if (expanded) {
          foldedRow.removeAttribute('data-expanded');
          foldedEntry.prepend(grip);
          foldedEntry.setAttribute('draggable', 'true');
          activeSummary = pristineSummary.cloneNode(true) as HTMLElement;
          activeSummary.addEventListener('click', toggleModel);
          foldedRow.prepend(activeSummary);
          for (const field of fields) field.remove();
        } else {
          foldedRow.setAttribute('data-expanded', 'true');
          grip.remove();
          foldedEntry.removeAttribute('draggable');
          activeSummary.remove();
          foldedRow.prepend(...fields);
        }
      };
      summary.addEventListener('click', toggleModel);
      toggle.addEventListener('click', toggleModel);
      legacyEntry.replaceWith(foldedEntry);

      const foldedMark = await waitFor(summaryMark, 3000);
      const button = q<HTMLButtonElement>('.dshml-model-icon-btn', summary);
      const iconBox = button?.getBoundingClientRect();
      const idBox = id.getBoundingClientRect();
      const gripBox = grip.getBoundingClientRect();
      add(
        'the collapsed model row shows one logo between the drag grip and model ID',
        true,
        foldedMark !== null &&
          button?.nextElementSibling === id &&
          qa('.dshml-model-icon-btn', foldedEntry).length === 1 &&
          iconBox !== undefined &&
          gripBox.right <= iconBox.left &&
          iconBox.right <= idBox.left &&
          Math.abs(iconBox.top + iconBox.height / 2 - (idBox.top + idBox.height / 2)) <= 1,
        'icon=' + describeNode(button) + ', model=' + text(id),
      );

      button?.click();
      const foldedPicker = button ? await waitFor(findPicker, 3000) : null;
      const foldedSubtitle = foldedPicker ? text(q('.dshml-picker-subtitle', foldedPicker)) : '';
      add(
        'the collapsed model logo opens its picker without expanding the draggable row',
        true,
        foldedPicker !== null &&
          foldedSubtitle.includes(config.firstModel.providerId) &&
          foldedSubtitle.includes(config.firstModel.modelId) &&
          foldedSubtitle.includes(config.firstModel.displayName) &&
          toggle.getAttribute('aria-expanded') === 'false' &&
          foldedEntry.draggable,
        'picker subtitle=' + JSON.stringify(foldedSubtitle) + ', expanded=' + toggle.getAttribute('aria-expanded'),
      );
      if (foldedPicker) {
        q<HTMLButtonElement>('.dshml-picker-close', foldedPicker)?.click();
        await waitFor(() => findPicker() === null, 3000);
      }

      summary.click();
      const expandedMark = await waitFor(() => q(paintedMark, foldedRow.querySelector('.jrmgQW_modelField')), 3000);
      const expandedButton = expandedMark?.closest('button');
      const markRect = expandedButton?.getBoundingClientRect();
      const inputRect = foldedRow.querySelector('input[aria-invalid="true"]')?.getBoundingClientRect();
      const errorRect = foldedRow.querySelector('#rc1-model-id-error')?.getBoundingClientRect();
      add(
        'an RC1 validation message stays below the model ID and its icon',
        true,
        !!markRect &&
          !!inputRect &&
          !!errorRect &&
          markRect.right <= inputRect.left + 0.5 &&
          Math.abs(markRect.top + markRect.height / 2 - inputRect.top - inputRect.height / 2) <= 1 &&
          errorRect.top >= inputRect.bottom &&
          errorRect.width >= inputRect.width,
      );
      expandedButton?.click();
      const expandedPicker = expandedButton ? await waitFor(findPicker) : null;
      const expandedSubtitle = expandedPicker ? text(q('.dshml-picker-subtitle', expandedPicker)) : '';
      add(
        'Spanish RC1 editor fields open the picker for the saved provider, model ID and display name',
        true,
        [config.firstModel.providerId, config.firstModel.modelId, config.firstModel.displayName].every((part) =>
          expandedSubtitle.includes(part),
        ),
        expandedSubtitle,
      );
      if (expandedPicker) {
        q<HTMLButtonElement>('.dshml-picker-close', expandedPicker)?.click();
        await waitFor(() => findPicker() === null);
      }
      toggle.click();
      const collapsedAgain = await waitFor(summaryMark, 3000);
      add(
        'expanding and folding the row keeps a single icon in the active layout',
        true,
        expandedMark !== null &&
          collapsedAgain !== null &&
          qa('.dshml-model-icon-btn', foldedEntry).length === 1 &&
          toggle.getAttribute('aria-expanded') === 'false',
        'expanded icon=' + !!expandedMark + ', folded icon=' + !!collapsedAgain,
      );

      const activeId = q('.jrmgQW_modelSummaryId', activeSummary);
      activeId?.setAttribute('data-unnamed', 'true');
      if (activeId?.firstChild) activeId.firstChild.nodeValue = '模型 ID';
      const blankMark = await waitFor(() => q('.dshml-model-placeholder', activeSummary), 3000);
      add(
        'an unnamed collapsed row reserves a placeholder for its model logo',
        true,
        blankMark !== null && summaryMark() === null,
        'model=' + text(activeId) + ', placeholder=' + !!blankMark,
      );
      // RC1 keeps a visited catalog panel mounted (hidden) while a custom
      // draft is visible. Its select must never supply the custom row's route.
      const catalogPanel = select?.closest<HTMLElement>('[id$="-catalog-panel"]');
      const customPanel = document.createElement('div');
      customPanel.id = 'rc1-custom-panel';
      customPanel.innerHTML = `<div class="rc_editor"><div class="rc_fieldPair"><div class="rc_field">
        <input type="text" placeholder="acme-gateway" aria-label="ID del proveedor" value="my-gateway">
        </div></div><section class="rc_modelCatalog"><div class="rc_modelList"></div></section></div>`;
      const customModelEntry = foldedTemplate?.content.firstElementChild?.cloneNode(true);
      if (catalogPanel && customModelEntry) {
        catalogPanel.hidden = true;
        customPanel.querySelector('.rc_modelList')?.append(customModelEntry);
        catalogPanel.after(customPanel);
        const customButton = await waitFor(() => q<HTMLButtonElement>('.dshml-model-icon-btn', customPanel));
        customButton?.click();
        const customPicker = customButton ? await waitFor(findPicker) : null;
        const subtitle = customPicker ? text(q('.dshml-picker-subtitle', customPicker)) : '';
        add(
          'a custom draft keeps its own route beside the hidden catalog panel',
          true,
          subtitle.includes('my-gateway') && subtitle.includes(config.firstModel.modelId),
          subtitle,
        );
        if (customPicker) {
          q<HTMLButtonElement>('.dshml-picker-close', customPicker)?.click();
          await waitFor(() => findPicker() === null);
        }
        customPanel.remove();
        catalogPanel.hidden = false;
      } else {
        add('the RC1 add panels can mount side by side', true, false);
      }
      foldedEntry.replaceWith(legacyEntry);
    } else {
      add('the collapsed model fixture can replace a legacy row', true, false, 'row, fields or template missing');
    }

    const selectHiddenOk = ((): boolean => {
      if (!select) return false;
      const style = getComputedStyle(select);
      const opacityHidden = Number(style.opacity) === 0 || parseFloat(style.height) === 0;
      return (
        select.getAttribute('aria-hidden') === 'true' &&
        select.tabIndex === -1 &&
        style.position === 'absolute' &&
        style.pointerEvents === 'none' &&
        opacityHidden
      );
    })();
    add(
      'native provider select is hidden in place but kept as the state source',
      true,
      selectHiddenOk,
      select
        ? 'aria-hidden=' +
            select.getAttribute('aria-hidden') +
            ' tabIndex=' +
            select.tabIndex +
            ' position=' +
            getComputedStyle(select).position +
            ' opacity=' +
            getComputedStyle(select).opacity +
            ' pointer-events=' +
            getComputedStyle(select).pointerEvents +
            ' height=' +
            getComputedStyle(select).height
        : 'no select found',
    );

    const face = select ? findComboboxFace(select) : null;
    add(
      'custom combobox face replaces the native select visually',
      true,
      !!face &&
        face.classList.contains('dshml-combo-button') &&
        visible(face) &&
        text(face).indexOf(text(select?.options[select.selectedIndex])) >= 0,
      face
        ? 'face ' + describeNode(face) + ' -> "' + text(face) + '"'
        : 'no visible .dshml-combo-button after the hidden select',
    );

    let changeEvents = 0;
    if (select) {
      select.addEventListener('change', () => {
        changeEvents += 1;
      });
    }

    let menu: HTMLElement | null = null;
    let menuItems: MenuItem[] = [];
    if (face && select) {
      face.click();
      select.disabled = true;
      await sleep(0);
      const disabledAndClosed = face.matches(':disabled') && face.getAttribute('aria-expanded') === 'false';
      select.disabled = false;
      await sleep(0);
      add(
        'the catalog combobox follows native busy and ready states',
        true,
        disabledAndClosed && !face.matches(':disabled'),
      );
      face.click();
      menu = await waitFor(findComboMenu, 4000);
      menuItems = menu ? findMenuItems(menu) : [];
      add(
        'combobox popup lists every provider option with vendor logos',
        true,
        menu !== null &&
          menuItems.length === config.options.length &&
          menuItems.every((item) => config.options.some((option) => option.value === item.value)) &&
          menuItems.filter((item) => q('svg', item.node) !== null).length >= config.options.length - 1,
        menu === null
          ? 'no open .dshml-combo-menu containing all option labels'
          : 'items=' +
              JSON.stringify(
                menuItems.map((item) => ({ value: item.value, label: item.label, svg: !!q('svg', item.node) })),
              ),
      );

      const focusedItem = document.activeElement;
      form.mutate([{ op: 'set', path: ['appearance', 'plate'], value: 'none' }]);
      const refreshed = await waitFor(() => menuItems.every((item) => q('svg[data-dshml-plate="none"]', item.node)));
      add(
        'an open provider menu updates its appearance in place',
        true,
        refreshed === true && focusedItem === document.activeElement && face.getAttribute('aria-expanded') === 'true',
        'items=' + menuItems.length + ', focus preserved=' + (document.activeElement === focusedItem),
      );
      form.mutate([{ op: 'unset', path: ['appearance'] }]);

      // The decorator inserts marks before *provider identity* text; it must never
      // touch the plugin's own combobox DOM (each menu item already draws its mark).
      // Wait out the decorator's 40 ms debounce so a pass over the open menu lands.
      await sleep(250);
      const leakedIntoCombo = qa('.dshml-combo [data-dshml-vendor]').length;
      add(
        "decoration stays out of the plugin's own combobox UI",
        true,
        leakedIntoCombo === 0,
        leakedIntoCombo === 0
          ? 'no vendor markers inside .dshml-combo'
          : leakedIntoCombo +
              ' vendor marker(s) inserted inside .dshml-combo: ' +
              JSON.stringify(
                qa('.dshml-combo [data-dshml-vendor]').map((node) => ({
                  provider: node.getAttribute('data-dshml-vendor'),
                  parent: describeNode(node.parentElement),
                })),
              ),
      );

      const choseGoogle = await chooseInCombobox(face, select, 'google');
      add(
        'combobox selection writes back to the native select (google)',
        true,
        choseGoogle && select.value === 'google' && changeEvents > 0,
        'select.value="' + select.value + '" change events=' + changeEvents,
      );
      const faceAfter = findComboboxFace(select);
      const selectedLabel = text(select.options[select.selectedIndex]);
      add(
        'combobox face re-syncs to the selected option',
        true,
        !!faceAfter && text(faceAfter).indexOf(selectedLabel) >= 0 && selectedLabel === 'google',
        faceAfter ? 'face -> "' + text(faceAfter) + '" (selected "' + selectedLabel + '")' : 'face vanished',
      );
      // Put the select back on OpenAI so later steps/screenshots read naturally.
      const restored = await chooseInCombobox(findComboboxFace(select), select, 'openai');
      add('combobox selection restores (openai)', false, restored, 'select.value="' + select.value + '"');
      // Close any still-open menu without selecting: an outside pointerdown closes it.
      document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      await sleep(120);
    } else {
      add('combobox popup lists every provider option with vendor logos', true, false, 'skipped: no combobox face');
      add('combobox selection writes back to the native select (google)', true, false, 'skipped: no combobox face');
      add('combobox face re-syncs to the selected option', true, false, 'skipped: no combobox face');
    }

    // Clicking a model-row logo opens the picker.
    const firstMarkedRow = q('[data-dshml-model-row="1"]', root);
    const iconButton =
      (firstMarkedRow ? q<HTMLButtonElement>('.dshml-model-icon-btn', firstMarkedRow) : null) || findModelRowButton(0);
    const markBefore = iconButton ? (q('.dshml-model-mark', iconButton)?.innerHTML ?? '') : '';
    add(
      'model row exposes a clickable `.dshml-model-icon-btn`',
      true,
      !!iconButton && iconButton.tagName === 'BUTTON' && iconButton.type === 'button',
      iconButton ? describeNode(iconButton) : 'no .dshml-model-icon-btn in [data-dshml-model-row="1"]',
    );
    let picker: HTMLElement | null = null;
    if (iconButton) {
      iconButton.click();
      picker = await waitFor(findPicker, 5000);
      const title = pickerTitle(picker);
      add(
        'clicking a model-row logo opens the icon picker modal',
        true,
        !!picker && (title.indexOf('选择模型图标') >= 0 || title.indexOf('Choose model icon') >= 0),
        picker ? 'root ' + describeNode(picker) + ' title "' + title + '"' : 'no [data-dshml-picker] modal appeared',
      );
    } else {
      add('clicking a model-row logo opens the icon picker modal', true, false, 'skipped: no picker button');
    }

    if (picker !== null) {
      // The close mark must be a drawn SVG, never a typed character: the `×`
      // glyph followed the user's system font, so its ink size and position
      // drifted off the hit-area centre. Pin both halves of that contract: an
      // SVG-only button, and the 16px icon centred in the 28px hit area.
      const closeButton = q<HTMLButtonElement>('.dshml-picker-close', picker);
      const closeIcon = closeButton ? q<SVGSVGElement>('svg', closeButton) : null;
      const closeLabel = closeButton ? (closeButton.getAttribute('aria-label') ?? '').trim() : '';
      add(
        'picker close button draws an SVG and carries no text symbol',
        true,
        !!closeButton &&
          closeButton.tagName === 'BUTTON' &&
          !!closeIcon &&
          text(closeButton) === '' &&
          closeLabel !== '',
        closeButton
          ? describeNode(closeButton) +
              ' label="' +
              closeLabel +
              '" icon=' +
              (closeIcon ? describeNode(closeIcon) : 'none') +
              ' text="' +
              text(closeButton) +
              '"'
          : 'no .dshml-picker-close inside the picker',
      );
      const closeBox = closeButton ? closeButton.getBoundingClientRect() : null;
      const closeIconBox = closeIcon ? closeIcon.getBoundingClientRect() : null;
      const centreDeltaX =
        closeBox && closeIconBox
          ? Math.abs(closeIconBox.left + closeIconBox.width / 2 - (closeBox.left + closeBox.width / 2))
          : Infinity;
      const centreDeltaY =
        closeBox && closeIconBox
          ? Math.abs(closeIconBox.top + closeIconBox.height / 2 - (closeBox.top + closeBox.height / 2))
          : Infinity;
      add(
        'picker close glyph is centred in the 28px hit area',
        true,
        closeBox !== null &&
          closeIconBox !== null &&
          Math.round(closeBox.width) === 28 &&
          Math.round(closeBox.height) === 28 &&
          Math.round(closeIconBox.width) === 16 &&
          Math.round(closeIconBox.height) === 16 &&
          centreDeltaX <= 1 &&
          centreDeltaY <= 1,
        closeBox && closeIconBox
          ? 'button ' +
              Math.round(closeBox.width) +
              '×' +
              Math.round(closeBox.height) +
              'px icon ' +
              Math.round(closeIconBox.width) +
              '×' +
              Math.round(closeIconBox.height) +
              'px dx=' +
              centreDeltaX.toFixed(2) +
              ' dy=' +
              centreDeltaY.toFixed(2)
          : 'missing close button or SVG box',
      );
      const closePath = closeIcon ? q('path', closeIcon) : null;
      const closeColour = closeButton ? getComputedStyle(closeButton).color : '';
      const iconColour = closeIcon ? getComputedStyle(closeIcon).color : '';
      add(
        'picker close glyph follows the button colour through currentColor',
        true,
        closePath !== null && closePath.getAttribute('stroke') === 'currentColor' && closeColour === iconColour,
        closePath
          ? 'stroke="' +
              String(closePath.getAttribute('stroke')) +
              '" button colour=' +
              closeColour +
              ' icon colour=' +
              iconColour
          : 'no path inside the close SVG',
      );
      const pickerMark = picker.querySelector('.dshml-picker-option-mark');
      const pickerMarkBox = pickerMark ? pickerMark.getBoundingClientRect() : null;
      add(
        'picker option marks render at the 36px preview size',
        true,
        pickerMarkBox !== null && Math.round(pickerMarkBox.width) === 36 && Math.round(pickerMarkBox.height) === 36,
        pickerMarkBox !== null
          ? 'first option mark ' + Math.round(pickerMarkBox.width) + '×' + Math.round(pickerMarkBox.height) + 'px'
          : 'no .dshml-picker-option-mark inside the picker',
      );
      // The focused search and the selected mode option must both resolve to the
      // theme's business blue (#4176e6 in the light theme). The fixture resolves
      // `--dsw-alias-brand-primary` to the near-black neutral, so a regression to
      // the old stacked border/shadow style fails here with a concrete color.
      const pickerSearch = q<HTMLInputElement>('.dshml-picker-search', picker);
      if (pickerSearch) {
        // Read the final state, not a mid-transition frame: the input animates
        // default → focus, so disable that transition for this one probe and refocus.
        pickerSearch.style.transition = 'none';
        pickerSearch.blur();
        pickerSearch.focus();
      }
      const searchStyle = pickerSearch ? getComputedStyle(pickerSearch) : null;
      if (pickerSearch) pickerSearch.style.removeProperty('transition');
      add(
        'focused picker search draws one blue border with a soft halo (no near-black border)',
        true,
        searchStyle !== null &&
          document.activeElement === pickerSearch &&
          searchStyle.borderTopColor === 'rgb(65, 118, 230)' &&
          searchStyle.boxShadow !== 'none',
        searchStyle
          ? 'border=' +
              searchStyle.borderTopColor +
              ' shadow=' +
              searchStyle.boxShadow +
              ' focused=' +
              (document.activeElement === pickerSearch)
          : 'no .dshml-picker-search inside the picker',
      );
      const pressedOption = q<HTMLElement>('.dshml-picker-option[aria-pressed="true"]', picker);
      const pressedStyle = pressedOption ? getComputedStyle(pressedOption) : null;
      add(
        'selected mode option carries the same blue border and tint',
        true,
        pressedStyle !== null &&
          pressedStyle.borderTopColor === 'rgb(65, 118, 230)' &&
          pressedStyle.backgroundColor === 'rgb(228, 237, 253)',
        pressedStyle
          ? 'border=' +
              pressedStyle.borderTopColor +
              ' background=' +
              pressedStyle.backgroundColor +
              ' pressed=' +
              (pressedOption ? pressedOption.getAttribute('aria-pressed') : 'none')
          : 'no [aria-pressed="true"] option inside the picker',
      );
    }

    // Picking a brand writes the nested override through configForms.mutate.
    let write: unknown[] | null = null;
    if (picker !== null) {
      const pickerNode = picker;
      const vendorTab = pickerTab(pickerNode, 'vendor');
      const modelTab = pickerTab(pickerNode, 'model');
      const customTab = pickerTab(pickerNode, 'custom');
      const vendorPanel = pickerPanel(vendorTab);
      const modelPanel = pickerPanel(modelTab);
      const customPanel = pickerPanel(customTab);
      const tabList = q('[role="tablist"]', pickerNode);
      const tabs = tabList !== null ? qa('[role="tab"]', tabList) : [];
      add(
        'model picker opens on Models with tabs ordered Vendors, Models, Custom',
        true,
        tabs.length === 3 &&
          tabs[0] === vendorTab &&
          tabs[1] === modelTab &&
          tabs[2] === customTab &&
          modelTab?.getAttribute('aria-selected') === 'true' &&
          modelTab.tabIndex === 0 &&
          vendorTab?.getAttribute('aria-selected') === 'false' &&
          vendorTab.tabIndex === -1 &&
          customTab?.getAttribute('aria-selected') === 'false' &&
          customTab.tabIndex === -1 &&
          modelPanel?.hidden === false &&
          modelPanel.getAttribute('aria-labelledby') === modelTab.id &&
          vendorPanel?.hidden === true &&
          pickerOptionsInGrid(vendorPanel).length === 0 &&
          customPanel?.hidden === true &&
          q('.dshml-picker-create', pickerNode) === null,
        'tabs=' + tabs.map((tab) => text(tab)).join(',') + ' active=' + text(q('[aria-selected="true"]', tabList)),
      );
      const modelLabels = pickerOptionsInGrid(modelPanel).map(pickerOptionLabel);
      add(
        'model group contains Qwen/Claude/Gemini/GPT/DeepSeek',
        true,
        [brandLabel('千问', 'Qwen'), 'Claude', 'Gemini', 'GPT', 'DeepSeek'].every((label) =>
          modelLabels.includes(label),
        ),
        'model=' + modelLabels.join(','),
      );
      const body = q<HTMLElement>('.dshml-picker-body', pickerNode);
      const specials = q<HTMLElement>('.dshml-picker-specials', pickerNode);
      const specialsBounds = specials?.getBoundingClientRect();
      const searchBounds = q('.dshml-picker-search', pickerNode)?.getBoundingClientRect();
      const tabsBounds = tabList?.getBoundingClientRect();
      if (body) body.scrollTop = body.scrollHeight;
      add(
        'picker keeps the quick choices and divider above search, tabs and scrolling results',
        true,
        !!specials &&
          !!specialsBounds &&
          !!searchBounds &&
          !!tabsBounds &&
          !!body &&
          specialsBounds.bottom < searchBounds.top &&
          searchBounds.bottom < tabsBounds.top &&
          tabsBounds.bottom < body.getBoundingClientRect().top &&
          getComputedStyle(specials).borderBottomStyle === 'solid' &&
          body.scrollTop > 0 &&
          specials.getBoundingClientRect().top === specialsBounds.top,
        'quick choices bottom=' +
          specialsBounds?.bottom +
          ' search top=' +
          searchBounds?.top +
          ' tabs top=' +
          tabsBounds?.top +
          ' results scrollTop=' +
          body?.scrollTop,
      );
      modelTab?.focus();
      modelTab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      await waitFor(() => vendorTab?.getAttribute('aria-selected') === 'true', 2000);
      add(
        'arrow key switches tabs, moves focus and starts the new list at the top',
        true,
        vendorTab !== null &&
          document.activeElement === vendorTab &&
          vendorTab.tabIndex === 0 &&
          modelTab?.tabIndex === -1 &&
          body?.scrollTop === 0 &&
          modelPanel?.hidden === true &&
          customPanel?.hidden === true &&
          q('.dshml-picker-create', pickerNode) === null &&
          vendorPanel?.hidden === false &&
          vendorPanel.getAttribute('aria-labelledby') === vendorTab.id,
        'focus=' + describeNode(document.activeElement) + ' scrollTop=' + body?.scrollTop,
      );
      const vendorLabels = pickerOptionsInGrid(vendorPanel).map(pickerOptionLabel);
      add(
        'vendor group contains Alibaba/Anthropic/Google/OpenAI',
        true,
        [brandLabel('阿里巴巴', 'Alibaba'), 'Anthropic', brandLabel('谷歌', 'Google'), 'OpenAI'].every((label) =>
          vendorLabels.includes(label),
        ),
        'vendor=' + vendorLabels.join(','),
      );
      add(
        'brand titles use the official Chinese names',
        config.lang === 'zh',
        config.lang !== 'zh' ||
          (vendorLabels.includes('阿里巴巴') &&
            vendorLabels.includes('谷歌') &&
            modelLabels.includes('千问') &&
            !vendorLabels.includes('Alibaba') &&
            !modelLabels.includes('通义千问')),
        'vendor=' + vendorLabels.join(',') + ' model=' + modelLabels.join(','),
      );

      const vendorTabBarTop = tabList?.getBoundingClientRect().top;
      vendorTab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      await waitFor(() => customTab?.getAttribute('aria-selected') === 'true', 2000);
      const customTabBarTop = tabList?.getBoundingClientRect().top;
      add(
        'switching from a full Vendors list to empty Custom keeps the tab bar in place',
        true,
        vendorTabBarTop !== undefined &&
          customTabBarTop !== undefined &&
          Math.abs(vendorTabBarTop - customTabBarTop) <= 1,
        'vendor top=' + vendorTabBarTop + ' custom top=' + customTabBarTop,
      );
      const createCell = customPanel !== null ? q<HTMLButtonElement>('.dshml-picker-create', customPanel) : null;
      add(
        'arrow key wraps to Custom where an empty library offers New',
        true,
        customTab !== null &&
          document.activeElement === customTab &&
          customTab.tabIndex === 0 &&
          text(customTab).replace(/\s+/g, '') === brandLabel('自定义', 'Custom') + '0' &&
          customPanel?.hidden === false &&
          customPanel.getAttribute('aria-labelledby') === customTab.id &&
          vendorPanel?.hidden === true &&
          modelPanel?.hidden === true &&
          pickerOptionsInGrid(customPanel).length === 0 &&
          createCell?.tagName === 'BUTTON' &&
          visible(createCell) &&
          text(createCell) === brandLabel('新建', 'New'),
        'active=' + text(customTab) + ' focus=' + describeNode(document.activeElement) + ' new=' + text(createCell),
      );
      customTab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
      await waitFor(() => vendorTab?.getAttribute('aria-selected') === 'true', 2000);

      const search = q<HTMLInputElement>('.dshml-picker-search', pickerNode);
      if (search) {
        setInputValue(search, 'qwen');
        await waitFor(() => modelTab?.getAttribute('aria-selected') === 'true', 2000);
        add(
          'global search reveals the other tab when it has the only matches',
          true,
          modelTab?.getAttribute('aria-selected') === 'true' &&
            pickerGroupHas(modelPanel, brandLabel('千问', 'Qwen')) &&
            !pickerGroupHas(modelPanel, 'Claude') &&
            q('.dshml-picker-create', pickerNode) === null,
          'matches=' + pickerOptionsInGrid(modelPanel).map(pickerOptionLabel).join(','),
        );
        vendorTab?.click();
        await waitFor(() => q('.dshml-picker-empty', vendorPanel) !== null, 2000);
        add(
          'clicking the empty tab keeps the query and shows the empty result',
          true,
          search.value === 'qwen' &&
            vendorTab?.getAttribute('aria-selected') === 'true' &&
            text(q('.dshml-picker-empty', vendorPanel)) === brandLabel('没有匹配的图标', 'No matching icons'),
          'query=' + search.value + ' empty=' + text(q('.dshml-picker-empty', vendorPanel)),
        );
        setInputValue(search, '');
        await waitFor(() => pickerGroupHas(vendorPanel, 'OpenAI'), 2000);
      } else {
        add('global search reveals the other tab when it has the only matches', true, false, 'no search input');
      }

      const brandOption = findPickerOption(pickerNode, 'OpenAI');
      add(
        'picker offers brand options',
        true,
        !!brandOption && brandOption.classList.contains('dshml-picker-option'),
        brandOption ? 'found ' + describeNode(brandOption) : 'no OpenAI option inside the picker',
      );
      if (brandOption) {
        clickable(brandOption).click();
        write = await waitFor(() => {
          const match = H.mutateCalls.filter((call) => {
            const serialized = JSON.stringify(call);
            return (
              serialized.indexOf('modelIcons') >= 0 &&
              serialized.indexOf(config.firstModel.providerId) >= 0 &&
              serialized.indexOf(config.firstModel.modelId) >= 0
            );
          })[0];
          return Array.isArray(match) ? match : null;
        }, 5000);
      }
      const closed = await waitFor(() => !pickerNode.isConnected || !visible(pickerNode), 4000);
      add('picker closes after a successful write', false, !!closed, closed ? 'modal removed' : 'modal still visible');
    }

    const writeOperation =
      write === null ? null : (write.find((operation) => isRecord(operation) && operation.op === 'set') ?? null);
    const writePath =
      writeOperation !== null && isRecord(writeOperation) && Array.isArray(writeOperation.path)
        ? writeOperation.path
        : null;
    const writeValue = writeOperation !== null && isRecord(writeOperation) ? writeOperation.value : undefined;
    add(
      'picking a brand writes modelIcons[provider][model] through configForms.mutate',
      true,
      writePath !== null &&
        writePath[0] === 'modelIcons' &&
        writePath[1] === config.firstModel.providerId &&
        writePath[2] === config.firstModel.modelId &&
        typeof writeValue === 'string' &&
        writeValue !== 'none',
      writeOperation ? 'op=' + JSON.stringify(writeOperation) : 'mutate calls=' + JSON.stringify(H.mutateCalls),
    );
    const overrideBucket = H.overrides[config.firstModel.providerId];
    add(
      'picked brand key lands in the persisted override map',
      true,
      overrideBucket !== undefined && overrideBucket[config.firstModel.modelId] === writeValue,
      'modelIcons=' + JSON.stringify(H.overrides),
    );
    add(
      'picked option is the OpenAI brand mark',
      true,
      writeValue === 'openai',
      'value="' + String(writeValue ?? '') + '"',
    );
    if (iconButton) {
      const button = iconButton;
      const refreshedMark = await waitFor(() => {
        const markNow = q('.dshml-model-mark', button)?.innerHTML ?? '';
        return markNow !== '' && markNow !== markBefore ? markNow : null;
      }, 4000);
      add(
        'model row mark refreshes after the override write',
        false,
        !!refreshedMark,
        refreshedMark ? 'mark changed (' + refreshedMark.length + ' bytes)' : 'mark did not change',
      );
    }

    /* ------------- custom icons: create, apply, rename, delete ----------- */
    // The picker's `自定义` tab is the only way to create an icon. This drives
    // the whole user flow through the rendered UI: pick a file, wait for the
    // real cropper to compute its square area, save, end up with a custom mark
    // on the row, rename it, then delete it and see the row fall back to auto.
    const makePngFile = (name: string): Promise<File> =>
      new Promise<File>((resolve, reject) => {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 72;
        const context = canvas.getContext('2d');
        if (context === null) {
          reject(new Error('no 2d context'));
          return;
        }
        context.fillStyle = '#e0473e';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#ffffff';
        context.fillRect(20, 16, 56, 40);
        canvas.toBlob((blob) => {
          if (blob === null) {
            reject(new Error('no png blob'));
            return;
          }
          resolve(new File([blob], name, { type: 'image/png' }));
        }, 'image/png');
      });
    const previewValue = (value: unknown, limit: number): string => {
      try {
        const encoded = JSON.stringify(value);
        return (encoded === undefined ? String(value) : encoded).slice(0, limit);
      } catch {
        return String(value).slice(0, limit);
      }
    };
    const openModelPicker = async (): Promise<HTMLElement | null> => {
      if (!iconButton) return null;
      iconButton.click();
      return await waitFor(findPicker, 5000);
    };
    const findSetOp = (calls: readonly unknown[], field: string, depth: number) => {
      for (const call of calls) {
        if (!Array.isArray(call)) continue;
        for (const candidate of call) {
          if (!isRecord(candidate) || candidate.op !== 'set' || !Array.isArray(candidate.path)) continue;
          if (candidate.path.length === depth && candidate.path[0] === field) return candidate;
        }
      }
      return null;
    };

    const customFlowStart = H.mutateCalls.length;
    const customPicker = await openModelPicker();
    let customId = '';
    if (customPicker !== null) {
      add(
        'reopening a model with a saved vendor mark selects its tab',
        true,
        pickerTab(customPicker, 'vendor')?.getAttribute('aria-selected') === 'true' &&
          findPickerOption(customPicker, 'OpenAI')?.getAttribute('aria-pressed') === 'true',
        'selected=' + text(q('.dshml-picker-option[aria-pressed="true"]', customPicker)),
      );
      const customPanel = await openPickerCustomTab(customPicker);
      const createCell = customPanel !== null ? q<HTMLButtonElement>('.dshml-picker-create', customPanel) : null;
      if (createCell) clickable(createCell).click();
      const editor = customPicker.isConnected
        ? await waitFor(() => q('.dshml-custom-editor', customPicker), 4000)
        : null;
      add(
        'the create cell opens the custom-icon editor',
        true,
        editor !== null,
        editor !== null ? describeNode(editor) : 'no .dshml-custom-editor after clicking .dshml-picker-create',
      );
      const tabs = editor !== null ? qa('.dshml-custom-tab', editor) : [];
      add(
        'the editor offers exactly the still and motion tabs, with the still type active',
        true,
        tabs.length === 2 &&
          text(tabs[0]).indexOf('静态图片') >= 0 &&
          text(tabs[1]).indexOf('动态') >= 0 &&
          tabs[0]?.getAttribute('aria-selected') === 'true' &&
          tabs[0]?.hasAttribute('disabled') === false &&
          tabs[1]?.hasAttribute('disabled') === false,
        'tabs=' + JSON.stringify(tabs.map((tab) => text(tab))),
      );
      if (tabs[1]) clickable(tabs[1]).click();
      const motionDrop = editor !== null ? await waitFor(() => q('.dshml-motion-drop', editor), 3000) : null;
      add(
        'the motion tab opens the sampling studio with its source dropzone',
        true,
        motionDrop !== null,
        motionDrop !== null ? describeNode(motionDrop) : 'no .dshml-motion-drop after switching to the motion tab',
      );
      if (tabs[0]) clickable(tabs[0]).click();
      await waitFor(() => (editor !== null ? q('.dshml-custom-file', editor) : null), 3000);
      const nameInput = editor !== null ? q<HTMLInputElement>('.dshml-custom-input', editor) : null;
      const fileInput = editor !== null ? q<HTMLInputElement>('.dshml-custom-file', editor) : null;
      add(
        'the editor offers a name field and a hidden image input',
        true,
        nameInput !== null && fileInput !== null && fileInput.type === 'file',
        nameInput !== null && fileInput !== null
          ? 'name=' + describeNode(nameInput) + ' file accept="' + String(fileInput.accept) + '"'
          : 'missing name field or file input',
      );
      if (nameInput) setInputValue(nameInput, '本地测试图标');
      if (fileInput) {
        const file = await makePngFile('local-icon.png');
        const transfer = new DataTransfer();
        transfer.items.add(file);
        fileInput.files = transfer.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const cropArea =
        editor !== null ? await waitFor(() => q('.dshml-custom-cropper .reactEasyCrop_CropArea', editor), 6000) : null;
      add(
        'choosing a file opens the real cropper with a square crop area',
        true,
        cropArea !== null,
        cropArea !== null ? describeNode(cropArea) : 'no .reactEasyCrop_CropArea inside .dshml-custom-cropper',
      );
      // The wheel has to zoom the crop. It used to be gated on Ctrl / ⌘, so a
      // plain wheel over the crop surface did nothing; the gesture now falls back
      // to the dialog only when it is already at the zoom limit it pushes into.
      const stillSurface = editor !== null ? q('.dshml-custom-cropper .reactEasyCrop_Container', editor) : null;
      const stillScrollsAtMin =
        stillSurface !== null
          ? !wheelCrop(stillSurface, 120) && zoomValue('.dshml-custom-zoom-range', editor) === 1
          : false;
      const stillWheelConsumed = stillSurface !== null ? wheelCrop(stillSurface, -120) : false;
      const stillWheelZoom = await waitFor(() => {
        const value = zoomValue('.dshml-custom-zoom-range', editor);
        return value !== null && value > 1.05 ? value : null;
      }, 2000);
      add(
        'the wheel zooms the still cropper, and scrolling past its 1× floor reaches the dialog',
        true,
        stillWheelConsumed && stillWheelZoom !== null && stillScrollsAtMin,
        'surface=' +
          describeNode(stillSurface) +
          ' consumed=' +
          String(stillWheelConsumed) +
          ' zoom=' +
          String(stillWheelZoom) +
          ' minScrolls=' +
          String(stillScrollsAtMin),
      );
      const stillPinchConsumed = stillSurface !== null ? wheelCrop(stillSurface, -120, { ctrlKey: true }) : false;
      add(
        'a trackpad pinch (ctrlKey wheel) is always consumed, so the page never zooms instead',
        true,
        stillPinchConsumed,
        'pinch consumed=' + String(stillPinchConsumed),
      );
      const saveButton = editor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', editor) : null;
      // Back to 1× so the saved crop keeps the framing the rest of the flow
      // asserts against.
      if (stillSurface !== null) {
        wheelCrop(stillSurface, 120);
        wheelCrop(stillSurface, 120);
      }
      await waitFor(() => zoomValue('.dshml-custom-zoom-range', editor) === 1, 2000);
      if (saveButton) clickable(saveButton).click();
      const createClosed = await waitFor(() => !customPicker.isConnected || !visible(customPicker), 8000);
      add(
        'saving a custom icon writes it and closes the picker',
        true,
        createClosed !== null,
        createClosed !== null
          ? 'picker removed'
          : 'picker still visible; calls=' + JSON.stringify(H.mutateCalls.slice(customFlowStart)),
      );
      const createCall = H.mutateCalls
        .slice(customFlowStart)
        .find((call) => JSON.stringify(call).indexOf('customIcons') >= 0);
      const createOp = findSetOp(Array.isArray(createCall) ? [createCall] : [], 'customIcons', 2);
      const createPath = createOp !== null && Array.isArray(createOp.path) ? createOp.path : null;
      customId = createPath !== null && createPath[1] !== undefined ? String(createPath[1]) : '';
      const iconValue = createOp !== null && isRecord(createOp.value) ? createOp.value : null;
      const imageValue = iconValue !== null && typeof iconValue.image === 'string' ? iconValue.image : '';
      const overrideOp =
        Array.isArray(createCall) &&
        createCall.some((op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'modelIcons')
          ? (createCall as unknown[]).find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'modelIcons',
            )
          : null;
      add(
        'creating writes customIcons[id] together with the model override',
        true,
        createOp !== null &&
          overrideOp !== null &&
          iconValue !== null &&
          iconValue.name === '本地测试图标' &&
          /^data:image\/(?:png|webp);base64,/.test(imageValue),
        createOp !== null
          ? 'id=' + customId + ' name="' + String(iconValue?.name ?? '') + '" image=' + previewValue(imageValue, 32)
          : 'no customIcons set op in ' + JSON.stringify(H.mutateCalls.slice(customFlowStart)),
      );
      add(
        'the new icon is applied to the current model as custom:<id>',
        true,
        isRecord(overrideOp) && overrideOp.value === 'custom:' + customId && customId !== '',
        overrideOp !== null ? JSON.stringify(overrideOp) : 'no modelIcons op',
      );
      const customDoc = settingsValue.customIcons;
      add(
        'the custom icon persists in the settings document (not localStorage)',
        true,
        customId !== '' && isRecord(customDoc) && isRecord(customDoc[customId]),
        'customIcons=' + previewValue(customDoc, 200),
      );
      const imageMark = await waitFor(() => {
        const html = iconButton !== null ? (q('.dshml-model-mark', iconButton)?.innerHTML ?? '') : '';
        return html.indexOf('<image href="data:image/') >= 0 ? html : null;
      }, 6000);
      add(
        'the model row draws the created raster icon',
        true,
        imageMark !== null,
        imageMark !== null ? previewValue(imageMark, 80) : 'mark never contained an <image> element',
      );
      add(
        'the custom tile is clipped to the shared rounded corners',
        true,
        imageMark !== null && imageMark.indexOf('clip-path: inset(0 round 25%)') >= 0,
        imageMark !== null ? previewValue(imageMark, 80) : 'no custom raster mark to inspect',
      );
    } else {
      add('the create cell opens the custom-icon editor', true, false, 'no picker after clicking the row icon');
    }

    let renamePicker: HTMLElement | null = null;
    if (customId !== '') {
      const searchPicker = await openModelPicker();
      const customTab = searchPicker !== null ? pickerTab(searchPicker, 'custom') : null;
      const customPanel = pickerPanel(customTab);
      const cells = customPanel !== null ? qa('.dshml-picker-custom-cell', customPanel) : [];
      add(
        'reopening a model with a custom icon shows its selected option on Custom',
        true,
        customTab?.getAttribute('aria-selected') === 'true' &&
          customPanel?.hidden === false &&
          text(q('.dshml-picker-tab-count', customTab)) === '1' &&
          cells.length === 1 &&
          text(q('.dshml-picker-option-label', cells[0])) === '本地测试图标' &&
          q('.dshml-picker-option', cells[0])?.getAttribute('aria-pressed') === 'true',
        'tab=' + text(customTab) + ' cells=' + JSON.stringify(cells.map((cell) => text(cell))),
      );
      if (searchPicker !== null) {
        const vendorTab = pickerTab(searchPicker, 'vendor');
        const vendorPanel = pickerPanel(vendorTab);
        vendorTab?.click();
        await waitFor(() => vendorPanel?.hidden === false, 2000);
        add(
          'Vendors hides an existing custom icon and its controls',
          true,
          vendorPanel?.hidden === false &&
            customPanel?.hidden === true &&
            q('.dshml-picker-custom-cell, .dshml-picker-create', searchPicker) === null,
          'active=' + text(q('[aria-selected="true"]', searchPicker)),
        );
        const search = q<HTMLInputElement>('.dshml-picker-search', searchPicker);
        if (search) {
          setInputValue(search, '本地测试');
          await waitFor(() => customTab?.getAttribute('aria-selected') === 'true', 2000);
        }
        add(
          'searching for a custom icon selects Custom and shows the match without New',
          true,
          search !== null &&
            customPanel?.hidden === false &&
            pickerGroupHas(customPanel, '本地测试图标') &&
            q('.dshml-picker-create', searchPicker) === null,
          'active=' + text(q('[aria-selected="true"]', searchPicker)),
        );
        if (search) {
          setInputValue(search, 'unmatched icon query');
          await waitFor(() => text(q('.dshml-picker-tab-count', customTab)) === '0', 2000);
          customTab?.click();
          await waitFor(() => customPanel?.hidden === false && q('.dshml-picker-empty', customPanel), 2000);
        }
        add(
          'Custom shows an empty result and a zero count for an unmatched query',
          true,
          search?.value === 'unmatched icon query' &&
            customPanel?.hidden === false &&
            text(q('.dshml-picker-tab-count', customTab)) === '0' &&
            text(q('.dshml-picker-empty', customPanel)) === brandLabel('没有匹配的图标', 'No matching icons'),
          'tab=' + text(customTab) + ' empty=' + text(q('.dshml-picker-empty', customPanel)),
        );
        q<HTMLButtonElement>('.dshml-picker-close', searchPicker)?.click();
        await waitFor(() => !searchPicker.isConnected, 4000);
      }
      renamePicker = await openModelPicker();
      const editButton = renamePicker !== null ? q<HTMLButtonElement>('.dshml-picker-custom-edit', renamePicker) : null;
      add(
        'a custom cell exposes the rename control',
        true,
        editButton !== null && editButton.tagName === 'BUTTON',
        editButton !== null ? describeNode(editButton) : 'no .dshml-picker-custom-edit',
      );
      if (renamePicker !== null && editButton !== null) {
        clickable(editButton).click();
        const renameEditor = await waitFor(() => q('.dshml-custom-editor', renamePicker), 4000);
        const renameTitle = pickerTitle(renamePicker);
        const renameInput = renameEditor !== null ? q<HTMLInputElement>('.dshml-custom-input', renameEditor) : null;
        add(
          'rename opens the editor with the current name pre-filled',
          true,
          renameEditor !== null &&
            renameTitle.indexOf('重命名自定义图标') >= 0 &&
            renameInput !== null &&
            renameInput.value === '本地测试图标',
          'title="' + renameTitle + '" value="' + String(renameInput?.value ?? '') + '"',
        );
        const renameStart = H.mutateCalls.length;
        if (renameInput) setInputValue(renameInput, '重命名后的图标');
        const renameSave =
          renameEditor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', renameEditor) : null;
        if (renameSave) clickable(renameSave).click();
        const editorGone = await waitFor(
          () => (renamePicker !== null ? !q('.dshml-custom-editor', renamePicker) : true),
          5000,
        );
        const renameCall = H.mutateCalls
          .slice(renameStart)
          .find((call) => JSON.stringify(call).indexOf('customIcons') >= 0);
        const renameOp = Array.isArray(renameCall)
          ? renameCall.find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path.length === 3 && op.path[2] === 'name',
            )
          : null;
        add(
          'renaming writes only customIcons[id].name',
          true,
          editorGone !== null &&
            isRecord(renameOp) &&
            renameOp.value === '重命名后的图标' &&
            Array.isArray(renameOp.path) &&
            String(renameOp.path[1]) === customId,
          renameOp !== null ? JSON.stringify(renameOp) : 'renamed editor stayed open / no name op',
        );
        const renamedLabel =
          renamePicker !== null ? q('.dshml-picker-custom-cell .dshml-picker-option-label', renamePicker) : null;
        add(
          'the renamed custom icon label updates in the picker',
          true,
          renamedLabel !== null && text(renamedLabel) === '重命名后的图标',
          'label="' + text(renamedLabel) + '"',
        );
        // The direct action removes the custom icon and both kinds of reference.
        form.mutate([{ op: 'set', path: ['providerIcons', config.customProvider.id], value: 'custom:' + customId }]);
        const deleteStart = H.mutateCalls.length;
        const askDelete = q<HTMLButtonElement>('.dshml-picker-custom-delete', renamePicker);
        add(
          'the custom icon has a named delete action',
          true,
          askDelete?.getAttribute('aria-label')?.includes('重命名后的图标') === true,
          askDelete !== null ? 'label=' + askDelete.getAttribute('aria-label') : 'no custom delete button',
        );
        askDelete?.click();
        const deletePrompt = await waitFor(() => q('.dshml-picker-delete-body', renamePicker), 4000);
        const cancelDelete = deletePrompt?.querySelector<HTMLButtonElement>('button:not(.dshml-custom-btn-danger)');
        const promptCopy = text(deletePrompt?.querySelector('.dshml-custom-danger-text'));
        add(
          'deleting names the icon and explains both reference types before writing',
          true,
          promptCopy.includes('重命名后的图标') &&
            promptCopy.includes('提供方和模型') &&
            H.mutateCalls.length === deleteStart,
          promptCopy,
        );
        const initiallyFocusedCancel = document.activeElement === cancelDelete;
        cancelDelete?.click();
        const restoredDelete = await waitFor(() => q<HTMLButtonElement>('.dshml-picker-custom-delete', renamePicker));
        add(
          'cancel is initially focused and returns to the delete action without writing',
          true,
          initiallyFocusedCancel &&
            restoredDelete !== null &&
            document.activeElement === restoredDelete &&
            H.mutateCalls.length === deleteStart &&
            isRecord(settingsValue.customIcons?.[customId]),
          'focus=' + describeNode(document.activeElement) + ', writes=' + (H.mutateCalls.length - deleteStart),
        );
        restoredDelete?.click();
        const confirmDelete = await waitFor(() => q<HTMLButtonElement>('.dshml-custom-btn-danger', renamePicker), 4000);
        confirmDelete?.click();
        const deleteCall = await waitFor(() => {
          const calls = H.mutateCalls.slice(deleteStart);
          return calls.find((call) => JSON.stringify(call).indexOf('customIcons') >= 0) ?? null;
        }, 5000);
        const deleteOps = Array.isArray(deleteCall) ? deleteCall.filter(isRecord) : [];
        const unsetIcon = deleteOps.find(
          (op) =>
            op.op === 'unset' && Array.isArray(op.path) && op.path[0] === 'customIcons' && op.path[1] === customId,
        );
        const unsetOverride = deleteOps.find(
          (op) =>
            op.op === 'unset' &&
            Array.isArray(op.path) &&
            op.path[0] === 'modelIcons' &&
            String(op.path[1]) === config.firstModel.providerId &&
            String(op.path[2]) === config.firstModel.modelId,
        );
        const unsetProviderOverride = deleteOps.find(
          (op) =>
            op.op === 'unset' &&
            Array.isArray(op.path) &&
            op.path[0] === 'providerIcons' &&
            op.path[1] === config.customProvider.id,
        );
        add(
          'deleting removes the icon and clears every override reference in one write',
          true,
          unsetIcon !== undefined && unsetOverride !== undefined && unsetProviderOverride !== undefined,
          deleteCall !== null ? JSON.stringify(deleteCall) : 'no delete write',
        );
        const pickerAfterDelete = await waitFor(() => q('.dshml-picker-search', renamePicker));
        add(
          'deleting the last icon keeps Custom open with New and no saved icons',
          true,
          isRecord(settingsValue.customIcons) &&
            !Object.prototype.hasOwnProperty.call(settingsValue.customIcons, customId) &&
            Object.keys(settingsValue.customIcons).length === 0 &&
            pickerAfterDelete !== null &&
            pickerTab(renamePicker, 'custom')?.getAttribute('aria-selected') === 'true' &&
            qa('.dshml-picker-custom-cell', renamePicker).length === 0 &&
            visible(q('.dshml-picker-create', renamePicker)) &&
            q('.dshml-picker-specials .dshml-picker-option', renamePicker)?.getAttribute('aria-pressed') === 'true',
          'customIcons=' + previewValue(settingsValue.customIcons, 120),
        );
        const fallbackMark = await waitFor(() => {
          const html = iconButton !== null ? (q('.dshml-model-mark', iconButton)?.innerHTML ?? '') : '';
          return html !== '' && html.indexOf('<image href="data:image/') === -1 ? html : null;
        }, 6000);
        add(
          'the model row falls back to the automatic mark after deletion',
          true,
          fallbackMark !== null,
          fallbackMark !== null ? previewValue(fallbackMark, 60) : 'mark stayed on the deleted custom image',
        );
      }
    } else {
      add('reopening a model with a custom icon shows its selected option on Custom', true, false, 'no created id');
    }

    /* ------------- motion custom icon: sample, save, hover-play ----------- */
    // The same user flow as a still icon, but through the animated-image path:
    // a real four-frame GIF is decoded by ImageDecoder, sampled, encoded into an
    // atlas, saved with the model override and then played on the picker's hover
    // surface. Video is covered by the unit suite and the manual checklist
    // (headless video decoding is too unstable to gate).
    let motionId = '';
    let motionValue: Record<string, unknown> | null = null;
    for (const leftover of qa('[data-dshml-picker]')) {
      if (!leftover.isConnected || !visible(leftover)) continue;
      const closeButton = q<HTMLButtonElement>('.dshml-picker-close', leftover);
      if (closeButton) clickable(closeButton).click();
    }
    await waitFor(() => qa('[data-dshml-picker]').filter(visible).length === 0, 4000);
    const motionFlowStart = H.mutateCalls.length;
    const motionPicker = await openModelPicker();
    if (motionPicker !== null) {
      const customPanel = await openPickerCustomTab(motionPicker);
      const createCell = customPanel !== null ? q<HTMLButtonElement>('.dshml-picker-create', customPanel) : null;
      if (createCell) clickable(createCell).click();
      const motionEditor = motionPicker.isConnected
        ? await waitFor(() => q('.dshml-custom-editor', motionPicker), 4000)
        : null;
      const motionTabs = motionEditor !== null ? qa('.dshml-custom-tab', motionEditor) : [];
      if (motionTabs[1]) clickable(motionTabs[1]).click();
      const motionReady = motionEditor !== null ? await waitFor(() => q('.dshml-motion', motionEditor), 3000) : null;
      const motionName = motionEditor !== null ? q<HTMLInputElement>('.dshml-custom-input', motionEditor) : null;
      if (motionName) setInputValue(motionName, '动态测试图标');
      const motionFile =
        motionEditor !== null ? q<HTMLInputElement>('.dshml-motion .dshml-custom-file', motionEditor) : null;
      if (motionFile) {
        const transfer = new DataTransfer();
        transfer.items.add(makeGifFile('motion-test.gif'));
        motionFile.files = transfer.files;
        motionFile.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const studio = motionEditor !== null ? await waitFor(() => q('.dshml-motion-ready', motionEditor), 10000) : null;
      add(
        'importing a GIF opens the motion studio with a timeline and true-size previews',
        true,
        studio !== null &&
          q('.dshml-motion-track', studio) !== null &&
          qa('.dshml-motion-thumb', studio).length === 16 &&
          qa('.dshml-motion-tile', studio).length === 4,
        studio !== null
          ? 'timeline=' +
              String(q('.dshml-motion-track', studio) !== null) +
              ' thumbs=' +
              qa('.dshml-motion-thumb', studio).length +
              ' samples=' +
              qa('.dshml-motion-sample', studio).length +
              ' tiles=' +
              qa('.dshml-motion-tile', studio).length
          : 'no .dshml-motion-ready; drop=' + describeNode(motionReady) + ' file=' + describeNode(motionFile),
      );
      // The merged canvas: one stage that swaps the baked playback for the crop
      // surface, with the transport underneath in both modes.
      const stage = studio !== null ? q('.dshml-motion-stage', studio) : null;
      const resultButton = studio !== null ? qa<HTMLButtonElement>('.dshml-motion-seg-btn', studio)[0] : null;
      const sourceButton = studio !== null ? qa<HTMLButtonElement>('.dshml-motion-seg-btn', studio)[1] : null;
      if (sourceButton) clickable(sourceButton).click();
      // The container can consume a wheel before the image loads. react-easy-crop
      // enables zoom only when it has measured the image and rendered the crop area.
      const cropped = await waitFor(
        () => (stage !== null ? q('.reactEasyCrop_Container:has(.reactEasyCrop_CropArea)', stage) : null),
        4000,
      );
      const zoomPill = stage !== null ? q('.dshml-motion-zoom', stage) : null;
      // The same wheel contract as the still cropper: zoom while there is room,
      // hand the gesture back to the modal at the limit. Read while the source
      // side is still up — switching to Result unmounts the cropper.
      const motionScrollsAtMin =
        cropped !== null ? !wheelCrop(cropped, 120) && zoomValue('.dshml-motion-zoom-range', stage) === 1 : false;
      const motionWheelConsumed = cropped !== null ? wheelCrop(cropped, -120) : false;
      const motionWheelZoom = await waitFor(() => {
        const value = zoomValue('.dshml-motion-zoom-range', stage);
        return value !== null && value > 1.05 ? value : null;
      }, 2000);
      add(
        'the wheel zooms the motion stage crop, and scrolling past its 1× floor reaches the modal',
        true,
        motionWheelConsumed && motionWheelZoom !== null && motionScrollsAtMin,
        'surface=' +
          describeNode(cropped) +
          ' consumed=' +
          String(motionWheelConsumed) +
          ' zoom=' +
          String(motionWheelZoom) +
          ' minScrolls=' +
          String(motionScrollsAtMin),
      );
      if (cropped !== null) {
        wheelCrop(cropped, 120);
        wheelCrop(cropped, 120);
      }
      await waitFor(() => zoomValue('.dshml-motion-zoom-range', stage) === 1, 2000);
      if (resultButton) clickable(resultButton).click();
      const baked = await waitFor(() => (stage !== null ? q('canvas.dshml-motion-canvas', stage) : null), 4000);
      add(
        'the stage swaps between the result canvas and the crop surface without moving',
        true,
        studio !== null &&
          cropped !== null &&
          zoomPill !== null &&
          baked !== null &&
          qa('.dshml-motion-stage', studio).length === 1,
        'stage=' + describeNode(stage) + ' cropper=' + describeNode(cropped) + ' canvas=' + describeNode(baked),
      );
      // Timeline zoom widens the lane instead of re-slicing the strip; the cell
      // count follows, and the source is scanned once into a thumbnail bank.
      const lane = studio !== null ? q<HTMLElement>('.dshml-motion-lane', studio) : null;
      const zoomIn =
        studio !== null ? qa<HTMLButtonElement>('.dshml-motion-zoomctl .dshml-motion-icon-btn', studio)[1] : null;
      const widthBefore = lane !== null ? lane.getBoundingClientRect().width : 0;
      const cellsBefore = studio !== null ? qa('.dshml-motion-thumb', studio).length : 0;
      if (zoomIn) clickable(zoomIn).click();
      const zoomed = await waitFor(() => {
        const next = studio !== null ? q<HTMLElement>('.dshml-motion-lane', studio) : null;
        if (next === null) return null;
        return next.getBoundingClientRect().width > widthBefore * 1.8 ? next : null;
      }, 3000);
      add(
        'zooming the timeline widens the lane and adds thumbnail cells',
        true,
        zoomed !== null && (studio !== null ? qa('.dshml-motion-thumb', studio).length : 0) > cellsBefore,
        'cells ' + cellsBefore + ' → ' + (studio !== null ? qa('.dshml-motion-thumb', studio).length : 0),
      );
      const dock = studio !== null ? q('.dshml-motion-dock', studio) : null;
      const work = studio !== null ? q('.dshml-motion-work', studio) : null;
      add(
        'the size dock is mounted after the work area and always carries a meter and a status line',
        true,
        dock !== null &&
          work !== null &&
          q('.dshml-motion-meter', dock) !== null &&
          q('.dshml-motion-status', dock) !== null &&
          (work.compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        describeNode(dock),
      );
      const firstSample = await waitFor(() => {
        const slider = studio !== null ? q<HTMLInputElement>('.dshml-motion-frames-range', studio) : null;
        const save = motionEditor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', motionEditor) : null;
        return slider !== null && save !== null && save.disabled === false ? { slider, save } : null;
      }, 12000);
      add(
        'the decoded GIF is sampled and encoded inside the atlas budget',
        true,
        firstSample !== null && qa('.dshml-motion-sample', studio).length === Number(firstSample?.slider.value),
        firstSample !== null
          ? 'frames=' +
              String(firstSample.slider.value) +
              ' samples=' +
              qa('.dshml-motion-sample', studio).length +
              ' budget="' +
              text(q('.dshml-motion-dock', studio)).slice(0, 60) +
              '"'
          : 'save stayed disabled while sampling',
      );
      add(
        'the initial sample uses the 12 fps heuristic (10 frames for 0.8s)',
        true,
        firstSample !== null && Number(firstSample.slider.value) === 10,
        firstSample !== null ? 'frames=' + firstSample.slider.value : 'no slider',
      );
      /* ---- drag window: no sampling, no still, playback paused ------------ */
      const transport =
        studio !== null ? qa<HTMLButtonElement>('.dshml-motion-transport .dshml-motion-icon-btn', studio) : [];
      const playButton = transport.length > 1 ? (transport[1] ?? null) : null;
      const motionTrack = studio !== null ? q<HTMLElement>('.dshml-motion-track', studio) : null;
      const inHandle = studio !== null ? q<HTMLButtonElement>('.dshml-motion-handle-in', studio) : null;
      if (firstSample !== null && playButton !== null && motionTrack !== null && inHandle !== null) {
        // Start from playing so the same gesture proves both the pause and the
        // resume half of the transport rule (the fixture's locale is zh).
        if (playButton.getAttribute('aria-label') === '播放') clickable(playButton).click();
        await waitFor(() => playButton.getAttribute('aria-label') === '暂停', 2000);
        resetEncodeProbe();
        inHandle.dispatchEvent(new PointerEvent('pointerdown', { ...pointerAt(motionTrack, 0.02), buttons: 1 }));
        await sleep(50);
        const pausedDuringDrag = playButton.getAttribute('aria-label') === '播放';
        for (const fraction of [0.05, 0.09, 0.14, 0.2]) {
          window.dispatchEvent(new PointerEvent('pointermove', { ...pointerAt(motionTrack, fraction), buttons: 1 }));
          await sleep(20);
        }
        // Hold longer than the 150 ms sample debounce: before A1 this alone ran a
        // full encode round while the pointer was still down.
        await sleep(300);
        const duringDrag = encodeSnapshot();
        add(
          'a timeline drag starts no sampling and encodes no still for the Result stage',
          true,
          duringDrag.atlas === 0 && duringDrag.poster === 0 && duringDrag.still === 0,
          JSON.stringify(duringDrag),
        );
        add(
          'a timeline drag pauses the playing transport',
          true,
          pausedDuringDrag,
          'transport=' + String(playButton.getAttribute('aria-label')),
        );
        window.dispatchEvent(new PointerEvent('pointerup', pointerAt(motionTrack, 0.2)));
        const afterRelease = await waitFor(() => {
          const snapshot = encodeSnapshot();
          return snapshot.atlas > 0 && snapshot.poster > 0 ? snapshot : null;
        }, 12000);
        // A second round would land around the same 150 ms debounce; this beat
        // gives it time to show up before the counts are frozen.
        await sleep(500);
        const settled = encodeSnapshot();
        add(
          'release runs exactly one sampling round and encodes asynchronously',
          true,
          afterRelease !== null && settled.atlas === 1 && settled.poster === 1 && settled.atlasSync === 0,
          JSON.stringify(settled),
        );
        add(
          'release resumes the transport that was playing before the drag',
          true,
          playButton.getAttribute('aria-label') === '暂停',
          'transport=' + String(playButton.getAttribute('aria-label')),
        );
        // Leave the studio paused and on the original range so the saved-geometry
        // assertion below still sees the 0.8 s window (a double-click resets the
        // handle; the restored sample is a full cache hit, so it encodes nothing).
        if (playButton.getAttribute('aria-label') === '暂停') clickable(playButton).click();
        inHandle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        // The restore is a cache hit, but wait for it to land: the save button is
        // still enabled by the dragged result until the reset render commits, so
        // probing only `disabled` here would race the restored sample into the
        // next assertion window.
        await waitFor(() => {
          const handle = studio !== null ? q('.dshml-motion-handle-in', studio) : null;
          const save = motionEditor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', motionEditor) : null;
          return (
            handle !== null && handle.getAttribute('aria-valuenow') === '0' && save !== null && save.disabled === false
          );
        }, 12000);
        await sleep(200);
      } else {
        add('a timeline drag starts no sampling and encodes no still for the Result stage', true, false, 'no track');
        add('a timeline drag pauses the playing transport', true, false, 'no transport');
        add('release runs exactly one sampling round and encodes asynchronously', true, false, 'no track');
        add('release resumes the transport that was playing before the drag', true, false, 'no transport');
      }
      /* ---- a playhead-only drag re-renders, it does not resample ---------- */
      if (firstSample !== null && motionTrack !== null) {
        resetEncodeProbe();
        motionTrack.dispatchEvent(new PointerEvent('pointerdown', { ...pointerAt(motionTrack, 0.4), buttons: 1 }));
        await sleep(60);
        window.dispatchEvent(new PointerEvent('pointerup', pointerAt(motionTrack, 0.4)));
        await sleep(500);
        const playheadOnly = encodeSnapshot();
        add(
          'a playhead-only drag re-renders the stage without resampling',
          true,
          playheadOnly.atlas === 0 && playheadOnly.poster === 0 && playheadOnly.still === 0,
          JSON.stringify(playheadOnly),
        );
      } else {
        add('a playhead-only drag re-renders the stage without resampling', true, false, 'no track');
      }
      /* ---- source view: one asynchronous still for the cropper ------------ */
      if (firstSample !== null && sourceButton && stage !== null && motionTrack !== null) {
        if (playButton !== null && playButton.getAttribute('aria-label') === '暂停') clickable(playButton).click();
        clickable(sourceButton).click();
        const stillCropped = await waitFor(() => q('.reactEasyCrop_Container', stage), 4000);
        if (stillCropped !== null) {
          // The view switch itself produces the first still; let it settle, then
          // reset so the playhead move below is the only encode in the window.
          await waitFor(() => stillEncodes().length > 0, 4000);
          await sleep(200);
          resetEncodeProbe();
        }
        motionTrack.dispatchEvent(new PointerEvent('pointerdown', { ...pointerAt(motionTrack, 0.65), buttons: 1 }));
        await sleep(50);
        window.dispatchEvent(new PointerEvent('pointerup', pointerAt(motionTrack, 0.65)));
        const stillAfterSeek = await waitFor(() => {
          const snapshot = encodeSnapshot();
          return snapshot.still > 0 ? snapshot : null;
        }, 4000);
        await sleep(200);
        const stillSnapshot = encodeSnapshot();
        const cropperImage = q<HTMLImageElement>('img', stillCropped);
        const cropperSrc = cropperImage !== null ? String(cropperImage.getAttribute('src') ?? '') : '';
        add(
          'a Source-view playhead change encodes one still through toBlob at the work-canvas size',
          true,
          stillAfterSeek !== null &&
            stillSnapshot.still === 1 &&
            stillSnapshot.stillSync === 0 &&
            stillSnapshot.stillWidth === 32 &&
            stillSnapshot.stillHeight === 32,
          JSON.stringify(stillSnapshot),
        );
        add(
          'the cropper receives the still as an in-memory object URL',
          true,
          cropperSrc.startsWith('blob:'),
          'src=' + cropperSrc.slice(0, 24),
        );
        add(
          'a playhead-only change in the Source view does not restart sampling',
          true,
          stillSnapshot.atlas === 0 && stillSnapshot.poster === 0,
          JSON.stringify(stillSnapshot),
        );
        if (resultButton) clickable(resultButton).click();
        await waitFor(() => q('canvas.dshml-motion-canvas', stage), 4000);
      } else {
        add(
          'a Source-view playhead change encodes one still through toBlob at the work-canvas size',
          true,
          false,
          'no source button',
        );
        add('the cropper receives the still as an in-memory object URL', true, false, 'no cropper');
        add('a playhead-only change in the Source view does not restart sampling', true, false, 'no source button');
      }
      if (firstSample !== null) {
        setInputValue(firstSample.slider, '6');
        const resampled = await waitFor(() => {
          const cells = studio !== null ? qa('.dshml-motion-sample', studio) : [];
          const save = motionEditor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', motionEditor) : null;
          return cells.length === 6 && save !== null && save.disabled === false ? cells : null;
        }, 12000);
        add(
          'changing the frame count resamples the strip and keeps Save available',
          true,
          resampled !== null,
          'samples=' + qa('.dshml-motion-sample', studio).length,
        );
      }
      const save = motionEditor !== null ? q<HTMLButtonElement>('.dshml-custom-btn-primary', motionEditor) : null;
      if (save) clickable(save).click();
      const closed = await waitFor(() => !motionPicker.isConnected || !visible(motionPicker), 12000);
      await sleep(150);
      add(
        'closing the editor revokes the still object URLs it created',
        true,
        liveStillUrls.size === 0,
        'live object URLs=' + String(liveStillUrls.size),
      );
      const motionCall = H.mutateCalls
        .slice(motionFlowStart)
        .find((call) => JSON.stringify(call).indexOf('customIcons') >= 0);
      const motionOp = findSetOp(Array.isArray(motionCall) ? [motionCall] : [], 'customIcons', 2);
      const motionPath = motionOp !== null && Array.isArray(motionOp.path) ? motionOp.path : null;
      motionId = motionPath !== null && motionPath[1] !== undefined ? String(motionPath[1]) : '';
      motionValue = motionOp !== null && isRecord(motionOp.value) ? motionOp.value : null;
      const motionDoc = motionValue !== null && isRecord(motionValue.motion) ? motionValue.motion : null;
      const atlas = motionDoc !== null && typeof motionDoc.atlas === 'string' ? motionDoc.atlas : '';
      add(
        'saving a motion icon writes the poster and the sampled atlas',
        true,
        closed !== null &&
          motionId !== '' &&
          motionValue !== null &&
          typeof motionValue.image === 'string' &&
          /^data:image\/(?:png|webp);base64,/.test(motionValue.image) &&
          /^data:image\/(?:png|webp);base64,/.test(atlas),
        motionValue !== null
          ? 'id=' + motionId + ' image=' + previewValue(motionValue.image, 32) + ' atlas=' + previewValue(atlas, 32)
          : 'no customIcons set op; calls=' + JSON.stringify(H.mutateCalls.slice(motionFlowStart)),
      );
      add(
        'the stored motion geometry matches the sampled range (6 frames, 128px, 7.5fps)',
        true,
        motionDoc !== null && motionDoc.frames === 6 && motionDoc.frameWidth === 128 && motionDoc.fps === 7.5,
        motionDoc !== null
          ? JSON.stringify({ frames: motionDoc.frames, fps: motionDoc.fps, frameWidth: motionDoc.frameWidth })
          : 'no motion record',
      );
      const motionFrames = motionDoc !== null && typeof motionDoc.frames === 'number' ? motionDoc.frames : 0;
      const motionFrameWidth =
        motionDoc !== null && typeof motionDoc.frameWidth === 'number' ? motionDoc.frameWidth : 0;
      add(
        'the sampled atlas stays inside the 4096px / 128KiB sprite budget',
        true,
        motionDoc !== null && motionFrames * motionFrameWidth <= 4096 && atlas.length <= 131072,
        motionDoc !== null
          ? 'width=' + String(motionFrames * motionFrameWidth) + ' chars=' + atlas.length
          : 'no motion record',
      );
      const motionOverride =
        Array.isArray(motionCall) &&
        motionCall.some((op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'modelIcons')
          ? (motionCall as unknown[]).find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'modelIcons',
            )
          : null;
      add(
        'the motion icon is applied to the current model as custom:<id>',
        true,
        motionId !== '' && isRecord(motionOverride) && motionOverride.value === 'custom:' + motionId,
        motionOverride !== null ? JSON.stringify(motionOverride) : 'no modelIcons op',
      );
      add(
        'the motion icon persists in the settings document',
        true,
        motionId !== '' && isRecord(settingsValue.customIcons) && isRecord(settingsValue.customIcons[motionId]),
        'customIcons keys=' +
          (isRecord(settingsValue.customIcons) ? Object.keys(settingsValue.customIcons).join(',') : 'none'),
      );
    } else {
      add('importing a GIF opens the motion studio with a timeline and true-size previews', true, false, 'no picker');
    }

    if (motionId !== '') {
      const hoverPicker = await openModelPicker();
      if (hoverPicker !== null) {
        const cell = await waitFor(() => q('.dshml-picker-custom-cell', hoverPicker), 5000);
        const badge = cell !== null ? q('.dshml-picker-motion-badge', cell) : null;
        add(
          'the motion icon carries its badge on the Custom tab',
          true,
          badge !== null && text(badge) === '动',
          badge !== null ? 'badge="' + text(badge) + '"' : 'no .dshml-picker-motion-badge',
        );
        const option = cell !== null ? q<HTMLElement>('.dshml-picker-option', cell) : null;
        const posterHtml = option !== null ? option.innerHTML : '';
        add(
          'the picker draws the motion poster before any interaction',
          true,
          posterHtml.indexOf('<image') >= 0 && posterHtml.indexOf('<animate') < 0,
          posterHtml.slice(0, 120),
        );
        const optionMark = option !== null ? q<HTMLElement>('.dshml-picker-option-mark', option) : null;
        if (option !== null && optionMark !== null) {
          optionMark.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: null }));
          const animated = await waitFor(() => {
            const html = option.innerHTML;
            return html.indexOf('<animate') >= 0 ? html : null;
          }, 4000);
          add(
            'hovering plays the sampled atlas in the picker',
            true,
            animated !== null,
            animated !== null ? animated.slice(0, 120) : 'no <animate> after pointerover',
          );
          const playingAlpha = optionMark !== null ? await rasterAlphaProbe(optionMark.innerHTML, 64) : null;
          add(
            'the playing mark paints a full square frame inside the rounded tile',
            true,
            playingAlpha !== null &&
              playingAlpha.corner <= 8 &&
              playingAlpha.topCenter >= 200 &&
              playingAlpha.bottomCenter >= 200 &&
              playingAlpha.center >= 200,
            playingAlpha !== null ? JSON.stringify(playingAlpha) : 'could not rasterize the playing mark',
          );
          optionMark.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
          const posterAgain = await waitFor(() => {
            const html = option.innerHTML;
            return html.indexOf('<animate') < 0 && html.indexOf('<image') >= 0 ? html : null;
          }, 4000);
          add(
            'leaving the cell returns to the poster',
            true,
            posterAgain !== null,
            posterAgain !== null ? posterAgain.slice(0, 80) : 'mark stayed animated',
          );
        }
        const closeButton = q<HTMLButtonElement>('.dshml-picker-close', hoverPicker);
        if (closeButton) clickable(closeButton).click();
        await waitFor(() => !hoverPicker.isConnected || !visible(hoverPicker), 4000);
      } else {
        add('the motion icon carries its badge in the picker group', true, false, 'no picker');
      }
    }

    // Never leave an extra picker mounted: the later section-page scenario opens
    // pickers of its own and `findPicker()` must not resolve this one.
    for (const leftover of qa('[data-dshml-picker]')) {
      if (!leftover.isConnected || !visible(leftover)) continue;
      const closeButton = q<HTMLButtonElement>('.dshml-picker-close', leftover);
      if (closeButton) clickable(closeButton).click();
    }
    await waitFor(() => qa('[data-dshml-picker]').filter(visible).length === 0, 4000);

    // Composer label contribution: still registered, and it honours the override.
    const labelRegistration = H.registrations.filter(
      (registration) => registration.options && registration.options.name === 'conversation.input.model.label',
    )[0];
    add(
      'composer label contribution still registers at priority -1',
      false,
      !!labelRegistration && labelRegistration.options?.priority === -1,
      labelRegistration ? 'priority=' + String(labelRegistration.options?.priority) : 'not registered',
    );
    add(
      'settings.section contribution registers the Model icons page',
      false,
      H.registrations.some(
        (registration) =>
          registration.options &&
          registration.options.name === 'settings.section' &&
          registration.options.id === 'model-logos',
      ),
      'registrations=' + JSON.stringify(H.registrations.map((registration) => registration.options)),
    );

    /* ------------- Model icons page: provider group (task-1 contract) -------- */
    // The page lists one row per provider route, not only per model pair: the
    // vendor icon has to be configurable there as well, and the summary line
    // carries the per-scope counts the DOM gate reads as data hooks.
    const sectionRegistration = H.registrations.find(
      (registration) => registration.options?.name === 'settings.section',
    );
    let sectionHost: HTMLElement | null = null;
    let sectionRoot: ReactRootLike | null = null;
    if (sectionRegistration && window.React && window.ReactDOM) {
      const host = document.createElement('div');
      // Off screen, exactly like the composer probes below: the Settings fixture
      // and its screenshot must not gain a second, unrelated panel.
      host.id = 'dshml-section-probe';
      host.style.cssText = 'position:fixed;left:-10000px;top:0;width:720px';
      document.body.appendChild(host);
      sectionHost = host;
      const mounted = window.ReactDOM.createRoot(host);
      sectionRoot = mounted;
      try {
        mounted.render(window.React.createElement(sectionRegistration.component, {}));
        const providerRows = await waitFor(() => {
          const rows = qa('[data-dshml-provider-row]', host);
          return rows.length >= 2 ? rows : null;
        }, 6000);
        const providerRowIds = (providerRows ?? []).map((row) => row.getAttribute('data-dshml-provider-row'));
        add(
          'Model icons page lists a provider row for the official and the declared channel',
          true,
          providerRowIds.indexOf(config.officialProvider.id) >= 0 &&
            providerRowIds.indexOf(config.customProvider.id) >= 0,
          'provider rows=' + JSON.stringify(providerRowIds),
        );

        const catalog = q<HTMLElement>('.dshml-section-catalog', host);
        const catalogScroll = q<HTMLElement>('.dshml-section-scroll', catalog);
        const rowList = q<HTMLElement>('.dshml-section-rows', catalogScroll);
        const sectionSearch = q<HTMLInputElement>('.dshml-section-search', host);
        if (!catalog || !catalogScroll || !rowList || !sectionSearch) throw new Error('Missing Model icons catalog');
        const frameStyle = getComputedStyle(catalog);
        const scrollStyle = getComputedStyle(catalogScroll);
        const frameBounds = catalog.getBoundingClientRect();
        const searchBounds = sectionSearch.getBoundingClientRect();
        add(
          'one catalog frame contains the search above the keyboard-scrollable results',
          true,
          catalog.contains(sectionSearch) &&
            searchBounds.top > frameBounds.top &&
            searchBounds.bottom <= catalogScroll.getBoundingClientRect().top &&
            catalogScroll.tabIndex === 0 &&
            scrollStyle.overflowY === 'auto' &&
            parseFloat(frameStyle.borderTopWidth) > 0 &&
            getComputedStyle(rowList).borderTopWidth === '0px',
          {
            frame: frameStyle.borderTopWidth,
            list: getComputedStyle(rowList).borderTopWidth,
          },
        );
        const topInset = searchBounds.top - frameBounds.top;
        const leftInset = searchBounds.left - frameBounds.left;
        const rightInset = frameBounds.right - searchBounds.right;
        add(
          'the search has equal top, left and right insets within the catalog frame',
          true,
          topInset > 0 && Math.abs(topInset - leftInset) <= 1 && Math.abs(topInset - rightInset) <= 1,
          { top: topInset, left: leftInset, right: rightInset },
        );
        const searchIcon = q<SVGSVGElement>('.dshml-section-search-icon', catalog);
        const iconBounds = searchIcon?.getBoundingClientRect();
        const searchPadding = parseFloat(getComputedStyle(sectionSearch).paddingLeft);
        add(
          'the decorative magnifier is centered inside the search input before its text',
          true,
          iconBounds !== undefined &&
            iconBounds.width > 0 &&
            iconBounds.left > searchBounds.left &&
            iconBounds.right < searchBounds.left + searchPadding &&
            Math.abs((iconBounds.top + iconBounds.bottom - searchBounds.top - searchBounds.bottom) / 2) <= 1 &&
            searchIcon?.getAttribute('aria-hidden') === 'true' &&
            getComputedStyle(searchIcon).pointerEvents === 'none',
          { input: searchBounds.toJSON(), icon: iconBounds?.toJSON(), searchPadding },
        );

        const manual = q<HTMLFormElement>('.dshml-section-manual', host);
        const manualControls = qa('.dshml-section-input, button[type="submit"]', manual).map((node) =>
          node.getBoundingClientRect(),
        );
        add(
          'the two manual ID inputs and the picker button share a height and baseline',
          true,
          manualControls.length === 3 &&
            manualControls.every((box) => box.height === 30 && box.bottom === manualControls[0]?.bottom),
          manualControls.map((box) => ({ height: box.height, bottom: box.bottom })),
        );

        const manualModelId = 'manual-model-with-a-long-id-outside-of-the-provider-catalog';
        form.mutate([{ op: 'set', path: ['modelIcons', 'external-provider', manualModelId], value: 'none' }]);
        setInputValue(sectionSearch, manualModelId);
        const manualRow = await waitFor(() =>
          qa('.dshml-section-row', catalogScroll).find((row) => text(row).includes(manualModelId)),
        );
        if (!manualRow) throw new Error('Missing external model row');
        const sectionWidth = host.style.width;
        host.style.width = '320px';
        const manualName = q('.dshml-section-row-name', manualRow)?.getBoundingClientRect();
        const manualActions = q('.dshml-section-actions', manualRow)?.getBoundingClientRect();
        add(
          'narrow Settings keeps the manual model label above its actions with no horizontal overflow',
          true,
          manualName !== undefined &&
            manualActions !== undefined &&
            manualName.width >= 150 &&
            manualName.bottom <= manualActions.top &&
            catalogScroll.scrollWidth <= catalogScroll.clientWidth,
          { name: manualName?.width, nameBottom: manualName?.bottom, actionsTop: manualActions?.top },
        );
        const openDelete = q<HTMLButtonElement>('.dshml-section-default[aria-expanded="false"]', manualRow);
        const writesBeforeDelete = H.mutateCalls.length;
        openDelete?.click();
        const confirmRow = await waitFor(() => q<HTMLElement>('.dshml-section-row-confirm', manualRow));
        const cancelDelete = confirmRow?.querySelector('button');
        const promptedWithoutWriting =
          openDelete?.getAttribute('aria-expanded') === 'true' &&
          confirmRow !== null &&
          text(confirmRow).includes(manualModelId) &&
          document.activeElement === cancelDelete &&
          H.mutateCalls.length === writesBeforeDelete;
        cancelDelete?.click();
        const canceled = await waitFor(
          () => !q('.dshml-section-row-confirm', manualRow) && document.activeElement === openDelete,
        );
        add(
          'switching a manual override to Default requires confirmation and Cancel restores focus without writing',
          true,
          promptedWithoutWriting && Boolean(canceled) && H.mutateCalls.length === writesBeforeDelete,
          text(confirmRow),
        );
        openDelete?.click();
        const deleteSubmit = await waitFor(() =>
          q<HTMLButtonElement>('.dshml-section-row-confirm .dshml-section-btn-danger', manualRow),
        );
        deleteSubmit?.click();
        const deleteWrite = await waitFor(() =>
          H.mutateCalls
            .slice(writesBeforeDelete)
            .some(
              (call) =>
                Array.isArray(call) &&
                call.some(
                  (op) =>
                    isRecord(op) &&
                    op.op === 'unset' &&
                    JSON.stringify(op.path) === JSON.stringify(['modelIcons', 'external-provider', manualModelId]),
                ),
            ),
        );
        const emptySearch = await waitFor(() => q('[role="status"]', catalogScroll));
        add(
          'confirming deletion unsets only the manual pair and shows the in-frame empty state',
          true,
          Boolean(deleteWrite) &&
            !manualRow.isConnected &&
            emptySearch !== null &&
            document.activeElement === sectionSearch,
          text(emptySearch),
        );
        setInputValue(sectionSearch, '');
        await waitFor(() => q('[data-dshml-provider-row]', catalogScroll));
        host.style.width = sectionWidth;

        const appearancePanel = q('[data-dshml-appearance-settings]', host);
        if (!appearancePanel) throw new Error('Missing appearance settings');
        const field = (name: string): HTMLButtonElement | null =>
          q<HTMLButtonElement>('button[role="combobox"][data-dshml-appearance-field="' + name + '"]', appearancePanel);
        const scope = q<HTMLButtonElement>('button[role="combobox"][data-dshml-appearance-icon]', appearancePanel);
        const appearanceMenu = (button: HTMLButtonElement): HTMLElement | null => {
          const listboxId = button.getAttribute('aria-controls');
          if (listboxId === null || button.getAttribute('aria-expanded') !== 'true') return null;
          return q('#' + CSS.escape(listboxId) + '[role="listbox"]');
        };
        const appearanceSearch = (button: HTMLButtonElement): HTMLInputElement | null => {
          const menu = appearanceMenu(button)?.parentElement;
          return menu ? q<HTMLInputElement>('input[type="search"]', menu) : null;
        };
        const activeAppearanceOption = (control: HTMLElement): HTMLElement | null => {
          const optionId = control.getAttribute('aria-activedescendant');
          return optionId === null ? null : q('#' + CSS.escape(optionId) + '[role="option"]');
        };
        const chooseAppearance = async (button: HTMLButtonElement | null, value: string): Promise<void> => {
          if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') {
            throw new Error('Appearance control is unavailable');
          }
          button.click();
          const listbox = await waitFor(() => appearanceMenu(button));
          if (!listbox) throw new Error('Missing appearance menu');
          const option = qa('[role="option"]', listbox).find((entry) => entry.dataset.value === value);
          if (!option) throw new Error('Missing appearance option: ' + value);
          option.click();
          const updated = await waitFor(
            () =>
              !button.disabled &&
              button.getAttribute('aria-disabled') !== 'true' &&
              button.dataset.value === value &&
              button.getAttribute('aria-expanded') === 'false',
          );
          if (!updated) throw new Error('Appearance selection did not update: ' + value);
        };
        const preview = (): SVGSVGElement | null => q<SVGSVGElement>('.dshml-section-mark svg', appearancePanel);
        const initialSectionWidth = host.style.width;
        host.style.width = '320px';
        const narrowBounds = appearancePanel.getBoundingClientRect();
        const controls = qa('button[role="combobox"]', appearancePanel).map((element) =>
          element.getBoundingClientRect(),
        );
        add(
          'the appearance editor lays its five controls in one column in a narrow Settings panel',
          true,
          controls.length === 5 &&
            controls.every(
              (box, index) =>
                box.width > 0 &&
                box.left >= narrowBounds.left &&
                box.right <= narrowBounds.right &&
                (index === 0 || box.top >= (controls[index - 1]?.bottom ?? 0)),
            ),
          controls.map((box) => ({ left: box.left, top: box.top, width: box.width })),
        );
        host.style.width = initialSectionWidth;
        add(
          'appearance defaults to original colors on a plate at the default size',
          true,
          field('plate')?.dataset.value === 'tile' &&
            field('color')?.dataset.value === 'brand' &&
            field('size')?.dataset.value === 'default' &&
            field('sizing')?.dataset.value === 'original' &&
            q('select', appearancePanel) === null,
          preview()?.outerHTML.slice(0, 130) ?? 'missing preview',
        );
        await chooseAppearance(field('plate'), 'none');

        const color = field('color');
        if (!color || !scope) throw new Error('Appearance dropdown triggers did not render');
        const pressColor = (key: string): void => {
          color.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        };
        color.focus();
        pressColor('ArrowDown');
        const colorMenu = await waitFor(() => appearanceMenu(color));
        if (!colorMenu) throw new Error('Arrow Down did not open the Color menu');
        if (activeAppearanceOption(color)?.dataset.value !== 'mono') pressColor('ArrowDown');
        const activeMono = await waitFor(() => activeAppearanceOption(color)?.dataset.value === 'mono');
        pressColor('ArrowUp');
        const activeBrand = await waitFor(() => activeAppearanceOption(color)?.dataset.value === 'brand');
        pressColor('ArrowDown');
        await waitFor(() => activeAppearanceOption(color)?.dataset.value === 'mono');
        add(
          'the appearance dropdown separates keyboard navigation from the selected value',
          true,
          activeMono === true &&
            activeBrand === true &&
            document.activeElement === color &&
            q('input[type="search"]', colorMenu.parentElement) === null &&
            color.getAttribute('aria-expanded') === 'true' &&
            q('[role="option"][aria-selected="true"]', colorMenu)?.dataset.value === 'brand' &&
            color.dataset.value === 'brand',
          'active=' + activeAppearanceOption(color)?.dataset.value + ', selected=' + color.dataset.value,
        );
        const beforeEscape = H.mutateCalls.length;
        pressColor('Escape');
        const closedOnEscape = await waitFor(() => color.getAttribute('aria-expanded') === 'false');
        add(
          'Escape closes an appearance dropdown and keeps focus and the original selection',
          true,
          closedOnEscape === true &&
            document.activeElement === color &&
            color.dataset.value === 'brand' &&
            H.mutateCalls.length === beforeEscape,
          'expanded=' + color.getAttribute('aria-expanded') + ', value=' + color.dataset.value,
        );
        pressColor('ArrowDown');
        await waitFor(() => appearanceMenu(color));
        if (activeAppearanceOption(color)?.dataset.value !== 'mono') pressColor('ArrowDown');
        await waitFor(() => activeAppearanceOption(color)?.dataset.value === 'mono');
        pressColor('Enter');
        const colorSaved = await waitFor(
          () => color.dataset.value === 'mono' && color.getAttribute('aria-disabled') !== 'true',
        );
        add(
          'Enter selects the active appearance option and closes the dropdown',
          true,
          colorSaved === true && color.getAttribute('aria-expanded') === 'false',
          'value=' + color.dataset.value + ', expanded=' + color.getAttribute('aria-expanded'),
        );
        await chooseAppearance(field('size'), 'large');

        const accountSvg = (): SVGSVGElement | null =>
          q<SVGSVGElement>('[data-dshml-vendor="' + config.accountProvider.id + '"] > svg', root);
        const whaleWidth = (): number =>
          accountSvg()?.querySelector('.dshml-art-single')?.getBoundingClientRect().width ?? 0;
        const originalWidth = whaleWidth();
        await chooseAppearance(field('sizing'), 'optical');
        const enlarged = await waitFor(() => whaleWidth() > originalWidth && whaleWidth());
        const savedAppearance = settingsValue.appearance;
        add(
          'optical sizing persists and enlarges the mounted DeepSeek glyph within its chosen 26px icon',
          true,
          originalWidth > 0 &&
            enlarged !== null &&
            isRecord(savedAppearance) &&
            savedAppearance.sizing === 'optical' &&
            field('size')?.dataset.value === 'large' &&
            accountSvg()?.getBoundingClientRect().width === 26,
          { originalWidth, enlarged, iconWidth: accountSvg()?.getBoundingClientRect().width },
        );
        await chooseAppearance(field('sizing'), 'original');
        const originalRestored = await waitFor(() => whaleWidth() === originalWidth);
        add(
          'switching back to original sizing restores the original glyph width',
          true,
          originalRestored === true && originalWidth > 0,
          { originalWidth, restoredWidth: whaleWidth() },
        );

        const initialHostStyle = host.style.cssText;
        try {
          host.style.width = '320px';
          host.style.left = Math.max(0, window.innerWidth - 323) + 'px';
          host.style.top = Math.max(0, window.innerHeight - scope.getBoundingClientRect().bottom - 8) + 'px';
          scope.click();
          const scopeList = await waitFor(() => {
            const listbox = appearanceMenu(scope);
            return visible(listbox) ? listbox : null;
          });
          if (!scopeList) throw new Error('Missing scope list');
          const scopeMenu = scopeList.parentElement;
          const scopeSearch = appearanceSearch(scope);
          if (!scopeSearch) throw new Error('Missing scope search');
          const menuBox = scopeMenu?.getBoundingClientRect();
          const scopeOptions = qa('[role="option"]', scopeList);
          const searchBox = scopeSearch.getBoundingClientRect();
          const pressScopeSearch = (key: string, isComposing = false): void => {
            scopeSearch.dispatchEvent(
              new KeyboardEvent('keydown', { key, isComposing, bubbles: true, cancelable: true }),
            );
          };
          add(
            'the appearance scope opens within the viewport and focuses the search above the scrollable list',
            true,
            menuBox !== undefined &&
              menuBox.left >= 0 &&
              menuBox.right <= window.innerWidth &&
              menuBox.top >= 0 &&
              menuBox.bottom <= window.innerHeight &&
              menuBox.bottom <= scope.getBoundingClientRect().top &&
              scopeOptions.length > 100 &&
              scopeList.scrollHeight > scopeList.clientHeight &&
              searchBox.bottom <= scopeList.getBoundingClientRect().top &&
              document.activeElement === scopeSearch,
            'options=' + scopeOptions.length + ', bounds=' + JSON.stringify(menuBox),
          );
          pressScopeSearch('ArrowUp');
          const lastOption = await waitFor(() => {
            const active = activeAppearanceOption(scopeSearch);
            return active === scopeOptions.at(-1) ? active : null;
          });
          const lastBox = lastOption?.getBoundingClientRect();
          add(
            'scope search keeps its position and focus as keyboard navigation scrolls the list',
            true,
            !!lastBox &&
              !!menuBox &&
              lastBox.top >= searchBox.bottom &&
              lastBox.bottom <= menuBox.bottom + 1 &&
              scopeSearch.getBoundingClientRect().top === searchBox.top &&
              document.activeElement === scopeSearch &&
              scope.dataset.value === '',
            'active=' + lastOption?.dataset.value + ', scroll top=' + scopeList.scrollTop,
          );

          setInputValue(scopeSearch, '  MOONSHOT AI  ');
          const moonshot = await waitFor(() => activeAppearanceOption(scopeSearch)?.dataset.value === 'moonshot');
          add(
            'scope search matches the English brand name in Chinese settings and hides empty groups',
            true,
            moonshot === true &&
              qa('[role="option"]', scopeList).length === 1 &&
              qa('[role="group"]', scopeList).length === 1 &&
              text(activeAppearanceOption(scopeSearch)).includes('月之暗面') &&
              scope.dataset.value === '',
            text(scopeList),
          );
          setInputValue(scopeSearch, '千问');
          const qwen = await waitFor(() => activeAppearanceOption(scopeSearch)?.dataset.value === 'qwen');
          pressScopeSearch('Enter', true);
          add(
            'scope search matches Chinese names and lets the IME confirm composition before selecting',
            true,
            qwen === true && scope.getAttribute('aria-expanded') === 'true' && scope.dataset.value === '',
            text(scopeList),
          );

          setInputValue(scopeSearch, 'no-such-logo');
          const empty = await waitFor(() => q('[role="status"]', scopeMenu));
          pressScopeSearch('Enter');
          add(
            'scope search shows an empty state and keeps the current selection when there are no matches',
            true,
            text(empty) === '没有匹配的图标' &&
              qa('[role="option"]', scopeList).length === 0 &&
              activeAppearanceOption(scopeSearch) === null &&
              scope.getAttribute('aria-expanded') === 'true' &&
              scope.dataset.value === '',
            text(empty),
          );

          pressScopeSearch('Escape');
          await waitFor(() => appearanceMenu(scope) === null);
          const escapedToScope = document.activeElement === scope && scope.dataset.value === '';
          scope.click();
          const reopenedSearch = await waitFor(() => appearanceSearch(scope));
          add(
            'Escape restores focus to the scope trigger and reopening clears the search',
            true,
            escapedToScope &&
              reopenedSearch?.value === '' &&
              document.activeElement === reopenedSearch &&
              qa('[role="option"]', appearanceMenu(scope)).length === scopeOptions.length,
            { escapedToScope, query: reopenedSearch?.value, focused: document.activeElement === reopenedSearch },
          );
          document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          const closedOutside = await waitFor(() => scope.getAttribute('aria-expanded') === 'false');
          add(
            'a pointer click outside dismisses the appearance menu without changing its value',
            true,
            closedOutside === true && scope.dataset.value === '',
            'expanded=' + scope.getAttribute('aria-expanded'),
          );
        } finally {
          host.style.cssText = initialHostStyle;
        }
        const globalPreview = preview();
        const plate = globalPreview?.querySelector('.dshml-art-plate');
        add(
          'global appearance hides the plate, applies theme grayscale and resizes the Settings marks',
          true,
          globalPreview?.dataset.dshmlColor === 'mono' &&
            !!plate &&
            getComputedStyle(plate).display === 'none' &&
            globalPreview.getBoundingClientRect().width === 26 &&
            q('.dshml-vendor > svg', root)?.getBoundingClientRect().width === 26,
          globalPreview?.outerHTML.slice(0, 130) ?? 'missing preview',
        );
        const ink = globalPreview?.querySelector('path');
        if (ink && globalPreview?.parentElement) {
          const container = globalPreview.parentElement;
          container.style.color = 'rgb(32, 36, 44)';
          const lightInk = getComputedStyle(ink).fill;
          container.style.color = 'rgb(233, 235, 239)';
          const darkInk = getComputedStyle(ink).fill;
          container.style.removeProperty('color');
          add(
            'a mounted monochrome logo tracks the local foreground across theme changes',
            true,
            lightInk === 'rgb(32, 36, 44)' && darkInk === 'rgb(233, 235, 239)',
            lightInk + ' → ' + darkInk,
          );
        } else {
          add(
            'a mounted monochrome logo tracks the local foreground across theme changes',
            true,
            false,
            'missing glyph',
          );
        }
        scope.click();
        const brandSearch = await waitFor(() => appearanceSearch(scope));
        if (!brandSearch) throw new Error('Missing scope search');
        setInputValue(brandSearch, 'Google');
        await waitFor(() => activeAppearanceOption(brandSearch)?.dataset.value === 'google');
        brandSearch.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        const brandSelected = await waitFor(() => scope.dataset.value === 'google' && appearanceMenu(scope) === null);
        add(
          'Enter selects the highlighted search result and restores focus to the scope trigger',
          true,
          brandSelected === true && document.activeElement === scope,
          'selected=' + scope.dataset.value,
        );
        await waitFor(() => field('size') === null);
        await chooseAppearance(field('color'), 'brand');
        add(
          'a brand can override color while inheriting the global plate',
          true,
          field('plate')?.dataset.value === '' &&
            preview()?.dataset.dshmlPlate === 'none' &&
            preview()?.dataset.dshmlColor === undefined &&
            field('size') === null &&
            field('sizing') === null,
          preview()?.outerHTML.slice(0, 130) ?? 'missing preview',
        );
        await chooseAppearance(field('plate'), 'tile');
        await chooseAppearance(field('color'), '');
        add(
          'a brand can restore inherited color without clearing its own plate choice',
          true,
          field('plate')?.dataset.value === 'tile' &&
            !!preview() &&
            preview()?.dataset.dshmlPlate === undefined &&
            preview()?.dataset.dshmlColor === 'mono',
          preview()?.outerHTML.slice(0, 130) ?? 'missing preview',
        );
        q<HTMLButtonElement>('[data-dshml-appearance-reset]', appearancePanel)?.click();
        const restored = await waitFor(
          () => field('plate')?.dataset.value === '' && preview()?.dataset.dshmlPlate === 'none',
        );
        add(
          'resetting the brand restores both global choices',
          true,
          restored === true && preview()?.dataset.dshmlColor === 'mono',
          preview()?.outerHTML.slice(0, 130) ?? 'missing preview',
        );

        // The global appearance is still transparent and grayscale. Switch
        // individual previews back to brand colors through the real controls.
        await chooseAppearance(scope, 'qwen');
        await chooseAppearance(field('color'), 'brand');
        const qwenPreview = preview();
        const qwenPath = qwenPreview?.querySelector('path');
        if (!qwenPreview || !qwenPath) throw new Error('Missing Qwen preview');
        qwenPreview.style.colorScheme = 'light';
        const qwenLight = getComputedStyle(qwenPath).fill;
        qwenPreview.style.colorScheme = 'dark';
        const qwenDark = getComputedStyle(qwenPath).fill;
        add(
          'transparent Qwen follows the active color scheme without remounting',
          true,
          qwenLight === 'rgb(8, 45, 255)' && qwenDark === 'rgb(255, 255, 255)',
          JSON.stringify({ qwenLight, qwenDark }),
        );

        await chooseAppearance(scope, 'kimi');
        const kimiFills = () =>
          Array.from(preview()?.querySelectorAll('path') ?? [], (path) => getComputedStyle(path).fill);
        const grayKimi = kimiFills();
        await chooseAppearance(field('color'), 'brand');
        const bareKimi = kimiFills();
        const kimiForeground = getComputedStyle(preview() ?? appearancePanel).color;
        await chooseAppearance(field('plate'), 'tile');
        const tiledKimi = kimiFills();
        add(
          'Kimi keeps the blue dot in brand color and merges both parts in grayscale',
          true,
          grayKimi.length === 2 &&
            grayKimi[0] === grayKimi[1] &&
            bareKimi[0] === 'rgb(23, 131, 255)' &&
            bareKimi[1] === kimiForeground &&
            tiledKimi[0] === bareKimi[0] &&
            tiledKimi[1] === 'rgb(255, 255, 255)',
          JSON.stringify({ grayKimi, bareKimi, kimiForeground, tiledKimi }),
        );

        await chooseAppearance(scope, 'minimax');
        const waveStyle = () => {
          const wave = preview();
          if (!wave) throw new Error('Missing MiniMax preview');
          const style = getComputedStyle(wave);
          return {
            background: style.backgroundImage,
            mask: style.maskImage.includes('data:image/svg+xml,') ? 'waveform' : style.maskImage,
            size: style.maskSize,
            radius: style.borderRadius,
          };
        };
        const grayWave = waveStyle();
        await chooseAppearance(field('color'), 'brand');
        const bareWave = waveStyle();
        await chooseAppearance(scope, '');
        await chooseAppearance(field('sizing'), 'optical');
        await chooseAppearance(scope, 'minimax');
        const opticalWave = waveStyle();
        add(
          'optical sizing enlarges the transparent MiniMax waveform',
          true,
          bareWave.mask === 'waveform' &&
            bareWave.size === '100% auto' &&
            opticalWave.mask === 'waveform' &&
            opticalWave.size === '110% auto',
          JSON.stringify({ bareWave, opticalWave }),
        );
        await chooseAppearance(field('plate'), 'tile');
        const tiledWave = waveStyle();
        add(
          'MiniMax applies the gradient to the bare waveform or the rounded plate and leaves grayscale unmasked',
          true,
          grayWave.background === 'none' &&
            grayWave.mask === 'none' &&
            bareWave.background.includes('rgb(226, 22, 126)') &&
            bareWave.background.includes('rgb(254, 96, 60)') &&
            tiledWave.background === bareWave.background &&
            tiledWave.mask === 'none' &&
            tiledWave.radius === '25%',
          JSON.stringify({ grayWave, bareWave, tiledWave }),
        );
        form.mutate([{ op: 'unset', path: ['appearance'] }]);

        // Motion playback per surface: four rows, three modes each, and the
        // default policy the plan documents (composer always, lists hover).
        const playbackGroup = q('[data-dshml-playback-settings="1"]', host);
        const playbackRows = playbackGroup !== null ? qa('[data-dshml-playback-surface]', playbackGroup) : [];
        const manualForm = q('.dshml-section-manual', host);
        const playbackBorder = playbackGroup !== null ? getComputedStyle(playbackGroup).borderTopWidth : null;
        const sectionGap =
          playbackGroup !== null && manualForm !== null
            ? playbackGroup.getBoundingClientRect().top - manualForm.getBoundingClientRect().bottom
            : 0;
        add(
          'whitespace separates Manual pair from Motion playback',
          true,
          playbackBorder === '0px' && sectionGap >= 16,
          { border: playbackBorder, gap: sectionGap },
        );

        const iconSwitcher = q('.dshml-section-actions', catalogScroll);
        const iconSwitcherStyle = iconSwitcher !== null ? getComputedStyle(iconSwitcher) : null;
        const playbackSwitchers = playbackGroup !== null ? qa('.dshml-section-modes', playbackGroup) : [];
        const playbackSwitcherWidths = playbackSwitchers.map((switcher) =>
          qa('button', switcher).map((button) => button.getBoundingClientRect().width),
        );
        add(
          'playback uses the icon switcher track style with three equal-width segments',
          true,
          iconSwitcherStyle !== null &&
            playbackSwitchers.length === 4 &&
            playbackSwitchers.every((switcher, index) => {
              const style = getComputedStyle(switcher);
              const widths = playbackSwitcherWidths[index];
              return (
                style.backgroundColor === iconSwitcherStyle.backgroundColor &&
                style.borderRadius === iconSwitcherStyle.borderRadius &&
                style.padding === iconSwitcherStyle.padding &&
                style.columnGap === iconSwitcherStyle.columnGap &&
                widths?.length === 3 &&
                Math.min(...widths) > 0 &&
                Math.max(...widths) - Math.min(...widths) < 1
              );
            }),
          playbackSwitcherWidths,
        );
        const playbackPressed = (surface: string, mode: string): boolean => {
          const row = playbackRows.find(
            (candidate) => candidate.getAttribute('data-dshml-playback-surface') === surface,
          );
          const button = row !== undefined ? q('[data-dshml-playback-mode="' + mode + '"]', row) : null;
          return button !== null && button.getAttribute('aria-pressed') === 'true';
        };
        add(
          'Model icons page offers a four-surface, three-mode motion playback group',
          true,
          playbackGroup !== null &&
            playbackRows.length === 4 &&
            ['composer', 'settings', 'iconsPage', 'picker'].every((surface) =>
              playbackRows.some((row) => row.getAttribute('data-dshml-playback-surface') === surface),
            ) &&
            playbackRows.every((row) => qa('[data-dshml-playback-mode]', row).length === 3),
          playbackGroup !== null
            ? 'rows=' +
                JSON.stringify(
                  playbackRows.map((row) => ({
                    surface: row.getAttribute('data-dshml-playback-surface'),
                    modes: qa('[data-dshml-playback-mode]', row).length,
                  })),
                )
            : 'no [data-dshml-playback-settings]',
        );
        add(
          'the playback defaults match the plan (composer always, every list hover)',
          true,
          playbackPressed('composer', 'always') &&
            playbackPressed('settings', 'hover') &&
            playbackPressed('iconsPage', 'hover') &&
            playbackPressed('picker', 'hover'),
          'composer=' +
            String(playbackPressed('composer', 'always')) +
            ' settings=' +
            String(playbackPressed('settings', 'hover')) +
            ' iconsPage=' +
            String(playbackPressed('iconsPage', 'hover')) +
            ' picker=' +
            String(playbackPressed('picker', 'hover')),
        );

        const settingsPlaybackRow =
          playbackRows.find((row) => row.getAttribute('data-dshml-playback-surface') === 'settings') ?? null;
        const alwaysPlayback = settingsPlaybackRow
          ? q<HTMLButtonElement>('[data-dshml-playback-mode="always"]', settingsPlaybackRow)
          : null;
        const playbackWriteStart = H.mutateCalls.length;
        if (alwaysPlayback) clickable(alwaysPlayback).click();
        const playbackWrite = await waitFor(() => {
          const calls = H.mutateCalls.slice(playbackWriteStart);
          return calls.find((call) => JSON.stringify(call).indexOf('"playback"') >= 0) ?? null;
        }, 4000);
        const playbackOp = Array.isArray(playbackWrite)
          ? playbackWrite.find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'playback' && op.path[1] === 'settings',
            )
          : null;
        add(
          'choosing "always" for Settings · Models writes playback.settings',
          true,
          isRecord(playbackOp) && playbackOp.op === 'set' && playbackOp.value === 'always',
          playbackOp !== null
            ? JSON.stringify(playbackOp)
            : 'no playback write; calls=' + JSON.stringify(H.mutateCalls.slice(playbackWriteStart)),
        );
        const settingsMotionMark = iconButton !== null ? q<HTMLElement>('.dshml-model-mark', iconButton) : null;
        const settingsAnimated = await waitFor(() => {
          const html = settingsMotionMark !== null ? settingsMotionMark.innerHTML : '';
          return html.indexOf('<animate') >= 0 ? html : null;
        }, 5000);
        add(
          'the Settings model row plays its motion icon under the always policy',
          true,
          settingsAnimated !== null,
          settingsAnimated !== null ? settingsAnimated.slice(0, 100) : 'mark never contained an <animate>',
        );
        const neverPlayback = settingsPlaybackRow
          ? q<HTMLButtonElement>('[data-dshml-playback-mode="never"]', settingsPlaybackRow)
          : null;
        await waitFor(() => (neverPlayback !== null && neverPlayback.disabled === false ? true : null), 4000);
        const neverWriteStart = H.mutateCalls.length;
        if (neverPlayback) clickable(neverPlayback).click();
        const neverWrite = await waitFor(() => {
          const calls = H.mutateCalls.slice(neverWriteStart);
          return calls.find((call) => JSON.stringify(call).indexOf('"playback"') >= 0) ?? null;
        }, 4000);
        const neverOp = Array.isArray(neverWrite)
          ? neverWrite.find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'playback' && op.path[1] === 'settings',
            )
          : null;
        add(
          'choosing "never" for Settings · Models writes playback.settings=never',
          true,
          isRecord(neverOp) && neverOp.op === 'set' && neverOp.value === 'never',
          neverOp !== null ? JSON.stringify(neverOp) : 'no playback write',
        );
        if (settingsMotionMark !== null) {
          const stillAfterNever = await waitFor(
            () => (settingsMotionMark.innerHTML.indexOf('<animate') < 0 ? true : null),
            4000,
          );
          add(
            'a never policy removes the playing markup from the Settings row',
            true,
            stillAfterNever === true,
            settingsMotionMark.innerHTML.slice(0, 100),
          );
          settingsMotionMark.dispatchEvent(new PointerEvent('pointerenter'));
          await sleep(120);
          add(
            'a never policy keeps the Settings mark still even on hover',
            true,
            settingsMotionMark.innerHTML.indexOf('<animate') < 0,
            settingsMotionMark.innerHTML.slice(0, 100),
          );
          settingsMotionMark.dispatchEvent(new PointerEvent('pointerleave'));
        }
        const hoverPlayback = settingsPlaybackRow
          ? q<HTMLButtonElement>('[data-dshml-playback-mode="hover"]', settingsPlaybackRow)
          : null;
        await waitFor(() => (hoverPlayback !== null && hoverPlayback.disabled === false ? true : null), 4000);
        const restoreWriteStart = H.mutateCalls.length;
        if (hoverPlayback) clickable(hoverPlayback).click();
        const restoreWrite = await waitFor(() => {
          const calls = H.mutateCalls.slice(restoreWriteStart);
          return calls.find((call) => JSON.stringify(call).indexOf('"playback"') >= 0) ?? null;
        }, 4000);
        const restoreOp = Array.isArray(restoreWrite)
          ? restoreWrite.find(
              (op) => isRecord(op) && Array.isArray(op.path) && op.path[0] === 'playback' && op.path[1] === 'settings',
            )
          : null;
        add(
          'restoring the default hover policy unsets playback.settings',
          true,
          isRecord(restoreOp) && restoreOp.op === 'unset',
          restoreOp !== null ? JSON.stringify(restoreOp) : 'no restore write',
        );

        const sectionOfficialRow = q('[data-dshml-provider-row="' + config.officialProvider.id + '"]', host);
        const sectionDeclaredRow = q('[data-dshml-provider-row="' + config.customProvider.id + '"]', host);
        const sectionOfficialMark = sectionOfficialRow
          ? q<HTMLElement>('.dshml-section-mark', sectionOfficialRow)
          : null;
        const sectionDeclaredMark = sectionDeclaredRow
          ? q<HTMLElement>('.dshml-section-mark', sectionDeclaredRow)
          : null;
        const sectionOfficialBox = sectionOfficialMark ? sectionOfficialMark.getBoundingClientRect() : null;
        const sectionDeclaredBox = sectionDeclaredMark ? sectionDeclaredMark.getBoundingClientRect() : null;
        add(
          'Model icons page draws the official vendor mark and an empty 22px seat for the declared one',
          true,
          sectionOfficialMark !== null &&
            q('svg', sectionOfficialMark) !== null &&
            sectionOfficialBox !== null &&
            Math.round(sectionOfficialBox.width) === 22 &&
            sectionDeclaredMark !== null &&
            q('svg', sectionDeclaredMark) === null &&
            sectionDeclaredBox !== null &&
            Math.round(sectionDeclaredBox.width) === 22 &&
            Math.round(sectionDeclaredBox.height) === 22,
          'official="' +
            (sectionOfficialMark
              ? text(sectionOfficialMark).slice(0, 12) + ' svg=' + String(q('svg', sectionOfficialMark) !== null)
              : 'missing') +
            '" ' +
            (sectionOfficialBox
              ? Math.round(sectionOfficialBox.width) + '×' + Math.round(sectionOfficialBox.height)
              : 'no box') +
            ', declared svg=' +
            String(sectionDeclaredMark !== null && q('svg', sectionDeclaredMark) !== null) +
            ' ' +
            (sectionDeclaredBox
              ? Math.round(sectionDeclaredBox.width) + '×' + Math.round(sectionDeclaredBox.height)
              : 'no box'),
        );

        // The Settings decorator must not shape this page. A row's name is a leaf
        // span in a two-child header with no action buttons beside it, which is
        // exactly the shape the decorator's editor-title rule accepts: its seat
        // then lands in the name's column flex and stacks a second, duplicate icon
        // above the name. The page marks itself plugin-owned; prove the pass honours
        // it by mounting a section-shaped row inside the real dialog and checking
        // that no seat is inserted into it.
        add(
          'Model icons page marks itself plugin-owned (data-dshml-section)',
          true,
          q('[data-dshml-section="1"]', host) !== null,
          q('[data-dshml-section="1"]', host) !== null
            ? 'root carries data-dshml-section="1"'
            : 'the rendered page root has no data-dshml-section marker',
        );
        const decoratorDialog = q<HTMLElement>('[data-shortcut-modal="settings"]');
        const guardProbe = document.createElement('div');
        guardProbe.setAttribute('data-dshml-section', '1');
        guardProbe.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px';
        guardProbe.innerHTML =
          '<div class="dshml-section-row">' +
          '<span class="dshml-section-mark" aria-hidden="true"></span>' +
          '<div class="dshml-section-row-text">' +
          '<span class="dshml-section-row-name">' +
          config.officialProvider.displayName +
          '</span>' +
          '<span class="dshml-section-row-id">' +
          config.officialProvider.id +
          '</span>' +
          '</div>' +
          '</div>';
        let guardSeats = -1;
        if (decoratorDialog !== null) {
          decoratorDialog.appendChild(guardProbe);
          // The pass runs synchronously for a mutation inside the dialog; the wait
          // only covers a debounced pass in case the record was not classified.
          await sleep(140);
          guardSeats = guardProbe.querySelectorAll('[data-dshml-seat]').length;
          guardProbe.remove();
        }
        add(
          'Settings decorator never inserts a vendor seat into the Model icons page',
          true,
          guardSeats === 0,
          decoratorDialog === null
            ? 'settings dialog missing'
            : 'seats inside a section-shaped row=' + String(guardSeats),
        );

        // `deepseek-account` keeps no model list in its settings namespace: the
        // signed-in account listing is the only source, reached through the
        // Host-generation catalog. Without this merge the provider row above is
        // the only row the account route ever gets, so no per-model icon can be
        // chosen for `deepseek-flash` / `deepseek-v4-pro`.
        const accountModel = config.accountModels[0] ?? { id: '', name: '' };
        const accountModelRow =
          accountModel.id === ''
            ? null
            : await waitFor(() => {
                const rows = qa<HTMLElement>('.dshml-section-row', host);
                return rows.find((row) => text(row).indexOf(accountModel.id) >= 0) ?? null;
              }, 6000);
        add(
          'Model icons page lists a live-catalog account model with its advertised name',
          true,
          accountModelRow !== null && text(accountModelRow).indexOf(accountModel.name) >= 0,
          accountModelRow !== null
            ? 'row text "' + text(accountModelRow) + '"'
            : 'no row for ' + (accountModel.id === '' ? '<no account model>' : accountModel.id),
        );

        const iconMode = (row: Element | null, mode: 'default' | 'custom'): HTMLButtonElement | null =>
          row === null ? null : q<HTMLButtonElement>('.dshml-section-' + mode, row);
        const iconModePressed = (row: Element | null, mode: 'default' | 'custom'): boolean =>
          iconMode(row, mode)?.getAttribute('aria-pressed') === 'true' &&
          iconMode(row, mode === 'default' ? 'custom' : 'default')?.getAttribute('aria-pressed') === 'false';

        // Open Custom while the model still uses its default icon. A close is
        // canceled, so only an actual picker choice may write the override.
        let accountPicker: HTMLElement | null = null;
        const accountChoose = iconMode(accountModelRow, 'custom');
        const accountDefault = iconMode(accountModelRow, 'default');
        const accountWritesBeforeOpen = H.mutateCalls.length;
        const accountMarkBeforeOpen = accountModelRow?.querySelector('.dshml-section-mark')?.innerHTML;
        if (accountChoose !== null) {
          clickable(accountChoose).click();
          accountPicker = await waitFor(() => findPicker(), 5000);
        }
        add(
          'Model icons page opens the model picker for an account model',
          true,
          accountPicker !== null,
          accountPicker !== null
            ? 'title "' + pickerTitle(accountPicker) + '"'
            : 'Custom button=' + describeNode(accountChoose) + ', picker=' + describeNode(findPicker()),
        );
        const accountClose = await waitFor(() =>
          accountPicker === null ? null : q<HTMLButtonElement>('.dshml-picker-close', accountPicker),
        );
        const accountStillDefault = iconModePressed(accountModelRow, 'default');
        accountClose?.click();
        add(
          'closing a model picker keeps Default selected and writes nothing',
          true,
          accountClose !== null &&
            accountStillDefault &&
            iconModePressed(accountModelRow, 'default') &&
            findPicker() === null &&
            document.activeElement === accountChoose &&
            accountModelRow?.querySelector('.dshml-section-mark')?.innerHTML === accountMarkBeforeOpen &&
            H.mutateCalls.length === accountWritesBeforeOpen,
          {
            defaultPressed: accountDefault?.getAttribute('aria-pressed'),
            writes: H.mutateCalls.length - accountWritesBeforeOpen,
          },
        );
        accountChoose?.click();
        accountPicker = await waitFor(() => findPicker(), 5000);
        if (accountPicker !== null && accountModel.id !== '') {
          const accountWriteStart = H.mutateCalls.length;
          const accountBrand = await waitFor(() => findPickerOption(accountPicker, 'GPT'));
          if (accountBrand !== null) clickable(accountBrand).click();
          const accountWrite = await waitFor(
            () => dshmlModelOp(config.accountProvider.id, accountModel.id, 'set', accountWriteStart),
            5000,
          );
          const accountPath =
            accountWrite !== null && Array.isArray(accountWrite.path) ? (accountWrite.path as unknown[]) : null;
          const accountSavedCustom = await waitFor(() => iconModePressed(accountModelRow, 'custom'));
          add(
            'choosing a model icon writes modelIcons[deepseek-account][model] and selects Custom',
            true,
            accountBrand !== null &&
              accountPath !== null &&
              accountPath.length === 3 &&
              accountPath[0] === 'modelIcons' &&
              accountPath[1] === config.accountProvider.id &&
              accountPath[2] === accountModel.id &&
              accountWrite?.value === 'gpt' &&
              accountSavedCustom === true,
            accountWrite !== null
              ? 'op=' + JSON.stringify(accountWrite)
              : 'mutate calls=' + JSON.stringify(H.mutateCalls.slice(accountWriteStart)),
          );
          await waitFor(() => !accountPicker.isConnected || !visible(accountPicker), 4000);
          const accountResetStart = H.mutateCalls.length;
          await waitFor(() => accountDefault !== null && !accountDefault.disabled);
          accountDefault?.click();
          const accountReset = await waitFor(
            () => dshmlModelOp(config.accountProvider.id, accountModel.id, 'unset', accountResetStart),
            5000,
          );
          const accountRestored = await waitFor(() => iconModePressed(accountModelRow, 'default'));
          add(
            'clicking Default unsets that model override and restores the default mark',
            true,
            accountReset !== null &&
              accountRestored === true &&
              accountModelRow?.querySelector('.dshml-section-mark')?.innerHTML === accountMarkBeforeOpen,
            { op: accountReset, defaultPressed: accountRestored },
          );
        }

        // Custom opens the same provider-scope picker the Settings seat opens, and the
        // write lands under `providerIcons[<route id>]`, not under a model pair.
        const sectionWriteStart = H.mutateCalls.length;
        const chooseButton = iconMode(sectionDeclaredRow, 'custom');
        let sectionPicker: HTMLElement | null = null;
        if (chooseButton) {
          chooseButton.click();
          sectionPicker = await waitFor(() => {
            const candidate = findPicker();
            if (candidate === null) return null;
            const title = pickerTitle(candidate);
            return title.indexOf('选择厂商图标') >= 0 || title.indexOf('Choose vendor icon') >= 0 ? candidate : null;
          }, 5000);
        }
        add(
          'Custom opens the provider-scope picker for a declared provider',
          true,
          sectionPicker !== null,
          sectionPicker !== null
            ? 'title "' +
                pickerTitle(sectionPicker) +
                '" subtitle "' +
                text(q('.dshml-picker-subtitle', sectionPicker)) +
                '"'
            : 'choose button=' +
                describeNode(chooseButton) +
                ', open picker title=' +
                JSON.stringify(pickerTitle(findPicker())),
        );
        if (sectionPicker !== null) {
          const brandOption = findPickerOption(sectionPicker, 'OpenAI');
          if (brandOption) clickable(brandOption).click();
          const pageWrite = await waitFor(
            () => dshmlProviderOp(config.customProvider.id, 'set', sectionWriteStart),
            5000,
          );
          const pagePath = pageWrite !== null && Array.isArray(pageWrite.path) ? (pageWrite.path as unknown[]) : null;
          const providerSavedCustom = await waitFor(() => iconModePressed(sectionDeclaredRow, 'custom'));
          add(
            'choosing a vendor icon writes providerIcons[declared] and selects Custom',
            true,
            brandOption !== null &&
              pagePath !== null &&
              pagePath.length === 2 &&
              pagePath[0] === 'providerIcons' &&
              pagePath[1] === config.customProvider.id &&
              pageWrite?.value === 'openai' &&
              providerSavedCustom === true,
            pageWrite !== null
              ? 'op=' + JSON.stringify(pageWrite)
              : 'mutate calls=' + JSON.stringify(H.mutateCalls.slice(sectionWriteStart)),
          );
          await waitFor(() => !sectionPicker.isConnected || !visible(sectionPicker), 4000);
        }

        const switchers = qa<HTMLElement>('.dshml-section-actions[role="group"]', catalogScroll);
        const switcherSizes = switchers.map((switcher) => {
          const [defaultButton, customButton] = qa('button[aria-pressed]', switcher);
          return {
            labels: [text(defaultButton), text(customButton)],
            width: switcher.getBoundingClientRect().width,
            right: switcher.getBoundingClientRect().right,
            segments: [defaultButton?.getBoundingClientRect().width, customButton?.getBoundingClientRect().width],
            buttons: qa('button', switcher).length,
          };
        });
        const labels = config.lang === 'zh' ? ['默认', '自定义'] : ['Default', 'Custom'];
        add(
          'all provider and model rows show the same right-aligned two-segment switcher',
          true,
          iconModePressed(accountModelRow, 'default') &&
            iconModePressed(sectionDeclaredRow, 'custom') &&
            switcherSizes.length >= 3 &&
            switcherSizes.length === qa('.dshml-section-row', catalogScroll).length &&
            switcherSizes.every(
              ({ labels: actualLabels, width, right, segments, buttons }) =>
                width > 0 &&
                width === switcherSizes[0]?.width &&
                right === switcherSizes[0]?.right &&
                segments[0] !== undefined &&
                Math.abs(segments[0] - (segments[1] ?? 0)) < 1 &&
                buttons === 2 &&
                actualLabels[0] === labels[0] &&
                actualLabels[1] === labels[1],
            ),
          switcherSizes,
        );

        // Custom is also the edit entry for a persisted icon. A click on the
        // backdrop dismisses that picker without changing the persisted mark.
        const providerWritesBeforeReopen = H.mutateCalls.length;
        const providerMarkBeforeReopen = sectionDeclaredRow?.querySelector('.dshml-section-mark')?.innerHTML;
        await waitFor(() => chooseButton !== null && !chooseButton.disabled);
        chooseButton?.click();
        const reopenedProviderPicker = await waitFor(() => {
          const layer = findPicker();
          return layer !== null && q('.dshml-picker-close', layer) !== null ? layer : null;
        });
        const providerStillCustom = iconModePressed(sectionDeclaredRow, 'custom');
        reopenedProviderPicker?.click();
        add(
          'clicking the backdrop of a reopened vendor picker keeps the custom mark and writes nothing',
          true,
          reopenedProviderPicker !== null &&
            providerStillCustom &&
            iconModePressed(sectionDeclaredRow, 'custom') &&
            findPicker() === null &&
            document.activeElement === chooseButton &&
            sectionDeclaredRow?.querySelector('.dshml-section-mark')?.innerHTML === providerMarkBeforeReopen &&
            H.mutateCalls.length === providerWritesBeforeReopen,
          {
            customPressed: chooseButton?.getAttribute('aria-pressed'),
            writes: H.mutateCalls.length - providerWritesBeforeReopen,
          },
        );

        // A configured declared channel now draws its mark, and the summary line
        // exposes both override counts as data hooks.
        form.mutate([
          { op: 'set', path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId], value: 'openai' },
        ]);
        const summary = await waitFor(() => {
          const node = q<HTMLElement>('.dshml-section-summary', host);
          if (node === null) return null;
          return node.getAttribute('data-dshml-provider-overrides') === '1' ? node : null;
        }, 4000);
        add(
          'Model icons summary reports model and provider override counts separately',
          true,
          summary !== null &&
            summary.getAttribute('data-dshml-model-overrides') === String(dshmlModelOverrideCount()) &&
            summary.getAttribute('data-dshml-provider-overrides') === '1' &&
            dshmlModelOverrideCount() === 1,
          summary !== null
            ? 'model=' +
                String(summary.getAttribute('data-dshml-model-overrides')) +
                ' provider=' +
                String(summary.getAttribute('data-dshml-provider-overrides')) +
                ' text="' +
                text(summary) +
                '"'
            : 'no .dshml-section-summary with provider-overrides="1"',
        );
        const declaredMarkAfter = await waitFor(() => {
          const node = q<HTMLElement>(
            '[data-dshml-provider-row="' + config.customProvider.id + '"] .dshml-section-mark',
            host,
          );
          return node !== null && q('svg', node) !== null ? node : null;
        }, 4000);
        add(
          'Model icons page draws the configured mark on the declared row',
          true,
          declaredMarkAfter !== null,
          declaredMarkAfter !== null
            ? 'svg present after the provider override (' + declaredMarkAfter.innerHTML.length + ' bytes)'
            : 'declared row still has no svg after providerIcons[' + config.customProvider.id + '] was written',
        );

        // The page previews a user-created icon exactly like a brand mark: the
        // row resolver returns the custom id and the page looks the stored raster
        // tile up. Replacing the pair's `openai` value keeps the override counts
        // unchanged for the summary assertion below.
        const sectionCustomId = 'c-section-demo';
        const sectionCustomImage = 'data:image/png;base64,iVBORw0KGgo=';
        form.mutate([
          {
            op: 'set',
            path: ['customIcons', sectionCustomId],
            value: { name: '页面测试图标', kind: 'image', image: sectionCustomImage, createdAt: 3 },
          },
          {
            op: 'set',
            path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId],
            value: 'custom:' + sectionCustomId,
          },
        ]);
        const sectionCustomPreview = await waitFor(() => {
          const row = qa('.dshml-section-row', host).find(
            (candidate) => text(candidate).indexOf(config.firstModel.modelId) >= 0,
          );
          const mark = row !== undefined ? q('.dshml-section-mark', row) : null;
          return mark !== null && q('image', mark) !== null ? mark : null;
        }, 4000);
        add(
          'Model icons page previews a user-created icon in the model row',
          true,
          sectionCustomPreview !== null &&
            q('image', sectionCustomPreview)?.getAttribute('href') === sectionCustomImage,
          sectionCustomPreview !== null
            ? 'custom image preview present'
            : 'no row mark with an <image> element for ' + config.firstModel.modelId,
        );
        const resetButton = iconMode(sectionDeclaredRow, 'default');
        const resetWriteStart = H.mutateCalls.length;
        if (resetButton) resetButton.click();
        const resetOp = await waitFor(() => dshmlProviderOp(config.customProvider.id, 'unset', resetWriteStart), 5000);
        const providerRestored = await waitFor(() => iconModePressed(sectionDeclaredRow, 'default'));
        add(
          'clicking Default unsets providerIcons[declared] and retains the switcher',
          true,
          resetOp !== null &&
            Array.isArray(resetOp.path) &&
            (resetOp.path as unknown[]).length === 2 &&
            providerRestored === true &&
            resetButton === iconMode(sectionDeclaredRow, 'default') &&
            chooseButton === iconMode(sectionDeclaredRow, 'custom'),
          resetOp !== null
            ? 'op=' + JSON.stringify(resetOp)
            : 'mutate calls=' + JSON.stringify(H.mutateCalls.slice(resetWriteStart)),
        );
        // Leave the settings document as the later disposal probes expect it.
        form.mutate([
          { op: 'unset', path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId] },
          { op: 'unset', path: ['customIcons', sectionCustomId] },
        ]);
      } catch (error) {
        add(
          'Model icons page lists a provider row for the official and the declared channel',
          true,
          false,
          'threw: ' + errorText(error),
        );
      } finally {
        if (sectionRoot !== null) {
          try {
            sectionRoot.unmount();
          } catch {
            /* the probe may never have rendered */
          }
        }
        if (sectionHost !== null) sectionHost.remove();
      }
    } else {
      add(
        'Model icons page lists a provider row for the official and the declared channel',
        true,
        false,
        'no settings.section registration component to mount',
      );
    }

    let labelHost: HTMLElement | null = null;
    let labelRoot: ReactRootLike | null = null;
    if (labelRegistration && window.React && window.ReactDOM) {
      try {
        const host = document.createElement('div');
        host.id = 'dshml-label-probe';
        host.hidden = true;
        document.body.appendChild(host);
        labelHost = host;
        const mounted = window.ReactDOM.createRoot(host);
        labelRoot = mounted;
        const props = {
          provider: { id: config.firstModel.providerId, name: config.officialProvider.displayName },
          model: { id: config.firstModel.modelId, name: config.firstModel.displayName },
          placement: 'trigger',
        };
        // The Model icons page test deliberately tidies the first model back to
        // auto; restore the motion override the composer probe is about.
        if (motionId !== '') {
          await form.mutate([
            {
              op: 'set',
              path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId],
              value: 'custom:' + motionId,
            },
          ]);
          await sleep(120);
        }
        mounted.render(window.React.createElement(labelRegistration.component, props));
        const rendered = await waitFor(() => host.querySelector('.dshml-mark, svg'), 4000);
        add(
          'composer label renders the overridden brand mark',
          false,
          !!rendered && text(host).indexOf(config.firstModel.displayName) >= 0,
          rendered ? 'markup: ' + host.innerHTML.slice(0, 160) : 'no mark rendered',
        );

        if (motionId !== '') {
          const composerAnimated = await waitFor(() => (host.querySelector('animate') !== null ? true : null), 4000);
          add(
            'the composer label plays a motion icon under the default always policy',
            true,
            composerAnimated === true,
            host.innerHTML.slice(0, 140),
          );
          await form.mutate([{ op: 'set', path: ['playback', 'composer'], value: 'never' }]);
          await sleep(150);
          mounted.render(window.React.createElement(labelRegistration.component, props));
          const composerStill = await waitFor(() => {
            const html = host.innerHTML;
            return html.indexOf('<animate') < 0 && html.indexOf('<image') >= 0 ? true : null;
          }, 4000);
          add(
            'the composer label honours a never policy but keeps the poster',
            true,
            composerStill === true,
            host.innerHTML.slice(0, 140),
          );
          await form.mutate([{ op: 'unset', path: ['playback', 'composer'] }]);
          await sleep(120);
        }
        form.mutate([
          {
            op: 'set',
            path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId],
            value: 'none',
          },
        ]);
        mounted.render(window.React.createElement(labelRegistration.component, props));
        await sleep(120);
        add(
          "composer label honours an explicit 'none' override",
          false,
          host.querySelector('svg, .dshml-mark') === null && text(host).indexOf(config.firstModel.displayName) >= 0,
          'markup: ' + host.innerHTML.slice(0, 160),
        );
        form.mutate([{ op: 'unset', path: ['modelIcons', config.firstModel.providerId, config.firstModel.modelId] }]);
      } catch (error) {
        add('composer label renders the overridden brand mark', false, false, 'threw: ' + errorText(error));
      } finally {
        if (labelRoot !== null) {
          try {
            labelRoot.unmount();
          } catch {
            /* rendering a plain fragment needs no unmount bookkeeping */
          }
        }
        if (labelHost !== null) labelHost.remove();
      }
    }

    // Mount the real label contribution in the shipped ModelSelect trigger,
    // inside the slot renderer's layout-neutral outlet. The offscreen probe
    // toggles the compact attribute that InputBar sets after measuring its controls.
    if (labelRegistration && window.React && window.ReactDOM) {
      const probeStyle = document.createElement('style');
      probeStyle.id = 'dshml-composer-probe-style';
      probeStyle.textContent = `
        #dshml-composer-probe { position: fixed; left: -10000px; top: 0; width: 420px; font-family: var(--dsw-font-family); }
        #dshml-composer-probe[data-model-compact]${fixtureHost.scopedModelSlot ? ' .dshml-composer-model' : ''} {
          --dsh-composer-model-text-display: none;
          --dsh-composer-model-icon-display: block;
        }
        .dshml-composer-trigger {
          box-sizing: border-box; display: flex; align-items: center; gap: 4px; max-width: 360px;
          height: 28px; padding: 0 4px 0 8px; border: 0; font-size: 13px; line-height: 20px;
        }
        .dshml-composer-label, .dshml-composer-effort {
          display: var(--dsh-composer-model-text-display, block);
          min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .dshml-composer-stock-icon { display: var(--dsh-composer-model-icon-display, none); line-height: 0; }
        .dshml-composer-stock-icon, .dshml-composer-chevron { flex: 0 0 auto; }
        .dshml-composer-team { display: grid; grid-auto-flow: column; }
        .dshml-composer-team-icon { display: var(--dsh-composer-model-text-display, contents); }
      `;
      const probe = document.createElement('div');
      probe.id = 'dshml-composer-probe';
      const composer = q<HTMLTemplateElement>('#dshml-fixture-composer');
      if (!composer) throw new Error('missing composer template');
      // Newer InputBar versions scope the compact variables to the model slot.
      let modelSlot = probe;
      if (fixtureHost.scopedModelSlot) {
        modelSlot = probe.appendChild(document.createElement('div'));
        modelSlot.className = 'dshml-composer-model';
        modelSlot.style.display = 'contents';
      }
      modelSlot.append(composer.content.cloneNode(true));
      const trigger = q('button', probe);
      const stockIcon = q<SVGElement>('svg.dshml-composer-stock-icon, .dshml-composer-stock-icon > svg', probe);
      const label = q('.dshml-composer-label', probe);
      const labelSlot = q('[data-provider-id][data-model-id]', label);
      const labelOutlet = q('[data-slot="conversation.input.model.label"]', labelSlot);
      const effort = q('.dshml-composer-effort', probe);
      const chevron = q<SVGElement>('.dshml-composer-chevron', probe);
      const accountModel = config.accountModels[0];
      if (
        trigger === null ||
        stockIcon === null ||
        label === null ||
        labelSlot === null ||
        labelOutlet === null ||
        accountModel === undefined
      ) {
        throw new Error('incomplete composer probe');
      }
      const model = { ...accountModel, badge: { text: 'Preview', tone: 'info' } };
      const provider = { id: config.accountProvider.id, name: config.accountProvider.displayName };
      const overridePath = ['modelIcons', provider.id, model.id];
      trigger.setAttribute('aria-label', model.name + ' · High');
      labelSlot.dataset.providerId = provider.id;
      labelSlot.dataset.modelId = model.id;
      document.head.appendChild(probeStyle);
      document.body.appendChild(probe);
      const probeRoot = window.ReactDOM.createRoot(labelOutlet);
      try {
        form.mutate([{ op: 'set', path: overridePath, value: 'qwen' }]);
        probeRoot.render(
          window.React.createElement(labelRegistration.component, {
            provider,
            model,
            placement: 'trigger',
            selected: true,
          }),
        );
        const qwenTitle = brandLabel('千问', 'Qwen');
        const mark = await waitFor(() => q('.dshml-mark[title="' + qwenTitle + '"]', labelSlot), 4000);
        const triggerBox = trigger.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const markBox = mark === null ? null : mark.getBoundingClientRect();
        const markCentre = markBox === null ? Number.NaN : markBox.top + markBox.height / 2;
        const triggerCentre = triggerBox.top + triggerBox.height / 2;
        const centreOffset = markCentre - triggerCentre;
        add(
          'composer mark is centred in the 28px trigger hit area',
          true,
          markBox !== null && triggerBox.height === 28 && Math.abs(centreOffset) <= 1.5 && markBox.height === 20,
          markBox === null
            ? 'no mark rendered'
            : 'mark 20px centre vs hit-area centre: ' +
                centreOffset.toFixed(2) +
                'px (trigger ' +
                triggerBox.height +
                'px)',
        );
        add(
          'composer mark paint box stays inside the label line box',
          true,
          markBox !== null && markBox.top >= labelBox.top - 0.5 && markBox.bottom <= labelBox.bottom + 0.5,
          markBox === null
            ? 'no mark rendered'
            : 'mark ' +
                markBox.top.toFixed(2) +
                '..' +
                markBox.bottom.toFixed(2) +
                ', label ' +
                labelBox.top.toFixed(2) +
                '..' +
                labelBox.bottom.toFixed(2),
        );
        const modelText = q('.dshml-text', labelSlot);
        const badge = q('.dshml-badge', labelSlot);
        add(
          'expanded composer trigger shows its configured mark, model name, badge and effort',
          true,
          visible(mark) &&
            visible(modelText) &&
            visible(badge) &&
            badge?.textContent === 'Preview' &&
            badge.dataset.tone === 'info' &&
            badge.nextElementSibling === modelText &&
            visible(effort) &&
            visible(chevron) &&
            !visible(stockIcon),
          trigger.innerHTML.slice(0, 200),
        );

        const wideSvg = mark?.querySelector('svg');
        probe.setAttribute('data-model-compact', '');
        const compactBox = mark?.getBoundingClientRect();
        const compactTriggerBox = trigger.getBoundingClientRect();
        add(
          'compact composer trigger shows the same configured mark and chevron in place of the stock glyph',
          true,
          Boolean(wideSvg && visible(wideSvg) && !visible(stockIcon) && visible(chevron)) &&
            compactBox?.width === 16 &&
            compactBox.height === 16 &&
            compactTriggerBox.height === 28 &&
            compactTriggerBox.width < triggerBox.width &&
            Math.abs(compactBox.top + compactBox.height / 2 - compactTriggerBox.top - compactTriggerBox.height / 2) <=
              1.5,
          'compact mark=' + compactBox?.width + '×' + compactBox?.height + ', trigger width=' + compactTriggerBox.width,
        );
        add(
          'compact composer trigger hides its visible text and keeps the model accessible through its button label',
          true,
          !visible(modelText) &&
            !visible(badge) &&
            !visible(effort) &&
            trigger.getAttribute('aria-label') === model.name + ' · High',
          'trigger label: ' + trigger.getAttribute('aria-label'),
        );

        // Use the browser's hit test on both edges, including the padding
        // outside the SVG. The adjacent control must retain its own target.
        probe.style.cssText = 'left:0;top:0;z-index:2147483647;display:flex;align-items:center';
        const neighbor = document.createElement('button');
        neighbor.textContent = '+';
        probe.appendChild(neighbor);
        for (const compact of [false, true]) {
          probe.toggleAttribute('data-model-compact', compact);
          const reference = trigger.getBoundingClientRect();
          const neighborLeft = neighbor.getBoundingClientRect().left;
          for (const [size, expandedEdge, compactEdge] of [
            ['small', 16, 14],
            ['default', 20, 16],
            ['large', 24, 20],
          ] as const) {
            form.mutate([{ op: 'set', path: ['appearance', 'size'], value: size }]);
            const edge = compact ? compactEdge : expandedEdge;
            const box = trigger.getBoundingClientRect();
            const glyph = q('svg', mark)?.getBoundingClientRect();
            const y = box.top + box.height / 2;
            const inside = (x: number): boolean => document.elementFromPoint(x, y)?.closest('button') === trigger;
            add(
              (compact ? 'compact' : 'expanded') + ' composer keeps the same hit area with ' + size + ' icons',
              true,
              box.height === 28 &&
                box.width === reference.width &&
                box.left === reference.left &&
                glyph?.width === edge &&
                glyph.height === edge &&
                glyph.top >= box.top &&
                glyph.bottom <= box.bottom &&
                Math.abs(glyph.top + edge / 2 - y) <= 1.5 &&
                inside(box.left + 1) &&
                inside(box.right - 1) &&
                neighborLeft === neighbor.getBoundingClientRect().left &&
                document.elementFromPoint(neighborLeft + 2, y) === neighbor,
              'mark=' + glyph?.width + ', hit area=' + box.width + '×' + box.height,
            );
          }
        }
        form.mutate([{ op: 'unset', path: ['appearance', 'size'] }]);
        probe.style.cssText = '';
        neighbor.remove();

        form.mutate([
          { op: 'unset', path: overridePath },
          { op: 'set', path: ['appearance', 'plate'], value: 'none' },
        ]);
        const compactWhale = (): DOMRect | undefined =>
          labelSlot.querySelector('.dshml-mark[title="DeepSeek"] .dshml-art-single')?.getBoundingClientRect();
        const originalWhale = await waitFor(compactWhale);
        const originalTrigger = trigger.getBoundingClientRect();
        form.mutate([{ op: 'set', path: ['appearance', 'sizing'], value: 'optical' }]);
        const tunedWhale = await waitFor(() => {
          const ink = compactWhale();
          return originalWhale && ink && ink.width > originalWhale.width ? ink : null;
        });
        const compactSvg = labelSlot.querySelector('.dshml-mark svg')?.getBoundingClientRect();
        add(
          'optical sizing enlarges the detected DeepSeek whale inside the compact composer icon',
          true,
          tunedWhale !== null &&
            compactSvg?.width === 16 &&
            tunedWhale.left >= compactSvg.left &&
            tunedWhale.right <= compactSvg.right &&
            tunedWhale.top >= compactSvg.top &&
            tunedWhale.bottom <= compactSvg.bottom &&
            trigger.getBoundingClientRect().width === originalTrigger.width,
          { originalWidth: originalWhale?.width, tunedWidth: tunedWhale?.width, iconWidth: compactSvg?.width },
        );
        const tunedMarkup = labelSlot.querySelector('.dshml-mark svg')?.outerHTML;
        form.mutate([{ op: 'set', path: overridePath, value: 'letter' }]);
        const updated = await waitFor(() => {
          const svg = q<SVGElement>('.dshml-mark svg', labelSlot);
          return svg?.querySelector('text') && visible(svg) ? svg : null;
        }, 4000);
        add(
          'compact composer trigger updates its mark when the icon setting changes',
          true,
          wideSvg !== undefined && wideSvg !== null && updated !== null && !visible(stockIcon) && !visible(modelText),
          'updated SVG: ' + (updated?.outerHTML.slice(0, 140) ?? 'missing'),
        );

        probe.removeAttribute('data-model-compact');
        add(
          'expanding the composer trigger restores its model name, badge, effort and 20px mark',
          true,
          updated?.getBoundingClientRect().width === 20 && visible(modelText) && visible(badge) && visible(effort),
          'expanded mark width: ' + updated?.getBoundingClientRect().width,
        );

        if (fixtureHost.template === 'shared') {
          // Team swaps the contents of the existing triggerIcon wrapper.
          const iconWrapper = q('.dshml-composer-stock-icon', trigger);
          if (!iconWrapper || stockIcon.parentElement !== iconWrapper) throw new Error('missing triggerIcon');
          const teamIcon = document.createElement('span');
          teamIcon.className = 'dshml-composer-team-icon';
          label.after(teamIcon);
          trigger.classList.add('dshml-composer-team');
          for (const [container, size] of [
            [iconWrapper, 16],
            [teamIcon, 14],
          ] as const) {
            container.innerHTML = `<span data-slot="conversation.input.model.teamIcon" style="display: contents"><svg width="${size}" height="${size}" aria-hidden="true"></svg></span>`;
          }
          const compactTeam = q<SVGElement>('svg', iconWrapper);
          const expandedTeam = q<SVGElement>('svg', teamIcon);
          add(
            'expanded Team trigger shows the model mark and the host Team indicator together',
            true,
            visible(updated) && visible(expandedTeam) && !visible(compactTeam) && visible(effort) && visible(badge),
            trigger.innerHTML.slice(0, 200),
          );
          probe.setAttribute('data-model-compact', '');
          add(
            'compact Team trigger preserves the host Team glyph and chevron without a second mark',
            true,
            visible(compactTeam) && !visible(expandedTeam) && !visible(label) && !visible(effort) && visible(chevron),
            trigger.innerHTML.slice(0, 200),
          );
          trigger.classList.remove('dshml-composer-team');
          teamIcon.remove();
          iconWrapper.replaceChildren(stockIcon);
          add(
            'leaving Team mode restores the compact model mark with the wrapped host icon',
            true,
            visible(updated) && !visible(stockIcon) && !visible(effort) && visible(chevron),
            trigger.innerHTML.slice(0, 200),
          );
        } else {
          probe.setAttribute('data-model-compact', '');
        }
        form.mutate([{ op: 'set', path: overridePath, value: 'none' }]);
        const fallback = await waitFor(() => q('.dshml-mark', labelSlot) === null && visible(stockIcon), 4000);
        add(
          'compact composer trigger keeps the stock glyph when the model icon is disabled',
          true,
          fallback === true && !visible(modelText) && !visible(badge) && !visible(effort) && visible(chevron),
          'stock glyph visible: ' + visible(stockIcon),
        );

        probe.removeAttribute('data-model-compact');
        form.mutate([{ op: 'unset', path: overridePath }]);
        probeRoot.render(
          window.React.createElement(labelRegistration.component, { provider, model, placement: 'option' }),
        );
        const optionSvg = await waitFor(() =>
          labelSlot.querySelector('.dshml-option .dshml-mark[title="DeepSeek"] > svg'),
        );
        add(
          'the composer model menu option displays the same corrected artwork at its own 20px size',
          true,
          optionSvg !== null && optionSvg.outerHTML === tunedMarkup && optionSvg.getBoundingClientRect().width === 20,
          { width: optionSvg?.getBoundingClientRect().width, matchesTrigger: optionSvg?.outerHTML === tunedMarkup },
        );
        form.mutate([{ op: 'unset', path: ['appearance'] }]);
      } catch (error) {
        add('composer mark is centred in the 28px trigger hit area', true, false, 'threw: ' + errorText(error));
      } finally {
        try {
          probeRoot.unmount();
        } catch {
          /* the probe may never have rendered */
        }
        form.mutate([{ op: 'unset', path: overridePath }]);
        probe.remove();
        probeStyle.remove();
      }
    }

    let verifyPickerDisposal: (() => void) | undefined;
    if (fixtureHost.template === 'shared') {
      if (!sharedPicker) throw new Error('missing picker service');
      // In 0.4, AuxiliaryModels renders the model and effort as adjacent Menu
      // controls. Only their anchor names connect them to the portals on body.
      const auxiliary = q<HTMLTemplateElement>('#dshml-fixture-auxiliary')?.content;
      const card = auxiliary?.querySelector('section');
      const auxMenu = auxiliary?.querySelector<HTMLElement>('[role="menu"]');
      const modelTrigger = card?.querySelector('button');
      const modelLabel = card?.querySelector('#aux-model');
      const effortTrigger = card?.querySelector<HTMLButtonElement>('[aria-describedby="aux-effort"]');
      const row = card?.querySelector<HTMLElement>('[class$="_auxiliaryRow"]');
      const selected = auxMenu?.querySelector<HTMLButtonElement>('.menu_selected');
      if (
        !root ||
        !footerOutlet ||
        !card ||
        !auxMenu ||
        !modelTrigger ||
        !modelLabel ||
        !effortTrigger ||
        !row ||
        !selected
      )
        throw new Error('incomplete auxiliary model fixture');
      const auxMark = 'span.dshml-aux-mark[data-dshml-owner="1"]';
      const glyph = (button: Element) => q<SVGElement>(':scope > ' + auxMark + ' > svg', button);
      const route = modelTrigger.value;
      const accountLabel = text(modelLabel);
      const unrelated = auxMenu.cloneNode(true) as HTMLElement;
      unrelated.style.setProperty('position-anchor', '--dsh-menu-trigger-other');
      const foreign = card.cloneNode(true) as HTMLElement;
      // An effort ID is opaque. Even one that looks like a route must be ignored.
      effortTrigger.value = route;
      footerOutlet.append(foreign);
      footerOutlet.before(card);
      document.body.append(unrelated, auxMenu);
      selected.focus();
      await sleep(80);
      const accountGlyph = glyph(modelTrigger)?.outerHTML;
      add(
        'auxiliary model mark precedes the intact native value and leaves effort and contributed controls alone',
        true,
        !!accountGlyph &&
          modelLabel.previousElementSibling?.matches(auxMark + '[aria-hidden="true"]') === true &&
          modelTrigger.getAttribute('aria-describedby') === modelLabel.id &&
          text(modelLabel) === accountLabel &&
          qa(auxMark, card).length === 1 &&
          !q(auxMark, foreign),
      );
      add(
        'only the uniquely named localized model in the matching portal receives a mark',
        true,
        !!accountGlyph &&
          glyph(selected)?.outerHTML === accountGlyph &&
          selected.firstElementChild?.matches(auxMark + '[aria-hidden="true"]') === true &&
          qa(auxMark, auxMenu).length === 1 &&
          !q(auxMark, unrelated) &&
          !!q('.menu_check', selected) &&
          document.activeElement === selected,
      );
      foreign.remove();
      unrelated.remove();

      // A help node or a reordered control must not turn an effort ID into a model.
      const hint = document.createElement('span');
      hint.textContent = 'Hint';
      row.prepend(hint);
      const effortMenu = effortTrigger.parentElement;
      const triggerMenu = modelTrigger.parentElement;
      if (!effortMenu || !triggerMenu) throw new Error('missing auxiliary menu wrapper');
      triggerMenu.before(effortMenu);
      await sleep(0);
      add(
        'a shifted model selector still owns its icon and its portal',
        true,
        !!glyph(modelTrigger) &&
          !glyph(effortTrigger) &&
          !!glyph(selected) &&
          globalThis.__dshModelLogos?.inspectDom()?.auxiliaryChoices === 2,
      );
      const effortLabel = effortTrigger.getAttribute('aria-label') ?? '';
      effortTrigger.setAttribute('aria-label', modelTrigger.getAttribute('aria-label') ?? '');
      await sleep(0);
      add('ambiguous controls release their trigger and menu icons', true, !q(auxMark, card) && !q(auxMark, auxMenu));
      effortTrigger.setAttribute('aria-label', effortLabel);
      await sleep(0);
      add(
        'an accessible name change restores only the unique model control',
        true,
        !!glyph(modelTrigger) && !glyph(effortTrigger) && !!glyph(selected) && document.activeElement === selected,
      );
      triggerMenu.after(effortMenu);
      hint.remove();
      const accountPath = ['modelIcons', config.accountProvider.id, 'deepseek-flash'];
      form.mutate([{ op: 'set', path: accountPath, value: 'letter' }]);
      add(
        'an override repaints the auxiliary selection and its open option in place',
        true,
        !!glyph(modelTrigger)?.querySelector('text') &&
          glyph(selected)?.outerHTML === glyph(modelTrigger)?.outerHTML &&
          document.activeElement === selected,
      );
      form.mutate([{ op: 'set', path: accountPath, value: 'none' }]);
      add('no-icon overrides remove both auxiliary marks', true, !q(auxMark, card) && !q(auxMark, auxMenu));
      form.mutate([{ op: 'unset', path: accountPath }]);

      const gatewayPath = ['modelIcons', 'gateway-b', 'claude'];
      form.mutate([{ op: 'set', path: gatewayPath, value: 'letter' }]);
      modelLabel.textContent = 'Claude · Gateway';
      modelTrigger.value = '["gateway-a","claude"]';
      await sleep(0);
      const firstGateway = glyph(modelTrigger)?.outerHTML;
      modelTrigger.value = '["gateway-b","claude"]';
      await sleep(0);
      add(
        'a value-only provider switch resolves identical display names by the full route',
        true,
        !!firstGateway &&
          firstGateway !== glyph(modelTrigger)?.outerHTML &&
          !!glyph(modelTrigger)?.querySelector('text'),
      );
      const checkUnmarked = async (value: string): Promise<void> => {
        modelTrigger.value = value;
        await sleep(0);
        add('auxiliary choice stays undecorated for ' + value, true, !q(auxMark, card));
      };
      await checkUnmarked('automatic');
      await checkUnmarked('auxiliary');
      await checkUnmarked('primary');
      await checkUnmarked('["broken"');
      await checkUnmarked('["archived","claude"]');
      form.mutate([{ op: 'unset', path: gatewayPath }]);
      sharedPicker.removeGroup('gateway-b');
      await sleep(0);
      add(
        'catalog changes disambiguate a live menu without moving focus',
        true,
        qa(auxMark, auxMenu).length === 2 && document.activeElement === selected,
      );
      auxMenu.remove();

      // Built-in tasks use the Plugins item page. Bundle tasks live in a
      // separate settings slot, outside the built-in configuration section.
      card.remove();
      card.dataset.pluginModels = 'true';
      row.dataset.auxiliarySlot = 'session-title';
      modelLabel.textContent = accountLabel;
      modelTrigger.value = route;
      modelTrigger.setAttribute('aria-expanded', 'false');
      const pluginPage = document.createElement('section');
      pluginPage.setAttribute('data-plugin-config', '');
      const pluginSlot = document.createElement('div');
      pluginSlot.dataset.slot = 'plugins.item';
      const slotItem = document.createElement('div');
      slotItem.dataset.slotItem = '';
      slotItem.dataset.plugin = '@deepseek-ai/dsh-client-ui-settings-models';
      slotItem.append(card);
      pluginSlot.append(slotItem);
      pluginPage.append(pluginSlot);
      root.replaceWith(pluginPage);
      await sleep(80);
      add(
        'Plugins task models render without an open Settings dialog',
        true,
        !!accountGlyph && glyph(modelTrigger)?.outerHTML === accountGlyph,
      );
      pluginPage.removeAttribute('data-plugin-config');
      pluginPage.setAttribute('role', 'tabpanel');
      pluginSlot.dataset.slot = 'plugins.bundle.settings';
      row.dataset.auxiliarySlot = 'bundle-task';
      modelTrigger.value = 'primary';
      await sleep(0);
      add('a task following the primary model drops its old mark', true, !q(auxMark, card));
      modelTrigger.value = route;
      await sleep(0);
      add(
        'bundle settings resolve the task model on an in-place value change',
        true,
        !!accountGlyph && glyph(modelTrigger)?.outerHTML === accountGlyph,
      );
      pluginPage.before(root);
      await sleep(80);
      verifyPickerDisposal = () => {
        add(
          'dispose clears auxiliary marks and the shared catalog subscription',
          true,
          !q(auxMark, pluginPage) && modelTrigger.firstElementChild === modelLabel && sharedPicker.listeners.size === 0,
        );
        pluginPage.remove();
      };
    }

    add('no uncaught page errors during decoration', true, pageErrors.length === 0, JSON.stringify(pageErrors));

    /* ------------------------------- disposal ------------------------------ */

    const initialDecoration = {
      vendor: qa('[data-dshml-vendor]', root || document).length,
      modelRows: qa('[data-dshml-model-row]', root || document).length,
      owners: qa('[data-dshml-owner="1"]', root || document).length,
      styleTags: qa('style[data-plugin="dsh-model-logos"]').length,
    };
    for (const dispose of H.cleanups.toReversed()) {
      try {
        dispose();
      } catch (error) {
        H.errors.push('dispose: ' + errorText(error));
      }
    }
    renderNavIcons();
    await sleep(300);
    verifyPickerDisposal?.();
    add('the DOM probe drops its mounted state on disposal', true, globalThis.__dshModelLogos?.inspectDom() === null);

    const markerCount = qa('[data-dshml-vendor]', root || document).length;
    const rowMarkerCount = qa('[data-dshml-model-row]', root || document).length;
    const ownerCount = qa('[data-dshml-owner="1"]', root || document).length;
    // Disposal removes the stylesheet with the seats, so the host's own column
    // field label comes back: the model-ID input is its first child again and the
    // host cascade wins the direction. The five-track row grid was never touched.
    const restoredFields = qa<HTMLElement>('.jrmgQW_modelEntry .jrmgQW_modelField', root || document).filter(
      (field) => q('input[aria-label^="模型 ID"]', field) !== null,
    );
    const rowsRestored =
      restoredFields.length === config.modelRows &&
      restoredFields.every(
        (field) =>
          field.firstElementChild !== null &&
          field.firstElementChild.tagName === 'INPUT' &&
          getComputedStyle(field).flexDirection === 'column',
      );
    add(
      'dispose removes the inserted decoration',
      true,
      initialDecoration.vendor > 0 &&
        initialDecoration.owners > 0 &&
        markerCount === 0 &&
        rowMarkerCount === 0 &&
        ownerCount === 0 &&
        rowsRestored,
      'before=' +
        JSON.stringify(initialDecoration) +
        ' after vendor=' +
        markerCount +
        ' modelRows=' +
        rowMarkerCount +
        ' owners=' +
        ownerCount +
        ' rowsRestored=' +
        rowsRestored,
    );

    add(
      'disposing the nav contribution restores the shell gear',
      true,
      pluginNavRow !== undefined &&
        pluginNavRow.outlet.firstElementChild === pluginNavRow.fallback &&
        pluginNavRow.button.querySelectorAll('svg').length === 1 &&
        visible(pluginNavRow.fallback),
      pluginNavRow?.outlet.innerHTML ?? 'no Model icons nav outlet',
    );

    const selectAfter = q<HTMLSelectElement>('.jrmgQW_addPanel select', root || document);
    const selectStyle = selectAfter ? getComputedStyle(selectAfter) : null;
    add(
      'dispose restores the native provider select',
      true,
      !!selectAfter &&
        selectAfter.getAttribute('aria-hidden') !== 'true' &&
        selectAfter.tabIndex !== -1 &&
        selectStyle !== null &&
        selectStyle.position !== 'absolute' &&
        selectStyle.pointerEvents !== 'none' &&
        Number(selectStyle.opacity) > 0.9,
      selectAfter
        ? 'aria-hidden=' +
            selectAfter.getAttribute('aria-hidden') +
            ' tabIndex=' +
            selectAfter.tabIndex +
            ' position=' +
            selectStyle?.position +
            ' opacity=' +
            selectStyle?.opacity
        : 'select missing after dispose',
    );
    add(
      'dispose removes the custom combobox and plugin stylesheets',
      true,
      findComboboxFace(selectAfter) === null && qa('style[data-plugin="dsh-model-logos"]').length === 0,
      'combobox=' +
        (findComboboxFace(selectAfter) === null ? 'gone' : 'still present') +
        ', style tags=' +
        qa('style[data-plugin="dsh-model-logos"]').length,
    );

    const ancestorRow = findProviderRow(config.officialProvider.displayName);
    const rowsList = q('.jrmgQW_rows', root || document);
    if (ancestorRow && rowsList) {
      const clone = ancestorRow.cloneNode(true) as HTMLElement;
      rowsList.appendChild(clone);
      await sleep(350);
      add(
        'dispose disconnects the settings MutationObserver',
        true,
        qa('[data-dshml-vendor]', clone).length === 0,
        qa('[data-dshml-vendor]', clone).length === 0
          ? 'clone stayed undecorated'
          : 'observer kept decorating after dispose',
      );
      clone.remove();
    }

    add('no errors thrown while disposing', true, H.errors.length === 0 && pageErrors.length === 0, [
      ...H.errors,
      ...pageErrors,
    ]);

    const result: VerifyResult = {
      ok: assertions.every((assertion) => !assertion.required || assertion.ok),
      mode: 'verify',
      lang: config.lang,
      assertions,
      pageErrors,
      consoleIssues,
      mutateCalls: H.mutateCalls,
      setCalls: H.setCalls,
      slotRequests: H.slotRequests,
      injected: H.injected,
      overrides: H.overrides,
      // Diagnostics: where every inserted vendor mark landed.
      vendorMarkers: qa('[data-dshml-vendor]').map((node) => ({
        provider: node.getAttribute('data-dshml-vendor'),
        parent: describeNode(node.parentElement),
        inCombo: !!node.closest('.dshml-combo'),
      })),
      modelRowMarkers: qa('[data-dshml-model-row]').length,
    };
    const pre = document.createElement('pre');
    pre.id = 'dshml-result';
    pre.textContent = JSON.stringify(result, null, 2);
    pre.style.display = 'none';
    document.body.appendChild(pre);
  }
}

/* -------------------------------------------------------------------------- */
/* Node harness                                                               */
/* -------------------------------------------------------------------------- */

/** Serialize the in-page driver with its config (a screenshot run can inject its own GIF). */
function driverSource(host: DomHost, config: DriverConfig = DRIVER_CONFIG): string {
  const driver = hostMarkup(browserDriver.toString(), host);
  return `(${driver})(${JSON.stringify(config)}, ${JSON.stringify(host)}, ${createDirectoryFixture.toString()});`;
}

/** True for any non-null object (arrays included). */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

/** The stack of anything thrown in this process. */
function readableError(error: unknown): string {
  if (isPlainRecord(error) && typeof error.stack === 'string') return error.stack;
  return String(error);
}

/** Narrow a parsed driver result to its runtime shape. */
function isDriverResult(value: unknown): value is DriverResult {
  if (!isPlainRecord(value)) return false;
  if (value.mode !== 'verify' && value.mode !== 'screenshot') return false;
  if (!Array.isArray(value.pageErrors) || !Array.isArray(value.consoleIssues)) return false;
  if (value.mode === 'verify') return Array.isArray(value.assertions);
  return isPlainRecord(value.decorated);
}

function findEdge(): string {
  const candidates = [
    process.env.EDGE,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter((candidate): candidate is string => typeof candidate === 'string' && candidate !== '');
  const found = candidates.filter((candidate) => existsSync(candidate))[0];
  if (!found) {
    console.error('error: Edge not found; set EDGE=<msedge.exe path>');
    process.exit(1);
  }
  return found;
}

function readRequired(path: string, label: string): string {
  if (!existsSync(path)) {
    console.error('error: missing ' + label + ': ' + path);
    process.exit(1);
  }
  return readFileSync(path, 'utf8');
}

/** Insert the harness scripts before `</body>`; CSS/markup live in the fixture itself. */
function buildHarness(fixtureHtml: string, clientJs: string, headExtra: string, driver: string): string {
  const react = readRequired(REACT_UMD, 'React development UMD');
  const reactDom = readRequired(REACT_DOM_UMD, 'ReactDOM development UMD');
  const loaderStub = `// tsx compiles this script with esbuild's keepNames transform, so the serialized
// driver body references the bundler's __name() helper; keep it resolvable here.
window.__name = function (target) { return target; };
window.__dshmlModule = null;
window.__ModuleLoader__ = {
  load(definition) {
    window.__dshmlModule = definition;
  },
};
`;
  const closeBodyAt = fixtureHtml.lastIndexOf('</body>');
  if (closeBodyAt < 0) throw new Error('fixture has no </body>');
  const scripts =
    '\n' +
    headExtra +
    '<script>\n' +
    react.replace(/<\/script/gi, '<\\/script') +
    '\n</script>\n' +
    '<script>\n' +
    reactDom.replace(/<\/script/gi, '<\\/script') +
    '\n</script>\n' +
    '<script>\n' +
    loaderStub +
    '\n</script>\n' +
    '<script>\n' +
    clientJs.replace(/<\/script/gi, '<\\/script') +
    '\n</script>\n' +
    '<script>\n' +
    driver.replace(/<\/script/gi, '<\\/script') +
    '\n</script>\n';
  return fixtureHtml.slice(0, closeBodyAt) + scripts + fixtureHtml.slice(closeBodyAt);
}

/** The outcome of one headless-Edge invocation. */
interface RunResult {
  stdout: string;
  stderr?: string;
  failed?: boolean;
}

function runEdge(edge: string, edgeArgs: string[], timeoutMs: number): RunResult {
  try {
    const stdout = execFileSync(edge, edgeArgs, {
      encoding: 'utf8',
      timeout: timeoutMs || 120000,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { stdout };
  } catch (error) {
    const failure = error as { stdout?: unknown; stderr?: unknown; message?: unknown };
    return {
      stdout: failure.stdout ? String(failure.stdout) : '',
      stderr: failure.stderr ? String(failure.stderr) : String(failure.message),
      failed: true,
    };
  }
}

/** One in-flight CDP request. */
interface CdpPending {
  resolve(value: unknown): void;
  reject(error: Error): void;
}

/** A minimal Chrome DevTools Protocol session over one page target. */
class CdpSession {
  private readonly socket: WebSocket;
  private readonly pending = new Map<number, CdpPending>();
  private nextId = 1;

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        result?: unknown;
        error?: { message?: string };
      };
      if (typeof message.id !== 'number') return;
      const pending = this.pending.get(message.id);
      if (pending === undefined) return;
      this.pending.delete(message.id);
      if (message.error !== undefined) pending.reject(new Error(message.error.message ?? 'CDP error'));
      else pending.resolve(message.result);
    });
    socket.addEventListener('close', () => {
      for (const pending of this.pending.values()) pending.reject(new Error('CDP socket closed'));
      this.pending.clear();
    });
  }

  static connect(url: string): Promise<CdpSession> {
    return new Promise<CdpSession>((resolve, reject) => {
      const socket = new WebSocket(url);
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('CDP connect timed out'));
      }, 10000);
      socket.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new CdpSession(socket));
      });
      socket.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('CDP connect failed'));
      });
    });
  }

  call<T = Record<string, unknown>>(method: string, params?: Record<string, unknown>): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    this.socket.close();
  }
}

const sleepMs = (ms: number): Promise<void> =>
  new Promise<void>((done) => {
    setTimeout(done, ms);
  });

/** One headless page driven over CDP: the session plus its launcher handle. */
interface DshmlCdpPage {
  session: CdpSession;
  /** Evaluate an expression in the page and return its value. */
  evaluate(expression: string): Promise<unknown>;
  /** Evaluate one self-contained async IIFE and await its result (perf probe). */
  evaluateAsync(expression: string): Promise<unknown>;
  /** Release the page and wait for the browser process to exit. */
  close(): Promise<void>;
}

/**
 * Start headless Edge with a debugging port and navigate it to `url`.
 *
 * Newer Edge builds detach the one-shot launcher, so `--dump-dom` and
 * `--screenshot` can come back empty even though the page rendered fine. Driving
 * the page over CDP keeps a live handle on the browser and lets the caller wait
 * in real time for the driver's result block.
 */
async function openCdpPage(edge: string, edgeArgs: string[], profileDir: string, url: string): Promise<DshmlCdpPage> {
  const child = spawn(
    edge,
    [...edgeArgs, '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'],
    {
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    },
  );
  let stderr = '';
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  const stop = async (): Promise<void> => {
    child.kill('SIGTERM');
    await new Promise<void>((done) => {
      if (child.exitCode !== null) return done();
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        done();
      }, 5000);
      child.once('exit', () => {
        clearTimeout(timer);
        done();
      });
    });
  };
  let session: CdpSession | null = null;
  try {
    const portFile = join(profileDir, 'DevToolsActivePort');
    const portDeadline = Date.now() + 15000;
    while (!existsSync(portFile) && Date.now() < portDeadline) await sleepMs(100);
    if (!existsSync(portFile)) throw new Error('DevToolsActivePort was not written; ' + stderr.slice(0, 1000));
    const port = Number(readFileSync(portFile, 'utf8').split(/\r?\n/)[0]);
    if (!Number.isInteger(port) || port <= 0) throw new Error('invalid DevTools port');

    let targetUrl: string | null = null;
    const targetDeadline = Date.now() + 10000;
    while (targetUrl === null && Date.now() < targetDeadline) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = (await response.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
        targetUrl =
          targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl)?.webSocketDebuggerUrl ?? null;
      } catch {
        // DevTools HTTP may not accept connections on the first attempt.
      }
      if (targetUrl === null) await sleepMs(100);
    }
    if (targetUrl === null) throw new Error('no CDP page target');

    session = await CdpSession.connect(targetUrl);
    const live = session;
    await live.call('Page.enable');
    await live.call('Runtime.enable');
    // Without an active target the document has no focus, so `:focus` never
    // matches and the focus-ring assertions would read the default styles.
    await live.call('Page.bringToFront');
    await live.call('Page.navigate', { url });
    return {
      session: live,
      async evaluate(expression: string): Promise<unknown> {
        const reply = await live.call<{ result?: { value?: unknown } }>('Runtime.evaluate', {
          expression,
          returnByValue: true,
        });
        return reply.result?.value;
      },
      async evaluateAsync(expression: string): Promise<unknown> {
        const reply = await live.call<{ result?: { value?: unknown } }>('Runtime.evaluate', {
          expression,
          returnByValue: true,
          awaitPromise: true,
        });
        return reply.result?.value;
      },
      async close(): Promise<void> {
        live.close();
        await stop();
      },
    };
  } catch (error) {
    session?.close();
    await stop();
    throw error;
  }
}

/** The result-block text the in-page driver writes, or `''` while it runs. */
const RESULT_EXPRESSION =
  "document.getElementById('dshml-result') ? document.getElementById('dshml-result').textContent : ''";

/**
 * Read the driver's result block over CDP.
 *
 * Used as the fallback for the one-shot `--dump-dom` path: the assertions run in
 * the page either way, only the channel that carries them back differs.
 */
async function readResultViaCdp(
  edge: string,
  edgeArgs: string[],
  profileDir: string,
  url: string,
): Promise<DriverResult | null> {
  const page = await openCdpPage(edge, edgeArgs, profileDir, url);
  try {
    const readyDeadline = Date.now() + 120000;
    let resultText = '';
    while (Date.now() < readyDeadline) {
      const value = await page.evaluate(RESULT_EXPRESSION);
      if (typeof value === 'string' && value !== '') {
        resultText = value;
        break;
      }
      await sleepMs(100);
    }
    if (resultText === '') return null;
    try {
      const parsed: unknown = JSON.parse(resultText);
      return isDriverResult(parsed) ? parsed : null;
    } catch {
      return null;
    }
  } finally {
    await page.close();
  }
}

/**
 * The in-page motion-studio drag/encode probe used by `--perf-json`.
 *
 * Runs after the screenshot driver has left the sampled studio open. It records
 * call counts (not timings) for the encode window around one synthesized drag,
 * plus the long-task and animation-frame gaps as *reported* numbers — the manual
 * perf command prints them, but no gate asserts a millisecond value. Serialized
 * with `toString()` like the main driver, so it must stay self-contained.
 */
async function motionPerfScript(): Promise<Record<string, unknown>> {
  const sleep = (ms: number): Promise<void> =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  const studio = document.querySelector('.dshml-motion-ready');
  if (!(studio instanceof HTMLElement)) return { error: 'the motion studio is not open' };
  const transport = Array.from(
    studio.querySelectorAll<HTMLButtonElement>('.dshml-motion-transport .dshml-motion-icon-btn'),
  );
  const play = transport.length > 1 ? (transport[1] ?? null) : null;
  const transportLabel = (): string => (play === null ? '' : String(play.getAttribute('aria-label') ?? ''));
  // The screenshot gate needs deterministic paint; start the measurement paused.
  if (transportLabel() === '暂停') {
    play?.click();
    await sleep(200);
  }
  const track = studio.querySelector<HTMLElement>('.dshml-motion-track');
  const inHandle = studio.querySelector<HTMLButtonElement>('.dshml-motion-handle-in');
  if (track === null || inHandle === null) return { error: 'the motion timeline is not mounted' };

  interface EncodeRecord {
    api: string;
    width: number;
    height: number;
  }
  const encodes: EncodeRecord[] = [];
  const canvasPrototype = HTMLCanvasElement.prototype;
  const nativeDataUrl = canvasPrototype.toDataURL;
  const nativeToBlob = canvasPrototype.toBlob;
  const nativeWorkerPost = Worker.prototype.postMessage;
  canvasPrototype.toDataURL = function patchedToDataUrl(type?: string, quality?: number): string {
    encodes.push({ api: 'toDataURL', width: this.width, height: this.height });
    return nativeDataUrl.call(this, type, quality);
  };
  canvasPrototype.toBlob = function patchedToBlob(callback: BlobCallback, type?: string, quality?: number): void {
    encodes.push({ api: 'toBlob', width: this.width, height: this.height });
    nativeToBlob.call(this, callback, type, quality);
  };
  Worker.prototype.postMessage = function patchedPostMessage(
    this: Worker,
    message: unknown,
    transfer?: Transferable[],
  ): void {
    const bitmap = (message as { bitmap?: { width?: unknown; height?: unknown } } | null | undefined)?.bitmap;
    if (
      bitmap !== undefined &&
      bitmap !== null &&
      typeof bitmap.width === 'number' &&
      typeof bitmap.height === 'number'
    ) {
      encodes.push({ api: 'worker', width: bitmap.width, height: bitmap.height });
    }
    if (transfer === undefined) (nativeWorkerPost as (value: unknown) => void).call(this, message);
    else (nativeWorkerPost as (value: unknown, list: Transferable[]) => void).call(this, message, transfer);
  } as Worker['postMessage'];

  const longTasks: Array<{ duration: number; start: number }> = [];
  let observer: PerformanceObserver | null = null;
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longTasks.push({ duration: entry.duration, start: entry.startTime });
    });
    observer.observe({ type: 'longtask' });
  } catch {
    observer = null;
  }
  const frameGaps: number[] = [];
  let monitoring = true;
  let lastFrame = performance.now();
  let frameRequest = 0;
  const onFrame = (now: number): void => {
    if (!monitoring) return;
    frameGaps.push(now - lastFrame);
    lastFrame = now;
    frameRequest = requestAnimationFrame(onFrame);
  };
  frameRequest = requestAnimationFrame(onFrame);

  const rect = track.getBoundingClientRect();
  const pointer = (fraction: number): PointerEventInit => ({
    clientX: rect.left + rect.width * fraction,
    clientY: rect.top + rect.height / 2,
    pointerId: 1,
    isPrimary: true,
    pointerType: 'mouse',
    bubbles: true,
    cancelable: true,
  });
  const isAtlas = (record: EncodeRecord): boolean => record.height === 128 && record.width > 128;
  const isPoster = (record: EncodeRecord): boolean => record.width === 128 && record.height === 128;
  const summarize = (records: readonly EncodeRecord[]): Record<string, number> => ({
    total: records.length,
    atlas: records.filter(isAtlas).length,
    poster: records.filter(isPoster).length,
    worker: records.filter((record) => record.api === 'worker').length,
    synchronous: records.filter((record) => record.api === 'toDataURL').length,
  });
  const longTaskSummary = (tasks: ReadonlyArray<{ duration: number }>): Record<string, number> => {
    const long = tasks.filter((task) => task.duration >= 50);
    return {
      count: long.length,
      totalMs: Math.round(long.reduce((sum, task) => sum + task.duration, 0) * 10) / 10,
      maxMs: Math.round(Math.max(0, ...tasks.map((task) => task.duration)) * 10) / 10,
    };
  };
  const maxFrameGap = (gaps: readonly number[]): number => Math.round(Math.max(0, ...gaps) * 10) / 10;
  const resetProbe = (): void => {
    encodes.length = 0;
    longTasks.length = 0;
    frameGaps.length = 0;
    lastFrame = performance.now();
  };

  const labelBefore = transportLabel();
  resetProbe();
  const dragStartedAt = performance.now();
  inHandle.dispatchEvent(new PointerEvent('pointerdown', { ...pointer(0.02), buttons: 1 }));
  await sleep(60);
  for (const fraction of [0.05, 0.08, 0.12, 0.16, 0.2]) {
    window.dispatchEvent(new PointerEvent('pointermove', { ...pointer(fraction), buttons: 1 }));
    await sleep(16);
  }
  // Hold past the 150 ms sample debounce: a drag that still schedules sampling
  // would encode here, before the pointer is released.
  await sleep(300);
  const dragWindowMs = Math.round(performance.now() - dragStartedAt);
  const during = {
    encodes: summarize(encodes),
    longTasks: longTaskSummary(longTasks),
    frameGaps: [...frameGaps],
    label: transportLabel(),
  };
  resetProbe();
  const releaseStartedAt = performance.now();
  window.dispatchEvent(new PointerEvent('pointerup', pointer(0.2)));
  const deadline = performance.now() + 8000;
  while (performance.now() < deadline) {
    if (encodes.some(isAtlas) && encodes.some(isPoster)) break;
    await sleep(30);
  }
  // Give a second, unwanted sampling round time to appear before freezing counts.
  await sleep(700);
  monitoring = false;
  if (frameRequest !== 0) cancelAnimationFrame(frameRequest);
  observer?.disconnect();
  const after = {
    encodes: summarize(encodes),
    longTasks: longTaskSummary(longTasks),
    frameGaps: [...frameGaps],
    label: transportLabel(),
  };
  return {
    capturedAt: new Date().toISOString(),
    transportBefore: labelBefore,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    drag: {
      windowMs: dragWindowMs,
      encodes: during.encodes,
      longTasks: during.longTasks,
      maxFrameGapMs: maxFrameGap(during.frameGaps),
      pausedDuringDrag: during.label === '播放',
    },
    release: {
      windowMs: Math.round(performance.now() - releaseStartedAt),
      encodes: after.encodes,
      longTasks: after.longTasks,
      maxFrameGapMs: maxFrameGap(after.frameGaps),
      transportResumed: after.label === '暂停',
    },
  };
}

/** Run the in-page perf probe over CDP and return its JSON report. */
async function runMotionPerf(page: DshmlCdpPage): Promise<Record<string, unknown>> {
  const report = await page.evaluateAsync('(' + motionPerfScript.toString() + ')()');
  if (report === null || typeof report !== 'object') throw new Error('the motion perf probe produced no report');
  return report as Record<string, unknown>;
}

/** Print the headline numbers of one perf report (the full report goes to JSON). */
function printMotionPerf(report: Record<string, unknown>): void {
  const section = (name: string): void => {
    const block = report[name];
    if (block === null || typeof block !== 'object') return;
    const record = block as Record<string, unknown>;
    const encodes = record['encodes'] as Record<string, number> | undefined;
    const tasks = record['longTasks'] as Record<string, number> | undefined;
    if (encodes === undefined || tasks === undefined) return;
    console.log(
      name +
        ': encodes=' +
        JSON.stringify(encodes) +
        ' longTasks(>=50ms)=' +
        tasks['count'] +
        ' total=' +
        tasks['totalMs'] +
        'ms max=' +
        tasks['maxMs'] +
        'ms maxFrameGap=' +
        String(record['maxFrameGapMs']) +
        'ms window=' +
        String(record['windowMs']) +
        'ms',
    );
  };
  section('drag');
  section('release');
}

/**
 * Capture a README / design preview through CDP.
 *
 * `--screenshot` fires when `--virtual-time-budget` expires, and virtual time
 * races through asynchronous work — the motion studio's `ImageDecoder` steps and
 * the driver's own waits. CDP waits in real time for the driver's result block,
 * which is only written once the page reached the state the preview documents,
 * and then asks for one frame. Every `--open` mode uses this path so no preview
 * can be captured mid-flight.
 */
async function capturePreviewScreenshot(
  edge: string,
  edgeArgs: string[],
  profileDir: string,
  url: string,
  pngPath: string,
  perfSink?: { report?: Record<string, unknown> } | null,
): Promise<DriverResult | null> {
  const page = await openCdpPage(edge, edgeArgs, profileDir, url);
  try {
    const readyDeadline = Date.now() + 90000;
    let resultText = '';
    while (Date.now() < readyDeadline) {
      const value = await page.evaluate(RESULT_EXPRESSION);
      if (typeof value === 'string' && value !== '') {
        resultText = value;
        break;
      }
      await sleepMs(100);
    }
    if (resultText === '') throw new Error('the driver produced no result block');

    const shot = await page.session.call<{ data?: string }>('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
    });
    if (typeof shot.data !== 'string' || shot.data === '') throw new Error('CDP returned no screenshot data');
    writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));

    // The preview is captured above; the probe may now disturb the studio state.
    if (perfSink !== undefined && perfSink !== null) {
      perfSink.report = await runMotionPerf(page);
    }

    try {
      const parsed: unknown = JSON.parse(resultText);
      return isDriverResult(parsed) ? parsed : null;
    } catch {
      return null;
    }
  } finally {
    await page.close();
  }
}

function decodeEntities(html: string): string {
  return html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseResult(dom: string): DriverResult | null {
  const match = /<pre id="dshml-result"[^>]*>([\s\S]*?)<\/pre>/.exec(dom);
  if (!match) return null;
  const encoded = match[1];
  if (encoded === undefined) return null;
  try {
    const parsed: unknown = JSON.parse(decodeEntities(encoded));
    return isDriverResult(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function printAssertions(result: VerifyResult): number {
  let passed = 0;
  let failed = 0;
  let warnings = 0;
  for (const assertion of result.assertions) {
    const status = assertion.ok ? 'PASS' : assertion.required ? 'FAIL' : 'WARN';
    if (assertion.ok) passed++;
    else if (assertion.required) failed++;
    else warnings++;
    console.log(status.padEnd(4) + ' ' + assertion.name + (assertion.detail ? '  [' + assertion.detail + ']' : ''));
  }
  console.log('');
  console.log(`${passed} passed, ${failed} failed, ${warnings} warning(s)`);
  if (result.pageErrors.length > 0) {
    console.log('page errors: ' + JSON.stringify(result.pageErrors, null, 2));
  }
  if (result.consoleIssues.length > 0) {
    console.log('console issues (' + result.consoleIssues.length + '):');
    for (const issue of result.consoleIssues.slice(0, 20)) console.log('  ' + issue.slice(0, 400));
  }
  return failed;
}

async function runHost(host: DomHost, clientJs: string, multiple: boolean): Promise<void> {
  const fixtureHtml = readFixture(host);
  const output = (flag: string): string | null => {
    const path = valueAfter(flag);
    if (!multiple || path === null) return path;
    const extension = extname(path);
    return join(dirname(path), basename(path, extension) + '-' + host.version + extension);
  };
  const jsonPath = output('--json');
  const keptHarnessPath = output('--harness');

  const buildMarkers: Record<string, boolean> = {
    'settings decorator (data-dshml-vendor)': clientJs.indexOf('dshml-vendor') >= 0,
    'model-row decorator (data-dshml-model-row)': clientJs.indexOf('data-dshml-model-row') >= 0,
    'settings section (settings.section)': clientJs.indexOf('settings.section') >= 0,
    'icon picker (dshml-picker)': clientJs.indexOf('dshml-picker') >= 0,
  };
  const missingMarkers = Object.keys(buildMarkers).filter((name) => !buildMarkers[name]);
  const stale = missingMarkers.length > 0;
  if (stale) {
    console.error('warning: client.js looks stale (no Settings decoration code found):');
    for (const name of missingMarkers) console.error('  - missing ' + name);
    console.error('  ask the Lead to run `pnpm run build` first');
    if (requireBuild) process.exit(2);
  }
  if (!existsSync(REACT_UMD) || !existsSync(REACT_DOM_UMD)) {
    console.error('error: React/ReactDOM 18 UMD builds are not installed in node_modules');
    process.exit(1);
  }

  // `--motion-gif` feeds a real animation into the studio screenshot. The
  // committed sample keeps that screenshot reproducible; without it the
  // screenshot uses the synthetic four-frame test clip.
  let motionSample: { base64: string; name: string } | null = null;
  if (motionGifPath !== null) {
    if (screenshotPath === null || openMode !== 'motion') {
      console.error('error: --motion-gif only applies to --screenshot <path> --open motion');
      process.exit(1);
    }
    const absolute = resolve(ROOT, motionGifPath);
    if (!existsSync(absolute)) {
      console.error('error: missing motion GIF: ' + absolute);
      process.exit(1);
    }
    const bytes = readFileSync(absolute);
    const header = bytes.subarray(0, 6).toString('latin1');
    if (header !== 'GIF89a' && header !== 'GIF87a') {
      console.error('error: --motion-gif must point at a GIF file: ' + absolute);
      process.exit(1);
    }
    motionSample = { base64: bytes.toString('base64'), name: basename(absolute) };
  }

  if (perfJsonPath !== null && (screenshotPath === null || openMode !== 'motion')) {
    console.error('error: --perf-json only applies to --screenshot <path> --open motion');
    process.exit(1);
  }

  // `--custom-image` feeds real artwork into the static editor, so the storefront
  // preview documents the cropper with a real picture instead of the synthetic
  // tile. `--custom-zoom` / `--custom-focus` then reproduce the exact crop the
  // preview shows — replaying the same commands regenerates the same frame.
  let customImage: { base64: string; name: string; type: string } | null = null;
  let customZoom: number | undefined;
  let customFocus: { x: number; y: number } | undefined;
  let customFrameRequested = false;
  if (customImagePath !== null) {
    if (screenshotPath === null || openMode !== 'custom') {
      console.error('error: --custom-image only applies to --screenshot <path> --open custom');
      process.exit(1);
    }
    const absolute = resolve(ROOT, customImagePath);
    if (!existsSync(absolute)) {
      console.error('error: missing custom preview image: ' + absolute);
      process.exit(1);
    }
    const extension = extname(absolute).toLowerCase();
    const type = extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : null;
    if (type === null) {
      console.error('error: --custom-image must point at a PNG or WebP file: ' + absolute);
      process.exit(1);
    }
    const bytes = readFileSync(absolute);
    if (bytes.length > 12 * 1024 * 1024) {
      console.error('error: --custom-image is larger than the editor accepts (12 MB): ' + absolute);
      process.exit(1);
    }
    customImage = { base64: bytes.toString('base64'), name: basename(absolute), type };
  }
  if (customZoomRaw !== null) {
    if (customImage === null) {
      console.error('error: --custom-zoom requires --custom-image');
      process.exit(1);
    }
    const zoomValue = Number(customZoomRaw);
    if (!Number.isFinite(zoomValue) || zoomValue < 1 || zoomValue > 5) {
      console.error('error: --custom-zoom must be between 1 and 5');
      process.exit(1);
    }
    customZoom = zoomValue;
    customFrameRequested = true;
  }
  if (customFocusRaw !== null) {
    if (customImage === null) {
      console.error('error: --custom-focus requires --custom-image');
      process.exit(1);
    }
    const parts = customFocusRaw.split(',').map((part) => Number(part.trim()));
    const [x, y] = parts;
    if (
      parts.length !== 2 ||
      x === undefined ||
      y === undefined ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      x > 1 ||
      y < 0 ||
      y > 1
    ) {
      console.error('error: --custom-focus must be two normalized coordinates, e.g. 0.52,0.34');
      process.exit(1);
    }
    customFocus = { x, y };
    customFrameRequested = true;
  }
  if (motionPause && (screenshotPath === null || openMode !== 'motion')) {
    console.error('error: --motion-pause only applies to --screenshot <path> --open motion');
    process.exit(1);
  }

  const tmpDir = mkdtempSync(join(tmpdir(), 'dshml-verify-'));
  const edge = findEdge();
  const edgeArgsBase = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
  ];
  const profileDir = join(tmpDir, 'edge-profile');
  mkdirSync(profileDir, { recursive: true });

  const extraStyle =
    '<style>html[data-dshml-screenshot] .AnXs9G_panel{height:auto;max-height:none}html[data-dshml-screenshot] body{overflow:auto}</style>\n';

  try {
    if (screenshotPath) {
      const pngPath = resolve(ROOT, screenshotPath);
      mkdirSync(dirname(pngPath), { recursive: true });
      const query = '?mode=screenshot&open=' + encodeURIComponent(openMode);
      const driverConfig: DriverConfig = { ...DRIVER_CONFIG };
      if (motionSample !== null) {
        driverConfig.motionGifBase64 = motionSample.base64;
        driverConfig.motionGifName = motionSample.name;
      }
      if (motionPause) driverConfig.motionPauseToIn = true;
      if (customImage !== null) {
        driverConfig.customImageBase64 = customImage.base64;
        driverConfig.customImageName = customImage.name;
        driverConfig.customImageType = customImage.type;
        if (customZoom !== undefined) driverConfig.customZoom = customZoom;
        if (customFocus !== undefined) driverConfig.customFocus = customFocus;
      }
      const harness = buildHarness(fixtureHtml, clientJs, extraStyle, driverSource(host, driverConfig));
      const harnessPath = join(tmpDir, 'settings-models-screenshot.html');
      writeFileSync(harnessPath, harness);
      const url = pathToFileURL(harnessPath).href + query;
      rmSync(pngPath, { force: true });
      const width = openMode === 'playback' ? 776 : openMode === 'motion' || openMode === 'custom' ? 960 : 1280;
      // The viewports are sized so the dialog owns the frame: the motion studio
      // and the custom-icon editor shrank when the panels were merged, and a
      // needlessly tall window only added dimmed Settings page around them.
      const height =
        openMode === 'motion'
          ? 940
          : openMode === 'playback'
            ? 1060
            : openMode === 'picker'
              ? 1100
              : openMode === 'custom'
                ? 740
                : 1500;
      const perfSink: { report?: Record<string, unknown> } | null = perfJsonPath !== null ? {} : null;
      let result: DriverResult | null = null;
      try {
        // Every preview goes through CDP: `--screenshot` fires when its
        // virtual-time budget expires, which can be before the driver has
        // settled (that is how an in-flight crop or a focused field ended up in
        // a shipped preview). CDP captures after the driver writes its result.
        result = await capturePreviewScreenshot(
          edge,
          [...edgeArgsBase, '--force-device-scale-factor=' + String(scale), `--window-size=${width},${height}`],
          profileDir,
          url,
          pngPath,
          perfSink,
        );
      } catch (error) {
        console.error('error: screenshot failed: ' + readableError(error));
        rmSync(pngPath, { force: true });
        process.exit(1);
      }
      if (result !== null && result.mode === 'screenshot') {
        const decorated = result.decorated;
        if (decorated.vendor === 0 || decorated.modelRows < DRIVER_CONFIG.modelRows) {
          console.error(
            'warning: page was not fully decorated when the screenshot was taken: ' + JSON.stringify(decorated),
          );
        }
        if (openMode === 'motion' && result.motionReady !== true) {
          rmSync(pngPath, { force: true });
          console.error('error: the motion studio had not finished sampling; discarded the screenshot');
          process.exit(1);
        }
        if (customFrameRequested && result.framingApplied !== true) {
          rmSync(pngPath, { force: true });
          console.error(
            'error: the injected artwork was not decoded or did not reach its framing; discarded the screenshot',
          );
          process.exit(1);
        }
        if (motionPause && result.motionPaused !== true) {
          rmSync(pngPath, { force: true });
          console.error('error: the motion studio did not park on its in point; discarded the screenshot');
          process.exit(1);
        }
      }
      console.log(`wrote ${pngPath} (${statSync(pngPath).size} bytes, ${width * scale}×${height * scale}px)`);
      if (result !== null && result.consoleIssues.length > 0) {
        console.log('console issues: ' + result.consoleIssues.length);
      }
      if (perfSink !== null) {
        if (perfSink.report === undefined) {
          rmSync(pngPath, { force: true });
          console.error('error: the motion perf probe produced no report');
          process.exit(1);
        }
        const report = perfSink.report;
        report['gif'] = motionSample !== null ? motionSample.name : 'synthetic four-frame clip';
        const target = resolve(ROOT, perfJsonPath as string);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, JSON.stringify(report, null, 2));
        printMotionPerf(report);
        console.log('motion perf: ' + target + ' (' + String(report['gif']) + ')');
      }
      return;
    }

    const harness = buildHarness(fixtureHtml, clientJs, extraStyle, driverSource(host));
    const harnessPath = join(tmpDir, 'settings-models-verify.html');
    writeFileSync(harnessPath, harness);
    const url = pathToFileURL(harnessPath).href + '?mode=verify';
    // Headless Edge inherits Windows accessibility settings. Exercise actual
    // playback on both verification paths without changing screenshot settings.
    const verifyArgs = [...edgeArgsBase, '--force-prefers-no-reduced-motion'];
    // Read the result over CDP, in real time. The old `--virtual-time-budget` +
    // `--dump-dom` path fast-forwarded the driver's own waits: once the motion
    // sampler moved its encodes off the synchronous path (async `toBlob` /
    // worker), the virtual clock could reach a "sampling finished?" poll before the
    // real encode did, so the gate failed on how fast the machine was. CDP polls
    // the result block the driver writes after its last assertion, exactly like the
    // screenshot path already did for the same reason.
    let result = await readResultViaCdp(edge, verifyArgs, `${profileDir}-cdp`, url);
    if (result === null) {
      // Keep the one-shot dump as a diagnostic fallback for an environment where
      // the CDP reader cannot attach; the harness is identical.
      console.log('note: the CDP reader carried no result block; retrying with a DOM dump');
      const run = runEdge(
        edge,
        [...verifyArgs, `--user-data-dir=${profileDir}`, '--virtual-time-budget=95000', '--dump-dom', url],
        150000,
      );
      result = parseResult(run.stdout);
      if (result === null) {
        console.error('error: the harness page produced no result block.');
        if (run.stderr) console.error(run.stderr.slice(0, 4000));
        const dumpPath = join(ROOT, '.preview', 'dump-' + host.version + '.html');
        mkdirSync(dirname(dumpPath), { recursive: true });
        writeFileSync(dumpPath, run.stdout || '');
        console.error('kept dumped DOM: ' + dumpPath + ' (' + (run.stdout || '').length + ' bytes)');
      }
    }
    if (keptHarnessPath) {
      const target = resolve(ROOT, keptHarnessPath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, harness);
      console.log('harness: ' + target);
    }
    if (result === null || result.mode !== 'verify') {
      console.error('error: the harness page produced no verify result block.');
      throw new Error('No DOM result for DSH ' + host.version);
    }
    if (jsonPath) {
      const target = resolve(ROOT, jsonPath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, JSON.stringify({ dshVersion: host.version, ...result }, null, 2));
      console.log('result: ' + target);
    }
    const failed = printAssertions(result);
    if (failed > 0) throw new Error(failed + ' failed DOM assertions for DSH ' + host.version);
    if (result.ok !== true || result.assertions.length === 0) throw new Error('Incomplete DOM verification');
  } finally {
    // The user-data-dir can be held briefly by a just-exited browser; cleanup is
    // best-effort and must never mask the run's result.
    try {
      rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      /* Windows may still hold the profile lock; the OS temp cleaner handles it. */
    }
  }
}

async function main(): Promise<void> {
  const version = hasFlag('--dsh-version') ? (valueAfter('--dsh-version') ?? '') : null;
  const hosts = selectHosts(version, screenshotPath !== null);
  const clientJs = readRequired(CLIENT, 'generated client bundle');
  // Run serially so focus checks and motion timing have the browser to themselves.
  for (const host of hosts) {
    console.log('DSH ' + host.version + ' (' + host.template + ')');
    try {
      await runHost(host, clientJs, hosts.length > 1);
    } catch (error) {
      console.error('DSH ' + host.version + ': ' + readableError(error));
      process.exitCode = 1;
    }
  }
}

main().catch((error: unknown) => {
  console.error('error: ' + readableError(error));
  process.exit(1);
});
