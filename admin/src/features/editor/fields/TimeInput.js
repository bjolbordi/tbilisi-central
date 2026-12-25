import { createElement as h, useCallback, useEffect, useRef, useState } from 'react';
import { useLatest } from '../../../hooks/useLatest.js';
import { parseHM } from '/shared/hours.js';

// "10", "1000", "10.30", "9:5" become "10:00", "10:00", "10:30", "09:05". Anything that is not a
// time of day is left as typed, for the form to point at.
export function tidyTime(raw) {
  const s = String(raw ?? '').trim().replace(/[.,\s]/g, ':');
  if (!s) return '';
  let m = /^(\d{1,2}):(\d{1,2})$/.exec(s);
  if (!m) m = /^(\d{1,2})(\d{2})$/.exec(s);
  if (!m && /^\d{1,2}$/.test(s)) m = [s, s, '0'];
  if (!m) return s;
  const out = `${String(m[1]).padStart(2, '0')}:${String(m[2]).padStart(2, '0')}`;
  return parseHM(out) == null ? s : out;
}

// A time of day typed freely. What was typed is tidied and handed on when the field is finished,
// not on every key, so "1" is not turned into "01:00" while "10:30" is on its way.
// "Finished" is the browser's own `change` event (the field is left after an edit, Enter, a value
// filled in by the browser or a script). React's onChange fires on every key instead, so that
// event is listened to on the element itself. Leaving the field and Enter are handled as well,
// for a browser that does not report one of them as a change.
export function TimeInput({ value, onCommit, placeholder, disabled, label, inputRef }) {
  const [draft, setDraft] = useState(value || '');
  useEffect(() => { setDraft(value || ''); }, [value]);
  const own = useRef(null);
  const setRef = useCallback((el) => { own.current = el; if (inputRef) inputRef.current = el; }, [inputRef]);

  const commit = (raw) => {
    const tidy = tidyTime(raw);
    setDraft(tidy);
    if (tidy !== (value || '')) onCommit(tidy);
  };
  const latest = useLatest(commit);
  useEffect(() => {
    const el = own.current;
    // The element's value is read, not the draft: this listener runs before React has heard of
    // the event.
    const finished = () => latest.current(el.value);
    el.addEventListener('change', finished);
    return () => el.removeEventListener('change', finished);
  }, [latest]);

  return h('input', {
    ref: setRef, className: 'input input-time', type: 'text', inputMode: 'numeric', placeholder, value: draft, disabled, 'aria-label': label,
    onChange: (e) => setDraft(e.target.value),
    onBlur: (e) => commit(e.target.value),
    onKeyDown: (e) => { if (e.key === 'Enter') commit(e.target.value); },
  });
}
