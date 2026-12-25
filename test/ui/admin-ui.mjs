// End-to-end check of the admin in a real browser (needs Chrome).
//
//   node test/ui/admin-ui.mjs [--shots <dir>]
//
// By default it starts its own scratch server (database in memory, test accounts that exist only
// while the test runs; see scratch.mjs), so nothing real is touched.
//
//   node test/ui/admin-ui.mjs --url http://127.0.0.1:3312 --accounts <file>.json
//
// runs it against a server that is already up. It changes data (edits, publishes, uploads, adds an
// account), so only ever point it at a scratch database.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch } from './cdp.mjs';
import { startScratch } from './scratch.mjs';

const arg = (name, fallback = null) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const scratch = arg('accounts') ? null : await startScratch();
const URL_BASE = scratch ? scratch.url : arg('url', 'http://127.0.0.1:3312');
const accounts = scratch ? scratch.accounts : JSON.parse(fs.readFileSync(arg('accounts'), 'utf8'));
const shots = arg('shots', path.join(os.tmpdir(), 'tc-admin-shots'));
const only = arg('only');
const acct = (role) => accounts.find((a) => a.role === role);

function png(w, h, [r, g, b]) {
  const row = w * 3 + 1;
  const raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * row + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = (b + x + y) % 256; }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-chrome-'));
const page = await launch({ profileDir });
const results = [];
let n = 0;

async function step(name, fn) {
  if (only && !name.startsWith(only)) return;
  const before = page.problems.length;
  try {
    await fn();
    const fresh = page.problems.slice(before);
    results.push({ name, ok: !fresh.length, note: fresh.join(' | ') });
    console.log(`${fresh.length ? 'WARN' : 'ok  '} ${name}${fresh.length ? `  [browser: ${fresh.join(' | ')}]` : ''}`);
  } catch (err) {
    const fresh = page.problems.slice(before);
    results.push({ name, ok: false, note: err.message });
    console.log(`FAIL ${name}: ${err.message}${fresh.length ? `  [browser: ${fresh.join(' | ')}]` : ''}`);
    try { await page.shot(path.join(shots, `fail-${String(++n).padStart(2, '0')}.png`)); } catch { /* no picture */ }
  }
}
const assert = (cond, message) => { if (!cond) throw new Error(message); };
const shot = (name) => page.shot(path.join(shots, `${name}.png`));
const text = (sel) => page.eval(`(document.querySelector(${JSON.stringify(sel)})?.innerText || '')`);
const count = (sel) => page.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
const api = (url) => page.eval(`fetch(${JSON.stringify(url)}, { credentials: 'same-origin' }).then((r) => r.json())`);
const hash = (h) => page.eval(`(location.hash = ${JSON.stringify(h)}, true)`);
const toastText = () => page.waitFor(`document.querySelector('.toast')?.innerText`, { label: 'a toast' });
const noToasts = () => page.eval(`(document.querySelectorAll('.toast').forEach((t) => t.remove()), true)`);

// Nothing on the page may show raw program values.
async function sane(where) {
  const body = await text('#app');
  for (const bad of ['undefined', '[object Object]', 'NaN', 'null']) assert(!new RegExp(`(^|[\\s:(])${bad.replace(/[[\]]/g, '\\$&')}($|[\\s,.)])`).test(body), `"${bad}" is shown on ${where}`);
}

async function login(role) {
  const a = acct(role);
  await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form' });
  await page.fill('.auth-card input[type=email]', a.email);
  await page.fill('.auth-card input[type=password]', a.password);
  await page.click('.auth-card button[type=submit]');
  await page.waitFor(`!!document.querySelector('.shell .hero')`, { label: 'the dashboard after sign-in' });
}

async function logout() {
  await hash('#/');
  await page.waitFor(`!!document.querySelector('.hero')`);
  await page.click('.side-user');
  await page.waitFor(`!!document.querySelector('.menu')`);
  await page.click('.menu .menu-item', { text: 'გასვლა' });
  await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form after sign-out' });
}

