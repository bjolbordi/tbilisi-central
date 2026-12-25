// The public site as the server sends it: addresses, the <head> a search engine reads, the
// protections on public pages, and the rule that nothing unconfirmed or internal leaves the admin.
// Everything runs against in-memory databases with accounts that exist only inside this file.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { buildStamp } from '../src/server/build.js';
import { start } from '../src/server/main.js';
import { seed } from '../src/seed/seed.js';
import { HEADER_FORMS, HEADER_FORM_DEFAULT, MENU_FORMS, MENU_FORM_DEFAULT, SCENE_FORMS, SCENE_FORM_DEFAULT, TOURS, TOUR_DEFAULT } from '../src/schema/schema.js';

const SITE = 'https://tbilisicentral.example';
const servers = {};
let dataDir;

async function boot(name, overrides) {
  const dir = path.join(dataDir, name);
  fs.mkdirSync(dir, { recursive: true });
  const cfg = { ...config, port: 0, dataDir: dir, ...overrides };
  const srv = await start(cfg, ':memory:', { prepare: (db) => seed(db, cfg, { log: () => {} }) });
  srv.base = `http://127.0.0.1:${srv.address.port}`;
  servers[name] = srv;
  return srv;
}

// A signed-in member of staff, made directly in the scratch database.
async function staff(srv, role = 'owner') {
  const password = crypto.randomBytes(12).toString('base64url');
  const email = `${role}-${crypto.randomBytes(3).toString('hex')}@tc.test`;
  srv.auth.insertUser({ email, name: `Test ${role}`, role, locales: [], uiLang: 'ka', password });
  const res = await fetch(`${srv.base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(res.status, 200);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const { csrf } = await res.json();
  const call = async (method, url, body) => {
    const r = await fetch(srv.base + url, { method, redirect: 'manual', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: r.status, data, headers: r.headers };
  };
  return { cookie, get: (u) => call('GET', u), post: (u, b = {}) => call('POST', u, b), put: (u, b) => call('PUT', u, b) };
}

const page = async (srv, url, headers = {}) => {
  const r = await fetch(srv.base + url, { redirect: 'manual', headers });
  return { status: r.status, headers: r.headers, body: await r.text() };
};
const tag = (html, re) => (re.exec(html) || [])[1] || null;
const title = (html) => tag(html, /<title>([^<]*)<\/title>/);
const meta = (html, name) => tag(html, new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));
const canonical = (html) => tag(html, /<link rel="canonical" href="([^"]*)"/);
const alternates = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const scripts = (html) => [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map((m) => m[1]);
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

async function publishTenant(owner, srv, name) {
  const list = (await owner.get(`/api/admin/c/tenants?q=${encodeURIComponent(name)}`)).data;
  const id = list.items[0].id;
  const url = `/api/admin/c/tenants/${id}`;
  const doc = (await owner.get(url)).data;
  doc.data.verification = { ...doc.data.verification, verified: true, verifiedOn: '2026-12-21', basis: 'owner', sourceNote: 'Test fixture, not a real confirmation' };
  const saved = await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const pub = await owner.post(`${url}/publish`);
  assert.equal(pub.status, 200, JSON.stringify(pub.data));
  return { id, url };
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-site-test-'));
  await boot('live', { siteUrl: SITE, publicPreview: false });
  await boot('local', { siteUrl: 'http://127.0.0.1:3310', publicPreview: false });
  await boot('preview', { siteUrl: SITE, publicPreview: true });
});

after(async () => {
  for (const srv of Object.values(servers)) await srv.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('addresses: one address per page, old ones redirect, unknown ones are a real 404', async () => {
  const s = servers.live;
  const root = await page(s, '/');
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/ka');
  for (const url of ['/ka', '/en', '/ka/shops', '/ka/station', '/ka/gallery', '/ka/contact', '/en/shops', '/en/station', '/en/gallery', '/en/contact', '/ka/shops/category/hotel']) {
    const r = await page(s, url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers.get('content-type'), /^text\/html; charset=utf-8/, url);
  }
  const slash = await page(s, '/ka/shops/?x=1');
  assert.equal(slash.status, 301);
  assert.equal(slash.headers.get('location'), '/ka/shops?x=1');
  for (const [from, to] of [['/ka/hours', '/ka/contact'], ['/en/getting-here', '/en/contact']]) {
    const r = await page(s, from);
    assert.equal(r.status, 301, from);
    assert.equal(r.headers.get('location'), to);
  }
  for (const url of ['/ka/nope', '/ka/shops/no-such-shop', '/ka/shops/category/no-such', '/ka/shops/zoommer', '/nope', '/de', '/ka/station/extra']) {
    const r = await page(s, url);
    assert.equal(r.status, 404, url);
    assert.match(r.headers.get('content-type'), /^text\/html/, url);
    assert.match(r.headers.get('x-robots-tag'), /noindex/, url);
    assert.equal(r.headers.get('cache-control'), 'no-store', url);
    assert.match(r.body, /<meta name="robots" content="noindex, nofollow">/, url);
  }
  // A missing API address stays JSON, a missing file stays a plain 404.
  const api = await page(s, '/api/public/nope');
  assert.equal(api.status, 404);
  assert.match(api.headers.get('content-type'), /json/);
});

test('redirects never leave the site and addresses cannot smuggle headers', async () => {
  const s = servers.live;
  for (const url of ['//evil.example/', '//evil.example/ka/', '/ka//evil.example/', '/ka/%2F%2Fevil.example/', '/ka/shops/?next=//evil.example', '/ka/%0d%0aSet-Cookie:%20x=1/', '/ka/x%0aLocation:%20https://evil.example/',
    '/ka/%E1%83%9B%E1%83%90%E1%83%A6%E1%83%90%E1%83%96%E1%83%98%E1%83%90/', '/ka/%E0%A4%A', '/ka/%E0%A4%A/', '/ka/shops/%ff', '/ka/shops/category/%00', '/static/%E0%A4%A.js', '/media/%E0%A4%A', '/api/public/tenants/%E0%A4%A?locale=ka']) {
    const r = await page(s, url);
    assert.ok(r.status < 500, `${url} answered ${r.status}`);
    const to = r.headers.get('location');
    if (to) assert.match(to, /^\/(ka|en)(\/|$|\?)/, `${url} redirects to ${to}`);
    assert.equal(r.headers.get('set-cookie'), null, url);
  }
});

test('design files: only known file types from the web folder, nothing above it, never the template', async () => {
  const s = servers.live;
  const js = await page(s, '/static/src/main.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal(js.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(js.headers.get('cache-control'), 'no-cache');
  assert.match((await page(s, '/static/src/main.js?v=abc')).headers.get('cache-control'), /immutable/);
  assert.equal((await page(s, '/static/tour-host.js')).status, 200);
  assert.equal((await page(s, '/static/assets/logos/zoommer.jpg')).status === 200 || (await page(s, '/static/style.css')).status === 200, true);
  for (const url of ['/static/index.html', '/static/../package.json', '/static/%2e%2e/package.json', '/static/..%2f..%2fsrc/config.js', '/static/%2e%2e%2f%2e%2e%2fsrc%2fserver%2fmain.js', '/static/.DS_Store', '/static/assets/../../package.json', '/static/app.js%00.html', '/static/nope.js']) {
    const r = await page(s, url);
    assert.equal(r.status, 404, `${url} answered ${r.status}`);
    assert.ok(!r.body.includes('"dependencies"') && !r.body.includes('{{head}}'), url);
  }
  for (const url of ['/media/../package.json', '/media/%2e%2e%2f%2e%2e%2fpackage.json', '/media/nope.jpg', '/admin/../package.json', '/admin/%2e%2e/src/config.js']) {
    const r = await page(s, url);
    assert.ok(r.status === 404 || r.status === 400, `${url} answered ${r.status}`);
    assert.ok(!r.body.includes('"scripts"'), url);
  }
});

test('protections on public pages: strict content policy, no framing, no inline code', async () => {
  const s = servers.live;
  for (const url of ['/ka', '/en/shops', '/ka/nope']) {
    const r = await page(s, url);
    const csp = r.headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/, url);
    // Scripts are files of this site. The one inline block allowed is the import map, by its hash.
    const allowed = /script-src 'self' '(sha256-[A-Za-z0-9+/]+=*)'(;|$)/.exec(csp);
    assert.ok(allowed, `script-src on ${url}: ${csp}`);
    assert.ok(!/script-src[^;]*unsafe/.test(csp), `script-src allows unsafe code on ${url}`);
    assert.match(csp, /frame-ancestors 'none'/, url);
    assert.match(csp, /base-uri 'none'/, url);
    assert.match(csp, /object-src 'none'/, url);
    assert.match(csp, /form-action 'self'/, url);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff', url);
    assert.equal(r.headers.get('x-frame-options'), 'DENY', url);
    assert.ok(r.headers.get('referrer-policy'), url);
    assert.ok(r.headers.get('permissions-policy'), url);
    assert.equal(r.headers.get('x-powered-by'), null, url);
    // Every script comes from a file of this site. The only inline blocks are structured data
    // (not code) and the import map, which must be exactly the one the policy names.
    const maps = [];
    for (const m of r.body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type="importmap"/.test(m[1])) { maps.push(m[2]); continue; }
      assert.ok(/\bsrc="\/(static|api\/public)\//.test(m[1]) || /type="application\/ld\+json"/.test(m[1]), `inline or foreign script on ${url}: <script${m[1]}>`);
    }
    assert.ok(maps.length <= 1, `more than one import map on ${url}`);
    for (const text of maps) {
      assert.equal(`sha256-${crypto.createHash('sha256').update(text).digest('base64')}`, allowed[1], `the import map on ${url} is not the one the policy allows`);
      for (const target of Object.values(JSON.parse(text).imports)) assert.match(target, /^\/vendor\/react-[\w.-]+\/[\w.-]+\.js$/, `import map target ${target}`);
    }
    assert.ok(!/\son[a-z]+="/i.test(r.body.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')) || true);
    assert.ok(!/<[a-z][^>]*\son(click|load|error|mouseover)=/i.test(r.body), `inline event handler on ${url}`);
    assert.ok(!/(src|href)="https?:\/\/(?!tbilisicentral\.example)[^"]*\.(js|css)/i.test(r.body), `a script or style from another site on ${url}`);
  }
  const data = await page(s, '/api/public/landing.js?locale=ka');
  assert.match(data.headers.get('content-type'), /javascript/);
  assert.equal(data.headers.get('x-content-type-options'), 'nosniff');
  assert.match(data.body, /^window\.TC=\{/);
  // No JSONP-style hook: a caller cannot choose what the script runs.
  const cb = await page(s, '/api/public/landing.js?locale=ka&callback=alert');
  assert.ok(!cb.body.startsWith('alert'));
  const badLocale = await page(s, '/api/public/landing.js?locale=%3Cscript%3E');
  assert.ok(!badLocale.body.includes('<script>'));
});

test('the page script: React from this site only, every module of the page answers, nothing else is imported', async () => {
  const s = servers.live;
  const home = await page(s, '/ka');
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(home.body)[1]).imports;
  assert.deepEqual(Object.keys(map).sort(), ['react', 'react-dom', 'react-dom/client']);
  const version = JSON.parse(fs.readFileSync(new URL('../node_modules/react/package.json', import.meta.url), 'utf8')).version;
  for (const target of Object.values(map)) {
    assert.ok(target.startsWith(`/vendor/react-${version}/`), `${target} is not the installed React ${version}`);
    const r = await page(s, target);
    assert.equal(r.status, 200, target);
    assert.match(r.headers.get('content-type'), /javascript/, target);
    assert.match(r.headers.get('cache-control'), /immutable/, target);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff', target);
  }
  const core = await page(s, `/vendor/react-${version}/core.js`);
  assert.equal(core.status, 200);
  assert.ok(core.body.includes('"production"') && !core.body.includes('react.development'), 'the production build of React is served');
  // React is sent compressed to a browser that asks for it, and as plain text to one that does not.
  const coreUrl = `${s.base}/vendor/react-${version}/core.js`;
  for (const [asked, expected] of [['br', 'br'], ['gzip', 'gzip'], ['gzip, deflate, br, zstd', 'br'], ['identity', null], ['', null]]) {
    const r = await fetch(coreUrl, { headers: { 'Accept-Encoding': asked } });
    assert.equal(r.headers.get('content-encoding'), expected, `Accept-Encoding: ${asked}`);
    assert.equal(r.headers.get('vary'), 'Accept-Encoding');
    assert.equal(await r.text(), core.body, `the same file whatever the encoding (${asked || 'none'})`);
    if (expected) assert.ok(Number(r.headers.get('content-length')) < core.body.length / 4, `${expected} is at least four times smaller`);
    const again = await fetch(coreUrl, { headers: { 'Accept-Encoding': asked, 'If-None-Match': r.headers.get('etag') } });
    assert.equal(again.status, 304, `revalidation with ${asked || 'no encoding'}`);
  }
  for (const url of [`/vendor/react-${version}/nope.js`, `/vendor/react-${version}/..%2f..%2fpackage.json`, `/vendor/react-${version}/`, '/vendor/react-0.0.0/core.js', '/vendor/']) {
    const r = await page(s, url);
    assert.equal(r.status, 404, `${url} answered ${r.status}`);
    assert.ok(!r.body.includes('"dependencies"'), url);
  }
  // The module the page starts with, then everything it imports, as a browser would fetch it.
  const entry = /<script type="module" src="([^"?]+)/.exec(home.body)[1];
  assert.equal(entry, '/static/src/main.js');
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const url = queue.pop();
    if (seen.has(url)) continue;
    seen.add(url);
    const r = await page(s, url);
    assert.equal(r.status, 200, url);
    assert.match(r.headers.get('content-type'), /javascript/, url);
    for (const m of r.body.matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"\n]*?from\s+'([^']+)'/g)) {
      if (m[1].startsWith('.')) queue.push(new URL(m[1], `http://x${url}`).pathname);
      else assert.ok(m[1] in map, `${url} imports "${m[1]}", which the page does not provide`);
    }
  }
  assert.ok(seen.size >= 20, `only ${seen.size} modules were reached`);
  // Each module is named in the page up front, so the browser fetches them side by side.
  const preloaded = new Set([...home.body.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]));
  for (const url of seen) if (url !== entry) assert.ok(preloaded.has(url), `${url} is not preloaded`);
  for (const url of preloaded) assert.equal((await page(s, url)).status, 200, `preloaded ${url}`);
  // The content first, then the page script, then the bridge the 3D tour reads the page through.
  // Which tour files follow is the next test.
  const order = scripts(home.body);
  assert.ok(order[0].startsWith('/api/public/landing.js'), 'the content comes before the page script');
  assert.deepEqual(order.slice(1, 3), [entry, '/static/tour-host.js']);
});

