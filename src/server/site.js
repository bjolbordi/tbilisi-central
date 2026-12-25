// The visitor site. One page design (web/index.html, the landing) is served at
// every public address; what differs per address is the <head> (title,
// description, canonical, hreflang, structured data), the language, and the
// panel the page opens. All content comes from the database through
// Public.landing(); the files in web/ hold design and behaviour only.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { routes, TOUR_DEFAULT } from '../schema/schema.js';
import { makeS, stringsFor } from '../core/strings.js';
import { HttpError } from './content.js';
import { Reply } from './http.js';

// Inline style attributes are used by the landing's own markup. Scripts are files from this origin
// only; the one inline block allowed is the import map naming React's files, by its hash (vendor.js).
export const siteCsp = (vendor) => [
  "default-src 'self'", `script-src 'self' ${vendor.cspSource}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self'",
  "connect-src 'self'", "media-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

const STATIC_EXT = new Set(['.css', '.js', '.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif', '.ico', '.woff2']);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// JSON that is safe inside a <script> element and as a script file.
export const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// Only http(s), mailto and tel links leave through the fallback markup.
const safeHref = (u) => (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(String(u ?? '')) ? String(u) : '#');

export function registerSite(app) {
  const { pub, cfg, content } = app;
  const webDir = path.join(cfg.root, 'web');
  const SITE_CSP = siteCsp(app.vendor);
  const tplFile = path.join(webDir, 'index.html');

  // The 3D tour is a separate engine with its own markup and scripts: one folder per version under
  // web/tours/, each with the fragment of the page that loads it (dialog.html; see
  // tools/import-tour.mjs). The page carries the version chosen in the admin.
  const toursDir = path.join(webDir, 'tours');
  const tourVersions = () => {
    try {
      return fs.readdirSync(toursDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name) && fs.existsSync(path.join(toursDir, entry.name, 'dialog.html')))
        .map((entry) => entry.name);
    } catch { return []; }
  };
  const tourFragments = new Map();
  const tourFragment = (wanted) => {
    const versions = tourVersions();
    // A version that is not there (a folder removed, an old setting) falls back to one that is.
    const version = versions.includes(wanted) ? wanted : versions.includes(TOUR_DEFAULT) ? TOUR_DEFAULT : versions[0];
    if (!version) return '';
    const file = path.join(toursDir, version, 'dialog.html');
    const mtime = fs.statSync(file).mtimeMs;
    const known = tourFragments.get(version);
    if (known?.mtime === mtime) return known.text;
    // Notes for the people working on the files stay out of the page.
    const text = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->\s*/g, '').trim();
    tourFragments.set(version, { mtime, text });
    return text;
  };

  // The page's own script: React components as ES modules under web/src (see web/src/main.js).
  const moduleFiles = () => {
    const out = [];
    const walk = (dir, rel) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        if (entry.name.startsWith('.')) continue;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), `${rel}${entry.name}/`);
        else if (entry.name.endsWith('.js')) out.push({ rel: `${rel}${entry.name}`, full: path.join(dir, entry.name) });
      }
    };
    walk(path.join(webDir, 'src'), 'src/');
    return out;
  };

  // A short stamp of the design files, so a browser never mixes an old script with a new page.
  // The module list is read at the same moment, so the two always describe the same files.
  let stamp = { at: 0, value: '', modules: [] };
  const assets = () => {
    const now = Date.now();
    if (now - stamp.at < 2000) return stamp;
    const h = crypto.createHash('sha1');
    const modules = moduleFiles();
    const top = fs.readdirSync(webDir).sort().filter((name) => /\.(js|css|html)$/.test(name)).map((name) => ({ rel: name, full: path.join(webDir, name) }));
    const tours = tourVersions().flatMap((version) => fs.readdirSync(path.join(toursDir, version)).sort()
      .filter((name) => /\.(js|css|html)$/.test(name)).map((name) => ({ rel: `tours/${version}/${name}`, full: path.join(toursDir, version, name) })));
    for (const file of [...top, ...modules, ...tours]) {
      const st = fs.statSync(file.full);
      h.update(`${file.rel}:${st.size}:${Math.round(st.mtimeMs)};`);
    }
    stamp = { at: now, value: h.digest('hex').slice(0, 10), modules: modules.map((m) => m.rel) };
    return stamp;
  };
  const assetVersion = () => assets().value;
  // Where React's files are (the import map), and every module of the page named up front so the
  // browser fetches them side by side instead of discovering them one import at a time.
  const modulesHtml = () => [
    app.vendor.importMapTag,
    ...['core.js', 'react.js', 'react-dom.js', 'react-dom-client.js'].map((file) => `<link rel="modulepreload" href="${app.vendor.base}/${file}">`),
    ...assets().modules.filter((rel) => rel !== 'src/main.js').map((rel) => `<link rel="modulepreload" href="/static/${esc(rel)}">`),
  ].join('\n') + '\n';

  let tpl = { mtime: 0, text: '' };
  const template = () => {
    const st = fs.statSync(tplFile);
    if (st.mtimeMs !== tpl.mtime) tpl = { mtime: st.mtimeMs, text: fs.readFileSync(tplFile, 'utf8') };
    return tpl.text;
  };

  const isPreview = (ctx) => cfg.publicPreview || (ctx.query.preview === '1' && !!ctx.user);
  const staffPreview = (ctx) => !cfg.publicPreview && ctx.query.preview === '1' && !!ctx.user;

  // ------------------------------------------------------------------ head

  function headHtml(seoData, locale) {
    const m = seoData.meta;
    const tags = [
      `<title>${esc(m.title)}</title>`,
      `<meta name="description" content="${esc(m.description)}">`,
      `<meta name="robots" content="${esc(m.robots)}">`,
      `<link rel="canonical" href="${esc(m.canonical)}">`,
      ...Object.entries(m.alternates || {}).map(([l, href]) => `<link rel="alternate" hreflang="${esc(l)}" href="${esc(href)}">`),
      `<meta property="og:type" content="${esc(m.og.type)}">`,
      `<meta property="og:title" content="${esc(m.og.title)}">`,
      `<meta property="og:description" content="${esc(m.og.description)}">`,
      `<meta property="og:url" content="${esc(m.og.url)}">`,
      `<meta property="og:site_name" content="${esc(m.og.siteName)}">`,
      `<meta property="og:locale" content="${esc(m.og.locale)}">`,
      ...(m.og.image ? [`<meta property="og:image" content="${esc(m.og.image)}">`, '<meta name="twitter:card" content="summary_large_image">'] : ['<meta name="twitter:card" content="summary">']),
      '<meta name="theme-color" content="#0a1827">',
      '<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">',
      ...seoData.jsonLd.map((ld) => `<script type="application/ld+json">${jsonForScript(ld)}</script>`),
    ];
    void locale;
    return tags.join('\n');
  }

  // ------------------------------------------------- content without script

  // The same facts the page shows, as plain markup for readers and robots that run no script.
  function fallbackHtml(data, view, S) {
    const v = data.venue;
    const p = data.path;
    const link = (href, text) => `<a href="${esc(safeHref(href))}">${esc(text)}</a>`;
    const nav = `<p>${[link(p.home, data.name), link(p.shops, data.t['nav.shops']), link(p.rail, data.t['nav.rail']),
      ...(data.gallery.length ? [link(p.gallery, data.t['nav.gallery'])] : []), link(p.contact, data.t['nav.contact']),
      ...data.langs.filter((l) => l.code !== data.lang).map((l) => `<a href="${esc(view.languages?.[l.code] || l.home)}" hreflang="${esc(l.code)}" lang="${esc(l.code)}">${esc(l.label)}</a>`)].join(' · ')}</p>`;
    const contactLines = [
      v.address ? `<p>${esc(v.address)}</p>` : '',
      v.phone ? `<p>${link('tel:' + v.phone.number, v.phone.display)}</p>` : '',
      v.email ? `<p>${link('mailto:' + v.email, v.email)}</p>` : '',
      data.hours ? `<p>${esc(data.hours.text)}${data.hours.verified ? '' : ' ' + esc(data.t['contact.hoursUnverified'])}</p>` : '',
    ].join('');
    const shopLine = (t) => `<li>${link(`${p.shops}/${t.slug}`, t.title)}${t.kind ? ` · ${esc(t.kind)}` : ''}</li>`;
    const noticeLines = (place) => data.notices.filter((n) => n.placements.includes(place) || n.placements.includes('site'))
      .map((n) => `<p>${esc(n.text)}${n.source ? `<br><small>${esc(n.source)}</small>` : ''}</p>`).join('');
    let body = '';
    if (view.kind === 'home') {
      body = data.scenes.map((sc, i) => `<section><h${i ? 2 : 1}>${esc(sc.title)}</h${i ? 2 : 1}>${sc.text ? `<p>${esc(sc.text)}</p>` : ''}</section>`).join('')
        + (data.timeline.length ? `<ul>${data.timeline.map((d) => `<li><b>${esc(d.year)}</b> ${esc(d.text)}</li>`).join('')}</ul>` : '') + contactLines;
    } else if (view.kind === 'shops') {
      const list = view.category ? data.tenants.filter((t) => t.category === view.category.slug) : data.tenants;
      body = `<h1>${esc(view.category ? view.category.name : S('page.shops.title'))}</h1>${noticeLines('directory')}`
        + `<p>${esc(data.directory.confirmedOnly ? data.t['shops.noteVerified'] : data.t['shops.note'])}</p>`
        + (list.length ? `<ul>${list.map(shopLine).join('')}</ul>` : `<p>${esc(data.directory.total ? data.t['shops.none'] : data.t['shops.pending'])}</p>`)
        + `<p>${data.categories.filter((c) => c.count).map((c) => link(`${p.shops}/category/${c.slug}`, c.name)).join(' · ')}</p>`;
    } else if (view.kind === 'tenant') {
      const t = view.tenant;
      body = `<h1>${esc(t.title)}</h1>${t.kind ? `<p>${esc(t.kind)}</p>` : ''}`
        + (t.floor ? `<p>${esc(data.t['shop.floor'])} · <b>${esc(t.floor)}</b></p>` : '') + (t.note ? `<p>${esc(t.note)}</p>` : '')
        + `<p>${esc(t.hours || data.t['shop.hoursUnknown'])}</p>`
        + (t.phone ? `<p>${link(t.phone.href, t.phone.label)}</p>` : '') + (t.email ? `<p>${link('mailto:' + t.email, t.email)}</p>` : '')
        + (t.url ? `<p>${link(t.url, data.t['shop.brandPage'])}</p>` : '') + `<p>${link(p.shops, S('page.shops.title'))}</p>`;
    } else if (view.kind === 'rail') {
      const r = v.railway;
      body = `<h1>${esc(S('page.station.title'))}</h1>${noticeLines('station')}<p>${esc(data.t['rail.text'])}</p><p>${[
        r.timetableUrl ? link(r.timetableUrl, data.t['rail.timetable']) : '', r.ticketsUrl ? link(r.ticketsUrl, data.t['rail.tickets']) : '',
        r.email ? link('mailto:' + r.email, r.email) : '', r.hotline ? link('tel:' + r.hotline, `${data.t['rail.hotline']} · ${r.hotline}`) : '',
      ].filter(Boolean).join(' · ')}</p>`;
    } else if (view.kind === 'gallery') {
      body = `<h1>${esc(S('page.gallery.title'))}</h1><p>${esc(data.t['gallery.note'])}</p>`
        + data.gallery.map((g) => `<figure><img src="${esc(g.src)}" alt="${esc(g.alt)}" loading="lazy"${g.w && g.h ? ` width="${g.w}" height="${g.h}"` : ''}>${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`).join('');
    } else if (view.kind === 'contact') {
      body = `<h1>${esc(S('page.contact.title'))}</h1>${noticeLines('getting-here')}${contactLines}`
        + (v.mapUrl ? `<p>${link(v.mapUrl, data.t['ui.onMap'])}</p>` : '') + (v.facebookUrl ? `<p>${link(v.facebookUrl, 'Facebook')}</p>` : '');
    }
    return `<div class="nojs" lang="${esc(data.lang)}">${nav}${body}</div>`;
  }

  // ------------------------------------------------------------------ page

  function render({ locale, seoData, view, preview, staff }) {
    const data = pub.landing(locale, preview);
    const strings = stringsFor(locale, content.getStrings());
    const S = makeS(locale, content.getStrings());
    // The template holds the <head>, the content for readers without script and the 3D tour's
    // markup. Everything else on the page is drawn by the React components in web/src from the
    // content script named here.
    const vars = {
      lang: locale,
      v: assetVersion(),
      head: headHtml(seoData, locale),
      modules: modulesHtml(),
      noscript: fallbackHtml(data, { ...view, languages: seoData.meta.languages }, S),
      dataSrc: `/api/public/landing.js?locale=${locale}&r=${app.build}-${content.revision()}-${content.today()}${staff ? '&preview=1' : ''}`,
    };
    const raw = new Set(['head', 'noscript', 'modules']);
    // The tour's fragment goes in first, so its own {{…}} are filled like the rest of the page.
    // With the tour switched off in the admin, none of it is sent.
    const page = template().replace('{{tour}}', () => (data.tour ? tourFragment(data.tourVersion) : ''));
    return page.replace(/\{\{([\w.]+)\}\}/g, (m0, key) => {
      if (key.startsWith('t.')) return esc(strings[key.slice(2)] ?? '');
      if (!(key in vars)) return m0;
      return raw.has(key) ? vars[key] : esc(vars[key]);
    });
  }

  function notFoundPage(locale) {
    const S = makeS(locale, content.getStrings());
    const name = pub.siteName(locale);
    const v = assetVersion();
    return `<!doctype html>
<html lang="${esc(locale)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(S('page.notFound.title'))} | ${esc(name)}</title><meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/static/style.css?v=${v}"><link rel="stylesheet" href="/static/site.css?v=${v}"><body>
<div class="nojs notfound"><p><a href="${esc(routes.home(locale))}">${esc(name)}</a></p><h1>${esc(S('page.notFound.title'))}</h1>
<p>${esc(S('page.notFound.text'))}</p><p><a href="${esc(routes.home(locale))}">${esc(S('page.notFound.home'))}</a></p></div></body></html>
`;
  }

  const htmlHeaders = (locale, extra = {}) => ({
    'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': SITE_CSP, 'Content-Language': locale,
    ...(pub.indexable() ? {} : { 'X-Robots-Tag': 'noindex, nofollow' }), ...extra,
  });

  // Which view an address opens; null means there is no such page.
  function viewFor(rest, data) {
    if (rest.length === 0) return { kind: 'home' };
    if (rest.length === 1 && rest[0] === 'shops') return { kind: 'shops' };
    if (rest.length === 3 && rest[0] === 'shops' && rest[1] === 'category') {
      const category = data.categories.find((c) => c.slug === rest[2]);
      return category ? { kind: 'shops', category } : null;
    }
    if (rest.length === 2 && rest[0] === 'shops') {
      const tenant = data.tenants.find((t) => t.slug === rest[1]);
      return tenant ? { kind: 'tenant', tenant } : null;
    }
    if (rest.length === 1 && rest[0] === 'station') return { kind: 'rail' };
    if (rest.length === 1 && rest[0] === 'gallery') return { kind: 'gallery' };
    if (rest.length === 1 && rest[0] === 'contact') return { kind: 'contact' };
    return null;
  }

  const localeRe = new RegExp(`^/(${cfg.locales.join('|')})(/.*)?$`);
  app.routes.push({
    method: 'GET', re: localeRe, keys: ['locale', 'rest'], opts: { session: true },
    handler: (ctx) => {
      const locale = ctx.params.locale;
      const tail = ctx.params.rest || '';
      const search = ctx.url.search || '';
      // One address per page: no trailing slash.
      // (The address is taken as it was sent, still percent-encoded, so that nothing decoded from it
      // can end up inside the Location header.)
      if (tail.length && tail.endsWith('/')) return new Reply(301, '', { Location: `${ctx.path.replace(/\/+$/, '')}${search}`, 'Cache-Control': 'no-cache' });
      const rest = tail.split('/').filter(Boolean);
      // Hours and directions live in the contact view of this design.
      if (rest.length === 1 && (rest[0] === 'hours' || rest[0] === 'getting-here')) {
        return new Reply(301, '', { Location: routes.contact(locale) + search, 'Cache-Control': 'no-cache' });
      }
      const preview = isPreview(ctx);
      const staff = staffPreview(ctx);
      const view = viewFor(rest, pub.landing(locale, preview));
      let seoData = null;
      if (view) {
        try {
          seoData = pub.seoFor(`/${locale}${tail}`, preview);
        } catch (err) {
          if (!(err instanceof HttpError && err.status === 404)) throw err;
        }
      }
      if (!view || !seoData) {
        const rd = pub.redirectFor(ctx.path);
        if (rd) return new Reply(rd.code, '', { Location: rd.to, 'Cache-Control': 'no-cache' });
        return new Reply(404, notFoundPage(locale), htmlHeaders(locale, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }));
      }
      if (staff) {
        // A member of staff looking at unpublished work: personal, never cached, never indexed.
        seoData.meta.robots = 'noindex, nofollow';
        seoData.meta.alternates = {};
        return new Reply(200, render({ locale, seoData, view, preview, staff }), htmlHeaders(locale, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }));
      }
      const tag = `W/"p${app.build}-${content.revision()}-${content.today()}-${assetVersion()}-${cfg.publicPreview ? 'p' : 'l'}"`;
      const headers = htmlHeaders(locale, { ETag: tag, 'Cache-Control': 'no-cache' });
      if (ctx.req.headers['if-none-match'] === tag) return new Reply(304, null, headers);
      return new Reply(200, render({ locale, seoData, view, preview, staff }), headers);
    },
  });

  app.notFoundPage = () => new Reply(404, notFoundPage(cfg.defaultLocale), htmlHeaders(cfg.defaultLocale, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }));

  app.on('GET', '/', () => new Reply(302, '', { Location: routes.home(cfg.defaultLocale), 'Cache-Control': 'no-cache' }));
  app.on('GET', '/favicon.ico', (ctx) => app.file(ctx, webDir, 'favicon.svg', { cache: 'public, max-age=86400' }));

  // Design files. The page template itself is never served raw.
  app.routes.push({
    method: 'GET', re: /^\/static\/(.+)$/, keys: ['rest'], opts: {},
    handler: (ctx) => {
      const rel = ctx.params.rest;
      const ext = path.extname(rel).toLowerCase();
      if (!STATIC_EXT.has(ext) || rel.split('/').some((seg) => seg.startsWith('.'))) throw new HttpError(404, 'notFound');
      app.file(ctx, webDir, rel, { cache: ctx.query.v ? 'public, max-age=31536000, immutable' : 'no-cache' });
    },
  });
}
