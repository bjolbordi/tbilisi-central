
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { normalise, pathOf, titleOf, viewFromPath } from '../lib/routes.js';

export function useRouter(site) {
  const [route, setRoute] = useState(() => ({ ...viewFromPath(site, location.pathname), visit: 0 }));
  const latest = useRef(route);
  latest.current = route;

  const write = useCallback((view, replace) => {
    const to = pathOf(site, view) + site.preview;
    if (location.pathname + location.search !== to) history[replace ? 'replaceState' : 'pushState'](null, '', to);
  }, [site]);

  const open = useCallback((key, category, slug) => {
    const view = normalise(site, { key, category, slug });
    if (!view || view.key === 'home') return;
    write(view, false);
    flushSync(() => setRoute((r) => ({ ...view, visit: r.visit + 1 })));
  }, [site, write]);

  const refine = useCallback(({ category, slug }) => {
    const now = latest.current;
    const view = normalise(site, { key: now.key, category, slug });
    if (!view || view.key !== 'shops') return;
    write(view, true);
    if (view.category === now.category && view.slug === now.slug) return;
    latest.current = { ...now, ...view };
    setRoute((r) => ({ ...r, ...view }));
  }, [site, write]);

  const closed = useCallback(() => {
    write({ key: 'home' }, false);
    setRoute((r) => (r.key === 'home' ? r : { key: 'home', category: '', slug: '', visit: r.visit }));
  }, [write]);

  useEffect(() => {
    const onPop = () => setRoute((r) => ({ ...viewFromPath(site, location.pathname), visit: r.visit + 1 }));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, [site]);

  useEffect(() => { document.title = titleOf(site, route); }, [site, route.key, route.category, route.slug]);

  return { route, path: pathOf(site, route), open, refine, closed };
}
