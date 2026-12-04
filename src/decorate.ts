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
 *   - this plugin's own Settings navigation row: the shell renders the gear
 *     fallback for section ids it does not know, so the row is marked here and
 *     `src/nav-icon.ts` paints the plugin glyph through the stylesheet.
 *
 * Every inserted node carries `data-dshml-owner`, so disposal removes only our
 * nodes and restores the native select.
 */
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
import { dshmlClearNavIcon, dshmlDecorateNavIcon } from './nav-icon';
import type { CatalogProvider, DshContext, ModelMark } from './types';

/** Placeholder mark for a model row that has no icon yet (clickable picker seat). */
const DSHML_PLACEHOLDER_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.25" y="1.25" width="21.5" height="21.5" rx="6" fill="none" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="3 2.4"/><path d="M12 8.2v7.6M8.2 12h7.6" fill="none" stroke="currentColor" stroke-opacity="0.75" stroke-width="1.6" stroke-linecap="round"/></svg>';

/** Chevron for the custom provider combobox. */
const DSHML_CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The settings dialog root. */
const DSHML_SETTINGS_ROOT = '[data-shortcut-modal="settings"]';

/**
 * The plugin's own Settings page (`settings.section`).
 *
 * That page draws the mark of every row itself, so this decorator must leave it
 * alone. Its rows are leaf-span name headers with no action buttons beside them —
 * exactly the shape the editor-title rule accepts — and the seat the pass would
 * insert lands in the name's column flex, i.e. a second icon stacked above the
 * name instead of one beside it.
 */
const DSHML_SECTION_ROOT = '[data-dshml-section="1"]';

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
 * Whether a page mutation renders (part of) the settings dialog.
 *
 * True when the record happened inside the dialog, or when it inserted the dialog
 * (or a wrapper around it). Such records are decorated synchronously, because a
 * MutationObserver callback runs in the microtask checkpoint after the task that
 * made the change — before style, layout and paint. A seat inserted there is
 * already present on the dialog's first painted frame, so rows do not shift when
 * the decoration lands a frame or two later.
 * @param record - a mutation record from the body observer.
 */
function dshmlRendersSettingsRoot(record: MutationRecord): boolean {
  const target = record.target;
  const element = target instanceof Element ? target : target.parentElement;
  if (element !== null && element.closest(DSHML_SETTINGS_ROOT) !== null) return true;
  for (const node of record.addedNodes) {
    if (!(node instanceof Element)) continue;
    if (node.matches(DSHML_SETTINGS_ROOT)) return true;
    if (node.querySelector(DSHML_SETTINGS_ROOT) !== null) return true;
  }
  return false;
}

/** Localized aria-label prefixes the shipped Models page writes on its rows. */
const DSHML_ACTION_LABEL = /^(?:Edit|Delete|编辑|删除)\s/i;
const DSHML_MODEL_ID_LABEL = /^(?:Model ID|模型\s*ID|模型ID)\s+\d+$/i;
const DSHML_MODEL_NAME_LABEL = /^(?:Display name|显示名称)\s+\d+$/i;

// Since 0.2.3-alpha.3, folded model rows show text instead of inputs. The
// host's CSS modules keep the local class name after a build-specific hash.
const DSHML_MODEL_SUMMARY = '[data-row-key] > div > div[class$="_modelSummary"]';
const DSHML_MODEL_SUMMARY_ID = ':scope > span[class$="_modelSummaryId"]:not([data-unnamed])';
const DSHML_MODEL_SUMMARY_NAME = ':scope > span[class$="_modelSummaryName"]';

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

/** Provider owning one element (route id plus its catalog entry, when known). */
interface OwnerProvider {
  providerId: string;
  entry: CatalogProvider | null;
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
  lastRoot: Element | null;
  summaryObserver: MutationObserver;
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

/** Current provider route ids, for re-resolving a row identity on click. */
function dshmlCatalogProviderIdsNow(): ReadonlySet<string> {
  return new Set(dshmlCatalogProvidersNow().map((entry) => entry.providerId));
}

/** Localized display names the shipped Models page substitutes for some routes. */
const DSHML_DISPLAY_ALIASES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  // The Models page renders the account row with its own localized label
  // (`t("deepSeekAccount")`), not the directory's English display name.
  'deepseek-account': ['DeepSeek Account', 'DeepSeek 账号'],
});

