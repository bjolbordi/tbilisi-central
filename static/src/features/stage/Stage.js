import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { TourButton } from '../../components/TourButton.js';
import { useSite } from '../../lib/site.js';
import { Floors } from '../storeys/Floors.js';
import { StoreyScene } from '../storeys/StoreyScene.js';
import { Scene } from './Scene.js';
import { Progress } from './Progress.js';

const SHADES = ['wide', 'left', 'right'];

export function Stage({ scenes, onOpen, timeline }) {
  const site = useSite();
  const { t } = site;
  const { active, bind, go } = scenes;
  const scene = site.scenes[active];
  const cards = site.sceneForm === 'cards';
  const photos = (sc) => [
    sc.fg ? h('img', { key: 'fg', src: sc.fg, alt: '' }) : null,
    sc.img ? h('img', { key: 'img', src: sc.img.src, alt: '' }) : null];
  return h('main', { 'aria-label': site.name, ref: bind.main },
    h('div', { className: 'sr', id: 'activeScene', role: 'status' }, scene.title),
    h('div', { id: 'stage', 'data-scene': active, 'data-form': cards ? 'cards' : 'storeys' },
      h('div', { id: 'frames', 'aria-hidden': 'true' },
        site.scenes.map((sc, i) => h('div', { className: 'frame', key: sc.key, ref: bind.frame(i) },
          cards ? photos(sc) : h('div', { className: 'photo' }, photos(sc))))),
      SHADES.map((side, i) => h('div', { className: `shade ${side}`, key: side, ref: bind.shade(i) })),
      cards ? null : h(Floors, { bind: bind.floor }),
      h('div', { id: 'copy' },
        site.scenes.map((sc, i) => h(cards ? Scene : StoreyScene, { key: sc.key, scene: sc, index: i, bind: bind.scene(i), onOpen, timeline }))),
      site.tour ? h(TourButton, { 'aria-haspopup': 'dialog', 'aria-controls': 'tour' }) : null,
      h('footer', null,
        h('button', { id: 'enter', onClick: () => go(active + 1) },
          h('span', { className: 'round' }, h(Icon, { id: 'down' })), h('strong', null, scene.next || '')),
        h(Progress, { active, bindSegment: bind.segment, onGo: go }),
        h('div', { className: 'controls' },
          h('button', { className: 'round', 'data-step': -1, 'aria-label': t['ui.prevView'], onClick: () => go(active - 1) }, h(Icon, { id: 'arrow' })),
          h('button', { className: 'round', 'data-step': 1, 'aria-label': t['ui.nextView'], onClick: () => go(active + 1) }, h(Icon, { id: 'arrow' })))),
      h('button', { className: 'source', 'data-open': 'credits', onClick: () => onOpen('credits') }, h(Icon, { id: 'info' }), scene.label)));
}
