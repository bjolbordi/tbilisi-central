import { useState, useEffect, useCallback, useRef } from 'react';

// Load something from the server and keep the answer. When `deps` change it loads again, and an
// answer that arrives after a newer question was asked is dropped. While a reload is under way
// the previous data stays, so a list does not flash empty between pages.
//
//   const { data, error, loading, reload } = useLoader(() => get('/dashboard'), []);
//
// Pass `enabled: false` to wait (for example until a record has an id).
export function useLoader(load, deps, { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const ticket = useRef(0);

  // `load` is read afresh whenever one of `deps` changes, like the body of an effect.
  const run = useCallback(async () => {
    const mine = ++ticket.current;
    setState((s) => (s.loading ? s : { ...s, loading: true }));
    try {
      const data = await load();
      if (mine === ticket.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (mine === ticket.current) setState({ data: null, error, loading: false });
    }
  }, deps);

  useEffect(() => {
    if (!enabled) return undefined;
    run();
    // Leaving the page (or asking again) makes any answer still on its way a stale one.
    return () => { ticket.current++; };
  }, [run, enabled]);

  return { ...state, reload: run };
}
