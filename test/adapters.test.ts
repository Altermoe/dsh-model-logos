import { describe, expect, it, vi } from 'vitest';
import { isPickerDirectory } from '../src/adapters/auxiliary';

describe('auxiliary picker capability', () => {
  const getSnapshot = vi.fn(() => ({ value: null }));
  const subscribe = vi.fn(() => () => {});
  const pickerGroups = vi.fn();

  it.each([
    undefined,
    null,
    { directoryFor: vi.fn() },
    { catalogState: { getSnapshot, subscribe } },
    { catalogState: { getSnapshot }, pickerGroups },
    { catalogState: { subscribe }, pickerGroups },
    { catalogState: { getSnapshot, subscribe }, pickerGroups: true },
  ])('ignores an unavailable or incomplete directory (%#)', (directory) => {
    expect(isPickerDirectory(directory)).toBe(false);
  });

  it('recognizes the complete service without reading the catalog or subscribing', () => {
    expect(isPickerDirectory({ catalogState: { getSnapshot, subscribe }, pickerGroups })).toBe(true);
    expect(getSnapshot).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(pickerGroups).not.toHaveBeenCalled();
  });
});
