import { createElement as h, useEffect, useRef } from 'react';
import { Icon } from './Icon.js';
import { cx } from '../lib/cx.js';

// The red line under a control. It keeps its place in the page when there is nothing to say.
export function FieldError({ message }) {
  return h('div', { className: 'field-error', hidden: !message },
    message ? h(Icon, { name: 'alert', size: 14 }) : null,
    message ? h('span', null, message) : null);
}

// A labelled control in a small form (a dialog, the account page): label, control, help, error.
//   error: the message to show under the control    focusOnError: move the cursor here when it appears
//   after: anything that belongs under the error line
export function Field({ label, help = null, error = null, focusOnError = false, hidden = false, after = null, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (error && focusOnError) ref.current?.querySelector('input, select')?.focus();
  }, [error, focusOnError]);
  return h('div', { ref, className: cx('field', error && 'has-error'), hidden },
    h('div', { className: 'field-label' }, label),
    children,
    help ? h('div', { className: 'field-help' }, help) : null,
    h(FieldError, { message: error }),
    after);
}
