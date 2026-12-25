// Which section's sign hangs under the bar. A mouse shows it after a moment's rest, so crossing the
// bar does not set it off, and may move onto it; the keyboard shows it at once; a finger never does
// (a tap opens the section). `last` is the sign still drawn while it goes back up.

import { useCallback, useEffect, useRef, useState } from 'react';

const REST = 110;
const LEAVE = 180;

export function useSign(enabled) {
  const [state, setState] = useState({ key: null, last: 'shops' });
  const timer = useRef(0);
  const live = useRef(enabled);
  live.current = enabled;

  const set = useCallback((key) => {
    clearTimeout(timer.current);
    setState((s) => (s.key === key ? s : { key, last: key || s.last }));
  }, []);
  const later = useCallback((key, ms) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (!key || live.current) set(key); }, ms);
  }, [set]);
  const hide = useCallback(() => set(null), [set]);

  useEffect(() => { if (!enabled) hide(); }, [enabled, hide]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const mouse = (fn) => (e) => { if (e.pointerType === 'mouse') fn(); };
  return {
    ...state, hide,
    leave: mouse(() => later(null, LEAVE)),
    keep: { onPointerEnter: mouse(() => clearTimeout(timer.current)), onPointerLeave: mouse(() => later(null, LEAVE)) },
    follow: (key) => ({
      onPointerEnter: mouse(() => later(key, state.key ? 0 : REST)),
      // Focus that a closing panel gives back is not the visitor asking for the sign.
      onFocus: (e) => { if (live.current && e.currentTarget.matches(':focus-visible')) set(key); },
      onBlur: hide,
    }),
  };
}
