// The site and the admin for a demonstration: like the preview, but what is changed stays.
//
//   npm run demo
//
// The database and the uploads live in demo-data/ (or in TC_DATA_DIR), apart from the real data/
// folder. An empty folder is filled with the starting content once; later starts leave it as it is.
// No account is made: the first person to open the admin creates the owner account.
// Unverified records are shown, exactly as in the preview, and stay marked as unverified.
// It always listens on this computer only.

import path from 'node:path';
import { config } from '../config.js';
import { seed } from '../seed/seed.js';
import { start } from './main.js';

const dataDir = path.resolve(process.env.TC_DATA_DIR || path.join(config.root, 'demo-data'));
if (dataDir === path.join(config.root, 'data')) {
  console.error('The demo does not run on the real data/ folder. Choose another TC_DATA_DIR.');
  process.exit(1);
}
const host = '127.0.0.1';
const cfg = { ...config, host, siteUrl: `http://${host}:${config.port}`, dataDir, publicPreview: true };
let fresh = false;
const prepare = (db) => {
  fresh = db.prepare('SELECT COUNT(*) AS n FROM docs').get().n === 0;
  if (fresh) seed(db, cfg, { log: () => {} });
};

let running;
try {
  running = await start(cfg, path.join(dataDir, 'tc.sqlite'), { prepare });
} catch (err) {
  if (err.code !== 'EADDRINUSE') throw err;
  console.error(`Port ${cfg.port} is taken. If the demo is already running, open http://${host}:${cfg.port}/ka; otherwise choose another port: TC_PORT=3320 npm run demo`);
  process.exit(1);
}
const { address, port } = running.address;
// Before the address is announced: whoever reads it may stop the demo at once.
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { running.stop().then(() => process.exit(0)); });
console.log(`Tbilisi Central DEMO (changes are kept in ${dataDir}) on http://${address}:${port}`);
console.log(`  site   http://${address}:${port}/ka  and  /en`);
console.log(`  admin  http://${address}:${port}/admin/${running.auth.userCount() === 0 ? '  (no account yet: the first visit creates the owner account)' : ''}`);
console.log(`  ${fresh ? 'Filled with the starting content.' : 'Continues with the content saved earlier.'} Unverified records are shown; never use this on a public address.`);
