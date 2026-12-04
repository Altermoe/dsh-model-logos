import { describe, expect, it } from 'vitest';
import {
  DSHML_APPEARANCE_DEFAULTS,
  dshmlAppearanceFor,
  dshmlAppearanceOf,
  dshmlStyledBrandSvg,
} from '../src/appearance';
import { LOGOS } from '../src/logos';
import { dshmlOpticalScale } from '../src/logos/optical-size';
import { Config } from '../src/host';

describe('icon appearance', () => {
  it('keeps per-icon fields optional when the host validates the volatile setting', () => {
    expect(Config({}).appearance.get()).toEqual({ ...DSHML_APPEARANCE_DEFAULTS, icons: {} });
    const saved = Config({ appearance: { plate: 'none', sizing: 'optical', icons: { openai: { color: 'mono' } } } });
    expect(saved.appearance.get()?.sizing).toBe('optical');
    expect(saved.appearance.get()?.icons.openai).toEqual({ color: 'mono' });
  });

  it('gives existing profiles the original artwork and surface sizes', () => {
    for (const raw of [undefined, null, [], '', {}]) {
      expect(dshmlAppearanceOf(raw)).toEqual({ ...DSHML_APPEARANCE_DEFAULTS, icons: {} });
    }
    for (const [key, logo] of Object.entries(LOGOS)) {
      expect(dshmlStyledBrandSvg(dshmlAppearanceOf({}), key, logo.svg)).toBe(logo.svg);
      expect(dshmlAppearanceOf({ icons: { [key]: { color: 'mono' } } }).icons[key]).toEqual({ color: 'mono' });
    }
  });

  it('validates each field, ignores invalid keys and keeps both size settings global', () => {
    const appearance = dshmlAppearanceOf({
      plate: 'none',
      color: 'invalid',
      size: 'large',
      sizing: 'optical',
      icons: {
        openai: { plate: 'invalid', color: 'mono', size: 'small', sizing: 'original' },
        unused: { plate: 'none' },
        constructor: { plate: 'none' },
        qwen: { color: 2 },
        claude: null,
      },
    });
    const global = { plate: 'none', color: 'brand', size: 'large', sizing: 'optical' };
    expect(appearance).toEqual({ ...global, icons: { openai: { color: 'mono' } } });
    expect(dshmlAppearanceFor(appearance, 'openai')).toEqual({ ...global, color: 'mono' });
    expect(dshmlAppearanceFor(appearance, 'qwen')).toEqual(global);
    expect(dshmlAppearanceOf({ size: 'small', sizing: 'unknown' })).toMatchObject({
      size: 'small',
      sizing: 'original',
    });
  });

  it('enlarges the DeepSeek whale more than Qwen and reduces the dense LG mark', () => {
    expect(dshmlOpticalScale('deepseek')).toBeGreaterThan(1);
    expect(dshmlOpticalScale('deepseek')).toBeGreaterThan(dshmlOpticalScale('qwen'));
    expect(dshmlOpticalScale('lg')).toBeLessThan(1);
  });

  it('gives identical artwork the same optical correction across vendor and model aliases', () => {
    const appearance = dshmlAppearanceOf({ sizing: 'optical' });
    const byOriginal = new Map<string, string>();
    for (const [key, { svg }] of Object.entries(LOGOS)) {
      const optical = dshmlStyledBrandSvg(appearance, key, svg);
      if (!byOriginal.has(svg)) byOriginal.set(svg, optical);
      expect(optical, key).toBe(byOriginal.get(svg));
    }
  });

  it('uses exact icon keys even when two keys share artwork', () => {
    const appearance = dshmlAppearanceOf({
      plate: 'none',
      color: 'mono',
      icons: { gpt: { plate: 'tile', color: 'brand' } },
    });
    const svg = '<svg viewBox="0 0 24 24"><g/></svg>';
    expect(dshmlStyledBrandSvg(appearance, 'gpt', svg)).toBe(svg);
    expect(dshmlStyledBrandSvg(appearance, 'openai', svg)).toBe(
      '<svg data-dshml-plate="none" data-dshml-color="mono" viewBox="0 0 24 24"><g/></svg>',
    );
  });
});
