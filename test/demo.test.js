// The demo (npm run demo): what is changed in it is still there after a restart, it is filled with
// the starting content once only, nothing in it is confirmed, and it keeps away from data/.
// Runs in a temporary folder.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../src/config.js';

function demo(dataDir, port = '0') {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(config.root, 'src/server/demo.js')], { env: { ...process.env, TC_DATA_DIR: dataDir, TC_PORT: port, TC_HOST: '0.0.0.0' } });
  let text = '';
  const exit = new Promise((resolve) => { child.once('exit', resolve); });
  const ready = new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => { text += d; const m = /on (http:\/\/\S+)[\s\S]*Unverified records/.exec(text); if (m) resolve(m[1]); });
    child.stderr.on('data', (d) => { text += d; });
    exit.then((code) => reject(new Error(`demo ended with ${code}: ${text}`)));
  });
  ready.catch(() => {});
  return { ready, exit, text: () => text, stop: () => { child.kill('SIGTERM'); return exit; } };
}

test('demo: kept over a restart, seeded once, nothing confirmed, no account, this computer only', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-demo-test-'));
  let running;
  try {
    running = demo(dir);
    const base = await running.ready;
    assert.match(base, /^http:\/\/127\.0\.0\.1:/, 'the demo must not listen on the network, whatever TC_HOST says');
    const data = await (await fetch(`${base}/api/public/landing?locale=ka`)).json();
    assert.equal(data.tenants.length, 24);
    assert.ok(data.tenants.every((t) => t.confirmed === false));
    assert.equal((await (await fetch(`${base}/api/admin/session`)).json()).needsSetup, true);
    assert.equal(await running.stop(), 0);

    const file = path.join(dir, 'tc.sqlite');
    const db = new DatabaseSync(file);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM docs WHERE collection = 'tenants' AND json_extract(data, '$.verification.verified') = 1").get().n, 0);
    db.exec("DELETE FROM docs WHERE collection = 'notices'"); // a record staff removed must not come back
    const count = db.prepare('SELECT COUNT(*) AS n FROM docs').get().n;
    db.close();

    running = demo(dir);
    await running.ready;
    assert.match(running.text(), /saved earlier/);
    assert.equal(await running.stop(), 0);
    const again = new DatabaseSync(file);
    assert.equal(again.prepare('SELECT COUNT(*) AS n FROM docs').get().n, count);
    again.close();
  } finally {
    await running?.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('demo: refuses the real data folder', async () => {
  const had = fs.existsSync(path.join(config.root, 'data'));
  const d = demo(path.join(config.root, 'data'));
  assert.equal(await d.exit, 1);
  assert.equal(fs.existsSync(path.join(config.root, 'data')), had);
});
