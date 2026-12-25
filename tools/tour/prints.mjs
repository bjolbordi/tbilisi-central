// Composes the sheets of signs and pictures of the 3D tour.
//   node tools/tour/prints.mjs <gallery photos> <leaf pictures> <output folder> [module file]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, ROOT } from './lab.mjs'

const [photos, leaf, out, module] = process.argv.slice(2).map((p) => path.resolve(p))
const { page, close } = await lab({ '/project/': ROOT, '/photos/': photos, '/leaf/': leaf, '/tool/': path.dirname(fileURLToPath(import.meta.url)) }, { out })
try {
  const r = await page.eval("import('/tool/prints-page.js').then((m) => m.build())")
  if (module) fs.writeFileSync(module, `// Made by tools/tour/prints.mjs: where each sign and picture lies on the print sheets.\nconst S = 2048\nexport const SHEETS = ${r.sheets}\n// name: [sheet, x, y, width, height, cut-out]\nconst list = ${JSON.stringify(r.meta).replace(/\],/g, '],\n  ').replace('{', '{\n  ').replace(/\}$/, ',\n}')}\nexport const PRINTS = Object.fromEntries(Object.entries(list).map(([k, [layer, x, y, w, h, alpha]]) => [k, { layer, u0: x / S, v0: y / S, u1: (x + w) / S, v1: (y + h) / S, w, h, alpha: !!alpha }]))\n`)
  console.log(r.items, 'pictures on', r.sheets, 'sheets', page.problems)
} finally { await close() }
