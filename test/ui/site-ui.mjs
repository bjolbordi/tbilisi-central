// End-to-end check in real browsers (needs Chrome): a change made in the admin must reach the
// public site, and nothing unconfirmed may reach it.
//
//   node test/ui/site-ui.mjs [--shots <dir>]
//
// Two separate browsers are used: one signed in to the admin, and a "visitor" with no cookies at
// all. The server is a scratch one (database in memory, see scratch.mjs) in strict mode, which is
// how `npm start` runs: only published and confirmed records are public.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch } from './cdp.mjs';
import { startScratch } from './scratch.mjs';

const arg = (name, fallback = null) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? fallback : process.argv[i + 1]; };
const shots = arg('shots', path.join(os.tmpdir(), 'tc-site-shots'));
fs.mkdirSync(shots, { recursive: true });

const scratch = await startScratch();
const BASE = scratch.url;
const owner = scratch.accounts.find((a) => a.role === 'owner');
const adminDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-site-admin-'));
const visitorDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-site-visitor-'));
const admin = await launch({ profileDir: adminDir, width: 1440, height: 900 });
const visitor = await launch({ profileDir: visitorDir, width: 1440, height: 900 });

// A small valid PNG, made here so that the test needs no fixture file.
function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// How many clearly different colours a screenshot holds (sampled on a grid). A WebGL canvas cannot
// be read back from the page once the frame is on screen, so the 3D tour is judged from the picture
// the browser hands over: a drawn scene has hundreds of colours, an empty canvas a handful.
function colourCount(pngBuffer) {
  let at = 8, width = 0, height = 0, type = 0;
  const parts = [];
  while (at < pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(at);
    const name = pngBuffer.toString('latin1', at + 4, at + 8);
    const data = pngBuffer.subarray(at + 8, at + 8 + len);
    if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]; }
    if (name === 'IDAT') parts.push(data);
    at += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const line = width * bpp;
  const rows = [];
  let prev = Buffer.alloc(line);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    const cur = Buffer.from(raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1)));
    for (let i = 0; i < line; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let add = 0;
      if (filter === 1) add = a; else if (filter === 2) add = b; else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = (cur[i] + add) & 255;
    }
    rows.push(cur);
    prev = cur;
  }
  const seen = new Set();
  for (let y = 0; y < height; y += 6) for (let x = 0; x < width; x += 6) seen.add(`${rows[y][x * bpp] >> 4},${rows[y][x * bpp + 1] >> 4},${rows[y][x * bpp + 2] >> 4}`);
  return seen.size;
}

const results = [];
async function step(name, fn) {
  for (const p of [admin, visitor]) p.problems.length = 0;
  try {
    await fn();
    const noise = [...admin.problems.map((x) => `admin browser: ${x}`), ...visitor.problems.map((x) => `visitor browser: ${x}`)];
    if (noise.length) { results.push({ name, ok: false, error: noise.join(' | ') }); console.log(`WARN ${name}  [${noise.join(' | ')}]`); } else { results.push({ name, ok: true }); console.log(`ok   ${name}`); }
  } catch (err) {
    results.push({ name, ok: false, error: String(err.message || err) });
    console.log(`FAIL ${name}: ${String(err.message || err).slice(0, 500)}`);
    try { await admin.shot(path.join(shots, `fail-admin-${results.length}.png`)); await visitor.shot(path.join(shots, `fail-visitor-${results.length}.png`)); } catch { /* the browser is gone */ }
  }
}
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const q = (s) => JSON.stringify(s);

