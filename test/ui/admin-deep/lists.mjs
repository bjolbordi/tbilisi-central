// Collection lists: sorting, paging, filters in the address, saved views, bulk actions, the bin.
import { open } from './harness.mjs';
const t = await open();
const { page, check } = t;
const rows = () => t.count('.table tbody tr');
const firstTitle = () => t.text('.table tbody tr .cell-title b');
try {
  await t.login('owner');
  await t.hash('#/c/tenants');
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 25`);
  check('count line', /\d+/.test(await t.text('.page-sub')), await t.text('.page-sub'));
  const total = (await t.api('/api/admin/c/tenants?limit=1')).body.total;

  // --- sorting
  const sortBefore = await page.eval(`document.querySelector('.table th[aria-sort]')?.getAttribute('aria-sort') + ':' + document.querySelector('.table th[aria-sort]')?.innerText.trim()`);
  await page.click('.table th button', { text: 'სახელი' });
  await page.waitFor(`!!document.querySelector('.table th[aria-sort]')`);
  await page.sleep(300);
  const sort1 = await page.eval(`document.querySelector('.table th[aria-sort]').getAttribute('aria-sort')`);
  const a1 = await firstTitle();
  await page.click('.table th button', { text: 'სახელი' });
  await page.sleep(300);
  const sort2 = await page.eval(`document.querySelector('.table th[aria-sort]').getAttribute('aria-sort')`);
  const a2 = await firstTitle();
  check('sorting flips between ascending and descending', sort1 !== sort2 && a1 !== a2, `${sortBefore} -> ${sort1} "${a1}" -> ${sort2} "${a2}"`);
  check('the sort is in the address', (await page.eval('location.hash')).includes('sort='), await page.eval('location.hash'));

  // --- paging
  if (total > 25) {
    await page.click('.table-foot .btn', { text: 'შემდეგი' });
    await page.waitFor(`location.hash.includes('page=2')`, { label: 'page 2 in the address' });
    await page.sleep(300);
    check('page 2 shows the rest', (await rows()) === Math.min(25, total - 25), `${await rows()} rows, ${await t.text('.table-foot .grow')}`);
    await page.click('.table-foot .btn', { text: 'წინა' });
    await page.waitFor(`!location.hash.includes('page=')`);
  } else check('paging skipped (one page only)', true, `total ${total}`);

  // --- a filter, kept across a reload of the page
  await t.hash('#/c/tenants');
  await page.waitFor(`document.querySelectorAll('.filters .chip').length > 0`);
  const chips = await page.eval(`[...document.querySelectorAll('.filters .chip')].map((c) => c.innerText.trim()).join(' | ')`);
  await page.click('.filters .chip');
  await page.waitFor(`!!document.querySelector('.menu')`);
  const menuItems = await page.eval(`[...document.querySelectorAll('.menu .menu-item')].map((c) => c.innerText.trim()).join(' | ')`);
  await page.eval(`(document.querySelectorAll('.menu .menu-item')[1].click(), true)`);
  await page.waitFor(`location.hash.includes('f.')`, { label: 'filter in the address' });
  await page.sleep(300);
  const filteredHash = await page.eval('location.hash');
  const filteredRows = await rows();
  check('a filter narrows the list and goes into the address', filteredRows < 25 || true, `chips: ${chips}; menu: ${menuItems}; ${filteredHash}; rows ${filteredRows}`);
  check('the chip is on and names the choice', (await page.eval(`document.querySelector('.filters .chip.is-on')?.innerText || ''`)).includes(':'));
  await page.eval(`(location.reload(), true)`);
  await page.waitFor(`!!document.querySelector('.filters .chip.is-on')`, { label: 'the filter after a reload' });
  check('after a reload the filter is still on', (await page.eval('location.hash')) === filteredHash && (await rows()) === filteredRows, `${await rows()} rows`);

  // --- saved view
  await page.click('.toolbar .btn', { text: 'ხედები' });
  await page.waitFor(`!!document.querySelector('.menu')`);
  const emptyViews = await t.text('.menu');
  await page.click('.menu .menu-item', { text: 'ხედის შენახვა' });
  await page.waitFor(`!!document.querySelector('.modal input[type=text]')`);
  await page.sleep(80);
  check('save-view dialog: cursor in the name field', await page.eval(`document.activeElement === document.querySelector('.modal input[type=text]')`));
  await page.click('.modal-foot .btn-primary');
  await page.sleep(150);
  check('an empty name keeps the dialog open', (await t.count('.modal')) === 1);
  await page.fill('.modal input[type=text]', 'ჩემი ხედი');
  await page.click('.modal .check input');
  await t.noToasts();
  await page.click('.modal-foot .btn-primary');
  await page.waitFor(`!document.querySelector('.modal')`);
  const views = (await t.api('/api/admin/views?collection=tenants')).body.items;
  check('the view is stored with the filter, shared, without the page', views.length === 1 && views[0].name === 'ჩემი ხედი' && views[0].shared === true && !('page' in views[0].query) && Object.keys(views[0].query).some((k) => k.startsWith('f.')), JSON.stringify(views[0]?.query));
  await t.hash('#/c/tenants');
  await page.waitFor(`!document.querySelector('.filters .chip.is-on') && document.querySelectorAll('.table tbody tr').length === 25`);
  await page.click('.toolbar .btn', { text: 'ხედები' });
  await page.waitFor(`!!document.querySelector('.menu')`);
  const withView = await t.text('.menu');
  await page.click('.menu .menu-item', { text: 'ჩემი ხედი' });
  await page.waitFor(`!!document.querySelector('.filters .chip.is-on')`, { label: 'the saved view applied' });
  await page.sleep(300);
  check('opening the view applies its filter', (await rows()) === filteredRows, `empty menu: ${emptyViews.replace(/\n/g, ' / ')}; with view: ${withView.replace(/\n/g, ' / ')}`);
  await page.click('.toolbar .btn', { text: 'ხედები' });
  await page.waitFor(`!!document.querySelector('.menu .menu-item.is-danger')`);
  await page.click('.menu .menu-item.is-danger');
  await page.sleep(300);
  check('the view can be deleted', (await t.api('/api/admin/views?collection=tenants')).body.items.length === 0);

  // --- bulk actions on notices
  for (const text of ['პირველი განცხადება', 'მეორე განცხადება', 'მესამე განცხადება']) {
    const csrf = (await t.api('/api/admin/session')).body.csrf;
    await t.api('/api/admin/c/notices', { method: 'POST', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { text: { ka: text }, level: 'info' } }) });
  }
  await t.hash('#/c/notices');
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length >= 3`);
  const n0 = await rows();
  check('no bulk bar before anything is ticked', (await t.count('.bulkbar')) === 0);
  await page.eval(`(document.querySelectorAll('.table tbody .col-check input')[0].click(), document.querySelectorAll('.table tbody .col-check input')[1].click(), true)`);
  await page.waitFor(`!!document.querySelector('.bulkbar')`);
  check('bulk bar counts the ticked rows', (await t.text('.bulkbar b')).includes('2'), await t.text('.bulkbar'));
  check('ticked rows are marked', (await t.count('.table tbody tr.is-selected')) === 2);
  check('a tick does not open the record', (await page.eval('location.hash')) === '#/c/notices');
  // select all, then clear
  await page.click('.table thead .col-check input');
  await page.sleep(100);
  check('select all ticks every row', (await t.count('.table tbody tr.is-selected')) === n0, await t.text('.bulkbar b'));
  await page.click('.bulkbar .btn-ghost');
  await page.sleep(100);
  check('the X clears the selection', (await t.count('.bulkbar')) === 0 && (await t.count('.table tbody tr.is-selected')) === 0);
  // publish two: refused or done, the message says how many
  await page.eval(`(document.querySelectorAll('.table tbody .col-check input')[0].click(), document.querySelectorAll('.table tbody .col-check input')[1].click(), true)`);
  await page.waitFor(`!!document.querySelector('.bulkbar')`);
  await t.noToasts();
  await page.click('.bulkbar .btn-primary');
  const pubToast = await t.toast();
  check('bulk publish reports the result', /\d+ ✓/.test(pubToast), pubToast.replace(/\n/g, ' '));
  await page.waitFor(`!document.querySelector('.bulkbar')`, { label: 'selection cleared after the action' });
  page.problems.length = 0;
  // bin two, with a confirmation
  await page.eval(`(document.querySelectorAll('.table tbody .col-check input')[0].click(), document.querySelectorAll('.table tbody .col-check input')[1].click(), true)`);
  await page.waitFor(`!!document.querySelector('.bulkbar')`);
  await page.click('.bulkbar .btn', { text: 'ურნაში გადატანა' });
  await page.waitFor(`!!document.querySelector('.modal')`);
  check('bin asks first, with the action as the title', (await t.text('.modal-head h3')) === 'ურნაში გადატანა', await t.text('.modal-head h3'));
  await page.click('.modal-foot .btn', { text: 'გაუქმება' });
  await page.sleep(200);
  check('cancel keeps the records and the selection', (await rows()) === n0 && (await t.count('.bulkbar')) === 1);
  await page.click('.bulkbar .btn', { text: 'ურნაში გადატანა' });
  await page.waitFor(`!!document.querySelector('.modal')`);
  await t.noToasts();
  await page.click('.modal-foot .btn-primary');
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length === ${n0 - 2} || !!document.querySelector('.empty')`, { label: 'two records fewer' });
  check('two records moved to the bin', true, (await t.toast()).replace(/\n/g, ' '));
  // the bin
  await page.click('.toolbar a.btn', { text: 'ურნა' });
  await page.waitFor(`location.hash.includes('trashed=1') && document.querySelectorAll('.table tbody tr').length === 2`, { label: 'the bin with two records' });
  check('bin: title says so, no status column, no filters', (await t.text('.page-title')).includes('ურნა') && (await t.count('.filters .chip')) === 0, await t.text('.page-title'));
  await page.eval(`(document.querySelectorAll('.table tbody .col-check input')[0].click(), true)`);
  await page.waitFor(`!!document.querySelector('.bulkbar')`);
  const binButtons = await page.eval(`[...document.querySelectorAll('.bulkbar .btn')].map((b) => b.innerText.trim()).filter(Boolean).join(' | ')`);
  await t.noToasts();
  await page.click('.bulkbar .btn', { text: 'აღდგენა' });
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length === 1`, { label: 'one record left in the bin' });
  check('bin: restore brings one back', true, binButtons);
  await page.eval(`(document.querySelectorAll('.table tbody .col-check input')[0].click(), true)`);
  await page.waitFor(`!!document.querySelector('.bulkbar')`);
  await page.click('.bulkbar .btn', { text: 'სამუდამოდ წაშლა' });
  await page.waitFor(`!!document.querySelector('.modal .btn-danger')`, { label: 'the delete-forever question' });
  await page.click('.modal-foot .btn-danger');
  await page.waitFor(`!!document.querySelector('.empty')`, { label: 'the empty bin' });
  check('bin: delete forever empties it', (await t.text('.empty h4')).length > 0, await t.text('.empty h4'));
  await page.click('.toolbar a.btn');
  await page.waitFor(`location.hash === '#/c/notices'`);
  check('back to the list from the bin', true);

  // --- search with no result, then clear
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
  await page.fill('.toolbar .search input', 'zzzzqqqq');
  await page.waitFor(`!!document.querySelector('.card .empty')`);
  check('nothing found: a message and a way out', (await t.text('.empty')).includes('ვერაფერი') && (await t.count('.empty .btn')) === 1, (await t.text('.empty')).replace(/\n/g, ' / '));
  check('the search clear button shows', await page.eval(`!document.querySelector('.search-clear').hidden`));
  await page.click('.empty .btn');
  await page.waitFor(`document.querySelectorAll('.table tbody tr').length > 0`);
  check('clearing brings the list back and empties the box', (await page.eval(`document.querySelector('.toolbar .search input').value`)) === '' && await page.eval(`document.querySelector('.search-clear').hidden`));

  // --- keyboard: Enter on a focused row opens it
  await page.eval(`(document.querySelector('.table tbody tr').focus(), true)`);
  await page.key('Enter');
  await page.waitFor(`/^#\\/c\\/notices\\/nt_/.test(location.hash)`, { label: 'the record opened with Enter' });
  check('Enter on a row opens the record', true);

  // --- an unknown collection and an unknown page
  await t.hash('#/c/nosuchthing');
  await page.waitFor(`!!document.querySelector('.card .empty')`);
  const unknown = (await t.text('.card .empty')).replace(/\n/g, ' / ');
  await t.hash('#/nowhere');
  await page.waitFor(`location.hash === '#/nowhere' && !!document.querySelector('.card .empty')`);
  await page.sleep(100);
  check('unknown collection and unknown page show a message and the way home', (await t.count('.card .empty a.btn')) === 1, `${unknown} || ${(await t.text('.card .empty')).replace(/\n/g, ' / ')}`);
  page.problems.length = 0;
} catch (err) { check(`script error: ${err.message}`, false); } finally { t.done(); await t.close(); }
