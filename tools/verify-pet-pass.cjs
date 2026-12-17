// verify dec 17 pet pass on local hub: locked first load, pooled
// pokes unlock + persist, reload visible, rec-pet mounted, gaze.
const fs=require('fs'),http=require('http'),os=require('os'),path=require('path');
const {spawn}=require('child_process');
const ROOT=path.join(os.homedir(),'workspace/vercel-apps/projects-hub');
const CHROME=process.env.CHROME_BIN||path.join(os.homedir(),'tmp-browsers/chrome-linux64/chrome');
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
  let u=decodeURIComponent(req.url.split('?')[0]); if(u.endsWith('/'))u+='index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){res.writeHead(404);return res.end('nf');}
    res.setHeader('content-type',MIME[path.extname(u)]||'application/octet-stream');res.end(d);});
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await new Promise(r=>server.listen(0,r));const port=server.address().port;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'hub-verify-'));
const chrome=spawn(CHROME,['--headless=new','--no-sandbox','--disable-gpu','--window-size=900,700',
 `--user-data-dir=${profile}`,'--remote-debugging-port=9335','about:blank'],{stdio:'ignore'});
let wsUrl;for(let i=0;i<60;i++){try{const l=await(await fetch('http://127.0.0.1:9335/json/list')).json();const p=l.find(t=>t.type==='page');if(p){wsUrl=p.webSocketDebuggerUrl;break;}}catch(e){}await sleep(200);}
const ws=new WebSocket(wsUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);}};
const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const ev=async expr=>{const r=await Promise.race([send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true}),sleep(8000).then(()=>null)]);
  if(!r)return 'TIMEOUT';
  if(r.result.exceptionDetails)return 'EXC:'+JSON.stringify(r.result.exceptionDetails).slice(0,300);
  return r.result.result.value;};
await send('Page.enable');await send('Runtime.enable');
await send('Page.navigate',{url:`http://127.0.0.1:${port}/`});
await sleep(3000);
console.log('first load btn hidden:',await ev(`document.getElementById('themeToggle').hidden`));
console.log('rec-pet:',await ev(`(()=>{const c=document.getElementById('rec-pet');return c?c.dataset.petTheme+'/'+c.dataset.petGaze:'missing'})()`));
console.log('hero gaze:',await ev(`document.getElementById('hero-pet').dataset.petGaze`));
await ev(`document.dispatchEvent(new MouseEvent('mousemove',{clientX:850,clientY:80}))`);
await sleep(6000);
console.log('after cursor hero gaze:',await ev(`document.getElementById('hero-pet').dataset.petGaze`));
await ev(`(()=>{const r=document.getElementById('rec-pet'),h=document.getElementById('hero-pet');
 for(let i=0;i<3;i++)r.click(); for(let i=0;i<4;i++)h.click(); return 1})()`);
await sleep(800);
console.log('after 7 btn hidden:',await ev(`document.getElementById('themeToggle').hidden`),
 'stored:',await ev(`localStorage.getItem('casu-theme-unlocked')`),
 'panel:',await ev(`(()=>{const p=document.querySelector('.casu-theme-panel');return p?!p.hidden:'none'})()`));
await send('Page.reload');await sleep(3000);
console.log('reload btn hidden (want false):',await ev(`document.getElementById('themeToggle').hidden`));
console.log('rec-pet reload:',await ev(`document.getElementById('rec-pet').dataset.petTheme`));
const out=path.join(os.homedir(),'workspace/themes/hub-pet-screenshots');
fs.mkdirSync(out,{recursive:true});
await ev('window.scrollTo(0,0)');await sleep(800);const shot=async n=>{const r=await Promise.race([send('Page.captureScreenshot',{format:'png'}),sleep(10000).then(()=>null)]);
 if(r&&r.result.data)fs.writeFileSync(path.join(out,n),Buffer.from(r.result.data,'base64'));};
await shot('hub-desktop-recpet.png');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await sleep(1200);await shot('hub-mobile-recpet.png');
console.log('done');
ws.close();chrome.kill();server.close();process.exit(0);})();
