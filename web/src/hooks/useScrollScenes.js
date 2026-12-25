// The home page is one tall scroll. As the visitor scrolls, one scene gives way to the next and the
// bar at the foot fills. What that looks like is in features/stage/paint.js, one painter for each
// form of the scenes.
//
// This runs on every animation frame, so it writes styles straight to the elements instead of
// going through React's render. React only hears about it when the active scene changes.

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { paintCards, paintStoreys } from '../features/stage/paint.js';
import { clamp, reduced } from '../lib/motion.js';

// One lasting ref callback per place in a list, so React does not detach and reattach it on every render.
function slots(list) {
  const made = [];
  return (i) => made[i] || (made[i] = (el) => { list[i] = el; });
}

export function useScrollScenes(count, form) {
  const storeys = form !== 'cards';
  const last = count - 1;
  const [active, setActive] = useState(0);
  const painted = useRef(-1);
  // The elements to move. Stage hands them over through `bind` as it renders.
  const nodes = useRef({ main: null, shades: [], frames: [], copy: [], segments: [], floors: [] }).current;
  const bind = useRef(null);
  if (!bind.current) {
    bind.current = {
      main: (el) => { nodes.main = el; },
      shade: slots(nodes.shades), frame: slots(nodes.frames), scene: slots(nodes.copy), segment: slots(nodes.segments), floor: slots(nodes.floors),
    };
  }

  const paint = useCallback(() => {
    const { main } = nodes;
    if (!main) return;
    const raw = last * clamp(scrollY / (main.offsetHeight - innerHeight));
    // With reduced motion the scenes switch in whole steps.
    const p = reduced.matches ? Math.round(raw) : raw;
    const now = Math.round(p);
    if (storeys) paintStoreys(nodes, p, innerHeight); else paintCards(nodes, p);
    if (now !== painted.current) {
      painted.current = now;
      setActive(now);
    }
  }, [last, nodes, storeys]);

  useLayoutEffect(() => {
    let pending = false;
    const frame = () => { pending = false; paint(); };
    const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(frame); } };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    reduced.addEventListener('change', paint);
    paint();
    return () => {
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      reduced.removeEventListener('change', paint);
    };
  }, [paint]);

  // Scroll to a scene; past the last one it wraps to the first.
  const go = useCallback((i) => {
    const { main } = nodes;
    if (!main) return;
    scrollTo({ top: ((i + count) % count) * (main.offsetHeight - innerHeight) / last, behavior: reduced.matches ? 'instant' : 'smooth' });
  }, [count, last, nodes]);

  // The scene in view right now (the state above follows one render later).
  const current = useCallback(() => Math.max(0, painted.current), []);

  return { active, bind: bind.current, paint, go, current };
}
