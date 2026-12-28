# Engineering — toolchain, module map, and contribution rules

This document is the contract for the TypeScript toolchain. It replaces the old
"hand-written `.mjs` fragments concatenated by a regex" pipeline with a typed
module graph, a real bundler, a linter/formatter pair and a test runner.

## 1. Toolchain

| Concern             | Tool                                                                                              | Where                                   |
| ------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Runtime             | Node.js ≥ 24.22.2 (the Brotli decoder fix landed in 24.22.1, so older 24.x is not acceptable)     | `package.json` (`engines`)              |
| DSH host            | `>=0.3.0-rc.1 <0.5.0-0`                                                                           | `package.json` (`engines.dsh`)          |
| Language            | TypeScript 7 (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`) | `tsconfig.json`                         |
| Package manager     | pnpm 12 (pinned by `packageManager`; lockfile committed)                                          | `package.json`, `pnpm-workspace.yaml`   |
| Bundle + host build | esbuild (programmatic API)                                                                        | `scripts/build.ts`                      |
| Script runner       | tsx (Node ESM + TS without a build step)                                                          | `pnpm run build`, `verify:*`, `preview` |
| Unit/bundle tests   | Vitest (node environment)                                                                         | `vitest.config.ts`, `test/**/*.test.ts` |
| DOM verification    | headless Edge driver script                                                                       | `scripts/verify-dom.ts`                 |
| Host smoke          | playwright-core using local Edge and a built DSH CLI                                              | `scripts/verify-host.ts`                |
| Lint                | oxlint                                                                                            | `.oxlintrc.json`                        |
| Format              | oxfmt (Prettier-compatible options)                                                               | `.oxfmtrc.json`, `.editorconfig`        |
| Commit gate         | simple-git-hooks + lint-staged                                                                    | `package.json`                          |
| CI                  | GitHub Actions                                                                                    | `.github/workflows/ci.yml`              |

## 2. Commands

```bash
pnpm install          # install dependencies (prepare: artifact build + git hooks)
pnpm run typecheck    # tsc --noEmit
pnpm run lint         # oxlint
pnpm run lint:fix     # oxlint --fix
pnpm run fmt          # oxfmt --write .
pnpm run fmt:check    # oxfmt --check .
pnpm test             # vitest run
pnpm run test:coverage
pnpm run build        # generate client.js + index.js (also runs on pnpm install)
pnpm run check        # assert both generated artifacts match their sources
pnpm run logo:check   # offline: re-run the official-artwork importer and compare
pnpm run rank         # refresh the visibility snapshot (network; optional proxy)
pnpm run rank:check   # offline: recompute the snapshot and compare the ranks
pnpm run verify:dom   # headless-Edge DOM fixture harness (needs Edge)
pnpm run verify:live  # assert the running GUI serves this exact client.js
pnpm run verify:host ../deepseek-harness/apps/cli  # smoke a built DSH CLI in a temporary profile
pnpm run verify:motion-perf  # manual CDP probe: motion-studio drag encodes / long tasks (needs Edge)
pnpm run verify       # typecheck + lint + fmt:check + test + logo:check + rank:check + build + check
pnpm run release:dry-run  # rehearse a release: state + credentials + pack, publishes nothing
pnpm run release      # interactive release: gates, commit, push, tag, publish, asset, GitHub release
pnpm publish         # prepublishOnly runs verify, then packs the prebuilt artifacts
```

`pnpm run verify:dom` reads the generated client once and runs every version in
[`test/fixtures/hosts.json`](../test/fixtures/hosts.json) in a fresh Edge profile.
CI uses its keys for independent Windows jobs. To reproduce one, run
`pnpm run verify:dom --require-build --dsh-version 0.4.0-rc.1`. Unknown
versions fail. Multi-host runs suffix `--json` and `--harness` filenames with
the DSH version. Screenshots use the last listed host unless selected explicitly.

The Settings shell, provider editor and add panel are shared. The two 0.3
tags have the same relevant markup in ModelSelect and Settings. They use
`session.html` and a per-session directory service. Both 0.4 samples use
`shared.html`, a wrapped compact icon, Team slots, auxiliary menus and a
subscribable picker catalog. In `0.4.0-alpha.1`, the composer row sets the
compact display variables. In `0.4.0-rc.1`, InputBar scopes them to a
`display: contents` wrapper around the model slot. The `scopedModelSlot`
fixture flag reproduces that change. The harness varies CSS Modules prefixes
using samples from the original capture and the packaged or built hosts.
`scripts/dom-fixtures.ts` applies those prefixes only to fixture and test code.

For a new host, compare the tagged component and service sources, add the
version to the manifest and pin the expected contract in
`test/dom-fixtures.test.ts`. Share a template only when the contract matches.
Check the new sample against a real GUI before widening `engines.dsh`.
DSH evaluates ranges with `includePrerelease: true`, so `<0.5.0-0` excludes
even the first 0.5 prerelease.
`verify:live` checks the served artifact. The matrix drives simulated pages.

For a real GUI smoke, run `pnpm run build` and then
`pnpm run verify:host ../deepseek-harness/apps/cli` for a built sibling checkout,
or supply the path to the installed `@deepseek-ai/dsh` package containing
`lib/bin.js`. Its package version must have a fixture entry. The smoke uses
`playwright-core` and the installed Edge browser. Set `EDGE` to a Chromium
executable to use another installation. It needs no browser download.

The smoke starts a loopback server on a dynamically allocated port in a
temporary home. It links the local plugin and sets up a test provider with
two models. It checks the client bytes in the browser, changes the composer
selection, verifies the mark in compact and expanded layouts, opens the
model editor and changes the add-provider selection.
On the shared catalog host it also selects and clears a default auxiliary
model and selects a task model in Plugins. It closes the browser and server
and deletes the temporary profile. The default CI gates use local fixtures
so contributors can run them without installing the DSH CLI.

Edge needs the React UMD builds from `node_modules`. A checkout hosted inside
WSL can be driven from the Windows side without reinstalling anything.

```bash
# Windows shell, repo reachable as \\wsl.localhost\<distro>\…\dsh-model-logos
# NODE_OPTIONS must be empty: the desktop runtime injects a safe-delete shim that
# cannot trash files on a UNC path (the gate removes its own temp harness).
set NODE_OPTIONS=
set DSHML_REACT_UMD=C:\Temp\dshml-umd\react.development.js
set DSHML_REACT_DOM_UMD=C:\Temp\dshml-umd\react-dom.development.js
node --experimental-strip-types scripts/verify-dom.ts
# copy the two UMD builds out of node_modules/.pnpm/react@*/node_modules/… first:
# Windows cannot follow pnpm's symlinks over the WSL network share.
```

The verify path reads the driver's result block over CDP (`--remote-debugging-port=0`,
`Page.bringToFront` so `:focus` matches for the focus-ring assertions) in real time.
The old one-shot `--dump-dom` + `--virtual-time-budget` launcher fast-forwarded the
driver's own waits: once the motion sampler moved its encodes off the synchronous
path, the virtual clock could reach a "sampling finished?" poll before the real
encode did. If the CDP reader cannot attach, the script retries with that dump as a
diagnostic fallback.

The manual drag probe reuses the same harness through the screenshot driver: it
synthesizes one timeline drag with real-time waits and reports encode counts, long
tasks and animation-frame gaps. It is not part of `verify` (absolute milliseconds
are machine-specific) — the structural contract is enforced by `verify:dom`.

```bash
pnpm run verify:motion-perf
pnpm exec tsx scripts/verify-motion-perf.ts --motion-gif /tmp/clip-1024.gif --json .preview/motion-perf.json
```

Publishing is a manual step. `pnpm publish` triggers `prepublishOnly`, which first
runs `scripts/publish-guard.ts` (the checkout must be `main`) and then the full
`verify` gate before the tarball is built; `files` in `package.json` carries the
generated `client.js` / `index.js`, so an npm install needs no local build. The
account, 2FA and tag/release alignment are recorded in the Publishing section of
`README.md`.

`pnpm run release:dry-run` and `pnpm run release` are the interactive wrappers
around that procedure (`scripts/release-dry-run.sh`, `scripts/release.sh`,
shared helpers in `scripts/release-lib.sh`). The dry run validates the npm and
GitHub credentials, the repository state, the tag/registry availability and the
asset pack, then prints the plan; it publishes nothing. The release script asks
before every mutating step and requires an interactive terminal when npm wants a
second factor: pnpm prints an authorization URL and the script waits for the
publish to finish and for the registry to serve the new version (npm may hold a
moment in `Validating`). Neither script stores or reads a credential behind the
tool's back — they use the publisher's own login, `NPM_TOKEN`, `gh`'s login,
`GH_TOKEN`/`GITHUB_TOKEN`, or a token typed for that run only.

Both wrappers are locked to `main`. The branch is a constant in
`scripts/release-lib.sh` rather than an option, `require_release_branch`
re-checks it before the commit, push, tag, publish, pack and GitHub release
steps (so switching branches mid-run cannot publish the other branch), and
`prepublishOnly` runs `scripts/publish-guard.ts` before the gate so even a bare
`pnpm publish` off `main` fails. That guard is deliberately a second layer:
pnpm's own publish check also refuses a branch that is not `main`/`master`, but
it yields to `--no-git-checks`, does not run for `npm publish`, and would accept
`master`; the guard holds in all three cases and requires exactly `main`.

`client.js` and `index.js` are **generated, never committed**. They are written
into the package root because the local DSH install loads the bundle from disk,
but they are build output: `.gitignore` excludes them and `pnpm install` (via the
`prepare` script) regenerates them. Never edit them by hand; run
`pnpm run build` after changing a source file and `pnpm run check` to prove the
on-disk artifacts match the sources.

## 3. Output contract

`client.js` is one esbuild IIFE bundle wrapped in the loader contract:

```js
window.__ModuleLoader__.load({
  id: 'dsh-model-logos',
  factory(require) {
    …bundle body…
    return { inject: __dshml.inject, apply: __dshml.apply };
  },
});
```

`require` inside the bundle is the loader's platform-module resolver. `react`,
`react-dom` and `react-dom/client` stay external; everything else is inlined.
`src/runtime.ts` is the only module that touches that `require`.

The motion studio's encoder worker is created from an inlined Blob source
(`Function.prototype.toString` of the worker body in `src/canvas-encode.ts`), so
`client.js` stays one self-contained IIFE and no extra worker asset is fetched at
runtime. An engine without blob workers, `OffscreenCanvas` or `createImageBitmap`
falls back to `canvas.toBlob` on the main thread and then to the synchronous
`toDataURL`.

`index.js` is an ES module with `@deepseek-ai/schemastery` external; the Host
resolves it from this package's dependencies.

## 4. Module map

Type-only module (erased at build time, import from anywhere):

```
src/types.ts        Logo/LogoSet/LogoKey, identities, IconResolution, ModelMark,
                    VendorMark, OverrideDocument, IconState, CatalogState,
                    Cordis context + service surfaces, diagnostics global
src/runtime.ts      React/createElement/createRoot access through the loader's
                    `require`; the only place that touches it
```

Pure modules (no DOM, no network, fully unit-tested):

```
src/match.ts        LOGO_KEYS, MODEL_RULES, PROVIDER_RULES, VENDOR_CHANNELS,
                    VENDOR_RULES, normalizeModelText, labelTexts,
                    matchModelLogo, matchVendorLogo, isOfficialVendorChannel
src/artwork.ts      escapeXml, escapeHtml, letterTile
src/resolve.ts      overrideIcon, withOverride, withoutOverride, flattenOverrides,
                    isKnownLogoKey, letterTextFor, resolveModelIcon,
                    providerOverrideIcon, withProviderOverride,
                    withoutProviderOverride, flattenProviderOverrides,
                    providerLetterTextFor, resolveProviderIcon
src/logos/official.generated.ts   LOGOS — marks imported from the pinned Lobe Icons set
src/logos/manual.ts               LOGOS — the derived and hand-drawn exceptions
src/logos/groups.ts               groupLogoEntries, filterLogoGroups, SHARED_VENDOR_MARKS
src/logos/ranking.ts              LOGO_RANKS, RANKING_DATE — generated snapshot summary
src/logos/index.ts                LOGOS — the merged set every renderer reads
src/custom-icons.ts               DSHML_CUSTOM_PREFIX, dshmlCustomIconsOf,
                                  dshmlCustomIconList, dshmlCustomIconIdOf,
                                  dshmlCustomIconKey, dshmlValidateCustomName,
                                  dshmlIsCustomImageDataUrl, dshmlIsAcceptedImageType,
                                  dshmlCropRect, dshmlCustomMarkSvg, dshmlPosterSvg,
                                  dshmlIsCustomPosterDataUrl, dshmlCustomFitsTotalBudget,
                                  dshmlBudgetPlan, dshmlNewCustomIconId, the
                                  name/poster/atlas/document limits
src/motion.ts                     DSHML_MOTION_* budgets, dshmlSampleTimes,
                                  dshmlEffectiveFps, dshmlInitialFrameCount,
                                  dshmlClampRange, dshmlSpriteLayout(Fits),
                                  dshmlNormalizeMotion, dshmlMotionOf, dshmlAtlasSvg,
                                  DSHML_PLAYBACK_SURFACES/DEFAULTS, dshmlPlaybackOf,
                                  dshmlPlayableMarkHtml
scripts/import-logos.ts           offline importer/checker for the official artwork
scripts/derive-marks.ts           --check for reference/derived/ (Zhipu / GLM, Gemini, Strata and Basalt)
scripts/rank-logos.ts             --collect/--check for reference/rankings.json
```

Browser modules (import the modules above; no globals):

```
src/i18n.ts         dshmlLang, dshmlSetLang, dshmlT, DSHML_BRAND_NAMES,
                    dshmlBrandName, dshmlBrandNameAliases
src/ui-css.ts       DSHML_UI_CSS
src/overrides.ts    icon store + settings persistence + catalog store:
                    dshmlIconState, dshmlSubscribeIconState, dshmlUseIconState,
                    dshmlCatalogState, dshmlSubscribeCatalog, dshmlUseModelCatalog,
                    dshmlResolveFor, dshmlResolveProviderFor, dshmlLetterTextFor,
                    dshmlProviderLetterTextFor, dshmlModelMark, dshmlVendorMark,
                    dshmlSetModelIcon, dshmlClearModelIcon, dshmlSetProviderIcon,
                    dshmlClearProviderIcon, dshmlCreateCustomIcon,
                    dshmlRenameCustomIcon, dshmlDeleteCustomIcon,
                    dshmlRefreshCatalog, dshmlScheduleCatalogRefresh,
                    dshmlMountIconStore; also writes customIcons through the same
                    configForms form (optimistic snapshots + Host re-read)
src/picker.ts       dshmlOpenIconPicker (model scope and provider scope) + the shared
                    picker helpers the settings section reuses (DSHML_LETTER_ICON,
                    DSHML_PICKER_NONE_SVG, dshmlUiCopy, dshmlUiCurrentError,
                    dshmlUiOverrides, dshmlUiProviderOverrides,
                    dshmlUiOverrideValue, dshmlUiProviderOverrideValue,
                    dshmlUiLogo, dshmlUiLetterTile, dshmlUiProviderLetterTile,
                    dshmlUiResolve, dshmlUiResolveProvider, dshmlUiUseIconState,
                    dshmlUiCustomIcons, dshmlUiCustomIcon, dshmlUiCustomMark); owns
                    the `自定义` tab and the create/rename/delete editor shell
src/custom-icon-editor.ts
                    DshmlCustomIconEditor — name, two type tabs (static / motion),
                    image upload + react-easy-crop viewport + zoom + canvas encode,
                    the motion studio mount, rename and confirm-then-delete;
                    rendered inside the picker's modal shell
src/canvas-encode.ts
                    dshmlEncodeCanvasDataUrl, dshmlCanvasObjectUrl,
                    dshmlEncodeWorkerBody — asynchronous WebP/PNG encoding through
                    the inlined worker, then `toBlob` + `FileReader`, then the
                    synchronous `toDataURL`; exports the cropper's object-URL
                    encoder too
src/media-source.ts DshmlMediaSource (drawFrame(ms, canvas) filling the target +
                    frameKeyAt + duration × frame count + a measured frameRate),
                    dshmlOpenMediaSource, dshmlMediaKindOf, dshmlMediaFormatLabel,
                    dshmlFrameRateFromTimes, DshmlMediaError — the ImageDecoder
                    path for animated images and the detached `<video>` seek path
                    for videos; the caller chooses the target size so the sampler
                    decodes straight into its cache
src/sprite.ts       dshmlEncodeMotionIcon, dshmlFitMotionBudget,
                    dshmlCreateSampleCache, dshmlSampleCacheFor,
                    dshmlMotionCrop — the four-stage sampling cache (decode →
                    crop → compose → encode), the asynchronous atlas + poster
                    encoders and the fixed quality → frame-count → frame-edge
                    slimming ladder
src/motion-studio.ts
                    DshmlMotionStudio — import plus the merged canvas (stage,
                    transport, framing overlay), the zoomable source timeline,
                    the frame slider with its sampled strip, the true-size tiles
                    and the sticky size dock; owns the drag-versus-sample gate,
                    the source-view-only asynchronous still and the
                    pause/resume-on-drag transport state
src/playable-mark.ts
                    DshmlPlayableMark, dshmlAttachPlayableMark — the React and
                    plain-DOM playback surfaces (always / hover / never, reduced
                    motion, focus-within)
src/adapters/settings.ts
                    Models section, provider and model identities, native select
src/adapters/auxiliary.ts
                    Optional shared picker service, triggers and portal choices
src/adapters/surfaces.ts
                    Host surface detection and identity mutation filters
src/adapters/styles.ts
                    Composer and Settings layout rules tied to host markup
src/decorate.ts     Shared rendering, observers, subscriptions, cleanup and
                    read-only DOM diagnostics
src/nav-icon.ts     The Settings navigation SVG artwork shared by the preview
                    and the settings.section.icon contribution in src/client.ts
src/section.ts      DshmlModelIconsSection
src/client.ts       `inject` + `apply` — the bundle entry; owns the composer
                    label and the stylesheet
src/host.ts         host half: volatile Config for the `dsh-model-logos` namespace
                    (modelIcons, providerIcons, customIcons incl. motion, playback)
```

Dependency direction (no cycles): `types` ← `runtime` ← everything;
`match` ← `resolve` ← `overrides` ← `picker` ← `section` / `decorate` ← `client`;
`logos` ← `overrides`/`picker`/`section`; `custom-icons` ← `resolve`/`overrides`/`picker`/`section`;
`motion` ← `custom-icons`/`overrides`/`playable-mark`/`sprite`/`motion-studio`;
`media-source` ← `sprite`/`motion-studio`; `canvas-encode` ← `sprite`/`motion-studio`;
`sprite` ← `motion-studio`;
`overrides` ← `custom-icon-editor` ← `picker`; `overrides` ← `playable-mark`
← `client`/`picker`/`section`/`decorate`;
`i18n` ← `overrides`/`picker`/`custom-icon-editor`/`motion-studio`/`decorate`/`nav-icon`/`client`;
`nav-icon` ← `decorate`/`client`.

## 5. Source conventions

- ESM with extensionless relative imports (`./match`); `import type` for
  type-only imports (`verbatimModuleSyntax` is on).
- No `any`. Use `unknown` at boundaries and narrow it. Third-party-shaped values
  (settings snapshots, remote answers, DOM attributes) are the normal case.
- No enums, namespaces or parameter properties (`erasableSyntaxOnly`: every
  construct must be strippable by esbuild).
- `noUncheckedIndexedAccess` is on: index reads are `T | undefined`, so either
  narrow or fall back explicitly — the current code already handles that
  defensively.
- Keep the existing runtime behaviour byte-for-byte equivalent; this migration is
  about types and tooling, not about changing what the plugin does.
- Keep the prose comments and JSDoc descriptions. Convert JSDoc _types_
  (`@param {string} x`) into TypeScript annotations and drop the now-duplicated
  type braces; keep the parameter descriptions.
- Browser modules must not assume Node globals. `document`/`window` guards in the
  existing code stay.
- 120-column lines, single quotes, semicolons — oxfmt enforces it.
- `examples/` carries data-only samples, never bundle input. `examples/custom-icons/`
  holds two real `customIcons` exports (one static, one motion) and the exact
  importable YAML; `files` includes it so npm consumers get the examples too. Keep
  each YAML data URL byte-identical to the decoded PNG/WebP file in the same
  directory.

## 6. Verification log

This record describes the 0.6.0 tree; byte sizes and revision ids are from the run
that recorded them, not from the current build.

- Build validation rejects malformed artwork (missing title, non-`<svg>` string,
  `id` attributes, scripts, event handlers, external references), duplicate keys,
  missing vendor/model groups, missing or non-contiguous prominence ranks, vendor
  channels that point at a model-only mark, and artwork keys no rule can reach
  (except the documented picker-only vendor marks). It also validates the
  localized brand-name overlay: only known artwork keys, trimmed non-empty values,
  a CJK character in every value, and no entry that merely repeats the official
  English title.
- Brand names are localized from a deliberately narrow table in `src/i18n.ts`:
  only names the brand owner itself publishes in Chinese. `docs/brand-names.md`
  records the primary source for every entry and the policy that excludes
  community translations; `en` is empty because the artwork titles already are
  the official English names. `test/i18n.test.ts` pins the reviewed set exactly,
  so a new name (or a folk translation) cannot ship without changing the pinned
  list and its documented source. The picker shows the localized title in its
  option label/`title`/`aria-label`, the composer mark's tooltip follows it, and
  search matches the artwork key, the official title and every localized name.
- `pnpm run logo:check` re-runs the offline importer against the committed
  `reference/official/` files and fails on a path/title/tile drift; the manifest
  pins each upstream file's sha256 and the Lobe Icons version/license.
- `pnpm run rank:check` recomputes the snapshot from `reference/rankings.json`
  offline and verifies key/group coverage, contiguous unique ranks per group,
  source flags, and exact agreement with `src/logos/ranking.ts` and
  `docs/rankings.md`.
- Matcher tests pin the configured providers, aggregator rows, provider fallbacks,
  the no-match case, all 44 official channel ids, the vendor/model key split, the
  legacy override keys, and the closed `LOGO_KEYS`/artwork invariants.
- Artwork tests pin the letter-tile generator (determinism, safe SVG, CJK text,
  escaping) and the brand marks' inlining rules.
- Grouping tests pin the exact 35 vendor / 24 model key sets, the absence of
  overlaps, search filtering across both groups, caller-supplied localized search
  aliases, the alias glyphs
  (`gpt/openai`, `llama/meta`, `phi/microsoft`, `nemotron/nvidia`, `nova/aws`,
  `ernie/baidu`, `glm/zhipu`), and the ranking sanity relations.
- Brand-name tests pin the reviewed official-Chinese-name table (`千问`,
  `蚂蚁百灵`, `亚马逊云科技`, …), that every localized key has artwork and differs
  from the English title, that names without an official Chinese form stay
  English, and that the localized names are searchable in both languages.
- Resolver tests pin override precedence (`brand` / `none` / `letter` / stale
  value), immutability, and per-provider keys.
- **Provider icons are configurable.** A provider's 22px seat was decoration: the
  only way to give a relay or local server a mark was to edit a config file, and an
  official channel's mark could not be corrected at all. The icon picker now has a
  provider scope (the same modal, retitled `选择厂商图标` / `Choose vendor icon` and
  with a provider-only subtitle) writing to a second, flat `providerIcons` settings
  field, so provider and model overrides cannot collide. `resolveProviderIcon` is the
  single order — override (`brand` / `none` / `letter`) → the official channel table
  → the letter tile for an official channel only, because a declared provider must
  still never borrow a brand it did not declare. Settings → Models keeps the 22px
  seat in every state but makes it a `<button>`: it opens the picker, and only a seat
  whose provider the directory cannot name yet stays inert (disabled, `tabindex=-1`,
  `aria-hidden="true"`) so no override can be written under a guessed route id. The
  Model icons page gains a provider group with the same choose/reset actions.
  `test/resolve.test.ts` and `test/client.test.ts` pin the resolution matrix and the
  settings round-trip; `verify:dom` pins the seat states, the provider-scope modal and
  both write paths.
- Bundle tests load the generated `client.js` in a DOM/React stand-in and check the
  label contribution (slot, priority −1, override rendering, letter and none
  sentinels, localized catalog badges, the localized official brand name in the
  zh locale), the label stylesheet (the composer's 20px mark, the 22px Settings
  base, the 36px picker preview, and the flex-centred label with no paint offset),
  the settings-section registration, and
  that `apply()` disposers remove the stylesheet, listeners and observer.
- `scripts/verify-dom.ts` drives the faithful Settings fixture in headless Edge. It checks
  vendor logos on official rows/editor titles (including
  the localized DeepSeek account row), none on the declared custom provider but its
  empty 22px name seat, the reserved **22px mark base** for provider-name seats and
  the model-row icon seat (dropping either seat re-inserts it on the same task, so
  the row's text never moves), the **36px picker preview**, model-row buttons beside
  the model-ID input on one horizontally centred line even when a later, more
  specific host field rule tries to stack them, the hidden native select, the
  custom combobox (option marks,
  write-back, bubbling `change`, face re-sync), the picker groups (vendor before
  model, both populated, official Chinese brand labels (`阿里巴巴`, `谷歌`,
  `千问`, …) instead of a community translation, search keeps only the matching
  group), the picker write
  path into `configForms.mutate`, the picker close button (SVG only, no text
  symbol, 16 px glyph centred in the 28 px hit area, `currentColor`), the composer
  label override/`none` rendering, the
  composer mark's geometry in a rebuilt shipped trigger (the 20px box centred on the
  28px hit area, paint box inside the label line box), the navigation slot projection
  (16 px `currentColor` glyph on the plugin's row, native glyphs on other rows, gear
  fallback on disposal), full disposal reversibility and observer disconnection.
- **Settings decoration lands before the first paint.** The decorator used to defer
  every pass to a 40 ms `setTimeout`, so the dialog painted one to three frames
  without its seats and then shifted each provider name / model row sideways when
  they arrived — the flash this change removes. A `MutationObserver` callback
  already runs in the microtask checkpoint after the task that made the DOM change,
  i.e. before style, layout and paint, so the decorator now runs the pass
  synchronously for records that touch the dialog (and for the plugin's own mount,
  plus the catalogue / override subscriptions); only unrelated page churn and the
  keystroke-driven refreshes keep the debounce. `verify:dom` pins the contract from
  three sides: the seats exist when `apply()` returns (before any timer can run), a
  dialog mounted after the plugin started is seated before the next task, and a
  seat removed from an open dialog is back one 0 ms task later — all three
  assertions fail on the timer-based code. The synchronous pass performs no layout
  reads, so it cannot force a reflow inside React's commit.
- **The composer mark fills the label's line box, so it needs no optical nudge.** A
  composer label is a 13px/20px line. The mark is a 20px box, exactly the line box,
  inside a `display:flex; align-items:center` row: its centre therefore lands on the
  name's line and on the 28px trigger's hit-area centre, and the paint box cannot
  escape the host's clipping box. The old 22px box plus a paint-only `top: 2px`
  nudge is gone; Settings marks keep the 22px base and the picker preview keeps 36px,
  both centred by their own rows. `verify:dom` pins the geometry against a rebuilt
  shipped trigger (20px box, centre within 1.5px, paint box inside the label line
  box); the bundle test pins the 20px size, the flex label, and that no mark carries
  a paint offset.
- **The picker close button is a drawn glyph, not a text character.** The modal
  rendered `×` as the button's own text, so the mark's ink size, weight and
  position came from whatever system font won the fallback: it could sit off the
  28px hit-area centre or change shape per platform. The button now holds a 16px
  SVG (24-unit `viewBox`, `currentColor` stroke) and centres it as a flex item; the
  stylesheet keeps no `font-size`/`line-height` for the mark. `verify:dom` pins the
  rendered contract (SVG-only button that keeps an accessible label, a 16×16 icon
  centred within 1px of the 28×28 hit area, `currentColor` inheriting the button
  colour); the bundle test pins the flex centring and the absence of font-based
  sizing in the rule.
- **Settings model rows become flex rows, wherever the host puts the input.** The
  Models page has shipped two row shapes: an older grid row with the inputs as
  direct children, and the 0.2.2-alpha.3+ five-track grid whose fields are host
  column-flex `.modelField` labels wrapped around each input. The decorator targets
  the model-ID input's parent either way, and the stylesheet turns that element
  into `display:flex; flex-direction:row; align-items:center`: the seat either
  leads the old row or sits beside the input inside the field label, always on one
  centre line, and `min-width:0` keeps the input shrinkable beside the 22px seat.
  Those three layout properties are `!important` because the renderer installs the
  host's lazily loaded `meta.stylesheets` in `document.head`, where it can land
  after the plugin's own style tag; a later (or more specific)
  `.modelField { flex-direction: column }` then wins at equal specificity — the
  0.2.3-alpha.3 regression, where
  `align-items:center` still applied but `flex-direction:column` stacked the mark
  above the input. `verify:dom` pins the computed `flex/row/center` layout, the
  mark/input centre line and left-to-right order, a late more-specific host column
  rule that must not stack them, the 22×22 seat, and that disposal restores the
  host's column field label.
- **Settings decoration is write-idempotent.** The decorator re-runs on a
  `MutationObserver` over `document.body`, and re-writing identical markup into its
  own inserted marks (`innerHTML` always replaces children) used to feed that
  observer: every pass scheduled the next, and the vendor/model marks of
  Settings → Models were rewritten ~25 times a second — visibly flashing in the
  devtools inspector and burning a timer for as long as the page stayed open. The
  observer now ignores records that target its own `[data-dshml-owner="1"]` nodes,
  and every mark/text write is compared against the last value written (WeakMap
  bookkeeping), so a no-op pass touches nothing. `verify:dom` pins it: after the
  page settles, a 500 ms quiet window records **0 self-writes and 0 other
  mutations** on the decorated page, while removing an inserted vendor mark (what a
  React re-render does) still wakes the decorator and the mark is re-inserted on the
  next pass.
- Visual check of every mark at the shipped 20 / 22 / 36 px sizes plus a 96 px
  reference: `docs/preview.png`; the vendor marks and the letter-tile fallback at
  the same sizes: `docs/preview-vendors.png`. The historical before/after of
  Claude, Ollama and Doubao (`docs/preview-corrected-marks.png`) is a record from
  the artwork correction: it still renders the size ladder shipped at that time,
  so its 16/14 px samples are history, not the current base. The design sheet also
  renders the plugin's 16 px settings-navigation glyph next to shipped nav icons
  on light and dark surfaces.
- The README preview set is generated from the current build, never hand-captured.
  `pnpm exec tsx scripts/verify-dom.ts --screenshot docs/preview-settings.png --open combobox`,
  `... --screenshot docs/preview-picker.png --open picker`,
  `... --screenshot docs/preview-custom-icon-demo.png --open custom --custom-image
  docs/preview-custom-sample.webp --custom-zoom 2.57 --custom-focus 0.5185,0.5`,
  `... --screenshot docs/preview-motion-studio-demo.png --open motion --motion-gif
  docs/preview-motion-sample.gif --motion-pause` and
  `... --screenshot docs/preview-playback-settings.png --open playback` render the
  decorated Settings page, the icon picker's Custom tab, the custom-icon editor,
  the motion sampling studio and the per-surface playback group from the real generated
  bundle; `pnpm exec tsx
  scripts/preview-logos.ts --only-set composer --scale 2 --out docs/preview-composer.png`
  renders the composer trigger and model-menu mock at the shipped 20px mark size;
  `pnpm exec tsx scripts/preview-logos.ts --out docs/preview.png` renders the artwork
  sheet. `pnpm run preview --only-set showcase --out docs/preview-showcase.png` renders
  the components in `examples/market-showcase.html` with the shipped logo artwork. `screenshots.json` places
  this cover first, followed by the motion studio and custom-icon editor demos.
  `docs/preview-custom-sample.webp` (a 900×900 crop of the illustration) and
  `docs/preview-motion-sample.gif` (a 260×260 two-second crop of a longer dance loop)
  are the committed editor sources. Motion screenshots are captured through CDP
  (`Page.captureScreenshot`) in real time because `--screenshot` fires when its virtual-time
  budget expires, and virtual time races ahead of the studio's asynchronous `ImageDecoder` work.
- The preview commands above are deterministic, and the flags are what make them
  so: `--custom-image` feeds real artwork through the editor's own `File` +
  `DataTransfer` path, then `--custom-zoom` / `--custom-focus` set the zoom slider
  and pan the crop centre with a synthetic mouse drag through react-easy-crop (a
  failed frame discards the capture instead of shipping an empty editor);
  `--motion-pause` parks the transport on the in point, and the screenshot driver
  freezes every SVG SMIL loop (`pauseAnimations` + `setCurrentTime(0)`) before the
  capture, so the same command documents the same frame of the sampled tile loop.
- `test/nav-icon.test.ts` and `scripts/build.ts` pin the self-contained 16 px
  `currentColor` artwork. The bundle tests also check that the icon registers with
  the id of the Model icons section and uses the size provided by the shell.
- **Four artwork corrections: two wrong glyphs, one wrong palette, one missing
  brand.** `zhipu` shipped the Lobe swirl (white dots that read as noise at 22px)
  and `glm` the Lobe `glmv.svg` animal; both now render the official Zhipu mark —
  the zai-org/GLM-5 `resources/logo.svg` black tile (`#2D2D2D`, `rx 6`) with the
  white Z. They share one tile, like `ernie`/`baidu`, but keep their own titles and
  groups (`Zhipu AI` vendor, `GLM` model). `gemini` shipped a flat white star; it
  now carries the official Lobe `gemini-color.svg` aurora quantised into flat,
  id-free cells, because an inlined tile may not carry ids or gradient definitions. `baiducloud` (BaiduCloud, 百度智能云) is new: a vendor mark from Lobe
  `baiducloud-color.svg`, the tri-colour cube with no wordmark. That change took
  the key set from 56 to 57 (33 vendor / 24 model).
- **Three keys moved out of the Lobe import into a pinned derived set.** `zhipu`,
  `glm` and `gemini` are no longer `SOURCE_MARKS`: they are rebuilt offline by
  `scripts/derive-marks.ts` from `reference/derived/`, whose `manifest.json` records
  each file's url, pinned commit or version, sha256 and licence. The Z source is
  `zhipu-z.svg`, the zai-org/GLM-5 `resources/logo.svg` pinned to commit
  `83c03d317378f86f0a012f7c4cd48b6243c7e69b` (Apache-2.0); the aurora source is
  `gemini-aurora.svg`, Lobe `gemini-color.svg` at 1.102.0 (MIT). They are
  hand-derived rather than imported because Lobe 1.102.0 does not carry the Z at
  all, and the Lobe aurora would need the gradient definitions an inlined tile may
  not hold. Both derived files are committed byte-exact against their upstream
  sha256 — one `curl` of the pinned blob would otherwise be the only way to notice a
  silent upstream change.
- `pnpm exec tsx scripts/derive-marks.ts --check` is wired into `pnpm run
  logo:check`: it re-reads the two sources, rebuilds both tiles (the Z and the
  aurora) and fails on drift, so no derived mark can change without its source
  changing. Its guards are numeric, like the Lobe importer's: the Z fit must put the
  mapped glyph bbox centre on (12,12) and inside 0..24, and the aurora quantisation
  must cover every silhouette sample, stay under a per-pixel error bound and keep
  every colour family — asserted in the script, not eyeballed from the assets.
- The Gemini reconstruction is a measured quantisation, not "bands that look
  right". `scripts/derive-marks.ts` reads the pinned aurora, flattens its four-arc
  star outline, and parses the three `userSpaceOnUse` opacity ramps — green
  `#08B962` and red `#F94543` fade to zero over their full axis, yellow `#FABC12`
  over 0.46 of it. It composites them over the `#3186FF` base in document order,
  then quarters the cell with the widest colour spread until the silhouette is
  covered by 40 flat cells (mean colour per cell, adjacent cells overlapping by
  0.06 units so no seam can show the white plate). The script asserts coverage, a
  mean |ΔRGB| bound (9.6 by its own 0.05-unit sampling, hard limit 12) and a
  minimum share for each of the red, yellow, green and blue families, so a
  flat-blue or half-size reconstruction fails the build instead of passing a
  score. Measured independently from the
  shipped `client.js` in a headless browser: mean |ΔRGB| **7.65** at 96 px and
  **7.87** at 384 px, mean ΔE76 **9.5**, silhouette IoU **0.991** against the
  placed source, and every hue family present. The first attempt at this tile
  scored only the pixels it covered, and shipped a star at half the intended size
  whose bands left the green ramp and most of the outline white — the guard is
  therefore coverage plus a full-silhouette error, never a score over covered
  pixels only.
- **Two vendor marks added: LM Studio and Volcengine.** `lmstudio` is imported from
  Lobe `lmstudio.svg` as a white glyph on the app's violet tile
  (`#5B3FD6`) — the two opacity steps in the source already read as the
  streaming-text trail of the app icon. `volcengine` is a manual mark: the official
  two-blue mountain artwork from `reference/volcengine.svg` (the site-header
  vector, `#006AFF`/`#00DCFF`) fitted on a white tile, because the Lobe
  `volcengine-color.svg` still carries older brand hexes. Both live in the vendor
  picker group and in `PICKER_ONLY_KEYS`: neither has a shipped DSH route, so
  nothing may infer them from a provider id. The Chinese name of Volcengine is
  overlaid from its own site (火山引擎), while LM Studio keeps its English title.
  The key set grows 57 → 59 (35 vendor / 24 model).
- The arithmetic is now 47 − `zhipu` − `glm` − `gemini` + `baiducloud` = 45 upstream
  files, + 5 aliases = 50 generated marks, + the 9 `manual.ts` exceptions (`aws`,
  `deepseek`, `gemini`, `glm`, `nova`, `radius`, `volcengine`, `xiaomi`, `zhipu`) =
  **59 keys** (35 vendor / 24 model), which `MANUAL_MARKS` in
  `scripts/fetch-official-logos.ts` pins as an exact set and `assertConfigCoverage`
  enforces as `generated + manual == required`. `pnpm exec tsx
  scripts/fetch-official-logos.ts` reproduces all 46 files under
  `reference/official/` (45 `.svg` + `manifest.json`) byte-identically; the 44
  entries whose sha256 did not change are upstream immutability, not stale pins,
  while `lmstudio.svg` is the one new fetch.
- `zhipu` staying group `vendor` is what keeps `SHARED_VENDOR_MARKS` untouched:
  `glm` sharing its glyph with `zhipu` is a model mark reusing a vendor mark, the
  reverse of the `deepseek`/`mistral`/`minimax` exception the build validates, and
  `zhipu` is not in `VENDOR_CHANNELS` at all, so no vendor channel points at a
  model-only mark. Verified by the build and by the grouping test rather than by
  adding an entry no check reads.
- `baiducloud` is **picker-only**, like `radius` and `typesafe`: a real Baidu
  product mark that no shipped DSH route resolves to. It is therefore in
  `LOGO_KEYS` and in `PICKER_ONLY_KEYS`, and deliberately in no rule target set —
  `matchVendorLogo('baiducloud')`, `'baidu-cloud'` and `'bce'` all return null. If a
  Qianfan channel is ever added, `baidu`/`ernie` remain its marks; nothing may map
  to `baiducloud` by pattern. `test/match.test.ts` pins that closure for every
  picker-only key, not just the new one.
- Live bundle check with `scripts/verify-live.ts` against the running Web GUI:
  `/plugins/??dsh-model-logos/client.js&rev=e81788b19a12` returned the freshly built
  artifact (203,742 bytes served, 56 artwork entries), proving the client HMR
  transport published this exact build without an app restart.
- `pnpm run verify` on the final tree: typecheck, lint (0 errors; warnings are the
  pre-existing `verify-dom.ts` style notes), fmt:check, 93 unit/bundle tests,
  `logo:check`, `rank:check`, build and artifact freshness all pass.
- **User-created icons.** The picker's `自定义` group creates an icon from a local
  image: the editor names it, crops it square through `react-easy-crop` (MIT) and a
  canvas encode, then writes `customIcons[id]` and the overriding `custom:<id>` value
  in one settings write. The icon is stored in the same volatile-config document as
  the overrides (never localStorage), rendered as a 24×24 `<svg><image href="data:…">`
  whose image is clipped by `clip-path: inset(0 round 25%)` — the same 6/24 corner
  radius as every brand plate, so the tile rounds by 5px at 20px, 5.5px at 22px and
  9px at 36px. Every mark surface keeps its string contract, and the icon is
  removable together with every reference in one `mutate` batch. Type tabs for
  animated images and video are rendered disabled with the `即将实现` label; the
  persisted `kind` field reserves their
  document shape. The crop rectangle is clamped and the payload validated in
  `src/custom-icons.ts`; `test/custom-icons.test.ts` pins the id/sentinel parsing,
  name rules, document hardening (hostile shapes, `__proto__`, unknown kinds),
  payload limits, crop geometry, ordering and the escaped SVG tile.
  `test/resolve.test.ts` pins the `custom:<id>` resolution branch and its
  malformed-value fallback; `test/client.test.ts` pins the composer mark for a
  persisted custom icon, the bare-name fallback for a deleted reference, the state
  adoption of the `customIcons` field and the settings-form round-trip.
  `scripts/verify-dom.ts` drives the whole user flow through the rendered UI: the
  custom group and create cell, the three tabs and the disabled/annotated pair, the
  name field and hidden file input, a real PNG File through `DataTransfer`, the live
  cropper crop area, the create write validating `custom:<id>` and the persisted data
  URL, the model row's `<image>` mark, the selected custom cell, the rename write
  (`customIcons[id].name` only), the confirm-then-delete write that unsets the icon
  and its model reference, the fallback mark afterwards, and the Model icons page
  preview of a stored custom icon. The harness also publishes a watchdog result when
  a driver step throws, so a broken run reports its collected assertions instead of an
  empty dump.
- **Motion icons.** The `动态` tab samples animated images (ImageDecoder) and
  short videos (a detached muted `<video>` + frame-accurate seeks) through one
  `drawFrame(ms, canvas)` source interface. Sampling is capped at 2 s / 24 frames /
  128 px. `src/sprite.ts` keeps one cache per stage — decoded frames by frame
  identity, cropped frames by sampling window + crop, atlases by frame edge,
  encoded data URLs by quality — so a crop drag never re-decodes the clip, a frame
  edge change only re-composes and a quality change only re-encodes; decoded frames
  are held at ≤ 512 px to bound the cache (~25 MB for 24 frames). It then walks the
  quality → frame-count → frame-edge ladder until the atlas fits 128 KiB. The
  poster is frame 0 encoded at 128 px and capped at 32 KiB; the whole document is
  capped at 3 MiB by `dshmlCreateCustomIcon`. A stored `motion` record is validated
  by `dshmlNormalizeMotion` on every read; any invalid field drops only the
  animation and keeps the icon. The playing mark rounds its root `<svg>` and lets
  the nested viewport clip the strip: a percentage `clip-path` radius on that wide
  viewport would resolve against the atlas and shear the frame (the DOM gate rasters
  the playing mark to catch it). `test/motion.test.ts` pins the sampling maths,
  sprite geometry, timeline cells, validation, the playing SVG and the
  playback-markup decision tree; `test/sprite.test.ts` pins the cache contract by
  counting decodes, draws and encodes per change; `test/custom-icons.test.ts` pins
  motion parsing/fallback, both crop-rectangle shapes, the poster cap and the
  document budget; `test/client.test.ts` pins the composer's playing poster and the
  adopted per-surface policy. `scripts/verify-dom.ts` drives the whole motion flow
  from the rendered UI: two enabled tabs, a real four-frame GIF through
  ImageDecoder, the stage swapping between the result canvas and the crop surface,
  the timeline zoom widening its lane, the sticky dock, the strip / true-size
  previews, a frame-count change, the saved `image` + `motion` (6 frames, 128 px,
  7.5 fps), the picker's poster → hover → poster sequence, the four-surface playback
  group, the Settings row playing under `always`, staying still under `never` even
  on hover, and the composer playing under its default policy.
- **The drag path is a scrub, not a resample.** `pointermove` only writes the range
  and the playhead: sampling is skipped while `drag` is set and restarts with the
  same 150 ms debounce on release, so one gesture runs at most one sampling pass.
  The same drag bumps the encode generation (a run that was already scheduled cannot
  land mid-gesture), pauses the baked playback and resumes it on release only if it
  was playing before, and a range update whose values did not change no longer
  clears the auto-shrink undo offer (a clip already at the 2 s budget maps every
  drag position to the same range). The still is generated only in `原片`, encoded
  through `canvas.toBlob` into an object URL that is revoked when replaced and on
  unmount, and a generation guard drops a late result. Atlas and poster encoding is
  asynchronous — a dedicated inline worker on `OffscreenCanvas`, then `toBlob` +
  `FileReader`, then `toDataURL` — so the sampler's last step never runs a
  synchronous WebP encode on the main thread. Frame counts start from the source's
  own rate when it has one (animated timestamps, or a muted
  `requestVideoFrameCallback` probe for video) instead of always the 12 fps
  heuristic, and video samples are keyed to the measured frame grid so duplicate
  requested times share a seek. Re-renders during the gesture are kept cheap: the
  atlas is decoded once per sampled result, the strip's atlas URL lives once on the
  container as a CSS custom property, the true-size mark string is memoized, and
  the progress row updates at most every 100 ms.
  `test/sprite.test.ts` keeps the cache contract and pins the single-pass
  distinct-frame read (24 frames = 24 `getImageData` reads, not 46);
  `test/canvas-encode.test.ts` pins the worker protocol and the
  worker → toBlob → toDataURL fallback ladder; `test/media-source.test.ts` pins the
  frame-rate estimate and `test/motion.test.ts` the source-rate frame-count clip.
  `verify:dom` synthesizes the drag itself and counts encodes by canvas size — no
  atlas/poster/still encode inside the drag window, exactly one asynchronous
  sampling round (atlas + poster) after release, one `toBlob` still at the
  work-canvas size for a Source-view playhead change, no sampling for that playhead
  change (a playhead-only drag is a re-render, not a resample), a paused transport during the drag, resumed after it, and every still
  object URL revoked once the editor closes. It also asserts a release that moved
  no sampling key does not resample. `pnpm run verify:dom` passes **156 assertions**
  on the final tree; `pnpm run verify` passes **188 unit/bundle tests** across 12
  files. The manual `pnpm run verify:motion-perf` probe replays the same gesture on
  the plan's 1024×1024 / 24-frame clip and reports the target numbers: **0 encodes
  and 0 long tasks ≥ 50 ms inside the drag window, exactly one sampling round after
  release** — typical 0 long tasks in the release window too (three of four local
  runs; the fourth had one 57 ms GIF-decode task), against the baseline's two tasks
  on every run (63 ms + 53 ms) — and a worst drag frame gap of ~17 ms. Absolute
  milliseconds stay out of the gates.
- The provider-icon contract is pinned from four sides. `test/resolve.test.ts` pins
  the precedence matrix (override → official channel → letter tile, and a declared
  provider resolving to nothing), the flat document's immutable edits and its
  `__proto__`-safe reads. `test/client.test.ts` pins the `providerIcons` round-trip
  through `configForms.mutate` and that a legacy document carrying only `modelIcons`
  still reaches `status: 'ready'`. `verify:dom` pins the seat's three states — marked
  (svg + `data-dshml-vendor`), known-but-unmarked (empty, clickable, identity in
  `data-dshml-seat-provider`), and unresolved (disabled + `tabindex="-1"` +
  `aria-hidden="true"`, captured synchronously inside `apply()` before the directory
  resolves) — the provider-scope modal (`选择厂商图标`, subtitle naming the channel and
  never a model id), both write paths (`['providerIcons', id]` set/unset), and the
  Model icons page's provider group with its per-scope summary counts. Those
  assertions were mutation-tested against the bundle: deleting the
  known-but-unmarked branch fails exactly three of them, and renaming the summary
  hook fails exactly one.
- **The 0.6.0 release run.** `pnpm run verify` on the release tree: typecheck, lint
  (0 errors; the warnings are the pre-existing `verify-dom.ts` style notes),
  fmt:check, **95/95 unit/bundle tests**, `logo:check` (44 upstream files + 5
  aliases → 49 generated marks, 8 manual marks, 57 keys), `derive-marks --check`
  (2 pinned sources → 3 marks), `rank:check` (57 keys over 5 sources), build
  (`client.js` 230,684 bytes, `index.js` 448 bytes) and artifact freshness.
  `pnpm run verify:dom` **89/89 assertions** in headless Edge; `pnpm run verify:live`
  against the running Web GUI served `rev=03054869bb7f` (230,756 bytes, 57 artwork
  entries). `package.json` `0.6.0`, the annotated tag `v0.6.0`, the npm tarball
  (`prepublishOnly` re-ran `verify`) and the release asset packed with `pnpm pack`
  all come from that one commit: the release commit itself changes nothing but
  `package.json`, this record and `docs/awesome-plugin.md` §8.

- **The Model icons page lists the signed-in account models.** `deepseek-account`
  keeps its model list outside the settings document (the signed-in account
  `/models` listing), so the page could show its provider row but never a
  per-model row to pick an icon for. `src/overrides.ts` now injects
  `remote.session` and merges `session.modelCatalog().groups` into the catalog
  after the settings-document lists and before the persisted overrides: settings
  names and order still win, while live-only models (the account route first)
  gain their own rows, and a model that already has an override keeps its
  advertised name instead of falling back to the bare model id. The live read
  starts in parallel and lands in a second publish on the first load, so the
  provider seats and the settings-backed rows never wait on the account
  listing; a missing service or a failed read degrades to the previous
  catalog.
  `test/client.test.ts` pins the merge, the source ordering and the rendered
  account row; `verify:dom` pins the rendered row, opening the model-scope
  picker from it and the `modelIcons[deepseek-account][<model id>]` write.
  `pnpm run verify` passes 124 tests; `pnpm run verify:dom` passes 115
  assertions.

- **The Model icons page keeps its own marks.** The decorator's provider-name rule
  accepted a row's leaf-span name header on that page as an editor title (a leaf
  span in a two-child header, no action buttons beside it), so it inserted a second
  22px vendor seat into the name's column flex — every provider row showed a
  duplicate icon stacked above its name, next to the row's own mark. The page root
  now carries `data-dshml-section="1"` and the pass skips its spans, also dropping a
  seat left by a hot-reloaded build. `test/client.test.ts` pins the marker on the
  rendered root; `verify:dom` mounts a section-shaped row inside the Settings dialog
  and proves no seat is inserted into it (with the guard disabled that assertion
  reports exactly one seat). `pnpm run verify` passes 125 tests;
  `pnpm run verify:dom` passes 117 assertions.

