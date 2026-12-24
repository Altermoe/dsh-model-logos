/** Layout rules that depend on DSH markup or its private CSS variables. */
export const DSHML_COMPACT_TRIGGER_CSS = `
/* The compact glyph is the only visible Team indicator in DSH 0.4. Keep
   the host's compact layout there. Otherwise replace its generic glyph
   with the model mark, leaving the sibling effort caption hidden. */
[data-model-compact] button[aria-haspopup="menu"]:not(:has([data-slot="conversation.input.model.teamIcon"])) {
  &:has(> span > [data-model-id] .dshml-trigger > .dshml-mark) {
    --dsh-composer-model-icon-display: none;
  }
  & > span:has(> [data-model-id] .dshml-trigger > .dshml-mark) {
    --dsh-composer-model-text-display: block;
  }
}
[data-model-compact] .dshml-trigger:has(> .dshml-mark) > :is(.dshml-text, .dshml-badge) {
  display: none;
}
[data-model-compact] .dshml-trigger > .dshml-mark {
  width: var(--dshml-compact-edge, 16px);
  height: var(--dshml-compact-edge, 16px);
  margin-inline: calc((20px - var(--dshml-compact-edge, 16px)) / 2);
}
`;

export const DSHML_SETTINGS_LAYOUT_CSS = `
.dshml-aux-mark + span[id] { flex: 1; min-width: 0; text-align: start; }
/* The host can load its column-flex field CSS after the plugin. Align the
   icon with the ID, preserving a separate line for a field validation error. */
[data-dshml-model-row="1"] {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
}
[data-dshml-model-row="1"] > input {
  min-width: 0;
}
label[data-dshml-model-row="1"]:has(> input[aria-invalid="true"]) {
  display: grid !important;
  grid-template-columns: auto minmax(0, 1fr);
}
label[data-dshml-model-row="1"] > span[class$="_error"] {
  grid-column: 1 / -1;
}
`;
