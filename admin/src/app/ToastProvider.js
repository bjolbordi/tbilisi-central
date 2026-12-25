import { createElement as h, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../components/Icon.js';
import { cx } from '../lib/cx.js';

const ToastContext = createContext(() => {});

// const toast = useToast();   toast('Saved');   toast('Could not save', 'bad', 6000);
export const useToast = () => useContext(ToastContext);

// One message. It fades after `ms` and asks to be taken away once the fade is over.
function Toast({ toast, onDone }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), toast.ms);
    return () => clearTimeout(timer);
  }, [toast.ms]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => onDone(toast.id), 220);
    return () => clearTimeout(timer);
  }, [leaving, onDone, toast.id]);
  // The outer element is React's handle on the message. Should something else take the message
  // itself out of the page (a browser extension, a test tidying up), React still finds its own
  // element where it left it.
  return h('div', null,
    h('div', { className: cx('toast', `is-${toast.kind}`, leaving && 'is-out') },
      h(Icon, { name: toast.kind === 'bad' ? 'alert' : 'check', size: 17 }), h('span', null, toast.message)));
}

// Short messages in the corner of the window. They are drawn into the page's #toasts element,
// which is a live region, so screen readers announce them.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const show = useCallback((message, kind = 'ok', ms = 3600) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, kind, ms }]);
  }, []);
  const remove = useCallback((id) => setToasts((list) => list.filter((x) => x.id !== id)), []);
  return h(ToastContext.Provider, { value: show },
    children,
    createPortal(toasts.map((toast) => h(Toast, { key: toast.id, toast, onDone: remove })), document.getElementById('toasts')));
}
