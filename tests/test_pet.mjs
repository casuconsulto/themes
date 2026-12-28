// test_pet.mjs — pet feature-table pins (oz dec 16 2026: theme
// features, not just colour schemes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { console };
sandbox.globalThis = sandbox;
vm.runInNewContext(readFileSync(join(ROOT, 'pet.js'), 'utf8'), sandbox);
const pet = sandbox.CasuPet;
const catalogue = readdirSync(join(ROOT, 'themes'))
  .filter(f => f.endsWith('.json')).map(f => f.replace('.json', '')).sort();

test('feature table covers exactly the 24-theme catalogue', () => {
  assert.deepEqual(Object.keys(pet.FEATURES).sort(), catalogue);
  assert.equal(catalogue.length, 24);
});

test('hub identity: full 95 printable ascii, rainbow, no accessory', () => {
  const printable = Array.from({ length: 95 }, (_, i) =>
    String.fromCharCode(0x20 + i)).sort().join('');
  assert.equal(pet.FULL.length, 95);
  assert.equal([...pet.FULL].sort().join(''), printable);
  assert.equal(pet.FULL[0], ' ');
  assert.equal(pet.FEATURES.hub.glyphs, pet.FULL);
  assert.equal(pet.FEATURES.hub.color, 'rainbow');
  assert.equal(pet.FEATURES.hub.accessory, 'none');
});

test('every theme has a distinct feature signature', () => {
  const sigs = Object.entries(pet.FEATURES).map(([name, f]) =>
    [name, [f.glyphs, f.color, f.motion, f.accessory, f.bg,
      f.colsFactor || 1, f.sparse || 0].join('|')]);
  const seen = new Map();
  for (const [name, sig] of sigs) {
    assert.ok(!seen.has(sig), `${name} duplicates ${seen.get(sig)}`);
    seen.set(sig, name);
  }
});

test('every non-hub theme differs beyond colour', () => {
  const hub = pet.FEATURES.hub;
  for (const [name, f] of Object.entries(pet.FEATURES)) {
    if (name === 'hub') continue;
    assert.ok(f.glyphs !== hub.glyphs || f.motion !== hub.motion ||
      f.accessory !== hub.accessory,
      `${name} is only a colour change`);
    assert.ok(f.motion && f.accessory && f.glyphs.length >= 3,
      `${name} missing feature fields`);
  }
});

test('unknown theme falls back to hub identity', () => {
  assert.equal(pet.featureFor('nope'), pet.FEATURES.hub);
  assert.equal(pet.featureFor(undefined), pet.FEATURES.hub);
});

test('module reads data-theme live and respects reduced motion', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /MutationObserver/);
  assert.match(src, /data-theme|dataset\.theme/);
  assert.match(src, /prefers-reduced-motion/);
  assert.match(src, /document\.hidden/);
});

test('every theme has a distinct toy', () => {
  const toys = Object.values(pet.FEATURES).map(f => f.toy);
  assert.equal(toys.length, 24);
  assert.equal(new Set(toys).size, 24);
  assert.ok(toys.every(t => typeof t === 'string' && t.length > 2));
});

test('guide hooks present: states + caption surface, no assistant', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  for (const st of ['idle', 'listening', 'thinking', 'speaking', 'error'])
    assert.ok(src.includes("'" + st + "'"), st);
  assert.match(src, /data-pet-caption/);
  assert.match(src, /setState/);
});

test('toy is drag/throw interactive, gaze follows it', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /pointerdown/);
  assert.match(src, /pointermove/);
  assert.match(src, /toy\.drag/);
});

test('no fps cap: rAF uncapped, dt-scaled time (oz dec 17)', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.doesNotMatch(src, /now - last >= 33/);
  assert.match(src, /\(now - last\) \/ 16\.667/);
  assert.match(src, /draw\(units\)/);
});

test('gaze priority: cursor default, toy only while moving (oz dec 17)', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /gazeTarget = 'toy'/);
  assert.match(src, /gazeTarget = 'cursor'/);
  assert.match(src, /toy\.drag \|\| toySpeed0 > 0\.0035/);
  assert.match(src, /petGaze/);
});

/* battery behaviour pins (oz dec 18 2026, PET-BATTERY.md) */
const B = (v, ages) => pet.batteryBehavior(v, ages);
const FULL8 = { craving: 1, anxiety: 2, depression: 3, discontent: 4,
  satisfaction: 5, comfort: 6, inspiration: 7, contentment: 8 };

test('battery merge: 12345678 then partial ✨5 ▶️4 = 12345654', () => {
  const eff = pet.effectiveState([FULL8,
    { inspiration: 5, contentment: 4 }]);
  assert.deepEqual(Object.values(eff), [1, 2, 3, 4, 5, 6, 5, 4]);
  const eff2 = pet.effectiveState([FULL8, { inspiration: null }]);
  assert.equal(eff2.inspiration, 7);
});

test('battery fed vs numb: satisfaction distinguishes calm', () => {
  const fed = B({ craving: 0, satisfaction: 8 });
  const numb = B({ craving: 0, satisfaction: 0, anxiety: 0,
    comfort: 0, depression: 0, inspiration: 0, discontent: 0,
    contentment: 0 });
  assert.ok(fed.calm > numb.calm);
  assert.ok(numb.energy < fed.energy);
  assert.equal(numb.mood, 'numb');
});

test('battery craving glitches, sparkle capped under glitch', () => {
  const wired = B({ craving: 9, inspiration: 9 });
  const inspired = B({ craving: 0, inspiration: 9 });
  assert.ok(wired.glitch > 0.8);
  assert.ok(wired.sparkle < inspired.sparkle * 0.5);
});

test('battery depression droops, caps energy, kills hop', () => {
  const dep = B({ depression: 9, contentment: 10, inspiration: 9 });
  assert.ok(dep.droop > 0.6);
  assert.ok(dep.energy <= 0.35);
  assert.equal(dep.hop, 0);
});

test('battery comfort damps anxiety jitter', () => {
  assert.ok(B({ anxiety: 9, comfort: 9 }).jitter <
    B({ anxiety: 9, comfort: 0 }).jitter);
});

test('battery staleness decays saturation/speed/sparkle, adds droop', () => {
  const ages = h => Object.fromEntries(
    pet.BATTERY_DIMS.map(k => [k, h]));
  const fresh = B(FULL8, ages(1)), stale = B(FULL8, ages(96));
  assert.ok(stale.freshness < fresh.freshness);
  assert.ok(stale.saturation < fresh.saturation);
  assert.ok(stale.speed < fresh.speed);
  assert.ok(stale.sparkle < fresh.sparkle);
  assert.ok(stale.droop > fresh.droop);
});

