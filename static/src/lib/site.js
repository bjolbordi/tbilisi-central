
import { createContext, useContext } from 'react';

const SiteContext = createContext(null);

export const SiteProvider = SiteContext.Provider;
export const useSite = () => useContext(SiteContext);

export function createSite(data, search = '') {
  const t = data.t;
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
    panels: ['menu', ...sections.map((section) => section.key), 'credits'],
    railway: data.venue.railway || {},
    preview: new URLSearchParams(search).get('preview') === '1' ? '?preview=1' : '',
  };
}

export const noticesFor = (site, place) => site.notices.filter((n) => n.placements.includes(place) || n.placements.includes('site'));
