// A small HTTP layer on Node's built-in server: routing, JSON bodies with a
// size limit, sessions and CSRF for the admin API, CORS for the public API,
// static files, security headers. No npm packages.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './content.js';
import { buildVendor, registerVendor } from './vendor.js';
import { buildStamp } from './build.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8',
};

// Scripts are files of this origin; the one inline block allowed is the import map that names
// React's files, by its hash (see vendor.js).
const adminCsp = (vendor) => [
  "default-src 'self'", `script-src 'self' ${vendor.cspSource}`, "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

// A reply that is not plain JSON.
export class Reply {
  constructor(status, body = '', headers = {}) {
    this.status = status;
    this.body = body;
    this.headers = headers;
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// A redirect target as a header value: no control characters, and letters outside ASCII (a Georgian
// address typed by staff, for instance) percent-encoded, since Node refuses them in a header.
function safeLocation(value) {
  return String(value).replace(/[\u0000-\u001f\u007f]/g, '').replace(/[^\u0020-\u007e]+/g, (run) => {
    try { return encodeURIComponent(run); } catch { return ''; }
  });
}

export class App {
  constructor({ cfg, content, auth, pub }) {
    this.cfg = cfg;
    this.content = content;
    this.auth = auth;
    this.pub = pub;
    this.build = buildStamp(cfg);
    this.routes = [];
    this.vendor = buildVendor({ dev: cfg.reactDev === true });
    this.attempts = new Map();
    this.server = http.createServer((req, res) => this.handle(req, res));
    this.server.requestTimeout = 30000;
    this.server.headersTimeout = 15000;
  }

  // opts: { auth: staff session required, cors: readable from the visitor site's origin, write: also needs CSRF }
  on(method, pattern, handler, opts = {}) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handler, opts });
  }

  listen() {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.cfg.port, this.cfg.host, () => resolve(this.server.address()));
    });
  }

  close() {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  // Count an attempt for a key ("login:1.2.3.4"); true while under the limit.
  allow(key, max, windowMs) {
    const now = Date.now();
    const list = (this.attempts.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) { this.attempts.set(key, list); return false; }
    list.push(now);
    this.attempts.set(key, list);
    // Kept bounded by dropping the oldest keys, never by forgetting everything at once.
    while (this.attempts.size > 10000) this.attempts.delete(this.attempts.keys().next().value);
    return true;
  }

  // The admin answers only to the names this server is known by. A page on another site that
  // points its own name at this machine (DNS rebinding) is then not "the same origin".
  hostAllowed(header) {
    if (typeof header !== 'string' || !header) return false;
    const name = header.trim().toLowerCase().replace(/:\d+$/, '');
    if (!this.hostNames) {
      const names = new Set(['localhost', '127.0.0.1', '[::1]', ...(this.cfg.allowedHosts || [])].map((n) => String(n).toLowerCase()));
      if (this.cfg.host && !['0.0.0.0', '::'].includes(this.cfg.host)) names.add(String(this.cfg.host).toLowerCase());
      try { const h = new URL(this.cfg.siteUrl).hostname.toLowerCase(); names.add(h); names.add(h.startsWith('www.') ? h.slice(4) : `www.${h}`); } catch { /* no site address configured */ }
      this.hostNames = names;
    }
    return this.hostNames.has(name);
  }

  baseHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), payment=()');
    // Served over HTTPS (TC_SECURE_COOKIES=1): tell the browser to keep using it.
    if (this.cfg.secureCookies) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }

  send(res, status, body, headers = {}) {
    if (res.writableEnded) return;
    for (const [k, v] of Object.entries(headers)) if (v != null) res.setHeader(k, k.toLowerCase() === 'location' ? safeLocation(v) : v);
    if (body == null || status === 304 || status === 204) { res.writeHead(status); res.end(); return; }
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    res.setHeader('Content-Length', buf.length);
    res.writeHead(status);
    res.end(res.req.method === 'HEAD' ? undefined : buf);
  }

  json(res, status, data, headers = {}) {
    this.send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  }

  sameOrigin(req) {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const o = new URL(origin);
        if (o.host !== req.headers.host) return false;
        if (o.protocol !== 'http:' && o.protocol !== 'https:') return false;
        if (this.cfg.secureCookies && o.protocol !== 'https:') return false;
      } catch { return false; }
    }
    const site = req.headers['sec-fetch-site'];
    return !site || site === 'same-origin' || site === 'none';
  }

  readBody(req, max) {
    return new Promise((resolve, reject) => {
      const declared = Number(req.headers['content-length'] || 0);
      if (declared > max) { req.resume(); reject(new HttpError(413, 'tooLarge', { max })); return; }
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > max) { reject(new HttpError(413, 'tooLarge', { max })); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }

  async handle(req, res) {
    this.baseHeaders(res);
    let url;
    try {
      url = new URL(req.url, 'http://local');
    } catch {
      this.json(res, 400, { error: 'badRequest' });
      return;
    }
    const pathname = url.pathname.replace(/\/{2,}/g, '/');
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    if ((pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/api/admin/')) && !this.hostAllowed(req.headers.host)) {
      this.json(res, 400, { error: 'badHost' }, { 'Cache-Control': 'no-store' });
      return;
    }
    const ctx = {
      req, res, url, path: pathname, method,
      query: Object.fromEntries(url.searchParams),
      params: {},
      // Behind a proxy the address it saw is the LAST entry it appended; anything before that was sent by the client itself.
      ip: (this.cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '',
      cookies: Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length >= 2).map(([k, ...v]) => [k, v.join('=')])),
      session: null, user: null,
      json: async () => {
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'jsonRequired');
        const buf = await this.readBody(req, this.cfg.maxJsonBytes);
        if (!buf.length) return {};
        try {
          const v = JSON.parse(buf.toString('utf8'));
          if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
          return v;
        } catch {
          throw new HttpError(400, 'badJson');
        }
      },
      raw: (max) => this.readBody(req, max),
    };
    try {
      let allowed = false;
      for (const r of this.routes) {
        const m = r.re.exec(pathname);
        if (!m) continue;
        if (r.method !== method && !(method === 'OPTIONS' && r.opts.cors)) { allowed = true; continue; }
        r.keys.forEach((k, i) => { ctx.params[k] = m[i + 1] == null ? '' : decodeURIComponent(m[i + 1]); });
        await this.run(r, ctx);
        return;
      }
      if (allowed) throw new HttpError(405, 'methodNotAllowed');
      if (method === 'GET' && !pathname.startsWith('/api/')) {
        const rd = this.pub.redirectFor(pathname);
        if (rd) { this.send(res, rd.code, '', { Location: rd.to, 'Cache-Control': 'no-cache' }); return; }
        // A person who followed a dead link gets a page, not a line of JSON.
        if (this.notFoundPage && !/\.[a-z0-9]{1,5}$/i.test(pathname)) {
          const out = this.notFoundPage(ctx);
          this.send(res, out.status, out.body, out.headers);
          return;
        }
      }
      throw new HttpError(404, 'notFound');
    } catch (err) {
      this.fail(res, err, pathname);
    }
  }

  fail(res, err, pathname) {
    if (res.headersSent) { res.destroy(); return; }
    if (err instanceof HttpError) {
      this.json(res, err.status, { error: err.code, ...err.extra }, { 'Cache-Control': 'no-store' });
      return;
    }
    if (err instanceof URIError) { this.json(res, 400, { error: 'badRequest' }); return; }
    // A value of the wrong shape in a request (an object where text belongs, a list nested too deep)
    // is the sender's mistake, not a fault of the server.
    if ((err instanceof TypeError && /Cannot convert .* to (a )?primitive value/.test(err.message)) || (err instanceof RangeError && /call stack/i.test(err.message))) {
      this.json(res, 400, { error: 'badRequest' }, { 'Cache-Control': 'no-store' });
      return;
    }
    console.error(`[error] ${pathname}`, err);
    this.json(res, 500, { error: 'internal' }, { 'Cache-Control': 'no-store' });
  }

  async run(route, ctx) {
    const { req, res } = ctx;
    const { opts } = route;
    if (opts.cors) {
      const origin = req.headers.origin;
      // The answer depends on who asks, so a shared cache must keep the answers apart.
      res.setHeader('Vary', 'Origin');
      if (origin && this.cfg.publicOrigins.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        this.send(res, 204, null, { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' });
        return;
      }
    }
    const token = ctx.cookies.tc_session;
    if (opts.auth || opts.session) {
      ctx.session = this.auth.session(token);
      ctx.user = ctx.session?.user || null;
      ctx.token = token;
    }
    if (opts.auth) {
      res.setHeader('Cache-Control', 'no-store');
      if (!ctx.user) throw new HttpError(401, 'unauthenticated');
    }
    const writes = ctx.method !== 'GET';
    if (writes && (opts.auth || opts.sameOrigin)) {
      if (!this.sameOrigin(req)) throw new HttpError(403, 'crossOrigin');
      if (opts.auth && !safeEqual(req.headers['x-csrf-token'], ctx.session.csrf)) throw new HttpError(403, 'badCsrf');
    }
    const out = await route.handler(ctx);
    if (res.writableEnded || res.headersSent) return;
    if (out instanceof Reply) this.send(res, out.status, out.body, out.headers);
    else this.json(res, 200, out ?? { ok: true });
  }

  // Public answers change only when content is written or the server's code changes (`build`). A browser may keep its copy but must ask
  // each time whether it is still current (a 304 costs almost nothing), so a change made in the
  // admin is on the site at the very next page load.
  cached(ctx, build, type = 'application/json; charset=utf-8') {
    const tag = `W/"r${this.build}-${this.content.revision()}-${this.content.today()}-${this.cfg.publicPreview ? 'p' : 'l'}"`;
    const headers = { ETag: tag, 'Cache-Control': 'no-cache' };
    if (ctx.req.headers['if-none-match'] === tag) return new Reply(304, null, headers);
    const body = build();
    return new Reply(200, typeof body === 'string' ? body : JSON.stringify(body), { 'Content-Type': type, ...headers });
  }

  // Serve one file from under baseDir. `rel` comes from the URL and is not trusted.
  file(ctx, baseDir, rel, { cache = 'no-cache', headers = {} } = {}) {
    const root = path.resolve(baseDir);
    const full = path.resolve(root, '.' + path.sep + rel);
    if (full !== root && !full.startsWith(root + path.sep)) throw new HttpError(404, 'notFound');
    let stat;
    try { stat = fs.statSync(full); } catch { throw new HttpError(404, 'notFound'); }
    if (!stat.isFile()) throw new HttpError(404, 'notFound');
    const ext = path.extname(full).toLowerCase();
    const etag = `"${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`;
    const { res, req } = ctx;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', cache);
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); res.end(); return; }
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.writeHead(200);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
  }

  registerStatic() {
    const adminDir = path.join(this.cfg.root, 'admin');
    const coreDir = path.join(this.cfg.root, 'src', 'core');
    const uploads = path.join(this.cfg.dataDir, 'uploads');
    const shared = new Set(['hours.js', 'translit.js', 'fields.js', 'seo.js', 'strings.js']);
    const html = { 'Content-Security-Policy': adminCsp(this.vendor) };
    const adminPage = path.join(adminDir, 'index.html');
    // What the admin's script is made of: React, the rules it shares with the server, and its own
    // modules under admin/src (the entry is named by the page itself).
    const adminModules = () => {
      const own = [];
      const walk = (dir, rel) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
          if (entry.name.startsWith('.')) continue;
          if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}${entry.name}/`);
          else if (entry.name.endsWith('.js') && /^[\w./-]+$/.test(rel + entry.name)) own.push(`/admin/src/${rel}${entry.name}`);
        }
      };
      // Without the folder (a copy of the project that carries only the old admin) nothing is named.
      try { walk(path.join(adminDir, 'src'), ''); } catch (err) { if (err.code !== 'ENOENT') throw err; }
      if (!own.length) return [];
      return [
        ...['core.js', 'react.js', 'react-dom.js', 'react-dom-client.js'].map((file) => `${this.vendor.base}/${file}`),
        ...[...shared].sort().map((file) => `/shared/${file}`),
        ...own.filter((url) => url !== '/admin/src/main.js'),
      ];
    };
    registerVendor(this);

    // Exactly "/admin": routes made with on() also accept a trailing slash, which would send "/admin/" to itself.
    this.routes.push({ method: 'GET', re: /^\/admin$/, keys: [], opts: {}, handler: () => new Reply(302, '', { Location: '/admin/' }) });
    this.on('GET', '/healthz', () => ({ ok: true, revision: this.content.revision() }));
    this.on('GET', '/shared/:file', (ctx) => {
      if (!shared.has(ctx.params.file)) throw new HttpError(404, 'notFound');
      ctx.res.setHeader('Access-Control-Allow-Origin', '*');
      this.file(ctx, coreDir, ctx.params.file);
    });
    this.on('GET', '/media/:file', (ctx) => {
      if (!/^[\w.-]+$/.test(ctx.params.file)) throw new HttpError(404, 'notFound');
      // An SVG opened on its own must not be able to run script on this origin.
      const svg = ctx.params.file.toLowerCase().endsWith('.svg');
      ctx.res.setHeader('Access-Control-Allow-Origin', '*');
      this.file(ctx, uploads, ctx.params.file, {
        cache: 'public, max-age=31536000, immutable',
        headers: svg ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {},
      });
    });
    // The admin is one page; anything under /admin/ that is not a file is that page.
    this.routes.push({
      method: 'GET', re: /^\/admin\/(.*)$/, keys: ['rest'], opts: {},
      handler: (ctx) => {
        const rel = ctx.params.rest;
        if (rel && /\.[a-z0-9]+$/i.test(rel) && rel !== 'index.html') { this.file(ctx, adminDir, rel, { headers: html }); return undefined; }
        // The page itself: the import map naming React's files is put in as it is served, and
        // after it every module of the admin, so the browser fetches them side by side instead of
        // finding them one import at a time.
        const page = fs.readFileSync(adminPage, 'utf8').replace('<!-- importmap -->', () => [this.vendor.importMapTag, ...adminModules().map((url) => `<link rel="modulepreload" href="${url}">`)].join('\n  '));
        return new Reply(200, page, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...html });
      },
    });
  }
}