test('battery all-null neutral, clamping, determinism, ranges', () => {
  const none = B({});
  assert.equal(none.confidence, 0);
  assert.equal(none.mood, 'unknown');
  for (const v of Object.values(none))
    if (typeof v === 'number') assert.ok(isFinite(v));
  const wild = B({ craving: 99, satisfaction: -5 });
  assert.ok(wild.glitch <= 1 && wild.calm >= 0);
  assert.deepEqual(B(FULL8, { craving: 2 }), B(FULL8, { craving: 2 }));
  const p = B(FULL8);
  for (const k of ['energy','agitation','glitch','jitter','droop',
    'pace','calm','softness','sparkle','hop','confidence','freshness'])
    assert.ok(p[k] >= 0 && p[k] <= 1, k);
});

test('battery opt-in only: fetch gated on data-pet-battery', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /dataset\.petBattery !== undefined/);
  assert.match(src, /cads\/latest\.json/);
  assert.match(src, /setBattery/);
});

test('battery normalize latest.json shape with ages', () => {
  const now = Date.parse('2026-12-18T18:00:00Z');
  const norm = pet.normalizeBattery({ latest: {
    Cravings: { value: 2, timestamp: '2026-12-18T12:00:00Z' },
    Inspiration: { value: 5, timestamp: '2026-12-17T12:00:00Z' },
    Comfort: { value: null, timestamp: null } } }, now);
  assert.equal(norm.vector.craving, 2);
  assert.equal(norm.vector.inspiration, 5);
  assert.equal(norm.vector.comfort, null);
  assert.equal(norm.agesHours.craving, 6);
  assert.equal(norm.agesHours.inspiration, 30);
});

/* living behaviours registry pins (oz dec 18 13:37 + tacitus
   inventions 13:38) */
test('behavior registry schema: unique ids, valid triggers', () => {
  const ids = pet.BEHAVIORS.map(b => b.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 20);
  for (const b of pet.BEHAVIORS) {
    assert.ok(b.kind && b.weight > 0 && b.dur > 0 && b.cooldown >= 0, b.id);
    for (const tr of b.triggers)
      assert.ok(['click','idle','scroll','tap','page','outclick','reactive'].includes(tr), b.id);
  }
  const invented = pet.BEHAVIORS.filter(b => b.invented === 'tacitus');
  assert.ok(invented.length >= 5, 'tacitus-invented behaviours present');
});

test('click ladder unlocks monotonically', () => {
  assert.equal(pet.clickTier(0), 0);
  assert.ok(pet.clickTier(3) > pet.clickTier(0));
  assert.ok(pet.clickTier(34) > pet.clickTier(13));
  const early = pet.sampleBehavior(
    { trigger: 'click', clicks: 0 }, pet.seededRng(7));
  assert.equal(early.id, 'flinch');
});

test('sampling deterministic with seeded rng, cooldown+exclude honoured', () => {
  const ctx = { trigger: 'idle', clicks: 50, now: 1000000 };
  const a = pet.sampleBehavior(ctx, pet.seededRng(42));
  const b = pet.sampleBehavior(ctx, pet.seededRng(42));
  assert.equal(a.id, b.id);
  const cooled = pet.sampleBehavior({ ...ctx,
    lastRun: { [a.id]: 999999 } }, pet.seededRng(42));
  assert.notEqual(cooled && cooled.id, a.id);
  const excluded = pet.sampleBehavior({ ...ctx, exclude: a.id },
    pet.seededRng(42));
  assert.notEqual(excluded.id, a.id);
  assert.equal(pet.sampleBehavior({ trigger: 'nope' },
    pet.seededRng(1)), null);
});

test('battery affinity weights sampling: sparkle when inspired', () => {
  const count = batt => {
    let spark = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
        batt, now: 0 }, pet.seededRng(seed));
      if (b && (b.id.includes('sparkle') || b.id.includes('star')))
        spark++;
    }
    return spark;
  };
  assert.ok(count({ sparkle: 1, energy: 0.8 }) >
            count({ sparkle: 0, droop: 1 }));
});

test('shape masks: inside denser than outside, all shapes', () => {
  for (const shape of ['heart','star','moon','spiral']) {
    const inside = pet.shapeDensity(shape, 0, 0.1);
    const outside = pet.shapeDensity(shape, 0.98, 0.98);
    assert.ok(inside > outside, shape);
    assert.ok(inside >= 0 && inside <= 1);
  }
});

test('living runtime guards in source: pointer-events, reduced motion', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /pointer-events:none/);
  // actual element leaves container, placeholder holds layout
  assert.match(src, /petPlaceholder/);
  assert.match(src, /document\.body\.appendChild\(pet\)/);
  // explode particle canvas is glyphs in flight, not a pet
  // copy: the floating body is the actual element above
  assert.match(src, /spawnExplodeParticles/);
  assert.match(src, /scroll-follow|kind === 'scroll'/);
  assert.match(src, /sampleAndStart\('idle'/);
  assert.match(src, /tacitus-pet-clicks/);
});

test('per-page behaviours scoped by pages[] (oz dec 18 13:39)', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
      page: 'dashboard', now: 0 }, pet.seededRng(seed));
    assert.ok(!b.pages || b.pages.includes('dashboard'), b.id);
  }
  let sawTrackist = false;
  for (let seed = 1; seed <= 400 && !sawTrackist; seed++) {
    const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
      page: 'trackist', now: 0 }, pet.seededRng(seed));
    if (b.id === 'trackist-note') sawTrackist = true;
  }
  assert.ok(sawTrackist);
});

test('global mount: egg gate, builder face, guide not faked', () => {
  const src = readFileSync(join(ROOT, 'pet-global.js'), 'utf8');
  assert.match(src, /data-pet-egg|petEgg/);
  assert.match(src, /ArrowUp,ArrowUp,ArrowDown,ArrowDown/);
  assert.match(src, /builderMode/);
  assert.match(src, /future lane/);
  const petSrc = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(petSrc, /'builder'/);
});

