
import { useCallback, useEffect, useRef, useState } from 'react';

export function useViewer(count) {
  const [shown, setShown] = useState({ index: 0, direction: 0 });
  const [expanded, setExpanded] = useState(false);
  const live = useRef({ index: 0, expanded: false, ownScreen: false }).current;
  live.index = shown.index;

  const show = useCallback((n) => {
    if (count) setShown((s) => ({ index: ((n % count) + count) % count, direction: Math.sign(n - s.index) }));
  }, [count]);

  const step = useCallback((by) => {
    if (count) setShown((s) => ({ index: (s.index + by + count) % count, direction: Math.sign(by) }));
  }, [count]);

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

  useEffect(() => {
    const onChange = () => { if (live.ownScreen && !document.fullscreenElement) expand(false); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [expand, live]);

  return { index: shown.index, direction: shown.direction, expanded, show, step, expand, live };
}
