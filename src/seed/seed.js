// Fill an empty database with the starting content.
//
//   npm run seed                  content only (each part is skipped if it already exists)
//
// No accounts are made here: the first person to open the admin creates the owner account.
// (The tests make their own accounts in memory, see test/ui/scratch.mjs.)
//
// Nothing here is confirmed by the owner. Tenants are created as unverified
// drafts, so none of them reaches the visitor site until staff verify them
// (TC_PUBLIC_PREVIEW=1 shows them on a development machine).
// The landing page's own content (views, history, photos, logos) comes from
// data/landing.json; its photos are the files bundled in web/assets, entered
// into the media library so staff can replace any of them.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { openDb } from '../db/db.js';
import { Content, SYSTEM, HttpError } from '../server/content.js';
import { sniffImage } from '../server/admin.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (name) => JSON.parse(fs.readFileSync(path.join(here, 'data', name), 'utf8'));

export function seed(db, cfg = config, { log = console.log } = {}) {
  const content = new Content(db, cfg);
  const site = load('site.json');
  const landing = load('landing.json');
  const assets = path.join(cfg.root, 'web', 'assets');
  const count = (c) => db.prepare('SELECT COUNT(*) AS n FROM docs WHERE collection = ?').get(c).n;
  const hasGlobal = (k) => !!db.prepare('SELECT 1 FROM globals WHERE key = ?').get(k);
  const make = (collection, data) => {
    try {
      return content.create(collection, data, SYSTEM, { system: true });
    } catch (err) {
      if (err instanceof HttpError) throw new Error(`seed ${collection} "${data.name?.ka || data.name || data.titleKa || ''}": ${err.code} ${JSON.stringify(err.extra)}`);
      throw err;
    }
  };
  const report = {};

  if (!hasGlobal('settings')) {
    content.saveGlobal('settings', { ...content.getGlobal('settings'), ...site.settings, ...landing.settings }, SYSTEM);
    report.settings = 1;
  }

  if (count('categories') === 0) {
    for (const c of site.categories) make('categories', { ...c, ...(landing.categories[c.slug] || {}) });
    report.categories = site.categories.length;
  }
  const catId = Object.fromEntries(db.prepare("SELECT id, slug FROM docs WHERE collection = 'categories' AND deleted_at IS NULL").all().map((r) => [r.slug, r.id]));

  // The label is the number on the centre's printed map,
  // which counts -1, 0, 1, 3, 4 and the hotel 5, 6. Whether the signs in the building say the same is
  // not confirmed, so settings.showFloorLabels stays off and the public site prints no floor at all;
  // a preview shows it as "floor on the centre's map".
  if (count('floors') === 0) {
    site.floors.forEach((f, i) => make('floors', {
      key: f.key, levelIndex: i, shortLabel: f.label,
      name: { ka: `${f.key} (სახელი დასადგენია)`, en: `${f.key} (name to be confirmed)` },
    }));
    report.floors = site.floors.length;
  }
  const floorId = Object.fromEntries(db.prepare("SELECT id, slug FROM docs WHERE collection = 'floors' AND deleted_at IS NULL").all().map((r) => [r.slug, r.id]));

  if (count('schedules') === 0) {
    make('schedules', site.defaultSchedule);
    report.schedules = 1;
  }

  if (!hasGlobal('venue')) {
    const venue = { ...site.venue, ...landing.venue };
    // The ticket office floor is given by its key in site.json; the record wants the floor's id.
    const office = venue.railway?.ticketOfficeFloor;
    if (office) {
      if (!floorId[office]) throw new Error(`seed venue: unknown floor ${office}`);
      venue.railway = { ...venue.railway, ticketOfficeFloor: floorId[office] };
    }
    content.saveGlobal('venue', venue, SYSTEM);
    report.venue = 1;
  }
  if (!hasGlobal('navigation')) {
    content.saveGlobal('navigation', site.navigation, SYSTEM);
    report.navigation = 1;
  }

  if (count('notices') === 0) {
    // Left as a draft: staff publish it once the railway's statement is checked.
    make('notices', site.notice);
    report.notices = 1;
  }

  // The bundled photos and logos, as media records. `mediaId` maps the keys used in landing.json to record ids.
  const mediaId = {};
  const addMedia = (key, m) => {
    const file = path.join(assets, m.file);
    const buf = fs.readFileSync(file);
    const info = sniffImage(buf);
    if (!info || info.unsafe) throw new Error(`seed media "${m.file}": not an image`);
    const doc = make('media', {
      filename: path.basename(m.file), url: `/static/assets/${m.file}`, mime: info.mime, size: buf.length,
      width: info.width || null, height: info.height || null, alt: m.alt || {}, caption: m.caption || {}, decorative: m.decorative === true,
      credit: m.credit || '', year: m.year || null, isArchive: m.isArchive === true, license: m.license || '', sourceUrl: m.sourceUrl || null,
    });
    mediaId[key] = doc.id;
    return doc.id;
  };
  const freshMedia = count('media') === 0;
  if (freshMedia) {
    for (const [key, m] of Object.entries(landing.media)) addMedia(key, m);
    report.media = Object.keys(landing.media).length;
  }

  if (count('tenants') === 0) {
    const tenants = load('tenants.json');
    for (const t of tenants) {
      if (!catId[t.categorySlug]) throw new Error(`seed tenant "${t.name}": unknown category ${t.categorySlug}`);
      const floors = (t.floors || []).map((k) => {
        if (!floorId[k]) throw new Error(`seed tenant "${t.name}": unknown floor ${k}`);
        return floorId[k];
      });
      // A bare file name is one of the old site's logos; a path is a logo the centre sent itself.
      const logo = !freshMedia || !t.logoFile ? null
        : t.logoFile.includes('/')
          ? addMedia(`logo:${t.slug}`, { file: t.logoFile, decorative: true, credit: 'Tbilisi Central', license: landing.clientLogoNote })
          : addMedia(`logo:${t.slug}`, { file: `logos/${t.logoFile}`, decorative: true, license: landing.logoNote, sourceUrl: `https://tbilisicentral.ge/static/brands/images/${t.logoFile}` });
      if (logo) report.media += 1;
      make('tenants', {
        slug: t.slug || undefined, tagline: t.tagline || {}, publicNote: t.publicNote || {}, floorPublicNote: t.floorPublicNote || {},
        phoneLabel: t.phoneLabel || {}, website: t.website || null, logo,
        name: t.name, localName: t.localName || {}, aliases: t.aliases || [], category: catId[t.categorySlug],
        lifecycle: t.lifecycle || 'open', floors, floorsBasis: t.floorsBasis || null, floorsNote: t.floorsNote || '',
        hoursMode: t.hoursMode || 'unknown', customWeekly: t.customWeekly || [], hoursBasis: t.hoursBasis || null, hoursNote: t.hoursNote || '',
        phone: t.phone || '', email: t.email || null, contactBasis: t.contactBasis || null, contactNote: t.contactNote || '',
        verification: {
          verified: t.verified === true, verifiedOn: t.verifiedOn || null, basis: t.basis || null,
          sourceNote: t.sourceNote || '', reviewOn: t.reviewOn || null, researchNotes: t.researchNotes || '',
        },
      });
    }
    report.tenants = tenants.length;
  }

  if (count('galleries') === 0) {
    const albums = load('albums.json');
    for (const a of albums) {
      make('galleries', {
        title: { ka: a.titleKa, en: a.titleEn }, kind: a.kind, items: [],
        legacyTitleEn: a.legacyTitleEn || '', internalNote: a.internalNote || '',
      });
    }
    report.galleries = albums.length;
  }

  // The landing page: the album its gallery shows, then the page's own record.
  if (freshMedia && !hasGlobal('home')) {
    const id = (key) => {
      if (!mediaId[key]) throw new Error(`seed landing: unknown photo "${key}"`);
      return mediaId[key];
    };
    const a = landing.album;
    const album = make('galleries', { title: a.title, slug: a.slug, kind: a.kind, cover: id(a.cover), items: a.items.map((k) => ({ media: id(k), caption: {} })), internalNote: a.internalNote });
    content.publish('galleries', album.id, SYSTEM);
    const h = landing.home;
    const scene = (g) => ({ ...g, image: id(g.image), ...(g.foreground ? { foreground: id(g.foreground) } : {}) });
    content.saveGlobal('home', {
      ...h,
      centre: scene(h.centre), square: scene(h.square), shops: scene(h.shops), station: scene(h.station), history: scene(h.history),
      categoryShortcuts: h.categoryShortcuts.map((c) => ({ ...c, category: catId[c.category], image: id(c.image) })),
      menuImages: h.menuImages.map(id), originalPhoto: id(h.originalPhoto), galleryAlbum: album.id,
    }, SYSTEM);
    report.home = 1;
  }

  content.reindex();
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = openDb();
  const report = seed(db, config);
  db.close();
  const parts = Object.entries(report).map(([k, v]) => `${k}: ${v}`);
  console.log(parts.length ? `Seeded ${parts.join(', ')}` : 'Nothing to seed: the database already has content.');
}
