import { useEffect } from 'react';

const CONTROLS = 'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])';

// Bring a form row into view and put the cursor in its first control. This is how a problem named
// in a list (above the form, in a side panel) leads to the field it is about.
//   reveal: { seq } when this row is the one asked for, else null
export function useReveal(ref, reveal) {
  const seq = reveal ? reveal.seq : 0;
  useEffect(() => {
    if (!seq || !ref.current) return undefined;
    const el = ref.current;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const target = el.querySelector(CONTROLS);
    if (!target) return undefined;
    // Focus after the scroll has started, without the jump a plain focus() would cause.
    const timer = setTimeout(() => target.focus({ preventScroll: true }), 150);
    return () => clearTimeout(timer);
  }, [ref, seq]);
}
