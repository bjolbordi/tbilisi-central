import { useEffect, useMemo } from 'react';
import { useLatest } from './useLatest.js';

// A version of `fn` that waits until the calls stop for `ms` before running once, with the last
// arguments. A call still waiting when the component goes away is dropped.
export function useDebounced(fn, ms = 250) {
  const latest = useLatest(fn);
  const debounced = useMemo(() => {
    let timer;
    const call = (...args) => { clearTimeout(timer); timer = setTimeout(() => latest.current(...args), ms); };
    call.cancel = () => clearTimeout(timer);
    return call;
  }, [latest, ms]);
  useEffect(() => debounced.cancel, [debounced]);
  return debounced;
}
