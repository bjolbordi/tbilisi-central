// Wherever the visitor can walk there must be a floor under their feet and nothing solid in the
// way of their body. Looks at every quarter of a metre that can be reached. Needs no browser.
import { CELL, near, id, kit as k, reach } from '../lib/reach10.mjs'
import { MATERIALS, STRIDE } from '../../../web/tours/1.0/kit.js'
import { FLIGHTS } from '../../../web/tours/1.0/plan.js'
import { floorAt } from '../../../web/tours/1.0/walk.js'

const T = []
for (const c of k.chunks.values()) for (const list of ['solid', 'print', 'glass']) {
  const ix = c.index[list], dv = new DataView(c.b.buffer, c.b.byteOffset), P = (i) => [0, 4, 8].map((o) => dv.getFloat32(i * STRIDE + o, true))
  for (let t = 0; t < ix.length; t += 3) T.push({ p: [P(ix[t]), P(ix[t + 1]), P(ix[t + 2])], what: `${c.zone} ${list === 'solid' ? MATERIALS[c.b[ix[t] * STRIDE + 15] & 127]?.name : list}` })
}
const open = reach()
const lists = []
for (const [y, cells] of open) {
  const floor = new Set(), hit = new Map()
  for (const { p, what } of T) {
    const ys = p.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys)
    if (hi > y - 0.08 && lo < y + 0.08 && hi - lo < 0.02) { // a level surface at the height of the feet
      const [a, b, c] = p, area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(area) < 1e-6) continue
      for (let i = near(Math.min(...p.map((q) => q[0]))); i <= near(Math.max(...p.map((q) => q[0]))); i++) for (let j = near(Math.min(...p.map((q) => q[2]))); j <= near(Math.max(...p.map((q) => q[2]))); j++) {
        const key = id(i, j); if (!cells.has(key) || floor.has(key)) continue
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, s = (u, v) => ((v[0] - u[0]) * (z - u[2]) - (v[2] - u[2]) * (x - u[0])) / area, e = -1e-3; if (s(a, b) >= e && s(b, c) >= e && s(c, a) >= e) floor.add(key)
      }
    }
    // the part of it between the knees and the crown of the head
    const A = y + 0.25, B = y + 1.75; if (hi <= A || lo >= B) continue
    let q = p; for (const [h, up] of [[A, 1], [B, -1]]) { const out = []; for (let i = 0; i < q.length; i++) { const u = q[i], v = q[(i + 1) % q.length], du = (u[1] - h) * up, dv = (v[1] - h) * up; if (du >= 0) out.push(u); if (du * dv < 0) { const t = du / (du - dv); out.push(u.map((w, n) => w + (v[n] - w) * t)) } } q = out } if (q.length < 3) continue
    for (let n = 1; n + 1 < q.length; n++) { const [a, b, c] = [q[0], q[n], q[n + 1]], m = Math.max(1, Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[2] - a[2]), Math.hypot(c[0] - a[0], c[2] - a[2]), Math.hypot(c[0] - b[0], c[2] - b[2])) / 0.12)); if (m > 900) continue
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const x = a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / m, z = a[2] + ((b[2] - a[2]) * i + (c[2] - a[2]) * j) / m, key = id(near(x), near(z)); if (cells.has(key) && !hit.has(key)) { const [X, Z] = cells.get(key); if (Math.hypot(X - x, Z - z) < 0.13) hit.set(key, what) } } }
  }
  const onFlight = (x, z) => FLIGHTS.some((f) => { const [u, s] = f.axis === 'z' ? [z, x] : [x, z]; return s > f.lanes[0].a - 0.4 && s < f.lanes.at(-1).b + 0.4 && u > Math.min(f.u0, f.u1) - 0.1 && u < Math.max(f.u0, f.u1) + 0.1 && (Math.abs(f.y0 - y) < 0.1 || Math.abs(f.y1 - y) < 0.1) })
  for (const [name, bad] of [['no floor under the feet', [...cells].filter(([key]) => !floor.has(key)).map(([key, c]) => [...c, ''])], ['something solid in the way', [...cells].filter(([key]) => hit.has(key)).map(([key, c]) => [...c, hit.get(key)])]]) {
    // neighbours make one flaw
    const left = bad.filter(([x, z]) => !onFlight(x, z)); while (left.length) { const g = [left.pop()]; for (let i = 0; i < g.length; i++) for (let j = left.length - 1; j >= 0; j--) if (Math.abs(left[j][0] - g[i][0]) < 0.6 && Math.abs(left[j][1] - g[i][1]) < 0.6) g.push(...left.splice(j, 1)); lists.push([floorAt(y, g[0][0], g[0][1])?.level, name, g]) }
  }
  console.log(`height ${y}: ${cells.size} points can be reached`)
}
for (const [level, name, g] of lists.sort((a, b) => b[2].length - a[2].length).slice(0, 60)) { const xs = g.map((q) => q[0]), zs = g.map((q) => q[1]); console.log(`FAIL level ${level}: ${name}, ${g.length} points, x ${Math.min(...xs).toFixed(1)}..${Math.max(...xs).toFixed(1)}, z ${Math.min(...zs).toFixed(1)}..${Math.max(...zs).toFixed(1)} ${[...new Set(g.map((q) => q[2]))].join(', ')}`) }
console.log(`floors: ${lists.length} flaws`); process.exitCode = lists.length ? 1 : 0
