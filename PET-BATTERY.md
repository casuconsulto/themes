# pet × battery — behaviour from oz's current state

status: spec v1 + slice 1 built 2026-12-18. source of truth for
the mapping; `pet.js` implements it, `tests/test_pet.mjs` pins it.

## attribution

- **oz (2026-12-18 13:25 cst)**: pet behaviour dependent on the
  most recent cads/pems update — the *effective* state: latest
  value per dimension merged across partials. his example: full
  `12345678`, then partial ✨5 ▶️4, effective state `12345654`,
  pet determined by that. oz said yes to speccing the mapping.
- **tacitus (proposed, oz approved speccing)**: negatives drive
  distress behaviours, positives drive aliveness, pairs net out
  (fed vs numb), staleness decay, protanomaly rule (never colour
  alone). every numeric weight/curve below is tacitus's, tunable;
  none of it is an oz ruling beyond the concept + merge rule.
- **open / oz calls**: hub (public) pet showing state — see
  privacy; caption wording if any; whether toy interest changes.

## data source + effective state

`GET https://api.casuconsulto.click/cads/latest.json` — already
exactly the merge oz described: last known value per dimension
with its own timestamp, partials overwrite only their slots.
public (200 unauthenticated, verified 2026-12-18), same numbers
/view and hub cad-pems already show.

host opt-in: `<canvas data-casu-pet data-pet-battery>` (default
url) or `data-pet-battery="<url>"`. module fetches once on
mount, refetches every 5 min while tab visible. fetch failure =
neutral pet, never broken, never fake state. programmatic:
`mount()` returns `setBattery(state)` where state is either
latest.json shape (`{latest:{Cravings:{value,timestamp},…}}`)
or flat (`{craving:0,…,ages:{craving:3.2}}` hours).

dimensions (canonical order): 💉 craving, 😬 anxiety,
😔 depression, ⏭️ discontent, 😌 satisfaction, 🫠 comfort,
✨ inspiration, ▶️ contentment. pairs: craving↔satisfaction,
anxiety↔comfort, depression↔inspiration, discontent↔contentment.
pems is freeform text — no numeric signal, not wired (oz said
"cads and pems"; pems has no score to wire — named, not faked).

unknown dimension (never measured / null): contributes nothing,
lowers `confidence`; it is **not** zero. all-unknown = neutral
pet, `confidence: 0`.

## the function

deterministic, pure, exported for tests:

```
CasuPet.batteryBehavior(vector, agesHours) -> params
vector:    {craving, anxiety, depression, discontent,
            satisfaction, comfort, inspiration, contentment}
            each null | 0..10 (clamped)
agesHours: same keys, hours since that dimension was measured
           (missing = unknown age, treated as 24h)
params:    all 0..1 unless noted — energy, agitation, glitch,
           jitter, droop, pace, calm, softness, sparkle, hop,
           brightness (0.55..1.15), saturation (0.15..1),
           speed (0.45..1.6, time-scale), blink (0.4..2.2,
           blink-rate multiplier), confidence, freshness,
           mood (string label, for data-attr/debug, not UI copy)
```

continuous, not banded — bands below describe the read at
low (0–3) / mid (4–6) / high (7–10); the function interpolates
so a 6→7 check-in doesn't snap the pet.

## mapping table (dimension × band → behaviour)

negatives — distress:

| dim | low | mid | high |
|---|---|---|---|
| 💉 craving | settled glyphs | restless flicker ↑ | glitch: glyph churn + tear offsets, agitation ↑↑ |
| 😬 anxiety | steady gaze | small jitter | jitter ↑↑, blink rate ↑, gaze darts |
| 😔 depression | upright, dense | droop begins, dimmer | droop ↓↓ (body sinks, eyes low), sparse/thin, speed ↓, brightness ↓ |
| ⏭️ discontent | sits still | sway | pacing: horizontal wander, won't settle, toy ignored-ish |

positives — aliveness:

| dim | low | mid | high |
|---|---|---|---|
| 😌 satisfaction | (see pair-net) | calm idle, slow blink | fed-calm: blink ↓, soft density, steady gaze |
| 🫠 comfort | hard edges (scanline-ish jitter floor) | softening | softness ↑↑: jitter damped, glyph edges round (density smoothing), speed eases |
| ✨ inspiration | no sparkle | occasional shed glyph | sparkle ↑↑: particles shed upward, brightness ↑, gaze up |
| ▶️ contentment | restless floor | settled | settled + occasional hop, pace → 0 |

every row moves motion/shape/density, not only colour
(protanomaly: colour is garnish, never the signal).

