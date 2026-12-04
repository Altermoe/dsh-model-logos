/**
 * Client entry of the model-logos bundle.
 *
 * Contributions:
 *  - `conversation.input.model.label` draws a brand mark (or a configured
 *    override / letter tile) before the catalog name in every placement the
 *    composer uses it for.
 *  - `settings.section` adds the "Model icons" settings page.
 *  - `settings.section.icon` draws the plugin's glyph in the Settings navigation.
 *  - A settings-page decorator adds vendor marks to the Models provider rows and
 *    the add-provider dropdown, and model-icon buttons to the model rows.
 *
 * `scripts/build.ts` bundles this entry into `client.js`, wrapping it in the
 * `window.__ModuleLoader__` factory that supplies `React`, `createRoot` and the
 * platform module table. The `inject` export is the bundle's Cordis service
 * declaration; `apply` is its mount point.
 */
import type { ReactNode } from 'react';
import { h } from './runtime';
import type { DshContext, Identity, ModelLabelInput, ModelMark } from './types';
import { dshmlT } from './i18n';
import { DSHML_UI_CSS } from './ui-css';
import { DSHML_BRAND_ARTWORK_CSS } from './brand-artwork';
import {
  dshmlCatalogState,
  dshmlIconState,
  dshmlModelMark,
  dshmlMountIconStore,
  dshmlRefreshCatalog,
  dshmlSubscribeIconState,
  dshmlUseIconState,
} from './overrides';
import { dshmlDecorateNow, dshmlMountSettingsDecorator, dshmlRequestDecorate } from './decorate';
import { DSHML_NAV_ICON_TILES, DSHML_NAV_ICON_VIEW_BOX } from './nav-icon';
import { DshmlPlayableMark } from './playable-mark';
import { DshmlModelIconsSection } from './section';

const LABEL_STYLE_ID = 'dsh-model-logos/label.css';
const SETTINGS_SECTION_ID = 'model-logos';

