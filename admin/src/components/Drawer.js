import { createElement as h, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button.js';
import { stopHere } from './Modal.js';
import { useLatest } from '../hooks/useLatest.js';
import { enterOverlay, leaveOverlay, isTopOverlay } from '../lib/overlays.js';
import { t } from '../lib/i18n.js';

// A panel that slides in from the right, for lists that are read rather than filled in.
// Escape and a click beside it close it; focus returns to where it was.
export function Drawer({ title, onClose, children }) {
  const closeRef = useRef(null);
  const close = useLatest(onClose);

  useEffect(() => {
    const token = enterOverlay('drawer');
    const before = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape' && isTopOverlay(token)) { e.stopPropagation(); close.current(); } };
    document.addEventListener('keydown', onKey, true);
    const timer = setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      leaveOverlay(token);
      if (before && before.focus) before.focus();
    };
  }, [close]);

  return createPortal(
    h('div', { className: 'overlay', onMouseDown: (e) => { if (e.target === e.currentTarget) onClose(); }, onClick: stopHere },
      h('aside', { className: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { className: 'modal-head' }, h('h3', null, title), h(Button, { ref: closeRef, kind: 'ghost', icon: 'x', small: true, title: t('close'), onClick: onClose })),
        h('div', { className: 'modal-body grow' }, children))),
    document.body);
}
