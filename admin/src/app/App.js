import { createElement as h, useLayoutEffect } from 'react';
import { I18nProvider, useI18n } from './I18nProvider.js';
import { ToastProvider } from './ToastProvider.js';
import { DialogProvider } from './DialogProvider.js';
import { SessionProvider, useSession } from './SessionProvider.js';
import { RouterProvider } from './RouterProvider.js';
import { Shell } from './Shell.js';
import { AuthScreen } from '../features/auth/AuthScreen.js';
import { Button } from '../components/Button.js';
import { t, apiErrorText } from '../lib/i18n.js';

// The page's #app element is what React draws into, so React does not describe it. Its class
// (the centred start screen, the two-column sign-in, or none) is the one thing set by hand.
function useAppClass(name) {
  useLayoutEffect(() => { document.getElementById('app').className = name; }, [name]);
}

// Shown when nothing can be drawn at all: the server did not answer, or the app itself broke.
export function Stopped({ message }) {
  return h('div', { className: 'empty' }, h('h4', null, message), h(Button, { onClick: () => location.reload() }, t('reload')));
}

// Which of the three faces of the admin is on: starting, signed out, signed in.
function Screens() {
  const { status, error, user, needsSetup } = useSession();
  const { lang } = useI18n();
  useAppClass(status !== 'ready' ? 'boot' : user ? '' : 'auth');
  if (status === 'boot') return h('div', { className: 'boot-mark', 'aria-hidden': 'true' });
  if (status === 'error') return h(Stopped, { message: apiErrorText(error) });
  // The key rebuilds everything when the interface language changes (see I18nProvider).
  if (!user) return h(AuthScreen, { key: lang, needsSetup });
  return h(RouterProvider, { key: lang }, h(Shell));
}

// The providers, outermost first: language, toasts, yes-or-no dialogs, the session.
export function App() {
  return h(I18nProvider, null,
    h(ToastProvider, null,
      h(DialogProvider, null,
        h(SessionProvider, null, h(Screens)))));
}