const LABEL_CSS = `
/* Each surface has its own default optical size and available space. */
:root[data-dshml-size="small"] {
  --dshml-composer-edge: 16px; --dshml-compact-edge: 14px; --dshml-list-edge: 18px; --dshml-picker-edge: 28px;
}
:root[data-dshml-size="large"] {
  --dshml-composer-edge: 24px; --dshml-compact-edge: 20px; --dshml-list-edge: 26px; --dshml-picker-edge: 44px;
}
.dshml-root { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; vertical-align: baseline; }
.dshml-mark { flex: none; width: var(--dshml-composer-edge, 20px); height: var(--dshml-composer-edge, 20px); display: inline-block; line-height: 0; position: relative; }
.dshml-mark > svg { display: block; width: 100%; height: 100%; }
/* Reserve the largest mark's width in the trigger at every size. The host
   button owns all pointer/keyboard interaction and its 28px hit area. */
.dshml-trigger > .dshml-mark { margin-inline: calc((24px - var(--dshml-composer-edge, 20px)) / 2); }
.dshml-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshml-menu { gap: 5px; }
.dshml-option { gap: 6px; }
.dshml-badge { flex: none; margin-left: 1px; padding: 0 5px; border-radius: 5px; font-size: 10px; font-weight: 600; line-height: 16px; letter-spacing: .01em; background: rgba(86, 134, 254, .16); color: var(--dsw-alias-state-business-primary, #5686FE); }

/* DSH measures the expanded controls and sets the compact state on the row.
   When the label has a mark, keep its slot visible and hide the host glyph.
   The slot outlet wraps the contribution inside the model identity span.
   The effort sibling still inherits the row's hidden text state. */
[data-model-compact] button[aria-haspopup="menu"]:has(> span > [data-model-id] .dshml-trigger > .dshml-mark) {
  --dsh-composer-model-icon-display: none;
}
[data-model-compact] button[aria-haspopup="menu"] > span:has(> [data-model-id] .dshml-trigger > .dshml-mark) {
  --dsh-composer-model-text-display: block;
}
[data-model-compact] .dshml-trigger:has(> .dshml-mark) > :is(.dshml-text, .dshml-badge) {
  display: none;
}
[data-model-compact] .dshml-trigger > .dshml-mark {
  width: var(--dshml-compact-edge, 16px);
  height: var(--dshml-compact-edge, 16px);
  margin-inline: calc((20px - var(--dshml-compact-edge, 16px)) / 2);
}

/* Settings → Models: inserted vendor / model marks. */
.dshml-insert { display: inline-flex; align-items: center; justify-content: center; flex: none; line-height: 0; }
.dshml-vendor { width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); min-width: 22px; min-height: 22px; }
.dshml-vendor > svg, .dshml-model-mark > svg { display: block; width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); }
/* The provider seat is a button: the same reserved 22px width, now clickable so
   a vendor mark can be chosen (or cleared) without editing a config file. */
.dshml-vendor-btn { box-sizing: border-box; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-label-primary, inherit); cursor: pointer; }
.dshml-vendor-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, .06)); }
.dshml-vendor-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #5686FE); outline-offset: 1px; }
.dshml-vendor-empty { opacity: .55; }
.dshml-model-icon-btn { box-sizing: border-box; flex: none; display: inline-flex; align-items: center; justify-content: center; width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); min-width: 22px; min-height: 22px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-label-primary, inherit); cursor: pointer; line-height: 0; }
.dshml-model-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, .06)); }
.dshml-model-icon-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #5686FE); outline-offset: 1px; }
.dshml-model-icon-btn .dshml-model-mark { width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); display: inline-flex; }
.dshml-model-placeholder { opacity: .55; }
.dshml-model-icon-disabled .dshml-model-mark { opacity: .35; }
/* Settings → Models: the model-ID field. The shipped page has had two shapes:
   older builds put the input straight into the row grid, current builds wrap it
   in the host's own column-flex .modelField label, so the 22px seat lands
   inside that label and has to sit beside the input instead of leading the row.
   Both shapes are a flex row here. The three layout properties are !important
   on purpose: the host ships its Models CSS as a lazily loaded chunk, so its
   .modelField { flex-direction: column } can land AFTER this stylesheet, and at
   equal specificity that later rule wins — the 0.2.3-alpha.3 regression, where
   align-items:center still applied but flex-direction:column stacked the
   mark above the input. The input keeps min-width: 0 so it shrinks beside the
   reserved 22px seat instead of overflowing the field. */
[data-dshml-model-row="1"] {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
}
[data-dshml-model-row="1"] > input {
  min-width: 0;
}

/* Settings → Models: custom provider combobox over the native select. */
.dshml-combo { position: relative; width: 100%; max-width: 240px; }
.dshml-combo-button { box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px; border: .5px solid var(--dsw-alias-border-l4, #d9dbe1); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1b1f27); font: inherit; font-size: 14px; line-height: 22px; text-align: left; cursor: pointer; }
.dshml-combo-button:hover { border-color: var(--dsw-alias-border-l3, #c9ccd4); }
.dshml-combo-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #5686FE); outline-offset: 1px; }
.dshml-combo-mark { flex: none; display: inline-flex; width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); line-height: 0; }
.dshml-combo-mark > svg { display: block; width: 100%; height: 100%; }
.dshml-combo-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshml-combo-chevron { flex: none; display: inline-flex; width: 14px; height: 14px; opacity: .6; color: var(--dsw-alias-menu-icon, currentColor); }
.dshml-combo-chevron > svg { display: block; width: 100%; height: 100%; }
.dshml-combo-menu { position: absolute; z-index: 60; top: calc(100% + 4px); left: 0; right: 0; max-height: 280px; overflow-y: auto; padding: 4px; border: .5px solid var(--dsw-alias-border-l3, #dcdde2); border-radius: var(--dsw-radius-lg, 10px); background: var(--dsw-alias-bg-layer-1, #fff); box-shadow: 0 10px 30px rgba(16, 20, 28, .18); }
.dshml-combo-item { display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 4px 8px; border-radius: 6px; color: var(--dsw-alias-label-primary, #1b1f27); font-size: 14px; line-height: 22px; cursor: pointer; }
.dshml-combo-item:hover, .dshml-combo-item[data-active="true"] { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, .06)); }
.dshml-combo-item[aria-selected="true"] { color: var(--dsw-alias-state-business-primary, #5686FE); }
.dshml-combo-item-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

/** Inject the plugin stylesheet once; returns a disposer that removes it. */
function mountLabelStyles(): () => void {
  if (typeof document === 'undefined') return function noop() {};
  if (document.querySelector('style[data-plugin-css="' + LABEL_STYLE_ID + '"]') !== null) {
    return function noop() {};
  }
  const tag = document.createElement('style');
  tag.dataset.plugin = 'dsh-model-logos';
  tag.dataset.pluginCss = LABEL_STYLE_ID;
  tag.textContent = LABEL_CSS + DSHML_BRAND_ARTWORK_CSS + DSHML_UI_CSS;
  document.head.appendChild(tag);
  const root = document.documentElement;
  const updateSize = (): void => {
    const size = dshmlIconState().appearance.size;
    if (size === 'default') {
      delete root.dataset.dshmlSize;
    } else if (root.dataset.dshmlSize !== size) {
      root.dataset.dshmlSize = size;
    }
  };
  updateSize();
  const unsubscribe = dshmlSubscribeIconState(updateSize);
  return function unmountLabelStyles() {
    unsubscribe();
    delete root.dataset.dshmlSize;
    tag.remove();
  };
}

/** Localized catalog display name, falling back to the raw model id. */
function dshModelLabelText(model: Identity | null): string {
  if (model === null || typeof model !== 'object') return '';
  const name = typeof model.name === 'string' ? model.name.trim() : '';
  if (name !== '') return name;
  return typeof model.id === 'string' ? model.id : '';
}

/**
 * Mirror of the shipped temporary release marker: the 1017 release of the
 * official DeepSeek Flash entry. This contribution shadows that label for every
 * model, so it must keep the badge it would otherwise render.
 */
function isOfficialFlashReleaseBadge(provider: Identity | null, model: Identity | null): boolean {
  if (provider === null || typeof provider !== 'object') return false;
  if (model === null || typeof model !== 'object') return false;
  const providerId = typeof provider.id === 'string' ? provider.id : '';
  const modelId = typeof model.id === 'string' ? model.id : '';
  const modelName = typeof model.name === 'string' ? model.name : '';
  return (
    (providerId === 'deepseek-account' || providerId === 'deepseek-official') &&
    modelId === 'deepseek-flash' &&
    modelName === 'DeepSeek-V4.1-Flash'
  );
}

/**
 * The label contribution: `<logo> <name> [badge]` in all three placements.
 * The mark is the per-model resolved icon (explicit override / letter tile /
 * heuristic initial icon); falls back to the plain catalog name.
 */
function ModelLogoLabel(props: ModelLabelInput): ReactNode {
  // Subscribe so an icon picked anywhere re-renders every placement.
  dshmlUseIconState();
  const provider = props !== null && props !== undefined && props.provider !== undefined ? props.provider : null;
  const model = props !== null && props !== undefined && props.model !== undefined ? props.model : null;
  const placement =
    props !== null && props !== undefined && typeof props.placement === 'string' ? props.placement : 'trigger';
  const text = dshModelLabelText(model as Identity | null);
  const mark: ModelMark = dshmlModelMark(provider, model);
  const badge = isOfficialFlashReleaseBadge(provider, model);
  if (mark.svg === null && !badge) return text;
  const children: ReactNode[] = [];
  if (mark.svg !== null) {
    children.push(
      h(DshmlPlayableMark, {
        key: 'mark',
        className: 'dshml-mark',
        surface: 'composer',
        title: mark.title ?? undefined,
        mark: { svg: mark.svg, animatedSvg: mark.animatedSvg, title: mark.title },
      }),
    );
  }
  children.push(h('span', { key: 'text', className: 'dshml-text' }, text));
  if (badge) children.push(h('span', { key: 'badge', className: 'dshml-badge' }, '1017'));
  return h('span', { className: 'dshml-root dshml-' + placement }, children);
}

/** Render the Settings navigation mark at the size supplied by the shell. */
function ModelIconsNavIcon({ size }: { size: number }): ReactNode {
  return h('svg', {
    viewBox: DSHML_NAV_ICON_VIEW_BOX,
    width: size,
    height: size,
    fill: 'none',
    'aria-hidden': true,
    dangerouslySetInnerHTML: { __html: DSHML_NAV_ICON_TILES },
  });
}

/** Cordis service declaration of this browser bundle. */
export const inject = ['slots'];

/**
 * Register every contribution.
 *
 * The label contribution keeps priority -1: it shadows the shipped
 * release-badge label (registered at the default priority 0), and the lowest
 * priority renders in a single slot.
 */
export function apply(ctx: DshContext): void {
  ctx.effect?.(function mountStyles() {
    return mountLabelStyles();
  }, 'dsh-model-logos: label styles');

  // Icon overrides + catalog; each service is optional so a deployment without
  // settings still gets heuristic marks in the composer.
  dshmlMountIconStore(ctx);

  ctx.slots.inject?.('conversation.input.model.label', function injectLabelSlot() {
    return ctx.slots.register(
      {
        name: 'conversation.input.model.label',
        priority: -1,
      },
      ModelLogoLabel,
    );
  });

  ctx.slots.inject?.('settings.section', function injectSettingsSection() {
    return ctx.slots.register(
      {
        name: 'settings.section',
        id: SETTINGS_SECTION_ID,
        order: 35,
        label: () => dshmlT('section.title'),
      },
      DshmlModelIconsSection,
    );
  });

  ctx.slots.inject?.('settings.section.icon', function injectSettingsSectionIcon() {
    return ctx.slots.register({ name: 'settings.section.icon', id: SETTINGS_SECTION_ID }, ModelIconsNavIcon);
  });

  ctx.effect?.(function mountSettingsDecorator() {
    return dshmlMountSettingsDecorator(ctx);
  }, 'dsh-model-logos: settings decoration');

  // Read-only diagnostics for maintainers and the live verification harness.
  try {
    globalThis.__dshModelLogos = {
      iconState: () => dshmlIconState(),
      catalog: () => dshmlCatalogState(),
      refreshCatalog: () => dshmlRefreshCatalog(),
      decorate: () => dshmlDecorateNow(),
      requestDecorate: () => dshmlRequestDecorate(),
    };
  } catch (error) {
    console.warn('[dsh-model-logos] diagnostics unavailable', error);
  }
}
