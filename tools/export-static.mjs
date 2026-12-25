// A still copy of the visitor site, for free static hosting: plain files, no server, no database, no admin.
//
//   node tools/export-static.mjs --out <empty or earlier export folder> [--base /tbilisi-central-preview/] [--from http://127.0.0.1:3311]
//
// It asks the running demo for its public pages, exactly as a visitor's browser does (GET only, no
// cookies), so the copy holds today's texts and settings. It then keeps only the files those pages
// use, puts the sub-path into every address, takes the metadata out of the pictures and the
// developers' comments out of the code, marks every page as a preview, and looks through the result
// for anything that is not visitor content. If it finds something, it says so and ends with an error.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { barePicture } from './bare-picture.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const from = arg('from', 'http://127.0.0.1:3311').replace(/\/+$/, '');
const base = `/${arg('base', '/tbilisi-central-preview/').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, ''); // '' at a root
const out = path.resolve(arg('out', ''));
if (!arg('out')) throw new Error('--out is missing');
if (!/^(\/[\w.-]+)*$/.test(base)) throw new Error('--base may hold letters, digits, - _ . and /');
if (fs.existsSync(out) && fs.readdirSync(out).some((f) => f !== '.git') && !fs.existsSync(path.join(out, '.nojekyll'))) throw new Error(`${out} holds something that is not an earlier export`);

const NOTE = {
  ka: 'საჩვენებელი ვერსია · ინფორმაცია დაუდასტურებელია',
  en: 'Preview version · information not confirmed',
};
const get = async (url) => {
  const r = await fetch(from + url, { redirect: 'error', headers: { 'Accept-Encoding': 'identity' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return { headers: r.headers, body: Buffer.from(await r.arrayBuffer()) };
};
const files = new Map(); // path in the copy -> contents
const put = (rel, body) => files.set(rel, Buffer.isBuffer(body) ? body : Buffer.from(body));
const swap = (text, a, b, what) => { if (text.split(a).length !== 2) throw new Error(`${what}: the source has changed, look at this step again`); return text.replace(a, () => b); };

// ---------------------------------------------------------------- code and pictures

// Whole-line comments and comment blocks that start a line. (Inside a shader's text they are comments too.)
const bareJs = (text) => text.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n?/gm, '').replace(/^[ \t]*\/\/.*\n?/gm, '');
const bareCss = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\n/gm, '');

// ---------------------------------------------------------------- the content of the pages

const under = (value) => {
  if (typeof value === 'string') return /^\/(ka|en|static|media)(\/|$)/.test(value) ? base + value : value;
  if (Array.isArray(value)) return value.map(under);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, under(v)]));
  return value;
};
const data = {};
for (const lang of ['ka', 'en']) {
  data[lang] = JSON.parse((await get(`/api/public/landing?locale=${lang}`)).body);
  // Only for the people who build the site: the switch between the menu's forms, the preview mark, the counter.
  for (const key of ['menuForms', 'preview', 'revision']) delete data[lang][key];
  put(`data/${lang}.js`, `window.TC=${JSON.stringify(under(data[lang])).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`);
}
const stamp = crypto.createHash('sha1').update(files.get('data/ka.js')).update(files.get('data/en.js')).digest('hex').slice(0, 8);

const routes = (d) => ['', '/shops', '/station', '/gallery', '/contact', ...d.categories.map((c) => `/shops/category/${c.slug}`), ...d.tenants.map((t) => `/shops/${t.slug}`)];
const wanted = new Set(); // files of the site, as the demo names them
let importMapHash = '';
for (const lang of ['ka', 'en']) {
  for (const rest of routes(data[lang])) {
    const { body, headers } = await get(`/${lang}${rest}`);
    let html = body.toString('utf8');
    // Addresses of this computer, and what is only for search engines and sharing cards.
    html = html.replace(/^<link rel="(canonical|alternate)"[^>]*>\n/gm, '').replace(/^<meta property="og:(url|image)"[^>]*>\n/gm, '').replace(/^<meta name="twitter:card"[^>]*>\n/gm, '').replace(/^<script type="application\/ld\+json">.*<\/script>\n/gm, '');
    html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow, noarchive">');
    html = html.replace(/\/api\/public\/landing\.js\?[^"]*/, `/data/${lang}.js?v=${stamp}`);
    for (const [, u] of html.matchAll(/(?:src|href)="(\/(?:static|vendor|media)\/[^"?]+)/g)) wanted.add(u);
    const map = /<script type="importmap">(.*?)<\/script>/s.exec(html)[1];
    const mapHere = map.replaceAll('"/vendor/', `"${base}/vendor/`);
    importMapHash = crypto.createHash('sha256').update(mapHere).digest('base64');
    html = html.replace(map, () => mapHere).replace(/((?:src|href)=")(\/(?!\/))/g, `$1${base}/`);
    const csp = headers.get('content-security-policy').replace(/'sha256-[^']+'/, `'sha256-${importMapHash}'`).replace(/;\s*frame-ancestors[^;]*/, '').replace(/form-action 'self'/, "form-action 'none'");
    html = swap(html, '<meta name="viewport"', `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="strict-origin-when-cross-origin"><meta name="viewport"`, 'page head');
    html = swap(html, '<body>\n', `<link rel="stylesheet" href="${base}/preview.css?v=${stamp}"><body>\n<p id="previewNote" lang="${lang}">${NOTE[lang]}</p>\n`, 'page body');
    put(`${lang}${rest}/index.html`, html);
  }
  // Two older addresses that the site answers with its contact page.
  for (const old of ['hours', 'getting-here']) put(`${lang}/${old}/index.html`, moved(`${base}/${lang}/contact/`));
}
function moved(to) { return `<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="robots" content="noindex, nofollow, noarchive"><title>თბილისი ცენტრალი</title><meta http-equiv="refresh" content="0;url=${to}"><p><a href="${to}">თბილისი ცენტრალი · Tbilisi Central</a></p></html>\n`; }
put('index.html', moved(`${base}/ka/`));
put('404.html', `<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive"><title>404 | თბილისი ცენტრალი</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#0a1827;color:#fff;font:16px/1.6 system-ui,sans-serif}h1{margin:0;font-size:30px}a{color:#ffd452}small{opacity:.7}</style><h1>გვერდი ვერ მოიძებნა</h1><p>Page not found</p><p><a href="${base}/ka/">მთავარი გვერდი</a> · <a href="${base}/en/">Home page</a></p><small>${NOTE.ka}<br>${NOTE.en}</small></html>\n`);
put('robots.txt', 'User-agent: *\nDisallow: /\n');
put('.nojekyll', '');
put('preview.css', `#previewNote{position:fixed;z-index:6;left:var(--pad,24px);bottom:.9vh;margin:0;font-size:11px;line-height:1.3;letter-spacing:.01em;color:#ffffffb8;text-shadow:0 1px 3px #000c;pointer-events:none}\n@media(max-width:700px){#previewNote{left:0;right:0;bottom:1px;font-size:11px;line-height:1.1;text-align:center}}\n`);

// ---------------------------------------------------------------- the files

for (const lang of ['ka', 'en']) for (const [u] of JSON.stringify(data[lang]).matchAll(/\/(?:static|media)\/[^"\\]+/g)) wanted.add(u);
// Scripts name other scripts, styles name pictures. The tour picks its textures by the strength of the device.
const queue = [...wanted];
while (queue.length) {
  const u = queue.shift();
  const rel = u.slice(1);
  if (files.has(rel)) continue;
  let { body } = await get(u);
  const add = (ref) => { const next = new URL(ref, `http://x${u}`).pathname; if (!files.has(next.slice(1))) queue.push(next); };
  if (u.endsWith('.js') && !u.startsWith('/vendor/')) {
    let text = bareJs(body.toString('utf8'));
    for (const [, ref] of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) add(ref);
    if (u === '/static/src/lib/routes.js') {
      // Addresses begin with the sub-path here.
      text = swap(text, ".split('/').slice(2)", `.slice(${base.length}).split('/').slice(2)`, 'routes.js');
      text = swap(text, '`/${code}${path.slice(site.lang.length + 1)}`', `\`${base}/\${code}\${path.slice(${base.length + 1} + site.lang.length)}\``, 'routes.js');
    }
    body = Buffer.from(text);
  } else if (u.endsWith('.css')) {
    const text = bareCss(body.toString('utf8'));
    for (const [, ref] of text.matchAll(/url\(\s*['"]?(?!data:|#)([^'")]+)/g)) add(ref);
    body = Buffer.from(text);
  } else body = barePicture(u, body);
  put(rel, body);
  if (/\/tours\/[\d.]+\/tour\.js$/.test(u)) {
    const dir = u.replace(/tour\.js$/, '');
    const text = async (name) => (await get(dir + name)).body.toString('utf8');
    const stage = await text('stage.js'), kit = await text('kit.js');
    const names = (await import(`data:text/javascript,${encodeURIComponent(kit.replace(/^import .*$/gm, ''))}`)).TEXTURES;
    const sheets = (await import(`data:text/javascript,${encodeURIComponent((await text('prints.js')).replace(/^import .*$/gm, ''))}`)).SHEETS;
    const light = (await import(`data:text/javascript,${encodeURIComponent(await text('light.js'))}`)).LIGHT;
    for (const set of new Set([...stage.matchAll(/\bset: (\d+)/g)].map((m) => m[1]))) for (const n of names) add(`tex/${set}/${n}.webp`);
    for (const n of names) add(`tex/nr/${n}.webp`);
    for (const set of new Set([...stage.matchAll(/\bprints: '([\w-]+)'/g)].map((m) => m[1]))) for (let i = 0; i < sheets; i += 1) add(`tex/${set}/${i}.webp`);
    for (const sky of new Set([...stage.matchAll(/\bsky: '([\w-]+)'/g)].map((m) => m[1]))) add(`tex/${sky}.webp`);
    for (let i = 0; i < light.pages; i += 1) add(`light/${i}.webp`);
    add('light/v.webp'); add('poster.webp');
  }
}

// ---------------------------------------------------------------- a new version is a new address

// The host lets browsers keep a file for ten minutes, and Safari keeps scripts longer. The styles
// carry a version in their address already; here every script that another one imports gets one too,
// through the page's import map, so that after an update nobody runs new pages with old scripts.
const versionOf = (rel) => crypto.createHash('sha1').update(files.get(rel)).digest('hex').slice(0, 10);
const scripts = Object.fromEntries([...files.keys()].filter((rel) => /^static\/.*\.js$/.test(rel)).sort().map((rel) => [`${base}/${rel}`, `${base}/${rel}?v=${versionOf(rel)}`]));
for (const [rel, body] of files) {
  let html = body.toString('utf8');
  const map = rel.endsWith('.html') && /<script type="importmap">(.*?)<\/script>/s.exec(html)?.[1];
  if (!map) continue;
  const full = JSON.stringify({ imports: { ...JSON.parse(map).imports, ...scripts } });
  html = swap(html, map, full, `${rel}: import map`);
  html = swap(html, `'sha256-${importMapHash}'`, `'sha256-${crypto.createHash('sha256').update(full).digest('base64')}'`, `${rel}: policy`);
  html = html.replace(/(<link rel="modulepreload" href=")([^"?]+)"/g, (all, start, u) => (scripts[u] ? `${start}${scripts[u]}"` : all));
  html = swap(html, `/preview.css?v=${stamp}`, `/preview.css?v=${versionOf('preview.css')}`, `${rel}: preview.css`);
  files.set(rel, Buffer.from(html));
}

// ---------------------------------------------------------------- what must not be in it

const wrong = [];
const contacts = new Set();
for (const [rel, body] of files) {
  if (/(^|\/)(admin|api|demo-data|docs|test)(\/|$)|\.(md|sqlite|json|map|log)$/.test(rel)) wrong.push(`${rel}: does not belong here`);
  if (/\.(jpe?g|png|webp)$/i.test(rel)) { if (/Exif\0\0|<x:xmpmeta|Photoshop 3\.0|EXIF....(II|MM)/s.test(body.toString('latin1'))) wrong.push(`${rel}: notes left in the picture`); continue; }
  const text = body.toString('utf8');
  for (const re of [/\/Users\/[^\s"']*/, /127\.0\.0\.1|localhost/, /tc_session|x-csrf|pass_hash|pass_salt|updated_by|"verification"|"basis"|internalNote/i, /gh[pousr]_\w{20,}|-----BEGIN|\bsk-\w{16,}/, /\/api\/|\/admin/]) {
    const m = re.exec(text); if (m && !rel.startsWith('vendor/')) wrong.push(`${rel}: ${text.slice(Math.max(0, m.index - 30), m.index + 60).replace(/\s+/g, ' ')}`);
  }
  if (!rel.startsWith('vendor/')) for (const [m] of text.matchAll(/[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?|tel:[*+\d]+/gi)) contacts.add(m);
  if (base && /(?:src|href)="\/(?!\/)/.test(text.replaceAll(`="${base}/`, '='))) wrong.push(`${rel}: an address without the sub-path`);
  if (rel.endsWith('.html') && !/noindex/.test(text)) wrong.push(`${rel}: no noindex`);
}
if (wrong.length) { console.error(`NOT WRITTEN. Found in the copy:\n  ${wrong.slice(0, 40).join('\n  ')}`); process.exit(1); }

fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (f !== '.git') fs.rmSync(path.join(out, f), { recursive: true, force: true });
for (const [rel, body] of files) { const to = path.join(out, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, body); }
const size = [...files.values()].reduce((n, b) => n + b.length, 0);
const big = [...files].sort((a, b) => b[1].length - a[1].length)[0];
console.log(`${files.size} files, ${(size / 1e6).toFixed(1)} MB, largest ${big[0]} (${(big[1].length / 1e6).toFixed(2)} MB)`);
console.log(`address: ${base || ''}/ka/ and ${base || ''}/en/, ${routes(data.ka).length} pages in each language`);
console.log(`contact details shown by the site: ${[...contacts].sort().join(', ')}`);
