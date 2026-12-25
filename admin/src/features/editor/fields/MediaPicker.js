import { createElement as h, useState } from 'react';
import { Button } from '../../../components/Button.js';
import { Icon } from '../../../components/Icon.js';
import { Pill } from '../../../components/Pill.js';
import { t } from '../../../lib/i18n.js';
import { Thumb } from '../../media/Thumb.js';
import { MediaLibraryDialog } from '../../media/MediaLibraryDialog.js';

// A photo, or several, from the library. Each one links to its own page, and a photo without a
// description (alt text) is marked, because the site needs one.
//   value: an id, or a list of ids when `many`    refs: what is known about the chosen photos
//   onRefs({ id: { title, url, alt, collection } }): a chosen photo, so it can be shown
export function MediaPicker({ value, many = false, onChange, editable, refs, onRefs }) {
  const [choosing, setChoosing] = useState(false);
  const ids = many ? value || [] : value ? [value] : [];

  const onChoose = (photos) => {
    setChoosing(false);
    if (!photos.length) return;
    onRefs(Object.fromEntries(photos.map((m) => [m.id, { title: m.title, url: m.url, alt: m.alt, collection: 'media' }])));
    onChange(many ? [...new Set([...ids, ...photos.map((m) => m.id)])] : photos[0].id);
  };
  const remove = (i) => {
    const next = ids.filter((_, at) => at !== i);
    onChange(many ? next : next[0] || null);
  };
  const pick = () => setChoosing(true);

  return h('div', { className: 'media-pick' },
    ids.map((id, i) => {
      const ref = refs[id] || {};
      return h('div', { key: id, className: 'mp' },
        h('a', { href: `#/c/media/${id}`, title: ref.alt || ref.title || '' }, h(Thumb, { url: ref.url, alt: ref.alt || '' })),
        !ref.alt ? h(Pill, { kind: 'warn', plain: true, className: 'mp-warn' }, t('noAlt')) : null,
        editable ? h('button', { type: 'button', 'aria-label': t('remove'), title: t('remove'), onClick: () => remove(i) }, h(Icon, { name: 'x', size: 13 })) : null);
    }),
    editable && (many || !ids.length)
      ? h('button', { type: 'button', className: 'media-add', onClick: pick }, h('span', null, h(Icon, { name: 'plus', size: 20 })), t('chooseImage'))
      : editable ? h(Button, { small: true, onClick: pick }, t('change')) : null,
    !editable && !ids.length ? h('span', { className: 'muted' }, t('notChosen')) : null,
    choosing ? h(MediaLibraryDialog, { multiple: many, onChoose, onClose: () => setChoosing(false) }) : null);
}
