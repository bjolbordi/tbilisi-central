import { createElement as h } from 'react';
import { useSite } from '../../lib/site.js';

const two = (n) => String(n).padStart(2, '0');

// "02 ▬▬▬▬▬ 05": which scene is in view, with a button per scene. The bars fill as the page
// scrolls (the scroll hook moves the <span> elements bound here).
export function Progress({ active, bindSegment, onGo }) {
  const site = useSite();
  return h('div', { id: 'progress', role: 'group', 'aria-label': site.t['ui.pickView'] },
    h('b', null, two(active + 1)),
    site.scenes.map((sc, i) => h('button', { key: sc.key, 'data-go': i, 'aria-label': sc.title, 'aria-current': i === active ? 'step' : 'false', onClick: () => onGo(i) },
      h('span', { ref: bindSegment(i) }))),
    two(site.scenes.length));
}
