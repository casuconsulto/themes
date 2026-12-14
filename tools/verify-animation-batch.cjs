// verify-animation-batch.cjs — animation slots batch proof
// (dec 13 2026, oz approved ~20:49 cst; remaining 19 themes).
// serves art-plates locally READ-ONLY and intercepts three
// requests with locally generated builds, so the proof runs the
// fresh definitions/library on a real surface without touching
// vercel-apps (surfaces phase is a separate worker):
//   - selector.js / selector.css: local selector build
//   - themes-hub.css: vendored bundle (font faces + data-font
//     remaps) with fresh hub-language theme css + fresh
//     material.css appended (equal specificity, later wins)
// drives headless chrome over cdp:
//   - boot enter: saved hub enters (glyph-settle), saved milky
//     still (select-only stillness identity). plates' inline
//     boot snippet is stale (hub enter null until the surfaces
//     phase regenerates it), so the served index.html gets a
//     fresh snippet spliced in memory — plates files untouched,
//     labeled in the check name
//   - computed animation-name/duration/iteration per slot for
//     all 24 themes x 9 slots, expected values derived from
//     themes/*.json definitions (stated slot = theme-anim-<name>
//     + duration; omitted = none)
//   - same 24 x 9 under prefers-reduced-motion: all none
//   - selector preview: milky pick plays no enter, hub pick
//     plays glyph-settle
//   - pixel-diff via screencast: ambient c64 / sunvox / helm /
//     famitracker / protracker, enter playa tide-in (playa has
//     no ambient slot by design — texture paints nothing, dead
//     token; enter is its moving proof, labeled as such), plus
//     computed background-position movement for ambient themes
//   - desktop screenshots plates x 19 batch themes (static;
//     motion proof is computed + pixel-diff, not the pngs)
// usage: node tools/verify-animation-batch.cjs
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn, execFileSync } = require('child_process');

const HOME = os.homedir();
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'animation-screenshots');
const PLATES = path.join(HOME, 'workspace/vercel-apps/art-plates');
const CHROME = process.env.CHROME_BIN ||
  path.join(HOME, 'tmp-browsers/chrome-linux64/chrome');
const PROFILE = fs.mkdtempSync(path.join(HOME, 'workspace/.anim-batch-chrome-'));
const PORT = 8152;
const DEBUG_PORT = 9226;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.css': 'text/css',
  '.js': 'text/javascript', '.json': 'application/json',
  '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const SLOTS = ['ambient', 'theme-enter', 'hover', 'press', 'focus',
  'open', 'close', 'select', 'toggle'];
const BATCH = ['hub', 'terminal', 'bbs', 'classic', 'c64',
  'midnight', 'studio', 'helm', 'playa', 'renoise',
  'fasttracker2', 'impulse', 'protracker', 'milky', 'lsdj',
  'famitracker', 'deflemask', 'sunvox', 'nanoloop'];
const ORDER = ['hub', 'phosphor', 'terminal', 'bbs', 'classic',
  'gameboy', 'c64', 'vhs', 'paper', 'midnight', 'synthwave',
  'studio', 'helm', 'playa', 'lsdj', 'nanoloop', 'renoise',
  'fasttracker2', 'impulse', 'protracker', 'milky',
  'famitracker', 'deflemask', 'sunvox'];

function loadDefinitions() {
  const defs = {};
  for (const id of ORDER) {
    defs[id] = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'themes', id + '.json'), 'utf8'));
  }
  return defs;
}

function expectedSlot(def, slot) {
  const spec = def.animation && def.animation[slot];
  if (!spec) return { name: 'none' };
  let ms = spec.duration.endsWith('ms')
    ? parseFloat(spec.duration) : parseFloat(spec.duration) * 1000;
  const dur = (ms / 1000).toString() + 's';
  const iteration = spec.iteration !== undefined
    ? String(spec.iteration)
    : (slot === 'ambient' || slot === 'focus') ? 'infinite' : '1';
  return { name: 'theme-anim-' + spec.name, dur, iteration };
}

function freshBundle() {
  const vendored = fs.readFileSync(path.join(PLATES,
    'assets/shared/css/themes-hub.css'), 'utf8');
  let fresh = '\n/* verify-animation-batch: fresh definitions + ' +
    'material.css appended over the vendored bundle (proof only) */\n';
  for (const id of ORDER) {
    fresh += execFileSync('python3',
      [path.join(ROOT, 'generate.py'),
       path.join(ROOT, 'themes', id + '.json'),
       '--adapter', 'hub-language'],
      { encoding: 'utf8', cwd: ROOT });
  }
  fresh += fs.readFileSync(path.join(ROOT, 'material.css'), 'utf8');
  return vendored + fresh;
}

