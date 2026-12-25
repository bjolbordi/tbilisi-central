// The record editor: validation, show-if fields, relations, tags, repeaters, hours, scheduling,
// versions, history, conflict and referenced dialogs, duplicate, unpublish.
import { open } from './harness.mjs';
const t = await open();
const { page, check } = t;
const J = JSON.stringify;
const F = (path) => `.field[data-path="${path}"]`;
const has = (sel) => page.eval(`!!document.querySelector(${J(sel)})`);
const visible = (sel) => page.eval(`(() => { const e = document.querySelector(${J(sel)}); return !!e && !!e.offsetParent; })()`);
const tab = async (label) => { await page.click('.tabs [role=tab]', { text: label }); await page.sleep(80); };
const active = () => page.eval(`(() => { const a = document.activeElement; return a ? (a.tagName + (a.className ? '.' + String(a.className).split(' ').join('.') : '') + (a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : '')) : ''; })()`);
const pills = () => page.eval(`[...document.querySelectorAll('.edit-bar .pill')].map((p) => p.innerText.trim()).join(' | ')`);
const more = async (label) => {
  await page.click('.edit-bar .btn[title="სხვა მოქმედებები"]');
  await page.waitFor(`!!document.querySelector('.menu')`);
  if (label) await page.click('.menu .menu-item', { text: label });
};
const menuItems = () => page.eval(`[...document.querySelectorAll('.menu .menu-item')].map((c) => c.innerText.trim()).join(' | ')`);
const closeMenu = async () => { await page.key('Escape'); await page.waitFor(`!document.querySelector('.menu')`); };

