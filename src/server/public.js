// What the visitor site may read. Every answer here is built from the
// published copy of a record, after the verification gate, with internal
// fields removed. Nothing in this file writes, except the contact form.

import { collections, globals, HEADER_FORM_DEFAULT, HEADER_FORMS, MENU_FORM_DEFAULT, MENU_FORMS, routes, SCENE_FORM_DEFAULT, SCENE_FORMS, TOUR_DEFAULT } from '../schema/schema.js';
import { makeS, stringsFor } from '../core/strings.js';
import { scheduleLines, upcomingExceptions, formatExceptionLine, hasAnyHours } from '../core/hours.js';
import { isBasisPublishable, noticeIsLive, postIsCurrent, normalizePhone } from '../core/rules.js';
import { availableLocales, displayName, isBlank } from '../core/fields.js';
import { ftsQuery, searchKeys, sortKey, queryForms, fold } from '../core/translit.js';
import * as seo from '../core/seo.js';
import { HttpError, SYSTEM, whole } from './content.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function formatPhone(number) {
  const s = String(number ?? '');
  let m = /^\+99532(\d)(\d{2})(\d{2})(\d{2})$/.exec(s);
  if (m) return `+995 32 ${m[1]} ${m[2]} ${m[3]} ${m[4]}`;
  m = /^\+995(5\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s);
  if (m) return `+995 ${m[1]} ${m[2]} ${m[3]} ${m[4]}`;
  return s;
}

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => !(v == null || v === '')));

export class Public {
  constructor(content, cfg) {
    this.c = content;
    this.db = content.db;
    this.cfg = cfg;
    this.i18n = { locales: cfg.locales, defaultLocale: cfg.defaultLocale };
    this.cache = new Map();
    this.cacheKey = '';
    this.hits = new Map();
  }

  locale(value) {
    return this.cfg.locales.includes(value) ? value : this.cfg.defaultLocale;
  }

  // Answers are kept until anything is written or the calendar day changes.
  memo(key, fn) {
    const stamp = `${this.c.revision()}|${this.c.today()}`;
    if (stamp !== this.cacheKey) {
      this.cache.clear();
      this.cacheKey = stamp;
    }
    if (!this.cache.has(key)) this.cache.set(key, fn());
    return this.cache.get(key);
  }

  rows(collection, preview = false) {
    const sql = preview
      ? 'SELECT id, data AS doc, updated_at, published_at FROM docs WHERE collection = ? AND deleted_at IS NULL'
      : "SELECT id, published AS doc, updated_at, published_at FROM docs WHERE collection = ? AND deleted_at IS NULL AND is_public = 1 AND status = 'published'";
    return this.memo(`rows:${collection}:${preview}`, () =>
      this.db.prepare(sql).all(collection).map((r) => ({ id: r.id, updatedAt: r.updated_at, publishedAt: r.published_at, d: JSON.parse(r.doc) })));
  }

  byId(collection, preview = false) {
    return this.memo(`byId:${collection}:${preview}`, () => new Map(this.rows(collection, preview).map((r) => [r.id, r])));
  }

  mediaData(id) {
    if (!id) return null;
    const all = this.memo('media', () => new Map(
      this.db.prepare("SELECT id, data FROM docs WHERE collection = 'media' AND deleted_at IS NULL").all().map((r) => [r.id, JSON.parse(r.data)])));
    return all.get(id) || null;
  }

  media(id, locale) {
    const m = this.mediaData(id);
    if (!m) return null;
    return clean({
      url: m.url, width: m.width, height: m.height, mime: m.mime,
      alt: m.decorative ? '' : m.alt?.[locale] || '',
      caption: m.caption?.[locale] || '', credit: m.credit, year: m.year, isArchive: m.isArchive || undefined,
    });
  }

  // A record as the site sees it in one language: internal fields dropped, one text per field.
  project(fields, data, locale) {
    const out = {};
    for (const f of fields) {
      if (f.adminOnly || f.searchOnly) continue;
      const v = data?.[f.name];
      if (f.type === 'group') out[f.name] = this.project(f.fields, v || {}, locale);
      else if (f.type === 'array') out[f.name] = (v || []).map((it) => ({ id: it.id, ...this.project(f.fields, it, locale) }));
      else if (f.type === 'blocks') {
        out[f.name] = (v || []).filter((it) => f.blocks[it.blockType])
          .map((it) => ({ id: it.id, blockType: it.blockType, ...this.project(f.blocks[it.blockType].fields, it, locale) }));
      } else if (f.localized) out[f.name] = v?.[locale] || '';
      else if (f.type === 'media') out[f.name] = f.many ? (v || []).map((id) => this.media(id, locale)).filter(Boolean) : this.media(v, locale);
      else out[f.name] = v ?? null;
    }
    return out;
  }

  // ------------------------------------------------------------------ hours

  publicSchedule(data, locale) {
    return {
      weekly: data.weekly || [],
      exceptions: (data.exceptions || []).map((e) => ({
        dateFrom: e.dateFrom, dateTo: e.dateTo || e.dateFrom, closed: !!e.closed,
        intervals: e.closed ? [] : e.intervals || [], reason: e.reason?.[locale] || '',
      })),
    };
  }

  scheduleVerified(data) {
    const v = data?.verification || {};
    return v.verified === true && isBasisPublishable(v.basis, this.c.settings());
  }

  defaultSchedule() {
    return this.rows('schedules').find((r) => r.d.isDefault) || null;
  }

  hoursBlock(schedule, verified, locale) {
    const S = makeS(locale, this.c.getStrings());
    return {
      verified,
      schedule,
      lines: scheduleLines(schedule, S),
      upcoming: upcomingExceptions(schedule, new Date(), this.cfg.timezone).map((e) => ({
        dateFrom: e.dateFrom, dateTo: e.dateTo, isToday: e.isToday, text: formatExceptionLine(e, S, locale),
      })),
    };
  }

