import { describe, expect, it } from 'vitest';

import { DSHML_NAV_ICON_SVG } from '../src/nav-icon';

describe('settings nav glyph artwork', () => {
  it('is a 16 px, currentColor glyph in the shipped icon style', () => {
    expect(DSHML_NAV_ICON_SVG.startsWith('<svg')).toBe(true);
    expect(DSHML_NAV_ICON_SVG).toContain('viewBox="0 0 16 16"');
    expect(DSHML_NAV_ICON_SVG).toContain('width="16"');
    expect(DSHML_NAV_ICON_SVG).toContain('height="16"');
    expect(DSHML_NAV_ICON_SVG).toContain('aria-hidden="true"');
    expect(DSHML_NAV_ICON_SVG).toContain('stroke-width="1.3"');
    expect(DSHML_NAV_ICON_SVG).toContain('stroke="currentColor"');
    expect(DSHML_NAV_ICON_SVG).toContain('fill="currentColor"');
  });

  it('stays self-contained', () => {
    const unsafe = /<script|\sid\s*=|\son[a-z]+\s*=|https?:/i;
    expect(unsafe.test(DSHML_NAV_ICON_SVG.replace(/\sxmlns[^=]*="[^"]*"/gi, ''))).toBe(false);
  });
});
