import { useEffect } from 'react';
import { useLatest } from './useLatest.js';

// Cmd (or Ctrl) with a letter, anywhere on the page. The browser's own action for the
// combination (save page, focus the address bar) is always held back.
// `plain: true` ignores the combination when Shift or Alt is also down.
export function useHotkey(letter, handler, { plain = false } = {}) {
  const latest = useLatest(handler);
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== letter) return;
      if (plain && (e.shiftKey || e.altKey)) return;
      e.preventDefault();
      latest.current(e);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [letter, plain, latest]);
}
