import { createElement as h, useEffect } from 'react';
import { EmptyState } from './EmptyState.js';
import { ApiError } from '../lib/api.js';
import { t, apiErrorText } from '../lib/i18n.js';

// A page that could not be shown: the server's reason if it gave one, a general sentence for
// anything else, and the way back to the first page.
export function PageError({ error }) {
  // An ended session is not a page's problem: the sign-in screen is already on its way.
  const signedOut = error instanceof ApiError && error.status === 401;
  // "Not allowed" and "not there" are answers, and the page says them. Anything else is a fault:
  // logged once per reason, for whoever opens the browser console to see what went wrong.
  const expected = error instanceof ApiError && (error.status === 401 || error.status === 403 || error.status === 404);
  useEffect(() => { if (!expected) console.error(error); }, [error?.message, expected]);
  if (signedOut) return null;
  return h('div', { className: 'card' },
    h(EmptyState, { icon: 'alert', title: error instanceof ApiError ? apiErrorText(error) : t('err.internal') },
      h('a', { className: 'btn', href: '#/' }, t('dashboard'))));
}
