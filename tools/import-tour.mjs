// Bring a version of the 3D tour into the site from the folder it was handed over in.
//
//   node tools/import-tour.mjs <folder of the handed-over preview> <version>
//   node tools/import-tour.mjs ../preview/landing-v13 0.13
//
// The tour is a separate WebGL engine, developed in its own preview folders. This copies its files
// as they are (byte for byte) into web/tours/<version>/, writes the page fragment that loads it
// (dialog.html), records where every file came from (SOURCE.md) and keeps the hand-over notes in
// docs/tours/<version>/. Nothing in the source folder is changed, and no other version already in
// web/tours/ is touched, so an earlier tour stays available.
//
// After importing: add the version to the "tourVersion" options in src/schema/schema.js, then
// choose it in the admin (Home page, Gallery tab) or with TC_TOUR=<version>.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [from, version] = process.argv.slice(2);
if (!from || !/^\d+\.\d+$/.test(version || '')) {
  console.error('usage: node tools/import-tour.mjs <folder> <version, such as 0.13>');
  process.exit(2);
}
const source = path.resolve(from);
const target = path.join(root, 'web', 'tours', version);
const notes = path.join(root, 'docs', 'tours', version);
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// The files every tour shares with the site; they live in web/ and are not copied again.
const SHARED = ['textures.js', 'materials.js', 'square.js', 'architecture.js'];
// Words of the tour's markup that the site already has in both languages (src/core/strings.js).
const WORDS = [
  ['<dialog id="tour" aria-label="3D ტური">', '<dialog id="tour" aria-label="{{t.tour.title}}">'],
  ['aria-label="3D ტური · WASD / ისრები"', 'aria-label="{{t.tour.canvas}}"'],
  ['data-exit aria-label="დახურვა"', 'data-exit aria-label="{{t.ui.close}}"'],
  ['<span>3D · პირობითი მოდელი</span>', '<span>{{t.tour.badge}}</span>'],
  ['data-icon="info" aria-label="მართვა"', 'data-icon="info" aria-label="{{t.tour.controls}}"'],
  ['</svg>სივრცეები</button>', '</svg>{{t.tour.spaces}}</button>'],
  ['aria-label="სივრცეები"', 'aria-label="{{t.tour.spaces}}"'],
];

const page = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
const at = page.indexOf('<dialog id="tour"');
const end = page.indexOf('</dialog>', at);
if (at < 0 || end < 0) throw new Error('no <dialog id="tour"> in the source page');
let dialog = page.slice(at, end + '</dialog>'.length);
for (const [was, now] of WORDS) dialog = dialog.split(was).join(now);

// Scripts the source page loads after the tour's markup, in its order; styles it adds for the tour.
const scripts = [...page.slice(end).matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const siteStyles = new Set(['style.css', 'finish.css', 'gold.css', 'site.css']);
const styles = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]).filter((name) => !siteStyles.has(name));
const own = [...styles, ...scripts.filter((name) => !SHARED.includes(name))];

for (const name of SHARED) {
  if (!scripts.includes(name)) continue;
  if (sha(path.join(source, name)) !== sha(path.join(root, 'web', name))) {
    throw new Error(`${name} differs from the site's copy: this tour needs its own. Add it to the files to copy before importing.`);
  }
}

fs.mkdirSync(target, { recursive: true });
fs.mkdirSync(notes, { recursive: true });
const rows = [];
for (const name of own) {
  fs.copyFileSync(path.join(source, name), path.join(target, name));
  rows.push(`| ${name} | ${fs.statSync(path.join(target, name)).size} | ${sha(path.join(target, name))} |`);
}
const kept = fs.readdirSync(source).filter((name) => /^TOUR-.*\.md$/.test(name));
for (const name of kept) fs.copyFileSync(path.join(source, name), path.join(notes, name));