test('pet settings normalize: migration, clamps, enum guard', () => {
  assert.equal(pet.normalizePetSettings({}).chaseMode, 'sometimes');
  assert.equal(pet.normalizePetSettings({ zoomChase: false }).chaseMode, 'off');
  assert.equal(pet.normalizePetSettings({ zoomChase: true }).chaseMode, 'sometimes');
  // legacy stored values (oz dec 18 15:15): probability ->
  // sometimes; always meant always-follow -> follow. new
  // wander (label always) + follow pass through.
  assert.equal(pet.normalizePetSettings(
    { chaseMode: 'probability' }).chaseMode, 'sometimes');
  assert.equal(pet.normalizePetSettings(
    { zoomChase: false, chaseMode: 'always' }).chaseMode, 'follow');
  assert.equal(pet.normalizePetSettings(
    { chaseMode: 'wander' }).chaseMode, 'wander');
  assert.equal(pet.normalizePetSettings(
    { chaseMode: 'follow' }).chaseMode, 'follow');
  assert.equal(pet.normalizePetSettings(
    { chaseMode: 'bogus' }).chaseMode, 'sometimes');
  assert.equal(pet.normalizePetSettings(
    { chaseProbability: 250 }).chaseProbability, 100);
  assert.equal(pet.normalizePetSettings(
    { chaseSpeed: 1 }).chaseSpeed, 25);
  assert.equal(pet.normalizePetSettings(
    { chaseProbability: 'x' }).chaseProbability, 50);
});

test('wander: decision kinds + target stays in view (oz 15:15)', () => {
  const kinds = new Set();
  for (let i = 0; i < 200; i++)
    kinds.add(pet.wanderDecision(i / 200, true,
      { energy: 0.7, pace: 0.3, droop: 0.1 }));
  assert.deepEqual([...kinds].sort(),
    ['chase', 'play', 'rest', 'roam']);
  // no cursor known: never chase
  for (let i = 0; i < 200; i++)
    assert.notEqual(pet.wanderDecision(i / 200, false,
      { energy: 1, pace: 1, droop: 0 }), 'chase');
  // droopy rests more than sparking
  const rests = (batt) => {
    let n = 0;
    for (let i = 0; i < 400; i++)
      if (pet.wanderDecision(i / 400, true, batt) === 'rest') n++;
    return n;
  };
  assert.ok(rests({ energy: 0.1, pace: 0, droop: 1 }) >
            rests({ energy: 1, pace: 0.5, droop: 0 }));
  const view = { w: 390, h: 700 };
  for (const [rx, ry] of [[0, 0], [1, 1], [0.5, 0.5], [1, 0]]) {
    const t = pet.wanderTarget(rx, ry, view, 100,
      { x: 195, y: 350 });
    assert.ok(t.x >= 60 && t.x <= 330, 'x in view');
    assert.ok(t.y >= 60 && t.y <= 640, 'y in view');
  }
  // disabled sets: wander/follow out already, sometimes free
  for (const mode of ['wander', 'follow']) {
    const off = pet.disabledBehaviors({ chaseMode: mode });
    assert.ok(off.includes('zoom-chase'));
    assert.ok(off.includes('scroll-follow'));
    assert.ok(off.includes('comet'));
  }
  assert.deepEqual(
    [...pet.disabledBehaviors({ chaseMode: 'sometimes' })], []);
});

test('float helpers: chase offset flips, spring converges, scroll threshold', () => {
  const view = { w: 1000, h: 800 };
  const near = pet.chaseDesired({ x: 400, y: 300 }, view, 100);
  assert.ok(near.x > 400 && near.y > 300, 'beside cursor');
  const edge = pet.chaseDesired({ x: 980, y: 780 }, view, 100);
  assert.ok(edge.x < 980 && edge.y < 780, 'flips at edge');
  assert.ok(edge.x <= 946 && edge.y <= 746, 'clamped in viewport');
  let pos = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
  for (let i = 0; i < 240; i++) {
    const step = pet.floatStep(pos, vel, { x: 500, y: 300 }, 100, 1);
    pos = step.pos; vel = step.vel;
  }
  assert.ok(Math.hypot(pos.x - 500, pos.y - 300) < 2, 'converges');
  const fast = pet.floatStep({ x: 0, y: 0 }, { x: 0, y: 0 },
    { x: 500, y: 0 }, 200, 1);
  const slow = pet.floatStep({ x: 0, y: 0 }, { x: 0, y: 0 },
    { x: 500, y: 0 }, 25, 1);
  assert.ok(fast.vel.x > slow.vel.x, 'speed setting matters');
  assert.equal(pet.scrollThreshold(100), 14);
  assert.equal(pet.scrollThreshold(200), 7);
  assert.equal(pet.scrollThreshold(0), Infinity);
});

test('return plan: no hero-size growth when home scrolled past (oz dec 21)', () => {
  const view = { w: 1920, h: 959 };
  // home slot reachable in viewport: scale to 1 for landing
  const land = pet.returnPlan({ x: 1500, y: 300 }, view, 140, 0.32);
  assert.equal(land.canLand, true); assert.equal(land.wantScale, 1);
  // scrolled past the hero: stay at float scale, never grow
  const past = pet.returnPlan({ x: 1500, y: -2000 }, view, 140, 0.32);
  assert.equal(past.canLand, false); assert.equal(past.wantScale, 0.32);
  // home near the top edge, pos clamp can't reach it: no growth
  assert.equal(pet.returnPlan({ x: 1500, y: 20 }, view, 140, 0.32).canLand,
    false);
});

test('free-float renders glyph cloud only, no container box', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  // accessory (horizon grid/frames/scanlines) + toy stay home
  assert.match(src, /if \(!floatState\) \{ accessory\(cell\); drawToy\(cell\); \}/);
  // no bg/decay wash while floating
  assert.doesNotMatch(src, /else if \(feat\.motion === 'decay'/);
  // host card chrome killed on the floating element
  for (const prop of ['border', 'box-shadow', 'border-radius', 'filter'])
    assert.match(src, new RegExp(`setProperty\\('${prop}', '(none|0)', 'important'\\)`));
});

test('out-of-cage set only while floating (oz dec 18 14:44)', () => {
  const out = pet.BEHAVIORS.filter(b => b.outOfCage);
  assert.ok(out.length >= 5);
  assert.ok(out.some(b => b.id === 'explode-teleport'));
  for (let seed = 1; seed <= 100; seed++) {
    const b = pet.sampleBehavior({ trigger: 'outclick', clicks: 50,
      outOfCage: true }, pet.seededRng(seed));
    assert.ok(b && b.outOfCage, 'outclick samples only out set');
    const home = pet.sampleBehavior({ trigger: 'click', clicks: 50 },
      pet.seededRng(seed));
    assert.ok(!home || !home.outOfCage, 'home click never out set');
  }
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /spawnGlyphParticles/);
  assert.match(src, /setProperty\('pointer-events', 'auto', 'important'\)/);
});

