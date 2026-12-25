// Landing preview 0.9 smoke test. Zero dependencies: Node >= 22 (built-in WebSocket, fetch) + an installed Google Chrome.
// Usage: node tests/smoke.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// In the unified project the page is served by the site server: run.mjs starts one and passes its address.
const pageUrl = process.env.TC_URL || pathToFileURL(path.join(here, '..', '..', 'web', 'index.html')).href;
const outDir = process.argv[2] || path.join(tmpdir(), 'tc-landing-v9-shots');
mkdirSync(outDir, { recursive: true });
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(path.join(tmpdir(), 'tc-chrome-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--disk-cache-size=1', 'about:blank'], { stdio: 'ignore' });
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) { /* not up yet */ }
    await sleep(150);
  }
  throw new Error('Chrome did not start');
}

async function main() {
  const ws = new WebSocket(await connect());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 }); writeFileSync(path.join(outDir, name + '.jpg'), Buffer.from(r.data, 'base64')); };
  const scrollTo = async (y, wait = 1100) => { await js(`window.scrollTo({top:${y},behavior:'instant'})`); await sleep(wait); };
  const scrollToSel = async (sel, off = 0) => { await js(`window.scrollTo({top: document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top + scrollY - 90 + ${off}, behavior:'instant'})`); await sleep(1200); };

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable');

  async function load(width, height, { mobile = false, reduce = false, dpr = 1 } = {}) {
    events.length = 0;
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
    await send('Page.navigate', { url: pageUrl });
    for (let i = 0; i < 80 && !events.some(e => e.method === 'Page.loadEventFired'); i++) await sleep(100);
    await sleep(550);
  }
  const errorsSeen = () => events.filter(e =>
    e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') ||
    e.method === 'Network.loadingFailed').map(e => JSON.stringify(e.params).slice(0, 240));

const press=async (key,windowsVirtualKeyCode)=>{
 for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode,text:type==='keyDown'&&key==='Enter'?String.fromCharCode(13):''})
 await sleep(120)
}
for(const [width,height] of [[1280,800],[320,568],[844,390],[768,1024]]){
 await load(width,height,{mobile:width<900,reduce:true})
 await scrollTo(0,120)
 for(let i=0;i<5;i++){
 await scrollTo(i*height,160)
 await shot(width+'-'+i)
 const blocked=await js(`[...document.querySelectorAll('header button,footer button,#stage>.tourBtn,.source,.scene:not([inert]) button,.scene:not([inert]) a')].filter(x=>x.clientWidth).filter(x=>{const r=x.getBoundingClientRect();return !x.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}).map(x=>x.textContent||x.getAttribute('aria-label'))`)
 check(width+' view '+i+' controls reachable',!blocked.length,blocked.join(','))
 }
 await scrollTo(0,140)
 await press('PageDown',34);await sleep(480)
 check('native page scroll',await js('scrollY > 0'))
 await press('Home',36);await sleep(440)
 await js("document.querySelector('.menu').focus()")
 await press('Enter',13)
 check('open by Enter',await js("dialog.open && document.activeElement.hasAttribute('data-close')"))
 await press('Tab',9)
 check('tab to first item',await js("document.activeElement.dataset.entry==='shops'"))
 await press('Enter',13);await sleep(150)
 check('focus search',await js("document.activeElement.tagName==='INPUT'"))
 await press('Escape',27)
 check('restore focus',await js("!dialog.open && document.activeElement.classList.contains('menu')"))
 if(width===1280&&await js('!dialog.open')){
 await press('Enter',13)
 await js("document.querySelector('#panel .tourBtn')?.focus()")
 await press('Enter',13);await sleep(1100)
 check('tour from menu',await js("!dialog.open && document.querySelector('#tour').open && !!document.querySelector('canvas').dataset.position"))
 await press('Escape',27)
 check('exit tour',await js("!document.querySelector('#tour').open"))
 }
 if(width===320||width===844){
  await send('Emulation.setTouchEmulationEnabled',{enabled:true})
  await js("openPanel('gallery');sizeViewer(true)")
  await sleep(300)
  for (let i=0;i<7;i++){
   const point={x:width*(.7-i*.06),y:height*.51}
   await send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===6?'touchEnd':'touchMove',touchPoints:i===6?[]:[point]})
   await sleep(32)
  }
  check('touch swipe '+width,await js('slide===1'))
  await press('Escape',27)
  check('return to gallery',await js('dialog.open&&!expanded'))
  await press('Escape',27)
  check('dismiss gallery',await js('!dialog.open'))
  await send('Emulation.setTouchEmulationEnabled',{enabled:false})
 }
 check('no exceptions',!errorsSeen().length,errorsSeen().join())
}
  ws.close();
}

let failed = false;
try { await main(); } catch (e) { failed = true; console.error('HARNESS ERROR:', e.message); }
chrome.kill();
await sleep(400);
try { rmSync(profile, { recursive: true, force: true }); } catch (_) { /* ignore */ }

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok || !r.detail ? '' : '  -> ' + r.detail}`);
const bad = results.filter(r => !r.ok).length;
console.log(`\n${results.length - bad} passed, ${bad} failed. Screenshots: ${outDir}`);
process.exit(failed || bad ? 1 : 0);
