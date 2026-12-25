// A short stamp of the code that makes the public answers, and of the settings they are made with.
//
// Browsers keep a page and ask whether it is still current. The revision of the content alone cannot
// answer that: a new default in the schema, or another way of building an answer, changes what a
// visitor should see without anything being saved. So the stamp is part of every such answer's tag.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildStamp(cfg, dir = srcDir) {
  const h = crypto.createHash('sha1');
  for (const name of fs.readdirSync(dir, { recursive: true }).map(String).sort()) {
    if (!/\.(js|json)$/.test(name)) continue;
    h.update(`${name}\n`).update(fs.readFileSync(path.join(dir, name)));
  }
  h.update(JSON.stringify([cfg.siteUrl, cfg.tour, cfg.locales, cfg.defaultLocale, cfg.timezone]));
  return h.digest('hex').slice(0, 10);
}
