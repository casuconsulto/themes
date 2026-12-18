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
      assert.ok(['click','idle','scroll','tap','page','outclick'].includes(tr), b.id);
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
  assert.equal(pet.normalizePetSettings({}).chaseMode, 'probability');
  assert.equal(pet.normalizePetSettings({ zoomChase: false }).chaseMode, 'off');
  assert.equal(pet.normalizePetSettings({ zoomChase: true }).chaseMode, 'probability');
  assert.equal(pet.normalizePetSettings(
    { zoomChase: false, chaseMode: 'always' }).chaseMode, 'always');
  assert.equal(pet.normalizePetSettings(
    { chaseMode: 'bogus' }).chaseMode, 'probability');
  assert.equal(pet.normalizePetSettings(
    { chaseProbability: 250 }).chaseProbability, 100);
  assert.equal(pet.normalizePetSettings(
    { chaseSpeed: 1 }).chaseSpeed, 25);
  assert.equal(pet.normalizePetSettings(
    { chaseProbability: 'x' }).chaseProbability, 50);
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

test('explode: radial from centre, converge + restructure (oz dec 18 14:50)', () => {
  const from = { x: 300, y: 300 }, to = { x: 900, y: 550 };
  const view = { w: 1200, h: 800 };
  const parts = pet.explodePlan(from, to, view, 170,
    pet.seededRng(99), 140);
  // every glyph starts exactly at his centre
  for (const p of parts) {
    assert.equal(p.x, from.x); assert.equal(p.y, from.y);
    // velocity is radial: parallel to its angle, outward
    const sp = Math.hypot(p.vx, p.vy);
    assert.ok(sp > 0);
    assert.ok(Math.abs(p.vx / sp - Math.cos(p.angle)) < 1e-9);
    assert.ok(Math.abs(p.vy / sp - Math.sin(p.angle)) < 1e-9);
  }
  // all directions, not out the bottom: every quadrant populated
  const quad = [0, 0, 0, 0];
  for (const p of parts)
    quad[(p.vx >= 0 ? 1 : 0) + (p.vy >= 0 ? 2 : 0)]++;
  assert.ok(quad.every(n => n > 15), `quadrants ${quad}`);
  // speeds varied: cloud thins as it expands
  const speeds = parts.map(p => p.speed);
  assert.ok(Math.max(...speeds) > Math.min(...speeds) * 2.5);
  // slots average on the destination
  const avg = parts.reduce((a, p) =>
    ({ x: a.x + p.slot.x / parts.length,
       y: a.y + p.slot.y / parts.length }), { x: 0, y: 0 });
  assert.ok(Math.hypot(avg.x - to.x, avg.y - to.y) < 12,
    `slot average ${avg.x},${avg.y}`);
  // reassembly progressive: converge times spread out
  const conv = parts.map(p => p.convergeAt);
  assert.ok(Math.max(...conv) - Math.min(...conv) > 0.6);
  // physics: scatter wide mid-flight, land on slots by act end
  let maxSpread = 0;
  for (let t = 0; t <= 3.4; t += 1 / 60) {
    for (const p of parts) pet.explodeStep(p, t, 1 / 60, view);
    if (t > 0.5 && t < 1.2) {
      const cx = parts.reduce((s, p) => s + p.x, 0) / parts.length;
      const cy = parts.reduce((s, p) => s + p.y, 0) / parts.length;
      const spread = Math.sqrt(parts.reduce((s, p) =>
        s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / parts.length);
      maxSpread = Math.max(maxSpread, spread);
    }
  }
  assert.ok(maxSpread > 180, `scattered across page: ${maxSpread}`);
  const landed = parts.filter(p => p.landed).length;
  assert.ok(landed > parts.length * 0.9, `landed ${landed}`);
  for (const p of parts)
    assert.ok(Math.hypot(p.x - p.slot.x, p.y - p.slot.y) < 30);
  // no shrink/grow cheat in source
  const src = readFileSync(join(ROOT, 'pet.js'), 'utf8');
  assert.doesNotMatch(src, /wantScale = floatTargetScale\(\) \*\s*\n?\s*\(outP/);
  assert.match(src, /spawnExplodeParticles/);
  assert.match(src, /explodePlan/);
});
