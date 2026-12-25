import { createElement as h, useEffect, useRef } from 'react';
import { Brand } from '../../components/Brand.js';
import { Icon } from '../../components/Icon.js';
import { useSite } from '../../lib/site.js';
import { pathInLanguage } from '../../lib/routes.js';
import { PHOTO, photoProps } from '../menu/entries.js';
import { signs } from './signs.js';
import { useLight } from './useLight.js';
import { useSign } from './useSign.js';

// The bar at the top drawn as the eaves of the station: a storey of the tower across the whole
// window, a row of windows along its foot, the yellow line on its edge. A run of lit windows goes,
// like a train, to the section under the pointer or the focus, and otherwise stands where the
// visitor is: at the open section, or at the one the scene in view belongs to. Under the section
// pointed at a smaller storey comes down with its photo and a fact from the site's own data.
//
// It does what Header.js does and takes the same props, and `route` and `scene` besides.
export function EavesHeader({ path, route, scene, onOpen, onGo }) {
  const site = useSite();
  const { t } = site;
  const other = site.langs.find((l) => l.code !== site.lang);
  const root = useRef(null);
  const sign = useSign(route.key === 'home');
  const here = stopOf(site, route, scene);
  const plates = signs(site);
  // The light and the hanging storey are placed by style, straight on the header.
  useLight(root, { stop: sign.key || here, sign: sign.last, scene, scenes: site.scenes.length });

  // Escape puts the hanging storey away without moving the pointer or the focus.
  useEffect(() => {
    if (!sign.key) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') sign.hide(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sign.key, sign.hide]);

  return h('header', { className: 'eaves', ref: root, 'data-moved': scene > 0 || undefined },
    h('div', { className: 'sign', 'data-on': sign.key ? '' : undefined, ...sign.keep, onClick: () => onOpen(sign.last) },
      site.sections.map((section) => h('div', { key: section.key, id: `sign-${section.key}`, className: 'plate', hidden: section.key !== sign.last },
        site.menuPics[PHOTO[section.key]] ? h('img', { ...photoProps({ photo: site.menuPics[PHOTO[section.key]] }), loading: 'lazy' }) : null,
        h('p', null,
          plates[section.key].figure ? h('b', null, plates[section.key].figure) : null,
          h('span', null, plates[section.key].text),
          plates[section.key].note ? h('em', null, plates[section.key].note) : null)))),
    h('div', { className: 'slab', 'aria-hidden': 'true' }, h('i', { className: 'windows' }, h('i', { className: 'light' }))),
    h('i', { className: 'glow', 'aria-hidden': 'true' }),
    h('button', { className: 'brand', 'data-go': 0, 'aria-label': site.name, onClick: () => onGo(0) }, h(Brand)),
    h('nav', { 'aria-label': t['nav.main'], onPointerLeave: sign.leave },
      site.sections.map((section) => h('button', {
        key: section.key, 'data-open': section.key, 'aria-describedby': `sign-${section.key}`,
        'aria-current': section.key !== here ? undefined : route.key === here ? 'page' : 'location',
        ...sign.follow(section.key), onClick: () => onOpen(section.key),
      }, section.title))),
    h('button', { className: 'round', 'data-open': 'shops', 'aria-label': t['shops.searchButton'], onClick: () => onOpen('shops') },
      h(Icon, { id: 'search' })),
    other ? h('a', { className: 'round lang', href: pathInLanguage(site, other.code, path) + site.preview, hrefLang: other.code, lang: other.code, 'aria-label': other.label }, other.short) : null,
    h('button', { className: 'menu', 'data-open': 'menu', 'aria-haspopup': 'dialog', 'aria-controls': 'panel', onClick: () => onOpen('menu') },
      h(Icon, { id: 'tiles' }), h('span', null, t['nav.menu'])));
}

// The section the visitor is at, or null at the start of the line (the mark). The first two scenes,
// the building and its square, are the start, although both have a link to the contacts.
export function stopOf(site, route, scene) {
  if (site.section(route.key)) return route.key;
  const key = scene > 1 ? site.scenes[scene]?.panel : null;
  return site.section(key) ? key : null;
}
