import { createElement as h } from 'react';
import { DashboardScreen } from '../features/dashboard/DashboardScreen.js';
import { ListScreen } from '../features/collections/ListScreen.js';
import { EditorScreen } from '../features/editor/EditorScreen.js';
import { TranslationsScreen } from '../features/language/TranslationsScreen.js';
import { StringsScreen } from '../features/language/StringsScreen.js';
import { UsersScreen } from '../features/system/UsersScreen.js';
import { AccountScreen } from '../features/system/AccountScreen.js';
import { AuditScreen } from '../features/system/AuditScreen.js';
import { PageError } from '../components/PageError.js';
import { notFound } from '../lib/api.js';

// The page for an address:
//   #/                    the first page          #/translations   what still needs translating
//   #/c/<collection>      a list                  #/strings        the site's short wording
//   #/c/<collection>/<id> a record ("new" for a   #/users          staff accounts
//                         record not yet saved)   #/audit          the change log
//   #/g/<global>          a single-record page    #/account        the signed-in person's own
export function Routes({ route }) {
  const { parts, query } = route;
  if (!parts.length) return h(DashboardScreen);
  if (parts[0] === 'c' && parts[1] && parts[2]) return h(EditorScreen, { kind: 'c', collection: parts[1], id: parts[2], query });
  if (parts[0] === 'c' && parts[1]) return h(ListScreen, { collection: parts[1], query });
  if (parts[0] === 'g' && parts[1]) return h(EditorScreen, { kind: 'g', collection: parts[1], id: null, query });
  if (parts[0] === 'translations') return h(TranslationsScreen, { query });
  if (parts[0] === 'strings') return h(StringsScreen);
  if (parts[0] === 'users') return h(UsersScreen);
  if (parts[0] === 'audit') return h(AuditScreen, { query });
  if (parts[0] === 'account') return h(AccountScreen);
  return h(PageError, { error: notFound() });
}
