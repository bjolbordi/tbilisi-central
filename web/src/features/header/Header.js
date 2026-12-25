import { createElement as h } from 'react';
import { Brand } from '../../components/Brand.js';
import { Icon } from '../../components/Icon.js';
import { useSite } from '../../lib/site.js';
import { pathInLanguage } from '../../lib/routes.js';

// The bar at the top: the mark (back to the first scene), the sections, search, language, menu.
// `path` is the address of the view that is open, so the language link leads to the same view.
export function Header({ path, onOpen, onGo }) {
  const site = useSite();
  const { t } = site;
  const other = site.langs.find((l) => l.code !== site.lang);
  return h('header', null,
    h('button', { className: 'brand', 'data-go': 0, 'aria-label': site.name, onClick: () => onGo(0) },
      h(Brand)),
    h('nav', { 'aria-label': t['nav.main'] },
      site.sections.map((section) => h('button', { key: section.key, 'data-open': section.key, onClick: () => onOpen(section.key) },
        h(Icon, { id: section.icon }), section.title))),
    h('button', { className: 'round', 'data-open': 'shops', 'aria-label': t['shops.searchButton'], onClick: () => onOpen('shops') },
      h(Icon, { id: 'search' })),
    other ? h('a', { className: 'round lang', href: pathInLanguage(site, other.code, path) + site.preview, hrefLang: other.code, lang: other.code, 'aria-label': other.label }, other.short) : null,
    h('button', { className: 'menu', 'data-open': 'menu', 'aria-haspopup': 'dialog', 'aria-controls': 'panel', onClick: () => onOpen('menu') },
      h(Icon, { id: 'tiles' }), t['nav.menu']));
}
