import { createElement as h, Fragment, useLayoutEffect, useRef } from 'react';
import { Brand } from '../../components/Brand.js';
import { Icon } from '../../components/Icon.js';
import { animate } from '../../lib/motion.js';
import { useSite } from '../../lib/site.js';

export function Panel({ ref, route, title, wide, look, tools, onOpen, onClosed, onCancel, children }) {
  const { t } = useSite();
  const sheet = useRef(null);
  const closeButton = useRef(null);
  const isOpen = route.key !== 'home';

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!isOpen) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!dialog.open) dialog.showModal();
    sheet.current.getAnimations().forEach((a) => a.cancel());
    animate(sheet.current, [{ opacity: 0.3, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    dialog.scrollTop = 0;
    (dialog.querySelector('[data-autofocus]') || closeButton.current).focus();
  }, [ref, isOpen, route.key, route.visit]);

  return h('dialog', {
    id: 'panel', ref, 'aria-labelledby': 'title', 'data-panel': isOpen ? route.key : undefined, 'data-look': look, className: wide ? 'wideView' : undefined,
    onClose: (e) => { if (!e.currentTarget.open) onClosed(); },
    onCancel,
    onClick: (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); },
  },
  h('div', { id: 'sheet', ref: sheet }, isOpen ? h(Fragment, null,
    h('div', { className: 'bar' },
      h('button', { 'data-open': 'menu', 'aria-label': t['nav.menu'], hidden: route.key === 'menu', onClick: () => onOpen('menu') }, h(Icon, { id: 'left' })),
      look ? h('div', { className: 'brand', 'aria-hidden': 'true' }, h(Brand)) : null,
      h('h2', { id: 'title' }, title),
      tools,
      h('button', { className: 'round', 'aria-label': t['ui.close'], 'data-close': '', ref: closeButton, onClick: () => ref.current.close() }, h(Icon, { id: 'x' }), look ? h('span', null, t['ui.close']) : null)),
    children) : null));
}
