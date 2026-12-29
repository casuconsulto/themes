/* la.pet web terrarium — browser app. engine core in
   terrarium.js, acts/chains from window.PET_REGISTRY
   (generated from ../pet-registry.json). */
(function () {
'use strict';
var C = window.TerrariumCore, REG = window.PET_REGISTRY;
var W = C.W, H = C.H, FLOOR = C.FLOOR;
var canvas = document.getElementById('room');
var ctx = canvas.getContext('2d');
var hud = document.getElementById('hud');
var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var settings = { gravity: true, depth: true, ring: true,
  insert: false, reduced: reduced };
var rng = Math.random;
var GLYPHS = ' .·:;+*x%#@';
var COLORS = ['#39ff7a', '#ff4fd8', '#38e1ff', '#cfe8d8'];

var CAT_SIZE = 102; /* baseline vs 960x600 room: inhabits it,
  z range has somewhere to go (oz dec 29: started huge) */
var cat = { x: 300, y: FLOOR - 44, z: 0, vx: 0, vy: 0, vz: 0,
  facing: 1, face: 1, pose: 'stare', phase: 0, grounded: true,
  squash: 0, edgeLatch: 0, blinkAt: 0 };
var toy = { x: 620, y: FLOOR - 14, z: 0, vx: 0, vy: 0, vz: 0,
  held: false, resting: 'floor' };
var guest = { x: 480, y: FLOOR - 40, z: 0.2, vx: 0, vy: 0, on: false };
var knockables = [
  { id: 'mug', glyph: '▟', x: 150, surf: 'shelf-low', fallen: false, y: 0, vy: 0 },
  { id: 'book', glyph: '▤', x: 320, surf: 'shelf-low', fallen: false, y: 0, vy: 0 },
  { id: 'plant', glyph: '♣', x: 800, surf: 'shelf-high', fallen: false, y: 0, vy: 0 }
];
var state = { cooldownUntil: {} };
var act = null, chain = null, idleAt = performance.now() + 1200;
var cursor = { x: -999, y: -999, vx: 0, vy: 0, down: false, lastBat: 0 };
var ring = { form: 'ring', until: 0, burst: 0 };
var RING_FORMS = ['ring', 'ring', 'spiral', 'halo', 'wake',
  'scatter', 'ellipse', 'off'];
var drag = null, attract = null, lastPoke = 0;

function surfById(id) {
  return C.SURFACES.find(function (s) { return s.id === id; });
}
function groundOffset() { return 42 * C.depthScale(cat.z); }
function catGroundY() {
  var s = C.surfaceUnder(cat.x, cat.y + groundOffset(), cat.z);
  return s ? s.y : FLOOR;
}
function faceTarget(dx) {
  var d = C.desiredFacing(null, dx);
  if (d) cat.facing = d;
}
function setHud() {
  var what = chain ? 'chain: ' + chain.def.id :
    act ? act.def.id : 'idle';
  hud.textContent = what + ' · z ' + cat.z.toFixed(2) +
    ' · gravity ' + (settings.gravity ? 'on' : 'off') +
    ' · ring ' + (settings.ring ? ring.form : 'off') +
    (toy.resting ? ' · toy resting on ' + toy.resting : '');
}

/* ---------- act execution ---------- */
var POSE = { rub: 'rub', poke: 'poke', inspect: 'curious',
  knead: 'knead', loaf: 'loaf', stretch: 'stretch',
  tail: 'tail-flick', zoomies: 'zoomies', stare: 'stare',
  knock: 'knock', sleep: 'sleep-curl', bat: 'bat', ear: 'ear',
  wrap: 'zoomies', fall: 'fall', climb: 'climb', perch: 'loaf' };
function startAct(sample, now, inChain) {
  var def = sample.def;
  act = { def: def, params: sample.params, start: now,
    dur: def.durMinMs ? C.lerp(def.durMinMs, def.durMaxMs, rng()) :
      (def.durMs || 3000),
    inChain: !!inChain, swung: false, target: null, dir: 1 };
  cat.pose = POSE[def.cat] || (def.kind === 'nap' ? 'sleep-curl' : 'stare');
  if (def.id === 'cat-zoomies' || def.id === 'comet' ||
      def.id === 'zoom-chase' || def.id === 'cat-wrap') {
    act.dir = rng() < 0.5 ? -1 : 1;
    if (def.id === 'cat-wrap') act.dir = cat.x < W / 2 ? -1 : 1;
    /* directional run, not a toroidal point target */
    act.run = { x: cat.x, dir: act.dir, speed: 720,
      distLeft: 620 + rng() * 900, edgeLatch: 0,
      forceWrap: def.id === 'cat-wrap' };
    act.target = { x: cat.x,
      y: settings.gravity ? catGroundY() - groundOffset() :
        140 + rng() * 340,
      z: settings.depth && act.params.depth != null ?
        act.params.depth / 100 : cat.z };
    cat.facing = act.dir;
  }
  if (def.movement === 'dart' && !act.target)
    act.target = { x: rng() * W, y: 120 + rng() * 360, z: cat.z };
  if (def.id === 'explode-teleport' || def.id === 'explode-idle' ||
      def.id === 'scatter' || def.id === 'giggle-glitch-burst')
    act.target = { x: rng() * W, y: 140 + rng() * 330, z: cat.z };
  if (def.id === 'cat-fall') { cat.vy = -260; cat.grounded = false; }
  if (def.id === 'cat-climb') {
    var above = C.SURFACES.filter(function (s) {
      return s.y < cat.y && s.id !== 'floor';
    }).sort(function (a, b) { return b.y - a.y; })[0];
    if (above) act.target = { x: (above.x1 + above.x2) / 2,
      y: above.y - groundOffset(), z: above.z };
  }
  if (def.id === 'cat-loaf' && settings.depth)
    cat.vz = ((act.params.depth != null ? act.params.depth : 100) / 100
      - cat.z) * 0.5;
  ringReact(def);
  setHud();
}
function ringReact(def) {
  if (!settings.ring || settings.reduced) return;
  if (def.id === 'cat-zoomies' || def.id === 'comet') ring.form = 'wake';
  else if (def.id === 'cat-loaf' || def.id === 'cat-sleep-curl' ||
      def.id === 'nap') ring.form = 'halo';
  else if (def.id === 'bat-toy' || def.id === 'cat-bat-cursor')
    ring.burst = 1;
  else if (def.kind === 'scatter' || def.kind === 'explode')
    ring.form = 'scatter';
  ring.until = performance.now() + 6000 + rng() * 20000;
}
function endAct(now) {
  act = null;
  if (chain) { advanceChain(now); return; }
  idleAt = now + (settings.reduced ? 5000 : 1400 + rng() * 2200);
  /* idle pause is a stroll, not a freeze: wander to a new
     spot/surface while the next act brews */
  if (!settings.reduced && rng() < 0.75) {
    var surf = C.SURFACES[(rng() * C.SURFACES.length) | 0];
    attract = { x: surf.x1 + rng() * (surf.x2 - surf.x1),
      y: settings.gravity ? surf.y - groundOffset() :
        140 + rng() * 340,
      z: settings.depth ? surf.z : cat.z };
  }
  cat.pose = 'stare';
  setHud();
}
/* chains: steps sampled without act cooldowns; wait conditions
   act-complete / timer / toy-at-intercept / cursor-near / landed */
function startChain(sample, now) {
  chain = { def: sample.def, params: sample.params, step: -1,
    loops: 0, deadline: now + 30000 };
  advanceChain(now);
}
function advanceChain(now) {
  if (!chain) return;
  chain.step++;
  var steps = chain.def.steps;
  if (chain.step >= steps.length) {
    var count = chain.params[chain.def.loopCountParam] || 1;
    var total = count + (chain.def.loopCountOffset || 0);
    chain.loops++;
    if (chain.def.loopFrom != null && chain.loops < total) {
      chain.step = chain.def.loopFrom;
    } else { chain = null; endAct(now); return; }
  }
  var step = steps[chain.step];
  var def = REG.acts.find(function (a) { return a.id === step.act; });
  if (!def) { chain = null; endAct(now); return; }
  var params = C.sampleParams(def, rng, step.params);
  chain.wait = step.wait; chain.waitMs = step.waitMs || 0;
  chain.travel = step.travel || null; chain.stepStart = now;
  startAct({ def: def, params: params }, now, true);
  if (chain.travel === 'intercept') {
    var hit = C.predictIntercept(toy, { gravity: settings.gravity });
    act.target = { x: hit.x, y: Math.min(hit.y, FLOOR - groundOffset()), z: hit.z };
    act.intercept = true;
  }
}
function cancelChain(now) {
  chain = null; act = null; idleAt = now + 1500; cat.pose = 'stare';
}

/* ---------- movement + modalities ---------- */
function moveToward(target, speed, dt) {
  var dx = C.toroidalDelta(cat.x, target.x);
  var dy = target.y - cat.y;
  var dz = settings.depth ? (target.z || 0) - cat.z : -cat.z;
  var dist = Math.hypot(dx, dy);
  var sp = speed * C.depthScale(cat.z) * (settings.reduced ? 0.4 : 1);
  if (dist > 4) {
    cat.vx = dx / dist * Math.min(sp, dist / Math.max(dt, 0.001));
    if (!settings.gravity || !cat.grounded || dy < -30)
      cat.vy = dy / dist * sp * 0.8;
    faceTarget(dx);
  } else { cat.vx *= 0.8; }
  cat.vz = C.clamp(dz * 1.6, -0.9, 0.9);
  return dist;
}
function stepCat(dt, now) {
  var p = act ? C.clamp01((now - act.start) / act.dur) : 0;
  if (drag && drag.what === 'cat') {
    cat.x = drag.x; cat.y = drag.y; cat.vx = drag.vx; cat.vy = drag.vy;
    var dd = C.desiredFacing(drag.vx, null);
    if (dd) cat.facing = dd;
  } else if (act) {
    stepAct(dt, now, p);
  } else if (attract) {
    if (moveToward(attract, 300, dt) < 30) attract = null;
  } else {
    cat.vx *= Math.pow(0.05, dt);
    if (settings.depth && !settings.reduced && rng() < dt / 24)
      cat.vz = (rng() * 2 - 1) * 0.55; /* z whim drift */
    else cat.vz *= Math.pow(0.2, dt);
  }
  /* gravity / ground */
  if (settings.gravity && !(drag && drag.what === 'cat')) {
    var ground = catGroundY() - groundOffset();
    if (cat.y < ground - 2) {
      cat.vy += 1500 * dt; cat.grounded = false;
    } else if (cat.vy >= 0) {
      if (!cat.grounded && cat.vy > 260) cat.squash = 1;
      cat.y = ground; cat.vy = 0; cat.grounded = true;
    }
    var jumpT = act && act.target ? act.target : attract;
    if (cat.grounded && jumpT && jumpT.y < ground - 90 &&
        Math.abs(C.toroidalDelta(cat.x, jumpT.x)) < 90) {
      cat.vy = -760; cat.grounded = false; /* jump/climb ascent */
    }
  } else {
    cat.grounded = false;
    cat.y = C.clamp(cat.y, 70, FLOOR - 40);
  }
  /* integrate + wrap edge roll */
  var prevX = cat.x;
  cat.x += cat.vx * dt; cat.y += cat.vy * dt;
  cat.z = settings.depth ? C.clamp(cat.z + cat.vz * dt, -1, 1) :
    C.lerp(cat.z, 0, dt * 2);
  cat.edgeLatch = Math.max(0, cat.edgeLatch - dt);
  if ((cat.x < 0 || cat.x >= W) && !(act && act.run)) {
    var pref = act && act.def.edgePreference;
    var outcome = settings.reduced || cat.edgeLatch > 0 ? 'wrap' :
      C.edgeRoll(pref, rng);
    if (outcome === 'wrap' || (act && act.def.id === 'cat-wrap')) {
      cat.x = C.wrapX(cat.x); /* momentum kept, facing kept */
    } else if (outcome === 'parkour') {
      cat.x = C.clamp(cat.x, 34, W - 34);
      cat.vx = -cat.vx * 0.9; cat.facing = cat.vx > 0 ? 1 : -1;
      cat.edgeLatch = 0.6;
      if (act && act.target) /* retarget inward: no wall loop */
        act.target.x = C.clamp(act.target.x, 120, W - 120);
      if (settings.gravity) cat.vy = -420;
    } else if (outcome === 'cling') {
      cat.x = cat.x < 0 ? 34 : W - 34; cat.vx = 0;
      cat.facing = cat.x < W / 2 ? 1 : -1; cat.edgeLatch = 0.6;
      cat.pose = 'climb';
    } else { /* wall-run */
      cat.x = cat.x < 0 ? 40 : W - 40;
      cat.facing = cat.x < W / 2 ? 1 : -1; cat.edgeLatch = 0.6;
      cat.vy = (rng() < 0.5 ? -1 : 1) * 300; cat.vx = 0;
    }
  }
  /* facing eases toward desired; movement backs it up when
     no act target is steering (never during z-only drift:
     desired holds, face holds) */
  if (!act || !act.run) {
    var mv = C.desiredFacing(cat.vx, null);
    if (mv && Math.abs(cat.vx) > 90) cat.facing = mv;
  }
  cat.face = C.faceToward(cat.face, cat.facing,
    settings.reduced ? dt * 3 : dt);
  cat.phase += dt * (0.6 + Math.hypot(cat.vx, cat.vy) / 260 +
    Math.abs(cat.vz) * 1.4);
  cat.squash = Math.max(0, cat.squash - dt * 5);
  /* knockables: passing close at speed knocks them off */
  knockables.forEach(function (k) {
    if (k.fallen) return;
    var s = surfById(k.surf);
    if (Math.abs(cat.x - k.x) < 46 && Math.abs(cat.y + groundOffset() - s.y) < 70 &&
        Math.hypot(cat.vx, cat.vy) > 190) {
      k.fallen = true; k.y = s.y - 16; k.vy = 0;
    }
  });
}
function stepAct(dt, now, p) {
  var def = act.def;
  var done = p >= 1;
  if (def.id === 'bat-toy' || def.id === 'toy-fling' ||
      def.id === 'hub-toy-showoff' || def.id === 'toy-catch') {
    var toyDx = C.toroidalDelta(cat.x, toy.x);
    faceTarget(toyDx);
    var side = toyDx >= 0 ? 1 : -1;
    var near = moveToward({ x: toy.x - side * 52,
      y: toy.y - 26, z: toy.z }, 380, dt);
    if (near < 90 && !act.swung) {
      act.swingAt = now; act.swung = true; cat.pose = 'knock';
    }
    if (act.swung && !act.contacted && now - act.swingAt > 260) {
      act.contacted = true;
      var paw = { x: cat.x + cat.facing * 46, y: cat.y + 22, z: cat.z };
      var hit = C.batContact(paw, toy, act.params);
      if (hit.hit) {
        toy.vx = hit.vx; toy.vy = hit.vy; toy.vz = hit.vz;
        toy.resting = null; ring.burst = 1;
      } /* else whiff: toy untouched, reads as whiffing */
    }
    if (act.contacted && now - act.swingAt > 700) done = true;
    if (now - act.start > 6000) done = true; /* approach cap */
  } else if (def.id === 'cat-bat-cursor' || def.id === 'cat-poke-cursor') {
    var curDx = C.toroidalDelta(cat.x, cursor.x);
    faceTarget(curDx);
    moveToward({ x: cursor.x - (curDx >= 0 ? 1 : -1) * 62,
      y: cursor.y, z: cat.z }, 400, dt);
    if (p > 0.45 && !act.swung) {
      act.swung = true; ring.burst = 1;
      cursor.wobble = 1;
    }
  } else if (def.movement === 'approach-cursor' ||
      def.movement === 'arc-cursor' ||
      def.movement === 'approach-retreat-cursor') {
    var tx = def.movement === 'arc-cursor' ?
      cursor.x + Math.cos(p * Math.PI * 2) * 110 : cursor.x - 90;
    faceTarget(C.toroidalDelta(cat.x, cursor.x));
    moveToward({ x: tx, y: cursor.y, z: cat.z }, 340, dt);
  } else if (act.run) {
    var run = act.run;
    run.x = cat.x;
    run.speed = 720 * C.depthScale(cat.z) *
      (settings.reduced ? 0.4 : 1);
    var edge = C.zoomStep(run, dt);
    if (edge === 'edge') {
      var outcome = settings.reduced ? 'parkour' :
        C.edgeRoll(def.edgePreference, rng);
      if (outcome === 'wrap') C.applyEdge(run, 'wrap');
      else {
        C.applyEdge(run, outcome);
        if (outcome === 'cling') cat.pose = 'climb';
        if (outcome === 'wall-run')
          cat.vy = (rng() < 0.5 ? -1 : 1) * 300;
        if (outcome === 'parkour' && settings.gravity)
          cat.vy = -420;
      }
    }
    cat.vx = run.dir * run.speed;
    cat.x = run.x - cat.vx * dt; /* stepCat integrates to run.x */
    cat.facing = run.dir;
    if (settings.depth)
      cat.vz = C.clamp((act.target.z - cat.z) * 1.6, -0.9, 0.9);
    if (!settings.gravity)
      cat.vy = C.clamp((act.target.y - cat.y) * 3, -320, 320);
    if (run.distLeft <= 0) done = true;
  } else if (act.target) {
    var d = moveToward(act.target, 400, dt);
    if (act.intercept && chain && chain.wait === 'toy-at-intercept' &&
        Math.abs(C.toroidalDelta(cat.x, toy.x)) < 120) done = true;
    if (d < 26) done = true;
  } else {
    cat.vx *= Math.pow(0.05, dt);
    if (!settings.gravity) cat.vy *= Math.pow(0.05, dt);
  }
  if (chain && chain.wait === 'timer' &&
      now - chain.stepStart > chain.waitMs && p > 0.5) done = true;
  if (chain && chain.wait === 'landed' && cat.grounded && p > 0.3)
    done = true;
  if (now > (chain ? chain.deadline : Infinity)) { cancelChain(now); return; }
  if (done) endAct(now);
}

/* ---------- rendering ---------- */
function hash(x, y, t) {
  var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) +
    Math.imul(t | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function drawRoom(now) {
  ctx.fillStyle = '#070b08'; ctx.fillRect(0, 0, W, H);
  /* back wall glyph field, finer = farther (depth cue) */
  ctx.font = '11px ui-monospace, monospace';
  for (var gx = 0; gx < W; gx += 26)
    for (var gy = 18; gy < FLOOR; gy += 26) {
      var h = hash(gx, gy, settings.reduced ? 0 : now / 900);
      if (h > 0.82) {
        ctx.fillStyle = 'rgba(57,255,122,0.10)';
        ctx.fillText(GLYPHS[2 + ((h * 40) | 0) % 5], gx, gy);
      }
    }
  C.SURFACES.forEach(function (s) {
    var y = s.y + C.horizonY(s.z);
    var shade = 0.35 + (s.z + 1) * 0.3;
    ctx.strokeStyle = 'rgba(110,231,160,' + shade + ')';
    ctx.lineWidth = s.id === 'floor' ? 3 : 2 + s.z;
    ctx.beginPath(); ctx.moveTo(s.x1, y); ctx.lineTo(s.x2, y); ctx.stroke();
    /* depth ticks: shape cue, never colour alone */
    ctx.fillStyle = 'rgba(110,231,160,' + shade + ')';
    for (var tx = s.x1 + 14; tx < s.x2; tx += 46)
      ctx.fillRect(tx, y + 3, 2, 4 + (s.z + 1) * 3);
    if (s.id !== 'floor') {
      ctx.fillStyle = 'rgba(127,174,143,0.8)';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText(s.id + ' z' + s.z.toFixed(2), s.x1 + 4, y - 6);
    }
  });
  knockables.forEach(function (k) {
    var s = surfById(k.surf);
    var y = k.fallen ? k.y : s.y - 16 + C.horizonY(s.z);
    ctx.font = '20px ui-monospace, monospace';
    ctx.fillStyle = k.fallen ? '#7fae8f' : '#ffd166';
    ctx.fillText(k.glyph, k.x - 8, y + 6);
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillText(k.id, k.x - 12, y + 20);
  });
}
function drawCatAt(cx, now) {
  var scale = C.depthScale(cat.z);
  var size = CAT_SIZE * scale;
  var speed = Math.hypot(cat.vx, cat.vy);
  var bob = settings.reduced ? 0 :
    Math.abs(Math.sin(cat.phase * Math.PI * 6)) *
    Math.min(7, speed / 90) * scale;
  var cy = cat.y + C.horizonY(cat.z) - bob;
  var cols = C.glyphCols(cat.z), rows = Math.round(cols * 0.72);
  var cell = size / cols;
  var gait = C.gaitWeights(cat.vx, cat.vy, cat.vz * 420);
  var lean = C.clamp(cat.vx / 2600, -0.22, 0.22);
  var t = settings.reduced ? 0 : (now / 260) | 0;
  /* gaze: toy when moving, else cursor/guest, else ahead.
     blink: brief, periodic; sleep/loaf mostly shut. */
  var gazeTx = cat.facing * 0.5, gazeTy = 0;
  var look = Math.hypot(toy.vx, toy.vy) > 60 ? toy :
    (guest.on ? guest : cursor);
  if (look.x > -100) {
    gazeTx = C.clamp(C.toroidalDelta(cat.x, look.x) / 320, -1, 1);
    gazeTy = C.clamp((look.y - cat.y) / 320, -1, 1);
  }
  var blink = cat.pose === 'sleep-curl' ||
    (cat.pose === 'loaf' && Math.sin(now / 900) > -0.2) ||
    (!settings.reduced && (now % 3400) > 3260);
  var eyes = blink ? [] : C.eyePositions(cat.pose, gait, cat.face);
  ctx.font = 'bold ' + Math.max(6, cell * 1.15) +
    'px ui-monospace, monospace';
  ctx.textAlign = 'center';
  var squashY = 1 - cat.squash * 0.25;
  for (var i = 0; i < cols; i++)
    for (var j = 0; j < rows; j++) {
      var nx = (i / (cols - 1)) * 2 - 1;
      var ny = (j / (rows - 1)) * 2 - 1;
      var d = C.catDensity(nx, ny, cat.pose, cat.phase, gait,
        cat.face, { lean: lean });
      if (d < 0.16) continue;
      var eyeHole = false;
      for (var e = 0; e < eyes.length; e++) {
        var ex = eyes[e].x + gazeTx * 0.045;
        var ey = eyes[e].y + gazeTy * 0.04;
        if (Math.hypot(nx - ex, (ny - ey) * 1.25) < eyes[e].r * 0.62)
          eyeHole = true;
      }
      if (eyeHole) continue;
      var shuf = hash(i, j, t);
      if (shuf > d + 0.25) continue;
      var gi = 2 + Math.min(GLYPHS.length - 3,
        (d * (GLYPHS.length - 2)) | 0);
      /* colour stable per cell: chromatic boiling read uncanny */
      var accent = hash(i, j, 0);
      ctx.fillStyle = accent > 0.93 ? COLORS[1] :
        accent > 0.86 ? COLORS[2] : COLORS[0];
      ctx.globalAlpha = 0.35 + d * 0.65;
      ctx.fillText(GLYPHS[gi], cx + nx * size / 2,
        cy + ny * size / 2 * squashY);
    }
  /* eye dots in the holes */
  if (!blink) {
    ctx.fillStyle = '#dfffe9';
    eyes.forEach(function (e) {
      ctx.beginPath();
      ctx.arc(cx + (e.x + gazeTx * 0.045) * size / 2,
        cy + (e.y + gazeTy * 0.04) * size / 2 * squashY,
        Math.max(1.6, size * 0.016), 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}
function drawShadow() {
  var gy = catGroundY() + C.horizonY(cat.z);
  var h = Math.max(0, gy - (cat.y + C.horizonY(cat.z) +
    groundOffset()));
  var scale = C.depthScale(cat.z);
  ctx.fillStyle = 'rgba(0,0,0,' +
    C.clamp(0.42 - h / 700, 0.08, 0.42) + ')';
  ctx.beginPath();
  ctx.ellipse(cat.x, gy + 3,
    34 * scale * C.clamp(1 - h / 900, 0.5, 1), 6 * scale,
    0, 0, Math.PI * 2);
  ctx.fill();
}
function drawRing(now) {
  if (!settings.ring || ring.form === 'off') return;
  var scale = C.depthScale(cat.z);
  var cx = cat.x, cy = cat.y + C.horizonY(cat.z);
  var base = 68 * scale * (1 + ring.burst * 0.5);
  if (cat.pose === 'loaf' || cat.pose === 'sleep-curl') base *= 0.72;
  var n = 26, t = settings.reduced ? 0 : now / 1000;
  ctx.font = '13px ui-monospace, monospace'; ctx.textAlign = 'center';
  for (var i = 0; i < n; i++) {
    var u = i / n, a = u * Math.PI * 2 + t * 0.9, r = base, x, y;
    if (ring.form === 'spiral') { r = base * (0.35 + u * 0.9); a += u * 4; }
    if (ring.form === 'halo') { r = base * 0.62; }
    if (ring.form === 'ellipse') r = base;
    if (ring.form === 'scatter') {
      r = base * (0.6 + hash(i, 7, (now / 700) | 0) * 0.9);
      a += hash(i, 3, (now / 700) | 0) * 2;
    }
    x = cx + Math.cos(a) * r;
    y = cy + Math.sin(a) * r * (ring.form === 'ellipse' ||
      ring.form === 'halo' ? 0.42 : 0.78);
    if (ring.form === 'wake') {
      x = cx - cat.facing * (30 + u * 190 * scale);
      y = cy + Math.sin(u * 9 - t * 6) * 26 * (1 - u * 0.5);
    }
    ctx.fillStyle = COLORS[i % 3];
    ctx.globalAlpha = 0.25 + 0.55 * (1 - u * 0.5);
    ctx.fillText(GLYPHS[3 + (i % 6)], C.wrapX(x), y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
  ring.burst = Math.max(0, ring.burst - 0.02);
}
function drawToy() {
  var scale = C.depthScale(toy.z);
  var y = toy.y + C.horizonY(toy.z);
  ctx.font = 'bold ' + Math.round(26 * scale) +
    'px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4fd8';
  ctx.fillText('✳', toy.x, y + 8 * scale);
  ctx.strokeStyle = 'rgba(255,79,216,0.55)';
  ctx.beginPath();
  ctx.arc(toy.x, y, 15 * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = 'left';
  /* split-body sliver for toy at edges */
  if (toy.x < 30) { ctx.fillStyle = '#ff4fd8';
    ctx.fillText('✳', toy.x + W, y + 8 * scale); }
  if (toy.x > W - 30) { ctx.fillStyle = '#ff4fd8';
    ctx.fillText('✳', toy.x - W, y + 8 * scale); }
}
function drawGuest(now) {
  if (!guest.on) return;
  var scale = C.depthScale(guest.z);
  ctx.font = 'bold ' + Math.round(30 * scale) +
    'px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38e1ff';
  ctx.fillText('◆', guest.x, guest.y + C.horizonY(guest.z));
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillText('you (guest)', guest.x,
    guest.y + C.horizonY(guest.z) + 24 * scale);
  ctx.textAlign = 'left';
}

/* ---------- input ---------- */
function toRoom(ev) {
  var r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) / r.width * W,
    y: (ev.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointermove', function (ev) {
  var p = toRoom(ev);
  cursor.vx = p.x - cursor.x; cursor.vy = p.y - cursor.y;
  cursor.x = p.x; cursor.y = p.y;
  if (drag) {
    drag.vx = (p.x - drag.x) * 8; drag.vy = (p.y - drag.y) * 8;
    drag.x = p.x; drag.y = p.y;
    if (drag.what === 'toy') { toy.x = p.x; toy.y = p.y; }
  }
});
canvas.addEventListener('pointerdown', function (ev) {
  var p = toRoom(ev); cursor.down = true;
  canvas.setPointerCapture(ev.pointerId);
  var dToy = Math.hypot(C.toroidalDelta(p.x, toy.x), p.y - toy.y);
  var dCat = Math.hypot(C.toroidalDelta(p.x, cat.x), p.y - cat.y);
  if (dToy < 44) {
    drag = { what: 'toy', x: p.x, y: p.y, vx: 0, vy: 0 };
    toy.held = true; cancelChain(performance.now());
  } else if (dCat < 78 * C.depthScale(cat.z)) {
    drag = { what: 'cat', x: p.x, y: p.y, vx: 0, vy: 0, moved: 0 };
  } else {
    attract = { x: p.x, y: settings.gravity ?
      catGroundY() - groundOffset() : p.y, z: cat.z };
  }
});
canvas.addEventListener('pointerup', function (ev) {
  cursor.down = false;
  var now = performance.now();
  if (drag && drag.what === 'toy') {
    toy.held = false;
    toy.vx = C.clamp(drag.vx, -900, 900);
    toy.vy = C.clamp(drag.vy, -900, 900);
    toy.resting = null;
  } else if (drag && drag.what === 'cat') {
    if (Math.hypot(drag.vx, drag.vy) < 60 && now - lastPoke > 300) {
      lastPoke = now; ring.burst = 1; cat.squash = 0.7;
      if (chain) cancelChain(now);
      var poke = REG.acts.find(function (a) {
        return a.id === 'cat-poke-cursor'; });
      startAct({ def: poke, params: {} }, now, false);
    } else { cat.vx = drag.vx; cat.vy = drag.vy; }
  }
  drag = null;
});
var keys = {};
window.addEventListener('keydown', function (ev) {
  keys[ev.key.toLowerCase()] = true;
  if (guest.on && ev.key.indexOf('Arrow') === 0) ev.preventDefault();
});
window.addEventListener('keyup', function (ev) {
  keys[ev.key.toLowerCase()] = false;
});
function stepGuest(dt) {
  if (!guest.on) return;
  var sp = 320;
  guest.vx = ((keys['d'] || keys['arrowright']) ? sp : 0) -
    ((keys['a'] || keys['arrowleft']) ? sp : 0);
  guest.vy = ((keys['s'] || keys['arrowdown']) ? sp * 0.7 : 0) -
    ((keys['w'] || keys['arrowup']) ? sp * 0.7 : 0);
  guest.x = C.wrapX(guest.x + guest.vx * dt);
  guest.y = C.clamp(guest.y + guest.vy * dt, 80, FLOOR - 30);
  /* cat reacts to guest: rub/pounce interest, autonomy first */
  var d = Math.hypot(C.toroidalDelta(cat.x, guest.x), guest.y - cat.y);
  if (!act && !chain && d < 260 && rng() < dt * 0.25) {
    var id = d < 110 ? 'cat-rub-cursor' : 'cat-poke-cursor';
    var def = REG.acts.find(function (a) { return a.id === id; });
    cursor.x = guest.x; cursor.y = guest.y;
    startAct({ def: def, params: {} }, performance.now(), false);
  }
}

/* ---------- controls ---------- */
function bindToggle(id, key, fn) {
  var el = document.getElementById(id);
  el.setAttribute('aria-pressed', String(!!settings[key]));
  el.addEventListener('click', function () {
    settings[key] = !settings[key];
    el.setAttribute('aria-pressed', String(settings[key]));
    if (fn) fn(settings[key]);
    setHud();
  });
}
bindToggle('btn-gravity', 'gravity', function (on) {
  if (on) cat.grounded = false; /* flipping on mid-air drops him */
});
bindToggle('btn-depth', 'depth');
bindToggle('btn-ring', 'ring');
bindToggle('btn-insert', 'insert', function (on) { guest.on = on; });
bindToggle('btn-motion', 'reduced');
document.getElementById('btn-reset').addEventListener('click',
  function () {
    knockables.forEach(function (k) { k.fallen = false; });
    toy.x = 620; toy.y = FLOOR - 14; toy.vx = toy.vy = toy.vz = 0;
    toy.z = 0; setHud();
  });

/* ---------- main loop ---------- */
var last = performance.now(), hudAt = 0;
function frame(now) {
  var dt = Math.min(0.05, (now - last) / 1000); last = now;
  /* sampler */
  if (!act && !chain && now >= idleAt && !drag) {
    var sample = C.sampleIdle(REG, state, now, rng,
      { gravity: settings.gravity,
        /* living game: locomotion bias, registry weights
           untouched (oz dec 29: ain't moving much) */
        weightMul: function (def) {
          if (def.id === 'cat-zoomies' || def.id === 'comet' ||
              def.id === 'cat-wrap' || def.id === 'cat-climb' ||
              def.id === 'cat-fall') return 3.2;
          if (def.movement && def.movement !== 'stay') return 2.8;
          if (def.id === 'bat-toy' || def.id === 'self-rally')
            return 1.6;
          return 0.55;
        } });
    if (sample) {
      if (sample.kind === 'chain') startChain(sample, now);
      else startAct(sample, now, false);
    } else idleAt = now + 2000;
  }
  /* cursor-reactive bat: near + moving, suppressed while down */
  if (!settings.reduced && !cursor.down && now - cursor.lastBat > 9000 &&
      Math.hypot(C.toroidalDelta(cat.x, cursor.x), cursor.y - cat.y) <
        190 && Math.hypot(cursor.vx, cursor.vy) > 9 &&
      rng() < dt * 0.35) {
    cursor.lastBat = now;
    var bat = REG.acts.find(function (a) {
      return a.id === 'cat-bat-cursor'; });
    if (bat && !chain) startAct({ def: bat, params: {} }, now, false);
  }
  cursor.vx *= 0.8; cursor.vy *= 0.8;
  if (settings.ring && now > ring.until && !settings.reduced) {
    ring.form = RING_FORMS[(rng() * RING_FORMS.length) | 0];
    ring.until = now + 14000 + rng() * 30000;
  }
  stepCat(dt, now);
  stepGuest(dt);
  if (!toy.held) C.toyStep(toy, dt, { gravity: settings.gravity });
  knockables.forEach(function (k) {
    if (k.fallen && k.y < FLOOR - 16) {
      k.vy += 1400 * dt; k.y = Math.min(FLOOR - 16, k.y + k.vy * dt);
    }
  });
  drawRoom(now);
  drawShadow();
  drawRing(now);
  /* occlusion by z: far cat passes behind shelf objects,
     near cat in front (depth as place, not just size) */
  var farCat = cat.z < -0.18;
  if (farCat) drawCatAt(cat.x, now);
  drawToy();
  drawGuest(now);
  if (!farCat) drawCatAt(cat.x, now);
  /* split-body: mirror copy while straddling an edge */
  var half = 56 * C.depthScale(cat.z);
  if (cat.x < half) drawCatAt(cat.x + W, now);
  if (cat.x > W - half) drawCatAt(cat.x - W, now);
  if (now - hudAt > 600) { hudAt = now; setHud(); }
  requestAnimationFrame(frame);
}
window.__terrarium = { cat: cat, toy: toy, settings: settings,
  sightings: C.sightingsPerHour(REG, { gravity: true }) };
setHud();
requestAnimationFrame(frame);
})();
