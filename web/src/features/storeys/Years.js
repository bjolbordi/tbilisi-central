import { createElement as h, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { animate } from '../../lib/motion.js';
import { useSite } from '../../lib/site.js';

// The history of the station as pillars standing on the railway line, each later year higher than
// the one before. Pick a year: the line lights up to it and the text below says what happened.
// `ref.reveal()` puts the focus on the year in view (used by "History" in the menu).
export function Years({ ref }) {
  const { t, timeline: dates } = useSite();
  const [year, setYear] = useState(0);
  const text = useRef(null);
  const pressed = useRef(null);
  const first = useRef(true);

  useImperativeHandle(ref, () => ({
    reveal() { pressed.current?.focus({ preventScroll: true }); },
  }), []);

  // The text of a newly picked year comes out from under the line.
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    animate(text.current, [{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-10px)' }, { clipPath: 'inset(0 0 -10% 0)', transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,.75,.22,1)' });
  }, [year]);

  const last = Math.max(1, dates.length - 1);
  return h('div', { className: 'timeline years', style: { '--years': dates.length, '--at': (year + 0.5) / dates.length } },
    h('div', { className: 'pillars', role: 'group', 'aria-label': t['ui.year'] },
      dates.map((d, i) => h('button', { key: i, 'data-year': i, 'data-past': i < year ? '' : undefined, 'aria-pressed': i === year, style: { '--i': i, '--high': i / last }, ref: i === year ? pressed : null, onClick: () => setYear(i) },
        h('span', null, d.year)))),
    h('i', { className: 'rail', 'aria-hidden': 'true' }),
    h('div', { className: 'plaque' }, h('p', { 'aria-live': 'polite', ref: text }, dates[year].text)));
}
