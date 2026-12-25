// End-to-end over HTTP against an in-memory database: the admin workflows
// (accounts, roles, drafts, verification, publishing, translations, search,
// media, versions, trash) and what the visitor site receives as a result.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { start } from '../src/server/main.js';
import { seed } from '../src/seed/seed.js';

let srv;
let base;
let dataDir;

class Client {
  constructor() { this.cookie = ''; this.csrf = ''; }
  async call(method, url, body, { headers = {}, raw = false } = {}) {
    const h = { ...headers };
    if (this.cookie) h.Cookie = this.cookie;
    if (this.csrf && method !== 'GET') h['X-CSRF-Token'] = this.csrf;
    let payload;
    if (raw) payload = body;
    else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers: h, body: payload, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    if (data && data.csrf) this.csrf = data.csrf;
    return { status: res.status, data, headers: res.headers };
  }
  get(url, opts) { return this.call('GET', url, undefined, opts); }
  post(url, body = {}, opts) { return this.call('POST', url, body, opts); }
  put(url, body, opts) { return this.call('PUT', url, body, opts); }
  del(url) { return this.call('DELETE', url); }
  async login(email, password) {
    const r = await this.post('/api/admin/login', { email, password });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r;
  }
}

const owner = new Client();
const editor = new Client();
const translator = new Client();
const viewer = new Client();
const anon = new Client();
const PASS = { owner: 'correct horse battery', editor: 'editor-pass-12345', translator: 'translator-pass-1', viewer: 'viewer-pass-12345' };
const state = {};

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-test-'));
  srv = await start({ ...config, port: 0, dataDir, siteUrl: 'https://tbilisicentral.example', publicPreview: false }, ':memory:');
  seed(srv.db, srv.content.cfg, { log: () => {} });
  base = `http://127.0.0.1:${srv.address.port}`;
});

