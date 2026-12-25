import { createElement as h } from 'react';

// A three-part bar: how much of the translation is done, needs a second look, or is missing.
export function TranslationBar({ ok, outdated, missing }) {
  const total = ok + outdated + missing;
  const pct = (x) => (total ? `${(x / total) * 100}%` : '0%');
  return h('div', { className: 'bar' },
    h('i', { className: 'b-ok', style: { width: pct(ok) } }),
    h('i', { className: 'b-warn', style: { width: pct(outdated) } }),
    h('i', { className: 'b-bad', style: { width: pct(missing) } }));
}

// The share that is done, as "83%". Null when there is nothing to translate at all.
export function translatedShare({ ok, outdated, missing }) {
  const total = ok + outdated + missing;
  return total ? `${Math.round((ok / total) * 100)}%` : null;
}