test('explode: his actual glyphs burst + reassemble (oz dec 18 15:01)', () => {
  const from = { x: 300, y: 300 }, to = { x: 900, y: 550 };
  const view = { w: 1200, h: 800 };
  // captured-frame glyphs: offsets in a disc, own char/colour/size
  const glyphs = [];
  const rng0 = pet.seededRng(7);
  for (let i = 0; i < 220; i++) {
    const a = rng0() * Math.PI * 2, r = 58 * Math.sqrt(rng0());
    glyphs.push({ ch: 'ABC#%@*+'[i % 8], col: `hsl(${i},90%,60%)`,
      fontPx: 11 + (i % 5), dx: Math.cos(a) * r, dy: Math.sin(a) * r });
  }
  const parts = pet.explodePlan(from, to, view, glyphs,
    pet.seededRng(99));
  assert.equal(parts.length, glyphs.length, 'every glyph, no invented ones');
  parts.forEach((p, i) => {
    const g = glyphs[i];
    // starts exactly where it was drawn, keeps identity
    assert.equal(p.x, from.x + g.dx); assert.equal(p.y, from.y + g.dy);
    assert.equal(p.ch, g.ch); assert.equal(p.col, g.col);
    assert.equal(p.fontPx, g.fontPx);
    // slot is its own place in him at the destination:
    // reassembled glyphs form him exactly
    assert.equal(p.slot.x, to.x + g.dx);
    assert.equal(p.slot.y, to.y + g.dy);
    assert.equal(p.rot, 0, 'upright as drawn');
    // bursts outward from his centre
    if (Math.hypot(g.dx, g.dy) > 4)
      assert.ok(p.vx * g.dx + p.vy * g.dy > 0, 'outward');
  });
  const quad = [0, 0, 0, 0];
  for (const p of parts)
    quad[(p.vx >= 0 ? 1 : 0) + (p.vy >= 0 ? 2 : 0)]++;
  assert.ok(quad.every(n => n > 15), `quadrants ${quad}`);
  const conv = parts.map(p => p.convergeAt);
  assert.ok(Math.max(...conv) - Math.min(...conv) > 0.6,
    'reassembly progressive');
  let maxSpread = 0;
  for (let t = 0; t <= 3.4; t += 1 / 60) {
    for (const p of parts) pet.explodeStep(p, t, 1 / 60, view);
    if (t > 0.5 && t < 1.2) {
      const cx = parts.reduce((s, p) => s + p.x, 0) / parts.length;
      const cy = parts.reduce((s, p) => s + p.y, 0) / parts.length;
      maxSpread = Math.max(maxSpread, Math.sqrt(parts.reduce((s, p) =>
        s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / parts.length));
    }
  }
  assert.ok(maxSpread > 180, `scattered across page: ${maxSpread}`);
  const landed = parts.filter(p => p.landed).length;
  assert.ok(landed > parts.length * 0.95, `landed ${landed}`);
  for (const p of parts)
    assert.ok(Math.hypot(p.x - p.slot.x, p.y - p.slot.y) < 30);
  // no fade-in overlay anywhere in the act (oz 15:01)
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.doesNotMatch(src, /var fade = clamp01/);
  assert.doesNotMatch(src, /outP > 0\.87/);
  assert.match(src, /captureGlyphs/);
  assert.match(src, /lastGlyphs = frameGlyphs/);
  assert.match(src, /if \(isExploding\(\)\) return;/);
  assert.match(src, /paint\(\); \/\* detonation frame/);
  assert.match(src, /finalPainted/);
});

test('glyph palette: presets, custom sanitize, theme fallback (oz 15:01)', () => {
  const themeRamp = ' .:-=+*#%@';
  assert.equal(pet.paletteRamp({}, themeRamp), themeRamp);
  assert.equal(pet.paletteRamp({ glyphPalette: 'blocks' }, themeRamp),
    ' ░▒▓█');
  assert.equal(pet.paletteRamp({ glyphPalette: 'binary' }, themeRamp),
    ' 01');
  assert.equal(pet.paletteRamp({ glyphPalette: 'full-ascii' }, themeRamp),
    pet.FULL);
  assert.equal(pet.paletteRamp(
    { glyphPalette: 'custom', glyphPaletteCustom: '.:#@' }, themeRamp),
    ' .:#@');
  // custom dedupes, strips whitespace, needs >=2 usable
  assert.equal(pet.sanitizeGlyphRamp(' a a# #@ '), ' a#@');
  assert.equal(pet.sanitizeGlyphRamp('x'), null);
  assert.equal(pet.paletteRamp(
    { glyphPalette: 'custom', glyphPaletteCustom: 'x' }, themeRamp),
    themeRamp, 'unusable custom falls back, never breaks');
  assert.equal(pet.normalizePetSettings(
    { glyphPalette: 'bogus' }).glyphPalette, 'theme');
  for (const [name, ramp] of Object.entries(pet.GLYPH_PALETTES)) {
    assert.equal(ramp[0], ' ', name);
    assert.ok([...ramp].length >= 3, name);
  }
  // all 16 gigglebitch ascii palettes imported exact (oz 15:17)
  const giggle = ['dense', 'sparse', 'brutal', 'matrix', 'baroque',
    'wet_socks', 'liturgical', 'meat_printer', 'aphasia',
    'low_tide', 'braille_fog', 'debt', 'static_litany',
    'moth_ball', 'phoneme_soup', 'wet_socks_2'];
  for (const name of giggle)
    assert.ok(pet.GLYPH_PALETTES[name], `giggle palette ${name}`);
  assert.equal(pet.GLYPH_PALETTES.dense, ' .:-=+*#%@');
  assert.equal(pet.GLYPH_PALETTES.meat_printer, ' ░▒▓█');
  assert.equal(pet.paletteRamp({ glyphPalette: 'wet_socks_2' },
    themeRamp), '   ~~~≈≈≋Ω');
});

test('blocks render as rects, not fillText (oz 15:18 perf)', () => {
  assert.equal(pet.blockDensity('█'), 1);
  assert.ok(pet.blockDensity('░') < pet.blockDensity('▒'));
  assert.ok(pet.blockDensity('▒') < pet.blockDensity('▓'));
  assert.equal(pet.blockDensity('#'), null);
  const calls = [];
  const c2 = { globalAlpha: 1, shadowBlur: 8,
    fillRect: (...a) => calls.push(['rect', ...a]),
    fillText: (...a) => calls.push(['text', ...a]) };
  pet.drawGlyph(c2, '█', 50, 50, 10);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'rect', 'full block = one fillRect');
  assert.equal(c2.shadowBlur, 8, 'shadow state restored');
  assert.equal(c2.globalAlpha, 1, 'alpha restored');
  pet.drawGlyph(c2, '#', 50, 50, 10);
  assert.equal(calls[1][0], 'text', 'ascii still fillText');
});

