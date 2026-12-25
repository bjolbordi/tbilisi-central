import { createElement as h, Fragment } from 'react';
import { L } from '../../lib/i18n.js';
import { fmtBytes } from '../../lib/format.js';

// A photo's own page shows the photo, with the facts about its file.
export function MediaPreview({ def, data, defaultLocale }) {
  const label = (name) => L(def.fields.find((f) => f.name === name)?.label);
  return h('div', { className: 'card' }, h('div', { className: 'card-body stack' },
    h('div', { className: 'preview-img' }, h('img', { src: data.url, alt: data.alt?.[defaultLocale] || '' })),
    h('dl', { className: 'kv' },
      h('dt', null, label('mime')), h('dd', null, data.mime || ''),
      h('dt', null, label('size')), h('dd', null, fmtBytes(data.size)),
      data.width && data.height ? h(Fragment, null, h('dt', null, 'px'), h('dd', null, `${data.width} × ${data.height}`)) : null,
      h('dt', null, label('url')), h('dd', { className: 'mono truncate' }, data.url))));
}
