import { createElement as h } from 'react';
import { useSite } from '../../lib/site.js';

// The slabs between the floors: one passes up the screen between each two scenes and parts their
// photos. It names the floor that is coming, for the moment when neither scene's own text stands.
export function Floors({ bind }) {
  const { scenes } = useSite();
  return h('div', { id: 'floors', 'aria-hidden': 'true' },
    scenes.map((scene, i) => (i ? h('div', { className: 'floor', key: scene.key, ref: bind(i) },
      h('i', { className: 'slab' }), h('i', { className: 'glass' }),
      h('p', null, h('b', null, String(i + 1).padStart(2, '0')), scene.title)) : null)));
}
