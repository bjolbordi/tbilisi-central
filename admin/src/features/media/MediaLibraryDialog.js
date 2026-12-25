import { createElement as h, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { Modal } from '../../components/Modal.js';
import { Button } from '../../components/Button.js';
import { SearchBox } from '../../components/SearchBox.js';
import { EmptyState } from '../../components/EmptyState.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { get, qs } from '../../lib/api.js';
import { t, getLang } from '../../lib/i18n.js';
import { cx } from '../../lib/cx.js';
import { DropZone } from './DropZone.js';
import { Thumb } from './Thumb.js';
import { useUploader } from './useUploader.js';

// What the form needs to remember about a chosen photo.
const picked = (it) => ({ id: it.id, title: it.title, url: it.cols.url, alt: it.cols.alt?.ka || '' });

// The photo library in a dialog, for choosing one photo or several. Those who may upload can add
// photos without leaving it.
//   onChoose(photos): [{ id, title, url, alt }]    onClose(): closed without a choice
export function MediaLibraryDialog({ multiple = false, onChoose, onClose }) {
  const { schema } = useSession();
  const upload = useUploader();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState(() => new Map());
  const { data, reload } = useLoader(() => get(`/c/media${qs({ q, limit: 60, sort: '-updatedAt' })}`), [q]);
  const search = useDebounced(setQ, 220);
  const canUpload = schema.permissions.collections.media.create;

  const toggle = (it) => {
    if (!multiple) { onChoose([picked(it)]); return; }
    setChosen((old) => {
      const next = new Map(old);
      if (next.has(it.id)) next.delete(it.id); else next.set(it.id, picked(it));
      return next;
    });
  };

  return h(Modal, {
    title: t('mediaLibrary'), size: 'wide', onClose,
    footer: [
      h(Button, { key: 'cancel', onClick: onClose }, t('cancel')),
      multiple ? h(Button, { key: 'choose', kind: 'primary', onClick: () => onChoose([...chosen.values()]) }, t('choose')) : null,
    ],
  },
  h('div', { className: 'stack' },
    h(SearchBox, { value: text, onChange: (v) => { setText(v); search(v); }, style: { maxWidth: 'none' } }),
    canUpload ? h(DropZone, { onFiles: async (files) => { if ((await upload(files)).length) reload(); } }) : null,
    h('div', { className: 'grid-media', style: { padding: '0' } },
      data && !data.items.length ? h('div', { style: { gridColumn: '1 / -1' } }, h(EmptyState, { icon: 'image', title: t('nothingFound') })) : null,
      (data?.items || []).map((it) => h('button', { key: it.id, type: 'button', className: cx('media-card', chosen.has(it.id) && 'is-picked'), onClick: () => toggle(it) },
        h(Thumb, { url: it.cols.url, alt: it.cols.alt?.ka || '' }),
        h('div', { className: 'meta truncate' }, it.cols.alt?.[getLang()] || it.cols.alt?.ka || h('span', { className: 'muted' }, t('noAlt'))))))));
}
