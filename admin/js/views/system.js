// Staff accounts, the signed-in person's own account, and the change log.

import { h, clear, icon, btn, busy, toast, modal, confirmBox, menu, debounce, fmtDate, relTime, emptyState, skeletonRows, add } from '../dom.js';
import { t, L, lang, setLang, errorText, apiErrorText } from '../i18n.js';
import { store, get, post, put, qs } from '../api.js';
import { go, hashFor } from '../router.js';
import { actionText } from './dashboard.js';

function genPassword() {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(16)), (n) => abc[n % abc.length]).join('');
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { /* the field stays selectable */ }
}

// A small form: fields by name, errors shown under the field they belong to.
function miniForm() {
  const rows = new Map();
  const general = h('div', { class: 'form-error', hidden: true, role: 'alert' });
  return {
    general,
    field(name, label, control, help = null) {
      const errorEl = h('div', { class: 'field-error', hidden: true });
      const el = h('div', { class: 'field' }, h('div', { class: 'field-label' }, label), control, help ? h('div', { class: 'field-help' }, help) : null, errorEl);
      rows.set(name, { el, errorEl });
      return el;
    },
    clear() {
      general.hidden = true;
      for (const r of rows.values()) { r.el.classList.remove('has-error'); r.errorEl.hidden = true; clear(r.errorEl); }
    },
    show(err) {
      this.clear();
      const errors = err.data?.errors || [];
      let placed = 0;
      for (const e of errors) {
        const r = rows.get(e.path);
        if (!r) continue;
        r.el.classList.add('has-error');
        r.errorEl.hidden = false;
        add(clear(r.errorEl), icon('alert', 14), h('span', null, errorText(e)));
        if (!placed) r.el.querySelector('input, select')?.focus();
        placed++;
      }
      if (!placed) { general.textContent = errors[0] ? errorText(errors[0]) : apiErrorText(err); general.hidden = false; }
    },
  };
}

function passwordField(value = '') {
  const input = h('input', { class: 'input mono', type: 'text', value, autocomplete: 'off', spellcheck: false });
  const el = h('div', { class: 'row' }, input,
    btn(t('generate'), { small: true, ic: 'bolt', onClick: () => { input.value = genPassword(); input.select(); } }),
    btn('', { small: true, ic: 'copy', title: t('copy'), onClick: () => copyText(input.value) }));
  return { el, input };
}

// ------------------------------------------------------------------ users