/** Read the display name of a provider row / editor title element. */
function dshmlTextOf(element: Element | null): string {
  return element !== null ? String(element.textContent ?? '').trim() : '';
}

/** Find the provider identity whose display name an element shows. */
function dshmlProviderForText(providers: readonly CatalogProvider[], text: string): CatalogProvider | null {
  for (const entry of providers) {
    if (entry.displayName === text) return entry;
  }
  if (text === '') return null;
  for (const entry of providers) {
    const aliases = DSHML_DISPLAY_ALIASES[entry.providerId];
    if (aliases !== undefined && aliases.includes(text)) return entry;
  }
  return null;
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
  const entry = dshmlProviderForSeat(target, seat);
  if (entry === null) return;
  dshmlOpenIconPicker({
    scope: 'provider',
    providerId: entry.providerId,
    displayName: entry.displayName,
    fallback: dshmlIsOfficial(entry),
    anchor: seat,
  });
}

/**
 * Resolve the provider identity of the seat before one name element.
 *
 * The seat's own `data-dshml-seat-provider` is authoritative once the directory
 * resolved the owner; otherwise the name text is mapped through the directory (this
 * is how the localized `deepseek-account` alias resolves). Never guesses from an id
 * the seat does not carry.
 * @param target - the provider name / editor title element.
 * @param seat - the seat button preceding it.
 */
function dshmlProviderForSeat(target: Element, seat: HTMLButtonElement): CatalogProvider | null {
  const providers = dshmlCatalogProvidersNow();
  const resolvedId = seat.dataset.dshmlSeatProvider ?? null;
  if (resolvedId !== null && resolvedId !== '') {
    return providers.find((entry) => entry.providerId === resolvedId) ?? null;
  }
  // An inert seat never reaches here (a disabled button dispatches no click); the
  // text lookup is the safety net for a seat whose id was dropped by page state.
  return dshmlProviderForText(providers, dshmlTextOf(target));
}

/** Drop a seat this module inserted before `target` (it is no longer a name seat). */
function dshmlRemoveSeatBefore(target: Element): void {
  const seat = dshmlSeatBefore(target);
  if (seat !== null) seat.remove();
}

/** Whether a text element is a provider row name (has row action buttons beside it). */
function dshmlIsRowName(element: Element): boolean {
  const identity = element.parentElement;
  const head = identity === null ? null : identity.parentElement;
  if (head === null) return false;
  const buttons = head.querySelectorAll<HTMLButtonElement>('button[aria-label]');
  for (const button of buttons) {
    if (DSHML_ACTION_LABEL.test(button.getAttribute('aria-label') ?? '')) return true;
  }
  return false;
}

/** Whether a text element is an editor title (inside a header block, no action buttons). */
function dshmlIsEditorTitle(element: Element): boolean {
  const header = element.parentElement;
  if (header === null) return false;
  // Only the page's own buttons count: the seat inserted before the title is a
  // button carrying an aria-label too, and counting it would make the header look
  // like a saved row's (with actions) on every pass after the first.
  for (const button of header.querySelectorAll<HTMLButtonElement>('button[aria-label]')) {
    if (button.closest('[data-dshml-owner="1"]') === null) return false;
  }
  // Count the page's own children only: the 22px mark seat inserted before the
  // title must not make the header look like a different kind of block on the
  // next pass (that would stop the seat from being refreshed).
  let pageChildren = 0;
  for (const child of header.children) {
    if (child.getAttribute('data-dshml-owner') !== '1') pageChildren += 1;
  }
  return pageChildren <= 2 && element.tagName === 'SPAN';
}

/** Locate a provider <select> anywhere inside `node` (used while climbing a model row). */
function dshmlFindProviderSelectIn(node: Element | null, providerIds: ReadonlySet<string>): HTMLSelectElement | null {
  if (node === null) return null;
  for (const select of node.querySelectorAll<HTMLSelectElement>('select')) {
    const options = [...select.options];
    if (options.length > 0 && options.every((option) => providerIds.has(option.value))) return select;
  }
  return null;
}

