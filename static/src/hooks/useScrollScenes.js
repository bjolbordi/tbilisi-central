
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { paintCards, paintStoreys } from '../features/stage/paint.js';
import { clamp, reduced } from '../lib/motion.js';

function slots(list) {
  const made = [];
  return (i) => made[i] || (made[i] = (el) => { list[i] = el; });
}

export function useScrollScenes(count, form) {
  const storeys = form !== 'cards';
  const last = count - 1;
  const [active, setActive] = useState(0);
  const painted = useRef(-1);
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

  const go = useCallback((i) => {
    const { main } = nodes;
    if (!main) return;
    scrollTo({ top: ((i + count) % count) * (main.offsetHeight - innerHeight) / last, behavior: reduced.matches ? 'instant' : 'smooth' });
  }, [count, last, nodes]);

  const current = useCallback(() => Math.max(0, painted.current), []);

  return { active, bind: bind.current, paint, go, current };
}
