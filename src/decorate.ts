/**
 * Settings → Models decoration.
 *
 * The shipped Models page offers no extension seat for the names it renders, so
 * this module decorates its live DOM (idempotent, reversible, never wrapping
 * or rewriting React-owned nodes):
 *
 *   - a clickable vendor-icon seat before each provider-row name / editor title
 *     (the vendor mark on official channels, the reserved empty width on
 *     hand-declared providers) that opens the provider-scope icon picker;
 *   - model mark (or a "choose icon" placeholder) at the start of every model
 *     configuration row, clickable → the icon picker;
 *   - a custom combobox painted over the add-provider native <select> so each
 *     option can show its vendor mark; the native select stays the React state
 *     source and receives a bubbling `change` event on pick;
 *   - decorative model marks on the auxiliary selectors in Settings and Plugins.
 *
 * Every inserted node carries `data-dshml-owner`, so disposal removes only our
 * nodes and restores the native select.
 */
import { DSHML_PLUGIN_MODELS, DSHML_PORTAL_MENU, dshmlDecorateAuxiliary } from './auxiliary';
import { dshmlT } from './i18n';
import {
  dshmlCatalogState,
  dshmlIconState,
  dshmlModelMark,
  dshmlSubscribeCatalog,
  dshmlSubscribeIconState,
  dshmlVendorMark,
} from './overrides';
import { dshmlOpenIconPicker } from './picker';
import { dshmlAttachPlayableMark, dshmlDetachPlayableMark } from './playable-mark';
import type { CatalogProvider, DshContext, ModelDirectories, ModelMark } from './types';

/** Placeholder mark for a model row that has no icon yet (clickable picker seat). */
const DSHML_PLACEHOLDER_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.25" y="1.25" width="21.5" height="21.5" rx="6" fill="none" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="3 2.4"/><path d="M12 8.2v7.6M8.2 12h7.6" fill="none" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.6" stroke-linecap="round"/></svg>';

/** Chevron for the custom provider combobox. */
const DSHML_CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The settings dialog root. */
const DSHML_SETTINGS_ROOT = '[data-shortcut-modal="settings"]';
const DSHML_MODEL_SURFACES = [DSHML_SETTINGS_ROOT, DSHML_PLUGIN_MODELS].join(', ');
const DSHML_DECORATION_ROOTS = DSHML_MODEL_SURFACES + ', ' + DSHML_PORTAL_MENU;

// The Models section renders this outlet even when no plugin contributes to it.
const DSHML_MODELS_FOOTER = DSHML_SETTINGS_ROOT + ' div[class$="_section"] > [data-slot="settings.models.footer"]';

/** Last text this module wrote into each inserted element (the combobox face). */
const dshmlWrittenText = new WeakMap<Element, string>();

/** Replace an element's text only when it differs from the last text written. */
function dshmlWriteText(node: Element, value: string): void {
  if (dshmlWrittenText.get(node) === value) return;
  node.textContent = value;
  dshmlWrittenText.set(node, value);
}

/**
 * Whether a mutation record is a write into this module's own inserted nodes
 * (marks, model buttons, the combobox). Those are decoration output, not page
 * state: observing them back would make every pass schedule the next one.
 */
function dshmlIsSelfMutation(record: MutationRecord): boolean {
  const target = record.target;
  const element = target instanceof Element ? target : target.parentElement;
  return element !== null && element.closest('[data-dshml-owner="1"]') !== null;
}

/**
 * Whether a page mutation renders Settings, a task selector or its portal.
 *
 * Check both the mutation target and the roots of newly inserted subtrees.
 * These records are decorated synchronously because a
 * MutationObserver callback runs in the microtask checkpoint after the task that
 * made the change — before style, layout and paint. A seat inserted there is
 * already present on the dialog's first painted frame, so rows do not shift when
 * the decoration lands a frame or two later.
 * @param record - a mutation record from the body observer.
 */
function dshmlRendersSettingsRoot(record: MutationRecord): boolean {
  const target = record.target;
  const element = target instanceof Element ? target : target.parentElement;
  if (element !== null && element.closest(DSHML_DECORATION_ROOTS) !== null) return true;
  for (const node of record.addedNodes) {
    if (!(node instanceof Element)) continue;
    if (node.matches(DSHML_DECORATION_ROOTS)) return true;
    if (node.querySelector(DSHML_MODEL_SURFACES) !== null) return true;
  }
  return false;
}

// DSH CSS modules compile to [hash]_[local]. Limit each local name to the
// relationship in ModelsSection, ProviderEditor and ModelRow that owns it.
const DSHML_ROW_NAME = '[class$="_rowHead"] > [class$="_rowIdentity"] > span[class$="_rowName"]';
const DSHML_EDITOR_TITLE =
  ':is([class$="_editor"], [class$="_addBlock"]) > [class$="_editorHeader"] > span[class$="_editorTitle"]';
