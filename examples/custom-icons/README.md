# Example custom icons

Two icons exported from a real DSH profile on 2026-12-02, kept in the repository
as working examples of both persisted custom-icon shapes.

**大肥鱼 — static.** `static.png` is a 128×128 PNG (29,098 bytes) and decodes to
the icon's 38,822-character `image` data URL:

![Static example](static.png)

**若不是你突然闯进我生活 — motion.** `motion-poster.webp` is the 128×128 poster
(5,122 bytes, a 6,855-character data URL); `motion-atlas.webp` is the 3,072×128
sprite strip (90,644 bytes, a 120,883-character data URL) — 24 frames at
`frameWidth: 128` and `fps: 29.13`:

![Motion poster](motion-poster.webp)

`custom-icons.yml` is the importable form: the exact `customIcons` mapping as it
was stored, including the per-icon `id` field. Every data URL there is
byte-identical to the decoded image files above, so the YAML is the canonical
copy and the images exist only for viewing and inspection.

The two ids are the original generated ids. They are stable and safe to keep: a
model or provider override references one as `custom:<id>`.

## Import

1. Open the profile's settings document:
   `~/.dsh/profiles/<profile>/cordis.patch.yml`.
2. Find the `dsh-model-logos` entry and merge the `customIcons` mapping into its
   `config` key. If the entry already has a `customIcons` map, add the two icon
   ids under it; do not add a second `customIcons` key. This file starts at the
   `customIcons` column, so re-indent every line by four spaces when it sits under
   the entry's `config`.
3. Save the file. DSH's profile hot reload normally picks it up; if the icons do
   not appear, restart DSH (or reload the plugin entry) and refresh the Web GUI.
   The Host validates the new `customIcons` payload before the picker can select
   it.
4. Open the icon picker for a model and choose one of the two icons in the
   **Custom icons** group.

## Override example

To pin the static example from the settings document instead of the picker, add
an override under the same `config` key (re-indented like the `customIcons`
block) that references its id:

```yaml
modelIcons:
  deepseek-account:
    deepseek-flash: custom:c-21af2dea-2fc0-45c0-ab2f-bc0283564e6e
```

Use a provider/model pair that exists in your profile; `modelIcons` is the same
nested `providerId → modelId → icon` map the picker writes.

## Limits these payloads respect

- each stored `image` (and the motion `atlas`) is at most 131,072 characters;
- a motion icon's poster is at most 32,768 characters;
- the atlas is `frames × frameWidth` = 24 × 128 = 3,072 px wide;
- `fps` is inside 0.5–30; names are non-empty, unique and at most 24 code points;
- the two icons total 166,560 data-URL characters, far below the 3 MiB document
  cap.

## Provenance

These are personal example icons supplied by the repository author, exported
with the plugin's own data shape. The names are the original user-chosen display
names. They are not brand marks and are not part of the bundled provider/model
artwork; see [`THIRD_PARTY_LICENSES.md`](../../THIRD_PARTY_LICENSES.md).
