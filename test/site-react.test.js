// The visitor site's React components (web/src), checked in Node without a browser.
//
// The components are plain ES modules, so Node loads the same files the browser does and
// react-dom/server turns them into markup. The content is the real thing: a scratch server with the
// starting content in memory answers /api/public/landing, exactly what the page receives as window.TC.
// What only a browser can show (scrolling, focus, the dialog, the 3D tour) is covered by
// test/ui/site-ui.mjs and test/landing/run.mjs.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { config } from '../src/config.js';
import { start } from '../src/server/main.js';
import { seed } from '../src/seed/seed.js';
import { App } from '../web/src/App.js';
import { createSite, noticesFor, SiteProvider } from '../web/src/lib/site.js';
import { normalise, pathInLanguage, pathOf, titleOf, viewFromPath } from '../web/src/lib/routes.js';
import { cssUrl, fileStem, fill, initials, safeUrl } from '../web/src/lib/text.js';
import { ShopCard } from '../web/src/features/shops/ShopCard.js';
import { IconLink } from '../web/src/components/IconLink.js';
import { Notices } from '../web/src/components/Notices.js';
import { stopOf } from '../web/src/features/header/EavesHeader.js';
import { paintStoreys } from '../web/src/features/stage/paint.js';
import { signs } from '../web/src/features/header/signs.js';
import { MenuPanel } from '../web/src/features/menu/MenuPanel.js';
import { MenuFormPicker } from '../web/src/features/menu/MenuFormPicker.js';

