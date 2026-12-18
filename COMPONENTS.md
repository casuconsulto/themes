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
  settings: [ { key, type, label, description, default } ],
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
(`{v:1, settings:{pet:{zoomChase:false}}}`) on
`.casuconsulto.click`, localStorage mirror fallback. separate
from `casu-theme` — theme state stays theme state. writing a
setting dispatches `casu:component-setting`
`{component, key, value}`; live components apply without reload.

## interlinks live vs declared

live:

- theme-selector → pet, `settings-sheet`: theme sheet renders
  pet toggles from schema (zoom-chase, scroll-follow, idle
  acts); toggling persists + applies live, disabling zoom-chase
  mid-chase stops the traveller.
- theme-selector → pet, `event:casu:theme-change`: every
  committed pick dispatches it; pet reacts (page act) and swaps
  theme feature/toy.
- pet → battery-api (dependency, optional): effective state,
  failure = neutral.

declared: living-background settings schema, site-guide,
builder-mode host wiring (gigglebitch/kinesys chats' slice).

## zoom-chase default

tacitus call: **default on**, preserving shipped behaviour;
oz's "enable in theme settings" is satisfied by the toggle
existing there — it is the off switch. flip the schema default
in `components.mjs` + `PET_SETTINGS_DEFAULTS` in `pet.js` if oz
wants opt-in instead.

## adoption

existing adopters unbroken: selector.js/pet.js urls unchanged,
registry rides inside generated selector.js (vendored builds
included), pet reads the cookie directly so vendored pet copies
honour toggles without loading components.js. hosts may add the
components.js tag for the runtime api; nothing requires it yet.
