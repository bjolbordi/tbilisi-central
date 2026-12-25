
import { clamp } from '../../lib/motion.js';

const smooth = (t) => t * t * (3 - 2 * t);

function shade(shades, p) {
  const wide = 1 - clamp((p - 0.25) * 2);
  const right = Math.max(clamp(1.5 - Math.abs(p - 2) * 2), clamp((p - 3.25) * 2));
  shades[0].style.opacity = wide;
  shades[1].style.opacity = 1 - wide - right;
  shades[2].style.opacity = right;
}

export function paintCards({ shades, frames, copy, segments }, p) {
  const now = Math.round(p);
  shade(shades, p);
  frames.forEach((frame, i) => {
    const d = p - i;
    const t = clamp((d + 0.74) / 0.48);
    frame.style.opacity = i ? smooth(t) : 1;
    if (i === 2) frame.style.clipPath = t === 1 ? 'none' : `inset(0 ${(1 - t) * 50}%)`;
    frame.style.visibility = d > 0.75 || d < -0.75 ? 'hidden' : 'visible';
    frame.style.transform = `scale(${1 + Math.max(0, d) * (i === 0 ? 1.06 : 0.54) + Math.min(0, d) * -0.18})`;
    const scene = copy[i];
    scene.style.opacity = clamp(1.45 - Math.abs(d) * 3.6);
    scene.style.transform = `translate(${(i % 2 ? -1 : 1) * d * 80}px,${-d * 62}px)`;
    scene.inert = now !== i || Math.abs(d) > 0.39;
    segments[i].style.transform = `scaleX(${clamp(1 + d)})`;
  });
}

const BUILT = 0.26; // the whole scene stands up to this distance from its resting place
const GONE = 0.44; // and has been taken down at this one
const FROM = 0.27; // the slab enters here on the way to the next scene, and is gone at 1 - FROM

export function paintStoreys({ shades, frames, copy, segments, floors }, p, height) {
  const now = Math.round(p);
  shade(shades, p);
  const risen = (i) => (i ? smooth(clamp((p - i + 1 - FROM) / (1 - 2 * FROM))) : 1);
  copy.forEach((scene, i) => {
    const d = p - i;
    const up = risen(i);
    const next = i + 1 < copy.length ? risen(i + 1) : 0;
    const frame = frames[i];
    const shown = up > 0 && next < 1;
    frame.style.visibility = shown ? 'visible' : 'hidden';
    if (shown) {
      const y = (1 - up) * height;
      frame.style.transform = `translate3d(0,${y}px,0)`;
      frame.firstElementChild.style.transform = `translate3d(0,${-0.72 * y - next * height * 0.16}px,0) scale(${1 + Math.max(0, d) * (i ? 0.32 : 0.7)})`;
    }
    const floor = floors[i]; // the slab above the photo of scene i; the first scene has none
    if (floor) {
      const passing = up > 0 && up < 1;
      floor.style.visibility = passing ? 'visible' : 'hidden';
      if (passing) {
        floor.style.transform = `translate3d(0,${(1 - up) * height}px,0)`;
        floor.style.setProperty('--up', up); // its words and its windows light up on the way (storeys.css)
      }
    }
    const k = clamp((GONE - Math.abs(d)) / (GONE - BUILT));
    scene.style.visibility = k ? 'visible' : 'hidden';
    if (k || scene.style.getPropertyValue('--k') !== '0') scene.style.setProperty('--k', k);
    scene.style.setProperty('--way', d > 0 ? -1 : 1);
    scene.inert = now !== i || k < 0.15;
    segments[i].style.transform = `scaleX(${clamp(1 + d)})`;
  });
}
