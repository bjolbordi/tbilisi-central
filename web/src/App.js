import { createElement as h, Fragment, useCallback, useEffect, useRef } from 'react';
import { useSite } from './lib/site.js';
import { useRouter } from './hooks/useRouter.js';
import { useScrollScenes } from './hooks/useScrollScenes.js';
import { useViewer } from './hooks/useViewer.js';
import { usePageKeys } from './hooks/usePageKeys.js';
import { useMenuForm } from './hooks/useMenuForm.js';
import { Header } from './features/header/Header.js';
import { EavesHeader } from './features/header/EavesHeader.js';
import { Stage } from './features/stage/Stage.js';
import { Panel } from './features/panel/Panel.js';
import { MenuPanel } from './features/menu/MenuPanel.js';
import { MenuFormPicker } from './features/menu/MenuFormPicker.js';
import { ShopsPanel } from './features/shops/ShopsPanel.js';
import { RailPanel } from './features/rail/RailPanel.js';
import { ContactPanel } from './features/contact/ContactPanel.js';
import { GalleryPanel } from './features/gallery/GalleryPanel.js';
import { CreditsPanel } from './features/credits/CreditsPanel.js';

// The whole page: the header, the scrolling home page, and the side panel that every other view
// opens in. The pieces of state that outlive a single view are held here:
//   router  which view is open, in step with the address bar
//   scenes  which scene of the home page is in view
//   viewer  which photo the gallery shows, and whether it fills the screen
//   menuForm  the form the menu takes
export function App() {
  const site = useSite();
  const router = useRouter(site);
  const scenes = useScrollScenes(site.scenes.length, site.sceneForm);
  const viewer = useViewer(site.gallery.length);
  const [menuForm, pickMenuForm] = useMenuForm(site);
  const dialog = useRef(null);
  const timeline = useRef(null);
  const { route } = router;
  const inMenu = route.key === 'menu';

  const open = useCallback((key, category, slug) => {
    if (viewer.live.expanded) viewer.expand(false);
    router.open(key, category, slug);
  }, [router.open, viewer.expand, viewer.live]);

  const closed = useCallback(() => {
    if (viewer.live.expanded) viewer.expand(false);
    router.closed();
  }, [router.closed, viewer.expand, viewer.live]);

  // "History" in the menu: close the panel, jump to the last scene and land on its timeline.
  const showHistory = useCallback(() => {
    dialog.current.close();
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    scenes.paint();
    timeline.current?.reveal();
  }, [scenes.paint]);

  usePageKeys({ dialog, scenes, viewer });

  // A handle on the page for code outside React: the 3D tour's host script and the landing checks
  // (web/tour-host.js). Read only, apart from opening a panel and sizing the viewer.
  useEffect(() => {
    window.tcPage = {
      open,
      expand: viewer.expand,
      get current() { return scenes.current(); },
      get slide() { return viewer.live.index; },
      get expanded() { return viewer.live.expanded; },
    };
    return () => { delete window.tcPage; };
  }, [open, viewer.expand, viewer.live, scenes.current]);

  return h(Fragment, null,
    site.headerForm === 'bar'
      ? h(Header, { path: router.path, onOpen: open, onGo: scenes.go })
      : h(EavesHeader, { path: router.path, route, scene: scenes.active, onOpen: open, onGo: scenes.go }),
    h(Stage, { scenes, onOpen: open, timeline }),
    h(Panel, {
      ref: dialog, route, title: panelTitle(site, route.key), wide: viewer.expanded, onOpen: open, onClosed: closed,
      look: inMenu && menuForm !== 'panel' ? menuForm : undefined,
      tools: inMenu ? h(MenuFormPicker, { form: menuForm, onPick: pickMenuForm }) : null,
      // A request to close (the Back gesture on a phone, for one) first leaves the full-screen photo.
      onCancel: (e) => { if (viewer.live.expanded) { e.preventDefault(); viewer.expand(false); } },
    }, panelBody({ route, router, viewer, menuForm, open, showHistory })));
}

function panelTitle(site, key) {
  if (key === 'menu') return site.t['nav.menu'];
  return site.section(key)?.title || site.t['gallery.creditsTitle'];
}

// What the panel shows. `key: route.visit` makes a panel that is opened again start fresh.
function panelBody({ route, router, viewer, menuForm, open, showHistory }) {
  const key = route.visit;
  switch (route.key) {
    case 'menu': return h(MenuPanel, { key, form: menuForm, path: router.path, onOpen: open, onHistory: showHistory });
    case 'shops': return h(ShopsPanel, { key, category: route.category, slug: route.slug, onRefine: router.refine });
    case 'rail': return h(RailPanel, { key });
    case 'contact': return h(ContactPanel, { key });
    case 'gallery': return h(GalleryPanel, { key, viewer });
    case 'credits': return h(CreditsPanel, { key });
    default: return null;
  }
}