after(async () => {
  await srv.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('first run: the owner account is created once, then setup is closed', async () => {
  const s = await anon.get('/api/admin/session');
  assert.equal(s.data.needsSetup, true);
  assert.equal(s.data.user, null);
  const weak = await owner.post('/api/admin/setup', { email: 'owner@example.test', name: 'Owner', password: 'short' });
  assert.equal(weak.status, 422);
  assert.equal(weak.data.errors[0].code, 'passwordTooShort');
  const ok = await owner.post('/api/admin/setup', { email: 'owner@example.test', name: 'Owner', password: PASS.owner });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'owner');
  assert.match(owner.cookie, /^tc_session=/);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const again = await anon.post('/api/admin/setup', { email: 'x@example.test', name: 'X', password: PASS.owner });
  assert.equal(again.status, 409);
});

test('sessions: no cookie, no CSRF token, or another origin are all refused', async () => {
  assert.equal((await anon.get('/api/admin/dashboard')).status, 401);
  const noCsrf = new Client();
  noCsrf.cookie = owner.cookie;
  assert.equal((await noCsrf.post('/api/admin/directory/reviewed')).data.error, 'badCsrf');
  const cross = await owner.post('/api/admin/directory/reviewed', {}, { headers: { Origin: 'https://evil.example' } });
  assert.equal(cross.data.error, 'crossOrigin');
  const form = await owner.call('POST', '/api/admin/c/notices', 'data=1', { raw: true, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  assert.equal(form.status, 415);
});

test('accounts: roles are created by the owner; logins lock after repeated failures', async () => {
  for (const [role, locales] of [['editor', []], ['translator', ['en']], ['viewer', []]]) {
    const r = await owner.post('/api/admin/users', { email: `${role}@example.test`, name: role, role, locales, password: PASS[role] });
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
  await editor.login('editor@example.test', PASS.editor);
  await translator.login('translator@example.test', PASS.translator);
  await viewer.login('viewer@example.test', PASS.viewer);
  assert.equal((await editor.get('/api/admin/users')).status, 403);
  assert.equal((await editor.post('/api/admin/users', { email: 'a@example.test', name: 'a', role: 'admin', password: PASS.editor })).status, 403);
  const dup = await owner.post('/api/admin/users', { email: 'EDITOR@example.test', name: 'dup', role: 'viewer', password: PASS.viewer });
  assert.equal(dup.data.errors[0].code, 'notUnique');

  await owner.post('/api/admin/users', { email: 'lock@example.test', name: 'lock', role: 'viewer', password: PASS.viewer });
  const c = new Client();
  for (let i = 0; i < 4; i++) assert.equal((await c.post('/api/admin/login', { email: 'lock@example.test', password: 'wrong-password' })).status, 401);
  assert.equal((await c.post('/api/admin/login', { email: 'lock@example.test', password: 'wrong-password' })).data.error, 'locked');
  assert.equal((await c.post('/api/admin/login', { email: 'lock@example.test', password: PASS.viewer })).data.error, 'locked', 'even the right password waits');
  assert.equal((await c.post('/api/admin/login', { email: 'nobody@example.test', password: 'x' })).data.error, 'badCredentials');
  const users = (await owner.get('/api/admin/users')).data.items;
  const self = users.find((u) => u.email === 'owner@example.test');
  assert.equal((await owner.put(`/api/admin/users/${self.id}`, { role: 'viewer' })).status, 403, 'nobody demotes themselves');
});

test('schema and dashboard describe the seeded content', async () => {
  const schema = (await owner.get('/api/admin/schema')).data;
  assert.ok(schema.collections.tenants && schema.globals.venue);
  assert.equal(schema.permissions.collections.tenants.publish, true);
  const vs = (await viewer.get('/api/admin/schema')).data;
  assert.equal(vs.permissions.collections.tenants.update, false);
  assert.equal((await translator.get('/api/admin/schema')).data.permissions.collections.tenants.fullWrite, false);
  const dash = (await owner.get('/api/admin/dashboard')).data;
  assert.equal(dash.counts.tenants.total, 25, '24 current tenants and Vestel, kept as a closed record');
  assert.equal(dash.counts.tenants.live, 0, 'nothing is public before verification');
  assert.equal(dash.counts.galleries.total, 42, '41 old album titles and the album the landing shows');
  assert.equal(dash.attention.find((a) => a.code === 'unverified').count, 24, 'the closed record asks for nothing');
  assert.equal(dash.defaultSchedule.weekly.length, 7);
});

test('admin list: search across scripts, filters, sorting by the shown name', async () => {
  const find = async (q) => (await owner.get(`/api/admin/c/tenants?q=${encodeURIComponent(q)}`)).data.items.map((i) => i.title);
  assert.deepEqual(await find('zoommer'), ['Zoommer']);
  assert.deepEqual(await find('ზუმერი'), ['Zoommer'], 'Georgian alias');
  assert.deepEqual(await find('zumeri'), ['Zoommer'], 'Latin spelling of the Georgian alias');
  assert.deepEqual(await find('okros birja'), ['Gold Market']);
  assert.deepEqual(await find('lc waik'), ['LC Waikiki']);
  assert.deepEqual(await find('qqqq'), []);
  const all = (await owner.get('/api/admin/c/tenants?limit=100&sort=title&locale=ka')).data;
  assert.equal(all.total, 25);
  assert.equal(all.items[0].title, 'Gold Market', 'in Georgian the one Georgian-named tenant sorts first');
  const en = (await owner.get('/api/admin/c/tenants?limit=100&sort=title&locale=en')).data;
  assert.equal(en.items[0].title, 'Alta');
  const cats = (await owner.get('/api/admin/c/categories')).data.items;
  state.cat = Object.fromEntries(cats.map((c) => [c.slug, c.id]));
  const hotel = (await owner.get(`/api/admin/c/tenants?f.category=${state.cat.hotel}`)).data;
  assert.equal(hotel.total, 1);
  const site = (await owner.get('/api/admin/c/tenants?f.verification.basis=tenant-site')).data;
  assert.equal(site.total, 7);
  const custom = (await owner.get('/api/admin/c/tenants?f.hoursMode=custom')).data;
  assert.deepEqual(custom.items.map((i) => i.title).sort(), ['Biblusi', 'Elit Electronics', 'Kontakt', 'Manamo Home', 'Metromart', 'Zoommer'], 'the six brands whose own sites give hours (landing 0.9)');
  const quick = (await owner.get('/api/admin/search?q=' + encodeURIComponent('ბიბლუს'))).data.items;
  assert.equal(quick[0].title, 'Biblusi');
  state.zoommer = all.items.find((i) => i.title === 'Zoommer').id;
  state.gold = all.items.find((i) => i.title === 'Gold Market').id;
});

test('the visitor site sees nothing unverified', async () => {
  const list = (await anon.get('/api/public/tenants?locale=ka')).data;
  assert.equal(list.total, 0);
  assert.match(list.emptyMessage, /სია ჯერ არასრულია/);
  assert.equal((await anon.get('/api/public/tenants/zoommer')).status, 404);
  assert.equal((await anon.get('/api/public/tenants?preview=1')).data.total, 0, 'preview needs a staff session');
  assert.equal((await owner.get('/api/public/tenants?preview=1')).data.total, 24, 'a closed tenant is not shown even in a preview');
  const site = (await anon.get('/api/public/site?locale=en')).data;
  assert.equal(site.hours.verified, false);
  assert.deepEqual(site.hours.lines, ['Open daily 10:00-22:00']);
  assert.equal(site.notices.length, 0, 'the seeded notice is a draft until staff publish it');
  assert.equal(site.floors.length, 0);
  assert.equal(site.venue.railway.hotline, '1331');
  assert.equal(JSON.stringify(site).includes('legalRecord'), false);
  assert.equal(JSON.stringify(site).includes('sourceNote'), false);
  const seo = (await anon.get('/api/public/seo?path=/ka')).data;
  assert.equal(seo.jsonLd.some((x) => x['@type'] === 'ShoppingCenter'), false, 'no structured data from unverified venue facts');
});

test('publishing a tenant: blocked until verified on a sufficient basis', async () => {
  const url = `/api/admin/c/tenants/${state.zoommer}`;
  let doc = (await owner.get(url)).data;
  assert.equal(doc.status, 'draft');
  const blocked = await owner.post(`${url}/publish`);
  assert.equal(blocked.status, 422);
  assert.ok(blocked.data.errors.some((e) => e.code === 'notVerified'));
  const check = (await owner.get(`${url}/check`)).data;
  assert.ok(check.errors.length > 0);

  // Verified, but on a basis the settings do not accept yet.
  doc.data.verification = { ...doc.data.verification, verified: true, verifiedOn: '2026-12-19' };
  let saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const notEnough = await owner.post(`${url}/publish`);
  assert.ok(notEnough.data.errors.some((e) => e.code === 'basisNotPublishable'));

  // A stale copy of the record cannot overwrite a newer one.
  const stale = await editor.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.error, 'conflict');

  // The owner confirms it.
  doc = saved.data;
  doc.data.verification = { ...doc.data.verification, basis: 'owner', sourceNote: 'Owner tenant list, December 2026' };
  doc.data.hoursBasis = 'owner';
  doc.data.floorsBasis = 'owner';
  doc.data.contactBasis = 'owner';
  doc.data.description = { ka: 'ელექტრონიკის მაღაზია.', en: '' };
  saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const pub = await owner.post(`${url}/publish`);
  assert.equal(pub.status, 200, JSON.stringify(pub.data));
  assert.equal(pub.data.status, 'published');
  assert.equal(pub.data.isPublic, true);
  assert.equal(pub.data.translation.en.state, 'missing');
});

test('the visitor site now has exactly that tenant, without internal fields', async () => {
  const list = (await anon.get('/api/public/tenants?locale=ka')).data;
  assert.equal(list.total, 1);
  const t = (await anon.get('/api/public/tenants/zoommer?locale=en')).data;
  assert.equal(t.displayName, 'Zoommer');
  assert.equal(t.category.slug, 'electronics-appliances');
  assert.deepEqual(t.floors, [], 'floor labels are switched off site-wide');
  assert.equal(t.hours.mode, 'custom');
  assert.equal(t.hours.verified, true);
  assert.deepEqual(t.hours.lines, ['Open daily 10:00-20:00']);
  assert.equal(t.contacts.phone, '+995599862449');
  assert.equal(t.contacts.phoneDisplay, '+995 599 86 24 49');
  for (const secret of ['aliases', 'sourceNote', 'researchNotes', 'floorsNote', 'hoursBasis', 'verification', 'keywords']) {
    assert.equal(JSON.stringify(t).includes(secret), false, secret);
  }
  const found = (await anon.get('/api/public/search?locale=ka&q=' + encodeURIComponent('zumeri'))).data;
  assert.equal(found.items[0].title, 'Zoommer');
  assert.equal((await anon.get('/api/public/search?locale=ka&q=biblusi')).data.total, 0, 'unpublished tenants are not searchable');
  const ticket = (await anon.get('/api/public/search?locale=ka&q=' + encodeURIComponent('ბილეთები'))).data;
  assert.equal(ticket.shortcut.target, 'station');
  const idx = (await anon.get('/api/public/search-index?locale=ka')).data;
  assert.equal(idx.items.length, 1);
  assert.ok(idx.items[0].keys.includes('ზუმერი'));
  const cats = (await anon.get('/api/public/categories?locale=en')).data.items;
  assert.equal(cats.find((c) => c.slug === 'electronics-appliances').count, 1);

  const seo = (await anon.get('/api/public/seo?path=/en/shops/zoommer')).data;
  assert.equal(seo.meta.title, 'Zoommer | Tbilisi Central');
  assert.equal(seo.meta.canonical, 'https://tbilisicentral.example/en/shops/zoommer');
  assert.equal(seo.meta.alternates.ka, 'https://tbilisicentral.example/ka/shops/zoommer');
  const store = seo.jsonLd.find((x) => x['@type'] === 'Store');
  assert.equal(store.openingHoursSpecification.length, 7);
  assert.ok(seo.jsonLd.some((x) => x['@type'] === 'BreadcrumbList'));
  const map = (await anon.get('/sitemap.xml')).data;
  assert.ok(map.includes('<loc>https://tbilisicentral.example/ka/shops/zoommer</loc>'));
  assert.ok(map.includes('/shops/category/electronics-appliances'));
  assert.ok(!map.includes('/shops/category/hotel'), 'an empty category is not in the sitemap');
  assert.ok(map.includes('<loc>https://tbilisicentral.example/ka/gallery</loc>'), 'the gallery page is listed while its album has photos');
  assert.ok(!map.includes('/gallery/'), 'single albums have no page of their own');
  assert.ok(!map.includes('/hours') && !map.includes('/news'), 'only addresses the site serves are listed');
  assert.match((await anon.get('/robots.txt')).data, /Sitemap: https:\/\/tbilisicentral\.example\/sitemap\.xml/);
  const cached = await anon.get('/api/public/tenants?locale=ka', { headers: { 'If-None-Match': (await anon.get('/api/public/tenants?locale=ka')).headers.get('etag') } });
  assert.equal(cached.status, 304);
});

test('edits to a published record stay a draft until published again; a new slug leaves a redirect', async () => {
  const url = `/api/admin/c/tenants/${state.zoommer}`;
  let doc = (await owner.get(url)).data;
  doc.data.slug = 'zoommer-store';
  doc.data.description = { ka: 'ელექტრონიკის მაღაზია, განახლებული.', en: '' };
  const saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.data.dirty, true);
  assert.equal((await anon.get('/api/public/tenants/zoommer')).status, 200, 'the site still shows the published copy');
  assert.equal((await owner.get('/api/admin/c/tenants?f.status=changed')).data.total, 1);
  await owner.post(`${url}/publish`);
  assert.equal((await anon.get('/api/public/tenants/zoommer')).status, 404);
  assert.equal((await anon.get('/api/public/tenants/zoommer-store')).data.description, 'ელექტრონიკის მაღაზია, განახლებული.');
  const hop = await anon.get('/ka/shops/zoommer');
  assert.equal(hop.status, 301);
  assert.equal(hop.headers.get('location'), '/ka/shops/zoommer-store');
  assert.equal((await anon.get('/api/public/redirect?path=/en/shops/zoommer')).data.redirect.to, '/en/shops/zoommer-store');
  const versions = (await owner.get(`${url}/versions`)).data.items;
  assert.ok(versions.length >= 4);
  assert.equal(versions[0].kind, 'publish');
});

test('translator: may write English only; the Georgian text and facts are closed', async () => {
  const url = `/api/admin/c/tenants/${state.zoommer}`;
  let doc = (await translator.get(url)).data;
  assert.equal(doc.permissions.publish, false);
  const facts = structuredClone(doc.data);
  facts.name = 'Zoomer';
  assert.equal((await translator.put(url, { data: facts, baseUpdatedAt: doc.updatedAt })).data.error, 'fieldForbidden');
  const georgian = structuredClone(doc.data);
  georgian.description.ka = 'სხვა';
  assert.equal((await translator.put(url, { data: georgian, baseUpdatedAt: doc.updatedAt })).data.denied[0].code, 'translatorOnlyTranslations');
  const english = structuredClone(doc.data);
  english.description.en = 'An electronics shop, updated.';
  const ok = await translator.put(url, { data: english, baseUpdatedAt: doc.updatedAt });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.translation.en.state, 'ok');
  assert.equal((await translator.post(`${url}/publish`)).status, 403);
  assert.equal((await viewer.put(url, { data: english })).status, 403);

  // The Georgian source changes: the English text is flagged, then confirmed by the translator.
  doc = (await owner.get(url)).data;
  doc.data.description.ka = 'ელექტრონიკის მაღაზია მესამე ვერსიით.';
  const changed = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(changed.data.translation.en.state, 'outdated');
  const matrix = (await translator.get('/api/admin/translations?state=outdated')).data;
  assert.ok(matrix.items.some((i) => i.id === state.zoommer));
  assert.equal(matrix.summary.en.outdated, 1);
  assert.equal(matrix.summary.en.missing, 0, 'every seeded text has its English');
  const confirm = await translator.put(url, { data: changed.data.data, baseUpdatedAt: changed.data.updatedAt, reviewed: { locale: 'en' } });
  assert.equal(confirm.data.translation.en.state, 'ok');
});

test('site wording: staff overrides reach the site; a translator cannot touch Georgian', async () => {
  const before = (await anon.get('/api/public/site?locale=en')).data.strings['hours.openNow'];
  assert.equal(before, 'Open now');
  const denied = await translator.put('/api/admin/strings', { strings: { 'hours.openNow': { ka: 'ახლა ღიაა', en: 'Open now' } } });
  assert.equal(denied.status, 403);
  const ok = await translator.put('/api/admin/strings', { strings: { 'hours.openNow': { ka: 'ღიაა ახლა', en: 'Open right now' } } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal((await anon.get('/api/public/site?locale=en')).data.strings['hours.openNow'], 'Open right now');
  assert.equal((await anon.get('/api/public/site?locale=ka')).data.strings['hours.openNow'], 'ღიაა ახლა');
});

test('settings: accepting brand sites as a basis changes what may be published', async () => {
  const g = (await owner.get('/api/admin/g/settings')).data;
  assert.equal((await editor.put('/api/admin/g/settings', { data: g.data })).status, 403, 'settings are for admins');
  const url = `/api/admin/c/tenants/${state.gold}`;
  const doc = (await owner.get(url)).data;
  doc.data.verification = { ...doc.data.verification, verified: true, verifiedOn: '2026-12-19' };
  doc.data.floors = [];
  const saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.ok((await owner.post(`${url}/publish`)).data.errors.some((e) => e.code === 'basisNotPublishable'));
  g.data.publishableBases = [...g.data.publishableBases, 'external-source'];
  assert.equal((await owner.put('/api/admin/g/settings', { data: g.data, baseUpdatedAt: g.updatedAt })).status, 200);
  assert.equal((await owner.post(`${url}/publish`)).status, 200);
  const ka = (await anon.get('/api/public/tenants?locale=ka')).data.items.map((t) => t.displayName);
  assert.deepEqual(ka, ['ოქროს ბირჟა', 'Zoommer'], 'Georgian list: the Georgian name first');
  const en = (await anon.get('/api/public/tenants?locale=en')).data.items.map((t) => t.displayName);
  assert.deepEqual(en, ['Gold Market', 'Zoommer']);
  assert.equal((await anon.get('/api/public/search?locale=ka&q=' + encodeURIComponent('ოქროს ბაზარი'))).data.items[0].title, 'ოქროს ბირჟა');
  // Withdrawing the basis takes the tenant off the site again without anyone unpublishing it.
  const g2 = (await owner.get('/api/admin/g/settings')).data;
  g2.data.publishableBases = ['owner', 'tenant', 'staff-visit'];
  await owner.put('/api/admin/g/settings', { data: g2.data, baseUpdatedAt: g2.updatedAt });
  assert.equal((await anon.get('/api/public/tenants?locale=ka')).data.total, 1);
  assert.ok(saved.status === 200);
});

test('notices: the site-wide bar is for critical, dated, short messages only', async () => {
  const bad = await editor.post('/api/admin/c/notices', { data: { text: { ka: 'ლიფტი არ მუშაობს', en: '' }, kind: 'service', placements: ['site'] } });
  assert.equal(bad.status, 422);
  assert.deepEqual(bad.data.errors.map((e) => e.code).sort(), ['siteNeedsCritical', 'siteNeedsEnd']);
  const today = (await owner.get('/api/admin/dashboard')).data.today;
  const made = await editor.post('/api/admin/c/notices', { data: { text: { ka: 'მთავარი შესასვლელი დროებით დაკეტილია', en: 'The main entrance is temporarily closed' }, kind: 'critical', placements: ['site'], startAt: today, endAt: today } });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  assert.equal((await anon.get('/api/public/notices?placement=site')).data.items.length, 0, 'a draft is not on the site');
  assert.equal((await editor.post(`/api/admin/c/notices/${made.data.id}/publish`)).status, 200);
  const live = (await anon.get('/api/public/notices?placement=site&locale=en')).data.items;
  assert.equal(live.length, 1);
  assert.equal(live[0].text, 'The main entrance is temporarily closed');
  assert.equal((await anon.get('/api/public/site?locale=ka')).data.notices[0].kind, 'critical', 'critical first');
  const sched = await editor.post(`/api/admin/c/notices/${made.data.id}/schedule`, { at: '2020-01-01T00:00:00Z' });
  assert.equal(sched.status, 422);
});

test('hours: one schedule feeds the site; bad times are refused', async () => {
  const list = (await owner.get('/api/admin/c/schedules')).data.items;
  const url = `/api/admin/c/schedules/${list[0].id}`;
  const doc = (await owner.get(url)).data;
  const broken = structuredClone(doc.data);
  broken.weekly[0].intervals = [{ open: '10:00', close: '14:00' }, { open: '13:00', close: '22:00' }];
  const bad = await owner.put(url, { data: broken, baseUpdatedAt: doc.updatedAt });
  assert.equal(bad.status, 422);
  assert.equal(bad.data.errors[0].code, 'intervalOverlap');
  doc.data.weekly[6] = { day: 'sun', closed: false, intervals: [{ open: '11:00', close: '21:00' }] };
  doc.data.exceptions = [{ dateFrom: '2027-01-01', dateTo: '2027-01-02', closed: true, intervals: [], reason: { ka: 'ახალი წელი', en: 'New Year' } }];
  doc.data.verification = { verified: true, verifiedOn: '2026-12-19', basis: 'owner', sourceNote: 'Owner, December 2026' };
  const ok = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const site = (await anon.get('/api/public/site?locale=en')).data;
  assert.deepEqual(site.hours.lines, ['Mon-Sat 10:00-22:00', 'Sun 11:00-21:00']);
  assert.equal(site.hours.verified, true);
  assert.equal(site.hours.schedule.exceptions[0].reason, 'New Year');
});

test('media: real images only; where a file is used is known; a used record cannot be binned', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAC0lEQVQIHWNgwAoAAB4AAfRzIj4AAAAASUVORK5CYII=', 'base64');
  const up = await editor.call('POST', '/api/admin/media?filename=zoommer-logo.png', png, { raw: true, headers: { 'Content-Type': 'image/png' } });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.equal(up.data.data.mime, 'image/png');
  assert.deepEqual([up.data.data.width, up.data.data.height], [2, 3]);
  assert.equal(up.data.warnings[0].code, 'altMissing');
  const file = await anon.get(up.data.data.url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');
  const again = await editor.call('POST', '/api/admin/media?filename=copy.png', png, { raw: true, headers: { 'Content-Type': 'image/png' } });
  assert.equal(again.data.duplicate, true);
  assert.equal(again.data.id, up.data.id);
  const fake = await editor.call('POST', '/api/admin/media?filename=x.png', Buffer.from('<html><script>alert(1)</script></html>'), { raw: true, headers: { 'Content-Type': 'image/png' } });
  assert.equal(fake.data.errors[0].code, 'unsupportedFile');
  const svg = await editor.call('POST', '/api/admin/media?filename=x.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect/></svg>'), { raw: true, headers: { 'Content-Type': 'image/svg+xml' } });
  assert.equal(svg.data.errors[0].code, 'unsafeSvg');
  const good = await editor.call('POST', '/api/admin/media?filename=mark.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20"/></svg>'), { raw: true, headers: { 'Content-Type': 'image/svg+xml' } });
  assert.deepEqual([good.data.data.width, good.data.data.height], [40, 20]);
  assert.match((await anon.get(good.data.data.url)).headers.get('content-security-policy'), /sandbox/);
  assert.equal((await anon.get('/media/..%2F..%2Fpackage.json')).status, 404);
  assert.equal((await viewer.call('POST', '/api/admin/media', png, { raw: true })).status, 403);

  const url = `/api/admin/c/tenants/${state.zoommer}`;
  const doc = (await owner.get(url)).data;
  doc.data.logo = up.data.id;
  const saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.status, 200);
  await owner.post(`${url}/publish`);
  assert.equal((await anon.get('/api/public/tenants/zoommer-store')).data.logo.url, up.data.data.url);
  const refs = (await owner.get(`/api/admin/c/media/${up.data.id}/references`)).data.items;
  assert.equal(refs[0].id, state.zoommer);
  const bin = await owner.post(`/api/admin/c/media/${up.data.id}/trash`);
  assert.equal(bin.status, 409);
  assert.equal(bin.data.error, 'referenced');
  const missing = structuredClone(saved.data.data);
  missing.logo = 'md_doesnotexist';
  assert.equal((await owner.put(url, { data: missing })).data.errors[0].code, 'missingReference');
});