const DSHML_CATALOG_PANEL = '[id$="-catalog-panel"]';
const DSHML_CUSTOM_PANEL = '[id$="-custom-panel"]';
const DSHML_ADD_CARD = ':scope > div[class$="_addBlock"] > div[class$="_addCard"]';
const DSHML_PROVIDER_SELECT = ':scope > div[class$="_field"] > select';
const DSHML_MODEL_GRID = 'div[class$="_modelEntry"] > div[class$="_modelRow"]';
const DSHML_MODEL_SUMMARY = '[data-row-key] > div[class$="_modelRow"] > div[class$="_modelSummary"]';
// The expanded grid starts with the ID label. Its generated class contains a
// trailing space; only the name label has a second, nonempty class token.
const DSHML_MODEL_ID = ':scope > label:first-of-type > input';
const DSHML_MODEL_NAME = ':scope > label[class$="_modelName"] > input';

/** One provider or model identity as resolved for a settings-page row. */
interface RowIdentity {
  id: string;
  name: string;
}

/** Fully resolved identity of one model configuration row. */
interface ModelRowIdentity {
  provider: RowIdentity;
  model: RowIdentity;
}

/** The custom provider combobox painted over one native <select>. */
interface ProviderCombo {
  select: HTMLSelectElement;
  wrapper: HTMLDivElement;
  button: HTMLButtonElement;
  menu: HTMLDivElement;
  mark: HTMLSpanElement;
  label: HTMLSpanElement;
  open: boolean;
  activeIndex: number;
  items: HTMLDivElement[];
  onSelect: (value: string) => void;
  sync: () => void;
}

/** Mutable state of the mounted settings-page decorator. */
interface DecorState {
  disposed: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  combo: ProviderCombo | null;
  directory: ModelDirectories | null;
  auxiliaryMarks: Set<HTMLElement>;
  identityObserver: MutationObserver;
}

/**
 * Write one model mark into a row's icon button.
 *
 * A `null` mark (or a mark with `svg === null`) keeps the button — and therefore
 * the 22 px grid column — in place and draws the dashed "choose an icon" seat
 * instead. That is what makes the seat stable: it is inserted from the first
 * decoration pass even while the provider catalogue cannot name the row yet, so
 * the row's text never shifts when the real mark arrives.
 * @param button - the row's icon button.
 * @param mark - resolved mark, or null while the row's identity is unknown.
 */
function dshmlWriteModelMark(button: HTMLButtonElement, mark: ModelMark | null): void {
  let span = button.querySelector<HTMLElement>('.dshml-model-mark');
  if (span === null) {
    span = document.createElement('span');
    span.className = 'dshml-insert dshml-model-mark';
    button.appendChild(span);
  }
  dshmlAttachPlayableMark(
    span,
    mark !== null && mark.svg !== null
      ? { svg: mark.svg, animatedSvg: mark.animatedSvg, title: mark.title }
      : { svg: DSHML_PLACEHOLDER_SVG },
    'settings',
  );
  span.classList.toggle('dshml-model-placeholder', mark === null || mark.svg === null);
  button.classList.toggle('dshml-model-icon-disabled', mark !== null && mark.resolved.disabled);
  button.classList.toggle('dshml-model-icon-custom', mark !== null && mark.resolved.source === 'override');
}

/** Build the model-row icon button (brand mark, letter tile, placeholder, or none). */
function dshmlModelButton(mark: ModelMark | null, onClick: (button: HTMLButtonElement) => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dshml-model-icon-btn';
  button.dataset.dshmlOwner = '1';
  button.dataset.dshmlKind = 'model';
  const accessible = dshmlT('section.change');
  button.setAttribute('aria-label', accessible);
  button.setAttribute('title', accessible);
  dshmlWriteModelMark(button, mark);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick(button);
  });
  return button;
}

/** Current provider directory (re-read on click instead of reusing a pass snapshot). */
function dshmlCatalogProvidersNow(): readonly CatalogProvider[] {
  const catalog = dshmlCatalogState();
  return Array.isArray(catalog.providers) ? catalog.providers : [];
}

/** Read the display name of a provider row / editor title element. */
function dshmlTextOf(element: Element | null): string {
  return element !== null ? String(element.textContent ?? '').trim() : '';
}

/** An open editor can disambiguate providers that share a display name by their route. */
function dshmlProviderForName(target: Element, providers: readonly CatalogProvider[]): CatalogProvider | null {
  const identity = target.parentElement;
  const route = dshmlTextOf(identity?.querySelector(':scope > span[class$="_editorRoute"]') ?? null);
  // DSH localizes the account row independently of the directory. Only that
  // row renders accountStatus, including in languages the plugin does not ship.
  const providerId = identity?.querySelector(':scope > span[class$="_accountStatus"]') ? 'deepseek-account' : route;
  if (providerId !== '') return providers.find((entry) => entry.providerId === providerId) ?? null;
  const name = dshmlTextOf(target);
  const matching = providers.filter((entry) => entry.displayName === name);
  return matching.length === 1 ? (matching[0] ?? null) : null;
}

