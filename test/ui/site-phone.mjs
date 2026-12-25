// The site on a phone, by touch, in a real browser (needs Chrome): text that can be read, areas a
// thumb can hit, nothing cut off or wider than the screen, and what happens to a swipe, a turned
// phone, an open keyboard and a tap.
//
//   node test/ui/site-phone.mjs [--shots <dir>]
//
// Chrome plays the phone here (screen size, pixel ratio, touch). It is not Safari on an iPhone.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './cdp.mjs';
import { startScratch } from './scratch.mjs';

const at = process.argv.indexOf('--shots');
const shots = at === -1 ? path.join(os.tmpdir(), 'tc-phone-shots') : process.argv[at + 1];
fs.mkdirSync(shots, { recursive: true });

const PHONES = [[320, 568], [360, 640], [390, 844], [402, 874], [430, 932]];
const SIDEWAYS = [[667, 375], [750, 291], [844, 390], [932, 430]];

const scratch = await startScratch({ preview: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-phone-'));
const page = await launch({ profileDir: profile });
const { sleep } = page;

const results = [];
async function step(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`ok    ${name}`); } catch (e) {
    results.push({ name, ok: false, error: e.message }); console.log(`FAIL  ${name}: ${e.message}`);
    await page.shot(path.join(shots, `fail-${results.length}.png`)).catch(() => {});
  }
}
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const none = (list, what) => assert(!list.length, `${what}: ${list.slice(0, 6).join('; ')}`);