/** Locate the hand-declared provider id input ("Provider ID" / "提供方 ID"). */
function dshmlFindProviderIdInput(node: Element | null): HTMLInputElement | null {
  if (node === null) return null;
  for (const input of node.querySelectorAll<HTMLInputElement>('input[aria-label]')) {
    const label = input.getAttribute('aria-label') ?? '';
    if (/^(?:Provider ID|提供方\s*ID|提供方ID)$/i.test(label.trim())) return input;
  }
  return null;
}

/** Locate the provider identity that owns one element (model row / editor card). */
function dshmlOwnerProvider(
  element: Element,
  providers: readonly CatalogProvider[],
  providerIds: ReadonlySet<string>,
): OwnerProvider | null {
  let node: Element | null = element;
  for (let depth = 0; node !== null && depth < 12; depth += 1) {
    const select = dshmlFindProviderSelectIn(node, providerIds);
    if (select !== null && providerIds.has(select.value)) {
      return { providerId: select.value, entry: providers.find((entry) => entry.providerId === select.value) ?? null };
    }
    // Hand-declared (custom API) cards name the route in a free-text field.
    const idInput = dshmlFindProviderIdInput(node);
    if (idInput !== null && idInput.value.trim() !== '') {
      const providerId = idInput.value.trim();
      return { providerId, entry: providers.find((entry) => entry.providerId === providerId) ?? null };
    }
    if (node.tagName === 'LI') {
      for (const span of node.querySelectorAll<HTMLSpanElement>('span')) {
        if (span.childElementCount !== 0 || span.parentElement?.matches(DSHML_MODEL_SUMMARY)) continue;
        const text = dshmlTextOf(span);
        if (text === '') continue;
        const entry = dshmlProviderForText(providers, text);
        if (entry !== null) return { providerId: entry.providerId, entry };
      }
      break;
    }
    node = node.parentElement;
  }
  return null;
}

/** The `Display name` / `显示名称` input inside one model-row scope, when present. */
function dshmlModelNameInput(scope: ParentNode): HTMLInputElement | null {
  for (const input of scope.querySelectorAll<HTMLInputElement>('input[aria-label]')) {
    if (DSHML_MODEL_NAME_LABEL.test(input.getAttribute('aria-label') ?? '')) return input;
  }
  return null;
}

function dshmlIsModelIdInput(input: HTMLInputElement): boolean {
  return DSHML_MODEL_ID_LABEL.test(input.getAttribute('aria-label') ?? '');
}

/** Read the display name of a model with editable fields. */
function dshmlModelInputName(row: HTMLElement): string {
  // The 0.2.2-alpha.3+ Models page wraps every field in its own column-flex
  // `.modelField` label, so the decorated row (the model-ID field) no longer
  // contains the display-name input. Fall back to the enclosing per-model
  // container, but only when it holds exactly this one model-ID field: a broader
  // ancestor could reach another row's name.
  let nameInput = dshmlModelNameInput(row);
  if (nameInput === null && row.parentElement !== null) {
    const scope = row.parentElement;
    const idInputs = [...scope.querySelectorAll<HTMLInputElement>('input[aria-label]')].filter(dshmlIsModelIdInput);
    if (idInputs.length === 1) nameInput = dshmlModelNameInput(scope);
  }
  return nameInput?.value.trim() ?? '';
}

