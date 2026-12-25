
import { useState } from 'react';
import { useSite } from '../../lib/site.js';

export const PHOTO = { shops: 0, rail: 1, gallery: 2, contact: 3, history: 4 };

export function useMenuEntries({ onOpen, onHistory }) {
  const site = useSite();
  const { t, menuPics } = site;
  const entries = site.sections.map((section) => ({
    ...section, photo: menuPics[PHOTO[section.key]],
    action: { 'data-open': section.key, onClick: () => onOpen(section.key) },
  }));
  if (site.timeline.length) {
    entries.push({
      key: 'history', icon: 'history', title: t['nav.history'], desc: t['nav.history.desc'], photo: menuPics[PHOTO.history] || menuPics[PHOTO.gallery],
      action: { 'data-history': '', onClick: onHistory },
    });
  }
  return entries;
}

export function useShownEntry() {
  const [shown, setShown] = useState(0);
  return { shown, follow: (i) => ({ onPointerOver: () => setShown(i), onFocus: () => setShown(i) }) };
}

export const photoProps = (entry) => ({ src: entry.photo, alt: '', decoding: 'async', draggable: false });
