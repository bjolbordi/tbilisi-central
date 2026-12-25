// The visitor site, as React components. Loaded by web/index.html.
//
// The server sends the page's content as window.TC (one small script before this one) and the
// <head>, so there is nothing to fetch here: the page is drawn once, at once.

import { createElement as h, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App } from './App.js';
import { createSite, SiteProvider } from './lib/site.js';

const site = createSite(window.TC, location.search);
const root = createRoot(document.getElementById('root'));

// Drawn before this script ends: the scripts of the 3D tour run right after it and look for the
// page's elements (see web/tour-host.js).
flushSync(() => {
  root.render(h(StrictMode, null, h(SiteProvider, { value: site }, h(App))));
});
