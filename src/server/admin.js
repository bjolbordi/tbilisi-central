// The admin API. Every route needs a staff session; every write also needs
// the session's CSRF token. What a person may do is decided in the content
// service and in core/access.js, never here.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { collections, globals, sidebar, BASES, routes } from '../schema/schema.js';
import { ROLES } from '../config.js';
import { nowIso, newId } from '../db/db.js';
import * as access from '../core/access.js';
import { defaultStrings } from '../core/strings.js';
import { HttpError, whole } from './content.js';
import { Reply } from './http.js';

// ------------------------------------------------------------ image sniffing

function jpegSize(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    if ((marker >= 0xc0 && marker <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return {};
}

function webpSize(b) {
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X' && b.length >= 30) return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8 ' && b.length >= 30) return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L' && b.length >= 25) {
    const n = b.readUInt32LE(21);
    return { width: (n & 0x3fff) + 1, height: ((n >> 14) & 0x3fff) + 1 };
  }
  return {};
}

// ------------------------------------------------------------ SVG
// An SVG is a document, not a picture: it can carry script, load other files and style itself.
// So it is accepted only when everything in it is on a short list of drawing elements, and it
// refers to nothing but its own parts. Anything else is refused, never repaired.

const SVG_ELEMENTS = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'textpath', 'defs',
  'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'title', 'desc', 'use', 'symbol', 'pattern', 'marker', 'style', 'filter', 'switch']);
const svgElementOk = (local) => SVG_ELEMENTS.has(local) || /^fe(?!image)[a-z]+$/.test(local);

// Entities written out, so that "&#106;avascript:" is seen for what it is. An entity this file does not know is refused.
function svgDecode(value) {
  let bad = false;
  const out = value.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,6});/gi, (_, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') {
      const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      if (!(n > 0 && n <= 0x10ffff)) { bad = true; return ''; }
      return String.fromCodePoint(n);
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k];
    if (named === undefined) { bad = true; return ''; }
    return named;
  });
  return bad || out.includes('&#') ? null : out;
}

