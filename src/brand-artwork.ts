import { LOGOS } from './logos';
import { dshmlOpticalScale } from './logos/optical-size';

// Share one local alpha mask across every transparent MiniMax mark. Reuse the
// fitted vector so the waveform needs neither a second path nor a document ID.
const minimaxMask = LOGOS['minimax']?.svg
  .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
  .replace(/<rect class="dshml-art-plate"[^>]*\/>/, '');

/** Alternative appearances for the plugin's annotated, inline brand SVGs. */
export const DSHML_BRAND_ARTWORK_CSS = `
@media (forced-colors: none) {
  svg.dshml-art-minimax:not([data-dshml-color="mono"]) {
    background: linear-gradient(90deg, #E2167E, #FE603C);
    & > .dshml-art-plate { display: none; }
    &:not([data-dshml-plate="none"]) { border-radius: 25%; }
    &[data-dshml-plate="none"] {
      mask: url("data:image/svg+xml,${encodeURIComponent(minimaxMask ?? '')}") center / 100% no-repeat;
      & > .dshml-art-single { display: none; }
      &:has(> .dshml-art-single[transform]) { mask-size: ${Math.round(100 * dshmlOpticalScale('minimax'))}%; }
    }
  }
}
svg[data-dshml-plate="none"] > .dshml-art-plate { display: none; }
svg[data-dshml-plate="none"]:not([data-dshml-color="mono"]) > .dshml-art-single {
  color: var(--dshml-bare-ink, inherit);
}
svg:is([data-dshml-plate="none"], [data-dshml-color="mono"]) > :is(.dshml-art-single, .dshml-art-layers),
svg:is([data-dshml-plate="none"], [data-dshml-color="mono"]) .dshml-art-single [fill]:not([fill="none"]),
svg[data-dshml-plate="none"] .dshml-art-neutral {
  fill: currentColor;
}
svg:is([data-dshml-plate="none"], [data-dshml-color="mono"]) .dshml-art-single [stroke]:not([stroke="none"]) {
  stroke: currentColor;
}
svg[data-dshml-color="mono"] {
  --dshml-art-ground: var(--dshml-mark-surface, var(--dsw-alias-bg-layer-1, Canvas));
  filter: grayscale(1);
}
svg[data-dshml-color="mono"]:not([data-dshml-plate="none"]) {
  --dshml-art-ground: color-mix(in srgb, currentColor 12%, var(--dshml-mark-surface, var(--dsw-alias-bg-layer-1, Canvas)));
}
svg[data-dshml-color="mono"] > .dshml-art-plate { fill: var(--dshml-art-ground); }
svg[data-dshml-color="mono"] .dshml-art-tone {
  fill: color-mix(in srgb, currentColor var(--dshml-tone), var(--dshml-art-ground));
}
`;
