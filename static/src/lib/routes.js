
const SEGMENT = { shops: 'shops', station: 'rail', gallery: 'gallery', contact: 'contact' };
const HOME = Object.freeze({ key: 'home', category: '', slug: '' });

const decode = (part) => { try { return decodeURIComponent(part); } catch { return part; } };

export function viewFromPath(site, pathname) {
  const parts = String(pathname).replace(/\/+$/, '').slice(16).split('/').slice(2).map(decode);
  const key = SEGMENT[parts[0]];
  if (!key) return HOME;
  if (key === 'shops' && parts[1] === 'category') return normalise(site, { key, category: parts[2] }) || HOME;
  return normalise(site, { key, slug: key === 'shops' ? parts[1] : '' }) || HOME;
}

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

export const pathInLanguage = (site, code, path) => `/tbilisi-central/${code}${path.slice(17 + site.lang.length)}`;
