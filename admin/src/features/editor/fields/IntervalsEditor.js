import { createElement as h, useEffect, useRef } from 'react';
import { Button } from '../../../components/Button.js';
import { t } from '../../../lib/i18n.js';
import { TimeInput } from './TimeInput.js';

// Up to three "from, to" pairs of times: the hours of one day, or of one exception.
//   value: [{ open, close }]    onChange(next)
export function IntervalsEditor({ value, onChange, disabled = false }) {
  const list = value || [];
  const lastOpen = useRef(null);
  const focusLast = useRef(false);
  // After "add", the cursor goes to the start of the new pair.
  useEffect(() => {
    if (focusLast.current) { focusLast.current = false; lastOpen.current?.focus(); }
  });

  const setTime = (i, key, time) => onChange(list.map((iv, at) => (at === i ? { ...iv, [key]: time } : iv)));
  const add = () => { focusLast.current = true; onChange([...list, { open: '', close: '' }]); };

  return h('div', { className: 'hours-ivs' },
    // The pairs have no identity of their own, so their place in the list is their key.
    list.map((iv, i) => h('span', { key: i, className: 'hours-iv' },
      h(TimeInput, { value: iv.open, placeholder: '10:00', disabled, label: t('dayOpen'), inputRef: i === list.length - 1 ? lastOpen : undefined, onCommit: (time) => setTime(i, 'open', time) }),
      '–',
      h(TimeInput, { value: iv.close, placeholder: '22:00', disabled, label: t('dayClosed'), onCommit: (time) => setTime(i, 'close', time) }),
      list.length > 1 && !disabled ? h(Button, { kind: 'ghost', icon: 'x', small: true, title: t('remove'), onClick: () => onChange(list.filter((_, at) => at !== i)) }) : null)),
    !disabled && list.length < 3 ? h(Button, { kind: 'ghost', icon: 'plus', small: true, onClick: add }, list.length ? t('addInterval') : t('add')) : null);
}
