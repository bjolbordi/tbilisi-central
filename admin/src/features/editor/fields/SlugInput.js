import { createElement as h } from 'react';
import { t } from '../../../lib/i18n.js';
import { slugify } from '/shared/translit.js';

// The last part of a record's address on the site. Left empty, it is made from the name; the
// greyed text shows what it would be.
//   prefix: the fixed start of the address ("/ka/stores/"), shown in front
//   source: the text the address is made from when none is typed
export function SlugInput({ value, onChange, editable, prefix, source }) {
  return h('div', { className: 'slug-wrap' },
    prefix ? h('span', { className: 'slug-prefix', title: prefix }, prefix) : null,
    h('input', {
      className: 'input', type: 'text', value: value || '', disabled: !editable, autoCapitalize: 'off',
      placeholder: (source && slugify(source)) || t('slugAuto'),
      onChange: (e) => onChange(e.target.value.trim() || null),
    }));
}
