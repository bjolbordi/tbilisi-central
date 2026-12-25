import { createElement as h, useRef } from 'react';
import { useToast } from '../../app/ToastProvider.js';
import { Button } from '../../components/Button.js';
import { t } from '../../lib/i18n.js';

// Sixteen letters and digits, without the ones that are easily mixed up (l and 1, O and 0).
export function generatePassword() {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(16)), (n) => abc[n % abc.length]).join('');
}

// A password an administrator sets for someone else: shown as text, so it can be read out or
// copied, with a button that makes a strong one.
export function PasswordField({ value, onChange }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const generate = () => {
    onChange(generatePassword());
    // Select the new password once it is in the field, ready to be copied.
    requestAnimationFrame(() => inputRef.current?.select());
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); toast(t('copied')); } catch { /* the field stays selectable */ }
  };
  return h('div', { className: 'row' },
    h('input', { ref: inputRef, className: 'input mono', type: 'text', value, autoComplete: 'off', onChange: (e) => onChange(e.target.value) }),
    h(Button, { small: true, icon: 'bolt', onClick: generate }, t('generate')),
    h(Button, { small: true, icon: 'copy', title: t('copy'), onClick: copy }));
}
