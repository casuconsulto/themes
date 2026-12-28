# themes

the central theme set for casuconsulto.click — oz's constellation
of personal sites and tools, which share one visual identity
system. one repo, every project opts in, nobody gets to invent a fifteenth look in a corner
and call it branding. theme css is vendored at build time — needed
for first paint, so it never waits on the network, same deal as the
fonts. the selector component is the opposite: generated from the
definitions and served always-fresh from themes.casuconsulto.click,
so every project's selector is the same component and your pick is
remembered across the whole site. css arrives early like it lives
there; the selector shows up fresh like it just heard. see
`CONTRACT.md` for the selector + cookie contract every project
implements.

## the model

- **a theme is a reskin**: a visual language — corners, borders,
  shadows, overlays, heading treatment, density, chrome. not a
  recolor. if swapping themes only changes colors, the theme is
  broken and should be fixed, not shipped. a new coat of paint on
  the same haunted house is still the same haunted house.
- **a palette is a color scheme inside a theme**, wherever the theme
  has palettes. terminal has 34, bbs has 8, playa has none (its
  palette is its identity). a theme with no palettes is complete, not
  unfinished. some of us commit to the bit.
- **font follows theme**: picking a theme switches to its preferred
  font; a manual font pick after that sticks until the next theme
  change. definitions name the preferred font slug only — full font
  files are not hosted here (projects self-host their woff2), but
  the derived subset faces + generated `fonts.css` + preload
  snippet are canonical in `fonts/` (built by
  `tools/subset-fonts.py`), so no site serves a ~1mb face first.
- **tokens carry the structure.** a theme definition is data
  (`themes/<id>.json`): colors plus structure tokens (radius, border,
  shadow, overlay, typography, markers, selection, density, chrome).
  the generator turns that into css. a documented escape hatch exists
  for truly bespoke rules (a meter strip, a grid floor), but the goal
  is tokens, not escape hatches — see `schema.md`. escape hatches are
  for fires, not for furniture.

## the set

24 themes, one definition file each in `themes/<id>.json`: hub,
phosphor, terminal, bbs, classic, gameboy, c64, vhs, paper,
midnight, synthwave, studio, and helm (born on the dashboard, oz's
personal status page); playa (born on la.playa, the music player);
and ten tracker themes — lsdj, nanoloop, renoise, fasttracker2,
impulse, protracker, milky, famitracker, deflemask, sunvox (born on
trackist, the music tracker). each definition records its origin;
the extraction history is in [docs/history.md](docs/history.md).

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
   the worked example. translation, not a renaming ceremony.
   `adapters/hub-language.json` is the shared one for every site
   using the hub visual language — one vendored stylesheet reskins
   all of them; bespoke sites keep one adapter each.

3. link the vendored file, set `data-theme` (and `data-palette`) on
   `<html>`, and wire your picker to the theme's preferred font slug.

regenerate, don't hand-edit vendored files: every generated file
carries a header naming this repo and the command that made it.
hand-edits to generated css are just future archaeology.

## the selector

every project gets a theme selector; the component is shared and
never recreated per project. one tag is the
whole integration — toggle, one-apply theme/palette/font sheet,
css injection, legacy adoption:

```html
<script src="https://themes.casuconsulto.click/v1/selector.js"
        defer data-casu-selector data-host="blog"
        data-default-theme="hub"
        data-fonts="gohu,mononoki"></script>
```

surfaces with their own sheet chrome (dashboard) skip
`data-casu-selector` and call `CasuThemes.mount(el, {...})`
manually; see CONTRACT.md.

plus the pre-paint boot snippet inline in `<head>` (reads the
cross-site cookie, sets `data-theme`/`data-palette`/`data-font`
before first paint; never waits on the network — no flash of wrong
theme, no jump scare). the full contract
— cookie shape, write-only-on-apply, unknown-value fallback,
locked font, legacy migration, readonly mode, vendored fallback
build — is `CONTRACT.md`. endpoint routes: `/selector.js`,
`/selector.css`, `/catalogue.json`, `/boot-snippet.txt`, each also
under `/v1/` with the contract version pinned.