// CSS inside the file may point only at the file's own parts: url(#id). No imports, no escapes.
function svgCssOk(css) {
  const c = css.toLowerCase();
  if (c.includes('@import') || c.includes('\\') || c.includes('expression') || c.includes('javascript:') || c.includes('<')) return false;
  for (const m of c.matchAll(/url\s*\(\s*["']?\s*([^)]{0,3})/g)) if (!m[1].startsWith('#')) return false;
  return true;
}

function svgInfo(b) {
  const text = b.toString('utf8').replace(/^\uFEFF/, '');
  // -- is it an SVG at all? Read the start by hand: declaration, comments, doctype, then <svg.
  let i = 0;
  const skipSpace = () => { while (i < text.length && ' \t\r\n'.includes(text[i])) i++; };
  let declaration = '';
  let doctype = '';
  skipSpace();
  if (/^<\?xml[\s?]/.test(text.slice(i, i + 6))) {
    const e = text.indexOf('?>', i);
    if (e < 0) return null;
    declaration = text.slice(i, e);
    i = e + 2;
  }
  for (;;) {
    skipSpace();
    if (text.startsWith('<!--', i)) {
      const e = text.indexOf('-->', i + 4);
      if (e < 0) return null;
      i = e + 3;
    } else if (!doctype && /^<!doctype\s/i.test(text.slice(i, i + 10))) {
      const e = text.indexOf('>', i);
      if (e < 0) return null;
      doctype = text.slice(i, e);
      i = e + 1;
    } else break;
  }
  if (!/^<svg[\s>/]/i.test(text.slice(i, i + 5))) return null;

  // -- from here on it claims to be an SVG; anything not understood makes it unsafe.
  const unsafe = { unsafe: true };
  if (b.includes(0x1b) || b.includes(0x00) || text.includes('\uFFFD')) return unsafe;
  const enc = /encoding\s*=\s*["']([^"']*)["']/i.exec(declaration);
  if (enc && !/^utf-?8$/i.test(enc[1])) return unsafe;
  if (doctype.includes('[') || /<!entity/i.test(text)) return unsafe;

  // Comments out (found by position, one pass).
  let body = '';
  for (let at = i; ;) {
    const c = text.indexOf('<!--', at);
    if (c < 0) { body += text.slice(at); break; }
    const e = text.indexOf('-->', c + 4);
    if (e < 0) return unsafe;
    body += text.slice(at, c);
    at = e + 3;
  }
  if (body.includes('<?') || body.includes('<!')) return unsafe; // processing instructions, CDATA, a second doctype

  let rootTag = null;
  let styleFrom = -1;
  const attrRe = /\s+([^\s=/>"'<]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  for (let at = body.indexOf('<'); at >= 0; at = body.indexOf('<', at)) {
    // the end of this tag, quotes respected
    let end = -1;
    let quote = '';
    for (let j = at + 1; j < body.length; j++) {
      const ch = body[j];
      if (quote) { if (ch === quote) quote = ''; } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '<') return unsafe;
      else if (ch === '>') { end = j; break; }
    }
    if (end < 0) return unsafe;
    const inner = body.slice(at + 1, end);
    const closing = inner.startsWith('/');
    const nameMatch = /^\/?([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)/.exec(inner);
    if (!nameMatch) return unsafe;
    const local = nameMatch[1].split(':').pop().toLowerCase();
    if (!svgElementOk(local)) return unsafe;
    if (closing) {
      if (inner.slice(nameMatch[0].length).trim() !== '') return unsafe;
      if (local === 'style' && styleFrom >= 0) { if (!svgCssOk(body.slice(styleFrom, at))) return unsafe; styleFrom = -1; }
    } else {
      if (styleFrom >= 0) return unsafe; // a tag inside <style>
      const attrs = {};
      attrRe.lastIndex = nameMatch[0].length;
      let last = nameMatch[0].length;
      for (let m = attrRe.exec(inner); m; m = attrRe.exec(inner)) {
        last = attrRe.lastIndex;
        const name = m[1].toLowerCase();
        const value = svgDecode(m[2] ?? m[3] ?? '');
        if (value == null) return unsafe;
        const attrLocal = name.split(':').pop();
        const squeezed = value.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
        if (attrLocal.startsWith('on')) return unsafe;
        if (/(?:javascript|vbscript|data|file):/.test(squeezed)) return unsafe;
        if (name !== 'xmlns' && !name.startsWith('xmlns:')) {
          if ((attrLocal === 'href' || attrLocal === 'src') && !squeezed.startsWith('#')) return unsafe;
          if (/^(?:https?:)?\/\//.test(squeezed)) return unsafe;
          if (!svgCssOk(value)) return unsafe;
        }
        attrs[name] = value;
      }
      if (!/^\s*\/?\s*$/.test(inner.slice(last))) return unsafe;
      if (!rootTag) rootTag = attrs;
      if (local === 'style' && !/\/\s*$/.test(inner)) styleFrom = end + 1;
    }
    at = end + 1;
  }
  if (!rootTag || styleFrom >= 0) return unsafe;
  const num = (v) => { const m = /^\s*([\d.]+)(px)?\s*$/.exec(v || ''); return m ? Math.round(Number(m[1])) : null; };
  const vb = /^\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(rootTag.viewbox || '');
  return { width: num(rootTag.width) ?? (vb ? Math.round(Number(vb[1])) : null), height: num(rootTag.height) ?? (vb ? Math.round(Number(vb[2])) : null) };
}

// The file's real type, read from its first bytes. The name and the browser's claim are ignored.
export function sniffImage(b) {
  if (b.length >= 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg', ...jpegSize(b) };
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) return { ext: 'png', mime: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length >= 10 && /^GIF8[79]a/.test(b.toString('latin1', 0, 6))) return { ext: 'gif', mime: 'image/gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.length >= 16 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp', ...webpSize(b) };
  if (b.length < 512 * 1024) {
    const svg = svgInfo(b);
    if (svg?.unsafe) return { unsafe: true };
    if (svg) return { ext: 'svg', mime: 'image/svg+xml', ...svg };
  }
  return null;
}

// ------------------------------------------------------------------- routes

export function registerAdmin(app) {
  const { content, auth, cfg, pub } = app;
  const A = (method, p, fn) => app.on(method, '/api/admin' + p, fn, { auth: true });
  const cookie = (token, maxAge) =>
    `tc_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cfg.secureCookies ? '; Secure' : ''}`;
  const publicConfig = () => ({
    locales: cfg.locales, defaultLocale: cfg.defaultLocale, timezone: cfg.timezone, siteUrl: cfg.siteUrl,
    minPasswordLength: cfg.minPasswordLength, maxUploadBytes: cfg.maxUploadBytes, publicPreview: cfg.publicPreview,
  });

  // ---- session

  app.on('GET', '/api/admin/session', (ctx) => {
    ctx.res.setHeader('Cache-Control', 'no-store');
    return { needsSetup: auth.userCount() === 0, user: ctx.user, csrf: ctx.session?.csrf || null, config: publicConfig() };
  }, { session: true });

  const signIn = (ctx, email, password) => {
    const s = auth.login(email, password);
    ctx.res.setHeader('Set-Cookie', cookie(s.token, cfg.sessionHours * 3600));
    ctx.res.setHeader('Cache-Control', 'no-store');
    return { user: s.user, csrf: s.csrf, config: publicConfig() };
  };

  app.on('POST', '/api/admin/setup', async (ctx) => {
    const body = await ctx.json();
    auth.setup(body);
    return signIn(ctx, body.email, body.password);
  }, { sameOrigin: true });

  app.on('POST', '/api/admin/login', async (ctx) => {
    if (!app.allow(`login:${ctx.ip}`, 20, 600000)) throw new HttpError(429, 'tooManyRequests');
    const body = await ctx.json();
    return signIn(ctx, body.email, body.password);
  }, { sameOrigin: true });

  A('POST', '/logout', (ctx) => {
    auth.logout(ctx.token);
    ctx.res.setHeader('Set-Cookie', cookie('', 0));
    return { ok: true };
  });

  // ---- what the admin needs to draw itself

  A('GET', '/schema', (ctx) => {
    const settings = content.settings();
    const u = ctx.user;
    return {
      collections, globals, sidebar, bases: BASES, roles: ROLES, config: { ...publicConfig(), siteName: settings.siteName },
      routes: Object.fromEntries(Object.entries(routes).map(([k, fn]) => [k, fn('{locale}', '{slug}')])),
      defaultStrings,
      permissions: {
        collections: Object.fromEntries(Object.values(collections).map((d) => [d.slug, access.permissionsFor(u, d, settings)])),
        globals: Object.fromEntries(Object.values(globals).map((d) => [d.slug, { update: access.canUpdate(u, d), fullWrite: access.writeRoles(d).includes(u.role) }])),
        users: ['owner', 'admin'].includes(u.role),
        audit: access.canViewAudit(u),
        strings: ['owner', 'admin', 'editor', 'translator'].includes(u.role),
        stringsFull: ['owner', 'admin', 'editor'].includes(u.role),
        manageRoles: ROLES.filter((r) => access.canManageUser(u, r)),
      },
    };
  });

  A('GET', '/dashboard', (ctx) => content.dashboard(ctx.user));
  A('GET', '/search', (ctx) => ({ items: content.quickFind(ctx.query.q || '', 12, ctx.user) }));
  A('POST', '/directory/reviewed', (ctx) => content.markDirectoryReviewed(ctx.user));

  // ---- collections

  const listArgs = (q) => ({
    q: q.q || '', sort: q.sort || null, page: q.page, limit: q.limit, trashed: q.trashed === '1', locale: q.locale || null,
    filters: Object.fromEntries(Object.entries(q).filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v])),
  });

  // The record itself must be sent as an object; a request without one changes nothing.
  const dataOf = (body) => {
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) throw new HttpError(422, 'invalid', { errors: [{ path: 'data', code: 'required' }] });
    return body.data;
  };
  const baseOf = (body) => (typeof body.baseUpdatedAt === 'string' ? body.baseUpdatedAt : null);

  A('GET', '/c/:collection', (ctx) => content.list(ctx.params.collection, listArgs(ctx.query), ctx.user));
  A('POST', '/c/:collection', async (ctx) => {
    content.def(ctx.params.collection);
    const body = await ctx.json();
    return content.create(ctx.params.collection, dataOf(body), ctx.user);
  });
  A('POST', '/c/:collection/bulk', async (ctx) => {
    const body = await ctx.json();
    return content.bulk(ctx.params.collection, body.ids, body.action, ctx.user);
  });
  A('GET', '/c/:collection/:id', (ctx) => content.get(ctx.params.collection, ctx.params.id, ctx.user));
  A('PUT', '/c/:collection/:id', async (ctx) => {
    const body = await ctx.json();
    content.def(ctx.params.collection);
    return content.save(ctx.params.collection, ctx.params.id, dataOf(body), ctx.user, { baseUpdatedAt: baseOf(body), reviewed: body.reviewed ?? null });
  });
  // What still stands between this record and the site, without changing anything.
  A('GET', '/c/:collection/:id/check', (ctx) => {
    const def = content.def(ctx.params.collection);
    const doc = content.get(ctx.params.collection, ctx.params.id, ctx.user);
    const errors = content.validate(def, doc.data, 'publish');
    return { errors: errors.filter((e) => e.level !== 'warning' && e.level !== 'info'), warnings: errors.filter((e) => e.level === 'warning') };
  });
  A('GET', '/c/:collection/:id/references', (ctx) => {
    content.readable(ctx.params.collection, ctx.user);
    return { items: content.references(ctx.params.id) };
  });
  A('GET', '/c/:collection/:id/versions', (ctx) => {
    content.readable(ctx.params.collection, ctx.user);
    return { items: content.versions(`${ctx.params.collection}:${ctx.params.id}`) };
  });
  A('GET', '/c/:collection/:id/versions/:vid', (ctx) => {
    content.readable(ctx.params.collection, ctx.user);
    return content.version(`${ctx.params.collection}:${ctx.params.id}`, ctx.params.vid);
  });
  A('POST', '/c/:collection/:id/versions/:vid/restore', (ctx) => content.restoreVersion(ctx.params.collection, ctx.params.id, ctx.params.vid, ctx.user));
  A('GET', '/c/:collection/:id/history', (ctx) => {
    content.readable(ctx.params.collection, ctx.user);
    return { items: content.db.prepare('SELECT at, user_name AS userName, action, detail FROM audit WHERE target = ? ORDER BY id DESC LIMIT 50')
      .all(`${ctx.params.collection}:${ctx.params.id}`).map((r) => ({ ...r, detail: r.detail ? JSON.parse(r.detail) : null })) };
  });
  A('POST', '/c/:collection/:id/:action', async (ctx) => {
    const { collection, id, action } = ctx.params;
    if (['publish', 'unpublish', 'trash', 'restore', 'destroy', 'duplicate'].includes(action)) return content[action](collection, id, ctx.user);
    if (action === 'schedule') {
      const body = await ctx.json();
      return content.schedule(collection, id, body.at ?? null, ctx.user);
    }
    throw new HttpError(404, 'notFound');
  });

  // ---- globals, strings, translations

  A('GET', '/g/:key', (ctx) => content.getGlobalFull(ctx.params.key, ctx.user));
  A('PUT', '/g/:key', async (ctx) => {
    const body = await ctx.json();
    content.globalDef(ctx.params.key);
    return content.saveGlobal(ctx.params.key, dataOf(body), ctx.user, { baseUpdatedAt: baseOf(body), reviewed: body.reviewed ?? null });
  });
  A('GET', '/g/:key/versions', (ctx) => {
    content.globalDef(ctx.params.key);
    return { items: content.versions(`global:${ctx.params.key}`) };
  });
  A('GET', '/strings', () => ({ defaults: defaultStrings, overrides: content.getStrings() }));
  A('PUT', '/strings', async (ctx) => {
    const body = await ctx.json();
    return { defaults: defaultStrings, overrides: content.saveStrings(body.strings, ctx.user) };
  });
  A('GET', '/translations', (ctx) => content.translationMatrix(ctx.query));

  // ---- media upload: one file per request, sent as the request body

  A('POST', '/media', async (ctx) => {
    const def = collections.media;
    if (!access.canCreate(ctx.user, def)) throw new HttpError(403, 'forbidden');
    const buf = await ctx.raw(cfg.maxUploadBytes);
    if (!buf.length) throw new HttpError(422, 'invalid', { errors: [{ path: 'file', code: 'required' }] });
    const info = sniffImage(buf);
    if (!info) throw new HttpError(422, 'invalid', { errors: [{ path: 'file', code: 'unsupportedFile' }] });
    if (info.unsafe) throw new HttpError(422, 'invalid', { errors: [{ path: 'file', code: 'unsafeSvg' }] });
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 20);
    const filename = `${hash}.${info.ext}`;
    const existing = content.db.prepare("SELECT id FROM docs WHERE collection = 'media' AND json_extract(data, '$.filename') = ? AND deleted_at IS NULL").get(filename);
    if (existing) return { ...content.get('media', existing.id, ctx.user), duplicate: true };
    const dir = path.join(cfg.dataDir, 'uploads');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, filename), buf, { flag: 'w' });
    const original = String(ctx.query.filename || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120);
    const doc = content.create('media', {
      filename, url: `/media/${filename}`, mime: info.mime, size: buf.length,
      width: info.width || null, height: info.height || null,
      caption: {}, alt: {}, credit: '', isArchive: ctx.query.archive === '1',
    }, ctx.user, { system: true });
    content.audit(ctx.user, 'upload', `media:${doc.id}`, original || filename);
    return { ...content.get('media', doc.id, ctx.user), originalName: original };
  });

  // ---- staff accounts

  A('GET', '/users', (ctx) => ({ items: auth.listUsers(ctx.user) }));
  A('POST', '/users', async (ctx) => auth.createUser(ctx.user, await ctx.json()));
  A('PUT', '/users/:id', async (ctx) => {
    if (ctx.params.id === ctx.user.id) throw new HttpError(403, 'cannotChangeSelf');
    return auth.updateUser(ctx.user, ctx.params.id, await ctx.json());
  });
  A('POST', '/users/:id/password', async (ctx) => {
    if (ctx.params.id === ctx.user.id) throw new HttpError(403, 'cannotChangeSelf');
    const body = await ctx.json();
    const out = auth.setPassword(ctx.user, ctx.params.id, body.password);
    auth.revokeSessions(ctx.params.id);
    content.audit(ctx.user, 'userPassword', `user:${ctx.params.id}`, '');
    return out;
  });
  A('PUT', '/me', async (ctx) => {
    const body = await ctx.json();
    return auth.updateUser(ctx.user, ctx.user.id, { name: body.name, uiLang: body.uiLang });
  });
  A('POST', '/me/password', async (ctx) => {
    const body = await ctx.json();
    const out = auth.setPassword(ctx.user, ctx.user.id, body.password, { current: body.current });
    auth.revokeSessions(ctx.user.id, ctx.token);
    content.audit(ctx.user, 'ownPassword', `user:${ctx.user.id}`, '');
    return out;
  });

  // ---- saved list views

  A('GET', '/views', (ctx) => ({
    items: content.db.prepare('SELECT id, collection, name, query, shared, user_id AS userId FROM views WHERE collection = ? AND (user_id = ? OR shared = 1) ORDER BY shared DESC, name')
      .all(String(ctx.query.collection || ''), ctx.user.id).map((v) => ({ ...v, query: JSON.parse(v.query), shared: !!v.shared, mine: v.userId === ctx.user.id })),
  }));
  A('POST', '/views', async (ctx) => {
    const body = await ctx.json();
    content.def(body.collection);
    const name = (typeof body.name === 'string' ? body.name : '').trim().slice(0, 60);
    if (!name) throw new HttpError(422, 'invalid', { errors: [{ path: 'name', code: 'required' }] });
    const query = JSON.stringify(body.query && typeof body.query === 'object' ? body.query : {});
    if (query.length > 4000) throw new HttpError(422, 'invalid', { errors: [{ path: 'query', code: 'tooLong' }] });
    const shared = body.shared === true && ['owner', 'admin'].includes(ctx.user.role);
    const id = newId('vw');
    content.db.prepare('INSERT INTO views (id, user_id, collection, name, query, shared, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, ctx.user.id, body.collection, name, query, shared ? 1 : 0, nowIso());
    return { id, name, shared };
  });
  A('DELETE', '/views/:id', (ctx) => {
    const v = content.db.prepare('SELECT * FROM views WHERE id = ?').get(ctx.params.id);
    if (!v) throw new HttpError(404, 'notFound');
    if (v.user_id !== ctx.user.id && !['owner', 'admin'].includes(ctx.user.role)) throw new HttpError(403, 'forbidden');
    content.db.prepare('DELETE FROM views WHERE id = ?').run(ctx.params.id);
    return { ok: true };
  });

  // ---- audit trail

  A('GET', '/audit', (ctx) => {
    if (!access.canViewAudit(ctx.user)) throw new HttpError(403, 'forbidden');
    const where = [];
    const params = [];
    if (ctx.query.action) { where.push('action = ?'); params.push(ctx.query.action); }
    if (ctx.query.user) { where.push('user_name = ?'); params.push(ctx.query.user); }
    if (ctx.query.q) { where.push("(title LIKE ? ESCAPE '\\' OR target LIKE ? ESCAPE '\\')"); const like = `%${String(ctx.query.q).replace(/[\\%_]/g, '\\$&')}%`; params.push(like, like); }
    const sql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const limit = whole(ctx.query.limit, 50, 1, 200);
    const page = whole(ctx.query.page, 1, 1, 1000000);
    return {
      total: content.db.prepare(`SELECT COUNT(*) AS n FROM audit${sql}`).get(...params).n, page, limit,
      items: content.db.prepare(`SELECT id, at, user_name AS userName, action, target, title, detail FROM audit${sql} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .all(...params, limit, (page - 1) * limit).map((r) => ({ ...r, detail: r.detail ? JSON.parse(r.detail) : null })),
      actions: content.db.prepare('SELECT DISTINCT action FROM audit ORDER BY action').all().map((r) => r.action),
      users: content.db.prepare('SELECT DISTINCT user_name AS n FROM audit WHERE user_name IS NOT NULL ORDER BY n').all().map((r) => r.n),
    };
  });

  // ---- what the visitor site would receive, for the person editing

  A('GET', '/preview/site', (ctx) => pub.site(pub.locale(ctx.query.locale), true));
  A('GET', '/preview/tenants/:slug', (ctx) => pub.tenant(pub.locale(ctx.query.locale), ctx.params.slug, true));
  A('GET', '/seo', (ctx) => pub.seoFor(String(ctx.query.path || '')));
  A('GET', '/sitemap', () => ({ entries: pub.sitemapEntries(), robots: pub.robots() }));
  A('GET', '/export', (ctx) => {
    if (!['owner', 'admin'].includes(ctx.user.role)) throw new HttpError(403, 'forbidden');
    const docs = content.db.prepare('SELECT id, collection, status, data, published, created_at, updated_at, deleted_at FROM docs ORDER BY collection, id').all()
      .map((r) => ({ ...r, data: JSON.parse(r.data), published: r.published ? JSON.parse(r.published) : null }));
    const globs = content.db.prepare('SELECT key, data, updated_at FROM globals').all().map((r) => ({ ...r, data: JSON.parse(r.data) }));
    content.audit(ctx.user, 'export', 'all', '');
    return new Reply(200, JSON.stringify({ exportedAt: nowIso(), docs, globals: globs }, null, 1), {
      'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="tbilisi-central-${content.today()}.json"`,
    });
  });
}
