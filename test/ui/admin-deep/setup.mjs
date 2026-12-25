// First-run setup: no account exists yet. Also: a session that ends under the page.
import { open } from './harness.mjs';
const t = await open({ users: false });
const { page, check } = t;
try {
  await page.waitFor(`!!document.querySelector('.auth-card')`);
  check('app container has the auth class', await page.eval(`document.getElementById('app').className`) === 'auth');
  check('setup title', (await t.text('.auth-card h2')) === 'პირველი ანგარიში', await t.text('.auth-card h2'));
  check('three fields (name, email, password)', (await t.count('.auth-card form input')) === 3);
  check('password hint is shown', (await t.text('.auth-card .field-help')).length > 5, await t.text('.auth-card .field-help'));
  check('document title', (await page.eval('document.title')).includes('პირველი ანგარიში'), await page.eval('document.title'));
  // language switch on the sign-in screen
  await page.click('.auth-foot .seg button', { text: 'EN' });
  await page.waitFor(`document.querySelector('.auth-card h2').innerText !== 'პირველი ანგარიში'`);
  check('setup screen switches to English', (await page.eval(`document.documentElement.lang`)) === 'en', await t.text('.auth-card h2'));
  await page.click('.auth-foot .seg button', { text: 'KA' });
  await page.waitFor(`document.querySelector('.auth-card h2').innerText === 'პირველი ანგარიში'`);
  // a weak password is refused with a message, the cursor returns to the password
  await page.fill('.auth-card input[type=text]', 'პირველი მფლობელი');
  await page.fill('.auth-card input[type=email]', 'first@tc.test');
  await page.fill('.auth-card input[type=password]', 'short');
  await page.click('.auth-card button[type=submit]');
  await page.waitFor(`!document.querySelector('.auth-card .form-error').hidden`, { label: 'the refusal' });
  check('weak password refused with a sentence', (await t.text('.auth-card .form-error')).length > 5, await t.text('.auth-card .form-error'));
  check('cursor back in the password field', await page.eval(`document.activeElement === document.querySelector('.auth-card input[type=password]')`));
  page.problems.length = 0;
  await page.fill('.auth-card input[type=password]', 'a-long-enough-Passw0rd!');
  await page.click('.auth-card button[type=submit]');
  await page.waitFor(`!!document.querySelector('.shell .hero')`, { label: 'the dashboard after setup' });
  check('signed in as the new owner', (await t.text('.side-user')).includes('პირველი მფლობელი'), await t.text('.side-user'));
  check('app container class is cleared', await page.eval(`document.getElementById('app').className`) === '');
  const s = await t.api('/api/admin/session');
  check('server: owner session', s.body.user?.role === 'owner' && s.body.needsSetup === false);

  // the session ends on the server while the page is open
  await page.eval(`fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': '${''}' + (window.__csrf || '') } }).then((r) => r.status)`);
  const csrf = (await t.api('/api/admin/session')).body.csrf;
  const out = await t.api('/api/admin/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: '{}' });
  check('server accepted the sign-out', out.status === 200, String(out.status));
  await t.hash('#/c/tenants');
  await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in screen after the session ended' });
  check('ended session: sign-in screen (not setup)', (await t.text('.auth-card h2')) === 'შესვლა', await t.text('.auth-card h2'));
  check('ended session: a message says so', (await t.text('#toasts')).length > 3, await t.text('#toasts'));
  page.problems.length = 0;
  // sign in again lands on the page that was asked for
  await page.fill('.auth-card input[type=email]', 'first@tc.test');
  await page.fill('.auth-card input[type=password]', 'a-long-enough-Passw0rd!');
  await page.click('.auth-card button[type=submit]');
  await page.waitFor(`!!document.querySelector('.shell')`);
  await page.sleep(400);
  check('after signing in again the address is kept', (await page.eval('location.hash')).startsWith('#/c/tenants'), await page.eval('location.hash'));
  check('and its page is shown', (await t.count('.table tbody tr')) > 0);
} catch (err) { check(`script error: ${err.message}`, false); } finally { t.done(); await t.close(); }