/** Whether a provider entry is an official channel (vendor mark eligible). */
function dshmlIsOfficial(entry: CatalogProvider | null): boolean {
  return entry !== null && entry.official === true && entry.declared !== true;
}

/** `data-dshml-seat` marks the 22px slot this module reserves before a name. */
const DSHML_SEAT_ATTR = 'data-dshml-seat';

/** Seats whose picker click is already bound (kept out of the DOM). */
const dshmlBoundSeats = new WeakSet<Element>();

/** Set (or clear) a dataset field only when it differs — an idle pass must not write. */
function dshmlSetDataset(node: HTMLElement, key: string, value: string | null): void {
  const current = node.dataset[key];
  if (value === null) {
    if (current !== undefined) delete node.dataset[key];
    return;
  }
  if (current !== value) node.dataset[key] = value;
}

/** Set (or clear) an attribute only when it differs — an idle pass must not write. */
function dshmlSetAttribute(node: Element, name: string, value: string | null): void {
  if (value === null) {
    if (node.hasAttribute(name)) node.removeAttribute(name);
    return;
  }
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/**
 * The clickable 22px vendor-icon seat this module owns before a provider name.
 *
 * A `<button>` so the seat can open the provider-scope icon picker; it keeps the
 * same reserved 22×22 box in both states (official mark / empty declared seat), so
 * the name beside it never moves. An older build of this module inserted a plain
 * `<span>` in this position (hot reload); that node is upgraded in place and stays
 * removable through `data-dshml-owner`.
 */
function dshmlSeatBefore(target: Element): HTMLButtonElement | null {
  const previous = target.previousElementSibling;
  if (previous === null) return null;
  const owned = previous.getAttribute('data-dshml-owner') === '1' && previous.classList.contains('dshml-vendor');
  if (previous.getAttribute(DSHML_SEAT_ATTR) !== '1' && !owned) return null;
  let seat: HTMLButtonElement;
  if (previous instanceof HTMLButtonElement) {
    seat = previous;
  } else {
    // Upgrade a vendor mark inserted by an earlier build (hot reload): it already
    // sits in the seat position and only needs to become the interactive button.
    // The legacy span carried `dshml-insert dshml-vendor`, a subset of the button's
    // canonical classes, so the fresh node adopts its children and nothing else.
    seat = dshmlSeatButton();
    while (previous.firstChild !== null) seat.appendChild(previous.firstChild);
    previous.replaceWith(seat);
  }
  seat.classList.add('dshml-insert', 'dshml-vendor', 'dshml-vendor-btn');
  seat.setAttribute(DSHML_SEAT_ATTR, '1');
  return seat;
}

/** Build the empty vendor-icon seat button. */
function dshmlSeatButton(): HTMLButtonElement {
  const seat = document.createElement('button');
  seat.type = 'button';
  seat.className = 'dshml-insert dshml-vendor dshml-vendor-btn';
  seat.dataset.dshmlOwner = '1';
  return seat;
}

/** Ensure the clickable 22px mark seat immediately before a provider row name / editor title. */
function dshmlEnsureSeat(target: Element): HTMLButtonElement | null {
  const existing = dshmlSeatBefore(target);
  if (existing !== null) return existing;
  const parent = target.parentElement;
  if (parent === null) return null;
  const seat = dshmlSeatButton();
  seat.setAttribute(DSHML_SEAT_ATTR, '1');
  parent.insertBefore(seat, target);
  return seat;
}

/**
 * Draw the resolved vendor mark into a seat, or leave it as the reserved width.
 *
 * `entry === null` means the directory cannot name the owner yet: the seat stays
 * empty and, crucially, non-interactive — opening a picker for an unknown provider
 * would write an override under a guessed route id.
 * @param seat - the provider-name seat button.
 * @param entry - matching catalog entry, or null while the directory loads.
 */
function dshmlPaintSeat(seat: HTMLButtonElement, entry: CatalogProvider | null): void {
  const mark = entry !== null ? dshmlVendorMark(entry.providerId, entry.displayName, dshmlIsOfficial(entry)) : null;
  if (entry !== null && mark !== null && mark.svg !== null) {
    dshmlAttachPlayableMark(seat, { svg: mark.svg, animatedSvg: mark.animatedSvg, title: mark.title }, 'settings');
    dshmlSetDataset(seat, 'dshmlVendor', entry.providerId);
    dshmlSetDataset(seat, 'dshmlSeatProvider', entry.providerId);
    seat.classList.toggle('dshml-vendor-empty', false);
    seat.classList.toggle('dshml-vendor-custom', mark.resolved.source === 'override');
    dshmlSetAttribute(seat, 'aria-hidden', 'false');
    dshmlSetAttribute(seat, 'title', dshmlT('badge.provider') + ' · ' + entry.displayName);
    dshmlSetAttribute(seat, 'aria-label', dshmlSeatLabel());
    dshmlSetAttribute(seat, 'tabindex', null);
    if (seat.disabled) seat.disabled = false;
    return;
  }
  dshmlAttachPlayableMark(seat, null, 'settings');
  dshmlSetDataset(seat, 'dshmlVendor', null);
  // The identity is kept separately from `data-dshml-vendor`: the vendor marker is
  // reserved for a real vendor mark, while an empty seat still has to know which
  // provider it belongs to in order to open the picker.
  dshmlSetDataset(seat, 'dshmlSeatProvider', entry !== null ? entry.providerId : null);
  seat.classList.toggle('dshml-vendor-empty', true);
  seat.classList.toggle('dshml-vendor-custom', mark !== null && mark.resolved.source === 'override');
  if (entry !== null) {
    // The channel is known but has no automatic mark (a hand-declared provider, or
    // a deliberately cleared one). The seat stays empty yet interactive: choosing an
    // icon here is the whole point, and disabling it would make the case that needs
    // the picker most the one case that cannot reach it.
    dshmlSetAttribute(seat, 'aria-hidden', 'false');
    dshmlSetAttribute(seat, 'title', dshmlT('badge.provider') + ' · ' + entry.displayName);
    dshmlSetAttribute(seat, 'aria-label', dshmlSeatLabel());
    dshmlSetAttribute(seat, 'tabindex', null);
    if (seat.disabled) seat.disabled = false;
    return;
  }
  // No identity behind the seat (the directory cannot name the owner yet): it is
  // inert. Opening a picker here would write an override under a guessed route id.
  dshmlSetAttribute(seat, 'aria-hidden', 'true');
  dshmlSetAttribute(seat, 'title', null);
  dshmlSetAttribute(seat, 'aria-label', null);
  dshmlSetAttribute(seat, 'tabindex', '-1');
  if (!seat.disabled) seat.disabled = true;
}

/** Localized accessible name of a provider-icon seat (change when set, else choose). */
function dshmlSeatLabel(): string {
  const change = dshmlT('section.changeProvider');
  if (change !== '' && change !== 'section.changeProvider') return change;
  return dshmlT('section.chooseProvider');
}

/**
 * Reserve, fill and wire the vendor-icon seat before a provider name.
 *
 * Official channels fill it with the vendor mark; hand-declared providers keep the
 * empty seat, so the name sits at the same x for both and does not jump when a mark
 * resolves. An unresolved seat is inert (see {@link dshmlPaintSeat}) but stays in
 * place, so the row's text is stable from the first pass.
 * @param target - provider row name or editor title span.
 * @param entry - matching catalog entry, or null while the directory loads.
 */
function dshmlDecorateVendorSeat(target: Element, entry: CatalogProvider | null): void {
  const seat = dshmlEnsureSeat(target);
  if (seat === null) return;
  dshmlPaintSeat(seat, entry);
  dshmlBindSeat(seat, target);
}

/**
 * Bind the picker click to a seat once.
 *
 * The handler re-reads the directory when it fires: a seat can be inserted before
 * the catalogue names its provider, and the row's identity may change afterwards.
 * Kept out of the DOM (a `WeakSet`, not a marker attribute) so the seat's attribute
 * set stays exactly the documented one.
 * @param seat - the seat button.
 * @param target - the provider name / editor title the seat precedes.
 */
function dshmlBindSeat(seat: HTMLButtonElement, target: Element): void {
  if (dshmlBoundSeats.has(seat)) return;
  dshmlBoundSeats.add(seat);
  seat.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dshmlOpenSeatPicker(seat, target);
  });
}

