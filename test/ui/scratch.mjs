// A scratch server for the browser tests: database in memory, starting content, and four test
// accounts whose passwords are made up on the spot and never leave this process. Uploads go to a
// temporary folder that is removed again. Nothing touches the project's data folder.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../../src/config.js';
import { seed } from '../../src/seed/seed.js';
import { start } from '../../src/server/main.js';

// `tour` fixes which version of the 3D tour the site shows (a folder under web/tours/), for checks
// that were written for one version; without it the version of the starting content is shown.
// `scenes` sets the form of the blocks on scroll, as if it had been chosen in the admin.
export async function startScratch({ preview = false, siteUrl = null, tour = null, scenes = null } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-scratch-'));
  const cfg = { ...config, port: 0, dataDir, publicPreview: preview, siteUrl: siteUrl || 'http://127.0.0.1', tour: tour ?? config.tour };
  const choose = (db, value) => db.prepare("UPDATE globals SET data = json_set(data, '$.sceneForm', ?) WHERE key = 'home'").run(value);
  const prepare = (db) => {
    seed(db, cfg, { log: () => {} });
    if (scenes) choose(db, scenes);
  };
  const running = await start(cfg, ':memory:', { prepare });
  const url = `http://127.0.0.1:${running.address.port}`;
  if (!siteUrl) cfg.siteUrl = url;
  const accounts = [
    { email: 'owner@tc.test', name: 'Test Owner', role: 'owner', locales: [] },
    { email: 'editor@tc.test', name: 'Test Editor', role: 'editor', locales: [] },
    { email: 'translator@tc.test', name: 'Test Translator', role: 'translator', locales: ['en'] },
    { email: 'viewer@tc.test', name: 'Test Viewer', role: 'viewer', locales: [] },
  ].map((a) => ({ ...a, password: crypto.randomBytes(12).toString('base64url') }));
  for (const a of accounts) running.auth.insertUser({ ...a, uiLang: 'ka' });
  return {
    url, accounts, running, cfg,
    // Another form of the blocks on scroll while the server runs.
    setScenes(value) { choose(running.db, value); running.content.bumpRevision(); },
    async stop() {
      await running.stop();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
