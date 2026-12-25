import { useEffect, useLayoutEffect } from 'react';

// Heights have to be measured, so this is one of the few places that touch an element directly.
function fit(el, max) {
  // Something that is not on screen (a closed tab, a closed list item) measures as nothing. It is
  // fitted when it shows: see the observer below.
  if (!el || !el.offsetParent) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
}

// One observer for every growing field on the page. It reports when a field's width changes,
// which is also what happens when the field comes on screen.
const watched = new WeakMap();   // element -> { width, refit }
let observer = null;

function watch(el, refit) {
  observer ||= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const state = watched.get(entry.target);
      const width = Math.round(entry.contentRect.width);
      if (!state || state.width === width) continue;
      state.width = width;
      // On the next frame: an observer may not resize what it is observing in its own round.
      requestAnimationFrame(state.refit);
    }
  });
  watched.set(el, { width: -1, refit });
  observer.observe(el);
  return () => { observer.unobserve(el); watched.delete(el); };
}

// Let a textarea be as tall as its text, up to `max` pixels: as it is typed in, when it first
// shows, and when its width changes (the lines wrap differently). `max: 0` switches this off.
export function useAutoGrow(ref, value, max) {
  useLayoutEffect(() => { if (max) fit(ref.current, max); }, [ref, value, max]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !max) return undefined;
    return watch(el, () => fit(el, max));
  }, [ref, max]);
}
