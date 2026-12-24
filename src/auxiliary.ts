/** DSH 0.4 shares AuxiliaryModels between Settings and the Plugins detail pages. */
import { dshmlModelMark } from './overrides';
import { dshmlAttachPlayableMark, dshmlDetachPlayableMark } from './playable-mark';
import type { ModelDirectories, PickerGroup } from './types';

export const DSHML_PLUGIN_MODELS =
  ':is([data-slot="plugins.item"], [data-slot="plugins.bundle.settings"]) > ' +
  '[data-plugin="@deepseek-ai/dsh-client-ui-settings-models"] > section[data-plugin-models]';
export const DSHML_PORTAL_MENU = 'body > [role="menu"][data-match-anchor-width]';

// The row's first child is its caption. The second Menu is the reasoning
// level, which must stay untouched even if a level happens to look like a route.
const MODEL_TRIGGER = ':scope > div[class$="_auxiliaryRow"] > span:nth-child(2) > button[class$="_preferenceTrigger"]';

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

/** Keep the host button, its accessible label and the selection check intact. */
function paint(button: HTMLButtonElement, choice: Choice, active: Set<HTMLElement>): void {
  const mark = dshmlModelMark(choice.provider, choice.model);
  if (mark.svg === null) return;
  let icon = button.querySelector<HTMLElement>(':scope > .dshml-aux-mark');
  if (icon === null) {
    icon = document.createElement('span');
    icon.className = 'dshml-aux-mark';
    icon.dataset.dshmlOwner = '1';
    icon.setAttribute('aria-hidden', 'true');
    button.prepend(icon);
  }
  dshmlAttachPlayableMark(icon, mark, 'settings');
  active.add(icon);
}

/**
 * Only the trigger carries the route pair. Portaled MenuRows expose localized
 * text, so use the host's picker groups and decline ambiguous labels. Rows
 * before the first group are policies or an unavailable saved selection.
 */
function paintMenu(menu: HTMLElement, groups: readonly PickerGroup[], active: Set<HTMLElement>): void {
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
    if (choice && choice.provider.name === group) paint(item, choice, active);
  }
}

/** Track in-place React changes as well as the initial mount of each selector. */
export function dshmlDecorateAuxiliary(
  root: Element | null,
  directory: ModelDirectories | null,
  observer: MutationObserver,
  previous: Set<HTMLElement>,
): Set<HTMLElement> {
  const active = new Set<HTMLElement>();
  const sections = [...document.querySelectorAll(DSHML_PLUGIN_MODELS)];
  const shared = root?.querySelector(':scope > section[class$="_auxiliary"]');
  if (shared) sections.push(shared);

  const catalog = sections.length ? directory?.catalogState.getSnapshot().value : null;
  if (directory && catalog) {
    const groups = directory.pickerGroups(catalog.groups);
    const anchors = new Set<string>();
    for (const section of sections) {
      for (const trigger of section.querySelectorAll<HTMLButtonElement>(MODEL_TRIGGER)) {
        observer.observe(trigger, { attributeFilter: ['value', 'aria-expanded'] });
        const current = selectedChoice(trigger.value, groups);
        if (current) paint(trigger, current, active);
        const anchor = trigger.parentElement?.style.getPropertyValue('anchor-name');
        if (anchor && trigger.getAttribute('aria-expanded') === 'true') anchors.add(anchor);
      }
    }
    if (anchors.size) {
      for (const menu of document.querySelectorAll<HTMLElement>(DSHML_PORTAL_MENU)) {
        if (!anchors.has(menu.style.getPropertyValue('position-anchor'))) continue;
        observer.observe(menu, { subtree: true, characterData: true, attributeFilter: ['disabled', 'aria-disabled'] });
        paintMenu(menu, groups, active);
      }
    }
  }
  // Portals are short-lived. Release their playback attachments on close,
  // and remove stale marks if React reuses a button for an unmarked choice.
  for (const icon of previous) {
    if (active.has(icon)) continue;
    dshmlDetachPlayableMark(icon);
    icon.remove();
  }
  return active;
}