/**
 * Open the provider-scope icon picker for the seat beside `target`.
 *
 * Re-resolves the identity at click time (the catalogue may have landed after the
 * seat was painted) and refuses to open for an unknown provider.
 * @param seat - the clicked seat button.
 * @param target - the provider name / editor title the seat precedes.
 */
function dshmlOpenSeatPicker(seat: HTMLButtonElement, target: Element): void {
  const entry = dshmlProviderForName(target, dshmlCatalogProvidersNow());
  if (entry === null) return;
  dshmlOpenIconPicker({
    scope: 'provider',
    providerId: entry.providerId,
    displayName: entry.displayName,
    fallback: dshmlIsOfficial(entry),
    anchor: seat,
  });
}

/** Resolve the model only inside its saved card or the add panel that owns it. */
function dshmlModelIdentity(grid: HTMLElement, providers: readonly CatalogProvider[]): ModelRowIdentity | null {
  const idField = grid.querySelector<HTMLInputElement>(DSHML_MODEL_ID);
  const summary = grid.querySelector(DSHML_MODEL_SUMMARY);
  const modelId =
    idField?.value.trim() ??
    dshmlTextOf(summary?.querySelector(':scope > span[class$="_modelSummaryId"]:not([data-unnamed])') ?? null);
  if (modelId === '') return null;
  const card = grid.closest('li, ' + DSHML_CATALOG_PANEL + ', ' + DSHML_CUSTOM_PANEL);
  if (card === null) return null;
  let providerId: string;
  if (card.matches(DSHML_CATALOG_PANEL)) {
    providerId = card.querySelector<HTMLSelectElement>(DSHML_PROVIDER_SELECT)?.value ?? '';
  } else if (card.matches(DSHML_CUSTOM_PANEL)) {
    // CustomProviderCard gives the route input this locale-independent example.
    providerId =
      card
        .querySelector<HTMLInputElement>(
          ':scope > [class$="_editor"] [class$="_field"] > input[placeholder="acme-gateway"]',
        )
        ?.value.trim() ?? '';
  } else {
    const name =
      card.querySelector(':scope > ' + DSHML_ROW_NAME) ?? card.querySelector(':scope > ' + DSHML_EDITOR_TITLE);
    providerId = name === null ? '' : (dshmlProviderForName(name, providers)?.providerId ?? '');
  }
  if (providerId === '') return null;
  const entry = providers.find((candidate) => candidate.providerId === providerId);
  const modelName =
    grid.querySelector<HTMLInputElement>(DSHML_MODEL_NAME)?.value.trim() ??
    dshmlTextOf(summary?.querySelector(':scope > span[class$="_modelSummaryName"]') ?? null);
  return {
    provider: { id: providerId, name: entry?.displayName ?? providerId },
    model: { id: modelId, name: modelName || modelId },
  };
}

