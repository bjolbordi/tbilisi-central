// The parts of the React admin that are plain functions: the editor's form state, addresses,
// wording, formatting, and the rules for who may change what. They run here without a browser.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalize, blankData, newItem, getAt, setAt, rowPaths, rowFor, tabOfField, placeErrors, initialForm, formReducer, rowMessages,
} from '../admin/src/features/editor/formState.js';
import { mayEdit, mayRestructure } from '../admin/src/features/editor/permissions.js';
import { titleOf, slugSourceOf, changedFieldName, problemText, toLocalInput } from '../admin/src/features/editor/editorModel.js';
import { parseHash, hashFor } from '../admin/src/lib/router.js';
import { t, L, setLang, getLang, errorText, apiErrorText, firstErrorText } from '../admin/src/lib/i18n.js';
import { MESSAGES } from '../admin/src/lib/messages.js';
import { fmtDate, fmtBytes, initial, actionText } from '../admin/src/lib/format.js';
import { hasLocalized, fieldByPath, labelForPath } from '../admin/src/lib/schema.js';
import { qs, ApiError } from '../admin/src/lib/api.js';
import { enterOverlay, leaveOverlay, isTopOverlay, anyDialogOpen } from '../admin/src/lib/overlays.js';
import { cx } from '../admin/src/lib/cx.js';

const label = (ka, en) => ({ ka, en });

// A small definition with every kind of container the form knows.
const def = {
  titleField: 'name',
  slugFrom: 'name',
  singular: label('ობიექტი', 'Tenant'),
  label: label('ობიექტები', 'Tenants'),
  tabs: [{ key: 'main', label: label('ძირითადი', 'Main') }, { key: 'hours', label: label('საათები', 'Hours') }],
  fields: [
    { name: 'name', type: 'text', tab: 'main', label: label('სახელი', 'Name') },
    { name: 'description', type: 'textarea', localized: true, tab: 'main', label: label('აღწერა', 'Description') },
    { name: 'featured', type: 'boolean', default: false, tab: 'main', label: label('გამორჩეული', 'Featured') },
    { name: 'verification', type: 'group', tab: 'main', label: label('დადასტურება', 'Verification'), fields: [
      { name: 'verified', type: 'boolean', label: label('დადასტურებულია', 'Verified') },
      { name: 'basis', type: 'select', label: label('საფუძველი', 'Basis'), options: [] },
    ] },
    { name: 'exceptions', type: 'array', tab: 'hours', label: label('გამონაკლისები', 'Exceptions'), fields: [
      { name: 'reason', type: 'text', localized: true, label: label('მიზეზი', 'Reason') },
      { name: 'closed', type: 'boolean', label: label('დაკეტილია', 'Closed') },
      { name: 'intervals', type: 'intervals', label: label('საათები', 'Hours') },
    ] },
    { name: 'blocks', type: 'blocks', label: label('ბლოკები', 'Blocks'), blocks: {
      text: { label: label('ტექსტი', 'Text'), fields: [{ name: 'body', type: 'textarea', localized: true, label: label('ტექსტი', 'Body') }] },
      cards: { label: label('ბარათები', 'Cards'), fields: [{ name: 'cards', type: 'array', label: label('ბარათები', 'Cards'), fields: [{ name: 'title', type: 'text', label: label('სათაური', 'Title') }] }] },
    } },
  ],
};

test('normalize gives every container field its container, and nothing else', () => {
  const data = normalize(def.fields, { name: 'Zoommer', exceptions: [{ id: 'a1' }], blocks: [{ id: 'b1', blockType: 'cards' }, { id: 'b2', blockType: 'gone' }] });
  assert.deepEqual(data, {
    name: 'Zoommer',
    description: {},
    verification: {},
    exceptions: [{ id: 'a1', reason: {}, intervals: [] }],
    blocks: [{ id: 'b1', blockType: 'cards', cards: [] }, { id: 'b2', blockType: 'gone' }],
  });
});