export async function renderUsers(root) {
  document.title = `Tbilisi Central · ${t('users')}`;
  const perms = store.schema.permissions;
  if (!perms.users) throw Object.assign(new Error('forbidden'), { code: 'forbidden' });
  const others = store.config.locales.filter((l) => l !== store.config.defaultLocale);
  const body = h('div', { class: 'card' }, skeletonRows(5));
  add(root, h('div', { class: 'page-head' },
      h('div', { class: 'grow' }, h('h1', { class: 'page-title' }, t('users')), h('p', { class: 'page-sub' }, t('usersIntro'))),
      h('a', { class: 'btn', href: '/api/admin/export', download: '' }, icon('download', 17), t('exportAll')),
      perms.manageRoles.length ? btn(t('newUser'), { kind: 'primary', ic: 'plus', onClick: () => editUser(null) }) : null),
    body);

  function editUser(u) {
    const f = miniForm();
    const name = h('input', { class: 'input', type: 'text', value: u?.name || '', maxLength: 80, autofocus: !u });
    const email = h('input', { class: 'input', type: 'email', value: u?.email || '', autocomplete: 'off' });
    const roleHelp = h('div', { class: 'field-help' });
    const role = h('select', { class: 'select' }, perms.manageRoles.map((r) => h('option', { value: r, selected: (u?.role || 'editor') === r }, t(`role.${r}`))));
    const picked = new Set(u?.locales || []);
    const langs = h('div', { class: 'checks' }, others.map((l) => h('label', null,
      h('input', { type: 'checkbox', checked: picked.has(l), onChange: (e) => { if (e.target.checked) picked.add(l); else picked.delete(l); } }), t(l))));
    const langsRow = f.field('locales', t('languages'), langs, t('languagesHint'));
    const pass = passwordField(u ? '' : genPassword());
    const active = h('input', { type: 'checkbox', checked: u ? u.active : true });
    const syncRole = () => { roleHelp.textContent = t(`roleHelp.${role.value}`); langsRow.hidden = role.value !== 'translator'; };
    role.addEventListener('change', syncRole);
    const roleRow = f.field('role', t('role'), role);
    add(roleRow, roleHelp);
    syncRole();
    modal({
      title: u ? t('editUser') : t('newUser'),
      body: h('div', { class: 'stack', style: { gap: '14px' } }, f.general,
        f.field('name', t('name'), name), f.field('email', t('email'), email), roleRow, langsRow,
        u ? h('label', { class: 'switch' }, active, h('span', { class: 'switch-track' }), h('span', { class: 'switch-label' }, t('active')))
          : f.field('password', t('password'), pass.el, `${t('passwordHint', { n: store.config.minPasswordLength })} ${t('passwordGiveHint')}`)),
      actions: [
        { label: t('cancel'), onClick: (close) => close() },
        { label: u ? t('save') : t('create'), kind: 'primary', onClick: (close, button) => busy(button, async () => {
          const input = { name: name.value.trim(), email: email.value.trim(), role: role.value, locales: role.value === 'translator' ? [...picked] : [] };
          try {
            if (u) await put(`/users/${u.id}`, { ...input, active: active.checked });
            else await post('/users', { ...input, password: pass.input.value, uiLang: lang() });
            close();
            toast(u ? t('saved') : t('userCreated'));
            load();
          } catch (err) { f.show(err); }
        }) },
      ],
    });
  }

  function resetPassword(u) {
    const f = miniForm();
    const pass = passwordField(genPassword());
    modal({
      title: `${t('resetPassword')}: ${u.name}`,
      body: h('div', { class: 'stack', style: { gap: '14px' } }, f.general, f.field('password', t('newPassword'), pass.el, t('passwordGiveHint'))),
      actions: [
        { label: t('cancel'), onClick: (close) => close() },
        { label: t('save'), kind: 'primary', onClick: (close, button) => busy(button, async () => {
          try { await post(`/users/${u.id}/password`, { password: pass.input.value }); close(); toast(t('passwordChangedOther'), 'ok', 6000); load(); } catch (err) { f.show(err); }
        }) },
      ],
    });
  }

  async function patch(u, input, message) {
    try { await put(`/users/${u.id}`, input); toast(message); load(); } catch (err) { toast(apiErrorText(err), 'bad'); }
  }

  function draw(items) {
    clear(body);
    const rows = items.map((u) => {
      const me = u.id === store.user.id;
      const actions = [];
      if (u.canManage) {
        actions.push({ label: t('edit'), ic: 'edit', onClick: () => editUser(u) }, { label: t('resetPassword'), ic: 'lock', onClick: () => resetPassword(u) });
        if (u.locked) actions.push({ label: t('unlock'), ic: 'check', onClick: () => patch(u, { unlock: true }, t('saved')) });
        actions.push({ sep: true }, u.active
          ? { label: t('deactivate'), ic: 'x', danger: true, onClick: async () => { if (await confirmBox({ title: `${t('deactivate')}: ${u.name}`, text: t('deactivateText'), confirm: t('deactivate'), danger: true })) patch(u, { active: false }, t('saved')); } }
          : { label: t('activate'), ic: 'check', onClick: () => patch(u, { active: true }, t('saved')) });
      }
      return h('tr', { class: u.active ? '' : 'is-off', tabindex: '0', onClick: (e) => { if (e.target.closest('button, a')) return; if (u.canManage) editUser(u); else if (me) go('#/account'); },
        onKeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { if (u.canManage) editUser(u); else if (me) go('#/account'); } } },
      h('td', null, h('div', { class: 'cell-title' }, h('span', { class: 'avatar' }, (u.name || '?').trim()[0].toUpperCase()),
        h('span', { class: 'grow', style: { minWidth: 0 } }, h('b', null, u.name, me ? h('span', { class: 'muted', style: { fontWeight: 400 } }, ` (${t('you')})`) : null), h('small', null, u.email)))),
      h('td', null, h('span', { class: `pill pill-plain ${u.role === 'owner' ? 'pill-accent' : ''}` }, t(`role.${u.role}`)),
        u.role === 'translator' ? h('span', { class: 'row', style: { gap: '4px', marginTop: '4px' } }, (u.locales || []).map((l) => h('span', { class: 'lang' }, l))) : null),
      h('td', null, u.lastLoginAt ? h('span', { class: 'muted nowrap', title: fmtDate(u.lastLoginAt, true) }, relTime(u.lastLoginAt)) : h('span', { class: 'muted' }, t('never'))),
      h('td', null, !u.active ? h('span', { class: 'pill' }, t('inactive')) : u.locked ? h('span', { class: 'pill pill-warn' }, t('locked')) : h('span', { class: 'pill pill-ok' }, t('active'))),
      h('td', { style: { textAlign: 'right', width: '56px' } }, actions.length ? btn('', { kind: 'ghost', ic: 'dots', small: true, title: t('more'), onClick: (e) => menu(e.currentTarget, actions, { width: 220 }) }) : null));
    });
    add(body, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, h('th', null, t('name')), h('th', null, t('role')), h('th', null, t('lastLogin')), h('th', null, t('state')), h('th', null, ''))),
      h('tbody', null, rows))));
    add(body, h('div', { class: 'card-foot' }, h('dl', { class: 'kv', style: { gridTemplateColumns: 'minmax(120px, auto) minmax(0, 1fr)' } },
      store.schema.roles.map((r) => [h('dt', null, h('b', null, t(`role.${r}`))), h('dd', { class: 'muted', style: { textAlign: 'left' } }, t(`roleHelp.${r}`))]))));
  }

  async function load() {
    try { draw((await get('/users')).items); } catch (err) { add(clear(body), emptyState('alert', apiErrorText(err), '')); }
  }
  await load();
}

