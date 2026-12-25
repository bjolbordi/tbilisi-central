// The soft still behind "opening the station": the first view of the tour, blurred.
//   node tools/tour/poster.mjs 1.0   -> web/tours/1.0/poster.webp
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startScratch } from '../../test/ui/scratch.mjs'

const version = process.argv[2] || '1.0', to = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web/tours', version, 'poster.webp')
const site = await startScratch({ preview: true, tour: version }); process.env.TC_URL = `${site.url}/ka`
const { openTour } = await import('../../test/tours/lib/open10.mjs'), { page, close } = await openTour({ width: 1280, height: 720 })
try {
  const url = await page.eval(`(async () => {
    for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame)
    const S = stationStage, c = document.createElement('canvas'), from = document.querySelector('#tour canvas'); c.width = 480; c.height = 270
    const g = c.getContext('2d'); g.filter = 'blur(5px)'; dispatchEvent(new Event('resize')); await new Promise(requestAnimationFrame); const still = await createImageBitmap(from); g.drawImage(still, -12, -7, 504, 284)
    return c.toDataURL('image/webp', 0.7)
  })()`)
  fs.writeFileSync(to, Buffer.from(url.split(',')[1], 'base64')); console.log(to, fs.statSync(to).size)
} finally { await close(); await site.stop() }
