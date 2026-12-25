// Security checks for the Tbilisi Central server, written by an independent audit (2026-12-21)
// against the admin and API, then kept here as the standing test of the fixes.
//
// Every test asserts the SECURE behaviour, so a real weakness is a failing test.
// Everything runs in-process on an in-memory database with accounts created at run
// time (random passwords, never written anywhere). Uploaded files go to a temporary
// folder in the system temp directory, removed at the end. Nothing in the project is written.
//
// Run:
//   node --disable-warning=ExperimentalWarning --test test/security.test.js
//
// Title prefixes: [S] sessions, [C] CSRF, [Z] authorization, [A] authentication,
// [I] input handling, [P] public side, [H] headers and host.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../src/config.js';
import { start } from '../src/server/main.js';
import { seed } from '../src/seed/seed.js';
import { sniffImage } from '../src/server/admin.js';

const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-security-'));
const BACKEND = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const T = { timeout: 120000 };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const rnd = (n = 4) => crypto.randomBytes(n).toString('hex');
const J = { 'Content-Type': 'application/json' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAC0lEQVQIHWNgwAoAAB4AAfRzIj4AAAAASUVORK5CYII=', 'base64');
// A different file each time (bytes after the PNG end marker), so the upload is never a duplicate.
const uniquePng = () => Buffer.concat([PNG, crypto.randomBytes(12)]);
const NS = 'xmlns="http://www.w3.org/2000/svg"';

// ------------------------------------------------------------------ harness

const servers = [];
const serverErrors = [];
let realConsoleError;

async function boot(name, overrides = {}, { seeded = true } = {}) {
  const dataDir = fs.mkdtempSync(path.join(SCRATCH, `data-${name}-`));
  const s = await start({
    ...config, host: '127.0.0.1', port: 0, dataDir, siteUrl: 'https://tbilisicentral.example',
    publicPreview: false, secureCookies: false, trustProxy: false, publicOrigins: ['http://localhost:3310', 'http://127.0.0.1:3310'], ...overrides,
  }, ':memory:');
  if (seeded) seed(s.db, s.content.cfg, { log: () => {} });
  s.dataDir = dataDir;
  s.port = s.address.port;
  s.cleanup = async () => {
    if (s.closed) return;
    s.closed = true;
    await s.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  };
  servers.push(s);
  return s;
}

function request(port, method, p, { headers = {}, body } = {}) {
  return new Promise((resolve) => {
    const h = { ...headers };
    let payload = body;
    if (payload !== undefined && !Buffer.isBuffer(payload)) payload = Buffer.from(String(payload));
    if (payload !== undefined && h['Transfer-Encoding'] === undefined && h['Content-Length'] === undefined) h['Content-Length'] = payload.length;
    const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: h, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        const text = buf.toString('utf8');
        let data = text;
        try { data = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: res.statusCode, headers: res.headers, text, data, buf });
      });
      res.on('error', () => resolve({ status: 0, error: 'response error', headers: {}, text: '', data: null }));
    });
    req.on('error', (err) => resolve({ status: 0, error: err.code || String(err), headers: {}, text: '', data: null }));
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

// Exactly these bytes on the wire, for request lines http.request would refuse or tidy up.
function rawRequest(port, text) {
  return new Promise((resolve) => {
    const sock = net.connect(port, '127.0.0.1');
    const chunks = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const all = Buffer.concat(chunks).toString('latin1');
      const m = /^HTTP\/1\.1 (\d{3})/.exec(all);
      const at = all.indexOf('\r\n\r\n');
      sock.destroy();
      resolve({ status: m ? Number(m[1]) : 0, text: all, head: at >= 0 ? all.slice(0, at) : all, body: at >= 0 ? all.slice(at + 4) : '' });
    };
    sock.on('connect', () => sock.write(text));
    sock.on('data', (c) => chunks.push(c));
    sock.on('end', finish);
    sock.on('close', finish);
    sock.on('error', finish);
    sock.setTimeout(4000, finish);
  });
}