// ----- the admin side
const aHash = (h) => admin.eval(`(location.hash = ${q(h)}, true)`);
const aApi = (url) => admin.eval(`fetch(${q(url)}, { credentials: 'same-origin' }).then((r) => r.json())`);
const noToasts = () => admin.eval(`(document.querySelectorAll('.toast').forEach((t) => t.remove()), true)`);
const toastText = () => admin.waitFor(`document.querySelector('.toast')?.innerText`, { label: 'a toast' });
const save = async () => { await noToasts(); await admin.click('.edit-bar .btn', { text: 'შენახვა' }); return toastText(); };
async function publish() {
  await noToasts();
  await admin.click('.edit-bar .btn', { text: 'გამოქვეყნება' });
  await admin.waitFor(`(document.querySelector('.edit-bar .pill')?.innerText.includes('გამოქვეყნებულია') && !document.querySelector('.edit-bar .pill')?.innerText.includes('ცვლილ')) || !!document.querySelector('.notice-box.is-bad')`, { label: 'published, or a list of problems' });
  const problems = await admin.eval(`document.querySelector('.notice-box.is-bad')?.innerText || ''`);
  assert(!problems, `publish refused: ${problems}`);
}
async function openGlobal(key) {
  await aHash(`#/g/${key}`);
  await admin.waitFor(`!!document.querySelector('.form') && location.hash === ${q(`#/g/${key}`)}`, { label: `the ${key} form` });
  await admin.sleep(250);
}
async function openTenant(name) {
  await aHash('#/c/tenants');
  await admin.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
  await admin.fill('.toolbar .search input', name);
  await admin.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`, { label: `search narrows to ${name}` });
  await admin.click('.table tbody tr');
  await admin.waitFor(`!!document.querySelector('.edit-bar') && !!document.querySelector('.form')`, { label: 'the editor' });
}

// ----- the visitor side
async function visit(pathname, ready = `document.querySelectorAll('#copy .scene').length > 0`) {
  await visitor.goto(BASE + pathname);
  await visitor.waitFor(`document.readyState === 'complete' && (${ready})`, { label: `${pathname} is drawn` });
  await visitor.sleep(350);
}
const vText = (sel) => visitor.eval(`(document.querySelector(${q(sel)})?.innerText || '')`);
const vCount = (sel) => visitor.eval(`document.querySelectorAll(${q(sel)}).length`);
const status = (pathname) => visitor.eval(`fetch(${q(pathname)}, { redirect: 'manual' }).then((r) => r.status)`);
const source = (pathname) => visitor.eval(`fetch(${q(pathname)}, { cache: 'no-store' }).then((r) => r.text())`);
const cards = () => visitor.eval(`[...document.querySelectorAll('#results details summary')].map((s) => s.innerText.replace(/\\s+/g, ' ').trim())`);
const openCard = () => visitor.eval(`(document.querySelector('#results details[open] .record')?.innerText || '').replace(/\\s+/g, ' ')`);
const shopsReady = `!!document.querySelector('#sheet input[type=search]')`;
const noOverflow = async (where) => {
  const over = await visitor.eval(`document.documentElement.scrollWidth - innerWidth`);
  assert(over <= 0, `${where}: the page is ${over}px wider than the screen`);
};

try {
  // ------------------------------------------------------------------ before any change
  await step('1 visitor: home page in Georgian, five scenes, not open to search engines on a local address', async () => {
    await visit('/ka');
    assert((await vCount('#copy .scene')) === 5, 'five scenes expected');
    assert((await vText('h1')).trim() === 'თბილისი ცენტრალი', `h1 is "${await vText('h1')}"`);
    assert((await visitor.eval(`document.documentElement.lang`)) === 'ka', 'html lang is not ka');
    assert(/noindex/.test(await visitor.eval(`document.querySelector('meta[name=robots]')?.content || ''`)), 'a local address must not be indexable');
    await visitor.shot(path.join(shots, '01-home.png'));
  });

  await step('2 visitor: strict mode shows no unconfirmed shop, and its address answers 404', async () => {
    await visit('/ka/shops', shopsReady);
    assert((await vCount('#results details')) === 0, 'an unconfirmed shop is shown');
    assert((await vText('#sheet')).includes('მაღაზიების სია ახლდება'), 'the "list is being updated" text is missing');
    assert((await status('/ka/shops/zoommer')) === 404, 'an unpublished shop has a page');
    const map = await source('/sitemap.xml');
    assert(!map.includes('/shops/zoommer'), 'an unpublished shop is in the sitemap');
    await visitor.shot(path.join(shots, '02-shops-empty.png'));
    visitor.problems.length = 0; // the 404 asked for above is logged by the browser
  });

  await step('3 visitor: ?preview=1 without a staff session shows nothing extra', async () => {
    await visit('/ka/shops?preview=1', shopsReady);
    assert((await vCount('#results details')) === 0, 'a visitor saw drafts through ?preview=1');
    const data = await visitor.eval(`fetch('/api/public/landing?locale=ka&preview=1').then((r) => r.json())`);
    assert(data.tenants.length === 0, 'the public API gave drafts to a visitor');
  });

  // ------------------------------------------------------------------ sign in
  await step('4 admin: owner signs in', async () => {
    await admin.goto(`${BASE}/admin/`);
    await admin.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form' });
    await admin.fill('.auth-card input[type=email]', owner.email);
    await admin.fill('.auth-card input[type=password]', owner.password);
    await admin.click('.auth-card button[type=submit]');
    await admin.waitFor(`!!document.querySelector('.shell .hero')`, { label: 'the dashboard' });
  });

  await step('5 staff preview: the signed-in owner sees all 24 current drafts on the site with ?preview=1, marked no-store and noindex', async () => {
    const data = await aApi('/api/public/landing?locale=ka&preview=1');
    assert(data.tenants.length === 24, `staff preview has ${data.tenants.length} tenants`);
    const head = await admin.eval(`fetch('/ka/shops?preview=1', { credentials: 'same-origin' }).then((r) => [r.status, r.headers.get('cache-control'), r.headers.get('x-robots-tag')].join(' | '))`);
    assert(/^200 \| .*no-store.* \| .*noindex/.test(head), `preview page headers: ${head}`);
  });

  // ------------------------------------------------------------------ home page texts
  await step('6 home scene title: changed in the admin, shown on the Georgian site, English untouched', async () => {
    await openGlobal('home');
    await admin.fill('[data-path="centre.title"] input', 'სატესტო ცენტრი');
    await save();
    await visit('/ka');
    assert((await vText('h1')).trim() === 'სატესტო ცენტრი', `h1 is "${await vText('h1')}"`);
    await visitor.shot(path.join(shots, '03-home-changed.png'));
    await visit('/en');
    assert((await vText('h1')).trim() === 'Tbilisi Central', `the English h1 is "${await vText('h1')}"`);
  });

  await step('7 English text: changed side by side in the admin, shown on /en only', async () => {
    await admin.click('.langbar .switch input');
    await admin.waitFor(`document.querySelectorAll('.pair').length > 0`, { label: 'paired fields' });
    await admin.fill('[data-path="centre.title"] input', 'Test Centre', { index: 1 });
    await save();
    await visit('/en');
    assert((await vText('h1')).trim() === 'Test Centre', `the English h1 is "${await vText('h1')}"`);
    assert((await visitor.eval(`document.documentElement.lang`)) === 'en', 'html lang is not en');
    await visit('/ka');
    assert((await vText('h1')).trim() === 'სატესტო ცენტრი', 'the Georgian h1 changed with the English one');
    // Leaving the side by side view keeps the form on the language just edited, so go back to Georgian.
    await admin.click('.langbar .switch input');
    await admin.click('.langbar .seg button', { text: 'KA' });
    await admin.waitFor(`document.querySelector('.langbar .seg button.is-on')?.innerText === 'KA' && document.querySelectorAll('.pair').length === 0`, { label: 'the form back on Georgian' });
  });

  await step('8 text typed by staff is shown as text, never run as code', async () => {
    const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';
    await openGlobal('home');
    await admin.fill('[data-path="centre.text"] textarea', evil);
    const msg = await save();
    await visit('/ka');
    const shown = await visitor.eval(`document.querySelector('#copy .scene p').textContent`);
    assert(shown.includes('<img src=x onerror='), `the text is not shown literally (admin said "${msg}", the page shows "${shown}")`);
    assert((await visitor.eval(`typeof window.__pwned`)) === 'undefined', 'staff text ran as code');
    assert((await visitor.eval(`document.querySelectorAll('#copy img[src="x"]').length`)) === 0, 'staff text became an element');
    const html = await source('/ka');
    assert(!html.includes('<img src=x onerror'), 'the page source carries the raw markup');
    await admin.fill('[data-path="centre.text"] textarea', 'სავაჭრო ცენტრი და რკინიგზის სადგური');
    await save();
  });

  // ------------------------------------------------------------------ a shop, from draft to public
  await step('9 shop: confirm on a sufficient basis and publish, it appears on the site', async () => {
    await openTenant('Zoommer');
    await admin.click('.tab', { text: 'დადასტურება' });
    await admin.click('.group-head .btn', { text: 'დავადასტურე დღეს' });
    await admin.fill('[data-path="verification.basis"] select', 'owner');
    await save();
    await publish();
    await visit('/ka/shops', `document.querySelectorAll('#results details').length > 0`);
    const list = await cards();
    assert(list.length === 1 && list[0].includes('Zoommer'), `the shop list is ${JSON.stringify(list)}`);
    assert((await vText('#sheet')).includes('სიაში მხოლოდ ცენტრის მიერ დადასტურებული ობიექტებია'), 'the "confirmed only" note is missing');
    assert((await status('/ka/shops/zoommer')) === 200, 'the shop page is missing');
    const html = await source('/ka/shops/zoommer');
    assert(/"@type":"Store"/.test(html) && html.includes('Zoommer'), 'the shop page has no Store structured data');
    assert((await source('/sitemap.xml')).includes('/ka/shops/zoommer'), 'the published shop is not in the sitemap');
  });

  await step('10 shop card: no floor and no shop phone without a confirmed basis of their own; unconfirmed hours carry a caveat', async () => {
    await visit('/ka/shops/zoommer', `!!document.querySelector('#results details[open]')`);
    const card = await openCard();
    assert(card.includes('Zoommer') || (await cards())[0].includes('Zoommer'), 'the card did not open');
    assert(!/სართული/.test(card), `a floor is shown without confirmation: ${card}`);
    assert(card.includes('10:00') && card.includes('ბრენდის წყაროს მიხედვით, დასაზუსტებელია'), `hours from the brand's site are shown without the caveat: ${card}`);
    // The card always ends with the centre's own phone; the shop's phone must not be there yet.
    const phones = await visitor.eval(`[...document.querySelectorAll('#results details[open] a[href^="tel:"]')].map((a) => a.innerText.replace(/\\s+/g, ' ').trim())`);
    assert(phones.length === 1 && phones[0].startsWith('ცენტრი'), `phones on the card before the contact is confirmed: ${JSON.stringify(phones)}`);
    assert((await visitor.eval(`document.title`)).includes('Zoommer'), 'the page title does not name the shop');
    await visitor.shot(path.join(shots, '04-shop-card.png'));
  });

  await step('11 shop phone and hours: give each a confirmed basis, publish, the phone appears and the caveat goes', async () => {
    await admin.click('.tab', { text: 'ძირითადი' });
    await admin.fill('[data-path="contactBasis"] select', 'owner');
    await admin.click('.tab', { text: 'საათები' });
    await admin.fill('[data-path="hoursBasis"] select', 'owner');
    await admin.click('.tab', { text: 'ძირითადი' });
    await admin.fill('[data-path="tagline"] input', 'სატესტო აღწერა');
    await save();
    // Saved but not yet published: the visitor must still see the old card.
    await visit('/ka/shops/zoommer', `!!document.querySelector('#results details[open]')`);
    assert(!(await cards())[0].includes('სატესტო აღწერა'), 'a saved but unpublished change reached the site');
    await publish();
    await visit('/ka/shops/zoommer', `!!document.querySelector('#results details[open]')`);
    assert((await cards())[0].includes('სატესტო აღწერა'), `the new summary is not on the card: ${(await cards())[0]}`);
    const phones = await visitor.eval(`[...document.querySelectorAll('#results details[open] a[href^="tel:"]')].map((a) => a.innerText.replace(/\\s+/g, ' ').trim())`);
    assert(phones.length === 2 && !phones[0].startsWith('ცენტრი'), `phones on the card after the contact is confirmed: ${JSON.stringify(phones)}`);
    const card = await openCard();
    assert(card.includes('10:00') && !card.includes('დასაზუსტებელია'), `confirmed hours still carry the caveat: ${card}`);
  });

  await step('12 shop search on the site finds the published shop, also by a Georgian spelling', async () => {
    await visit('/ka/shops', `document.querySelectorAll('#results details').length > 0`);
    await visitor.fill('#sheet input[type=search]', 'ზუმერი');
    await visitor.sleep(250);
    assert((await vCount('#results details')) === 1, 'the Georgian spelling did not find Zoommer');
    await visitor.fill('#sheet input[type=search]', 'qqqq');
    await visitor.sleep(250);
    assert((await vCount('#results details')) === 0 && (await vText('#results')).includes('ვერ მოიძებნა'), `no "nothing found" answer: ${await vText('#results')}`);
  });

  // ------------------------------------------------------------------ photos
  await step('13 photo: upload in the admin, set as the first scene, the site shows the new file', async () => {
    const file = path.join(adminDir, 'test-photo.png');
    fs.writeFileSync(file, png(640, 400, [255, 218, 97]));
    await openGlobal('home');
    await admin.click('[data-path="centre.image"] .btn', { text: 'შეცვლა' });
    await admin.waitFor(`!!document.querySelector('.modal .drop input[type=file]') && document.querySelectorAll('.modal .media-card').length > 0`, { label: 'the media library' });
    await admin.eval(`(window.__cards = [...document.querySelectorAll('.modal .media-card img')].map((c) => c.getAttribute('src')), true)`);
    const { root } = await admin.cmd('DOM.getDocument', { depth: 0 });
    const { nodeId } = await admin.cmd('DOM.querySelector', { nodeId: root.nodeId, selector: '.modal .drop input[type=file]' });
    await admin.cmd('DOM.setFileInputFiles', { files: [file], nodeId });
    const fresh = `[...document.querySelectorAll('.modal .media-card')].find((c) => { const s = c.querySelector('img')?.getAttribute('src'); return s && s.startsWith('/media/') && !window.__cards.includes(s); })`;
    await admin.waitFor(`!!${fresh}`, { label: 'the uploaded photo in the library' });
    await admin.eval(`(${fresh}.click(), true)`);
    await admin.waitFor(`!document.querySelector('.modal')`, { label: 'the library closes' });
    await save();
    await visit('/ka');
    await visitor.sleep(600);
    const src = await visitor.eval(`fetch('/api/public/landing?locale=ka').then((r) => r.json()).then((d) => d.scenes[0].img.src)`);
    assert(src.startsWith('/media/'), `the first scene still uses ${src}`);
    const loaded = await visitor.eval(`new Promise((res) => { const i = new Image(); i.onload = () => res(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => res('error'); i.src = ${q('')} + ${q(src)}; })`);
    assert(loaded === '640x400', `the uploaded photo did not load for the visitor: ${loaded}`);
    const onPage = await visitor.eval(`[...document.querySelectorAll('img')].some((i) => i.getAttribute('src') === ${q(src)}) || [...document.querySelectorAll('*')].some((e) => getComputedStyle(e).backgroundImage.includes(${q(src)}))`);
    assert(onPage, 'the page does not draw the uploaded photo');
    await visitor.shot(path.join(shots, '05-home-new-photo.png'));
  });

  // ------------------------------------------------------------------ wording, contacts, hours
  await step('14 site wording: a menu label changed in the admin is the label on the site', async () => {
    await aHash('#/strings');
    await admin.waitFor(`document.querySelectorAll('.str-row').length > 20`);
    await admin.fill('.str-row[data-key="nav.shops"] textarea', 'ბრენდები');
    await noToasts();
    await admin.click('.edit-bar .btn', { text: 'შენახვა' });
    await toastText();
    await visit('/ka');
    const nav = await visitor.eval(`[...document.querySelectorAll('header nav button, header nav a')].map((b) => b.textContent.trim())`);
    assert(nav.includes('ბრენდები') && !nav.includes('მაღაზიები'), `the menu is ${JSON.stringify(nav)}`);
    await visit('/en');
    const navEn = await visitor.eval(`[...document.querySelectorAll('header nav button, header nav a')].map((b) => b.textContent.trim())`);
    assert(navEn.includes('Shops'), `the English menu is ${JSON.stringify(navEn)}`);
  });

  await step('15 address: the street changed in the admin is on the contact panel', async () => {
    await openGlobal('venue');
    await admin.fill('[data-path="street"] input', 'სატესტო ქუჩა 7');
    await save();
    await visit('/ka/contact', `!!document.querySelector('.addressArt')`);
    assert((await vText('.addressArt')).includes('სატესტო ქუჩა 7'), `the address block is "${await vText('.addressArt')}"`);
    await visitor.shot(path.join(shots, '06-contact.png'));
  });

  await step('16 centre hours: closing time changed in the admin, the contact panel follows; unconfirmed hours carry the caveat', async () => {
    await aHash('#/c/schedules');
    await admin.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`);
    await admin.click('.table tbody tr');
    await admin.waitFor(`document.querySelectorAll('.hours-row').length === 7`, { label: 'seven day rows' });
    await admin.eval(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; document.querySelectorAll('.hours-row').forEach((r) => { const i = r.querySelectorAll('.input-time')[1]; set.call(i, '21:00'); i.dispatchEvent(new Event('change', { bubbles: true })); }); return true; })()`);
    await save();
    await visit('/ka/contact', `!!document.querySelector('.addressArt')`);
    const sheet = await vText('#sheet');
    assert(sheet.includes('21:00') && !sheet.includes('22:00'), `the contact panel does not show the new closing time: ${sheet.replace(/\s+/g, ' ').slice(0, 300)}`);
    assert(sheet.includes('საათები დასადასტურებელია'), 'unconfirmed hours are shown without the caveat');
  });

  // ------------------------------------------------------------------ notices
  await step('17 notice: published in the admin, shown on the station panel; taken down, gone', async () => {
    await aHash('#/c/notices');
    await admin.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`, { label: 'the seeded notice' });
    await admin.click('.table tbody tr');
    await admin.waitFor(`!!document.querySelector('.edit-bar') && !!document.querySelector('.form')`);
    const noticeText = await admin.eval(`document.querySelector('[data-path="text"] textarea, [data-path="text"] input').value`);
    const doc = await aApi(`/api/admin/c/notices/${(await admin.eval('location.hash')).split('/').pop()}`);
    await visit('/ka/station', `!!document.querySelector('#sheet')`);
    assert(!(await vText('#sheet')).includes(noticeText), 'a draft notice is on the site');
    await publish();
    const place = (doc.data.placements || [])[0];
    const where = { station: '/ka/station', 'getting-here': '/ka/contact', directory: '/ka/shops', site: '/ka' }[place] || '/ka/station';
    await visit(where, `!!document.querySelector('.notice')`);
    assert((await vText('body')).includes(noticeText.slice(0, 30)), `the published notice (${place}) is not on ${where}`);
    await visitor.shot(path.join(shots, '07-notice.png'));
    await admin.click('.edit-bar .btn-icon');
    await admin.waitFor(`!!document.querySelector('.menu')`);
    await admin.click('.menu .menu-item', { text: 'საიტიდან მოხსნა' });
    await admin.waitFor(`!!document.querySelector('.modal')`, { label: 'the question before taking it off the site' });
    await admin.click('.modal-foot .btn', { text: 'საიტიდან მოხსნა' });
    await admin.waitFor(`!document.querySelector('.edit-bar .pill')?.innerText.includes('გამოქვეყნებულია')`, { label: 'no longer published' });
    await visit(where, `!!document.querySelector('#sheet') || document.querySelectorAll('#copy .scene').length > 0`);
    assert(!(await vText('body')).includes(noticeText.slice(0, 30)), 'the notice stayed on the site after it was taken down');
  });

  // ------------------------------------------------------------------ other panels, tour, phone
  await step('18 visitor: station, gallery and menu panels open from their own addresses', async () => {
    await visit('/ka/station', `!!document.querySelector('#sheet img')`);
    assert((await visitor.eval(`document.title`)).length > 5, 'no title on the station page');
    await visit('/ka/gallery', `!!document.querySelector('#picture img')`);
    assert(/01\s*\/\s*16/.test(await vText('#counter')), `the gallery counter is "${await vText('#counter')}"`);
    await visit('/ka');
    await visitor.click('header .menu');
    await visitor.waitFor(`!!document.querySelector('#panel [data-entry]')`, { label: 'the menu' });
    assert(await visitor.eval(`!!document.querySelector('#sheet a[href="/en"]')`), 'the menu has no link to the English site');
    await visitor.shot(path.join(shots, '08-menu.png'));
  });

  await step('19 visitor: the 3D tour opens and draws', async () => {
    await visitor.eval(`(document.querySelector('#sheet [data-tour]').click(), true)`);
    await visitor.waitFor(`document.querySelector('#tour').open`, { label: 'the tour dialog' });
    await visitor.waitFor(`document.querySelector('#tour').dataset.state === 'ready' && !!document.querySelector('#tour canvas').dataset.position`, { timeout: 30000, label: 'the station of the tour' });
    await visitor.sleep(900);
    const state = await visitor.eval(`({ zone: document.querySelector('#zone').textContent, w: document.querySelector('#tour canvas').width, h: document.querySelector('#tour canvas').height })`);
    assert(state.zone.trim().length > 0 && state.w > 300 && state.h > 300, `tour state: ${JSON.stringify(state)}`);
    assert(await visitor.eval(`!!document.querySelector('#tour canvas').dataset.position`), 'the tour did not report a position: WebGL did not start');
    const picture = await visitor.shot(path.join(shots, '09-tour.png'));
    const colours = colourCount(fs.readFileSync(picture));
    assert(colours > 150, `the tour picture looks empty (${colours} colours)`);
    assert((await vText('#tour')).includes('პირობითი მოდელი'), 'the tour is not marked as an illustrative model');
    await visitor.key('Escape');
  });

  await step('19b 3D tour version: chosen in the admin, the site loads that version; switched off, the tour is gone; back on', async () => {
    const tourTab = async () => {
      await openGlobal('home');
      await admin.click('.tabs [role=tab]', { text: 'გალერეა და მენიუ' });
      await admin.waitFor(`!!document.querySelector('[data-path="tourVersion"] select')`, { label: 'the tour version field' });
    };
    const choose = (value) => admin.eval(`(() => { const el = document.querySelector('[data-path="tourVersion"] select'); el.value = ${q(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; })()`);
    const onSite = () => visitor.eval(`({
      scripts: [...document.querySelectorAll('script[src]')].map((s) => new URL(s.src).pathname).filter((p) => /tour/.test(p) && !p.endsWith('tour-host.js')),
      dialog: !!document.querySelector('#tour'), veil: !!document.querySelector('#veil'), buttons: document.querySelectorAll('[data-tour]').length })`);

    await tourTab();
    const offered = await admin.eval(`[...document.querySelectorAll('[data-path="tourVersion"] select option')].map((o) => o.value).filter(Boolean)`);
    assert(offered.join() === '1.0,0.13,0.9', `versions offered: ${offered.join()}`);
    assert(await admin.eval(`document.querySelector('[data-path="tourVersion"] select').value`) === '1.0', 'the form does not start on 1.0');
    assert((await onSite()).scripts.join() === '/static/tours/1.0/tour.js', 'the site was not showing tour 1.0');

    await choose('0.9');
    await save();
    await visit('/ka');
    let now = await onSite();
    assert(now.scripts.join() === '/static/tour.js' && now.dialog && !now.veil && now.buttons > 0, `after choosing 0.9: ${JSON.stringify(now)}`);
    await visitor.eval(`(document.querySelector('[data-tour]').click(), true)`);
    await visitor.waitFor(`document.querySelector('#tour').open && !!document.querySelector('#tour canvas').dataset.position`, { label: 'tour 0.9 drawing' });
    await visitor.key('Escape');

    await tourTab();
    await admin.click('[data-path="tourEnabled"] .switch input');
    await save();
    await visit('/ka');
    now = await onSite();
    assert(now.scripts.length === 0 && !now.dialog && now.buttons === 0, `with the tour off: ${JSON.stringify(now)}`);

    await tourTab();
    await admin.click('[data-path="tourEnabled"] .switch input');
    await choose('0.13');
    await save();
    await visit('/ka');
    now = await onSite();
    assert(now.scripts.includes('/static/tours/0.13/tour.js') && !now.scripts.includes('/static/tour.js') && now.dialog && now.veil && now.buttons > 0, `with 0.13: ${JSON.stringify(now)}`);
    await visitor.eval(`(document.querySelector('[data-tour]').click(), true)`);
    await visitor.waitFor(`document.querySelector('#tour').open && !!document.querySelector('#tour canvas').dataset.position`, { label: 'tour 0.13 drawing' });
    await visitor.key('Escape');

    await tourTab();
    await choose('1.0');
    await save();
    await visit('/ka');
    now = await onSite();
    assert(now.scripts.join() === '/static/tours/1.0/tour.js' && now.dialog && now.buttons > 0, `back on 1.0: ${JSON.stringify(now)}`);
    await visitor.eval(`(document.querySelector('[data-tour]').click(), true)`);
    await visitor.waitFor(`document.querySelector('#tour').open && document.querySelector('#tour').dataset.state === 'ready' && !!document.querySelector('#tour canvas').dataset.position`, { timeout: 30000, label: 'tour 1.0 drawing' });
    await visitor.key('Escape');
    await visitor.sleep(200);
  });

  await step('19c top bar: the earlier form chosen in the admin is on the site; then the eaves again', async () => {
    for (const [value, eaves] of [['bar', false], ['eaves', true]]) {
      await openGlobal('home');
      await admin.click('.tabs [role=tab]', { text: 'გალერეა და მენიუ' });
      await admin.waitFor(`!!document.querySelector('[data-path="headerForm"] select')`, { label: 'the top bar field' });
      await admin.fill('[data-path="headerForm"] select', value);
      await save();
      await visit('/ka');
      assert((await visitor.eval(`!!document.querySelector('header.eaves')`)) === eaves, `with "${value}" chosen the bar is ${await visitor.eval(`document.querySelector('header').className`)}`);
      assert((await vCount('header nav button')) === 4, 'the sections are missing');
    }
  });

  await step('19d blocks on scroll: the earlier cards are the default; the storeys chosen in the admin are on the site, then the cards again', async () => {
    await visit('/ka');
    assert((await visitor.eval(`document.querySelector('#stage').dataset.form`)) === 'cards', 'the cards are not the default');
    for (const [value, was] of [['storeys', 'cards'], ['cards', 'storeys']]) {
      await openGlobal('home');
      await admin.click('.tabs [role=tab]', { text: 'გალერეა და მენიუ' });
      await admin.waitFor(`!!document.querySelector('[data-path="sceneForm"] select')`, { label: 'the field for the blocks' });
      const chosen = await admin.eval(`document.querySelector('[data-path="sceneForm"] select').value`);
      assert(chosen === was, `the admin shows "${chosen}", the site "${was}"`);
      await admin.fill('[data-path="sceneForm"] select', value);
      await save();
      await visit('/ka');
      assert((await visitor.eval(`document.querySelector('#stage').dataset.form`)) === value, `"${value}" chosen, not shown`);
      for (let i = 0; i < 5; i += 1) {
        await visitor.eval(`scrollTo({ top: ${i} * (document.querySelector('main').offsetHeight - innerHeight) / 4, behavior: 'instant' })`);
        await visitor.sleep(120);
        assert(await visitor.eval(`document.querySelector('.s${i}').inert === false && getComputedStyle(document.querySelector('.s${i}')).visibility === 'visible' && +getComputedStyle(document.querySelector('.s${i}')).opacity === 1`), `${value}: scene ${i} is not in view`);
      }
      assert((await vCount('.browse [data-category]')) === 3 && (await vCount('.timeline [data-year]')) === 3, `${value}: blocks are missing`);
    }
  });

  await step('20 phone (390 wide): home, shop address, contact and English menu fit the screen', async () => {
    await visitor.resize(390, 844);
    await visit('/ka');
    await noOverflow('home');
    await visitor.shot(path.join(shots, '10-phone-home.png'));
    await visit('/ka/shops/zoommer', `!!document.querySelector('#results details[open]')`);
    await noOverflow('shop');
    await visitor.shot(path.join(shots, '11-phone-shop.png'));
    await visit('/ka/contact', `!!document.querySelector('.addressArt')`);
    await noOverflow('contact');
    await visit('/en');
    await visitor.click('header .menu');
    await visitor.waitFor(`!!document.querySelector('#panel [data-entry]')`, { label: 'the menu' });
    await noOverflow('menu');
    assert(await visitor.eval(`!!document.querySelector('#sheet a[href="/ka"]')`), 'the phone menu has no language link');
    await visitor.shot(path.join(shots, '12-phone-menu-en.png'));
  });

  await step('21 small phone (320 wide): home and shop list fit the screen', async () => {
    await visitor.resize(320, 640);
    await visit('/ka');
    await noOverflow('home 320');
    await visit('/ka/shops', shopsReady);
    await noOverflow('shops 320');
    await visitor.shot(path.join(shots, '13-phone-320-shops.png'));
    await visitor.resize(1440, 900);
  });

  // ------------------------------------------------------------------ taking the shop down again
  await step('22 shop: taken down in the admin, it leaves the site, its address answers 404', async () => {
    await openTenant('Zoommer');
    await admin.click('.edit-bar .btn-icon');
    await admin.waitFor(`!!document.querySelector('.menu')`);
    await admin.click('.menu .menu-item', { text: 'საიტიდან მოხსნა' });
    await admin.waitFor(`!!document.querySelector('.modal')`, { label: 'the question before taking it off the site' });
    await admin.click('.modal-foot .btn', { text: 'საიტიდან მოხსნა' });
    await admin.waitFor(`!document.querySelector('.edit-bar .pill')?.innerText.includes('გამოქვეყნებულია')`, { label: 'no longer published' });
    await visit('/ka/shops', shopsReady);
    assert((await vCount('#results details')) === 0, 'the shop stayed on the site');
    assert((await status('/ka/shops/zoommer')) === 404, 'the address of the removed shop still answers');
    visitor.problems.length = 0; // the 404 is logged by the browser
  });

  await step('23 sign out: the session ends, the admin API refuses, the site still works', async () => {
    await aHash('#/');
    await admin.waitFor(`!!document.querySelector('.hero')`);
    await admin.click('.side-user');
    await admin.waitFor(`!!document.querySelector('.menu')`);
    await admin.click('.menu .menu-item', { text: 'გასვლა' });
    await admin.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form' });
    const code = await admin.eval(`fetch('/api/admin/c/tenants', { credentials: 'same-origin' }).then((r) => r.status)`);
    assert(code === 401, `the admin API answered ${code} after sign-out`);
    const data = await admin.eval(`fetch('/api/public/landing?locale=ka&preview=1', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json())`);
    const pub = await visitor.eval(`fetch('/api/public/landing?locale=ka', { cache: 'no-store' }).then((r) => r.json())`);
    assert(data.tenants.length === pub.tenants.length && data.tenants.length < 23, `drafts are still visible after sign-out (${data.tenants.length} tenants)`);
    admin.problems.length = 0; // the refused request is logged by the browser
    await visit('/ka');
    assert((await vCount('#copy .scene')) === 5, 'the site stopped working');
  });
} finally {
  await admin.close();
  await visitor.close();
  await scratch.stop();
  for (const dir of [adminDir, visitorDir]) { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Chrome was still writing; the folder is in the system temp directory */ } }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} steps passed. Screenshots: ${shots}`);
for (const f of failed) console.log(` - ${f.name}: ${f.error}`);
process.exit(failed.length ? 1 : 0);