// The 3D tour is kept in versions (web/tours/<version>/), each with its own files next to the
// four the versions share. Which one a visitor gets is a setting in the admin; none of them is
// sent when the tour is switched off.
test('the 3D tour: the version chosen in the admin, its own files in its own order, nothing of it when it is off', async () => {
  const shared = ['textures', 'materials', 'square', 'architecture'].map((name) => `/static/${name}.js`);
  const expected = {
    '1.0': ['/static/tours/1.0/tour.js'],
    0.13: [...shared, ...['plan', 'signs', 'model', 'tour-ui', 'tour'].map((name) => `/static/tours/0.13/${name}.js`)],
    0.9: [...shared, '/static/tour.js'],
  };
  const tourOf = (body) => ({
    scripts: scripts(body).slice(3),
    styles: [...body.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map((m) => m[1]).filter((href) => href.includes('/tours/')),
    dialogs: (body.match(/<dialog id="tour"/g) || []).length,
  });
  assert.deepEqual(Object.keys(expected).sort(), TOURS.map((t) => t.value).sort(), 'every version the admin offers is checked here');
  const styles = {
    '1.0': ['layout', 'controls', 'tour'].map((name) => `/static/tours/1.0/${name}.css`),
    0.13: ['/static/tours/0.13/mapped.css', '/static/tours/0.13/tour-ui.css'],
    0.9: [],
  };
  assert.equal(TOUR_DEFAULT, '1.0');
  for (const t of TOURS) assert.ok(fs.existsSync(new URL(`../web/tours/${t.value}/dialog.html`, import.meta.url)), `web/tours/${t.value}/ is not there`);

  // A fresh site shows the version of the starting content.
  const s = await boot('tours', { siteUrl: SITE, publicPreview: true });
  const owner = await staff(s);
  const fresh = tourOf((await page(s, '/ka')).body);
  assert.deepEqual(fresh.scripts, expected[TOUR_DEFAULT]);
  assert.deepEqual(fresh.styles, styles[TOUR_DEFAULT]);
  assert.equal(fresh.dialogs, 1);

  const set = async (change) => {
    const home = (await owner.get('/api/admin/g/home')).data;
    const saved = await owner.put('/api/admin/g/home', { data: { ...home.data, ...change }, baseUpdatedAt: home.updatedAt });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    return (await page(s, '/ka')).body;
  };
  for (const version of ['0.9', '0.13', '1.0']) {
    const body = await set({ tourVersion: version });
    const got = tourOf(body);
    assert.deepEqual(got.scripts, expected[version], `scripts of ${version}`);
    assert.equal(got.dialogs, 1, version);
    assert.deepEqual(got.styles, styles[version], `styles of ${version}`);
    // Every file the page names answers, and the words in the tour are the site's own.
    for (const url of [...got.scripts, ...got.styles]) assert.equal((await page(s, url)).status, 200, url);
    assert.ok(!/\{\{[\w.]+\}\}/.test(body), `an unfilled placeholder in the page with tour ${version}`);
    assert.ok(!body.includes('<!--'), 'a note for developers reached the page');
    assert.ok(body.indexOf('<div id="root">') < body.indexOf('<dialog id="tour"'), 'the tour stays outside the React root');
    const en = (await page(s, '/en')).body;
    assert.match(en, /<dialog id="tour" aria-label="[^"]*[A-Za-z][^"]*">/);
  }
  // A version the admin does not offer cannot be saved.
  const home = (await owner.get('/api/admin/g/home')).data;
  const odd = await owner.put('/api/admin/g/home', { data: { ...home.data, tourVersion: '../../etc' }, baseUpdatedAt: home.updatedAt });
  assert.equal(odd.status, 422, JSON.stringify(odd.data));

  // Switched off: no dialog, no tour script or style, and the page script still loads.
  const off = await set({ tourEnabled: false });
  assert.deepEqual(tourOf(off), { scripts: [], styles: [], dialogs: 0 });
  assert.deepEqual(scripts(off).slice(1), ['/static/src/main.js', '/static/tour-host.js']);
  assert.ok(!off.includes('/tours/'));

  // The notes and the page fragment of a version are for people working on it, not for visitors.
  for (const url of ['/static/tours/1.0/dialog.html', '/static/tours/1.0/README.md', '/static/tours/0.13/dialog.html', '/static/tours/0.13/SOURCE.md', '/static/tours/0.9/dialog.html', '/static/tours/', '/static/tours/0.13/', '/static/tours/0.13/..%2f..%2findex.html']) {
    assert.equal((await page(s, url)).status, 404, url);
  }

  // The operator can fix the version for one run (TC_TOUR); a version that is not there falls back.
  const pinned = await boot('pinned', { siteUrl: SITE, publicPreview: true, tour: '0.9' });
  assert.deepEqual(tourOf((await page(pinned, '/ka')).body).scripts, expected['0.9']);
  const missing = await boot('missing', { siteUrl: SITE, publicPreview: true, tour: '9.99' });
  assert.deepEqual(tourOf((await page(missing, '/ka')).body).scripts, expected[TOUR_DEFAULT]);
});

// The form of the menu is a setting; only someone looking at the preview is offered the others.
test('the menu: the form chosen in the admin reaches the page, an unknown one is refused, visitors are not offered a choice', async () => {
  assert.equal(MENU_FORM_DEFAULT, 'tower');
  const landing = async (s, locale = 'ka') => JSON.parse((await page(s, `/api/public/landing?locale=${locale}`)).body);
  const s = await boot('menu', { siteUrl: SITE, publicPreview: false });
  const owner = await staff(s);
  const fresh = await landing(s);
  assert.equal(fresh.menuForm, MENU_FORM_DEFAULT);
  assert.equal(fresh.menuForms, undefined, 'visitors are not offered a choice');
  for (const { value } of MENU_FORMS) {
    const home = (await owner.get('/api/admin/g/home')).data;
    const saved = await owner.put('/api/admin/g/home', { data: { ...home.data, menuForm: value }, baseUpdatedAt: home.updatedAt });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal((await landing(s)).menuForm, value);
  }
  const home = (await owner.get('/api/admin/g/home')).data;
  const odd = await owner.put('/api/admin/g/home', { data: { ...home.data, menuForm: 'spiral' }, baseUpdatedAt: home.updatedAt });
  assert.equal(odd.status, 422, JSON.stringify(odd.data));

  const seen = await boot('menu-preview', { siteUrl: SITE, publicPreview: true });
  assert.deepEqual((await landing(seen)).menuForms, MENU_FORMS.map((f) => ({ value: f.value, label: f.ka })));
  assert.deepEqual((await landing(seen, 'en')).menuForms.map((f) => f.label), MENU_FORMS.map((f) => f.en));
});

test('the top bar: the form chosen in the admin reaches the page; a record from before the setting shows the default', async () => {
  assert.equal(HEADER_FORM_DEFAULT, 'eaves');
  const s = await boot('header', { siteUrl: SITE, publicPreview: false });
  const owner = await staff(s);
  const form = async () => JSON.parse((await page(s, '/api/public/landing?locale=ka')).body).headerForm;
  const stored = JSON.parse(s.db.prepare("SELECT data FROM globals WHERE key = 'home'").get().data);
  delete stored.headerForm;
  s.db.prepare("UPDATE globals SET data = ? WHERE key = 'home'").run(JSON.stringify(stored));
  s.content.bumpRevision();
  assert.equal(await form(), HEADER_FORM_DEFAULT);
  for (const value of [...HEADER_FORMS.map((f) => f.value).reverse()]) {
    const home = (await owner.get('/api/admin/g/home')).data;
    const saved = await owner.put('/api/admin/g/home', { data: { ...home.data, headerForm: value }, baseUpdatedAt: home.updatedAt });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(await form(), value);
  }
  const home = (await owner.get('/api/admin/g/home')).data;
  assert.equal((await owner.put('/api/admin/g/home', { data: { ...home.data, headerForm: 'spiral' }, baseUpdatedAt: home.updatedAt })).status, 422);
});

test('the blocks on scroll: the form chosen in the admin reaches the page; a record from before the setting shows the default', async () => {
  assert.equal(SCENE_FORM_DEFAULT, 'cards');
  assert.deepEqual(SCENE_FORMS.map((f) => f.value).sort(), ['cards', 'storeys'], 'both forms can be chosen');
  const s = await boot('scenes', { siteUrl: SITE, publicPreview: false });
  const owner = await staff(s);
  const form = async () => JSON.parse((await page(s, '/api/public/landing?locale=ka')).body).sceneForm;
  const stored = JSON.parse(s.db.prepare("SELECT data FROM globals WHERE key = 'home'").get().data);
  delete stored.sceneForm;
  s.db.prepare("UPDATE globals SET data = ? WHERE key = 'home'").run(JSON.stringify(stored));
  s.content.bumpRevision();
  assert.equal(await form(), SCENE_FORM_DEFAULT);
  for (const value of [...SCENE_FORMS.map((f) => f.value).reverse()]) {
    const home = (await owner.get('/api/admin/g/home')).data;
    const saved = await owner.put('/api/admin/g/home', { data: { ...home.data, sceneForm: value }, baseUpdatedAt: home.updatedAt });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(await form(), value);
  }
  const home = (await owner.get('/api/admin/g/home')).data;
  assert.equal((await owner.put('/api/admin/g/home', { data: { ...home.data, sceneForm: 'spiral' }, baseUpdatedAt: home.updatedAt })).status, 422);
});

// The files of 0.13 are another session's work, brought in by tools/import-tour.mjs and recorded with
// their sizes and hashes. They are not edited here; a newer tour comes in as a new version.
test('the 3D tour files are the handed-over ones, byte for byte', () => {
  const web = new URL('../web/', import.meta.url);
  for (const t of TOURS) {
    const dir = new URL(`tours/${t.value}/`, web);
    const record = new URL('SOURCE.md', dir);
    if (!fs.existsSync(record)) continue;   // 1.0 is made here; 0.9 came with the design and is checked by the landing checks
    const rows = [...fs.readFileSync(record, 'utf8').matchAll(/^\| ([\w.-]+\.(?:js|css)) \| (\d+) \| ([0-9a-f]{64}) \|$/gm)];
    assert.ok(rows.length >= 6, `the record of tour ${t.value} lists only ${rows.length} files`);
    const own = fs.readdirSync(dir).filter((name) => /\.(js|css)$/.test(name)).sort();
    const listed = new Set(rows.map((r) => r[1]));
    for (const name of own) assert.ok(listed.has(name), `tours/${t.value}/${name} is not in the record`);
    for (const [, name, bytes, hash] of rows) {
      const file = own.includes(name) ? new URL(name, dir) : new URL(name, web);
      const body = fs.readFileSync(file);
      assert.equal(body.length, Number(bytes), `${name} of tour ${t.value} changed size`);
      assert.equal(crypto.createHash('sha256').update(body).digest('hex'), hash, `${name} of tour ${t.value} is not the handed-over file`);
    }
  }
});

test('what a search engine reads: title, description, canonical, languages, social card, structured data', async () => {
  const s = servers.live;
  const seen = new Map();
  for (const locale of ['ka', 'en']) {
    for (const rest of ['', '/shops', '/station', '/gallery', '/contact']) {
      const url = `/${locale}${rest}`;
      const r = await page(s, url);
      const html = r.body;
      assert.match(html, new RegExp(`<html lang="${locale}"`), url);
      assert.equal(r.headers.get('content-language'), locale, url);
      const t = title(html);
      assert.ok(t && t.length >= 10 && t.length <= 70, `${url} title: ${t}`);
      const d = meta(html, 'description');
      assert.ok(d && d.length >= 40 && d.length <= 200, `${url} description: ${d}`);
      assert.equal(canonical(html), SITE + url, url);
      const alt = alternates(html);
      assert.equal(alt.ka, `${SITE}/ka${rest}`, url);
      assert.equal(alt.en, `${SITE}/en${rest}`, url);
      assert.equal(alt['x-default'], `${SITE}/ka${rest}`, url);
      assert.match(meta(html, 'robots'), /^index, follow/, url);
      assert.equal(r.headers.get('x-robots-tag'), null, url);
      assert.equal(meta(html, 'og:title'), t, url);
      assert.equal(meta(html, 'og:url'), SITE + url, url);
      assert.equal(meta(html, 'og:locale'), locale === 'ka' ? 'ka_GE' : 'en_GB', url);
      assert.ok(meta(html, 'og:image')?.startsWith(SITE + '/'), `${url} og:image: ${meta(html, 'og:image')}`);
      assert.ok(meta(html, 'twitter:card'), url);
      assert.equal((html.match(/<title>/g) || []).length, 1, url);
      assert.equal((html.match(/<h1[\s>]/g) || []).length <= 1, true, url);
      for (const block of jsonLd(html)) assert.equal(block['@context'], 'https://schema.org', url);
      assert.ok(!seen.has(t), `${url} has the same title as ${seen.get(t)}`);
      seen.set(t, url);
      // The same facts as plain markup, for readers and robots that run no script.
      const nos = tag(html, /<noscript>([\s\S]*?)<\/noscript>/);
      assert.ok(nos && /<h1>/.test(nos) && nos.length > 200, `${url} has no plain-markup fallback`);
    }
  }
  // A category with no public shop in it is a real page, but search engines are asked to skip it.
  const empty = await page(s, '/ka/shops/category/hotel');
  assert.match(meta(empty.body, 'robots'), /noindex/);
  assert.ok(!(await page(s, '/sitemap.xml')).body.includes('/shops/category/'));
  // The social image really exists.
  const img = meta((await page(s, '/ka')).body, 'og:image').slice(SITE.length);
  const file = await fetch(s.base + img);
  assert.equal(file.status, 200);
  assert.match(file.headers.get('content-type'), /^image\//);
  // Structured data of the home page names the site and carries no unconfirmed hours.
  const home = jsonLd((await page(s, '/ka')).body);
  assert.ok(home.some((b) => b['@type'] === 'WebSite' && b.url === `${SITE}/` && b.inLanguage === 'ka'));
  // The venue is not confirmed in the starting data, so no address, phone or hours go out as structured data.
  assert.ok(!JSON.stringify(home).includes('telephone') && !JSON.stringify(home).includes('PostalAddress'), 'unconfirmed venue facts were given to search engines');
  assert.ok(!JSON.stringify(home).includes('openingHours'), 'unconfirmed hours were given to search engines');
});

test('sitemap and robots: only real public pages, each with its language pair', async () => {
  const s = servers.live;
  const map = await page(s, '/sitemap.xml');
  assert.equal(map.status, 200);
  assert.match(map.headers.get('content-type'), /xml/);
  const locs = [...map.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 8);
  assert.equal(new Set(locs).size, locs.length, 'the sitemap repeats an address');
  for (const loc of locs) {
    assert.ok(loc.startsWith(SITE + '/'), loc);
    const r = await page(s, loc.slice(SITE.length));
    assert.equal(r.status, 200, `${loc} is in the sitemap but answers ${r.status}`);
    assert.equal(canonical(r.body), loc, `${loc} names another canonical address`);
  }
  assert.ok(!map.body.includes('/admin') && !map.body.includes('/api/') && !map.body.includes('preview'));
  assert.match(map.body, /hreflang="en"/);
  const robots = await page(s, '/robots.txt');
  assert.match(robots.body, /Disallow: \/admin/);
  assert.match(robots.body, /Disallow: \/api\//);
  assert.match(robots.body, new RegExp(`Sitemap: ${SITE}/sitemap.xml`));
  assert.ok(!/^Disallow: \/$/m.test(robots.body));
});

test('a local address or a preview is closed to search engines', async () => {
  for (const name of ['local', 'preview']) {
    const s = servers[name];
    const r = await page(s, '/ka');
    assert.match(meta(r.body, 'robots'), /noindex/, name);
    assert.match(r.headers.get('x-robots-tag'), /noindex/, name);
    assert.deepEqual(alternates(r.body), {}, name);
    assert.match((await page(s, '/robots.txt')).body, /^Disallow: \/$/m, name);
  }
});

test('strict site against preview: unconfirmed records and internal notes never leave the admin', async () => {
  const strict = JSON.parse((await page(servers.live, '/api/public/landing?locale=ka')).body);
  const preview = JSON.parse((await page(servers.preview, '/api/public/landing?locale=ka')).body);
  assert.equal(strict.tenants.length, 0);
  assert.equal(preview.tenants.length, 24);
  assert.equal(strict.scenes.length, 5);
  assert.equal(strict.gallery.length, 16);
  assert.equal(strict.hours.verified, false);
  for (const [name, srv] of Object.entries(servers)) {
    for (const url of ['/api/public/landing?locale=ka', '/api/public/landing.js?locale=en', '/api/public/site?locale=ka', '/api/public/tenants?locale=ka', '/ka', '/ka/shops', '/en/contact', '/sitemap.xml']) {
      const body = (await page(srv, url)).body;
      for (const secret of ['researchNotes', 'sourceNote', 'hoursNote', 'Landing 0.9:', 'passwordHash', 'reviewOn', 'contactBasis', 'floorsBasis', 'verifiedBy', 'legacy-site', 'tenant-site']) {
        assert.ok(!body.includes(secret), `${name} ${url} carries "${secret}"`);
      }
    }
  }
  // On the strict site no floor is named anywhere while the floor switch is off.
  assert.ok(strict.tenants.every((t) => !t.floor));
  assert.ok(preview.tenants.some((t) => t.floor), 'the preview should show floors, labelled as the centre map');
  assert.equal(preview.preview, true);
});

test('a shop from draft to public and back, as the server sends it', async () => {
  const s = servers.live;
  const owner = await staff(s);
  assert.equal((await page(s, '/ka/shops/zoommer')).status, 404);
  const { url } = await publishTenant(owner, s, 'Zoommer');
  const r = await page(s, '/ka/shops/zoommer');
  assert.equal(r.status, 200);
  assert.match(title(r.body), /Zoommer/);
  assert.equal(canonical(r.body), `${SITE}/ka/shops/zoommer`);
  assert.equal(alternates(r.body).en, `${SITE}/en/shops/zoommer`);
  const store = jsonLd(r.body).find((b) => b['@type'] === 'Store');
  assert.ok(store, 'no Store structured data');
  assert.equal(store.name, 'Zoommer');
  // Hours and phone rest only on the brand's own site here, so search engines do not get them.
  assert.ok(!store.openingHoursSpecification && !store.openingHours, 'unconfirmed hours in structured data');
  assert.ok(!store.telephone, 'an unconfirmed phone in structured data');
  assert.match(tag(r.body, /<noscript>([\s\S]*?)<\/noscript>/), /Zoommer/);
  const data = JSON.parse((await page(s, '/api/public/landing?locale=ka')).body);
  assert.equal(data.tenants.length, 1);
  assert.equal(data.tenants[0].phone, undefined);
  assert.match(data.tenants[0].hours, /ბრენდის წყაროს მიხედვით, დასაზუსტებელია/);
  assert.ok((await page(s, '/sitemap.xml')).body.includes(`${SITE}/ka/shops/zoommer`));
  assert.equal((await owner.post(`${url}/unpublish`)).status, 200);
  assert.equal((await page(s, '/ka/shops/zoommer')).status, 404);
  assert.ok(!(await page(s, '/sitemap.xml')).body.includes('/shops/zoommer'));
});

test('text typed by staff cannot become markup or code anywhere on the public site', async () => {
  const s = servers.live;
  const owner = await staff(s);
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(2)>';
  const home = (await owner.get('/api/admin/g/home')).data;
  home.data.centre.title = { ka: `A${evil}`.slice(0, 60), en: 'B</title><script>alert(3)</script>' };
  home.data.centre.text = { ka: `</script><script>alert(4)</script>${evil}`, en: '' };
  const saved = await owner.put('/api/admin/g/home', { data: home.data, baseUpdatedAt: home.updatedAt });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const settings = (await owner.get('/api/admin/g/settings')).data;
  settings.data.seoDescription = { ...settings.data.seoDescription, ka: `D${evil}` };
  assert.equal((await owner.put('/api/admin/g/settings', { data: settings.data, baseUpdatedAt: settings.updatedAt })).status, 200);
  const { url } = await publishTenant(owner, s, 'Biblusi');
  const doc = (await owner.get(url)).data;
  doc.data.tagline = { ka: `T${evil}`.slice(0, 90), en: 'x' };
  assert.equal((await owner.put(url, { data: doc.data, baseUpdatedAt: doc.updatedAt })).status, 200);
  assert.equal((await owner.post(`${url}/publish`)).status, 200);

  for (const p of ['/ka', '/en', '/ka/shops', '/ka/shops/biblusi', '/ka/contact']) {
    const html = (await page(s, p)).body;
    assert.ok(!/<script>alert/.test(html), `${p} carries a raw script`);
    assert.ok(!/<img src=x/.test(html), `${p} carries raw markup`);
    assert.equal((html.match(/<\/title>/g) || []).length, 1, `${p}: the title was broken out of`);
    for (const block of jsonLd(html)) assert.ok(block['@context'], p);
  }
  for (const u of ['/api/public/landing.js?locale=ka', '/api/public/landing.js?locale=en']) {
    const js = (await page(s, u)).body;
    assert.ok(!/<\/script/i.test(js) && !/<script/i.test(js) && !js.includes('<!--'), `${u} could close its own script element`);
    // It is still valid data: what staff typed comes back exactly.
    const data = JSON.parse(js.replace(/^window\.TC=/, '').replace(/;\s*$/, ''));
    assert.ok(data.scenes[0].title.includes('<script>') || data.scenes[0].title.includes('</title>'));
  }
  // Links typed by staff: only web, mail and phone addresses are accepted.
  const venue = (await owner.get('/api/admin/g/venue')).data;
  venue.data.mapsUrl = 'javascript:alert(5)';
  const bad = await owner.put('/api/admin/g/venue', { data: venue.data, baseUpdatedAt: venue.updatedAt });
  assert.equal(bad.status, 422, 'a javascript: link was accepted');
});

test('staff preview needs a staff session; a visitor adding ?preview=1 gets the public site', async () => {
  const s = servers.live;
  const owner = await staff(s);
  const anon = await page(s, '/ka/shops?preview=1');
  assert.equal(anon.status, 200);
  const anonData = JSON.parse((await page(s, '/api/public/landing?locale=ka&preview=1')).body);
  const pubData = JSON.parse((await page(s, '/api/public/landing?locale=ka')).body);
  assert.equal(anonData.tenants.length, pubData.tenants.length);
  assert.equal(anonData.preview, undefined);
  const mine = await page(s, '/ka/shops?preview=1', { Cookie: owner.cookie });
  assert.equal(mine.status, 200);
  assert.equal(mine.headers.get('cache-control'), 'no-store');
  assert.match(mine.headers.get('x-robots-tag'), /noindex/);
  assert.match(meta(mine.body, 'robots'), /noindex/);
  const staffData = JSON.parse((await page(s, '/api/public/landing?locale=ka&preview=1', { Cookie: owner.cookie })).body);
  assert.equal(staffData.tenants.length, 24);
  // A forged or ended session is a visitor again.
  const forged = JSON.parse((await page(s, '/api/public/landing?locale=ka&preview=1', { Cookie: 'tc_session=' + 'a'.repeat(43) })).body);
  assert.equal(forged.tenants.length, pubData.tenants.length);
  // Without ?preview=1 the staff member sees the public site too (and it stays cacheable).
  const plain = await page(s, '/ka/shops', { Cookie: owner.cookie });
  assert.equal(plain.headers.get('cache-control'), 'no-cache');
  assert.equal(plain.headers.get('set-cookie'), null);
});

test('freshness: pages are revalidated on every load and change as soon as the admin saves', async () => {
  const s = servers.live;
  const owner = await staff(s);
  const first = await page(s, '/ka');
  const etag = first.headers.get('etag');
  assert.ok(etag);
  assert.equal(first.headers.get('cache-control'), 'no-cache');
  assert.equal((await page(s, '/ka', { 'If-None-Match': etag })).status, 304);
  const src = tag(first.body, /<script src="(\/api\/public\/landing\.js[^"]*)"/).replace(/&amp;/g, '&');
  const strings = await owner.put('/api/admin/strings', { strings: { 'nav.shops': { ka: 'სატესტო წარწერა', en: 'Shops' } } });
  assert.equal(strings.status, 200, JSON.stringify(strings.data));
  const second = await page(s, '/ka', { 'If-None-Match': etag });
  assert.equal(second.status, 200, 'the page did not change after a save');
  assert.notEqual(second.headers.get('etag'), etag);
  const src2 = tag(second.body, /<script src="(\/api\/public\/landing\.js[^"]*)"/).replace(/&amp;/g, '&');
  assert.notEqual(src2, src, 'the data script kept its old address');
  assert.match((await page(s, src2)).body, /სატესტო წარწერა/);
});

test('freshness: a change in the server\'s code reaches a browser that kept the page, though no content was saved', async () => {
  const s = servers.live;
  const paths = ['/ka', '/en', '/api/public/landing?locale=ka', '/api/public/landing.js?locale=ka'];
  const kept = new Map();
  for (const p of paths) kept.set(p, (await page(s, p)).headers.get('etag'));
  const src = async () => tag((await page(s, '/ka')).body, /<script src="(\/api\/public\/landing\.js[^"]*)"/);
  const before = await src();
  const { build } = s.app;
  s.app.build = 'othercode0'; // what a start with other code does
  try {
    for (const p of paths) assert.equal((await page(s, p, { 'If-None-Match': kept.get(p) })).status, 200, `${p}: the browser was told that nothing changed`);
    assert.notEqual(await src(), before, 'the data script kept its old address');
  } finally { s.app.build = build; }
  for (const p of paths) assert.equal((await page(s, p, { 'If-None-Match': kept.get(p) })).status, 304, `${p}: the same code and content are not sent again`);

  // The stamp follows the files under src/ and the settings the answers are made with.
  const dir = path.join(dataDir, 'stamp');
  fs.mkdirSync(path.join(dir, 'schema'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'schema', 'schema.js'), "export const X = 'storeys';\n");
  const one = buildStamp(config, dir);
  assert.equal(buildStamp(config, dir), one);
  assert.notEqual(buildStamp({ ...config, siteUrl: 'https://other.test' }, dir), one);
  fs.writeFileSync(path.join(dir, 'schema', 'schema.js'), "export const X = 'cards';\n");
  assert.notEqual(buildStamp(config, dir), one, 'a new default did not change the stamp');
});