/** Build model identity data for one folded summary or editable row. */
function dshmlModelIdentity(
  row: HTMLElement,
  providers: readonly CatalogProvider[],
  providerIds: ReadonlySet<string>,
): ModelRowIdentity | null {
  const idInput = [...row.querySelectorAll<HTMLInputElement>('input[aria-label]')].find(dshmlIsModelIdInput);
  const modelId = idInput?.value.trim() ?? dshmlTextOf(row.querySelector(DSHML_MODEL_SUMMARY_ID));
  if (modelId === '') return null;
  const owner = dshmlOwnerProvider(row, providers, providerIds);
  if (owner === null) return null;
  const modelName =
    idInput === undefined ? dshmlTextOf(row.querySelector(DSHML_MODEL_SUMMARY_NAME)) : dshmlModelInputName(row);
  return {
    provider: { id: owner.providerId, name: owner.entry?.displayName ?? owner.providerId },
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
function dshmlDecorateModelRows(
  root: Element,
  providers: readonly CatalogProvider[],
  providerIds: ReadonlySet<string>,
): void {
  const rows = new Set(root.querySelectorAll<HTMLElement>(DSHML_MODEL_SUMMARY));
  for (const input of root.querySelectorAll<HTMLInputElement>('input[aria-label]')) {
    if (!dshmlIsModelIdInput(input)) continue;
    if (input.parentElement !== null) rows.add(input.parentElement);
  }
  for (const row of rows) {
    if (row.dataset.dshmlModelRow !== '1') {
      row.dataset.dshmlModelRow = '1';
    }
    const identity = dshmlModelIdentity(row, providers, providerIds);
    let button = row.querySelector<HTMLButtonElement>(':scope > [data-dshml-kind="model"]');
    if (button === null) {
      button = dshmlModelButton(null, function onOpenPicker(anchor) {
        // Resolve on click: the catalogue may have arrived after this seat was
        // inserted, and the row's text or inputs may have changed since the last pass.
        const current = dshmlModelIdentity(row, dshmlCatalogProvidersNow(), dshmlCatalogProviderIdsNow());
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
 * Runs on every decoration pass: the seat is created before the catalog can name
 * the provider (a saved row is recognisable from its Edit/Delete actions), filled
 * when the directory resolves an official channel, and left as empty reserved
 * width for hand-declared providers — so a name never moves when a mark appears.
 * @param root - the settings dialog root.
 * @param providers - current provider directory.
 */
function dshmlDecorateProviderNames(root: Element, providers: readonly CatalogProvider[]): void {
  const loading = dshmlCatalogState().status === 'loading';
  // Dedupe by parent element: a row's name span and an editor title span can
  // carry the same text (catalog display names equal route ids in practice), and
  // they live under different parents — text-keyed dedupe would skip the second.
  const seenParents = new WeakSet<HTMLElement>();
  for (const span of root.querySelectorAll<HTMLSpanElement>('span')) {
    if (span.childElementCount !== 0) continue;
    if (span.parentElement?.matches(DSHML_MODEL_SUMMARY)) continue;
    // Never decorate our own inserted UI (the combobox menu reuses plain spans).
    if (span.closest('[data-dshml-owner="1"]') !== null) continue;
    // The Model icons page owns its marks: an extra seat here would duplicate the
    // row's icon above its name. A hot reload can leave a seat from the previous
    // build inside that page, so drop one if it is there.
    if (span.closest(DSHML_SECTION_ROOT) !== null) {
      dshmlRemoveSeatBefore(span);
      continue;
    }
    const text = dshmlTextOf(span);
    if (text === '') continue;
    const isRowName = dshmlIsRowName(span);
    const isEditorTitle = dshmlIsEditorTitle(span);
    if (!isRowName && !isEditorTitle) continue;
    const parent = span.parentElement;
    if (parent === null || seenParents.has(parent)) continue;
    const entry = dshmlProviderForText(providers, text);
    if (entry !== null) {
      // Official channels fill the seat; declared providers keep it empty.
      seenParents.add(parent);
      dshmlDecorateVendorSeat(span, entry);
      continue;
    }
    if (loading === true && isRowName) {
      // Directory not resolved yet: reserve the seat now so the saved provider
      // row's name cannot jump when its mark arrives. Editor titles are not
      // guessed structurally — before the directory names the provider, a
      // two-child header block is indistinguishable from a field label.
      seenParents.add(parent);
      dshmlDecorateVendorSeat(span, null);
      continue;
    }
    // A stale seat can only be left by a name element that changed role.
    dshmlRemoveSeatBefore(span);
  }
}

/** Build the custom provider combobox for one native <select>. */
function dshmlBuildCombo(
  select: HTMLSelectElement,
  providers: readonly CatalogProvider[],
  onSelect: (value: string) => void,
): ProviderCombo {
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
    const options = [...select.options];
    const selected = options.find((option) => option.selected) ?? options[0];
    const value = selected !== undefined ? selected.value : '';
    const entry = providers.find((candidate) => candidate.providerId === value) ?? null;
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
    if (combo.open) return;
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

/** Find the provider <select> in the add card, if any. */
function dshmlFindProviderSelect(root: Element, providerIds: ReadonlySet<string>): HTMLSelectElement | null {
  const selects = [...root.querySelectorAll<HTMLSelectElement>('select')];
  for (const select of selects) {
    const options = [...select.options];
    if (options.length === 0) continue;
    if (options.every((option) => providerIds.has(option.value))) return select;
  }
  return null;
}

/** Decorate (or refresh) the provider select of the add card. */
function dshmlDecorateProviderSelect(
  root: Element,
  state: DecorState,
  providers: readonly CatalogProvider[],
  providerIds: ReadonlySet<string>,
): void {
  const select = dshmlFindProviderSelect(root, providerIds);
  const existing = root.querySelector<HTMLElement>('[data-dshml-owner="1"][data-dshml-combo="1"]');
  if (select === null) {
    if (existing !== null) existing.remove();
    state.combo = null;
    return;
  }
  if (state.combo !== null && state.combo.select === select && select.isConnected) {
    state.combo.sync();
    return;
  }
  if (state.combo !== null) {
    state.combo.wrapper.remove();
    dshmlRestoreSelect(state.combo.select);
    state.combo = null;
  }
  dshmlHideSelect(select);
  const combo = dshmlBuildCombo(select, providers, () => dshmlScheduleDecorate(state));
  combo.wrapper.dataset.dshmlCombo = '1';
  select.insertAdjacentElement('afterend', combo.wrapper);
  state.combo = combo;
  // Keep several combos impossible: any older wrapper is removed.
  for (const stale of root.querySelectorAll<HTMLElement>('[data-dshml-owner="1"][data-dshml-combo="1"]')) {
    if (stale !== combo.wrapper) stale.remove();
  }
}

/** One decoration pass. */
function dshmlDecorate(state: DecorState): void {
  if (state.disposed) return;
  const root = document.querySelector(DSHML_SETTINGS_ROOT);
  if (state.lastRoot !== root) {
    state.lastRoot = root;
    state.summaryObserver.disconnect();
    // React can reuse a summary span and update its text in place. Watch only
    // Settings for those updates so transcript changes do not trigger this pass.
    if (root !== null) {
      state.summaryObserver.observe(root, { subtree: true, characterData: true, attributeFilter: ['data-unnamed'] });
    }
  }
  const catalog = dshmlCatalogState();
  const providers: readonly CatalogProvider[] = Array.isArray(catalog.providers) ? catalog.providers : [];
  const providerIds = new Set(providers.map((entry) => entry.providerId));
  if (root === null) {
    if (state.combo !== null) {
      dshmlRestoreSelect(state.combo.select);
      state.combo.wrapper.remove();
      state.combo = null;
    }
    return;
  }
  dshmlDecorateProviderNames(root, providers);
  dshmlDecorateModelRows(root, providers, providerIds);
  dshmlDecorateProviderSelect(root, state, providers, providerIds);
  dshmlDecorateNavIcon(root);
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
  if (document.querySelector(DSHML_SETTINGS_ROOT) === null) return;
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
  dshmlClearNavIcon();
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
 * @param _ctx - the plugin context (unused beyond logging).
 * @returns disposer.
 */
export function dshmlMountSettingsDecorator(_ctx: DshContext): () => void {
  if (typeof document === 'undefined') return function noop() {};
  const state: DecorState = {
    disposed: false,
    timer: null,
    combo: null,
    lastRoot: null,
    summaryObserver: new MutationObserver((records) => {
      const changed = records.some(({ target }) => {
        const span = target instanceof Element ? target : target.parentElement;
        return span?.parentElement?.matches(DSHML_MODEL_SUMMARY) === true;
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
      if (dshmlRendersSettingsRoot(record)) repaint = true;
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
  // The dialog may already be open when the plugin (re)mounts — a hot reload while
  // Settings is visible, or the verification fixture. Paint it in the same task
  // rather than through a timer: the first frame must not show the bare page.
  dshmlPaintSettingsNow(state);
  return function dispose() {
    state.disposed = true;
    if (dshmlActiveDecorState === state) dshmlActiveDecorState = null;
    if (state.timer !== null) clearTimeout(state.timer);
    observer.disconnect();
    state.summaryObserver.disconnect();
    document.removeEventListener('input', onInput, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('pointerdown', onPointerDown, true);
    offIcons();
    offCatalog();
    dshmlClearDecorations(state);
  };
}
