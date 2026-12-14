// verify-animation.cjs — animation slots pilot phase 2 proof.
// serves art-plates locally, fulfills the hosted selector.js/css
// with the locally generated build (prod endpoint not yet
// deployed when this runs), drives headless chrome over cdp:
// boot enter from cookie, computed animation-name/duration per
// slot for the pilot five + stillness themes, reduced-motion,
// selector preview/apply/cancel enter flow, panel open hook,
// fixed-panel rect during enter (containing-block caveat),
// pixel-diff over time (synthwave ambient + one enter), and
// desktop screenshots of the pilot five + selector mid-enter.
// static screenshots cannot prove motion; computed styles +
// pixel diffs are the proof, screenshots are the eyeball.
// usage: node tools/verify-animation.cjs
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const HOME = os.homedir();
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'animation-screenshots');
const PLATES = path.join(HOME, 'workspace/vercel-apps/art-plates');
const CHROME = process.env.CHROME_BIN ||
  path.join(HOME, 'tmp-browsers/chrome-linux64/chrome');
const PROFILE = fs.mkdtempSync(path.join(HOME, 'workspace/.anim-chrome-'));
const PORT = 8151;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.css': 'text/css',
  '.js': 'text/javascript', '.json': 'application/json',
  '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const FONTS = { synthwave: 'fantasquesansm', vhs: 'hack',
  phosphor: 'gohu', paper: 'daddytimemono', gameboy: 'proggyclean',
  hub: 'gohu', milky: 'mononoki' };

