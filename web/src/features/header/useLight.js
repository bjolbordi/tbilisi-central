// Where the lit windows of the bar stand and how many there are, and where the sign hangs: measured
// from the buttons and written on the header as --x, --w and --sign. In a window too narrow for the
// sections the light shows how far down the page the visitor is instead.

import { useLayoutEffect } from 'react';

const PANE = 16; // one window and its frame, as drawn in web/header.css

export function useLight(root, { stop, sign, scene, scenes }) {
  useLayoutEffect(() => {
    const header = root.current;
    const place = () => {
      const width = header.clientWidth;
      const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left - header.getBoundingClientRect().left, width: r.width }; };
      const nav = header.querySelector('nav');
      let at;
      if (nav.offsetWidth) {
        at = box((stop && nav.querySelector(`[data-open="${stop}"]`)) || header.querySelector('.brand'));
        const under = nav.querySelector(`[data-open="${sign}"]`);
        const half = header.querySelector('.sign').offsetWidth / 2;
        if (under) {
          const b = box(under);
          header.style.setProperty('--sign', `${Math.round(Math.max(half + 12, Math.min(width - half - 12, b.left + b.width / 2)))}px`);
        }
      } else {
        const pad = parseFloat(getComputedStyle(header).paddingLeft);
        const part = (width - 2 * pad) / scenes;
        at = { left: pad + scene * part, width: part };
      }
      // Whole windows only.
      const from = Math.round(at.left / PANE);
      header.style.setProperty('--x', `${from * PANE}px`);
      header.style.setProperty('--w', `${Math.max(3, Math.round((at.left + at.width) / PANE) - from) * PANE}px`);
    };
    place();
    const seen = new ResizeObserver(place); // the window, a font that arrives late, another language
    seen.observe(header);
    seen.observe(header.querySelector('nav'));
    return () => seen.disconnect();
  }, [root, stop, sign, scene, scenes]);
}