test('a new record starts from the defaults, a new list item from its own', () => {
  assert.deepEqual(blankData(def), { featured: false });
  assert.deepEqual(newItem(def.fields[4], 'x9'), { id: 'x9', closed: false, reason: {}, intervals: [] });
  assert.deepEqual(newItem(def.fields[5], 'b7', 'text'), { id: 'b7', blockType: 'text', body: {} });
});

test('setAt replaces one value and shares the rest', () => {
  const before = normalize(def.fields, { name: 'A', exceptions: [{ id: 'a1' }, { id: 'a2' }] });
  const after = setAt(before, 'exceptions.#a2.reason.en', 'Holiday');
  assert.equal(getAt(after, 'exceptions.#a2.reason.en'), 'Holiday');
  assert.equal(getAt(before, 'exceptions.#a2.reason.en'), undefined, 'the record before must not change');
  assert.equal(after.exceptions[0], before.exceptions[0], 'an untouched item keeps its identity');
  assert.equal(after.verification, before.verification, 'an untouched group keeps its identity');
  assert.notEqual(after.exceptions, before.exceptions);
  // A path into an item that is gone changes nothing.
  assert.deepEqual(setAt(before, 'exceptions.#zz.closed', true), before);
  assert.equal(getAt(before, 'exceptions.#zz.closed'), undefined);
});

test('an error lands on its row, or on the nearest row above it, with that row\'s tab', () => {
  const data = normalize(def.fields, { exceptions: [{ id: 'a1' }], blocks: [{ id: 'b1', blockType: 'cards', cards: [{ id: 'c1' }] }] });
  const paths = rowPaths(def.fields, data);
  assert.ok(paths.has('verification.basis') && !paths.has('verification'), 'a group has no row of its own');
  assert.ok(paths.has('exceptions') && paths.has('exceptions.#a1.reason') && paths.has('blocks.#b1.cards.#c1.title'));
  assert.equal(rowFor(paths, 'description.en'), 'description');
  assert.equal(rowFor(paths, 'exceptions.#a1.intervals.0.open'), 'exceptions.#a1.intervals');
  assert.equal(rowFor(paths, 'exceptions.#gone.reason'), 'exceptions');
  assert.equal(rowFor(paths, 'nothing.here'), null);

  const placed = placeErrors(def, data, [{ path: 'exceptions.#a1.reason.en', code: 'required' }, { path: 'verification.basis', code: 'required' }, { path: 'unknown', code: 'x' }]);
  assert.deepEqual(placed.map((e) => [e.row, e.tab]), [['exceptions.#a1.reason', 'hours'], ['verification.basis', 'main'], [null, null]]);
  // A field that names no tab goes to the first one; a form without tabs has the one panel "main".
  assert.equal(tabOfField(def, def.fields[5]), 'main');
  assert.equal(tabOfField({ fields: [] }, { name: 'x' }), 'main');
});

