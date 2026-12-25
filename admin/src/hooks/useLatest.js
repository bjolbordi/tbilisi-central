import { useRef, useLayoutEffect } from 'react';

// A ref that always holds the newest value, for listeners and timers that outlive one render.
export function useLatest(value) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}
