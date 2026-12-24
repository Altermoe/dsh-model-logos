/** AuxiliaryModels shares a picker between Settings and Plugins. */
import type { ModelDirectories, PickerGroup } from '../types';

export const PLUGIN_MODELS =
  ':is([data-slot="plugins.item"], [data-slot="plugins.bundle.settings"]) > ' +
  '[data-plugin="@deepseek-ai/dsh-client-ui-settings-models"] > section[data-plugin-models]';
export const PORTAL_MENU = 'body > [role="menu"][data-match-anchor-width]';

const ROW = 'div[class$="_auxiliaryRow"]';
const TRIGGER = 'button[class$="_preferenceTrigger"]';

/** A per-session directory or a partially exposed service cannot drive this picker. */
export function isPickerDirectory(value: unknown): value is ModelDirectories {
  const directory = value as Partial<ModelDirectories> | null | undefined;
  return (
    typeof directory?.catalogState?.getSnapshot === 'function' &&
    typeof directory.catalogState.subscribe === 'function' &&
    typeof directory.pickerGroups === 'function'
  );
}

export function isAuxiliaryIdentity(element: Element): boolean {
  return (
    element.matches(TRIGGER) || element.parentElement?.matches(ROW) === true || element.closest(PORTAL_MENU) !== null
  );
}

// Both controls are PreferenceMenus and effort IDs are opaque. Only the model
// button repeats the row caption verbatim in its accessible name.
function modelTrigger(row: Element): HTMLButtonElement | null {
  const captions = new Set(
    Array.from(row.querySelectorAll(':scope > span:not(:has(button))'), (span) => span.textContent),
  );
  let match: HTMLButtonElement | null = null;
  for (const button of row.querySelectorAll<HTMLButtonElement>(':scope > span > ' + TRIGGER)) {
    const label = button.getAttribute('aria-label');
    if (!label || !captions.has(label)) continue;
    if (match) return null;
    match = button;
  }
  return match;
}

interface Choice {
  provider: PickerGroup;
  model: PickerGroup['models'][number];
}

/** Read AuxiliaryModels.keyOf without serializing the whole catalog on every pass. */
function selectedChoice(value: string, groups: readonly PickerGroup[]): Choice | null {
  if (!value.startsWith('[')) return null;
  let pair: unknown;
  try {
    pair = JSON.parse(value);
  } catch {
    return null;
  }
  if (!Array.isArray(pair) || pair.length !== 2) return null;
  const provider = groups.find((group) => group.id === pair[0]);
  const model = provider?.models.find((entry) => entry.id === pair[1]);
  return provider && model ? { provider, model } : null;
}

export interface AuxiliaryTarget extends Choice {
  button: HTMLButtonElement;
}

/**
 * Only the trigger carries the route pair. Portaled MenuRows expose localized
 * text, so use the host's picker groups and decline ambiguous labels. Rows
 * before the first group are policies or an unavailable saved selection.
 */
function collectMenu(menu: HTMLElement, groups: readonly PickerGroup[], targets: AuxiliaryTarget[]): void {
  const labels = new Map<string, Choice | null>();
  for (const provider of groups) {
    for (const model of provider.models) {
      const label = model.name + ' · ' + provider.name;
      labels.set(label, labels.has(label) ? null : { provider, model });
    }
  }
  let group: string | null = null;
  for (const row of menu.querySelectorAll(':scope > [class$="_viewport"] > *')) {
    if (row.matches('[class$="_label"]')) {
      group = row.textContent;
      continue;
    }
    const item = row.querySelector<HTMLButtonElement>(':scope > button[role="menuitem"]:enabled');
    if (!item || group === null || item.getAttribute('aria-disabled') === 'true') continue;
    const label = item.querySelector(':scope > span[class$="_itemLabel"]')?.textContent;
    const choice = label ? labels.get(label) : null;
    if (choice && choice.provider.name === group) targets.push({ button: item, ...choice });
  }
}

/** Attach observations only to the current selectors and their open portals. */
export function readAuxiliary(
  root: Element | null,
  directory: ModelDirectories | null,
  observer?: MutationObserver,
): AuxiliaryTarget[] {
  if (!directory) return [];
  const sections = [...document.querySelectorAll(PLUGIN_MODELS)];
  const shared = root?.querySelector(':scope > section[class$="_auxiliary"]');
  if (shared) sections.push(shared);
  if (!sections.length) return [];
  const catalog = directory.catalogState.getSnapshot().value;
  if (!catalog) return [];

  const targets: AuxiliaryTarget[] = [];
  const groups = directory.pickerGroups(catalog.groups);
  const anchors = new Set<string>();
  for (const section of sections) {
    for (const row of section.querySelectorAll(':scope > ' + ROW)) {
      // A locale change can update the caption and both button labels in place.
      observer?.observe(row, {
        subtree: true,
        characterData: true,
        attributeFilter: ['value', 'aria-expanded', 'aria-label'],
      });
      const trigger = modelTrigger(row);
      if (!trigger) continue;
      const current = selectedChoice(trigger.value, groups);
      if (current) targets.push({ button: trigger, ...current });
      const anchor = trigger.parentElement?.style.getPropertyValue('anchor-name');
      if (anchor && trigger.getAttribute('aria-expanded') === 'true') anchors.add(anchor);
    }
  }
  if (anchors.size) {
    for (const menu of document.querySelectorAll<HTMLElement>(PORTAL_MENU)) {
      if (!anchors.has(menu.style.getPropertyValue('position-anchor'))) continue;
      observer?.observe(menu, { subtree: true, characterData: true, attributeFilter: ['disabled', 'aria-disabled'] });
      collectMenu(menu, groups, targets);
    }
  }
  return targets;
}