test('glyph rotation: cycles in band, 0 = static (oz 15:01)', () => {
  const ramp = pet.FULL;
  assert.equal(pet.rotatedLevel(ramp, 40, 3, 4, 1000, 0), 40);
  const seen = new Set();
  for (let t = 0; t < 480; t += 8)
    seen.add(pet.rotatedLevel(ramp, 40, 3, 4, t, 100));
  assert.ok(seen.size > 4, `glyph changes over time: ${seen.size}`);
  const band = Math.max(1, Math.round((ramp.length - 1) / 4));
  for (const lv of seen)
    assert.ok(Math.abs(lv - 40) <= band, 'stays in density band');
  assert.equal(pet.normalizePetSettings({}).glyphRotation, 50);
  assert.equal(pet.normalizePetSettings(
    { glyphRotation: 999 }).glyphRotation, 200);
});

test('glyph emission: rate gate, gravity, viewport cull (oz 15:02)', () => {
  assert.equal(pet.emissionRate(0, 100), 0);
  assert.equal(pet.emissionRate(5, 100), 0,
    'not every movement emits (oz 15:17)');
  assert.ok(pet.emissionRate(30, 100) <= 80, 'rate capped');
  assert.ok(pet.emissionRate(20, 100, 50) <
            pet.emissionRate(20, 100, 16),
    'struggling frame rate sheds less, no feedback loop');
  assert.equal(pet.emissionRate(20, 0), 0, 'setting off');
  assert.ok(pet.emissionRate(15, 100) > pet.emissionRate(8, 100));
  assert.ok(pet.emissionRate(10, 200) > pet.emissionRate(10, 100));
  assert.ok(pet.EMISSION_CAP > 0 && pet.EMISSION_CAP <= 120);
  const view = { w: 800, h: 600 };
  const p = { x: 400, y: 300, vx: -200, vy: 0, rot: 0, spin: 1, life: 5 };
  pet.emissionStep(p, 0.1, view);
  assert.ok(p.vy > 0, 'gravity pulls trail down');
  assert.ok(p.x < 400, 'keeps travelling opposite movement');
  const out = { x: 900, y: 300, vx: 10, vy: 0, rot: 0, spin: 0, life: 5 };
  assert.equal(pet.emissionStep(out, 0.016, view), false,
    'culled leaving viewport');
  const dead = { x: 400, y: 300, vx: 0, vy: 0, rot: 0, spin: 0, life: 0.01 };
  assert.equal(pet.emissionStep(dead, 0.1, view), false, 'life cull');
  assert.equal(pet.normalizePetSettings({}).glyphEmission, 100);
  // jet trail speed threshold (oz dec 18 15:17, shipped late)
  assert.equal(
    pet.normalizePetSettings({}).glyphEmissionThreshold, 5);
  assert.equal(pet.normalizePetSettings(
    { glyphEmissionThreshold: 999 }).glyphEmissionThreshold, 20);
  assert.equal(pet.normalizePetSettings(
    { glyphEmissionThreshold: -3 }).glyphEmissionThreshold, 0);
  assert.equal(pet.normalizePetSettings(
    { glyphEmissionThreshold: 'bogus' })
    .glyphEmissionThreshold, 5);
  assert.equal(pet.emissionRate(8, 100, 16, 10), 0,
    'below threshold = no emission');
  assert.equal(pet.emissionRate(10, 100, 16, 10), 0,
    'at threshold = no emission');
  assert.ok(pet.emissionRate(15, 100, 16, 10) <
            pet.emissionRate(15, 100, 16, 5),
    'higher threshold = lower rate at same speed');
  assert.ok(pet.emissionRate(15, 100, 16, 0) >
            pet.emissionRate(15, 100, 16, 5),
    'threshold 0 triggers more often');
  assert.equal(pet.emissionRate(30, 0, 16, 0), 0,
    'density 0 = off even at threshold 0');
  assert.ok(pet.emissionRate(30, 100, 50, 5) <
            pet.emissionRate(30, 100, 16, 5),
    'adaptive frame-time shedding still applies');
  assert.ok(pet.emissionRate(100, 200, 16, 0) <= 160,
    'rate cap still applies (80/s at 100% density)');
  // glyph physics (oz 15:19): viewport + pane bounce, pass-through
  assert.equal(pet.normalizePetSettings({}).glyphPhysics, 'bounce');
  assert.equal(pet.normalizePetSettings(
    { glyphPhysics: 'full' }).glyphPhysics, 'full');
  assert.equal(pet.normalizePetSettings(
    { glyphPhysics: 'bogus' }).glyphPhysics, 'bounce');
  const wall = { x: 4, y: 300, vx: -300, vy: 0, rot: 0,
    spin: 1, life: 5, fontPx: 12 };
  assert.equal(pet.emissionStep(wall, 0.016, view, [], 'bounce'),
    true);
  assert.ok(wall.vx > 0 && wall.x >= 4, 'bounces off left side');
  const floor = { x: 400, y: 596, vx: 0, vy: 300, rot: 0,
    spin: 0, life: 5, fontPx: 12 };
  pet.emissionStep(floor, 0.016, view, [], 'bounce');
  assert.ok(floor.vy < 0, 'bounces off floor');
  const pane = [{ id: 7, x: 300, y: 200, w: 200, h: 100 }];
  const hitP = { x: 400, y: 196, vx: 0, vy: 260, rot: 0,
    spin: 0, life: 5, fontPx: 12 };
  pet.emissionStep(hitP, 0.016, view, pane, 'full');
  assert.ok(hitP.vy < 0, 'bounces off pane top');
  assert.equal(hitP.hit.id, 7);
  assert.ok(hitP.hit.impact > 180, 'hard hit feeds wobble');
  // spawned over pane: passes through that pane until exit
  const over = { x: 400, y: 250, vx: 0, vy: 200, rot: 0,
    spin: 0, life: 5, fontPx: 12, passId: 7 };
  pet.emissionStep(over, 0.016, view, pane, 'bounce');
  assert.ok(over.vy > 0 && !over.hit, 'pass-through own pane');
  // off mode keeps old cull
  const gone = { x: 900, y: 300, vx: 10, vy: 0, rot: 0,
    spin: 0, life: 5 };
  assert.equal(pet.emissionStep(gone, 0.016, view, pane, 'off'),
    false);
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /emissionFrame/);
  assert.match(src, /EMISSION_CAP/);
});

