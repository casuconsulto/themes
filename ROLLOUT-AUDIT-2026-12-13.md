# theme rollout audit — 2026-12-13

oz asked whether the theme thing ever finished. core: yes (dec 11).
rollout to every project: no. this is the audit, live-checked
2026-12-13 ~03:38 cst against the deploy-budget registry (34
projects) plus source inspection. raw live probe:
`~/workspace/theme-rollout/audit-live.json` (vm-local).

contract: `CONTRACT.md` in this repo. every project gets a selector
somewhere; placement/gating is the project's own; one shared
component; one `casu-theme` cookie; theme css vendored, boot snippet
inline, selector hosted from themes.casuconsulto.click (live,
healthz contract 1, 14 themes).

## already adopted

| project | state |
|---|---|
| dashboard | all 14 themes, reference instance |
| gigglebitch (glitch) | all 14 themes |
| player (tunes / la.playa) | restricted to hub/playa/bbs/terminal — full parity owed |
| hardchats (hub subpath) | restricted to phosphor/bbs/terminal/hub — full parity owed; bownser canonical copy sync also flagged dec 11 |
| ransom | adopted (built dec 12 with it) |
| themes | the endpoint itself, landing demo mounts the selector |
| trackist | bespoke: own 11 deep themes incl. hub, own selector. contract convergence (casu-theme cookie read/write, trackist-only picks preserved elsewhere) not done |

## not adopted — hub-language properties (shared vars, legacy toggle)

these speak the shared hub css variable language (`--bg`, `--ink`,
`--cream`, `--cyan`, …) and most still load the legacy
`shared/js/theme-toggle.js` (`◐ dark` / `◐ paper`,
localStorage `casuconsulto-theme`). gigglebitch's adapter already
maps canonical tokens onto this vocabulary, so adoption here is a
batch job: vendored theme css via a hub-language adapter + boot
snippet + hosted selector replacing the legacy toggle, legacy
light→paper / dark→hub migration per contract.

- projects-hub (casuconsulto.click) — selector behind the pet
  mini-glitch easter egg, oz's mechanism, never built. hub
  subpaths (cad-pems, bidipoqo, socials, iop, how-i-use-ai, infra,
  privacy) inherit whatever the hub shell does; hardchats already
  adopted separately.
- art-plates (plates), daily, essays-reader, journal-reader,
  living-wiki-explorer, lyrics-database, markus-mirror,
  suno-explorer — legacy toggle present in source.
- ipa-playground, rhymecrafter (barback) — hub vars, no toggle
  found in index; selector placement is new.
- docs + wiki (docs-site, one source, two hosts) — simpler var set
  (`--bg/--ink/--panel/--pink/…`), needs its own small adapter.
  note: registry also has living-wiki-explorer claiming
  wiki.casuconsulto.click; docs-site wiki entry duplicates it.
  which one actually serves wiki is a registry question to settle
  during adoption, not assume.
- queue-viewer — in vercel-apps, hub vars + legacy toggle, but
  **not in the deploy-budget registry**; host/deploy path unknown.
  flag, don't invent.

## not adopted — bespoke variable languages

each needs its own adapter mapping canonical tokens to its vars
(or canonical aliasing), then the same boot + selector wiring.
a selector that doesn't actually reskin the project is a fake
finish and doesn't count.

- cybergnosis, kinesys (src/ build — check how index is produced),
  music (build.py), orchestration, ozmos-343 (343),
  recomp-launcher (recomp), rng, wordspace

## exempt / blocked, with reasons

- agenda, deploy-budget, digest-api — api services, no ui. exempt.
- aohell — not live yet (root 000), under active build in another
  chat dec 13. do not touch from here; new-project rule says it
  ships with the selector, flag to that chat instead.
- game — source exists, canonical root not answering (000);
  preview-first project. adopt in source, verify on preview,
  prod is that project's own call.
- baph — 404, no source dir in registry. blocked on source.
- retention-pond-page — live vercel.app page, no source dir.
  blocked on source; also not on casuconsulto.click, so the
  cookie wouldn't reach it anyway.

## finish plan

1. hub-language adapter (generalize gigglebitch's) + shared
   adoption pattern in `shared/` so propagation is sync, not
   12 hand edits. tests in this repo + per-project harness where
   one exists.
2. batch a: hub (easter egg) + legacy-toggle properties.
3. batch b: docs/wiki, ipa, barback.
4. batch c: bespoke properties, one adapter each.
5. parity: player + hardchats to full 14; trackist cookie
   convergence.
6. every batch: preview first (`<label>.preview.casuconsulto.click`
   via the deployment driver), browser-verify the selector
   actually reskins + cookie persists across two subdomains,
   then prod as a deliberate batch through the driver with the
   deploy token observed live. lowercase typography, mobile
   layout checked at phone width, no `autocomplete="off"`.
7. owed after: oz's phone check (cookie persistence, selector
   width) — device proof, can't be claimed from here.
