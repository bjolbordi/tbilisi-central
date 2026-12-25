// Entry point: session, sign-in, the frame around every page, and routing.
// Addresses live after the "#": #/c/tenants, #/c/tenants/<id>, #/g/venue, #/translations ...

import { h, clear, icon, btn, modal, menu, toast, confirmBox, debounce, anyOverlay, add } from './dom.js';
import { t, L, setLang, lang, storedLang, apiErrorText, errorText } from './i18n.js';
import { store, get, post, put, ApiError } from './api.js';
import { nav, parseHash } from './router.js';
import { renderDashboard } from './views/dashboard.js';
import { renderList } from './views/list.js';
import { renderEdit } from './views/edit.js';
import { renderTranslations, renderStrings } from './views/language.js';
import { renderUsers, renderAccount, renderAudit } from './views/system.js';

const app = document.getElementById('app');

// ---------------------------------------------------------------- sign in

function authScreen(needsSetup) {
  document.title = `Tbilisi Central · ${t(needsSetup ? 'setupTitle' : 'loginTitle')}`;
  const error = h('div', { class: 'form-error', hidden: true, role: 'alert' });
  const field = (label, input, help = null) => h('label', { class: 'field' }, h('div', { class: 'field-label' }, label), input, help ? h('div', { class: 'field-help' }, help) : null);
  const name = h('input', { class: 'input', type: 'text', autocomplete: 'name', required: true });
  const email = h('input', { class: 'input', type: 'email', autocomplete: 'username', required: true, autofocus: true });
  const pass = h('input', { class: 'input', type: 'password', autocomplete: needsSetup ? 'new-password' : 'current-password', required: true });
  const submit = btn(t(needsSetup ? 'setupButton' : 'signIn'), { kind: 'primary', type: 'submit' });
  const form = h('form', { novalidate: true, onSubmit: async (e) => {
    e.preventDefault();
    error.hidden = true;
    submit.classList.add('is-busy');
    try {
      const body = { email: email.value.trim(), password: pass.value, name: name.value.trim(), uiLang: lang() };
      const res = await post(needsSetup ? '/setup' : '/login', body);
      store.csrf = res.csrf;
      store.user = res.user;
      await startApp();
    } catch (err) {
      const first = err.data?.errors?.[0];
      error.textContent = first ? errorText(first) : apiErrorText(err);
      error.hidden = false;
      pass.focus();
    } finally {
      submit.classList.remove('is-busy');
    }
  } },
  error,
  needsSetup ? field(t('name'), name) : null,
  field(t('email'), email),
  field(t('password'), pass, needsSetup ? t('passwordHint', { n: store.config.minPasswordLength }) : null),
  submit);
  const langSeg = h('div', { class: 'seg', role: 'group', 'aria-label': t('uiLanguage') },
    ['ka', 'en'].map((l) => h('button', { type: 'button', class: lang() === l ? 'is-on' : '', onClick: () => { setLang(l); authScreen(needsSetup); } }, l.toUpperCase())));
  clear(app).className = 'auth';
  add(app, h('div', { class: 'auth-side' },
      h('div', { class: 'auth-brand' }, h('span', { class: 'brand-mark' }), 'Tbilisi Central'),
      h('div', { class: 'auth-lead' }, h('h1', null, t('loginLead')), h('p', null, t('loginLeadText'))),
      h('div', null)),
    h('div', { class: 'auth-main' }, h('div', { class: 'auth-card' },
      h('h2', null, t(needsSetup ? 'setupTitle' : 'loginTitle')),
      h('p', { class: 'sub' }, t(needsSetup ? 'setupSub' : 'loginSub')),
      form,
      h('div', { class: 'auth-foot' }, h('span', null, t('uiLanguage')), langSeg))));
}

// ------------------------------------------------------------------ shell

let pageEl;
let sideNav;
let shellEl;

function navItems() {
  const s = store.schema;
  const groups = s.sidebar.map((g) => ({ key: g.key, label: L(g.label), items: [] }));
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));
  // A section this person may not read (visitor messages for a viewer or a translator) is not listed.
  for (const d of Object.values(s.collections)) {
    if (s.permissions.collections[d.slug]?.read === false) continue;
    byKey[d.group]?.items.push({ href: `#/c/${d.slug}`, label: L(d.label), ic: d.icon, match: `c/${d.slug}`, slug: d.slug });
  }
  for (const d of Object.values(s.globals)) byKey[d.group]?.items.push({ href: `#/g/${d.slug}`, label: L(d.label), ic: d.icon, match: `g/${d.slug}` });
  byKey.content.items.push({ href: '#/translations', label: t('translations'), ic: 'translate', match: 'translations' });
  if (s.permissions.strings) byKey.content.items.push({ href: '#/strings', label: t('strings'), ic: 'text', match: 'strings' });
  if (s.permissions.users) byKey.system.items.push({ href: '#/users', label: t('users'), ic: 'users', match: 'users' });
  if (s.permissions.audit) byKey.system.items.push({ href: '#/audit', label: t('audit'), ic: 'history', match: 'audit' });
  return groups.filter((g) => g.items.length);
}