test('the form reducer: load, edit, refusal, reminders, reveal', () => {
  const reduce = (state, action) => formReducer(def, state, action);
  let s = initialForm({ view: { locale: 'ka', compare: null }, tab: 'main' });
  const doc = { id: 'tn_1', data: { name: 'Zoommer', exceptions: [{ id: 'a1' }] }, refs: { ct_1: { title: 'Electronics' } } };
  s = reduce(s, { type: 'load', doc });
  assert.equal(s.dirty, false);
  assert.equal(s.loads, 1);
  assert.deepEqual(s.data.description, {});
  assert.equal(doc.data.description, undefined, 'the record from the server is not changed in place');

  s = reduce(s, { type: 'set', row: 'description', path: 'description.en', value: 'Shop' });
  assert.equal(s.dirty, true);
  assert.equal(s.data.description.en, 'Shop');

  s = reduce(s, { type: 'errors', errors: [{ path: 'description.ka', code: 'required', locale: 'ka' }, { path: 'exceptions.#a1.reason.en', code: 'required', locale: 'en' }] });
  const sentence = (e) => `${e.locale}:${e.code}`;
  assert.deepEqual([...rowMessages(s.errors, s.dismissed, sentence)], [['description', 'ka:required'], ['exceptions.#a1.reason', 'en:required']]);

  // Typing in a row puts its message away; the tab still counts the problem.
  s = reduce(s, { type: 'set', row: 'description', path: 'description.ka', value: 'მაღაზია' });
  assert.deepEqual([...rowMessages(s.errors, s.dismissed, sentence).keys()], ['exceptions.#a1.reason']);
  assert.equal(s.errors.filter((e) => e.tab === 'main').length, 1);
  // A change of structure (row: null) puts nothing away.
  const dismissedBefore = s.dismissed;
  s = reduce(s, { type: 'set', row: null, path: 'exceptions', value: s.data.exceptions });
  assert.equal(s.dismissed, dismissedBefore);
  // A change of view, or an explicit reminder, brings every message back.
  s = reduce(s, { type: 'view', view: { locale: 'en', compare: 'en' } });
  assert.equal(rowMessages(s.errors, s.dismissed, sentence).size, 2);
  assert.deepEqual(s.view, { locale: 'en', compare: 'en' });

  // Revealing a field opens its tab; asking twice for the same row counts twice.
  s = reduce(s, { type: 'reveal', path: 'exceptions.#a1.reason.en' });
  assert.equal(s.tab, 'hours');
  assert.deepEqual(s.reveal, { row: 'exceptions.#a1.reason', seq: 1 });
  s = reduce(s, { type: 'reveal', path: 'exceptions.#a1.reason.en' });
  assert.equal(s.reveal.seq, 2);
  assert.equal(reduce(s, { type: 'reveal', path: 'no.such.field' }), s);

  s = reduce(s, { type: 'refs', refs: { md_1: { title: 'Photo' } } });
  assert.deepEqual(Object.keys(s.refs), ['ct_1', 'md_1']);

  // The next answer from the server starts clean, on the same tab and in the same view.
  s = reduce(s, { type: 'load', doc });
  assert.equal(s.dirty, false);
  assert.equal(s.errors.length, 0);
  assert.equal(s.reveal, null);
  assert.equal(s.tab, 'hours');
  assert.deepEqual(s.view, { locale: 'en', compare: 'en' });
  assert.equal(s.loads, 2);
});

test('several problems on one row are joined, the same text once', () => {
  const errors = [{ row: 'a', raw: { code: 'x' } }, { row: 'a', raw: { code: 'x' } }, { row: 'a', raw: { code: 'y' } }, { row: null, raw: { code: 'z' } }];
  assert.deepEqual([...rowMessages(errors, new Set(), (e) => e.code)], [['a', 'x · y']]);
});

test('who may change a field', () => {
  const owner = { canEdit: true, fullWrite: true, user: { role: 'owner' }, defaultLocale: 'ka' };
  const translator = { canEdit: true, fullWrite: false, user: { role: 'translator', locales: ['en'] }, defaultLocale: 'ka' };
  const viewer = { canEdit: false, fullWrite: false, user: { role: 'viewer' }, defaultLocale: 'ka' };
  const text = { name: 'name', type: 'text' };
  const localized = { name: 'description', type: 'textarea', localized: true };

  assert.equal(mayEdit(owner, text, null, null), true);
  assert.equal(mayEdit(owner, { ...text, readOnly: true }, null, null), false);
  assert.equal(mayEdit(owner, text, null, ['admin']), false, 'a role limit applies to the owner too');
  assert.equal(mayEdit(viewer, text, null, null), false);

  assert.equal(mayEdit(translator, text, null, null), false, 'a translator does not change plain fields');
  assert.equal(mayEdit(translator, localized, 'ka', null), false, 'nor the Georgian text');
  assert.equal(mayEdit(translator, localized, 'en', null), true);
  assert.equal(mayEdit(translator, localized, 'ru', null), false, 'nor a language that is not theirs');

  assert.equal(mayRestructure(owner, null), true);
  assert.equal(mayRestructure(owner, ['admin']), false);
  assert.equal(mayRestructure(translator, null), false);
});

