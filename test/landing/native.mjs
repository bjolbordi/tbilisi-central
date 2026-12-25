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

for(const [w,h] of [[1280,800]]){
 await send('Page.navigate',{url:pageUrl});await sleep(900)
await js("window.fsLog=[];document.addEventListener('fullscreenchange',()=>fsLog.push('change '+!!document.fullscreenElement));document.addEventListener('fullscreenerror',()=>fsLog.push('error'));const fs=document.documentElement.requestFullscreen.bind(document.documentElement);document.documentElement.requestFullscreen=()=>fs().catch(e=>fsLog.push(e.message))")
 const bounds=await js(`new Promise(done=>{
  $('.menu').click()
  let frames=0,fail=[],start=performance.now()
  function sample(t){
   frames++
   for(let el of all('#sheet,[data-entry]>span,#panel .tourBtn,.panelFoot,[data-close]')){
    const r=el.getBoundingClientRect()
    if(r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1&&!el.classList.contains('tourBtn'))fail.push(el.className||el.id||el.parentNode.className)
   }
   if(t-start<820)requestAnimationFrame(sample);else done([frames,...new Set(fail)])
  }
  requestAnimationFrame(sample)
 })`)
 check('menu frames '+w+' '+bounds[0],bounds.length===1&&bounds[0]>1,bounds.join())
 await js("openPanel('shops')")
 await sleep(350)
 check('logos '+w,await js("all('.logo img').length===23&&all('.logo img').every(i=>i.naturalWidth>0)"))
 check('records '+w,await js("all('details').every(d=>{d.open=true;return d.scrollWidth<=d.clientWidth+1})"))
 await js("openPanel('gallery')")
 await sleep(450)
 const click=async sel=>{const [x,y]=await js(`(()=>{const r=$('${sel}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})}
 await click('[data-full]');await sleep(450)
 check('expand '+w,await js("expanded&&dialog.offsetWidth===innerWidth&&dialog.scrollWidth<=innerWidth&&dialog.scrollHeight<=innerHeight+1"),await js("[expanded,dialog.scrollWidth,dialog.scrollHeight,!!document.fullscreenElement]"))
 console.log(w,'native',await js('[document.fullscreenEnabled,!!document.fullscreenElement,fsLog]'))
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowLeft',code:'ArrowLeft',windowsVirtualKeyCode:37})
 await sleep(470);await shot(w+'-full')
 check('wrap '+w,await js('slide===gallery.length-1'))
 const [x,y]=await js("(()=>{let r=$('#picture').getBoundingClientRect();return [r.x+r.width*.7,r.y+r.height*.5]})()")
 for(const [type,dx] of [['mousePressed',0],['mouseMoved',60],['mouseReleased',95]])await send('Input.dispatchMouseEvent',{type,x:x-dx,y,button:'left',clickCount:1})
 check('swipe '+w,await js('slide===0'))
 await click('[data-full]');await sleep(350)
 check('restore '+w,await js("!expanded&&!document.fullscreenElement&&dialog.open"))
 await js("dialog.close();$('.menu').click();$('[data-history]').click()")
 await sleep(300)
 check('timeline '+w,await js("current===4&&document.activeElement.matches('[data-year]')"))
 check('errors '+w,!errorsSeen().length,errorsSeen().join())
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