## developing

- `schema.md` — the token reference. every token: meaning, type,
  default. read it before writing a theme.
- `schema.json` — the same schema as json schema, for editors and
  tooling.
- `generate.py` — validator + generator (python 3, no dependencies).
- `material.css` — the shared material renderer:
  binds the generated `--theme-*` material vars (border roles,
  texture, motion, card chrome) to generic roles. projects vendor
  it next to their theme css; see CONTRACT.md "the material
  layer" for adopter obligations. without it, material tokens are
  vars nobody paints — which is how themes became palette swaps.
- `CONTRACT.md` — the selector + cross-site cookie contract.
- `selector/` — the shared component source, catalogue builder,
  boot snippet, vendored-fallback build.
- `api/router.js` — the themes.casuconsulto.click catch-all
  router, run on the box by the shim that replaced the old
  serverless host (`vercel.json` is a legacy filename; its
  rewrites/headers are the routing config the shim consumes).
  generates the selector component from definitions at request
  time. routes: selector, catalogue, boot snippet, material.css,
  living-background, components registry, pet, healthz, and the
  v2 bundles below — each also under `/v1/` where applicable.
- `build_v2.py` + `v2/` — themes v2 slice 1 (`SPEC-V2.md`):
  per-theme directory bundles `v2/themes/<id>/{theme.json,style.css}`
  plus `v2/manifest.json`, generated from the same definitions and
  committed like `themes-all.css` (ci checks currency). the router
  serves `/v2/manifest.json` and `/v2/themes/<id>/style.<hash>.css`
  (immutable) so a page fetches one theme, not all 24. regenerate
  after any definition change: `python3 build_v2.py`.
- `pet.js` / `pet-global.js` + `PET.md` — the shared pet: tacitus
  as a live ascii glyph-cloud, theme-responsive (every theme
  changes glyph set, motion, accessory, or behaviour, not just
  colour). sites vendor `pet.js` byte-identical and mount
  `<canvas data-casu-pet>`, or take the corner mount with two
  tags (`/v1/pet.js` + `/v1/pet-global.js`; options in the
  `pet-global.js` header). `PET-REGISTRY.md` / `pet-registry.json`
  hold the shared behaviour registry the web and desktop pets
  both draw from; `PET-BATTERY.md` covers the state-battery
  behaviour. `COMPONENTS.md` documents the global component
  registry (`selector/components.mjs`, served at
  `/v1/components.json` + `/v1/components.js`) the pet and
  selector register into; settings persist in the
  `casu-components` cookie.
- `living-background.js` / `.css` — the animated background engine
  sites vendor next to their theme css (contract in `CONTRACT.md`).
- `fonts/` — canonical subset font faces + generated `fonts.css`.
- `tests/` — schema validation, generator equivalence, token
  coverage, component/contract behavior, endpoint routes. run
  them:

  ```
  python3 -m unittest discover -s tests -v
  npm install && npm test
  ```

ci (`.github/workflows/ci.yml`) runs all of it on every push and
pull request — definition validation, both suites, vendored-build
smoke. red means no merge, no deploy: bad changes are rejected
before they can reach projects. the bouncer is a test suite and it
does not care about your feelings.

history/design notes: [docs/history.md](docs/history.md).

a theme definition that fails validation does not generate. unknown
keys are rejected on purpose: a typo'd token that silently does
nothing is how recolorings happen. validation also gates contrast:
`text` and `muted` must each clear 4.5:1 against `background` and
`surface`, in the theme colors and in every palette's resolved
colors — see "the contrast gate" in `schema.md`. pretty but
unreadable is just abstract art with a login form.

## glossary

| term | meaning |
|---|---|
| casuconsulto | the org that owns these projects (and its domain) |
| canonical | the public production hostname/address |
| oz | the maintainer |
| tacitus | the maintainer's AI agent |
| la.* | modules of the local agent (the program on the maintainer's own machine) |
