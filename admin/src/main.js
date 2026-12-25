// Entry point of the admin: start React in the page's #app element.
// Addresses live after the "#" (see app/Routes.js); the session, the language, toasts and
// dialogs are provided by app/App.js.

import { createElement as h, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, Stopped } from './app/App.js';
import { setLang, storedLang, t } from './lib/i18n.js';

// The language chosen in this browser last time, before anything is drawn.
setLang(storedLang() || 'ka');

const container = document.getElementById('app');

// Last resort: if a component breaks while drawing, React takes the whole interface down. Say so
// and offer a reload, instead of leaving an empty page.
const root = createRoot(container, {
  onUncaughtError(error) {
    console.error(error);
    container.className = 'boot';
    queueMicrotask(() => root.render(h(Stopped, { message: t('err.internal') })));
  },
});

root.render(h(StrictMode, null, h(App)));
