// Routes the visitor site reads. All GET, all cacheable, plus the contact form.
// With ?preview=1 a signed-in member of staff sees unpublished and unverified
// records; TC_PUBLIC_PREVIEW=1 does the same for everyone on a development machine.

import { Reply } from './http.js';
import { jsonForScript } from './site.js';

export function registerPublic(app) {
  const { pub, cfg } = app;
  const loc = (ctx) => pub.locale(ctx.query.locale);
  const preview = (ctx) => cfg.publicPreview || (ctx.query.preview === '1' && !!ctx.user);
  // A staff preview is personal and must never be stored by a cache.
  const reply = (ctx, build) => {
    if (ctx.query.preview === '1' && ctx.user) {
      return new Reply(200, JSON.stringify(build()), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    }
    return app.cached(ctx, build);
  };
  const get = (path, fn) => app.on('GET', '/api/public' + path, (ctx) => reply(ctx, () => fn(ctx)), { cors: true, session: true });

  get('', () => ({
    name: 'Tbilisi Central public API', locales: cfg.locales, defaultLocale: cfg.defaultLocale, preview: cfg.publicPreview,
    endpoints: ['/site', '/landing', '/tenants', '/tenants/:slug', '/categories', '/floors', '/notices', '/posts', '/posts/:slug',
      '/galleries', '/galleries/:slug', '/pages/:slug', '/search', '/search-index', '/seo', '/redirect', 'POST /contact'].map((p) => '/api/public' + p.replace('POST /', '/')),
  }));
  get('/site', (ctx) => pub.site(loc(ctx), preview(ctx)));
  // Everything the landing page draws, as JSON and as the script the page loads before its own code.
  get('/landing', (ctx) => pub.landing(loc(ctx), preview(ctx)));
  app.on('GET', '/api/public/landing.js', (ctx) => {
    const body = () => `window.TC=${jsonForScript(pub.landing(loc(ctx), preview(ctx)))};\n`;
    const type = 'text/javascript; charset=utf-8';
    if (ctx.query.preview === '1' && ctx.user) return new Reply(200, body(), { 'Content-Type': type, 'Cache-Control': 'no-store' });
    return app.cached(ctx, body, type);
  }, { session: true });
  get('/tenants', (ctx) => pub.tenants(loc(ctx), { ...ctx.query, preview: preview(ctx) }));
  get('/tenants/:slug', (ctx) => pub.tenant(loc(ctx), ctx.params.slug, preview(ctx)));
  get('/categories', (ctx) => ({ items: pub.categories(loc(ctx), preview(ctx)) }));
  get('/floors', (ctx) => ({ visible: pub.floorsVisible(), items: pub.floors(loc(ctx)) }));
  get('/notices', (ctx) => ({ items: pub.notices(loc(ctx), ctx.query.placement || '') }));
  get('/posts', (ctx) => pub.posts(loc(ctx), ctx.query));
  get('/posts/:slug', (ctx) => pub.post(loc(ctx), ctx.params.slug));
  get('/galleries', (ctx) => ({ items: pub.galleries(loc(ctx), ctx.query.kind || '') }));
  get('/galleries/:slug', (ctx) => pub.gallery(loc(ctx), ctx.params.slug));
  get('/pages/:slug', (ctx) => pub.page(loc(ctx), ctx.params.slug));
  get('/search', (ctx) => pub.search(loc(ctx), ctx.query.q || '', ctx.query.limit));
  get('/search-index', (ctx) => pub.searchIndex(loc(ctx)));
  get('/seo', (ctx) => pub.seoFor(ctx.query.path || '/' + cfg.defaultLocale, preview(ctx)));
  get('/redirect', (ctx) => ({ redirect: pub.redirectFor(String(ctx.query.path || '')) }));

  app.on('POST', '/api/public/contact', async (ctx) => pub.submitContact(await ctx.json(), ctx.ip), { cors: true });

  app.on('GET', '/sitemap.xml', () => new Reply(200, pub.sitemap(), { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' }));
  app.on('GET', '/robots.txt', () => new Reply(200, pub.robots(), { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' }));
}
