import { createElement as h, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToast } from './ToastProvider.js';
import { useI18n } from './I18nProvider.js';
import { auth, get, post, fetchSession, ApiError, SIGNED_OUT_EVENT } from '../lib/api.js';
import { t, storedLang } from '../lib/i18n.js';

const SessionContext = createContext(null);

// Who is signed in and what the server said the admin looks like for them:
//   status          'boot' while the first answer is awaited, 'error' if it never came, then 'ready'
//   user            the signed-in person, or null
//   needsSetup      true when no account exists yet (the first-run screen)
//   config          languages, site address, password and upload limits
//   schema          collections, globals, sidebar, routes and this person's permissions
//   stringOverrides the site wording changed by staff (used to preview opening hours)
//   newMessages     unread visitor messages, for the badge in the sidebar
// and the ways to change them: signIn, signOut, setUser, setStringOverrides, setNewMessages.
export const useSession = () => useContext(SessionContext);

const SIGNED_OUT = { user: null, schema: null, needsSetup: false, newMessages: 0 };

export function SessionProvider({ children }) {
  const toast = useToast();
  const { setLang } = useI18n();
  const [state, setState] = useState({ status: 'boot', error: null, config: null, stringOverrides: {}, ...SIGNED_OUT });

  // Everything a signed-in person's screens are drawn from. Nothing is shown before it is here.
  const start = useCallback(async (user, csrf) => {
    auth.csrf = csrf || '';
    auth.signedIn = true;
    let schema;
    let strings;
    try {
      [schema, strings] = await Promise.all([get('/schema'), get('/strings')]);
    } catch (err) {
      auth.signedIn = false;
      throw err;
    }
    setLang(storedLang() || user.uiLang || 'ka');
    setState((s) => ({ ...s, status: 'ready', error: null, user, schema, config: schema.config, stringOverrides: strings.overrides, needsSetup: false }));
    get('/dashboard').then((d) => setState((s) => ({ ...s, newMessages: d.newMessages }))).catch(() => {});
  }, [setLang]);

  // When the page opens: is someone already signed in?
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let session;
      try {
        session = await fetchSession();
      } catch {
        if (!cancelled) setState((s) => ({ ...s, status: 'error', error: new ApiError(0, { error: 'network' }) }));
        return;
      }
      if (cancelled) return;
      auth.csrf = session.csrf || '';
      if (!session.user) {
        setState((s) => ({ ...s, status: 'ready', config: session.config, needsSetup: session.needsSetup }));
        return;
      }
      setState((s) => ({ ...s, config: session.config }));
      try {
        await start(session.user, session.csrf);
      } catch (error) {
        if (!cancelled) setState((s) => ({ ...s, status: 'error', error }));
      }
    })();
    return () => { cancelled = true; };
  }, [start]);

  // The server ended the session under us (it expired, or the account was switched off).
  useEffect(() => {
    const onGone = () => {
      auth.signedIn = false;
      setState((s) => ({ ...s, ...SIGNED_OUT }));
      toast(t('err.unauthenticated'), 'bad');
    };
    window.addEventListener(SIGNED_OUT_EVENT, onGone);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onGone);
  }, [toast]);

  // `res` is the answer of /login or /setup.
  const signIn = useCallback((res) => start(res.user, res.csrf), [start]);

  const signOut = useCallback(async () => {
    try { await post('/logout'); } catch { /* the session may already be gone */ }
    auth.signedIn = false;
    auth.csrf = '';
    history.replaceState(null, '', '#/');
    setState((s) => ({ ...s, ...SIGNED_OUT }));
  }, []);

  const setUser = useCallback((user) => setState((s) => ({ ...s, user })), []);
  const setStringOverrides = useCallback((stringOverrides) => setState((s) => ({ ...s, stringOverrides })), []);
  const setNewMessages = useCallback((newMessages) => setState((s) => (s.newMessages === newMessages ? s : { ...s, newMessages })), []);

  const value = useMemo(() => ({ ...state, signIn, signOut, setUser, setStringOverrides, setNewMessages }),
    [state, signIn, signOut, setUser, setStringOverrides, setNewMessages]);
  return h(SessionContext.Provider, { value }, children);
}
