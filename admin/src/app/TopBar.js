import { createElement as h } from 'react';
import { useSession } from './SessionProvider.js';
import { useI18n } from './I18nProvider.js';
import { useRouter } from './RouterProvider.js';
import { Button } from '../components/Button.js';
import { Icon } from '../components/Icon.js';
import { Segmented } from '../components/Segmented.js';
import { put } from '../lib/api.js';
import { t } from '../lib/i18n.js';
import { cx } from '../lib/cx.js';

const FIND_KEYS = navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K';

// The bar above the page: the menu button (narrow screens), quick find, the interface language.
export function TopBar({ scrolled, onToggleNav, onFind }) {
  const { user } = useSession();
  const { lang, setLang } = useI18n();
  const { mayLeave } = useRouter();

  // A new language draws every page again, so unsaved changes are asked about first. The choice
  // is also stored with the account; if that fails the switch still holds for this browser.
  const switchLang = async (l) => {
    if (l === lang) return;
    if (!(await mayLeave())) return;
    setLang(l);
    put('/me', { name: user.name, uiLang: l }).catch(() => {});
  };

  return h('header', { className: cx('top', scrolled && 'is-stuck') },
    h(Button, { kind: 'ghost', icon: 'menu', title: t('goTo'), className: 'top-menu', onClick: onToggleNav }),
    h('button', { className: 'finder', type: 'button', onClick: onFind },
      h(Icon, { name: 'search', size: 16 }), h('span', { className: 'truncate' }, t('quickFindHint')), h('kbd', null, FIND_KEYS)),
    h('div', { className: 'grow' }),
    h(Segmented, { label: t('uiLanguage'), selected: lang, onSelect: switchLang, options: ['ka', 'en'].map((l) => ({ value: l, label: l.toUpperCase(), title: t(l) })) }));
}