test('bin, restore, permanent delete, bulk actions and saved views', async () => {
  const made = await editor.post('/api/admin/c/posts', { data: { type: 'news', title: { ka: 'საცდელი სიახლე', en: '' }, date: '2026-12-19', body: { ka: 'ტექსტი', en: '' } } });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  const id = made.data.id;
  assert.equal(made.data.data.slug, 'satsdeli-siakhle');
  const dup = await editor.post(`/api/admin/c/posts/${id}/duplicate`);
  assert.equal(dup.data.data.slug, 'satsdeli-siakhle-asli');
  const bulk = await editor.post('/api/admin/c/posts/bulk', { ids: [id, dup.data.id], action: 'publish' });
  assert.deepEqual(bulk.data.ok.sort(), [id, dup.data.id].sort());
  assert.equal((await anon.get('/api/public/posts?locale=ka&current=1')).data.total, 2);
  assert.equal((await anon.get('/api/public/posts?locale=en')).data.total, 0, 'no English title, no English post');
  assert.equal((await anon.get('/api/public/site?locale=ka')).data.flags.newsVisible, true);
  assert.equal((await anon.get('/api/public/site?locale=en')).data.flags.newsVisible, false);
  await editor.post(`/api/admin/c/posts/${id}/trash`);
  assert.equal((await anon.get('/api/public/posts?locale=ka')).data.total, 1);
  assert.equal((await editor.get('/api/admin/c/posts?trashed=1')).data.total, 1);
  assert.equal((await editor.post(`/api/admin/c/posts/${id}/destroy`)).status, 403, 'permanent delete is for admins');
  assert.equal((await editor.post(`/api/admin/c/posts/${id}/restore`)).status, 200);
  await owner.post(`/api/admin/c/posts/${id}/trash`);
  assert.equal((await owner.post(`/api/admin/c/posts/${id}/destroy`)).data.destroyed, true);
  assert.equal((await owner.get(`/api/admin/c/posts/${id}`)).status, 404);

  const view = await editor.post('/api/admin/views', { collection: 'tenants', name: 'დასადასტურებელი', query: { 'f.verification.verified': '0' }, shared: true });
  assert.equal(view.data.shared, false, 'only admins share a view with everyone');
  assert.equal((await editor.get('/api/admin/views?collection=tenants')).data.items.length, 1);
  assert.equal((await viewer.get('/api/admin/views?collection=tenants')).data.items.length, 0);
  assert.equal((await editor.del(`/api/admin/views/${view.data.id}`)).status, 200);
});