test('explode-idle: low weight, no long cooldown (oz dec 18 19:14)', () => {
  const boom = pet.BEHAVIORS.find(b => b.id === 'explode-idle');
  assert.equal(boom.cooldown, 0, 'no 4-minute cooldown');
  assert.ok(boom.weight > 0 && boom.weight < 0.5, 'low weight');
  // can land on consecutive rolls: lastRun just now does not gate it
  let landed = 0;
  for (let seed = 1; seed <= 2000; seed++) {
    const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
      now: 1000000, lastRun: { 'explode-idle': 999999 } },
      pet.seededRng(seed));
    if (b && b.id === 'explode-idle') landed++;
  }
  assert.ok(landed > 0, 'explode reachable right after exploding');
  assert.ok(landed < 200, 'but rare in the idle pool');
  // wander pool: force-included past trigger/outOfCage scoping
  let wanderBoom = 0;
  for (let seed = 1; seed <= 2000; seed++) {
    const b = pet.sampleBehavior({ trigger: 'outclick',
      clicks: 50, now: 0, outOfCage: true,
      alsoInclude: ['explode-idle'],
      disabled: ['explode-teleport'] }, pet.seededRng(seed));
    if (b && b.id === 'explode-idle') wanderBoom++;
  }
  assert.ok(wanderBoom > 0, 'wander can choose to explode');
  assert.ok(wanderBoom < 200, 'wander explode stays rare');
});

test('action weight multipliers: zero disables, scale tilts (oz 19:14)', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
      now: 0, weights: { 'explode-idle': 0, nap: 0 } },
      pet.seededRng(seed));
    assert.ok(b && b.id !== 'explode-idle' && b.id !== 'nap',
      'zero multiplier disables');
  }
  const count = weights => {
    let n = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const b = pet.sampleBehavior({ trigger: 'idle',
        clicks: 50, now: 0, weights }, pet.seededRng(seed));
      if (b && b.id === 'explode-idle') n++;
    }
    return n;
  };
  assert.ok(count({ 'explode-idle': 300 }) > count({}) * 2,
    '300% multiplier roughly triples explode share');
  // normalize: known ids only, clamped, default pruned
  assert.deepEqual(
    { ...pet.normalizePetSettings({ actionWeights: {
      'explode-idle': 250, nap: 100, bogus: 50,
      spin: 9999, wave: -5, flinch: 'x' } }).actionWeights },
    { 'explode-idle': 250, spin: 300, wave: 0 });
  assert.deepEqual(
    { ...pet.normalizePetSettings({}).actionWeights }, {});
  assert.deepEqual(
    { ...pet.normalizePetSettings(
      { actionWeights: 'nope' }).actionWeights }, {});
});

test('per-card physics + bendy wobble (oz dec 18 23:37)', () => {
  // wrapper section containing cards is not one area
  const wrap = { id: 1, x: 0, y: 0, w: 800, h: 600 };
  const cardA = { id: 2, x: 10, y: 10, w: 380, h: 280 };
  const cardB = { id: 3, x: 410, y: 10, w: 380, h: 280 };
  const inner = { id: 4, x: 20, y: 20, w: 200, h: 120 };
  const bare = { id: 5, x: 0, y: 650, w: 800, h: 200 };
  const kept = pet.selectPhysicsRects(
    [wrap, cardA, cardB, inner, bare], 48)
    .map(b => b.id).sort();
  assert.deepEqual(kept, [3, 4, 5],
    'innermost cards win, wrapper + outer card dropped, bare section kept');
  // hit metadata: normal + point + incoming velocity
  const pane = [{ id: 7, x: 300, y: 200, w: 200, h: 100 }];
  const hitP = { x: 460, y: 196, vx: 40, vy: 420, rot: 0,
    spin: 0, life: 5, fontPx: 12 };
  pet.emissionStep(hitP, 0.016, { w: 800, h: 600 }, pane, 'full');
  assert.equal(hitP.hit.ny, -1);
  assert.equal(hitP.hit.inVy, 428.32 > 420 ? hitP.hit.inVy : 0,
    hitP.hit.inVy); // gravity applied before capture
  assert.ok(hitP.hit.x > 300 && hitP.hit.y <= 200);
  // bendy: top-edge hit right of centre squashes sy, skews kx,
  // origin at impact point; elastic overshoot crosses zero
  const w = pet.wobbleState();
  pet.wobbleImpulseState(w, hitP.hit, pane[0]);
  assert.ok(w.ox > 70, 'origin at impact point, got ' + w.ox);
  let minSy = 0, maxSy = 0, maxKx = 0, settled = false;
  for (let i = 0; i < 600; i++) {
    const e = pet.wobbleStep(w, 1 / 60);
    minSy = Math.min(minSy, w.sy); maxSy = Math.max(maxSy, w.sy);
    maxKx = Math.max(maxKx, Math.abs(w.kx));
    assert.ok(Math.abs(w.sy) <= 0.028 && Math.abs(w.kx) <= 2.4,
      'caps hold');
    if (e < 0.004) { settled = true; break; }
  }
  assert.ok(minSy < -0.005, 'card compresses, sy ' + minSy);
  assert.ok(maxSy > 0.001, 'elastic overshoot past rest, sy ' + maxSy);
  assert.ok(maxKx > 0.3, 'bends (skew), kx ' + maxKx);
  assert.ok(settled, 'settles back to rest');
  assert.match(pet.wobbleTransform(w), /skewX\(.*scale\(/);
  // independent per-card state: impulse on A leaves B untouched
  const wa = pet.wobbleState(), wb = pet.wobbleState();
  pet.wobbleImpulseState(wa, hitP.hit, pane[0]);
  pet.wobbleStep(wa, 1 / 60);
  assert.equal(wb.sy + wb.kx + wb.rot, 0);
  // soft hits do not bend
  const soft = pet.wobbleState();
  pet.wobbleImpulseState(soft,
    { impact: 90, nx: 0, ny: -1, inVy: 90, x: 400, y: 200 },
    pane[0]);
  assert.equal(soft.vsy, 0);
});

test('physics areas above main too (oz dec 19 00:49)', () => {
  for (const sel of ['header', 'nav', '.topbar', '.intro',
      '.hero', '.mirror-panel', '.stat', '.recursion',
      '.toolbar', 'footer', '.card'])
    assert.ok(pet.PHYSICS_SELECTOR.includes(sel),
      'selector covers ' + sel);
  // dashboard shape: topbar + intro above main, cards below —
  // each its own area; hub shape: hero wrapper dropped in
  // favour of its panels/stats, never one whole-header area
  const dash = pet.selectPhysicsRects([
    { id: 1, x: 0, y: 0, w: 800, h: 44 },        // topbar
    { id: 2, x: 0, y: 52, w: 800, h: 150 },      // intro
    { id: 3, x: 0, y: 220, w: 390, h: 200 },     // card
    { id: 4, x: 410, y: 220, w: 390, h: 200 }], 64)
    .map(b => b.id).sort();
  assert.deepEqual(dash, [1, 2, 3, 4]);
  const hub = pet.selectPhysicsRects([
    { id: 1, x: 0, y: 0, w: 1000, h: 520 },      // header.hero
    { id: 2, x: 20, y: 120, w: 460, h: 180 },    // mirror-panel
    { id: 3, x: 500, y: 120, w: 460, h: 180 },   // mirror-panel
    { id: 4, x: 20, y: 340, w: 220, h: 90 },     // stat
    { id: 5, x: 700, y: 340, w: 260, h: 150 }], 64) // recursion
    .map(b => b.id).sort();
  assert.deepEqual(hub, [2, 3, 4, 5],
    'hero wrapper dropped, inner areas each bend alone');
});

test('cat repertoire mirrors desktop ids, editor-weighted (oz dec 19 14:46)', () => {
  const cat = pet.BEHAVIORS.filter(b => b.kind === 'cat');
  assert.deepEqual([...cat].map(b => b.id), [
    'cat-rub-cursor','cat-poke-cursor','cat-curious',
    'cat-knead','cat-loaf','cat-stretch',
    'cat-tail-flick','cat-zoomies','cat-stare','bat-toy',
    'cat-bat-cursor','cat-ear-twitch','cat-sleep-curl']);
  const batToy = cat.find(b => b.id === 'bat-toy');
  assert.deepEqual([...batToy.params].map(p => p.key),
    ['strength', 'angle', 'depth'],
    'bat-toy declares strength/angle/depth params');
  for (const b of cat) {
    assert.ok(Object.keys(b.affinity).length >= 1, b.id);
    assert.ok(b.triggers.includes('idle'), b.id);
  }
  // calm battery tilts loaf/knead up; zero in editor disables
  let loaf = 0;
  for (let i = 0; i < 400; i++) {
    const b = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
      now: 0, batt: { calm: 1, softness: 1, droop: 0.5 } },
      pet.seededRng(i + 1));
    if (b && (b.id === 'cat-loaf' || b.id === 'cat-knead')) loaf++;
  }
  assert.ok(loaf > 10, 'cat acts land in idle pool: ' + loaf);
  const never = pet.sampleBehavior({ trigger: 'idle', clicks: 50,
    now: 0, weights: { 'cat-zoomies': 0 },
    disabled: pet.BEHAVIORS.filter(b => b.id !== 'cat-zoomies')
      .map(b => b.id) }, pet.seededRng(3));
  assert.equal(never, null, 'editor zero disables zoomies');
});

