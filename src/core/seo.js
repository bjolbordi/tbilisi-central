// SEO building blocks: page metadata, hreflang sets, JSON-LD, sitemap, robots.
// Pure functions over already-public data. Structured data is produced only
// from facts that passed the verification gate (the callers decide that and
// simply leave unverified facts out of what they pass in).

import { isBlank } from './fields.js';

const OG_LOCALE = { ka: 'ka_GE', en: 'en_GB', ru: 'ru_RU' };
const DAY_URL = {
  mon: 'https://schema.org/Monday', tue: 'https://schema.org/Tuesday', wed: 'https://schema.org/Wednesday',
  thu: 'https://schema.org/Thursday', fri: 'https://schema.org/Friday', sat: 'https://schema.org/Saturday',
  sun: 'https://schema.org/Sunday',
};
const SCOPE_TYPE = { shop: 'Store', food: 'FoodEstablishment', service: 'LocalBusiness', hotel: 'Hotel' };

export function clip(text, max) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if ([...s].length <= max) return s;
  const cut = [...s].slice(0, max - 1).join('');
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.-]+$/, '') + '…';
}

// One URL per language the page exists in, each listing all of them, plus x-default.
export function alternates(siteUrl, routeFn, locales, defaultLocale) {
  const out = {};
  for (const l of locales) out[l] = siteUrl + routeFn(l);
  const fallback = locales.includes(defaultLocale) ? defaultLocale : locales[0];
  if (fallback) out['x-default'] = siteUrl + routeFn(fallback);
  return out;
}

export function buildMeta({ siteUrl, locale, locales, defaultLocale, routeFn, title, description, siteName, noindex = false, image = null, type = 'website' }) {
  const fullTitle = isBlank(title) || title === siteName ? siteName : `${title} | ${siteName}`;
  const canonical = siteUrl + routeFn(locale);
  return {
    title: fullTitle,
    description: clip(description, 160),
    canonical,
    alternates: noindex ? {} : alternates(siteUrl, routeFn, locales, defaultLocale),
    robots: noindex ? 'noindex, nofollow' : 'index, follow',
    og: {
      type, title: fullTitle, description: clip(description, 200), url: canonical,
      siteName, locale: OG_LOCALE[locale] || locale, image,
    },
  };
}

const closeTime = (c) => (c === '24:00' ? '23:59' : c);

// Weekly rows and current or future dated exceptions as schema.org OpeningHoursSpecification.
// A closed day is written the way Google documents it: opens and closes at 00:00.
export function openingHoursSpec(schedule, today) {
  if (!schedule) return [];
  const out = [];
  for (const row of schedule.weekly || []) {
    if (!DAY_URL[row.day]) continue;
    if (row.closed || !(row.intervals || []).length) {
      if (row.closed) out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAY_URL[row.day], opens: '00:00', closes: '00:00' });
      continue;
    }
    for (const iv of row.intervals) {
      out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAY_URL[row.day], opens: iv.open, closes: closeTime(iv.close) });
    }
  }
  for (const ex of schedule.exceptions || []) {
    const to = ex.dateTo || ex.dateFrom;
    if (!ex.dateFrom || (today && to < today)) continue;
    const base = { '@type': 'OpeningHoursSpecification', validFrom: ex.dateFrom, validThrough: to };
    if (ex.closed || !(ex.intervals || []).length) out.push({ ...base, opens: '00:00', closes: '00:00' });
    else for (const iv of ex.intervals) out.push({ ...base, opens: iv.open, closes: closeTime(iv.close) });
  }
  return out;
}

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => !(v == null || v === '' || (Array.isArray(v) && !v.length))));

export const venueId = (siteUrl) => `${siteUrl}/#venue`;

// `schedule` must be passed only when the centre's hours are verified.
export function venueJsonLd({ siteUrl, url, venue, schedule = null, today }) {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'ShoppingCenter',
    '@id': venueId(siteUrl),
    name: venue.name,
    url,
    address: isBlank(venue.address) ? null : { '@type': 'PostalAddress', streetAddress: venue.address, addressLocality: 'Tbilisi', addressCountry: 'GE' },
    geo: venue.geo ? { '@type': 'GeoCoordinates', latitude: venue.geo.lat, longitude: venue.geo.lng } : null,
    telephone: venue.phones?.find((p) => p.kind !== 'short')?.number,
    email: venue.emails?.[0]?.address,
    sameAs: [venue.facebookUrl, venue.instagramUrl].filter(Boolean),
    hasMap: venue.mapsUrl,
    openingHoursSpecification: openingHoursSpec(schedule, today),
  });
}

// `tenant` is the public DTO: hours are present there only when their own basis is sufficient.
export function tenantJsonLd({ siteUrl, url, tenant, today }) {
  return compact({
    '@context': 'https://schema.org',
    '@type': SCOPE_TYPE[tenant.category?.scope] || 'LocalBusiness',
    '@id': `${url}#tenant`,
    name: tenant.displayName,
    alternateName: tenant.displayName !== tenant.name ? tenant.name : null,
    url,
    description: clip(tenant.description, 300),
    logo: tenant.logo?.url ? siteUrl + tenant.logo.url : null,
    telephone: tenant.contacts?.phone,
    sameAs: [tenant.contacts?.website, tenant.contacts?.instagram, tenant.contacts?.facebook].filter(Boolean),
    containedInPlace: { '@id': venueId(siteUrl) },
    openingHoursSpecification: tenant.hours?.schedule ? openingHoursSpec(tenant.hours.schedule, today) : [],
  });
}

export function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  };
}

export function websiteJsonLd({ siteUrl, name, locale }) {
  return { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${siteUrl}/#website`, url: siteUrl + '/', name, inLanguage: locale };
}

export function eventJsonLd({ siteUrl, url, post }) {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: post.title,
    startDate: post.date,
    endDate: post.endDate || post.date,
    url,
    description: clip(post.body, 300),
    image: post.cover?.url ? siteUrl + post.cover.url : null,
    location: { '@id': venueId(siteUrl) },
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  });
}

const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

// entries: [{ loc, lastmod, alternates: { ka: url, en: url, 'x-default': url } }]
export function sitemapXml(entries) {
  const rows = entries.map((e) => {
    const links = Object.entries(e.alternates || {})
      .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${xml(lang)}" href="${xml(href)}"/>`).join('\n');
    return `  <url>\n    <loc>${xml(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${xml(e.lastmod.slice(0, 10))}</lastmod>` : ''}${links ? '\n' + links : ''}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`;
}

export function robotsTxt(siteUrl, { blockAll = false } = {}) {
  if (blockAll) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

// What an editor should fix for search engines, per language. Codes only; the admin words them.
export function seoHealth({ title, description, noindex, locales }) {
  const out = [];
  for (const loc of locales) {
    const t = title?.[loc] || '';
    const d = description?.[loc] || '';
    if (isBlank(t)) continue;
    if ([...t].length > 60) out.push({ code: 'titleLong', locale: loc, level: 'warning' });
    if (isBlank(d)) out.push({ code: 'descMissing', locale: loc, level: 'warning' });
    else if ([...d].length < 70) out.push({ code: 'descShort', locale: loc, level: 'info' });
    else if ([...d].length > 160) out.push({ code: 'descLong', locale: loc, level: 'warning' });
  }
  if (noindex) out.push({ code: 'noindexOn', level: 'warning' });
  return out;
}