async function openTenant(name) {
  await hash('#/c/tenants');
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
  await page.fill('.toolbar .search input', name);
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`, { label: `search narrows to ${name}` });
  await page.click('.table tbody tr');
  await page.waitFor(`!!document.querySelector('.edit-bar') && !!document.querySelector('.form')`, { label: 'the editor' });
}

const save = async () => {
  await noToasts();
  await page.click('.edit-bar .btn', { text: 'შენახვა' });
  return toastText();
};

try {
  await page.goto(`${URL_BASE}/admin/`);

  await step('A1 sign-in screen', async () => {
    await page.waitFor(`!!document.querySelector('.auth-card')`);
    assert((await text('.auth-card h2')) === 'შესვლა', 'the sign-in title is missing');
    await shot('01-login');
  });

  await step('A2 wrong password is refused with a message', async () => {
    await page.fill('.auth-card input[type=email]', acct('owner').email);
    await page.fill('.auth-card input[type=password]', 'not-the-password');
    await page.click('.auth-card button[type=submit]');
    await page.waitFor(`document.querySelector('.form-error') && !document.querySelector('.form-error').hidden`);
    assert((await text('.form-error')).includes('არასწორია'), 'no wrong-password message');
    page.problems.length = 0; // the refused request is logged by the browser as a 401
  });

  await step('A3 sign in as owner, dashboard', async () => {
    await login('owner');
    assert((await count('.tile')) >= 5, 'dashboard tiles missing');
    await page.sleep(300);
    await sane('dashboard');
    await shot('02-dashboard');
  });

  await step('B1 tenants list shows the 25 seeded tenant records', async () => {
    await hash('#/c/tenants');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 25`, { label: '25 rows' });
    await sane('tenants list');
    await shot('03-tenants');
  });

  await step('B2 search narrows the list, also for Georgian letters', async () => {
    await page.fill('.toolbar .search input', 'zoom');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1 && document.querySelector('.table tbody').innerText.includes('Zoommer')`, { label: 'one row: Zoommer' });
    await page.fill('.toolbar .search input', 'ბიბლუსი');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1 && document.querySelector('.table tbody').innerText.includes('Biblusi')`, { label: 'Georgian search finds Biblusi' });
    await page.fill('.toolbar .search input', '');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 25`);
  });

  await step('B3 a filter chip filters and can be cleared', async () => {
    await page.click('.filters .chip');
    await page.waitFor(`!!document.querySelector('.menu')`);
    await shot('04-filter-menu');
    await page.click('.menu .menu-item', { text: 'სამუშაო ვერსია' });
    await page.waitFor(`location.hash.includes('f.status=draft') && document.querySelectorAll('.table tbody tr').length === 25`, { label: 'draft filter in the address' });
    await page.click('.filters .btn', { text: 'ფილტრების მოხსნა' });
    await page.waitFor(`!location.hash.includes('f.status')`);
  });

  await step('C1 editor opens with tabs, language bar and side panels', async () => {
    await openTenant('Zoommer');
    assert((await count('.tab')) === 6, 'expected six tabs for a tenant');
    assert((await count('.langbar')) === 1, 'no language bar');
    await page.waitFor(`document.querySelectorAll('.edit-aside .panel').length >= 3`, { label: 'side panels' });
    await page.sleep(300);
    await sane('tenant editor');
    await shot('05-editor');
  });

  let tenantId = null;
  await step('C2 edit, save, and the change is stored', async () => {
    tenantId = await page.eval(`location.hash.split('/')[3].split('?')[0]`);
    assert(await page.eval(`document.querySelector('.edit-bar .btn').disabled`), 'Save should be off before any change');
    await page.fill('[data-path="description"] textarea', 'ელექტრონიკის მაღაზია: ტელეფონები, კომპიუტერები და აქსესუარები.');
    assert((await text('.edit-bar')).includes('შეუნახავი ცვლილებები'), 'no unsaved marker');
    const msg = await save();
    assert(msg.includes('შენახულია'), `unexpected toast: ${msg}`);
    const doc = await api(`/api/admin/c/tenants/${tenantId}`);
    assert(doc.data.description.ka.startsWith('ელექტრონიკის'), 'the description was not stored');
  });

  await step('C3 publishing an unverified tenant is refused, with the reason on the page', async () => {
    await noToasts();
    await page.click('.edit-bar .btn', { text: 'გამოქვეყნება' });
    await page.waitFor(`!!document.querySelector('.notice-box.is-bad')`, { label: 'the list of problems' });
    const box = await text('.notice-box.is-bad');
    assert(box.includes('დადასტურებული არ არის'), `no "not confirmed" reason: ${box}`);
    await shot('06-publish-blocked');
    const pub = await api('/api/public/tenants?locale=ka');
    assert(pub.items.length === 0, 'an unverified tenant reached the public API');
    page.problems.length = 0; // the refused request is logged by the browser as a 422
  });

  await step('C4 confirm on a sufficient basis, publish, and it reaches the public API', async () => {
    await page.click('.tab', { text: 'დადასტურება' });
    await page.click('.group-head .btn', { text: 'დავადასტურე დღეს' });
    await page.fill('[data-path="verification.basis"] select', 'owner');
    await save();
    await noToasts();
    await page.click('.edit-bar .btn', { text: 'გამოქვეყნება' });
    await page.waitFor(`document.querySelector('.edit-bar .pill')?.innerText.includes('გამოქვეყნებულია') || !!document.querySelector('.notice-box.is-bad')`, { label: 'published, or a list of problems' });
    const problems = await text('.notice-box.is-bad');
    assert(!problems, `publish refused: ${problems}`);
    const pub = await api('/api/public/tenants?locale=ka');
    assert(pub.items.length === 1 && pub.items[0].slug === 'zoommer', `public API has ${pub.items.length} tenants`);
    const en = await api('/api/public/tenants/zoommer?locale=en');
    assert(en.slug === 'zoommer', 'the English tenant page is missing');
    await shot('07-published');
  });

  await step('C5 side by side translation view', async () => {
    await page.click('.tab', { text: 'ძირითადი' });
    await page.click('.langbar .switch input');
    await page.waitFor(`document.querySelectorAll('.pair').length > 0`, { label: 'paired fields' });
    await shot('08-side-by-side');
    await page.fill('[data-path="description"] textarea', 'Electronics shop: phones, computers and accessories.', { index: 1 });
    await save();
    const doc = await api(`/api/admin/c/tenants/${tenantId}`);
    assert(doc.data.description.en.startsWith('Electronics'), 'the English text was not stored');
    assert(doc.dirty === true && doc.status === 'published', 'a saved change on a published record should wait for publishing');
    const pub = await api('/api/public/tenants/zoommer?locale=en');
    assert(!String(pub.description || '').startsWith('Electronics'), 'an unpublished change leaked to the public API');
  });

  await step('C6 hours tab and opening-hours editor', async () => {
    await page.click('.tab', { text: 'საათები' });
    await page.sleep(150);
    await shot('09-hours-tab');
  });

  await step('C7 versions and history open', async () => {
    await page.click('.edit-bar .btn-icon');
    await page.waitFor(`!!document.querySelector('.menu')`);
    await shot('10-more-menu');
    await page.click('.menu .menu-item', { text: 'ვერსიები' });
    await page.waitFor(`document.querySelectorAll('.drawer .activity li').length >= 3`, { label: 'version rows' });
    await shot('11-versions');
    await page.key('Escape');
    await page.waitFor(`!document.querySelector('.drawer')`);
    await page.click('.edit-bar .btn-icon');
    await page.click('.menu .menu-item', { text: 'ისტორია' });
    await page.waitFor(`document.querySelectorAll('.drawer .activity li').length >= 3`, { label: 'history rows' });
    await page.key('Escape');
  });

  await step('C8 leaving with unsaved changes asks first', async () => {
    await page.click('.tab', { text: 'ძირითადი' });
    await page.fill('[data-path="description"] textarea', 'დროებითი ტექსტი');
    await hash('#/c/notices');
    await page.waitFor(`!!document.querySelector('.modal')`, { label: 'the unsaved-changes question' });
    await shot('12-unsaved-guard');
    await page.click('.modal-foot .btn', { text: 'გაუქმება' });
    await page.waitFor(`!document.querySelector('.modal') && location.hash.includes('/c/tenants/')`, { label: 'still on the editor' });
    await hash('#/c/notices');
    await page.waitFor(`!!document.querySelector('.modal')`);
    await page.click('.modal-foot .btn', { text: 'დატოვება' });
    await page.waitFor(`location.hash === '#/c/notices' && !!document.querySelector('.page-title')`);
  });

  await step('D1 new notice: create, then move to the bin and restore', async () => {
    await hash('#/c/notices/new');
    await page.waitFor(`!!document.querySelector('.form')`);
    await page.fill('[data-path="text"] textarea, [data-path="text"] input', 'ლიფტი N2 დროებით არ მუშაობს.');
    await shot('13-new-notice');
    const msg = await save();
    assert(msg.includes('შეიქმნა'), `unexpected toast: ${msg}`);
    await page.waitFor(`/^#\\/c\\/notices\\/nt_/.test(location.hash)`, { label: 'the address of the new record' });
    await page.click('.edit-bar .btn-icon');
    await page.click('.menu .menu-item', { text: 'ურნაში გადატანა' });
    await page.waitFor(`!!document.querySelector('.modal')`);
    await page.click('.modal-foot .btn-danger');
    await page.waitFor(`location.hash === '#/c/notices'`, { label: 'back on the list' });
    await hash('#/c/notices?trashed=1');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`, { label: 'one record in the bin' });
    await page.click('.table tbody tr');
    await page.waitFor(`!!document.querySelector('.notice-box.is-warn .btn')`);
    await page.click('.notice-box.is-warn .btn');
    await page.waitFor(`!document.querySelector('.pill-bad')`, { label: 'restored' });
  });

  await step('D2 schedule editor', async () => {
    await hash('#/c/schedules');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`);
    await page.click('.table tbody tr');
    await page.waitFor(`document.querySelectorAll('.hours-row').length === 7`, { label: 'seven day rows' });
    await page.sleep(200);
    await sane('schedule editor');
    await shot('14-schedule');
  });

  await step('E1 photo upload, then alt text', async () => {
    const file = path.join(profileDir, 'test-photo.png');
    fs.writeFileSync(file, png(320, 200, [255, 214, 10]));
    await hash('#/c/media');
    await page.waitFor(`!!document.querySelector('.drop input[type=file]') && document.querySelectorAll('.grid-media .media-card').length > 0`, { label: 'the media library' });
    const before = (await api('/api/admin/c/media?limit=1')).total;
    await page.eval(`(window.__cards = [...document.querySelectorAll('.grid-media .media-card')].map((c) => c.getAttribute('href')), true)`);
    const { root } = await page.cmd('DOM.getDocument', { depth: 0 });
    const { nodeId } = await page.cmd('DOM.querySelector', { nodeId: root.nodeId, selector: '.drop input[type=file]' });
    await page.cmd('DOM.setFileInputFiles', { files: [file], nodeId });
    const fresh = `[...document.querySelectorAll('.grid-media .media-card')].find((c) => !window.__cards.includes(c.getAttribute('href')))`;
    await page.waitFor(`!!${fresh}`, { label: 'the uploaded photo' });
    assert((await api('/api/admin/c/media?limit=1')).total === before + 1, 'the upload did not add exactly one media record');
    await shot('15-media');
    await page.eval(`(${fresh}.click(), true)`);
    await page.waitFor(`!!document.querySelector('.preview-img img')`);
    await page.fill('[data-path="alt"] input, [data-path="alt"] textarea', 'ყვითელი სატესტო ფოტო');
    await save();
    await shot('16-media-edit');
    const bad = await page.eval(`fetch('/api/admin/media?filename=x.png', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': '', 'Content-Type': 'image/png' }, body: 'x' }).then((r) => r.status)`);
    assert(bad === 403, `an upload without the CSRF token returned ${bad}`);
    page.problems.length = 0;
  });

  await step('F1 translations page', async () => {
    await hash('#/translations');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
    await sane('translations');
    await shot('17-translations');
  });

  await step('F2 site wording: change, save, the public site receives it, reset', async () => {
    await hash('#/strings');
    await page.waitFor(`document.querySelectorAll('.str-row').length > 20`);
    await shot('18-strings');
    await page.fill('.str-row[data-key="hours.openNow"] textarea', 'ახლა ღიაა');
    await noToasts();
    await page.click('.edit-bar .btn', { text: 'შენახვა' });
    await toastText();
    const site = await api('/api/public/site?locale=ka');
    assert(site.strings['hours.openNow'] === 'ახლა ღიაა', 'the changed wording did not reach the public API');
    await page.click('.str-row[data-key="hours.openNow"] .btn');
    await noToasts();
    await page.click('.edit-bar .btn', { text: 'შენახვა' });
    await toastText();
    const back = await api('/api/public/site?locale=ka');
    assert(back.strings['hours.openNow'] === 'ღიაა ახლა', 'the default wording did not come back');
  });

  await step('G1 venue, settings and navigation pages', async () => {
    for (const [key, name] of [['venue', '19-venue'], ['settings', '20-settings'], ['navigation', '21-navigation']]) {
      await hash(`#/g/${key}`);
      await page.waitFor(`!!document.querySelector('.form') && location.hash === '#/g/${key}'`);
      await page.sleep(250);
      await sane(key);
      await shot(name);
    }
  });

  await step('H1 staff accounts: list and add an account', async () => {
    await hash('#/users');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 4`, { label: 'four accounts' });
    await shot('22-users');
    await page.click('.page-head .btn-primary');
    await page.waitFor(`!!document.querySelector('.modal')`);
    await page.fill('.modal input[type=text]', 'ნინო ტესტი');
    await page.fill('.modal input[type=email]', 'nino@tc.test');
    await shot('23-new-user');
    await page.click('.modal-foot .btn-primary');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 5`, { label: 'five accounts' });
  });

  await step('H2 change log', async () => {
    await hash('#/audit');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 5`);
    await sane('change log');
    await shot('24-audit');
  });

  await step('H3 my account', async () => {
    await hash('#/account');
    await page.waitFor(`document.querySelectorAll('form.card').length === 2`);
    await shot('25-account');
  });

  await step('I1 quick find (Cmd+K)', async () => {
    await page.key('k', { meta: true });
    await page.waitFor(`!!document.querySelector('.find-input')`, { label: 'the quick-find box' });
    await page.fill('.find-input', 'bibl');
    await page.waitFor(`document.querySelector('.find-list')?.innerText.includes('Biblusi')`, { label: 'Biblusi in the results' });
    await shot('26-quick-find');
    await page.key('Escape');
  });

  await step('I2 interface language switch', async () => {
    await hash('#/');
    await page.waitFor(`!!document.querySelector('.hero')`);
    await page.click('.top .seg button', { text: 'EN' });
    await page.waitFor(`document.querySelector('.side-nav').innerText.includes('Tenants')`, { label: 'English menu' });
    await page.sleep(300);
    await sane('English dashboard');
    await shot('27-english');
    await page.click('.top .seg button', { text: 'KA' });
    await page.waitFor(`document.querySelector('.side-nav').innerText.includes('ობიექტები')`);
  });

  await step('I3 phone width', async () => {
    await page.resize(390, 844);
    await page.sleep(300);
    await shot('28-mobile-dashboard');
    await hash('#/c/tenants');
    await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
    await shot('29-mobile-list');
    const overflow = await page.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    assert(overflow <= 1, `the page is ${overflow}px wider than the phone screen`);
    await page.resize(1440, 900);
  });

  await step('J1 sign out ends the session', async () => {
    await logout();
    const s = await api('/api/admin/session');
    assert(s.user === null, 'the session is still alive after sign-out');
    const status = await page.eval(`fetch('/api/admin/dashboard', { credentials: 'same-origin' }).then((r) => r.status)`);
    assert(status === 401, `the admin API answered ${status} after sign-out`);
    page.problems.length = 0;
  });

  await step('K1 translator: only the translation can be changed, no publishing', async () => {
    await login('translator');
    await openTenant('Zoommer');
    await page.waitFor(`document.querySelectorAll('.pair').length > 0`, { label: 'side-by-side for a translator' });
    const ka = await page.eval(`document.querySelectorAll('[data-path="description"] textarea')[0].disabled`);
    const en = await page.eval(`document.querySelectorAll('[data-path="description"] textarea')[1].disabled`);
    assert(ka === true && en === false, `Georgian disabled: ${ka}, English disabled: ${en}`);
    assert(!(await text('.edit-bar')).includes('გამოქვეყნება'), 'a translator sees a publish button');
    assert(await page.eval(`document.querySelector('[data-path="name"] input').disabled`), 'a translator can change the tenant name');
    await page.fill('[data-path="description"] textarea', 'Electronics shop: phones, laptops and accessories.', { index: 1 });
    const msg = await save();
    assert(msg.includes('შენახულია'), `translator save: ${msg}`);
    await shot('30-translator');
    assert(!(await text('.side-nav')).includes('მომხმარებლები'), 'a translator sees the accounts page');
    await logout();
    page.problems.length = 0;
  });

  await step('K2 viewer: read only', async () => {
    await login('viewer');
    await openTenant('Zoommer');
    assert(!(await text('.edit-bar')).includes('შენახვა'), 'a viewer sees a save button');
    assert(await page.eval(`[...document.querySelectorAll('.form input, .form textarea, .form select')].every((el) => el.disabled)`), 'a viewer has an editable field');
    await shot('31-viewer');
    await logout();
    page.problems.length = 0;
  });

  await step('K3 editor: content yes, accounts and settings no', async () => {
    await login('editor');
    const side = await text('.side-nav');
    assert(!side.includes('მომხმარებლები') && !side.includes('ცვლილებების ჟურნალი'), 'an editor sees accounts or the change log');
    await hash('#/g/settings');
    await page.waitFor(`!!document.querySelector('.form')`);
    assert(!(await text('.edit-bar')).includes('შენახვა'), 'an editor can save site settings');
    await logout();
    page.problems.length = 0;
  });

  await step('K4 a page that cannot be shown says why: not allowed, or not there', async () => {
    await login('editor');
    const shown = async (address) => {
      await hash(address);
      await page.waitFor(`!!document.querySelector('#page .empty h4')`, { label: `the answer for ${address}` });
      return text('#page .empty');
    };
    for (const address of ['#/users', '#/audit']) {
      const said = await shown(address);
      assert(said.includes('ამ მოქმედების უფლება არ გაქვთ'), `${address} as an editor says: ${said}`);
      await hash('#/');
      await page.waitFor(`!!document.querySelector('.hero')`);
    }
    for (const address of ['#/nowhere', '#/c/nothing', '#/g/nothing', '#/c/tenants/tn_000000000000']) {
      const said = await shown(address);
      assert(said.includes('ჩანაწერი ვერ მოიძებნა'), `${address} says: ${said}`);
      await hash('#/');
      await page.waitFor(`!!document.querySelector('.hero')`);
    }
    // A refusal the page explains is not reported as a fault. The browser's own line about the
    // one 404 answer from the server is expected.
    const faults = page.problems.filter((p) => !/status of 404/.test(p));
    assert(faults.length === 0, `reported as faults: ${faults.join(' | ').slice(0, 300)}`);
    page.problems.length = 0;
    await logout();
    await login('viewer');
    const said = await shown('#/strings');
    assert(said.includes('ამ მოქმედების უფლება არ გაქვთ'), `#/strings as a viewer says: ${said}`);
    await logout();
    page.problems.length = 0;
  });
} finally {
  await page.close();
  try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Chrome was still writing; the folder is in the system temp directory */ }
  if (scratch) await scratch.stop();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} steps passed. Screenshots: ${shots}`);
for (const f of failed) console.log(` - ${f.name}: ${f.note}`);
process.exit(failed.length ? 1 : 0);
