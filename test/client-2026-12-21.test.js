// The state of the centre as of 2026-12-21, as the site and the
// admin now carry it: Vestel has left, Manamo is relocating, Daiso and Merab's gym are new, the
// floor labels follow the centre's printed map, and the link to the old site's map is gone.
// In-memory databases only; the accounts exist only inside this file.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { start } from '../src/server/main.js';
import { seed } from '../src/seed/seed.js';

const servers = {};
let dataDir;
let owner;

async function boot(name, overrides) {
  const dir = path.join(dataDir, name);
  fs.mkdirSync(dir, { recursive: true });
  const cfg = { ...config, port: 0, dataDir: dir, siteUrl: 'https://tbilisicentral.example', ...overrides };
  const srv = await start(cfg, ':memory:', { prepare: (db) => seed(db, cfg, { log: () => {} }) });
  srv.base = `http://127.0.0.1:${srv.address.port}`;
  servers[name] = srv;
  return srv;
}

async function staff(srv) {
  const password = crypto.randomBytes(12).toString('base64url');
  const email = `owner-${crypto.randomBytes(3).toString('hex')}@tc.test`;
  srv.auth.insertUser({ email, name: 'Test owner', role: 'owner', locales: [], uiLang: 'ka', password });
  const res = await fetch(`${srv.base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(res.status, 200);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const { csrf } = await res.json();
  const call = async (method, url, body) => {
    const r = await fetch(srv.base + url, { method, redirect: 'manual', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: r.status, data };
  };
  return { get: (u) => call('GET', u), post: (u, b = {}) => call('POST', u, b), put: (u, b) => call('PUT', u, b) };
}

const get = async (srv, url) => {
  const r = await fetch(srv.base + url, { redirect: 'manual' });
  return { status: r.status, type: r.headers.get('content-type') || '', body: await r.text() };
};
const landing = async (srv, locale = 'ka') => JSON.parse((await get(srv, `/api/public/landing?locale=${locale}`)).body);
const fold = (s) => s.toLowerCase();

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-client-test-'));
  await boot('strict', { publicPreview: false });
  await boot('preview', { publicPreview: true });
  owner = await staff(servers.strict);
});

after(async () => {
  for (const s of Object.values(servers)) await s.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('Vestel has left: kept in the admin as a closed record, gone from every public view', async () => {
  const preview = await landing(servers.preview);
  assert.equal(preview.tenants.some((t) => t.slug === 'vestel'), false);
  assert.equal(JSON.stringify(preview).includes('Vestel'), false, 'not even as a search word');
  for (const s of Object.values(servers)) {
    assert.equal((await get(s, '/ka/shops/vestel')).status, 404);
    assert.equal((await get(s, '/sitemap.xml')).body.includes('vestel'), false);
  }
  const list = (await owner.get('/api/admin/c/tenants?q=vestel')).data;
  assert.equal(list.total, 1, 'the record itself is still there');
  const doc = (await owner.get(`/api/admin/c/tenants/${list.items[0].id}`)).data;
  assert.equal(doc.data.lifecycle, 'closed');
  assert.match(doc.data.verification.sourceNote, /2026-12-21/);
  const pub = await owner.post(`/api/admin/c/tenants/${list.items[0].id}/publish`);
  assert.equal(pub.status, 422);
  assert.ok(pub.data.errors.some((e) => e.code === 'closedCannotPublish'));
});

test('Daiso and the gym are new records: shown in a preview, with nothing the client did not give', async () => {
  const preview = await landing(servers.preview);
  const daiso = preview.tenants.find((t) => t.slug === 'daiso');
  const gym = preview.tenants.find((t) => t.slug === 'merab-dvalishvili-mma-academy');
  assert.ok(daiso && gym);
  assert.equal(daiso.title, 'Daiso');
  assert.equal(daiso.logo.src, '/static/assets/logos-2025/daiso.png');
  const logo = await get(servers.preview, daiso.logo.src);
  assert.equal(logo.status, 200);
  assert.match(logo.type, /image\/png/);
  assert.equal(gym.logo, undefined, 'no logo was supplied for the gym');
  for (const t of [daiso, gym]) {
    assert.equal(t.floor, undefined, `${t.slug}: no floor until the client gives one`);
    assert.equal(t.hours, undefined, `${t.slug}: no hours`);
    assert.equal(t.phone, undefined, `${t.slug}: no phone`);
    assert.equal(t.confirmed, false);
  }
  // The client's own words find the gym.
  assert.ok(fold(gym.search).includes('მერაბის დარბაზი'));
  assert.ok(fold(daiso.search).includes('დაისო'));
  assert.equal((await get(servers.preview, '/ka/shops/daiso')).status, 200);
  assert.equal((await get(servers.preview, '/en/shops/merab-dvalishvili-mma-academy')).status, 200);
});

test('the strict site still shows none of it, and no working note reaches any visitor', async () => {
  const strict = await landing(servers.strict);
  assert.equal(strict.tenants.length, 0);
  for (const s of Object.values(servers)) {
    assert.equal((await get(s, '/ka/shops/daiso')).status, s === servers.strict ? 404 : 200);
    for (const locale of ['ka', 'en']) {
      const body = JSON.stringify(await landing(s, locale));
      for (const word of ['Entered on 2026-12-22', 'not yet checked by staff', 'Presence to be confirmed', 'Not in the centre', 'Not on the centre', 'printed map', 'closed record']) {
        assert.equal(body.includes(word), false, `${word} leaked (${locale})`);
      }
    }
  }
  assert.equal(JSON.stringify(strict).includes('Daiso'), false);
  assert.equal(JSON.stringify(strict).includes('Dvalishvili'), false);
});

test('Manamo is relocating: new name and logo from the client files, no floor', async () => {
  const preview = await landing(servers.preview);
  const manamo = preview.tenants.find((t) => t.slug === 'manamo');
  assert.equal(manamo.title, 'Manamo Home');
  assert.equal(manamo.floor, undefined);
  assert.equal(manamo.logo.src, '/static/assets/logos-2025/manamo-home.png');
  assert.equal((await get(servers.preview, manamo.logo.src)).status, 200);
});

test('logos and names from the client files; the old site logos stay where the client sent none', async () => {
  const preview = await landing(servers.preview);
  const by = (slug) => preview.tenants.find((t) => t.slug === slug);
  const fromClient = { zoommer: 'zoommer', beko: 'beko', flo: 'flo', terranova: 'terranova', lotus: 'lotus-centre', 'kontakt-home': 'kontakt' };
  for (const [slug, file] of Object.entries(fromClient)) {
    assert.equal(by(slug).logo.src, `/static/assets/logos-2025/${file}.png`, slug);
    assert.equal((await get(servers.preview, by(slug).logo.src)).status, 200, slug);
  }
  assert.equal(by('kontakt-home').title, 'Kontakt');
  assert.ok(fold(by('kontakt-home').search).includes('kontakt home'), 'the old name still finds it');
  assert.equal(by('lotus').kind, 'ესთეტიკური მედიცინის ცენტრი');
  for (const slug of ['penti', 'tbc-bank', 'metromart', 'lc-waikiki', 'madame-coco']) assert.match(by(slug).logo.src, /^\/static\/assets\/logos\//, slug);
  // Every logo any record points at is a file that exists.
  for (const t of preview.tenants) if (t.logo) assert.equal((await get(servers.preview, t.logo.src)).status, 200, t.slug);
});

test('floor labels follow the printed map (-1, 0, 1, 3, 4, hotel 5 and 6) and stay off the strict site', async () => {
  const floors = (await owner.get('/api/admin/c/floors?limit=20&sort=levelIndex')).data.items;
  const docs = await Promise.all(floors.map((f) => owner.get(`/api/admin/c/floors/${f.id}`)));
  const labels = Object.fromEntries(docs.map((d) => [d.data.data.key, d.data.data.shortLabel]));
  assert.deepEqual(labels, { L0: '-1', L1: '0', L2: '1', L3: '3', L4: '4', L5: '5', L6: '6' });
  const preview = await landing(servers.preview);
  const floor = (slug) => preview.tenants.find((t) => t.slug === slug).floor;
  assert.equal(floor('gold-market'), '-1');
  assert.equal(floor('kontakt-home'), '0');
  assert.equal(floor('terranova'), '1');
  assert.equal(floor('zoommer'), '3');
  assert.equal(floor('flo'), '1, 3');
  assert.equal(floor('central-food-station'), '4');
  assert.equal(floor('hotel-tbilisi-central'), '5, 6');
  // The ticket office floor is stored (level 3 of the map) but is not public while floor labels are off.
  const venue = (await owner.get('/api/admin/g/venue')).data;
  const l3 = docs.find((d) => d.data.data.key === 'L3').data.id;
  assert.equal(venue.data.railway.ticketOfficeFloor, l3);
  const site = JSON.parse((await get(servers.strict, '/api/public/site?locale=ka')).body);
  assert.equal(site.floors.length, 0);
  assert.equal(site.venue.railway.ticketOfficeFloor ?? null, null);
});

test('the map link: none while the old map is out of date; an uploaded map or a typed address brings it back', async () => {
  assert.equal((await landing(servers.strict)).centreMapUrl ?? null, null);
  assert.equal((await landing(servers.preview)).centreMapUrl ?? null, null);
  const home = (await owner.get('/api/admin/g/home')).data;
  const typed = await owner.put('/api/admin/g/home', { data: { ...home.data, centreMapUrl: 'https://example.org/map' }, baseUpdatedAt: home.updatedAt });
  assert.equal(typed.status, 200, JSON.stringify(typed.data));
  assert.equal((await landing(servers.strict)).centreMapUrl, 'https://example.org/map');
  const media = (await owner.get('/api/admin/c/media?q=tc-logo-ka-black')).data.items[0];
  const again = (await owner.get('/api/admin/g/home')).data;
  const filed = await owner.put('/api/admin/g/home', { data: { ...again.data, centreMapFile: media.id }, baseUpdatedAt: again.updatedAt });
  assert.equal(filed.status, 200, JSON.stringify(filed.data));
  assert.equal((await landing(servers.strict)).centreMapUrl, '/static/assets/brand/tc-logo-ka-black.png', 'the uploaded file wins over the typed address');
});

test("the centre's own logo files are in the media library and are served", async () => {
  const items = (await owner.get('/api/admin/c/media?q=tc-logo&limit=20')).data.items;
  assert.equal(items.length, 4);
  for (const name of ['ka-black', 'ka-white', 'en-black', 'en-white']) {
    const file = await get(servers.strict, `/static/assets/brand/tc-logo-${name}.png`);
    assert.equal(file.status, 200, name);
    assert.match(file.type, /image\/png/);
  }
});

test('records the client did not mention are flagged for the review, not removed', async () => {
  for (const name of ['Mumuso', 'Home is']) {
    const list = (await owner.get(`/api/admin/c/tenants?q=${encodeURIComponent(name)}`)).data;
    const doc = (await owner.get(`/api/admin/c/tenants/${list.items[0].id}`)).data;
    assert.equal(doc.data.lifecycle, 'open', name);
    assert.equal(doc.data.verification.reviewOn, '2026-12-24', name);
    assert.match(doc.data.verification.researchNotes, /Not on the centre's printed map/, name);
  }
});
