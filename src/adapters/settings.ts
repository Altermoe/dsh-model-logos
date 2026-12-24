/** The Models section shared by the supported DSH hosts. */
import type { CatalogProvider } from '../types';

export const SETTINGS_DIALOG = '[data-shortcut-modal="settings"]';
const FOOTER = SETTINGS_DIALOG + ' div[class$="_section"] > [data-slot="settings.models.footer"]';
const CONTRIBUTION = '[data-slot^="settings.models."]';

// DSH CSS modules compile to [hash]_[local]. Limit each local name to the
// relationship in ModelsSection, ProviderEditor and ModelRow that owns it.
const ROW_NAME = '[class$="_rowHead"] > [class$="_rowIdentity"] > span[class$="_rowName"]';
const EDITOR_TITLE =
  ':is([class$="_editor"], [class$="_addBlock"]) > [class$="_editorHeader"] > span[class$="_editorTitle"]';
const CATALOG_PANEL = '[id$="-catalog-panel"]';
const CUSTOM_PANEL = '[id$="-custom-panel"]';
const PROVIDER_NAMES = `li > ${ROW_NAME}, li > ${EDITOR_TITLE}, ${CATALOG_PANEL} > ${EDITOR_TITLE}`;
const ADD_CARD = ':scope > div[class$="_addBlock"] > div[class$="_addCard"]';
const PROVIDER_SELECT = ':scope > div[class$="_field"] > select';
const MODEL_GRID = 'div[class$="_modelEntry"] > div[class$="_modelRow"]';
const MODEL_SUMMARY = '[data-row-key] > div[class$="_modelRow"] > div[class$="_modelSummary"]';
// The expanded grid starts with the ID label. Its generated class contains a
// trailing space; only the name label has a second, nonempty class token.
const MODEL_ID = ':scope > label:first-of-type > input';
const MODEL_NAME = ':scope > label[class$="_modelName"] > input';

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

/** The same grid can switch between a folded summary and editable fields. */
export interface ModelRow {
  grid: HTMLElement;
  seat: HTMLElement;
}

export interface SettingsTargets {
  root: HTMLElement;
  providerNames: Element[];
  modelRows: ModelRow[];
  providerSelect: HTMLSelectElement | null;
}

export function readSettings(observer?: MutationObserver): SettingsTargets | null {
  // The outlet exists even when no plugin contributes to it.
  const root = document.querySelector(FOOTER)?.parentElement;
  if (!root) return null;
  observer?.observe(root, { subtree: true, characterData: true, attributeFilter: ['data-unnamed', 'disabled'] });
  const providerNames = Array.from(root.querySelectorAll(PROVIDER_NAMES)).filter((name) => !name.closest(CONTRIBUTION));

  const modelRows: ModelRow[] = [];
  for (const grid of root.querySelectorAll<HTMLElement>(MODEL_GRID)) {
    if (grid.closest(CONTRIBUTION)) continue;
    const seat =
      grid.querySelector<HTMLElement>(MODEL_SUMMARY) ?? grid.querySelector<HTMLInputElement>(MODEL_ID)?.parentElement;
    if (seat) modelRows.push({ grid, seat });
  }

  // Visited add panels can stay mounted together. Only the catalog owns the select.
  const panel = root.querySelector(ADD_CARD + ' > ' + CATALOG_PANEL);
  const providerSelect = panel?.querySelector<HTMLSelectElement>(PROVIDER_SELECT) ?? null;
  return { root, providerNames, modelRows, providerSelect };
}

export function isSettingsIdentity(element: Element): boolean {
  return (
    element.parentElement?.matches(MODEL_SUMMARY) === true ||
    element.matches(ROW_NAME + ', ' + EDITOR_TITLE + ', span[class$="_editorRoute"]')
  );
}

/** Read the display name of a provider row / editor title element. */
function dshmlTextOf(element: Element | null): string {
  return element !== null ? String(element.textContent ?? '').trim() : '';
}

/** An open editor can disambiguate providers that share a display name by their route. */
export function dshmlProviderForName(target: Element, providers: readonly CatalogProvider[]): CatalogProvider | null {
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

/** Resolve the model only inside its saved card or the add panel that owns it. */
export function dshmlModelIdentity(grid: HTMLElement, providers: readonly CatalogProvider[]): ModelRowIdentity | null {
  const idField = grid.querySelector<HTMLInputElement>(MODEL_ID);
  const summary = grid.querySelector(MODEL_SUMMARY);
  const modelId =
    idField?.value.trim() ??
    dshmlTextOf(summary?.querySelector(':scope > span[class$="_modelSummaryId"]:not([data-unnamed])') ?? null);
  if (modelId === '') return null;
  const card = grid.closest('li, ' + CATALOG_PANEL + ', ' + CUSTOM_PANEL);
  if (card === null) return null;
  let providerId: string;
  if (card.matches(CATALOG_PANEL)) {
    providerId = card.querySelector<HTMLSelectElement>(PROVIDER_SELECT)?.value ?? '';
  } else if (card.matches(CUSTOM_PANEL)) {
    // CustomProviderCard gives the route input this locale-independent example.
    providerId =
      card
        .querySelector<HTMLInputElement>(
          ':scope > [class$="_editor"] [class$="_field"] > input[placeholder="acme-gateway"]',
        )
        ?.value.trim() ?? '';
  } else {
    const name = card.querySelector(':scope > ' + ROW_NAME) ?? card.querySelector(':scope > ' + EDITOR_TITLE);
    providerId = name === null ? '' : (dshmlProviderForName(name, providers)?.providerId ?? '');
  }
  if (providerId === '') return null;
  const entry = providers.find((candidate) => candidate.providerId === providerId);
  const modelName =
    grid.querySelector<HTMLInputElement>(MODEL_NAME)?.value.trim() ??
    dshmlTextOf(summary?.querySelector(':scope > span[class$="_modelSummaryName"]') ?? null);
  return {
    provider: { id: providerId, name: entry?.displayName ?? providerId },
    model: { id: modelId, name: modelName || modelId },
  };
}
