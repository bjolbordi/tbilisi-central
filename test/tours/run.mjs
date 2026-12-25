// Runs a 3D tour's own checks (those of 0.13 were written with that tour and brought in by
// tools/import-tour.mjs) against the unified site showing that version of the tour.
//
//   node test/tours/run.mjs [version] [name ...] [--shots <dir>]
//   node test/tours/run.mjs 0.13
//
// The checks that open a browser need Google Chrome. The scratch server is in preview mode with
// the database in memory, as for the landing checks.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOUR_DEFAULT } from '../../src/schema/schema.js';
import { startScratch } from '../ui/scratch.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--shots');
const shots = at === -1 ? path.join(os.tmpdir(), 'tc-tour-shots') : args.splice(at, 2)[1];
const version = /^\d+\.\d+$/.test(args[0] || '') ? args.shift() : TOUR_DEFAULT;
const dir = path.join(here, version);
if (!fs.existsSync(dir)) { console.error(`no checks for tour ${version} in test/tours/`); process.exit(2); }
const all = fs.readdirSync(dir).filter((name) => /\.(mjs|cjs)$/.test(name)).sort((a, b) => Number(a.endsWith('.mjs')) - Number(b.endsWith('.mjs')) || (a < b ? -1 : 1));
const names = args.length ? all.filter((name) => args.includes(name.replace(/\.\w+$/, ''))) : all;

const scratch = await startScratch({ preview: true, tour: version });
const summary = [];
async function check(name) {
  const t = Date.now();
  const out = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(dir, name), path.join(shots, name.replace(/\.\w+$/, ''))], { env: { ...process.env, TC_URL: `${scratch.url}/ka` }, stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.stderr.on('data', (d) => { text += d; });
    child.on('exit', (code) => resolve({ code, text }));
  });
  const lines = out.text.trim().split('\n');
  const failed = lines.filter((l) => /^FAIL|HARNESS ERROR|Error/.test(l));
  summary.push({ name, code: out.code });
  console.log(`${out.code === 0 ? 'ok  ' : 'FAIL'} ${name}: ${lines[lines.length - 1] || ''} (${Math.round((Date.now() - t) / 1000)} s)`);
  for (const l of failed) console.log(`       ${l.slice(0, 400)}`);
}
// Side by side: `lanes` checks at a time, in their order.
async function run(list, lanes) {
  const left = [...list];
  await Promise.all(Array.from({ length: lanes }, async () => { while (left.length) await check(left.shift()); }));
}
try {
  // Checks that only read the plan need no browser. Those of 1.0 that do wait for what they
  // expect and may go two at a time; those of 0.13 count on the clock and go one by one.
  const source = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
  const browser = names.filter((name) => /open10|TC_URL/.test(source(name)));
  await run(names.filter((name) => !browser.includes(name)), 2);
  await run(browser, browser.every((name) => /open10/.test(source(name))) ? 2 : 1);
} finally {
  await scratch.stop();
}
const bad = summary.filter((s) => s.code !== 0);
console.log(`\n${summary.length - bad.length} of ${summary.length} checks of tour ${version} passed.`);
process.exit(bad.length ? 1 : 0);
