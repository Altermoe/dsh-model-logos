import { isKnownLogoKey } from './resolve';
import type { DshmlAppearance, DshmlAppearanceDefaults, DshmlBrandAppearance } from './types';

export const DSHML_APPEARANCE_DEFAULTS: Readonly<DshmlAppearanceDefaults> = Object.freeze({
  plate: 'tile',
  color: 'brand',
  size: 'default',
});

export const DSHML_APPEARANCE_OPTIONS = {
  plate: ['tile', 'none'],
  color: ['brand', 'mono'],
  size: ['small', 'default', 'large'],
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function dshmlIsAppearanceOption<K extends keyof DshmlAppearanceDefaults>(
  field: K,
  value: unknown,
): value is DshmlAppearanceDefaults[K] {
  return DSHML_APPEARANCE_OPTIONS[field].some((option) => option === value);
}

function brandAppearanceOf(raw: Record<string, unknown>): DshmlBrandAppearance {
  const result: DshmlBrandAppearance = {};
  if (dshmlIsAppearanceOption('plate', raw.plate)) result.plate = raw.plate;
  if (dshmlIsAppearanceOption('color', raw.color)) result.color = raw.color;
  return result;
}

/** Partial and older profiles inherit each missing field independently. */
export function dshmlAppearanceOf(raw: unknown): DshmlAppearance {
  const appearance: DshmlAppearance = { ...DSHML_APPEARANCE_DEFAULTS, icons: {} };
  if (!isRecord(raw)) return appearance;
  Object.assign(appearance, brandAppearanceOf(raw));
  if (dshmlIsAppearanceOption('size', raw.size)) appearance.size = raw.size;
  if (isRecord(raw.icons)) {
    for (const [key, entry] of Object.entries(raw.icons)) {
      if (!isKnownLogoKey(key) || !isRecord(entry)) continue;
      const override = brandAppearanceOf(entry);
      if (override.plate !== undefined || override.color !== undefined) appearance.icons[key] = override;
    }
  }
  return appearance;
}

export function dshmlAppearanceFor(appearance: DshmlAppearance, key?: string | null): DshmlAppearanceDefaults {
  const local = key ? appearance.icons[key] : undefined;
  return { plate: local?.plate ?? appearance.plate, color: local?.color ?? appearance.color, size: appearance.size };
}

/** Only constant enum-derived attributes are inserted into these trusted built-in SVGs. */
export function dshmlStyledBrandSvg(appearance: DshmlAppearance, key: string, svg: string): string {
  const { plate, color } = dshmlAppearanceFor(appearance, key);
  if (plate === 'tile' && color === 'brand') return svg;
  const attrs =
    (plate === 'none' ? ' data-dshml-plate="none"' : '') + (color === 'mono' ? ' data-dshml-color="mono"' : '');
  return svg.replace(/^<svg\b/, '<svg' + attrs);
}
