# themes

the central theme set for casuconsulto.click. one repo, every project
opts in by vendoring generated css at build time — no hotlinking, no
runtime dependency on a themes host, works offline. same deal as the
fonts: self-hosted copies, regenerated from here when a theme changes.

## the model

- **a theme is a reskin**: a visual language — corners, borders,
  shadows, overlays, heading treatment, density, chrome. not a
  recolor. if swapping themes only changes colors, the theme is
  broken and should be fixed, not shipped.
- **a palette is a color scheme inside a theme**, wherever the theme
  has palettes. terminal has 34, bbs has 5, playa has none (its
  palette is its identity). a theme with no palettes is complete, not
  unfinished.
- **font follows theme**: picking a theme switches to its preferred
  font; a manual font pick after that sticks until the next theme
  change. definitions name the preferred font slug only — font files
  are not hosted here (projects self-host their woff2).
- **tokens carry the structure.** a theme definition is data
  (`themes/<id>.json`): colors plus structure tokens (radius, border,
  shadow, overlay, typography, markers, selection, density, chrome).
  the generator turns that into css. a documented escape hatch exists
  for truly bespoke rules (a meter strip, a grid floor), but the goal
  is tokens, not escape hatches — see `schema.md`.

## the set

the global set is 14 themes: the dashboard's 13 (hub, phosphor,
terminal, bbs, classic, gameboy, c64, vhs, paper, midnight,
synthwave, studio, helm) plus playa. trackist keeps its own themes
and is not part of this set.

state of the extraction (dec 11, 2026):

- **playa** — extracted, first. la.playa vendors it back
  (`assets/themes-playa.css` in the player) as the proof of the loop.
- dashboard 13 — migrated dec 11, 2026 (reskin pass): definitions
  with real structure tokens, adapters/dashboard.json, vendored
  generated css in the dashboard. schema additions from that pass:
  colorsDark (classic auto), per-palette scheme (terminal light
  palettes), attention token (dashboard --yellow), adapter
  structure/derived vars, and the 4.5:1 contrast gate.
- player hub/bbs/terminal — not yet migrated.

## how a project opts in

1. generate the css for the themes you want and commit the output
   into your project (vendored, like the fonts):

   ```
   python3 generate.py themes/playa.json --out path/to/your/assets/themes-playa.css
   ```

   canonical output is `--theme-*` custom properties under
   `:root[data-theme="<id>"]` (plus `[data-palette="..."]` rules for
   multi-palette themes) and the universal structural rules the
   tokens imply (selection, focus, heading case/spacing). your
   project's own language layer maps the tokens onto its components.

2. if your project already speaks different variable names, use an
   adapter instead of renaming your whole stylesheet:

   ```
   python3 generate.py themes/playa.json --adapter player --out assets/themes-playa.css
   ```

   adapters live in `adapters/<project>.json` and map canonical color
   tokens onto the project's variable names. the player adapter is
   the worked example.

3. link the vendored file, set `data-theme` (and `data-palette`) on
   `<html>`, and wire your picker to the theme's preferred font slug.

regenerate, don't hand-edit vendored files: every generated file
carries a header naming this repo and the command that made it.

## developing

- `schema.md` — the token reference. every token: meaning, type,
  default. read it before writing a theme.
- `schema.json` — the same schema as json schema, for editors and
  tooling.
- `generate.py` — validator + generator (python 3, no dependencies).
- `tests/` — schema validation, generator equivalence, token
  coverage. run them:

  ```
  python3 -m unittest discover -s tests -v
  ```

a theme definition that fails validation does not generate. unknown
keys are rejected on purpose: a typo'd token that silently does
nothing is how recolorings happen. validation also gates contrast:
`text` and `muted` must each clear 4.5:1 against `background` and
`surface`, in the theme colors and in every palette's resolved
colors — see "the contrast gate" in `schema.md`.