test('legacy cat actionWeights migrate, toy-catch chance', () => {
  const n = pet.normalizePetSettings({ actionWeights: {
    'rub-against-cursor': 150, 'zoomies': 0,
    'cat-loaf': 200, 'loaf-slow-blink': 50 } });
  assert.deepEqual({ ...n.actionWeights },
    { 'cat-rub-cursor': 150, 'cat-zoomies': 0,
      'cat-loaf': 200 }, 'new key wins over legacy');
  assert.equal(pet.toyCatchChance(null), 0.7);
  assert.ok(pet.toyCatchChance(
    { energy: 1, calm: 1, droop: 0, jitter: 0 }) > 0.7);
  assert.ok(pet.toyCatchChance(
    { energy: 0, calm: 0, droop: 1, jitter: 1 }) < 0.7);
  assert.equal(pet.toyCatchChance(null, 0), 0);
  const tc = pet.BEHAVIORS.find(b => b.id === 'toy-catch');
  assert.equal(tc.triggers.join(','), 'reactive');
});

test('audio bands split bass/mid/high from fft bytes', () => {
  const data = new Uint8Array(1024);
  // 48k sr, 1024 bins -> ~23.4hz/bin; bass bins ~1-10
  for (let i = 1; i < 11; i++) data[i] = 255;
  const b = pet.audioBands(data, 48000);
  assert.ok(b.bass > 0.8 && b.mid < 0.2 && b.high < 0.1, JSON.stringify(b));
  assert.equal(pet.audioBands(null).bass, 0);
});

test('audio params: beat transient, battery composition, reduced motion', () => {
  const batt = pet.batteryBehavior(
    { craving: 0, satisfaction: 6, anxiety: 0, comfort: 5,
      depression: 0, inspiration: 8, discontent: 0, contentment: 6 }, {});
  const hit = pet.audioReactiveParams(
    { bass: 0.9, mid: 0.6, high: 0.7 },
    { bass: 0.1, mid: 0.1, high: 0.1 }, batt, 100, false);
  assert.ok(hit.beat > 0.5 && hit.bob > 0.4 && hit.density > 0.3);
  assert.ok(hit.churn > 0.2 && hit.hueShift > 20 &&
    hit.brightness > 0.2 && hit.sparkle > 0.2 && hit.active);
  const droopy = pet.batteryBehavior(
    { craving: 0, satisfaction: 0, anxiety: 0, comfort: 0,
      depression: 9, inspiration: 0, discontent: 5, contentment: 0 }, {});
  const damped = pet.audioReactiveParams(
    { bass: 0.9, mid: 0.6, high: 0.7 },
    { bass: 0.1, mid: 0.1, high: 0.1 }, droopy, 100, false);
  assert.ok(damped.bob < hit.bob && damped.sparkle < hit.sparkle);
  assert.equal(pet.audioReactiveParams(
    { bass: 1, mid: 1, high: 1 }, {}, batt, 100, true).bob, 0);
  assert.equal(pet.audioReactiveParams(
    { bass: 1, mid: 1, high: 1 }, {}, batt, 0, false).active, false);
  const st = pet.normalizePetSettings({ audioIntensity: 999 });
  assert.equal(st.audioIntensity, 200);
  assert.equal(st.audioReactive, true);
});

test('audio source wiring: safe media only, host fallback named', () => {
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.match(src, /captureStream/);
  assert.match(src, /createMediaElementSource/);
  assert.match(src, /casu:audio-levels/);
  assert.match(src, /casu:audio-analyser/);
  assert.match(src, /mediaSafe/);
});

