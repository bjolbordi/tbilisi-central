import { createElement as h, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button.js';
import { useLatest } from '../hooks/useLatest.js';
import { enterOverlay, leaveOverlay, isTopOverlay } from '../lib/overlays.js';
import { t } from '../lib/i18n.js';
import { cx } from '../lib/cx.js';

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// React passes a click inside a portal on to whatever surrounds the component that opened it (a
// table row, say). A layer above the page is its own surface, so clicks end here.
export const stopHere = (e) => e.stopPropagation();

// The dimmed backdrop and the dialog box, with the keyboard manners of a dialog: focus moves in
// when it opens and back to where it was when it closes, Tab stays inside, Escape and a click on
// the backdrop close it. What goes in the box is up to the caller (see Modal for the usual parts).
export function ModalFrame({ label = '', size = '', top = false, onClose, children }) {
  const boxRef = useRef(null);
  const close = useLatest(onClose);

  useEffect(() => {
    const box = boxRef.current;
    const token = enterOverlay('dialog');
    const before = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape' && isTopOverlay(token)) { e.stopPropagation(); close.current(); }
      if (e.key === 'Tab') {
        const f = [...box.querySelectorAll(FOCUSABLE)].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    // The first field if there is one, else the first button of the footer, else any button.
    const timer = setTimeout(() => {
      const first = box.querySelector('input:not([type=hidden]), textarea, select')
        || box.querySelector('.modal-foot .btn-primary, .modal-foot .btn') || box.querySelector('button');
      if (first) first.focus();
    }, 30);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      leaveOverlay(token);
      if (before && before.focus) before.focus();
    };
  }, [close]);

  return createPortal(
    h('div', { className: cx('overlay', top && 'is-top'), onMouseDown: (e) => { if (e.target === e.currentTarget) onClose(); }, onClick: stopHere },
      h('div', { ref: boxRef, className: cx('modal', size && `is-${size}`), role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, children)),
    document.body);
}

// A dialog with a title, a body and a row of buttons.
//   size: '' | 'mid' | 'wide'    footer: the buttons    onClose: asked to close (Escape, X, backdrop)
export function Modal({ title, size = '', onClose, footer = null, children }) {
  return h(ModalFrame, { label: title || '', size, onClose },
    title ? h('div', { className: 'modal-head' }, h('h3', null, title), h(Button, { kind: 'ghost', icon: 'x', small: true, title: t('close'), onClick: onClose })) : null,
    h('div', { className: 'modal-body' }, children),
    footer ? h('div', { className: 'modal-foot' }, footer) : null);
}
