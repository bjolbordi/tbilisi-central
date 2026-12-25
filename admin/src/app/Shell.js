import { createElement as h, useEffect, useState } from 'react';
import { useSession } from './SessionProvider.js';
import { useRouter } from './RouterProvider.js';
import { Sidebar } from './Sidebar.js';
import { TopBar } from './TopBar.js';
import { QuickFind } from './QuickFind.js';
import { Routes } from './Routes.js';
import { useHotkey } from '../hooks/useHotkey.js';
import { anyDialogOpen } from '../lib/overlays.js';
import { cx } from '../lib/cx.js';

// True once the page has been scrolled a little, so the top bar can draw its bottom line.
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return scrolled;
}

// The frame around every page for a signed-in person: sidebar, top bar, and the page itself.
export function Shell() {
  const { signOut } = useSession();
  const { route, mayLeave } = useRouter();
  const [navOpen, setNavOpen] = useState(false);   // the sidebar as a drawer, on a narrow screen
  const [finding, setFinding] = useState(false);
  const scrolled = useScrolled();

  useHotkey('k', () => { if (!anyDialogOpen()) setFinding(true); });

  const leave = async () => { if (await mayLeave()) await signOut(); };
  // A click on the dimmed page beside the open drawer, or on one of its links, closes the drawer.
  const closeNav = (e) => { if (e.target === e.currentTarget || e.target.closest('.side-link')) setNavOpen(false); };

  return h('div', { className: cx('shell', navOpen && 'nav-open'), onClick: closeNav },
    h(Sidebar, { parts: route.parts, onSignOut: leave }),
    h('div', { className: 'main' },
      h(TopBar, { scrolled, onToggleNav: () => setNavOpen((open) => !open), onFind: () => setFinding(true) }),
      // Each navigation gets a fresh page: its state starts from the address, never from the page before.
      h('main', { className: 'page', id: 'page', tabIndex: -1 }, h('div', { key: route.key }, h(Routes, { route })))),
    finding ? h(QuickFind, { onClose: () => setFinding(false) }) : null);
}