- **The 0.7.0 release run.** `pnpm run verify` on the release tree: typecheck, lint
  (0 errors; the 79 warnings are the pre-existing `verify-dom.ts` style notes),
  fmt:check, **153/153 unit/bundle tests** across 9 files, `logo:check` (45 upstream
  files + 5 aliases → 50 generated marks, 9 manual marks, 59 keys), `derive-marks
  --check` (2 pinned sources → 3 marks), `rank:check` (59 keys over 5 sources),
  build (`client.js` 462,818 bytes, `index.js` 2,036 bytes) and artifact freshness.
  `pnpm run verify:dom` **141/141 assertions** in headless Edge; `pnpm run
  verify:live` against the running Web GUI served `rev=59019b6cbe2c` (the
  459,941-character bundle, 59 artwork entries). `package.json` already said `0.7.0`
  because the custom-icon feature commit (`0339932`) bumped it — 0.6.0 was already on
  npm — so the release commit itself changes only this record and
  `docs/awesome-plugin.md` §8; the annotated tag `v0.7.0`, the npm tarball
  (`prepublishOnly` re-ran `verify`) and the release asset packed with `pnpm pack`
  all name that commit.

- **The 0.8.0 release run.** `pnpm run verify` on the release tree: typecheck, lint
  (0 errors; the 105 warnings are the pre-existing `verify-dom.ts` style notes),
  fmt:check, **188/188 unit/bundle tests** across 12 files, `logo:check` (45 upstream
  files + 5 aliases → 50 generated marks, 9 manual marks, 59 keys), `derive-marks
  --check` (2 pinned sources → 3 marks), `rank:check` (59 keys over 5 sources),
  build (`client.js` 490,862 bytes, `index.js` 2,025 bytes) and artifact freshness.
  `pnpm run verify:dom` **156/156 assertions** in headless Chrome; `pnpm run
  verify:live` against the running Web GUI served `rev=38380650d84d` (the 490,934-byte
  served bundle, 59 artwork entries). `package.json` `0.8.0`, the annotated tag
  `v0.8.0`, the npm tarball (`prepublishOnly` re-ran `verify`) and the release asset
  packed with `pnpm pack` all name the release commit, which changes only
  `package.json`, this record and `docs/awesome-plugin.md` §8.

