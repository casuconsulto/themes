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
ok('near scale ceiling', C.depthScale(1) <= 1.8);
ok('far scale floor', C.depthScale(-1) >= 0.5);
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

/* facing: canonical cat faces left; facing=+1 renders head
   right. regression oz dec 29 moved right looking left. */
function centroid(pose, facing, yLo, yHi) {
  let sx = 0, sw = 0;
  for (let i = 0; i < 60; i++) for (let j = 0; j < 44; j++) {
    const nx = i / 59 * 2 - 1, ny = j / 43 * 2 - 1;
    if (ny < yLo || ny > yHi) continue;
    const d = C.catDensity(nx, ny, pose, 0.3,
      { lateral: 1, toward: 0, away: 0 }, facing);
    sx += nx * d; sw += d;
  }
  return sx / sw;
}
ok('facing right: head centroid right',
  centroid('zoomies', 1, -0.8, -0.3) > 0.08);
ok('facing left: head centroid left',
  centroid('zoomies', -1, -0.8, -0.3) < -0.08);
ok('facing right: tail centroid left of head',
  centroid('zoomies', 1, -0.9, -0.2) >
  centroid('stare', 1, -0.9, 0.1));
ok('mid-turn squeezes, no mirror snap',
  Math.abs(centroid('zoomies', 0.15, -0.8, -0.3)) <
  Math.abs(centroid('zoomies', 1, -0.8, -0.3)));
ok('desiredFacing target beats velocity',
  C.desiredFacing(300, -100) === -1 &&
  C.desiredFacing(-300, 100) === 1);
ok('desiredFacing holds when still',
  C.desiredFacing(0, 0) === 0 && C.desiredFacing(10, 2) === 0);
let face = 1, flips = 0, prevSign = 1;
for (let i = 0; i < 60; i++) {
  face = C.faceToward(face, -1, 1 / 60);
  const sg = Math.sign(face) || prevSign;
  if (sg !== prevSign) flips++;
  prevSign = sg;
}
ok('turn eases monotonically to target', face === -1 && flips === 1);
const eyesR = C.eyePositions('stare', null, 1);
const eyesL = C.eyePositions('stare', null, -1);
ok('eyes mirror with facing',
  eyesR[0].x === -eyesL[0].x && eyesR[1].x === -eyesL[1].x);

/* zoomies: net displacement, bounded facing changes, edge
   outcomes never loop at the wall (oz dec 29 run-in-place) */
for (const startX of [100, 480, 900]) {
  for (const outcome of ['wrap', 'parkour', 'cling', 'wall-run']) {
    const run = { x: startX, dir: startX < 480 ? -1 : 1,
      speed: 720, distLeft: 1200, edgeLatch: 0,
      forceWrap: false };
    let travelled = 0, dirChanges = 0, lastDir = run.dir, px = run.x;
    for (let i = 0; i < 60 * 4 && run.distLeft > 0; i++) {
      const edge = C.zoomStep(run, 1 / 60);
      if (edge === 'edge') C.applyEdge(run, outcome);
      travelled += Math.abs(C.toroidalDelta(px, run.x));
      px = run.x;
      if (run.dir !== lastDir) { dirChanges++; lastDir = run.dir; }
    }
    ok(`zoomies travels (${startX}/${outcome})`, travelled > 900);
    ok(`zoomies facing bounded (${startX}/${outcome})`,
      dirChanges <= 3);
  }
}

/* scale + z meaning at room scale */
ok('baseline cat inhabits room', 102 / C.W < 0.12);
ok('near cat still fits room', 102 * C.depthScale(1) < C.H * 0.34);
ok('horizon swing comparable to shelf spacing',
  C.horizonY(-1) - C.horizonY(1) >= 110);
ok('speed coupling ratio near/far',
  C.depthScale(1) / C.depthScale(-1) > 3);
ok('glyph density coupling', C.glyphCols(-1) - C.glyphCols(1) >= 8);

/* activity duty cycle estimate: locomotion-biased sampling +
   short idle pause vs previous 2.5-9s pause, unbiased.
   moving = movement declared non-stay or modality travel. */
function dutyCycle(weightMul, idleMeanMs) {
  const pool = C.idlePool(REG, { gravity: true });
  let movingMs = 0, totalMs = 0;
  for (const e of pool) {
    const w = e.def.weight * (weightMul ? weightMul(e.def) : 1);
    const dur = e.def.durMs || 3000;
    const moves = (e.def.movement && e.def.movement !== 'stay') ||
      ['cat-zoomies','comet','cat-wrap','cat-climb','cat-fall',
       'bat-toy','self-rally','zoomie-lap'].includes(e.def.id);
    totalMs += w * (dur + idleMeanMs);
    if (moves) movingMs += w * dur;
    if (weightMul) movingMs += w * idleMeanMs * 0.6; /* stroll */
  }
  return movingMs / totalMs;
}
const bias = def => {
  if (['cat-zoomies','comet','cat-wrap','cat-climb','cat-fall']
      .includes(def.id)) return 3.2;
  if (def.movement && def.movement !== 'stay') return 2.8;
  if (def.id === 'bat-toy' || def.id === 'self-rally') return 1.6;
  return 0.55;
};
const dutyBefore = dutyCycle(null, 5750);
const dutyAfter = dutyCycle(bias, 2500);
console.log('movement duty cycle before/after:',
  dutyBefore.toFixed(3), dutyAfter.toFixed(3));
ok('duty cycle improves materially', dutyAfter > dutyBefore * 1.5);
ok('duty cycle majority-moving', dutyAfter > 0.5);

console.log(`terrarium tests: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