async function view(width, height) {
  const sideways = width > height;
  await page.cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true, screenOrientation: sideways ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  await page.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await sleep(200);
}
const touch = (type, points) => page.cmd('Input.dispatchTouchEvent', { type, touchPoints: points });
async function tapAt(x, y) { await touch('touchStart', [{ x, y }]); await sleep(40); await touch('touchEnd', []); await sleep(120); }
async function tap(selector) {
  const p = await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, hit = document.elementFromPoint(x, y); return { x, y, ok: !!hit && (e.contains(hit) || hit.contains(e)) }; })()`);
  assert(p, `nothing to tap: ${selector}`);
  assert(p.ok, `something lies over ${selector}`);
  await tapAt(p.x, p.y);
}
async function swipe(x1, y1, x2, y2) {
  await touch('touchStart', [{ x: x1, y: y1 }]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: x1 + (x2 - x1) * i / 10, y: y1 + (y2 - y1) * i / 10 }]); await sleep(16); }
  await touch('touchEnd', []); await sleep(400);
}
async function visit(address) {
  await page.goto(scratch.url + address);
  await page.waitFor(`document.readyState === 'complete' && document.querySelectorAll('#copy .scene').length === 5`, { label: address });
  await page.eval('document.fonts.ready.then(() => 1)');
}
async function scene(i) {
  await page.eval(`scrollTo({ top: ${i} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`);
  await sleep(600);
}

// What is wrong with the text and the buttons in view. `least`: the smallest text allowed, in px.
const LOOK = (least) => `(() => {
  const out = [], top = document.querySelector('dialog[open]');
  const shown = (e) => { if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert],.sr')) return false; for (let n = e; n; n = n.parentElement) if (+getComputedStyle(n).opacity < .15) return false; return !top || top.contains(e); };
  const word = (e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30);
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page is wider than the screen');
  for (const e of document.querySelectorAll('button,a[href],summary,select,input')) {
    if (!shown(e)) continue;
    const b = e.getBoundingClientRect();
    if (b.bottom < 0 || b.top > innerHeight || e.matches('.source,.storey')) continue;
    if (b.height < 43.5 && !e.closest('#progress')) out.push('low button "' + word(e) + '" ' + Math.round(b.height));
    if (e.closest('.bar') && (b.right > innerWidth - 10 || b.left < 10)) out.push('"' + word(e) + '" touches the edge of the screen');
    if (e.matches('input,select') && parseFloat(getComputedStyle(e).fontSize) < 16) out.push('the phone will zoom in on "' + word(e) + '"');
    if (e.matches('.browse button,.pill')) { const r = document.createRange(); r.selectNodeContents(e.lastChild); const t = r.getBoundingClientRect(); if (t.left < b.left - .5 || t.right > b.right + .5) out.push('"' + word(e) + '" is cut off'); }
    const name = e.querySelector('.name');
    if (name && (name.scrollWidth > name.clientWidth + 1 || name.getBoundingClientRect().right > b.right)) out.push('"' + word(name) + '" is cut off');
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || e.closest('script,style,svg,noscript') || !shown(e)) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (!b.width || b.bottom < 0 || b.top > innerHeight) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    if (size < ${least}) out.push('small text "' + n.data.trim().slice(0, 24) + '" ' + size);
    if ((b.right > innerWidth + 1 || b.left < -1) && !e.closest('.strip')) out.push('"' + n.data.trim().slice(0, 24) + '" leaves the screen');
  }
  return [...new Set(out)];
})()`;

try {
  for (const form of ['cards', 'storeys']) {
    scratch.setScenes(form);
    await step(`every scene can be read and touched (${form})`, async () => {
      const wrong = [];
      for (const [w, h] of [...PHONES, ...SIDEWAYS]) {
        await view(w, h);
        for (const lang of ['ka', 'en']) {
          await visit(`/${lang}`);
          for (let i = 0; i < 5; i++) {
            await scene(i);
            for (const x of await page.eval(LOOK(w < 340 ? 11 : 11.5))) wrong.push(`${w}x${h} ${lang} scene ${i}: ${x}`);
          }
        }
      }
      none(wrong, `${wrong.length} flaws`);
    });
  }
  scratch.setScenes('cards');

  await step('the menu and the panels can be read and touched', async () => {
    const wrong = [];
    for (const [w, h] of [...PHONES, ...SIDEWAYS]) {
      await view(w, h);
      for (const lang of ['ka', 'en']) {
        await visit(`/${lang}`);
        await tap('header .menu');
        await sleep(700);
        for (const x of await page.eval(LOOK(12))) wrong.push(`${w}x${h} ${lang} menu: ${x}`);
        for (const panel of ['shops', 'station', 'gallery', 'contact']) {
          await visit(`/${lang}/${panel}`);
          await sleep(400);
          for (const x of await page.eval(LOOK(12))) wrong.push(`${w}x${h} ${lang} ${panel}: ${x}`);
        }
      }
    }
    none(wrong, `${wrong.length} flaws`);
  });

  await step('the first photo covers a phone on its side from edge to edge', async () => {
    await view(844, 390);
    await visit('/ka');
    const r = await page.eval(`(() => { const f = document.querySelector('.frame'), b = f.querySelector('img').getBoundingClientRect(); return { left: b.left, right: b.right, mask: getComputedStyle(f).maskImage }; })()`);
    assert(r.left <= 0 && r.right >= 844 && r.mask === 'none', JSON.stringify(r));
  });

  await step('a shop opened by its address shows its name, also on a phone on its side', async () => {
    for (const [w, h] of [[390, 844], ...SIDEWAYS]) {
      await view(w, h);
      await visit('/ka/shops/zoommer');
      await sleep(500);
      const r = await page.eval(`(() => { const s = document.querySelector('details[open] summary').getBoundingClientRect(), bar = document.querySelector('.bar').getBoundingClientRect(); return { top: s.top, bottom: s.bottom, bar: bar.bottom, h: innerHeight }; })()`);
      assert(r.top >= r.bar - 1 && r.bottom <= r.h, `${w}x${h} ${JSON.stringify(r)}`);
    }
  });

  await step('opening a shop does not pull it from under the finger', async () => {
    await view(390, 844);
    await visit('/ka/shops');
    await tap('#results details:nth-child(1) summary');
    await sleep(200);
    await page.eval(`document.querySelector('#results details:nth-child(4)').scrollIntoView({ block: 'center' })`);
    await sleep(200);
    const place = `document.querySelector('#results details:nth-child(4) summary').getBoundingClientRect().top`;
    const before = await page.eval(place);
    await tap('#results details:nth-child(4) summary');
    await sleep(400);
    const after = await page.eval(place);
    assert(await page.eval(`document.querySelectorAll('#results details[open]').length === 1`), 'one card should be open');
    assert(Math.abs(after - before) < 4, `it moved from ${before} to ${after}`);
  });

  await step('with the keyboard open the search field and its results stay in view', async () => {
    await view(390, 844);
    await visit('/ka/shops');
    await tap('input[type=search]');
    await view(390, 470); // what an open keyboard leaves
    await page.fill('input[type=search]', 'zoo');
    await sleep(300);
    const r = await page.eval(`(() => { const i = document.querySelector('input[type=search]').getBoundingClientRect(), s = document.querySelector('#results summary').getBoundingClientRect(); return { i: i.top, s: s.top, h: innerHeight, n: document.querySelectorAll('#results details').length }; })()`);
    assert(r.n === 1 && r.i > 0 && r.s < r.h - 40, JSON.stringify(r));
  });

  await step('photos change by a sideways swipe, in the panel and in full screen, and not by an upright one', async () => {
    const count = () => page.eval(`document.querySelector('#counter').textContent.trim().slice(0, 2)`);
    for (const [w, h] of [[320, 568], [390, 844], [844, 390]]) {
      await view(w, h);
      await visit('/ka/gallery');
      await sleep(400);
      const at = () => page.eval(`(() => { const b = document.querySelector('#picture').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
      let b = await at();
      await swipe(b.x + b.w * .75, b.y + b.h * .7, b.x + b.w * .2, b.y + b.h * .7);
      assert((await count()) === '02', `${w}x${h}: panel, ${await count()}`);
      await tap('[data-full]');
      await sleep(500);
      b = await at();
      await swipe(b.x + b.w * .75, b.y + b.h * .7, b.x + b.w * .2, b.y + b.h * .7);
      assert((await count()) === '03', `${w}x${h}: full screen, ${await count()}`);
      await swipe(b.x + b.w * .5, b.y + b.h * .8, b.x + b.w * .5, b.y + b.h * .3);
      assert((await count()) === '03', `${w}x${h}: an upright swipe changed the photo`);
      await tap('[data-full]');
      await sleep(300);
    }
  });

  await step('the page behind an open menu stays where it is, and scrolls again afterwards', async () => {
    await view(390, 844);
    await visit('/ka');
    await scene(1);
    const y = await page.eval('scrollY');
    await tap('header .menu');
    await sleep(600);
    await swipe(195, 600, 195, 200);
    assert((await page.eval('scrollY')) === y, 'the page moved behind the menu');
    await tap('#panel [data-close]');
    await sleep(500);
    assert(await page.eval(`!document.querySelector('dialog[open]') && location.pathname === '/ka'`), 'the tap that closed the menu went through to the page');
    await swipe(195, 600, 195, 200);
    assert((await page.eval('scrollY')) > y + 100, 'the page does not scroll any more');
  });

  await step('a button does not stay lit after a tap', async () => {
    await visit('/ka');
    const colour = `getComputedStyle(document.querySelector('[data-step="1"]')).backgroundColor`;
    const before = await page.eval(colour);
    await tap('[data-step="1"]');
    await sleep(900);
    assert((await page.eval(colour)) === before, `${before} became ${await page.eval(colour)}`);
  });

  await step('the 3D tour: every place has its whole name, the controls keep apart, also after a turn', async () => {
    const wrong = [];
    const look = `(() => {
      const out = [], live = (e) => !e.hidden && e.checkVisibility({ visibilityProperty: true });
      const boxes = [...document.querySelectorAll('#tour :is(.hud,#mapToggle,#alta,#mini,#stick,#advance,#otherRide,#stops)')].filter(live).map((e) => [e.id || e.className, e.getBoundingClientRect()]);
      boxes.forEach(([n, a], i) => {
        if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) out.push(n + ' leaves the screen');
        for (const [m, b] of boxes.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0) out.push(n + ' lies on ' + m);
      });
      const names = [...document.querySelectorAll('#stops button')].map((b) => { const s = b.querySelector('span'), r = document.createRange(); r.selectNodeContents(s); return { text: s.textContent, size: parseFloat(getComputedStyle(s).fontSize), hidden: s.offsetWidth < 3, a: r.getBoundingClientRect(), b: b.getBoundingClientRect() }; });
      for (const n of names) { if (n.b.height < 43.5) out.push(n.text + ' is low'); if (n.hidden) continue; if (n.size < 11) out.push(n.text + ' ' + n.size + ' px'); if (n.a.left < n.b.left - .5 || n.a.right > n.b.right + .5) out.push(n.text + ' does not fit its button'); }
      return out;
    })()`;
    for (const lang of ['ka', 'en']) {
      await view(390, 844);
      await visit(`/${lang}`);
      await tap('#stage .tourBtn');
      await page.waitFor(`document.querySelector('#tour').dataset.state === 'ready'`, { timeout: 90000, label: 'the tour' });
      for (const [w, h] of [...PHONES, ...SIDEWAYS]) {
        await view(w, h);
        for (const stop of [0, 2, 3]) {
          await tap(`#stops [data-stop="${stop}"]`);
          await sleep(1300);
          for (const x of await page.eval(look)) wrong.push(`${w}x${h} ${lang} place ${stop}: ${x}`);
        }
        const c = await page.eval(`(() => { const c = document.querySelector('#tour canvas'); return Math.abs(c.width / c.height - innerWidth / innerHeight); })()`);
        if (c > .02) wrong.push(`${w}x${h}: the picture did not follow the turn`);
      }
      await tap('#tour [data-help]');
      await sleep(400);
      if (await page.eval(`document.querySelector('.tcKeys').checkVisibility()`)) wrong.push('the help speaks of keys on a phone');
      await tap('#guide .tcHead button');
      await tap('#tour [data-exit]');
      await sleep(400);
      if (await page.eval(`document.querySelector('#tour').open`)) wrong.push('the tour does not close');
    }
    none(wrong, `${wrong.length} flaws`);
  });

  await step('the admin on a phone: no screen is wider than the phone, and the home page can be edited and saved', async () => {
    await view(390, 844);
    const owner = scratch.accounts.find((x) => x.role === 'owner');
    await page.goto(`${scratch.url}/admin/`);
    await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form' });
    await page.fill('.auth-card input[type=email]', owner.email);
    await page.fill('.auth-card input[type=password]', owner.password);
    await tap('.auth-card button[type=submit]');
    await page.waitFor(`!!document.querySelector('.shell .hero')`, { label: 'the dashboard' });
    const wrong = [];
    for (const [w, h] of PHONES) {
      await view(w, h);
      for (const address of ['#/', '#/c/tenants', '#/g/home', '#/g/contact', '#/c/gallery', '#/strings', '#/translations', '#/users']) {
        await page.eval(`location.hash = ${JSON.stringify(address)}`);
        await sleep(700);
        const r = await page.eval(`({ wide: document.documentElement.scrollWidth, small: [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter((e) => e.checkVisibility() && parseFloat(getComputedStyle(e).fontSize) < 16).length })`);
        if (r.wide > w + 1) wrong.push(`${address} is ${r.wide} wide on ${w}`);
        if (r.small) wrong.push(`${address}: the phone will zoom in on ${r.small} fields`);
      }
    }
    none(wrong, 'admin');
    await view(390, 844);
    await page.eval(`location.hash = '#/g/home'`);
    await page.waitFor(`!!document.querySelector('.form textarea')`, { label: 'the form' });
    await page.fill('.form textarea', 'სატელეფონო შემოწმება');
    await page.eval('scrollTo(0, 0)');
    await sleep(200);
    await tap('.edit-bar .btn-primary');
    await sleep(1200);
    await visit('/ka');
    assert((await page.eval(`document.querySelector('.c0 p').textContent`)) === 'სატელეფონო შემოწმება', 'the change did not reach the site');
  });

  await step('no errors in the browser', async () => none(page.problems, 'problems'));
} finally {
  await page.close();
  await scratch.stop();
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Chrome was still writing */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} steps passed. Screenshots of failures: ${shots}`);
process.exit(failed.length ? 1 : 0);
