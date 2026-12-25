
export const reduced = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener() {}, removeEventListener() {} };

export const clamp = (x) => Math.min(1, Math.max(0, x));

export function animate(el, keyframes, options) {
  if (el && !reduced.matches) el.animate(keyframes, options);
}
