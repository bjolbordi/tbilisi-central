import { createElement as h, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from './DialogProvider.js';
import { parseHash } from '../lib/router.js';
import { t } from '../lib/i18n.js';

const RouterContext = createContext(null);

// const { route, navigate, replaceSilently, mayLeave, setGuard } = useRouter();
//   route                     { hash, parts, query, key }. `key` grows with every navigation, so
//                             a page keyed on it starts afresh each time, as a new page should.
//   navigate(hash, { force }) go to another address; `force` skips the unsaved-changes question
//   replaceSilently(hash)     rewrite the address in place (list filters, a new record's id)
//                             without the page being drawn again
//   mayLeave()                asks about unsaved changes if there are any; true means "go on"
//   setGuard(fn)              the open page says how to tell whether it has unsaved changes
export const useRouter = () => useContext(RouterContext);

const here = () => location.hash || '#/';
const read = (key) => ({ ...parseHash(), hash: here(), key });

export function RouterProvider({ children }) {
  const confirm = useConfirm();
  const [route, setRoute] = useState(() => read(0));
  const guard = useRef(null);      // () => true while the open page has unsaved changes
  const shown = useRef(here());    // the address of the page that is drawn
  const skip = useRef(false);      // the next address change is our own step back: ignore it

  const askToLeave = useCallback(() => confirm({ title: t('unsaved'), text: t('unsavedText'), confirm: t('leave'), danger: true }), [confirm]);

  const mayLeave = useCallback(async () => {
    if (guard.current && guard.current() && !(await askToLeave())) return false;
    guard.current = null;
    return true;
  }, [askToLeave]);

  useEffect(() => {
    const onHash = async () => {
      if (skip.current) { skip.current = false; return; }
      const next = here();
      if (guard.current && guard.current() && shown.current !== next && !(await askToLeave())) {
        // Stay: put the old address back without treating that as a navigation.
        skip.current = true;
        location.hash = shown.current;
        setTimeout(() => { skip.current = false; }, 50);
        return;
      }
      guard.current = null;
      shown.current = next;
      setRoute((r) => read(r.key + 1));
      window.scrollTo(0, 0);
    };
    const onUnload = (e) => { if (guard.current && guard.current()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [askToLeave]);

  const navigate = useCallback((hash, { force = false } = {}) => {
    if (force) guard.current = null;
    location.hash = hash;
  }, []);

  const replaceSilently = useCallback((hash) => {
    history.replaceState(null, '', hash);
    shown.current = hash;
  }, []);

  // `onlyIf` lets a page that is going away take down its own guard and no one else's.
  const setGuard = useCallback((fn, onlyIf) => {
    if (onlyIf === undefined || guard.current === onlyIf) guard.current = fn;
  }, []);

  const value = useMemo(() => ({ route, navigate, replaceSilently, mayLeave, setGuard }), [route, navigate, replaceSilently, mayLeave, setGuard]);
  return h(RouterContext.Provider, { value }, children);
}
