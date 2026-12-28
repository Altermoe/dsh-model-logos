# Submitting to awesome-dsh-plugin

Working note for the [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
submission. The contract is its
[`contributing.md`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md),
fetched 2026-11-04 (local copy: `.preview/contributing.md`).

Submission target: **`Altermoe/dsh-model-logos`**, public since 2026-11-04 (GitHub
`created_at` 2026-11-04T07:51:14Z) and carrying the `dsh-plugin` topic. Audited tree: the
0.5.0 changes (vendor/model picker groups, pinned official-vector artwork, ranked icon
order, `assets/icon-180.png`, `screenshots.json`, version 0.5.0) plus the listing metadata,
`LICENSE` and README install section recorded in §3.

Submission pull request: **#11938**, opened 2026-11-04 on
[`awesome-dsh-plugin/awesome-dsh-plugin`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/11938).
The repository is under the 1-day age bar until 2026-11-05T07:51Z, so the Submission gate is
expected to report that one failure until the re-check workflow re-runs the open PR.

## 1. The entry

One file, `data/plugins/Altermoe__dsh-model-logos.yml`. One PR, no other files, and no hand
edits to the generated `README.md` / `README.zh.md`.

```yaml
url: https://github.com/Altermoe/dsh-model-logos
name: Altermoe/dsh-model-logos
category: ui
description:
  en: 'Shows brand logos beside model and provider names and lets you replace them with your own images or animations. Just look at my chonky fish.'
  zh: '在模型和提供商名称旁显示品牌图标，也能换成自己的图片或动图。——「给你看看我家大肥鱼！」'
icon: https://raw.githubusercontent.com/Altermoe/dsh-model-logos/main/assets/icon-180.png
# tarball: https://github.com/Altermoe/dsh-model-logos/releases/latest/download/dsh-model-logos.tgz
```

**This block is the target copy, not the live source.** The card text that dshmarket renders
comes from the `description` field of the upstream entry in awesome-dsh-plugin; changing this
document (or `package.json`, or `locale/*.json`) leaves every card unchanged. §9 records the PR
that moves the live copy.

Field notes:

- `url` matches the public repository exactly, including owner casing; CI fetches
  `package.json` from it.
- `category: ui` — the section that already holds the closest neighbours
  (`zhangyongshuai56-hub/dsh-model-picker-brand`, `ttmouse/dsh-model-picker`,
  `anonamerjaxon-dev/dsh-model-grid`). `model` is the plausible alternative (Models & Providers);
  the contributors' doc says a near miss is re-filed by a maintainer, not rejected.
- `description.en` is the only required description, one line ending with a period. It contains
  no `: ` (a colon would need quoting) and deliberately claims no counts and no version — the
  artwork set and the package version both move, and the review counts any number against the code.
- `description.zh` is optional; it is included. The settings-navigation glyph ships with the
  plugin, but the entry does not enumerate it: the descriptions cover the marks and the picker.
- The descriptions are single-quoted, as in `Altermoe__dsh-onedev.yml`; needs no escaping either
  way, but the list's entries are consistently quoted.
- `icon` must be a GitHub-hosted **raster** image; the repo's `icon.svg` is refused. It points at
  `assets/icon-180.png` (180×180 PNG, committed; the same mark as `icon.svg`), which is also the
  DSH manifest `"icon"` used by the Plugins page. Do not point it at `docs/preview*.png` — those
  are full screenshots, not a 96 px tile.
- `tarball` is optional and only becomes valid once a release carries the asset. Keep the asset
  name version-free with `latest/download/` (as above), or pin the release tag and then a
  versioned filename is fine. The entry itself carries no version.

## 2. Requirements — status per requirement

| Requirement (contributing.md)                                       | Status             | Evidence / action                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dsh.bundle` manifest in `package.json`                             | satisfied          | `package.json` → `dsh.bundle.patch: "./cordis.patch.yml"`. Not a `dsh.client`-only submission, which is the usual rejection reason.                                                                                                                                         |
| `cordis.patch.yml` next to `package.json`                           | satisfied          | Root file inserts host entry `id: dsh-model-logos`, `name: dsh-model-logos`.                                                                                                                                                                                                |
| Real, working code, not a placeholder                               | satisfied          | `src/**` (TypeScript sources), `test/**`, `scripts/**`; `client.js` / `index.js` are generated, git-ignored build output.                                                                                                                                                   |
| Repo at least 1 day old                                             | **waiting**        | GitHub reports `created_at` 2026-11-04T07:51:14Z, so the bar is met at 2026-11-05T07:51Z. The local history starts 2026-10-27, but CI reads the GitHub creation date. The re-check workflow re-runs open PRs automatically once they age in — no push is needed.            |
| Actively maintained                                                 | satisfied for now  | Latest commit 2026-11-04; keep it true after submission.                                                                                                                                                                                                                    |
| Add the `dsh-plugin` GitHub topic                                   | satisfied          | Added 2026-11-04 (`gh repo edit --add-topic dsh-plugin`).                                                                                                                                                                                                                   |
| Description states what the plugin does, no superlatives            | satisfied by draft | Claims checked against `src/`: composer label (`src/client.ts`), Settings decoration (`src/decorate.ts`), picker and settings page (`src/picker.ts`, `src/section.ts`), persistence (`src/overrides.ts`, `src/host.ts`), navigation glyph (`src/nav-icon.ts`).              |
| Description must be accurate (checked against code)                 | satisfied by draft | Same evidence; the draft omits counts and version on purpose, and the navigation glyph (`src/nav-icon.ts`) is chrome that the descriptions do not enumerate. Re-check if the entry or the feature set changes before submission.                                            |
| Category matches what the plugin does                               | chosen             | `ui`; rationale in §1.                                                                                                                                                                                                                                                      |
| Not a meta-package                                                  | satisfied          | Ships its own behaviour: label slot, Settings decorator, combobox, picker, settings page, host `Config`. It is not a dependency list.                                                                                                                                       |
| Dependencies resolve to upstream                                    | satisfied          | Only runtime dependency is official `@deepseek-ai/schemastery`; nothing re-uploaded.                                                                                                                                                                                        |
| Icon is a GitHub-hosted raster image                                | satisfied          | `assets/icon-180.png` (180×180 PNG) is committed; `package.json` declares `"icon": "assets/icon-180.png"` and the entry points at its GitHub raw URL.                                                                                                                       |
| Screenshots, 1–8 images (optional, recommended)                     | satisfied          | `screenshots.json` at the repo root lists `docs/preview-showcase.png`, `docs/preview-motion-studio-demo.png`, `docs/preview-custom-icon-demo.png`, `docs/preview-playback-settings.png`, `docs/preview-settings.png`, and `docs/preview-composer.png` (6 of the 8 allowed). |
| npm package (optional)                                              | not published      | Listing does not require it. `package.json` declares `repository`, so the publish is linked rather than unattached; the repo-side prep in §4 is done and only the manual publish is left (§5).                                                                              |
| One PR, at most 3 entries, one yml file, only its own entry touched | manual             | This submission adds one entry and nothing else.                                                                                                                                                                                                                            |
| Repo is public and installs with `dsh plugin add`                   | **partially**      | The repo is public and `main` carries the manifest and `prepare` build. A clean-profile install (`dsh plugin --profile web add github:Altermoe/dsh-model-logos`) still has to be verified by hand before or during review (§5).                                             |

## 3. Repo-side changes still open

These are repository changes, not PR-to-the-list work; none are required for the yml itself. The
only file this audit adds is this document (`docs/awesome-plugin.md`); it is not part of the
submission PR.

1. **`LICENSE`** — done in this tree: MIT, `Copyright (c) 2026 Altermoe`, matching
   `package.json`'s `"license": "MIT"`.
2. **README install section** — done in this tree: both READMEs now document
   `dsh plugin --profile web add github:Altermoe/dsh-model-logos` before the local
   `plugin_manager ... install_bundle` path, including the source-install build requirement.
3. **Publish path** — done in v0.5.0: the [`v0.5.0` release](https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.5.0)
   carries the prebuilt `dsh-model-logos.tgz` asset (version-free name, so a
   `latest/download/` URL cannot rot), and both READMEs document that install path. The npm
   package is published as well — `0.5.0` on 2026-11-07 and `0.6.0` on 2026-11-11 (§8) — so
   `dsh plugin --profile web add dsh-model-logos` is the primary install path.

## 4. npm, `repository`, and the metadata proposal

Listing is unaffected by npm; publishing only adds a download count. If the package **is**
published, its `repository` field must point back at the repository listed in the entry, or the
two are not linked.

Current state: `repository`, `homepage`, `bugs` and `author` are declared alongside
`keywords` and the DSH manifest `icon` (`assets/icon-180.png`, the Plugins-page artwork rather
than npm metadata); the `private` flag is gone; `license: MIT` with a matching `LICENSE` file.
`private: true` used to make `npm publish` refuse; it never affected `dsh plugin add` from GitHub.

The declarations, for the record:

```jsonc
  "author": "Altermoe <kuroneko7520@outlook.com>",
  "repository": { "type": "git", "url": "git+https://github.com/Altermoe/dsh-model-logos.git" },
  "homepage": "https://github.com/Altermoe/dsh-model-logos#readme",
  "bugs": { "url": "https://github.com/Altermoe/dsh-model-logos/issues" },
```

Done in this tree (publication is prepared, not executed): `"private": true` is removed and
`"publishConfig": { "access": "public" }` is declared (the name is unscoped, so that is
optional). `"prepublishOnly": "pnpm run guard:release-branch && pnpm run verify"` refuses any
checkout that is not `main` and then runs the full gate before every publish, and
the tarball carries the generated `client.js` / `index.js`, so an npm install needs no local
build. The LICENSE file exists. Keep `pnpm-lock.yaml` untouched for these metadata-only fields:
none of them change the dependency graph, so `pnpm install --frozen-lockfile` stays valid.
The name `dsh-model-logos` is owned on the public registry (0.5.0 since 2026-11-07) and the
sole runtime dependency `@deepseek-ai/schemastery` is published there too.

**`@deepseek-ai/schemastery` and peerDependencies.** The contributing doc _recommends_ declaring
official `@deepseek-ai/*` packages as `peerDependencies`, not `dependencies`, and warns that a
peer range without an explicit prerelease branch silently excludes prerelease builds. This repo
currently has `"@deepseek-ai/schemastery": "^3.18.5"` as a real dependency because `src/host.ts`
imports it and the build keeps it external (`scripts/build.ts`); `docs/architecture.md` records
that the Host resolves it from this package's dependencies. Risk of moving it:

- peer-only assumes the target DSH profile already provides `schemastery` at a compatible version;
  if it does not, the host half fails to load and the settings namespace disappears (icon
  overrides stop saving), which is worse than a dependency.
- a peer range with no prerelease branch (`>=3.18.5 <4.0.0-0`) would silently exclude a
  prerelease `schemastery` if the target harness ships one; an explicit `||` branch would need the
  actual tuple from the target harness, not a guess.
- a dependency → peer move changes the lockfile importer, so the lockfile must change in the same
  commit and the Lead must run the gates.

Recommendation: leave it in `dependencies` unless a clean-profile test proves the host provides
it. The peer-declaration item is "recommended" and not CI-checked; installability comes first.

**DSH compatibility.** The host and dshmarket read the top-level `engines.dsh` range
`>=0.3.0-rc.1 <0.5.0-0` from `package.json`. The 0.3.x line
provides the Models settings markup, catalog badges and `remote.models.catalog()`
API. DSH 0.4.x adds auxiliary selectors and a Team indicator. The Edge
matrix covers both `0.4.0-alpha.1` and `0.4.0-rc.1`.

dshmarket reads the requirement from the npm `latest` manifest (the catalog entry's `npm`
name), so the updated declaration reaches the Discover card and the install preflight
after the next npm release carries it. Nothing in
the listing's yml needs to change; the catalog's `version` follows npm on its daily refresh.

**Tarball instead of npm.** Source install executes `prepare` (`simple-git-hooks && pnpm run
build`): Node ≥ 24.22.2, pnpm, devDependencies and the storefront's build approval. To skip that
path, publish to npm (preferred) or attach a prebuilt tarball — **done in v0.5.0**:

1. `pnpm run build` then `pnpm pack`; `client.js` and `index.js` are in the `files` array, so the
   `.tgz` carries the built artifacts.
2. Attach it to a GitHub release as `dsh-model-logos.tgz` (version-free asset name) — `latest/download/`
   takes the filename literally, so a version in the name 404s at the next release. The asset is on
   [`v0.5.0`](https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.5.0); the entry's
   `tarball:` line stays commented out until a listing update is worth a fresh PR (§8).

## 5. Manual steps (human only)

1. Create the public GitHub repository and push `main`; keep `main` as the default branch (the
   `icon` URL assumes it). — **done 2026-11-04**: `main` is the default branch and `origin/main`
   tracks the local `main`.
2. Add the `dsh-plugin` topic to the repository. — **done 2026-11-04**.
3. Land the remaining repo-side items in §3 (LICENSE and the README install command) through the
   normal gate workflow. — **done in this tree**.
4. Wait until GitHub reports the repository as at least 1 day old. CI measures creation, not
   commits; the gate refreshes itself on open PRs, so an early submission is not fatal. — **met**:
   the repository was created 2026-11-04T07:51:14Z.
5. Verify installation on a clean profile: `dsh plugin --profile web add
   github:Altermoe/dsh-model-logos`. If that fails on the build step, publish npm or attach the
   tarball first and test that path. — **still open**; the prebuilt tarball (§8) is the documented
   path that skips the build.
6. Optional: publish to npm (only after §4 metadata and `private` are handled) or cut the
   tarball release and uncomment `tarball:`. — **done**: the tarball release shipped in v0.5.0
   (§8), and `pnpm publish` published `0.5.0` on 2026-11-07 and `0.6.0` on 2026-11-11.
7. Fork `awesome-dsh-plugin`, add exactly `data/plugins/Altermoe__dsh-model-logos.yml` with the
   values in §1, commit that one file, open the PR. Do not edit `README.md` / `README.zh.md` and
   do not regenerate them for the PR. Committing a locally regenerated README is accepted only
   if it matches the data source. — **done 2026-11-04**: PR
   [#11938](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/11938) adds exactly
   `data/plugins/Altermoe__dsh-model-logos.yml` on branch `add-dsh-model-logos` of the existing
   fork `Altermoe/awesome-dsh-plugin`, created from a fork main synced to upstream. — **merged
   2026-11-05T17:09Z**: the entry is live upstream and the generated README lists the plugin.
   Later copy or category changes are a fresh one-file PR against the same entry (§9); they do
   not reopen this submission.
8. If a maintainer applies `held: author`, push the fixes to the same branch and leave one
   comment describing them; do not open a new PR. — not applicable; the PR merged without the label.

## 6. Open questions for the Lead

- Clean-profile install: does `dsh plugin --profile web add github:Altermoe/dsh-model-logos`
  succeed end to end (build approval, Node/pnpm availability)? Not yet tested by hand; the prebuilt
  tarball (§8) is the documented path that skips the build.
- npm publish is the only remaining step: the repo-side prep in §4 is done, but the actual
  `pnpm publish` still needs an authenticated npm account (and 2FA). Nothing in the listing
  depends on it.
- Category `ui` vs `model`: `ui` is chosen because the two nearest entries live there; the
  contributors' doc treats a near miss as maintenance, not a rejection.

## 7. Related entries and duplicate-coverage risk

The review checks whether an entry is already covered. Honest positioning below; the description
in §1 is written to carry the differentiator without claiming novelty.

| Entry                                                                                                          | What it covers                                                                                                                     | Relation to this plugin                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `zhangyongshuai56-hub/dsh-model-picker-brand` (`ui`)                                                           | Provider logos and model IDs on the same `conversation.input.model.label` slot; 22 marks; letter monogram fallback. Composer only. | Closest neighbour and the real duplicate-coverage question. Overlap is the composer picker. No Settings → Models decoration, no add-provider combobox, no per-model override picker, no settings page. |
| `koliy82/dsh-rustvy` (`model`)                                                                                 | Vendor marks in the model picker plus mirrored catalog sync.                                                                       | Composer surfaces only; no Settings → Models, no overrides.                                                                                                                                            |
| `prgrmrwy/dsh-sidebar-session-provider-icon` (`ui`)                                                            | Provider + model icons in sidebar session rows.                                                                                    | Different surface; same "provider + model mark" idea.                                                                                                                                                  |
| `ttmouse/dsh-model-picker`, `anonamerjaxon-dev/dsh-model-grid`, `ArcaneOrion/dsh-model-selector-search` (`ui`) | Replace or restyle the model picker itself.                                                                                        | Ours decorates the shipped picker in place instead of replacing it.                                                                                                                                    |

`docs/prior-art.md` has the fuller survey (including the composer-icon competitors that are not on
the list) and the one-line differentiator: Settings → Models coverage, model-level matching, and a
per `provider + model` override picker persisted in the DSH settings document.

## 8. Release record

- **v0.5.0** (2026-11-06) — first tagged release: annotated tag `v0.5.0` on `main`, published as
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.5.0>. The tag and the release name the
  same version as `package.json`.
- The release carries `dsh-model-logos.tgz`, packed from the tagged tree with `pnpm pack`. `client.js`
  and `index.js` are in the `files` array, so the tarball is a prebuilt install that needs no
  `prepare` build; `assets/`, `screenshots.json` and both READMEs travel with it. The release notes
  record the asset's SHA-256.
- Gates on the tagged tree: `pnpm run verify` (73 tests, build + artifact freshness), `pnpm run
  verify:dom` (55/55 assertions), `pnpm run verify:live` (the running GUI served this exact bundle),
  plus the `CI` workflow on the pushed `main` commit.
- **No listing re-push is required for v0.5.0.** The merged entry carries no version, its description
  still matches the released feature set, and its icon and screenshots are fetched from `main`. The
  only optional follow-up is adding `tarball:` to the entry (§4) so storefronts offer the prebuilt
  package instead of the source build — a new one-file PR touching only our own entry, left unopened
  until it is worth the maintainers' review time.
- **npm publication prepared (2026-11-08)** — `private` removed, `publishConfig.access: public`
  and `prepublishOnly: pnpm run verify` added; both READMEs now lead with the npm install command
  and carry the maintainer publish steps. Version stays `0.5.0` to match the `v0.5.0` tag. Not
  published yet: the manual `pnpm publish` is pending npm auth/2FA. — **published 2026-11-07
  17:48Z as `0.5.0`**, but from a tree _ahead_ of the tag: the publishable-package commits
  landed after `v0.5.0` was cut, so the registry tarball and the tag were not the same tree.
  v0.6.0 (§ below) is the first release where the version, the tag, the tarball and the registry
  entry are one commit.
- **v0.6.0** (2026-11-11) — the version bump, the annotated tag, the npm tarball and the release
  asset all name the same commit (`package.json` `0.6.0`, tag `v0.6.0` on `main`).
  npm: <https://www.npmjs.com/package/dsh-model-logos/v/0.6.0>; GitHub:
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.6.0>. The release carries the
  version-free `dsh-model-logos.tgz`, packed with `pnpm pack` from the tagged commit (same asset
  name as v0.5.0, so `releases/latest/download/dsh-model-logos.tgz` cannot rot), and the notes
  record the asset's SHA-256 next to the npm integrity. Gates on that commit: `pnpm run verify`
  (95/95 tests, lint 0 errors, build + artifact freshness), `pnpm run verify:dom` (89/89
  assertions), `pnpm run verify:live` (the running GUI served `rev=03054869bb7f`, 230,756
  bytes) and the `CI` workflow on the pushed `main` commit. No listing re-push: the merged entry
  carries no version and the catalog follows npm on its daily refresh.
- **v0.7.0** (2026-11-12) — custom and animated icons. `package.json` `0.7.0`, the annotated tag
  `v0.7.0`, the npm tarball and the release asset all name the tagged commit. npm:
  <https://www.npmjs.com/package/dsh-model-logos/v/0.7.0>; GitHub:
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.7.0>. This line bumped the version
  in its custom-icon feature commit (`0339932`) instead of in a release commit, because the 0.6.0
  registry entry was already published when the work started; the release commit therefore changes
  only this record and the `docs/engineering.md` verification log. The release carries the
  version-free `dsh-model-logos.tgz`, packed with `pnpm pack` from the tagged commit (same asset
  name as v0.5.0 and v0.6.0, so `releases/latest/download/dsh-model-logos.tgz` cannot rot), and the
  notes record its SHA-256 next to the npm integrity. Gates on that commit: `pnpm run verify`
  (153/153 tests, lint 0 errors, 59 artwork keys, build + artifact freshness), `pnpm run
  verify:dom` (141/141 assertions), `pnpm run verify:live` (the running GUI served
  `rev=59019b6cbe2c`) and the `CI` workflow on the pushed `main` commit. No listing re-push: the
  merged entry carries no version and the catalog follows npm on its daily refresh.
- **v0.8.0** (2026-11-19) — the single-stage motion studio. `package.json` `0.8.0`, the
  annotated tag `v0.8.0`, the npm tarball and the release asset all name the tagged commit.
  npm: <https://www.npmjs.com/package/dsh-model-logos/v/0.8.0>; GitHub:
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.8.0>. This line also ships the
  interactive release scripts (`pnpm run release` / `release:dry-run`), which perform the
  procedure below; the version bump sits in this release commit as the procedure requires. The
  release carries the version-free `dsh-model-logos.tgz`, packed with `pnpm pack` from the tagged
  commit (same asset name as v0.5.0–v0.7.0, so
  `releases/latest/download/dsh-model-logos.tgz` cannot rot), and the notes record its SHA-256
  next to the npm integrity. Gates on that commit: `pnpm run verify` (188/188 tests, lint 0
  errors, 59 artwork keys, build + artifact freshness), `pnpm run verify:dom` (156/156
  assertions), `pnpm run verify:live` (the running GUI served `rev=38380650d84d`) and the `CI`
  workflow on the pushed `main` commit. No listing re-push: the merged entry carries no version
  and the catalog follows npm on its daily refresh.
- **Release procedure from v0.6.0 on** — one commit per release that changes only the
  `version` field plus this record and the `docs/engineering.md` verification log; push `main`,
  tag `v<version>` on that commit, `pnpm publish --access public` (the `prepublishOnly` gate
  re-runs), then pack the same tree and attach it to the release with the SHA-256 in the notes.
  Releases are cut from `main` only: the scripts treat the branch as a constant and re-check it
  before every mutating step, and the `prepublishOnly` guard refuses a bare `pnpm publish`
  elsewhere.
  The npm version, the tag and the asset must agree; a bump published from a later tree is not
  a release. A line whose version bump already sits in an earlier commit (0.7.0) still releases
  from the tagged commit: the release commit carries the record, and the tag, the npm version
  and the asset name that commit.
- **v0.9.0** (2026-12-03) — the expanded brand catalog and the locked release path. `package.json`
  `0.9.0`, the annotated tag `v0.9.0`, the npm tarball and the release asset all name the tagged
  commit. npm: <https://www.npmjs.com/package/dsh-model-logos/v/0.9.0>; GitHub:
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.9.0>. This line adds 37 distinct
  local-inference and Hugging Face model-family marks (110 artwork keys, up from 59), splits the
  brand picker into vendor and model tabs, restores the 22px model seat beside the model-ID input
  on the 0.2.2-alpha.3 row markup, documents two example custom icons, and locks every release
  path (both interactive scripts and a bare `pnpm publish`) to `main`. The release carries the
  version-free `dsh-model-logos.tgz`, packed with `pnpm pack` from the tagged commit (same asset
  name as v0.5.0–v0.8.0, so `releases/latest/download/dsh-model-logos.tgz` cannot rot), and the
  notes record its SHA-256 next to the npm integrity. Gates on that commit: `pnpm run verify`
  (215/215 tests, lint 0 errors, 110 artwork keys, build + artifact freshness), `pnpm run
  verify:dom` (163/163 assertions), `pnpm run verify:live` (the running GUI served
  `rev=f21815f409b8`) and the `CI` workflow on the pushed `main` commit. No listing re-push: the
  merged entry carries no version and the catalog follows npm on its daily refresh.
- **v0.10.0** (2026-12-05) — icon appearance and the picker redesign. `package.json`
  `0.10.0`, the annotated tag `v0.10.0`, the npm tarball and the release asset all name the
  tagged commit. npm: <https://www.npmjs.com/package/dsh-model-logos/v/0.10.0>; GitHub:
  <https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.10.0>. This line adds
  per-icon appearance controls (tile or transparent background, brand or adaptive
  grayscale colour, three display sizes, and per-mark overrides chosen from a searchable
  scope menu), optical sizing for the built-in glyphs, a dedicated **Custom** tab in the
  icon picker, a **Default / Custom** switch and manual model pairs on the Model icons
  page, and a compact composer trigger that keeps the current model's mark when the
  label is folded; the generated preview sheets were refreshed to match. The release
  carries the version-free `dsh-model-logos.tgz`, packed with `pnpm pack` from the tagged
  commit (same asset name as v0.5.0–v0.9.0, so
  `releases/latest/download/dsh-model-logos.tgz` cannot rot), and the notes record its
  SHA-256 next to the npm integrity. Gates on that commit: `pnpm run verify` (218/218
  tests, lint 0 errors, 110 artwork keys, build + artifact freshness), `pnpm run
  verify:dom` (218/218 assertions), `pnpm run verify:live` (the running GUI served
  `rev=87a8d30c5166`) and the `CI` workflow on the pushed `main` commit. No listing
  re-push: the merged entry carries no version and the catalog follows npm on its daily
  refresh.
- **v0.10.1** (2026-12-14) — [npm](https://www.npmjs.com/package/dsh-model-logos/v/0.10.1)
  and [GitHub](https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.10.1).
  **Requires DSH `>=0.3.0-rc.1 <0.4.0-0`.** Users on DSH 0.2.x should stay on
  v0.10.0. The model picker now refreshes account-only models when credentials or
  hosts change and shows localized provider badges. In Settings, icons follow the
  correct provider and leave the host's validation and disabled controls intact.
  The release notes include the SHA-256 of `dsh-model-logos.tgz` and the npm
  integrity value. The existing marketplace entry follows npm automatically.
- **v0.11.0** (2026-12-24) — [npm](https://www.npmjs.com/package/dsh-model-logos/v/0.11.0)
  and [GitHub](https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.11.0).
  This release adds support for DSH `0.4.0-alpha.1` alongside `>=0.3.0-rc.1 <0.4.0-0`.
  On that alpha, model icons now appear in the default auxiliary model selector
  and the task menus in Plugins. The compact composer keeps the Team icon.
  Users can assign Basalt to a local provider while keeping each model's own icon.
  Qwen, Kimi and MiniMax have updated brand colors.
- **v0.11.1** (2026-12-28) — [npm](https://www.npmjs.com/package/dsh-model-logos/v/0.11.1)
  and [GitHub](https://github.com/Altermoe/dsh-model-logos/releases/tag/v0.11.1).
  DSH `0.4.0-rc.1` can now load the plugin. The supported range is
  `>=0.3.0-rc.1 <0.5.0-0`, including the 0.4 prereleases. The model icons
  and user settings are unchanged.

## 9. Updating the listed copy

Every storefront card — [dshmarket](https://github.com/dsh-market/dsh-market), the
[awesome-dsh-plugin](https://awesome-dsh-plugin.com/p/Altermoe/dsh-model-logos/) pages, and the
market index published as `dsh-plugin-catalog` — renders the `description` object of the
upstream entry.
Nothing in this repository feeds it. dsh-market's own README says the market application is the
renderer rather than the catalog, asks plugin authors not to open entries there, and its site
build mirrors `awesome-dsh-plugin.com/plugins.json` into `data/market-index.json`. A PR against
dsh-market therefore cannot change a card.

The first submission was [#11938](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/11938)
(merged 2026-11-05). The commits that shortened the copy (`602a685`) and added the fish sign-off
(`b605b80`) on 2026-12-03 changed only this document, so the live card kept the original long
text — which is why it still looked unchanged. The corrected copy from §1 went upstream in
[PR #21523](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/21523), opened
2026-12-07, again a one-file diff touching only our own entry. Until a maintainer merges it and
the site rebuild lands, dshmarket keeps the old text.

Update procedure, under the same rules as §5 item 7 but scoped to our file:

1. Sync the fork's `main` with `awesome-dsh-plugin/awesome-dsh-plugin` and branch from it; a
   stale fork is the usual reason a description PR carries unrelated entries.
2. Edit only `data/plugins/Altermoe__dsh-model-logos.yml`. `description.en` is required,
   `description.zh` is optional; keep one line per language, single-quoted, ending with a
   period, and claim nothing the code cannot back — no counts, versions or superlatives.
3. Commit, push the branch to `Altermoe/awesome-dsh-plugin`, and open one PR. Do not edit the
   generated `README.md` / `README.zh.md`; the maintainers regenerate them on merge, and a
   hand-regenerated README is the common cause of a stuck PR.
4. After merge nothing else is required: the push triggers the site build, which refreshes
   `plugins.json`, `index.json` and the published `dsh-plugin-catalog`, and the in-app market
   re-fetches `plugins.json` on every open. Until that rebuild lands, a card can still show the
   previous text.

The next copy change follows the same loop: update §1 first, then send the one-file PR and record
its number and outcome here. Editing only this document is a no-op for the marketplace.