/**
 * Update all model rows in the dialog.
 *
 * The seat leads the host's folded summary or the model-ID input's parent.
 * In the folded summary it stays inside the existing text grid cell, beside
 * the ID and clear of the grip and action buttons.
 */
function dshmlDecorateModelRows(root: Element, providers: readonly CatalogProvider[]): void {
  for (const grid of root.querySelectorAll<HTMLElement>(DSHML_MODEL_GRID)) {
    if (grid.closest('[data-slot^="settings.models."]')) continue;
    const row =
      grid.querySelector<HTMLElement>(DSHML_MODEL_SUMMARY) ??
      grid.querySelector<HTMLInputElement>(DSHML_MODEL_ID)?.parentElement;
    if (row == null) continue;
    if (row.dataset.dshmlModelRow !== '1') {
      row.dataset.dshmlModelRow = '1';
    }
    const identity = dshmlModelIdentity(grid, providers);
    let button = row.querySelector<HTMLButtonElement>(':scope > [data-dshml-kind="model"]');
    if (button === null) {
      button = dshmlModelButton(null, function onOpenPicker(anchor) {
        // Resolve on click: the catalogue may have arrived after this seat was
        // inserted, and the row's text or inputs may have changed since the last pass.
        const current = dshmlModelIdentity(grid, dshmlCatalogProvidersNow());
        if (current === null) return;
        dshmlOpenIconPicker({
          providerId: current.provider.id,
          modelId: current.model.id,
          displayName: current.model.name,
          anchor: anchor,
        });
      });
      row.insertBefore(button, row.firstChild);
    }
    // Keep the seat's width while the row's identity is still unresolved.
    dshmlWriteModelMark(button, identity === null ? null : dshmlModelMark(identity.provider, identity.model));
    if (row.firstElementChild !== button) row.insertBefore(button, row.firstChild);
  }
}

/**
 * Reserve and fill the 22px mark seat before provider-row names and editor titles.
 *
 * Create the seat before the directory can name the provider. A catalog match
 * fills it for an official channel; hand-declared providers keep the same
 * reserved width so neither name moves when the directory arrives.
 * @param root - the settings dialog root.
 * @param providers - current provider directory.
 */
function dshmlDecorateProviderNames(root: Element, providers: readonly CatalogProvider[]): void {
  for (const name of root.querySelectorAll(
    'li > ' + DSHML_ROW_NAME + ', li > ' + DSHML_EDITOR_TITLE + ', ' + DSHML_CATALOG_PANEL + ' > ' + DSHML_EDITOR_TITLE,
  )) {
    if (name.closest('[data-slot^="settings.models."]')) continue;
    dshmlDecorateVendorSeat(name, dshmlProviderForName(name, providers));
  }
}