- **The model seat stays beside the model-ID input on 0.2.3-alpha.3.** The shipped
  Models page changed its row markup in the 0.2.2-alpha.3 line: the five-track
  row grid now wraps each input in the host's own column-flex `.modelField` label.
  The decorator targets the model-ID input's parent, so the 22px seat became a
  child of that label; the row stayed a column because the renderer installs the
  host's lazily loaded `meta.stylesheets` in `document.head`, where a later (or
  more specific) `.modelField { flex-direction: column }` can win at equal
  specificity. `align-items:center` still applied, so the mark rendered centred
  directly above the input — the reported regression. The
  `[data-dshml-model-row]` rule now pins `display:flex`, `flex-direction:row` and
  `align-items:center` with `!important`, and the input keeps `min-width:0` so it
  shrinks beside the reserved seat; the model display name is read from the
  enclosing per-model container when the decorated field no longer holds it.
  The Settings fixture was refreshed to the 0.2.2-alpha.3+ row markup (field
  labels, reorder handle, name track) and `verify:dom` pins the computed
  `flex/row/center` layout, the mark/input centre line and left-to-right order, a
  later more-specific host column rule that must not stack them, and that disposal
  restores the host's column field label; the bundle test pins the `!important`
  direction and the shrinkable input. `pnpm run verify` passes **192 unit/bundle
  tests** across 13 files (lint 0 errors), `pnpm run verify:dom` passes **158/158
  assertions** in headless Chrome, `pnpm run preview` refreshes the design sheets,
  and `pnpm run verify:live` served `rev=aae85c5d8670` (the 492,212-byte served
  bundle, 59 artwork entries).

