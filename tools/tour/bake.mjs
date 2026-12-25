// Bakes the light of tour 1.0. Needs a real graphics card; about a minute per 100 samples.
// Writes light.js and the folder light/; web/tours/1.0 itself is the folder to give for the real thing.
//   node tools/tour/bake.mjs <output folder> [samples] [textures folder]
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, ROOT } from './lab.mjs'

const tour = path.join(ROOT, 'web/tours/1.0'), out = path.resolve(process.argv[2]), samples = +(process.argv[3] || 128), tex = path.resolve(process.argv[4] || path.join(tour, 'tex'))
const { LOOK, ALBEDO, GAIN } = await import(path.join(tour, 'look.js')), { SHEETS } = await import(path.join(tour, 'prints.js'))
const { page, close } = await lab({ '/tour/': tour, '/tool/': path.dirname(fileURLToPath(import.meta.url)), '/tex/': tex }, { out })
try {
  const set = { samples, bounces: 4, sky: '/tex/sky.webp', prints: Array.from({ length: SHEETS }, (_, i) => `/tex/prints/${i}.webp`), skyTurn: LOOK.skyTurn, skyGain: LOOK.skyGain, sunColor: LOOK.sunColor, haze: LOOK.haze, albedo: ALBEDO, gain: GAIN }
  await page.eval(`window.said=[];window.job=import('/tool/bake-page.js').then(m=>m.bake(${JSON.stringify(set)},s=>said.push(s))).then(r=>window.done=r,e=>window.done={error:String(e.stack||e)});0`)
  let r = null; while (!r) { await page.sleep(1500); const [s, d] = await page.eval('[said.splice(0),window.done||null]'); for (const l of s) console.log(l); r = d }
  if (r.error) throw new Error(r.error)
  // The browser keeps the pictures for good, so their address changes with what is in them.
  const stamp = crypto.createHash('sha1'); for (const name of [...Array(r.stats.pages).keys(), 'v']) stamp.update(fs.readFileSync(path.join(out, `light/${name}.webp`)))
  fs.writeFileSync(path.join(out, 'light.js'), `// Made by tools/tour/bake.mjs: the light belongs to exactly this shape of the station.\nexport const LIGHT = ${JSON.stringify({ pages: r.stats.pages, vertices: r.stats.vertices, signature: r.signature, stamp: stamp.digest('hex').slice(0, 10) })}\n`)
  console.log(JSON.stringify({ ...r, stats: undefined }), page.problems.slice(0, 4))
} finally { await close() }
