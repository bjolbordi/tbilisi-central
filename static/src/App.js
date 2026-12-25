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

  const showHistory = useCallback(() => {
    dialog.current.close();
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    scenes.paint();
    timeline.current?.reveal();
  }, [scenes.paint]);

  usePageKeys({ dialog, scenes, viewer });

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
      onCancel: (e) => { if (viewer.live.expanded) { e.preventDefault(); viewer.expand(false); } },
    }, panelBody({ route, router, viewer, menuForm, open, showHistory })));
}

function panelTitle(site, key) {
  if (key === 'menu') return site.t['nav.menu'];
  return site.section(key)?.title || site.t['gallery.creditsTitle'];
}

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