function serve(root, port, indexOverride) {
  const server = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    if ((url === '/' || url === '/index.html') && indexOverride) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(indexOverride);
    }
    if (url.endsWith('/')) url += 'index.html';
    const p = path.join(root, url);
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(p, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type':
        MIME[path.extname(p)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((r) => server.listen(port, '127.0.0.1',
    () => r(server)));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const defs = loadDefinitions();
  const { buildCatalogue } = await import(
    path.join(ROOT, 'selector/catalogue.mjs'));
  const { loadDefinitions: loadDefs } = await import(
    path.join(ROOT, 'selector/build-vendored.mjs'));
  const { renderSelectorJs, renderBootHtml } = await import(
    path.join(ROOT, 'selector/generate.mjs'));
  const selectorJs = renderSelectorJs(
    fs.readFileSync(path.join(ROOT, 'selector/selector.js'), 'utf8'),
    buildCatalogue(loadDefs(ROOT)));
  const selectorCss = fs.readFileSync(
    path.join(ROOT, 'selector/selector.css'), 'utf8');
  const bundle = freshBundle();
  // fresh boot snippet spliced into the served index (in memory
  // only): plates' inline copy predates the batch (hub enter
  // null); regenerating it on the surface is surfaces-phase work
  const catalogue = buildCatalogue(loadDefs(ROOT));
  const bootSource = fs.readFileSync(
    path.join(ROOT, 'selector/boot.js'), 'utf8');
  const platesIndex = fs.readFileSync(
    path.join(PLATES, 'index.html'), 'utf8');
  const fontsMatch = platesIndex.match(/data-fonts="([^"]+)"/);
  const freshSnippet = renderBootHtml(bootSource, catalogue, {
    host: 'plates', defaultTheme: 'hub',
    fonts: fontsMatch ? fontsMatch[1].split(',') : undefined,
  });
  const splicedIndex = platesIndex.replace(
    /<!-- casu themes boot snippet[\s\S]*?<\/script>/,
    freshSnippet.trim());
  if (splicedIndex === platesIndex ||
      !splicedIndex.includes('"hub"') ||
      !splicedIndex.includes('700')) {
    throw new Error('boot snippet splice failed');
  }

  const server = await serve(PLATES, PORT, splicedIndex);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--user-data-dir=${PROFILE}`,
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1280,1100', 'about:blank',
  ], { stdio: 'ignore' });
  const results = { checks: [], slots: {}, reducedMotion: {},
    pixelDiff: {}, screenshots: [] };
  const check = (name, ok, detail) => {
    results.checks.push({ name, ok, detail });
    console.log((ok ? 'PASS' : 'FAIL') + ' ' + name +
      (detail ? ' — ' + detail : ''));
  };
  try {
    let targets;
    for (let i = 0; i < 50; i++) {
      await sleep(300);
      try {
        targets = await (await fetch(
          `http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
        break;
      } catch { /* not up yet */ }
    }
    if (!targets) throw new Error('chrome devtools did not come up');
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0;
    const pending = new Map();
    const handlers = {};
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg); pending.delete(msg.id);
      } else if (msg.method && handlers[msg.method]) {
        handlers[msg.method](msg.params);
      }
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', {
        expression, returnByValue: true, awaitPromise: true });
      if (r.result.exceptionDetails) {
        throw new Error('evaluate: ' + JSON.stringify(
          r.result.exceptionDetails).slice(0, 400));
      }
      return r.result.result.value;
    };
    const shot = async (file) => {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      const buf = Buffer.from(s.result.data, 'base64');
      if (file) fs.writeFileSync(path.join(OUT, file), buf);
      return buf;
    };
    handlers['Fetch.requestPaused'] = async (p) => {
      const url = p.request.url;
      let body, type = 'text/css';
      if (url.endsWith('/selector.js')) {
        body = selectorJs; type = 'text/javascript';
      } else if (url.endsWith('/selector.css')) {
        body = selectorCss;
      } else {
        body = bundle;
      }
      await send('Fetch.fulfillRequest', {
        requestId: p.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: type },
          { name: 'Access-Control-Allow-Origin', value: '*' }],
        body: Buffer.from(body).toString('base64'),
      });
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Fetch.enable', { patterns: [
      { urlPattern: '*themes.casuconsulto.click/selector.js*' },
      { urlPattern: '*themes.casuconsulto.click/selector.css*' },
      { urlPattern: '*themes-hub.css*' },
    ] });

    const setCookieTheme = async (theme) => {
      const state = { v: 1, theme, random: false,
        palettes: {}, font: null, fontLock: false };
      await send('Network.setCookie', {
        name: 'casu-theme',
        value: encodeURIComponent(JSON.stringify(state)),
        domain: '127.0.0.1', path: '/',
      });
    };

    // boot: saved hub enters glyph-settle (batch), saved milky still
    await setCookieTheme('hub');
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    let boot = null;
    for (let i = 0; i < 160; i++) {
      await sleep(50);
      boot = await ev(`(() => {
        const root = document.documentElement;
        if (!document.body) return null;
        const cs = getComputedStyle(document.body);
        return { theme: root.dataset.theme,
          entering: root.classList.contains('theme-enter'),
          name: cs.animationName, dur: cs.animationDuration };
      })()`);
      if (boot && boot.name === 'theme-anim-glyph-settle') break;
    }
    check('boot enter: saved hub enters glyph-settle 0.7s ' +
      '(fresh snippet spliced; plates inline copy stale)',
      !!boot && boot.theme === 'hub' && boot.entering &&
      boot.name === 'theme-anim-glyph-settle' && boot.dur === '0.7s',
      JSON.stringify(boot));
    await sleep(1200);
    await setCookieTheme('milky');
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    await sleep(900);
    const milkyBoot = await ev(`(() => ({
      theme: document.documentElement.dataset.theme,
      entering: document.documentElement.classList
        .contains('theme-enter'),
      name: getComputedStyle(document.body).animationName }))()`);
    check('boot still: saved milky (select-only) plays no enter',
      milkyBoot.theme === 'milky' && !milkyBoot.entering &&
      milkyBoot.name === 'none', JSON.stringify(milkyBoot));

    const setTheme = async (theme) => {
      for (let attempt = 0; attempt < 20; attempt++) {
        await ev(`(() => {
          const r = document.documentElement;
          r.dataset.theme = ${JSON.stringify(theme)};
          r.dataset.font = ${JSON.stringify(
            defs[theme].font.preferred)};
          delete r.dataset.palette;
          r.classList.remove('theme-enter');
          window.scrollTo(0, 0);
          return true; })()`);
        await sleep(90);
        const stuck = await ev(
          `document.documentElement.dataset.theme ===
           ${JSON.stringify(theme)}`);
        if (stuck) return;
      }
      throw new Error('setTheme did not stick: ' + theme);
    };
    await ev(`(() => {
      const b = document.createElement('button');
      b.id = 'animProbe';
      b.type = 'button';
      b.textContent = 'probe';
      b.style.cssText = 'position:fixed;top:8px;right:8px;' +
        'z-index:99999;width:120px;height:44px';
      document.body.appendChild(b);
      return true; })()`);
    const btnRect = async () => ev(`(() => {
      const r = document.getElementById('animProbe')
        .getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    const btnAnim = () => ev(`(() => {
      const cs = getComputedStyle(
        document.getElementById('animProbe'));
      return { name: cs.animationName, dur: cs.animationDuration,
        iteration: cs.animationIterationCount };
    })()`);
    const mouse = (type, x, y) => send('Input.dispatchMouseEvent',
      { type, x, y, button: 'left', clickCount: 1 });

    const probeTheme = async (theme) => {
      await setTheme(theme);
      const slots = {};
      slots.ambient = await ev(`(() => {
        const cs = getComputedStyle(document.body, '::before');
        return { name: cs.animationName, dur: cs.animationDuration,
          iteration: cs.animationIterationCount };
      })()`);
      slots['theme-enter'] = await ev(`(() => {
        const r = document.documentElement;
        r.classList.add('theme-enter');
        const cs = getComputedStyle(document.body);
        const out = { name: cs.animationName,
          dur: cs.animationDuration,
          iteration: cs.animationIterationCount };
        r.classList.remove('theme-enter');
        return out; })()`);
      const rect = await btnRect();
      await mouse('mouseMoved', rect.x, rect.y);
      await sleep(50);
      slots.hover = await btnAnim();
      await mouse('mousePressed', rect.x, rect.y);
      await sleep(50);
      slots.press = await btnAnim();
      await mouse('mouseReleased', rect.x, rect.y);
      await mouse('mouseMoved', 5, 5);
      await sleep(50);
      // keyboard modality + focus-visible is flaky after a
      // mouse press in headless; retry until it matches so a
      // focus=none reading means the slot, not the modality
      slots.focusVisible = false;
      for (let attempt = 0; attempt < 6 &&
           !slots.focusVisible; attempt++) {
        await ev(`document.getElementById('animProbe').blur();
          true`);
        await send('Input.dispatchKeyEvent',
          { type: 'keyDown', key: 'Tab', code: 'Tab',
            windowsVirtualKeyCode: 9 });
        await send('Input.dispatchKeyEvent',
          { type: 'keyUp', key: 'Tab', code: 'Tab',
            windowsVirtualKeyCode: 9 });
        await ev(`document.getElementById('animProbe')
          .focus({ focusVisible: true }); true`);
        await sleep(50);
        slots.focusVisible = await ev(
          `document.getElementById('animProbe')
            .matches(':focus-visible')`);
      }
      slots.focus = await btnAnim();
      await ev(`document.getElementById('animProbe').blur(); true`);
      for (const [slot, cls] of [['open', 'material-open'],
          ['close', 'material-close'],
          ['select', 'material-selected'],
          ['toggle', 'material-on']]) {
        slots[slot] = await ev(`(() => {
          const d = document.createElement('div');
          d.className = ${JSON.stringify(cls)};
          d.textContent = 'probe';
          document.body.appendChild(d);
          const cs = getComputedStyle(d);
          const out = { name: cs.animationName,
            dur: cs.animationDuration,
            iteration: cs.animationIterationCount };
          d.remove();
          return out; })()`);
      }
      return slots;
    };

    // computed per slot, all 24 themes, expected from definitions
    let slotPass = 0, slotFail = 0;
    for (const theme of ORDER) {
      const slots = await probeTheme(theme);
      results.slots[theme] = slots;
      const bad = [];
      for (const slot of SLOTS) {
        const exp = expectedSlot(defs[theme], slot);
        const got = slots[slot];
        const ok = got.name === exp.name &&
          (exp.name === 'none' ||
            (got.dur === exp.dur &&
             got.iteration === exp.iteration));
        if (ok) slotPass++; else {
          slotFail++;
          bad.push(slot + ': got ' + JSON.stringify(got) +
            ' want ' + JSON.stringify(exp));
        }
      }
      check('computed slots ' + theme + ' (9)',
        bad.length === 0 && slots.focusVisible,
        bad.join('; ') ||
          (slots.focusVisible ? '' : 'focus-visible unmatched'));
    }
    check('computed slot assertions total 216',
      slotPass === 216 && slotFail === 0,
      slotPass + ' pass, ' + slotFail + ' fail');

    // reduced motion: every slot, every theme, none
    await send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-reduced-motion', value: 'reduce' }] });
    let rmPass = 0, rmFail = 0;
    const rmBad = [];
    for (const theme of ORDER) {
      const slots = await probeTheme(theme);
      results.reducedMotion[theme] = slots;
      for (const slot of SLOTS) {
        if (slots[slot].name === 'none') rmPass++;
        else {
          rmFail++;
          rmBad.push(theme + '/' + slot + '=' + slots[slot].name);
        }
      }
    }
    check('reduced-motion: all 216 slot bindings none',
      rmFail === 0, rmPass + ' none, ' + rmFail + ' moving' +
        (rmBad.length ? ' — ' + rmBad.join(', ') : ''));
    await send('Emulation.setEmulatedMedia', { features: [] });

    // pixel-diff via screencast (captureScreenshot is stale in
    // headless; screencast frames are live — pilot finding)
    const frames = [];
    handlers['Page.screencastFrame'] = async (p) => {
      frames.push(Buffer.from(p.data, 'base64'));
      await send('Page.screencastFrameAck',
        { sessionId: p.sessionId });
    };
    const castFor = async (ms, act) => {
      for (let attempt = 0; attempt < 6; attempt++) {
        frames.length = 0;
        await send('Page.startScreencast',
          { format: 'png', everyNthFrame: 1 });
        if (act) await act();
        await sleep(ms);
        await send('Page.stopScreencast');
        if (frames.length > 1 &&
            frames.some((f) => !f.equals(frames[0]))) {
          return frames.slice();
        }
      }
      return frames.slice();
    };
    await ev(`document.getElementById('animProbe').style.display =
      'none'; true`);
    for (const theme of ['c64', 'sunvox', 'helm', 'famitracker',
                         'protracker']) {
      await setTheme(theme);
      await sleep(400);
      const bg0 = await ev(
        `getComputedStyle(document.body, '::before')
          .backgroundPosition`);
      const cast = await castFor(theme === 'protracker' ? 3000
        : 1800);
      const bg1 = await ev(
        `getComputedStyle(document.body, '::before')
          .backgroundPosition`);
      const diff = cast.length > 1 &&
        cast.some((f) => !f.equals(cast[0]));
      results.pixelDiff[theme] = { frames: cast.length, diff,
        bg0, bg1 };
      check('pixel-diff: ' + theme + ' ambient moves',
        diff && bg0 !== bg1,
        cast.length + ' frames, bg ' + bg0 + ' -> ' + bg1);
    }
    // playa: no ambient slot by design (dead token); tide-in
    // enter is the moving proof, labeled substitution
    await setTheme('playa');
    await sleep(400);
    const playaAmbient = await ev(
      `getComputedStyle(document.body, '::before').animationName`);
    const playaFrames = await castFor(2200, async () => {
      const trigger = () => ev(`(() => {
        const r = document.documentElement;
        r.classList.remove('theme-enter'); void r.offsetWidth;
        r.classList.add('theme-enter'); return true; })()`);
      await trigger();
      setTimeout(trigger, 1100);
    });
    const playaDiff = playaFrames.length > 1 &&
      playaFrames.some((f) => !f.equals(playaFrames.at(-1)));
    results.pixelDiff.playa = { frames: playaFrames.length,
      diff: playaDiff, ambient: playaAmbient,
      note: 'enter tide-in; no ambient slot by design' };
    check('pixel-diff: playa enter tide-in moves ' +
      '(ambient none by design)',
      playaDiff && playaAmbient === 'none',
      playaFrames.length + ' frames, ambient=' + playaAmbient);
    await ev(`document.documentElement.classList
      .remove('theme-enter');
      document.getElementById('animProbe').remove(); true`);

    // selector preview: milky still, hub glyph-settle
    await setTheme('synthwave');
    await ev(`window.__enterSeen = [];
      window.__enterLog = [];
      document.addEventListener('casu:theme-enter',
        (e) => window.__enterSeen.push(e.detail.theme));
      document.body.addEventListener('animationstart', (e) => {
        if (e.target === document.body) {
          window.__enterLog.push('animstart:' + e.animationName);
        }
      });
      new MutationObserver(() => {
        window.__enterLog.push('class:' +
          document.documentElement.className +
          ' theme:' + document.documentElement.dataset.theme +
          ' bodyAnim:' +
          getComputedStyle(document.body).animationName);
      }).observe(document.documentElement,
        { attributes: true, attributeFilter: ['class'] });
      true`);
    await ev(`document.getElementById('themeToggle').click(); true`);
    await sleep(800);
    await ev(`document.querySelector(
      '.casu-card[data-theme-id="milky"]').click(); true`);
    await sleep(200);
    const milkyPreview = await ev(`(() => ({
      theme: document.documentElement.dataset.theme,
      entering: document.documentElement.classList
        .contains('theme-enter'),
      seen: window.__enterSeen }))()`);
    check('selector preview milky: stillness, no enter/event',
      milkyPreview.theme === 'milky' && !milkyPreview.entering &&
      !milkyPreview.seen.includes('milky'),
      JSON.stringify(milkyPreview));
    await ev(`window.__enterLog = []; true`);
    await ev(`document.querySelector(
      '.casu-card[data-theme-id="hub"]').click(); true`);
    await sleep(1000);
    const hubPreview = await ev(`(() => ({
      theme: document.documentElement.dataset.theme,
      seen: window.__enterSeen,
      log: window.__enterLog }))()`);
    check('selector preview hub: glyph-settle enter + event',
      hubPreview.theme === 'hub' &&
      hubPreview.seen.includes('hub') &&
      hubPreview.log.some((l) => l.includes('theme-enter') &&
        l.includes('bodyAnim:theme-anim-glyph-settle')),
      JSON.stringify(hubPreview));
    await sleep(900);
    await ev(`document.querySelector('.casu-cancel') &&
      document.querySelector('.casu-cancel').click(); true`);
    await sleep(400);

    // screenshots: plates x 19 batch themes, desktop, static
    for (const theme of BATCH) {
      await setTheme(theme);
      await sleep(650);
      const file = 'plates-' + theme + '.png';
      await shot(file);
      results.screenshots.push(file);
      console.log('wrote ' + file);
    }
    ws.close();
  } finally {
    chrome.kill();
    server.close();
    try {
      fs.rmSync(PROFILE, { recursive: true, force: true,
        maxRetries: 5, retryDelay: 300 });
    } catch { /* profile cleanup best-effort */ }
  }
  fs.writeFileSync(path.join(OUT, 'verify-batch-results.json'),
    JSON.stringify(results, null, 2) + '\n');
  const failed = results.checks.filter((c) => !c.ok);
  console.log('animation batch verify: ' +
    (results.checks.length - failed.length) + ' pass, ' +
    failed.length + ' fail');
  if (failed.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
