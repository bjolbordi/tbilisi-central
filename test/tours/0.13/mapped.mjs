// Landing preview 0.9 smoke test. Zero dependencies: Node >= 22 (built-in WebSocket, fetch) + an installed Google Chrome.
// Usage: node tests/smoke.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = process.env.TC_URL || pathToFileURL(path.join(here, '..', 'index.html')).href;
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

for(const [width,height] of [[1280,800],[390,844]]){
 await load(width,height,{mobile:width<500,reduce:true})
 const click=async s=>js(`document.querySelector('${s}').click()`)
 await click('#stage .tourBtn');await sleep(700)
 console.log(errorsSeen())
 const status=()=>js("[$('canvas').dataset.position,$('canvas').dataset.level,$('#zone').innerText,$('#advance').innerText]")
 const shotAt=async name=>{await sleep(390);console.log(name,await status());await shot(width+name)}
 await click('#advance');await shotAt('entry')
 check('entry',await js("$('canvas').dataset.level==='0'"))
 await click('#advance');await shotAt('upper')
 check('up',await js("$('canvas').dataset.level==='1'"))
 await click('#advance');await shotAt('second');check('second ascent',await js("$('canvas').dataset.level==='3'"))
 await click('[data-stop="1"]');await click('#otherRide')
 check('alternate down',await js("$('canvas').dataset.level==='-1'"))
 await click('#advance');check('alternate back',await js("$('canvas').dataset.level==='0'"))
 await click('#mapToggle');await shotAt('menu')
 for(const f of ['-1','0','1','3','4','5','6','P1','P2','P3','P4','P5']){
  await js(`if($('#routes').hidden)$('#mapToggle').click();document.querySelector('button[data-level="${f}"]').click();document.querySelector('[data-land]').click()`)
  check('floor '+f,await js(`$('canvas').dataset.level==='${f}'`))
  if(['3','4','P1'].includes(f))await shotAt('f'+f)
 }
 await click('#alta');await shotAt('alta')
 check('no errors',!errorsSeen().length,errorsSeen().join())
 if(width===390){
  await send('Emulation.setTouchEmulationEnabled',{enabled:true})
  await click('[data-stop="1"]');await sleep(360)
  const pos=async()=>js("document.querySelector('canvas').dataset.position.split(',').map(Number)")
  const before=await pos()
  const [x,y]=await js("(()=>{let r=$('#stick').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
  const touch=async (type,x,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
  await touch('touchStart',x,y);await touch('touchMove',x,y-28);await sleep(650);await touch('touchEnd')
  await sleep(270)
  const after=await pos()
  check('touch walk',after[1]>before[1],[before,after])
  await touch('touchStart',165,385);await touch('touchMove',227,375);await sleep(370);await touch('touchEnd')
  const turned=await pos()
  check('touch yaw',turned[2]<after[2],[after,turned])
  check('visible controls',await js(`['#mapToggle','#advance','#mini','#stick','#alta','[data-exit]'].every(s=>{const b=$(s),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})`))
 }
 await click('[data-exit]')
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
