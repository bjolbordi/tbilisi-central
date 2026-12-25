// The photo viewer: which photo is shown, and whether it fills the screen.
// Kept above the gallery panel, so the gallery opens again on the photo the visitor left.

import { useCallback, useEffect, useRef, useState } from 'react';

export function useViewer(count) {
  // direction: which way the last change went (-1, 0, 1), for the slide-in.
  const [shown, setShown] = useState({ index: 0, direction: 0 });
  const [expanded, setExpanded] = useState(false);
  // What is true this instant, for handlers that run before the next render.
  const live = useRef({ index: 0, expanded: false, ownScreen: false }).current;
  live.index = shown.index;

  const show = useCallback((n) => {
    if (count) setShown((s) => ({ index: ((n % count) + count) % count, direction: Math.sign(n - s.index) }));
  }, [count]);

  const step = useCallback((by) => {
    if (count) setShown((s) => ({ index: (s.index + by + count) % count, direction: Math.sign(by) }));
  }, [count]);

  // Fill the screen with the photo, or go back. The browser's own full screen is asked for where
  // it exists; `ownScreen` remembers that it was this page that asked, so it only ever leaves a
  // full screen it entered itself.
  const expand = useCallback((on) => {
    live.expanded = on;
    setExpanded(on);
    if (on && !document.fullscreenElement && document.fullscreenEnabled) {
      live.ownScreen = true;
      document.documentElement.requestFullscreen()
        .then(() => { if (!live.expanded && document.fullscreenElement) document.exitFullscreen().catch(() => {}); })
        .catch(() => { live.ownScreen = false; });
    } else if (!on && live.ownScreen) {
      live.ownScreen = false;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  }, [live]);

  // The visitor left full screen with the browser's own control: the viewer follows.
  useEffect(() => {
    const onChange = () => { if (live.ownScreen && !document.fullscreenElement) expand(false); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [expand, live]);

  return { index: shown.index, direction: shown.direction, expanded, show, step, expand, live };
}
