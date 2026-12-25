import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { PhoneLink } from '../../components/PhoneLink.js';
import { pathInLanguage } from '../../lib/routes.js';
import { useSite } from '../../lib/site.js';

export function MenuFoot({ path, onOpen }) {
  const site = useSite();
  return h('div', { className: 'panelFoot' },
    h(PhoneLink),
    site.langs.filter((l) => l.code !== site.lang).map((l) => h('a', { key: l.code, className: 'langLink', href: pathInLanguage(site, l.code, path) + site.preview, hrefLang: l.code, lang: l.code }, l.label)),
    h('button', { 'data-open': 'credits', onClick: () => onOpen('credits') }, h(Icon, { id: 'info' }), site.t['gallery.credits']));
}
