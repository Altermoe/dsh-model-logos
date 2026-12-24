/** Host-owned surfaces that need a repaint before the next frame. */
import { PLUGIN_MODELS, PORTAL_MENU, isAuxiliaryIdentity } from './auxiliary';
import { SETTINGS_DIALOG, isSettingsIdentity } from './settings';

const MODEL_SURFACES = SETTINGS_DIALOG + ', ' + PLUGIN_MODELS;
const DECORATION_ROOTS = MODEL_SURFACES + ', ' + PORTAL_MENU;

export function hasModelSurface(): boolean {
  return document.querySelector(MODEL_SURFACES) !== null;
}

export function isIdentityMutation(target: Node, select?: HTMLSelectElement): boolean {
  const element = target instanceof Element ? target : target.parentElement;
  return element !== null && (element === select || isSettingsIdentity(element) || isAuxiliaryIdentity(element));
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
export function rendersModelSurface(record: MutationRecord): boolean {
  const target = record.target;
  const element = target instanceof Element ? target : target.parentElement;
  if (element !== null && element.closest(DECORATION_ROOTS) !== null) return true;
  for (const node of record.addedNodes) {
    if (!(node instanceof Element)) continue;
    if (node.matches(DECORATION_ROOTS)) return true;
    if (node.querySelector(MODEL_SURFACES) !== null) return true;
  }
  return false;
}
