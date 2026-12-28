# global component registry

status: slice 1 built 2026-12-18. oz (2026-12-18 13:49 cst):
"the zoom-chase thing should be something you can enable in the
theme settings. i think since we have the global theme component,
we can have just a global component registry, and have the pet be
one too as well, and add interlinking between entities in the
registry."

## shape

source of truth: `selector/components.mjs`. hosted:

- `GET https://themes.casuconsulto.click/v1/components.json` —
  manifest (cors *)
- `GET https://themes.casuconsulto.click/v1/components.js` —
  runtime, `window.CasuComponents`
  (`list/get/register/interlinks/getSetting/setSetting/settings`)

each component declares:

```
{ id, name, version, status: live|declared, description,
  mount: { script, css, autoAttr, manualApi },
  settings: [ { key, type: boolean|enum|range|text|action-weights,
    label, description, default, options?, min?, max?, step?,
    unit?, actions? } ],
  dependencies: [ { id, url?, optional } ],
  interlinks: [ { to, via, status, description } ] }
```

registered slice 1: `theme-selector` (live), `pet` (live),
`living-background` (declared — exists, settings not yet
schema-driven), `site-guide` (declared future, hooks only).
adding a component = one manifest entry + its script; settings
surfaces render from schema, no hand-wired toggles.

## settings persistence

per-component namespace in the `casu-components` cookie
(`{v:1, settings:{pet:{chaseMode:'wander'}}}`) on
`.casuconsulto.click`, localStorage mirror fallback. separate
from `casu-theme` — theme state stays theme state. writing a
setting dispatches `casu:component-setting`
`{component, key, value}`; live components apply without reload.

## interlinks live vs declared

live:

- theme-selector → pet, `settings-sheet`: theme sheet renders
  pet settings from schema (chase mode off/sometimes/
  always/always follow — internal off/sometimes/wander/
  follow, oz 2026-12-18 15:15; probability/speed/cooldown/
  float-size/scroll/idle sliders, scroll-follow + idle
  toggles, glyph palette select + custom-glyphs text +
  rotation/jet-trail-density/jet-trail-speed-threshold
  sliders (`glyphEmission` 0–200% default 100, 0 = off;
  `glyphEmissionThreshold` 0–20 px/frame default 5 — oz
  2026-12-18 15:17, shipped late; action probabilities
  nested pane — per-act multiplier sliders 0–300%, 0 =
  disabled, reset, only changes persist in
  `pet.actionWeights`, oz 2026-12-18 19:14);
  boolean/enum/range/text/action-weights
  schema types); changes persist + apply live — always
  keeps the actual pet element out wandering the page
  (roam/chase-burst/play/rest, his choice), always follow
  free-floats after cursor/tap, either switched off returns
  him to his container. legacy stored values migrate:
  probability→sometimes, always→follow, `zoomChase`
  false→off, true→sometimes.
- theme-selector → pet, `event:casu:theme-change`: every
  committed pick dispatches it; pet reacts (page act) and swaps
  theme feature/toy.
- pet → battery-api (dependency, optional): effective state,
  failure = neutral.

declared: living-background settings schema, site-guide,
builder-mode host wiring (gigglebitch/kinesys chats' slice).

## chase default

default `chaseMode: 'sometimes'` at 50% — sometimes he
leaves his container and chases, sometimes not; oz controls
mode + probability + speed/cooldown/size/intensities in theme
settings (2026-12-18 14:22). flip defaults in
`components.mjs` + `PET_SETTINGS_DEFAULTS` in `pet.js`
together; tests pin both.

## adoption

existing adopters unbroken: selector.js/pet.js urls unchanged,
registry rides inside generated selector.js (vendored builds
included), pet reads the cookie directly so vendored pet copies
honour toggles without loading components.js. hosts may add the
components.js tag for the runtime api; nothing requires it yet.

## structural layer (harvest slice 1, 2026-12-28)

same registry, second layer: structural components harvested
from infra (census first, then harvest — spec
component-registry-harvest). source: casu `src/components.js`,
dispatch-registered with caps-like documentation (purpose /
when / how / shadow / no-js form / data shape), SSR render
functions, client markup contract identical.

declared structural entries: `catalog-reader`, `unit-tabs`,
`unit-section`, `status-language`, `search-filter`.
progress/limits/rules components are build-not-harvest, later
slices. hosted manifest extension when a second property
consumes; until then casu module is source of truth for this
layer and this file is the registry index.
builders per presentation layer (slice 2, 2026-12-28): each
structural component declares ssr (props -> markup), client
(props -> live element/attrs), enhance (behavior wiring for
markup in page; no-js base + enrichment as component property).
dispatch `buildComponent(id, layer, arg)` in casu
src/components.js; includable runtime via
`clientRuntimeSource()` / `window.CasuComponentsEnhance`.