/** Build the custom provider combobox for one native <select>. */
function dshmlBuildCombo(select: HTMLSelectElement, onSelect: (value: string) => void): ProviderCombo {
  const wrapper = document.createElement('div');
  wrapper.className = 'dshml-combo';
  wrapper.dataset.dshmlOwner = '1';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dshml-combo-button';
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');

  const mark = document.createElement('span');
  mark.className = 'dshml-combo-mark';
  mark.setAttribute('aria-hidden', 'true');

  const label = document.createElement('span');
  label.className = 'dshml-combo-label';

  const chevron = document.createElement('span');
  chevron.className = 'dshml-combo-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.innerHTML = DSHML_CHEVRON_SVG;

  button.append(mark, label, chevron);

  const menu = document.createElement('div');
  menu.className = 'dshml-combo-menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;

  wrapper.append(button, menu);

  // Refresh the marks of an already-open menu without replacing its focused
  // option when an appearance or icon override arrives from the settings store.
  let menuIconState = dshmlIconState();
  const sync = (): void => {
    if (button.disabled !== select.disabled) button.disabled = select.disabled;
    if (select.disabled) close(false);
    const options = [...select.options];
    const selected = options.find((option) => option.selected) ?? options[0];
    const value = selected !== undefined ? selected.value : '';
    const entry = dshmlCatalogProvidersNow().find((candidate) => candidate.providerId === value) ?? null;
    const vendor =
      entry !== null && dshmlIsOfficial(entry)
        ? dshmlVendorMark(value, entry.displayName, true)
        : dshmlVendorMark(value, selected !== undefined ? selected.textContent : value, true);
    const labelText = selected !== undefined ? String(selected.textContent ?? '') : '';
    dshmlWriteText(label, labelText);
    dshmlAttachPlayableMark(
      mark,
      vendor.svg !== null ? { svg: vendor.svg, animatedSvg: vendor.animatedSvg, title: vendor.title } : null,
      'settings',
    );
    if (mark.hidden !== (vendor.svg === null)) mark.hidden = vendor.svg === null;
    const aria = dshmlT('section.provider') + ': ' + labelText;
    if (button.getAttribute('aria-label') !== aria) button.setAttribute('aria-label', aria);
    if (combo.open && menuIconState !== dshmlIconState()) {
      for (const [index, item] of combo.items.entries()) {
        const option = options[index];
        const itemMark = item.querySelector<HTMLElement>('.dshml-combo-mark');
        if (itemMark && option)
          dshmlAttachPlayableMark(itemMark, dshmlVendorMark(option.value, option.textContent, true), 'settings');
      }
      menuIconState = dshmlIconState();
    }
  };

  const combo: ProviderCombo = {
    select,
    wrapper,
    button,
    menu,
    mark,
    label,
    open: false,
    activeIndex: -1,
    items: [],
    onSelect,
    sync,
  };

  const close = (restoreFocus: boolean): void => {
    if (!combo.open) return;
    combo.open = false;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    combo.activeIndex = -1;
    if (restoreFocus === true) button.focus();
  };

  const setActive = (index: number): void => {
    if (combo.items.length === 0) return;
    combo.activeIndex = (index + combo.items.length) % combo.items.length;
    combo.items.forEach((item, at) => {
      item.dataset.active = at === combo.activeIndex ? 'true' : 'false';
      item.tabIndex = at === combo.activeIndex ? 0 : -1;
    });
    const active = combo.items[combo.activeIndex];
    if (active !== undefined) active.focus({ preventScroll: true });
  };

  const choose = (value: string): void => {
    if (select.disabled) return;
    if (select.value !== value) {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    sync();
    close(true);
    if (typeof onSelect === 'function') onSelect(value);
  };

  const buildMenu = (): void => {
    menuIconState = dshmlIconState();
    for (const item of combo.items) {
      const staleMark = item.querySelector<HTMLElement>('.dshml-combo-mark');
      if (staleMark !== null) dshmlDetachPlayableMark(staleMark);
    }
    menu.replaceChildren();
    combo.items = [];
    const options = [...select.options];
    options.forEach((option) => {
      const value = option.value;
      const vendor = dshmlVendorMark(value, option.textContent, true);
      const item = document.createElement('div');
      item.className = 'dshml-combo-item';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', option.selected ? 'true' : 'false');
      item.dataset.value = value;
      item.tabIndex = -1;
      const itemMark = document.createElement('span');
      itemMark.className = 'dshml-combo-mark';
      itemMark.setAttribute('aria-hidden', 'true');
      dshmlAttachPlayableMark(
        itemMark,
        vendor.svg !== null ? { svg: vendor.svg, animatedSvg: vendor.animatedSvg, title: vendor.title } : null,
        'settings',
      );
      const itemLabel = document.createElement('span');
      itemLabel.className = 'dshml-combo-item-label';
      itemLabel.textContent = String(option.textContent ?? '');
      item.append(itemMark, itemLabel);
      item.addEventListener('click', (event) => {
        event.preventDefault();
        choose(value);
      });
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(value);
        }
      });
      menu.appendChild(item);
      combo.items.push(item);
    });
  };

  const open = (): void => {
    if (combo.open || select.disabled) return;
    buildMenu();
    sync();
    combo.open = true;
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const selectedIndex = combo.items.findIndex((item) => item.dataset.value === select.value);
    setActive(selectedIndex >= 0 ? selectedIndex : 0);
  };

  button.addEventListener('click', (event) => {
    event.preventDefault();
    if (combo.open) close(true);
    else open();
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
    } else if (event.key === 'Escape') {
      close(true);
    }
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(combo.activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(combo.activeIndex - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Tab') {
      close(false);
    }
  });
  button.addEventListener('blur', () => {
    // Defer so a click on a menu item still lands.
    setTimeout(() => {
      if (combo.open && !wrapper.contains(document.activeElement)) close(false);
    }, 0);
  });

  sync();
  return combo;
}

