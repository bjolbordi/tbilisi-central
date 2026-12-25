// Addresses and the "unsaved changes" guard, shared by the frame and the pages.

export const nav = { guard: null, current: null, skip: false, route: null };

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  return { parts: pathPart.split('/').filter(Boolean).map(decodeURIComponent), query: Object.fromEntries(new URLSearchParams(queryPart)) };
}

export function hashFor(path, query = {}) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v != null && v !== '') u.set(k, v);
  const s = u.toString();
  return `#/${path}${s ? `?${s}` : ''}`;
}

// replace: change the address without adding a step to the browser's history.
export function go(hash, { replace = false, silent = false } = {}) {
  if (replace) {
    history.replaceState(null, '', hash);
    nav.current = hash;
    if (!silent && nav.route) nav.route();
  } else {
    location.hash = hash;
  }
}
