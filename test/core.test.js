import test from 'node:test';
import assert from 'node:assert/strict';
import { getHoursState, getTenantState, scheduleLines, scheduleProblems, upcomingExceptions, formatHoursState, formatExceptionLine } from '../src/core/hours.js';
import { ftsQuery, queryForms, searchKeys, slugify, sortKey, isReservedSlug, layoutToGeorgian, skeleton } from '../src/core/translit.js';
import { normalize, validateFields, translationStatus, updateTr, diffLeaves, availableLocales } from '../src/core/fields.js';
import { rules, normalizePhone, passesPublicGate, noticeIsLive, postIsCurrent, attentionFor } from '../src/core/rules.js';
import * as access from '../src/core/access.js';
import { makeS } from '../src/core/strings.js';
import { openingHoursSpec, sitemapXml, buildMeta, clip, tenantJsonLd } from '../src/core/seo.js';
import { collections } from '../src/schema/schema.js';

const daily = (open, close) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => ({ day, closed: false, intervals: [{ open, close }] }));
// Tbilisi is UTC+4 all year. 2026-12-19 is a Saturday.
const at = (hm, date = '2026-12-19') => new Date(`${date}T${hm}:00+04:00`);
const i18n = { locales: ['ka', 'en'], defaultLocale: 'ka' };
const id = (() => { let n = 0; return () => `id${String(++n).padStart(4, '0')}`; })();

test('hours: open, closed, and the next opening', () => {
  const s = { weekly: daily('10:00', '22:00') };
  assert.deepEqual(pick(getHoursState(s, at('12:00'))), { state: 'open', isOpen: true, closesAt: '22:00' });
  assert.equal(getHoursState(s, at('09:00')).state, 'closedOpensToday');
  assert.equal(getHoursState(s, at('09:00')).next.time, '10:00');
  assert.equal(getHoursState(s, at('22:00')).state, 'closedOpensTomorrow');
  assert.equal(getHoursState(s, at('21:59')).isOpen, true);
  assert.equal(getHoursState({ weekly: [] }, at('12:00')).state, 'unknown');
});

function pick(st) {
  return { state: st.state, isOpen: st.isOpen, closesAt: st.closesAt };
}

test('hours: an interval that runs past midnight belongs to the day it started', () => {
  const s = { weekly: daily('18:00', '02:00') };
  assert.equal(getHoursState(s, at('23:30')).state, 'openClosesAfterMidnight');
  assert.equal(getHoursState(s, at('01:30')).state, 'openPastMidnight');
  assert.equal(getHoursState(s, at('01:30')).closesAt, '02:00');
  assert.equal(getHoursState(s, at('02:00')).isOpen, false);
  assert.equal(getHoursState({ weekly: daily('00:00', '24:00') }, at('03:00')).state, 'open24h');
});

test('hours: a closed weekday and a dated exception', () => {
  const weekly = daily('10:00', '22:00');
  weekly[6] = { day: 'sun', closed: true, intervals: [] };
  const s = { weekly, exceptions: [{ dateFrom: '2027-01-01', dateTo: '2027-01-02', closed: true, intervals: [], reason: { ka: 'ახალი წელი', en: 'New Year' } }] };
  const sun = getHoursState(s, at('12:00', '2026-12-20'));
  assert.equal(sun.state, 'closedToday');
  assert.equal(sun.next.weekday, 'mon');
  const ny = getHoursState(s, at('12:00', '2027-01-01'));
  assert.equal(ny.state, 'closedToday');
  assert.equal(ny.exceptionToday.closed, true);
  assert.equal(ny.next.dayOffset, 3, 'closed on the 1st and 2nd, Sunday the 3rd is closed, opens Monday the 4th');
  assert.equal(upcomingExceptions(s, at('12:00', '2026-12-17')).length, 0, 'more than 14 days ahead is not shown yet');
  const up = upcomingExceptions(s, at('12:00', '2026-12-20'));
  assert.equal(up.length, 1);
  const S = makeS('ka');
  assert.equal(formatExceptionLine(up[0], S, 'ka'), '1 იანვარი-2 იანვარი, ახალი წელი: დაკეტილია');
});

test('hours: lines collapse equal days and wording comes from the strings', () => {
  const S = makeS('en');
  assert.deepEqual(scheduleLines({ weekly: daily('10:00', '22:00') }, S), ['Open daily 10:00-22:00']);
  const w = daily('10:00', '20:00');
  w[6] = { day: 'sun', closed: false, intervals: [{ open: '11:00', close: '19:00' }] };
  assert.deepEqual(scheduleLines({ weekly: w }, S), ['Mon-Sat 10:00-20:00', 'Sun 11:00-19:00']);
  const st = formatHoursState(getHoursState({ weekly: w }, at('12:00')), makeS('ka'), 'ka');
  assert.deepEqual(st, { open: true, label: 'ღიაა ახლა', detail: 'იკეტება 20:00-ზე' });
});