class Client {
  constructor(s) { this.srv = s; this.cookie = ''; this.csrf = ''; this.token = ''; this.setCookie = ''; }
  async call(method, url, body, { headers = {}, raw = false, csrf = true } = {}) {
    const h = { ...headers };
    if (this.cookie && h.Cookie === undefined) h.Cookie = this.cookie;
    if (csrf && this.csrf && method !== 'GET' && method !== 'HEAD' && h['X-CSRF-Token'] === undefined) h['X-CSRF-Token'] = this.csrf;
    let payload;
    if (raw) payload = body;
    else if (body !== undefined) { if (h['Content-Type'] === undefined) h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await request(this.srv.port, method, url, { headers: h, body: payload });
    const set = r.headers['set-cookie'];
    if (set && set[0]) { this.setCookie = set[0]; this.cookie = set[0].split(';')[0]; this.token = this.cookie.split('=').slice(1).join('='); }
    if (r.data && typeof r.data === 'object' && r.data.csrf) this.csrf = r.data.csrf;
    return r;
  }
  get(url, opts) { return this.call('GET', url, undefined, opts); }
  post(url, body = {}, opts) { return this.call('POST', url, body, opts); }
  put(url, body, opts) { return this.call('PUT', url, body, opts); }
  del(url, opts) { return this.call('DELETE', url, undefined, opts); }
  // The per-IP login throttle has its own tests; everywhere else it is cleared so it cannot interfere.
  async login(email, password) {
    this.srv.app.attempts.clear();
    return this.post('/api/admin/login', { email, password });
  }
}

let userSeq = 0;
function addUser(s, role, locales = []) {
  const tag = `${role}${++userSeq}`;
  const password = `Pw-${crypto.randomBytes(9).toString('base64url')}-${tag}`;
  const user = s.auth.insertUser({ email: `${tag}@example.test`, name: tag, role, locales, uiLang: 'en', password });
  return { ...user, password, srv: s };
}

async function signIn(u) {
  const c = new Client(u.srv);
  const r = await c.login(u.email, u.password);
  assert.equal(r.status, 200, `sign-in of ${u.email}: ${JSON.stringify(r.data)}`);
  return c;
}

// A fingerprint of everything a write could change.
function state(s, { sessions = false } = {}) {
  const h = crypto.createHash('sha256');
  const sqls = [
    'SELECT id, collection, status, data, published, deleted_at, publish_at, is_public FROM docs ORDER BY id',
    'SELECT id, email, name, role, locales, ui_lang, active, pass_hash FROM users ORDER BY id',
    'SELECT key, data FROM globals ORDER BY key',
    'SELECT id, user_id, name, shared FROM views ORDER BY id',
  ];
  if (sessions) sqls.push('SELECT token_hash FROM sessions ORDER BY token_hash');
  for (const sql of sqls) h.update(JSON.stringify(s.db.prepare(sql).all()));
  const up = path.join(s.dataDir, 'uploads');
  h.update(JSON.stringify(fs.existsSync(up) ? fs.readdirSync(up).sort() : []));
  return h.digest('hex');
}

const elapsed = async (fn) => {
  const t0 = process.hrtime.bigint();
  const out = await fn();
  return [Number(process.hrtime.bigint() - t0) / 1e6, out];
};
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

// ----------------------------------------------------------------- fixtures

let srv;
const U = {};
const F = {};

async function draftPost(c, title = `Probe ${rnd()}`) {
  const r = await c.post('/api/admin/c/posts', { data: { type: 'news', title: { ka: `${title} ქართ`, en: `${title} en` }, date: F.today, body: { ka: 'ტექსტი', en: 'Body' } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}

const VERIFIED = () => ({ verified: true, verifiedOn: F.today, basis: 'owner', sourceNote: 'isolated test record' });

async function draftTenant(c, name, extra = {}) {
  const r = await c.post('/api/admin/c/tenants', { data: { name, category: F.cat, ...extra } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}

async function publicTenant(name, extra = {}) {
  const d = await draftTenant(U.owner.c, name, { verification: VERIFIED(), ...extra });
  const p = await U.owner.c.post(`/api/admin/c/tenants/${d.id}/publish`);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  assert.equal(p.data.isPublic, true);
  return p.data;
}

before(async () => {
  realConsoleError = console.error;
  console.error = (...a) => serverErrors.push(a.map((x) => (x && x.stack) || String(x)).join(' '));
  srv = await boot('main');
  for (const [key, role, locales] of [['owner', 'owner', []], ['admin', 'admin', []], ['admin2', 'admin', []], ['editor', 'editor', []],
    ['editor2', 'editor', []], ['translator', 'translator', ['en']], ['translator0', 'translator', []], ['viewer', 'viewer', []]]) {
    U[key] = addUser(srv, role, locales);
    U[key].c = await signIn(U[key]);
  }
  F.today = srv.content.today();
  F.cat = srv.db.prepare("SELECT id FROM docs WHERE collection = 'categories' AND deleted_at IS NULL ORDER BY id LIMIT 1").get().id;
});

after(async () => {
  for (const s of servers) await s.cleanup();
  console.error = realConsoleError;
  fs.rmSync(SCRATCH, { recursive: true, force: true });
});

// ================================================================= sessions

test('[S] session cookie: HttpOnly, SameSite=Strict, Path=/, lifetime of the session, no Domain', T, async () => {
  const c = await signIn(addUser(srv, 'viewer'));
  const parts = c.setCookie.split(';').map((s) => s.trim());
  assert.match(parts[0], /^tc_session=[A-Za-z0-9_-]{43}$/);
  assert.ok(parts.includes('HttpOnly'), c.setCookie);
  assert.ok(parts.includes('SameSite=Strict'), c.setCookie);
  assert.ok(parts.includes('Path=/'), c.setCookie);
  assert.ok(parts.includes(`Max-Age=${config.sessionHours * 3600}`), c.setCookie);
  assert.ok(!parts.some((p) => /^Domain=/i.test(p)), 'the cookie must stay host-only');
});

test('[S] session cookie carries Secure when secure cookies are configured (TC_SECURE_COOKIES=1)', T, async () => {
  const s = await boot('secure', { secureCookies: true });
  try {
    const c = await signIn(addUser(s, 'owner'));
    assert.match(c.setCookie, /;\s*Secure(;|$)/);
    assert.match(c.setCookie, /HttpOnly/);
    const out = await c.post('/api/admin/logout');
    assert.equal(out.status, 200);
    assert.match(out.headers['set-cookie'][0], /Max-Age=0/);
    assert.match(out.headers['set-cookie'][0], /;\s*Secure(;|$)/);
  } finally { await s.cleanup(); }
});

test('[S] session token: 256 random bits, new for every sign-in, kept in the database only as SHA-256', T, async () => {
  const u = addUser(srv, 'viewer');
  const tokens = new Set();
  const csrfs = new Set();
  for (let i = 0; i < 5; i++) {
    const c = await signIn(u);
    assert.equal(Buffer.from(c.token, 'base64url').length, 32);
    tokens.add(c.token);
    csrfs.add(c.csrf);
    assert.ok(Buffer.from(c.csrf, 'base64url').length >= 16, 'CSRF token has at least 128 bits');
    assert.notEqual(c.csrf, c.token);
  }
  assert.equal(tokens.size, 5);
  assert.equal(csrfs.size, 5);
  const rows = srv.db.prepare('SELECT * FROM sessions WHERE user_id = ?').all(u.id);
  assert.equal(rows.length, 5);
  for (const t of tokens) {
    assert.ok(rows.some((r) => r.token_hash === sha(t)), 'the row is found by the hash of the token');
    assert.ok(!JSON.stringify(rows).includes(t), 'the token itself is nowhere in the sessions table');
  }
  const everything = JSON.stringify(srv.db.prepare('SELECT * FROM audit').all()) + JSON.stringify(srv.db.prepare('SELECT * FROM users').all());
  for (const t of tokens) assert.ok(!everything.includes(t), 'the token is not written to the audit trail or the users table');
});

test('[S] the CSRF token, like the session token, is not kept in clear in the database', T, async () => {
  const c = await signIn(addUser(srv, 'viewer'));
  const row = srv.db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha(c.token));
  assert.ok(!Object.values(row).includes(c.csrf), 'sessions.csrf holds the token itself');
});

test('[S] expiry: a session ends at its expiry time, and the sweep removes expired rows', T, async () => {
  const u = addUser(srv, 'viewer');
  const c = await signIn(u);
  const row = srv.db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha(c.token));
  const life = Date.parse(row.expires_at) - Date.now();
  assert.ok(Math.abs(life - config.sessionHours * 3600000) < 60000, `lifetime ${life} ms`);
  assert.equal((await c.get('/api/admin/dashboard')).status, 200);
  srv.db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(new Date(Date.now() - 1000).toISOString(), sha(c.token));
  assert.equal((await c.get('/api/admin/dashboard')).status, 401);
  assert.equal((await c.put('/api/admin/me', { name: 'x' })).status, 401);
  const s = await c.get('/api/admin/session');
  assert.equal(s.data.user, null);
  assert.equal(s.data.csrf, null);
  assert.equal((await c.get('/api/public/tenants?preview=1')).data.preview, undefined, 'an expired session gives no preview');
  srv.tick();
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?').get(sha(c.token)).n, 0, 'swept');
});

test('[S] logout ends the session on the server: the old cookie is refused afterwards', T, async () => {
  const u = addUser(srv, 'viewer');
  const a = await signIn(u);
  const b = await signIn(u);
  const old = a.cookie;
  const out = await a.post('/api/admin/logout');
  assert.equal(out.status, 200);
  assert.match(out.headers['set-cookie'][0], /^tc_session=;.*Max-Age=0/);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?').get(sha(old.split('=')[1])).n, 0);
  const replay = await request(srv.port, 'GET', '/api/admin/dashboard', { headers: { Cookie: old } });
  assert.equal(replay.status, 401);
  assert.equal((await b.get('/api/admin/dashboard')).status, 200, 'the other device stays signed in');
});

test('[S] session fixation: a cookie value chosen by the client is never adopted at sign-in', T, async () => {
  const u = addUser(srv, 'viewer');
  const planted = crypto.randomBytes(32).toString('base64url');
  srv.app.attempts.clear();
  const r = await request(srv.port, 'POST', '/api/admin/login', { headers: { ...J, Cookie: `tc_session=${planted}` }, body: JSON.stringify({ email: u.email, password: u.password }) });
  assert.equal(r.status, 200);
  const issued = r.headers['set-cookie'][0].split(';')[0].split('=')[1];
  assert.notEqual(issued, planted);
  assert.equal((await request(srv.port, 'GET', '/api/admin/dashboard', { headers: { Cookie: `tc_session=${planted}` } })).status, 401);
  assert.equal((await request(srv.port, 'GET', '/api/admin/dashboard', { headers: { Cookie: `tc_session=${issued}` } })).status, 200);
});

test('[S] a malformed or forged session cookie is refused cleanly (401, never 500)', T, async () => {
  const real = U.viewer.c.token;
  const values = ['', 'x', 'a'.repeat(5000), '%00', '../../etc/passwd', "' OR '1'='1", real.slice(0, -1), real + 'A', real.toUpperCase(), sha(real),
    `${crypto.randomBytes(32).toString('base64url')}`];
  for (const v of values) {
    const r = await request(srv.port, 'GET', '/api/admin/dashboard', { headers: { Cookie: `tc_session=${v}` } });
    assert.equal(r.status, 401, `cookie ${v.slice(0, 30)}`);
  }
  const hashAsToken = await request(srv.port, 'GET', '/api/admin/dashboard', { headers: { Cookie: `tc_session=${sha(real)}` } });
  assert.equal(hashAsToken.status, 401, 'the stored hash is not itself a usable token');
});

test('[S] deactivating an account ends its live sessions at once and blocks sign-in', T, async () => {
  const u = addUser(srv, 'editor');
  const a = await signIn(u);
  const b = await signIn(u);
  assert.equal((await a.get('/api/admin/dashboard')).status, 200);
  assert.equal((await U.owner.c.put(`/api/admin/users/${u.id}`, { active: false })).status, 200);
  assert.equal((await a.get('/api/admin/dashboard')).status, 401);
  assert.equal((await b.post('/api/admin/c/posts', { data: {} })).status, 401);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(u.id).n, 0);
  const again = await new Client(srv).login(u.email, u.password);
  assert.equal(again.status, 401);
  assert.equal(again.data.error, 'badCredentials');
  assert.equal(again.headers['set-cookie'], undefined);
  assert.equal((await U.owner.c.put(`/api/admin/users/${u.id}`, { active: true })).status, 200);
  assert.equal((await a.get('/api/admin/dashboard')).status, 401, 'reactivation does not revive old sessions');
});

test('[S] a role change ends live sessions; the new role is what the next sign-in gets', T, async () => {
  const u = addUser(srv, 'editor');
  const a = await signIn(u);
  assert.equal((await U.owner.c.put(`/api/admin/users/${u.id}`, { role: 'viewer' })).status, 200);
  assert.equal((await a.get('/api/admin/dashboard')).status, 401);
  const b = await signIn(u);
  assert.equal((await b.get('/api/admin/session')).data.user.role, 'viewer');
  assert.equal((await b.post('/api/admin/c/posts', { data: { type: 'news', title: { ka: 'ა', en: 'a' }, date: F.today } })).status, 403);
});

test('[S] a password reset by an administrator ends the account\'s sessions; the old password stops working', T, async () => {
  const u = addUser(srv, 'editor');
  const a = await signIn(u);
  const fresh = `Reset-${rnd(8)}-pass`;
  assert.equal((await U.owner.c.post(`/api/admin/users/${u.id}/password`, { password: fresh })).status, 200);
  assert.equal((await a.get('/api/admin/dashboard')).status, 401);
  assert.equal((await new Client(srv).login(u.email, u.password)).status, 401);
  assert.equal((await new Client(srv).login(u.email, fresh)).status, 200);
});

test('[S] own password change: needs the current password, keeps this session, ends the others', T, async () => {
  const u = addUser(srv, 'viewer');
  const a = await signIn(u);
  const b = await signIn(u);
  const fresh = `Own-${rnd(8)}-pass`;
  for (const body of [{ password: fresh }, { password: fresh, current: '' }, { password: fresh, current: 'not-the-password' }, { password: fresh, current: null }]) {
    const r = await a.post('/api/admin/me/password', body);
    assert.equal(r.status, 422, JSON.stringify(body));
    assert.equal(r.data.errors[0].code, 'wrongPassword');
  }
  const bypass = await a.post(`/api/admin/users/${u.id}/password`, { password: fresh });
  assert.equal(bypass.status, 403, 'the admin reset route cannot be used on oneself to skip the current password');
  const ok = await a.post('/api/admin/me/password', { password: fresh, current: u.password });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal((await a.get('/api/admin/dashboard')).status, 200);
  assert.equal((await b.get('/api/admin/dashboard')).status, 401);
  assert.equal((await new Client(srv).login(u.email, u.password)).status, 401);
  assert.equal((await new Client(srv).login(u.email, fresh)).status, 200);
});

// ===================================================================== CSRF

const GET_ROUTES = (f) => [
  '/api/admin/schema', '/api/admin/dashboard', '/api/admin/search?q=zoo', '/api/admin/c/tenants', `/api/admin/c/posts/${f.post.id}`,
  `/api/admin/c/posts/${f.post.id}/check`, `/api/admin/c/posts/${f.post.id}/references`, `/api/admin/c/posts/${f.post.id}/versions`,
  `/api/admin/c/posts/${f.post.id}/versions/${f.vid}`, `/api/admin/c/posts/${f.post.id}/history`, '/api/admin/g/venue', '/api/admin/g/venue/versions',
  '/api/admin/strings', '/api/admin/translations', '/api/admin/users', '/api/admin/views?collection=tenants', '/api/admin/audit',
  '/api/admin/preview/site', '/api/admin/preview/tenants/zoommer', '/api/admin/seo?path=/ka', '/api/admin/sitemap', '/api/admin/export',
];

test('[C] every admin read needs a session: all GET routes under /api/admin answer 401 without one', T, async () => {
  const post = await draftPost(U.owner.c);
  const vid = (await U.owner.c.get(`/api/admin/c/posts/${post.id}/versions`)).data.items[0].id;
  const urls = GET_ROUTES({ post, vid });
  const registered = srv.app.routes.filter((r) => r.method === 'GET' && r.re.source.includes('api\\/admin') && r.opts.auth);
  for (const r of registered) {
    assert.ok(urls.some((u) => r.re.test(u.split('?')[0])), `no test URL covers the route ${r.re}`);
  }
  const open = srv.app.routes.filter((r) => r.re.source.includes('api\\/admin') && !r.opts.auth).map((r) => `${r.method} ${r.re.source}`);
  assert.equal(open.length, 3, `routes under /api/admin without the session requirement: ${open.join(' | ')}`);
  for (const u of urls) {
    const anon = await request(srv.port, 'GET', u);
    assert.equal(anon.status, 401, u);
    assert.equal(anon.headers['cache-control'], 'no-store', u);
    const forged = await request(srv.port, 'GET', u, { headers: { Cookie: `tc_session=${crypto.randomBytes(32).toString('base64url')}` } });
    assert.equal(forged.status, 401, u);
  }
});

test('[C] every state-changing admin route refuses a valid session that lacks the session\'s CSRF token', T, async () => {
  const actor = addUser(srv, 'owner');
  const c = await signIn(actor);
  const post = await draftPost(c, 'Csrf');
  const vid = (await c.get(`/api/admin/c/posts/${post.id}/versions`)).data.items[0].id;
  const view = await c.post('/api/admin/views', { collection: 'tenants', name: 'csrf view', query: {} });
  assert.equal(view.status, 200);
  const victim = addUser(srv, 'viewer');
  const venue = (await c.get('/api/admin/g/venue')).data.data;
  venue.address = { ka: 'შეცვლილი მისამართი', en: 'changed address' };
  const changed = structuredClone(post.data);
  changed.body = { ka: 'შეცვლილი', en: 'changed' };
  const writes = [
    ['POST', '/api/admin/logout', {}],
    ['POST', '/api/admin/directory/reviewed', {}],
    ['POST', '/api/admin/c/posts', { data: post.data }],
    ['POST', '/api/admin/c/posts/bulk', { ids: [post.id], action: 'trash' }],
    ['PUT', `/api/admin/c/posts/${post.id}`, { data: changed }],
    ['POST', `/api/admin/c/posts/${post.id}/versions/${vid}/restore`, {}],
    ...['publish', 'unpublish', 'trash', 'restore', 'destroy', 'duplicate'].map((a) => ['POST', `/api/admin/c/posts/${post.id}/${a}`, {}]),
    ['POST', `/api/admin/c/posts/${post.id}/schedule`, { at: new Date(Date.now() + 3600000).toISOString() }],
    ['PUT', '/api/admin/g/venue', { data: venue }],
    ['PUT', '/api/admin/strings', { strings: { 'hours.openNow': { ka: 'სხვა', en: 'other' } } }],
    ['POST', '/api/admin/media', uniquePng(), true],
    ['POST', '/api/admin/users', { email: `csrf-${rnd()}@example.test`, name: 'csrf', role: 'admin', password: `Csrf-${rnd(8)}-pass` }],
    ['PUT', `/api/admin/users/${victim.id}`, { active: false, role: 'owner' }],
    ['POST', `/api/admin/users/${victim.id}/password`, { password: `Csrf-${rnd(8)}-pass` }],
    ['PUT', '/api/admin/me', { name: 'renamed by csrf' }],
    ['POST', '/api/admin/me/password', { current: actor.password, password: `Csrf-${rnd(8)}-pass` }],
    ['POST', '/api/admin/views', { collection: 'tenants', name: 'made by csrf', query: {} }],
    ['DELETE', `/api/admin/views/${view.data.id}`, undefined],
  ];
  // The list above must cover every route the server registered for a method other than GET.
  const nonGet = srv.app.routes.filter((r) => r.method !== 'GET');
  for (const r of nonGet.filter((x) => x.opts.auth)) {
    assert.ok(writes.some(([m, u]) => m === r.method && r.re.test(u)), `no test request covers ${r.method} ${r.re}`);
  }
  const unauthenticated = nonGet.filter((x) => !x.opts.auth).map((r) => `${r.method} ${r.re.source}`).sort();
  assert.equal(unauthenticated.length, 3, unauthenticated.join(' | '));
  assert.ok(unauthenticated.every((s) => /setup|login|public\\\/contact/.test(s)), unauthenticated.join(' | '));

  const before = state(srv, { sessions: true });
  const other = U.viewer.c.csrf;
  const variants = [
    ['no token', {}],
    ['wrong token', { 'X-CSRF-Token': crypto.randomBytes(24).toString('base64url') }],
    ['another session\'s token', { 'X-CSRF-Token': other }],
    ['token shortened by one', { 'X-CSRF-Token': c.csrf.slice(0, -1) }],
    ['empty token', { 'X-CSRF-Token': '' }],
  ];
  for (const [method, url, body, raw] of writes) {
    for (const [label, extra] of variants) {
      const r = await c.call(method, url, body, { raw: !!raw, csrf: false, headers: raw ? { 'Content-Type': 'image/png', ...extra } : extra });
      assert.equal(r.status, 403, `${method} ${url} with ${label}: ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, 'badCsrf', `${method} ${url} with ${label}`);
    }
    // The token in the query string or the body instead of the header is not accepted either.
    const sep = url.includes('?') ? '&' : '?';
    const inQuery = await c.call(method, `${url}${sep}csrf=${c.csrf}&_csrf=${c.csrf}&x-csrf-token=${c.csrf}`, raw ? body : body && { ...body, csrf: c.csrf, _csrf: c.csrf }, { raw: !!raw, csrf: false });
    assert.equal(inQuery.status, 403, `${method} ${url} with the token outside the header`);
    const anon = await request(srv.port, method, url, { headers: { ...J, 'X-CSRF-Token': c.csrf }, body: raw ? body : JSON.stringify(body ?? {}) });
    assert.equal(anon.status, 401, `${method} ${url} without a session`);
  }
  assert.equal(state(srv, { sessions: true }), before, 'nothing changed');
  assert.equal((await c.get('/api/admin/dashboard')).status, 200, 'the refused logout left the session alone');
  const control = await c.put('/api/admin/me', { name: 'control' });
  assert.equal(control.status, 200, 'the same request with the right token goes through');
});

test('[C] a write from another origin is refused even with the right session and token', T, async () => {
  const c = await signIn(addUser(srv, 'editor'));
  const host = `127.0.0.1:${srv.port}`;
  const cases = [
    ['Origin of another site', { Origin: 'https://evil.example' }],
    ['Origin: null', { Origin: 'null' }],
    ['Origin with this host as a prefix', { Origin: `http://${host}.evil.example` }],
    ['Origin on another port', { Origin: 'http://127.0.0.1:1' }],
    ['Origin that is not a URL', { Origin: 'evil' }],
    ['Sec-Fetch-Site: cross-site', { 'Sec-Fetch-Site': 'cross-site' }],
    ['Sec-Fetch-Site: same-site', { 'Sec-Fetch-Site': 'same-site' }],
    ['own Origin but Sec-Fetch-Site: cross-site', { Origin: `http://${host}`, 'Sec-Fetch-Site': 'cross-site' }],
  ];
  const before = state(srv);
  for (const [label, headers] of cases) {
    const r = await c.put('/api/admin/me', { name: `cross ${label}` }, { headers });
    assert.equal(r.status, 403, label);
    assert.equal(r.data.error, 'crossOrigin', label);
    const up = await c.call('POST', '/api/admin/media', uniquePng(), { raw: true, headers: { 'Content-Type': 'image/png', ...headers } });
    assert.equal(up.status, 403, `upload, ${label}`);
  }
  assert.equal(state(srv), before);
  const same = await c.put('/api/admin/me', { name: 'same origin' }, { headers: { Origin: `http://${host}`, 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(same.status, 200);
});

test('[C] sign-in cannot be driven from another site: cross-origin and non-JSON bodies are refused, no cookie is set', T, async () => {
  const u = addUser(srv, 'viewer');
  const good = JSON.stringify({ email: u.email, password: u.password });
  const form = `email=${encodeURIComponent(u.email)}&password=${encodeURIComponent(u.password)}`;
  const cases = [
    ['another Origin', { ...J, Origin: 'https://evil.example' }, good, 403],
    ['Origin: null', { ...J, Origin: 'null' }, good, 403],
    ['Sec-Fetch-Site: cross-site', { ...J, 'Sec-Fetch-Site': 'cross-site' }, good, 403],
    ['Sec-Fetch-Site: same-site', { ...J, 'Sec-Fetch-Site': 'same-site' }, good, 403],
    ['text/plain body', { 'Content-Type': 'text/plain' }, good, 415],
    ['text/plain body (form enctype trick)', { 'Content-Type': 'text/plain;charset=UTF-8' }, good, 415],
    ['urlencoded form', { 'Content-Type': 'application/x-www-form-urlencoded' }, form, 415],
    ['multipart form', { 'Content-Type': 'multipart/form-data; boundary=x' }, `--x\r\nContent-Disposition: form-data; name="email"\r\n\r\n${u.email}\r\n--x--`, 415],
    ['no content type', {}, good, 415],
  ];
  for (const [label, headers, body, status] of cases) {
    srv.app.attempts.clear();
    const r = await request(srv.port, 'POST', '/api/admin/login', { headers, body });
    assert.equal(r.status, status, `${label}: ${JSON.stringify(r.data)}`);
    assert.equal(r.headers['set-cookie'], undefined, label);
  }
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(u.id).n, 0);
});

test('[C] no method tricks: override headers, _method, HEAD and OPTIONS cannot reach a write', T, async () => {
  const c = await signIn(addUser(srv, 'owner'));
  const post = await draftPost(c, 'Method');
  const before = state(srv, { sessions: true });
  const url = `/api/admin/c/posts/${post.id}`;
  const tries = [
    ['GET', `${url}/trash`, { 'X-HTTP-Method-Override': 'POST', 'X-HTTP-Method': 'POST', 'X-Method-Override': 'POST' }],
    ['GET', `${url}/trash?_method=POST`, {}],
    ['GET', `${url}/publish?_method=POST`, { 'X-HTTP-Method-Override': 'POST' }],
    ['HEAD', `${url}/trash`, {}],
    ['HEAD', '/api/admin/logout', {}],
    ['GET', '/api/admin/logout', {}],
    ['OPTIONS', `${url}/trash`, { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-csrf-token' }],
    ['OPTIONS', '/api/admin/logout', { Origin: 'http://localhost:3310', 'Access-Control-Request-Method': 'POST' }],
  ];
  for (const [method, u, headers] of tries) {
    const r = await c.call(method, u, undefined, { headers, csrf: false });
    assert.equal(r.status, 405, `${method} ${u}`);
    assert.equal(r.headers['access-control-allow-origin'], undefined, `${method} ${u}`);
    assert.equal(r.headers['access-control-allow-headers'], undefined, `${method} ${u}`);
  }
  // A POST that claims to be a GET still needs the token.
  const claim = await c.call('POST', `${url}/trash`, {}, { csrf: false, headers: { 'X-HTTP-Method-Override': 'GET' } });
  assert.equal(claim.status, 403);
  assert.equal(state(srv, { sessions: true }), before);
});

// ============================================================ authorization

function forbiddenFor(role, f) {
  const post = `/api/admin/c/posts/${f.post.id}`;
  const all = {
    'create a record': () => f.c.post('/api/admin/c/posts', { data: f.post.data }),
    'publish': () => f.c.post(`${post}/publish`),
    'unpublish a live record': () => f.c.post(`/api/admin/c/posts/${f.live.id}/unpublish`),
    'schedule': () => f.c.post(`${post}/schedule`, { at: new Date(Date.now() + 3600000).toISOString() }),
    'bin': () => f.c.post(`${post}/trash`),
    'restore from the bin': () => f.c.post(`/api/admin/c/posts/${f.binned.id}/restore`),
    'delete for good': () => f.c.post(`/api/admin/c/posts/${f.binned.id}/destroy`),
    'duplicate': () => f.c.post(`${post}/duplicate`),
    'upload a file': () => f.c.call('POST', '/api/admin/media', uniquePng(), { raw: true, headers: { 'Content-Type': 'image/png' } }),
    'save the venue': () => f.c.put('/api/admin/g/venue', { data: { ...f.venue, lat: 1.5 } }),
    'save the navigation': () => f.c.put('/api/admin/g/navigation', { data: { header: [], footer: [] } }),
    'switch a setting': () => f.c.put('/api/admin/g/settings', { data: { ...f.settings, translatorCanPublish: true, editorCanPublish: true, showFloorLabels: true, publishableBases: ['legacy-site', 'external-source', 'owner'] } }),
    'mark the directory reviewed': () => f.c.post('/api/admin/directory/reviewed'),
    'create a floor': () => f.c.post('/api/admin/c/floors', { data: { key: `Z${rnd(2).toUpperCase()}`, levelIndex: 9, name: { ka: 'სართული', en: 'Floor' } } }),
    'create a redirect': () => f.c.post('/api/admin/c/redirects', { data: { from: `/from-${rnd()}`, to: 'https://evil.example/' } }),
    'change a redirect': () => f.c.put(`/api/admin/c/redirects/${f.redirect.id}`, { data: { ...f.redirect.data, to: 'https://evil.example/' } }),
    'bin a redirect': () => f.c.post(`/api/admin/c/redirects/${f.redirect.id}/trash`),
    'list accounts': () => f.c.get('/api/admin/users'),
    'create an account': () => f.c.post('/api/admin/users', { email: `esc-${rnd()}@example.test`, name: 'esc', role: 'viewer', password: `Esc-${rnd(8)}-pass` }),
    'create an owner account': () => f.c.post('/api/admin/users', { email: `esc-${rnd()}@example.test`, name: 'esc', role: 'owner', password: `Esc-${rnd(8)}-pass` }),
    'change another account': () => f.c.put(`/api/admin/users/${f.victim.id}`, { role: 'owner', active: false }),
    'change own account through the accounts route': () => f.c.put(`/api/admin/users/${f.self.id}`, { role: 'owner' }),
    'reset another password': () => f.c.post(`/api/admin/users/${f.victim.id}/password`, { password: `Esc-${rnd(8)}-pass` }),
    'reset the owner password': () => f.c.post(`/api/admin/users/${U.owner.id}/password`, { password: `Esc-${rnd(8)}-pass` }),
    'read the audit trail': () => f.c.get('/api/admin/audit'),
    'export everything': () => f.c.get('/api/admin/export'),
    'delete someone else\'s saved view': () => f.c.del(`/api/admin/views/${f.view.id}`),
  };
  const writeDoc = {
    'save a record (default-language text)': () => f.c.put(post, { data: { ...f.post.data, title: { ...f.post.data.title, ka: 'გატეხილი' } } }),
    'save a record (a fact, not text)': () => f.c.put(post, { data: { ...f.post.data, date: '2020-01-01' } }),
    'mark a tenant verified': () => f.c.put(`/api/admin/c/tenants/${f.tenant.id}`, { data: { ...f.tenant.data, verification: VERIFIED() } }),
    'change a tenant\'s basis for contact, floor, hours': () => f.c.put(`/api/admin/c/tenants/${f.tenant.id}`, { data: { ...f.tenant.data, contactBasis: 'owner', floorsBasis: 'owner', hoursBasis: 'owner' } }),
    'restore an old version': () => f.c.post(`${post}/versions/${f.oldVid}/restore`),
    'save the site wording (default language)': () => f.c.put('/api/admin/strings', { strings: { 'hours.openNow': { ka: 'გატეხილი', en: 'Open now' } } }),
    'add a block to a page (structure)': () => f.c.put(`/api/admin/c/pages/${f.page.id}`, { data: { ...f.page.data, blocks: [...f.page.data.blocks, { blockType: 'text', heading: { ka: '', en: 'x' }, body: { ka: '', en: 'x' } }] } }),
    'remove a block from a page (structure)': () => f.c.put(`/api/admin/c/pages/${f.page.id}`, { data: { ...f.page.data, blocks: [] } }),
  };
  const editorOnly = {
    'set "hide from search engines" (owner and admin field)': () => f.c.put(post, { data: { ...f.post.data, seo: { ...f.post.data.seo, noindex: true } } }),
    'forge a media record': () => f.c.post('/api/admin/c/media', { data: { filename: '../tc.sqlite', url: 'https://evil.example/x.png', mime: 'image/png', alt: { ka: 'ა', en: 'a' } } }),
    'repoint a media record': () => f.c.put(`/api/admin/c/media/${f.media.id}`, { data: { ...f.media.data, filename: '../tc.sqlite', url: 'https://evil.example/x.png', mime: 'text/html' } }),
    'rewrite a visitor message': () => f.c.put(`/api/admin/c/contacts/${f.contact.id}`, { data: { ...f.contact.data, message: 'rewritten', email: 'rewritten@example.test' } }),
    'create a visitor message': () => f.c.post('/api/admin/c/contacts', { data: { name: 'x', message: 'forged' } }),
  };
  if (role === 'viewer') return { ...all, ...writeDoc, ...editorOnly, 'save a record (translation only)': () => f.c.put(post, { data: { ...f.post.data, title: { ...f.post.data.title, en: 'viewer wrote this' } } }), 'save the site wording (translation)': () => f.c.put('/api/admin/strings', { strings: { 'hours.openNow': { ka: 'ღიაა ახლა', en: 'viewer wrote this' } } }) };
  if (role === 'translator') return { ...all, ...writeDoc, ...editorOnly };
  // An editor may create, save, publish, bin, restore, duplicate, upload, save the venue and navigation, verify.
  const editor = { ...editorOnly };
  for (const k of ['delete for good', 'switch a setting', 'mark the directory reviewed', 'create a floor', 'create a redirect', 'change a redirect', 'bin a redirect', 'list accounts',
    'create an account', 'create an owner account', 'change another account', 'change own account through the accounts route', 'reset another password', 'reset the owner password',
    'read the audit trail', 'export everything', 'delete someone else\'s saved view']) editor[k] = all[k];
  return editor;
}

async function roleFixtures(role, locales = []) {
  const self = addUser(srv, role, locales);
  const c = await signIn(self);
  const o = U.owner.c;
  const post = await draftPost(o, `Role ${role}`);
  const oldVid = (await o.get(`/api/admin/c/posts/${post.id}/versions`)).data.items[0].id;
  const edited = await o.put(`/api/admin/c/posts/${post.id}`, { data: { ...post.data, title: { ka: 'ახალი სათაური', en: post.data.title.en }, date: '2026-11-30' } });
  assert.equal(edited.status, 200);
  const live = await draftPost(o, `Live ${role}`);
  assert.equal((await o.post(`/api/admin/c/posts/${live.id}/publish`)).status, 200);
  const binned = await draftPost(o, `Binned ${role}`);
  assert.equal((await o.post(`/api/admin/c/posts/${binned.id}/trash`)).status, 200);
  const tenant = await draftTenant(o, `Role tenant ${role} ${rnd()}`);
  const page = (await o.post('/api/admin/c/pages', { data: { title: { ka: `გვერდი ${rnd()}`, en: `Page ${rnd()}` }, blocks: [{ blockType: 'text', heading: { ka: 'სათაური', en: 'Heading' }, body: { ka: 'ტექსტი', en: 'Body' } }] } })).data;
  const redirect = (await o.post('/api/admin/c/redirects', { data: { from: `/old-${rnd()}`, to: '/ka/shops' } })).data;
  const media = (await o.call('POST', '/api/admin/media', uniquePng(), { raw: true })).data;
  srv.pub.hits.clear();
  const sent = await request(srv.port, 'POST', '/api/public/contact', { headers: J, body: JSON.stringify({ name: 'Visitor', email: `visitor-${rnd()}@example.test`, message: 'a private question', topic: 'general' }) });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  const contact = (await o.get(`/api/admin/c/contacts/${(await o.get('/api/admin/c/contacts')).data.items[0].id}`)).data;
  const view = (await U.editor2.c.post('/api/admin/views', { collection: 'tenants', name: `private ${rnd()}`, query: {} })).data;
  return {
    self, c, post: edited.data, oldVid, live, binned, tenant, page, redirect, media, contact, view, victim: addUser(srv, 'viewer'),
    venue: (await o.get('/api/admin/g/venue')).data.data, settings: (await o.get('/api/admin/g/settings')).data.data,
  };
}

// Read-only fields are put back by the server without an error: a 200 is accepted for these as long as nothing changed.
const SILENT_OK = new Set(['repoint a media record', 'rewrite a visitor message']);

async function runForbidden(role, f) {
  const before = state(srv, { sessions: true });
  const allowed = [];
  for (const [label, fn] of Object.entries(forbiddenFor(role, f))) {
    const r = await fn();
    if (r.status === 403) continue;
    if (SILENT_OK.has(label) && r.status === 200 && state(srv, { sessions: true }) === before) continue;
    allowed.push(`${label}: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
  // Bulk actions answer 200 with a per-record verdict.
  for (const action of ['publish', 'unpublish', 'trash', 'restore', 'destroy']) {
    if (role === 'editor' && action !== 'destroy') continue;
    const r = await f.c.post('/api/admin/c/posts/bulk', { ids: [f.post.id, f.live.id, f.binned.id], action });
    if (r.status !== 200 || r.data.ok.length) allowed.push(`bulk ${action}: ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
  assert.deepEqual(allowed, [], `a ${role} was allowed to`);
  assert.equal(state(srv, { sessions: true }), before, 'and nothing changed');
}

test('[Z] a viewer can change nothing and cannot read accounts, the audit trail or the export', T, async () => {
  await runForbidden('viewer', await roleFixtures('viewer'));
});

test('[Z] a translator cannot create, publish, bin, upload, touch facts, verification, structure or default-language text', T, async () => {
  const f = await roleFixtures('translator', ['en']);
  await runForbidden('translator', f);
  // What the role is for still works: English text only.
  const ok = await f.c.put(`/api/admin/c/posts/${f.post.id}`, { data: { ...f.post.data, title: { ...f.post.data.title, en: 'Translated title' } } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.status, 'draft', 'and a translation does not publish the record');
});

test('[Z] a translator assigned to no language cannot write any translation', T, async () => {
  const f = await roleFixtures('translator', []);
  const r = await f.c.put(`/api/admin/c/posts/${f.post.id}`, { data: { ...f.post.data, title: { ...f.post.data.title, en: 'Not my language' } } });
  assert.equal(r.status, 403);
  const s = await f.c.put('/api/admin/strings', { strings: { 'hours.openNow': { ka: 'ღიაა ახლა', en: 'Not my language' } } });
  assert.equal(s.status, 403);
});

test('[Z] an editor cannot delete for good, change settings, floors, redirects, accounts, owner-only fields, or forge media and messages', T, async () => {
  const f = await roleFixtures('editor');
  await runForbidden('editor', f);
  const shared = await f.c.post('/api/admin/views', { collection: 'tenants', name: `mine ${rnd()}`, query: {}, shared: true });
  assert.equal(shared.data.shared, false, 'an editor cannot push a saved view onto everyone');
});

test('[Z] with "editors may publish" switched off an editor cannot publish, unpublish or schedule, singly or in bulk', T, async () => {
  const o = U.owner.c;
  const settings = (await o.get('/api/admin/g/settings')).data;
  assert.equal((await o.put('/api/admin/g/settings', { data: { ...settings.data, editorCanPublish: false } })).status, 200);
  try {
    const c = await signIn(addUser(srv, 'editor'));
    const draft = await draftPost(c, 'NoPublish');
    const live = await draftPost(o, 'StaysLive');
    assert.equal((await o.post(`/api/admin/c/posts/${live.id}/publish`)).status, 200);
    assert.equal((await c.post(`/api/admin/c/posts/${draft.id}/publish`)).status, 403);
    assert.equal((await c.post(`/api/admin/c/posts/${live.id}/unpublish`)).status, 403);
    assert.equal((await c.post(`/api/admin/c/posts/${draft.id}/schedule`, { at: new Date(Date.now() + 60000).toISOString() })).status, 403);
    const bulk = await c.post('/api/admin/c/posts/bulk', { ids: [draft.id], action: 'publish' });
    assert.deepEqual(bulk.data.ok, []);
    const forged = await c.post('/api/admin/c/posts', { data: { ...draft.data, slug: null }, status: 'published', published: draft.data, isPublic: true, is_public: 1, publishAt: new Date().toISOString(), publish_at: new Date().toISOString() });
    assert.equal(forged.status, 200);
    assert.equal(forged.data.status, 'draft', 'status sent by the client is ignored');
    assert.equal(forged.data.publishAt, null);
    srv.tick();
    assert.equal((await o.get(`/api/admin/c/posts/${draft.id}`)).data.status, 'draft');
    assert.equal((await o.get(`/api/admin/c/posts/${forged.data.id}`)).data.status, 'draft');
    assert.equal((await o.get(`/api/admin/c/posts/${live.id}`)).data.status, 'published');
  } finally {
    const now = (await o.get('/api/admin/g/settings')).data;
    assert.equal((await o.put('/api/admin/g/settings', { data: { ...now.data, editorCanPublish: true } })).status, 200);
  }
});

test('[Z] an administrator cannot create, promote to, change, deactivate or reset an administrator or an owner, nor promote themselves', T, async () => {
  const self = addUser(srv, 'admin');
  const c = await signIn(self);
  const peer = addUser(srv, 'admin');
  const lower = addUser(srv, 'editor');
  const before = state(srv);
  const tries = {
    'create an administrator': () => c.post('/api/admin/users', { email: `a-${rnd()}@example.test`, name: 'a', role: 'admin', password: `Adm-${rnd(8)}-pass` }),
    'create an owner': () => c.post('/api/admin/users', { email: `o-${rnd()}@example.test`, name: 'o', role: 'owner', password: `Adm-${rnd(8)}-pass` }),
    'demote the owner': () => c.put(`/api/admin/users/${U.owner.id}`, { role: 'viewer' }),
    'deactivate the owner': () => c.put(`/api/admin/users/${U.owner.id}`, { active: false }),
    'rename the owner': () => c.put(`/api/admin/users/${U.owner.id}`, { name: 'pwned', email: `taken-${rnd()}@example.test` }),
    'reset the owner password': () => c.post(`/api/admin/users/${U.owner.id}/password`, { password: `Adm-${rnd(8)}-pass` }),
    'demote another administrator': () => c.put(`/api/admin/users/${peer.id}`, { role: 'viewer' }),
    'deactivate another administrator': () => c.put(`/api/admin/users/${peer.id}`, { active: false }),
    'reset another administrator password': () => c.post(`/api/admin/users/${peer.id}/password`, { password: `Adm-${rnd(8)}-pass` }),
    'promote an editor to administrator': () => c.put(`/api/admin/users/${lower.id}`, { role: 'admin' }),
    'promote an editor to owner': () => c.put(`/api/admin/users/${lower.id}`, { role: 'owner' }),
    'promote themselves to owner': () => c.put(`/api/admin/users/${self.id}`, { role: 'owner' }),
    'reset own password without the current one': () => c.post(`/api/admin/users/${self.id}/password`, { password: `Adm-${rnd(8)}-pass` }),
  };
  const allowed = [];
  for (const [label, fn] of Object.entries(tries)) {
    const r = await fn();
    if (r.status !== 403) allowed.push(`${label}: ${r.status} ${JSON.stringify(r.data).slice(0, 100)}`);
  }
  assert.deepEqual(allowed, []);
  // Fields the profile route does not offer are ignored, not applied.
  const me = await c.put('/api/admin/me', { name: 'still admin', role: 'owner', active: false, email: `moved-${rnd()}@example.test`, locales: ['en', 'ka'], id: U.owner.id });
  assert.equal(me.status, 200);
  assert.equal(me.data.role, 'admin');
  assert.equal(me.data.email, self.email);
  assert.equal(me.data.id, self.id);
  assert.equal(me.data.active, true);
  srv.db.prepare('UPDATE users SET name = ? WHERE id = ?').run(self.name, self.id);
  assert.equal(state(srv), before);
  // What the role is for still works.
  assert.equal((await c.put(`/api/admin/users/${lower.id}`, { name: 'renamed by admin' })).status, 200);
});

test('[Z] the last active owner cannot be removed, demoted or deactivated by anyone', T, async () => {
  const s = await boot('owners');
  try {
    const a = addUser(s, 'owner');
    const b = addUser(s, 'owner');
    const adm = addUser(s, 'admin');
    const ca = await signIn(a);
    const cb = await signIn(b);
    const cadm = await signIn(adm);
    const owners = () => s.db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND active = 1").get().n;
    assert.equal((await ca.put(`/api/admin/users/${b.id}`, { role: 'admin' })).status, 200, 'one owner of two may be demoted');
    assert.equal(owners(), 1);
    assert.equal((await cb.get('/api/admin/dashboard')).status, 401, 'the demoted owner was signed out');
    const cb2 = await signIn(b);
    for (const body of [{ role: 'admin' }, { active: false }, { role: 'viewer', active: false }]) {
      assert.equal((await ca.put(`/api/admin/users/${a.id}`, body)).status, 403, 'self');
      assert.equal((await cb2.put(`/api/admin/users/${a.id}`, body)).status, 403, 'former owner');
      assert.equal((await cadm.put(`/api/admin/users/${a.id}`, body)).status, 403, 'admin');
      await ca.put('/api/admin/me', { name: 'a', ...body });
    }
    assert.equal(owners(), 1);
    assert.equal(s.db.prepare('SELECT role, active FROM users WHERE id = ?').get(a.id).role, 'owner');
    // Two owners deactivating each other at the same moment still leave one.
    assert.equal((await ca.put(`/api/admin/users/${b.id}`, { role: 'owner' })).status, 200);
    const cb3 = await signIn(b);
    const both = await Promise.all([ca.put(`/api/admin/users/${b.id}`, { active: false }), cb3.put(`/api/admin/users/${a.id}`, { active: false })]);
    assert.ok(owners() >= 1, `owners left: ${owners()} after ${both.map((r) => r.status).join(', ')}`);
  } finally { await s.cleanup(); }
});

test('[Z] extra fields in a new account are ignored (no chosen id, no pre-set hash, no inactive flag)', T, async () => {
  const email = `mass-${rnd()}@example.test`;
  const r = await U.owner.c.post('/api/admin/users', { email, name: 'mass', role: 'viewer', password: `Mass-${rnd(8)}-pass`, id: 'us_chosen', active: false, failed: 99, pass_hash: 'x', pass_salt: 'y', locked_until: '2999-01-01', created_at: '2000-01-01' });
  assert.equal(r.status, 200);
  assert.notEqual(r.data.id, 'us_chosen');
  const row = srv.db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  assert.equal(row.active, 1);
  assert.equal(row.failed, 0);
  assert.equal(row.locked_until, null);
  assert.notEqual(row.pass_hash, 'x');
  assert.equal(row.pass_hash.length, 128);
});

test('[Z] no response carries password hashes, salts, session hashes or another session\'s CSRF token', T, async () => {
  const users = srv.db.prepare('SELECT pass_hash, pass_salt FROM users').all();
  const sessions = srv.db.prepare('SELECT token_hash, csrf FROM sessions').all();
  const c = await signIn(addUser(srv, 'owner'));
  const urls = ['/api/admin/users', '/api/admin/session', '/api/admin/export', '/api/admin/dashboard', '/api/admin/audit?limit=200', '/api/admin/schema', '/api/admin/strings', '/api/admin/g/settings'];
  for (const u of urls) {
    const r = await c.get(u);
    assert.equal(r.status, 200, u);
    assert.ok(!/pass_hash|pass_salt|token_hash|passHash|passSalt/.test(r.text), u);
    for (const row of users) { assert.ok(!r.text.includes(row.pass_hash), u); assert.ok(!r.text.includes(row.pass_salt), u); }
    for (const row of sessions) { assert.ok(!r.text.includes(row.token_hash), u); assert.ok(!r.text.includes(row.csrf), `${u} leaks another session's CSRF token`); }
  }
});

test('[Z] ids cannot be used across records: a saved view, a version or a record of another kind', T, async () => {
  const o = U.owner.c;
  const mine = (await U.editor.c.post('/api/admin/views', { collection: 'tenants', name: `private ${rnd()}`, query: { q: 'x' } })).data;
  assert.ok(!(await U.editor2.c.get('/api/admin/views?collection=tenants')).data.items.some((v) => v.id === mine.id), 'another editor does not see it');
  assert.equal((await U.editor2.c.del(`/api/admin/views/${mine.id}`)).status, 403);
  assert.equal((await U.viewer.c.del(`/api/admin/views/${mine.id}`)).status, 403);
  assert.equal((await U.translator.c.del(`/api/admin/views/${mine.id}`)).status, 403);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM views WHERE id = ?').get(mine.id).n, 1);

  const a = await draftPost(o, 'Idor A');
  const b = await draftPost(o, 'Idor B');
  const tenant = await draftTenant(o, `Idor tenant ${rnd()}`);
  const vidB = (await o.get(`/api/admin/c/posts/${b.id}/versions`)).data.items[0].id;
  assert.equal((await o.get(`/api/admin/c/posts/${a.id}/versions/${vidB}`)).status, 404);
  assert.equal((await o.post(`/api/admin/c/posts/${a.id}/versions/${vidB}/restore`)).status, 404);
  assert.equal((await o.get(`/api/admin/c/tenants/${a.id}`)).status, 404, 'a post id under tenants');
  assert.equal((await o.put(`/api/admin/c/posts/${tenant.id}`, { data: a.data })).status, 404);
  for (const action of ['publish', 'trash', 'duplicate', 'destroy']) assert.equal((await o.post(`/api/admin/c/posts/${tenant.id}/${action}`)).status, 404, action);
  const bulk = await o.post('/api/admin/c/posts/bulk', { ids: [tenant.id], action: 'trash' });
  assert.deepEqual(bulk.data.ok, []);
  assert.equal((await o.get(`/api/admin/c/tenants/${tenant.id}`)).data.deletedAt, null);
  assert.equal((await o.post(`/api/admin/c/posts/${a.id}/constructor`)).status, 404, 'only the named actions exist');
  assert.equal((await o.post(`/api/admin/c/posts/${a.id}/__proto__`)).status, 404);
  assert.equal((await o.post('/api/admin/c/posts/bulk', { ids: [a.id], action: 'constructor' })).data.ok.length, 0);
  assert.equal((await o.post('/api/admin/c/posts/bulk', { ids: [a.id], action: 'duplicate' })).data.ok.length, 0);
});

test('[Z] a copy of a verified, published tenant starts unverified, unpublished and off the site', T, async () => {
  const src = await publicTenant(`Copyshop ${rnd()}`);
  const dup = await U.editor.c.post(`/api/admin/c/tenants/${src.id}/duplicate`);
  assert.equal(dup.status, 200, JSON.stringify(dup.data));
  assert.equal(dup.data.status, 'draft');
  assert.equal(dup.data.isPublic, false);
  assert.equal(dup.data.data.verification.verified, false);
  assert.equal(dup.data.data.verification.basis, null);
  assert.equal((await request(srv.port, 'GET', `/api/public/tenants/${dup.data.data.slug}`)).status, 404);
});

test('[Z] site wording: a translator cannot change or remove default-language (Georgian) wording, including by leaving keys out', T, async () => {
  const key = 'hours.closed';
  const set = await U.owner.c.put('/api/admin/strings', { strings: { [key]: { ka: 'დაკეტილია დღეს', en: 'Closed for today' } } });
  assert.equal(set.status, 200);
  const kaBefore = (await request(srv.port, 'GET', '/api/public/site?locale=ka')).data.strings[key];
  assert.equal(kaBefore, 'დაკეტილია დღეს');
  // The translator saves a body that simply does not mention the key.
  const r = await U.translator.c.put('/api/admin/strings', { strings: {} });
  const kaAfter = (await request(srv.port, 'GET', '/api/public/site?locale=ka')).data.strings[key];
  assert.deepEqual({ status: r.status === 403 ? 403 : `${r.status} (accepted)`, georgianTextOnTheSite: kaAfter }, { status: 403, georgianTextOnTheSite: 'დაკეტილია დღეს' });
});

test('[Z] site wording: a translator translates the keys the site defines and cannot add new ones to what every visitor downloads', T, async () => {
  const cur = (await U.translator.c.get('/api/admin/strings')).data;
  const word = `Addedkey${rnd()}`;
  const r = await U.translator.c.put('/api/admin/strings', { strings: { ...cur.overrides, [`made.up.k${rnd()}`]: { ka: '', en: word } } });
  const shipped = (await request(srv.port, 'GET', '/api/public/site?locale=en')).text.includes(word);
  assert.equal((await U.owner.c.put('/api/admin/strings', { strings: cur.overrides })).status, 200);
  assert.deepEqual({ accepted: r.status === 200, shippedToVisitors: shipped }, { accepted: false, shippedToVisitors: false });
});

test('[Z] a translator assigned to no language cannot mark a translation as reviewed', T, async () => {
  const o = U.owner.c;
  const post = await draftPost(o, 'Review');
  const changed = await o.put(`/api/admin/c/posts/${post.id}`, { data: { ...post.data, title: { ...post.data.title, ka: 'შეცვლილი წყარო' } } });
  assert.equal(changed.data.translation.en.state, 'outdated');
  const r = await U.translator0.c.put(`/api/admin/c/posts/${post.id}`, { data: changed.data.data, reviewed: { locale: 'en' } });
  const now = (await o.get(`/api/admin/c/posts/${post.id}`)).data.translation.en.state;
  assert.deepEqual({ accepted: r.status === 200, englishState: now }, { accepted: false, englishState: 'outdated' });
});

test('[Z] the dashboard of a role that may not read the audit trail shows no account events (sign-ins, lockouts, account changes)', T, async () => {
  assert.equal((await U.viewer.c.get('/api/admin/audit')).status, 403);
  const made = await U.owner.c.post('/api/admin/users', { email: `audited-${rnd()}@example.test`, name: 'Audited Person', role: 'viewer', password: `Aud-${rnd(8)}-pass` });
  assert.equal(made.status, 200);
  await signIn(addUser(srv, 'viewer'));
  for (const role of ['viewer', 'translator', 'editor']) {
    const dash = await U[role].c.get('/api/admin/dashboard');
    assert.equal(dash.status, 200);
    const account = dash.data.activity.filter((a) => /^user:/.test(a.target || '') || ['login', 'locked', 'setup', 'userCreate', 'userUpdate', 'userPassword', 'ownPassword', 'export'].includes(a.action));
    assert.deepEqual(account.map((a) => `${a.action} ${a.target} by ${a.userName}`), [], `${role} sees account events on the dashboard`);
  }
});

test('[Z] visitor messages (names, emails, phones) are readable only by the roles that handle them, not by a viewer or a translator', T, async () => {
  srv.pub.hits.clear();
  const email = `visitor-${rnd()}@example.test`;
  const sent = await request(srv.port, 'POST', '/api/public/contact', { headers: J, body: JSON.stringify({ name: 'Private Person', email, message: 'a private question', topic: 'general' }) });
  assert.equal(sent.status, 200);
  const id = (await U.owner.c.get('/api/admin/c/contacts')).data.items[0].id;
  const seen = {};
  for (const role of ['viewer', 'translator']) {
    const list = await U[role].c.get('/api/admin/c/contacts');
    const one = await U[role].c.get(`/api/admin/c/contacts/${id}`);
    const find = await U[role].c.get('/api/admin/search?q=Private');
    seen[role] = { list: list.status, record: one.status, readsEmail: one.text.includes(email), quickFind: JSON.stringify(find.data).includes('Private Person') };
  }
  const closed = { list: 403, record: 403, readsEmail: false, quickFind: false };
  assert.deepEqual(seen, { viewer: closed, translator: closed });
});

test('[Z] records reserved for owner and admin (site settings, floors) cannot be changed by a translator, English text included', T, async () => {
  const o = U.owner.c;
  const settings = (await o.get('/api/admin/g/settings')).data;
  const floorId = srv.db.prepare("SELECT id FROM docs WHERE collection = 'floors' AND deleted_at IS NULL LIMIT 1").get().id;
  const floor = (await o.get(`/api/admin/c/floors/${floorId}`)).data;
  const nameBefore = (await request(srv.port, 'GET', '/api/public/site?locale=en')).data.name;
  const a = await U.translator.c.put('/api/admin/g/settings', { data: { ...settings.data, siteName: { ...settings.data.siteName, en: 'Renamed By Translator' }, seoTitle: { ...settings.data.seoTitle, en: 'Translator SEO' } } });
  const b = await U.translator.c.put(`/api/admin/c/floors/${floorId}`, { data: { ...floor.data, name: { ...floor.data.name, en: 'Renamed floor' } } });
  const nameAfter = (await request(srv.port, 'GET', '/api/public/site?locale=en')).data.name;
  // The editor is refused on both, which is the documented rule for these records.
  assert.equal((await U.editor.c.put('/api/admin/g/settings', { data: settings.data })).status, 403);
  assert.equal((await U.editor.c.put(`/api/admin/c/floors/${floorId}`, { data: floor.data })).status, 403);
  try {
    assert.deepEqual({ settings: a.status, floor: b.status, publicSiteName: nameAfter }, { settings: 403, floor: 403, publicSiteName: nameBefore });
  } finally {
    const cur = (await o.get('/api/admin/g/settings')).data;
    await o.put('/api/admin/g/settings', { data: { ...cur.data, siteName: settings.data.siteName, seoTitle: settings.data.seoTitle } });
    await o.put(`/api/admin/c/floors/${floorId}`, { data: floor.data });
  }
});

test('[Z] a publication scheduled by someone who has since lost the right (deactivated or demoted) does not go out', T, async () => {
  const u = addUser(srv, 'editor');
  const c = await signIn(u);
  const post = await draftPost(c, 'Scheduled');
  const sched = await c.post(`/api/admin/c/posts/${post.id}/schedule`, { at: new Date(Date.now() - 5000).toISOString() });
  assert.equal(sched.status, 200, JSON.stringify(sched.data));
  assert.equal((await U.owner.c.put(`/api/admin/users/${u.id}`, { active: false })).status, 200);
  srv.tick();
  const after = (await U.owner.c.get(`/api/admin/c/posts/${post.id}`)).data;
  assert.deepEqual({ status: after.status, publishedBy: after.status === 'published' ? after.updatedBy : null }, { status: 'draft', publishedBy: null });
});

// =========================================================== authentication

const tryLogin = (s, email, password, headers = {}) => request(s.port, 'POST', '/api/admin/login', { headers: { ...J, ...headers }, body: JSON.stringify({ email, password }) });

test('[A] lockout: five wrong passwords lock the account for the window; the right password, other spellings of the email and parallel guesses do not get round it', T, async () => {
  const u = addUser(srv, 'viewer');
  srv.app.attempts.clear();
  for (let i = 0; i < 4; i++) {
    const r = await tryLogin(srv, u.email, `wrong-password-${i}`);
    assert.equal(r.status, 401);
    assert.equal(r.data.error, 'badCredentials');
  }
  const fifth = await tryLogin(srv, u.email, 'wrong-password-5');
  assert.equal(fifth.status, 429);
  assert.equal(fifth.data.error, 'locked');
  const until = Date.parse(srv.db.prepare('SELECT locked_until FROM users WHERE id = ?').get(u.id).locked_until);
  assert.ok(Math.abs(until - Date.now() - config.lockMinutes * 60000) < 60000);
  for (const email of [u.email, u.email.toUpperCase(), `  ${u.email}  `]) {
    const r = await tryLogin(srv, email, u.password);
    assert.equal(r.status, 429, `right password during the lock, as "${email}"`);
    assert.equal(r.headers['set-cookie'], undefined);
  }
  srv.db.prepare('UPDATE users SET locked_until = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), u.id);
  assert.equal((await tryLogin(srv, u.email, u.password)).status, 200, 'after the window the right password works');

  // Ten guesses sent at once: no more than four are checked before the lock.
  const v = addUser(srv, 'viewer');
  srv.app.attempts.clear();
  const burst = await Promise.all(Array.from({ length: 10 }, (_, i) => tryLogin(srv, v.email, `burst-guess-${i}`)));
  assert.ok(burst.filter((r) => r.status === 401).length <= 4, burst.map((r) => r.status).join(' '));
  assert.ok(burst.filter((r) => r.status === 429).length >= 6);
  srv.app.attempts.clear();
});

test('[A] sign-in throttle per address: the 21st attempt in ten minutes is refused, whatever the account; X-Forwarded-For is ignored by default', T, async () => {
  const u = addUser(srv, 'viewer');
  srv.app.attempts.clear();
  for (let i = 0; i < 20; i++) {
    const r = await tryLogin(srv, `nobody-${i}@example.test`, 'wrong-password', { 'X-Forwarded-For': `10.1.1.${i}` });
    assert.equal(r.status, 401, `attempt ${i + 1}`);
  }
  for (const headers of [{}, { 'X-Forwarded-For': '203.0.113.9' }, { 'X-Real-IP': '203.0.113.9', Forwarded: 'for=203.0.113.9' }]) {
    const r = await tryLogin(srv, u.email, u.password, headers);
    assert.equal(r.status, 429, JSON.stringify(headers));
    assert.equal(r.data.error, 'tooManyRequests');
    assert.equal(r.headers['set-cookie'], undefined);
  }
  srv.app.attempts.clear();
});

test('[A] behind a proxy (TC_TRUST_PROXY=1) the throttle cannot be reset by a client that adds its own X-Forwarded-For entry in front', T, async () => {
  const s = await boot('proxy', { trustProxy: true });
  try {
    // What an appending proxy (nginx $proxy_add_x_forwarded_for) passes on: "<whatever the client sent>, <real address>".
    const codes = [];
    for (let i = 0; i < 25; i++) codes.push((await tryLogin(s, 'nobody@example.test', 'wrong-password', { 'X-Forwarded-For': `10.9.${i}.1, 203.0.113.7` })).status);
    assert.ok(codes.slice(20).every((c) => c === 429), `25 attempts from one real address: ${codes.join(' ')}`);
  } finally { await s.cleanup(); }
});

test('[A] a wrong password, an unknown email and a deactivated account answer identically', T, async () => {
  const known = addUser(srv, 'viewer');
  const off = addUser(srv, 'viewer');
  srv.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(off.id);
  srv.app.attempts.clear();
  const a = await tryLogin(srv, known.email, 'wrong-password-x');
  const b = await tryLogin(srv, `unknown-${rnd()}@example.test`, 'wrong-password-x');
  const c = await tryLogin(srv, off.email, off.password);
  const shape = (r) => ({ status: r.status, body: r.text, cookie: r.headers['set-cookie'], type: r.headers['content-type'], cache: r.headers['cache-control'] });
  assert.deepEqual(shape(a), shape(b));
  assert.deepEqual(shape(a), shape(c));
  assert.equal(a.status, 401);
});

test('[A] repeated wrong passwords do not reveal whether an email has an account', T, async () => {
  const known = addUser(srv, 'viewer');
  srv.app.attempts.clear();
  const run = async (email) => {
    const out = [];
    for (let i = 0; i < 7; i++) { const r = await tryLogin(srv, email, 'wrong-password-x'); out.push(`${r.status} ${r.data.error}`); }
    return out;
  };
  const forKnown = await run(known.email);
  const forUnknown = await run(`unknown-${rnd()}@example.test`);
  srv.app.attempts.clear();
  assert.deepEqual(forKnown, forUnknown);
});

test('[A] timing: a wrong password takes about as long for a real account as for an unknown email', T, async () => {
  const known = addUser(srv, 'viewer');
  const times = { known: [], unknown: [] };
  for (let i = 0; i < 7; i++) {
    srv.app.attempts.clear();
    srv.db.prepare('UPDATE users SET failed = 0, locked_until = NULL WHERE id = ?').run(known.id);
    times.known.push((await elapsed(() => tryLogin(srv, known.email, 'wrong-password-x')))[0]);
    times.unknown.push((await elapsed(() => tryLogin(srv, `unknown-${i}@example.test`, 'wrong-password-x')))[0]);
  }
  srv.app.attempts.clear();
  const ratio = median(times.known) / median(times.unknown);
  assert.ok(median(times.unknown) > 5, `an unknown email still costs a password hash (${median(times.unknown).toFixed(1)} ms)`);
  assert.ok(ratio > 0.6 && ratio < 1.6, `known ${median(times.known).toFixed(1)} ms, unknown ${median(times.unknown).toFixed(1)} ms`);
});

test('[A] first-run setup: one owner only, even when eight requests arrive together; closed afterwards; not reachable cross-origin or with a weak password', T, async () => {
  const s = await boot('setup', {}, { seeded: false });
  try {
    assert.equal((await request(s.port, 'GET', '/api/admin/session')).data.needsSetup, true);
    const body = (i) => JSON.stringify({ email: `first-${i}@example.test`, name: `First ${i}`, password: `Setup-${rnd(8)}-pass` });
    assert.equal((await request(s.port, 'POST', '/api/admin/setup', { headers: { ...J, Origin: 'https://evil.example' }, body: body(0) })).status, 403);
    assert.equal((await request(s.port, 'POST', '/api/admin/setup', { headers: { ...J, 'Sec-Fetch-Site': 'cross-site' }, body: body(0) })).status, 403);
    assert.equal((await request(s.port, 'POST', '/api/admin/setup', { headers: { 'Content-Type': 'text/plain' }, body: body(0) })).status, 415);
    assert.equal((await request(s.port, 'POST', '/api/admin/setup', { headers: J, body: JSON.stringify({ email: 'first@example.test', name: 'First', password: 'short' }) })).status, 422);
    assert.equal((await request(s.port, 'POST', '/api/admin/setup', { headers: J, body: JSON.stringify({ email: 'first@example.test', name: 'First', password: `Setup-${rnd(8)}-pass`, role: 'viewer' }) })).status === 200 ? s.db.prepare('SELECT role FROM users').get().role : 'owner', 'owner', 'a role sent to setup is ignored');
    s.db.prepare('DELETE FROM users').run();
    assert.equal(s.auth.userCount(), 0);
    const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => request(s.port, 'POST', '/api/admin/setup', { headers: J, body: body(i) })));
    assert.equal(rs.filter((r) => r.status === 200).length, 1, rs.map((r) => r.status).join(' '));
    assert.equal(rs.filter((r) => r.status === 409).length, 7);
    assert.equal(s.auth.userCount(), 1);
    assert.equal(s.db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner'").get().n, 1);
    const late = await request(s.port, 'POST', '/api/admin/setup', { headers: J, body: body(99) });
    assert.equal(late.status, 409);
    assert.equal(late.headers['set-cookie'], undefined);
    assert.equal((await request(s.port, 'GET', '/api/admin/session')).data.needsSetup, false);
  } finally { await s.cleanup(); }
});

test('[A] password rules on every path that sets one: length 10 to 200, some variety, not the email', T, async () => {
  const u = addUser(srv, 'viewer');
  const c = await signIn(u);
  const email = `policy-${rnd()}@example.test`;
  const bad = ['', 'short', '123456789', 'aaaaaaaaaaaa', 'abababababab', 'x'.repeat(201) + 'abcd', null, 12345];
  for (const password of bad) {
    const label = String(password).slice(0, 24);
    assert.equal((await U.owner.c.post('/api/admin/users', { email, name: 'policy', role: 'viewer', password })).status, 422, `new account: ${label}`);
    assert.equal((await U.owner.c.post(`/api/admin/users/${u.id}/password`, { password })).status, 422, `reset: ${label}`);
    assert.equal((await c.post('/api/admin/me/password', { current: u.password, password })).status, 422, `own change: ${label}`);
  }
  // The account's own email, in any letter case, is not a password.
  for (const password of [email, email.toUpperCase()]) assert.equal((await U.owner.c.post('/api/admin/users', { email, name: 'policy', role: 'viewer', password })).status, 422, 'new account: its email');
  for (const password of [u.email, u.email.toUpperCase()]) {
    assert.equal((await U.owner.c.post(`/api/admin/users/${u.id}/password`, { password })).status, 422, 'reset: its email');
    assert.equal((await c.post('/api/admin/me/password', { current: u.password, password })).status, 422, 'own change: its email');
  }
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get(email).n, 0);
  assert.equal((await new Client(srv).login(u.email, u.password)).status, 200, 'the refused resets changed nothing');
});

test('[A] a password must be text: an object or a list is refused, not turned into "[object Object]" and stored', T, async () => {
  const stored = [];
  for (const [label, password] of [['object', { a: 1 }], ['list', ['a', 'b']], ['nested list', [['correct horse battery']]], ['true', true]]) {
    const email = `shape-${rnd()}@example.test`;
    const r = await U.owner.c.post('/api/admin/users', { email, name: 'shape', role: 'viewer', password });
    if (r.status === 200) {
      const works = await new Client(srv).login(email, String(password));
      stored.push(`${label}: account created, signs in with ${JSON.stringify(String(password))}: ${works.status === 200}`);
    }
  }
  assert.deepEqual(stored, []);
});

test('[A] the most common passwords are refused', T, async () => {
  const accepted = [];
  for (const password of ['1234567890', 'password123', 'qwertyuiop', 'Password123', '0123456789', 'iloveyou123', 'tbilisicentral']) {
    const r = await U.owner.c.post('/api/admin/users', { email: `common-${rnd()}@example.test`, name: 'common', role: 'viewer', password });
    if (r.status === 200) accepted.push(password);
  }
  assert.deepEqual(accepted, [], 'accepted as a staff password');
});

test('[A] guessing the current password through "change my password" is limited like sign-in', T, async () => {
  const u = addUser(srv, 'viewer');
  const c = await signIn(u);
  const codes = [];
  for (let i = 0; i < 30; i++) codes.push((await c.post('/api/admin/me/password', { current: `guess-number-${i}`, password: `Guess-${rnd(8)}-pass` })).status);
  assert.ok(codes.includes(429), `30 wrong guesses in a row answered: ${[...new Set(codes)].join(', ')}`);
});

// ============================================================ input handling

test('[I] request size limits: JSON over 1 MB and uploads over 12 MB are refused and leave nothing behind', T, async () => {
  const c = U.editor.c;
  const before = state(srv);
  const auth = `Cookie: ${c.cookie}\r\nX-CSRF-Token: ${c.csrf}\r\n`;
  const host = `Host: 127.0.0.1:${srv.port}\r\nConnection: close\r\n`;
  const declaredJson = await rawRequest(srv.port, `POST /api/admin/c/posts HTTP/1.1\r\n${host}${auth}Content-Type: application/json\r\nContent-Length: ${config.maxJsonBytes + 1}\r\n\r\n`);
  assert.equal(declaredJson.status, 413);
  const declaredUpload = await rawRequest(srv.port, `POST /api/admin/media HTTP/1.1\r\n${host}${auth}Content-Type: image/png\r\nContent-Length: ${config.maxUploadBytes + 1}\r\n\r\n`);
  assert.equal(declaredUpload.status, 413);
  const declaredContact = await rawRequest(srv.port, `POST /api/public/contact HTTP/1.1\r\n${host}Content-Type: application/json\r\nContent-Length: ${config.maxJsonBytes + 1}\r\n\r\n`);
  assert.equal(declaredContact.status, 413);
  const declaredLogin = await rawRequest(srv.port, `POST /api/admin/login HTTP/1.1\r\n${host}Content-Type: application/json\r\nContent-Length: ${config.maxJsonBytes + 1}\r\n\r\n`);
  assert.equal(declaredLogin.status, 413);
  srv.app.attempts.clear();
  // The same without a declared length (chunked): the server must stop reading, by 413 or by closing.
  const pad = ' '.repeat(config.maxJsonBytes + 100);
  const bigJson = `{"data":{"type":"news","title":{"ka":"დიდი","en":"big"},"date":"${F.today}","body":{"ka":"${pad}","en":""}}}`;
  const chunkedJson = await c.call('POST', '/api/admin/c/posts', Buffer.from(bigJson), { raw: true, headers: { ...J, 'Transfer-Encoding': 'chunked' } });
  assert.ok(chunkedJson.status === 413 || chunkedJson.status === 0, `chunked JSON: ${chunkedJson.status}`);
  const bigPng = Buffer.concat([PNG, Buffer.alloc(config.maxUploadBytes + 100, 0x41)]);
  const chunkedUpload = await c.call('POST', '/api/admin/media', bigPng, { raw: true, headers: { 'Content-Type': 'image/png', 'Transfer-Encoding': 'chunked' } });
  assert.ok(chunkedUpload.status === 413 || chunkedUpload.status === 0, `chunked upload: ${chunkedUpload.status}`);
  const lying = await c.call('POST', '/api/admin/media', bigPng, { raw: true, headers: { 'Content-Type': 'image/png' } });
  assert.ok(lying.status === 413 || lying.status === 0, `upload over the limit: ${lying.status}`);
  assert.equal(state(srv), before);
  assert.equal((await request(srv.port, 'GET', '/healthz')).status, 200, 'still serving');
  // Controls: the same requests just under the limits are read and handled, so the refusals above are about size.
  const okJson = `{"data":{"type":"news","title":{"ka":"დიდი","en":"big"},"date":"${F.today}","body":{"ka":"${'x'.repeat(600000)}","en":""}}}`;
  const underJson = await c.call('POST', '/api/admin/c/posts', Buffer.from(okJson), { raw: true, headers: { ...J, 'Transfer-Encoding': 'chunked' } });
  assert.equal(underJson.status, 422, 'read in full, then refused by the 8000-character rule for the text');
  const underUpload = await c.call('POST', '/api/admin/media', Buffer.concat([uniquePng(), Buffer.alloc(config.maxUploadBytes - 1000, 0x41)]), { raw: true, headers: { 'Content-Type': 'image/png', 'Transfer-Encoding': 'chunked' } });
  assert.equal(underUpload.status, 200, 'an upload just under the limit is stored');
});

test('[I] prototype pollution: __proto__ and constructor in bodies, query strings and cookies change nothing global and grant nothing', T, async () => {
  const names = Object.getOwnPropertyNames(Object.prototype).sort();
  const o = U.owner.c;
  const raw = (c, method, url, text) => c.call(method, url, Buffer.from(text), { raw: true, headers: J });
  const email = `pp-${rnd()}@example.test`;
  const results = [
    await raw(o, 'POST', '/api/admin/c/posts', `{"__proto__":{"polluted":"yes"},"data":{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"type":"news","date":"${F.today}","title":{"__proto__":{"polluted":"yes"},"ka":"პროტო","en":"proto"},"seo":{"__proto__":{"noindex":true}}}}`),
    await raw(o, 'PUT', '/api/admin/strings', '{"strings":{"__proto__":{"ka":"x","en":"y"},"constructor":{"ka":"x","en":"y"},"prototype":{"ka":"x","en":"y"}}}'),
    await raw(o, 'POST', '/api/admin/users', `{"__proto__":{"role":"owner","polluted":"yes"},"email":"${email}","name":"pp","password":"Proto-${rnd(8)}-pass"}`),
    await raw(o, 'POST', '/api/admin/views', '{"collection":"tenants","name":"pp","query":{"__proto__":{"polluted":"yes"}},"__proto__":{"shared":true}}'),
    await raw(o, 'PUT', '/api/admin/me', '{"__proto__":{"role":"owner"},"constructor":{"prototype":{"role":"owner"}},"name":"owner"}'),
    await raw(U.viewer.c, 'PUT', '/api/admin/me', '{"__proto__":{"role":"owner","active":true},"name":"viewer"}'),
    await request(srv.port, 'POST', '/api/public/contact', { headers: J, body: '{"__proto__":{"polluted":"yes","website":""},"constructor":{"prototype":{"polluted":"yes"}},"name":"pp"}' }),
    await o.get('/api/admin/c/tenants?__proto__=polluted&__proto__[polluted]=yes&constructor[prototype][polluted]=yes&f.__proto__=x&f.constructor=x&sort=__proto__&locale=__proto__'),
    await o.get('/api/admin/translations?__proto__[polluted]=yes&collection=__proto__&locale=constructor&state=__proto__'),
    await request(srv.port, 'GET', '/api/public/tenants?__proto__[polluted]=yes&constructor.prototype.polluted=yes&__proto__=x&preview=1'),
    await request(srv.port, 'GET', '/api/public/site?locale=__proto__'),
    await request(srv.port, 'GET', '/api/admin/session', { headers: { Cookie: '__proto__=polluted; constructor=x; tc_session=__proto__' } }),
  ];
  assert.equal({}.polluted, undefined);
  assert.equal({}.role, undefined);
  assert.equal({}.shared, undefined);
  assert.equal({}.noindex, undefined);
  assert.deepEqual(Object.getOwnPropertyNames(Object.prototype).sort(), names);
  assert.ok(results.every((r) => r.status < 500), results.map((r) => r.status).join(' '));
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get(email).n, 0, 'a role smuggled in __proto__ is not a role');
  assert.equal((await U.viewer.c.get('/api/admin/session')).data.user.role, 'viewer');
  assert.equal((await request(srv.port, 'GET', '/api/public/tenants?__proto__[polluted]=yes&preview=1')).data.preview, undefined);
  await o.put('/api/admin/strings', { strings: {} });
});

test('[I] a collection or global named like a built-in object property (__proto__, constructor, toString) is unknown: 404, not a list and not a crash', T, async () => {
  const c = U.editor.c;
  const odd = [];
  for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    const tries = {
      list: await c.get(`/api/admin/c/${name}`),
      create: await c.post(`/api/admin/c/${name}`, { data: {} }),
      'read global': await c.get(`/api/admin/g/${name}`),
      'save global': await c.put(`/api/admin/g/${name}`, { data: {} }),
      'global versions': await c.get(`/api/admin/g/${name}/versions`),
      'saved view': await c.post('/api/admin/views', { collection: name, name: 'x', query: {} }),
    };
    for (const [what, r] of Object.entries(tries)) if (r.status !== 404) odd.push(`${what} ${name}: ${r.status}`);
  }
  assert.deepEqual(odd, []);
});

test('[I] SQL: list, filter, sort, search and audit parameters cannot inject; nothing leaks, nothing breaks', T, async () => {
  const o = U.owner.c;
  const tables = srv.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get().n;
  const usersBefore = srv.auth.userCount();
  const docsBefore = srv.db.prepare('SELECT COUNT(*) AS n FROM docs').get().n;
  const e = encodeURIComponent;
  const admin = [
    `/api/admin/c/tenants?sort=${e("title; DROP TABLE docs;--")}`,
    `/api/admin/c/tenants?sort=${e("-updatedAt) UNION SELECT pass_hash,2,3 FROM users--")}`,
    `/api/admin/c/tenants?sort=name${e("') DESC; DELETE FROM users;--")}`,
    `/api/admin/c/tenants?sort=title&locale=${e("ka; DROP TABLE users;--")}`,
    `/api/admin/c/tenants?f.status=${e("' OR '1'='1")}`,
    `/api/admin/c/tenants?f.translation=${e("en') OR 1=1--:ok")}`,
    `/api/admin/c/tenants?f.translation=${e("en:ok' OR '1'='1")}`,
    `/api/admin/c/tenants?${e("f.category') OR 1=1--")}=x`,
    `/api/admin/c/tenants?${e("f.verification.basis'), (SELECT pass_hash FROM users)--")}=x`,
    `/api/admin/c/tenants?q=${e('" OR 1=1 --')}`,
    `/api/admin/c/tenants?q=${e("') OR 1=1--")}`,
    `/api/admin/c/tenants?q=${e('NEAR(a b) title:x ^y * "')}`,
    `/api/admin/search?q=${e('zoo" OR "a"* NOT x')}`,
    `/api/admin/views?collection=${e("' OR 1=1--")}`,
    `/api/admin/c/tenants/${e("' OR '1'='1")}`,
    `/api/admin/c/tenants/${e("x' OR 1=1--")}/history`,
    `/api/admin/c/tenants/${e("x' OR 1=1--")}/versions`,
    `/api/admin/c/tenants/x/versions/${e('1 OR 1=1')}`,
    `/api/admin/translations?collection=${e("tenants' OR 1=1--")}&locale=${e("en') OR 1=1--")}&state=${e("ok' OR '1'='1")}`,
  ];
  for (const u of admin) { const r = await o.get(u); assert.ok(r.status < 500, `${u}: ${r.status}`); assert.ok(!/pass_hash|[0-9a-f]{128}/.test(r.text), u); }
  // Values that would match everything if they were spliced into the SQL must match nothing.
  const none = [
    [`/api/admin/c/tenants?f.category=${e("x' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/c/tenants?f.lifecycle=${e("open' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/c/tenants?f.verification.basis=${e("owner' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/c/tenants?f.floors=${e("x') OR 1=1--")}`, (d) => d.total],
    [`/api/admin/audit?action=${e("login' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/audit?user=${e("x' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/audit?q=${e("zz%' OR '1'='1")}`, (d) => d.total],
    [`/api/admin/audit?q=${e('%')}&action=nosuchaction`, (d) => d.total],
    [`/api/admin/views?collection=${e("tenants' OR '1'='1")}`, (d) => d.items.length],
  ];
  for (const [u, pick] of none) { const r = await o.get(u); assert.equal(r.status, 200, u); assert.equal(pick(r.data), 0, u); }
  // LIKE wildcards in the audit search are taken literally.
  assert.equal((await o.get(`/api/admin/audit?q=${e('_____:__\\_%')}`)).data.total, 0);
  const pub = [
    `/api/public/tenants?category=${e("' OR 1=1--")}&scope=${e("x' OR 1=1--")}&floor=${e("' OR 1")}&q=${e("') OR 1=1--")}`,
    `/api/public/search?q=${e("') OR 1=1--")}&locale=${e("ka' OR 1=1--")}`,
    `/api/public/search?q=${e('" OR "a"* --')}`,
    `/api/public/tenants/${e("' OR '1'='1")}`,
    `/api/public/posts/${e("x' OR 1=1--")}`,
    `/api/public/redirect?path=${e("' OR 1=1--")}`,
    `/api/public/seo?path=${e("/ka/shops/' OR '1'='1")}`,
    `/api/public/notices?placement=${e("' OR 1=1--")}`,
  ];
  for (const u of pub) { const r = await request(srv.port, 'GET', u); assert.ok(r.status < 500, `${u}: ${r.status}`); }
  assert.equal((await request(srv.port, 'GET', `/api/public/redirect?path=${e("' OR 1=1--")}`)).data.redirect, null);
  srv.app.attempts.clear();
  assert.equal((await tryLogin(srv, "' OR '1'='1' --", 'x')).status, 401);
  assert.equal((await tryLogin(srv, `${U.owner.email}' --`, 'x')).status, 401);
  srv.app.attempts.clear();
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get().n, tables);
  assert.equal(srv.auth.userCount(), usersBefore);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM docs').get().n, docsBefore);
});

test('[I] page and limit parameters are always whole and bounded: no server error, no unbounded read', T, async () => {
  const o = U.owner.c;
  const auditTotal = (await o.get('/api/admin/audit')).data.total;
  assert.ok(auditTotal > 200, `the audit trail has ${auditTotal} entries, more than the cap of 200`);
  const odd = [];
  const check = async (who, u) => {
    const r = who ? await who.get(u) : await request(srv.port, 'GET', u);
    if (r.status >= 500) odd.push(`${u}: ${r.status}`);
    else if (r.status === 200 && Array.isArray(r.data?.items) && r.data.items.length > 200) odd.push(`${u}: ${r.data.items.length} rows returned`);
  };
  for (const v of ['0.5', '1.5', '-1', '-0.5', '1e300', '1e-7', 'NaN', 'Infinity', '-Infinity', '0x10', '9007199254740993', '%00', '', '%20', '1,5', '1;2']) {
    await check(null, `/api/public/search?q=zoommer&limit=${v}`);
    await check(null, `/api/public/tenants?limit=${v}&page=${v}`);
    await check(null, `/api/public/posts?limit=${v}`);
    await check(o, `/api/admin/c/tenants?limit=${v}`);
    await check(o, `/api/admin/c/tenants?page=${v}`);
    await check(o, `/api/admin/audit?limit=${v}`);
    await check(o, `/api/admin/audit?page=${v}`);
    await check(o, `/api/admin/translations?limit=${v}`);
    await check(o, `/api/admin/translations?page=${v}`);
  }
  assert.deepEqual(odd, []);
});

test('[I] well-formed JSON of the wrong shape is answered with a 4xx, never an unhandled 500', T, async () => {
  const o = U.owner.c;
  const tenant = await draftTenant(o, `Shape ${rnd()}`);
  const post = await draftPost(o, 'Shape');
  const cases = [
    ['public contact, name is an object without toString', null, 'POST', '/api/public/contact', { name: { toString: 1 }, email: 'a@example.test', message: 'hello there', topic: 'general' }],
    ['public contact, message is an object without toString', null, 'POST', '/api/public/contact', { name: 'n', email: 'a@example.test', message: { toString: null, valueOf: null }, topic: 'general' }],
    ['public contact, name is an array nested 20000 deep', null, 'POST', '/api/public/contact', `{"name":${'['.repeat(20000)}${']'.repeat(20000)},"email":"a@example.test","message":"hello there","topic":"general"}`],
    ['login, email is an object without toString', null, 'POST', '/api/admin/login', { email: { toString: 1 }, password: 'x' }],
    ['login, password is an object without toString', null, 'POST', '/api/admin/login', { email: U.viewer.email, password: { toString: 1 } }],
    ['save, reviewed.paths is a number', o, 'PUT', `/api/admin/c/posts/${post.id}`, { data: post.data, reviewed: { locale: 'en', paths: 5 } }],
    ['save, a text field is an object without toString', o, 'PUT', `/api/admin/c/tenants/${tenant.id}`, { data: { ...tenant.data, name: { toString: 1 } } }],
    ['bulk, ids is a number', o, 'POST', '/api/admin/c/posts/bulk', { ids: 5, action: 'publish' }],
    ['bulk, ids is an object', o, 'POST', '/api/admin/c/posts/bulk', { ids: { length: 1 }, action: 'publish' }],
    ['bulk, an id is an object', o, 'POST', '/api/admin/c/posts/bulk', { ids: [{ a: 1 }], action: 'publish' }],
    ['bulk, an id is null', o, 'POST', '/api/admin/c/posts/bulk', { ids: [null], action: 'trash' }],
    ['saved view, collection is an array', o, 'POST', '/api/admin/views', { collection: ['tenants'], name: 'x' }],
    ['new account, name is an object without toString', o, 'POST', '/api/admin/users', { email: `shape-${rnd()}@example.test`, name: { toString: 1 }, role: 'viewer', password: `Shape-${rnd(8)}-pass` }],
    ['own profile, name is an object without toString', o, 'PUT', '/api/admin/me', { name: { toString: 1 } }],
    ['own password, current is an object without toString', o, 'POST', '/api/admin/me/password', { current: { toString: 1 }, password: `Shape-${rnd(8)}-pass` }],
    ['schedule, at is an object', o, 'POST', `/api/admin/c/posts/${post.id}/schedule`, { at: { a: 1 } }],
    ['site wording, strings is a string', o, 'PUT', '/api/admin/strings', { strings: 'abc' }],
    ['venue, phones holds scalars and nulls', o, 'PUT', '/api/admin/g/venue', { data: { phones: [null, 1, 'x', { number: { a: 1 } }] } }],
  ];
  const crashed = [];
  for (const [label, who, method, url, body] of cases) {
    srv.app.attempts.clear();
    srv.pub.hits.clear();
    const r = who ? await who.call(method, url, body) : await request(srv.port, method, url, { headers: J, body: typeof body === 'string' ? body : JSON.stringify(body) });
    if (r.status >= 500 || r.status === 0) crashed.push(`${label}: ${r.status}`);
    else assert.ok(!/at .+\(.+:\d+:\d+\)|\/Users\/|node:internal/.test(r.text), label);
  }
  await o.put('/api/admin/strings', { strings: {} });
  assert.deepEqual(crashed, []);
});

test('[I] deeply nested JSON does not take the process down and stores nothing', T, async () => {
  const before = srv.db.prepare("SELECT COUNT(*) AS n FROM docs WHERE collection = 'contacts'").get().n;
  const deepArray = '['.repeat(200000) + ']'.repeat(200000);
  const deepObject = '{"a":'.repeat(100000) + '1' + '}'.repeat(100000);
  for (const text of [`{"name":${deepArray}}`, `{"name":${deepObject}}`, `{"website":${deepArray},"name":"x"}`, deepArray, `{"email":${deepArray},"password":${deepObject}}`]) {
    srv.pub.hits.clear();
    srv.app.attempts.clear();
    for (const url of ['/api/public/contact', '/api/admin/login']) {
      const r = await request(srv.port, 'POST', url, { headers: J, body: text });
      // Answered at all is the point here (the trap field answers 200 by design); the 500s are listed in the wrong-shape test.
      assert.ok(r.status >= 200 && r.status < 600, `${url}: ${r.status}`);
      assert.ok(r.text.length < 200, 'a short answer');
    }
  }
  const made = await U.owner.c.call('POST', '/api/admin/c/posts', Buffer.from(`{"data":{"title":${deepObject},"body":${deepArray},"seo":${deepArray}}}`), { raw: true, headers: J });
  assert.ok(made.status < 500, `nested junk in a record: ${made.status}`);
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM docs WHERE collection = 'contacts'").get().n, before);
  assert.equal((await request(srv.port, 'GET', '/healthz')).status, 200);
  srv.app.attempts.clear();
});

test('[I] ReDoS, upload: a tiny file made of XML comments cannot stall the image check (and with it the whole server)', T, async () => {
  const body = (k) => Buffer.from('<!---->'.repeat(k) + 'x');
  const [small] = await elapsed(async () => sniffImage(body(12)));
  const [ms] = await elapsed(async () => sniffImage(body(26)));
  // The same 183 bytes through the upload route, as an editor.
  const [viaHttp, r] = await elapsed(() => U.editor.c.call('POST', '/api/admin/media', body(26), { raw: true, headers: { 'Content-Type': 'image/svg+xml' } }));
  assert.equal(r.status, 422);
  assert.ok(ms < 50 && viaHttp < 150, `183 bytes took ${ms.toFixed(0)} ms in sniffImage (84 bytes: ${small.toFixed(2)} ms) and ${viaHttp.toFixed(0)} ms through POST /api/admin/media; each added comment doubles it`);
});

test('[I] ReDoS, accounts: a role that may not create accounts cannot make the email check burn CPU (permission is checked before the body)', T, async () => {
  const email = `a@${'.'.repeat(30000)}@`;
  const [base] = await elapsed(() => U.viewer.c.post('/api/admin/users', { email: 'a@b.cc', name: 'x', role: 'viewer', password: `Redos-${rnd(8)}-pass` }));
  const [ms, r] = await elapsed(() => U.viewer.c.post('/api/admin/users', { email, name: 'x', role: 'viewer', password: `Redos-${rnd(8)}-pass` }));
  assert.deepEqual({ status: r.status, fast: ms < base + 100 ? true : `${ms.toFixed(0)} ms for a 30 KB email (a normal request: ${base.toFixed(0)} ms)` }, { status: 403, fast: true });
});

test('[I] ReDoS, public: /api/public/redirect answers a long run of slashes as fast as any other 15 KB path', T, async () => {
  const slow = [];
  const base = [];
  for (let i = 0; i < 3; i++) {
    base.push((await elapsed(() => request(srv.port, 'GET', `/api/public/redirect?path=/a${'b'.repeat(15000)}a`)))[0]);
    const [ms, r] = await elapsed(() => request(srv.port, 'GET', `/api/public/redirect?path=/a${'/'.repeat(15000)}a`));
    assert.equal(r.status, 200);
    slow.push(ms);
  }
  assert.ok(Math.min(...slow) < Math.max(Math.min(...base), 2) * 10, `15000 slashes: ${Math.min(...slow).toFixed(0)} ms, 15000 letters: ${Math.min(...base).toFixed(1)} ms, without signing in`);
});

test('[I] redirects: only owner and admin write them; a slug rename by an editor creates a local redirect only', T, async () => {
  for (const role of ['editor', 'translator', 'viewer']) {
    assert.equal((await U[role].c.post('/api/admin/c/redirects', { data: { from: `/r-${rnd()}`, to: 'https://evil.example/' } })).status, 403, role);
  }
  const t = await publicTenant(`Moveshop ${rnd()}`);
  const oldSlug = t.data.slug;
  const renamed = await U.editor.c.put(`/api/admin/c/tenants/${t.id}`, { data: { ...t.data, slug: `${oldSlug}-new` } });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
  assert.equal((await U.editor.c.post(`/api/admin/c/tenants/${t.id}/publish`)).status, 200);
  const hop = await request(srv.port, 'GET', `/ka/shops/${oldSlug}`);
  assert.equal(hop.status, 301);
  assert.equal(hop.headers.location, `/ka/shops/${oldSlug}-new`);
  for (const slug of ['//evil.example', 'https://evil.example', '../x', 'a/b', 'a b', 'a%0d%0ab', 'A']) {
    const bad = await U.editor.c.put(`/api/admin/c/tenants/${t.id}`, { data: { ...renamed.data.data, slug } });
    assert.equal(bad.status, 422, `slug ${slug}`);
  }
});

test('[I] redirects: a target with a line break is refused when saved, and never ends in a 500 or an injected header', T, async () => {
  const from = `/crlf-${rnd()}`;
  const made = await U.admin.c.post('/api/admin/c/redirects', { data: { from, to: '/x\r\nSet-Cookie: injected=1\r\nX-Injected: 1', code: '302' } });
  const hop = await request(srv.port, 'GET', from);
  assert.equal(hop.headers['set-cookie'], undefined, 'no injected cookie');
  assert.equal(hop.headers['x-injected'], undefined, 'no injected header');
  assert.deepEqual({ saved: made.status === 200, visiting: hop.status }, { saved: false, visiting: 404 });
});

test('[I] redirects: a target outside ASCII (a Georgian path) redirects instead of failing with a 500', T, async () => {
  const from = `/geo-${rnd()}`;
  const made = await U.admin.c.post('/api/admin/c/redirects', { data: { from, to: '/ka/მაღაზიები', code: '302' } });
  const hop = await request(srv.port, 'GET', from);
  assert.ok(made.status === 422 || (hop.status === 302 && /^\/ka\//.test(hop.headers.location || '')), `saved with ${made.status}; visiting ${from} answers ${hop.status}`);
});

test('[I] redirects: a target is a path on this site or a full http(s) address; "//host" and "/\\host" are not taken for local paths', T, async () => {
  const leaving = [];
  for (const to of ['//evil.example/x', '/\\evil.example/x', '/\t/evil.example', 'javascript:alert(1)', 'data:text/html,x', ' https://evil.example']) {
    const from = `/open-${rnd()}`;
    const made = await U.admin.c.post('/api/admin/c/redirects', { data: { from, to, code: '302' } });
    if (made.status !== 200) continue;
    const hop = await request(srv.port, 'GET', from);
    if (hop.status >= 300 && hop.status < 400) leaving.push(`${JSON.stringify(to)} -> Location: ${hop.headers.location}`);
  }
  assert.deepEqual(leaving, []);
});

test('[I] link fields accept only http(s) (or a site path where allowed): no javascript:, data:, vbscript: or scheme-relative links', T, async () => {
  const o = U.owner.c;
  const tenant = await draftTenant(o, `Links ${rnd()}`);
  const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', '//evil.example/x', 'ftp://evil.example', 'file:///etc/passwd', 'http://a b', 'https://'];
  for (const url of bad) {
    for (const field of ['website', 'instagram', 'facebook']) {
      const r = await o.put(`/api/admin/c/tenants/${tenant.id}`, { data: { ...tenant.data, [field]: url } });
      assert.equal(r.status, 422, `${field} = ${JSON.stringify(url)}`);
    }
  }
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'mailto:a@b.cc', 'javascript://%0aalert(1)']) {
    const n = await o.post('/api/admin/c/notices', { data: { text: { ka: 'ტექსტი', en: 'text' }, kind: 'info', placements: ['station'], link: url } });
    assert.equal(n.status, 422, `notice link ${url}`);
    const nav = await o.put('/api/admin/g/navigation', { data: { header: [{ label: { ka: 'ბმული', en: 'link' }, href: url, children: [] }], footer: [] } });
    assert.equal(nav.status, 422, `menu link ${url}`);
  }
  const v = (await o.get('/api/admin/g/venue')).data.data;
  assert.equal((await o.put('/api/admin/g/venue', { data: { ...v, mapsUrl: 'javascript:alert(1)' } })).status, 422);
});

test('[I] path traversal: nothing outside the upload folder, the admin folder or the five shared modules can be fetched', T, async () => {
  fs.mkdirSync(path.join(srv.dataDir, 'uploads'), { recursive: true });
  fs.writeFileSync(path.join(srv.dataDir, 'secret.txt'), 'TOP-SECRET-SENTINEL');
  fs.writeFileSync(path.join(srv.dataDir, 'secret.png'), 'TOP-SECRET-SENTINEL');
  const paths = [
    '/media/..%2Fsecret.txt', '/media/%2e%2e%2fsecret.txt', '/media/..%5Csecret.txt', '/media/%2e%2e/secret.txt', '/media/../secret.txt', '/media/..', '/media/.',
    '/media/%2e%2e', '/media/secret.txt', '/media/secret.png', '/media/..%252fsecret.txt', '/media/x%00.png', '/media//..//secret.txt', '/media/....//secret.txt',
    '/media/..;/secret.txt', '/media/..%c0%afsecret.txt', '/media/%2e%2e%5csecret.png', '/media/..%2F..%2F..%2F..%2F..%2F..%2F..%2Fetc%2Fhosts', '/media/%2Fetc%2Fhosts',
    '/admin/..%2Fpackage.json', '/admin/%2e%2e%2fpackage.json', '/admin/../package.json', '/admin/js/../../package.json', '/admin/js/..%2F..%2Fsrc%2Fconfig.js',
    '/admin/..%2Fsrc%2Fserver%2Fauth.js', '/admin/%2Fetc%2Fhosts.txt', '/admin/..%2F..%2F..%2F..%2F..%2F..%2F..%2F..%2Fetc%2Fhosts.txt', '/admin/index.html%00.js',
    '/admin/..%5C..%5Cpackage.json', '/admin/%2e%2e/%2e%2e/package.json', '/admin/.%2e/package.json', '/admin/js/main.js/../../../package.json', '/admin/..%252fpackage.json',
    '/admin/....//package.json', '/admin/..;/package.json', '/admin/css/..%2F..%2F.gitignore', '/admin/%2e%2e%2f.gitignore', '/admin/..%2Ftest%2Fapi.test.js',
    '/shared/..%2Frules.js', '/shared/rules.js', '/shared/..%2F..%2Fconfig.js', '/shared/%2e%2e%2f%2e%2e%2fconfig.js', '/shared/hours.js%00', '/shared/access.js',
    '/src/config.js', '/package.json', '/.gitignore', '/data/tc.sqlite', '/test/api.test.js',
  ];
  const leaked = [];
  const leaks = (text) => /TOP-SECRET-SENTINEL|"name": "tbilisi-central"|TC_DATA_DIR|scryptSync|localhost \(|^data\/$/m.test(text) || /127\.0\.0\.1\s+localhost/.test(text) || /canManageUser/.test(text);
  for (const p of paths) {
    const r = await rawRequest(srv.port, `GET ${p} HTTP/1.1\r\nHost: 127.0.0.1:${srv.port}\r\nConnection: close\r\n\r\n`);
    assert.ok(r.status > 0 && r.status < 500, `${p}: ${r.status}`);
    if (leaks(r.body)) leaked.push(p);
  }
  // A literal NUL and a literal backslash on the wire.
  for (const p of ['/media/x\0.png', '/admin/js/main.js\0.png', '/admin/..\\package.json', '/media/..\\secret.txt']) {
    const r = await rawRequest(srv.port, `GET ${p} HTTP/1.1\r\nHost: 127.0.0.1:${srv.port}\r\nConnection: close\r\n\r\n`);
    assert.ok([400, 404].includes(r.status), `${JSON.stringify(p)}: ${r.status}`);
    if (leaks(r.body)) leaked.push(p);
  }
  assert.deepEqual(leaked, []);
  // Positive controls, so the checks above are known to be able to see a leak.
  assert.ok(leaks(fs.readFileSync(path.join(srv.dataDir, 'secret.txt'), 'utf8')));
  assert.ok(leaks(fs.readFileSync(path.join(BACKEND, 'package.json'), 'utf8')));
  assert.ok(leaks(fs.readFileSync(path.join(BACKEND, 'src/config.js'), 'utf8')));
  assert.ok(leaks(fs.readFileSync(path.join(BACKEND, 'src/core/access.js'), 'utf8')));
  assert.equal((await request(srv.port, 'GET', '/shared/hours.js')).status, 200);
  assert.equal((await request(srv.port, 'GET', '/admin/src/main.js')).status, 200);
});

const upload = (c, body, query = '', type = 'image/svg+xml') => c.call('POST', `/api/admin/media${query}`, Buffer.isBuffer(body) ? body : Buffer.from(body), { raw: true, headers: { 'Content-Type': type } });
const ESC = Buffer.from([0x1b, 0x28, 0x42]); // ISO-2022-JP "switch to ASCII": decodes to nothing

test('[I] SVG upload: the plain forms of script, handlers, embedded documents and outside links are refused', T, async () => {
  const bad = {
    script: `<svg ${NS}><script>alert(1)</script></svg>`,
    'script, upper case': `<svg ${NS}><SCRIPT>alert(1)</SCRIPT></svg>`,
    onload: `<svg ${NS} onload="alert(1)"></svg>`,
    'handler split over lines': `<svg ${NS}\nonload\n=\n"alert(1)"></svg>`,
    'handler on a child': `<svg ${NS}><rect width="1" height="1" onmouseover='alert(1)'/></svg>`,
    foreignObject: `<svg ${NS}><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><b>x</b></body></foreignObject></svg>`,
    iframe: `<svg ${NS}><iframe src="#"/></svg>`,
    'javascript: link': `<svg ${NS}><a href="javascript:alert(1)"><text y="9">x</text></a></svg>`,
    'javascript: xlink': `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="  javascript:alert(1)"><text y="9">x</text></a></svg>`,
    'entity-encoded javascript: link': `<svg ${NS}><a href="&#106;avascript:alert(1)"><text y="9">x</text></a></svg>`,
    'outside image': `<svg ${NS}><image href="https://evil.example/a.png"/></svg>`,
    'scheme-relative image': `<svg ${NS}><image href='//evil.example/a.png'/></svg>`,
    'outside use': `<svg ${NS}><use href="https://evil.example/a.svg#x"/></svg>`,
    'data: HTML link': `<svg ${NS}><a href="data:text/html,x"><text y="9">x</text></a></svg>`,
    entity: `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "y">]><svg ${NS}><text>&x;</text></svg>`,
    'embed and object': `<svg ${NS}><embed src="#"/><object data="#"/></svg>`,
  };
  const accepted = [];
  for (const [label, body] of Object.entries(bad)) {
    const r = await upload(U.editor.c, body);
    if (r.status !== 422) accepted.push(`${label}: ${r.status}`);
  }
  assert.deepEqual(accepted, []);
  const utf16 = await upload(U.editor.c, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`<svg ${NS}><script>alert(1)</script></svg>`, 'utf16le')]));
  assert.equal(utf16.status, 422, 'UTF-16 is not read as SVG at all');
  const good = await upload(U.editor.c, `<svg ${NS} viewBox="0 0 40 20"><rect width="40" height="20" fill="#123"/><!-- ${rnd()} --></svg>`);
  assert.equal(good.status, 200, JSON.stringify(good.data));
  assert.equal(good.data.data.mime, 'image/svg+xml');
});

test('[I] SVG upload: script cannot be smuggled past the check (namespace prefix, charset switch, XSLT, animated links, data: SVG in <use>)', T, async () => {
  const vectors = {
    'script under a namespace prefix (<s:script>)': `<svg ${NS} xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>`,
    'XHTML script under a prefix (<h:script>)': `<svg ${NS} xmlns:h="http://www.w3.org/1999/xhtml"><h:script>alert(1)</h:script></svg>`,
    'foreignObject under a prefix': `<svg ${NS} xmlns:f="http://www.w3.org/2000/svg"><f:foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><b>x</b></body></f:foreignObject></svg>`,
    'XHTML iframe under a prefix with srcdoc': `<svg ${NS} xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"/></svg>`,
    '<script> split by an ISO-2022-JP escape': Buffer.concat([Buffer.from(`<?xml version="1.0" encoding="ISO-2022-JP"?><svg ${NS}><scr`), ESC, Buffer.from('ipt>alert(1)</scr'), ESC, Buffer.from('ipt></svg>')]),
    'onload split by an ISO-2022-JP escape': Buffer.concat([Buffer.from(`<?xml version="1.0" encoding="ISO-2022-JP"?><svg ${NS} o`), ESC, Buffer.from('nload="alert(1)"></svg>')]),
    'XSLT stylesheet that builds a script element': `<?xml-stylesheet type="text/xsl" href="#x"?><svg ${NS}><xsl:stylesheet xml:id="x" version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:template match="/"><xsl:element name="script" namespace="http://www.w3.org/1999/xhtml">alert(1)</xsl:element></xsl:template></xsl:stylesheet></svg>`,
    'link animated to an entity-encoded javascript: address (<set>)': `<svg ${NS}><a href="#"><set attributeName="href" to="&#106;avascript:alert(1)"/><text y="10">x</text></a></svg>`,
    'link animated to an entity-encoded javascript: address (<animate>)': `<svg ${NS}><a href="#"><animate attributeName="href" values="&#x6A;avascript:alert(1)"/><text y="10">x</text></a></svg>`,
    'data: SVG with script pulled in by <use>': `<svg ${NS}><use href="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIGlkPSJ4Ij48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+#x"/></svg>`,
  };
  const accepted = [];
  for (const [label, body] of Object.entries(vectors)) {
    const r = await upload(U.editor.c, body);
    if (r.status === 200) accepted.push(label);
  }
  assert.deepEqual(accepted, [], 'stored as a safe image');
});

test('[I] SVG upload: "nothing loaded from elsewhere" also holds for CSS (@import, url(...))', T, async () => {
  const vectors = {
    '<style> @import': `<svg ${NS}><style>@import url("https://evil.example/x.css");</style><rect width="1" height="1"/></svg>`,
    '<style> background url': `<svg ${NS}><style>rect{fill:url(https://evil.example/p.svg#a)}</style><rect width="1" height="1"/></svg>`,
    'style attribute url': `<svg ${NS}><rect width="1" height="1" style="fill:url(https://evil.example/p.svg#a)"/></svg>`,
    'fill attribute url': `<svg ${NS}><rect width="1" height="1" fill="url(//evil.example/p.svg#a)"/></svg>`,
  };
  const accepted = [];
  for (const [label, body] of Object.entries(vectors)) {
    const r = await upload(U.editor.c, body);
    if (r.status === 200) accepted.push(label);
  }
  assert.deepEqual(accepted, []);
});

test('[I] a stored SVG is always served inert: image type, nosniff, and a sandboxing Content-Security-Policy, also on 304', T, async () => {
  const up = await upload(U.editor.c, `<svg ${NS} viewBox="0 0 4 2"><rect width="4" height="2"/><!-- ${rnd()} --></svg>`);
  assert.equal(up.status, 200);
  assert.match(up.data.data.filename, /^[0-9a-f]{20}\.svg$/);
  for (const url of [up.data.data.url, up.data.data.url.toUpperCase().replace('/MEDIA/', '/media/'), `${up.data.data.url}?x=.png`, `${up.data.data.url}/`]) {
    const r = await request(srv.port, 'GET', url);
    if (r.status !== 200) continue; // an address that does not resolve serves nothing
    assert.equal(r.headers['content-type'], 'image/svg+xml', url);
    assert.equal(r.headers['x-content-type-options'], 'nosniff', url);
    const csp = r.headers['content-security-policy'] || '';
    assert.match(csp, /(^|;)\s*sandbox\s*(;|$)/, url);
    assert.match(csp, /default-src 'none'/, url);
    assert.ok(!/script-src|allow-scripts|unsafe-eval/.test(csp), url);
    const again = await request(srv.port, 'GET', url, { headers: { 'If-None-Match': r.headers.etag } });
    assert.equal(again.status, 304);
    assert.match(again.headers['content-security-policy'] || '', /sandbox/, 'the 304 carries the policy too');
  }
  assert.equal((await request(srv.port, 'GET', up.data.data.url)).status, 200);
});

test('[I] uploads: the type comes from the bytes; the declared type and the file name decide nothing; anything else is refused', T, async () => {
  const c = U.editor.c;
  const refused = {
    html: '<!doctype html><html><script>alert(1)</script></html>',
    javascript: 'alert(1)//',
    pdf: '%PDF-1.4\n1 0 obj',
    zip: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    exe: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]),
    'html with an svg later': '<html><body><svg xmlns="http://www.w3.org/2000/svg"></svg></body></html>',
    'text then svg': `hello <svg ${NS}></svg>`,
    empty: Buffer.alloc(0),
  };
  for (const [label, body] of Object.entries(refused)) {
    const r = await upload(c, body, `?filename=${encodeURIComponent(label)}.png`, 'image/png');
    assert.equal(r.status, 422, label);
  }
  const png = uniquePng();
  const named = await upload(c, png, `?filename=${encodeURIComponent('../../../evil.html')}`, 'text/html');
  assert.equal(named.status, 200, JSON.stringify(named.data));
  assert.match(named.data.data.filename, /^[0-9a-f]{20}\.png$/);
  assert.equal(named.data.data.url, `/media/${named.data.data.filename}`);
  const served = await request(srv.port, 'GET', named.data.data.url);
  assert.equal(served.headers['content-type'], 'image/png');
  assert.equal(served.headers['x-content-type-options'], 'nosniff');
  assert.equal(served.headers['content-disposition'], undefined);
  // A file that is both a GIF and a script is stored and served as a GIF only.
  const polyglot = Buffer.concat([Buffer.from('GIF89a/*'), Buffer.from([1, 0, 1, 0]), Buffer.from(`*/=1;alert(1)//${rnd()}`)]);
  const gif = await upload(c, polyglot, '?filename=x.js', 'text/javascript');
  assert.equal(gif.status, 200);
  assert.match(gif.data.data.filename, /\.gif$/);
  const gifServed = await request(srv.port, 'GET', gif.data.data.url);
  assert.equal(gifServed.headers['content-type'], 'image/gif');
  assert.equal(gifServed.headers['x-content-type-options'], 'nosniff');
  const names = fs.readdirSync(path.join(srv.dataDir, 'uploads'));
  assert.ok(names.every((n) => /^[0-9a-f]{20}\.(png|jpg|gif|webp|svg)$/.test(n)), names.filter((n) => !/^[0-9a-f]{20}\./.test(n)).join(', '));
  assert.deepEqual(fs.readdirSync(srv.dataDir).filter((n) => !['uploads', 'secret.txt', 'secret.png'].includes(n)), [], 'nothing was written outside the upload folder');
});

test('[I] deleting a binned media record for good does not remove a file that another record still uses', T, async () => {
  const o = U.owner.c;
  const png = uniquePng();
  const a = await upload(o, png, '', 'image/png');
  assert.equal(a.status, 200);
  assert.equal((await o.post(`/api/admin/c/media/${a.data.id}/trash`)).status, 200);
  const b = await upload(o, png, '', 'image/png'); // the same picture, uploaded again
  assert.equal(b.status, 200);
  assert.notEqual(b.data.id, a.data.id);
  assert.equal((await request(srv.port, 'GET', b.data.data.url)).status, 200);
  assert.equal((await o.post(`/api/admin/c/media/${a.data.id}/destroy`)).status, 200);
  assert.equal((await request(srv.port, 'GET', b.data.data.url)).status, 200, `record ${b.data.id} still points at ${b.data.data.url}`);
});

// ============================================================== public side

test('[P] ?preview=1 shows drafts only to a signed-in member of staff, and that answer is never cacheable', T, async () => {
  const marker = `Previewonly${rnd()}`;
  await draftTenant(U.owner.c, marker);
  const publicTotal = (await request(srv.port, 'GET', '/api/public/tenants')).data.total;
  const gone = await signIn(addUser(srv, 'viewer'));
  const goneCookie = gone.cookie;
  await gone.post('/api/admin/logout');
  const off = addUser(srv, 'editor');
  const offClient = await signIn(off);
  srv.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(off.id);
  const cookies = { none: undefined, garbage: 'tc_session=zzzz', 'signed out': goneCookie, 'deactivated account': offClient.cookie, 'hash of a real token': `tc_session=${sha(U.owner.c.token)}`, 'csrf token as cookie': `tc_session=${U.owner.c.csrf}` };
  for (const [label, cookie] of Object.entries(cookies)) {
    for (const u of ['/api/public/tenants?preview=1', '/api/public/tenants?preview=1&preview=1', '/api/public/tenants?preview=true', '/api/public/tenants?preview[]=1', '/api/public/site?preview=1', '/api/public/categories?preview=1',
      `/api/public/tenants/${marker.toLowerCase()}?preview=1`, `/api/public/search?preview=1&q=${marker}`, `/api/public/tenants?preview=1&q=${marker}`]) {
      const r = await request(srv.port, 'GET', u, { headers: cookie ? { Cookie: cookie, 'X-CSRF-Token': U.owner.c.csrf } : {} });
      assert.ok(!JSON.stringify(r.data.items ?? r.data).includes(marker) || u.includes('/search?'), `${label}: ${u}`);
      assert.equal(r.data.preview, undefined, `${label}: ${u}`);
      assert.equal(r.data.previewMode, undefined, `${label}: ${u}`);
      if (r.data.items) assert.ok(!r.data.items.some((i) => JSON.stringify(i).includes(marker)), `${label}: ${u}`);
      if (u.startsWith('/api/public/tenants?preview=1') && !u.includes('&q=')) assert.equal(r.data.total, publicTotal, `${label}: ${u}`);
    }
  }
  const staff = await U.viewer.c.get('/api/public/tenants?preview=1');
  assert.equal(staff.data.preview, true);
  assert.ok(staff.data.total > publicTotal);
  assert.equal(staff.headers['cache-control'], 'no-store');
  assert.equal(staff.headers.etag, undefined);
  const plain = await U.viewer.c.get('/api/public/tenants');
  assert.equal(plain.data.total, publicTotal, 'without the flag staff get the public answer');
  // A cached public answer is never the preview: the entity tag does not validate one against the other.
  const tag = plain.headers.etag;
  const conditional = await U.viewer.c.get('/api/public/tenants?preview=1', { headers: { 'If-None-Match': tag } });
  assert.equal(conditional.status, 200);
  assert.equal(conditional.headers['cache-control'], 'no-store');
});

async function crawl(extra = []) {
  const urls = ['/api/public', '/sitemap.xml', '/robots.txt', '/healthz', ...extra];
  for (const l of ['ka', 'en']) {
    for (const p of ['/site', '/tenants', '/tenants?limit=500', '/tenants?featured=1', '/categories', '/floors', '/notices', '/notices?placement=station', '/posts', '/posts?current=1', '/galleries', '/search-index']) {
      urls.push(`/api/public${p}${p.includes('?') ? '&' : '?'}locale=${l}`);
      urls.push(`/api/public${p}${p.includes('?') ? '&' : '?'}locale=${l}&preview=1`);
    }
    for (const p of ['', '/shops', '/hours', '/contact', '/news', '/gallery', '/getting-here']) urls.push(`/api/public/seo?path=/${l}${p}`);
  }
  const out = [];
  for (const u of urls) out.push([u, await request(srv.port, 'GET', u)]);
  return out;
}

test('[P] the public API and sitemap carry nothing unpublished, unverified, binned, withdrawn or internal', T, async () => {
  const o = U.owner.c;
  const tag = rnd(3);
  const media = (await upload(o, uniquePng(), '', 'image/png')).data;
  const m = await o.put(`/api/admin/c/media/${media.id}`, { data: { ...media.data, alt: { ka: 'ფოტო', en: 'Photo' }, license: 'SECRET-LICENCE', sourceUrl: 'https://secret-source.example/SECRET-SRC', credit: 'Public Credit' } });
  assert.equal(m.status, 200, JSON.stringify(m.data));
  const live = await publicTenant(`Pubshop${tag}`, {
    description: { ka: 'საჯარო აღწერა', en: 'Public description' }, logo: media.id,
    phone: '599000111', email: 'hidden-mail@secret.example', contactBasis: 'legacy-site', contactNote: 'SECRET-CONTACTNOTE',
    floorsNote: 'SECRET-FLOORSNOTE', hoursNote: 'SECRET-HOURSNOTE',
    verification: { ...VERIFIED(), sourceNote: 'SECRET-SOURCENOTE', researchNotes: 'SECRET-RESEARCH', reviewOn: '2031-01-01' },
  });
  const dirty = await o.put(`/api/admin/c/tenants/${live.id}`, { data: { ...live.data, description: { ka: 'DRAFTEDIT-MARKER ქართული', en: 'DRAFTEDIT-MARKER english' }, website: 'https://draftedit-marker.example' } });
  assert.equal(dirty.data.dirty, true);
  await draftTenant(o, `Draftshop${tag}`, { verification: VERIFIED() });
  const unverified = await draftTenant(o, `Unverifshop${tag}`);
  assert.equal((await o.post(`/api/admin/c/tenants/${unverified.id}/publish`)).status, 422);
  const unpub = await publicTenant(`Unpubshop${tag}`);
  assert.equal((await o.post(`/api/admin/c/tenants/${unpub.id}/unpublish`)).status, 200);
  const binned = await publicTenant(`Trashshop${tag}`);
  assert.equal((await o.post(`/api/admin/c/tenants/${binned.id}/trash`)).status, 200);
  // Published on a basis that is then withdrawn in the settings.
  const s0 = (await o.get('/api/admin/g/settings')).data;
  assert.equal((await o.put('/api/admin/g/settings', { data: { ...s0.data, publishableBases: [...s0.data.publishableBases, 'tenant-site'], contactTopics: s0.data.contactTopics.map((t, i) => (i ? t : { ...t, recipient: 'secret-recipient@secret.example' })) } })).status, 200);
  const basis = await publicTenant(`Basisshop${tag}`, { verification: { ...VERIFIED(), basis: 'tenant-site' } });
  assert.equal((await request(srv.port, 'GET', `/api/public/tenants/${basis.data.slug}`)).status, 200);
  const s1 = (await o.get('/api/admin/g/settings')).data;
  assert.equal((await o.put('/api/admin/g/settings', { data: { ...s1.data, publishableBases: s0.data.publishableBases } })).status, 200);
  // A tenant marked closed and then taken off the site.
  const closed = await publicTenant(`Closedshop${tag}`);
  await o.put(`/api/admin/c/tenants/${closed.id}`, { data: { ...closed.data, lifecycle: 'closed' } });
  assert.equal((await o.post(`/api/admin/c/tenants/${closed.id}/publish`)).status, 422, 'a closed tenant cannot be published');
  assert.equal((await o.post(`/api/admin/c/tenants/${closed.id}/unpublish`)).status, 200);

  const draftPostDoc = await draftPost(o, `Draftpost${tag}`);
  const unpubPost = await draftPost(o, `Unpubpost${tag}`);
  await o.post(`/api/admin/c/posts/${unpubPost.id}/publish`);
  await o.post(`/api/admin/c/posts/${unpubPost.id}/unpublish`);
  const livePost = await draftPost(o, `Livepost${tag}`);
  await o.post(`/api/admin/c/posts/${livePost.id}/publish`);
  await o.put(`/api/admin/c/posts/${livePost.id}`, { data: { ...livePost.data, body: { ka: 'DRAFTEDIT-MARKER', en: 'DRAFTEDIT-MARKER' }, relatedTenant: unverified.id } });
  const draftPage = (await o.post('/api/admin/c/pages', { data: { title: { ka: `Draftpage${tag} ქართ`, en: `Draftpage${tag}` }, blocks: [{ blockType: 'text', heading: { ka: 'ს', en: 'h' }, body: { ka: 'DRAFTPAGE-BODY', en: 'DRAFTPAGE-BODY' } }] } })).data;
  const livePage = (await o.post('/api/admin/c/pages', { data: { title: { ka: `Livepage${tag} ქართ`, en: `Livepage${tag}` }, blocks: [{ blockType: 'text', heading: { ka: 'ს', en: 'h' }, body: { ka: 'საჯარო ტექსტი', en: 'LIVEPAGE-BODY' } }] } })).data;
  assert.equal((await o.post(`/api/admin/c/pages/${livePage.id}/publish`)).status, 200);
  const gal = (await o.post('/api/admin/c/galleries', { data: { title: { ka: `ალბომი ${tag}`, en: `Livealbum${tag}` }, kind: 'building', items: [{ media: media.id, caption: { ka: '', en: '' } }], legacyTitleEn: 'SECRET-LEGACYTITLE', internalNote: 'SECRET-GALLERYNOTE' } })).data;
  assert.equal((await o.post(`/api/admin/c/galleries/${gal.id}/publish`)).status, 200);
  const draftGal = (await o.post('/api/admin/c/galleries', { data: { title: { ka: `Draftgallery${tag} ქართ`, en: `Draftgallery${tag}` }, kind: 'building', items: [{ media: media.id, caption: { ka: '', en: '' } }] } })).data;
  const notice = (await o.post('/api/admin/c/notices', { data: { text: { ka: 'საჯარო განცხადება', en: `Livenotice${tag}` }, kind: 'info', placements: ['station'], sourceNote: 'SECRET-NOTICENOTE', reviewOn: '2031-01-01' } })).data;
  assert.equal((await o.post(`/api/admin/c/notices/${notice.id}/publish`)).status, 200);
  const draftNotice = (await o.post('/api/admin/c/notices', { data: { text: { ka: 'დრაფტი', en: `Draftnotice${tag}` }, kind: 'info', placements: ['station'] } })).data;
  const v = (await o.get('/api/admin/g/venue')).data;
  const vs = await o.put('/api/admin/g/venue', { data: { ...v.data, legalRecord: 'SECRET-LEGAL', railway: { ...v.data.railway, sourceNote: 'SECRET-RAILNOTE' }, verification: { ...v.data.verification, sourceNote: 'SECRET-VENUESRC' } } });
  assert.equal(vs.status, 200, JSON.stringify(vs.data));
  srv.pub.hits.clear();
  await request(srv.port, 'POST', '/api/public/contact', { headers: J, body: JSON.stringify({ name: 'SECRET-VISITOR', email: 'visitor@secret.example', message: 'SECRET-VISITOR-MSG text', topic: 'general' }) });

  const slugs = { live: live.data.slug, basis: basis.data.slug, unpub: unpub.data.slug, binned: binned.data.slug, closed: closed.data.slug, unverified: unverified.data.slug };
  const extra = [];
  for (const l of ['ka', 'en']) {
    for (const s of Object.values(slugs)) { extra.push(`/api/public/tenants/${s}?locale=${l}`, `/api/public/tenants/${s}?locale=${l}&preview=1`, `/api/public/seo?path=/${l}/shops/${s}`); }
    for (const p of [draftPostDoc, unpubPost, livePost]) extra.push(`/api/public/posts/${p.data.slug}?locale=${l}`, `/api/public/seo?path=/${l}/news/${p.data.slug}`);
    for (const p of [draftPage, livePage]) extra.push(`/api/public/pages/${p.data.slug}?locale=${l}`, `/api/public/seo?path=/${l}/${p.data.slug}`);
    for (const g of [gal, draftGal]) extra.push(`/api/public/galleries/${g.data.slug}?locale=${l}`, `/api/public/seo?path=/${l}/gallery/${g.data.slug}`);
  }
  const pages = await crawl(extra);
  const forbidden = ['SECRET-', 'secret-recipient', 'secret.example', '599000111', 'DRAFTEDIT-MARKER', 'draftedit-marker', 'DRAFTPAGE-BODY', `Draftshop${tag}`, `Unverifshop${tag}`, `Unpubshop${tag}`,
    `Trashshop${tag}`, `Basisshop${tag}`, `Closedshop${tag}`, `Draftpost${tag}`, `Unpubpost${tag}`, `Draftpage${tag}`, `Draftgallery${tag}`, `Draftnotice${tag}`, '@example.test', 'pass_hash', 'researchNotes',
    'sourceNote', 'legalRecord', 'contactNote', 'floorsNote', 'hoursNote', 'internalNote', 'legacyTitleEn', 'contactBasis', 'hoursBasis', 'floorsBasis', 'recipient',
    ...Object.entries(slugs).filter(([k]) => k !== 'live').map(([, s]) => s), draftPostDoc.data.slug, unpubPost.data.slug, draftPage.data.slug, draftGal.data.slug];
  const found = [];
  for (const [u, r] of pages) {
    assert.ok(r.status < 500, `${u}: ${r.status}`);
    // The requested slug is not echoed by any of these routes, so the whole body can be scanned.
    for (const word of forbidden) if (r.text.toLowerCase().includes(word.toLowerCase())) found.push(`${word} in ${u}`);
    assert.equal(r.headers['set-cookie'], undefined, u);
  }
  assert.deepEqual(found, []);
  // Searching for what is not public finds nothing (the query itself is echoed, so only the results are read).
  for (const l of ['ka', 'en']) {
    for (const q of [`Draftshop${tag}`, `Unverifshop${tag}`, `Unpubshop${tag}`, `Trashshop${tag}`, `Basisshop${tag}`, `Closedshop${tag}`, `Draftpost${tag}`, `Unpubpost${tag}`, `Draftpage${tag}`, `Draftgallery${tag}`,
      'CONTACTNOTE', 'SOURCENOTE', 'RESEARCH', 'GALLERYNOTE', 'VISITOR', 'DRAFTEDIT']) {
      for (const u of [`/api/public/search?locale=${l}&q=${q}`, `/api/public/search?locale=${l}&q=${q}&preview=1`, `/api/public/tenants?locale=${l}&q=${q}`]) {
        const r = await request(srv.port, 'GET', u);
        assert.equal(r.status, 200, u);
        assert.equal(r.data.total, 0, u);
      }
    }
  }
  // Positive controls: what should be public is there, so the scan above was looking at real content.
  const all = pages.map(([, r]) => r.text).join('\n');
  for (const word of [`Pubshop${tag}`, 'Public description', `Livepost${tag}`, 'LIVEPAGE-BODY', `Livealbum${tag}`, `Livenotice${tag}`, 'Public Credit', `/ka/shops/${slugs.live}`]) assert.ok(all.includes(word), `${word} should be public`);
  const detail = (await request(srv.port, 'GET', `/api/public/tenants/${slugs.live}?locale=en`)).data;
  assert.equal(detail.description, 'Public description', 'the published copy, not the working copy');
  assert.equal(detail.contacts.phone, undefined, 'a phone on an insufficient basis stays in');
  assert.equal(detail.contacts.email, undefined);
  assert.equal((await request(srv.port, 'GET', `/api/public/posts/${livePost.data.slug}?locale=en`)).data.relatedTenant, null);
});

// The audit found other spellings and search keywords marked adminOnly ("never leaves through the
// public API") and yet sent to every browser as search keys. They are search words on purpose (a
// visitor typing "ზუმერი" must find Zoommer), so the decision of 2026-12-21 was to stop calling them
// adminOnly: they are now `searchOnly`. This test holds both halves of that rule.
test('[P] search words (searchOnly) reach the visitor search as keys only; fields marked adminOnly never do', T, async () => {
  const { collections } = await import('../src/schema/schema.js');
  const tag = rnd(3);
  const t = await publicTenant(`Indexshop${tag}`, { aliases: [`aliasonly${tag}`], keywords: { ka: '', en: `keywordonly${tag}` }, verification: { ...VERIFIED(), researchNotes: `Researchword${tag}` } });
  for (const l of ['ka', 'en']) {
    const idx = (await request(srv.port, 'GET', `/api/public/search-index?locale=${l}`));
    const item = idx.data.items.find((i) => i.slug === t.data.slug);
    assert.ok(item, 'the tenant is in the index');
    assert.ok(item.keys.includes(`aliasonly${tag}`), 'another spelling is a search key');
    assert.ok(!idx.text.toLowerCase().includes(`researchword${tag}`), 'internal notes are in the search index');
    // Shown nowhere else: not in the record the site receives.
    const shown = (await request(srv.port, 'GET', `/api/public/tenants/${t.data.slug}?locale=${l}`)).text;
    assert.ok(!shown.includes(`aliasonly${tag}`) && !shown.includes(`keywordonly${tag}`), 'search words are shown on the record');
  }
  // No collection lets visitors search a field that is marked adminOnly without the code skipping it.
  for (const def of Object.values(collections)) {
    if (!def.public) continue;
    for (const p of def.search || []) {
      const f = def.fields.find((x) => x.name === p.split('.')[0]);
      if (f?.adminOnly) assert.equal((await request(srv.port, 'GET', `/api/public/search?locale=en&q=Researchword${tag}`)).data.total, 0);
    }
  }
});

test('[P] internal-only text cannot be probed word by word through public search (gallery "old English title")', T, async () => {
  const o = U.owner.c;
  const tag = rnd(3);
  const media = (await upload(o, uniquePng(), '', 'image/png')).data;
  const gal = (await o.post('/api/admin/c/galleries', { data: { title: { ka: `ალბომი ${tag}`, en: `Oraclealbum${tag}` }, kind: 'building', items: [{ media: media.id, caption: { ka: '', en: '' } }], legacyTitleEn: `Legacyword${tag} oldtitle`, internalNote: `Noteword${tag}` } })).data;
  assert.equal((await o.post(`/api/admin/c/galleries/${gal.id}/publish`)).status, 200);
  const hits = {};
  for (const q of [`Legacyword${tag}`, `Noteword${tag}`]) hits[q] = (await request(srv.port, 'GET', `/api/public/search?locale=en&q=${q}`)).data.total;
  assert.equal((await request(srv.port, 'GET', `/api/public/search?locale=en&q=Oraclealbum${tag}`)).data.total, 1, 'the public title is found');
  assert.deepEqual(hits, { [`Legacyword${tag}`]: 0, [`Noteword${tag}`]: 0 });
});

test('[P] CORS: the admin API is never readable cross-origin; the public API names only configured origins, never "*", never with credentials', T, async () => {
  const origins = ['http://localhost:3310', 'http://127.0.0.1:3310', 'null', 'https://evil.example', `http://127.0.0.1:${srv.port}`];
  const post = await draftPost(U.owner.c);
  const vid = (await U.owner.c.get(`/api/admin/c/posts/${post.id}/versions`)).data.items[0].id;
  const adminUrls = ['/api/admin/session', ...GET_ROUTES({ post, vid })];
  for (const origin of origins) {
    for (const u of adminUrls) {
      const r = await U.owner.c.get(u, { headers: { Origin: origin } });
      assert.equal(r.headers['access-control-allow-origin'], undefined, `${u} for ${origin}`);
      assert.equal(r.headers['access-control-allow-credentials'], undefined, `${u} for ${origin}`);
    }
    for (const u of ['/api/admin/login', '/api/admin/setup', '/api/admin/logout', '/api/admin/media', '/api/admin/users']) {
      const pre = await request(srv.port, 'OPTIONS', u, { headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token' } });
      assert.equal(pre.status, 405, `preflight ${u}`);
      assert.equal(pre.headers['access-control-allow-origin'], undefined);
      assert.equal(pre.headers['access-control-allow-headers'], undefined);
    }
  }
  for (const u of ['/api/public/site', '/api/public/tenants?preview=1', '/api/public/search?q=zoo']) {
    for (const origin of origins) {
      const r = await U.owner.c.get(u, { headers: { Origin: origin } });
      const allowed = srv.content.cfg.publicOrigins.includes(origin);
      assert.equal(r.headers['access-control-allow-origin'], allowed ? origin : undefined, `${u} for ${origin}`);
      assert.equal(r.headers['access-control-allow-credentials'], undefined, `${u} for ${origin}`);
    }
  }
  const pre = await request(srv.port, 'OPTIONS', '/api/public/contact', { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  assert.equal(pre.headers['access-control-allow-origin'], undefined);
  const preOk = await request(srv.port, 'OPTIONS', '/api/public/contact', { headers: { Origin: 'http://localhost:3310', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token' } });
  assert.equal(preOk.headers['access-control-allow-origin'], 'http://localhost:3310');
  assert.ok(!/x-csrf-token|authorization|\*/i.test(preOk.headers['access-control-allow-headers']), 'only Content-Type may be sent cross-origin');
  assert.ok(!/PUT|DELETE|PATCH/.test(preOk.headers['access-control-allow-methods']));
});

test('[P] CORS answers that depend on the Origin header say so (Vary: Origin) whether or not the origin was allowed', T, async () => {
  const missing = [];
  for (const [label, headers] of [['no Origin', {}], ['an origin that is not allowed', { Origin: 'https://evil.example' }], ['an allowed origin', { Origin: 'http://localhost:3310' }]]) {
    const r = await request(srv.port, 'GET', '/api/public/site', { headers });
    // The answer is kept and revalidated by caches (an ETag with "no-cache"), so it can be reused for another origin.
    assert.ok(r.headers.etag && r.headers['cache-control'] !== 'no-store');
    if (!/\borigin\b/i.test(r.headers.vary || '')) missing.push(label);
  }
  assert.deepEqual(missing, [], 'cacheable public answers without Vary: Origin for');
});

test('[P] contact form: JSON only, validated, trimmed to size, five messages per address in ten minutes, a filled trap field stores nothing', T, async () => {
  srv.pub.hits.clear();
  const count = () => srv.db.prepare("SELECT COUNT(*) AS n FROM docs WHERE collection = 'contacts'").get().n;
  const send = (body, headers = J) => request(srv.port, 'POST', '/api/public/contact', { headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const base = { name: 'ნინო', email: `nino-${rnd()}@example.test`, message: 'როდის იხსნება?', topic: 'general' };
  const n0 = count();
  assert.equal((await send(JSON.stringify(base), { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await send('name=x&message=hello', { 'Content-Type': 'application/x-www-form-urlencoded' })).status, 415);
  assert.equal((await send('[1,2]')).status, 400);
  assert.equal((await send('{bad')).status, 400);
  for (const bad of [{ ...base, name: '' }, { ...base, email: '', phone: '' }, { ...base, email: 'not-an-email' }, { ...base, phone: 'abc', email: '' }, { ...base, topic: 'nope' }, { ...base, message: 'hi' }, { ...base, email: 'a@b' }, { ...base, email: 'a b@example.test' }]) {
    assert.equal((await send(bad)).status, 422, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal((await send({ ...base, website: 'http://spam.example' })).status, 200, 'the trap answers as if it worked');
  assert.equal(count(), n0, 'nothing stored so far');
  const long = await send({ ...base, name: 'N'.repeat(500), message: 'M'.repeat(50000), state: 'handled', internalNote: 'forged', locale: 'xx', id: 'cs_chosen' });
  assert.equal(long.status, 200);
  const row = JSON.parse(srv.db.prepare("SELECT data FROM docs WHERE collection = 'contacts' ORDER BY created_at DESC, rowid DESC LIMIT 1").get().data);
  assert.equal(row.name.length, 80);
  assert.equal(row.message.length, 2000);
  assert.equal(row.state, 'new');
  assert.equal(row.internalNote, '');
  assert.equal(row.locale, 'ka');
  for (let i = 0; i < 4; i++) assert.equal((await send({ ...base, message: `message number ${i}` }, { ...J, 'X-Forwarded-For': `10.2.2.${i}` })).status, 200);
  for (const headers of [J, { ...J, 'X-Forwarded-For': '203.0.113.50' }, { ...J, Origin: 'http://localhost:3310' }]) {
    assert.equal((await send(base, headers)).status, 429, 'sixth message from the same address');
  }
  assert.equal(count(), n0 + 5);
  assert.equal((await request(srv.port, 'GET', '/api/admin/c/contacts')).status, 401);
  assert.equal((await request(srv.port, 'GET', '/api/public/contact')).status, 405);
  srv.pub.hits.clear();
});

test('[P] error answers give a code and nothing else: no stack trace, file path, SQL or library text', T, async () => {
  const o = U.owner.c;
  const bodies = [];
  const push = async (label, p) => { const r = await p; bodies.push([label, r]); };
  await push('404', request(srv.port, 'GET', '/api/nope'));
  await push('404 page', request(srv.port, 'GET', '/nope'));
  await push('405', request(srv.port, 'DELETE', '/api/public/site'));
  await push('bad percent-encoding in a path', rawRequest(srv.port, `GET /api/public/tenants/%E0%A4%A HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`).then((r) => ({ status: r.status, text: r.body, headers: {} })));
  await push('bad percent-encoding in seo path', request(srv.port, 'GET', '/api/public/seo?path=/ka/%25E0%25A4%25A'));
  await push('bad json', request(srv.port, 'POST', '/api/public/contact', { headers: J, body: '{"a":' }));
  await push('401', request(srv.port, 'GET', '/api/admin/users'));
  await push('403', U.viewer.c.get('/api/admin/users'));
  await push('422', o.post('/api/admin/users', { email: 'x', name: '', role: 'nope', password: 'x' }));
  await push('409', o.post(`/api/admin/c/posts/${(await draftPost(o)).id}/destroy`));
  // Two requests that used to end in an unhandled 500 before the fixes of 2026-12-21. The first is now
  // refused as a 4xx; the second ("limit=0.5") is simply answered with the default limit, see
  // "page and limit parameters are always whole and bounded".
  await push('bulk without a list of ids', o.post('/api/admin/c/posts/bulk', { ids: 5, action: 'publish' }));
  assert.equal((await request(srv.port, 'GET', '/api/public/search?q=zoommer&limit=0.5')).status, 200);
  for (const [label, r] of bodies) {
    assert.ok(r.status >= 400 && r.status < 600, `${label}: ${r.status}`);
    assert.ok(!/\bat\s+\S+\s+\(|\.js:\d+|\/Users\/|file:\/\/|node:internal|SQLITE|sqlite|TypeError|datatype mismatch|SELECT |INSERT /.test(r.text), `${label}: ${r.text.slice(0, 200)}`);
    if (r.status >= 500) assert.equal(r.text, '{"error":"internal"}', label);
  }
});

// ========================================================== headers and host

test('[H] every kind of answer carries the base security headers; the admin page has a strict Content-Security-Policy; admin API answers are not stored', T, async () => {
  const o = U.owner.c;
  const up = await upload(o, uniquePng(), '', 'image/png');
  const answers = {
    'admin page': await request(srv.port, 'GET', '/admin/'),
    'admin deep link': await request(srv.port, 'GET', '/admin/c/tenants/x'),
    'admin script': await request(srv.port, 'GET', '/admin/src/main.js'),
    'admin API': await o.get('/api/admin/dashboard'),
    'admin API 401': await request(srv.port, 'GET', '/api/admin/dashboard'),
    'admin session': await request(srv.port, 'GET', '/api/admin/session'),
    'public API': await request(srv.port, 'GET', '/api/public/site'),
    'media file': await request(srv.port, 'GET', up.data.data.url),
    'shared module': await request(srv.port, 'GET', '/shared/hours.js'),
    sitemap: await request(srv.port, 'GET', '/sitemap.xml'),
    'root redirect': await request(srv.port, 'GET', '/'),
    'not found': await request(srv.port, 'GET', '/nope'),
    'method not allowed': await request(srv.port, 'PUT', '/api/public/site'),
    'bad request line target': await request(srv.port, 'GET', '/api/public/tenants/%'),
  };
  for (const [label, r] of Object.entries(answers)) {
    assert.equal(r.headers['x-content-type-options'], 'nosniff', label);
    assert.equal(r.headers['x-frame-options'], 'DENY', label);
    assert.ok(r.headers['referrer-policy'], label);
    assert.equal(r.headers['cross-origin-opener-policy'], 'same-origin', label);
    assert.ok(r.headers['permissions-policy'], label);
    assert.equal(r.headers['x-powered-by'], undefined, label);
    assert.equal(r.headers.server, undefined, label);
  }
  for (const label of ['admin page', 'admin deep link', 'admin script']) {
    const csp = answers[label].headers['content-security-policy'] || '';
    for (const need of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"]) assert.ok(csp.includes(need), `${label}: ${need}`);
    assert.ok(!/unsafe-inline|unsafe-eval|\*|https?:/.test(csp), `${label}: ${csp}`);
  }
  for (const label of ['admin API', 'admin API 401', 'admin session']) assert.equal(answers[label].headers['cache-control'], 'no-store', label);
  srv.app.attempts.clear();
  const login = await tryLogin(srv, U.viewer.email, U.viewer.password);
  assert.equal(login.headers['cache-control'], 'no-store');
  assert.equal(answers['root redirect'].headers.location, '/ka');
  const page = answers['admin page'].text;
  // The only inline block is the import map that names React's files on this site. It is data, not
  // code, and the policy allows exactly this one by its hash; every other inline script stays refused.
  const maps = [...page.matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(maps.length, 1, 'one import map in the admin page');
  const adminCsp = answers['admin page'].headers['content-security-policy'];
  assert.ok(adminCsp.includes(`script-src 'self' 'sha256-${crypto.createHash('sha256').update(maps[0]).digest('base64')}';`), 'the policy names exactly this import map');
  for (const target of Object.values(JSON.parse(maps[0]).imports)) assert.match(target, /^\/vendor\/react-[\w.-]+\/[\w.-]+\.js$/, target);
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>\s*\S/i.test(page.replace(/<script type="importmap">[\s\S]*?<\/script>/, '')), 'no inline script in the admin page');
  assert.ok(!/\son\w+\s*=/i.test(page), 'no inline event handlers in the admin page');
});

test('[H] over HTTPS (secure cookies configured) answers tell the browser to stay on HTTPS (Strict-Transport-Security)', T, async () => {
  const s = await boot('hsts', { secureCookies: true, siteUrl: 'https://tbilisicentral.example' });
  try {
    const missing = [];
    for (const u of ['/admin/', '/api/admin/session', '/api/public/site']) {
      const r = await request(s.port, 'GET', u, { headers: { 'X-Forwarded-Proto': 'https' } });
      if (!r.headers['strict-transport-security']) missing.push(u);
    }
    assert.deepEqual(missing, [], 'no Strict-Transport-Security on');
  } finally { await s.cleanup(); }
});

test('[H] a request addressed to a foreign Host name (DNS rebinding) cannot use the admin API, and cannot claim a fresh install', T, async () => {
  const s = await boot('rebind', {}, { seeded: false });
  try {
    const foreign = { Host: `attacker.example:${s.port}`, Origin: `http://attacker.example:${s.port}`, 'Sec-Fetch-Site': 'same-origin' };
    const probe = await request(s.port, 'GET', '/api/admin/session', { headers: foreign });
    const claim = await request(s.port, 'POST', '/api/admin/setup', { headers: { ...J, ...foreign }, body: JSON.stringify({ email: 'attacker@example.test', name: 'Attacker', password: `Rebind-${rnd(8)}-pass` }) });
    const verdict = (r) => (r.status >= 400 ? 'refused' : `answered ${r.status}`);
    assert.deepEqual(
      { sessionProbe: verdict(probe), setup: verdict(claim), ownerAccounts: s.db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner'").get().n, cookieIssued: !!claim.headers['set-cookie'] },
      { sessionProbe: 'refused', setup: 'refused', ownerAccounts: 0, cookieIssued: false },
    );
  } finally { await s.cleanup(); }
});

test('[H] no cookie is ever set for a visitor, and the anonymous session answer holds no secret', T, async () => {
  for (const u of ['/', '/admin/', '/api/public/site', '/api/public/tenants?preview=1', '/healthz', '/sitemap.xml', '/robots.txt', '/api/admin/session', '/api/admin/dashboard']) {
    const r = await request(srv.port, 'GET', u);
    assert.equal(r.headers['set-cookie'], undefined, u);
  }
  const s = (await request(srv.port, 'GET', '/api/admin/session')).data;
  assert.deepEqual(Object.keys(s).sort(), ['config', 'csrf', 'needsSetup', 'user']);
  assert.equal(s.user, null);
  assert.equal(s.csrf, null);
  assert.deepEqual(Object.keys(s.config).sort(), ['defaultLocale', 'locales', 'maxUploadBytes', 'minPasswordLength', 'publicPreview', 'siteUrl', 'timezone']);
});

test('[H] the server logged an error only for requests this file expects to be mishandled (listed in the report), and never a secret', T, async () => {
  const text = serverErrors.join('\n');
  for (const u of Object.values(U)) {
    assert.ok(!text.includes(u.password), 'a password in the error log');
    if (u.c) assert.ok(!text.includes(u.c.token), 'a session token in the error log');
  }
  assert.ok(!/pass_hash|pass_salt/.test(text));
});
