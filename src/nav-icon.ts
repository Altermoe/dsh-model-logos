/** The plugin's four-tile mark adapted to the host's 16 px Settings navigation. */
export const DSHML_NAV_ICON_VIEW_BOX = '0 0 16 16';

/** Static SVG content shared by the native slot and the artwork preview. */
export const DSHML_NAV_ICON_TILES =
  '<rect x="2.65" y="2.65" width="4.2" height="4.2" rx="1.2" stroke="currentColor" stroke-width="1.3"/>' +
  '<rect x="9.15" y="2.65" width="4.2" height="4.2" rx="1.2" stroke="currentColor" stroke-width="1.3"/>' +
  '<rect x="2.65" y="9.15" width="4.2" height="4.2" rx="1.2" stroke="currentColor" stroke-width="1.3"/>' +
  '<rect x="9.65" y="9.65" width="3.2" height="3.2" rx="1" fill="currentColor"/>';

export const DSHML_NAV_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${DSHML_NAV_ICON_VIEW_BOX}" width="16" height="16" fill="none" aria-hidden="true">${DSHML_NAV_ICON_TILES}</svg>`;
