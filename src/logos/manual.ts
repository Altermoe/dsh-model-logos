/**
 * Hand-authored exceptions to the generated official artwork set.
 *
 * Everything else lives in `src/logos/official.generated.ts`, which is produced
 * from the committed upstream files in `reference/official/`. This module adds
 * eleven keys: five rebuilt from pinned sources by `scripts/derive-marks.ts` into
 * `src/logos/derived.generated.ts` (re-exported below), and six drawn here.
 * Their provenance is recorded in THIRD_PARTY_LICENSES.md, and
 * `reference/official/manifest.json` lists the local ones as manual marks.
 *
 *   - `zhipu` / `glm`: one official Zhipu plate — the zai-org/GLM-5 black tile
 *     with the white Z, fitted by the derivation script. Both re-export the same
 *     tile from `derived.generated.ts` and keep their own titles and picker
 *     groups, exactly as `nova` shares `AWS_SVG` with `aws`.
 *   - `gemini`: the official Lobe aurora, flattened into id-free colour bands
 *     because an inlined tile may not carry gradient definitions.
 *   - `basalt`: six slate hexagons surrounding the Basalt project's orange ember.
 *   - `strata`: three bars from the Strata project’s own host UI icon.
 *   - `aws`: the Lobe AWS asset is the full wordmark and is illegible at 14px, so
 *     the official smile-arrow symbol is kept. `nova` reuses it because there is
 *     no distinct official Nova model mark.
 *   - `deepseek`: the official whale path from `reference/deepseek-whale.svg`.
 *   - `radius`: no official mark found; a hand-drawn "R" letterform is kept.
 *   - `xiaomi`: the Simple Icons "mi" counters on the official orange tile.
 *   - `volcengine`: the official two-blue mountain mark from the header artwork of
 *     volcengine.com (`reference/volcengine.svg`): #006AFF and #00DCFF peaks on a
 *     white tile. The Lobe `volcengine-color.svg` uses older brand hexes, so this
 *     mark keeps its source instead of the package import.
 *
 * Every entry is a self-contained 24×24 `<svg>` with the same rules as the
 * generated set: rounded-square tile, no ids, scripts, event handlers or
 * external references.
 */
import type { LogoSet } from '../types';
import { brandTile } from './brand-tile';
import { BASALT, GEMINI, GLM, STRATA, ZHIPU } from './derived.generated';

/** Official AWS smile-arrow symbol on the dark navy tile. */
const AWS_SVG =
  '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect width="24" height="24" rx="6" fill="#232F3E"/><path d="M5.4 10.5C7.6 15.7 14.8 16.5 17.8 11.8" fill="none" stroke="#FF9900" stroke-width="2.5" stroke-linecap="round"/><path d="M19.6 8.5L19.5 13.1L16 10.4Z" fill="#FF9900"/></svg>';

/** Official DeepSeek whale path, recoloured white and fitted into the tile. */
const DEEPSEEK_SVG =
  '<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#4D6BFE"/><g transform="translate(3.57 3.57) scale(0.335)" fill="#FFFFFF"><path d="M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z"/></g></svg>';

/** Hand-drawn Radius "R" letterform (no official mark found). */
const RADIUS_SVG =
  '<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#312E81"/><g fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"><path d="M8.2 18.4V5.6"/><path d="M8.2 5.6h4.9a3.9 3.9 0 0 1 0 7.8H8.2"/><path d="M12.2 13.4 17 18.5"/></g></svg>';

/**
 * Official Volcengine two-blue mountain mark: #006AFF and #00DCFF peaks on the
 * white tile, derived from `reference/volcengine.svg` (24-unit canvas).
 */
const VOLCENGINE_SVG =
  '<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#FFFFFF"/><g transform="translate(2.4 2.4) scale(0.8)"><g transform="translate(0.349 12.857)"><path d="M0 9.1584H6.34404L3.4718 0.221463C3.41951 0.0533704 3.23825 -0.0376799 3.07094 0.0148491C2.97333 0.0463665 2.89665 0.123409 2.86528 0.221463L0 9.1584Z" fill="#00DCFF"/></g><g transform="translate(15.771 11.277)"><path d="M0 10.7483H7.36188L3.9842 0.221463C3.93191 0.0533704 3.75065 -0.03768 3.58334 0.0148491C3.48574 0.0463665 3.40905 0.123409 3.37768 0.221463L0 10.7483Z" fill="#00DCFF"/></g><g transform="translate(7.012 1.716)"><path d="M0 20.3102H13.5804L7.09348 0.219641C7.03771 0.0515485 6.85993 -0.0395018 6.69262 0.0165291C6.59502 0.0480465 6.51833 0.125089 6.48696 0.219641L0 20.3102Z" fill="#006AFF"/></g><g transform="translate(2.882 6.815)"><path d="M0.00348549 15.2114H10.2829L5.44472 0.219641C5.38895 0.0515482 5.21118 -0.0395018 5.04386 0.0165292C4.94626 0.0480466 4.86958 0.125089 4.83821 0.219641L0 15.2114H0.00348549Z" fill="#006AFF"/></g><g transform="translate(5.736 9.355)"><path d="M0 12.6725H8.69343L4.64998 0.219641C4.5942 0.0515485 4.41643 -0.0395018 4.24912 0.0165291C4.15152 0.0480465 4.07832 0.125089 4.04694 0.219641L0.00348582 12.6725H0Z" fill="#00DCFF"/></g></g></svg>';

/** Simple Icons Xiaomi "mi" counters on the official orange tile. */
const XIAOMI_SVG =
  '<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#FF6900"/><path d="M4.906 7.405h5.624c1.47 0 3.007.068 3.764.827.746.746.827 2.233.83 3.676v4.54a.15.15 0 0 1-.152.147h-1.947a.15.15 0 0 1-.152-.148V11.83c-.002-.806-.048-1.634-.464-2.051-.358-.36-1.026-.441-1.72-.458H7.158a.15.15 0 0 0-.151.147v6.98a.15.15 0 0 1-.152.148H4.906a.15.15 0 0 1-.15-.148V7.554a.15.15 0 0 1 .15-.149zm12.131 0h1.949a.15.15 0 0 1 .15.15v8.892a.15.15 0 0 1-.15.148h-1.949a.15.15 0 0 1-.151-.148V7.554a.15.15 0 0 1 .151-.149zM8.92 10.948h2.046c.083 0 .15.066.15.147v5.352a.15.15 0 0 1-.15.148H8.92a.15.15 0 0 1-.152-.148v-5.352a.15.15 0 0 1 .152-.147Z" fill="#FFFFFF"/></svg>';

const aws = brandTile(AWS_SVG, 'mono', '#FF9900');

export const LOGOS: LogoSet = {
  aws: { title: 'AWS', group: 'vendor', svg: aws },
  basalt: BASALT,
  deepseek: { title: 'DeepSeek', group: 'model', svg: brandTile(DEEPSEEK_SVG, 'mono') },
  gemini: GEMINI,
  glm: GLM,
  nova: { title: 'Nova', group: 'model', svg: aws },
  radius: { title: 'Radius', group: 'vendor', svg: brandTile(RADIUS_SVG, 'mono') },
  strata: STRATA,
  volcengine: { title: 'Volcengine', group: 'vendor', svg: brandTile(VOLCENGINE_SVG, 'layers') },
  xiaomi: { title: 'Xiaomi', group: 'vendor', svg: brandTile(XIAOMI_SVG, 'mono') },
  zhipu: ZHIPU,
};
