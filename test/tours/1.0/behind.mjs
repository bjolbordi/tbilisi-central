// Nothing in the station may be seen from behind, and indoors one may not see out except through
// glass. From many points that can be reached, looks all round and asks of every direction which
// surface comes first: one with its back to the visitor is a hole in a wall, no surface at all is
// a gap. The graphics card draws no backs, so such places show whatever lies beyond them.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { MATERIALS, STRIDE } from '../../../web/tours/1.0/kit.js'
import { kit, reach } from '../lib/reach10.mjs'

const W = 112, H = 84, NEAR = 0.04, LEAST = 10 // rays of one view; a sliver smaller than that is not seen
// Doors that stand open to the air: [axis, at, from, to, low, high].
const DOORS = [['z', 0, -2.4, 1.4, -5.3, -2.4], ['z', 0, 7.6, 11.4, -5.3, -2.4], ['z', 0, -2.4, 1.4, -0.1, 2.7], ['z', 0, 7.6, 11.4, -0.1, 2.7], ['z', 24.15, 10.3, 14.7, 5.1, 7.8], ...[-10.95, 21.35].flatMap((x) => [['x', x, 40.6, 43.8, 10.3, 13.1], ['x', x, 44.9, 48.1, 10.3, 13.1]])]
if (isMainThread) {
  const PART = 6, POINTS = +(process.argv.find((a) => /^\d+$/.test(a)) || 34), all = await Promise.all(Array.from({ length: PART }, (_, part) => new Promise((ok, bad) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, PART, POINTS } }); w.on('message', ok); w.on('error', bad) })))
  const found = new Map(); let views = 0; for (const r of all) { views += r.views; for (const [key, f] of r.found) { const g = found.get(key); if (g) { g.n += f.n; if (f.most > g.most) { g.most = f.most; g.at = f.at } } else found.set(key, f) } }
  const bad = [...found].filter(([, f]) => f.most >= LEAST).sort((a, b) => b[1].n - a[1].n)
  for (const [key, f] of bad.slice(0, 50)) console.log(`FAIL ${key}: ${f.n} rays, seen from ${f.at.join(' ')}`)
  console.log(`behind: ${views} views, ${bad.length} flaws`); process.exitCode = bad.length ? 1 : 0
} else {
  const { part, PART, POINTS } = workerData, T = []
  for (const c of kit.chunks.values()) for (const list of ['solid', 'print', 'glass', 'leaf']) {
    const ix = c.index[list], count = c.b.length / STRIDE, dv = new DataView(c.b.buffer, c.b.byteOffset), p = new Float32Array(count * 3); for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) p[i * 3 + j] = dv.getFloat32(i * STRIDE + j * 4, true)
    if (ix.length) T.push({ ix, p, q: new Float32Array(count * 3), list, zone: c.zone, b: c.b })
  }
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, found = new Map(), depth = new Float32Array(W * H), what = new Int32Array(W * H), glass = new Float32Array(W * H), h = Math.tan(0.62), w = (h * W) / H; let views = 0, turn = 0
  const note = (key, n, at) => { const f = found.get(key); if (!f) found.set(key, { n, most: n, at }); else { f.n += n; if (n > f.most) { f.most = n; f.at = at } } }
  for (const [y, cells] of reach()) {
    const list = [...cells.values()].filter(([x, z]) => y !== -5.2 || z > 0.4 || (z > -14 && x > -30 && x < 120)), indoor = (x, z) => (y < 6 ? z > 0.5 && z < 23.5 && x > -27 && x < 117 : y > 20 || (x > -10.6 && x < 21))
    for (let n = 0; n < POINTS; n++) {
      const [x, z] = list[(rnd() * list.length) | 0], yaw0 = rnd() * 6.283; if (turn++ % PART !== part) continue
      for (let d = 0; d < 4; d++) for (const pitch of [-0.42, 0.42]) look(x, y + 1.62, z, yaw0 + d * 1.5708, pitch, indoor(x, z))
    }
  }
  parentPort.postMessage({ found: [...found], views })

  function look(x, y, z, yaw, pitch, indoor) {
    views++; const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); depth.fill(1e9); glass.fill(1e9); what.fill(0)
    for (const [ci, t] of T.entries()) {
      const { p, q, ix } = t; for (let i = 0; i < p.length; i += 3) { const a = p[i] - x, b = p[i + 1] - y, e = p[i + 2] - z; q[i] = (a * c - e * s) / w; q[i + 1] = (-a * s * sp + b * cp - e * c * sp) / h; q[i + 2] = a * s * cp + b * sp + e * c * cp }
      for (let i = 0; i < ix.length; i += 3) {
        const A = ix[i] * 3, B = ix[i + 1] * 3, C = ix[i + 2] * 3, za = q[A + 2], zb = q[B + 2], zc = q[C + 2]; if (za < NEAR && zb < NEAR && zc < NEAR) continue
        if ((q[A] > za && q[B] > zb && q[C] > zc) || (q[A] < -za && q[B] < -zb && q[C] < -zc) || (q[A + 1] > za && q[B + 1] > zb && q[C + 1] > zc) || (q[A + 1] < -za && q[B + 1] < -zb && q[C + 1] < -zc)) continue
        let poly = [[q[A], q[A + 1], za], [q[B], q[B + 1], zb], [q[C], q[C + 1], zc]]
        if (za < NEAR || zb < NEAR || zc < NEAR) { const out = []; for (let k = 0; k < 3; k++) { const u = poly[k], v = poly[(k + 1) % 3], du = u[2] - NEAR, dv = v[2] - NEAR; if (du >= 0) out.push(u); if (du * dv < 0) { const m = du / (du - dv); out.push([u[0] + (v[0] - u[0]) * m, u[1] + (v[1] - u[1]) * m, NEAR]) } } poly = out }
        const code = ci * 4000000 + i + 1
        for (let k = 1; k + 1 < poly.length; k++) fill(poly[0], poly[k], poly[k + 1], code, t.list)
      }
    }
    // Every direction: a back first, or nothing at all.
    const seen = new Map(); let empty = 0, ex = 0, ey = 0
    for (let i = 0; i < W * H; i++) {
      if (what[i] < 0 && glass[i] > depth[i] && wide(i)) { const n = -what[i] - 1, t = T[(n / 4000000) | 0], v = t.ix[n % 4000000], g = seen.get(n); if (t.list === 'leaf') continue; // leaves are drawn from both sides
        if (g) g.n++; else seen.set(n, { n: 1, t, v, tri: n % 4000000 }) }
      if (indoor && !what[i] && glass[i] === 1e9 && !out(i)) { empty++; ex += (i % W) + 0.5; ey += ((i / W) | 0) + 0.5 }
    }
    // The edge of a wall may leave a line one ray wide; only what is wider both ways counts.
    function wide(i) { const x = i % W, b = (j) => what[j] < 0; return x > 0 && x < W - 1 && i > W && i < W * (H - 1) && (b(i - 1) || b(i + 1)) && (b(i - W) || b(i + W)) }
    function out(i) { // does this direction leave through an open door?
      const px = (((i % W) + 0.5) / W) * 2 - 1, py = 1 - ((((i / W) | 0) + 0.5) / H) * 2, d = [s * cp + c * px * w - s * sp * py * h, sp + cp * py * h, c * cp - s * px * w - c * sp * py * h], o = [x, y, z]
      return DOORS.some(([ax, at, a, b, lo, hi]) => { const k = ax === 'x' ? 0 : 2, m = (at - o[k]) / d[k]; if (!(m > 0)) return false; const u = o[2 - k] + d[2 - k] * m, v = o[1] + d[1] * m; return u > a - 0.05 && u < b + 0.05 && v > lo && v < hi })
    }
    const at = [x.toFixed(2), y.toFixed(2), z.toFixed(2), (yaw % 6.283).toFixed(2), pitch]
    for (const { n, t, v, tri } of seen.values()) { const P = (i) => [0, 1, 2].map((j) => t.p[t.ix[tri + i] * 3 + j]), a = P(0), b = P(1), d = P(2), axis = [0, 1, 2].find((j) => Math.abs(a[j] - b[j]) < 0.003 && Math.abs(a[j] - d[j]) < 0.003), M = MATERIALS[t.b[v * STRIDE + 15] & 127]?.name; note(`${t.zone} ${t.list === 'solid' ? M : t.list} from behind, ${axis == null ? `slanting, near ${a.map((q) => Math.round(q / 8) * 8)}` : `${'xyz'[axis]} = ${a[axis].toFixed(2)}`}`, n, at) }
    if (empty) note(`a gap to the sky from height ${(y - 1.62).toFixed(1)}, ${x < 15 ? 'west' : x < 58.5 ? 'middle' : 'east'}`, empty, [...at, `towards ${((ex / empty / W) * 2 - 1).toFixed(2)} ${(1 - (ey / empty / H) * 2).toFixed(2)}`])
  }
  function fill(a, b, c, code, list) {
    const ax = ((a[0] / a[2] + 1) * W) / 2, ay = ((1 - a[1] / a[2]) * H) / 2, bx = ((b[0] / b[2] + 1) * W) / 2, by = ((1 - b[1] / b[2]) * H) / 2, cx = ((c[0] / c[2] + 1) * W) / 2, cy = ((1 - c[1] / c[2]) * H) / 2, area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-7) return
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)), x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)); if (y0 > y1 || x0 > x1) return
    const ia = 1 / a[2], ib = 1 / b[2], ic = 1 / c[2], front = area > 0
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const X = i + 0.5, Y = j + 0.5, u = ((bx - X) * (cy - Y) - (cx - X) * (by - Y)) / area, v = ((cx - X) * (ay - Y) - (ax - X) * (cy - Y)) / area, g = 1 - u - v; if (u < 0 || v < 0 || g < 0) continue
      const d = 1 / (u * ia + v * ib + g * ic), n = j * W + i
      if (list === 'glass') { if (d < glass[n]) glass[n] = d } else if (d < depth[n] - 0.004 || (front && d < depth[n] + 0.004 && what[n] <= 0)) { depth[n] = d; what[n] = front ? code : -code }
    }
  }
}