// ---------------------------------------------------------------- account

export async function renderAccount(root) {
  document.title = `Tbilisi Central · ${t('account')}`;
  const u = store.user;
  const pf = miniForm();
  const name = h('input', { class: 'input', type: 'text', value: u.name, maxLength: 80 });
  let uiLang = lang();
  const langSeg = h('div', { class: 'seg', role: 'group', 'aria-label': t('uiLanguage') });
  const drawSeg = () => { add(clear(langSeg), ['ka', 'en'].map((l) => h('button', { type: 'button', class: uiLang === l ? 'is-on' : '', onClick: () => { uiLang = l; drawSeg(); } }, t(l)))); };
  drawSeg();
  const profile = h('form', { class: 'card span-6', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    busy(e.submitter, async () => {
      try {
        store.user = await put('/me', { name: name.value.trim(), uiLang });
        setLang(uiLang);
        toast(t('saved'));
        window.dispatchEvent(new CustomEvent('tc:profile'));
      } catch (err) { pf.show(err); }
    });
  } },
  h('div', { class: 'card-head' }, icon('users', 17), h('h3', null, t('profile'))),
  h('div', { class: 'card-body stack', style: { gap: '14px' } }, pf.general,
    pf.field('name', t('name'), name),
    pf.field('email', t('email'), h('input', { class: 'input', type: 'email', value: u.email, disabled: true })),
    h('div', { class: 'field' }, h('div', { class: 'field-label' }, t('role')), h('div', { class: 'row' }, h('span', { class: 'pill pill-plain pill-accent' }, t(`role.${u.role}`)), h('span', { class: 'muted' }, t(`roleHelp.${u.role}`)))),
    h('div', { class: 'field' }, h('div', { class: 'field-label' }, t('uiLanguage')), langSeg)),
  h('div', { class: 'card-foot' }, btn(t('save'), { kind: 'primary', ic: 'save', type: 'submit' })));

  const wf = miniForm();
  const cur = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
  const next = h('input', { class: 'input', type: 'password', autocomplete: 'new-password' });
  const again = h('input', { class: 'input', type: 'password', autocomplete: 'new-password' });
  const password = h('form', { class: 'card span-6', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    wf.clear();
    if (next.value !== again.value) { wf.show({ data: { errors: [{ path: 'again', code: 'passwordMismatch' }] } }); return; }
    busy(e.submitter, async () => {
      try {
        await post('/me/password', { current: cur.value, password: next.value });
        cur.value = ''; next.value = ''; again.value = '';
        toast(t('passwordChanged'));
      } catch (err) { wf.show(err); }
    });
  } },
  h('div', { class: 'card-head' }, icon('lock', 17), h('h3', null, t('resetPassword'))),
  h('div', { class: 'card-body stack', style: { gap: '14px' } }, wf.general,
    wf.field('current', t('currentPassword'), cur),
    wf.field('password', t('newPassword'), next, t('passwordHint', { n: store.config.minPasswordLength })),
    wf.field('again', t('repeatPassword'), again)),
  h('div', { class: 'card-foot' }, btn(t('save'), { kind: 'primary', ic: 'save', type: 'submit' })));

  add(root, h('div', { class: 'page-head' }, h('div', { class: 'grow' }, h('h1', { class: 'page-title' }, t('account')), h('p', { class: 'page-sub' }, u.email))),
    h('div', { class: 'dash' }, profile, password));
}

