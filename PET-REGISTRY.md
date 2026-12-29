# pet registry — shared behavior registry, adapters per codebase

oz dec 21 2026: web pet to parity with desktop pet; both pets
share one behavior registry, each codebase translates it.
themes are reskins, not palettes (oz dec 21): registry pose/form
definitions are shape; adapters render them in their own
material, they do not recolor a shared bitmap.

## source of truth

`pet-registry.json` in this repo (themes). 63 acts: union of
web (50) and desktop (61 core + cat-perch + examine-content).
52 acts run on web; 11 are desktop-only, named with reasons in
`platformNote`, never faked on web: toy-carry (deferred, needs
toy-possession state), viz-spectrum/scope/spectrogram/waveform
(la.playa audio forms), keyboard-transform (physical typing),
cat-perch (window furniture), examine-content (uia content),
cat-wrap (desktop wrap/wall modality, oz dec 28 slice 3),
cat-fall + cat-climb (desktop gravity modality / room
terrarium, oz dec 28 slice 4; sampled only while gravity
is on, preview forces it; visibility budget weight
1.2/1.0, cooldown 30s/45s).

per act: id, kind, cat (cat acts), glyph/shape/pages,
triggers, minClicks, weight, cooldownMs, durMs, durMinMs/
durMaxMs where ranged, form, movement, affinity, outOfCage,
invented (`tacitus` | `desktop` | absent), platforms,
params (parametric acts, oz dec 27 2026 slice 1): list of
{key, kind, min, max, default, sampleMin?, sampleMax?};
kind is an open set (number/integer/angle today), adapters
refuse unknown kinds/keys and out-of-range values loudly.
first parametric act: bat-toy(strength, angle), subsuming
cat-knock-toy (legacy ids knock-toy and cat-knock-toy are
aliases). desktop samples/pins/applies params; web emits
them in BEHAVIORS but its sampler does not apply them yet
-- named gap, not a fake.
chains (parametric slice 2, oz dec 28 2026): top-level
`chains` list -- steps (act, sampled param ranges,
wait-condition, optional travel), weight/cooldownMs/
triggers/form/affinity/platforms, optional chain params
and loopFrom/loopCountParam. desktop samples/dispatches
chains (self-rally, wind-down, zoomie-lap); web ignores
the section -- named gap, not a fake. cooldowns gate
sampling entry only, chain steps never consume act
cooldowns. visibility budget (oz dec 28): rarity by
relative weight, cooldowns anti-repeat only (45s cap,
60s long settled/viz); expected sightings/hour at
defaults computable from the registry.
edgePreference (wrap/wall modality, oz dec 28 slice 3): optional
per-act bias (`wrap` | `parkour`) for the desktop edge-resolution
roll -- preference biases, whim floor keeps every outcome nonzero.
desktop reads it; web ignores the field (no wrap modality on web
yet) and cat-wrap is filtered out by platforms -- named gap, not
a fake. cat-wrap visibility: weight 1.0, cooldown 45s, ~2% of the
idle pool (~5.8 sightings/hour sometimes-mode at defaults).
depth param (z modality, oz dec 28 slice 5): bat-toy /
cat-zoomies / cat-loaf declare `depth` (-100 far ..
100 near); desktop samples it as the act's z target /
bat impulse z component. web emits the param but has
no z modality yet -- named gap, not a fake.
legacy aliases live in `aliases`, not as acts. value conflicts
between the old registries and their resolutions are recorded
in `conflicts` — read before retuning. headline: cat-act
tuning is desktop's resident-companion values everywhere now
(idle-only; cooldowns capped by the dec 28 visibility budget).

web terrarium (oz dec 29 2026): `terrarium/` is the game-oriented
web room, prototype-first modality lane. it consumes this
registry via generated `terrarium/registry-data.js`
(build-terrarium-registry.mjs, test-pinned) and closes, for that
surface: chains sampled/run (self-rally/wind-down/zoomie-lap),
bat-toy strength/angle/depth params applied with contact +
depth-plane whiffs, wrap/wall modality + cat-wrap, gravity +
cat-fall/cat-climb, z modality with +z/-z gait interpolation.
pet.js embeds still carry the gaps named above. terrarium gaps
(viz/keyboard/examine/toy-carry/cat-perch never faked, pose-level
rendering for many acts) are named in terrarium/README.md.

