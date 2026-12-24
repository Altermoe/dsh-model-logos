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
import { getCatalogBadgeTag, h } from './runtime';
import type { DshContext, Identity, ModelLabelInput, ModelMark } from './types';
import { dshmlT } from './i18n';
import { DSHML_UI_CSS } from './ui-css';
import { DSHML_BRAND_ARTWORK_CSS } from './brand-artwork';
import {
  dshmlCatalogState,
  dshmlCatalogText,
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
.dshml-badge { flex: none; }

/* The compact glyph is the only visible Team indicator in DSH 0.4. Keep
   the host's compact layout there. Otherwise replace its generic glyph
   with the model mark, leaving the sibling effort caption hidden. */
[data-model-compact] button[aria-haspopup="menu"]:not(:has([data-slot="conversation.input.model.teamIcon"])) {
  &:has(> span > [data-model-id] .dshml-trigger > .dshml-mark) {
    --dsh-composer-model-icon-display: none;
  }
  & > span:has(> [data-model-id] .dshml-trigger > .dshml-mark) {
    --dsh-composer-model-text-display: block;
  }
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
/* Auxiliary selections share the native button with its ellipsized label
   and chevron. Keep the label beside the mark when the button is wide. */
.dshml-aux-mark { display: inline-flex; flex: none; width: var(--dshml-list-edge, 22px); height: var(--dshml-list-edge, 22px); line-height: 0; }
.dshml-aux-mark > svg { display: block; width: 100%; height: 100%; }
.dshml-aux-mark + span[id] { flex: 1; min-width: 0; text-align: start; }
/* The host can load its column-flex field CSS after the plugin. Align the
   icon with the ID, preserving a separate line for a field validation error. */
[data-dshml-model-row="1"] {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
}
[data-dshml-model-row="1"] > input {
  min-width: 0;
}
label[data-dshml-model-row="1"]:has(> input[aria-invalid="true"]) {
  display: grid !important;
  grid-template-columns: auto minmax(0, 1fr);
}
label[data-dshml-model-row="1"] > span[class$="_error"] {
  grid-column: 1 / -1;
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
 * The label contribution adds the logo and preserves the catalog badge's placement.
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
  const text = dshModelLabelText(model);
  const mark: ModelMark = dshmlModelMark(provider, model);
  const badge = model?.badge;
  if (mark.svg === null && badge === undefined) return text;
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
  const name = h('span', { key: 'text', className: 'dshml-text' }, text);
  if (badge === undefined) children.push(name);
  else {
    const tag = h(
      getCatalogBadgeTag(),
      { key: 'badge', className: 'dshml-badge', tone: badge.tone },
      dshmlCatalogText(badge.text),
    );
    if (placement === 'trigger') children.push(tag, name);
    else children.push(name, tag);
  }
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
 * The label contribution keeps priority -1. The lowest priority renders in a single slot.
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