test('contact form: validated, rate-limited, stored for staff', async () => {
  const bad = await anon.post('/api/public/contact', { name: 'ნინო', message: 'გამარჯობა', topic: 'general' });
  assert.deepEqual(bad.data.errors.map((e) => e.code), ['emailOrPhoneRequired']);
  const ok = await anon.post('/api/public/contact', { name: 'ნინო', phone: '599 11 22 33', message: 'როდის იხსნება?', topic: 'general', locale: 'ka' });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const bot = await anon.post('/api/public/contact', { name: 'x', email: 'x@example.test', message: 'spam spam', topic: 'general', website: 'http://spam' });
  assert.equal(bot.status, 200);
  const inbox = (await editor.get('/api/admin/c/contacts')).data;
  assert.equal(inbox.total, 1, 'the bot message was not stored');
  const msg = (await editor.get(`/api/admin/c/contacts/${inbox.items[0].id}`)).data;
  assert.equal(msg.data.phone, '+995599112233');
  const forged = structuredClone(msg.data);
  forged.message = 'changed';
  forged.state = 'handled';
  const saved = await editor.put(`/api/admin/c/contacts/${msg.id}`, { data: forged });
  assert.equal(saved.data.data.message, 'როდის იხსნება?', 'a visitor message cannot be rewritten');
  assert.equal(saved.data.data.state, 'handled');
  for (let i = 0; i < 4; i++) await anon.post('/api/public/contact', { name: 'ნინო', email: 'n@example.test', message: 'კიდევ ერთი', topic: 'general' });
  assert.equal((await anon.post('/api/public/contact', { name: 'ნინო', email: 'n@example.test', message: 'კიდევ ერთი', topic: 'general' })).status, 429);
  assert.equal((await anon.get('/api/admin/c/contacts')).status, 401);
});

