// Opening-hours engine. Pure: no imports, runs in Node and in the browser
// (the server exposes this file at /shared/hours.js so the site and the admin
// compute the same answer).
//
// Schedule shape:
//   { weekly: [{ day: 'mon', closed: false, intervals: [{ open: '10:00', close: '22:00' }] }, ...],
//     exceptions: [{ dateFrom: '2027-01-01', dateTo: '2027-01-02', closed: true, intervals: [], reason: 'text' }] }
// A close time that is not later than the open time means "closes the next day".
// A full day is 00:00-24:00.

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DEFAULT_TZ = 'Asia/Tbilisi';

export function parseHM(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 24 || mi > 59 || (h === 24 && mi !== 0)) return null;
  return h * 60 + mi;
}

export function fmtHM(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(dateStr) {
  return (new Date(dateStr + 'T00:00:00Z').getUTCDay() + 6) % 7;
}

// Wall-clock date, weekday and minute of the day in a time zone.
export function zonedParts(date, timeZone = DEFAULT_TZ) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  const dateStr = `${p.year}-${p.month}-${p.day}`;
  return { date: dateStr, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: weekdayOf(dateStr) };
}

export function hasAnyHours(schedule) {
  if (!schedule) return false;
  return (schedule.weekly || []).some((d) => d.closed || (d.intervals || []).length);
}

// What applies on one calendar date: a dated exception wins over the weekly row.
export function dayPlan(schedule, dateStr) {
  const ex = (schedule.exceptions || []).find(
    (e) => e.dateFrom && dateStr >= e.dateFrom && dateStr <= (e.dateTo || e.dateFrom),
  );
  if (ex) {
    const intervals = ex.closed ? [] : ex.intervals || [];
    return { closed: intervals.length === 0, intervals, exception: ex };
  }
  const row = (schedule.weekly || []).find((x) => x.day === DAYS[weekdayOf(dateStr)]);
  if (!row) return { closed: true, intervals: [], exception: null };
  const intervals = row.closed ? [] : row.intervals || [];
  return { closed: intervals.length === 0, intervals, exception: null };
}

// Open intervals around "today" as minutes counted from today's local midnight,
// merged where one runs straight into the next.
function timeline(schedule, today, from = -1, to = 8) {
  const out = [];
  for (let d = from; d <= to; d++) {
    for (const iv of dayPlan(schedule, addDays(today, d)).intervals) {
      const o = parseHM(iv.open);
      const c = parseHM(iv.close);
      if (o == null || c == null) continue;
      out.push({ start: d * 1440 + o, end: d * 1440 + c + (c <= o ? 1440 : 0) });
    }
  }
  out.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const iv of out) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else merged.push({ ...iv });
  }
  return merged;
}

// States: open | openClosesAfterMidnight | openPastMidnight | open24h |
// closedOpensToday | closedOpensTomorrow | closedOpensLater | closedToday | closed | unknown.
// `exceptionToday` is an overlay, present when a dated exception applies today.
export function getHoursState(schedule, now = new Date(), timeZone = DEFAULT_TZ) {
  if (!hasAnyHours(schedule)) return { state: 'unknown', isOpen: null };
  const z = zonedParts(now, timeZone);
  const t = z.minutes;
  const tl = timeline(schedule, z.date);
  const today = dayPlan(schedule, z.date);
  const base = {
    date: z.date,
    time: fmtHM(t),
    exceptionToday: today.exception
      ? { reason: today.exception.reason ?? null, closed: today.closed, intervals: today.intervals }
      : null,
  };
  const cur = tl.find((iv) => iv.start <= t && t < iv.end);
  if (cur) {
    if (cur.end - t >= 1440) return { ...base, state: 'open24h', isOpen: true };
    if (cur.start < 0) return { ...base, state: 'openPastMidnight', isOpen: true, closesAt: fmtHM(cur.end) };
    if (cur.end > 1440) return { ...base, state: 'openClosesAfterMidnight', isOpen: true, closesAt: fmtHM(cur.end) };
    return { ...base, state: 'open', isOpen: true, closesAt: fmtHM(cur.end) };
  }
  const next = tl.find((iv) => iv.start > t);
  if (!next) return { ...base, state: today.closed ? 'closedToday' : 'closed', isOpen: false, next: null };
  const dayOffset = Math.floor(next.start / 1440);
  const nextInfo = { dayOffset, time: fmtHM(next.start), weekday: DAYS[(z.weekday + dayOffset) % 7] };
  let state;
  if (today.closed) state = 'closedToday';
  else if (dayOffset === 0) state = 'closedOpensToday';
  else if (dayOffset === 1) state = 'closedOpensTomorrow';
  else state = 'closedOpensLater';
  return { ...base, state, isOpen: false, next: nextInfo };
}

