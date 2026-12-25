// The content of the page. The server builds it from the admin's records (src/server/public.js,
// landing()) and hands it over as window.TC; components read it through useSite().

import { createContext, useContext } from 'react';

const SiteContext = createContext(null);

export const SiteProvider = SiteContext.Provider;
export const useSite = () => useContext(SiteContext);

// The record as sent, plus the few things every component would otherwise work out again.
export function createSite(data, search = '') {
  const t = data.t;
  // The sections of the site, in menu order. The gallery is left out while it has no photos.
  const sections = [
    { key: 'shops', icon: 'bag', title: t['nav.shops'], desc: t['nav.shops.desc'] },
    { key: 'rail', icon: 'train', title: t['nav.rail'], desc: t['nav.rail.desc'] },
    { key: 'gallery', icon: 'photo', title: t['nav.gallery'], desc: t['nav.gallery.desc'] },
    { key: 'contact', icon: 'pin', title: t['nav.contact'], desc: t['nav.contact.desc'] },
  ].filter((section) => section.key !== 'gallery' || data.gallery.length > 0);
  return {
    ...data,
    sections,
    section: (key) => sections.find((section) => section.key === key) || null,
    // Everything the side panel can show.
    panels: ['menu', ...sections.map((section) => section.key), 'credits'],
    railway: data.venue.railway || {},
    // A member of staff looking at unpublished work keeps "?preview=1" on every address.
    preview: new URLSearchParams(search).get('preview') === '1' ? '?preview=1' : '',
  };
}

// Notices written in the admin for one place on the site ("site" means everywhere).
export const noticesFor = (site, place) => site.notices.filter((n) => n.placements.includes(place) || n.placements.includes('site'));
