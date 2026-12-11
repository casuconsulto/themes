# theme token schema

a theme definition is one json file, `themes/<id>.json`. this is the
reference for every field: meaning, type, and the default used when a
theme omits it. `schema.json` is the same schema for tooling;
`generate.py` validates against it (unknown keys are rejected).

the schema was designed against the most structural themes we have —
the player's bbs and terminal, the dashboard's vhs, studio, helm, and
classic — not around playa. playa is the least structural theme in
the set (the player's base stylesheet *is* its language); a schema
that only fit playa would be a palette schema, which is the failure
mode this repo exists to kill. every token below exists because at
least one real theme does the thing it describes; the evidence column
says which.

## top level

| field | type | default | meaning |
|---|---|---|---|
| `id` | string, slug | required | theme id; becomes `data-theme="<id>"`. |
| `name` | string | required | display name for pickers. |
| `origin` | string, project slug | required | project that originated the theme (`dashboard`, `la.playa`, `trackist`). selectors segregate themes by origin with group headings, host project first (oz, dec 11). random rolls across all groups. |
| `description` | string | `""` | one line: what the language is. |
| `scheme` | `"dark"` \| `"light"` \| `"auto"` | `"dark"` | color scheme. `auto` follows `prefers-color-scheme` (dashboard classic). emitted as `color-scheme` in canonical output. |
| `font` | object | required | see below. |
| `colors` | object | required | the theme's colors — for a multi-palette theme, its default palette. |
| `colorsDark` | object | none | dark color set for `scheme: "auto"` themes (dashboard classic): subset override resolved over `colors`, emitted under `@media (prefers-color-scheme: dark)`, contrast-gated like `colors`. rejected unless scheme is `auto`. |
| `structure` | object | all defaults | the reskin tokens. |
| `palettes` | array | `[]` | color schemes inside the theme. empty = single-palette theme (playa, hub). |
| `defaultPalette` | string | first palette | palette id used when none is stored. |
| `escapeHatch` | object | none | bespoke css, with a required `reason`. last resort. |

### font

| field | type | default | meaning |
|---|---|---|---|
| `font.preferred` | string, slug | required | preferred font slug (e.g. `gohu`, `bigblueterm`, `mononoki`). font follows theme: picking the theme switches to this font; a manual pick sticks until the next theme change. font files are not hosted here. |

## colors

canonical semantic names. projects whose stylesheets speak other
names map them through an adapter (`adapters/<project>.json`) rather
than renaming anything. all values are css colors (`#rgb`, `#rrggbb`,
`#rrggbbaa`, `rgb()`, `rgba()`, `color-mix()`).

| token | meaning | evidence |
|---|---|---|
| `background` | page ground | everywhere |
| `surface` | panel/card ground, one step off background | player `--pane`, dashboard `--card` |
| `surfaceRaised` | raised panel / hover ground | player `--pane2` |
| `separator` | hairline row separators | player `--row` |
| `border` | ordinary borders | player `--line`, dashboard `--line` |
| `borderStrong` | emphasis/dashed borders, must read stronger than `border` | player `--line-strong`, dashboard `--btn-line` |
| `dim` | disabled/dim elements | player `--dim` |
| `text` | primary text | player `--text`, dashboard `--ink` |
| `muted` | secondary text (contrast-gated, see below) | everywhere |
| `positive` | go / playing / ok accent | player `--green`, dashboard `--ok` |
| `warning` | caution accent | player `--amber`, dashboard `--warn` |
| `attention` | attention/banner surface (dashboard pairs it with `onHighlight` text; playa's onHighlight is text-on-pink — adapters decide the pairing) | dashboard `--yellow` (every theme/palette sets it; deriving it from `warning` broke banner contrast in 13 of 55 combos, dec 11) |
| `highlight` | hot accent (selection, markers) | player `--pink`, dashboard `--bad` is close but not identical — adapters decide |
| `info` | links / interactive accent | player `--cyan`, dashboard `--blue` |
| `danger` | error/destructive accent | player `--red`, dashboard `--bad` |
| `tint` | hover/selected background tint | player `--tint` |
| `tintActive` | playing/active background tint | player `--tint2` |
| `onPositive` | text on a `positive` button | player `--on-green` |
| `onInfo` | text on an `info` button | player `--on-cyan` |
| `onHighlight` | text on a `highlight` button | player `--on-pink` |

all 19 are required in `colors`. a palette overrides any subset;
missing keys inherit the theme's `colors`. (terminal's 34 palettes
and bbs's 5 are the multi-palette case; their derived values —
muted dimming, tints, on-colors — are computed by whoever writes the
definition, as the player's generator does today. the schema stores
resolved colors, not recipes.)

### the contrast gate

`text` and `muted` must each clear **4.5:1** (wcag aa body text)
against `background` and against `surface` — four pairs, checked in
the theme's `colors` and in every palette's resolved colors. below
the floor is a validation error: the definition does not generate.
4.5:1 is the floor trackist's generator already gates its palettes
at; the dashboard audit standard (ink/paper and muted/paper ≥ ~5.7:1)
is the aim, not the floor. playa, the first extraction, clears the
gate with room — text 18.83:1 / 18.29:1 and muted 8.15:1 / 7.92:1
against background / surface — which is why this is a gate and not
a warning. all failures are reported at once, with ratios, so
fixing a definition is one pass.

how values are read:

- hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) and `rgb()`/`rgba()`
  (comma or space syntax, % channels) are parsed.