function drawSide() {
  const here = parseHash().parts.slice(0, 2).join('/');
  clear(sideNav);
  add(sideNav, h('a', { class: `side-link ${here === '' ? 'is-active' : ''}`, href: '#/' }, icon('home'), t('dashboard')));
  for (const g of navItems()) {
    add(sideNav, h('div', { class: 'side-group' }, h('div', { class: 'side-group-title' }, g.label),
      g.items.map((it) => h('a', { class: `side-link ${here === it.match || here.startsWith(`${it.match}/`) ? 'is-active' : ''}`, href: it.href },
        icon(it.ic), h('span', { class: 'truncate' }, it.label),
        it.slug === 'contacts' && store.newMessages ? h('span', { class: 'side-count is-hot' }, store.newMessages) : null))));
  }
}

function renderShell() {
  const u = store.user;
  sideNav = h('nav', { class: 'side-nav', 'aria-label': t('goTo') });
  pageEl = h('main', { class: 'page', id: 'page', tabindex: '-1' });
  const top = h('header', { class: 'top' },
    btn('', { kind: 'ghost', ic: 'menu', title: t('goTo'), onClick: () => shellEl.classList.toggle('nav-open') }),
    h('button', { class: 'finder', type: 'button', onClick: openFinder }, icon('search', 16), h('span', { class: 'truncate' }, t('quickFindHint')), h('kbd', null, navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K')),
    h('div', { class: 'grow' }),
    h('div', { class: 'seg', role: 'group', 'aria-label': t('uiLanguage') },
      ['ka', 'en'].map((l) => h('button', { type: 'button', class: lang() === l ? 'is-on' : '', title: t(l), onClick: () => switchLang(l) }, l.toUpperCase()))));
  top.firstChild.classList.add('top-menu');
  const userBtn = h('button', { class: 'side-user', type: 'button', onClick: (e) => menu(e.currentTarget, [
    { title: u.email },
    { label: t('account'), ic: 'users', href: '#/account' },
    { sep: true },
    { label: t('signOut'), ic: 'logout', onClick: signOut },
  ]) }, h('span', { class: 'avatar' }, (u.name || '?').trim()[0].toUpperCase()), h('span', { class: 'grow truncate' }, u.name, h('small', null, t(`role.${u.role}`))), icon('chevDown', 15));
  shellEl = h('div', { class: 'shell' },
    h('aside', { class: 'side' },
      h('a', { class: 'side-head', href: '#/' }, h('span', { class: 'brand-mark' }), h('span', null, 'Tbilisi Central', h('small', null, t('appSub')))),
      sideNav, h('div', { class: 'side-foot' }, userBtn)),
    h('div', { class: 'main' }, top, pageEl));
  shellEl.addEventListener('click', (e) => { if (e.target === shellEl || e.target.closest('.side-link')) shellEl.classList.remove('nav-open'); });
  window.addEventListener('scroll', () => top.classList.toggle('is-stuck', window.scrollY > 4), { passive: true });
  clear(app).className = '';
  add(app, shellEl);
  drawSide();
}

async function switchLang(l) {
  if (l === lang()) return;
  if (nav.guard && nav.guard() && !(await confirmBox({ title: t('unsaved'), text: t('unsavedText'), confirm: t('leave'), danger: true }))) return;
  nav.guard = null;
  setLang(l);
  put('/me', { name: store.user.name, uiLang: l }).catch(() => {});
  renderShell();
  route();
}

async function signOut() {
  if (nav.guard && nav.guard() && !(await confirmBox({ title: t('unsaved'), text: t('unsavedText'), confirm: t('leave'), danger: true }))) return;
  nav.guard = null;
  try { await post('/logout'); } catch { /* the session may already be gone */ }
  store.user = null;
  store.csrf = '';
  history.replaceState(null, '', '#/');
  authScreen(false);
}

// ------------------------------------------------------------- quick find

function openFinder() {
  if (document.querySelector('.find-input')) return;
  const list = h('div', { class: 'find-list', role: 'listbox' });
  const input = h('input', { class: 'find-input', type: 'search', placeholder: t('quickFindHint'), 'aria-label': t('quickFind'), autofocus: true });
  let items = [];
  let active = 0;
  let dialog;
  const staticItems = () => navItems().flatMap((g) => g.items.map((it) => ({ label: it.label, hint: g.label, ic: it.ic, href: it.href })))
    .concat([{ label: t('dashboard'), hint: '', ic: 'home', href: '#/' }, { label: t('account'), hint: '', ic: 'users', href: '#/account' }]);
  const draw = () => {
    clear(list);
    if (!items.length) { add(list, h('div', { class: 'menu-title' }, t('nothingFound'))); return; }
    items.forEach((it, i) => add(list, h('a', { class: `menu-item ${i === active ? 'is-active' : ''}`, href: it.href, role: 'option', 'aria-selected': i === active, onClick: () => dialog.close() },
      icon(it.ic || 'file', 16), h('span', { class: 'grow truncate' }, it.label), h('span', { class: 'muted' }, it.hint || ''))));
    list.children[active]?.scrollIntoView({ block: 'nearest' });
  };
  const search = debounce(async () => {
    const q = input.value.trim();
    const lower = q.toLowerCase();
    const statics = staticItems().filter((s) => !q || s.label.toLowerCase().includes(lower));
    let found = [];
    if (q.length >= 2) {
      try {
        const res = await get(`/search?q=${encodeURIComponent(q)}`);
        found = res.items.map((r) => ({ label: r.title || t('untitled'), hint: L(store.schema.collections[r.collection]?.singular), ic: store.schema.collections[r.collection]?.icon, href: `#/c/${r.collection}/${r.id}` }));
      } catch { /* shown as no results */ }
    }
    if (input.value.trim() !== q) return;
    items = [...found, ...statics].slice(0, 14);
    active = 0;
    draw();
  }, 140);
  input.addEventListener('input', search);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(items.length, 1); draw(); }
    if (e.key === 'Enter' && items[active]) { e.preventDefault(); location.hash = items[active].href; dialog.close(); }
  });
  dialog = modal({ title: '', top: true, size: 'mid', body: h('div', null) });
  add(clear(dialog.box), h('div', { class: 'find-wrap' }, icon('search', 18), input), list, h('div', { class: 'find-hint' }, t('quickFindKeys')));
  items = staticItems().slice(0, 14);
  draw();
  setTimeout(() => input.focus(), 30);
}

