import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Everything here is local configuration. No secrets live in this file:
// the only secrets (password hashes, session tokens) are created at run time
// inside the data directory, which is not committed.
const host = process.env.TC_HOST || '127.0.0.1';
const port = Number(process.env.TC_PORT || 3311);

export const config = {
  root,
  host,
  port,
  dataDir: process.env.TC_DATA_DIR || path.join(root, 'data'),
  // Public address of the visitor site, used for canonical URLs, hreflang and the sitemap.
  // While it is a local address the site asks search engines to stay away (see Public.indexable).
  siteUrl: (process.env.TC_SITE_URL || `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`).replace(/\/+$/, ''),
  // Other origins allowed to read the public JSON API from a browser (comma separated). None by
  // default: the site itself is served by this server, so it reads the API from its own origin.
  publicOrigins: (process.env.TC_PUBLIC_ORIGINS || '')
    .split(',').map((s) => s.trim()).filter(Boolean),
  // Development aid for the people building the visitor site: the public API then also returns
  // unpublished and unverified records, each response marked "preview": true. Never switch on in production.
  publicPreview: process.env.TC_PUBLIC_PREVIEW === '1',
  // Set when the site is served over HTTPS, so the session cookie is sent only over HTTPS.
  secureCookies: process.env.TC_SECURE_COOKIES === '1',
  // Set only behind one reverse proxy. The address of the visitor is then read from the last entry
  // of X-Forwarded-For (the one that proxy added), never from what the client sent itself.
  trustProxy: process.env.TC_TRUST_PROXY === '1',
  // Extra host names the admin may be opened under (comma separated), besides localhost, TC_HOST and
  // the host of TC_SITE_URL. Example: TC_ALLOWED_HOSTS=admin.example.ge,192.168.1.20
  allowedHosts: (process.env.TC_ALLOWED_HOSTS || '').split(',').map((s) => s.trim()).filter(Boolean),
  // React's development build, with its warnings in the browser console. For working on the
  // components only: it is several times larger and slower.
  reactDev: process.env.TC_REACT_DEV === '1',
  // Which version of the 3D tour the site shows, whatever the admin says (a folder name under
  // web/tours/, such as 0.9). Empty: the version chosen in the admin. For tests and for comparing.
  tour: process.env.TC_TOUR || '',
  locales: ['ka', 'en'],
  defaultLocale: 'ka',
  timezone: 'Asia/Tbilisi',
  sessionHours: 12,
  maxLoginAttempts: 5,
  lockMinutes: 10,
  minPasswordLength: 10,
  versionsPerDoc: 50,
  maxJsonBytes: 1024 * 1024,
  maxUploadBytes: 12 * 1024 * 1024,
};

export const ROLES = ['owner', 'admin', 'editor', 'translator', 'viewer'];
