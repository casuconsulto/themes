# history / design notes

material relocated from the README during the newcomer readme pass.

## extraction history

the global set is 24 themes: the dashboard's 13 (hub, phosphor,
terminal, bbs, classic, gameboy, c64, vhs, paper, midnight,
synthwave, studio, helm) plus playa, plus trackist's ten (lsdj,
nanoloop, renoise, fasttracker2, impulse, protracker, milky,
famitracker, deflemask, sunvox) extracted dec 13 2026 — lsdj/
nanoloop in the material pilot, the other eight in the batch.
trackist's 34-palette library stays local for now (open call).

state of the extraction (dec 11, 2026):

- **playa** — extracted, first. la.playa vendors it back
  (`assets/themes-playa.css` in the player) as the proof of the loop.
- trackist ten — extracted dec 13, 2026 (lsdj/nanoloop material
  pilot, remaining eight batch): single shared definitions,
  origin trackist, one default palette each,
  `adapters/trackist.json` for trackist to consume them back.
- dashboard 13 — migrated dec 11, 2026 (reskin pass): definitions
  with real structure tokens, adapters/dashboard.json, vendored
  generated css in the dashboard. schema additions from that pass:
  colorsDark (classic auto), per-palette scheme (terminal light
  palettes), attention token (dashboard --yellow), adapter
  structure/derived vars, and the 4.5:1 contrast gate.
- player hub/bbs/terminal — not yet migrated at that date.

other dated notes formerly in the README: the derived subset font
faces + generated `fonts.css` + preload snippet became canonical in
`fonts/` via `tools/subset-fonts.py` (dec 16 2026); the shared
selector component rule is oz's, dec 15 2026;
`adapters/hub-language.json` came from the dec 13 2026 rollout;
`material.css` is the shared material renderer from dec 13 2026.
see also `ROLLOUT-AUDIT-2026-12-13.md`.

vercel hosting retired 2026-12-18: themes.casuconsulto.click is
served from the box (caddy + shim running `api/router.js`);
`vercel.json` remains as the legacy-named routing config the shim
consumes. the gated ci preview-smoke job that deployed previews
to vercel was removed 2026-12-24; deploys are deploy-budget
driver channels (preview + service).