- **The 0.9.0 release run.** `pnpm run verify` on the release tree: typecheck, lint
  (0 errors; the 104 warnings are the pre-existing `verify-dom.ts` style notes),
  fmt:check, **215/215 unit/bundle tests** across 13 files, `logo:check` (81 upstream
  files + 19 aliases → 100 generated marks, 10 manual marks, 110 keys), `derive-marks
  --check` (3 pinned sources → 4 marks), `rank:check` (110 keys over 5 sources),
  build (`client.js` 601,845 bytes, `index.js` 2,025 bytes) and artifact freshness.
  `pnpm run verify:dom` **163/163 assertions** in headless Chrome; `pnpm run
  verify:live` against the running Web GUI served `rev=f21815f409b8` (the 601,917-byte
  served bundle, 110 artwork entries). `package.json` `0.9.0`, the annotated tag
  `v0.9.0`, the npm tarball (`prepublishOnly` re-ran `verify`) and the release asset
  packed with `pnpm pack` all name the release commit, which changes only
  `package.json`, this record and `docs/awesome-plugin.md` §8.

- **The 0.10.0 release run.** `pnpm run verify` on the release tree: typecheck, lint
  (0 errors; the 106 warnings are the pre-existing `verify-dom.ts` style notes),
  fmt:check, **218/218 unit/bundle tests** across 15 files, `logo:check` (81 upstream
  files + 19 aliases → 100 generated marks, 10 manual marks, 110 keys), `derive-marks
  --check` (3 pinned sources → 4 marks), `rank:check` (110 keys over 5 sources),
  build (`client.js` 652,188 bytes, `index.js` 2,388 bytes) and artifact freshness.
  `pnpm run verify:dom` **218/218 assertions** in headless Edge; `pnpm run
  verify:live` against the running Web GUI served `rev=87a8d30c5166` (the 652,260-byte
  served bundle, 110 artwork entries). `pnpm run preview` reproduced the appearance
  sheet byte-identically; the artwork sheet, the composer mock, the Settings
  screenshot, the showcase cover and the two editor demos were regenerated for the
  tile/glyph split and the compact composer trigger (commit `90599c3`). `package.json`
  `0.10.0`, the annotated tag `v0.10.0`, the npm tarball (`prepublishOnly` re-ran
  `verify`) and the release asset packed with `pnpm pack` all name the release
  commit, which changes only `package.json`, this record and
  `docs/awesome-plugin.md` §8.