test('addresses: reading and writing the part after the #', () => {
  assert.deepEqual(parseHash('#/c/tenants/tn_1?lang=en&tab=hours'), { parts: ['c', 'tenants', 'tn_1'], query: { lang: 'en', tab: 'hours' } });
  assert.deepEqual(parseHash(''), { parts: [], query: {} });
  assert.deepEqual(parseHash('#/'), { parts: [], query: {} });
  assert.equal(hashFor('c/tenants', { q: 'ბიბლუსი', page: '', sort: null, 'f.status': 'draft' }), `#/c/tenants?q=${encodeURIComponent('ბიბლუსი')}&f.status=draft`);
  assert.equal(hashFor('audit'), '#/audit');
  assert.deepEqual(parseHash(hashFor('c/tenants', { q: 'ბიბლუსი' })).query, { q: 'ბიბლუსი' });
  assert.equal(qs({ q: '', limit: 25, trashed: null }), '?limit=25');
  assert.equal(qs({}), '');
});

test('wording: both languages, schema labels, error sentences', () => {
  try {
    assert.equal(setLang('en'), 'en');
    assert.equal(t('save'), MESSAGES.save[1]);
    assert.equal(L({ ka: 'სახელი', en: 'Name' }), 'Name');
    assert.equal(setLang('de'), 'ka', 'an unknown language falls back to Georgian');
    assert.equal(getLang(), 'ka');
    assert.equal(t('save'), MESSAGES.save[0]);
    assert.equal(t('no.such.key'), 'no.such.key');
    assert.equal(t('total', { n: 7 }), MESSAGES.total[0].replace('{n}', '7'));
    assert.equal(L({ en: 'Only English' }), 'Only English');
    assert.equal(L(null), '');
    assert.equal(L('plain'), 'plain');

    assert.equal(errorText({ code: 'required' }), MESSAGES['e.required'][0]);
    assert.equal(errorText({ code: 'somethingNew' }), 'somethingNew');
    assert.equal(apiErrorText(new ApiError(403, { error: 'forbidden' })), MESSAGES['err.forbidden'][0]);
    assert.equal(apiErrorText(new ApiError(0, null)), MESSAGES['err.network'][0]);
    assert.ok(apiErrorText({ code: 'brandNew' }).endsWith('(brandNew)'));
    assert.equal(firstErrorText(new ApiError(422, { error: 'invalid', errors: [{ path: 'name', code: 'required' }] })), MESSAGES['e.required'][0]);
    assert.equal(firstErrorText(new ApiError(403, { error: 'forbidden' })), MESSAGES['err.forbidden'][0]);
  } finally {
    setLang('ka');
  }
});

test('every wording has both languages and no long dash', () => {
  for (const [key, pair] of Object.entries(MESSAGES)) {
    assert.ok(Array.isArray(pair) && pair.length === 2 && pair.every((s) => typeof s === 'string' && s.length), `${key} needs a Georgian and an English text`);
    assert.ok(!pair.some((s) => s.includes('\u2014')), `${key} has a long dash`);
  }
});

