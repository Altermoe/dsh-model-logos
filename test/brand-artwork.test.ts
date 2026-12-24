import { describe, expect, it } from 'vitest';

import { LOGOS } from '../src/logos';

describe('brand appearance artwork', () => {
  it('identifies only the outer plate on every built-in mark', () => {
    for (const [key, { svg }] of Object.entries(LOGOS)) {
      expect(svg.match(/class="dshml-art-plate"/g), key).toHaveLength(1);
      expect(svg, key).toMatch(
        /^<svg\b[^>]*><rect class="dshml-art-plate"[^>]*\/><g class="dshml-art-(?:single|layers)"/,
      );
    }
    // All three rounded bars of Strata are artwork in their own right.
    expect(LOGOS['strata']?.svg.match(/<rect\b/g)).toHaveLength(4);
    expect(LOGOS['radius']?.svg).toContain('fill="none" stroke="#FFFFFF"');
  });

  it('keeps a colored glyph’s exact brand hue and lets neutral ink inherit', () => {
    expect(LOGOS['featherless']?.svg).toContain('--dshml-bare-ink:#FFE184');
    expect(LOGOS['deepseek']?.svg).toContain('--dshml-bare-ink:#4D6BFE');
    expect(LOGOS['baseten']?.svg).toContain('--dshml-bare-ink:#17D465');
    for (const key of ['openai', 'fishaudio', 'zhipu']) {
      expect(LOGOS[key]?.svg, key).toContain('<g class="dshml-art-single">');
      expect(LOGOS[key]?.svg, key).not.toContain('--dshml-bare-ink');
    }
  });

  it('lets the six outer Basalt hexagons follow the theme while keeping the ember in colour', () => {
    const svg = LOGOS['basalt']?.svg ?? '';
    expect(svg.match(/dshml-art-neutral/g)).toHaveLength(6);
    expect(svg).toContain('class="dshml-art-tone"');
    expect(svg).not.toMatch(/<defs|<linearGradient|url\(/i);
  });

  it('preserves separate grayscale tones for facial details, shading and stripes', () => {
    const tones = (key: string) => new Set(LOGOS[key]?.svg.match(/--dshml-tone:\d+%/g));
    expect(tones('google')).toEqual(new Set(['--dshml-tone:100%']));
    expect(tones('strata')).toEqual(new Set(['--dshml-tone:65%', '--dshml-tone:100%']));
    expect(tones('huggingface')).toEqual(
      new Set(['--dshml-tone:20%', '--dshml-tone:75%', '--dshml-tone:80%', '--dshml-tone:100%']),
    );
    expect(tones('gemini').size).toBeGreaterThan(10);
  });
});