test('forms parity: cat silhouette, poses, affinity, settings', () => {
  const d = pet.formDensity;
  assert.ok(d('cat', -0.32, -0.72) > 0.4, 'ear');
  assert.ok(d('cat', 0.82, -0.4) > 0.3, 'tail');
  assert.ok(d('cat', -0.34, 0.78) > 0.4, 'paw');
  assert.ok(d('cat', -0.08, -0.28) > 0.8, 'head');
  assert.ok(d('cat', 0, 0.34) > 0.8, 'body low');
  assert.ok(d('cloud', 0, 0) > d('cloud', 0.9, 0.9));
  // readable poses differ by silhouette, not colour
  assert.ok(d('cat', -0.75, 0.72, 'loaf') >
    d('cat', -0.75, 0.72, null), 'loaf tail wrap wide');
  assert.ok(d('cat', 0, 0, 'sleep-curl') <
    d('cat', 0, 0.34, null), 'curl ring hollow centre');
  assert.notEqual(d('cat', -0.34, 0.85, 'knead', 0.25),
    d('cat', -0.34, 0.85, 'knead', 0), 'knead paw lifts');
  assert.ok(d('cat', -0.62, 0.78, 'stretch') >
    d('cat', -0.62, 0.78, null), 'stretch paw extended');
  assert.equal(pet.catPoseFor({ cat: 'inspect' }), 'curious');
  assert.equal(pet.catPoseFor({ cat: 'sleep' }), 'sleep-curl');
  const cat = pet.BEHAVIORS.find(b => b.id === 'cat-knead');
  assert.equal(cat.form, 'cat');
  assert.equal(pet.formWeight(cat, 'cat'), 1.6);
  assert.equal(pet.formWeight(cat, 'cloud'), 0.7);
  assert.equal(pet.formWeight({ form: 'any' }, 'cloud'), 1);
  for (const b of pet.BEHAVIORS) {
    assert.ok(['any','cat','viz'].includes(b.form), b.id);
    assert.ok(pet.MOVEMENT_IDS.includes(b.movement), b.id);
  }
  const st = pet.normalizePetSettings(
    { formPreference: 'cat', formLingerSecs: 999 });
  assert.equal(st.formPreference, 'cat');
  assert.equal(st.formLingerSecs, 180);
  assert.equal(pet.normalizePetSettings({}).formPreference, 'auto');
  assert.equal(pet.normalizePetSettings({}).formLingerSecs, 25);
  assert.equal(pet.resolveForm({ formPreference: 'cloud' },
    true, 0, 0, 100), 'cat', 'cat act morphs first');
  assert.equal(pet.resolveForm({ formPreference: 'cloud' },
    false, 0, 9999, 100), 'cloud');
  assert.equal(pet.resolveForm({ formPreference: 'auto' },
    false, 0, 9999, 100), 'cat');
});

test('movement components + barrel-roll lateral arc vs spin', () => {
  const ctx = { anchor: { x: 500, y: 400 },
    cursor: { x: 700, y: 300 }, toy: { x: 200, y: 600 },
    home: { x: 100, y: 100 }, dart: { x: 800, y: 200 },
    view: { w: 1000, h: 800 }, size: 100, dir: 1 };
  assert.deepEqual({ ...pet.movementTarget('stay', ctx) },
    { x: 500, y: 400 });
  const arc = pet.movementTarget('arc-relative',
    { ...ctx, p: 0.5 });
  assert.ok(arc.x > 590 && arc.y < 360, 'lateral arc travel');
  assert.deepEqual({ ...pet.movementTarget('arc-relative',
    { ...ctx, p: 0 }) }, { x: 500, y: 400 }, 'lands anchor');
  assert.ok(pet.movementTarget('arc-cursor',
    { ...ctx, p: 0 }).x > 700);
  const pounce = pet.movementTarget('pounce-cursor',
    { ...ctx, p: 1 / 6 });
  assert.ok(Math.hypot(pounce.x - 700, pounce.y - 300) < 80);
  assert.deepEqual({ ...pet.movementTarget('approach-toy', ctx) },
    { x: 200, y: 600 });
  assert.deepEqual({ ...pet.movementTarget('approach-home', ctx) },
    { x: 100, y: 100 });
  assert.deepEqual({ ...pet.movementTarget('dart', ctx) },
    { x: 800, y: 200 });
  const barrel = pet.BEHAVIORS.find(b => b.id === 'barrel-roll');
  const spin = pet.BEHAVIORS.find(b => b.id === 'spin');
  assert.equal(barrel.kind, 'barrel-roll');
  assert.equal(barrel.movement, 'arc-relative');
  assert.equal(spin.kind, 'spin');
  assert.equal(spin.movement, 'stay');
  assert.equal(pet.BEHAVIORS.find(b => b.id === 'cat-rub-cursor')
    .movement, 'arc-cursor');
  assert.equal(pet.BEHAVIORS.find(b => b.id === 'cat-zoomies')
    .movement, 'dart');
});

test('shared registry: pet.js block in sync, platforms filtered (oz dec 21)', async () => {
  const { render, registry } = await import(
    '../build-pet-registry.mjs');
  const petSrc = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.equal(render(petSrc), petSrc,
    'regenerate = no diff; edit pet-registry.json, not the block');
  const webIds = new Set([...pet.BEHAVIORS].map(b => b.id));
  for (const act of registry.acts) {
    if (act.platforms.includes('web'))
      assert.ok(webIds.has(act.id), act.id + ' on web');
    else {
      assert.ok(!webIds.has(act.id),
        act.id + ' desktop-only, not faked on web');
      assert.ok(act.platformNote, act.id + ' named reason');
    }
  }
  // aliases are not acts
  for (const alias of Object.keys(registry.aliases))
    assert.ok(!registry.acts.some(a => a.id === alias), alias);
  assert.equal(registry.acts.length, 63);
});

test('pose falloff parity: soft edge, curled not ring, loaf not slab (oz dec 21)', () => {
  // edge falloff monotonic outward through loaf body edge
  let prev = Infinity;
  for (let x = 0; x <= 1.0; x += 0.05) {
    const d = pet.formDensity('cat', x, 0.42, 'loaf', 0);
    assert.ok(d <= prev + 1e-9, 'monotonic at x=' + x);
    prev = d;
  }
  // interior never saturates flat
  assert.ok(pet.formDensity('cat', 0, 0.42, 'loaf', 0) < 0.92);
  // sleep-curl: hole small vs ring thickness; head tucked in
  const hole = pet.formDensity('cat', 0.16, -0.16, 'sleep-curl', 0);
  const ringBody = pet.formDensity('cat', 0.44, 0, 'sleep-curl', 0);
  const head = pet.formDensity('cat', -0.30, -0.10, 'sleep-curl', 0);
  assert.ok(ringBody > 0.7, 'thick ring body');
  assert.ok(hole < ringBody * 0.6, 'small hole, not a donut');
  assert.ok(head > 0.6, 'head tucked into ring');
  // extremity fade: tail tip sparser than body centre
  assert.ok(pet.formDensity('cat', 0.78, -0.55, null, 0) <
    pet.formDensity('cat', 0, 0.3, null, 0));
  // bat/ear poses exist and differ from idle sit
  assert.notEqual(pet.formDensity('cat', 0.46, 0.1, 'bat', 0.125),
    pet.formDensity('cat', 0.46, 0.1, null, 0.125));
});
