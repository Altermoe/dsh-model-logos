/** Alternative appearances for the plugin's annotated, inline brand SVGs. */
export const DSHML_BRAND_ARTWORK_CSS = `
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