## pair-net rules (fed vs numb)

per pair, `net = (positive − negative) / 10` ∈ −1..1 and
`charge = (positive + negative) / 20` ∈ 0..1:

- craving 0 + satisfaction 8 → net +0.8: fed. calm high.
- craving 0 + satisfaction 0 → net 0, charge 0: **numb**, not
  fed — energy ↓, saturation ↓, speed ↓. absence of craving is
  not presence of satisfaction; the pet must show the difference
  (that distinction is why the battery has positives at all).
- craving 8 + satisfaction 8 → charge high, net 0: wired —
  agitation stays, calm does not cancel glitch.
- same shape all four pairs; pair nets feed `energy`/`calm`,
  pair charges feed `agitation` floor.

## composition (multiple highs)

weighted sums, then caps — no single dimension may pin the pet
except where named:

- `glitch` = craving-driven; inspiration sparkle is capped by
  `(1 − 0.7·glitch)` — craving 9 + inspiration 9 reads as
  sparking *through* static, not a fireworks show.
- `energy` = positives + pair nets − depression weight;
  depression ≥ 7 caps energy ≤ 0.35 and hop = 0 (a depressed
  pet does not hop because contentment scored well yesterday —
  and contentment's own age usually says so).
- `jitter` = anxiety-driven, damped by comfort softness
  (`× (1 − 0.55·softness)`), hard cap 1.
- `speed` from energy/agitation, clamped 0.45..1.6 — never
  frantic, never frozen (frozen is reduced-motion's job).
- `droop` depression-led, staleness adds ≤ +0.25.
- poke/scatter/guide states override battery params while
  active (existing behaviour wins; battery is the idle truth).
- theme features compose underneath: battery modulates the
  theme's motion/density/colour, never replaces glyph set,
  accessory, or toy. classic/paper "still" themes stay still —
  battery shows as droop/density/saturation/sparkle-static.

## staleness

per-dimension freshness `f = exp(−ageHours / 40)`, floored
0.15; overall `freshness` = mean over known dims. effects scale
with `(1 − freshness)`: saturation → toward 0.35 (desaturate,
not grey-out), speed ×→ 0.7, droop +≤0.25, sparkle ×→ 0.3,
blink slows. read: drowsy/uncertain, "this reading is old" —
honest, not punishment. fresh check-in (age ≈ 0) perks him
visibly on next fetch. note noon check-in cadence means normal
freshness ≈ 0.55–1.0 across a day; decay is tuned so an
ordinary day doesn't look stale, 2+ days does.

## reduced motion

existing rule stands: one still frame. battery still applies
to the still frame — droop offset, density, saturation,
brightness, static sparkle glyphs — so state is readable with
motion killed. jitter/pace/hop/speed are motion-only params.

## privacy

battery numbers are already public: /view, hub cad-pems, and
latest.json unauthenticated. dashboard pet: no new exposure.
hub pet: ambient public display of state to anyone visiting —
same data, new salience. **tacitus call, oz can veto**: wire
both (oz asked for "the little pet" generally; hub pet is the
canonical one). no numbers rendered by the pet itself, no
caption naming scores; `data-pet-mood` attribute carries only
the coarse mood label. if oz wants hub pet neutral, remove
`data-pet-battery` there — one attribute, no code change.

## acceptance tests (pinned in tests/test_pet.mjs)

1. merge: full 12345678 then partial ✨5 ▶️4 → effective
   12345654 (`effectiveState`).
2. fed vs numb: (💉0,😌8) calm > (💉0,😌0) calm, and numb
   energy/saturation lower.
3. craving high → glitch high; sparkle capped under glitch.
4. depression high → droop high, energy capped, hop 0.
5. anxiety jitter damped by comfort.
6. staleness: same vector at 1h vs 96h → saturation/speed/
   sparkle lower, droop higher at 96h; freshness monotonic.
7. all-null → neutral params, confidence 0, no NaN.
8. clamping: out-of-range values clamp, params stay in range.
9. determinism: same input → deep-equal params.
10. module still passes all pre-existing pet pins (24 themes,
    toys, gaze, guide hooks); battery opt-in only — no
    attribute, no fetch, behaviour byte-identical to before.

## slice plan

- slice 1 (this): spec + pure function + setBattery + opt-in
  fetch + render modulation in themes `pet.js`, vendored to
  dashboard + hub, attribute on both, tests, driver ship.
- later, oz's call: caption mood words, toy-interest coupling,
  check-in perk animation, corner pet, selector-preview pet.

## living behaviours (oz 2026-12-18 13:37, tacitus 13:38)

oz: clicking progressively different interactions over time;
animations, form changes into glyphs, cloud forming shapes;
idle autonomy (toy flies around of its own accord, actual
living thing); a registry for animations/behaviours easily
added over time that he samples from; eventually behaviours
associated with page interaction types; easter egg travelling
down the page as you scroll, occasionally zooming around the
screen chasing mouse/tap.
oz 13:38: tacitus free to invent transformations/behaviours —
pet was tacitus's idea originally, tacitus gets a say too.
tacitus-invented entries carry `invented: 'tacitus'` in the
registry (echo-ghost, melt-reform, constellation, comet,
yawn, hiccup); tasteful, not noise.

registry (`BEHAVIORS` in pet.js): data entries
`{id, kind, triggers, minClicks, weight, cooldown, dur,
affinity, glyph?/shape?, invented?}`. triggers: click, idle,
scroll, tap, page. adding a behaviour = adding one object
(+ a kind renderer if new). sampling is weighted; battery
affinity multiplies weight (`1 + Σ affinity[k]·batt[k]`) so
mood composes with autonomy — inspired pets sparkle/star
more, droopy pets nap/melt/yawn, pacing pets zoom. seeded
rng (`seededRng`) makes sampling deterministic in tests.

click progression: total clicks persist per browser
(`tacitus-pet-clicks`); ladder tiers at 0/3/5/8/13/21/34
unlock hop/sparkle → scatter → glyph forms → shapes/note →
spin/spiral/zoom-chase → toy-fling. clicks sample unlocked
behaviours, never the same twice in a row; five quick pokes
still scatter + scar (pre-existing).

idle autonomy: every 4s check, only after 20s without
interaction, chance scales with energy/pace × `idleIntensity`;
one act at a time, per-behaviour cooldowns. toy-fling throws
the toy himself. page interactions: clicking links/buttons
elsewhere occasionally earns glance/wave/hop —
interaction-type association is registry data
(`triggers: ['page']`), refinable later.

free-float (oz 2026-12-18 14:22): chase/scroll/comet move the
**actual pet element** out of its container — no overlay copy.
a dashed placeholder holds his exact layout slot (no jump,
empty home visible), canvas background goes transparent so
the glyph cloud itself floats, spring physics
(`floatStep`) with velocity tilt + bob, clamped to viewport,
then he springs home and the original DOM/style/tabindex are
restored exactly. one pet per page floats (first mounted:
hub hero not rec-pet, dashboard pet, global corner pet when
alone). scroll-follow floats in a wandering lane tracking
scroll fraction; `scrollIntensity` scales threshold + chance.

chase settings (theme sheet, pet section, schema-driven;
oz 2026-12-18 15:15): `chaseMode` off / sometimes / always /
always follow (internal values off/sometimes/wander/follow).
sometimes rolls `chaseProbability`% per eligible trigger
(empty-area click/tap, pet click, idle; failed roll
resamples another act). always = he stays out of his
container free-roaming the page in view, choosing every
few seconds (`wanderDecision`, battery-weighted): roam to a
new spot (`wanderTarget`, in-view inset), chase burst at
cursor/tap, play act (out-of-cage set + explode-idle at its
low registry weight),
or rest/hover; an empty-area click/tap may tempt a chase
burst (rolled at `chaseProbability`); theme change gets a
play reaction. always follow = continuous free-float
follow of cursor/tap (beside the point, flipping at edges).
switching either persistent mode off returns him home;
wander↔follow converts in place. sliders: `chaseSpeed`
(roam ambles at 0.55×, rest 0.3×, chase full),
`chaseCooldownSec`, `floatSize`, `scrollIntensity`,
`idleIntensity` (also paces wander decisions); toggles
`scrollFollow`, `idleActs`. legacy stored values migrate:
probability→sometimes, always (meant follow)→follow,
`zoomChase` false→off, true→sometimes.

action probabilities (oz 2026-12-18 19:14): pet settings
carry a nested expandable "action probabilities" pane — one
multiplier slider per registry act (0–300%, 100% = authored
registry weight, 0 = disabled incl. guaranteed poke paths;
explicit manual api call still wins), reset button, only
changed multipliers persist in `pet.actionWeights`.
sampling multiplies registry weight by multiplier, then
battery affinity. self-explode retuned same ask: no
4-minute cooldown, no separate wander rare roll —
`explode-idle` weight 0.25, cooldown 0, rides the idle pool
and (force-included) the wander pool like everything else;
in theory it can land on any roll, just rarely.

explode-teleport (oz 2026-12-18 15:01): the particles are
his **actual glyphs** — captured from the last rendered
frame (char, position, colour, size), burst outward from
his centre, scatter, then each springs to its own slot at
the destination (destination + its own offset), so the
reassembled glyphs form him exactly. no fade-in overlay:
body hidden the whole act, frame frozen, final reassembled
frame paints, body restored same tick at that place.

glyph settings (oz 2026-12-18 15:01/15:02, pet section):
`glyphPalette` theme/full-ascii/blocks/braille/binary/hex/
katakana/runes/symbols + all 16 gigglebitch ascii palettes
imported exact (oz 2026-12-18 15:17: dense, sparse, brutal,
matrix, baroque, wet_socks, liturgical, meat_printer,
aphasia, low_tide, braille_fog, debt, static_litany,
moth_ball, phoneme_soup, wet_socks_2) + custom
(`glyphPaletteCustom` chars light→dense as typed, sanitized,
fallback theme ramp); `glyphRotation` 0–200% (default 50)
cycles each cell's glyph within its density band over time,
0 = static; `glyphEmission` 0–200% (default 100, label
"jet trail density", 0 = off): fast free-float movement
sheds glyphs opposite travel — jet trail with gravity,
culled leaving viewport, reduced-motion never emits;
`glyphEmissionThreshold` 0–20 px/frame (default 5, label
"jet trail speed threshold"): only movement faster than
this sheds glyphs, higher = triggers less often (oz
2026-12-18 15:17 asked for density + threshold options;
only the internal budget shipped then — the user-facing
threshold + density relabel shipped late, same day).
emission budget (oz 15:17, was slowing down
crazy): threshold default 5px/frame, rate cap 80/s, particle cap
90, life ~0.65–1.1s, adaptive shed-less when frame time
struggles, batched render (setTransform, font on bucket
change, dpr ≤1.25). block glyphs ░▒▓█ (oz 15:18, blocks
palette specifically slow): font-fallback full-ink fillText
per cell/frame under glow shadowBlur was the cost — they
now render as alpha rects (`drawGlyph`, density=opacity,
shadow off) in body, emission, and explode paths.
`glyphPhysics` off/bounce/full page physics (oz 15:19,
default bounce): jet glyphs bounce off viewport sides and
page elements (collision rects sampled throttled 600ms, scan
cap 220/keep 64; per-element areas, oz 23:37 cards + dec 19
00:49 above-main too — header/nav/topbar/intro/hero panels/
stats/recursion/toolbar/footer are areas like cards,
innermost wins, a wrapper containing smaller candidates is
dropped so each element collides on its own, bare
headers/sections stay fallback areas;
stable per-element ids); glyphs spawned while pet is over a
card pass through that card until exit, others bounce; full
= hard hits (impact >140) bend that element only: underdamped
spring deformation around the impact point (skew ≤2.4deg,
scale ±0.028, rotate ≤0.9deg, translate ≤1.6px, elastic
overshoot, bendy not shaky), transform/origin restored,
own-transform elements skipped, max 16 bending.

constraints: floating pet is `pointer-events:none`,
aria-hidden, tabindex -1 while out; acts time-boxed, one at
a time (performance cap); reduced-motion: never floats, no
idle acts, click forms render as still frame; shape/glyph
carries the read, never colour alone (protanomaly).

## lanes (oz 2026-12-18 13:39)

- **per-page behaviours/items**: registry entries may carry
  `pages: [...]`; hosts declare `data-pet-page`. shipped:
  dashboard check-in perk, hub toy showoff, trackist note,
  gigglebitch glitch burst, kinesys waveform, builder-think
  (giggle+kinesys). per-page *items* = theme toy table already
  (24 toys); page items extend via registry entries.
- **global site-wide**: `pet-global.js` one-tag corner mount
  (bottom-left, canvas-only pointer events). adoption order:
  hub+dashboard (done, native) → blog/tacitus corner →
  selector properties via shared wrapper → toys → rest.
  not blanket-injected: each host adds the tag deliberately.
- **trackist easter egg only**: `data-pet-egg="trackist"` —
  hidden until ↑↑↓↓ or 7 clicks on `[data-pet-egg-trigger]`,
  remembered per browser. never a visible default there.
- **builder-mode face (gigglebitch + kinesys)**: host sets
  `data-builder-mode="on"` on <html>; pet enters `builder`
  guide state, caption, builder-think act. hooks shipped in
  pet-global.js; giggle/kinesys host wiring is their chats'
  slice (add tag + toggle attribute).
- **site guide**: future lane, named not faked. guide hooks
  (states incl. builder, caption surface) exist; no assistant
  behaviour claimed until oz specs it.

## cat repertoire + desktop parity slices (oz dec 19 14:46–14:47)

tacitus is mostly a glitch cat, dog toy/fetch streak. cat
acts, ids mirroring desktop exactly, editor-weighted +
battery affinity like every registry act: `cat-rub-cursor`
(lean/rub toward cursor), `cat-poke-cursor` (glyph paw,
visual only — never moves/clicks the real cursor),
`cat-curious` (lean + `?`), `cat-knead` (alternating squash
+ paw marks), `cat-loaf` (flatten/widen, slow blink),
`cat-stretch` (elongate + yawn glyph), `cat-tail-flick`
(glyph tail arc), `cat-zoomies` (rapid pace/bounce; velocity
burst while out), `cat-stare` (still, gaze locked),
`cat-knock-toy` (knocks the toy, home or out), `cat-sleep-curl`
(shrink/curl, eyes shut, z/Z). cat acts ride idle/click/page
pools at home and the out pool while wandering/following.

parity slices shipped this pass (desktop -> web):
- toy follows him out of the container (scroll/chase/wander/
  follow): own small fixed canvas, shrunk while out,
  drag/throw with pointer capture, thrown = fetch (he
  chases), `toy-catch` reactive: 70% catch at neutral
  battery, energy/calm tilt up, droop/jitter down,
  editor multiplier scales (0 = always bonk-miss off
  him); catch = carry ~2.6s then drop with a toss,
  cat-knock-toy/toy-fling knock it out there too. toy element
  is the only extra pointer surface; page stays clickable.
- act stacking: up to three visual acts compose (primary +
  two stacked, `data-pet-act-stack`); float/explode acts
  never stack. sampling excludes already-active acts.
- idle ungated: 6s alone (was 20s), 2.5s checks, higher
  chance, follow/wander included via the out pool;
  `idleActs`/`idleIntensity` settings still govern.

desktop-only exceptions (named, not faked on web): always-
on-top overlay over other apps, fullscreen-app hide,
passkey-ceremony topmost drop, tray/keybind/palette
commands, per-app window awareness, dragging the pet
himself around the OS desktop. web-only: page-element
glyph physics/bendy panes, scroll-follow, per-page acts.
settings sync across web/desktop still has no shared store
(web cookie/localStorage vs desktop ini, same keys) — an
endpoint remains oz's call.

## audio-reactive (oz dec 19 16:16, desktop parity)

bobbing/colours from playing sounds. shared pure params:
`audioBands(fftBytes, sampleRate)` -> bass 20-250hz /
mid 250-4000 / high 4000-16000 (0..1);
`audioReactiveParams(bands, prev, batt, intensity, still)`
-> beat (bass/mid transient), bob amplitude, glyph
density, churn, hue shift, brightness, sparkle. battery
mood composes (droop dampens; energy/inspiration amplify;
glitch adds churn). settings in theme sheet pet pane:
`audioReactive` toggle + `audioIntensity` 0-200%.
reduced motion = all zero, no analyser attached.

sources in order: host analyser
(`window.CasuPetAudioAnalyser` / `casu:audio-analyser`
event), host levels (`casu:audio-levels`
{bass,mid,high} — named fallback for cross-origin
player/stream audio the page cannot analyse itself;
music surfaces dispatch this), same-page media via
`captureStream` (playback untouched), then
`MediaElementSource` for same-origin/CORS media only —
cross-origin media is never hijacked (rerouting can
silence it). `data-pet-audio` on the canvas names the
live source (`host|levels|capture|element|none`); no
safe source = neutral pet, never fake levels.

## forms + movement components (web parity, oz dec 19 16:35)

desktop la.pet forms converged on web: forms cloud/cat
(cat = body mass low, head, triangle ears, tail rising off
right hip, front paws; eye holes ride the cat head), ~0.8s
density morph, no pop. every registry act declares
`form: any|cat|viz` + `movement:` one of stay, arc-cursor,
pounce-cursor, approach-retreat-cursor, approach-cursor,
approach-toy, approach-home, dart, arc-relative. cat acts
weight x1.6 in cat form, x0.7 in cloud, and starting one
morphs him cat first. settings `formPreference`
auto|cat|cloud (default auto) + `formLingerSecs` (25) in
theme settings pet pane. barrel-roll = rotation + lateral
arc-relative travel landing at anchor; spin = in-place.
readable cat poses by silhouette: knead alternating paw
lift/press, loaf wide flat + tail wrapped front + paws
tucked, stretch elongated + paw extended, rub arched/head
press, curious ears up/head tilt, zoomies sprint stretch +
speed streaks, sleep-curl ring silhouette.
