// Keys that work anywhere on the page: Left and Right step through the scenes, or through the
// photos while the gallery is open; Escape leaves the full-screen photo first, then the panel.

import { useEffect } from 'react';

export function usePageKeys({ dialog, scenes, viewer }) {
  const { go, current } = scenes;
  const { step, expand, live } = viewer;
  useEffect(() => {
    const onKey = (e) => {
      // The 3D tour has its own keys, and a category list uses the arrows itself.
      if (document.getElementById('tour')?.open || e.target.tagName === 'SELECT') return;
      const panel = dialog.current;
      if (e.key === 'Escape' && panel.open) {
        e.preventDefault();
        if (live.expanded) expand(false); else panel.close();
        return;
      }
      const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!dir) return;
      if (!panel.open) go(current() + dir);
      else if (panel.dataset.panel === 'gallery') { e.preventDefault(); step(dir); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dialog, go, current, step, expand, live]);
}
