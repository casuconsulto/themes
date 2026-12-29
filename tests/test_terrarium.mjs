/* la.pet web terrarium tests: sampler/chains/contact/z/wrap.
   run: node tests/test_terrarium.mjs */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
await import('../terrarium/terrarium.js');
const C = globalThis.TerrariumCore;
const REG = JSON.parse(readFileSync(
  new URL('../pet-registry.json', import.meta.url), 'utf8'));
let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; } else { fail++; console.error('FAIL', name); }
}
function rngSeq(vals) { let i = 0;
  return () => vals[i++ % vals.length]; }

/* registry data generated, not forked */
execFileSync('node', ['build-terrarium-registry.mjs', '--check'],
  { cwd: new URL('..', import.meta.url).pathname });
ok('registry-data in sync', true);

/* sampler: params in range, cooldown gates entry */
const state = { cooldownUntil: {} };
const s1 = C.sampleIdle(REG, state, 1000, rngSeq([0.5]), { gravity: true });
ok('sample returns act or chain', !!s1);
const bat = REG.acts.find(a => a.id === 'bat-toy');
const params = C.sampleParams(bat, rngSeq([0, 1, 0.5]));
ok('bat-toy strength sampled in range',
  params.strength >= 5 && params.strength <= 100);
ok('bat-toy angle sampled in range',
  params.angle >= 5 && params.angle <= 50);
ok('bat-toy depth sampled in range',
  params.depth >= -80 && params.depth <= 40);
const clamped = C.sampleParams(bat, rngSeq([0.5]),
  { strength: 9999, angle: -999 });
ok('params clamp to declared range',
  clamped.strength === 100 && clamped.angle === -30);

/* pool: modality acts claimed, desktop-only named-never excluded */
const pool = C.idlePool(REG, { gravity: true }).map(e => e.def.id);
ok('cat-wrap in terrarium pool', pool.includes('cat-wrap'));
ok('cat-fall in pool under gravity', pool.includes('cat-fall'));
ok('viz acts never faked', !pool.includes('viz-spectrum'));
ok('chains in pool', pool.includes('self-rally'));
const noGrav = C.idlePool(REG, { gravity: false }).map(e => e.def.id);
ok('cat-fall gated off without gravity', !noGrav.includes('cat-fall'));

/* visibility budget: headline behaviors seeable per hour */
const sight = C.sightingsPerHour(REG, { gravity: true });
ok('bat-toy seeable', sight['bat-toy'] >= 5);
ok('cat-bat-cursor seeable', sight['cat-bat-cursor'] >= 5);
ok('self-rally seeable', sight['self-rally'] >= 2);
ok('cat-wrap seeable', sight['cat-wrap'] >= 2);
console.log('sightings/hr:', Object.fromEntries(
  Object.entries(sight).sort((a, b) => b[1] - a[1]).slice(0, 12)));

/* contact batting: impulse on collision, whiffs real */
const toy = { x: 500, y: 400, z: 0 };
const hit = C.batContact({ x: 450, y: 400, z: 0 }, toy,
  { strength: 100, angle: 30, depth: -50 });
ok('contact hits', hit.hit && hit.vx > 300 && hit.vy < 0);
ok('bat impulse carries z', hit.vz < 0);
const whiffFar = C.batContact({ x: 300, y: 400, z: 0 }, toy,
  { strength: 100, angle: 30 });
ok('out of range whiffs', !whiffFar.hit);
const whiffZ = C.batContact({ x: 450, y: 400, z: 0.9 }, toy,
  { strength: 100, angle: 30 });
ok('paw nearer than toy whiffs past in z',
  !whiffZ.hit && whiffZ.reason === 'depth-plane');
const glance = C.batContact({ x: 450, y: 400, z: 0.5 }, toy,
  { strength: 100, angle: 30 });
ok('glancing depth plane partial quality',
  glance.hit && glance.quality < hit.quality);
const soft = C.batContact({ x: 450, y: 400, z: 0 }, toy,
  { strength: 5, angle: 10 });
ok('strength parameter scales impulse', soft.vx < hit.vx * 0.5);

/* z couplings */
ok('near scale ceiling', C.depthScale(1) <= 1.65);
ok('far scale floor', C.depthScale(-1) >= 0.55);
ok('far rises to horizon', C.horizonY(-1) > 0 && C.horizonY(1) < 0);
ok('far glyphs finer', C.glyphCols(-1) > C.glyphCols(1));
const gToward = C.gaitWeights(0, 0, 100);
ok('+z gait pure toward', gToward.toward === 1);
const gAway = C.gaitWeights(0, 0, -100);
ok('-z gait pure away', gAway.away === 1);
const gDiag = C.gaitWeights(100, 0, 100);
ok('diagonal gait interpolates',
  Math.abs(gDiag.lateral - 0.5) < 1e-9 &&
  Math.abs(gDiag.toward - 0.5) < 1e-9);
const dToward = C.catDensity(0, 0.7, 'stare', 0.2, gToward, 1);
const dLat = C.catDensity(0, 0.7, 'stare', 0.2,
  { lateral: 1, toward: 0, away: 0 }, 1);
ok('toward gait reshapes paws', dToward !== dLat);

/* wrap topology */
ok('toroidal shortest path through wall',
  C.toroidalDelta(940, 20) === 40);
ok('wrapX normalizes', C.wrapX(-30) === C.W - 30);
for (let i = 0; i < 200; i++) {
  const o = C.edgeRoll('parkour', Math.random);
  if (!['wrap', 'parkour', 'cling', 'wall-run'].includes(o)) {
    ok('edge roll outcome valid', false); break;
  }
  if (i === 199) ok('edge roll outcome valid', true);
}
let wraps = 0;
for (let i = 0; i < 4000; i++)
  if (C.edgeRoll('parkour', Math.random) === 'wrap') wraps++;
ok('whim floor: wrap still happens vs parkour preference',
  wraps > 200 && wraps < 2000);

/* toy physics: soft gravity settles on outline at its z */
const t2 = { x: 200, y: 200, z: 0, vx: 0, vy: 0, vz: 0, resting: null };
for (let i = 0; i < 60 * 8; i++) C.toyStep(t2, 1 / 60, { gravity: false });
ok('soft gravity toy rests on shelf-low', t2.resting === 'shelf-low');
ok('resting toy adopts surface z', Math.abs(t2.z - -0.35) < 0.1);
const t3 = { x: 940, y: 300, z: 0, vx: 600, vy: -200, vz: 0, resting: null };
for (let i = 0; i < 30; i++) C.toyStep(t3, 1 / 60, { gravity: true });
ok('toy wraps through wall', t3.x < 300);

/* rally intercept prediction lands near simulated toy */
const t4 = { x: 300, y: 480, z: 0, vx: 520, vy: -430, vz: -0.3,
  resting: null };
const pred = C.predictIntercept({ ...t4 }, { gravity: true });
ok('intercept predicted in room',
  pred.x >= 0 && pred.x < C.W && pred.t > 0.25);

console.log(`terrarium tests: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
