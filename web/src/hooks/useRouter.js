// Which view is open, kept in step with the address bar in both directions.
//
// A route is { key, category, slug, visit }:
//   key       'home', or the panel that is open: 'menu', 'shops', 'rail', 'gallery', 'contact', 'credits'
//   category  the category picked in the shop list
//   slug      the shop whose card is open
//   visit     goes up each time a panel is opened, so a panel opened again starts fresh

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { normalise, pathOf, titleOf, viewFromPath } from '../lib/routes.js';

export function useRouter(site) {
  const [route, setRoute] = useState(() => ({ ...viewFromPath(site, location.pathname), visit: 0 }));
  // The route as of this instant, for handlers that fire again before the next render.
  const latest = useRef(route);
  latest.current = route;

  // Put a view's address in the address bar, unless it is there already.
  const write = useCallback((view, replace) => {
    const to = pathOf(site, view) + site.preview;
    if (location.pathname + location.search !== to) history[replace ? 'replaceState' : 'pushState'](null, '', to);
  }, [site]);

  // Open a panel. A new entry in the browser's history, so Back returns to where the visitor was.
  const open = useCallback((key, category, slug) => {
    const view = normalise(site, { key, category, slug });
    if (!view || view.key === 'home') return;
    write(view, false);
    // Drawn at once, inside the visitor's click or key press: the dialog has to open and take the
    // focus within that same gesture, and the next click may already be aimed at what it shows.
    flushSync(() => setRoute((r) => ({ ...view, visit: r.visit + 1 })));
  }, [site, write]);

  // A change inside the shop list (another category, a card opened or closed): same history entry.
  const refine = useCallback(({ category, slug }) => {
    const now = latest.current;
    const view = normalise(site, { key: now.key, category, slug });
    if (!view || view.key !== 'shops') return;
    write(view, true);
    if (view.category === now.category && view.slug === now.slug) return;
    latest.current = { ...now, ...view };
    setRoute((r) => ({ ...r, ...view }));
  }, [site, write]);

  // The panel has closed (button, Escape, a click beside it, or the 3D tour taking over).
  const closed = useCallback(() => {
    write({ key: 'home' }, false);
    setRoute((r) => (r.key === 'home' ? r : { key: 'home', category: '', slug: '', visit: r.visit }));
  }, [write]);

  // Back and Forward: show what the address says, without writing a new entry.
  useEffect(() => {
    const onPop = () => setRoute((r) => ({ ...viewFromPath(site, location.pathname), visit: r.visit + 1 }));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, [site]);

  useEffect(() => { document.title = titleOf(site, route); }, [site, route.key, route.category, route.slug]);

  return { route, path: pathOf(site, route), open, refine, closed };
}
