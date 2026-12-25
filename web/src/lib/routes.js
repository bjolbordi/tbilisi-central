// Every view has its own address, so it can be linked, shared and found.
// This file is the one place that knows how an address and a view relate. No React, no page access:
// Node can test it.

const SEGMENT = { shops: 'shops', station: 'rail', gallery: 'gallery', contact: 'contact' };
const HOME = Object.freeze({ key: 'home', category: '', slug: '' });

const decode = (part) => { try { return decodeURIComponent(part); } catch { return part; } };

// "/ka/shops/zoommer" gives { key: 'shops', category: '', slug: 'zoommer' }. Anything unknown is home.
export function viewFromPath(site, pathname) {
  const parts = String(pathname).replace(/\/+$/, '').split('/').slice(2).map(decode);
  const key = SEGMENT[parts[0]];
  if (!key) return HOME;
  if (key === 'shops' && parts[1] === 'category') return normalise(site, { key, category: parts[2] }) || HOME;
  return normalise(site, { key, slug: key === 'shops' ? parts[1] : '' }) || HOME;
}

// A view as the page can show it: an unknown panel is refused (null), an unknown category or shop is dropped.
export function normalise(site, { key, category = '', slug = '' }) {
  if (key === 'home') return HOME;
  if (!site.panels.includes(key)) return null;
  if (key !== 'shops') return { key, category: '', slug: '' };
  return {
    key,
    category: site.categories.some((c) => c.slug === category) ? category : '',
    slug: site.tenants.some((t) => t.slug === slug) ? slug : '',
  };
}

// The menu and the photo credits are part of the home page, not pages of their own.
export function pathOf(site, { key, category, slug }) {
  if (key === 'shops') return site.path.shops + (slug ? `/${slug}` : category ? `/category/${category}` : '');
  return site.path[key] || site.path.home;
}

export function titleOf(site, { key, category, slug }) {
  if (key === 'shops' && slug) {
    const tenant = site.tenants.find((t) => t.slug === slug);
    if (tenant) return `${tenant.title} | ${site.name}`;
  }
  if (key === 'shops' && category) {
    const found = site.categories.find((c) => c.slug === category);
    if (found) return `${found.name} | ${site.name}`;
  }
  return site.titles[key] || site.titles.home;
}

// The same page in another language: "/ka/shops" gives "/en/shops".
export const pathInLanguage = (site, code, path) => `/${code}${path.slice(site.lang.length + 1)}`;