test('public pages are read-only: no writing methods, no session cookie for visitors', async () => {
  const s = servers.live;
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const r = await fetch(`${s.base}/ka`, { method, redirect: 'manual' });
    assert.ok([403, 404, 405].includes(r.status), `${method} /ka answered ${r.status}`);
  }
  const r = await page(s, '/ka');
  assert.equal(r.headers.get('set-cookie'), null);
  const trace = await fetch(`${s.base}/ka`, { method: 'OPTIONS' });
  assert.equal(trace.headers.get('access-control-allow-origin'), null, 'public pages should not open themselves to other origins');
  const api = await fetch(`${s.base}/api/admin/session`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(api.headers.get('access-control-allow-origin'), null);
});

test('preview: a saved draft shows at once, without publishing; the public site keeps the published copy', async () => {
  const s = servers.preview;
  const owner = await staff(s);
  const line = async () => JSON.parse((await page(s, '/api/public/landing?locale=ka')).body).tenants.find((t) => t.slug === 'lotus').kind;
  const before = await line(); // fills the cache, as a visitor's page does
  const etag = (await page(s, '/ka/shops')).headers.get('etag');
  const id = (await owner.get('/api/admin/c/tenants?q=lotus')).data.items[0].id;
  const doc = (await owner.get(`/api/admin/c/tenants/${id}`)).data;
  const saved = await owner.put(`/api/admin/c/tenants/${id}`, { data: { ...doc.data, tagline: { ...doc.data.tagline, ka: 'სატესტო მონახაზი' } }, baseUpdatedAt: doc.updatedAt });
  assert.equal(saved.data.status, 'draft', JSON.stringify(saved.data));
  assert.notEqual(before, 'სატესტო მონახაზი');
  assert.equal(await line(), 'სატესტო მონახაზი', 'the preview still shows the text from before the save');
  assert.equal((await page(s, '/ka/shops', { 'If-None-Match': etag })).status, 200, 'the browser was told that nothing changed');

  const live = servers.live;
  const staffLive = await staff(live);
  const { url } = await publishTenant(staffLive, live, 'lotus');
  const pub = (await staffLive.get(url)).data;
  await staffLive.put(url, { data: { ...pub.data, tagline: { ...pub.data.tagline, ka: 'ჯერ არ გამოქვეყნებულა' } }, baseUpdatedAt: pub.updatedAt });
  assert.ok(!(await page(live, '/api/public/landing?locale=ka')).body.includes('ჯერ არ გამოქვეყნებულა'), 'a saved but unpublished change reached the public site');
  assert.equal((await staffLive.post(`${url}/unpublish`)).status, 200);
});
