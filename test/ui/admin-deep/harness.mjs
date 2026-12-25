// Shared setup for the detailed admin checks (setup.mjs, lists.mjs, editor.mjs): a scratch server
// on a free port with its database in memory, a headless Chrome of its own, and a few helpers.
// Accounts are made in the scratch database with random passwords and vanish with it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../cdp.mjs';
import { startScratch } from '../scratch.mjs';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// A copy of the project root made of links, where admin/index.html loads the old plain-JavaScript
// admin. It lets the same check run against the old admin (--vanilla), to compare the two side by
// side. It works for as long as admin/js/ is kept.
function vanillaRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-vanilla-root-'));
  for (const name of ['src', 'web', 'node_modules']) fs.symlinkSync(path.join(PROJECT, name), path.join(root, name));
  fs.mkdirSync(path.join(root, 'admin'));
  for (const name of ['css', 'js', 'favicon.svg']) fs.symlinkSync(path.join(PROJECT, 'admin', name), path.join(root, 'admin', name));
  const html = fs.readFileSync(path.join(PROJECT, 'admin', 'index.html'), 'utf8').replace('/admin/src/main.js', '/admin/js/main.js');
  fs.writeFileSync(path.join(root, 'admin', 'index.html'), html);
  return root;
}

// Like startScratch() of the project's tests, with the root folder as a choice.
async function startScratchAt(root) {
  const { config } = await import(`${PROJECT}/src/config.js`);
  const { seed } = await import(`${PROJECT}/src/seed/seed.js`);
  const { start } = await import(`${PROJECT}/src/server/main.js`);
  const crypto = await import('node:crypto');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-scratch-'));
  const cfg = { ...config, root, port: 0, dataDir, publicPreview: false, siteUrl: 'http://127.0.0.1' };
  const running = await start(cfg, ':memory:', { prepare: (db) => seed(db, cfg, { log: () => {} }) });
  const url = `http://127.0.0.1:${running.address.port}`;
  cfg.siteUrl = url;
  const accounts = [
    { email: 'owner@tc.test', name: 'Test Owner', role: 'owner', locales: [] },
    { email: 'editor@tc.test', name: 'Test Editor', role: 'editor', locales: [] },
    { email: 'translator@tc.test', name: 'Test Translator', role: 'translator', locales: ['en'] },
    { email: 'viewer@tc.test', name: 'Test Viewer', role: 'viewer', locales: [] },
  ].map((a) => ({ ...a, password: crypto.randomBytes(12).toString('base64url') }));
  for (const a of accounts) running.auth.insertUser({ ...a, uiLang: 'ka' });
  return { url, accounts, running, cfg, async stop() { await running.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(root, { recursive: true, force: true }); } };
}

// vanilla: true runs against the old admin (admin/js), for comparison.   users: false leaves the
// database without accounts, for the first-run screen.
export async function open({ vanilla = process.argv.includes('--vanilla'), users = true, entry = '/admin/' } = {}) {
  const scratch = vanilla ? await startScratchAt(vanillaRoot()) : await startScratch();
  if (!users) scratch.running.auth.db.prepare('DELETE FROM users').run();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-chrome-manual-'));
  const page = await launch({ profileDir });
  const acct = (role) => scratch.accounts.find((a) => a.role === role);
  const text = (sel) => page.eval(`(document.querySelector(${JSON.stringify(sel)})?.innerText || '')`);
  const count = (sel) => page.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const api = (url, opts = null) => page.eval(`fetch(${JSON.stringify(url)}, Object.assign({ credentials: 'same-origin' }, ${JSON.stringify(opts)})).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`);
  const hash = (h) => page.eval(`(location.hash = ${JSON.stringify(h)}, true)`);
  const login = async (role) => {
    const a = acct(role);
    await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form' });
    await page.fill('.auth-card input[type=email]', a.email);
    await page.fill('.auth-card input[type=password]', a.password);
    await page.click('.auth-card button[type=submit]');
    await page.waitFor(`!!document.querySelector('.shell .hero')`, { label: 'the dashboard after sign-in' });
  };
  const logout = async () => {
    await hash('#/');
    await page.waitFor(`!!document.querySelector('.hero')`);
    await page.click('.side-user');
    await page.waitFor(`!!document.querySelector('.menu')`);
    await page.click('.menu .menu-item', { text: 'გასვლა' });
    await page.waitFor(`!!document.querySelector('.auth-card')`, { label: 'the sign-in form after sign-out' });
  };
  const toast = () => page.waitFor(`document.querySelector('.toast')?.innerText`, { label: 'a toast' });
  const noToasts = () => page.eval(`(document.querySelectorAll('.toast').forEach((t) => t.remove()), true)`);
  const close = async () => {
    await page.close();
    try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* still writing */ }
    await scratch.stop();
  };
  const results = [];
  const check = (name, ok, note = '') => { results.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `  (${note})` : ''}`); };
  const done = () => {
    const bad = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - bad} of ${results.length} checks passed.${page.problems.length ? ` Browser problems: ${page.problems.join(' | ')}` : ' No browser problems.'}`);
    if (bad || !results.length) process.exitCode = 1;
  };
  await page.goto(`${scratch.url}${entry}`);
  return { page, scratch, url: scratch.url, acct, text, count, api, hash, login, logout, toast, noToasts, close, check, done };
}
