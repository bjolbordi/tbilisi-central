import { createElement as h } from 'react';
import { Pill } from '../../components/Pill.js';
import { Thumb } from '../media/Thumb.js';
import { t, getLang } from '../../lib/i18n.js';
import { relTime } from '../../lib/format.js';

// The photo library as a grid of cards. A card opens the photo's own page, where its
// description (alt text), year and credit are edited.
export function MediaGrid({ items }) {
  return h('div', { className: 'grid-media' }, items.map((it) => h('a', { key: it.id, className: 'media-card', href: `#/c/media/${it.id}`, style: { textDecoration: 'none' } },
    h(Thumb, { url: it.cols.url, alt: it.cols.alt?.ka || '' }),
    it.cols.isArchive ? h(Pill, { kind: 'accent', plain: true, className: 'flag' }, t('archive')) : null,
    h('div', { className: 'meta' },
      h('div', { className: 'truncate' }, it.cols.alt?.[getLang()] || it.cols.alt?.ka || h(Pill, { kind: 'warn', plain: true }, t('noAlt'))),
      h('div', { className: 'muted truncate' }, [it.cols.year, relTime(it.updatedAt)].filter(Boolean).join(' · '))))));
}
