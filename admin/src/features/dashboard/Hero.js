import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { t, getLang } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';
import { cx } from '../../lib/cx.js';
import { getHoursState, formatHoursState, scheduleLines } from '/shared/hours.js';
import { makeS } from '/shared/strings.js';

// The dark banner: a greeting, today's date, and what the centre's hours say right now. The
// state is computed by the same code the visitor site uses, with the same wording.
export function Hero({ d }) {
  const { user, stringOverrides } = useSession();
  const S = makeS(getLang(), stringOverrides || {});
  const sched = d.defaultSchedule;
  const state = sched ? formatHoursState(getHoursState(sched), S, getLang()) : null;
  const lines = sched ? scheduleLines(sched, S) : [];
  const verified = sched?.verification?.verified && (d.settings.publishableBases || []).includes(sched.verification.basis);
  return h('section', { className: 'hero' },
    h('div', { style: { position: 'relative', zIndex: 1 } },
      h('h2', null, t('hello', { name: user.name })),
      h('p', null, fmtDate(d.today))),
    h('div', { className: 'hero-state' },
      h('div', { className: 'muted', style: { color: '#8E98A1', fontSize: '12px', fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' } }, t('centreNow')),
      h('strong', null, h('span', { className: cx('hero-dot', state?.open && 'is-open') }), state ? [state.label, state.detail].filter(Boolean).join(', ') : t('hoursUnknown')),
      h('div', { style: { color: '#B8C0C7', fontSize: '13px' } }, lines.join(' · '), lines.length && !verified ? ` · ${t('hoursNotVerified')}` : '')));
}
