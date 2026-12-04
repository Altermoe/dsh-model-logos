import { describe, expect, it } from 'vitest';
import {
  DSHML_APPEARANCE_DEFAULTS,
  dshmlAppearanceFor,
  dshmlAppearanceOf,
  dshmlStyledBrandSvg,
} from '../src/appearance';
import { LOGOS } from '../src/logos';
import { Config } from '../src/host';

describe('icon appearance', () => {
  it('keeps per-icon fields optional when the host validates the volatile setting', () => {
    expect(Config({}).appearance.get()).toEqual({ ...DSHML_APPEARANCE_DEFAULTS, icons: {} });
    const saved = Config({ appearance: { plate: 'none', icons: { openai: { color: 'mono' } } } });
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

  it('validates each field, ignores invalid keys and never takes size from an icon', () => {
    const appearance = dshmlAppearanceOf({
      plate: 'none',
      color: 'invalid',
      size: 'large',
      icons: {
        openai: { plate: 'invalid', color: 'mono', size: 'small' },
        unused: { plate: 'none' },
        constructor: { plate: 'none' },
        qwen: { color: 2 },
        claude: null,
      },
    });
    expect(appearance).toEqual({ plate: 'none', color: 'brand', size: 'large', icons: { openai: { color: 'mono' } } });
    expect(dshmlAppearanceFor(appearance, 'openai')).toEqual({ plate: 'none', color: 'mono', size: 'large' });
    expect(dshmlAppearanceFor(appearance, 'qwen')).toEqual({ plate: 'none', color: 'brand', size: 'large' });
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
