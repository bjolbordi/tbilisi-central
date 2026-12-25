import { useEffect } from 'react';
import { useRouter } from '../app/RouterProvider.js';
import { useLatest } from './useLatest.js';

// While `dirty` is true, leaving the page (another address, sign-out, a language switch, closing
// the tab) asks first. The router does the asking; this only tells it whether there is anything
// to lose on the page that is open.
export function useUnsavedGuard(dirty) {
  const { setGuard } = useRouter();
  const latest = useLatest(dirty);
  useEffect(() => {
    const guard = () => latest.current;
    setGuard(guard);
    return () => setGuard(null, guard);
  }, [setGuard, latest]);
}
