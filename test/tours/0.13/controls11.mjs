// Landing preview 0.9 smoke test. Zero dependencies: Node >= 22 (built-in WebSocket, fetch) + an installed Google Chrome.
// Usage: node tests/smoke.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = process.env.TC_URL || 'http://127.0.0.1:8111/landing-v13/index.html';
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

const click=async s=>js(`document.querySelector('${s}').click()`)
const read=async()=>js("[$('canvas').dataset.level,...$('canvas').dataset.position.split(',').map(Number),$('#advance').innerText]")
const key=async (code,down)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:code.slice(-1).toLowerCase(),windowsVirtualKeyCode:code.charCodeAt(code.length-1)})
const state=()=>js("(()=>{let d=$('canvas').dataset;return [d.level,...d.position.split(',').map(Number),+d.height,d.belt]})()")
async function until(fn,timeout=22000){
 const deadline=Date.now()+timeout
 let s
 do{s=await state();if(fn(s))return s;await sleep(55)}while(Date.now()<deadline)
 throw Error('timeout '+JSON.stringify(s))
}
await load(844,390,{mobile:true,reduce:true})
await click('#stage .tourBtn');await sleep(580)
const outcomes=await js(`(()=>{
 const fails=[];let transitions=0
 function visit(n){
 if($('#routes').hidden)$('#mapToggle').click()
 $('button[data-level="'+n.level+'"]').click()
 $('[data-node="'+n.id+'"]').click()
 }
 for(const n of stationPlan.nodes){
  if(n.extension)continue
  visit(n)
  if($('canvas').dataset.level!==String(n.level))fails.push([n.name,'floor'])
  n.to.forEach((id,i)=>{
   visit(n)
   if($('canvas').dataset.action!==String(n.id))fails.push([n.id,n.name,'wrong action',$('#advance').innerText])
   $('#advance').click()
   if(!$('#choices').hidden)$('[data-choice="'+i+'"]').click()
   if(n.type==='gate')id=n.level
   if(id==='out'?$('#tour').hasAttribute('data-floor'):$('canvas').dataset.level!==String(id))fails.push([n.id,n.name,id,$('canvas').dataset.level])
   const L=stationPlan.levels[id]
   if(L&&!planFree(L,...$('canvas').dataset.position.split(',').slice(0,2).map(Number)))fails.push([n.id,'collision',id])
   transitions++
  })
 }
 return [transitions,fails]
})()`)
console.log('tested',outcomes[0],JSON.stringify(outcomes[1]))
check('links',!outcomes[1].length)
await click('[data-stop="1"]');await sleep(350);await shot('landscape')
check('errors',!errorsSeen().length,errorsSeen().join())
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
