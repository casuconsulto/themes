// screenshot-living.cjs — living-background pass proof shots.
// serves plates locally, boots with casu-theme cookie hub, shots
// desktop + mobile; reduced-motion emulation checks the still
// field. hub shots come from the hub worker (same output dir).
// usage: node tools/screenshot-living.cjs
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const HOME = os.homedir();
const OUT = path.join(__dirname, '..', 'living-screenshots');
const CHROME = process.env.CHROME_BIN ||
  path.join(HOME, 'tmp-browsers/chrome-linux64/chrome');
const PROFILE = fs.mkdtempSync(path.join(HOME, 'workspace/.living-chrome-'));
const ROOT = path.join(HOME, 'workspace/vercel-apps/art-plates');
const PORT = 8153;
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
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
    `--user-data-dir=${PROFILE}`, '--remote-debugging-port=9227',
    '--window-size=1100,850', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let targets;
    for (let i = 0; i < 200; i++) {
      await sleep(300);
      try { targets = await (await fetch('http://127.0.0.1:9227/json/list')).json(); break; }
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
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate',
        { expression, returnByValue: true });
      return r.result && r.result.result && r.result.result.value;
    };
    const shot = async (file) => {
      const s = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(s.result.data, 'base64'));
      console.log('wrote', file);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    const cookie = encodeURIComponent(JSON.stringify(
      { v: 1, theme: 'hub', random: false, palettes: {}, font: null, fontLock: false }));
    await send('Network.setCookie', {
      name: 'casu-theme', value: cookie,
      url: `http://127.0.0.1:${PORT}/` });
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    await sleep(3500);
    console.log('state', await evalJs(
      'JSON.stringify(window.CasuLiving && CasuLiving.state())'));
    await shot(path.join(OUT, 'plates-hub-desktop.png'));
    await send('Emulation.setDeviceMetricsOverride',
      { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(900);
    await shot(path.join(OUT, 'plates-hub-mobile.png'));
    // reduced motion: field drawn once, still, toggle still on
    await send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.reload', {});
    await sleep(2500);
    console.log('reduced state', await evalJs(
      'JSON.stringify(window.CasuLiving && CasuLiving.state())'));
    console.log('canvas display', await evalJs(
      'getComputedStyle(document.getElementById("glyphField")).display'));
    const a = await evalJs(`(()=>{const c=document.getElementById('glyphField');
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let s=0;for(let i=3;i<d.length;i+=997)s+=d[i];return s;})()`);
    await sleep(1600);
    const b = await evalJs(`(()=>{const c=document.getElementById('glyphField');
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let s=0;for(let i=3;i<d.length;i+=997)s+=d[i];return s;})()`);
    console.log('reduced alpha sample', a, b, a === b ? 'STILL' : 'MOVING');
    ws.close();
  } finally {
    chrome.kill();
    server.close();
    try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