// The tour's own checks, the ones its hand-over notes name. They are copied to test/tours/<version>/
// and run against the site by test/tours/run.mjs. Two kinds of line have to change for that, and
// nothing else does: where a check reads the tour's files from, and a page address that was fixed
// to the preview folder.
const CHECKS = ['connectivity.cjs', 'headroom.cjs', 'ui13.mjs', 'controls11.mjs', 'traverse.mjs', 'mapped.mjs', 'entry.mjs', 'walking11.mjs'];
const checksDir = path.join(root, 'test', 'tours', version);
const checks = CHECKS.filter((name) => fs.existsSync(path.join(source, 'tests', name)));
const adapted = [];
fs.mkdirSync(checksDir, { recursive: true });
for (const name of checks) {
  const original = fs.readFileSync(path.join(source, 'tests', name), 'utf8');
  const text = original
    .replaceAll("__dirname+'/../", `__dirname+'/../../../web/tours/${version}/`)
    .replace("const pageUrl = pathToFileURL(path.join(here, '..', 'index.html')).href;", "const pageUrl = process.env.TC_URL || pathToFileURL(path.join(here, '..', 'index.html')).href;");
  if (text !== original) adapted.push(name);
  fs.writeFileSync(path.join(checksDir, name), text);
}

const src = (name) => (SHARED.includes(name) ? `/static/${name}` : `/static/tours/${version}/${name}`);
const fragment = [
  `<!-- 3D tour ${version}. Written by tools/import-tour.mjs from ${path.basename(source)}/index.html: the tour's own markup,`,
  '     with the words the site has in both languages put in as {{t.…}}. The scripts are the tour\'s, unchanged. -->',
  styles.map((name) => `<link rel="stylesheet" href="${src(name)}?v={{v}}">`).join(''),
  dialog,
  scripts.map((name) => `<script defer src="${src(name)}?v={{v}}"></script>`).join(''),
  '',
].filter((line, i) => i !== 2 || line).join('\n');
fs.writeFileSync(path.join(target, 'dialog.html'), fragment);

fs.writeFileSync(path.join(target, 'SOURCE.md'), `# 3D tour ${version}: where these files come from

Copied as they are from \`${path.relative(root, source)}/\` on ${new Date().toISOString().slice(0, 10)} by \`tools/import-tour.mjs\`.
The files below are byte for byte the handed-over ones; do not edit them here. A newer version is
imported into its own folder with the same tool. \`dialog.html\` is generated by the tool from the
tour's markup in the source \`index.html\`.

| File | Bytes | SHA-256 |
|---|---|---|
${rows.join('\n')}

Shared with the site and not copied, because the source has the same bytes. The tour was handed
over with these, so a change to one of them in \`web/\` has to be checked against this tour again:

| Shared file | Bytes | SHA-256 |
|---|---|---|
${SHARED.filter((name) => scripts.includes(name)).map((name) => `| ${name} | ${fs.statSync(path.join(root, 'web', name)).size} | ${sha(path.join(root, 'web', name))} |`).join('\n')}

Hand-over notes: \`docs/tours/${version}/\` (${kept.join(', ') || 'none found'}).

The tour's own checks: \`test/tours/${version}/\` (${checks.join(', ') || 'none found'}), run with
\`node test/tours/run.mjs ${version}\`. ${adapted.length ? `Copied with one kind of change in ${adapted.join(', ')}: the folder the tour's files are read from, or a page address fixed to the preview folder now also taking TC_URL. The rest are byte for byte the handed-over ones.` : 'All are byte for byte the handed-over ones.'}
`);

console.log(`tour ${version}: ${own.length} files copied to ${path.relative(root, target)}/, ${kept.length} notes to ${path.relative(root, notes)}/`);
console.log(`scripts, in order: ${scripts.join(' → ')}`);
console.log(`checks: ${checks.join(', ')}${adapted.length ? ` (adapted: ${adapted.join(', ')})` : ''}`);
const left = dialog.match(/[ა-ჰ][ა-ჰ ·/]*[ა-ჰ]/g) || [];
if (left.length) console.log(`Georgian words left in the markup (shown as they are in every language): ${[...new Set(left)].join(' | ')}`);