test('formatting for people', () => {
  setLang('ka');
  assert.equal(fmtDate('2026-12-22'), '22 დეკემბერი, 2026');
  assert.equal(fmtDate('2026-12-22T09:05:00Z', true), '22 დეკ. 2026, 13:05', 'a moment is shown in Tbilisi time');
  assert.equal(fmtDate(''), '');
  assert.equal(fmtDate('not a date'), 'not a date');
  try {
    setLang('en');
    assert.equal(fmtDate('2026-12-22'), '22 December 2026');
  } finally {
    setLang('ka');
  }
  assert.equal(fmtBytes(512), '512 B');
  assert.equal(fmtBytes(2048), '2 KB');
  assert.equal(fmtBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(fmtBytes(null), '');
  assert.equal(initial('  nino'), 'N');
  assert.equal(initial(''), '?');
  assert.equal(actionText({ userName: 'Nino', action: 'noSuchAction', title: 'Zoommer' }), 'Nino noSuchAction "Zoommer"');
});

test('questions about a definition', () => {
  assert.equal(hasLocalized(def.fields), true);
  assert.equal(hasLocalized([{ name: 'a', type: 'text' }, { name: 'g', type: 'group', fields: [{ name: 'b', type: 'number' }] }]), false);
  assert.equal(hasLocalized([{ name: 'b', type: 'blocks', blocks: { t: { fields: [{ name: 'x', localized: true }] } } }]), true);
  assert.equal(fieldByPath(def, 'verification.basis').type, 'select');
  assert.equal(fieldByPath(def, 'verification.nope'), null);
  setLang('ka');
  assert.equal(labelForPath(def, 'verification.basis'), 'დადასტურება / საფუძველი');
  assert.equal(labelForPath(def, 'exceptions.#a1.reason.en'), 'გამონაკლისები / მიზეზი');
  assert.equal(labelForPath(def, 'blocks.#b1.cards.#c1.title'), 'ბლოკები / ბარათები / სათაური');
  assert.equal(labelForPath(def, 'unknown.path'), 'unknown.path');
});

test('the editor\'s small questions', () => {
  setLang('ka');
  const base = { def, isGlobal: false, isNew: false, defaultLocale: 'ka' };
  assert.equal(titleOf({ ...base, data: { name: 'Zoommer' } }), 'Zoommer');
  assert.equal(titleOf({ ...base, def: { ...def, titleField: 'description' }, data: { description: { en: 'Only English' } } }), 'Only English');
  assert.equal(titleOf({ ...base, data: {} }), t('untitled'));
  assert.equal(titleOf({ ...base, isNew: true, data: {} }), t('newItem', { name: 'ობიექტი' }));
  assert.equal(titleOf({ ...base, isGlobal: true, data: {} }), 'ობიექტები');
  assert.equal(slugSourceOf(def, { name: 'Zoommer' }, 'ka'), 'Zoommer');
  assert.equal(slugSourceOf({ ...def, slugFrom: 'description' }, { description: { ka: 'ქართული', en: 'English' } }, 'ka'), 'English');
  assert.equal(slugSourceOf({ ...def, slugFrom: null }, { name: 'x' }, 'ka'), '');
  assert.equal(changedFieldName('description.en', ['ka', 'en'], (p) => labelForPath(def, p)), 'აღწერა (EN)');
  assert.equal(changedFieldName('name', ['ka', 'en'], (p) => labelForPath(def, p)), 'სახელი');
  assert.equal(problemText({ locale: 'en', code: 'required' }, (e) => e.code), 'EN: required');
  assert.equal(problemText({ code: 'required' }, (e) => e.code), 'required');
  assert.match(toLocalInput('2026-12-22T09:05:00Z'), /^2026-12-2\dT\d\d:05$/);
});

test('layers above the page: only the top one closes, menus and drawers are not dialogs', () => {
  const drawer = enterOverlay('drawer');
  const menu = enterOverlay('menu');
  assert.equal(anyDialogOpen(), false);
  const dialog = enterOverlay('dialog');
  assert.equal(anyDialogOpen(), true);
  assert.equal(isTopOverlay(dialog), true);
  assert.equal(isTopOverlay(drawer), false);
  leaveOverlay(dialog);
  leaveOverlay(menu);
  assert.equal(isTopOverlay(drawer), true);
  leaveOverlay(drawer);
  leaveOverlay(drawer);
  assert.equal(anyDialogOpen(), false);
});

test('class names are joined without the empty ones', () => {
  assert.equal(cx('btn', false, null, undefined, '', 'btn-sm'), 'btn btn-sm');
});