function serve(root, port) {
  const server = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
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
  const { buildCatalogue } = await import(
    path.join(ROOT, 'selector/catalogue.mjs'));
  const { loadDefinitions } = await import(
    path.join(ROOT, 'selector/build-vendored.mjs'));
  const { renderSelectorJs } = await import(
    path.join(ROOT, 'selector/generate.mjs'));
  const selectorJs = renderSelectorJs(
    fs.readFileSync(path.join(ROOT, 'selector/selector.js'), 'utf8'),
    buildCatalogue(loadDefinitions(ROOT)));
  const selectorCss = fs.readFileSync(
    path.join(ROOT, 'selector/selector.css'), 'utf8');

  const server = await serve(PLATES, PORT);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--user-data-dir=${PROFILE}`, '--remote-debugging-port=9225',
    '--window-size=1280,1100', 'about:blank',
  ], { stdio: 'ignore' });
  const results = { checks: [], slots: {} };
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
          'http://127.0.0.1:9225/json/list')).json();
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
      const isJs = p.request.url.endsWith('/selector.js');
      const body = isJs ? selectorJs : selectorCss;
      await send('Fetch.fulfillRequest', {
        requestId: p.requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type',
          value: isJs ? 'text/javascript' : 'text/css' },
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
    ] });
    // saved synthwave pick, so boot must enter on load
    const cookieState = { v: 1, theme: 'synthwave', random: false,
      palettes: {}, font: null, fontLock: false };
    await send('Network.setCookie', {
      name: 'casu-theme',
      value: encodeURIComponent(JSON.stringify(cookieState)),
      domain: '127.0.0.1', path: '/',
    });
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    // poll for boot enter before it ends (900ms)
    // class lands pre-paint, animation starts when theme css
    // arrives; poll for the running animation, not just class.
    let boot = null;
    for (let i = 0; i < 160; i++) {
      await sleep(50);
      boot = await ev(`(() => {
        const root = document.documentElement;
        if (!document.body) return null;
        const cs = getComputedStyle(document.body);
        return { theme: root.dataset.theme,
          entering: root.classList.contains('theme-enter'),
          name: cs.animationName, dur: cs.animationDuration,
          bootMark: root.dataset.enterBoot || null };
      })()`);
      if (boot && boot.name === 'theme-anim-grid-rush') break;
    }
    check('boot enter: saved synthwave enters on load',
      !!boot && boot.theme === 'synthwave' && boot.entering &&
      boot.name === 'theme-anim-grid-rush' && boot.dur === '0.9s',
      JSON.stringify(boot));
    let afterBoot = true;
    for (let i = 0; i < 60 && afterBoot; i++) {
      await sleep(100);
      afterBoot = await ev(
        `document.documentElement.classList.contains('theme-enter')`);
    }
    check('boot enter: class removed after end', afterBoot === false);

    const setTheme = async (theme) => {
      await ev(`(() => {
        const r = document.documentElement;
        r.dataset.theme = ${JSON.stringify(theme)};
        r.dataset.font = ${JSON.stringify(FONTS[theme])};
        delete r.dataset.palette;
        r.classList.remove('theme-enter');
        window.scrollTo(0, 0);
        return true; })()`);
      await sleep(120);
    };
    // synthetic probe button: pressing the real themeToggle
    // clicks it open and poisons every later probe.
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
      return { name: cs.animationName, dur: cs.animationDuration };
    })()`);
    const mouse = (type, x, y) => send('Input.dispatchMouseEvent',
      { type, x, y, button: 'left', clickCount: 1 });

    for (const theme of ['synthwave', 'vhs', 'phosphor', 'paper',
                         'gameboy', 'hub', 'milky']) {
      await setTheme(theme);
      const slots = {};
      slots.ambient = await ev(`(() => {
        const cs = getComputedStyle(document.body, '::before');
        return { name: cs.animationName, dur: cs.animationDuration };
      })()`);
      slots.enter = await ev(`(() => {
        const r = document.documentElement;
        r.classList.add('theme-enter');
        const cs = getComputedStyle(document.body);
        const out = { name: cs.animationName,
          dur: cs.animationDuration };
        r.classList.remove('theme-enter');
        return out; })()`);
      const rect = await btnRect();
      await mouse('mouseMoved', rect.x, rect.y);
      await sleep(60);
      slots.hover = await btnAnim();
      await mouse('mousePressed', rect.x, rect.y);
      await sleep(60);
      slots.press = await btnAnim();
      await mouse('mouseReleased', rect.x, rect.y);
      await mouse('mouseMoved', 5, 5);
      await sleep(60);
      // keyboard modality first: programmatic focus only matches
      // :focus-visible after keyboard interaction in chrome.
      await send('Input.dispatchKeyEvent',
        { type: 'keyDown', key: 'Tab', code: 'Tab',
          windowsVirtualKeyCode: 9 });
      await send('Input.dispatchKeyEvent',
        { type: 'keyUp', key: 'Tab', code: 'Tab',
          windowsVirtualKeyCode: 9 });
      await ev(`document.getElementById('animProbe')
        .focus({ focusVisible: true }); true`);
      await sleep(60);
      slots.focus = await btnAnim();
      slots.focusVisible = await ev(
        `document.getElementById('animProbe')
          .matches(':focus-visible')`);
      await ev(`document.getElementById('animProbe').blur();
        document.getElementById('animProbe').style.display = '';
        true`);
      slots.open = await ev(`(() => {
        const d = document.createElement('div');
        d.className = 'material-open';
        document.body.appendChild(d);
        const cs = getComputedStyle(d);
        const out = { name: cs.animationName,
          dur: cs.animationDuration };
        d.remove();
        return out; })()`);
      results.slots[theme] = slots;
      console.log(theme, JSON.stringify(slots));
    }
    const S = results.slots;
    const eq = (a, name, dur) => a.name === name && a.dur === dur;
    check('synthwave ambient grid-scroll 12s',
      eq(S.synthwave.ambient, 'theme-anim-grid-scroll', '12s'));
    check('synthwave hover glow-bloom 0.32s',
      eq(S.synthwave.hover, 'theme-anim-glow-bloom', '0.32s'));
    check('vhs ambient tracking-roll 7s',
      eq(S.vhs.ambient, 'theme-anim-tracking-roll', '7s'));
    check('vhs enter tracking-settle 0.7s',
      eq(S.vhs.enter, 'theme-anim-tracking-settle', '0.7s'));
    check('vhs hover chroma-jitter 0.24s',
      eq(S.vhs.hover, 'theme-anim-chroma-jitter', '0.24s'));
    check('phosphor ambient flicker 4s',
      eq(S.phosphor.ambient, 'theme-anim-flicker', '4s'));
    check('phosphor enter crt-warmup 1.1s',
      eq(S.phosphor.enter, 'theme-anim-crt-warmup', '1.1s'));
    check('phosphor focus scan-crawl 0.6s (focus-visible matched)',
      S.phosphor.focusVisible &&
      eq(S.phosphor.focus, 'theme-anim-scan-crawl', '0.6s'),
      JSON.stringify(S.phosphor.focus));
    check('paper enter ink-bleed 0.9s',
      eq(S.paper.enter, 'theme-anim-ink-bleed', '0.9s'));
    check('paper open page-unfold 0.52s',
      eq(S.paper.open, 'theme-anim-page-unfold', '0.52s'));
    check('paper hover = none (stillness identity)',
      S.paper.hover.name === 'none', JSON.stringify(S.paper.hover));
    check('paper ambient = none', S.paper.ambient.name === 'none');
    check('gameboy enter sprite-hop 0.48s',
      eq(S.gameboy.enter, 'theme-anim-sprite-hop', '0.48s'));
    check('gameboy hover sprite-hop 0.24s',
      eq(S.gameboy.hover, 'theme-anim-sprite-hop', '0.24s'));
    check('gameboy press shadow-collapse 0.12s',
      eq(S.gameboy.press, 'theme-anim-shadow-collapse', '0.12s'),
      JSON.stringify(S.gameboy.press));
    for (const t of ['hub', 'milky']) {
      check(t + ' still: ambient/enter/hover none',
        S[t].ambient.name === 'none' && S[t].enter.name === 'none' &&
        S[t].hover.name === 'none', JSON.stringify(S[t]));
    }

    // pixel diff via screencast frames: captureScreenshot
    // returns a stale frame in headless (byte-identical while
    // animations advance, dec 13 2026), screencast does not.
    const frames = [];
    handlers['Page.screencastFrame'] = async (p) => {
      frames.push(Buffer.from(p.data, 'base64'));
      await send('Page.screencastFrameAck',
        { sessionId: p.sessionId });
    };
    const castFor = async (ms, act) => {
      for (let attempt = 0; attempt < 3; attempt++) {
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
    await setTheme('synthwave');
    await sleep(400);
    const bg0 = await ev(
      `getComputedStyle(document.body, '::before')
        .backgroundPosition`);
    const ambientFrames = await castFor(1600);
    const bg1 = await ev(
      `getComputedStyle(document.body, '::before')
        .backgroundPosition`);
    check('pixel-diff: synthwave ambient moves over 1.6s',
      ambientFrames.length > 1 &&
      ambientFrames.some((f) => !f.equals(ambientFrames[0])),
      ambientFrames.length + ' frames, bg ' + bg0 + ' -> ' + bg1);
    const enterFrames = await castFor(1800, async () => {
      const trigger = () => ev(`(() => {
        const r = document.documentElement;
        r.classList.remove('theme-enter'); void r.offsetWidth;
        r.classList.add('theme-enter'); return true; })()`);
      await trigger();
      setTimeout(trigger, 800); // second enter mid-cast
    });
    // animated-value sampling: body transform during enter.
    // headless throttles the animation clock without frame
    // production, so sample while a screencast runs.
    const transforms = [];
    frames.length = 0;
    await send('Page.startScreencast',
      { format: 'png', everyNthFrame: 1 });
    await ev(`(() => { const r = document.documentElement;
      r.classList.remove('theme-enter'); void r.offsetWidth;
      r.classList.add('theme-enter'); return true; })()`);
    for (let i = 0; i < 8; i++) {
      await sleep(120);
      transforms.push(await ev(
        `getComputedStyle(document.body).transform`));
    }
    await send('Page.stopScreencast');
    check('enter animated values: body transform changes over time',
      new Set(transforms).size > 1, transforms.join(' | '));
    await ev(`document.documentElement.classList
      .remove('theme-enter'); true`);
    check('pixel-diff: synthwave enter frames differ mid vs settled',
      enterFrames.length > 1 &&
      enterFrames.some((f) => !f.equals(enterFrames.at(-1))),
      enterFrames.length + ' frames');

    // reduced motion kills everything
    await send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await setTheme('synthwave');
    const rm = await ev(`(() => {
      const r = document.documentElement;
      r.classList.add('theme-enter');
      const out = {
        ambient: getComputedStyle(document.body, '::before')
          .animationName,
        enter: getComputedStyle(document.body).animationName,
      };
      r.classList.remove('theme-enter');
      return out; })()`);
    const rect = await btnRect();
    await mouse('mouseMoved', rect.x, rect.y);
    await sleep(60);
    rm.hover = (await btnAnim()).name;
    check('reduced-motion: ambient/enter/hover all none',
      rm.ambient === 'none' && rm.enter === 'none' &&
      rm.hover === 'none', JSON.stringify(rm));
    await send('Emulation.setEmulatedMedia', { features: [] });

    await ev(`document.getElementById('animProbe').remove(); true`);
    // selector flow with the local build: preview/apply/cancel
    await setTheme('synthwave');
    await ev(`window.__enterSeen = [];
      document.addEventListener('casu:theme-enter',
        (e) => window.__enterSeen.push(e.detail.theme)); true`);
    await ev(`document.getElementById('themeToggle').click(); true`);
    await sleep(800);
    const panelOpen = await ev(`(() => {
      const p = document.querySelector('.casu-theme-panel');
      return { hidden: p.hidden,
        cards: p.querySelectorAll('.casu-card[data-theme-id]').length };
    })()`);
    check('selector panel opens with 24 cards',
      panelOpen.hidden === false && panelOpen.cards >= 24,
      JSON.stringify(panelOpen));
    // preview paper: enter plays, panel open hook already done;
    // screenshot mid-enter
    await ev(`document.querySelector(
      '.casu-card[data-theme-id="paper"]').click(); true`);
    await sleep(180);
    const preview = await ev(`(() => ({
      theme: document.documentElement.dataset.theme,
      entering: document.documentElement.classList
        .contains('theme-enter'),
      bodyAnim: getComputedStyle(document.body).animationName,
      seen: window.__enterSeen }))()`);
    await shot('selector-preview-paper-mid-enter.png');
    check('selector preview paper: ink-bleed enter + event',
      preview.theme === 'paper' && preview.entering &&
      preview.bodyAnim === 'theme-anim-ink-bleed' &&
      preview.seen.includes('paper'), JSON.stringify(preview));
    await sleep(1000);
    // cancel: revert to committed synthwave, replay its enter
    await ev(`document.querySelector('.casu-cancel').click(); true`);
    await sleep(150);
    const cancelled = await ev(`(() => ({
      theme: document.documentElement.dataset.theme,
      entering: document.documentElement.classList
        .contains('theme-enter'),
      bodyAnim: getComputedStyle(document.body).animationName,
      seen: window.__enterSeen,
      panelHidden: document.querySelector('.casu-theme-panel')
        .hidden }))()`);
    check('selector cancel: revert synthwave + grid-rush replay',
      cancelled.theme === 'synthwave' && cancelled.entering &&
      cancelled.bodyAnim === 'theme-anim-grid-rush' &&
      cancelled.seen.at(-1) === 'synthwave',
      JSON.stringify(cancelled));
    await sleep(1100);
    // paper open hook on the real panel
    await ev(`document.getElementById('themeToggle').click(); true`);
    await sleep(700);
    await ev(`document.querySelector(
      '.casu-card[data-theme-id="paper"]').click(); true`);
    await sleep(1100);
    await ev(`document.querySelector('.casu-apply').click(); true`);
    await sleep(1200);
    await ev(`document.getElementById('themeToggle').click(); true`);
    await sleep(120);
    const paperPanel = await ev(`(() => {
      const p = document.querySelector('.casu-theme-panel');
      const cs = getComputedStyle(p);
      return { hidden: p.hidden, name: cs.animationName,
        dur: cs.animationDuration,
        hook: p.classList.contains('material-open') };
    })()`);
    check('paper panel open: page-unfold via material-open hook',
      paperPanel.hook &&
      paperPanel.name === 'theme-anim-page-unfold' &&
      paperPanel.dur === '0.52s', JSON.stringify(paperPanel));
    await sleep(700);
    // containing-block eyeball: fixed panel rect, scrolled page,
    // during vs after enter
    await ev(`window.scrollTo(0, 600); true`);
    await sleep(100);
    const rectBefore = await ev(`(() => { const r = document
      .querySelector('.casu-theme-panel').getBoundingClientRect();
      return { top: r.top, left: r.left }; })()`);
    await ev(`document.querySelector(
      '.casu-card[data-theme-id="synthwave"]').click(); true`);
    await sleep(200);
    const rectDuring = await ev(`(() => { const r = document
      .querySelector('.casu-theme-panel').getBoundingClientRect();
      return { top: r.top, left: r.left }; })()`);
    await sleep(1100);
    const rectAfter = await ev(`(() => { const r = document
      .querySelector('.casu-theme-panel').getBoundingClientRect();
      return { top: r.top, left: r.left }; })()`);
    results.containingBlock = { rectBefore, rectDuring, rectAfter,
      scrollY: 600 };
    console.log('containing-block panel rect before/during/after:',
      JSON.stringify(results.containingBlock));
    check('containing-block: panel (outside body) stable during enter',
      Math.abs(rectDuring.top - rectBefore.top) < 40 &&
      Math.abs(rectAfter.top - rectBefore.top) < 2 &&
      Math.abs(rectAfter.left - rectBefore.left) < 2,
      'during-top ' + rectDuring.top + ' before ' + rectBefore.top);

    // screenshots: pilot five desktop (static; motion proof above)
    await ev(`document.querySelector('.casu-cancel') &&
      document.querySelector('.casu-cancel').click(); true`);
    await sleep(300);
    for (const theme of ['synthwave', 'vhs', 'phosphor', 'paper',
                         'gameboy']) {
      await setTheme(theme);
      await sleep(600);
      await shot('plates-' + theme + '.png');
      console.log('wrote plates-' + theme + '.png');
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
  fs.writeFileSync(path.join(OUT, 'verify-results.json'),
    JSON.stringify(results, null, 2) + '\n');
  const failed = results.checks.filter((c) => !c.ok);
  console.log('animation verify: ' +
    (results.checks.length - failed.length) + ' pass, ' +
    failed.length + ' fail');
  if (failed.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
