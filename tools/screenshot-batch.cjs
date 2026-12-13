// screenshot-batch.cjs — material-layer batch visual matrix.
// serves plates locally (prod is live with catalogue 24; local source
// carries the same boot map), drives headless chrome over cdp, sets
// data-theme/data-font per theme like screenshot-pilot.cjs, and
// screenshots all 24 themes desktop + the 8 trackist themes mobile
// (390 wide). output: batch-screenshots/plates-<theme>.png and
// plates-mobile-<theme>.png. usage: node tools/screenshot-batch.cjs
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const HOME = os.homedir();
const OUT = path.join(__dirname, '..', 'batch-screenshots');
const CHROME = process.env.CHROME_BIN ||
  path.join(HOME, 'tmp-browsers/chrome-linux64/chrome');
const PROFILE = fs.mkdtempSync(path.join(HOME, 'workspace/.batch-chrome-'));
const ROOT = path.join(HOME, 'workspace/vercel-apps/art-plates');
const PORT = 8151;

const THEMES = fs.readdirSync(path.join(__dirname, '..', 'themes'))
  .filter((f) => f.endsWith('.json')).sort()
  .map((f) => {
    const t = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'themes', f), 'utf8'));
    return [t.id, t.font.preferred, t.origin];
  });
const MOBILE = THEMES.filter(([, , origin]) => origin === 'trackist')
  .map(([id]) => id)
  .filter((id) => !['lsdj', 'nanoloop'].includes(id)); // 8 new trackist themes

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve(root, port) {
  const server = http.createServer((req, res) => {
    let url = decodeURIComponent(req.url.split('?')[0]);
    if (url.endsWith('/')) url += 'index.html';
    const p = path.join(root, url);
    if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(p, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r(server)));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve(ROOT, PORT);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-extensions',
    `--user-data-dir=${PROFILE}`, '--remote-debugging-port=9225',
    '--window-size=1100,850', '--autoplay-policy=no-user-gesture-required',
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    let targets;
    for (let i = 0; i < 200; i++) {
      await sleep(300);
      try { targets = await (await fetch('http://127.0.0.1:9225/json/list')).json(); break; }
      catch { /* not up yet */ }
    }
    if (!targets) throw new Error('chrome devtools did not come up');
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const setTheme = async (theme, font) => {
      await send('Runtime.evaluate', { expression:
        `document.documentElement.dataset.theme=${JSON.stringify(theme)};` +
        `document.documentElement.dataset.font=${JSON.stringify(font)};` +
        `delete document.documentElement.dataset.palette;` +
        `window.scrollTo(0,0); true` });
      await sleep(700);
    };
    const shot = async (file) => {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(s.result.data, 'base64'));
      console.log('wrote', file);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    await sleep(4000);
    for (const [theme, font] of THEMES) {
      await setTheme(theme, font);
      await shot(path.join(OUT, `plates-${theme}.png`));
    }
    await send('Emulation.setDeviceMetricsOverride',
      { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(500);
    for (const [theme, font] of THEMES.filter(([t]) => MOBILE.includes(t))) {
      await setTheme(theme, font);
      await shot(path.join(OUT, `plates-mobile-${theme}.png`));
    }
    ws.close();
  } finally {
    chrome.kill();
    server.close();
    try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
