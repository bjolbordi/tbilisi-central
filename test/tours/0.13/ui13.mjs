// Tour 0.13 controls. Zero dependencies: Node >= 22 (built-in WebSocket, fetch) + an installed Google Chrome.
// Usage: node tests/ui13.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = process.env.TC_URL || 'http://127.0.0.1:8111/landing-v13/index.html';
const outDir = process.argv[2] || path.join(tmpdir(), 'tc-tour-v13-ui');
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
const tap=async s=>{
 const [x,y]=await js(`(()=>{const r=$('${s}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`)
 for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
}
const press=async (key,code)=>{
 for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,text:type==='keyDown'&&key==='Enter'?String.fromCharCode(13):''})
 await sleep(160)
}
for (const [w,h] of [[1366,768],[320,568],[390,844],[768,1024],[844,390],[568,320]]){
 await load(w,h,{mobile:w<900,reduce:w===768})
 await tap('#stage .tourBtn');await sleep(670)
 await shot(w+'home')
 await tap('button[data-stop="1"] svg');await sleep(470)
 await shot(w+'lobby')
 const issues=await js(`(()=>{
 const visible=all('#tour button:not([hidden]), #stick').filter(b=>b.clientWidth)
 return visible.filter(b=>{const r=b.getBoundingClientRect();return !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))||r.x<0||r.right>innerWidth+1||r.bottom>innerHeight+1||b.scrollWidth>b.clientWidth+2}).map(b=>b.id||b.textContent)
 })()`)
 check('reach '+w,!issues.length,issues.join())
 check('direction '+w,await js("$('#advance').getBoundingClientRect().top<$('#otherRide').getBoundingClientRect().top"))
 await tap('#mapToggle');await sleep(390);await shot(w+'menu')
 check('map '+w,await js("!$('#routes').hidden&&$('#routes').scrollWidth<=$('#routes').clientWidth&&$('#routes').contains(document.activeElement)"))
 await tap('button[data-level="3"]')
 check('floor tab '+w,await js("!!$('button[data-level=\"3\"][aria-pressed=true]')"))
 await press('Escape',27)
 check('focus '+w,await js("$('#routes').hidden&&document.activeElement===$('#mapToggle')"))
 await tap('[data-help]');await sleep(370);await shot(w+'help')
 check('help '+w,await js("!$('#guide').hidden&&$('#guide').contains(document.activeElement)"))
 await tap('#guide [data-dismiss]');await sleep(180)
 await tap('button[data-stop="3"] svg');await sleep(470)
 check('nested target '+w,await js("$('#tour').dataset.floor==='3'"))
 await press('ArrowRight',39)
 check('dock keyboard '+w,await js("document.activeElement.dataset.stop==='4'"))
 await press('Enter',13)
 check('platform '+w,await js("$('#tour').dataset.floor==='P1'"))
 await tap('#mapToggle');await sleep(400)
 await js(`$('button[data-level="0"]').click();$('#routes [data-node="'+stationPlan.levels[0].items.find(n=>n.type==='steps').id+'"]').click()`)
 await tap('#advance');await sleep(400);await shot(w+'picker')
 check('picker '+w,await js("!$('#choices').hidden&&!!$('[data-choice]')"))
 await press('Escape',27)
 check('close picker '+w,await js("$('#choices').hidden&&!$('canvas').inert"))
 check('errors '+w,!errorsSeen().length,errorsSeen().join())
 await tap('[data-exit]')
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
