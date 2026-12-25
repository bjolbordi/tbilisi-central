
import { createElement as h, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App } from './App.js';
import { createSite, SiteProvider } from './lib/site.js';

const site = createSite(window.TC, location.search);
const root = createRoot(document.getElementById('root'));

flushSync(() => {
  root.render(h(StrictMode, null, h(SiteProvider, { value: site }, h(App))));
});
