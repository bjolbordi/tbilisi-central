// Calls to the admin API. The session cookie travels by itself; the CSRF token is sent as a header
// on every write.

// What the client must know about the session to make a call. SessionProvider keeps it current.
export const auth = { csrf: '', signedIn: false };

// Sent on window when the server says the session is gone while someone was signed in.
export const SIGNED_OUT_EVENT = 'tc:signedout';

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || `http${status}`);
    this.status = status;
    this.code = data?.error || 'network';
    this.data = data || {};
  }
}

// The two refusals a page can decide by itself, before asking the server: this person may not
// open it, or the address names nothing.
export const forbidden = () => new ApiError(403, { error: 'forbidden' });
export const notFound = () => new ApiError(404, { error: 'notFound' });

export async function api(method, url, body, { raw = false, headers = {} } = {}) {
  const h = { Accept: 'application/json', ...headers };
  if (method !== 'GET' && auth.csrf) h['X-CSRF-Token'] = auth.csrf;
  let payload;
  if (raw) payload = body;
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try {
    res = await fetch(`/api/admin${url}`, { method, headers: h, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, { error: 'network' });
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    if (res.status === 401 && data?.error === 'unauthenticated' && auth.signedIn) window.dispatchEvent(new CustomEvent(SIGNED_OUT_EVENT));
    throw new ApiError(res.status, data);
  }
  return data;
}

export const get = (url) => api('GET', url);
export const post = (url, body = {}) => api('POST', url, body);
export const put = (url, body) => api('PUT', url, body);
export const del = (url) => api('DELETE', url);

export function qs(params) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v != null && v !== '') u.set(k, v);
  const s = u.toString();
  return s ? `?${s}` : '';
}

// One file per request, sent as the request body.
export async function uploadFile(file, { archive = false } = {}) {
  return api('POST', `/media${qs({ filename: file.name, archive: archive ? '1' : '' })}`, file, { raw: true, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
}

// Who is signed in, asked once when the page opens. A network failure throws.
export async function fetchSession() {
  const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
  return res.json();
}
