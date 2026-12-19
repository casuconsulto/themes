// components.mjs — global component registry manifest (oz dec 18
// 2026 13:49: "since we have the global theme component, we can
// have just a global component registry, and have the pet be one
// too, and add interlinking between entities in the registry").
//
// one manifest, hosted at themes.casuconsulto.click/v1/
// components.json, runtime at /v1/components.js. each component
// declares: mount (script/css/auto attr/manual api), settings
// schema (rendered by any settings surface — the theme sheet
// renders pet toggles from this, not from hand-wired code),
// dependencies, and interlinks to other registry entities.
// status: live = wired and shipped; declared = registered shape,
// host wiring still owed. settings persist per component
// namespace in the casu-components cookie (localStorage mirror
// fallback), never in casu-theme — theme state stays theme state.

export const COMPONENTS_VERSION = 1;
export const SETTINGS_COOKIE = 'casu-components';

// pet action probability editor (oz dec 18 2026 19:14):
// every registry act, default weight as authored in pet.js
// BEHAVIORS. the sheet renders a multiplier slider per act
// (100% = registry weight, 0 = disabled); only changed
// multipliers persist in pet.actionWeights. test pins this
// list against pet.js so the two can't drift.
export const PET_ACTIONS = [
  { id: 'flinch', label: 'flinch', weight: 3 },
  { id: 'hop-burst', label: 'hop burst', weight: 2 },
  { id: 'scatter', label: 'scatter', weight: 1 },
  { id: 'glyph-heart', label: 'glyph heart', weight: 1.4 },
  { id: 'glyph-star', label: 'glyph star', weight: 1.4 },
  { id: 'glyph-note', label: 'glyph note', weight: 1.2 },
  { id: 'shape-heart', label: 'shape heart', weight: 1.2 },
  { id: 'shape-star', label: 'shape star', weight: 1.2 },
  { id: 'shape-moon', label: 'shape moon', weight: 1 },
  { id: 'shape-spiral', label: 'shape spiral', weight: 1 },
  { id: 'spin', label: 'spin', weight: 1 },
  { id: 'toy-fling', label: 'toy fling', weight: 1.1 },
  { id: 'nap', label: 'nap', weight: 1 },
  { id: 'sparkle-burst', label: 'sparkle burst', weight: 1.3 },
  { id: 'wave', label: 'wave', weight: 1.4 },
  { id: 'zoom-chase', label: 'zoom chase', weight: 1.6 },
  { id: 'scroll-follow', label: 'scroll follow', weight: 1 },
  { id: 'glance-page', label: 'glance page', weight: 1 },
  { id: 'echo-ghost', label: 'echo ghost', weight: 0.9 },
  { id: 'melt-reform', label: 'melt reform', weight: 0.9 },
  { id: 'constellation', label: 'constellation', weight: 0.9 },
  { id: 'comet', label: 'comet', weight: 0.7 },
  { id: 'yawn', label: 'yawn', weight: 1 },
  { id: 'hiccup', label: 'hiccup', weight: 0.9 },
  { id: 'dash-checkin-perk', label: 'dash checkin perk', weight: 1.2 },
  { id: 'hub-toy-showoff', label: 'hub toy showoff', weight: 1.1 },
  { id: 'trackist-note', label: 'trackist note', weight: 1.6 },
  { id: 'giggle-glitch-burst', label: 'giggle glitch burst', weight: 1.4 },
  { id: 'kinesys-waveform', label: 'kinesys waveform', weight: 1.4 },
  { id: 'builder-think', label: 'builder think', weight: 1.2 },
  { id: 'cat-rub-cursor', label: 'cat rub cursor', weight: 1.3 },
  { id: 'cat-poke-cursor', label: 'cat poke cursor', weight: 1.2 },
  { id: 'cat-curious', label: 'cat curious', weight: 1.3 },
  { id: 'cat-knead', label: 'cat knead', weight: 1.2 },
  { id: 'cat-loaf', label: 'cat loaf', weight: 1.2 },
  { id: 'cat-stretch', label: 'cat stretch', weight: 1.1 },
  { id: 'cat-tail-flick', label: 'cat tail flick', weight: 1.2 },
  { id: 'cat-zoomies', label: 'cat zoomies', weight: 0.9 },
  { id: 'cat-stare', label: 'cat stare', weight: 1 },
  { id: 'cat-knock-toy', label: 'cat knock toy', weight: 1.1 },
  { id: 'cat-sleep-curl', label: 'cat sleep curl', weight: 1 },
  { id: 'toy-catch', label: 'toy catch (reactive)', weight: 1 },
  { id: 'explode-teleport', label: 'explode teleport', weight: 1.5 },
  { id: 'explode-idle', label: 'explode on his own', weight: 0.25 },
  { id: 'barrel-roll', label: 'barrel roll', weight: 1.3 },
  { id: 'orbit-loop', label: 'orbit loop', weight: 1.2 },
  { id: 'dive-swoop', label: 'dive swoop', weight: 1.2 },
  { id: 'shrink-peek', label: 'shrink peek', weight: 1 },
  { id: 'glyph-rain', label: 'glyph rain', weight: 1 },
  { id: 'split-echo', label: 'split echo', weight: 0.9 },
];