  centreHours(locale) {
    const row = this.defaultSchedule();
    const settings = this.c.settings();
    if (!row || !hasAnyHours(row.d)) return null;
    const verified = this.scheduleVerified(row.d);
    if (!verified && !settings.showUnverifiedHours) return null;
    return this.hoursBlock(this.publicSchedule(row.d, locale), verified, locale);
  }

  tenantHours(d, locale) {
    const settings = this.c.settings();
    if (d.hoursMode === 'unknown' || !d.hoursMode) return { mode: 'unknown' };
    let verified = isBasisPublishable(d.hoursBasis, settings);
    let source = null;
    if (d.hoursMode === 'inherit') {
      source = this.defaultSchedule()?.d;
      verified = verified && this.scheduleVerified(source);
    } else if (d.hoursMode === 'schedule') {
      source = this.byId('schedules').get(d.schedule)?.d;
      verified = verified && this.scheduleVerified(source);
    } else if (d.hoursMode === 'custom') {
      source = { weekly: d.customWeekly, exceptions: [] };
    }
    if (!source || !hasAnyHours(source)) return { mode: 'unknown' };
    if (!verified && !settings.showUnverifiedHours) return { mode: 'unknown' };
    return { mode: d.hoursMode, ...this.hoursBlock(this.publicSchedule(source, locale), verified, locale) };
  }

  // ---------------------------------------------------------------- lookups

  categoryDTO(row, locale) {
    return { id: row.id, slug: row.d.slug, name: row.d.name?.[locale] || '', scope: row.d.scope, icon: row.d.icon || null, order: row.d.order ?? 0 };
  }

  floorDTO(row, locale) {
    return { key: row.d.key, label: row.d.shortLabel || '', name: row.d.name?.[locale] || '', order: row.d.levelIndex ?? 0 };
  }

  floorsVisible() {
    return this.c.settings().showFloorLabels === true;
  }

  // ---------------------------------------------------------------- tenants

  tenantDTO(row, locale, { detail = false, preview = false } = {}) {
    const d = row.d;
    const settings = this.c.settings();
    const def = collections.tenants;
    const cat = this.byId('categories').get(d.category);
    // On the public site a floor needs both the site-wide switch and a sufficient basis of its own.
    // A preview shows it regardless, labelled as the floor on the centre's map.
    const floorsOk = preview || (this.floorsVisible() && isBasisPublishable(d.floorsBasis, settings));
    const floors = floorsOk ? (d.floors || []).map((id) => this.byId('floors').get(id)).filter(Boolean).map((f) => this.floorDTO(f, locale)) : [];
    const shown = displayName(def, d, locale, this.i18n);
    const out = {
      id: row.id, slug: d.slug, name: d.name, displayName: shown, url: routes.tenants(locale, d.slug),
      category: cat ? this.categoryDTO(cat, locale) : null,
      lifecycle: d.lifecycle || 'open',
      openingDate: d.lifecycle === 'comingSoon' ? d.openingDate || null : null,
      openingDatePrecision: d.lifecycle === 'comingSoon' ? d.openingDatePrecision || 'day' : null,
      featured: !!d.featured,
      floors: floors.sort((a, b) => a.order - b.order),
      hours: this.tenantHours(d, locale),
      logo: this.media(d.logo, locale),
      description: d.description?.[locale] || '',
    };
    if (detail) {
      // A branch phone or email is a fact of its own, with its own source.
      const contactOk = preview || isBasisPublishable(d.contactBasis, settings);
      out.contacts = clean({
        phone: contactOk ? d.phone || null : null, phoneDisplay: contactOk && d.phone ? formatPhone(d.phone) : null,
        email: contactOk ? d.email : null, website: d.website, instagram: d.instagram, facebook: d.facebook,
      });
      out.gallery = (d.gallery || []).map((id) => this.media(id, locale)).filter(Boolean);
      out.seo = { title: d.seo?.title?.[locale] || '', description: d.seo?.description?.[locale] || '', noindex: !!d.seo?.noindex };
      out.updatedAt = row.publishedAt || row.updatedAt;
    }
    if (preview) {
      const v = d.verification || {};
      out.preview = { verified: v.verified === true, publishable: v.verified === true && isBasisPublishable(v.basis, settings) };
    }
    return out;
  }

  tenantList(locale, preview = false) {
    return this.memo(`tenants:${locale}:${preview}`, () =>
      this.rows('tenants', preview)
        .filter((r) => r.d.slug && r.d.lifecycle !== 'closed')
        .map((r) => this.tenantDTO(r, locale, { preview }))
        .sort((a, b) => (sortKey(locale, a.displayName) < sortKey(locale, b.displayName) ? -1 : 1)));
  }

  tenants(locale, { category = '', scope = '', floor = '', featured = '', q = '', page = 1, limit = 200, preview = false } = {}) {
    let items = this.tenantList(locale, preview);
    if (category) items = items.filter((t) => t.category?.slug === category);
    if (scope) items = items.filter((t) => t.category?.scope === scope);
    if (floor && this.floorsVisible()) items = items.filter((t) => t.floors.some((f) => f.key === floor));
    if (featured === '1') items = items.filter((t) => t.featured);
    const match = ftsQuery(q);
    if (match) {
      const scopeName = preview ? 'admin' : locale;
      const ids = new Set(this.db.prepare("SELECT ref FROM search WHERE search MATCH ? AND scope = ? AND collection = 'tenants'").all(match, scopeName).map((r) => r.ref));
      items = items.filter((t) => ids.has(t.id));
    }
    const lim = whole(limit, 200, 1, 500);
    const pg = whole(page, 1, 1, 1000000);
    const settings = this.c.settings();
    const S = makeS(locale, this.c.getStrings());
    return {
      total: items.length, page: pg, limit: lim,
      items: items.slice((pg - 1) * lim, pg * lim),
      shortcut: q ? this.shortcutFor(locale, q) : null,
      emptyMessage: items.length ? null : S(settings.directoryComplete ? 'directory.empty' : 'directory.emptyIncomplete'),
      ...(preview ? { preview: true } : {}),
    };
  }