- alpha is composited, not ignored: a translucent `text`/`muted` is
  measured over its ground, a translucent `surface` over
  `background` (glass cards). a translucent `background` is
  rejected — what shows through a page ground is unknowable here.
- `color-mix()`, `var()`, and `transparent` in a gated token
  (`text`, `muted`, `background`, `surface`) are rejected, not
  skipped. skipping would make the gate opt-out by spelling: write
  `muted` as a color-mix and no pair is ever checked. the schema
  stores resolved colors, not recipes, so resolve the value to
  hex/rgb in the definition, where the gate can see it. non-gated
  tokens may still use those forms.

## structure

every token has a default, so a theme only states what makes it
itself. defaults are the neutral middle (playa-shaped: rounded,
soft-shadowed, unmarked) — a theme that states nothing structural is
a recoloring and should not ship.

### radius

| token | type | default | evidence |
|---|---|---|---|
| `structure.radius.card` | css length | `8px` | dashboard `--radius` (0 bbs/terminal/gameboy/c64, 14px midnight); player hub/bbs/terminal square everything |
| `structure.radius.control` | css length | `8px` | buttons/inputs; dashboard pills derive from `--radius` |
| `structure.radius.sheet` | css length | `14px` | player now-bar/drawer sheets; dashboard sheet radius |

### border

| token | type | default | evidence |
|---|---|---|---|
| `structure.border.width` | css length | `1px` | hub 2px, gameboy 3px, bbs 3px |
| `structure.border.style` | `solid` \| `double` \| `dashed` | `solid` | bbs double-line panels and headers |
| `structure.border.emphasisWidth` | css length | `1px` | hub 2px panel borders, studio 6px card accent edge |

### shadow

| token | type | default | evidence |
|---|---|---|---|
| `structure.shadow.style` | `none` \| `hard` \| `soft` \| `glow` \| `inset` | `soft` | hub hard offset, bbs/terminal/midnight none, phosphor/vhs/helm glow, studio inset |
| `structure.shadow.value` | css shadow | `0 8px 28px rgba(0,0,0,.65)` | dashboard `--shadow` verbatim per theme |

### overlay and background

| token | type | default | evidence |
|---|---|---|---|
| `structure.overlay.kind` | `none` \| `scanlines` \| `halftone` \| `halftone-scanlines` \| `grid-floor` \| `frame` | `none` | terminal/phosphor/vhs scanlines, hub halftone+scanlines, synthwave grid floor, c64 frame border |
| `structure.overlay.intensity` | number 0–1 | `0.2` | hub's field is "very quiet", terminal's faint crt |
| `structure.background.kind` | `flat` \| `halftone` \| `gradient` | `flat` | hub dot field, synthwave gradient |

### typography

| token | type | default | evidence |
|---|---|---|---|
| `structure.typography.headingCase` | `none` \| `uppercase` \| `lowercase` | `none` | bbs/gameboy/c64/studio/helm uppercase headings |
| `structure.typography.headingLetterSpacing` | css length | `0` | bbs .08em, helm .11em, studio .09em |
| `structure.typography.buttonCase` | `none` \| `uppercase` \| `lowercase` | `none` | hub/helm uppercase buttons |
| `structure.typography.buttonLetterSpacing` | css length | `0` | hub .04em, helm .06em |
| `structure.typography.headingShadow` | `none` \| `chroma` \| `glow` | `none` | hub/vhs chromatic aberration, phosphor/helm glow |
| `structure.typography.lineHeight` | number | `1.5` | terminal 1.45 dense |

