import { createElement as h, useState, useRef } from 'react';
import { Button } from './Button.js';

// A button that runs something slow. While `action` is under way the button shows that it is
// working and cannot be pressed again. `before`, if given, is asked first (a confirmation, a save
// that has to succeed); the work starts only when it answers true.
export function ActionButton({ before = null, action, ...button }) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const onClick = async () => {
    if (running.current) return;
    if (before && !(await before())) return;
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return h(Button, { ...button, busy, onClick });
}
