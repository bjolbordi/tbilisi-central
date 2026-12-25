// Addresses live after the "#": #/c/tenants, #/c/tenants/<id>, #/g/venue, #/translations ...
// These two helpers read and write them; RouterProvider does the navigating.

export function parseHash(hash = location.hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  return { parts: pathPart.split('/').filter(Boolean).map(decodeURIComponent), query: Object.fromEntries(new URLSearchParams(queryPart)) };
}

export function hashFor(path, query = {}) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v != null && v !== '') u.set(k, v);
  const s = u.toString();
  return `#/${path}${s ? `?${s}` : ''}`;
}