// A tenant adds two lifecycle states on top of the schedule states.
export function getTenantState(tenant, now = new Date(), timeZone = DEFAULT_TZ) {
  if (tenant?.lifecycle === 'temporarilyClosed') return { state: 'temporarilyClosed', isOpen: false };
  if (tenant?.lifecycle === 'comingSoon') {
    return {
      state: 'openingSoon', isOpen: false,
      openingDate: tenant.openingDate || null, precision: tenant.openingDatePrecision || 'day',
    };
  }
  const h = tenant?.hours;
  if (!h || h.mode === 'unknown' || !h.schedule) return { state: 'unknown', isOpen: null };
  return getHoursState(h.schedule, now, timeZone);
}

const DATE_LOCALE = { ka: 'ka', en: 'en-GB' };

const KA_MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];

export function formatDate(dateStr, locale, precision = 'day') {
  if (!dateStr) return '';
  const d = new Date(String(dateStr).slice(0, 10) + 'T12:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  // Georgian is written out here: this file also runs in browsers, and not every browser knows Georgian month names.
  if (locale === 'ka') {
    const month = KA_MONTHS[d.getUTCMonth()];
    return precision === 'month' ? `${month}, ${d.getUTCFullYear()}` : `${d.getUTCDate()} ${month}`;
  }
  const opts = precision === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' };
  return new Intl.DateTimeFormat(DATE_LOCALE[locale] || locale, { ...opts, timeZone: 'UTC' }).format(d);
}

export function intervalsText(intervals) {
  return (intervals || []).map((i) => `${i.open}-${i.close}`).join(', ');
}

// S(key, vars) returns the editable string for the current language.
export function formatHoursState(st, S, locale = 'ka') {
  if (!st) return null;
  const nextText = (n) => {
    if (!n) return '';
    if (n.dayOffset === 0) return S('hours.opensAt', { time: n.time });
    if (n.dayOffset === 1) return S('hours.opensTomorrow', { time: n.time });
    return S('hours.opensOn', { day: S('hours.days.on.' + n.weekday), time: n.time });
  };
  switch (st.state) {
    case 'open': case 'openPastMidnight':
      return { open: true, label: S('hours.openNow'), detail: S('hours.closesAt', { time: st.closesAt }) };
    case 'openClosesAfterMidnight':
      return { open: true, label: S('hours.openNow'), detail: S('hours.closesAfterMidnight', { time: st.closesAt }) };
    case 'open24h':
      return { open: true, label: S('hours.open24'), detail: '' };
    case 'closedOpensToday': case 'closedOpensTomorrow': case 'closedOpensLater':
      return { open: false, label: S('hours.closed'), detail: nextText(st.next) };
    case 'closedToday':
      return { open: false, label: S('hours.closedToday'), detail: nextText(st.next) };
    case 'closed':
      return { open: false, label: S('hours.closed'), detail: '' };
    case 'temporarilyClosed':
      return { open: false, label: S('hours.temporarilyClosed'), detail: '' };
    case 'openingSoon':
      return {
        open: false,
        label: st.openingDate
          ? S('hours.opensDate', { date: formatDate(st.openingDate, locale, st.precision) })
          : S('hours.openingSoon'),
        detail: '',
      };
    default:
      return null;
  }
}

// The plain weekly lines: equal neighbouring days collapse into a range,
// seven equal days use the "daily" form.
export function scheduleLines(schedule, S) {
  if (!hasAnyHours(schedule)) return [];
  const days = DAYS.map((key) => {
    const row = (schedule.weekly || []).find((x) => x.day === key);
    return { key, sig: row && !row.closed ? intervalsText(row.intervals) : '' };
  });
  if (days[0].sig && days.every((d) => d.sig === days[0].sig)) {
    return [days[0].sig === '00:00-24:00' ? S('hours.daily24') : S('hours.daily', { hours: days[0].sig })];
  }
  const groups = [];
  for (const d of days) {
    const last = groups[groups.length - 1];
    if (last && last.sig === d.sig) last.to = d.key;
    else groups.push({ from: d.key, to: d.key, sig: d.sig });
  }
  return groups.map((g) => {
    const label = g.from === g.to
      ? S('hours.days.short.' + g.from)
      : S('hours.days.short.' + g.from) + '-' + S('hours.days.short.' + g.to);
    return `${label} ${g.sig || S('hours.closedLower')}`;
  });
}

// Dated exceptions worth showing: running today or starting within the window,
// at most `max`, sorted by date.
export function upcomingExceptions(schedule, now = new Date(), timeZone = DEFAULT_TZ, { windowDays = 14, max = 3 } = {}) {
  const today = zonedParts(now, timeZone).date;
  const limit = addDays(today, windowDays);
  return (schedule?.exceptions || [])
    .filter((e) => e.dateFrom && (e.dateTo || e.dateFrom) >= today && e.dateFrom <= limit)
    .sort((a, b) => a.dateFrom.localeCompare(b.dateFrom))
    .slice(0, max)
    .map((e) => ({ ...e, dateTo: e.dateTo || e.dateFrom, isToday: e.dateFrom <= today }));
}

export function formatExceptionLine(ex, S, locale = 'ka', { withDate = true } = {}) {
  const reason = typeof ex.reason === 'string' ? ex.reason : ex.reason?.[locale] || '';
  const closed = ex.closed || !(ex.intervals || []).length;
  const body = closed
    ? S('hours.exceptionClosed', { reason })
    : S('hours.exceptionOpen', { reason, hours: intervalsText(ex.intervals) });
  if (!withDate) return body;
  const to = ex.dateTo || ex.dateFrom;
  const date = ex.dateFrom === to
    ? formatDate(ex.dateFrom, locale)
    : `${formatDate(ex.dateFrom, locale)}-${formatDate(to, locale)}`;
  return `${date}, ${body}`;
}

// Structural problems of a schedule, as codes. Used by server validation and by the admin editor.
export function scheduleProblems(schedule) {
  const out = [];
  const seen = new Set();
  for (const [i, row] of (schedule?.weekly || []).entries()) {
    if (!DAYS.includes(row.day)) out.push({ path: `weekly.${i}.day`, code: 'badDay' });
    if (seen.has(row.day)) out.push({ path: `weekly.${i}.day`, code: 'duplicateDay' });
    seen.add(row.day);
    out.push(...intervalProblems(row.closed ? [] : row.intervals, `weekly.${i}`));
  }
  const exs = schedule?.exceptions || [];
  for (const [i, e] of exs.entries()) {
    const p = `exceptions.${i}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.dateFrom || '')) out.push({ path: `${p}.dateFrom`, code: 'badDate' });
    const to = e.dateTo || e.dateFrom;
    if (e.dateFrom && to < e.dateFrom) out.push({ path: `${p}.dateTo`, code: 'endBeforeStart' });
    if (!e.closed && !(e.intervals || []).length) out.push({ path: `${p}.intervals`, code: 'exceptionNeedsHours' });
    out.push(...intervalProblems(e.closed ? [] : e.intervals, p));
    for (const [j, o] of exs.entries()) {
      if (j <= i || !e.dateFrom || !o.dateFrom) continue;
      if (e.dateFrom <= (o.dateTo || o.dateFrom) && o.dateFrom <= to) out.push({ path: `${p}.dateFrom`, code: 'exceptionOverlap' });
    }
  }
  return out;
}

function intervalProblems(intervals, path) {
  const out = [];
  const list = intervals || [];
  if (list.length > 3) out.push({ path: `${path}.intervals`, code: 'tooManyIntervals' });
  const spans = [];
  for (const [i, iv] of list.entries()) {
    const o = parseHM(iv.open);
    const c = parseHM(iv.close);
    if (o == null || o === 1440) { out.push({ path: `${path}.intervals.${i}.open`, code: 'badTime' }); continue; }
    if (c == null) { out.push({ path: `${path}.intervals.${i}.close`, code: 'badTime' }); continue; }
    spans.push([o, c <= o ? c + 1440 : c, i]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < spans.length; i++) {
    if (spans[i][0] < spans[i - 1][1]) out.push({ path: `${path}.intervals.${spans[i][2]}.open`, code: 'intervalOverlap' });
  }
  return out;
}
