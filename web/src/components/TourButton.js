import { createElement as h } from 'react';
import { useSite } from '../lib/site.js';

const stroke = { stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', fill: 'none' };

// The small pavilion drawn on the button.
const pavilion = h('svg', { 'aria-hidden': 'true', viewBox: '0 0 60 52', className: 'pavilion' },
  h('g', stroke,
    h('path', { d: 'M6 20 31 8l23 11v16L29 48 6 37Z', fill: '#ffefad' }),
    h('path', { d: 'm6 20 23 11 25-12v16L29 48V31', fill: '#ed9d17' }),
    h('path', { d: 'M6 26l23 11 25-12M12 29v10m6-7v10m6-7v10m11-11v11m6-14v11m6-14v10' }),
    h('g', { className: 'roof' },
      h('path', { d: 'M12 13 31 4l17 8v6l-19 9-17-8Z', fill: '#fff6d1' }),
      h('path', { d: 'm12 13 17 8 19-9m-19 9v6' }))));

// Opens the 3D tour. There is no click handler here on purpose: the tour is a separate engine
// (web/tour.js) that listens for a click on anything marked data-tour.
export function TourButton(props) {
  const { t } = useSite();
  return h('button', { className: 'tourBtn', 'data-tour': '', 'aria-label': t['tour.title'], ...props }, pavilion, h('span', null, t['tour.title']));
}