test('hours: tenant lifecycle wins over the schedule; unknown stays unknown', () => {
  assert.equal(getTenantState({ lifecycle: 'temporarilyClosed', hours: { mode: 'custom', schedule: { weekly: daily('10:00', '22:00') } } }, at('12:00')).state, 'temporarilyClosed');
  assert.equal(getTenantState({ lifecycle: 'open', hours: { mode: 'unknown' } }, at('12:00')).state, 'unknown');
  assert.equal(getTenantState({ lifecycle: 'comingSoon', openingDate: '2027-02-01' }, at('12:00')).state, 'openingSoon');
});

test('hours: structural problems are reported', () => {
  const codes = (s) => scheduleProblems(s).map((p) => p.code);
  assert.deepEqual(codes({ weekly: daily('10:00', '22:00') }), []);
  assert.ok(codes({ weekly: [{ day: 'mon', intervals: [{ open: '25:00', close: '22:00' }] }] }).includes('badTime'));
  assert.ok(codes({ weekly: [{ day: 'mon', intervals: [{ open: '10:00', close: '14:00' }, { open: '13:00', close: '18:00' }] }] }).includes('intervalOverlap'));
  assert.ok(codes({ weekly: [], exceptions: [{ dateFrom: '2027-01-02', dateTo: '2027-01-01', closed: true }] }).includes('endBeforeStart'));
});

test('search: Georgian, Latin, wrong keyboard layout and stems meet', () => {
  const keys = searchKeys(['Gold Market', 'ოქროს ბირჟა', 'ოქროს ბაზარი']).split(' ');
  const finds = (q) => q.split(/\s+/).every((w) => queryForms(w).some((f) => keys.some((k) => k.startsWith(f))));
  assert.ok(finds('gold'));
  assert.ok(finds('ოქრო'));
  assert.ok(finds('okros birja'), 'Latin spelling of a Georgian name');
  assert.ok(finds('oqros'), 'Georgian typed with the Latin layout on');
  assert.ok(!finds('zara'));
  const book = searchKeys(['წიგნები']).split(' ');
  assert.ok(queryForms('წიგნი').some((f) => book.some((k) => k.startsWith(f))), 'singular finds plural');
  assert.equal(layoutToGeorgian('zumeri'), 'ზუმერი');
  assert.equal(skeleton('ზუმერი'), skeleton('zumeri'));
  assert.match(ftsQuery('zoom mer'), /^\(.+\) AND \(.+\)$/);
  assert.equal(ftsQuery('  '), '');
  assert.ok(!ftsQuery('a" OR x:*').includes('x:'), 'query syntax characters never reach FTS');
});

test('slugs and sorting', () => {
  assert.equal(slugify('Hotel Tbilisi Central by Mgzavrebi'), 'hotel-tbilisi-central-by-mgzavrebi');
  assert.equal(slugify('ოქროს ბირჟა'), 'okros-birzha');
  assert.equal(slugify('FlaM&Co'), 'flam-and-co');
  assert.equal(isReservedSlug('food', 'top'), true);
  assert.equal(isReservedSlug('food'), false, 'a category may be called food');
  assert.equal(isReservedSlug('category', 'tenants'), true);
  const names = ['Zoommer', 'ოქროს ბირჟა', 'Alta', 'ბიბლუსი'];
  assert.deepEqual([...names].sort((a, b) => (sortKey('ka', a) < sortKey('ka', b) ? -1 : 1)), ['ბიბლუსი', 'ოქროს ბირჟა', 'Alta', 'Zoommer']);
  assert.deepEqual([...names].sort((a, b) => (sortKey('en', a) < sortKey('en', b) ? -1 : 1)), ['Alta', 'Zoommer', 'ბიბლუსი', 'ოქროს ბირჟა']);
});

test('fields: normalize drops unknown keys and applies defaults', () => {
  const def = collections.tenants;
  const d = normalize(def.fields, { name: 'X', hacker: 1, floors: 'L1', verification: { verified: 'true', nope: 1 } }, id, i18n.locales);
  assert.equal(d.hacker, undefined);
  assert.deepEqual(d.floors, []);
  assert.equal(d.hoursMode, 'unknown');
  assert.equal(d.lifecycle, 'open');
  assert.deepEqual(d.localName, { ka: '', en: '' });
  assert.equal(d.verification.verified, true);
  assert.equal(d.verification.nope, undefined);
});

test('fields: a draft may be incomplete, publishing may not', () => {
  const def = collections.tenants;
  const d = normalize(def.fields, { name: '' }, id, i18n.locales);
  assert.deepEqual(validateFields(def, d, { mode: 'draft', ...i18n }), []);
  const codes = validateFields(def, d, { mode: 'publish', ...i18n }).map((e) => `${e.path}:${e.code}`);
  assert.ok(codes.includes('name:required'));
  assert.ok(codes.includes('category:required'));
});

