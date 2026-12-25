// What the menu lists, the same for every form it can take (see forms.js).

import { useState } from 'react';
import { useSite } from '../../lib/site.js';

// Places in the admin's "Menu photos", in this order.
export const PHOTO = { shops: 0, rail: 1, gallery: 2, contact: 3, history: 4 };

// Every section of the site, and the history while it has something to tell. `action` holds what
// makes the entry work and is spread on its button.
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

// The entry the menu shows a photo of: the last one under the pointer or the focus. `follow(i)` is
// spread on the button of entry i.
export function useShownEntry() {
  const [shown, setShown] = useState(0);
  return { shown, follow: (i) => ({ onPointerOver: () => setShown(i), onFocus: () => setShown(i) }) };
}

// A photo of an entry, or nothing while the admin has not chosen one. Decoration: the entry has its name in words.
export const photoProps = (entry) => ({ src: entry.photo, alt: '', decoding: 'async', draggable: false });