## web adapter (done dec 21)

`build-pet-registry.mjs` generates the marked BEHAVIORS block
in pet.js from the registry; pet.js stays single-file for
vendoring (hub + dashboard copies byte-identical). translation:
cooldownMs→cooldown, durMs→dur, durMinMs/durMaxMs→durMin/
durMax (web startAct samples the range), trigger `toy`→
`reactive`, invented emitted only for tacitus acts, platform
fields filtered out. test pin: tests/test_pet.mjs regenerates
and asserts no diff + platform filtering. edit the registry,
run `node build-pet-registry.mjs`, never hand-edit the block.

pose parity shipped with it: formDensity soft sdf edge +
interior ceiling + extremity fade (registry `poses.falloff`),
sleep-curl thick annulus/head tucked/ears/tail over nose,
loaf soft with distinct head, cat-bat-cursor + cat-ear-twitch
implemented on web (poses bat/ear).

## desktop adapter (deck chat lane, not done here)

goal: PetBehaviors.cs stops being a hand-ported copy and
becomes a parser/adapter over a vendored pet-registry.json.

1. vendor: copy themes/pet-registry.json into casu-deck.
   module-local is fine and preferred if a core change would
   bump the snapshot (PetBehaviorRegistry.cs already carries
   that rationale): put the json + parser in modules/la.pet/,
   generate or parse at module load. core PetBehavior type can
   stay as the runtime shape; the adapter fills it.
2. translation rules desktop-side:
   - kind `cat` + cat field → desktop kind: rub→cat-rub,
     poke→cat-poke, inspect→cat-curious, knead→cat-knead,
     loaf→cat-loaf, stretch→cat-stretch, tail→cat-flick,
     zoomies→cat-zoomies, stare→cat-stare, knock→cat-knock,
     sleep→cat-curl, bat→cat-bat, ear→cat-ear, perch→cat-perch.
   - invented `tacitus`|`desktop` → Invented true.
   - durMinMs/durMaxMs → DurMinMs/DurMaxMs; DurRange long
     ranges (loaf/sleep-curl/nap) now come from data, the
     hardcoded switch can go.
   - movement: registry declares approach-toy on toy-fling/
     hub-toy-showoff/toy-catch and dart on scroll-follow
     (web declarations, desktop previously stay/omission).
     ignore movement for toy/scroll kinds if desktop geometry
     owns it; do not treat as behavior change.
   - triggers/minClicks: registry values are desktop's own
     tuning already; IgnoreMinClicks doctrine unchanged.
   - platforms: desktop runs all 63. cat-perch +
     examine-content stop being module-declared special cases
     in data (still module-implemented); IsModuleDeclared can
     key off a registry flag if wanted — add `moduleDeclared`
     upstream here rather than forking the data.
3. poses: registry `poses` section is the shared read
   (falloff + sleep-curl/loaf/bat/ear parameters). desktop
   PetForms.cs is the reference rendering; if its proportions
   change, update registry poses in themes in the same pass.
4. sync discipline: registry changes land in themes first,
   then vendor to hub/dashboard pet.js (regenerate) and to
   casu-deck json. a registry diff with no adapter regen is
   the drift this exists to kill; tests on both sides pin it.

## adding an act

one registry entry + renderer work per platform that claims
it. an act a platform cannot render stays out of its
`platforms` list with a `platformNote` reason — named gap,
never a fake. declared act params live in the registry
(params, above); editor-only tuning params (zoomies legs,
examine taps) stay adapter-local until a second consumer
needs them.

visibility retune (oz dec 29: never seen bat-toy land):
bat-toy weight 2.0 -> 3.0, self-rally 1.2 -> 1.8,
cooldowns unchanged (entry-only anti-repeat). the dead
stage was desktop-side (contact centre clamped a
window-half from the floor, paw out of range of a
floor-resting toy); weights alone were not the fix.
