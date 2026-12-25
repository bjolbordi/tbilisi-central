// The visitor site in a real browser (needs Chrome): addresses, history, focus and keys.
//
//   node test/ui/site-routing.mjs [--shots <dir>]
//
// It starts its own scratch server in preview mode (database in memory, every shop of the starting
// content listed), so nothing real is touched. What the admin changes on the site is covered by
// site-ui.mjs; the design's own checks are in test/landing.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './cdp.mjs';
import { startScratch } from './scratch.mjs';

const arg = (name, fallback = null) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const shots = arg('shots', path.join(os.tmpdir(), 'tc-routing-shots'));
const only = arg('only');
const scratch = await startScratch({ preview: true });
const BASE = scratch.url;
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-chrome-'));
const page = await launch({ profileDir });
const results = [];
let failNo = 0;

// What is wrong with the scene in view: words or buttons of its text and of its block that touch each
// other, the bar at the top or the controls at the foot, leave the window or their own shape.
// `least` is the lowest a button may be: 40px in the storeys; the earlier cards keep the 0.9 design,
// whose lowest link is 27px on a phone held sideways.
const BLOCKS = (least) => `(() => {
  const out = [], box = (e) => e.getBoundingClientRect(), shown = (e) => e && e.getClientRects().length && !e.closest('.sr');
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const name = (e) => e.className || e.tagName;
  const scene = document.querySelector('.scene:not([inert])');
  if (!scene) return 'no scene can be reached';
  const parts = (e) => (e ? [...e.querySelectorAll('small,h1,h2,p,b,a,button,.fascia,.platform')].filter(shown) : []);
  const text = parts(scene.querySelector('article')), block = parts(scene.querySelector('aside'));
  for (const other of ['header', '#enter', '[data-step="-1"]', '[data-step="1"]', '#stage>.tourBtn', '.source', '#progress']) {
    const o = document.querySelector(other);
    if (shown(o)) for (const e of [...text, ...block]) if (hit(box(e), box(o))) out.push(name(e) + ' touches ' + other);
  }
  for (const a of text) for (const b of block) if (hit(box(a), box(b))) out.push(name(a) + ' of the text touches ' + name(b));
  for (const e of [...text, ...block]) {
    const r = box(e);
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight) out.push(name(e) + ' leaves the window');
    if (e.matches('a,button')) {
      if (r.height < ${least}) out.push(name(e) + ' is only ' + r.height + 'px high');
      if (!e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) out.push(name(e) + ' is covered');
    }
  }
  for (const e of scene.querySelectorAll('h1,h2,p,small,b,em,.name,.rows a>span,.pillars span,.tier a,.step>span')) {
    if (!shown(e)) continue;
    const g = document.createRange(); g.selectNodeContents(e);
    const t = g.getBoundingClientRect(), c = box(e.closest('.bay,.tier,.rows a,.pillars button,.plaque,.fascia,.step') || scene);
    if (t.right > c.right - 2 || t.left < c.left + 2 || t.bottom > c.bottom + 1 || t.top < c.top - 1) out.push('cut: ' + e.textContent.slice(0, 30));
  }
  for (const bay of scene.querySelectorAll('.bay')) { const n = bay.querySelector('.name'), k = bay.querySelector('.count'); const g = document.createRange(); g.selectNodeContents(n); if (shown(k) && hit(g.getBoundingClientRect(), box(k))) out.push('the number covers ' + n.textContent); }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  return [...new Set(out)].join('; ');
})()`;