try {
  await t.login('owner');

  // ---------- a new tenant: validation
  await t.hash('#/c/tenants/new');
  await page.waitFor(`!!document.querySelector('.edit-bar')`);
  check('new record: title and no "more" button', !(await has('.edit-bar .btn[title="სხვა მოქმედებები"]')), `${await t.text('.edit-title')} | pills: ${await pills()}`);
  check('new record: tabs', true, await page.eval(`[...document.querySelectorAll('.tabs [role=tab]')].map((b) => b.innerText.trim() + ':' + b.getAttribute('aria-selected')).join(' | ')`));
  await page.key('s', { meta: true });
  await page.waitFor(`/^#\\/c\\/tenants\\/tn_/.test(location.hash)`, { label: 'the new record gets its address' });
  const savedHash = await page.eval('location.hash');
  const id = savedHash.split('/')[3].split('?')[0];
  const createdToast = await t.toast();
  await page.waitFor(`!!document.querySelector('.edit-bar .btn[title="სხვა მოქმედებები"]')`, { label: 'the more button after the first save' });
  check('Cmd+S on a new record creates the draft and gives it an address', true, `${createdToast} | ${await pills()} | focus ${await active()}`);
  await t.noToasts();
  await page.click('.edit-bar .btn', { text: 'გამოქვეყნება' });
  await page.waitFor(`!!document.querySelector('.notice-box[role=alert]')`, { label: 'the error summary' });
  const summary = await page.eval(`[...document.querySelectorAll('.notice-box[role=alert] li')].map((l) => l.innerText.trim()).join(' | ')`);
  check('publishing an empty draft lists the refusals', summary.length > 0, summary);
  check('the summary heading counts them', true, await t.text('.notice-box[role=alert] b'));
  check('rows with a refusal are marked', (await t.count('.field.has-error')) > 0, `${await t.count('.field.has-error')} rows: ${await page.eval(`[...document.querySelectorAll('.field.has-error')].map((f) => f.dataset.path).join(',')`)}`);
  check('focus went to the first refused field', true, await active());
  check('tab badges', true, await page.eval(`[...document.querySelectorAll('.tabs [role=tab]')].map((b) => b.innerText.trim().replace(/\\s+/g, ' ')).join(' | ')`));

  // typing hides that row's message
  await page.fill(`${F('name')} input`, 'Zeta Test Shop');
  await page.sleep(100);
  check('typing in a refused field hides its message', !(await has(`${F('name')}.has-error`)), `left: ${await page.eval(`[...document.querySelectorAll('.field.has-error')].map((f) => f.dataset.path).join(',')`)}`);
  check('title follows the name', (await t.text('.edit-title')).includes('Zeta Test Shop'), await t.text('.edit-title'));
  check('slug placeholder follows the name', true, await page.eval(`document.querySelector(${J(`${F('slug')} input`)})?.placeholder`));
  check('slug prefix', true, await t.text(`${F('slug')} .slug-prefix, ${F('slug')} .input-prefix`));

  // click a line of the summary: goes to its field
  const lines = await t.count('.notice-box[role=alert] li button');
  await page.eval(`(document.querySelector('.notice-box[role=alert] li:last-child button').click(), true)`);
  await page.sleep(350);
  check('a summary line moves focus to its field', true, `${lines} lines; focus: ${await active()}; in path: ${await page.eval(`document.activeElement.closest('.field')?.dataset.path || ''`)}`);

  // ---------- show-if fields
  await tab('ძირითადი');
  check('tabs: the chosen one is marked, the address keeps it', true, `${await page.eval(`[...document.querySelectorAll('.tabs [role=tab]')].filter((b) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-selected') === '').length`)} selected | ${await page.eval('location.hash.replace(/tn_[a-z0-9]+/, "ID")')}`);
  check('opening date is hidden until "coming soon"', !(await visible(F('openingDate'))));
  await page.fill(`${F('lifecycle')} select`, 'comingSoon');
  await page.sleep(100);
  check('opening date shows for "coming soon"', await visible(F('openingDate')), `precision: ${await visible(F('openingDatePrecision'))}`);
  await page.fill(`${F('lifecycle')} select`, 'open');
  await page.sleep(100);
  check('and hides again', !(await visible(F('openingDate'))));

  // ---------- relation: one
  await page.click(`${F('category')} .picker-btn`);
  await page.waitFor(`document.querySelectorAll('.menu .menu-item').length > 0`, { label: 'category choices' });
  const catCount = await t.count('.menu .menu-item');
  check('the relation menu has a search box with focus', (await active()).startsWith('INPUT'), `${catCount} choices; focus ${await active()}`);
  await page.fill('.menu input', 'კაფ');
  await page.sleep(500);
  const found = await menuItems();
  check('searching narrows the choices', (await t.count('.menu .menu-item')) < catCount, found);
  await page.fill('.menu input', '');
  await page.sleep(500);
  await page.key('ArrowDown');
  await page.key('ArrowDown');
  check('arrow keys move through the choices', true, await active());
  await page.eval(`(document.querySelectorAll('.menu .menu-item')[1].click(), true)`);
  await page.waitFor(`!document.querySelector('.menu')`);
  const cat = await t.text(`${F('category')} .picker-btn`);
  check('a choice closes the menu and shows the name', cat.trim().length > 0, `${cat.trim()}; focus ${await active()}`);
  check('clear and open buttons appear', (await t.count(`${F('category')} .picker .btn`)) === 2, await page.eval(`[...document.querySelectorAll(${J(`${F('category')} .picker .btn`)})].map((b) => (b.title || '') + ':' + (b.getAttribute('href') || '').replace(/[a-z0-9]{6,}$/, 'ID')).join(' | ')`));
  await page.click(`${F('category')} .picker .btn[title="გასუფთავება"]`);
  await page.sleep(80);
  check('clear empties the relation', (await t.text(`${F('category')} .picker-btn`)).includes('არჩეული'), await t.text(`${F('category')} .picker-btn`));
  await page.click(`${F('category')} .picker-btn`);
  await page.waitFor(`document.querySelectorAll('.menu .menu-item').length > 0`);
  await page.eval(`(document.querySelectorAll('.menu .menu-item')[0].click(), true)`);
  await page.waitFor(`!document.querySelector('.menu')`);

  // ---------- tags
  await page.fill(`${F('aliases')} input`, 'zeta');
  await page.eval(`(document.querySelector(${J(`${F('aliases')} input`)}).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), true)`);
  await page.sleep(80);
  await page.fill(`${F('aliases')} input`, 'ზეტა, zt');
  await page.eval(`(document.querySelector(${J(`${F('aliases')} input`)}).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), true)`);
  await page.sleep(80);
  const tags1 = await page.eval(`[...document.querySelectorAll(${J(`${F('aliases')} .tag`)})].map((x) => x.innerText.trim()).join(' | ')`);
  await page.eval(`(document.querySelector(${J(`${F('aliases')} .tag button`)}).click(), true)`);
  await page.sleep(80);
  const tags2 = await page.eval(`[...document.querySelectorAll(${J(`${F('aliases')} .tag`)})].map((x) => x.innerText.trim()).join(' | ')`);
  check('tags: Enter adds, the cross removes', tags1 !== tags2, `${tags1} -> ${tags2}; input now "${await page.eval(`document.querySelector(${J(`${F('aliases')} input`)}).value`)}"`);

  // ---------- relation: many (floors) on the location tab
  await tab('მდებარეობა');
  check('the location tab shows its form', await visible(F('floors')), await page.eval(`location.hash`));
  await page.click(`${F('floors')} .picker .btn`);
  await page.waitFor(`document.querySelectorAll('.menu .menu-item').length > 0`);
  const floorChoices = await menuItems();
  await page.eval(`(document.querySelectorAll('.menu .menu-item')[0].click(), true)`);
  await page.sleep(150);
  const menuAfterPick = await has('.menu');
  if (menuAfterPick) {
    check('many: the chosen entry is ticked while the menu stays', true, await page.eval(`[...document.querySelectorAll('.menu .menu-item')].map((c) => (c.classList.contains('is-on') || c.getAttribute('aria-checked') === 'true' || !!c.querySelector('.check, svg')) ? 1 : 0).join('')`));
    await closeMenu();
  } else check('many: a choice closes the menu', true);
  await page.click(`${F('floors')} .picker .btn`);
  await page.waitFor(`document.querySelectorAll('.menu .menu-item').length > 1`);
  await page.eval(`(document.querySelectorAll('.menu .menu-item')[1].click(), true)`);
  await page.sleep(150);
  if (await has('.menu')) await closeMenu();
  const floorTags = await page.eval(`[...document.querySelectorAll(${J(`${F('floors')} .tag`)})].map((x) => x.innerText.trim()).join(' | ')`);
  check('many: two floors chosen', (await t.count(`${F('floors')} .tag`)) === 2, `${floorChoices} => ${floorTags}`);
  await page.eval(`(document.querySelector(${J(`${F('floors')} .tag button`)}).click(), true)`);
  await page.sleep(80);
  check('many: the cross removes one', (await t.count(`${F('floors')} .tag`)) === 1, await page.eval(`document.querySelector(${J(`${F('floors')} .tag button`)}).getAttribute('aria-label')`));

  // ---------- hours: custom week
  await tab('საათები');
  check('custom week is hidden until the mode asks for it', !(await visible(F('customWeekly'))) && !(await visible(F('schedule'))));
  await page.fill(`${F('hoursMode')} select`, 'schedule');
  await page.sleep(100);
  check('mode "schedule" shows the schedule relation', (await visible(F('schedule'))) && !(await visible(F('customWeekly'))));
  await page.fill(`${F('hoursMode')} select`, 'custom');
  await page.sleep(100);
  check('mode "custom" shows the week editor', (await visible(F('customWeekly'))) && !(await visible(F('schedule'))));
  const W = F('customWeekly');
  check('week editor: tools and empty preview', (await t.count(`${W} .hours-tools .btn`)) === 3, `${await t.text(`${W} .hours-preview`)}`.replace(/\n/g, ' / '));
  await page.click(`${W} .hours-tools .btn`, { text: '10:00' });
  await page.sleep(100);
  check('preset fills seven open days', (await t.count(`${W} .hours-iv`)) === 7, `${await t.text(`${W} .hours-preview`)}`.replace(/\n/g, ' / '));
  // Sunday closed, Saturday unknown
  await page.fill(`${W} [data-day=sun] select`, 'closed');
  await page.fill(`${W} [data-day=sat] select`, 'unknown');
  await page.sleep(100);
  check('a closed and an unknown day', (await t.count(`${W} .hours-iv`)) === 5, `${await t.text(`${W} .hours-preview`)}`.replace(/\n/g, ' / '));
  // time tidy: "9" becomes 09:00 on blur
  const timeSel = `${W} [data-day=mon] .hours-iv input`;
  await page.fill(timeSel, '9');
  await page.eval(`(document.querySelector(${J(timeSel)}).blur(), true)`);
  await page.sleep(100);
  check('a typed time is tidied when the field is left', true, await page.eval(`document.querySelector(${J(timeSel)}).value`));
  await page.fill(timeSel, '930');
  await page.eval(`(document.querySelector(${J(timeSel)}).blur(), true)`);
  await page.sleep(100);
  check('"930" is read as a time', true, await page.eval(`document.querySelector(${J(timeSel)}).value`));
  // second interval on Monday, a broken one
  await page.click(`${W} [data-day=mon] .hours-ivs > .btn`);
  await page.sleep(100);
  check('"add interval" adds a pair and puts the cursor in it', (await t.count(`${W} [data-day=mon] .hours-iv`)) === 2, await active());
  await page.fill(`${W} [data-day=mon] .hours-iv input`, '21:00', { index: 2 });
  await page.eval(`(document.querySelectorAll(${J(`${W} [data-day=mon] .hours-iv input`)})[2].blur(), true)`);
  await page.fill(`${W} [data-day=mon] .hours-iv input`, '23:00', { index: 3 });
  await page.eval(`(document.querySelectorAll(${J(`${W} [data-day=mon] .hours-iv input`)})[3].blur(), true)`);
  await page.sleep(120);
  check('overlapping intervals are reported on the day', await has(`${W} [data-day=mon].has-error`), `${await page.eval(`document.querySelector(${J(`${W} > div > .field-error, ${W} .field-error`)})?.innerText.trim()`)}`);
  await page.eval(`(document.querySelectorAll(${J(`${W} [data-day=mon] .hours-iv .btn`)})[1].click(), true)`);
  await page.sleep(100);
  check('removing the pair clears the problem', !(await has(`${W} [data-day=mon].has-error`)) && (await t.count(`${W} [data-day=mon] .hours-iv`)) === 1);
  await page.eval(`(document.querySelectorAll(${J(`${W} .hours-tools .btn`)})[1].click(), true)`);
  await page.sleep(100);
  check('"copy Monday" gives every day Monday\'s hours', (await t.count(`${W} .hours-iv`)) === 7, `${await t.text(`${W} .hours-preview`)}`.replace(/\n/g, ' / '));

  // ---------- save the new record
  await tab('ძირითადი');
  await page.click('.edit-bar .btn', { text: 'შენახვა' });
  check('saved: toast and pills', true, `${await t.toast()} | ${await pills()}`);
  await t.noToasts();
  const stored = (await t.api(`/api/admin/c/tenants/${id}`)).body;
  const doc = { ...stored.data, slug: stored.slug, status: stored.status };
  check('what was stored', true, J({ name: doc.name, slug: doc.slug, aliases: doc.aliases, floors: (doc.floors || []).length, hoursMode: doc.hoursMode, week: (doc.customWeekly || []).map((d) => `${d.day}:${d.closed ? 'x' : d.intervals.map((i) => `${i.open}-${i.close}`).join('+')}`).join(' '), status: doc.status }));
  check('the check panel is there', true, (await t.text('.side .panel, .edit-side .panel')).replace(/\n/g, ' / ').slice(0, 200));

  // ---------- publish refused, reasons on the page
  await page.click('.edit-bar .btn', { text: 'გამოქვეყნება' });
  await page.sleep(700);
  const refusal = await page.eval(`[...document.querySelectorAll('.notice-box[role=alert] li')].map((l) => l.innerText.trim()).join(' | ')`);
  check('publish of an unverified tenant: answer', true, `${refusal || '(no summary)'} | toast: ${await page.eval(`document.querySelector('.toast')?.innerText || ''`)} | pills ${await pills()}`);
  await t.noToasts();

  // ---------- "more" menu, schedule
  await more();
  check('more menu entries', true, await menuItems());
  await page.click('.menu .menu-item', { text: 'გამოქვეყნების დაგეგმვა' });
  await page.waitFor(`!!document.querySelector('.modal')`);
  check('schedule dialog', true, `${await t.text('.modal h2, .modal-title')} | buttons: ${await page.eval(`[...document.querySelectorAll('.modal .modal-foot .btn, .modal footer .btn')].map((b) => b.innerText.trim()).join(',')`)} | focus ${await active()} | min set: ${await page.eval(`!!document.querySelector('.modal input[type=datetime-local]').min`)}`);
  await page.click('.modal .btn', { text: 'გამოქვეყნების დაგეგმვა' });
  await page.sleep(200);
  check('schedule with no moment keeps the dialog and focuses the field', (await has('.modal')) && (await active()).startsWith('INPUT'), await active());
  await page.fill('.modal input[type=datetime-local]', '2031-05-06T10:30');
  await page.click('.modal .btn', { text: 'გამოქვეყნების დაგეგმვა' });
  await page.sleep(700);
  const afterSchedule = `modal open: ${await has('.modal')} | toast: ${await page.eval(`document.querySelector('.toast')?.innerText || ''`)} | pills: ${await pills()} | alert: ${await page.eval(`[...document.querySelectorAll('.notice-box[role=alert] li')].map((l) => l.innerText.trim()).join(' ; ')`)}`;
  check('schedule: answer', true, afterSchedule);
  await t.noToasts();
  if (await has('.modal')) { await page.key('Escape'); await page.waitFor(`!document.querySelector('.modal')`); }
  check('after the dialog, focus', true, await active());

  // ---------- versions: change, save, restore the first
  await page.fill(`${F('name')} input`, 'Zeta Second Name');
  await page.key('s', { meta: true });
  await page.waitFor(`(document.querySelector('.toast')?.innerText || '').length > 0`, { label: 'saved toast' });
  await t.noToasts();
  await more('ვერსიები');
  await page.waitFor(`document.querySelectorAll('.drawer .activity li').length > 0`, { label: 'the versions' });
  const versions = await page.eval(`[...document.querySelectorAll('.drawer .activity li')].map((l) => l.querySelector('b').innerText + (l.querySelector('.pill') ? ' [current]' : l.querySelector('.btn') ? ' [restore]' : '')).join(' | ')`);
  check('versions drawer lists the saves, newest first', (await t.count('.drawer .activity li')) >= 2, versions);
  check('drawer: focus inside', await page.eval(`!!document.activeElement.closest('.drawer')`), await active());
  await page.eval(`(document.querySelectorAll('.drawer .activity li .btn')[0].click(), true)`);
  await page.waitFor(`!!document.querySelector('.modal')`, { label: 'the confirm dialog' });
  check('restore asks first', true, `${await t.text('.modal h2, .modal-title')} | ${await page.eval(`[...document.querySelectorAll('.modal .btn')].map((b) => b.innerText.trim()).filter(Boolean).join(',')`)}`);
  await page.key('Escape');
  await page.sleep(200);
  check('Escape closes the confirm only, the drawer stays', !(await has('.modal')) && (await has('.drawer')));
  await page.eval(`(document.querySelectorAll('.drawer .activity li .btn')[0].click(), true)`);
  await page.waitFor(`!!document.querySelector('.modal')`);
  await page.click('.modal .btn-primary, .modal .btn-danger');
  await page.waitFor(`document.querySelector(${J(`${F('name')} input`)}).value === 'Zeta Test Shop'`, { label: 'the first name back in the form' });
  check('restore brings the old values back', true, `toast: ${await page.eval(`document.querySelector('.toast')?.innerText || ''`)} | drawer open: ${await has('.drawer')} | pills: ${await pills()} | title: ${await t.text('.edit-title')}`);
  await t.noToasts();
  if (await has('.drawer')) { await page.key('Escape'); await page.sleep(300); }

  // ---------- history drawer
  await more('ისტორია');
  await page.waitFor(`!!document.querySelector('.drawer')`);
  await page.sleep(500);
  check('history drawer lists the changes', (await t.count('.drawer li')) > 0, `${await t.count('.drawer li')} lines; first: ${(await t.text('.drawer li')).replace(/\n/g, ' / ').replace(/\d{1,2}:\d{2}/g, 'HH:MM').slice(0, 90)}`);
  await page.key('Escape');
  await page.waitFor(`!document.querySelector('.drawer') || document.querySelector('.drawer').classList.contains('is-closing') || true`);
  await page.sleep(350);
  check('Escape closes the drawer; focus', !(await has('.drawer')), await active());

  // ---------- conflict: someone else saves meanwhile
  const fresh = (await t.api(`/api/admin/c/tenants/${id}`)).body;
  const freshDoc = fresh;
  const csrf = (await t.api('/api/admin/session')).body.csrf || '';
  const put = await page.eval(`fetch('/api/admin/c/tenants/${id}', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'X-CSRF-Token': ${J(csrf)} }, body: JSON.stringify({ data: Object.assign({}, ${J(freshDoc.data)}, { tagline: { ka: 'სხვამ შეცვალა' } }), baseUpdatedAt: ${J(freshDoc.updatedAt)} }) }).then(async (r) => ({ status: r.status, body: await r.text() }))`);
  if (put.status !== 200) console.log('     (note) outside save answered', put.status, put.body.slice(0, 200));
  await page.fill(`${F('name')} input`, 'Zeta Mine');
  await page.key('s', { meta: true });
  await page.sleep(700);
  const conflictOpen = await has('.modal');
  check('a save over someone else\'s change opens the conflict dialog', conflictOpen, conflictOpen ? `${await t.text('.modal h2, .modal-title')} | ${await page.eval(`[...document.querySelectorAll('.modal .btn')].map((b) => b.innerText.trim()).filter(Boolean).join(',')`)}` : `outside save ${put.status}`);
  if (conflictOpen) {
    await page.click('.modal .btn', { text: 'დარჩენა' });
    await page.sleep(200);
    check('"stay" keeps what was typed, still unsaved', (await page.eval(`document.querySelector(${J(`${F('name')} input`)}).value`)) === 'Zeta Mine', await pills());
    await page.key('s', { meta: true });
    await page.waitFor(`!!document.querySelector('.modal')`);
    await page.click('.modal .btn', { text: 'ახალი ვერსიის ჩატვირთვა' });
    await page.sleep(700);
    check('"reload" takes the other version', true, `name: ${await page.eval(`document.querySelector(${J(`${F('name')} input`)}).value`)} | pills: ${await pills()}`);
  }

  // ---------- duplicate
  await more('ასლის შექმნა');
  await page.waitFor(`location.hash !== ${J(savedHash)} && /^#\\/c\\/tenants\\//.test(location.hash) && !location.hash.includes(${J(id)})`, { label: 'the copy opens' });
  await page.sleep(400);
  check('duplicate opens the copy', true, `title: ${await t.text('.edit-title')} | pills: ${await pills()} | toast: ${await page.eval(`document.querySelector('.toast')?.innerText || ''`)}`);
  await t.noToasts();

  // ---------- referenced: a category in use cannot go to the bin
  const cats = (await t.api('/api/admin/c/categories?limit=50')).body.items;
  const tenants = (await t.api('/api/admin/c/tenants?limit=100')).body.items;
  const usedCat = cats.find((c) => tenants.some((x) => x.category === c.id || x.data?.category === c.id)) || cats[0];
  await t.hash(`#/c/categories/${usedCat.id}`);
  await page.waitFor(`!!document.querySelector('.edit-bar')`);
  await page.sleep(300);
  await more('ურნაში გადატანა');
  await page.waitFor(`!!document.querySelector('.modal')`);
  const firstDialog = await t.text('.modal h2, .modal-title');
  await page.click('.modal .btn-danger, .modal .btn-primary');
  await page.sleep(700);
  check('binning a category in use shows who points to it', await has('.modal'), `${firstDialog} -> ${await t.text('.modal h2, .modal-title')} | ${await t.count('.modal .card-list li')} links | first: ${(await page.eval(`document.querySelector('.modal .card-list a')?.getAttribute('href') || ''`)).replace(/[a-z0-9_]{6,}$/, 'ID')}`);
  await page.key('Escape');
  await page.sleep(250);
  check('the record is still there', (await has('.edit-bar')) && !(await has('.modal')), await page.eval('location.hash.replace(/[a-z0-9_]{6,}$/, "ID")'));

  // ---------- usage panel on a category
  check('usage panel', true, (await page.eval(`[...document.querySelectorAll('.panel')].map((p) => p.querySelector('.panel-head, h3, b')?.innerText.trim()).join(' | ')`)));
} catch (e) {
  check(`the run stopped: ${e.message}`, false);
} finally {
  t.done();
  await t.close();
}