test('rules: a tenant needs a verified, publishable basis to publish', () => {
  const ctx = { mode: 'publish', settings: { publishableBases: ['owner', 'tenant', 'staff-visit'] }, today: '2026-12-19', ...i18n, get: () => ({ allowInheritHours: false }) };
  const base = normalize(collections.tenants.fields, { name: 'X', category: 'c1' }, id, i18n.locales);
  const codes = (d) => rules.tenants(d, ctx).map((e) => `${e.path}:${e.code}`);
  assert.ok(codes(base).includes('verification.verified:notVerified'));
  const legacy = { ...base, verification: { verified: true, verifiedOn: '2026-12-01', basis: 'legacy-site', sourceNote: 'old site' } };
  assert.ok(codes(legacy).includes('verification.basis:basisNotPublishable'));
  const ok = { ...base, verification: { verified: true, verifiedOn: '2026-12-01', basis: 'owner', sourceNote: 'owner list' } };
  assert.deepEqual(codes(ok), []);
  assert.ok(codes({ ...ok, verification: { ...ok.verification, verifiedOn: '2027-01-01' } }).includes('verification.verifiedOn:dateInFuture'));
  assert.ok(codes({ ...ok, hoursMode: 'inherit', hoursBasis: 'owner' }).includes('hoursMode:inheritNotAllowed'));
  assert.ok(codes({ ...ok, floors: ['f1'] }).includes('floorsBasis:required'));
  assert.ok(codes({ ...ok, phone: '+995599000000' }).includes('contactBasis:required'));
  assert.ok(codes({ ...ok, lifecycle: 'closed' }).includes('lifecycle:closedCannotPublish'));
  assert.equal(passesPublicGate('tenants', legacy, ctx.settings), false);
  assert.equal(passesPublicGate('tenants', ok, ctx.settings), true);
});

test('rules: notices, phones, posts, attention', () => {
  const ctx = { mode: 'publish', settings: { siteNoticeMaxDays: 30 }, today: '2026-12-19', ...i18n };
  const codes = (d) => rules.notices(d, ctx).map((e) => e.code);
  assert.deepEqual(codes({ placements: ['station'], kind: 'service', text: { ka: 'x' } }), []);
  assert.deepEqual(codes({ placements: ['site'], kind: 'service', text: { ka: 'x' } }).sort(), ['siteNeedsCritical', 'siteNeedsEnd']);
  assert.ok(codes({ placements: ['site'], kind: 'critical', text: { ka: 'x' }, endAt: '2027-03-01' }).includes('siteTooLong'));
  assert.ok(codes({ placements: ['site'], kind: 'critical', text: { ka: 'ა'.repeat(91) }, endAt: '2026-12-25' }).includes('tooLong'));
  assert.equal(normalizePhone('032 2 35 03 10'), '+995322350310');
  assert.equal(normalizePhone('599 86 24 49'), '+995599862449');
  assert.equal(normalizePhone('1331', 'short'), '1331');
  assert.equal(normalizePhone('*6060', 'short'), '*6060');
  assert.equal(normalizePhone('12'), null);
  assert.equal(noticeIsLive({ active: true, startAt: '2026-10-27', endAt: null }, '2026-12-19'), true);
  assert.equal(noticeIsLive({ active: true, endAt: '2026-12-18' }, '2026-12-19'), false);
  assert.equal(postIsCurrent({ type: 'news', date: '2026-08-01' }, '2026-12-19', { newsFreshnessDays: 90 }), false);
  assert.equal(postIsCurrent({ type: 'event', date: '2026-12-01', endDate: '2026-12-31' }, '2026-12-19', {}), true);
  const att = attentionFor('tenants', { verification: { verified: true, verifiedOn: '2026-01-01', reviewOn: '2026-12-01' }, floors: [], hoursMode: 'unknown' }, { settings: { verificationStaleMonths: 6 }, today: '2026-12-19' }).map((a) => a.code);
  assert.deepEqual(att.sort(), ['floorUnknown', 'hoursUnknown', 'noLogo', 'reviewDue', 'staleVerification']);
});

