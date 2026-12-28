# dsh-model-logos

> 中文版：[README.zh.md](README.zh.md)

Brand marks for the models you actually use — shipped artwork, your own images,
and animated icons — a small plugin for the DeepSeek Harness (DSH) Web GUI.

![DeepSeek, Qwen, OpenAI and Google on light and dark surfaces, showing background and color options and a 20px comparison of original and optical sizing](docs/preview-appearance.png)

## Why icons?

A model picker used to be a short list. Today it is a crowd: DeepSeek, GPT, Claude,
Gemini, Qwen, GLM, Kimi, Doubao, Llama, Mistral… all rendered as the same grey
text. Reading every name is how you find the one you want; recognising a mark is
how you find it without reading. That is the whole case for icons: they move a
choice from recall to recognition.

The place it matters most is the model button in the composer — the control you
look at right before sending a message. The interface answers "which model is
this?" with a string of words. A mark answers it in one glance, the same reason a
phone's home screen is not a list of app names. Model names that differ by a suffix
are also easy to mix up, and the mark catches the mistake before you send.

At the default size, the mark is 20px beside the 13px label and 16px in the
compact button. [Composer buttons and model menu on light and dark surfaces](docs/preview-composer.png)

Settings → Models makes the point even more plainly. Provider rows show a route id
such as `anthropic` or a display name, the add-provider dropdown lists more of the
same ids, and the model editor is a grid of text inputs. A logo gives every row a
shape you can find without decoding the text, and lets you choose a channel by
sight instead of by spelling.

There is a second, quieter idea in the plugin: **a model can have two brands.** The
_vendor_ is the channel that serves it — OpenRouter, Volcengine, a local relay. The
_model_ is the thing you are talking to — Claude, Qwen, DeepSeek. On an aggregator
row those are two different answers, so they get two different marks, and the
plugin is careful never to pass one off as the other.

## What it looks like

Each provider row and editor title in Settings → Models reserves a mark seat,
22px wide at the default size. Official channels display their vendor mark.
Hand-declared providers start with an empty seat. **Click the seat to choose the
provider's icon.** Each model row has its own seat for the mark or a clickable
dashed placeholder. The add-provider combobox shows logos, and the plugin has
its own entry in the Settings navigation.

The verification harness renders these examples from the shipped page markup.
[Settings → Models](docs/preview-settings.png) · [Icon picker](docs/preview-picker.png)

## What you get

- **The composer and the model picker** — the current model's mark in the composer
  button, on the current model at the top of the picker, and on every option row.
  When the composer runs out of room for text, the compact button uses the same
  model's mark and falls back to the built-in symbol if no mark is set.
  In Team mode the compact button keeps the Team icon. The expanded button
  shows the model mark and Team icon together.
  Clicks, search, check marks and reasoning-effort labels stay with the built-in
  selector. The label shows the model name and any localized badge supplied by
  the host catalog.
- **Settings → Models** — every provider row and provider editor title keeps a
  reserved mark seat: the vendor logo on official channels, empty width on
  hand-declared ones. That seat is a button: clicking it opens the icon picker in
  provider mode, so the vendor icon is configurable exactly like a model's. Every
  model row begins with a model icon in its reserved seat (the seat shows a
  dashed placeholder until an icon is resolved), and a
  logo-bearing combobox replaces the native add-provider `<select>` (the native
  select stays underneath as the source of truth). Both seats are in the DOM before
  the dialog's first paint — the decorator runs from the DOM observer's callback,
  ahead of layout, not from a timer — so reopening Settings never shows an un-seated
  row that then jumps sideways.
- **Auxiliary models in DSH 0.4.x** — the default selector in Settings
  and the task selectors in Plugins show the selected model's icon. Their menus
  show icons for uniquely identifiable models. Automatic and inherited choices
  keep their original labels, as do the reasoning levels.
