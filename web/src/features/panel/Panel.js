import { createElement as h, Fragment, useLayoutEffect, useRef } from 'react';
import { Brand } from '../../components/Brand.js';
import { Icon } from '../../components/Icon.js';
import { animate } from '../../lib/motion.js';
import { useSite } from '../../lib/site.js';

// The side panel: a native modal <dialog>, so the browser keeps the focus inside it and gives it
// back when it closes. This component is the shell (opening, title bar, focus); what the panel
// shows is passed in as children.
//
// Opening is decided by `route` (see hooks/useRouter.js). Closing goes the other way: whatever
// closes the dialog (the button, Escape, a click beside it, the 3D tour taking over) closes the
// element itself, and `onClosed` reports it.
//
// Focus on opening goes to the element marked data-autofocus, or else to the close button.
//
// `look` names a view that takes the whole window instead of the side of it (the menu, in most of its
// forms; see web/menu.css); its title bar then carries the mark of the centre, in the same place as on
// the page behind it. `tools` is anything extra for the title bar.
//
// For the panels shown inside: the dialog is opened in a layout effect here, which React runs
// after the layout effects of its children. Anything in a panel that measures, scrolls or moves
// the focus when it opens therefore belongs in useEffect, which runs after the dialog is on screen.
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
    // The browser reports a close a moment after it happened. If the panel has been opened again
    // by then, the report is about the past and must not close what is open now.
    onClose: (e) => { if (!e.currentTarget.open) onClosed(); },
    onCancel,
    // A click on the dimmed page beside the panel closes it.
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
