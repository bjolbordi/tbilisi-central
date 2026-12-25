// The tour draws only the parts of the building that can be seen from where one stands (SEES in
// stage.js). Here the same picture is drawn with every part switched on and the two are compared,
// from the place in front of every shop, lift and door and from points spread over the floors.
import { openTour, tally } from '../lib/open10.mjs'

const t = tally('seen'), { page, close } = await openTour({ width: 480, height: 270 })
try {
  const r = await page.eval(`(async () => {
    const { sees, zoneAt } = await import('/static/tours/1.0/stage.js'), S = stationStage, R = S.r, gl = R.gl, { levels, nodes, floors } = stationPlan
    document.querySelector('#tour').dataset.state = 'checking'
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, at = []
    for (const n of nodes) { const [x, z, h] = planSpot(n); at.push([n.level, x, z, n.y ?? (n.level === 'out' ? -5.2 : levels[n.level].y), [h, h + 2.1, h - 2.1], n.name]) }
    for (const f of floors) { const area = (f.x1 - f.x0) * (f.z1 - f.z0), want = f.level === 'out' ? 14 : Math.min(26, 6 + area / 90); let k = 0; for (let i = 0; i < 900 && k < want; i++) { const x = f.x0 + rnd() * (f.x1 - f.x0), z = f.z0 + rnd() * (f.z1 - f.z0); if (!planFree(levels[f.level], x, z, f.y)) continue; k++; at.push([f.level, x, z, f.y, [0, 1.57, 3.14, 4.71], 'a point']) } }
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4), miss = []; let pictures = 0, saved = 0, whole = 0
    const shot = (into, cam, on) => { R.frame({ ...cam, exposure: 1.4, sees: on, haze: 0.0011, zoom: 1.2 }, { mirror: 0.5, samples: 0, bloom: false }); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, into); return R.stats.triangles }
    for (const [level, x, z, y, yaws, name] of at) for (const yaw of yaws) for (const pitch of [0.12, -0.3]) {
      const cam = { eye: [x, y + 1.62, z], yaw, pitch, floor: y }; saved += shot(a, cam, sees([zoneAt(level, x)])); whole += shot(b, cam, () => true); pictures++
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36) n++
      if (n > w * h * 0.0015) {
        // Which part is the one that lacks?
        const base = sees([zoneAt(level, x)]), lacks = [...new Set(R.chunks.map((c) => c.zone))].filter((q) => { if (base(q)) return false; shot(a, cam, (v) => v === q || base(v)); let m = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36) m++; return m < n * 0.8 })
        miss.push([(100 * n / w / h).toFixed(2) + '%', level, zoneAt(level, x), name, x.toFixed(1), z.toFixed(1), yaw.toFixed(2), pitch, 'lacks ' + lacks.join()])
      }
      if (pictures % 60 === 0) await new Promise((q) => setTimeout(q))
    }
    return { pictures, miss, share: saved / whole }
  })()`)
  for (const m of r.miss.slice(0, 40)) console.log('FAIL', m.join(' '))
  t.ok(r.pictures > 500, `only ${r.pictures} pictures were compared`); t.ok(!r.miss.length, `${r.miss.length} of ${r.pictures} pictures lack a part of the building`)
  console.log(`${r.pictures} pictures compared; the tour draws ${(r.share * 100).toFixed(0)}% of what everything would be`)
  t.ok(!page.problems.length, page.problems.slice(0, 3).join(' | '))
} finally { await close() }
t.end()
