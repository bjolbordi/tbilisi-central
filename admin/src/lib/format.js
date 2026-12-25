// Dates, sizes and other small things written out for people, in the interface language.

import { t, getLang } from './i18n.js';

// Browsers differ in whether they know Georgian month names (Chrome prints English ones), so the
// Georgian forms are written out here and do not depend on the browser.
const KA_MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const KA_MONTHS_SHORT = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];

// A plain date ("2026-12-22") is a calendar day and is not moved between time zones; a full
// timestamp is shown in Tbilisi time.
export function fmtDate(value, withTime = false) {
  if (!value) return '';
  const d = new Date(String(value).length === 10 ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(d.getTime())) return String(value);
  const timeZone = String(value).length === 10 ? 'UTC' : 'Asia/Tbilisi';
  if (getLang() === 'ka') {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
      .formatToParts(d).map((x) => [x.type, x.value]));
    const m = Number(p.month) - 1;
    return withTime ? `${p.day} ${KA_MONTHS_SHORT[m]}. ${p.year}, ${p.hour}:${p.minute}` : `${p.day} ${KA_MONTHS[m]}, ${p.year}`;
  }
  const opts = withTime ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(d);
}

export function relTime(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return t('justNow');
  if (getLang() === 'ka') {
    if (diff < 3600) return `${Math.round(diff / 60)} წუთის წინ`;
    if (diff < 86400) return `${Math.round(diff / 3600)} საათის წინ`;
    const days = Math.round(diff / 86400);
    if (days < 14) return days === 1 ? 'გუშინ' : `${days} დღის წინ`;
    return fmtDate(iso);
  }
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (diff < 3600) return rtf.format(-Math.round(diff / 60), 'minute');
  if (diff < 86400) return rtf.format(-Math.round(diff / 3600), 'hour');
  if (diff < 86400 * 14) return rtf.format(-Math.round(diff / 86400), 'day');
  return fmtDate(iso);
}

export function fmtBytes(n) {
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// The letter shown in a round avatar.
export const initial = (name) => (String(name || '').trim()[0] || '?').toUpperCase();

// Today's date in a time zone, as YYYY-MM-DD.
export const todayIn = (timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// One line of the change log: who did what to which record.
export function actionVerb(action) {
  const key = `act.${action}`;
  return t(key) === key ? action : t(key);
}

export function actionText(a) {
  return [a.userName || 'system', actionVerb(a.action), a.title ? `"${a.title}"` : ''].filter(Boolean).join(' ');
}
