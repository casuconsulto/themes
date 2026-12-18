# the pet

tacitus, live: a sentient ascii smudge. stolen from the corner
(tacitus.casuconsulto.click) to the hub hero dec 16 2026, made
larger, re-textured ascii rainbow with the full printable set
(oz: "a live representation of you"). same day: dashboard too,
and theme-responsive — "not just different color schemes...
different features in different themes."

## module

`pet.js` in this repo is the source of truth. properties vendor
it byte-identical (hub `assets/shared/js/pet.js`, dashboard
`assets/pet.js`) and mount `<canvas data-casu-pet data-cols="44">`.
no dependencies, system mono stack, rAF uncapped with
dt-scaled time (the 30fps cap made him move at half the mini
pet's smoothness — oz, dec 17 2026; cells precomputed,
integer hash, quantized cached colours), hidden-tab
pause, reduced-motion = one still frame per theme/poke (texture
and accessory kept, motion killed).

behaviour everywhere: gaze follows cursor/touch by default and
the toy only while the toy is moving (oz, dec 17 2026), poke flinches,
five quick pokes scatter him and leave a stray glyph remembered
in `localStorage` (`tacitus-pet-scars`). keyboard poke on the
focused canvas. on the hub, pokes pool with the upper-left
mini-glitch toward the 7-poke theme-selector easter egg; on the
dashboard the selector has a visible button, so pet pokes gate
nothing — he is just there.

he reads `<html data-theme>` live via MutationObserver, so
selector draft previews morph him before apply, cancel morphs
him back. unknown theme = hub identity.

## feature table (24 themes)

colour is the least of it: every theme changes glyph set,
motion, accessory, or behaviour. hub is the identity — all 95
printable ascii, rainbow, nothing else.

| theme | glyphs | motion | accessory |
|---|---|---|---|
| hub | full 95 printable | drift | — (identity) |
| phosphor | sparse ramp | decay trails | scanlines + glow |
| terminal | short ramp, sparse | type-in reveal | blinking block cursor |
| bbs | box/bracket glyphs | slow type-in | double frame |
| classic | letter ramp | still | beveled frame |
| gameboy | 6 blocky glyphs, 4 shades, coarser grid | pixel | — |
| c64 | chunky ramp | raster | moving raster bars |
| vhs | full 95, hue bands | tracking tear band + chroma split | tracking lines |
| paper | ink ramp, no rainbow | still | ruled lines + margin rule, ink bleed |
| midnight | sparse, dim | slow drift | glass sheen |
| synthwave | neon ramp | drift | horizon grid + glow |
| studio | bar glyphs | bounce on poke | vu meter (poke-reactive) |
| helm | short ramp | radar sweep gating glyphs | reticle |
| playa | wave glyphs | wave sway | dotted frame |
| renoise | hex digits | 16-step quantize | step dots |
| fasttracker2 | chunky, coarser | 8-step quantize | double frame |
| impulse | heavy ramp | slab thunk bounce | thick slab frame |
| protracker | chunky | dither checkerboard | — (workbench blue) |
| milky | soft ramp, pastel rainbow | pulse | pill frame |
| lsdj | grid glyphs, 4 shades | grid-locked step blink | grid lines |
| famitracker | pixel glyphs | pixel-step quantize | scanlines |
| deflemask | chip/bracket glyphs | grid-locked positions | accent edge |
| sunvox | dot glyphs | orbit | dot orbit ring + glow |
| nanoloop | 3 glyphs, sparse | slow pulse | — (minimal) |

pinned by `tests/test_pet.mjs`: catalogue parity (24), distinct
feature signatures, every non-hub theme differs from hub beyond
colour, hub ramp is exactly the 95 printable ascii.

## toys (oz dec 16 20:22)

"different toys and things for different themes." each theme
gives him a toy he plays with: drag it, throw it, his gaze
follows it while it moves; simple gravity/bounce physics.
hub stray-glyph, phosphor decay-orb, terminal cursor-block,
bbs ansi-box, classic window, gameboy cartridge, c64
stripes-ball, vhs tape-reel, paper paper-plane, midnight moon,
synthwave sun, studio fader, helm radar-blip, playa beach-ball,
renoise step-block, fasttracker2 pattern-block, impulse
slab-block, protracker floppy, milky bubble, lsdj note-block,
famitracker pixel-heart, deflemask chip, sunvox dot-planet,
nanoloop tiny-dot. 24 distinct, test-pinned. reduced-motion:
toy present and still, drag still works, no physics. dashboard
toy is small (quiet placement).

theme-carried js, per oz's v2 point: `build_v2.py` generates
`v2/themes/<id>/pet.js` (feature + toy) from the `pet.js`
FEATURES registry — registry is source of truth, bundles mirror
it — and the manifest carries `"pet": "/v2/themes/<id>/pet.js"`.
runtime: a host may set `data-pet-theme-js="<base>"` and the
module lazy-loads `<base>/<theme>/pet.js` once per theme,
merging over the registry; missing/failing theme js falls back
to the registry, never breaks. v2 is not canonical yet (slice 1
preview), so hub/dashboard ship the registry path today and the
negotiated load flips on when v2 does. v1 paths untouched.

## future: guide face (oz dec 16 20:23)

"at some point I want to add an ai assistant or guide to my
site and I want that pet to be the face of it." not built.
hooks left in the module: `mount()` returns
`setState(state, caption)` with states idle / listening /
thinking / speaking / error (`data-pet-state` on the canvas;
thinking churns glyphs faster, speaking bounces, error closes
eyes), and a speech/caption surface — `[data-pet-caption]`
element beside the canvas or `opts.captionEl`. no assistant,
chat, or guide logic exists yet; the face is ready for one.

## battery behaviour (oz dec 18 2026)

pet behaviour follows oz's effective battery state (latest per
dimension merged across partials). spec, mapping table,
composition, staleness, privacy call: `PET-BATTERY.md`.
opt-in per host via `data-pet-battery` (dashboard + hub on).
