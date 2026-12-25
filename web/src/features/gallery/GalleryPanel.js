import { createElement as h, Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.js';
import { animate, reduced } from '../../lib/motion.js';
import { useSite } from '../../lib/site.js';
import { cssUrl, fill } from '../../lib/text.js';

const two = (n) => String(n).padStart(2, '0');

// The photo viewer: one large photo, a strip of thumbnails, previous and next, full screen.
// Which photo is shown lives in `viewer` (hooks/useViewer.js), above this panel.
export function GalleryPanel({ viewer }) {
  const site = useSite();
  const { t, gallery } = site;
  const { index, direction, expanded } = viewer;
  const pic = gallery[index];

  // The large photo changes only once the new file has loaded, so the frame never stands empty.
  const [onShow, setOnShow] = useState(null); // { index, direction }
  const revealed = useRef(null);
  useEffect(() => {
    let wanted = true;
    // The photo the gallery opens on simply appears; a change of photo slides in from its side.
    const slideIn = revealed.current === null || revealed.current === index ? 0 : direction;
    const img = new Image();
    const reveal = () => {
      if (!wanted) return;
      revealed.current = index;
      setOnShow({ index, direction: slideIn });
    };
    img.src = gallery[index].src;
    if (img.complete) reveal(); else img.onload = reveal;
    return () => { wanted = false; };
  }, [gallery, index, direction]);

  const large = useRef(null);
  useLayoutEffect(() => {
    if (onShow?.direction) animate(large.current, [{ opacity: 0.15, transform: `translateX(${onShow.direction * 24}px) scale(.98)` }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'ease-out' });
  }, [onShow]);

  // Keep the thumbnail of the photo in view in the middle of the strip.
  // (An effect, not a layout effect: it measures, so it has to run once the panel is on screen.)
  const thumb = useRef(null);
  useEffect(() => {
    const el = thumb.current;
    if (el) el.parentNode.scrollTo({ left: el.offsetLeft - el.parentNode.clientWidth / 2 + el.offsetWidth / 2, behavior: reduced.matches ? 'instant' : 'smooth' });
  }, [index]);

  // A sideways swipe (or drag) on the photo steps to the next or the previous one. The listeners
  // sit on the photo itself, not in React's props: React listens at the root of the page, and Safari
  // on an iPhone then sends no finger movements from inside an open dialog.
  const picture = useRef(null);
  const swipe = useRef(null);
  useEffect(() => {
    const el = picture.current;
    const down = (e) => {
      swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    };
    const up = (e) => {
      const from = swipe.current;
      if (from?.id !== e.pointerId) return;
      swipe.current = null;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (Math.abs(dx) > Math.max(40, Math.abs(dy))) viewer.step(-Math.sign(dx));
    };
    const cancel = () => { swipe.current = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [viewer]);

  const shownPic = onShow ? gallery[onShow.index] : null;
  return h(Fragment, null,
    h('div', { id: 'picture', ref: picture, style: shownPic ? { '--photo': cssUrl(shownPic.src) } : undefined },
    shownPic ? h('img', { key: onShow.index, ref: large, src: shownPic.src, alt: shownPic.alt || site.name }) : null),
    h('div', { className: 'controls' },
      h('button', { 'data-full': '', 'aria-label': t['gallery.fullAria'], 'aria-pressed': expanded, onClick: () => viewer.expand(!expanded) },
        h(Icon, { id: expanded ? 'shrink' : 'expand' }), h('span', null, expanded ? t['gallery.shrink'] : t['gallery.full'])),
      h('b', { id: 'counter' }, `${two(index + 1)} / ${gallery.length}`),
      h('button', { className: 'round', 'data-slide': -1, 'aria-label': t['gallery.prev'], onClick: () => viewer.step(-1) }, h(Icon, { id: 'left' })),
      h('button', { className: 'round', 'data-slide': 1, 'aria-label': t['gallery.next'], onClick: () => viewer.step(1) }, h(Icon, { id: 'right' }))),
    h('p', { id: 'caption', 'aria-live': 'polite' }, pic.caption || pic.alt || ''),
    h('div', { className: 'strip' },
      gallery.map((item, i) => h('button', { key: i, 'data-image': i, 'aria-label': fill(t['gallery.photoN'], { n: i + 1 }), 'aria-pressed': i === index, ref: i === index ? thumb : null, onClick: () => viewer.show(i) },
        h('img', { alt: '', loading: 'lazy', decoding: 'async', src: item.src })))),
    h('p', null, t['gallery.note']));
}
