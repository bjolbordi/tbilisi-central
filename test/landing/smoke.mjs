// Landing preview 0.8 smoke test. Zero dependencies: Node >= 22 (built-in WebSocket, fetch) + an installed Google Chrome.
// Usage: node tests/smoke.mjs [outDir]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// In the unified project the page is served by the site server: run.mjs starts one and passes its address.
const pageUrl = process.env.TC_URL || pathToFileURL(path.join(here, '..', '..', 'web', 'index.html')).href;
const outDir = process.argv[2] || path.join(tmpdir(), 'tc-landing-v8-shots');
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

 for(const [width,height,mobile,reduce] of [[1440,900,false,false],[390,844,true,false],[1366,768,false,true]]){
 await load(width,height,{mobile,reduce})
 await scrollTo(0,100)
 await shot(width+'-home')
 const click=async sel=>{const [x,y]=await js(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})}
 await click('.menu');await sleep(690);await shot(width+'-menu')
 await click('#panel [data-open=shops]');await send('Input.insertText',{text:'ზუმერი'})
 check('search '+width,await js("document.querySelectorAll('details').length===1 && document.querySelector('summary').innerText.includes('Zoommer')"))
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
 await sleep(100)
 check('escape',await js('!dialog.open'))
 await click('#enter');await sleep(900)
 await shot(width+'-facade');check('enter',await js('current===1'))
 await scrollTo(height*2,150);await shot(width+'-inside')
 check('scroll',await js('current===2 && document.documentElement.scrollWidth===innerWidth'))
 await click('.c2 button');await sleep(400);await shot(width+'-shops')
 check('errors',!errorsSeen().length,errorsSeen().join())
 await js('dialog.close()')
 await click('.menu');await sleep(720);await click('#panel [data-open=gallery]');await click('[data-slide="1"]');check('gallery',await js('slide===1'));await js('dialog.close()') 
 await scrollTo(height*3,180);await shot(width+"-hall");await click(".c3 button");check("rail",await js("dialog.open && !!document.querySelector('a[href*=gr]')"));await js("dialog.close()")
 await scrollTo(0,120);await click(".location");check("contact",await js("dialog.open && dialog.dataset.panel==='contact'"));await js("dialog.close()")
 const key=(code,down=true,key=code)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key,windowsVirtualKeyCode:({ArrowDown:40,ArrowRight:39,Enter:13,Space:32})[code]||0})
 await click('header>.round');await sleep(500)
 await js("document.querySelector('select').focus()")
 await key('ArrowDown');await key('ArrowDown',false);await sleep(150)
 check('category',await js("document.querySelector('select').selectedIndex===1&&document.querySelectorAll('details').length<22"))
 await shot(width+'-filter')
 await js('dialog.close()')
 await click('#stage .tourBtn');await sleep(900)
 check('3D',await js("!!document.querySelector('canvas').dataset.position"),errorsSeen().join())
 await shot(width+'-out')
 const pos=()=>js("document.querySelector('canvas').dataset.position.split(',').map(Number)")
 if(!mobile){
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
 await mouse('mousePressed',460,410);await key('KeyW',true,'w')
 await mouse('mouseMoved',620,350);await sleep(750);await key('KeyW',false,'w')
 const [mx,mz,ma,mp]=await pos()
 console.log('drag + W',mx,mz,ma,mp)
 check('right, up and walk',mx>0&&mz>-31&&ma>.5&&mp>.15)
 await mouse('mouseMoved',460,410);await mouse('mouseReleased',460,410);await sleep(300)
 check('exact return',Math.abs((await pos())[2])<.01)
 await click('#stops button:first-child');await sleep(200)
 }
 await key('KeyW',true,'w');await sleep(520);await key('KeyW',false,'w')
 check('walking',(await pos())[1]>-31)
 await key('ArrowRight');await sleep(400);await key('ArrowRight',false)
 check('turn',(await pos())[2]>0)
 await click('#stops button:first-child');await sleep(160)
 await click("#advance");await sleep(reduce?400:4300)
 check('entry',(await pos())[1]>=2.99)
 if(mobile){
 await send('Emulation.setTouchEmulationEnabled',{enabled:true})
 const touch=(type,x,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
 await touch('touchStart',204,410);await touch('touchMove',130,410);await sleep(350);await touch('touchEnd')
 check('swipe',(await pos())[2]>.1)
 await touch('touchStart',74,654);await sleep(630);await touch('touchEnd');await sleep(250)
 check('joystick',(await pos())[1]>3.05)
 await send('Emulation.setTouchEmulationEnabled',{enabled:false})
 }
 for(let i of [1,2,3,4]){
 await click('#stops button:nth-child('+(i+1)+')');await sleep(400);await shot(width+'-zone'+i)
 check('zone '+i,await js("document.querySelector('#stops button[aria-current=true]').dataset.stop=="+i))
 }
 await click('#stops button:nth-child(3)');await sleep(180);await click('#advance');await sleep(reduce?350:4300)
 check('escalator',(await pos())[1]>=28)
 await click("#advance");await sleep(reduce?400:3700);check("platform via steps",await js("Number(document.querySelector('canvas').dataset.level)===2.6"))
 await click('#alta');await sleep(reduce?400:620);await shot(width+'-door')
 await sleep(reduce?50:2800);await shot(width+'-alta')
 check('Alta entry',(await pos())[0]>9)
 await key('KeyW',true,'w');await sleep(930);await key('KeyW',false,'w')
 check('aisle',(await pos())[0]>10)
 await key('ArrowLeft');await sleep(360);await key('ArrowLeft',false);await shot(width+'-pc')
 for(let j=0;j<5;j++){
 await click('#detail');await sleep(400)
 if(width!==1366)await shot(width+'-detail'+j)
 check('detail '+j,Math.abs((await pos())[0]-[10.94,10.98,21.25,14.65,-12.35][j])<.05)
 }
 await click('#advance');await sleep(300)
 check('exit shop',(await pos())[0]===0)
 const place=async i=>{
 await click('#mapToggle');await sleep(100)
 await js("document.querySelectorAll('[data-place]')["+i+"].click()")
 await sleep(460)
 }
 const level=()=>js("Number(document.querySelector('canvas').dataset.level)")
 for(const i of [0,1,2,4,6,7,8,10]){
 await place(i)
 await shot(width+'-place'+i)
 const from=await pos()
 await key('KeyW',true,'w');await sleep(470);await key('KeyW',false,'w');await sleep(130)
 const p=await pos()
 check('walk at '+i,Math.hypot(from[0]-p[0],from[1]-p[1])>.05,JSON.stringify([from,p]))
 }
 for(const [i,y] of [[3,-5],[5,0],[9,0]]){
 await place(i);await click('#advance');await sleep(reduce?500:4100)
 check('ride from '+i,(await level())===y,JSON.stringify(await pos()))
 }
 await click('[data-exit]');await sleep(100)
 check('close and no errors',await js("!document.querySelector('#tour').open")&&!errorsSeen().length,errorsSeen().join())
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
