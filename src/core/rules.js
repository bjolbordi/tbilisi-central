// Rules that belong to one kind of record, on top of the generic field checks.
// Each returns a list of { path, code, ... }. `level: 'warning'` does not block saving.
// ctx: { mode: 'draft'|'publish', settings, today, locales, defaultLocale, get(collection, id) }

import { isBlank } from './fields.js';
import { scheduleProblems, hasAnyHours, addDays } from './hours.js';

// Full numbers are kept in international form; a short service number is 3 to 5 digits.
export function normalizePhone(input, kind = 'full') {
  const s = String(input ?? '').replace(/[\s().-]/g, '');
  if (kind === 'short') return /^\*?\d{3,5}$/.test(s) ? s : null;
  if (/^\+\d{8,15}$/.test(s)) return s;
  if (/^00\d{8,15}$/.test(s)) return '+' + s.slice(2);
  if (/^995\d{9}$/.test(s)) return '+' + s;
  if (/^0\d{9}$/.test(s)) return '+995' + s.slice(1);
  if (/^\d{9}$/.test(s)) return '+995' + s;
  return null;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

function mapScheduleProblems(problems, base, data) {
  return problems.map((p) => {
    const ex = /^exceptions\.(\d+)\.?(.*)$/.exec(p.path);
    if (ex) {
      const item = (data.exceptions || [])[Number(ex[1])];
      const field = ex[2].split('.')[0] || 'dateFrom';
      return { path: `exceptions.#${item?.id}.${field === 'intervals' ? 'intervals' : field}`, code: p.code };
    }
    const wk = /^weekly\.(\d+)/.exec(p.path);
    return { path: base, code: p.code, index: wk ? Number(wk[1]) : undefined };
  });
}

export const rules = {
  tenants(data, ctx) {
    const e = [];
    const v = data.verification || {};
    const publishable = ctx.settings.publishableBases || [];
    if (ctx.mode === 'publish') {
      if (!v.verified) {
        e.push({ path: 'verification.verified', code: 'notVerified' });
      } else {
        if (!v.verifiedOn) e.push({ path: 'verification.verifiedOn', code: 'required' });
        if (!v.basis) e.push({ path: 'verification.basis', code: 'required' });
        else if (!publishable.includes(v.basis)) e.push({ path: 'verification.basis', code: 'basisNotPublishable' });
        if (isBlank(v.sourceNote)) e.push({ path: 'verification.sourceNote', code: 'required' });
        if (data.lifecycle === 'comingSoon' && v.basis && !['owner', 'tenant'].includes(v.basis)) {
          e.push({ path: 'verification.basis', code: 'comingSoonNeedsOwnerOrTenant' });
        }
      }
      if (data.lifecycle === 'closed') e.push({ path: 'lifecycle', code: 'closedCannotPublish' });
      if (data.hoursMode !== 'unknown' && !data.hoursBasis) e.push({ path: 'hoursBasis', code: 'required' });
      if ((data.floors || []).length && !data.floorsBasis) e.push({ path: 'floorsBasis', code: 'required' });
      if (data.hoursMode === 'custom' && !hasAnyHours({ weekly: data.customWeekly })) e.push({ path: 'customWeekly', code: 'required' });
      if ((!isBlank(data.phone) || !isBlank(data.email)) && !data.contactBasis) e.push({ path: 'contactBasis', code: 'required' });
    }
    if (v.verifiedOn && v.verifiedOn > ctx.today) e.push({ path: 'verification.verifiedOn', code: 'dateInFuture' });
    const cat = data.category ? ctx.get('categories', data.category) : null;
    if (data.hoursMode === 'inherit' && cat && cat.allowInheritHours === false) e.push({ path: 'hoursMode', code: 'inheritNotAllowed' });
    if (data.hoursMode === 'schedule' && !data.schedule) e.push({ path: 'schedule', code: 'required' });
    if (data.hoursMode === 'custom') e.push(...mapScheduleProblems(scheduleProblems({ weekly: data.customWeekly }), 'customWeekly', data));
    if (!isBlank(data.phone) && !normalizePhone(data.phone) && !normalizePhone(data.phone, 'short')) e.push({ path: 'phone', code: 'invalidPhone' });
    return e;
  },

  schedules(data) {
    return mapScheduleProblems(scheduleProblems({ weekly: data.weekly, exceptions: data.exceptions }), 'weekly', data);
  },

  notices(data, ctx) {
    const e = [];
    const site = (data.placements || []).includes('site');
    const max = site ? 90 : 220;
    for (const loc of ctx.locales) {
      const t = data.text?.[loc];
      if (t && [...t].length > max) e.push({ path: 'text', locale: loc, code: 'tooLong', max });
    }
    if (site && data.kind !== 'critical') e.push({ path: 'placements', code: 'siteNeedsCritical' });
    if (data.startAt && data.endAt && data.endAt < data.startAt) e.push({ path: 'endAt', code: 'endBeforeStart' });
    if (site) {
      const limit = ctx.settings.siteNoticeMaxDays ?? 30;
      if (!data.endAt) e.push({ path: 'endAt', code: 'siteNeedsEnd' });
      else if (daysBetween(data.startAt || ctx.today, data.endAt) > limit) e.push({ path: 'endAt', code: 'siteTooLong', max: limit });
    }
    return e;
  },

  posts(data) {
    const e = [];
    if (data.type === 'event' && data.endDate && data.date && data.endDate < data.date) e.push({ path: 'endDate', code: 'endBeforeStart' });
    return e;
  },

  redirects(data, ctx) {
    const e = [];
    // A target is a path on this site ("/x", never "//host" or "/\host") or a full web address; no spaces or control characters.
    if (!isBlank(data.to) && !/^(?:\/(?![\/\\])[^\s\\\u0000-\u001f]*|https?:\/\/[^\s\\\u0000-\u001f]+)$/.test(data.to)) e.push({ path: 'to', code: 'invalidUrl' });
    if (!isBlank(data.from) && /[\s\\\u0000-\u001f]/.test(data.from)) e.push({ path: 'from', code: 'invalidUrl' });
    if (!isBlank(data.from) && data.from === data.to) e.push({ path: 'to', code: 'redirectLoop' });
    if (!isBlank(data.to) && ctx.findRedirect && ctx.findRedirect(data.to)?.to === data.from) e.push({ path: 'to', code: 'redirectLoop' });
    return e;
  },

  media(data, ctx) {
    const e = [];
    if (!data.decorative && isBlank(data.alt?.[ctx.defaultLocale])) e.push({ path: 'alt', locale: ctx.defaultLocale, code: 'altMissing', level: 'warning' });
    return e;
  },

  venue(data) {
    const e = [];
    for (const p of data.phones || []) {
      if (!isBlank(p.number) && !normalizePhone(p.number, p.kind)) e.push({ path: `phones.#${p.id}.number`, code: 'invalidPhone' });
    }
    const hotline = data.railway?.hotline;
    if (!isBlank(hotline) && !normalizePhone(hotline, 'short') && !normalizePhone(hotline)) e.push({ path: 'railway.hotline', code: 'invalidPhone' });
    const rphone = data.railway?.phone;
    if (!isBlank(rphone) && !normalizePhone(rphone)) e.push({ path: 'railway.phone', code: 'invalidPhone' });
    return e;
  },
};

// Tidy values before they are stored.
export const transforms = {
  tenants(data) {
    if (!isBlank(data.phone)) data.phone = normalizePhone(data.phone) || normalizePhone(data.phone, 'short') || data.phone;
    if (data.lifecycle !== 'comingSoon') { data.openingDate = null; }
    if (data.hoursMode !== 'schedule') data.schedule = null;
    if (data.hoursMode !== 'custom') data.customWeekly = [];
    return data;
  },
  venue(data) {
    for (const p of data.phones || []) p.number = normalizePhone(p.number, p.kind) || p.number;
    if (data.railway && !isBlank(data.railway.phone)) data.railway.phone = normalizePhone(data.railway.phone) || data.railway.phone;
    return data;
  },
  redirects(data) {
    if (typeof data.from === 'string' && data.from.length > 1) data.from = data.from.replace(/\/+$/, '');
    return data;
  },
};

// Is a published record allowed out through the public API?
export function passesPublicGate(collection, data, settings) {
  if (collection === 'tenants') {
    const v = data.verification || {};
    return v.verified === true && (settings.publishableBases || []).includes(v.basis) && data.lifecycle !== 'closed';
  }
  return true;
}

export function isBasisPublishable(basis, settings) {
  return !!basis && (settings.publishableBases || []).includes(basis);
}

export function noticeIsLive(data, today) {
  if (!data.active) return false;
  if (data.startAt && data.startAt > today) return false;
  if (data.endAt && data.endAt < today) return false;
  return true;
}

export function postIsCurrent(data, today, settings) {
  if (!data.date) return false;
  if (data.type === 'event') return (data.endDate || data.date) >= today;
  return data.date <= today && data.date >= addDays(today, -(settings.newsFreshnessDays ?? 90));
}

// Things staff should look at, for the dashboard. Each is { code, ... }.
export function attentionFor(collection, data, { settings, today }) {
  const out = [];
  // A tenant that has left for good is kept only as a record; nothing about it is waiting for staff.
  if (collection === 'tenants' && data.lifecycle === 'closed') return out;
  const stale = addDays(today, -Math.round((settings.verificationStaleMonths ?? 6) * 30.44));
  const ver = data.verification;
  if (ver) {
    if (!ver.verified && collection === 'tenants') out.push({ code: 'unverified' });
    if (ver.verified && ver.verifiedOn && ver.verifiedOn < stale) out.push({ code: 'staleVerification', date: ver.verifiedOn });
    if (ver.reviewOn && ver.reviewOn <= today) out.push({ code: 'reviewDue', date: ver.reviewOn });
  }
  if (collection === 'tenants') {
    if (!(data.floors || []).length) out.push({ code: 'floorUnknown' });
    if (data.hoursMode === 'unknown') out.push({ code: 'hoursUnknown' });
    if (!data.logo) out.push({ code: 'noLogo' });
  }
  if (collection === 'notices') {
    if (data.reviewOn && data.reviewOn <= today) out.push({ code: 'reviewDue', date: data.reviewOn });
    if (data.active && data.endAt && data.endAt < today) out.push({ code: 'expired', date: data.endAt });
  }
  if (collection === 'media' && !data.decorative && isBlank(data.alt?.ka)) out.push({ code: 'altMissing' });
  return out;
}
