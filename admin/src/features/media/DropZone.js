import { createElement as h, useRef, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { Icon } from '../../components/Icon.js';
import { Button } from '../../components/Button.js';
import { t } from '../../lib/i18n.js';
import { cx } from '../../lib/cx.js';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml';

// The dashed area photos are dropped on, with a button for choosing files instead.
// onFiles(files) receives whatever was dropped or chosen; checking is the server's job.
export function DropZone({ onFiles }) {
  const { config } = useSession();
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);

  const onChosen = (e) => {
    const files = [...e.target.files];
    e.target.value = '';   // so choosing the same file again is still a change
    if (files.length) onFiles(files);
  };
  const onDrop = (e) => {
    e.preventDefault();
    setOver(false);
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) onFiles(files);
  };

  return h('div', { className: cx('drop', over && 'is-over'), onDragOver: (e) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop },
    h('input', { ref: inputRef, type: 'file', accept: ACCEPT, multiple: true, hidden: true, onChange: onChosen }),
    h('div', { className: 'row', style: { justifyContent: 'center', marginBottom: '6px' } }, h(Icon, { name: 'upload', size: 20 })),
    h('div', null, h('b', null, t('dropHere'))),
    h('div', { className: 'muted', style: { fontSize: '12.5px', marginTop: '2px' } }, t('dropTypes', { mb: Math.round((config?.maxUploadBytes || 0) / 1048576) })),
    h('div', { style: { marginTop: '10px' } }, h(Button, { kind: 'dark', icon: 'upload', small: true, onClick: () => inputRef.current.click() }, t('upload'))));
}
