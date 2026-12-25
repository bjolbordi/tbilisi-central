import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { useSite } from '../../lib/site.js';
import { Address } from './Address.js';
import { ShopFronts } from './ShopFronts.js';
import { PlatformBoard } from './PlatformBoard.js';
import { Years } from './Years.js';

// One scene of the home page, with the block beside it drawn as a part of the building
// (storeys.css). The scroll hook sets --k on the section: how much of the scene is built.
export function StoreyScene({ scene, index, bind, onOpen, timeline }) {
  const site = useSite();
  const section = site.section(scene.panel);
  const Heading = index ? 'h2' : 'h1';
  const block = blockOf(site, scene.key, onOpen, timeline);
  return h('section', { className: `scene s${index}`, 'aria-label': scene.title, ref: bind },
    h('article', { className: `c${index}` },
      h('small', null, scene.kicker),
      h(Heading, null, scene.title),
      h('p', null, scene.text),
      section && scene.action
        ? h('button', { 'data-open': scene.panel, className: index ? 'pill' : 'location', onClick: () => onOpen(scene.panel) },
          h(Icon, { id: scene.key === 'shops' ? 'search' : section.icon }), scene.action)
        : null),
    block ? h('aside', null, block) : null);
}

// The first scene stands alone; each of the others has a block of its own.
function blockOf(site, key, onOpen, timeline) {
  if (key === 'square') return h(Address);
  if (key === 'shops') return h(ShopFronts, { onOpen });
  if (key === 'station') return h(PlatformBoard);
  if (key === 'history' && site.timeline.length) return h(Years, { ref: timeline });
  return null;
}
