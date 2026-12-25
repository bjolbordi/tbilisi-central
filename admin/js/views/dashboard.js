// The first page: what the site says now, what needs a look, and the common tasks.

import { h, clear, icon, btn, toast, confirmBox, fmtDate, relTime, skeletonRows, busy, add } from '../dom.js';
import { t, L, lang, apiErrorText } from '../i18n.js';
import { store, get, post } from '../api.js';
import { hashFor } from '../router.js';
import { getHoursState, formatHoursState, scheduleLines } from '/shared/hours.js';
import { makeS } from '/shared/strings.js';

const ATTN_LINK = {
  unverified: ['c/tenants', { 'f.verification.verified': '0' }],
  hoursUnknown: ['c/tenants', { 'f.hoursMode': 'unknown' }],
  noLogo: ['c/tenants', { 'f.noLogo': '1' }],
  altMissing: ['c/media', { 'f.noAlt': '1' }],
  expired: ['c/notices', {}],
};

export function actionText(a) {
  const key = `act.${a.action}`;
  const verb = t(key) === key ? a.action : t(key);
  return [a.userName || 'system', verb, a.title ? `"${a.title}"` : ''].filter(Boolean).join(' ');
}

export async function renderDashboard(root) {
  document.title = `Tbilisi Central · ${t('dashboard')}`;
  add(root, h('div', { class: 'card' }, skeletonRows(8)));
  const d = await get('/dashboard');
  store.newMessages = d.newMessages;
  const s = store.schema;
  const perms = s.permissions.collections;
  const S = makeS(lang(), store.stringOverrides || {});
  clear(root);

  // What the centre's hours say right now, computed the same way the site computes it.
  const sched = d.defaultSchedule;
  const state = sched ? formatHoursState(getHoursState(sched), S, lang()) : null;
  const lines = sched ? scheduleLines(sched, S) : [];
  const verified = sched?.verification?.verified && (d.settings.publishableBases || []).includes(sched.verification.basis);
  const hero = h('section', { class: 'hero' },
    h('div', { style: { position: 'relative', zIndex: 1 } },
      h('h2', null, t('hello', { name: store.user.name })),
      h('p', null, fmtDate(d.today))),
    h('div', { class: 'hero-state' },
      h('div', { class: 'muted', style: { color: '#8E98A1', fontSize: '12px', fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' } }, t('centreNow')),
      h('strong', null, h('span', { class: `hero-dot ${state?.open ? 'is-open' : ''}` }), state ? [state.label, state.detail].filter(Boolean).join(', ') : t('hoursUnknown')),
      h('div', { style: { color: '#B8C0C7', fontSize: '13px' } }, lines.join(' · '), lines.length && !verified ? ` · ${t('hoursNotVerified')}` : '')));

  const tiles = h('div', { class: 'tiles' }, ['tenants', 'notices', 'posts', 'galleries', 'pages', 'media'].filter((c) => s.collections[c]).map((c) => {
    const n = d.counts[c] || { total: 0, live: 0 };
    const pub = s.collections[c].public;
    return h('a', { class: 'tile', href: `#/c/${c}` }, h('b', null, n.total), h('span', null, L(s.collections[c].label)),
      pub ? h('small', { class: n.live ? '' : 'is-zero' }, t('onSite', { n: n.live })) : null);
  }));

  const attnBody = h('div', { style: { padding: '6px' } });
  if (!d.attention.length) add(attnBody, h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon('check', 24)), h('h4', null, t('allGood')), h('p', null, t('allGoodText'))));
  for (const g of d.attention) {
    const link = ATTN_LINK[g.code];
    const first = g.items[0];
    const href = link ? hashFor(link[0], link[1]) : first ? `#/c/${first.collection}/${first.id}` : '#/';
    add(attnBody, h('a', { class: 'attn', href },
      h('span', { class: `attn-n ${['expired', 'reviewDue'].includes(g.code) ? 'is-bad' : ''}` }, g.count),
      h('span', { class: 'grow' }, h('b', null, t(`attn.${g.code}`)),
        h('div', { class: 'muted truncate', style: { fontSize: '12.5px' } }, g.items.map((i) => i.title).join(', '), g.count > g.items.length ? ' ...' : '')),
      icon('chevRight', 16)));
  }
  const attention = h('section', { class: 'card span-8' }, h('div', { class: 'card-head' }, icon('alert', 17), h('h3', null, t('needsAttention'))), attnBody);

  const quick = h('section', { class: 'card span-4' }, h('div', { class: 'card-head' }, icon('bolt', 17), h('h3', null, t('quickActions'))),
    h('div', { class: 'card-body' }, h('div', { class: 'quick', style: { gridTemplateColumns: '1fr' } },
      perms.notices?.create ? h('a', { class: 'btn', href: '#/c/notices/new' }, icon('bell', 17), t('newNotice')) : null,
      perms.tenants?.create ? h('a', { class: 'btn', href: '#/c/tenants/new' }, icon('store', 17), t('newTenant')) : null,
      sched && perms.schedules?.update ? h('a', { class: 'btn', href: `#/c/schedules/${sched.id}` }, icon('clock', 17), t('editHours')) : null,
      perms.media?.create ? h('a', { class: 'btn', href: '#/c/media' }, icon('upload', 17), t('uploadPhotos')) : null,
      d.newMessages ? h('a', { class: 'btn btn-primary', href: hashFor('c/contacts', { 'f.state': 'new' }) }, icon('mail', 17), t('newMessages', { n: d.newMessages })) : null)),
    s.permissions.globals.settings?.update ? h('div', { class: 'card-foot' },
      h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('b', { style: { fontSize: '13px' } }, d.settings.directoryReviewedOn ? t('reviewedOn', { date: fmtDate(d.settings.directoryReviewedOn) }) : t('neverReviewed')),
          h('div', { class: 'muted', style: { fontSize: '12px' } }, t('markReviewedText'))),
        btn(t('markReviewed'), { small: true, kind: 'dark', ic: 'check', onClick: async (e) => {
          const b = e.currentTarget;
          if (!(await confirmBox({ title: t('markReviewed'), text: t('markReviewedText') }))) return;
          busy(b, async () => {
            try { await post('/directory/reviewed'); toast(t('saved')); renderDashboard(clear(root)); } catch (err) { toast(apiErrorText(err), 'bad'); }
          });
        } }))) : null);

  const draftsList = h('ul', { class: 'card-list' });
  for (const it of d.drafts) {
    add(draftsList, h('li', null, h('a', { href: `#/c/${it.collection}/${it.id}` }, icon(s.collections[it.collection]?.icon, 16),
      h('span', { class: 'grow truncate' }, it.title || t('untitled')), h('span', { class: 'muted', style: { fontSize: '12px' } }, relTime(it.updatedAt)))));
  }
  const drafts = h('section', { class: 'card span-6' }, h('div', { class: 'card-head' }, icon('edit', 17), h('h3', null, t('drafts'))),
    d.drafts.length ? draftsList : h('div', { class: 'card-body muted' }, t('noDrafts')),
    d.scheduled.length ? h('div', { class: 'card-foot' }, h('b', { style: { fontSize: '13px' } }, t('scheduled')),
      d.scheduled.map((it) => h('a', { class: 'row', style: { marginTop: '6px', textDecoration: 'none' }, href: `#/c/${it.collection}/${it.id}` }, icon('calendar', 15), h('span', { class: 'grow truncate' }, it.title), h('span', { class: 'muted' }, fmtDate(it.publishAt, true))))) : null);

  const trBody = h('div', { class: 'card-body stack' });
  for (const [loc, n] of Object.entries(d.translation)) {
    const total = n.ok + n.outdated + n.missing;
    const pct = (x) => (total ? `${(x / total) * 100}%` : '0%');
    add(trBody, h('a', { href: '#/translations', style: { textDecoration: 'none' } },
      h('div', { class: 'row', style: { marginBottom: '8px' } }, h('span', { class: 'lang' }, loc), h('b', null, t(loc)), h('span', { class: 'grow' }),
        h('span', { class: 'muted' }, total ? `${Math.round((n.ok / total) * 100)}%` : t('trNone'))),
      h('div', { class: 'bar' }, h('i', { class: 'b-ok', style: { width: pct(n.ok) } }), h('i', { class: 'b-warn', style: { width: pct(n.outdated) } }), h('i', { class: 'b-bad', style: { width: pct(n.missing) } })),
      h('div', { class: 'legend' },
        h('span', null, h('i', { style: { background: 'var(--ok)' } }), `${t('trOk')}: ${n.ok}`),
        h('span', null, h('i', { style: { background: '#E0A100' } }), `${t('trOutdated')}: ${n.outdated}`),
        h('span', null, h('i', { style: { background: 'var(--bad)' } }), `${t('trMissing')}: ${n.missing}`))));
  }
  const translation = h('section', { class: 'card span-6' }, h('div', { class: 'card-head' }, icon('translate', 17), h('h3', null, t('translationProgress'))), trBody,
    h('div', { class: 'card-foot' }, h('div', { class: 'notice-box' }, icon('info', 16), h('span', null, t('publicRule')))));

  const activity = h('section', { class: 'card' }, h('div', { class: 'card-head' }, icon('history', 17), h('h3', { class: 'grow' }, t('recent')),
    s.permissions.audit ? h('a', { class: 'btn btn-ghost btn-sm', href: '#/audit' }, t('audit')) : null),
    h('ul', { class: 'activity' }, d.activity.map((a) => h('li', null, h('span', { class: 'grow' }, actionText(a)), h('time', { title: fmtDate(a.at, true) }, relTime(a.at))))));

  add(root, h('div', { class: 'dash' },
    hero,
    store.config.publicPreview ? h('div', { class: 'notice-box is-warn' }, icon('alert', 16), h('span', null, t('previewOn'))) : null,
    tiles, attention, quick, drafts, translation, activity));
}
