
import { useEffect } from 'react';

export function usePageKeys({ dialog, scenes, viewer }) {
  const { go, current } = scenes;
  const { step, expand, live } = viewer;
  useEffect(() => {
    const onKey = (e) => {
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