### markers

| token | type | default | evidence |
|---|---|---|---|
| `structure.markers.section` | string | `""` | hub `▸ `, bbs `── `, terminal `$ ` |
| `structure.markers.groupClosed` | string | `""` | bbs `[+] ` |
| `structure.markers.groupOpen` | string | `""` | bbs `[-] ` |
| `structure.markers.cursor` | `none` \| `block-blink` | `none` | hub/terminal blinking block after the wordmark |

### selection and focus

| token | type | default | evidence |
|---|---|---|---|
| `structure.selection.background` | color token name or `default` | `default` | hub highlight, bbs reverse-video (text), terminal positive |
| `structure.selection.color` | color token name or `default` | `default` | bbs background, hub background |
| `structure.focus.outlineWidth` | css length | `2px` | hub focus outline |
| `structure.focus.outlineColor` | color token name | `info` | hub cyan outline |
| `structure.focus.outlineOffset` | css length | `2px` | hub offset |

### density

| token | type | default | evidence |
|---|---|---|---|
| `structure.density.scale` | `compact` \| `normal` \| `roomy` | `normal` | terminal dense rows |
| `structure.density.rowPaddingY` | css length | `12px` | player rows 12px, terminal 8px |

### chrome

| token | type | default | evidence |
|---|---|---|---|
| `structure.chrome.topbar` | `plain` \| `pane` \| `boxed` \| `titlebar-dots` | `plain` | bbs/terminal pane status bar, studio boxed topbar, terminal title-bar dots |
| `structure.chrome.card` | `plain` \| `accent-edge` \| `glass` \| `boxed-sections` | `plain` | studio left accent edge, helm glass blur cards, vhs boxed sections |
| `structure.chrome.cardBlur` | css length | `0` | helm backdrop blur 5px |

## palettes

```json
"palettes": [
  { "id": "amber", "name": "Amber phosphor", "colors": { "background": "#120b00" } }
]
```

`id` (slug, unique in the theme) and `name` are required; `colors`
overrides any subset of the theme's colors. a palette may carry
`scheme: "dark" | "light"` (terminal's light palettes), emitted as
`color-scheme` in the palette rule. generated as
`:root[data-theme="<id>"][data-palette="<palette>"]`. the bare
`:root[data-theme="<id>"]` rule always carries the default palette's
resolved colors, so a missing or stale palette attribute still looks
like the theme.

## escape hatch

```json
"escapeHatch": {
  "reason": "studio's meter strip is a three-stop gradient bar no token describes",
  "css": ":root[data-theme=\"studio\"] .meter { ... }"
}
```

`reason` is required — if you can't say why no token covers it, a
token probably should. escape-hatch css is emitted verbatim after the
generated rules. it is project-shaped by nature (it names classes),
so it only travels to projects that have those classes; prefer adding
a token.

## generated output

canonical generation emits, per theme:

- `:root[data-theme="<id>"]` with every resolved token as a
  `--theme-*` custom property (colors flattened, structure flattened
  with dashes: `--theme-radius-card`, `--theme-border-style`, …) and
  `color-scheme` when `scheme` is not `auto`.
- one `:root[data-theme="<id>"][data-palette="..."]` rule per palette
  with that palette's resolved colors.
- universal structural rules the tokens imply and that are safe on
  any page: `::selection` (when not `default`), `:focus-visible`
  outline, heading case/letter-spacing. everything component-shaped
  (cards, topbar, markers, density) is the adopting project's
  language layer mapping tokens onto its own markup — the tokens are
  the contract, the mapping is local.
- escape-hatch css, verbatim, last.

adapter generation (`--adapter dashboard`) emits the project's
variable names for colors, in the adapter's declared order, so a
project can vendor a theme without renaming its stylesheet — plus
the canonical structure tokens and universal rules (structure is
canonical even when color names are not; the dashboard migration,
dec 11, is the first adapter consumer of structure). two adapter
extras: `_derived` declares project vars computed from resolved
colors (`"--yellow": "color-mix(in srgb, {warning} 22%, {surface})"`,
emitted per theme/palette/dark set with values substituted), and
`_structureVars` binds project vars to structure tokens
(`"--shadow": "shadow.value"`, `"--radius": "radius.card"`).