/** Hide the native select while keeping it as the React state source. */
function dshmlHideSelect(select: HTMLSelectElement): void {
  if (select.dataset.dshmlHidden === '1') return;
  select.dataset.dshmlHidden = '1';
  select.dataset.dshmlPrevStyle = select.getAttribute('style') ?? '';
  select.dataset.dshmlPrevTabindex = select.getAttribute('tabindex') ?? '';
  select.dataset.dshmlPrevAria = select.getAttribute('aria-hidden') ?? '';
  select.style.cssText =
    'position:absolute;opacity:0;pointer-events:none;width:0;height:0;margin:0;padding:0;border:0;';
  select.setAttribute('tabindex', '-1');
  select.setAttribute('aria-hidden', 'true');
}

/** Restore one hidden native select. */
function dshmlRestoreSelect(select: HTMLSelectElement): void {
  if (select.dataset.dshmlHidden !== '1') return;
  delete select.dataset.dshmlHidden;
  const style = select.dataset.dshmlPrevStyle ?? '';
  const tabIndex = select.dataset.dshmlPrevTabindex ?? '';
  const aria = select.dataset.dshmlPrevAria ?? '';
  if (style === '') select.removeAttribute('style');
  else select.setAttribute('style', style);
  if (tabIndex === '') select.removeAttribute('tabindex');
  else select.setAttribute('tabindex', tabIndex);
  if (aria === '') select.removeAttribute('aria-hidden');
  else select.setAttribute('aria-hidden', aria);
  delete select.dataset.dshmlPrevStyle;
  delete select.dataset.dshmlPrevTabindex;
  delete select.dataset.dshmlPrevAria;
}

/** Decorate the catalog draft's select; a custom draft can stay mounted beside it. */
function dshmlDecorateProviderSelect(root: Element | null, state: DecorState): void {
  const panel = root?.querySelector(DSHML_ADD_CARD + ' > ' + DSHML_CATALOG_PANEL);
  const select = panel?.querySelector<HTMLSelectElement>(DSHML_PROVIDER_SELECT) ?? null;
  if (state.combo !== null) {
    if (select === state.combo.select && state.combo.wrapper.previousElementSibling === select) {
      state.combo.sync();
      return;
    }
    state.combo.wrapper.remove();
    dshmlRestoreSelect(state.combo.select);
    state.combo = null;
  }
  if (select === null) return;
  dshmlHideSelect(select);
  const combo = dshmlBuildCombo(select, () => dshmlScheduleDecorate(state));
  combo.wrapper.dataset.dshmlCombo = '1';
  select.insertAdjacentElement('afterend', combo.wrapper);
  state.combo = combo;
}

/** One decoration pass. */
function dshmlDecorate(state: DecorState): void {
  if (state.disposed) return;
  const root = document.querySelector(DSHML_MODELS_FOOTER)?.parentElement ?? null;
  // Rebind only to the current Models section, task triggers and open menus.
  // A plugin task and a modal can be mounted at the same time.
  state.identityObserver.disconnect();
  if (root !== null) {
    state.identityObserver.observe(root, {
      subtree: true,
      characterData: true,
      attributeFilter: ['data-unnamed', 'disabled'],
    });
  }
  state.auxiliaryMarks = dshmlDecorateAuxiliary(root, state.directory, state.identityObserver, state.auxiliaryMarks);
  dshmlDecorateProviderSelect(root, state);
  if (root === null) return;
  const providers = dshmlCatalogProvidersNow();
  dshmlDecorateProviderNames(root, providers);
  dshmlDecorateModelRows(root, providers);
}

/** Debounced schedule. */
function dshmlScheduleDecorate(state: DecorState): void {
  if (state.disposed || state.timer !== null) return;
  state.timer = setTimeout(() => {
    state.timer = null;
    dshmlDecorate(state);
  }, 40);
}

/**
 * Decorate an open settings dialog now, without waiting for the debounce timer.
 *
 * Used for the plugin's own mount and for state changes that are not page
 * mutations (icon override, provider catalogue). Doing the pass synchronously
 * from those callbacks keeps the marks on the same frame as the state they show;
 * the debounce stays for keystroke-driven refreshes, where coalescing a burst of
 * `input` events is worth more than saving a frame.
 * @param state - the mounted decorator state.
 */
function dshmlPaintSettingsNow(state: DecorState): void {
  if (state.disposed) return;
  if (document.querySelector(DSHML_MODEL_SURFACES) === null) return;
  dshmlDecorate(state);
}

