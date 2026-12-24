/**
 * Annotate the known outer plate and paints of a local 24px brand mark. Every
 * original fill/stroke stays in the SVG for the default and standalone style.
 * This helper only receives artwork owned by the catalog.
 */
type InkMode = 'mono' | 'silhouette' | 'layers' | 'face';

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

function isNeutral(hex: string): boolean {
  const rgb = channels(hex);
  return Math.max(...rgb) - Math.min(...rgb) <= 24;
}

/** sRGB luma, used to order the layers within a single mark. */
function luma(hex: string): number {
  const [r = 0, g = 0, b = 0] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// The face and hand fills are enclosed by an outline. Keeping their interiors
// close to the surface leaves room for the mouth, eyes and fingers at 16px.
const FACE_INK: Readonly<Record<string, number>> = {
  '#FFD21E': 20,
  '#FF9D0B': 75,
  '#FF323D': 80,
  '#3A3B45': 100,
};

export function brandTile(svg: string, mode: InkMode, bareColor?: string, darkBareColor?: string): string {
  const parts = /^(<svg\b[^>]*>)(<rect width="24" height="24" rx="6" fill="(#[A-F\d]{6})"\/>)([\s\S]+)<\/svg>$/i.exec(
    svg,
  );
  if (!parts) throw new Error('Built-in artwork must begin with the shared 24px plate');
  const [, root, rect, tile, body] = parts;
  if (!root || !rect || !tile || !body) throw new Error('Incomplete built-in artwork');
  const plate = rect.replace('<rect ', '<rect class="dshml-art-plate" ');
  if (mode === 'mono') {
    const ink = bareColor ?? tile;
    const paint = darkBareColor ? `light-dark(${ink},${darkBareColor})` : ink;
    const style = !darkBareColor && isNeutral(ink) ? '' : ` style="--dshml-bare-ink:${paint}"`;
    return `${root}${plate}<g class="dshml-art-single"${style}>${body}</g></svg>`;
  }

  // Solid silhouettes (Google G, Microsoft panes) need just the host foreground.
  // In a layered mark the lightest paint still retains 65% foreground so even
  // independent shapes remain visible. Paints stay opaque where paths overlap.
  const fills = Array.from(body.matchAll(/ fill="(#[a-f\d]{6})"/gi), (match) => luma(match[1] ?? ''));
  const low = Math.min(...fills);
  const range = Math.max(...fills) - low;
  const layers = body.replace(/ fill="(#[a-f\d]{6})"/gi, (original: string, hex: string) => {
    const tone = mode === 'silhouette' || range === 0 ? 100 : Math.round(100 - (35 * (luma(hex) - low)) / range);
    const percent = mode === 'face' ? (FACE_INK[hex.toUpperCase()] ?? tone) : tone;
    const neutral = mode !== 'face' && isNeutral(hex) ? ' dshml-art-neutral' : '';
    return `${original} class="dshml-art-tone${neutral}" style="--dshml-tone:${percent}%"`;
  });
  return `${root}${plate}<g class="dshml-art-layers">${layers}</g></svg>`;
}
