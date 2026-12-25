import { createElement as h } from 'react';
import { Icon } from '../../../components/Icon.js';
import { t } from '../../../lib/i18n.js';
import { clip, seoHealth } from '/shared/seo.js';
import { slugify } from '/shared/translit.js';
import { slugSourceOf } from '../editorModel.js';
import { Panel } from './Panel.js';

// A bar that fills as a text nears its limit: amber while it is short, red once it is too long.
function Meter({ n, good, max }) {
  return h('div', { className: 'meter' }, h('i', { className: n > max ? 'is-bad' : n < good ? 'is-warn' : '', style: { width: `${Math.min(100, (n / max) * 100)}%` } }));
}

// How the page would look in a search result, with the lengths of its title and description.
function SearchResult({ title, description, url, siteName }) {
  const full = !title || title === siteName ? siteName : `${title} | ${siteName}`;
  const titleLength = [...full].length;
  const descLength = [...(description || '')].length;
  return h('div', { className: 'stack', style: { gap: '12px' } },
    h('div', { className: 'serp' },
      h('div', { className: 'serp-url' }, url),
      h('div', { className: 'serp-title' }, clip(full, 62)),
      h('div', { className: 'serp-desc' }, description ? clip(description, 160) : h('span', { className: 'muted' }, t('seo.descMissing')))),
    h('div', null, h('div', { className: 'muted', style: { fontSize: '12px' } }, t('seoTitleLen', { n: titleLength })), h(Meter, { n: titleLength, good: 20, max: 62 })),
    h('div', null, h('div', { className: 'muted', style: { fontSize: '12px' } }, t('seoDescLen', { n: descLength })), h(Meter, { n: descLength, good: 70, max: 160 })));
}

// The search-result preview for the content language on screen. It follows the form as it is
// typed, and falls back the way the site does: the SEO fields, else the record's own name and text.
//   route: the collection's address pattern    refs: names of related records (a tenant's category)
export function SeoPanel({ def, collection, data, doc, refs, locale, route, config }) {
  const dl = config.defaultLocale;
  const seo = data.seo || {};
  const name = data[def.titleField];
  const local = def.displayField ? data[def.displayField]?.[locale] : null;
  const own = local || (name && typeof name === 'object' ? name[locale] || '' : name || '');
  const siteName = (config.siteName && typeof config.siteName === 'object' ? config.siteName[locale] || config.siteName[dl] : config.siteName) || 'Tbilisi Central';
  const title = seo.title?.[locale] || own;
  const written = seo.description?.[locale] || data.description?.[locale] || data.excerpt?.[locale] || '';
  const description = written || (collection === 'tenants' && own ? [own, refs[data.category]?.title, siteName].filter(Boolean).join(', ') : '');
  const notes = own ? seoHealth({ title: { [locale]: title }, description: { [locale]: written }, noindex: !!seo.noindex, locales: [locale] }) : [];
  const path = route.replace('{locale}', locale).replace('{slug}', data.slug || slugify(slugSourceOf(def, data, dl)) || '');
  return h('div', null, h(Panel, { title: `${t('seoPreview')} · ${locale.toUpperCase()}` },
    own ? h(SearchResult, { title, description, url: config.siteUrl + path, siteName }) : h('p', { className: 'muted' }, t('seoNoLocale')),
    notes.length ? h('ul', { className: 'checklist', style: { marginTop: '12px' } }, notes.map((n, i) => h('li', { key: `${i}:${n.code}` },
      h('span', { className: n.level === 'info' ? 'ic-ok' : 'ic-warn' }, h(Icon, { name: n.level === 'info' ? 'info' : 'alert', size: 14 })),
      h('span', null, t(`seo.${n.code}`))))) : null,
    own && def.drafts && !doc.isPublic ? h('p', { className: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, t('seoNotLive')) : null));
}