let srv;
let dataDir;
const content = {};

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-react-'));
  // Preview mode: every shop of the starting content is listed, as in the design.
  const cfg = { ...config, port: 0, dataDir, publicPreview: true, siteUrl: 'http://127.0.0.1' };
  srv = await start(cfg, ':memory:', { prepare: (db) => seed(db, cfg, { log: () => {} }) });
  for (const locale of ['ka', 'en']) {
    content[locale] = await (await fetch(`http://127.0.0.1:${srv.address.port}/api/public/landing?locale=${locale}`)).json();
  }
});
after(async () => {
  await srv.stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const count = (html, re) => (html.match(re) || []).length;
const inSite = (el, data = content.ka, search = '') => renderToStaticMarkup(h(SiteProvider, { value: createSite(data, search) }, el));
// The whole page as it is first drawn at an address.
function pageAt(pathname, data = content.ka, search = '') {
  globalThis.location = { pathname, search };
  try { return inSite(h(App), data, search); } finally { delete globalThis.location; }
}
const panelOf = (html) => /<dialog id="panel"[^>]*data-panel="(\w+)"/.exec(html)?.[1] || null;

test('addresses: every view has one address, and an address opens exactly that view', () => {
  const site = createSite(content.ka);
  const home = { key: 'home', category: '', slug: '' };
  assert.deepEqual(viewFromPath(site, '/ka'), home);
  assert.deepEqual(viewFromPath(site, '/ka/'), home);
  assert.deepEqual(viewFromPath(site, '/ka/station'), { key: 'rail', category: '', slug: '' });
  assert.deepEqual(viewFromPath(site, '/ka/contact/'), { key: 'contact', category: '', slug: '' });
  assert.deepEqual(viewFromPath(site, '/ka/gallery'), { key: 'gallery', category: '', slug: '' });
  assert.deepEqual(viewFromPath(site, '/ka/shops'), { key: 'shops', category: '', slug: '' });
  for (const t of site.tenants) {
    const view = { key: 'shops', category: '', slug: t.slug };
    assert.equal(pathOf(site, view), `/ka/shops/${t.slug}`);
    assert.deepEqual(viewFromPath(site, pathOf(site, view)), view);
    assert.equal(titleOf(site, view), `${t.title} | ${site.name}`);
  }
  for (const c of site.categories) {
    const view = { key: 'shops', category: c.slug, slug: '' };
    assert.equal(pathOf(site, view), `/ka/shops/category/${c.slug}`);
    assert.deepEqual(viewFromPath(site, pathOf(site, view)), view);
    assert.equal(titleOf(site, view), `${c.name} | ${site.name}`);
  }
  // An open card wins over the picked category, as in the address bar.
  const both = { key: 'shops', category: site.categories[0].slug, slug: site.tenants[0].slug };
  assert.equal(pathOf(site, both), `/ka/shops/${site.tenants[0].slug}`);
  assert.equal(titleOf(site, both), `${site.tenants[0].title} | ${site.name}`);
  // The menu and the photo credits are part of the home page.
  for (const key of ['menu', 'credits', 'home']) {
    assert.equal(pathOf(site, { key, category: '', slug: '' }), '/ka');
    assert.equal(titleOf(site, { key, category: '', slug: '' }), site.titles.home);
  }
  assert.equal(titleOf(site, { key: 'rail', category: '', slug: '' }), site.titles.rail);
  assert.equal(pathInLanguage(site, 'en', '/ka'), '/en');
  assert.equal(pathInLanguage(site, 'en', '/ka/shops/zoommer'), '/en/shops/zoommer');
});

test('addresses: what is unknown or malformed never opens anything it should not', () => {
  const site = createSite(content.ka);
  const home = { key: 'home', category: '', slug: '' };
  const shops = { key: 'shops', category: '', slug: '' };
  for (const p of ['/ka/nope', '/ka/admin', '/ka/menu', '/ka/credits', '/ka/home', '/', '', '/ka/__proto__', '/ka/constructor', '/ka/%E0%A4%A']) {
    assert.deepEqual(viewFromPath(site, p), home, p);
  }
  for (const p of ['/ka/shops/no-such-shop', '/ka/shops/category/no-such-category', '/ka/shops/category', '/ka/shops/%3Cscript%3E', '/ka/shops/%E0%A4%A']) {
    assert.deepEqual(viewFromPath(site, p), shops, p);
  }
  assert.equal(normalise(site, { key: 'admin' }), null);
  assert.equal(normalise(site, { key: 'toString' }), null);
  assert.deepEqual(normalise(site, { key: 'rail', category: 'x', slug: 'y' }), { key: 'rail', category: '', slug: '' });
  // Without photos there is no gallery: not in the menu, and its address is the home page.
  const bare = createSite({ ...content.ka, gallery: [] });
  assert.ok(!bare.sections.some((s) => s.key === 'gallery'));
  assert.equal(normalise(bare, { key: 'gallery' }), null);
  assert.deepEqual(viewFromPath(bare, '/ka/gallery'), home);
});

test('text helpers: placeholders, safe links, initials', () => {
  assert.equal(fill('{count} shops of {total}', { count: 3 }), '3 shops of {total}');
  assert.equal(fill(undefined, {}), '');
  for (const ok of ['https://example.com/a?b=1', 'http://example.com', 'mailto:a@b.ge', 'tel:+995322000000', '/ka/shops', 'HTTPS://EXAMPLE.COM']) assert.equal(safeUrl(ok), ok);
  for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x', '//evil.example/x', 'ftp://x', 'example.com', '', null, undefined]) {
    assert.equal(safeUrl(bad), '', String(bad));
  }
  assert.equal(cssUrl('/media/a.jpg'), 'url("/media/a.jpg")');
  assert.equal(cssUrl('/media/a"),url(x)\\\n.jpg'), 'url("/media/a),url(x).jpg")');
  assert.equal(initials('Merab Dvalishvili MMA Academy'), 'MD');
  assert.equal(initials('daiso'), 'D');
  assert.equal(initials('ოქროს ბირჟა'), 'ობ');
  assert.equal(initials(''), '');
  assert.equal(fileStem('/static/assets/logos-2025/manamo-home.png'), 'manamo-home');
});

test('home page: five scenes, one main heading, the sections in the header, the language link', () => {
  const html = pageAt('/ka');
  assert.equal(panelOf(html), null, 'no panel is open on the home address');
  assert.equal(count(html, /<section class="scene s\d"/g), 5);
  assert.equal(count(html, /<h1>/g), 1);
  assert.equal(count(html, /<article class="c\d"><small>[^<]*<\/small><h2>/g), 4);
  assert.equal(count(html, /<div class="frame">/g), 5);
  assert.equal(count(html, /<div class="shade (wide|left|right)">/g), 3);
  assert.match(html, /<div id="stage" data-scene="0" data-form="cards">/);
  assert.match(html, /<div id="progress" role="group"[^>]*><b>01<\/b>/);
  assert.equal(count(html, /<button data-go="\d" aria-label="[^"]+" aria-current="(step|false)">/g), 5);
  assert.equal(count(html, /aria-current="step"/g), 1);
  const site = createSite(content.ka);
  for (const section of site.sections) assert.ok(html.includes(`<button data-open="${section.key}" aria-describedby="sign-${section.key}">${section.title}</button>`), section.key);
  assert.equal(count(html, /<nav [^>]*>(<button data-open="\w+"[^>]*>.*?<\/button>)+<\/nav>/g), 1);
  assert.match(html, /<a class="round lang" href="\/en" hrefLang="en" lang="en" aria-label="English">ENG<\/a>/i);
  assert.match(html, /<button class="menu" data-open="menu" aria-haspopup="dialog" aria-controls="panel">/);
  // Every scene's title and text is on the page as written in the admin.
  for (const sc of content.ka.scenes) assert.ok(html.includes(`aria-label="${sc.title}"`), sc.key);
  // The 3D tour's button is there; its dialog belongs to the template, not to React.
  assert.match(html, /<button class="tourBtn" data-tour="" aria-label="[^"]+" aria-haspopup="dialog" aria-controls="tour">/);
  assert.ok(!html.includes('<dialog id="tour"'));
  assert.equal(count(html, /<dialog /g), 1);
});

test('the blocks of the scenes: everything the earlier cards say is in the new form too, and more', () => {
  const storeys = { ...content.ka, sceneForm: 'storeys' };
  const now = pageAt('/ka', storeys);
  const before = pageAt('/ka', { ...content.ka, sceneForm: 'cards' });
  assert.match(now, /<div id="stage" data-scene="0" data-form="storeys">/);
  assert.match(before, /<div id="stage" data-scene="0" data-form="cards">/);
  assert.equal(count(before, /<div class="floor">/g), 0, 'the cards fade into each other, with no floor between');
  assert.equal(count(now, /<div class="floor">/g), 4, 'a floor between each two scenes');
  assert.match(now, /<div id="floors" aria-hidden="true">/);
  const { venue, timeline, shortcuts, t } = content.ka;
  for (const html of [before, now]) {
    assert.equal(count(html, /<aside>/g), 4);
    assert.equal(count(html, /<article class="c\d"><small>[^<]*<\/small><h[12]>/g), 5);
    for (const said of [venue.street, venue.phone.display, venue.railway.operator, timeline[0].text, ...shortcuts.map((c) => c.label)]) assert.ok(html.includes(said), said);
    for (const href of [venue.mapUrl, `tel:${venue.phone.number}`, venue.railway.timetableUrl, venue.railway.ticketsUrl, `tel:${venue.railway.hotline}`]) assert.ok(html.includes(`href="${href.replaceAll('&', '&amp;')}"`), href);
    assert.equal(count(html, /data-open="shops" data-category="[^"]+"/g), shortcuts.length);
    assert.equal(count(html, /data-year="\d"/g), timeline.length);
  }
  // The number on a shop front comes from an unconfirmed list, and the block says so.
  assert.ok(now.includes(`<em>${t['nav.sign.shopsUnverified']}</em>`));
  assert.ok(!pageAt('/ka', { ...storeys, directory: { ...content.ka.directory, confirmedOnly: true } }).includes(`<em>${t['nav.sign.shopsUnverified']}</em>`));
  const none = pageAt('/ka', { ...storeys, tenants: [], categories: [] });
  assert.ok(!none.includes('class="count"') && !none.includes(`<em>${t['nav.sign.shopsUnverified']}</em>`), 'no numbers without a list');
});

test('the change between scenes: photos never overlap, and the way back shows the same pictures', () => {
  const el = () => { const style = { setProperty(k, v) { style[k] = String(v); }, getPropertyValue(k) { return style[k] || ''; } }; return { style, inert: false, firstElementChild: { style: {} } }; };
  const five = () => Array.from({ length: 5 }, el);
  const nodes = { shades: five(), frames: five(), copy: five(), segments: five(), floors: [null, el(), el(), el(), el()] };
  const top = (e) => Number(/translate3d\(0,([-\d.e]+)px/.exec(e.style.transform)[1]);
  const look = () => JSON.stringify([nodes.frames, nodes.floors.slice(1)].map((list) => list.map((e) => (e.style.visibility === 'hidden' ? 'hidden' : e.style.transform))).concat(nodes.copy.map((s) => [s.style['--k'], s.style['--way'], s.inert])));
  const places = Array.from({ length: 81 }, (_, i) => i / 20);
  const down = places.map((p) => {
    paintStoreys(nodes, p, 1000);
    const shown = nodes.frames.map((f, i) => i).filter((i) => nodes.frames[i].style.visibility !== 'hidden');
    const passing = nodes.floors.map((f, i) => i).filter((i) => nodes.floors[i] && nodes.floors[i].style.visibility !== 'hidden');
    if (shown.length === 1) assert.ok(top(nodes.frames[shown[0]]) === 0 && !passing.length, `at ${p} one photo fills the screen`);
    else assert.ok(shown.length === 2 && passing.join() === String(shown[1]) && top(nodes.floors[shown[1]]) === top(nodes.frames[shown[1]]), `at ${p} the slab lies on the join of the two photos`);
    assert.ok(nodes.copy.filter((s) => !s.inert).length <= 1, `at ${p} at most one scene can be reached`);
    if (Math.abs(p - Math.round(p)) <= 0.25) assert.equal(nodes.copy[Math.round(p)].style['--k'], '1', `at ${p} the scene is complete`);
    return look();
  });
  [...places].reverse().forEach((p, i) => { paintStoreys(nodes, p, 1000); assert.equal(look(), down[places.length - 1 - i], `on the way back at ${p}`); });
});

test('the bar at the top: the earlier form is still there, with its icons', () => {
  const html = pageAt('/ka', { ...content.ka, headerForm: 'bar' });
  assert.ok(!html.includes('class="eaves"'));
  for (const section of createSite(content.ka).sections) assert.ok(html.includes(`<button data-open="${section.key}"><svg class="icon" aria-hidden="true"><use href="#i-${section.icon}"></use></svg>`), section.key);
  assert.match(html, /<a class="round lang" href="\/en"/);
  assert.match(html, /<button class="menu" data-open="menu"/);
});

test('the bar at the top: where the visitor is, and signs that say only what is known', () => {
  const site = createSite(content.ka);
  const home = { key: 'home' };
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => stopOf(site, home, i)), [null, null, 'shops', 'rail', 'gallery']);
  assert.equal(stopOf(site, { key: 'contact' }, 2), 'contact', 'an open section wins over the scene');
  assert.equal(stopOf(site, { key: 'menu' }, 0), null);
  assert.equal(stopOf(createSite({ ...content.ka, gallery: [] }), home, 4), null, 'no stop at a section that is not there');
  assert.match(pageAt('/ka/station'), /<button data-open="rail"[^>]* aria-current="page">/);

  const said = signs(site);
  assert.equal(said.shops.figure, String(content.ka.tenants.length));
  assert.equal(said.shops.note, content.ka.t['nav.sign.shopsUnverified'], 'the list is not confirmed and the sign must say so');
  assert.equal(content.ka.hours.verified, false);
  assert.equal(said.contact.figure, `${content.ka.hours.open}\u2013${content.ka.hours.close}`);
  assert.equal(said.contact.note, content.ka.t['nav.sign.hoursUnverified'], 'the hours are not confirmed and the sign must say so');
  assert.equal(signs({ ...site, directory: { confirmedOnly: true } }).shops.note, '');
  assert.deepEqual(signs({ ...site, tenants: [] }).shops, { text: content.ka.t['shops.pending'] }, 'an empty list is not announced as 0');
  assert.equal(signs({ ...site, hours: null }).contact.figure, undefined);
  assert.equal(signs({ ...site, railway: {} }).rail.figure, undefined);
  for (const lang of ['ka', 'en']) for (const plate of Object.values(signs(createSite(content[lang])))) assert.ok(plate.text, 'a sign without words');
});

test('home page in English: the same structure with the English content', () => {
  const html = pageAt('/en', content.en);
  assert.equal(count(html, /<section class="scene s\d"/g), 5);
  assert.ok(html.includes(`<h1>${content.en.scenes[0].title}</h1>`));
  assert.match(html, /<a class="round lang" href="\/ka" hrefLang="ka" lang="ka"/i);
});

test('shop list: every listed shop has a card, none is open, the count is said', () => {
  const html = pageAt('/ka/shops');
  assert.equal(panelOf(html), 'shops');
  assert.equal(count(html, /<details data-slug="/g), content.ka.tenants.length);
  assert.equal(count(html, /<details data-slug="[^"]+" open=""/g), 0);
  assert.ok(html.includes(`<output aria-live="polite">${fill(content.ka.t['shops.found'], { count: content.ka.tenants.length })}</output>`));
  assert.match(html, /<input type="search" data-autofocus="" placeholder="[^"]+" aria-label="[^"]+" value=""\/>/);
  assert.equal(count(html, /<option value="[^"]*"/g), content.ka.categories.length + 1);
  assert.match(html, /<h2 id="title">/);
  assert.match(html, /<button class="round" aria-label="[^"]+" data-close="">/);
  // A shop without a logo carries its initials; every other card shows its logo file.
  assert.equal(count(html, /<span class="logo" data-file="[^"]+"><img /g) + count(html, /<span class="logo" data-file=""><b class="mono" aria-hidden="true">/g), content.ka.tenants.length);
  assert.match(html, /<b class="mono" aria-hidden="true">MD<\/b>/);
});

test('a shop\'s own address opens the list with that one card open, and the language link follows', () => {
  const html = pageAt('/ka/shops/zoommer');
  assert.equal(panelOf(html), 'shops');
  const open = [...html.matchAll(/<details data-slug="([^"]+)" open=""/g)].map((m) => m[1]);
  assert.deepEqual(open, ['zoommer']);
  assert.match(html, /<a class="round lang" href="\/en\/shops\/zoommer"/);
  // A member of staff looking at unpublished work keeps the preview mark on every link.
  assert.match(pageAt('/ka/shops/zoommer', content.ka, '?preview=1'), /<a class="round lang" href="\/en\/shops\/zoommer\?preview=1"/);
});

test('a category address opens the list already filtered', () => {
  const category = content.ka.categories.find((c) => c.count > 0 && c.count < content.ka.tenants.length);
  const html = pageAt(`/ka/shops/category/${category.slug}`);
  const expected = content.ka.tenants.filter((t) => t.category === category.slug).map((t) => t.slug);
  assert.ok(expected.length > 0);
  assert.deepEqual([...html.matchAll(/<details data-slug="([^"]+)"/g)].map((m) => m[1]), expected);
  assert.ok(html.includes(`<option value="${category.slug}" selected="">`));
  assert.match(html, new RegExp(`<a class="round lang" href="/en/shops/category/${category.slug}"`));
});

test('station, contact and gallery addresses open their panels', () => {
  const rail = pageAt('/ka/station');
  assert.equal(panelOf(rail), 'rail');
  assert.ok(rail.includes(content.ka.t['rail.text']));
  const contact = pageAt('/ka/contact');
  assert.equal(panelOf(contact), 'contact');
  assert.ok(contact.includes('<div class="addressArt"'));
  assert.ok(contact.includes(content.ka.venue.street));
  const gallery = pageAt('/ka/gallery');
  assert.equal(panelOf(gallery), 'gallery');
  assert.equal(count(gallery, /<button data-image="\d+"/g), content.ka.gallery.length);
  assert.equal(count(gallery, /aria-pressed="true"/g), 1 + 1, 'the first thumbnail, and the first year of the timeline behind the panel');
  assert.ok(gallery.includes(`<b id="counter">01 / ${content.ka.gallery.length}</b>`));
  assert.match(gallery, /<button data-full="" aria-label="[^"]+" aria-pressed="false">/);
});

test('an unknown address under a known language draws the home page, with no panel', () => {
  for (const p of ['/ka/nope', '/ka/menu', '/ka/credits']) assert.equal(panelOf(pageAt(p)), null, p);
  assert.equal(panelOf(pageAt('/ka/shops/no-such-shop')), 'shops');
  assert.equal(count(pageAt('/ka/shops/no-such-shop'), /<details data-slug="[^"]+" open=""/g), 0);
});

test('switches from the admin: no tour button when the tour is off, no gallery without photos, no timeline without dates', () => {
  const noTour = pageAt('/ka', { ...content.ka, tour: false });
  assert.ok(!noTour.includes('tourBtn'));
  const noGallery = pageAt('/ka/gallery', { ...content.ka, gallery: [] });
  assert.equal(panelOf(noGallery), null);
  assert.ok(!noGallery.includes('data-open="gallery"'));
  const noDates = pageAt('/ka', { ...content.ka, timeline: [] });
  assert.ok(pageAt('/ka').includes('class="timeline'));
  assert.ok(pageAt('/ka', { ...content.ka, sceneForm: 'storeys' }).includes('class="timeline years"'));
  assert.ok(!noDates.includes('class="timeline'));
  assert.ok(!pageAt('/ka', { ...content.ka, sceneForm: 'storeys', timeline: [] }).includes('class="timeline'));
  assert.equal(count(noDates, /<section class="scene s\d"/g), 5);
});

test('shop card: only what is on record is shown, and staff text is text', () => {
  const base = { slug: 'x', title: 'Test Shop', kind: 'Kind', category: 'c', search: 'test shop' };
  const card = (shop) => inSite(h(ShopCard, { shop: { ...base, ...shop }, open: false, onToggle() {} }));
  const t = content.ka.t;

  const bare = card({});
  assert.match(bare, /<span class="logo" data-file=""><b class="mono" aria-hidden="true">TS<\/b><\/span>/);
  assert.ok(bare.includes(`<p>${t['shop.hoursUnknown']}</p>`));
  assert.ok(!bare.includes(t['shop.floor']), 'no floor line without a floor');
  assert.ok(!bare.includes('href="tel:') || bare.includes(t['shop.centrePhone']), 'no shop phone; only the centre\'s own');
  assert.ok(!bare.includes(t['shop.brandPage']));

  const full = card({ logo: { src: '/static/assets/logos/zoommer.jpg' }, floor: '3', note: 'By the escalator', hours: '10:00-22:00', phone: { href: 'tel:+995322000000', label: '032 2 00 00 00' }, email: 'shop@example.com', url: 'https://example.com/shop' });
  assert.match(full, /<span class="logo" data-file="zoommer"><img src="\/static\/assets\/logos\/zoommer\.jpg" alt=""\/><\/span>/);
  assert.ok(full.includes(`<p>${t['shop.floor']} · <b>3</b><br/>By the escalator</p>`));
  assert.ok(full.includes('<p>10:00-22:00</p>'));
  assert.match(full, /<a href="tel:\+995322000000"><svg [^>]*><use href="#i-phone"><\/use><\/svg>032 2 00 00 00<\/a>/);
  assert.match(full, /<a href="mailto:shop@example\.com">/);
  assert.match(full, /<a href="https:\/\/example\.com\/shop" target="_blank" rel="noopener">/);

  // Text typed in the admin can never become markup or a script link.
  const hostile = card({ title: '<img src=x onerror=alert(1)>', kind: '"><script>alert(1)</script>', note: '<b onclick=x>y</b>', hours: '<svg onload=x>', url: 'javascript:alert(1)', email: 'a@b.ge"><script>', phone: { href: 'javascript:alert(2)', label: 'call' } });
  assert.ok(!/<script|<img src=x|<svg onload|<b onclick| onerror=| onclick=/.test(hostile.replace(/&lt;[^&]*?&gt;/g, '')), hostile);
  assert.ok(hostile.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!hostile.includes('javascript:'), 'a script address is never a link');
});

test('links and notices: a link that is not an ordinary address is not drawn; notices go where they were placed', () => {
  assert.equal(inSite(h(IconLink, { href: 'javascript:alert(1)', icon: 'pin' }, 'x')), '');
  assert.equal(inSite(h(IconLink, { href: '', icon: 'pin' }, 'x')), '');
  assert.equal(inSite(h(IconLink, { href: '/ka/contact', icon: 'pin' }, 'x')), '<a href="/ka/contact"><svg class="icon" aria-hidden="true"><use href="#i-pin"></use></svg>x</a>');
  const notices = [
    { placements: ['station'], text: 'Platform 2 is closed', source: 'Georgian Railway' },
    { placements: ['site'], text: 'Everywhere <b>', source: '' },
    { placements: ['directory'], text: 'Only the list' },
  ];
  const data = { ...content.ka, notices };
  assert.deepEqual(noticesFor(createSite(data), 'station').map((n) => n.text), ['Platform 2 is closed', 'Everywhere <b>']);
  const html = inSite(h(Notices, { place: 'station' }), data);
  assert.equal(html, '<p class="notice">Platform 2 is closed<br/><small>Georgian Railway</small></p><p class="notice">Everywhere &lt;b&gt;</p>');
  assert.ok(pageAt('/ka/station', data).includes('Platform 2 is closed'));
  assert.ok(!pageAt('/ka/station', data).includes('Only the list'));
  assert.ok(pageAt('/ka/shops', data).includes('Only the list'));
});

test('the menu: every form lists the same entries, leaves out what there is nothing to show of, and offers the forms only in preview', () => {
  const menu = (form, data = content.ka) => inSite(h(MenuPanel, { form, path: '/ka/contact', onOpen() {}, onHistory() {} }), data);
  const entries = (html) => [...html.matchAll(/ data-entry="(\w+)"/g)].map((m) => m[1]);
  assert.equal(content.ka.menuPics.length, 5);
  for (const { value: form } of content.ka.menuForms) {
    const html = menu(form);
    assert.deepEqual(entries(html), ['shops', 'rail', 'gallery', 'contact', 'history'], form);
    for (const key of ['shops', 'rail', 'gallery', 'contact', 'history']) assert.ok(html.includes(content.ka.t[`nav.${key}`]) && html.includes(content.ka.t[`nav.${key}.desc`]), `${form}: ${key}`);
    for (const src of content.ka.menuPics) assert.ok(html.includes(`src="${src}"`), `${form}: ${src}`);
    assert.equal(count(html, /data-tour=""/g), 1, form);
    assert.equal(count(html, /<a class="langLink" href="\/en\/contact"/gi) + count(html, /<a class="langLink" hrefLang="en" href="\/en\/contact"/gi), 1, form);

    // No tour, no gallery, no dates, no photos: the rest still stands, and nothing is broken.
    const bare = menu(form, { ...content.ka, tour: false, gallery: [], timeline: [], menuPics: [] });
    assert.deepEqual(entries(bare), ['shops', 'rail', 'contact'], form);
    assert.ok(!bare.includes('data-tour') && !bare.includes('<img') && !/undefined|NaN/.test(bare), form);
    // A photo belongs to its entry by its place in the list, so a gallery that is gone does not move the others.
    const noGallery = menu(form, { ...content.ka, gallery: [] });
    assert.ok(noGallery.includes(content.ka.menuPics[3]) && !noGallery.includes(content.ka.menuPics[2]), form);
  }
  const picker = (data) => inSite(h(MenuFormPicker, { form: 'tower', onPick() {} }), data);
  assert.equal(count(picker(content.ka), /<button data-form="\w+" aria-pressed="(true|false)"/g), 4);
  assert.equal(picker({ ...content.ka, menuForms: undefined }), '');
});
