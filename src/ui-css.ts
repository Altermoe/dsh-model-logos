/**
 * Settings surfaces stylesheet for the model-logos plugin.
 *
 * One template-literal string inlined into the generated client bundle after
 * `src/i18n.ts` / `src/overrides.ts`. `src/client.ts` injects it into the same
 * `<style data-plugin-css>` element as the composer label rules.
 *
 * Conventions:
 * - every class is prefixed `dshml-picker-*` (modal) or `dshml-section-*`
 *   (Settings → Model icons page);
 * - colours come from DSW alias variables with light-theme hex fallbacks, so the
 *   dark theme is handled by the variables and an unthemed page still reads;
 * - no `@import`, no external URLs, no backtick or `${` inside the template.
 */

export const DSHML_UI_CSS: string = `
/* ── icon picker modal ─────────────────────────────────────────────── */

.dshml-picker-layer {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1, rgba(15, 18, 25, 0.45));
  animation: dshml-picker-fade 120ms ease-out;
}

@keyframes dshml-picker-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

.dshml-picker-dialog {
  --dshml-picker-dialog-height: min(640px, 100%);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: var(--dshml-picker-dialog-height);
  overflow: hidden;
  color: var(--dsw-alias-label-primary, #1c1f26);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  border-radius: var(--dsw-radius-xl, 12px);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.24);
}

.dshml-picker-dialog-browse {
  height: var(--dshml-picker-dialog-height);
}

.dshml-picker-dialog:focus {
  outline: none;
}

.dshml-picker-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 16px 18px 8px;
}

.dshml-picker-heading {
  flex: 1 1 auto;
  min-width: 0;
}

.dshml-picker-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-picker-subtitle {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px;
  margin-top: 2px;
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  word-break: break-all;
}

.dshml-picker-subtitle-name {
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-picker-subtitle-sep {
  opacity: 0.7;
}

.dshml-picker-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  cursor: pointer;
}

/* The close mark is a drawn 16 px glyph, not a text character: no font-size or
   line-height is involved, so the user's system font cannot move it. It is a
   flex item of the 28 px button, so its box centre is the hit-area centre. */
.dshml-picker-close-icon {
  display: block;
  width: 16px;
  height: 16px;
  pointer-events: none;
}

.dshml-picker-close:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-picker-close:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #5686fe));
}

.dshml-picker-specials {
  flex: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(104px, 1fr));
  gap: 6px;
  margin: 0 18px 10px;
  padding-bottom: 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}

.dshml-picker-search-row {
  padding: 0 18px 8px;
}

.dshml-picker-search {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
  transition:
    border-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    box-shadow var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-picker-search::placeholder {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-picker-search:hover:not(:focus) {
  border-color: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.16));
}

.dshml-picker-search:active {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
}

/* One blue interaction family: a single blue border plus the soft focus halo.
   The old rule mixed a near-black brand-primary border with a separate blue
   shadow, which painted the two stacked outlines this popup used to show. */
.dshml-picker-search:focus {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 var(--dsw-focus-ring-width, 2px)
    color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 24%, transparent);
}

.dshml-picker-notice,
.dshml-picker-error {
  margin: 0 18px 8px;
  padding: 6px 9px;
  border-radius: var(--dsw-radius-sm, 6px);
  font-size: 12px;
  line-height: 18px;
}

.dshml-picker-notice {
  color: var(--dsw-alias-state-warn-label, #a86b00);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

.dshml-picker-error {
  color: var(--dsw-alias-state-error-primary, #d92d20);
  background: rgba(217, 45, 32, 0.08);
}

.dshml-picker-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 18px 16px;
}

.dshml-picker-body::-webkit-scrollbar {
  width: 8px;
}

.dshml-picker-body::-webkit-scrollbar-thumb {
  border-radius: 4px;
  background: var(--dsw-alias-scrollbar-bg-l2, rgba(0, 0, 0, 0.16));
}

.dshml-picker-body::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2, rgba(0, 0, 0, 0.28));
}

.dshml-picker-tabs {
  flex: none;
  margin: 0 18px 4px;
}

.dshml-picker-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  gap: 6px;
}

.dshml-picker-option {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 8px 4px 7px;
  border: 1px solid transparent;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 11px;
  line-height: 15px;
  text-align: center;
  cursor: pointer;
  transition:
    border-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    box-shadow var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-picker-option:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
}

.dshml-picker-option:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active, rgba(0, 0, 0, 0.1));
}

.dshml-picker-option:focus-visible {
  outline: none;
  box-shadow: 0 0 0 var(--dsw-focus-ring-width, 2px)
    color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-picker-option:disabled {
  opacity: 0.5;
  cursor: default;
}

/* Selected mode/brand option: the same blue as an active input, on the theme's
   blue tint instead of the neutral hover fill the old rule inherited. */
.dshml-picker-option[aria-pressed="true"] {
  --dshml-mark-surface: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 12%, var(--dsw-alias-bg-layer-1, Canvas));
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  background: var(--dsw-alias-state-business-tertiary, rgba(86, 134, 254, 0.12));
}

.dshml-picker-option[aria-pressed="true"]:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 18%, transparent);
}

.dshml-picker-option[aria-pressed="true"]:active:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 26%, transparent);
}

.dshml-picker-option[aria-pressed="true"] .dshml-picker-option-label {
  color: var(--dsw-alias-state-business-primary, #4176e6);
  font-weight: 600;
}

/* The picker preview is the one enlarged surface: 36px base marks. */
.dshml-picker-option-mark {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--dshml-picker-edge, 36px);
  height: var(--dshml-picker-edge, 36px);
  line-height: 0;
}

.dshml-picker-option-mark > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.dshml-picker-option-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-picker-empty {
  margin: 0;
  padding: 20px 0 8px;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

/* ── Settings → Model icons section ────────────────────────────────── */

.dshml-section {
  --dshml-section-field-height: 30px;
  container: dshml-settings / inline-size;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  min-width: 0;
  max-width: 720px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dshml-section-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 24px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-intro {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-summary {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-section-notice {
  margin: 0;
  padding: 7px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-section-notice-warn {
  color: var(--dsw-alias-state-warn-label, #a86b00);
}

.dshml-section-notice-error {
  color: var(--dsw-alias-state-error-primary, #d92d20);
  background: rgba(217, 45, 32, 0.08);
}

.dshml-section-catalog {
  --dshml-mark-surface: var(--dsw-alias-settings-card-fill, Canvas);
  border: 1px solid var(--dsw-alias-settings-card-stroke, rgba(0, 0, 0, 0.1));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, #ffffff);
}

.dshml-section-toolbar {
  display: grid;
  align-items: center;
  padding: 12px 12px 4px;
}

.dshml-section-search,
.dshml-section-search-icon {
  grid-area: 1 / 1;
}

.dshml-section-search-icon {
  margin-inline-start: 10px;
  color: var(--dsw-alias-label-secondary, #5c6472);
  pointer-events: none;
}

.dshml-section-search {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  padding-inline-start: 32px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
  transition:
    border-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    box-shadow var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-section-search::placeholder {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-search:hover:not(:focus) {
  border-color: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.16));
}

.dshml-section-search:active {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
}

.dshml-section-search:focus {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 var(--dsw-focus-ring-width, 2px)
    color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 24%, transparent);
}

.dshml-section-scroll {
  display: flex;
  flex-direction: column;
  max-height: 46vh;
  overflow-y: auto;
  border-end-start-radius: inherit;
  border-end-end-radius: inherit;
}

.dshml-section-scroll:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #5686fe));
  outline-offset: -2px;
}

.dshml-section-scroll > .dshml-section-group {
  gap: 0;
  padding-top: 8px;
}

.dshml-section-scroll > .dshml-section-group + .dshml-section-group {
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}

.dshml-section-scroll .dshml-section-group-head,
.dshml-section-scroll .dshml-section-group-hint {
  padding: 0 12px 6px;
}

.dshml-section-scroll > .dshml-section-empty {
  padding-inline: 12px;
}

.dshml-section-scroll::-webkit-scrollbar {
  width: 8px;
}

.dshml-section-scroll::-webkit-scrollbar-thumb {
  border-radius: 4px;
  background: var(--dsw-alias-scrollbar-bg-l2, rgba(0, 0, 0, 0.16));
}

.dshml-section-scroll::-webkit-scrollbar-thumb:hover {
  background: var(--dsw-alias-scrollbar-hover-l2, rgba(0, 0, 0, 0.28));
}

.dshml-section-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dshml-section-group-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.dshml-section-group-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-group-sub {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-group-hint {
  margin: 0;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-rows {
  display: flex;
  flex-direction: column;
}

.dshml-section-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  min-height: 36px;
  padding: 6px 12px;
}

.dshml-section-row + .dshml-section-row {
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}

/* The mark seat is always rendered (a dash when empty), so a row's name never
   moves when its icon arrives. Keep the seat on the shared 22px base. */
.dshml-section-mark {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--dshml-list-edge, 22px);
  height: var(--dshml-list-edge, 22px);
  line-height: 0;
}

.dshml-section-mark > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.dshml-section-mark-empty {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  opacity: 0.6;
  font-size: 12px;
  line-height: 1;
}

.dshml-section-row-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.dshml-section-row-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-row-id {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 15px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-row-confirm {
  grid-column: 2 / -1;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  padding: 8px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

.dshml-section-row-confirm p {
  flex-basis: 100%;
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

@container dshml-settings (max-width: 460px) {
  .dshml-section-row-manual {
    row-gap: 3px;
  }

  .dshml-section-row-manual .dshml-section-actions {
    grid-column: 2 / -1;
  }
}

.dshml-section-btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}

.dshml-section-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
}

.dshml-section-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #5686fe));
}

.dshml-section-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.dshml-section-btn-danger {
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-section-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, #5686fe);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
}

.dshml-section-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, #3f6ff0);
}

.dshml-section-empty {
  margin: 0;
  padding: 14px 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-appearance,
.dshml-section-manual {
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, rgba(0, 0, 0, 0.1));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, #ffffff);
}

.dshml-section-appearance .dshml-section-group-head {
  align-items: center;
}

.dshml-section-appearance {
  --dshml-mark-surface: var(--dsw-alias-settings-card-fill, Canvas);
  container: dshml-appearance / inline-size;
}

@container dshml-appearance (max-width: 350px) {
  .dshml-section-appearance .dshml-section-fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
}

.dshml-section-manual-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-manual-hint {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}

.dshml-section-manual .dshml-section-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
}

.dshml-section-fields > .dshml-section-btn {
  height: var(--dshml-section-field-height);
}

@container dshml-settings (max-width: 420px) {
  .dshml-section-manual .dshml-section-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dshml-section-manual .dshml-section-fields > .dshml-section-btn {
    grid-column: 1 / -1;
    justify-self: end;
  }
}

@container dshml-settings (max-width: 320px) {
  .dshml-section-manual .dshml-section-fields {
    grid-template-columns: minmax(0, 1fr);
  }
}

.dshml-section-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 150px;
  min-width: 0;
}

.dshml-section-field-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-section-input {
  box-sizing: border-box;
  width: 100%;
  height: var(--dshml-section-field-height);
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
  transition:
    border-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    box-shadow var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-section-input::placeholder {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-section-input:hover:not(:focus) {
  border-color: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.16));
}

.dshml-section-input:active {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
}

.dshml-section-input:focus {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 var(--dsw-focus-ring-width, 2px)
    color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 24%, transparent);
}

.dshml-appearance-select {
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: start;
  cursor: pointer;
}

.dshml-appearance-select[aria-expanded="true"] {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
}

.dshml-appearance-select[aria-expanded="true"] .dshml-combo-chevron {
  transform: rotate(180deg);
}

.dshml-appearance-select:disabled {
  opacity: 0.5;
  cursor: default;
}

.dshml-appearance-select[aria-disabled="true"]:not(:disabled) {
  cursor: progress;
}

.dshml-appearance-menu {
  position: fixed;
  display: flex;
  flex-direction: column;
  inset: auto;
  z-index: 1001;
  box-sizing: border-box;
  margin: 0;
  overflow: hidden;
  box-shadow: var(--dsw-shadow-lv3, 0 10px 30px rgba(16, 20, 28, 0.18));
}

.dshml-appearance-list {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.dshml-appearance-search {
  box-sizing: border-box;
  flex: none;
  width: 100%;
  margin: 2px 0 3px;
  padding: 5px 8px;
  border: 0;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
}

.dshml-appearance-search::placeholder {
  color: var(--dsw-alias-label-caption, #697280);
}

.dshml-appearance-search:focus {
  outline: none;
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

@media (pointer: coarse) {
  .dshml-appearance-search {
    font-size: 16px;
  }
}

.dshml-appearance-empty {
  padding: 8px;
  color: var(--dsw-alias-label-secondary, #5c6472);
  font-size: 12px;
}

.dshml-appearance-menu .dshml-combo-item {
  box-sizing: border-box;
  justify-content: space-between;
  min-height: 30px;
  font-size: 13px;
  line-height: 19px;
  overflow-wrap: anywhere;
}

.dshml-appearance-menu .dshml-combo-item > svg {
  flex: none;
  width: 14px;
  height: 14px;
}

.dshml-appearance-menu-heading {
  margin: 4px 0 2px;
  padding: 3px 8px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-menu-group-header-fill, var(--dsw-alias-bg-layer-2, #f5f6f8));
  color: var(--dsw-alias-label-secondary, #5c6472);
  font-size: 12px;
  line-height: 18px;
}

.dshml-section-error {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

/* ── custom icons: picker group and create/rename editor ───────────── */

.dshml-picker-back {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin-right: 2px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  cursor: pointer;
}

.dshml-picker-back:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-picker-back:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #5686fe));
}

.dshml-picker-back-icon {
  display: block;
  width: 16px;
  height: 16px;
  pointer-events: none;
}

.dshml-picker-custom-grid {
  grid-template-columns: repeat(auto-fill, minmax(82px, 1fr));
  align-items: start;
}

.dshml-picker-custom-cell {
  position: relative;
  min-width: 0;
}

.dshml-picker-custom-cell > .dshml-picker-option {
  width: 100%;
}

.dshml-picker-custom-actions {
  display: flex;
  justify-content: center;
  gap: 4px;
  padding: 2px 4px 0;
}

.dshml-picker-custom-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5c6472);
  cursor: pointer;
  transition:
    color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-picker-custom-action:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-picker-custom-delete:hover:not(:disabled) {
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-picker-custom-action:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #5686fe));
}

.dshml-picker-custom-action:disabled {
  opacity: 0.3;
  cursor: default;
}

.dshml-picker-custom-action > svg {
  display: block;
}

.dshml-picker-dialog-confirm {
  width: min(400px, 100%);
}

.dshml-picker-delete-body {
  padding-top: 0;
}

.dshml-picker-delete-body .dshml-custom-danger-actions {
  justify-content: flex-end;
}

.dshml-picker-delete-body .dshml-custom-danger-text {
  overflow-wrap: anywhere;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-picker-create {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 76px;
  padding: 8px 4px 7px;
  border: 1px dashed var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.18));
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  font: inherit;
  font-size: 11px;
  line-height: 15px;
  cursor: pointer;
}

.dshml-picker-create:hover:not(:disabled) {
  border-color: var(--dsw-alias-state-business-primary, #5686fe);
  background: var(--dsw-alias-state-business-tertiary, rgba(86, 134, 254, 0.1));
  color: var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-picker-create:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-picker-create:disabled {
  opacity: 0.5;
  cursor: default;
}

.dshml-picker-create-icon {
  display: block;
}

.dshml-picker-create-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dshml-picker-editor-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  padding-top: 4px;
}

.dshml-custom-editor {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.dshml-picker-tabs,
.dshml-custom-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

.dshml-picker-tab,
.dshml-custom-tab {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5c6472);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.dshml-picker-tab[aria-selected="true"],
.dshml-custom-tab-active {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 20, 28, 0.12);
}

.dshml-picker-tab:focus-visible,
.dshml-custom-tab:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-custom-tab-soon {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  cursor: not-allowed;
}

.dshml-custom-tab-soon .dshml-custom-tab-label {
  opacity: 0.55;
}

.dshml-custom-tab-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dshml-custom-tab-badge {
  flex: none;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}

.dshml-custom-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.dshml-custom-label {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-custom-input {
  box-sizing: border-box;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
  transition:
    border-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    background-color var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease),
    box-shadow var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-custom-input::placeholder {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-custom-input:hover:not(:focus) {
  border-color: var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.16));
}

.dshml-custom-input:focus {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 var(--dsw-focus-ring-width, 2px)
    color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 24%, transparent);
}

.dshml-custom-hint {
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-custom-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  min-height: 150px;
  padding: 14px;
  border: 1px dashed var(--dsw-alias-border-l4, rgba(0, 0, 0, 0.18));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
  color: var(--dsw-alias-label-secondary, #5c6472);
  font: inherit;
  cursor: pointer;
}

.dshml-custom-drop:hover:not(:disabled) {
  border-color: var(--dsw-alias-state-business-primary, #5686fe);
  background: var(--dsw-alias-state-business-tertiary, rgba(86, 134, 254, 0.08));
  color: var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-custom-drop:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-custom-drop:disabled {
  opacity: 0.6;
  cursor: default;
}

.dshml-custom-drop-icon {
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-custom-drop-label {
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
}

.dshml-custom-drop-hint {
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-custom-image {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* react-easy-crop positions its own container absolutely; this box is the
   sized, clipped viewport it measures. The library injects the crop-area /
   backdrop rules on mount (MIT, see THIRD_PARTY_LICENSES.md). */
.dshml-custom-cropper {
  position: relative;
  width: 100%;
  height: 220px;
  overflow: hidden;
  border-radius: var(--dsw-radius-lg, 10px);
  background: #151922;
}

.dshml-custom-zoom {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dshml-custom-zoom-label {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-custom-zoom-range {
  flex: 1 1 auto;
  accent-color: var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-custom-image-actions {
  display: flex;
  justify-content: flex-end;
}

.dshml-custom-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-state-business-primary, #5686fe);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.dshml-custom-link:hover {
  text-decoration: underline;
}

.dshml-custom-link:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-custom-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 2px;
}

.dshml-custom-btn {
  box-sizing: border-box;
  height: 32px;
  padding: 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}

.dshml-custom-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.05));
}

.dshml-custom-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 30%, transparent);
}

.dshml-custom-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.dshml-custom-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, #5686fe);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
}

.dshml-custom-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, #3f6ff0);
}

.dshml-custom-btn-danger {
  border-color: transparent;
  background: var(--dsw-alias-state-error-primary, #d92d20);
  color: #ffffff;
}

.dshml-custom-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #d92d20) 86%, #000000);
}

.dshml-custom-btn-ghost {
  border-color: transparent;
  background: transparent;
}

.dshml-custom-btn-danger-ghost {
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-custom-danger {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}

.dshml-custom-danger-title {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-custom-danger-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dshml-custom-danger-text {
  flex: 1 1 100%;
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-custom-file {
  display: none;
}

.dshml-custom-editor .dshml-picker-error {
  margin: 0;
}

/* ── motion sampling studio ────────────────────────────────────────── */

.dshml-picker-dialog.dshml-picker-dialog-wide {
  width: min(760px, 100%);
  max-height: min(880px, 100%);
}

.dshml-picker-motion-badge {
  position: absolute;
  left: 2px;
  top: 2px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--dsw-alias-state-business-primary, #5686fe);
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
  font-size: 9px;
  font-weight: 600;
  line-height: 14px;
  pointer-events: none;
}

/* The editor owns the layout of its body: a scrolling content region plus a
   pinned action row, so Save never scrolls out of reach. */
.dshml-custom-scroll {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 2px;
  margin: -2px;
  overflow-x: hidden;
  overflow-y: auto;
}

.dshml-custom-actions {
  flex: none;
  padding-top: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}

.dshml-motion {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.dshml-motion-ready {
  flex: 1 1 auto;
}

/* One stage and one side column: the picture keeps its place while it is being
   watched, framed, trimmed or sampled. */
.dshml-motion-work {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(300px, 0.88fr);
  gap: 12px;
  min-height: 0;
}

.dshml-motion-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.dshml-motion-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

.dshml-motion-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 22px;
}

.dshml-motion-panel-title {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-motion-seg {
  display: inline-flex;
  flex: none;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-3, rgba(0, 0, 0, 0.05));
}

.dshml-motion-seg-btn {
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  font: inherit;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
}

.dshml-motion-seg-active {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 20, 28, 0.12);
}

.dshml-motion-canvas-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  min-height: 22px;
}

.dshml-motion-file {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-motion-file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* The container badge sits next to the name, so the format is always readable. */
.dshml-motion-format {
  flex: none;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 14px;
}

.dshml-motion-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: var(--dsw-radius-md, 8px);
  background: #11151d;
}

.dshml-motion-canvas {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.dshml-motion-stage-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
  font-size: 11px;
  text-align: center;
}

/* Framing zoom floats over the stage: it belongs to Source mode only, and an
   overlay cannot shift the layout when the mode changes. */
.dshml-motion-zoom {
  position: absolute;
  left: 50%;
  bottom: 8px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 16px);
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(10, 13, 19, 0.72);
  color: #ffffff;
  transform: translateX(-50%);
}

.dshml-motion-zoom-label {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  color: rgba(255, 255, 255, 0.72);
}

.dshml-motion-zoom-range {
  width: 92px;
  min-width: 60px;
  accent-color: #ffffff;
}

.dshml-motion-zoom-fit {
  flex: none;
  padding: 0;
  border: 0;
  background: transparent;
  color: #ffffff;
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.dshml-motion-zoom-fit:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 2px;
  border-radius: 4px;
}

.dshml-motion-transport {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
}

.dshml-motion-icon-btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5c6472);
  cursor: pointer;
}

.dshml-motion-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-motion-icon-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.dshml-motion-icon-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #5686fe);
  outline-offset: 1px;
}

.dshml-motion-time {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-note {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dshml-motion-tiles {
  display: flex;
  align-items: flex-end;
  gap: 18px;
  padding: 4px 2px 2px;
}

.dshml-motion-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.dshml-motion-tile-mark {
  display: block;
  line-height: 0;
}

.dshml-motion-tile-mark > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.dshml-motion-tile-label {
  font-size: 10px;
  line-height: 12px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-tile-20 .dshml-motion-tile-mark { width: 20px; height: 20px; }
.dshml-motion-tile-22 .dshml-motion-tile-mark { width: 22px; height: 22px; }
.dshml-motion-tile-36 .dshml-motion-tile-mark { width: 36px; height: 36px; }
.dshml-motion-tile-64 .dshml-motion-tile-mark { width: 64px; height: 64px; }

.dshml-motion-timeline {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-layer-2, #f5f6f8);
}

.dshml-motion-total {
  flex: none;
  margin-left: 6px;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-zoomctl {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.dshml-motion-zoom-value {
  min-width: 30px;
  padding: 0 4px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5c6472);
  font: inherit;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  cursor: pointer;
}

.dshml-motion-zoom-value:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

.dshml-motion-zoom-value:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #5686fe);
  outline-offset: 1px;
}

/* Zoom widens the lane inside a native horizontal scroller; the fixed height
   reserves room for the thin scrollbar so zooming never resizes the panel. */
.dshml-motion-scroller {
  min-width: 0;
  height: 84px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}

.dshml-motion-scroller::-webkit-scrollbar {
  height: 8px;
}

.dshml-motion-scroller::-webkit-scrollbar-thumb {
  border-radius: 4px;
  background: var(--dsw-alias-scrollbar-bg-l2, rgba(0, 0, 0, 0.16));
}

.dshml-motion-lane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 100%;
  height: 76px;
}

.dshml-motion-thumbs {
  display: grid;
  gap: 2px;
  height: 44px;
  overflow: hidden;
  border-radius: 5px;
}

.dshml-motion-thumb {
  display: block;
  background-color: #1a1f29;
  background-position: center;
  background-size: cover;
}

.dshml-motion-thumb-empty {
  background-image: linear-gradient(90deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.09));
}

.dshml-motion-track {
  position: relative;
  /* The range handles are centred on the clip edges, so the track keeps half a
     handle of room on both sides: at 0% / 100% the handle then stays inside the
     scroller instead of being clipped by it. */
  height: 24px;
  margin: 0 7px;
  cursor: pointer;
  touch-action: none;
}

.dshml-motion-rail {
  position: absolute;
  left: 0;
  right: 0;
  top: 10px;
  height: 4px;
  border-radius: 2px;
  background: var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.14));
}

.dshml-motion-range {
  position: absolute;
  top: 10px;
  height: 4px;
  border-radius: 2px;
  background: var(--dsw-alias-state-business-primary, #5686fe);
  cursor: grab;
}

.dshml-motion-range:active {
  cursor: grabbing;
}

.dshml-motion-playhead {
  position: absolute;
  top: 2px;
  bottom: 2px;
  width: 1px;
  transform: translateX(-0.5px);
  background: var(--dsw-alias-label-primary, #1c1f26);
  opacity: 0.65;
  pointer-events: none;
}

.dshml-motion-handle {
  position: absolute;
  top: 3px;
  box-sizing: border-box;
  width: 14px;
  height: 18px;
  margin-left: -7px;
  padding: 0;
  border: 1px solid var(--dsw-alias-state-business-primary, #5686fe);
  border-radius: 4px;
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  cursor: ew-resize;
  touch-action: none;
}

.dshml-motion-handle:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #5686fe);
  outline-offset: 1px;
}

.dshml-motion-handle-mark {
  display: block;
  width: 1px;
  height: 10px;
  margin: 0 auto;
  background: var(--dsw-alias-state-business-primary, #5686fe);
  opacity: 0.55;
}

.dshml-motion-range-labels {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  line-height: 14px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-samples {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dshml-motion-sample-head {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.dshml-motion-sample-label {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-motion-frames-range {
  flex: 1 1 90px;
  min-width: 60px;
  accent-color: var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-motion-sample-value {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-strip-wrap {
  position: relative;
  min-width: 0;
}

/* A fade on the right edge says "there are more frames" without moving
   anything; it only turns on while the strip actually overflows. */
.dshml-motion-strip-wrap::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 10px;
  width: 28px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0), var(--dsw-alias-bg-layer-1, #ffffff));
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-motion-strip-wrap.dshml-motion-more::after {
  opacity: 1;
}

.dshml-motion-strip {
  display: flex;
  gap: 4px;
  height: 52px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}

.dshml-motion-strip::-webkit-scrollbar {
  height: 8px;
}

.dshml-motion-strip::-webkit-scrollbar-thumb {
  border-radius: 4px;
  background: var(--dsw-alias-scrollbar-bg-l2, rgba(0, 0, 0, 0.16));
}

.dshml-motion-sample {
  box-sizing: border-box;
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 5px;
  /* The atlas data URL is set once on .dshml-motion-strip as a custom property:
     a ~100 KB string must not appear in 24 per-cell style objects. */
  background-color: #11151d;
  background-image: var(--dshml-atlas);
  background-size: var(--dshml-atlas-size);
  background-repeat: no-repeat;
  cursor: pointer;
}

.dshml-motion-sample-active {
  border-color: var(--dsw-alias-state-business-primary, #5686fe);
  box-shadow: 0 0 0 1px var(--dsw-alias-state-business-primary, #5686fe);
}

.dshml-motion-sample:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #5686fe);
  outline-offset: 1px;
}

/* The dock sticks to the bottom of the scrolling body, right above Save: the
   meter and the single status line stay in view while the editor scrolls. Both
   rows are always present, so a warning or a progress tick never resizes the
   modal. */
.dshml-motion-dock {
  position: sticky;
  bottom: 0;
  z-index: 3;
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
  margin-top: 2px;
  padding: 8px 0 2px;
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  background: var(--dsw-alias-bg-layer-1, #ffffff);
}

.dshml-motion-status {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 16px;
  margin: 0;
  overflow: hidden;
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-status-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dshml-motion-status-error {
  color: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-motion-status-warn {
  color: var(--dsw-alias-state-warning-primary, #b25e09);
}

.dshml-motion-budget-row {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.dshml-motion-budget-label {
  flex: none;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #5c6472);
}

.dshml-motion-meter {
  flex: 1 1 auto;
  min-width: 60px;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3, rgba(0, 0, 0, 0.07));
}

.dshml-motion-bar {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--dsw-alias-state-business-primary, #5686fe);
  transition: width var(--ds-transition-duration-fast, 120ms) var(--ds-ease-in-out, ease);
}

.dshml-motion-bar-warn {
  background: var(--dsw-alias-state-warning-primary, #d97706);
}

.dshml-motion-bar-over {
  background: var(--dsw-alias-state-error-primary, #d92d20);
}

.dshml-motion-budget-value {
  flex: none;
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, #8b93a3);
}

.dshml-motion-slim {
  flex: none;
  height: 26px;
  padding: 0 10px;
  font-size: 11px;
}

.dshml-motion-static-switch {
  display: flex;
  justify-content: flex-end;
}

.dshml-motion-drop {
  min-height: 220px;
}

@media (max-width: 640px) {
  .dshml-motion-work {
    grid-template-columns: minmax(0, 1fr);
  }

  .dshml-motion-tiles {
    gap: 12px;
  }
}

/* ── per-surface motion playback ───────────────────────────────────── */

.dshml-section-playback {
  margin-top: 16px;
}

.dshml-section-playback-rows {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, rgba(0, 0, 0, 0.1));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, #ffffff);
}

.dshml-section-playback-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  min-height: 36px;
  padding: 6px 12px;
}

.dshml-section-playback-row + .dshml-section-playback-row {
  border-top: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}

.dshml-section-playback-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-playback-row .dshml-section-modes {
  max-width: 100%;
  margin-inline-start: auto;
}

.dshml-section-modes {
  box-sizing: border-box;
  flex: none;
  display: inline-grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06));
}

.dshml-section-actions {
  grid-auto-columns: 62px;
  justify-self: end;
  white-space: nowrap;
}

.dshml-section-mode {
  box-sizing: border-box;
  min-height: 24px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5c6472);
  font: inherit;
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
}

.dshml-section-mode:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary, #1c1f26);
}

.dshml-section-mode-active {
  background: var(--dsw-alias-bg-layer-1, #ffffff);
  color: var(--dsw-alias-label-primary, #1c1f26);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 20, 28, 0.12);
}

.dshml-section-mode:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #5686fe);
  outline-offset: 1px;
}

.dshml-section-mode:disabled {
  opacity: 0.5;
  cursor: default;
}
`;