- **A Model icons page** — provider and model rows show the current icon on the
  left and an equal-width **Default / Custom** control on the right. Select
  **Default** to restore automatic detection. The list also includes models from
  the Host's live catalog, such as models from a signed-in DeepSeek Account.
  Use **Manual pair** to assign an icon to a model outside the catalog. To remove
  that assignment, select **Default** on its row under **Manual overrides** and
  confirm.
- **A picker you can always reach** — click a model's icon or a provider's mark seat
  in Settings → Models, or select **Custom** on the Model icons page. **Custom**
  opens the picker even when already selected. Choose an icon to apply it, or click
  outside the dialog or use its close button to keep the current icon. The same
  dialog lets you create, rename and delete custom icons.
- **Animated custom icons** — any custom icon can loop. The editor samples a GIF,
  WebP, APNG, AVIF or short video into a sprite atlas and plays it on the surfaces
  you choose, with a poster fallback. See [Animated icons](#animated-icons).

Everything else is added around the existing interface, and disabling the plugin
removes the decoration and puts the page back as it was.

## Choosing an icon

In **Settings → Model icons → Icon appearance**, choose a background (tile or
transparent), color (brand colors or adaptive grayscale), and size (small, default,
or large). The defaults are a tile, brand colors and default size. Select a built-in
mark in **Edit scope** to override its background or color everywhere it appears.
Each setting can independently return to **Use global setting**. Size applies
globally. The compact composer button keeps the same click target at all three sizes.

If the transparent DeepSeek whale looks small next to Qwen, switch **Optical sizing**
from **Original proportions** to **Optimize per icon** under **Global defaults**.
The composer, model menu and Settings lists then scale each built-in glyph according
to its shape and padding. This works with all three sizes and either background.
Custom images keep the crop you saved.

Models are matched automatically first — a best-guess "initial" icon from the model
id and name, then from the provider. That is a useful default, not a rule, and every
model can be overridden:

- **Auto** — go back to the automatic choice;
- **No icon** — show no brand mark for that model;
- **Letter icon** — a deterministic colour tile made from the name, for local or
  exotic models that should look intentional rather than pretend to be a brand;
- **Vendor icons** — the company or channel mark (Anthropic, Google, Alibaba,
  OpenRouter, LM Studio, Strata, vLLM, Xinference, …);
- **Model icons** — the model family (Claude, Gemma, Qwen, LongCat, OLMo, LFM, …).

**The provider's icon is configurable too.** Click the mark seat beside a provider
name in Settings → Models or select **Custom** on a provider row of the Model icons
page to open the picker in provider mode. Pick a vendor mark, a letter tile or the
**No icon** option, or restore automatic detection. Hand-declared providers such
as relays and local servers can use the same bundled or custom icons.

For a local Basalt server, search for **Basalt** on the **Vendors** tab and
select its icon manually. The models it serves keep their own icons.

**Custom icons.** Open the **Custom** tab. Its `+ New` cell opens an editor where
you name the icon, pick a local image, and pan/zoom it inside a square viewport
before saving a 128×128 square. The cropped PNG (WebP when it
would exceed the payload budget) is stored in the DSH settings document's
`customIcons` field, and an override references it as `custom:<id>` — the same
document as `modelIcons` / `providerIcons`, so the icons travel with the rest of the
user settings instead of a browser-local store, and no network request is made. The
custom icon has a rounded-square silhouette with a 6/24 corner
radius that scales with the box, so it rounds by 5px at 20px, 5.5px at 22px and 9px
at 36px. A custom icon works for any model or provider. Use the pencil on its
card to rename it or the trash button to delete it directly from the picker. The
rename editor also offers **Delete**. Both delete actions ask for confirmation,
then clear every reference in one write so the affected providers and models
return to automatic icon selection. The editor's **Motion** tab turns an animated
source into a looping icon. See [Animated icons](#animated-icons).

Cropping and framing use the MIT-licensed
[react-easy-crop](https://github.com/ValentineH/react-easy-crop) rather than a
hand-rolled drag box. Limits: 40 custom icons, 24-character names and 12 MB source
images; the whole custom-icon document is capped at 3 MiB.

Two real exports — one static 128×128 PNG and one 24-frame animated WebP with its
atlas — live in [`examples/custom-icons/`](examples/custom-icons/), together with
the exact `customIcons` block and step-by-step import notes. They are copied from a
profile, not redrawn for the docs.

[Custom icon editor with square crop and zoom](docs/preview-custom-icon-demo.png)

Provider overrides live in `providerIcons`, model overrides in `modelIcons`, and
user-created icons in `customIcons`, so none of them collide; a provider override
wins over the official channel table, and an unknown channel still falls back to its
deterministic letter tile.

Switch between **Vendors**, **Models** and **Custom** beneath the search field. The
picker opens on the tab for the saved icon when available. The default tab is
**Vendors** for providers and **Models** for models. Search filters all three tabs,
and each tab shows its match count. Some companies and their models share one graphic
(DeepSeek, Mistral, MiniMax). These marks appear in the model group and the vendor
channel rows reuse the same artwork. Anthropic and Claude, Google and Gemini,
Alibaba and Qwen, and ByteDance and Doubao each have distinct marks in the picker.

Vendor and model marks are ordered by measured online prominence. A reproducible
snapshot combines GitHub, npm, Wikipedia, Hugging Face and Bilibili signals.
The method and raw numbers are in
[`docs/rankings.md`](docs/rankings.md).

Model overrides are pinned to a `provider + model` pair, so two providers serving a
same-named model can show different marks; provider overrides are keyed by the route
id alone. All of it lives in the DSH user settings document (the profile's
`cordis.patch.yml`) — `modelIcons`, `providerIcons`, `customIcons` (with each
icon's optional sampled `motion`), icon appearance and the `playback` policy — next to your other
preferences, not in localStorage, and with no network request involved.

## Animated icons

A custom icon does not have to stand still. Choose **Motion** in the editor and the
plugin accepts an animated GIF, WebP, APNG or AVIF, or a short MP4 / WebM video. It
decodes the source locally, samples at most two seconds into 4–24 frames, and
stores one horizontal sprite atlas next to the first-frame poster. Nothing is
uploaded and nothing is fetched at runtime; like every other mark, the animation
travels inside the settings document.

The example is a two-second crop of a longer dance GIF (20 frames at
10 fps). One canvas is the whole workspace: it
plays the sampled result, and **Source** swaps the same square for the crop surface
over the playhead frame — the wheel (or a trackpad pinch) zooms the crop, and the
gesture falls through to the dialog once the crop sits at its zoom limit. Dragging the
timeline or the playhead pauses playback for the gesture and resumes it when you let
go, and the sample and size meter settle once, after the drag — scrubbing never
re-encodes while the pointer is down. The timeline carries the clip's total length
and its own zoom, the strip under the frame slider jumps between sampled frames, and
the four studio previews (20 / 22 / 36 / 64 px) render at true size. The size
meter sits in a dock that stays in view next to Save: dragging the crop box only
re-crops confirmed frames, so the payload updates without re-decoding the clip. When
the sample is over budget, **Shrink automatically** walks a fixed quality →
frame-count → frame-edge ladder, reports what it changed and offers one-click undo —
the screenshot shows the result of that pass.

[Animated sample](docs/preview-motion-sample.gif) · [Motion studio with the sample loaded](docs/preview-motion-studio-demo.png)

Playback is a per-surface decision, set at the bottom of the Model icons page: the
composer label defaults to **always**, while Settings → Models, the Model icons
page and the icon picker default to **on interaction**; each can also be switched
off. Every surface honours the system's reduced-motion setting, and a motion icon
in the picker carries a small "动" badge so it stays recognisable while it is not
playing. [Per-surface playback settings](docs/preview-playback-settings.png)

The poster is always the fallback. An older client, a corrupted atlas or a
reduced-motion system draws the first frame instead of losing the icon, so a
motion icon is never worse than a still one. Sources may be up to 24 MB (animated
images) or 64 MB (videos); one atlas may not exceed 128 KiB.

## The honest cases

- **Vendor logos only exist for official channels.** A relay, a self-hosted server
  or a local URL has no vendor brand behind it, so it gets no vendor logo — an
  invented one would be a lie. The name seat is still reserved (empty) so rows line
  up, and every official channel has a mark, falling back to a deterministic letter
  tile for the obscure ones. That empty seat is clickable: the plugin will not
  invent a brand for you, but it will let you pick one.
- **A model with no confident match is not left blank.** The Settings row keeps a
  reserved icon seat in place and shows a dashed placeholder in it, always one click
  away from the picker — the name never jumps when the real mark arrives.
- **The model is still identifiable by name.** The compact button keeps the name
  in its tooltip and accessible label, and the picker shows it next to the mark.

## Install

Install the published package into a DSH profile. The npm tarball carries the
prebuilt `client.js` / `index.js`, so no local build, Node.js toolchain or build
approval is needed:

```sh
dsh plugin --profile web add dsh-model-logos
```

This checkout supports **DSH 0.3.x from 0.3.0-rc.1** and **0.4.x**,
including `0.4.0-alpha.1` and `0.4.0-rc.1`. DSH checks the installed package's
`engines.dsh` range (`>=0.3.0-rc.1 <0.5.0-0`) before loading it.

Alternatively, add the public repository directly. A source install builds the
plugin on your machine — the tracked `prepare` script runs `pnpm run build` — so
it needs Node.js ≥ 24.22.2 and pnpm, and the storefront asks you to approve the
build step once:

```sh
dsh plugin --profile web add github:Altermoe/dsh-model-logos
```

To skip that build without npm, download `dsh-model-logos.tgz` from the
[latest release](https://github.com/Altermoe/dsh-model-logos/releases/latest) and add the file:

```sh
dsh plugin --profile web add ./dsh-model-logos.tgz
```

A local checkout also installs through the Plugin Manager:

```
plugin_manager action=install_bundle target=<absolute path to this directory>
```

Then refresh the Web GUI page. The plugin appears in Plugins as **Model Logos** /
**模型 Logo**; disabling it removes the decoration and restores the plain interface.

## About the artwork

Each built-in mark is a self-contained 24×24 SVG with a separate rounded tile
and brand glyph. At the default size it appears at 20px in the composer label,
22px on Settings rows and 36px in the icon picker preview. All artwork ships
with the plugin.

The shapes are not redrawn by eye. They come from a pinned official vector set —
[`@lobehub/icons-static-svg`](https://github.com/lobehub/lobe-icons) 1.102.0 (MIT),
plus Simple Icons (CC0) for Xiaomi and DeepSeek's own whale from this app's Web front
end — and a checked-in import script fits them into the shared tile. A build check
compares the generated path data with the committed upstream files, so a mark can
only change by changing its source. A few exceptions are marked in the source: Radius
has no official mark, AWS keeps its official smile symbol because the full wordmark
is unreadable at icon sizes, and Xiaomi keeps the Simple Icons "mi". The offline
derivation script also builds the Zhipu / GLM Z, the Gemini aurora, Strata's
three bars and Basalt's hexagons from pinned sources in `reference/derived/`.

The catalog includes 64 vendor choices and 47 model choices. The December additions
include 38 distinct graphics and 14 model families that use their publisher's mark.
Each addition links to the source project or a Hugging Face model card.
[Catalog sources](docs/catalog-sources.md)

The marks that used to be most wrong were fixed at the source: Claude's irregular
solid burst, Ollama's front-facing llama and Doubao's official female figure replace
the old gear, left-facing silhouette and chat bubble. MiniMax's 2025 waveform and
Mistral's pixel-block M keep their corrected shapes. Brand logos are trademarks of
their owners and appear here only to identify the provider or model in use.

## Development

The toolchain requires Node.js ≥ 24.22.2 and pnpm (the exact version is pinned by
`packageManager`). `client.js` and `index.js` are generated build output — never edit
them by hand.

```sh
pnpm install          # dependencies; the prepare script also builds both artifacts
pnpm run build        # regenerate client.js + index.js after editing src/**
pnpm run verify       # full gate: types, lint, format, tests, artwork/rank checks, build, artifact check
pnpm run verify:dom   # drive the built client against every DSH fixture in headless Edge
pnpm run verify:dom --dsh-version 0.3.0-rc.1  # reproduce one CI job
pnpm run verify:host ../deepseek-harness/apps/cli  # optional smoke with a built DSH CLI
pnpm run preview      # generate the full design sheet in .preview/ and refresh the compact README image
pnpm run logo:check   # prove the checked-in marks match the pinned official vectors
pnpm run rank:check   # prove the picker order matches the committed ranking snapshot
```

### Publishing (maintainers)

The npm package is unscoped and public. `pnpm publish` runs `prepublishOnly`
(the full `verify` gate) and packs the generated `client.js` / `index.js`.
A release is one commit that changes only the `version`, the
`docs/engineering.md` verification log and the release record in
`docs/awesome-plugin.md` §8; the npm version, the tag and the release asset must
all name that commit.

Two interactive scripts under `scripts/` drive the flow. They never store or
print credentials: npm authentication is whatever pnpm itself can use (or an
`NPM_TOKEN` you export), and GitHub authentication is a `gh` login,
`GH_TOKEN` / `GITHUB_TOKEN`, or a token you type for that run only.

```sh
pnpm run release:dry-run    # rehearse: repository state, credentials, pack
pnpm run release            # gates, release commit, push, tag, publish, asset, GitHub release
```

`release:dry-run` publishes nothing; it validates the credentials, proves that
the asset packs, and prints the exact plan (add `--gates` to run the full gate
set as well). `release` asks before every mutating step, requires an interactive
terminal for npm's two-factor authorization (it prints the authorization link
and continues once you approve), and resumes with `--from <step>` after a
failure. Both honour `EDGE`, `DSH_WEB_URL` and the usual proxy variables from the
environment.

Both scripts are locked to `main`: the branch is a constant, not an option, and
it is re-checked before every mutating step (commit, push, tag, publish, pack,
GitHub release). `prepublishOnly` runs `pnpm run guard:release-branch` first, so
even a bare `pnpm publish` from another branch is refused before the gate runs.

The steps, if you prefer to run them by hand:

```sh
pnpm run verify                                     # gate on the exact release tree
git commit -am "chore: bump the version to X"       # version + release record
git push origin main
git tag -a vX -m "dsh-model-logos X" && git push origin vX
pnpm publish --access public                        # prepublishOnly re-runs verify
pnpm pack                                           # same tree → dsh-model-logos-X.tgz
gh release create vX dsh-model-logos.tgz --title "dsh-model-logos X" --notes-file notes.md
```

`pnpm pack` names the file `dsh-model-logos-<version>.tgz`; rename it to
`dsh-model-logos.tgz` before attaching it. That name is version-free on purpose: `latest/download/`
takes the filename literally, so a version in the name 404s at the next release.
Record its SHA-256 in the release notes.

Bump `version` and cut a matching annotated `v<version>` tag with its GitHub
release before publishing a new version (`v0.6.0`, `0.7.0`, ...). The tag and
the `package.json` version must agree, or the storefront and `dshmarket` show a
version that does not exist on npm.

Afterwards check `pnpm view dsh-model-logos version`, the release page, and verify a
clean-profile install with `dsh plugin --profile web add dsh-model-logos`.

The module map, contribution rules and the verification log are in
[`docs/engineering.md`](docs/engineering.md); the runtime contract and design
decisions are in [`docs/architecture.md`](docs/architecture.md).

## Related

- [`docs/prior-art.md`](docs/prior-art.md) · [中文版](docs/prior-art.zh-CN.md) — how
  this plugin relates to the other DSH icon plugins.
- [`docs/awesome-plugin.md`](docs/awesome-plugin.md) — listing metadata and the
  submission checklist.