test('audit trail and static files', async () => {
  assert.equal((await editor.get('/api/admin/audit')).status, 403);
  const audit = (await owner.get('/api/admin/audit?limit=200')).data;
  for (const action of ['setup', 'login', 'publish', 'update', 'upload', 'trash', 'destroy', 'locked', 'userCreate']) {
    assert.ok(audit.actions.includes(action), action);
  }
  const hist = (await owner.get(`/api/admin/c/tenants/${state.zoommer}/history`)).data.items;
  assert.ok(hist.some((h) => h.action === 'publish'));
  const mod = await anon.get('/shared/hours.js');
  assert.equal(mod.status, 200);
  assert.match(mod.headers.get('content-type'), /javascript/);
  assert.equal((await anon.get('/shared/rules.js')).status, 404);
  assert.equal((await anon.get('/api/nope')).status, 404);

  // The admin page itself, and every script it loads.
  const adminRedirect = await anon.get('/admin');
  assert.equal(adminRedirect.status, 302);
  assert.equal(adminRedirect.headers.get('location'), '/admin/');
  const root = await anon.get('/');
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/ka', 'the site opens in the default language');
  const page = await anon.get('/admin/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal((await anon.get('/admin/c/tenants')).status, 200, 'any admin address serves the page');
  const seen = new Set();
  // The admin's script: start from the module the page names and follow every import.
  const entry = /<script type="module" src="([^"?]+)/.exec(String(page.data))?.[1];
  assert.match(entry || '', /^\/admin\/[\w/.-]+\.js$/, 'the admin page names its module');
  assert.match(String(page.data), /<script type="importmap">/, 'the admin page carries the import map for React');
  const queue = [entry];
  while (queue.length) {
    const url = queue.pop();
    if (seen.has(url)) continue;
    seen.add(url);
    const r = await anon.get(url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers.get('content-type'), /javascript/, url);
    for (const m of String(r.data).matchAll(/(?:from|import)\s+'([^']+\.js)'/g)) queue.push(new URL(m[1], `http://x${url}`).pathname);
  }
  assert.ok(seen.size >= 100, `only ${seen.size} scripts were reached`);
  // The page names every one of them up front (after the import map), so they load side by side;
  // and it names nothing that is not there.
  const html = String(page.data);
  const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  assert.ok(html.indexOf('<script type="importmap">') < html.indexOf('<link rel="modulepreload"'), 'the import map comes before the first module');
  assert.equal(new Set(preloaded).size, preloaded.length, 'a module is named twice');
  for (const url of seen) if (url !== entry) assert.ok(preloaded.includes(url), `${url} is not named in the admin page`);
  for (const url of preloaded) {
    const r = await anon.get(url);
    assert.equal(r.status, 200, `named in the admin page: ${url}`);
    assert.match(r.headers.get('content-type'), /javascript/, url);
  }
  assert.ok(!preloaded.some((url) => url.startsWith('/admin/js/')), 'the admin page names a script of the old admin');
  assert.equal((await anon.get('/admin/css/admin.css')).status, 200);
  assert.equal((await anon.get('/admin/js/../../src/config.js')).status, 404);

  const out = await owner.post('/api/admin/logout');
  assert.equal(out.status, 200);
  assert.equal((await owner.get('/api/admin/dashboard')).status, 401);
});
