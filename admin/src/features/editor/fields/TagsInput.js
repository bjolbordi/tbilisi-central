import { createElement as h, useRef, useState } from 'react';
import { Icon } from '../../../components/Icon.js';
import { t } from '../../../lib/i18n.js';
import { cx } from '../../../lib/cx.js';

// A list of short words. Enter or a comma adds what was typed, Backspace in the empty field takes
// the last one away, and leaving the field adds what is still in it.
export function TagsInput({ value, onChange, editable }) {
  const list = value || [];
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  const commit = () => {
    const parts = draft.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...list];
    for (const p of parts) if (!next.includes(p)) next.push(p);
    setDraft('');
    onChange(next);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
    else if (e.key === 'Backspace' && !draft && list.length) onChange(list.slice(0, -1));
  };

  return h('div', { className: cx('tags-box', !editable && 'is-disabled'), onClick: () => inputRef.current?.focus() },
    list.map((tag, i) => h('span', { key: `${i}:${tag}`, className: 'tag' }, tag,
      editable ? h('button', { type: 'button', 'aria-label': `${t('remove')}: ${tag}`, onClick: (e) => { e.stopPropagation(); onChange(list.filter((_, at) => at !== i)); } }, h(Icon, { name: 'x', size: 13 })) : null)),
    h('input', { ref: inputRef, type: 'text', placeholder: t('tagsHint'), disabled: !editable, 'aria-label': t('add'), value: draft, onChange: (e) => setDraft(e.target.value), onKeyDown, onBlur: commit }));
}
