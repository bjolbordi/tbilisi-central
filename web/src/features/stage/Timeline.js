import { createElement as h, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { animate } from '../../lib/motion.js';
import { useSite } from '../../lib/site.js';

// The years of the building's history: pick a year, read what happened.
// `ref.reveal()` puts the focus on the year in view (used by "History" in the menu).
export function Timeline({ ref }) {
  const { t, timeline: dates } = useSite();
  const [year, setYear] = useState(0);
  const box = useRef(null);
  const text = useRef(null);
  const pressed = useRef(null);
  const first = useRef(true);

  useImperativeHandle(ref, () => ({
    reveal() {
      pressed.current?.focus({ preventScroll: true });
      animate(box.current, [{ transform: 'translateY(14px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], 450);
    },
  }), []);

  // The text of a newly picked year fades in.
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    animate(text.current, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 280);
  }, [year]);

  return h('div', { className: 'timeline', ref: box },
    h('div', { role: 'group', 'aria-label': t['ui.year'] },
      dates.map((d, i) => h('button', { key: i, 'data-year': i, 'aria-pressed': i === year, ref: i === year ? pressed : null, onClick: () => setYear(i) }, d.year))),
    h('p', { 'aria-live': 'polite', ref: text }, dates[year].text));
}