- **The 0.10.1 release run.** The host range is now `>=0.3.0-rc.1 <0.4.0-0`.
  The RC1 fixture covers provider badges, account-only models and Settings row
  controls. `pnpm run verify` passed all 224 tests across 15 files, checked the
  110 artwork keys and their rankings, rebuilt both entry points and verified
  artifact freshness. `pnpm run verify:dom` passed all 223 assertions in headless
  Edge with a byte-identical copy of the release bundle. `pnpm run verify:live`
  confirmed that DSH 0.3.0-rc.1 served the current build. `pnpm run preview`
  generated both design sheets and reproduced the checked-in appearance preview.
- **The 0.11.0 release run.** `pnpm run verify` passed all 241 tests across 17
  files, checked 64 vendor and 47 model icons and their rankings, rebuilt both
  entry points and verified artifact freshness. `pnpm run verify:dom` passed
  231 assertions each on the DSH `0.3.0-rc.1` and `0.3.0-rc.5` fixtures and 252
  on `0.4.0-alpha.1` in headless Edge. `pnpm run verify:live` confirmed that the
  running Web GUI served the current build. `pnpm run verify:host` exercised the
  auxiliary model and plugin task menus in an isolated DSH `0.4.0-alpha.1` profile.
  `pnpm run preview` regenerated both sheets and reproduced the tracked
  appearance preview.
- **The 0.11.1 release run.** `pnpm run verify` passed 242 tests across 17
  files, checked all 111 icons and their rankings, rebuilt both entry points
  and verified artifact freshness. `pnpm run verify:dom` passed 966 assertions
  in headless Edge, with 231 each on `0.3.0-rc.1` and `0.3.0-rc.5` and 252 each
  on `0.4.0-alpha.1` and `0.4.0-rc.1`. `pnpm run verify:live` confirmed the
  running Web GUI served the release build. `pnpm run verify:host` checked
  the compact and expanded composer, Settings and plugin task menus in an
  isolated DSH `0.4.0-rc.1` profile.
