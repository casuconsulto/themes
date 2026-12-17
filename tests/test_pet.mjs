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
