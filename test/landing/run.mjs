// Runs the landing design's own browser checks (written with the 0.9 design, copied here from
// preview/landing-v9/tests) against the unified site. They expect the design as it was approved,
// with all shops listed, so the scratch server runs in preview mode.
//
//   node test/landing/run.mjs [name ...] [--shots <dir>] [--scenes storeys]
//
// --scenes storeys runs them on the other form of the blocks that come up on scroll.
//
// reproduce-v5.mjs is not run: it belongs to an older preview folder.

import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startScratch } from '../ui/scratch.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--shots');
const shots = at === -1 ? path.join(os.tmpdir(), 'tc-landing-shots') : args.splice(at, 2)[1];
const form = args.indexOf('--scenes') === -1 ? null : args.splice(args.indexOf('--scenes'), 2)[1];
const all = ['paths', 'site', 'smoke', 'routes', 'square', 'viewer', 'logos', 'access', 'native'];
const names = args.length ? args : all;

// These checks were written with the 0.9 design and its 3D tour, so that is the tour they are shown.
const scratch = await startScratch({ preview: true, tour: '0.9', scenes: form });
const summary = [];
try {
  for (const name of names) {
    const out = await new Promise((resolve) => {
      const child = spawn(process.execPath, [path.join(here, `${name}.mjs`), path.join(shots, name)], { env: { ...process.env, TC_URL: `${scratch.url}/ka` }, stdio: ['ignore', 'pipe', 'pipe'] });
      let text = '';
      child.stdout.on('data', (d) => { text += d; });
      child.stderr.on('data', (d) => { text += d; });
      child.on('exit', (code) => resolve({ code, text }));
    });
    const lines = out.text.trim().split('\n');
    const failed = lines.filter((l) => /^FAIL|HARNESS ERROR|Error/.test(l));
    summary.push({ name, code: out.code, last: lines[lines.length - 1] || '', failed });
    console.log(`${out.code === 0 ? 'ok  ' : 'FAIL'} ${name}: ${lines[lines.length - 1] || ''}`);
    for (const l of failed) console.log(`       ${l.slice(0, 400)}`);
  }
} finally {
  await scratch.stop();
}
const bad = summary.filter((s) => s.code !== 0);
console.log(`\n${summary.length - bad.length} of ${summary.length} landing checks passed.`);
process.exit(bad.length ? 1 : 0);
