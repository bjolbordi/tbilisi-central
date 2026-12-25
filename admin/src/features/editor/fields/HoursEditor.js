import { createElement as h } from 'react';
import { useSession } from '../../../app/SessionProvider.js';
import { Button } from '../../../components/Button.js';
import { Icon } from '../../../components/Icon.js';
import { t, errorText } from '../../../lib/i18n.js';
import { cx } from '../../../lib/cx.js';
import { DAYS, scheduleLines, scheduleProblems, getHoursState, formatHoursState } from '/shared/hours.js';
import { makeS } from '/shared/strings.js';
import { IntervalsEditor } from './IntervalsEditor.js';

const USUAL = { open: '10:00', close: '22:00' };

// The stored week as a map by day, holding only what the editor writes back. A day that is not in
// it is a day whose hours are not known.
const weekOf = (value) => new Map((value || []).map((r) => [r.day, { day: r.day, closed: !!r.closed, intervals: (r.intervals || []).map((i) => ({ ...i })) }]));
const listOf = (week) => DAYS.filter((d) => week.has(d)).map((d) => week.get(d));

// How the week will read on the site, in the content language being edited, and what the site
// would say about "now".
function Preview({ weekly, locale }) {
  const { stringOverrides } = useSession();
  const S = makeS(locale, stringOverrides || {});
  const lines = scheduleLines({ weekly }, S);
  const now = lines.length ? formatHoursState(getHoursState({ weekly }), S, locale) : null;
  return h('div', { className: 'hours-preview' },
    h('small', null, t('hoursPreview')),
    lines.length ? lines.map((line, i) => h('div', { key: i }, line)) : t('hoursPreviewEmpty'),
    now ? h('div', { className: 'muted', style: { color: '#B8C0C7', marginTop: '6px' } }, t('nowState', { state: [now.label, now.detail].filter(Boolean).join(', ') })) : null);
}

// Opening hours for each day of the week: open (with up to three intervals), closed, or not known.
//   value: [{ day, closed, intervals: [{ open, close }] }]    onChange(next)
//   locale: the content language the preview is written in
export function HoursEditor({ value, onChange, disabled = false, locale = 'ka' }) {
  const week = weekOf(value);
  const weekly = listOf(week);

  const change = (edit) => { const next = weekOf(weekly); edit(next); onChange(listOf(next)); };
  const fill = (make) => change((next) => {
    next.clear();
    for (const day of DAYS) { const row = make(day); if (row) next.set(day, row); }
  });
  const setMode = (day, mode) => change((next) => {
    if (mode === 'unknown') next.delete(day);
    else if (mode === 'closed') next.set(day, { day, closed: true, intervals: [] });
    else next.set(day, { day, closed: false, intervals: next.get(day)?.intervals?.length ? next.get(day).intervals : [{ ...USUAL }] });
  });
  const copyMonday = () => {
    const first = week.get('mon');
    if (first) fill((day) => ({ day, closed: first.closed, intervals: first.intervals.map((i) => ({ ...i })) }));
  };

  // The server's own check, run here as the hours are typed: which days are wrong, and why.
  const problems = scheduleProblems({ weekly });
  const badDays = new Set(problems.map((p) => /^weekly\.(\d+)/.exec(p.path)).filter(Boolean).map((m) => weekly[Number(m[1])]?.day));

  return h('div', null,
    disabled ? null : h('div', { className: 'hours-tools' },
      h(Button, { small: true, icon: 'bolt', onClick: () => fill((day) => ({ day, closed: false, intervals: [{ ...USUAL }] })) }, t('preset1022')),
      h(Button, { small: true, icon: 'copy', onClick: copyMonday }, t('copyToAll')),
      h(Button, { small: true, kind: 'ghost', onClick: () => fill(() => null) }, t('clearHours'))),
    h('div', { className: 'hours' }, DAYS.map((day) => {
      const row = week.get(day);
      const mode = !row ? 'unknown' : row.closed ? 'closed' : 'open';
      return h('div', { key: day, className: cx('hours-row', badDays.has(day) && 'has-error'), 'data-day': day },
        h('div', { className: 'hours-day' }, t(`day.${day}`)),
        h('select', { className: 'select', disabled, 'aria-label': t(`day.${day}`), value: mode, onChange: (e) => setMode(day, e.target.value) },
          h('option', { value: 'unknown' }, t('dayUnknown')),
          h('option', { value: 'open' }, t('dayOpen')),
          h('option', { value: 'closed' }, t('dayClosed'))),
        mode === 'open'
          ? h(IntervalsEditor, { value: row.intervals, disabled, onChange: (intervals) => change((next) => next.set(day, { ...row, intervals })) })
          : h('div', { className: 'hours-ivs muted' }, mode === 'closed' ? t('dayClosed') : ''));
    })),
    h('div', { className: 'field-error', hidden: !problems.length },
      problems.length ? h(Icon, { name: 'alert', size: 14 }) : null,
      problems.length ? [...new Set(problems.map((p) => errorText(p)))].join('. ') : null),
    h(Preview, { weekly, locale }));
}