test('translations: missing, ok, and outdated after the Georgian text changes', () => {
  const def = collections.notices;
  let data = normalize(def.fields, { text: { ka: 'ძველი', en: '' } }, id, i18n.locales);
  let tr = updateTr(def.fields, null, data, {}, i18n);
  assert.equal(translationStatus(def.fields, data, tr, i18n).en.state, 'missing');
  let next = { ...data, text: { ka: 'ძველი', en: 'Old' } };
  tr = updateTr(def.fields, data, next, tr, i18n);
  assert.equal(translationStatus(def.fields, next, tr, i18n).en.state, 'ok');
  data = next;
  next = { ...data, text: { ka: 'ახალი', en: 'Old' } };
  tr = updateTr(def.fields, data, next, tr, i18n);
  assert.equal(translationStatus(def.fields, next, tr, i18n).en.state, 'outdated');
  const confirmed = updateTr(def.fields, next, next, tr, i18n, { locale: 'en' });
  assert.equal(translationStatus(def.fields, next, confirmed, i18n).en.state, 'ok', 'a translator may confirm the text still fits');
  assert.equal(translationStatus(def.fields, normalize(def.fields, { text: { ka: 'x' }, shortText: { ka: 'y' } }, id, i18n.locales), {}, i18n).en.total, 1, 'optional texts do not count as missing');
  assert.deepEqual(availableLocales(def, { text: { ka: 'x', en: '' } }, i18n), ['ka'], 'no title in English means no English record');
});

test('access: roles and field-level limits', () => {
  const def = collections.tenants;
  const blank = normalize(def.fields, {}, id, i18n.locales);
  const edit = (patch) => diffLeaves(def.fields, blank, { ...blank, ...patch });
  const translator = { role: 'translator', locales: ['en'], active: true };
  const editor = { role: 'editor', active: true };
  assert.deepEqual(access.deniedChanges(translator, def, edit({ description: { ka: '', en: 'Hello' } }), i18n), []);
  assert.equal(access.deniedChanges(translator, def, edit({ description: { ka: 'გამარჯობა', en: '' } }), i18n)[0].code, 'translatorOnlyTranslations');
  assert.equal(access.deniedChanges(translator, def, edit({ name: 'X' }), i18n)[0].code, 'translatorOnlyTranslations');
  assert.equal(access.deniedChanges(editor, def, edit({ seo: { ...blank.seo, noindex: true } }), i18n)[0].code, 'fieldForbidden');
  assert.deepEqual(access.deniedChanges({ role: 'admin', active: true }, def, edit({ seo: { ...blank.seo, noindex: true } }), i18n), []);
  assert.equal(access.canPublish(editor, def, { editorCanPublish: false }), false);
  assert.equal(access.canPublish(editor, def, {}), true);
  assert.equal(access.canPublish(translator, def, {}), false);
  assert.equal(access.canUpdate({ role: 'viewer', active: true }, def), false);
  assert.equal(access.canCreate(editor, collections.floors), false, 'floors are for admins');
  assert.equal(access.canManageUser({ role: 'admin', active: true }, 'owner'), false);
  assert.equal(access.canRead({ role: 'owner', active: false }), false);
});

test('seo: opening hours, meta, sitemap', () => {
  const spec = openingHoursSpec({ weekly: [{ day: 'mon', closed: false, intervals: [{ open: '10:00', close: '24:00' }] }, { day: 'sun', closed: true, intervals: [] }, { day: 'tue', closed: false, intervals: [] }] }, '2026-12-19');
  assert.equal(spec.length, 2, 'an unknown day is left out');
  assert.equal(spec[0].closes, '23:59');
  assert.deepEqual([spec[1].opens, spec[1].closes], ['00:00', '00:00']);
  const meta = buildMeta({ siteUrl: 'https://x.ge', locale: 'en', locales: ['ka', 'en'], defaultLocale: 'ka', routeFn: (l) => `/${l}/shops/z`, title: 'Zoommer', description: 'd', siteName: 'Tbilisi Central' });
  assert.equal(meta.title, 'Zoommer | Tbilisi Central');
  assert.deepEqual(meta.alternates, { ka: 'https://x.ge/ka/shops/z', en: 'https://x.ge/en/shops/z', 'x-default': 'https://x.ge/ka/shops/z' });
  assert.deepEqual(buildMeta({ siteUrl: 'https://x.ge', locale: 'ka', locales: ['ka'], defaultLocale: 'ka', routeFn: (l) => `/${l}`, title: '', description: '', siteName: 'S', noindex: true }).alternates, {});
  assert.ok(clip('word '.repeat(60), 160).length <= 160);
  const xml = sitemapXml([{ loc: 'https://x.ge/ka?a=1&b=2', lastmod: '2026-12-19T10:00:00Z', alternates: { ka: 'https://x.ge/ka' } }]);
  assert.ok(xml.includes('&amp;b=2') && xml.includes('<lastmod>2026-12-19</lastmod>') && xml.includes('hreflang="ka"'));
  const ld = tenantJsonLd({ siteUrl: 'https://x.ge', url: 'https://x.ge/ka/shops/z', tenant: { name: 'Zoommer', displayName: 'Zoommer', category: { scope: 'shop' }, hours: null }, today: '2026-12-19' });
  assert.equal(ld['@type'], 'Store');
  assert.equal(ld.openingHoursSpecification, undefined, 'no hours in structured data unless verified');
});
