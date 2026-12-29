/* la.pet web terrarium — living game prototype (oz dec 29 2026).
   web is the game-oriented surface + prototype-first lane for
   modalities; desktop stays the ambient companion. acts/chains/
   params come from the shared registry (registry-data.js,
   generated from ../pet-registry.json — never forked here).
   pure core exported for tests; browser boot at the bottom. */
(function (global) {
'use strict';
var W = 960, H = 600, FLOOR = 548;
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function clamp01(x) { return clamp(x, 0, 1); }
function lerp(a, b, u) { return a + (b - a) * u; }

/* ---------- registry: sampler, params, chains ---------- */
function sampleParams(def, rng, overrides) {
  var out = {};
  (def.params || []).forEach(function (p) {
    var v;
    if (overrides && overrides[p.key] != null) {
      var o = overrides[p.key];
      v = Array.isArray(o) ? lerp(o[0], o[1], rng()) : o;
    } else if (p.sampleMin != null) {
      v = lerp(p.sampleMin, p.sampleMax, rng());
    } else v = p.default;
    v = clamp(v, p.min, p.max);
    if (p.kind === 'integer') v = Math.round(v);
    out[p.key] = v;
  });
  return out;
}
/* idle pool: registry idle acts this surface can run + chains.
   terrarium claims wrap/fall/climb (modality acts) — that is
   the point of the prototype lane. viz/keyboard/examine stay
   desktop-only, named in PET-REGISTRY.md. */
var TERRARIUM_ACTS = { 'cat-wrap': 1, 'cat-fall': 1, 'cat-climb': 1 };
var NEVER = { 'viz-spectrum': 1, 'viz-scope': 1, 'viz-spectrogram': 1,
  'viz-waveform': 1, 'keyboard-transform': 1, 'examine-content': 1,
  'toy-carry': 1, 'cat-perch': 1, 'scroll-follow': 1 };
function idlePool(registry, opts) {
  opts = opts || {};
  var acts = registry.acts.filter(function (a) {
    if (NEVER[a.id]) return false;
    if (!(a.triggers || []).includes('idle')) return false;
    if ((a.id === 'cat-fall' || a.id === 'cat-climb') && !opts.gravity)
      return false;
    return (a.platforms || []).includes('web') || TERRARIUM_ACTS[a.id];
  }).map(function (a) { return { kind: 'act', def: a }; });
  var chains = (registry.chains || []).map(function (c) {
    return { kind: 'chain', def: c };
  });
  return acts.concat(chains);
}
/* cooldowns gate sampling entry only. chain steps never check
   or consume act cooldowns (spec, oz dec 28). */
function sampleIdle(registry, state, now, rng, opts) {
  opts = opts || {};
  var pool = idlePool(registry, opts).filter(function (e) {
    return (state.cooldownUntil[e.def.id] || 0) <= now;
  });
  if (!pool.length) return null;
  var wOf = function (e) {
    return e.def.weight * (opts && opts.weightMul ?
      opts.weightMul(e.def) : 1);
  };
  var total = pool.reduce(function (s, e) { return s + wOf(e); }, 0);
  var roll = rng() * total, pick = pool[pool.length - 1];
  for (var i = 0; i < pool.length; i++) {
    roll -= wOf(pool[i]);
    if (roll <= 0) { pick = pool[i]; break; }
  }
  state.cooldownUntil[pick.def.id] = now + (pick.def.cooldownMs || 0);
  return { kind: pick.kind, def: pick.def,
    params: sampleParams(pick.def, rng) };
}
/* expected sightings/hour at defaults: decision cycle =
   mean act duration + mean idle pause; share = weight/total,
   capped by cooldown. reported in hud + readme. */
function sightingsPerHour(registry, opts) {
  var pool = idlePool(registry, opts || { gravity: true });
  var total = pool.reduce(function (s, e) { return s + e.def.weight; }, 0);
  var meanDur = pool.reduce(function (s, e) {
    return s + (e.def.durMs || 3000) * e.def.weight;
  }, 0) / total;
  var cycles = 3600000 / (meanDur + 6500);
  var out = {};
  pool.forEach(function (e) {
    var raw = cycles * e.def.weight / total;
    var cap = e.def.cooldownMs ? 3600000 / e.def.cooldownMs : Infinity;
    out[e.def.id] = Math.round(Math.min(raw, cap) * 10) / 10;
  });
  return out;
}

/* ---------- z modality ---------- */
function depthScale(z) { return clamp(Math.exp(0.62 * z), 0.5, 1.8); }
function horizonY(z) { return -z * 64; } /* far rises, near sinks: 128px across z range, comparable to shelf spacing so depth reads as place, not size (oz dec 29) */
function glyphCols(z) { return Math.round(lerp(30, 19, (z + 1) / 2)); }
/* gait blend by direction vector: lateral / +z / -z weights */
function gaitWeights(vx, vy, vz) {
  var lat = Math.hypot(vx, vy), z = Math.abs(vz);
  var tot = lat + z;
  if (tot < 1e-6) return { lateral: 1, toward: 0, away: 0 };
  return { lateral: lat / tot,
    toward: vz > 0 ? z / tot : 0,
    away: vz < 0 ? z / tot : 0 };
}

/* ---------- wrap topology ---------- */
function wrapX(x) { return ((x % W) + W) % W; }
function toroidalDelta(from, to) {
  var d = wrapX(to) - wrapX(from);
  if (d > W / 2) d -= W;
  if (d < -W / 2) d += W;
  return d;
}
/* edge contact roll: act preference biases, whim floor keeps
   every outcome nonzero. */
function edgeRoll(preference, rng) {
  var table = { wrap: 1, parkour: 1, cling: 0.5, 'wall-run': 0.5 };
  if (preference && table[preference] != null) table[preference] += 2.5;
  var total = 0, k;
  for (k in table) total += table[k];
  var roll = rng() * total;
  for (k in table) { roll -= table[k]; if (roll <= 0) return k; }
  return 'wrap';
}

/* ---------- toy physics + contact batting ---------- */
var SURFACES = [
  { id: 'floor', x1: 0, x2: W, y: FLOOR, z: 0 },
  { id: 'shelf-low', x1: 70, x2: 390, y: 408, z: -0.35 },
  { id: 'shelf-high', x1: 560, x2: 890, y: 300, z: 0.3 },
  { id: 'perch', x1: 690, x2: 905, y: 172, z: -0.7 },
  { id: 'step', x1: 110, x2: 330, y: 492, z: 0.65 }
];
function surfaceUnder(x, y, z) {
  var best = null;
  SURFACES.forEach(function (s) {
    if (x >= s.x1 && x <= s.x2 && s.y >= y - 2 &&
        (!best || s.y < best.y)) best = s;
  });
  return best;
}
function toyStep(toy, dt, opts) {
  opts = opts || {};
  var g = opts.gravity ? 1400 : 0;
  toy.vy += g * dt;
  if (!opts.gravity && !toy.held) {
    /* soft gravity: floats, tendency to settle on an outline */
    var s = surfaceUnder(toy.x, toy.y, toy.z);
    var restY = s ? s.y - 14 : FLOOR - 14;
    if (toy.y < restY - 2) toy.vy = Math.min(toy.vy + 260 * dt, 115);
    else if (Math.abs(toy.vy) < 130 && Math.abs(toy.vx) < 160) {
      toy.y = restY; toy.vy = 0; toy.vx *= Math.pow(0.02, dt);
      toy.z = lerp(toy.z, s ? s.z : 0, 1 - Math.pow(0.05, dt));
      toy.resting = s ? s.id : 'floor';
    }
  }
  toy.x = wrapX(toy.x + toy.vx * dt);
  toy.y += toy.vy * dt;
  toy.z = clamp(toy.z + toy.vz * dt, -1, 1);
  if (Math.abs(toy.z) >= 1) toy.vz *= -0.45;
  toy.vz *= Math.pow(0.4, dt);
  toy.vx *= Math.pow(0.92, dt * 60 / 60);
  /* platform tops (gravity mode): land, bounce, settle */
  if (opts.gravity) {
    var surf = surfaceUnder(toy.x, toy.y + 14, toy.z);
    if (surf && toy.y + 14 >= surf.y && toy.vy > 0 &&
        toy.y + 14 - toy.vy * dt <= surf.y + 6) {
      toy.y = surf.y - 14;
      toy.vy = toy.vy > 220 ? -toy.vy * 0.45 : 0;
      toy.vx *= 0.82;
      if (toy.vy === 0) { toy.resting = surf.id;
        toy.z = lerp(toy.z, surf.z, 0.2); }
    }
  }
  if (toy.y > FLOOR - 14) { toy.y = FLOOR - 14;
    toy.vy = toy.vy > 220 ? -toy.vy * 0.45 : 0; }
  if (toy.y < 30) { toy.y = 30; toy.vy = Math.abs(toy.vy) * 0.5; }
  if (Math.hypot(toy.vx, toy.vy) > 40) toy.resting = null;
  return toy;
}
/* contact: impulse only when paw collides, depth plane test.
   paw nearer than toy by a lot whiffs past it. */
function batContact(paw, toy, params) {
  var dx = toroidalDelta(paw.x, toy.x), dy = toy.y - paw.y;
  var dist = Math.hypot(dx, dy);
  var dz = Math.abs(paw.z - toy.z);
  if (dist > 74) return { hit: false, reason: 'out-of-range' };
  if (dz > 0.62) return { hit: false, reason: 'depth-plane', dz: dz };
  var quality = clamp01(1 - dist / 74) * (dz < 0.35 ? 1 : 0.45);
  var strength = params.strength == null ? 50 : params.strength;
  var angle = (params.angle == null ? 25 : params.angle) * Math.PI / 180;
  var dir = dx >= 0 ? 1 : -1;
  var impulse = (50 + (strength / 100) * 850) * (0.3 + 0.7 * quality);
  return { hit: true, quality: quality,
    vx: Math.cos(angle) * impulse * dir,
    vy: -Math.sin(angle) * impulse,
    vz: ((params.depth == null ? -35 : params.depth) / 100) * 0.9 };
}
/* rally intercept: simulate the same physics, find where the
   toy will be catchable. */
function predictIntercept(toy, opts) {
  var sim = { x: toy.x, y: toy.y, z: toy.z, vx: toy.vx,
    vy: toy.vy, vz: toy.vz, resting: null };
  var dt = 1 / 60, best = null;
  for (var t = 0; t < 4; t += dt) {
    toyStep(sim, dt, opts);
    if (t > 0.25 && sim.vy > -60 && sim.y > 120) {
      best = { x: sim.x, y: sim.y, z: sim.z, t: t };
      if (sim.resting || Math.abs(sim.vx) < 120) break;
    }
  }
  return best || { x: sim.x, y: sim.y, z: sim.z, t: 4 };
}

/* ---------- facing ----------
   canonical density cat faces LEFT (head at -x, tail at +x,
   same as pet.js formDensity). facing=+1 means looking
   right, so render mirrors canonical. slice-1 terrarium had
   this inverted: moved right, looked left (oz dec 29).
   face is continuous -1..1; turns ease through a squeeze
   (mid-turn reads as rotating, not a mirror snap). */
function desiredFacing(vx, targetDx) {
  if (targetDx != null && Math.abs(targetDx) > 4)
    return targetDx > 0 ? 1 : -1;
  if (vx != null && Math.abs(vx) > 24) return vx > 0 ? 1 : -1;
  return 0; /* hold current */
}
function faceToward(face, desired, dt) {
  if (!desired) return face;
  var step = clamp(desired - face, -dt * 7, dt * 7);
  return clamp(face + step, -1, 1);
}
/* directional acts (zoomies/comet/wrap): run a direction for
   a distance, never a toroidal point target — a point more
   than W/2 away unwraps to the opposite direction, and an
   edge outcome that doesn't retarget loops against
   moveToward at the wall (run in place, facing flips,
   oz dec 29). edge latch: non-wrap outcome flips run dir
   and suppresses re-roll while leaving the wall. */
function zoomStep(run, dt) {
  /* run: {x, dir, speed, distLeft, edgeLatch} */
  var dx = run.dir * run.speed * dt;
  run.x += dx; run.distLeft -= Math.abs(dx);
  run.edgeLatch = Math.max(0, (run.edgeLatch || 0) - dt);
  var outcome = null;
  if (run.x < 0 || run.x >= W) {
    if (run.forceWrap || run.edgeLatch > 0) {
      run.x = wrapX(run.x); outcome = 'wrap';
    } else outcome = 'edge'; /* caller rolls, then applyEdge */
  }
  return outcome;
}
function applyEdge(run, outcome) {
  if (outcome === 'wrap') { run.x = wrapX(run.x); return run; }
  run.dir = run.x < W / 2 ? 1 : -1; /* rebound inward */
  run.x = clamp(run.x, 34, W - 34);
  run.edgeLatch = 0.6;
  return run;
}

/* ---------- cat density (web form, paws defined) ---------- */
function ellipseD(nx, ny, cx, cy, rx, ry) {
  var q = Math.sqrt(Math.pow((nx - cx) / rx, 2) +
    Math.pow((ny - cy) / ry, 2));
  return clamp01((1 - q) * 2.1 + 0.5);
}
function segD(nx, ny, x1, y1, x2, y2, w) {
  var vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy || 1;
  var u = clamp(((nx - x1) * vx + (ny - y1) * vy) / L, 0, 1);
  var d = Math.hypot(nx - (x1 + vx * u), ny - (y1 + vy * u));
  return clamp01((w - d) * 4.5 + 0.5);
}
function triD(nx, ny, cx, cy, w, h) {
  if (ny < cy - h || ny > cy + h) return 0;
  var half = w * (1 - Math.abs(ny - cy) / h);
  return clamp01((half - Math.abs(nx - cx)) * 5 + 0.5);
}
/* pose + gait: toward = head/paws reach viewer, pitch forward,
   glyph flow outward; away = rump/tail read, head smaller,
   pitch back. blended by gait weights, never a hard cut. */
function catDensity(nx, ny, pose, phase, gait, facing, opts) {
  phase = phase || 0; gait = gait || { lateral: 1, toward: 0, away: 0 };
  opts = opts || {};
  /* canonical faces left: facing +1 (right) mirrors; |face|<1
     mid-turn squeezes horizontally so the turn reads as
     rotation. lean shears into lateral movement. */
  var f = clamp(facing == null ? 1 : facing, -1, 1);
  var squeeze = 0.45 + 0.55 * Math.abs(f);
  var x = -nx * (f < 0 ? -1 : 1) / squeeze;
  var pitch = (gait.toward - gait.away) * 0.16;
  x += ny * (pitch + (opts.lean || 0) * (f < 0 ? -1 : 1));
  if (pose === 'sleep-curl') {
    var r = Math.hypot(x, ny + 0.02);
    var ring = clamp01((0.21 - Math.abs(r - 0.44)) /
      (r < 0.44 ? 0.07 : 0.14) + 0.5);
    var d0 = Math.max(ring, ellipseD(x, ny, -0.30, -0.10, 0.26, 0.23),
      triD(x, ny, -0.46, -0.30, 0.13, 0.20),
      triD(x, ny, -0.16, -0.32, 0.13, 0.20),
      segD(x, ny, -0.52, 0.28, 0.18, 0.10, 0.07));
    return clamp01(d0 * 0.92 * (1 - 0.30 * clamp01((r - 0.55) / 0.5)));
  }
  var bw = 0.68, bh = 0.42, by = 0.34, hx = -0.08, hy = -0.28, hr = 0.34;
  var earH = 0.34, pawY = 0.78;
  if (pose === 'loaf') { bw = 0.74; bh = 0.36; by = 0.42; hy = -0.18; earH = 0.26; }
  if (pose === 'bat' || pose === 'knock') { hx = -0.16; hy = -0.32; earH = 0.38; }
  if (pose === 'stretch') { bw = 0.86; bh = 0.30; by = 0.42; hx = -0.38; hy = -0.20; }
  if (pose === 'zoomies') { bw = 0.84; bh = 0.30; by = 0.30; hx = -0.42; earH = 0.18; }
  if (pose === 'rub') { by = 0.22; bh = 0.46; hx = -0.34; hy = -0.34; }
  if (pose === 'curious' || pose === 'stare') { earH = 0.44; hy = -0.36; }
  if (pose === 'knead') by = 0.38;
  if (pose === 'fall') { bw = 0.60; bh = 0.52; by = 0.18; hy = -0.42; earH = 0.16; }
  if (pose === 'climb') { bw = 0.46; bh = 0.62; by = 0.10; hy = -0.52; earH = 0.30; }
  /* z gaits reshape: toward grows head + front paws, away
     shrinks head, raises rump/tail */
  hr *= 1 + gait.toward * 0.35 - gait.away * 0.30;
  hy += gait.away * 0.14 - gait.toward * 0.06;
  bw *= 1 - gait.toward * 0.18 - gait.away * 0.10;
  by -= gait.away * 0.10;
  var d = Math.max(ellipseD(x, ny, 0.05, by, bw, bh),
    ellipseD(x, ny, hx, hy, hr, hr * 0.92));
  d = Math.max(d, triD(x, ny, hx - 0.24, hy - hr + 0.08, 0.20, earH));
  d = Math.max(d, triD(x, ny, hx + 0.24, hy - hr + 0.08, 0.20, earH));
  if (pose === 'loaf') {
    d = Math.max(d, segD(x, ny, 0.72, 0.55, -0.62, 0.72, 0.11));
  } else {
    var sway = Math.sin(phase * Math.PI * 8) * 0.10;
    var tailUp = 0.62 + gait.away * 0.25;
    d = Math.max(d, segD(x, ny, 0.52, 0.50, 0.88, -0.05, 0.125));
    d = Math.max(d, segD(x, ny, 0.88, -0.05, 0.78 + sway, -tailUp, 0.11));
  }
  if (pose !== 'loaf') {
    var step = Math.sin(phase * Math.PI * 6);
    var liftL = Math.abs(step) * 0.18 * gait.lateral +
      Math.abs(step) * 0.10 * gait.toward;
    var liftR = Math.abs(Math.cos(phase * Math.PI * 6)) * 0.18 * gait.lateral;
    /* fore-aft swing, not lift-only: lift-only paws under a
       translating body read as sliding (uncanny, oz dec 29) */
    var swing = step * 0.14 * gait.lateral;
    var ext = pose === 'stretch' ? -0.28 : 0;
    var raise = (pose === 'poke' || pose === 'knock' || pose === 'bat') ?
      0.30 + Math.abs(Math.sin(phase * Math.PI * 4)) * 0.38 : 0;
    var pawR = 0.19 * (1 + gait.toward * 0.5);
    d = Math.max(d, ellipseD(x, ny, -0.36 + ext + swing,
      pawY + 0.04 - liftL, 0.19, 0.13));
    /* raised paw on the head side, out past the body edge:
       batting paw must be the front paw, toward the target */
    d = Math.max(d, ellipseD(x, ny,
      raise > 0 ? -0.54 : 0.06 - swing, pawY + 0.04 - liftR - raise,
      pawR, 0.13));
    if (gait.toward > 0.15) /* reaching paws toward viewer */
      d = Math.max(d, ellipseD(x, ny, -0.30, 0.55, 0.20, 0.15),
        ellipseD(x, ny, 0.30, 0.55, 0.20, 0.15));
  }
  if (pose === 'zoomies')
    for (var i = 0; i < 3; i++)
      d = Math.max(d, segD(x, ny, 0.55, 0.05 + i * 0.28,
        1.05, 0.05 + i * 0.28, 0.035));
  var rr = Math.hypot(x, ny);
  return clamp01(d * 0.80 * (1 - 0.38 * clamp01((rr - 0.55) / 0.5)));
}

/* eye holes ride the head (web embed parity: gaze + blink
   are most of why the embed cat reads alive and the
   terrarium cat read uncanny without them). normalized
   coords, facing-mirrored, gaze offset applied by caller. */
function eyePositions(pose, gait, facing) {
  gait = gait || { lateral: 1, toward: 0, away: 0 };
  var hx = -0.08, hy = -0.28, hr = 0.34;
  if (pose === 'loaf') hy = -0.18;
  if (pose === 'bat' || pose === 'knock') { hx = -0.16; hy = -0.32; }
  if (pose === 'stretch') { hx = -0.38; hy = -0.20; }
  if (pose === 'zoomies') hx = -0.42;
  if (pose === 'rub') { hx = -0.34; hy = -0.34; }
  if (pose === 'curious' || pose === 'stare') hy = -0.36;
  if (pose === 'fall') hy = -0.42;
  if (pose === 'climb') hy = -0.52;
  hr *= 1 + gait.toward * 0.35 - gait.away * 0.30;
  hy += gait.away * 0.14 - gait.toward * 0.06;
  var f = clamp(facing == null ? 1 : facing, -1, 1);
  var squeeze = 0.45 + 0.55 * Math.abs(f);
  var mx = function (cx) { return -cx * (f < 0 ? -1 : 1) * squeeze; };
  return [{ x: mx(hx - 0.13), y: hy + 0.02, r: hr * 0.30 },
          { x: mx(hx + 0.13), y: hy + 0.02, r: hr * 0.30 }];
}

var core = { W: W, H: H, FLOOR: FLOOR, SURFACES: SURFACES,
  clamp: clamp, clamp01: clamp01, lerp: lerp,
  sampleParams: sampleParams, idlePool: idlePool,
  sampleIdle: sampleIdle, sightingsPerHour: sightingsPerHour,
  depthScale: depthScale, horizonY: horizonY, glyphCols: glyphCols,
  gaitWeights: gaitWeights, wrapX: wrapX,
  toroidalDelta: toroidalDelta, edgeRoll: edgeRoll,
  surfaceUnder: surfaceUnder, toyStep: toyStep,
  batContact: batContact, predictIntercept: predictIntercept,
  catDensity: catDensity, desiredFacing: desiredFacing,
  faceToward: faceToward, zoomStep: zoomStep,
  applyEdge: applyEdge, eyePositions: eyePositions };
if (typeof module !== 'undefined' && module.exports) module.exports = core;
global.TerrariumCore = core;
})(typeof window !== 'undefined' ? window : globalThis);