/** Remove everything this decorator inserted and restore the native select. */
function dshmlClearDecorations(state: DecorState): void {
  if (state.combo !== null) {
    try {
      dshmlRestoreSelect(state.combo.select);
    } catch {
      // The select may already be gone with the dialog.
    }
    state.combo.wrapper.remove();
    state.combo = null;
  }
  for (const node of document.querySelectorAll<HTMLElement>('[data-dshml-owner="1"]')) {
    dshmlDetachPlayableMark(node);
    node.remove();
  }
  for (const row of document.querySelectorAll<HTMLElement>('[data-dshml-model-row]')) {
    delete row.dataset.dshmlModelRow;
  }
}

/** Currently mounted decorator state (diagnostics / manual re-run). */
let dshmlActiveDecorState: DecorState | null = null;

/** Re-run the decorator now (diagnostics only). */
export function dshmlDecorateNow(): void {
  if (dshmlActiveDecorState !== null) dshmlDecorate(dshmlActiveDecorState);
}

/** Request a debounced decorator re-run (diagnostics only). */
export function dshmlRequestDecorate(): void {
  if (dshmlActiveDecorState !== null) dshmlScheduleDecorate(dshmlActiveDecorState);
}

/**
 * Mount the settings-page decorator.
 * @param ctx - the plugin context providing the shared model directory on DSH 0.4.
 * @returns disposer.
 */
export function dshmlMountSettingsDecorator(ctx: DshContext): () => void {
  if (typeof document === 'undefined') return function noop() {};
  const state: DecorState = {
    disposed: false,
    timer: null,
    combo: null,
    directory: null,
    auxiliaryMarks: new Set(),
    identityObserver: new MutationObserver((records) => {
      const changed = records.some(({ target }) => {
        const span = target instanceof Element ? target : target.parentElement;
        return (
          span === state.combo?.select ||
          span?.matches('button[class$="_preferenceTrigger"]') === true ||
          span?.closest(DSHML_PORTAL_MENU) != null ||
          span?.parentElement?.matches(DSHML_MODEL_SUMMARY) === true ||
          !!span?.matches(DSHML_ROW_NAME + ', ' + DSHML_EDITOR_TITLE + ', span[class$="_editorRoute"]')
        );
      });
      if (changed) dshmlDecorate(state);
    }),
  };
  dshmlActiveDecorState = state;
  const schedule = (): void => dshmlScheduleDecorate(state);
  const observer = new MutationObserver((records) => {
    // Our own passes write into the nodes they inserted; re-scheduling on those
    // records would loop forever. Only page (React-owned) mutations matter.
    let relevant = false;
    let repaint = false;
    for (const record of records) {
      if (dshmlIsSelfMutation(record)) continue;
      relevant = true;
      if (dshmlRendersSettingsRoot(record)) {
        repaint = true;
        break;
      }
    }
    if (!relevant) return;
    // A page change inside the open dialog is reflected before the browser
    // paints: this callback is a microtask, so the seats and marks it inserts are
    // already in the layout of the frame that first shows the changed markup.
    // Everything outside the dialog keeps the debounce (a closed dialog has
    // nothing to decorate, and unrelated page churn should not pay for a pass).
    if (repaint) dshmlDecorate(state);
    else schedule();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const onInput = (): void => schedule();
  const onChange = (): void => schedule();
  const onPointerDown = (event: PointerEvent): void => {
    if (state.combo !== null && state.combo.open) {
      const target = event.target;
      if (!(target instanceof Node) || !state.combo.wrapper.contains(target)) {
        state.combo.open = false;
        state.combo.menu.hidden = true;
        state.combo.button.setAttribute('aria-expanded', 'false');
      }
    }
  };
  document.addEventListener('input', onInput, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  const offIcons = dshmlSubscribeIconState(() => dshmlPaintSettingsNow(state));
  const offCatalog = dshmlSubscribeCatalog(() => dshmlPaintSettingsNow(state));
  ctx.inject?.(['modelDirectories'], (scope) => {
    const directory = scope.get?.('modelDirectories') as ModelDirectories | undefined;
    // The 0.3 service only has per-session directories.
    if (!directory?.catalogState || !directory.pickerGroups) return;
    state.directory = directory;
    const repaint = () => dshmlPaintSettingsNow(state);
    const unsubscribe = directory.catalogState.subscribe(repaint);
    repaint();
    return () => {
      unsubscribe();
      state.directory = null;
      repaint();
    };
  });
  // The dialog may already be open when the plugin (re)mounts — a hot reload while
  // Settings is visible, or the verification fixture. Paint it in the same task
  // rather than through a timer: the first frame must not show the bare page.
  dshmlPaintSettingsNow(state);
  return function dispose() {
    state.disposed = true;
    if (dshmlActiveDecorState === state) dshmlActiveDecorState = null;
    if (state.timer !== null) clearTimeout(state.timer);
    observer.disconnect();
    state.identityObserver.disconnect();
    document.removeEventListener('input', onInput, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('pointerdown', onPointerDown, true);
    offIcons();
    offCatalog();
    for (const icon of state.auxiliaryMarks) dshmlDetachPlayableMark(icon);
    state.auxiliaryMarks.clear();
    dshmlClearDecorations(state);
  };
}