// ------------------------------------------------------------------ audit

export async function renderAudit(root, { query }) {
  document.title = `Tbilisi Central · ${t('audit')}`;
  if (!store.schema.permissions.audit) throw Object.assign(new Error('forbidden'), { code: 'forbidden' });
  const s = store.schema;
  const state = { q: query.q || '', action: query.action || '', user: query.user || '', page: Number(query.page) || 1 };
  const LIMIT = 50;
  const searchInput = h('input', { class: 'input', type: 'search', value: state.q, placeholder: t('search'), 'aria-label': t('search') });
  const filtersEl = h('div', { class: 'filters' });
  const countEl = h('p', { class: 'page-sub' }, t('auditIntro'));
  const body = h('div', { class: 'card' }, skeletonRows(8));
  add(root, h('div', { class: 'page-head' }, h('div', { class: 'grow' }, h('h1', { class: 'page-title' }, t('audit')), countEl)),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search', 16), searchInput)), filtersEl, body);

  const set = (patch) => { Object.assign(state, patch, patch.page ? {} : { page: 1 }); reload(); };
  searchInput.addEventListener('input', debounce(() => set({ q: searchInput.value.trim() }), 240));
  const verb = (a) => { const key = `act.${a}`; return t(key) === key ? a : t(key); };

  function targetLink(a) {
    const [kind, ref] = String(a.target || '').split(':');
    if (!ref || a.action === 'destroy') return null;
    if (kind === 'global') return ref === 'strings' ? '#/strings' : s.globals[ref] ? `#/g/${ref}` : null;
    if (kind === 'user') return s.permissions.users ? '#/users' : null;
    return s.collections[kind] ? `#/c/${kind}/${ref}` : null;
  }
  function targetName(a) {
    const [kind, ref] = String(a.target || '').split(':');
    if (kind === 'global') return ref === 'strings' ? t('strings') : L(s.globals[ref]?.label) || ref;
    if (kind === 'user') return t('users');
    return L(s.collections[kind]?.singular) || '';
  }

  function chip(label, current, options, onPick) {
    const el = h('button', { class: `chip ${current ? 'is-on' : ''}`, type: 'button', 'aria-haspopup': 'menu', onClick: (e) => {
      if (e.target.closest('.chip-x')) return;
      menu(el, [{ label: t('all'), on: !current, onClick: () => onPick('') }, { sep: true }, ...options.map((o) => ({ label: o.label, on: o.value === current, onClick: () => onPick(o.value) }))]);
    } }, current ? `${label}: ${options.find((o) => o.value === current)?.label || current}` : label,
    current ? h('span', { class: 'chip-x', role: 'button', 'aria-label': t('clear'), onClick: () => onPick('') }, icon('x', 13)) : icon('chevDown', 14));
    return el;
  }

  function draw(res) {
    add(clear(filtersEl), chip(t('action'), state.action, res.actions.map((a) => ({ value: a, label: verb(a) })), (v) => set({ action: v })),
      chip(t('who'), state.user, res.users.map((n) => ({ value: n, label: n })), (v) => set({ user: v })),
      state.action || state.user || state.q ? btn(t('clearFilters'), { kind: 'ghost', small: true, onClick: () => { searchInput.value = ''; set({ q: '', action: '', user: '' }); } }) : null);
    clear(body);
    if (!res.items.length) { add(body, emptyState('history', t('nothingFound'), state.q || state.action || state.user ? t('emptySearch') : '')); return; }
    const rows = res.items.map((a) => {
      const href = targetLink(a);
      const changed = a.detail?.changed?.length ? a.detail.changed.slice(0, 8).join(', ') + (a.detail.changed.length > 8 ? ' ...' : '') : '';
      const extra = [changed, a.detail?.role ? t(`role.${a.detail.role}`) : '', a.detail?.at ? fmtDate(a.detail.at, true) : '', a.detail?.code || ''].filter(Boolean).join(' · ');
      return h('tr', { style: { cursor: 'default' } },
        h('td', { class: 'nowrap' }, h('span', { title: relTime(a.at) }, fmtDate(a.at, true))),
        h('td', null, a.userName || 'system'),
        h('td', null, verb(a.action)),
        h('td', null, h('div', { class: 'muted', style: { fontSize: '12px' } }, targetName(a)),
          href ? h('a', { href }, a.title || a.target) : h('span', null, a.title || '')),
        h('td', { class: 'muted mono', style: { maxWidth: '320px', whiteSpace: 'normal', wordBreak: 'break-word' } }, extra));
    });
    add(body, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, h('th', null, t('when')), h('th', null, t('who')), h('th', null, t('action')), h('th', null, t('what')), h('th', null, t('details')))),
      h('tbody', null, rows))));
    const from = (res.page - 1) * res.limit + 1;
    const to = Math.min(res.total, res.page * res.limit);
    add(body, h('div', { class: 'table-foot' }, h('span', { class: 'grow' }, t('rangeOf', { from, to, n: res.total })),
      btn(t('prev'), { small: true, ic: 'chevLeft', disabled: res.page <= 1, onClick: () => { set({ page: res.page - 1 }); window.scrollTo(0, 0); } }),
      btn(t('next'), { small: true, disabled: to >= res.total, onClick: () => { set({ page: res.page + 1 }); window.scrollTo(0, 0); } })));
  }

  let ticket = 0;
  async function reload() {
    const mine = ++ticket;
    go(hashFor('audit', { q: state.q, action: state.action, user: state.user, page: state.page > 1 ? state.page : '' }), { replace: true, silent: true });
    try {
      const res = await get(`/audit${qs({ q: state.q, action: state.action, user: state.user, page: state.page, limit: LIMIT })}`);
      if (mine !== ticket) return;
      draw(res);
    } catch (err) {
      if (mine !== ticket) return;
      add(clear(body), emptyState('alert', apiErrorText(err), ''));
    }
  }
  await reload();
}

export { actionText };