async function step(name, fn) {
  if (only && !name.startsWith(only)) return;
  const before = page.problems.length;
  try {
    await fn();
    const fresh = page.problems.slice(before);
    results.push({ name, ok: !fresh.length });
    console.log(`${fresh.length ? 'WARN' : 'ok  '} ${name}${fresh.length ? `  [browser: ${fresh.join(' | ')}]` : ''}`);
  } catch (err) {
    results.push({ name, ok: false });
    console.log(`FAIL ${name}: ${err.message}`);
    try { await page.shot(path.join(shots, `fail-${String(++failNo).padStart(2, '0')}.png`)); } catch { /* no picture */ }
  }
}
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const equal = (actual, expected, what) => assert(actual === expected, `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
const q = (v) => JSON.stringify(v);
const js = (expr) => page.eval(expr);
const where = () => js('location.pathname + location.search');
const panel = () => js(`(() => { const d = document.querySelector('#panel'); return d.open ? d.dataset.panel : null; })()`);
const focused = () => js(`(() => { const a = document.activeElement; return a ? (a.id ? '#' + a.id : a.tagName.toLowerCase() + (a.className && typeof a.className === 'string' ? '.' + a.className.split(' ')[0] : '') + (a.dataset.close !== undefined ? '[data-close]' : '')) : ''; })()`);
const settle = (ms = 120) => page.sleep(ms);
async function visit(pathname) {
  await page.goto(BASE + pathname);
  await page.waitFor(`document.readyState === 'complete' && document.querySelectorAll('#copy .scene').length === 5 && !!window.tcPage`, { label: `${pathname} is drawn` });
  await settle(250);
}
// A real key press, as a keyboard sends it.
const KEYS = { Escape: 27, ArrowLeft: 37, ArrowRight: 39, Enter: 13, Tab: 9 };
async function press(key) {
  for (const type of ['keyDown', 'keyUp']) await page.cmd('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: KEYS[key], text: type === 'keyDown' && key === 'Enter' ? '\r' : '' });
  await settle();
}
const openCards = () => js(`[...document.querySelectorAll('#results details[open]')].map((d) => d.dataset.slug)`);
const langHref = () => js(`document.querySelector('header .lang').getAttribute('href')`);

try {
  await page.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const data = await (await fetch(`${BASE}/api/public/landing?locale=ka`)).json();
  const [first, second] = data.tenants;
  const category = data.categories.find((c) => c.count > 0 && c.count < data.tenants.length);

  await step('1 home: drawn by React, no panel, title and language link of the home page', async () => {
    await visit('/ka');
    equal(await panel(), null, 'panel');
    equal(await js('document.title'), data.titles.home, 'title');
    equal(await langHref(), '/en', 'language link');
    equal(await js(`document.querySelector('#root > header') !== null && document.querySelector('#root > main') !== null && document.querySelector('#root > dialog#panel') !== null`), true, 'the page is inside #root');
    equal(await js(`document.querySelector('#tour').parentElement === document.body`), true, 'the tour dialog stays outside React');
    equal(await js(`document.querySelector('#stage').dataset.scene`), '0', 'scene');
    equal(await js(`document.querySelector('#activeScene').textContent`), data.scenes[0].title, 'announced scene');
  });

  await step('2 opening a section writes its address and title; Back closes it; Forward opens it again', async () => {
    const depth = await js('history.length');
    await page.click('nav [data-open=shops]');
    equal(await panel(), 'shops', 'panel');
    equal(await where(), '/ka/shops', 'address');
    equal(await js('document.title'), data.titles.shops, 'title');
    equal(await js('history.length'), depth + 1, 'one new history entry');
    equal(await langHref(), '/en/shops', 'language link');
    equal(await focused(), 'input', 'focus is in the search field');
    await js('history.back()'); await settle(250);
    equal(await panel(), null, 'panel after Back');
    equal(await where(), '/ka', 'address after Back');
    equal(await js('document.title'), data.titles.home, 'title after Back');
    await js('history.forward()'); await settle(250);
    equal(await panel(), 'shops', 'panel after Forward');
    equal(await where(), '/ka/shops', 'address after Forward');
  });

  await step('3 a shop card: opening it gives the shop its own address without a new history entry; one card at a time', async () => {
    const depth = await js('history.length');
    await page.click(`#results details[data-slug=${q(first.slug)}] summary`); await settle();
    equal(JSON.stringify(await openCards()), JSON.stringify([first.slug]), 'open cards');
    equal(await where(), `/ka/shops/${first.slug}`, 'address');
    equal(await js('document.title'), `${first.title} | ${data.name}`, 'title');
    equal(await langHref(), `/en/shops/${first.slug}`, 'language link');
    await page.click(`#results details[data-slug=${q(second.slug)}] summary`); await settle();
    equal(JSON.stringify(await openCards()), JSON.stringify([second.slug]), 'the first card closed when the second opened');
    equal(await where(), `/ka/shops/${second.slug}`, 'address of the second');
    await page.click(`#results details[data-slug=${q(second.slug)}] summary`); await settle();
    equal(JSON.stringify(await openCards()), '[]', 'closed again');
    equal(await where(), '/ka/shops', 'address back to the list');
    equal(await js('history.length'), depth, 'no history entries were added');
  });

  await step('4 category and search: the category is part of the address, the search words are not', async () => {
    await page.fill('#panel select', category.slug); await settle();
    equal(await where(), `/ka/shops/category/${category.slug}`, 'address');
    equal(await js('document.title'), `${category.name} | ${data.name}`, 'title');
    equal(await js(`document.querySelectorAll('#results details').length`), data.tenants.filter((t) => t.category === category.slug).length, 'cards in the category');
    await page.fill('#panel select', ''); await settle();
    equal(await where(), '/ka/shops', 'address without a category');
    await page.fill('#panel input[type=search]', 'zoommer'); await settle();
    equal(await js(`document.querySelectorAll('#results details').length`), 1, 'cards for "zoommer"');
    equal(await where(), '/ka/shops', 'search words stay out of the address');
    await page.fill('#panel input[type=search]', 'no such shop anywhere'); await settle();
    equal(await js(`document.querySelector('#results p')?.textContent`), data.t['shops.none'], 'the "nothing found" line');
    equal(await js(`document.querySelector('#panel output').textContent`), data.t['shops.found'].replace('{count}', '0'), 'the count');
  });

  await step('5 Escape closes the panel, the address returns to the home page, focus returns to what opened it', async () => {
    await press('Escape');
    equal(await panel(), null, 'panel');
    equal(await where(), '/ka', 'address');
    await js(`document.querySelector('.menu').focus()`);
    await press('Enter');
    equal(await panel(), 'menu', 'menu by keyboard');
    equal(await where(), '/ka', 'the menu has no address of its own');
    equal(await focused(), 'button.round[data-close]', 'focus on the close button');
    await press('Escape');
    equal(await panel(), null, 'closed');
    equal(await focused(), 'button.menu', 'focus back on the menu button');
  });

  await step('6 menu: the photo follows the focused entry; credits and back to the menu; a click beside the panel closes it', async () => {
    await visit('/ka');
    await page.click('.menu');
    await page.click('[data-form=panel]');
    equal(await js(`[...document.querySelectorAll('.previewPic img')].findIndex((i) => i.classList.contains('shown'))`), 0, 'first photo shown');
    await js(`document.querySelectorAll('.destinations .route')[1].focus()`); await settle();
    equal(await js(`[...document.querySelectorAll('.previewPic img')].findIndex((i) => i.classList.contains('shown'))`), 1, 'photo of the focused entry');
    await page.click('.panelFoot [data-open=credits]');
    equal(await panel(), 'credits', 'credits');
    equal(await js(`document.querySelector('#title').textContent`), data.t['gallery.creditsTitle'], 'credits title');
    equal(await js(`document.querySelector('.bar [data-open=menu]').hidden`), false, 'back-to-menu button is shown');
    await page.click('.bar [data-open=menu]');
    equal(await panel(), 'menu', 'back in the menu');
    equal(await js(`document.querySelector('.bar [data-open=menu]').hidden`), true, 'no back button in the menu itself');
    // A click on the dimmed page (the dialog's own box, outside the sheet).
    await js(`document.querySelector('#panel').dispatchEvent(new MouseEvent('click', { bubbles: true }))`); await settle();
    equal(await panel(), null, 'closed by a click beside it');
  });

  await step('7 a shop address opened directly: its card is open, in view and focused', async () => {
    const last = data.tenants[data.tenants.length - 1];
    await visit(`/ka/shops/${last.slug}`);
    equal(await panel(), 'shops', 'panel');
    equal(JSON.stringify(await openCards()), JSON.stringify([last.slug]), 'open card');
    equal(await js(`document.activeElement === document.querySelector('#results details[open] summary')`), true, 'focus on the card');
    equal(await js(`(() => { const r = document.querySelector('#results details[open] summary').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`), true, 'the card is in view');
    equal(await js('document.title'), `${last.title} | ${data.name}`, 'title');
    await visit(`/ka/shops/category/${category.slug}`);
    equal(await js(`document.querySelector('#panel select').value`), category.slug, 'category picked from the address');
  });

  await step('8 gallery: thumbnails, arrow keys with wrap-around, full view, Escape in two steps', async () => {
    await visit('/ka/gallery');
    equal(await panel(), 'gallery', 'panel');
    const n = data.gallery.length;
    const counter = () => js(`document.querySelector('#counter').textContent`);
    equal(await counter(), `01 / ${n}`, 'counter');
    await page.click('[data-image="2"]');
    equal(await counter(), `03 / ${n}`, 'after a thumbnail');
    equal(await js(`[...document.querySelectorAll('.strip button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true')`), 2, 'pressed thumbnail');
    await press('ArrowRight');
    equal(await counter(), `04 / ${n}`, 'after Right');
    await page.click('[data-image="0"]');
    await press('ArrowLeft');
    equal(await counter(), `${String(n).padStart(2, '0')} / ${n}`, 'Left from the first wraps to the last');
    equal(await js(`document.querySelector('#caption').textContent`), data.gallery[n - 1].caption || data.gallery[n - 1].alt || '', 'caption');
    await page.waitFor(`document.querySelector('#picture img')?.getAttribute('src') === ${q(data.gallery[n - 1].src)}`, { label: 'the large photo follows' });
    await page.click('[data-full]');
    equal(await js(`document.querySelector('#panel').classList.contains('wideView') && document.querySelector('[data-full]').getAttribute('aria-pressed') === 'true'`), true, 'full view on');
    await press('Escape');
    equal(await js(`document.querySelector('#panel').open && !document.querySelector('#panel').classList.contains('wideView')`), true, 'first Escape leaves the full view only');
    await press('Escape');
    equal(await panel(), null, 'second Escape closes the gallery');
    // The gallery opens again on the photo the visitor left.
    await page.click('nav [data-open=gallery]');
    equal(await counter(), `${String(n).padStart(2, '0')} / ${n}`, 'reopened on the same photo');
    await press('Escape');
  });

  await step('9 scenes: scrolling changes the scene, its announcement, the credit line and the bar; arrow keys step', async () => {
    await visit('/ka');
    const scene = () => js(`+document.querySelector('#stage').dataset.scene`);
    const scrollToScene = async (i) => { await js(`scrollTo({ top: ${i} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`); await settle(250); };
    for (const i of [3, 1, 4]) {
      await scrollToScene(i);
      equal(await scene(), i, 'scene');
      equal(await js(`document.querySelector('#activeScene').textContent`), data.scenes[i].title, 'announced');
      equal(await js(`document.querySelector('.source').textContent`), data.scenes[i].label || '', 'credit line');
      equal(await js(`document.querySelector('#progress b').textContent`), `0${i + 1}`, 'number');
      equal(await js(`[...document.querySelectorAll('#progress button')].findIndex((b) => b.getAttribute('aria-current') === 'step')`), i, 'bar');
      equal(await js(`[...document.querySelectorAll('#copy .scene')].map((s) => s.inert).join()`), [0, 1, 2, 3, 4].map((k) => String(k !== i)).join(), 'only the scene in view can be reached');
    }
    await scrollToScene(0);
    await press('ArrowRight'); await settle(250);
    equal(await scene(), 1, 'Right goes to the next scene');
    await press('ArrowLeft'); await settle(250);
    equal(await scene(), 0, 'Left goes back');
    await page.click('#progress [data-go="2"]'); await settle(250);
    equal(await scene(), 2, 'a bar button jumps to its scene');
    await page.click('.brand'); await settle(250);
    equal(await scene(), 0, 'the mark returns to the first scene');
  });

  await step('6b the forms of the menu: each lists the same entries, follows the focus, opens a section; the one being tried is kept', async () => {
    await visit('/ka');
    await js(`document.querySelector('header .menu').focus()`); await page.click('.menu');
    equal(await js(`[...document.querySelectorAll('.formPicker [data-form]')].map((b) => b.dataset.form).join()`), data.menuForms.map((f) => f.value).join(), 'forms on offer');
    for (const form of data.menuForms.map((f) => f.value)) {
      if (await panel() !== 'menu') { await js(`document.querySelector('header .menu').focus()`); await page.click('.menu'); }
      await page.click(`[data-form=${form}]`);
      equal(await js(`[...document.querySelectorAll('.formPicker [aria-pressed=true]')].map((b) => b.dataset.form).join()`), form, 'pressed');
      equal(await js(`document.querySelector('#panel').dataset.look || 'panel'`), form, 'look of the panel');
      equal(await js(`[...document.querySelectorAll('#panel [data-entry]')].map((b) => b.dataset.entry).join()`), 'shops,rail,gallery,contact,history', `entries of ${form}`);
      equal(await js(`document.querySelectorAll('#panel .tourBtn').length`), 1, `the tour in ${form}`);
      await js(`document.querySelectorAll('#panel [data-entry]')[2].focus()`); await settle();
      const shown = { panel: `[...document.querySelectorAll('.previewPic img')].findIndex((i) => i.classList.contains('shown'))` }[form] || `[...document.querySelectorAll('#panel [data-entry]')].findIndex((b) => b.classList.contains('on'))`;
      equal(await js(shown), 2, `entry in question in ${form}`);
      // From the title bar the keyboard goes on to the first entry, and Enter opens it.
      await js(`document.querySelector('#panel [data-close]').focus()`); await press('Tab');
      equal(await js(`document.activeElement.dataset.entry`), 'shops', `first stop of the keyboard in ${form}`);
      await press('Enter');
      equal(await panel(), 'shops', `opened from ${form}`);
      equal(await js(`document.querySelector('#panel').dataset.look === undefined && !document.querySelector('.formPicker')`), true, 'the shop list is an ordinary side panel');
      await press('Escape');
      equal(await focused(), 'button.menu', 'focus back on the menu button');
    }
    // The form being tried lasts through a reload and the other language.
    await page.click('.menu'); await page.click('[data-form=line]');
    await visit('/en'); await page.click('.menu');
    equal(await js(`document.querySelector('#panel').dataset.look`), 'line', 'kept after a new page');
    await js(`sessionStorage.setItem('tc-menu-form', 'canopy>line')`);
    await visit('/ka'); await page.click('.menu');
    equal(await js(`document.querySelector('#panel').dataset.look`), data.menuForm, 'dropped when the setting in the admin has changed since');
    await press('Escape');
  });

  await step('6c the forms of the menu on every size of window: nothing sticks out, every word is inside its shape', async () => {
    const bad = [];
    for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1024, 768], [1101, 700], [1440, 900], [1920, 1080]]) {
      for (const locale of ['ka', 'en']) {
        await page.resize(w, h); await visit(`/${locale}`);
        for (const form of ['tower', 'canopy', 'line']) {
          await js(`document.querySelector('#panel').open || document.querySelector('header .menu').click()`);
          await js(`document.querySelector('[data-form=${form}]').click()`);
          await js(`document.getAnimations().forEach((a) => a.finish())`); await settle(60);
          await js(`document.getAnimations().forEach((a) => a.finish())`);
          const found = await js(`(() => {
            const panel = document.querySelector('#panel'), out = [];
            if (panel.scrollWidth > panel.clientWidth) out.push('scrolls sideways');
            for (const el of panel.querySelectorAll('[data-entry] b, [data-entry] em, .tourBtn span, .panelFoot > *, [data-close], .formPicker button')) {
              if (!el.getClientRects().length) continue;
              // Only the panel is scrolled: scrollIntoView would also move a cut text into view inside its button.
              panel.scrollTop += el.getBoundingClientRect().top - innerHeight / 2;
              const owner = el.closest('button, a'), range = document.createRange();
              range.selectNodeContents(el);
              for (const r of range.getClientRects()) {
                if (r.width < 2) continue;
                if (r.left < 0 || r.right > innerWidth) out.push(owner.className + ' leaves the window');
                // The corners of the text, tried as clicks: a clipped or covered corner lands elsewhere.
                for (const [x, y] of [[r.left + 1, r.top + 3], [r.right - 1, r.top + 3], [r.left + 1, r.bottom - 3], [r.right - 1, r.bottom - 3]]) {
                  const hit = document.elementFromPoint(x, y);
                  if (hit?.closest('button, a') !== owner) out.push((owner.dataset.entry || owner.className) + ' "' + el.textContent.slice(0, 20) + '" is cut or under ' + (hit ? hit.tagName + ' ' + (hit.closest('[data-entry], [class]')?.getAttribute('class') || '') : 'nothing'));
                }
              }
            }
            return [...new Set(out)].join('; ');
          })()`);
          if (found) bad.push(`${form} ${w}x${h} ${locale}: ${found}`);
        }
      }
    }
    await page.resize(1440, 900); await visit('/ka');
    assert(!bad.length, bad.join(' | '));
  });

  await step('6d the top bar: the light stands where the visitor is and goes to the section pointed at, whose sign comes down', async () => {
    const move = (x, y) => page.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    const middle = (sel) => js(`(() => { const r = document.querySelector(${q(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    // How far the middle of the light is from the middle of what it should stand under.
    const off = (sel) => js(`(() => { const m = (e) => { const r = e.getBoundingClientRect(); return r.x + r.width / 2; }; return Math.abs(m(document.querySelector('.eaves .light')) - m(document.querySelector(${q(sel)}))); })()`);
    const sign = () => js(`(() => { const s = document.querySelector('.eaves .sign'); return s.dataset.on === undefined ? null : s.innerText.replace(/\\s+/g, ' ').trim(); })()`);
    await page.resize(1440, 900); await move(700, 600); await visit('/ka');
    assert(await off('.eaves .brand') <= 16, 'at the start the light is not at the mark');
    equal(await js(`document.querySelectorAll('header nav [aria-current]').length`), 0, 'no section is current on the first scene');
    for (const [scene, key] of [[2, 'shops'], [3, 'rail'], [4, 'gallery']]) {
      await js(`scrollTo({ top: ${scene} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`); await settle(200);
      equal(await js(`document.querySelector('header nav [aria-current]')?.dataset.open`), key, `current section on scene ${scene}`);
      assert(await off(`header nav [data-open=${key}]`) <= 16, `on scene ${scene} the light is not under ${key}`);
    }
    await js(`scrollTo({ top: 0, behavior: 'instant' })`); await settle(200);
    for (const [key, says] of [['shops', String(data.tenants.length)], ['rail', data.venue.railway.hotline], ['gallery', String(data.gallery.length)], ['contact', data.hours.open]]) {
      await move(...await middle(`header nav [data-open=${key}]`)); await settle(320);
      assert((await sign() || '').includes(says), `the sign of ${key} says ${q(await sign())}`);
      assert(await off(`header nav [data-open=${key}]`) <= 16, `the light did not go to ${key}`);
    }
    // The pointer may go onto the sign; Escape puts it away; leaving does too.
    await move(...await middle('.eaves .sign')); await settle(320);
    assert(await sign(), 'the sign went away under the pointer');
    await press('Escape'); equal(await sign(), null, 'the sign after Escape');
    await move(...await middle('header nav [data-open=rail]')); await settle(320); assert(await sign(), 'no sign on the second visit');
    await move(700, 600); await settle(350); equal(await sign(), null, 'the sign after the pointer left');
    assert(await off('.eaves .brand') <= 16, 'the light did not go back');
    // The keyboard: the sign comes with the focus, Enter opens the section, closing leaves no sign behind.
    await js(`document.querySelector('.eaves .brand').focus()`); await press('Tab');
    equal(await js('document.activeElement.dataset.open'), 'shops', 'the focus after Tab'); assert(await sign(), 'no sign for the keyboard');
    await press('Enter'); equal(await panel(), 'shops', 'panel'); equal(await js(`document.querySelector('header nav [data-open=shops]').getAttribute('aria-current')`), 'page', 'aria-current of the open section');
    await press('Escape'); equal(await panel(), null, 'panel closed'); equal(await sign(), null, 'a sign after the panel closed');
  });

  await step('6e the top bar on every size of window, both languages: nothing overlaps, sticks out or is cut, everything can be clicked', async () => {
    const bad = [];
    for (const [w, h] of [[320, 568], [359, 700], [390, 844], [768, 1024], [844, 390], [899, 700], [900, 700], [1024, 768], [1239, 800], [1240, 800], [1440, 900], [1920, 1080]]) {
      for (const locale of ['ka', 'en']) {
        await page.resize(w, h); await visit(`/${locale}`);
        for (const scene of [0, 2]) {
          await js(`scrollTo({ top: ${scene} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`); await settle(120);
          const found = await js(`(() => {
            const out = [], bar = document.querySelector('header.eaves').getBoundingClientRect();
            if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
            const all = [...document.querySelectorAll('header button, header a')].filter((e) => e.getClientRects().length).map((e) => ({ e, r: e.getBoundingClientRect(), n: e.dataset.open || e.className }));
            all.forEach(({ e, r, n }, i) => {
              if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > bar.bottom) out.push(n + ' leaves the bar');
              if (r.height < 40) out.push(n + ' is only ' + r.height + 'px high');
              if (e.scrollWidth > e.clientWidth + 1) out.push(n + ' cuts its text');
              if (!e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) out.push(n + ' is covered');
              for (const o of all.slice(i + 1)) if (r.left < o.r.right - 1 && o.r.left < r.right - 1) out.push(n + ' overlaps ' + o.n);
            });
            const light = document.querySelector('.eaves .light').getBoundingClientRect();
            if (light.left < 0 || light.right > innerWidth || light.width < 40) out.push('the light is at ' + light.left + ' to ' + light.right);
            const title = [...document.querySelectorAll('.scene:not([inert]) article > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.height);
            if (title.some((r) => r.top < bar.bottom)) out.push('covers the words of the scene');
            return [...new Set(out)].join('; ');
          })()`);
          if (found) bad.push(`${w}x${h} ${locale} scene ${scene}: ${found}`);
        }
      }
    }
    await page.resize(1440, 900); await visit('/ka');
    assert(!bad.length, bad.join(' | '));
  });

  for (const form of ['storeys', 'cards']) await step(`9b ${form}: the blocks of the scenes on every size of window, both languages: nothing overlaps, sticks out or is cut, everything can be pressed`, async () => {
    const bad = [];
    scratch.setScenes(form); await visit('/ka');
    equal(await js(`document.querySelector('#stage').dataset.form`), form, 'form of the blocks');
    for (const [w, h] of [[320, 568], [320, 640], [360, 740], [390, 844], [667, 375], [768, 1024], [844, 390], [1024, 650], [1024, 768], [1366, 700], [1440, 900], [1920, 1080]]) {
      for (const locale of ['ka', 'en']) {
        await page.resize(w, h); await visit(`/${locale}`);
        for (const scene of [0, 1, 2, 3, 4]) {
          await js(`scrollTo({ top: ${scene} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`); await settle(120);
          const found = await js(BLOCKS(form === 'cards' ? 26.5 : 39.5));
          if (found) bad.push(`${w}x${h} ${locale} scene ${scene}: ${found}`);
        }
      }
    }
    await page.resize(1440, 900); await visit('/ka');
    assert(!bad.length, bad.join(' | '));
  });

  await step('10 history: the year buttons, and "History" in the menu lands on the timeline', async () => {
    await page.click('.menu');
    await page.click('[data-history]'); await settle(300);
    equal(await panel(), null, 'menu closed');
    equal(await js(`+document.querySelector('#stage').dataset.scene`), 4, 'last scene');
    equal(await js(`document.activeElement.matches('.timeline [data-year][aria-pressed=true]')`), true, 'focus on the year in view');
    await page.click('.timeline [data-year="1"]');
    equal(await js(`document.querySelector('.timeline p').textContent`), data.timeline[1].text, 'text of the picked year');
    equal(await js(`[...document.querySelectorAll('.timeline [data-year]')].map((b) => b.getAttribute('aria-pressed')).join()`), data.timeline.map((d, i) => String(i === 1)).join(), 'pressed year');
  });

  await step('11 category shortcut on the shops scene opens the list filtered', async () => {
    await js(`scrollTo({ top: 2 * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`); await settle(250);
    const slug = await js(`document.querySelector('.browse button').dataset.category`);
    await page.click('.browse button');
    equal(await panel(), 'shops', 'panel');
    equal(await where(), `/ka/shops/category/${slug}`, 'address');
    equal(await js(`document.querySelector('#panel select').value`), slug, 'category');
    await press('Escape');
  });

  await step('12 the 3D tour opens from the page and from the menu, closes the panel first, and Escape leaves it', async () => {
    await js(`scrollTo({ top: 0, behavior: 'instant' })`); await settle(250);
    await page.click('#stage .tourBtn'); await page.sleep(900);
    equal(await js(`document.querySelector('#tour').open`), true, 'tour open');
    // The first frame of tour 1.0 takes as long as the graphics card needs; it must come, not come within a second.
    const asked = Date.now();
    await page.waitFor(`!!document.querySelector('#tour canvas').dataset.position`, { timeout: 30000, label: 'the tour drew a frame' });
    console.log(`     first frame of the tour ${((Date.now() - asked) / 1000 + 0.9).toFixed(1)} s after the click`);
    await press('ArrowRight');
    equal(await js(`+document.querySelector('#stage').dataset.scene`), 0, 'page keys are off while the tour is open');
    await press('Escape');
    equal(await js(`document.querySelector('#tour').open`), false, 'tour closed');
    await page.click('.menu');
    await page.click('#panel .tourBtn'); await page.sleep(700);
    equal(await js(`document.querySelector('#tour').open && !document.querySelector('#panel').open`), true, 'from the menu: panel closed, tour open');
    await settle(200);
    equal(await where(), '/ka', 'address');
    await press('Escape');
    equal(await panel(), null, 'the panel does not come back');
  });

  await step('13 English: the same addresses under /en, and the links between the languages', async () => {
    await visit('/en/shops');
    equal(await panel(), 'shops', 'panel');
    equal(await js('document.documentElement.lang'), 'en', 'language of the page');
    equal(await langHref(), '/ka/shops', 'language link');
    await page.click('.bar [data-open=menu]');
    equal(await js(`document.querySelector('.panelFoot .langLink').getAttribute('href')`), '/ka', 'language link in the menu');
    await press('Escape');
  });

  await step('14 phone width: panels fit the screen and the page is not wider than it', async () => {
    await page.resize(390, 844);
    for (const p of ['/ka', '/ka/shops', `/ka/shops/${first.slug}`, '/ka/gallery', '/ka/contact', '/ka/station']) {
      await visit(p);
      const over = await js('document.documentElement.scrollWidth - innerWidth');
      assert(over <= 0, `${p}: the page is ${over}px wider than the screen`);
      const wide = await js(`(() => { const d = document.querySelector('#panel'); return d.open ? d.scrollWidth - d.clientWidth : 0; })()`);
      assert(wide <= 1, `${p}: the panel scrolls sideways by ${wide}px`);
    }
    await page.resize(1440, 900);
  });
} finally {
  await page.close();
  await scratch.stop();
  fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} steps passed.${bad.length ? ` Screenshots: ${shots}` : ''}`);
process.exit(bad.length ? 1 : 0);
