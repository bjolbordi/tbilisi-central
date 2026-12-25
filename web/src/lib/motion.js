// Motion that follows the visitor's "reduce motion" setting.

// (Outside a browser, as in the Node tests, there is no such setting: motion counts as allowed.)
export const reduced = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false, addEventListener() {}, removeEventListener() {} };

export const clamp = (x) => Math.min(1, Math.max(0, x));

// A short entrance. Skipped entirely when the visitor asked for less motion.
export function animate(el, keyframes, options) {
  if (el && !reduced.matches) el.animate(keyframes, options);
}