// ----------------------------------------------------------------- router

async function route() {
  if (!store.user || !pageEl) return;
  if (nav.skip) { nav.skip = false; return; }
  const here = location.hash || '#/';
  if (nav.guard && nav.guard() && nav.current !== here) {
    const leave = await confirmBox({ title: t('unsaved'), text: t('unsavedText'), confirm: t('leave'), danger: true });
    if (!leave) {
      nav.skip = true;
      location.hash = nav.current;
      setTimeout(() => { nav.skip = false; }, 50);
      return;
    }
  }
  nav.guard = null;
  nav.current = here;
  const { parts, query } = parseHash();
  drawSide();
  const root = h('div');
  add(clear(pageEl), root);
  window.scrollTo(0, 0);
  try {
    if (!parts.length) await renderDashboard(root);
    else if (parts[0] === 'c' && parts[1] && parts[2]) await renderEdit(root, { kind: 'c', collection: parts[1], id: parts[2], query });
    else if (parts[0] === 'c' && parts[1]) await renderList(root, { collection: parts[1], query });
    else if (parts[0] === 'g' && parts[1]) await renderEdit(root, { kind: 'g', collection: parts[1], id: null, query });
    else if (parts[0] === 'translations') await renderTranslations(root, { query });
    else if (parts[0] === 'strings') await renderStrings(root);
    else if (parts[0] === 'users') await renderUsers(root);
    else if (parts[0] === 'audit') await renderAudit(root, { query });
    else if (parts[0] === 'account') await renderAccount(root);
    else throw new ApiError(404, { error: 'notFound' });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return;
    console.error(err);
    add(clear(root), h('div', { class: 'card' }, h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon('alert', 24)),
      h('h4', null, err instanceof ApiError ? apiErrorText(err) : t('err.internal')), h('a', { class: 'btn', href: '#/' }, t('dashboard')))));
  }
}

async function startApp() {
  const [schema, strings] = await Promise.all([get('/schema'), get('/strings')]);
  store.schema = schema;
  store.config = schema.config;
  store.stringOverrides = strings.overrides;
  setLang(storedLang() || store.user.uiLang || 'ka');
  renderShell();
  await route();
  get('/dashboard').then((d) => { store.newMessages = d.newMessages; drawSide(); }).catch(() => {});
}

async function boot() {
  setLang(storedLang() || 'ka');
  let session;
  try {
    const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
    session = await res.json();
  } catch {
    add(clear(app), h('div', { class: 'empty' }, h('h4', null, t('err.network')), btn(t('reload'), { onClick: () => location.reload() })));
    return;
  }
  store.config = session.config;
  store.csrf = session.csrf || '';
  store.user = session.user;
  if (!session.user) { authScreen(session.needsSetup); return; }
  await startApp();
}

nav.route = route;
window.addEventListener('hashchange', () => route());
window.addEventListener('tc:profile', () => { renderShell(); route(); });
window.addEventListener('tc:signedout', () => { store.user = null; nav.guard = null; toast(t('err.unauthenticated'), 'bad'); authScreen(false); });
window.addEventListener('beforeunload', (e) => { if (nav.guard && nav.guard()) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && store.user) { e.preventDefault(); if (!anyOverlay()) openFinder(); }
});

boot();