  tenant(locale, slug, preview = false) {
    const row = this.rows('tenants', preview).find((r) => r.d.slug === slug);
    if (!row || row.d.lifecycle === 'closed') throw new HttpError(404, 'notFound');
    return { ...this.tenantDTO(row, locale, { detail: true, preview }), ...(preview ? { previewMode: true } : {}) };
  }

  categories(locale, preview = false) {
    const counts = new Map();
    for (const t of this.tenantList(locale, preview)) if (t.category) counts.set(t.category.id, (counts.get(t.category.id) || 0) + 1);
    return this.rows('categories')
      .filter((r) => !isBlank(r.d.name?.[locale]))
      .map((r) => ({ ...this.categoryDTO(r, locale), count: counts.get(r.id) || 0, url: routes.category(locale, r.d.slug) }))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, locale));
  }

  floors(locale) {
    if (!this.floorsVisible()) return [];
    return this.rows('floors').map((r) => this.floorDTO(r, locale)).sort((a, b) => a.order - b.order);
  }

  // ---------------------------------------------------------------- notices

  notices(locale, placement = '') {
    const today = this.c.today();
    return this.rows('notices')
      .filter((r) => noticeIsLive(r.d, today) && !isBlank(r.d.text?.[locale]))
      .filter((r) => !placement || (r.d.placements || []).includes(placement))
      .map((r) => clean({
        id: r.id, kind: r.d.kind, placements: r.d.placements || [], text: r.d.text[locale],
        shortText: r.d.shortText?.[locale] || '', link: r.d.link, sourceLine: r.d.sourceLine?.[locale] || '',
        startAt: r.d.startAt, endAt: r.d.endAt, priority: r.d.priority ?? 0,
      }))
      .sort((a, b) => (b.kind === 'critical') - (a.kind === 'critical') || (b.priority || 0) - (a.priority || 0));
  }

  // ------------------------------------------------------------------ posts

  postDTO(row, locale, detail = false) {
    const d = row.d;
    const out = clean({
      id: row.id, slug: d.slug, type: d.type, title: d.title?.[locale] || '', date: d.date, endDate: d.endDate,
      excerpt: seo.clip(d.body?.[locale] || '', 200), cover: this.media(d.cover, locale), url: routes.posts(locale, d.slug),
    });
    out.current = postIsCurrent(d, this.c.today(), this.c.settings());
    if (detail) {
      out.body = d.body?.[locale] || '';
      const t = d.relatedTenant ? this.byId('tenants').get(d.relatedTenant) : null;
      out.relatedTenant = t ? { slug: t.d.slug, displayName: displayName(collections.tenants, t.d, locale, this.i18n), url: routes.tenants(locale, t.d.slug) } : null;
      out.seo = { title: d.seo?.title?.[locale] || '', description: d.seo?.description?.[locale] || '', noindex: !!d.seo?.noindex };
      out.updatedAt = row.publishedAt || row.updatedAt;
    }
    return out;
  }

  posts(locale, { type = '', current = '', limit = 50 } = {}) {
    let items = this.rows('posts')
      .filter((r) => r.d.slug && availableLocales(collections.posts, r.d, this.i18n).includes(locale))
      .map((r) => this.postDTO(r, locale))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    if (type) items = items.filter((p) => p.type === type);
    if (current === '1') items = items.filter((p) => p.current);
    return { total: items.length, items: items.slice(0, whole(limit, 50, 1, 200)) };
  }

  post(locale, slug) {
    const row = this.rows('posts').find((r) => r.d.slug === slug);
    if (!row || !availableLocales(collections.posts, row.d, this.i18n).includes(locale)) throw new HttpError(404, 'notFound');
    return this.postDTO(row, locale, true);
  }

  // -------------------------------------------------------------- galleries

  galleryItems(d, locale) {
    return (d.items || []).map((it) => {
      const m = this.media(it.media, locale);
      return m ? { ...m, caption: it.caption?.[locale] || m.caption || '' } : null;
    }).filter(Boolean);
  }

  galleries(locale, kind = '') {
    return this.rows('galleries')
      .filter((r) => r.d.slug && !isBlank(r.d.title?.[locale]) && (!kind || r.d.kind === kind))
      .map((r) => {
        const items = this.galleryItems(r.d, locale);
        return { id: r.id, slug: r.d.slug, title: r.d.title[locale], kind: r.d.kind, count: items.length, cover: this.media(r.d.cover, locale) || items[0] || null, url: routes.galleries(locale, r.d.slug) };
      })
      .filter((g) => g.count > 0)
      .sort((a, b) => a.title.localeCompare(b.title, locale));
  }

  gallery(locale, slug) {
    const row = this.rows('galleries').find((r) => r.d.slug === slug);
    if (!row || isBlank(row.d.title?.[locale])) throw new HttpError(404, 'notFound');
    const items = this.galleryItems(row.d, locale);
    if (!items.length) throw new HttpError(404, 'notFound');
    return {
      id: row.id, slug, title: row.d.title[locale], kind: row.d.kind, items, cover: this.media(row.d.cover, locale) || items[0],
      seo: { title: row.d.seo?.title?.[locale] || '', description: row.d.seo?.description?.[locale] || '', noindex: !!row.d.seo?.noindex },
      updatedAt: row.publishedAt || row.updatedAt,
    };
  }

  // ------------------------------------------------------------------ pages

  page(locale, slug) {
    const row = this.rows('pages').find((r) => r.d.slug === slug);
    if (!row || isBlank(row.d.title?.[locale])) throw new HttpError(404, 'notFound');
    const p = this.project(collections.pages.fields, row.d, locale);
    return { id: row.id, ...p, url: routes.pages(locale, slug), updatedAt: row.publishedAt || row.updatedAt };
  }

  // ------------------------------------------------------------------- site

  venue(locale) {
    const v = this.c.getGlobal('venue');
    const p = this.project(globals.venue.fields, v, locale);
    const floor = this.floorsVisible() && v.railway?.ticketOfficeFloor ? this.byId('floors').get(v.railway.ticketOfficeFloor) : null;
    const ver = v.verification || {};
    return {
      name: p.name, address: p.address, street: p.street, city: p.city, postalCode: p.postalCode || '', about: p.about, metro: p.metro,
      geo: v.lat != null && v.lng != null ? { lat: v.lat, lng: v.lng } : null,
      phones: p.phones.map((x) => ({ label: x.label, number: x.number, kind: x.kind || 'full', display: x.kind === 'short' ? x.number : formatPhone(x.number) })),
      emails: p.emails.map((x) => ({ label: x.label, address: x.address })),
      facebookUrl: p.facebookUrl, instagramUrl: p.instagramUrl, mapsUrl: p.mapsUrl,
      railway: {
        ...p.railway,
        phoneDisplay: p.railway.phone ? formatPhone(p.railway.phone) : null,
        ticketOfficeFloor: floor ? this.floorDTO(floor, locale) : null,
      },
      verified: ver.verified === true && isBasisPublishable(ver.basis, this.c.settings()),
    };
  }

  directoryUpdatedOn(preview = false) {
    const settings = this.c.settings();
    if (settings.directoryReviewedOn) return settings.directoryReviewedOn;
    const dates = this.rows('tenants', preview).map((r) => r.d.verification?.verifiedOn).filter(Boolean).sort();
    return dates[0] || null;
  }

  site(locale, preview = false) {
    return this.memo(`site:${locale}:${preview}`, () => {
      const settings = this.c.settings();
      const nav = this.project(globals.navigation.fields, this.c.getGlobal('navigation'), locale);
      const tenants = this.tenantList(locale, preview);
      return {
        locale, locales: this.cfg.locales, defaultLocale: this.cfg.defaultLocale, timezone: this.cfg.timezone,
        revision: this.c.revision(), today: this.c.today(), siteUrl: this.cfg.siteUrl,
        name: settings.siteName?.[locale] || '', tagline: settings.tagline?.[locale] || '',
        flags: {
          showFloorLabels: this.floorsVisible(),
          directoryComplete: settings.directoryComplete === true,
          newsVisible: this.posts(locale, { current: '1' }).total > 0,
          galleryVisible: this.galleries(locale).length > 0,
        },
        directory: { count: tenants.length, updatedOn: this.directoryUpdatedOn(preview) },
        venue: this.venue(locale),
        hours: this.centreHours(locale),
        navigation: nav,
        notices: this.notices(locale),
        categories: this.categories(locale, preview),
        floors: this.floors(locale),
        searchShortcuts: this.shortcuts(locale),
        contactTopics: (settings.contactTopics || []).map((t) => ({ key: t.key, label: t.label?.[locale] || '' })).filter((t) => t.label),
        strings: stringsFor(locale, this.c.getStrings()),
        ...(preview ? { preview: true } : {}),
      };
    });
  }

  // ---------------------------------------------------------------- landing

  // Is the site on its real address and showing only confirmed records? Only then may search engines index it.
  indexable() {
    const local = /\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(this.cfg.siteUrl);
    return !local && !this.cfg.publicPreview;
  }

  pic(id, locale) {
    const m = this.media(id, locale);
    if (!m) return null;
    return clean({ src: m.url, w: m.width, h: m.height, alt: m.alt || '', caption: m.caption || '', credit: m.credit || '' });
  }

  // "10:00"/"22:00" when every day of the week has the same single interval, else null.
  uniformDay(schedule) {
    const rows = schedule?.weekly || [];
    if (rows.length !== 7 || rows.some((r) => r.closed || (r.intervals || []).length !== 1)) return null;
    const { open, close } = rows[0].intervals[0];
    return rows.every((r) => r.intervals[0].open === open && r.intervals[0].close === close) ? { open, close } : null;
  }

  // What the shop search on the page looks through: the words as written, then the same words
  // without accents and in the other script, so "zumeri" finds "ზუმერი".
  haystack(words) {
    const phrase = words.join(' ').toLowerCase();
    const extra = [...new Set(`${fold(words.join(' '))} ${searchKeys(words)}`.split(/\s+/))].filter((k) => k && !phrase.includes(k));
    return `${phrase} ${extra.join(' ')}`.trim();
  }

  landingTenant(row, locale, preview, S) {
    const d = row.d;
    const settings = this.c.settings();
    const dto = this.tenantDTO(row, locale, { detail: true, preview });
    const v = d.verification || {};
    const confirmed = v.verified === true && isBasisPublishable(v.basis, settings);
    const floor = dto.floors.map((f) => f.label).filter(Boolean).join(', ');
    let hours = '';
    if (dto.lifecycle === 'temporarilyClosed') hours = S('hours.temporarilyClosed');
    else if (dto.lifecycle === 'comingSoon') hours = S('hours.openingSoon');
    else if (dto.hours?.schedule) {
      const u = this.uniformDay(dto.hours.schedule);
      hours = u ? S('shop.hours', u) : (dto.hours.lines || []).join(' · ');
      // On the strict site the list says "confirmed by the centre", so hours that rest only on the
      // brand's own source say so on the card. (A preview carries that caveat once, above the list.)
      if (hours && dto.hours.verified === false && !preview) hours = S('shop.hoursBySource', { hours });
    }
    const phone = dto.contacts.phone || '';
    const short = /^\*?\d{3,5}$/.test(phone);
    const cat = d.category ? this.byId('categories').get(d.category)?.d : null;
    const words = [dto.displayName, d.name, ...Object.values(d.localName || {}), ...(d.aliases || []), d.tagline?.[locale] || '',
      d.keywords?.[locale] || '', cat?.name?.[locale] || '', cat?.keywords?.[locale] || ''].filter(Boolean);
    return clean({
      slug: dto.slug, title: dto.displayName, kind: d.tagline?.[locale] || '', category: dto.category?.slug || '',
      logo: dto.logo ? { src: dto.logo.url, alt: dto.logo.alt || '' } : null,
      floor: floor || null,
      note: (floor && d.floorPublicNote?.[locale]) || d.publicNote?.[locale] || (confirmed ? '' : S('shop.locationNote')),
      hours,
      phone: phone ? { href: 'tel:' + phone, label: `${d.phoneLabel?.[locale] || S(short ? 'shop.phoneHotline' : 'shop.phoneBranch')} · ${dto.contacts.phoneDisplay || phone}` } : null,
      email: dto.contacts.email || null, url: dto.contacts.website || null,
      confirmed,
      search: this.haystack(words),
    });
  }

  // Everything the landing page draws, in one language. The page itself holds no content of its own.
  landing(locale, preview = false) {
    return this.memo(`landing:${locale}:${preview}`, () => {
      const S = makeS(locale, this.c.getStrings());
      const settings = this.c.settings();
      const home = this.c.getGlobal('home');
      const v = this.venue(locale);
      const name = this.siteName(locale);
      const pic = (id) => this.pic(id, locale);
      const tr = (x) => x?.[locale] || '';
      const sceneKeys = ['centre', 'square', 'shops', 'station', 'history'];
      const scenePanel = { centre: 'contact', square: 'contact', shops: 'shops', station: 'rail', history: 'gallery' };
      const scenes = sceneKeys.map((key) => {
        const g = home[key] || {};
        return clean({
          key, panel: scenePanel[key], img: pic(g.image), fg: key === 'centre' ? pic(g.foreground)?.src : null,
          kicker: tr(g.kicker), title: tr(g.title), text: tr(g.text), action: tr(g.action), next: tr(g.next), label: tr(g.imageLabel),
        });
      });
      const tenants = this.rows('tenants', preview)
        .filter((r) => r.d.slug && r.d.lifecycle !== 'closed')
        .map((r) => this.landingTenant(r, locale, preview, S))
        .sort((a, b) => (sortKey(locale, a.title) < sortKey(locale, b.title) ? -1 : 1));
      const cats = this.categories(locale, preview);
      const album = home.galleryAlbum ? this.byId('galleries', preview).get(home.galleryAlbum) : null;
      const gallery = album ? this.galleryItems(album.d, locale).map((m) => clean({ src: m.url, w: m.width, h: m.height, alt: m.alt || '', caption: m.caption || m.alt || m.credit || '' })) : [];
      const centre = this.centreHours(locale);
      const u = centre ? this.uniformDay(centre.schedule) : null;
      const phone = v.phones.find((p) => p.kind !== 'short') || v.phones[0] || null;
      const title = (key) => `${S(key)} | ${name}`;
      const path = { home: routes.home(locale), shops: routes.directory(locale), rail: routes.station(locale), gallery: routes.gallery(locale), contact: routes.contact(locale) };
      const strings = stringsFor(locale, this.c.getStrings());
      return {
        lang: locale, revision: this.c.revision(), preview: preview || undefined, name,
        langs: this.cfg.locales.map((l) => ({ code: l, label: { ka: 'ქართული', en: 'English' }[l] || l, short: { ka: 'ქარ', en: 'ENG' }[l] || l.toUpperCase(), home: routes.home(l) })),
        path,
        titles: { home: this.homeTitle(locale), shops: title('page.shops.title'), rail: title('page.station.title'), gallery: title('page.gallery.title'), contact: title('page.contact.title') },
        t: Object.fromEntries(Object.entries(strings).filter(([k]) => /^(nav|ui|shops|shop|rail|contact|gallery|tour)\./.test(k))),
        venue: {
          name: v.name, address: v.address, street: v.street, city: v.city, postalCode: v.postalCode,
          phone: phone ? { number: phone.number, display: phone.display } : null,
          email: v.emails[0]?.address || null, facebookUrl: v.facebookUrl || null, instagramUrl: v.instagramUrl || null, mapUrl: v.mapsUrl || null,
          railway: clean({ operator: v.railway.operator, timetableUrl: v.railway.timetableUrl, ticketsUrl: v.railway.ticketsUrl, hotline: v.railway.hotline, email: v.railway.email }),
        },
        // `open` and `close` only while every day has the same hours.
        hours: centre ? { verified: centre.verified, text: u ? S('contact.hours', u) : centre.lines.join(' · '), ...(u ? { open: u.open, close: u.close } : {}) } : null,
        categories: cats.map((c) => ({ slug: c.slug, name: c.name, count: c.count })),
        tenants,
        directory: { total: tenants.length, complete: settings.directoryComplete === true, confirmedOnly: tenants.every((t) => t.confirmed) },
        scenes,
        shortcuts: (home.categoryShortcuts || []).map((sc) => {
          const cat = this.byId('categories').get(sc.category);
          return cat ? clean({ slug: cat.d.slug, label: tr(sc.label) || cat.d.name?.[locale] || '', img: pic(sc.image)?.src, icon: sc.icon || 'bag' }) : null;
        }).filter(Boolean),
        // An uploaded map wins over a typed address; with neither, the card shows no map link.
        centreMapUrl: pic(home.centreMapFile)?.src || home.centreMapUrl || null,
        timeline: (home.timeline || []).map((it) => ({ year: it.year, text: tr(it.text) })).filter((it) => it.year && it.text),
        gallery,
        // The place in the list says which entry a photo belongs to, so a missing one stays as a gap.
        menuPics: (home.menuImages || []).map((id) => pic(id)?.src || null),
        menuForm: MENU_FORMS.some((f) => f.value === home.menuForm) ? home.menuForm : MENU_FORM_DEFAULT,
        headerForm: HEADER_FORMS.some((f) => f.value === home.headerForm) ? home.headerForm : HEADER_FORM_DEFAULT,
        sceneForm: SCENE_FORMS.some((f) => f.value === home.sceneForm) ? home.sceneForm : SCENE_FORM_DEFAULT,
        // Someone looking at the preview can try the other forms from the menu itself.
        menuForms: preview ? MENU_FORMS.map((f) => ({ value: f.value, label: f[locale] || f.en })) : undefined,
        tour: home.tourEnabled !== false,
        // Which of the tours in web/tours/ the page loads (server/site.js reads this; the page itself does not).
        tourVersion: this.cfg.tour || home.tourVersion || TOUR_DEFAULT,
        credits: { intro: tr(home.creditsIntro), original: pic(home.originalPhoto)?.src || null,
          items: (home.credits || []).map((c) => ({ source: tr(c.source), license: tr(c.license) })).filter((c) => c.source) },
        notices: this.notices(locale).map((n) => ({ kind: n.kind, placements: n.placements, text: n.text, source: n.sourceLine || '', link: n.link || null })),
      };
    });
  }

  homeTitle(locale) {
    const settings = this.c.settings();
    const S = makeS(locale, this.c.getStrings());
    const t = settings.seoTitle?.[locale] || S('page.home.title');
    const name = this.siteName(locale);
    return !t || t === name ? name : `${t} | ${name}`;
  }

  // ----------------------------------------------------------------- search

  // Words that are not shops ("ticket", "train") and the section they belong to.
  shortcuts(locale) {
    return this.memo(`shortcuts:${locale}`, () => (this.c.settings().searchShortcuts || [])
      .map((s) => ({ target: s.target, text: s.text?.[locale] || '', keys: searchKeys(String(s.words?.[locale] || '').split(',')) }))
      .filter((s) => s.text && s.keys));
  }

  shortcutFor(locale, q) {
    const forms = String(q ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).flatMap((w) => queryForms(w)).filter((f) => f.length >= 3);
    if (!forms.length) return null;
    for (const s of this.shortcuts(locale)) {
      const keys = s.keys.split(' ');
      if (forms.some((f) => keys.some((k) => k.startsWith(f)))) return { target: s.target, text: s.text };
    }
    return null;
  }

  search(locale, q, limit = 20) {
    const match = ftsQuery(q);
    const settings = this.c.settings();
    const S = makeS(locale, this.c.getStrings());
    const empty = S(settings.directoryComplete ? 'directory.empty' : 'directory.emptyIncomplete');
    if (!match) return { q: String(q ?? ''), total: 0, items: [], shortcut: null, emptyMessage: null };
    const rows = this.db.prepare(`SELECT ref, collection, title FROM search WHERE search MATCH ? AND scope = ?
      ORDER BY bm25(search, 0, 0, 0, 5.0, 1.0) LIMIT ?`).all(match, locale, whole(limit, 20, 1, 50));
    const tenants = new Map(this.tenantList(locale).map((t) => [t.id, t]));
    const items = [];
    for (const r of rows) {
      if (r.collection === 'tenants') {
        const t = tenants.get(r.ref);
        if (t) items.push({ type: 'tenant', title: t.displayName, url: t.url, category: t.category?.name || '', logo: t.logo });
      } else if (r.collection === 'categories') {
        const c = this.byId('categories').get(r.ref);
        if (c) items.push({ type: 'category', title: r.title, url: routes.category(locale, c.d.slug) });
      } else if (['posts', 'pages', 'galleries'].includes(r.collection)) {
        const row = this.byId(r.collection).get(r.ref);
        if (!row || !row.d.slug) continue;
        if (r.collection === 'galleries' && !this.galleryItems(row.d, locale).length) continue;
        items.push({ type: r.collection.replace(/s$/, '').replace('gallerie', 'gallery'), title: r.title, url: routes[r.collection](locale, row.d.slug) });
      }
    }
    return { q: String(q), total: items.length, items, shortcut: this.shortcutFor(locale, q), emptyMessage: items.length ? null : empty };
  }

  // A compact list the site can search in the browser while a person types.
  // `keys` are the same folded and sound-coded words the server index uses.
  searchIndex(locale) {
    return this.memo(`sindex:${locale}`, () => {
      const data = this.byId('tenants');
      return {
        revision: this.c.revision(),
        items: this.tenantList(locale).map((t) => {
          const d = data.get(t.id).d;
          const cat = t.category ? this.byId('categories').get(t.category.id)?.d : null;
          return { slug: t.slug, name: t.displayName, category: t.category?.slug || null,
            keys: searchKeys([t.displayName, d.name, ...Object.values(d.localName || {}), ...(d.aliases || []),
              ...Object.values(d.keywords || {}), t.category?.name || '', cat?.keywords?.[locale] || '']) };
        }),
      };
    });
  }

  // -------------------------------------------------------------------- seo

  siteName(locale) {
    return this.c.settings().siteName?.[locale] || 'Tbilisi Central';
  }

  // The picture a shared link shows when the page has none of its own: the first scene of the home page.
  shareImage() {
    return this.mediaData((this.c.getGlobal('home').centre || {}).image)?.url || '/static/assets/commons/exterior-2010-1200.jpg';
  }

  meta(locale, routeFn, { title, description, noindex = false, image = null, type = 'website', locales = this.cfg.locales }) {
    const settings = this.c.settings();
    const meta = seo.buildMeta({
      siteUrl: this.cfg.siteUrl, locale, locales, defaultLocale: this.cfg.defaultLocale, routeFn, title,
      description: description || settings.seoDescription?.[locale] || settings.tagline?.[locale] || '',
      siteName: this.siteName(locale), noindex, image: this.cfg.siteUrl + (image || this.shareImage()), type,
    });
    // The other language versions of this address, for the language switch (kept even when the page is not indexed).
    meta.languages = Object.fromEntries(locales.map((l) => [l, routeFn(l)]));
    if (!this.indexable()) { meta.robots = 'noindex, nofollow'; meta.alternates = {}; }
    return meta;
  }

  venueLd(locale) {
    const v = this.venue(locale);
    if (!v.verified) return null;
    const h = this.centreHours(locale);
    return seo.venueJsonLd({
      siteUrl: this.cfg.siteUrl, url: this.cfg.siteUrl + routes.home(locale), venue: v,
      schedule: h?.verified ? h.schedule : null, today: this.c.today(),
    });
  }

  // Metadata and structured data for one public address, e.g. "/ka/shops/zoommer".
  seoFor(pathname, preview = false) {
    const parts = String(pathname || '/').split('/').filter(Boolean).map((s) => decodeURIComponent(s));
    const locale = parts[0];
    if (!this.cfg.locales.includes(locale)) throw new HttpError(404, 'notFound');
    const S = makeS(locale, this.c.getStrings());
    const site = this.cfg.siteUrl;
    const crumb = (name, url) => ({ name, url: site + url });
    const home = crumb(this.siteName(locale), routes.home(locale));
    const rest = parts.slice(1);
    const out = (meta, jsonLd, crumbs) => ({
      path: '/' + parts.join('/'), locale, meta,
      jsonLd: [...jsonLd.filter(Boolean), ...(crumbs.length > 1 ? [seo.breadcrumbJsonLd(crumbs)] : [])],
    });
    const settings = this.c.settings();

    if (rest.length === 0) {
      const scene = this.c.getGlobal('home').centre || {};
      const image = this.mediaData(scene.image)?.url || null;
      const meta = this.meta(locale, routes.home, { title: settings.seoTitle?.[locale] || S('page.home.title'), image });
      return out(meta, [seo.websiteJsonLd({ siteUrl: site, name: this.siteName(locale), locale }), this.venueLd(locale)], [home]);
    }
    const fixed = { shops: ['directory', 'page.shops.title', 'page.shops.description'], hours: ['hours', 'page.hours.title'], 'getting-here': ['gettingHere', 'page.gettingHere.title'],
      contact: ['contact', 'page.contact.title', 'page.contact.description'], news: ['news', 'page.news.title'],
      gallery: ['gallery', 'page.gallery.title', 'page.gallery.description'], station: ['station', 'page.station.title', 'page.station.description'] };
    if (rest.length === 1 && fixed[rest[0]]) {
      const [route, key, descKey] = fixed[rest[0]];
      const hidden = (route === 'news' && !this.posts(locale, { current: '1' }).total) || (route === 'gallery' && !this.landing(locale, preview).gallery.length);
      const meta = this.meta(locale, routes[route], { title: S(key), description: descKey ? S(descKey) : '', noindex: hidden });
      return out(meta, [route === 'hours' || route === 'contact' ? this.venueLd(locale) : null], [home, crumb(S(key), routes[route](locale))]);
    }
    if (rest[0] === 'shops' && rest[1] === 'category' && rest.length === 3) {
      const cat = this.categories(locale, preview).find((c) => c.slug === rest[2]);
      if (!cat) throw new HttpError(404, 'notFound');
      const fn = (l) => routes.category(l, cat.slug);
      const locs = this.cfg.locales.filter((l) => !isBlank(this.byId('categories').get(cat.id).d.name?.[l]));
      const meta = this.meta(locale, fn, { title: cat.name, description: S('page.category.description', { category: cat.name }), noindex: cat.count === 0, locales: locs });
      return out(meta, [], [home, crumb(S('page.shops.title'), routes.directory(locale)), crumb(cat.name, fn(locale))]);
    }
    if (rest[0] === 'shops' && rest.length === 2) {
      const t = this.tenant(locale, rest[1], preview);
      const row = this.rows('tenants', preview).find((r) => r.d.slug === rest[1]);
      const fn = (l) => routes.tenants(l, t.slug);
      const tagline = row.d.tagline?.[locale] || '';
      const meta = this.meta(locale, fn, {
        title: t.seo.title || t.displayName,
        description: t.seo.description || t.description || [t.displayName, tagline || t.category?.name, this.siteName(locale)].filter(Boolean).join(', '),
        noindex: t.seo.noindex, image: t.logo?.url || null,
      });
      // Structured data describes confirmed facts only: nothing is emitted for a record shown in preview.
      const v = row.d.verification || {};
      const confirmed = v.verified === true && isBasisPublishable(v.basis, settings);
      const ld = confirmed ? seo.tenantJsonLd({ siteUrl: site, url: site + fn(locale), tenant: { ...t, hours: t.hours?.verified ? t.hours : null }, today: this.c.today() }) : null;
      return out(meta, [ld], [home, crumb(S('page.shops.title'), routes.directory(locale)), crumb(t.displayName, fn(locale))]);
    }
    const docRoute = { news: 'posts', gallery: 'galleries' }[rest[0]];
    if (docRoute && rest.length === 2) {
      const doc = docRoute === 'posts' ? this.post(locale, rest[1]) : this.gallery(locale, rest[1]);
      const row = this.rows(docRoute).find((r) => r.d.slug === rest[1]);
      const fn = (l) => routes[docRoute](l, doc.slug);
      const listKey = docRoute === 'posts' ? 'page.news.title' : 'page.gallery.title';
      const meta = this.meta(locale, fn, {
        title: doc.seo.title || doc.title, description: doc.seo.description || doc.excerpt || '', noindex: doc.seo.noindex,
        image: doc.cover?.url || null, type: docRoute === 'posts' ? 'article' : 'website', locales: availableLocales(collections[docRoute], row.d, this.i18n),
      });
      const ld = docRoute === 'posts' && doc.type === 'event' ? seo.eventJsonLd({ siteUrl: site, url: site + fn(locale), post: doc }) : null;
      return out(meta, [ld], [home, crumb(S(listKey), routes[rest[0]](locale)), crumb(doc.title, fn(locale))]);
    }
    if (rest.length === 1) {
      const pg = this.page(locale, rest[0]);
      const row = this.rows('pages').find((r) => r.d.slug === rest[0]);
      const fn = (l) => routes.pages(l, pg.slug);
      const meta = this.meta(locale, fn, {
        title: pg.seo?.title || pg.title, description: pg.seo?.description || '', noindex: !!pg.seo?.noindex,
        locales: availableLocales(collections.pages, row.d, this.i18n),
      });
      return out(meta, [], [home, crumb(pg.title, fn(locale))]);
    }
    throw new HttpError(404, 'notFound');
  }

  sitemapEntries() {
    const site = this.cfg.siteUrl;
    const all = this.cfg.locales;
    const entries = [];
    const add = (fn, locales, lastmod = null) => {
      if (!locales.length) return;
      const alt = seo.alternates(site, fn, locales, this.cfg.defaultLocale);
      for (const l of locales) entries.push({ loc: site + fn(l), lastmod, alternates: alt });
    };
    // Only addresses the site really serves. News, pages and single albums have no page on the
    // landing yet, so they are left out until one exists.
    add(routes.home, all);
    add(routes.directory, all);
    add(routes.station, all);
    add(routes.contact, all);
    add(routes.gallery, all.filter((l) => this.landing(l).gallery.length));
    const usedCats = new Set(this.rows('tenants').filter((r) => r.d.lifecycle !== 'closed').map((r) => r.d.category));
    for (const r of this.rows('categories')) {
      if (r.d.slug && usedCats.has(r.id)) add((l) => routes.category(l, r.d.slug), all.filter((l) => !isBlank(r.d.name?.[l])), r.updatedAt);
    }
    for (const r of this.rows('tenants')) {
      if (r.d.slug && !r.d.seo?.noindex && r.d.lifecycle !== 'closed') add((l) => routes.tenants(l, r.d.slug), all, r.publishedAt || r.updatedAt);
    }
    return entries;
  }

  sitemap() {
    return this.memo('sitemap', () => seo.sitemapXml(this.sitemapEntries()));
  }

  robots() {
    // A site that is not on its real address yet stays out of search engines.
    return seo.robotsTxt(this.cfg.siteUrl, { blockAll: !this.indexable() });
  }

  redirectFor(pathname) {
    // Trailing slashes are cut by counting, not by a pattern: a pattern re-reads a long run of them again and again.
    if (typeof pathname !== 'string' || pathname.length > 2000) return null;
    let end = pathname.length;
    while (end > 1 && pathname.charCodeAt(end - 1) === 47) end--;
    const p = pathname.slice(0, end);
    const row = this.db.prepare("SELECT data FROM docs WHERE collection = 'redirects' AND slug = ? AND deleted_at IS NULL").get(p);
    if (!row) return null;
    const d = JSON.parse(row.data);
    return { to: d.to, code: d.code === '302' ? 302 : 301 };
  }

  // ---------------------------------------------------------------- contact

  submitContact(input, ip = '') {
    const now = Date.now();
    const recent = (this.hits.get(ip) || []).filter((t) => now - t < 600000);
    if (recent.length >= 5) throw new HttpError(429, 'tooManyRequests');
    const src = input && typeof input === 'object' ? input : {};
    // A filled hidden field means a bot: answer as if it worked, store nothing.
    if (!isBlank(src.website)) return { ok: true };
    // Only real text is text: an object or a list in its place counts as empty.
    const str = (v, max) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').trim().slice(0, max);
    const name = str(src.name, 80);
    const email = str(src.email, 200);
    const phoneRaw = str(src.phone, 40);
    const message = str(src.message, 2000);
    const topic = str(src.topic, 40);
    const errors = [];
    if (!name) errors.push({ path: 'name', code: 'required' });
    if (!email && !phoneRaw) errors.push({ path: 'email', code: 'emailOrPhoneRequired' });
    if (email && !EMAIL.test(email)) errors.push({ path: 'email', code: 'invalidEmail' });
    const phone = phoneRaw ? normalizePhone(phoneRaw) : '';
    if (phoneRaw && !phone) errors.push({ path: 'phone', code: 'invalidPhone' });
    const topics = (this.c.settings().contactTopics || []).map((t) => t.key);
    if (!topics.includes(topic)) errors.push({ path: 'topic', code: topics.length ? 'invalidOption' : 'required' });
    if ([...message].length < 5) errors.push({ path: 'message', code: 'required' });
    if (errors.length) throw new HttpError(422, 'invalid', { errors });
    recent.push(now);
    this.hits.set(ip, recent);
    while (this.hits.size > 5000) this.hits.delete(this.hits.keys().next().value);
    this.c.create('contacts', { name, email, phone: phone || '', topic, message, locale: this.locale(src.locale), state: 'new' }, SYSTEM, { system: true });
    return { ok: true };
  }
}
