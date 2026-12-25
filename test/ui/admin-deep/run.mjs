// The detailed checks of the admin, screen by screen, in a real browser:
//   setup.mjs   the first-run screen, sign-in, a session that ends under the page
//   lists.mjs   sorting, paging, filters in the address, saved views, bulk actions, the bin
//   editor.mjs  validation, show-if fields, relations, tags, lists, opening hours, scheduling,
//               versions, history, the conflict and "still in use" dialogs, duplicate
//
//   node test/ui/admin-deep/run.mjs [name ...] [--vanilla]
//
// Needs Google Chrome. --vanilla runs the same checks against the admin as it was before React
// (admin/js/), which is how the two were compared.

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith('--'));
const wanted = args.filter((a) => !a.startsWith('--'));
const names = ['setup', 'lists', 'editor'].filter((name) => !wanted.length || wanted.includes(name));

let passed = 0;
let total = 0;
let failedRuns = 0;
for (const name of names) {
  const out = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(here, `${name}.mjs`), ...flags], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.stderr.on('data', (d) => { text += d; });
    child.on('exit', (code) => resolve({ code, text }));
  });
  const sum = /(\d+) of (\d+) checks passed/.exec(out.text);
  if (sum) { passed += Number(sum[1]); total += Number(sum[2]); }
  if (out.code !== 0) failedRuns += 1;
  console.log(`${out.code === 0 ? 'ok  ' : 'FAIL'} ${name}: ${sum ? sum[0] : 'no result'}`);
  for (const line of out.text.split('\n').filter((l) => l.startsWith('FAIL'))) console.log(`       ${line.slice(0, 400)}`);
  // The browser's own lines about answers the checks ask for on purpose (a refused publish, a
  // conflicting save) are expected; anything else is shown.
  const problems = (/Browser problems: (.*)$/m.exec(out.text) || [])[1];
  const faults = problems ? problems.split(' | ').filter((p) => !/status of (409|422)/.test(p)) : [];
  if (faults.length) { failedRuns += 1; console.log(`       browser problems: ${faults.join(' | ').slice(0, 600)}`); }
}
console.log(`\n${passed} of ${total} detailed admin checks passed.`);
process.exit(failedRuns ? 1 : 0);
