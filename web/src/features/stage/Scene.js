import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { useSite } from '../../lib/site.js';
import { Visit, Browse, Pass } from './Shortcuts.js';
import { Timeline } from './Timeline.js';

// One scene of the home page: its text, the button into its panel, and the card of shortcuts beside it.
export function Scene({ scene, index, bind, onOpen, timeline }) {
  const site = useSite();
  const section = site.section(scene.panel);
  const Heading = index ? 'h2' : 'h1';
  const aside = shortcuts(site, scene.key, onOpen, timeline);
  return h('section', { className: `scene s${index}`, 'aria-label': scene.title, ref: bind },
    h('article', { className: `c${index}` },
      h('small', null, scene.kicker),
      h(Heading, null, scene.title),
      h('p', null, scene.text),
      section && scene.action
        ? h('button', { 'data-open': scene.panel, className: index ? 'pill' : 'location', onClick: () => onOpen(scene.panel) },
          h(Icon, { id: scene.key === 'shops' ? 'search' : section.icon }), scene.action)
        : null),
    aside ? h('aside', null, aside) : null);
}

// The first scene stands alone; each of the others has its own card.
function shortcuts(site, key, onOpen, timeline) {
  if (key === 'square') return h(Visit);
  if (key === 'shops') return h(Browse, { onOpen });
  if (key === 'station') return h(Pass);
  if (key === 'history' && site.timeline.length) return h(Timeline, { ref: timeline });
  return null;
}
