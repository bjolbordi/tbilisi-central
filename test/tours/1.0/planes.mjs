// Two surfaces lying in the same plane flicker on the screen, because the graphics card cannot
// tell which one is in front. Finds pairs of different flat surfaces that share a plane, face the
// same way and overlap. Needs no browser.
import { build } from '../../../web/tours/1.0/build.js'
import { MATERIALS, STRIDE } from '../../../web/tours/1.0/kit.js'

const CELL = 0.2, SAME = 0.0012, k = build(), planes = new Map()
for (const c of k.chunks.values()) for (const list of ['solid', 'print']) {
  const ix = c.index[list], dv = new DataView(c.b.buffer, c.b.byteOffset), P = (i) => [0, 4, 8].map((o) => dv.getFloat32(i * STRIDE + o, true))
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, d] = [P(ix[t]), P(ix[t + 1]), P(ix[t + 2])], u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], area = Math.hypot(...n) / 2; if (area < 0.12 || MATERIALS[c.b[ix[t] * STRIDE + 15] & 127]?.name === 'belt') continue
    const x = n.findIndex((v) => Math.abs(v) / (2 * area) > 0.99999); if (x < 0) continue
    const at = (a[x] + b[x] + d[x]) / 3, o = ix[t] * STRIDE, look = `${MATERIALS[c.b[o + 15] & 127]?.name}/${list}/${[...c.b.subarray(o + 28, o + 31)]}`, key = `${x}${n[x] > 0 ? '+' : '-'}${Math.round(at / 0.05)}`
    if (!planes.has(key)) planes.set(key, []); planes.get(key).push({ x, at, look, zone: c.zone, p: [a, b, d].map((v) => v.filter((_, i) => i !== x)) })
  }
}
const inside = ([a, b, c], x, y) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), u = s(a, b), v = s(b, c), w = s(c, a), e = 1e-4; return (u > e && v > e && w > e) || (u < -e && v < -e && w < -e) }
const found = new Map()
for (const list of planes.values()) {
  if (list.length < 2) continue
  const cells = new Map()
  for (const t of list) { const xs = t.p.map((p) => p[0]), ys = t.p.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.max(...xs) / CELL; i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.max(...ys) / CELL; j++) { const x = (i + 0.473) * CELL, y = (j + 0.519) * CELL; if (!inside(t.p, x, y)) continue; const id = `${i},${j}`, there = cells.get(id); if (!there) { cells.set(id, [t]); continue } for (const q of there) if (Math.abs(q.at - t.at) < SAME && q.look !== t.look) { const name = `${'xyz'[t.x]} = ${t.at.toFixed(3)}: ${q.zone} ${q.look} with ${t.zone} ${t.look}`, f = found.get(name) || { n: 0, at: null }; f.n++; f.at ||= [x, y]; found.set(name, f) } there.push(t) } }
}
const bad = [...found].map(([name, f]) => [name, f.n * CELL * CELL, f.at]).filter((f) => f[1] >= 0.12).sort((a, b) => b[1] - a[1])
for (const [name, area, at] of bad.slice(0, 60)) console.log(`FAIL ${area.toFixed(1)} m² ${name} near ${at.map((v) => v.toFixed(1))}`)
console.log(`planes: ${planes.size} planes looked at, ${bad.length} pairs of surfaces lie in one another`); process.exitCode = bad.length ? 1 : 0
