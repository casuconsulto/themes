# la.pet web terrarium

the room on the web: a living glitch-cat game, prototype-first
lane for modalities (oz dec 29 2026). desktop la.pet stays the
ambient companion; here he has a place and things happen.
served at https://themes.casuconsulto.click/terrarium/ until oz
promotes it to its own subdomain (new projects sit dev-tier;
promotion is his call).

## what lives here

- room: floor, two shelves, perch, step — surfaces at z depths
  (perch -0.7, shelf-low -0.35, floor 0, shelf-high +0.3,
  step +0.65), mug/book/plant knockables (stay down for the
  session, reset button restores).
- autonomy: acts + chains sampled from the shared registry
  (`../pet-registry.json`, generated into `registry-data.js` by
  `../build-terrarium-registry.mjs`, test-pinned — never forked).
  params sampled from declared ranges; cooldowns gate sampling
  entry only, chain steps never consume act cooldowns.
- chains run on web now: self-rally (bat → intercept prediction
  over the same toy physics → bat back, exchanges from chain
  params), wind-down, zoomie-lap.
- contact batting: impulse only when the paw collides, depth
  plane test (paw nearer than toy whiffs past), strength/angle/
  depth params applied — bat-toy strength sampler gap closed
  here.
- wrap/wall: toroidal x, split-body mirror copy while straddling,
  edge roll wrap/parkour/cling/wall-run with act preference +
  whim floor. toy wraps too. cat-wrap act runs here.
- gravity toggle (default on in room): floor/shelf tops
  standable, jump/climb ascent, landing squash, cat-fall +
  cat-climb sampled only under gravity. gravity off: toy floats
  with soft-gravity settle onto outlines at that surface's z.
- z modality: scale 0.55–1.65 with speed/horizon/glyph-density
  couplings, toy tracks z, bat impulse z component, separate
  +z/-z gaits interpolated by direction vector (prototyped here
  first, oz dec 29). depth never colour alone: scale, horizon,
  glyph fineness, surface depth ticks + labels.
- glyph ring variety: ring/spiral/halo/ellipse/wake/scatter/off,
  rotates on its own, reacts to acts (wake on zoomies, halo
  tightens on loaf, burst on bat/poke).
- interaction: click room attracts, click cat pokes, drag cat
  carries, drag toy throws, cursor-reactive bat-cursor
  (suppressed while mouse down, rate-limited). guest insert
  stub: wasd/arrows move a glyph creature, cat rubs/pounces it —
  prototype-tier, autonomy stays primary.
- reduced motion: toggle + prefers-reduced-motion — no wrap,
  slower travel, ring still, z drift off. touch: pointer events,
  tap/drag basics.

## visibility budget (expected sightings/hour at defaults)

decision cycle = mean act duration + mean idle pause (~400
rolls/hour). headline: cat-bat-cursor 23.3, bat-toy 23.3,
self-rally 14, cat-wrap 7.8, cat-zoomies 5.4, zoomie-lap 6.2,
wind-down 7, cat-fall 9.3, cat-climb 7.8, cat-loaf 6.2,
explode-idle 1.9 (rarest,
by weight). full table: `sightingsPerHour` in terrarium.js,
asserted in tests/test_terrarium.mjs.

## gaps vs desktop (named, not faked)

- viz-*/keyboard-transform/examine-content/toy-carry/cat-perch
  acts do not run here (audio forms, physical typing, uia
  content, toy possession, window furniture).
- many registry acts render as pose + movement here, not their
  full desktop choreography (glyph/shape acts especially).
- guest insert is a stub: no possess mode, no score/progression/
  visitors yet — web-only game systems stay web-side when built.
- room state is session-only; no persistence between visits.
- pet.js (ambient web pet) still has its own gaps; this page
  closes chains/params/wrap/gravity/z for the terrarium surface,
  not for pet.js embeds.

## tests

`node tests/test_terrarium.mjs` — sampler/params/cooldown-entry,
pool claims, sightings budget, contact hit/whiff/depth-plane,
z couplings + gait interpolation, wrap/edge-roll whim floor,
toy soft-gravity settle + wrap, intercept prediction,
registry-data sync pin.

## dec 29 facing/uncanny/activity pass (oz live feedback)

- facing was inverted (canonical density cat faces left;
  terrarium mirrored it the wrong way): moved right, looked
  left. face is now continuous, turns ease through a squeeze,
  act targets (toy/cursor/guest) steer facing, z drift holds it.
- zoomies ran in place flipping facing: toroidal point target
  + edge outcome looping against moveToward at the wall.
  directional run now, edge outcome retargets/latches.
- uncanny: no eyes was the big one (embed cat has gaze eye
  holes + blink; terrarium had a faceless blob). eyes/gaze/
  blink added, paw fore-aft swing + bob + lean (was sliding),
  stable per-cell colour (was chromatic boiling), slower glyph
  shuffle, lower interior saturation, raised paw on head side.
- scale/activity/z: baseline 150→102px in the 960 room,
  horizon swing 76→128px, speed/density couplings widened,
  shadow grounding + z occlusion vs shelf objects, locomotion
  sampling bias + idle stroll (movement duty cycle ~13%→~69%
  estimated; registry weights untouched).
