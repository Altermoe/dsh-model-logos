import { dshmlOpticalScale } from './logos/optical-size';
import { isKnownLogoKey } from './resolve';
import type { DshmlAppearance, DshmlAppearanceDefaults, DshmlBrandAppearance } from './types';

export const DSHML_APPEARANCE_DEFAULTS: Readonly<DshmlAppearanceDefaults> = Object.freeze({
  plate: 'tile',
  color: 'brand',
  size: 'default',
  sizing: 'original',
});

export const DSHML_APPEARANCE_OPTIONS = {
  plate: ['tile', 'none'],
  color: ['brand', 'mono'],
  size: ['small', 'default', 'large'],
  sizing: ['original', 'optical'],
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
  if (dshmlIsAppearanceOption('sizing', raw.sizing)) appearance.sizing = raw.sizing;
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
  return {
    plate: local?.plate ?? appearance.plate,
    color: local?.color ?? appearance.color,
    size: appearance.size,
    sizing: appearance.sizing,
  };
}

/** Style a catalog SVG, keeping its plate and outer viewBox at the selected display size. */
export function dshmlStyledBrandSvg(appearance: DshmlAppearance, key: string, svg: string): string {
  const { plate, color, sizing } = dshmlAppearanceFor(appearance, key);
  const scale = sizing === 'optical' ? dshmlOpticalScale(key) : 1;
  if (scale !== 1) {
    svg = svg.replace(
      /<g class="dshml-art-(?:single|layers)"/,
      `$& transform="translate(12 12) scale(${scale}) translate(-12 -12)"`,
    );
  }
  const attrs =
    (plate === 'none' ? ' data-dshml-plate="none"' : '') + (color === 'mono' ? ' data-dshml-color="mono"' : '');
  return attrs ? svg.replace(/^<svg\b/, '<svg' + attrs) : svg;
}