export const COMPONENTS = [
  {
    id: 'theme-selector',
    name: 'theme selector',
    version: 1,
    status: 'live',
    description: 'shared theme/palette/font selector; picks persist immediately',
    mount: {
      script: 'https://themes.casuconsulto.click/v1/selector.js',
      css: 'https://themes.casuconsulto.click/v1/selector.css',
      autoAttr: 'data-casu-selector',
      manualApi: 'CasuThemes.mount(root, config)',
    },
    settings: [],
    dependencies: [],
    interlinks: [
      {
        to: 'pet',
        via: 'settings-sheet',
        status: 'live',
        description: 'theme sheet renders pet toggles from pet settings schema; toggling persists + applies live',
      },
      {
        to: 'pet',
        via: 'event:casu:theme-change',
        status: 'live',
        description: 'every committed pick dispatches casu:theme-change; pet reacts',
      },
    ],
  },
  {
    id: 'pet',
    name: 'tacitus pet',
    version: 1,
    status: 'live',
    description: 'living pet: battery behaviour, behaviour registry, per-page acts',
    mount: {
      script: 'https://themes.casuconsulto.click/v1/pet.js',
      globalScript: 'https://themes.casuconsulto.click/v1/pet-global.js',
      autoAttr: 'data-casu-pet',
      manualApi: 'CasuPet.mount(canvas, opts)',
    },
    settings: [
      {
        // oz dec 18 14:22 + 15:15: chase is a mode, not a
        // toggle. sometimes = probability roll; always = he
        // stays out of his container wandering the page,
        // choosing to chase/play/roam on his own; always
        // follow = continuous cursor/tap follow. internal
        // values sometimes/wander/follow so stored legacy
        // values migrate unambiguously: probability ->
        // sometimes, always (which meant follow) -> follow,
        // zoomChase true -> sometimes, false -> off.
        key: 'chaseMode',
        type: 'enum',
        label: 'pet chase mode',
        description: 'sometimes = probability; always = out wandering freely, chases/plays when he chooses; always follow = follows cursor/tap',
        options: [
          { value: 'off', label: 'off' },
          { value: 'sometimes', label: 'sometimes' },
          { value: 'wander', label: 'always' },
          { value: 'follow', label: 'always follow' },
        ],
        default: 'sometimes',
      },
      {
        key: 'chaseProbability',
        type: 'range',
        label: 'chase probability',
        description: 'chance per eligible click/tap/idle moment in sometimes mode',
        min: 0, max: 100, step: 5, unit: '%',
        default: 50,
      },
      {
        key: 'chaseSpeed',
        type: 'range',
        label: 'chase / float speed',
        description: 'how fast he flies when out of his container',
        min: 25, max: 200, step: 5, unit: '%',
        default: 100,
      },
      {
        key: 'chaseCooldownSec',
        type: 'range',
        label: 'chase cooldown',
        description: 'minimum seconds between sometimes-mode chases',
        min: 0, max: 120, step: 5, unit: 's',
        default: 25,
      },
      {
        key: 'floatSize',
        type: 'range',
        label: 'float size',
        description: 'his size while floating free, relative to home',
        min: 50, max: 150, step: 5, unit: '%',
        default: 100,
      },
      {
        key: 'scrollFollow',
        type: 'boolean',
        label: 'pet scroll-follow',
        description: 'leave his container and float along as you scroll',
        default: true,
      },
      {
        key: 'scrollIntensity',
        type: 'range',
        label: 'scroll-follow intensity',
        description: 'how readily scrolling brings him out; 0 = never',
        min: 0, max: 200, step: 10, unit: '%',
        default: 100,
      },
      {
        key: 'idleActs',
        type: 'boolean',
        label: 'pet idle acts',
        description: 'do things of his own accord when left alone',
        default: true,
      },
      {
        // oz dec 18 15:01: glyph palette picker like
        // gigglebitch — presets incl. all 16 gigglebitch
        // ascii palettes (oz 15:17) + custom chars (light ->
        // dense as typed), applies live.
        key: 'glyphPalette',
        type: 'enum',
        label: 'glyph palette',
        description: 'the glyphs he is made of; theme = per-theme set',
        options: [
          { value: 'theme', label: 'theme default' },
          { value: 'full-ascii', label: 'full ascii' },
          { value: 'blocks', label: 'blocks ░▒▓█' },
          { value: 'braille', label: 'braille ⠁⠉⠙⠿' },
          { value: 'binary', label: 'binary 01' },
          { value: 'hex', label: 'hex 0123456789ABCDEF' },
          { value: 'katakana', label: 'katakana ﾊﾐﾋｰｳｼﾅ' },
          { value: 'runes', label: 'runes ᚠᚢᚦᚨᚱ' },
          { value: 'symbols', label: 'symbols ✦★♥◆■' },
          { value: 'dense', label: 'giggle: dense' },
          { value: 'sparse', label: 'giggle: sparse' },
          { value: 'brutal', label: 'giggle: brutal' },
          { value: 'matrix', label: 'giggle: matrix' },
          { value: 'baroque', label: 'giggle: baroque' },
          { value: 'wet_socks', label: 'giggle: wet socks' },
          { value: 'liturgical', label: 'giggle: liturgical' },
          { value: 'meat_printer', label: 'giggle: meat printer' },
          { value: 'aphasia', label: 'giggle: aphasia' },
          { value: 'low_tide', label: 'giggle: low tide' },
          { value: 'braille_fog', label: 'giggle: braille fog' },
          { value: 'debt', label: 'giggle: debt' },
          { value: 'static_litany', label: 'giggle: static litany' },
          { value: 'moth_ball', label: 'giggle: moth ball' },
          { value: 'phoneme_soup', label: 'giggle: phoneme soup' },
          { value: 'wet_socks_2', label: 'giggle: wet socks 2' },
          { value: 'custom', label: 'custom (below)' },
        ],
        default: 'theme',
      },
      {
        key: 'glyphPaletteCustom',
        type: 'text',
        label: 'custom glyphs',
        description: 'your characters, light to dense, used when palette is custom',
        placeholder: '.:-=+*#%@',
        maxLength: 64,
        default: '',
      },
      {
        key: 'glyphRotation',
        type: 'range',
        label: 'glyph rotation',
        description: 'his glyphs cycle over time so they are not the same ones always; 0 = static',
        min: 0, max: 200, step: 5, unit: '%',
        default: 50,
      },
      {
        // oz dec 18 15:02: movement sheds glyphs opposite
        // the direction of travel, gravity trail. relabeled
        // density (oz dec 18 15:17 asked density + threshold;
        // shipped late) — key/default unchanged so stored
        // settings survive.
        key: 'glyphEmission',
        type: 'range',
        label: 'jet trail density',
        description: 'how many glyphs fast movement sheds behind him; 0 = off',
        min: 0, max: 200, step: 5, unit: '%',
        default: 100,
      },
      {
        // oz dec 18 15:17, shipped late: not every movement
        // needs the jet trail; only speed above this sheds.
        key: 'glyphEmissionThreshold',
        type: 'range',
        label: 'jet trail speed threshold',
        description: 'only movement faster than this sheds glyphs; higher = triggers less often',
        min: 0, max: 20, step: 1, unit: 'px/frame',
        default: 5,
      },
      {
        // oz dec 18 15:19: jet glyphs bounce off viewport +
        // panes; full = panes wobble rooted on hard hits.
        key: 'glyphPhysics',
        type: 'enum',
        label: 'glyph physics',
        description: 'off = glyphs leave; bounce = viewport/page elements physical; full page physics = each card/header/hero panel bends when hit',
        options: [
          { value: 'off', label: 'off' },
          { value: 'bounce', label: 'bounce' },
          { value: 'full', label: 'full page physics' },
        ],
        default: 'bounce',
      },
      {
        // oz dec 19 16:16 desktop parity: bobbing/colours
        // from playing sounds (same-page media analyser;
        // cross-origin player/stream hosts dispatch
        // casu:audio-levels as the named fallback).
        key: 'audioReactive',
        type: 'boolean',
        label: 'pet audio-reactive',
        description: 'bob and shift colours with playing sounds on this page',
        default: true,
      },
      {
        key: 'audioIntensity',
        type: 'range',
        label: 'audio-reactive intensity',
        description: 'how strongly beat/bass/mid/high move him; 0 = off',
        min: 0, max: 200, step: 5, unit: '%',
        default: 100,
      },
      {
        key: 'idleIntensity',
        type: 'range',
        label: 'idle act intensity',
        description: 'how often idle acts fire; 0 = never',
        min: 0, max: 200, step: 10, unit: '%',
        default: 100,
      },
      {
        // oz dec 19 16:35 forms parity desktop la.pet
        key: 'formPreference', type: 'enum',
        label: 'pet form',
        description: 'auto = cat body for cat acts + linger; cat = mostly cat; cloud = mostly cloud, cat acts still morph briefly',
        options: [
          { value: 'auto', label: 'auto' },
          { value: 'cat', label: 'cat' },
          { value: 'cloud', label: 'cloud' },
        ],
        default: 'auto',
      },
      {
        key: 'formLingerSecs', type: 'range',
        label: 'cat form linger',
        description: 'seconds he stays cat-shaped after a cat act',
        min: 0, max: 180, step: 5, unit: 's',
        default: 25,
      },
      {
        // oz dec 18 19:14: customize the probability of
        // all the actions he can perform. nested expandable
        // pane, one multiplier slider per registry act.
        key: 'actionWeights',
        type: 'action-weights',
        label: 'action probabilities',
        description: 'how likely each act is when he rolls for one; 100% = default, 0 = never',
        min: 0, max: 300, step: 10, unit: '%',
        default: {},
        actions: PET_ACTIONS,
      },
    ],
    dependencies: [
      {
        id: 'battery-api',
        url: 'https://api.casuconsulto.click/cads/latest.json',
        optional: true,
        description: 'effective battery state; failure = neutral pet',
      },
      {
        id: 'page-audio',
        optional: true,
        description: 'same-page media analyser, host analyser, or casu:audio-levels fallback for cross-origin player/stream audio; no safe source = neutral',
      },
    ],
    interlinks: [
      {
        to: 'theme-selector',
        via: 'event:casu:theme-change',
        status: 'live',
        description: 'theme change -> pet reaction act + feature/toy swap',
      },
      {
        to: 'theme-selector',
        via: 'settings-sheet',
        status: 'live',
        description: 'pet toggles live in theme settings',
      },
      {
        to: 'site-guide',
        via: 'guide-hooks',
        status: 'declared',
        description: 'setState/caption hooks exist; guide not built',
      },
    ],
  },
  {
    id: 'living-background',
    name: 'living background',
    version: 1,
    status: 'declared',
    description: 'hub living background engine; registered, settings not yet schema-driven',
    mount: {
      script: 'https://themes.casuconsulto.click/v1/living-background.js',
      css: 'https://themes.casuconsulto.click/v1/living-background.css',
      autoAttr: null,
      manualApi: null,
    },
    settings: [],
    dependencies: [{ id: 'theme-selector', optional: false }],
    interlinks: [
      {
        to: 'theme-selector',
        via: 'data-theme',
        status: 'live',
        description: 'retunes per theme; hub keeps it under every theme',
      },
    ],
  },
  {
    id: 'site-guide',
    name: 'site guide',
    version: 0,
    status: 'declared',
    description: 'pet as site guide (oz dec 18: eventually); hooks only',
    mount: { script: null, css: null, autoAttr: null, manualApi: null },
    settings: [],
    dependencies: [{ id: 'pet', optional: false }],
    interlinks: [
      {
        to: 'pet',
        via: 'guide-hooks',
        status: 'declared',
        description: 'pet is the face; no assistant faked',
      },
    ],
  },
];

export function componentsManifest() {
  return {
    v: COMPONENTS_VERSION,
    settingsCookie: SETTINGS_COOKIE,
    components: COMPONENTS,
  };
}
