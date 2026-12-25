// A throw-away copy for looking at the site and the admin.
//
//   npm run preview
//
// The database lives in memory, is filled with the starting content, and is gone when the process
// stops. Uploads made while it runs go to a temporary folder that is removed on exit. Nothing is
// written into the project folder and no account exists until someone creates one in this copy.
// Unverified records are shown (that is what TC_PUBLIC_PREVIEW=1 does); set TC_PUBLIC_PREVIEW=0
// to see the site exactly as the public would.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.js';
import { seed } from '../seed/seed.js';
import { start } from './main.js';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-preview-'));
const cfg = { ...config, dataDir, publicPreview: process.env.TC_PUBLIC_PREVIEW !== '0' };
const running = await start(cfg, ':memory:', { prepare: (db) => seed(db, cfg, { log: () => {} }) });
const { address, port } = running.address;
console.log(`Tbilisi Central preview (in memory, nothing is saved) on http://${address}:${port}`);
console.log(`  site   http://${address}:${port}/`);
console.log(`  admin  http://${address}:${port}/admin/  (first visit asks to create an account; it lives only in this copy)`);
console.log(cfg.publicPreview
  ? '  Unverified records are shown, as in the design preview. Search engines are told to stay out.'
  : '  Only verified and published records are shown, as on the public site.');
const stop = () => running.stop().finally(() => { fs.rmSync(dataDir, { recursive: true, force: true }); process.exit(0); });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, stop);
