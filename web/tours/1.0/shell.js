// The building itself: floors, walls, ceilings, halls, escalators, lifts. Every wall the visitor
// can bump into is registered in FLOORS (plan.js) while it is drawn, so the two cannot disagree.
import { FLOORS, FLIGHTS, BANK } from './plan.js'
import { YAW } from './props.js'
import * as P from './props.js'

export const Y = { out: -5.2, '-1': -5.2, 0: 0, 1: 5.2, 3: 10.4, 4: 15.6, 5: 24.7, 6: 28.5, P1: 5.2, P2: 5.2, P3: 5.2, P4: 5.2, P5: 5.2 }
export const CLEAR = 3.8 // from a floor to the ceiling above it, on the three lower floors
export const WINGS = { A: [-4.2, 15], B: [58.5, 77.5] }
const floorsOf = (level) => FLOORS.filter((f) => f.level === String(level))

// Marks a rectangle as solid (walls, furniture) or open (voids) for the visitor.
// `at`: only the floor of this height, where a level has two (the square and the drive above it).
export function solid(level, a, b, c, d, at) { if (b - a < 0 || d - c < 0) throw new Error('solid'); for (const f of floorsOf(level)) if ((at == null || Math.abs(f.y - at) < 0.05) && b > f.x0 && a < f.x1 && d > f.z0 && c < f.z1) f.walls.push([a, b, c, d]) }

// Places a piece of furniture: w across its front, d deep; `dir` is the side it faces.
export function stand(k, level, x, z, dir, w, d, fn) {
  const yaw = typeof dir === 'number' && dir in YAW ? YAW[dir] : dir, turned = dir === 1 || dir === 3
  k.at(x, Y[level], z, yaw, fn)
  if (w) { const [p, q] = turned ? [d, w] : [w, d]; solid(level, x - p / 2, x + p / 2, z - q / 2, z + q / 2) }
}

// A wall that stands along z (axis 'z', at x) or along x (axis 'x', at z). `side`: +1 or -1, where its
// thickness goes. `open`: doorways [from, to, top, bottom?]. `mat` faces away from the thickness.
export function wall(k, level, axis, at, from, to, y0, y1, { t = 0.3, side = 1, open = [], mat = 'stone', back = 'plaster', tint, backTint, light = 7, skirt = true, solidTo = true, jamb } = {}) {
  const lo = Math.min(at, at + side * t), hi = Math.max(at, at + side * t), front = side > 0 ? 'lo' : 'hi'
  const mats = axis === 'z' ? { [front === 'lo' ? 'x' : 'X']: mat, [front === 'lo' ? 'X' : 'x']: back, z: jamb || mat, Z: jamb || mat, y: jamb || 'plaster' } : { [front === 'lo' ? 'z' : 'Z']: mat, [front === 'lo' ? 'Z' : 'z']: back, x: jamb || mat, X: jamb || mat, y: jamb || 'plaster' }
  const piece = (a, b, p, q, skip = '') => { if (b - a < 0.002 || q - p < 0.002) return; if (axis === 'z') k.box(lo, p, a, hi, q, b, mat, { mats, light, skip, tint }); else k.box(a, p, lo, b, q, hi, mat, { mats, light, skip, tint }) }
  const foot = (a, b) => { if (!skirt || b - a < 0.05) return; const s = front === 'lo' ? lo - 0.018 : hi, e = front === 'lo' ? lo : hi + 0.018; if (axis === 'z') k.box(s, y0, a, e, y0 + 0.13, b, 'skirting', { skip: front === 'lo' ? 'Xy' : 'xy' }); else k.box(a, y0, s, b, y0 + 0.13, e, 'skirting', { skip: front === 'lo' ? 'Zy' : 'zy' }) }
  const block = (a, b) => { if (solidTo && b > a) axis === 'z' ? solid(level, lo, hi, a, b) : solid(level, a, b, lo, hi) }
  let p = from
  for (const [a, b, top, bottom] of [...open].sort((m, n) => m[0] - n[0])) {
    piece(p, a, y0, y1); foot(p, a); block(p, a)
    piece(a, b, top, y1); if (bottom != null && bottom > y0) { piece(a, b, y0, bottom); foot(a, b); block(a, b) } else if (bottom != null) block(a, b)
    if (bottom == null && Math.abs(y0 - Y[level]) < 0.03) axis === 'z' ? k.sheet(lo, a, hi, b, Y[level], true, 'graniteDark', { light: 3 }) : k.sheet(a, lo, b, hi, Y[level], true, 'graniteDark', { light: 3 }) // the threshold
    p = b
  }
  piece(p, to, y0, y1); foot(p, to); block(p, to)
}

// Glass balustrade with a steel rail along a line of points; a barrier for the visitor.
export function balustrade(k, level, pts, { h = 1.08, y, keep } = {}) {
  const base = y ?? Y[level]
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 1.5)), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
    for (let j = 0; j < n; j++) { const s = (len * j) / n + 0.04, e = (len * (j + 1)) / n - 0.04, p = [a[0] + ux * s, a[1] + uz * s], q = [a[0] + ux * e, a[1] + uz * e]; k.glass([p[0], base + 0.1, p[1]], [q[0], base + 0.1, q[1]], [q[0], base + h - 0.1, q[1]], [p[0], base + h - 0.1, p[1]]) }
    for (let j = 0; j <= n; j++) { const s = Math.min(len - 0.02, Math.max(0.02, (len * j) / n)); k.block(a[0] + ux * s, base, a[1] + uz * s, 0.045, h - 0.03, 0.045, 'chrome', { skip: 'yY' }) }
    k.tube([[a[0], base + h, a[1]], [b[0], base + h, b[1]]], 0.028, 'chrome', 8)
    if (!keep) solid(level, Math.min(a[0], b[0]) - 0.03, Math.max(a[0], b[0]) + 0.03, Math.min(a[1], b[1]) - 0.03, Math.max(a[1], b[1]) + 0.03)
  }
}

// ---- escalators and stairs
const lineY = (f, z) => f.y0 + (f.y1 - f.y0) * Math.min(1, Math.max(0, (z - f.u0) / (f.u1 - f.u0)))
// A smooth line through the given points, for the bend of a handrail.
const round = (P, m = 4) => P.slice(1).flatMap((c, i) => { const b = P[i], a = P[i - 1] || b, d = P[i + 2] || c; return Array.from({ length: m }, (_, j) => { const v = (j + (i ? 1 : 0)) / (i ? m : m - 1); return b.map((q, h) => 0.5 * (2 * q + (c[h] - a[h]) * v + (2 * a[h] - 5 * q + 4 * c[h] - d[h]) * v * v + (3 * q - a[h] - 3 * c[h] + d[h]) * v ** 3)) }) })
export function flight(k, f, { closed = 'none', soffit = 'panel', ad, zone } = {}) {
  const n = 32, run = (f.u1 - f.u0) / n, rise = (f.y1 - f.y0) / n, L = f.u1 - f.u0, slope = [0, rise, run]
  for (const lane of f.lanes) {
    const { a, b, belt } = lane, w = b - a
    if (belt) {
      // Moving steps: the renderer slides them along the slope, by one step and back.
      // They stand one step low, so the first and the last pass under the comb plates.
      for (let i = -1; i < n; i++) { const z = f.u0 + run * i, y = f.y0 + rise * i, o = { glow: belt > 0 ? 0 : 1 / 16 }; k.quad([b, y - rise, z], [a, y - rise, z], [a, y, z], [b, y, z], 'belt', { ...o, tint: 'c9ccd0' }); k.quad([a, y, z + run], [b, y, z + run], [b, y, z], [a, y, z], 'belt', { ...o, turned: true }); k.quad([a, y + 0.002, z + 0.022], [b, y + 0.002, z + 0.022], [b, y + 0.002, z], [a, y + 0.002, z], 'belt', { ...o, tint: 'f2c200', n: [[0, 1, 0]] }) }
      for (const [z0, z1, y, t] of [[f.u0 - 0.95, f.u0 + 0.02, f.y0, 0], [f.u1 - 0.02, f.u1 + 0.95, f.y1, 1]]) { k.box(a, y - 0.3, z0, b, y + 0.012, z1, 'diamond', { skip: 'y' }); const e = t ? z0 : z1 - 0.05; k.box(a, y + 0.012, e, b, y + 0.016, e + 0.05, 'satin', { tint: 'f2c200', skip: 'y' }) }
      // Sides: skirt, deck, glass, handrail; outside cladding and soffit.
      for (const s of [-1, 1]) {
        const inner = s < 0 ? a : b, outer = inner + s * 0.23, lo = Math.min(inner, outer), hi = Math.max(inner, outer), mid = (lo + hi) / 2, e0 = f.u0 - 0.6, e1 = f.u1 + 0.6
        const path = [[e0, f.y0], [f.u0, f.y0], [f.u1, f.y1], [e1, f.y1]], up = 0.24
        for (let i = 0; i < 3; i++) {
          const [z0, y0] = path[i], [z1, y1] = path[i + 1], under0 = i === 0 ? f.y0 - 0.02 : i === 1 ? y0 - 0.02 : y0 - 0.7, under1 = i === 0 ? f.y0 - 0.02 : y1 - (i === 2 ? 0.7 : 0.9)
          const face = (X, right, p0, p1, q0, q1, mat, o) => (right ? k.quad([X, p1, z1], [X, p0, z0], [X, q0, z0], [X, q1, z1], mat, o) : k.quad([X, p0, z0], [X, p1, z1], [X, q1, z1], [X, q0, z0], mat, o))
          face(inner, s < 0, y0 - 0.2, y1 - 0.2, y0 + up, y1 + up, 'steel', { tint: 'b9bdc1' }) // skirt towards the steps
          // the outside follows the underside, so nothing shows between them
          const zm = closed === 'none' ? f.u0 + 1.4 : closed, low = i === 1 && closed !== 'all' ? [[z0, y0, under0], [zm, lineY(f, zm), lineY(f, zm) - 0.9], [z1, y1, under1]] : [[z0, y0, under0], [z1, y1, under1]]
          for (let j = 0; j + 1 < low.length; j++) { const [za, ya, ua] = low[j], [zb, yb, ub] = low[j + 1], Q = [[outer, ub, zb], [outer, ua, za], [outer, ya + up, za], [outer, yb + up, zb]]; k.quad(...(s > 0 ? Q : [Q[1], Q[0], Q[3], Q[2]]), 'steel', { tint: 'd6d9db', light: 5 }) }
          k.quad([lo, y1 + up, z1], [hi, y1 + up, z1], [hi, y0 + up, z0], [lo, y0 + up, z0], 'steel', { tint: '9da1a4' })
          k.glass([mid, y0 + up, z0], [mid, y1 + up, z1], [mid, y1 + 0.98, z1], [mid, y0 + 0.98, z0], { tint: 'dfe9e4' })
        }
        k.quad([hi, f.y0, e0], [lo, f.y0, e0], [lo, f.y0 + up, e0], [hi, f.y0 + up, e0], 'steel'); k.quad([lo, f.y1 - 0.9, e1], [hi, f.y1 - 0.9, e1], [hi, f.y1 + up, e1], [lo, f.y1 + up, e1], 'steel')
        const g = 1.0, arc = (z, y, d) => [[z, y + 0.27], [z + d * 0.16, y + 0.34], [z + d * 0.27, y + 0.49], [z + d * 0.3, y + 0.66], [z + d * 0.25, y + 0.83], [z + d * 0.13, y + 0.95], [z - d * 0.05, y + g]].map(([q, r]) => [mid, r, q])
        const low = round(arc(e0, f.y0, -1)), high = round(arc(e1, f.y1, 1)), bend = (y, z, p, q) => [0, 1, 2, 3, 4].map((i) => { const t = i / 4, u = 1 - t; return [mid, u * u * p[1] + 2 * t * u * y + t * t * q[1], u * u * p[2] + 2 * t * u * z + t * t * q[2]] })
        const on = (z) => [mid, f.y0 + g + (z - f.u0) * (rise / run), z]
        k.tube([...low, ...bend(f.y0 + g, f.u0, [mid, f.y0 + g, f.u0 - 0.35], on(f.u0 + 0.35)), ...bend(f.y1 + g, f.u1, on(f.u1 - 0.35), [mid, f.y1 + g, f.u1 + 0.35]), ...high.toReversed()], 0.036, 'rubber', 8, { tint: '191b1d' })
        for (const [line, e] of [[low, e0], [high, e1]]) for (let i = 0; i + 1 < line.length; i++) { const p = line[i], q = line[i + 1]; if (Math.abs(q[2] - e) < 0.004 || (q[2] - e) * (p[2] - e) < 0) continue; k.glass([mid, p[1], e], p, q, [mid, q[1], e], { tint: 'dfe9e4' }) }
      }
    } else {
      for (let i = 0; i < n; i++) { const z = f.u0 + run * i, y = f.y0 + rise * (i + 1); k.quad([b, y - rise, z], [a, y - rise, z], [a, y, z], [b, y, z], 'graniteWall', { tint: 'd6d2cc' }); k.quad([a, y, z + run], [b, y, z + run], [b, y, z], [a, y, z], 'graniteWall'); k.quad([a, y + 0.003, z + 0.05], [b, y + 0.003, z + 0.05], [b, y + 0.003, z + 0.02], [a, y + 0.003, z + 0.02], 'skirting') }
    }
  }
  // The underside, and the closed wedge below the lowest flight.
  const A = f.lanes[0].a - (f.lanes[0].belt ? 0.23 : 0), B = f.lanes.at(-1).b + (f.lanes.at(-1).belt ? 0.23 : 0), drop = 0.9
  const zc = closed === 'none' ? f.u0 + 0.0 : closed === 'all' ? f.u1 : closed, yc = lineY(f, zc)
  if (closed !== 'none') { // walls below the outer sides, up to zc, and the end wall
    for (const [X, right] of [[A + 0.006, false], [B - 0.006, true]]) { const p = [X, f.y0, f.u0], q = [X, f.y0, zc], r = [X, yc - drop * Math.min(1, (zc - f.u0) / 1.6), zc]; right ? k.quad(q, p, p, r, 'stone', { light: 0, n: [[1, 0, 0]] }) : k.quad(p, q, r, p, 'stone', { light: 0, n: [[-1, 0, 0]] }) }
    k.quad([A, f.y0, zc], [B, f.y0, zc], [B, yc - 0.22, zc], [A, yc - 0.22, zc], 'stone', { light: 6 }); if (ad) { const w = 3.4, h = w / k.aspect(ad); k.sign(ad, (A + B) / 2, f.y0 + 1.5, zc + 0.01, w, h, 2, { glow: 0.25 }) }
  }
  if (closed !== 'all') { const z0 = closed === 'none' ? f.u0 + 1.4 : zc; k.quad([A, lineY(f, z0) - drop, z0], [B, lineY(f, z0) - drop, z0], [B, f.y1 - drop, f.u1], [A, f.y1 - drop, f.u1], soffit, { light: 5, tint: 'e6e6e4' }); if (closed === 'none') k.quad([A, f.y0 - 0.02, f.u0], [B, f.y0 - 0.02, f.u0], [B, lineY(f, z0) - drop, z0], [A, lineY(f, z0) - drop, z0], soffit, { tint: 'e6e6e4' }) }
  // What stops the visitor: the closed body below, the void above, the ends of the balustrades.
  const zb = closed === 'none' ? f.u0 + 3.4 : closed === 'all' ? f.u1 : closed
  solid(f.low, A, B, f.u0 + 0.36, zb); solid(f.high, A, B, f.u1 - 3.4, f.u1 - 0.36)
  for (const lane of f.lanes) if (lane.belt) for (const [lo, hi] of [[lane.a - 0.23, lane.a], [lane.b, lane.b + 0.23]]) { solid(f.low, lo, hi, f.u0 - 0.82, f.u0 + 0.36); solid(f.high, lo, hi, f.u1 - 0.36, f.u1 + 0.82) }
  k.quad([A, f.y1 - 1.4, f.u1 + 0.01], [B, f.y1 - 1.4, f.u1 + 0.01], [B, f.y1 - drop + 0.02, f.u1 + 0.01], [A, f.y1 - drop + 0.02, f.u1 + 0.01], 'plaster', { both: true })
}

// ---- lifts and doors in a wall. x, z: the middle of the opening on the wall's face; dir: the side it faces.
export function liftDoor(k, level, x, z, dir, { w = 1.3, h = 2.25, tint = 'd4d7d9', frame = 'c9cccf', name = 'lift', wide = 2.5, print } = {}) {
  k.at(x, Y[level], z, YAW[dir], () => {
    k.box(-wide / 2, 0, -0.05, wide / 2, 2.75, 0, 'steel', { tint: frame, skip: 'Zy', light: 5 })
    k.box(-w / 2 - 0.09, 0, -0.11, w / 2 + 0.09, h + 0.09, -0.05, 'steel', { tint: 'aeb2b5', skip: 'Zy' }); k.box(-w / 2, 0, -0.112, w / 2, h, -0.09, 'steel', { tint, skip: 'Zy' }); k.box(-0.006, 0, -0.114, 0.006, h, -0.112, 'matt', { tint: '1a1c1e', skip: 'Zy' })
    k.box(w / 2 + 0.24, 1.0, -0.062, w / 2 + 0.38, 1.28, -0.05, 'steel', { tint: 'eceeef' }); k.cyl(w / 2 + 0.31, 1.12, -0.066, 0.02, 0.03, 'lamp', 8, { tint: 'ffb347', glow: 2.5 })
    k.sign(name, 0, 2.42, -0.056, Math.min(wide - 0.2, 0.26 * k.aspect(name)), 0.26, 0, { glow: 0.5 }); if (print) k.sign(print, 0, 0.7, -0.1135, w - 0.1, (w - 0.1) / k.aspect(print), 0)
  })
}
export function serviceDoor(k, level, x, z, dir, { w = 1.0, tint = 'c9c3b8', name, glass = false } = {}) {
  k.at(x, Y[level], z, YAW[dir], () => {
    k.box(-w / 2 - 0.07, 0, -0.045, w / 2 + 0.07, 2.2, 0, 'satin', { tint: '8c8f91', skip: 'Zy' }); k.box(-w / 2, 0, -0.055, w / 2, 2.12, -0.04, 'satin', { tint, skip: 'Zy' }); if (glass) k.box(-w * 0.16, 1.05, -0.058, w * 0.16, 1.85, -0.05, 'gloss', { tint: '26313a', skip: 'Z' })
    k.box(w / 2 - 0.16, 1.0, -0.1, w / 2 - 0.06, 1.03, -0.055, 'chrome'); if (name) { const a = k.aspect(name); k.sign(name, 0, 2.32, -0.02, Math.min(1.7, 0.36 * a), Math.min(1.7, 0.36 * a) / a, 0, { glow: 0.4 }) }
  })
}
// Lamps in a grid under a ceiling, away from openings in it.
export function lamps(k, a, b, c, d, y, { sx = 2.4, sz = 2.4, size = 0.3, power = 34, tint = 'fff0dc', panel, skip = [], glow } = {}) {
  const nx = Math.max(1, Math.round((b - a) / sx)), nz = Math.max(1, Math.round((d - c) / sz))
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = a + ((b - a) * (i + 0.5)) / nx, z = c + ((d - c) * (j + 0.5)) / nz
    if (skip.some(([p, q, r, s]) => x > p - 0.3 && x < q + 0.3 && z > r - 0.3 && z < s + 0.3)) continue
    if (panel) { k.box(x - panel[0] / 2 - 0.02, y - 0.012, z - panel[1] / 2 - 0.02, x + panel[0] / 2 + 0.02, y, z + panel[1] / 2 + 0.02, 'satin', { tint: 'e9eaea', skip: 'yY' }); k.lamp(x, y - 0.01, z, panel[0], panel[1], power, { tint, glow: glow ?? 5 }) } else { ring(k, x, y, z, size / 2); k.lamp(x, y - 0.006, z, size, size, power, { tint, round: true, glow: glow ?? 9 }) }
  }
}
function ring(k, x, y, z, r) { const n = 12, R = r + 0.035; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; k.quad([x + r * Math.cos(a), y - 0.008, z + r * Math.sin(a)], [x + R * Math.cos(a), y - 0.004, z + R * Math.sin(a)], [x + R * Math.cos(b), y - 0.004, z + R * Math.sin(b)], [x + r * Math.cos(b), y - 0.008, z + r * Math.sin(b)], 'satin', { tint: 'f0f0ee', both: true, n: [[0, -1, 0]] }) } }

// A shop's own box: floor, ceiling, inside faces of its walls; cores that stand in it are cut out.
export function room(k, level, [a, b, c, d], { h = 3.6, floor = 'tileLight', ceil = 'mineral', wallMat = 'plaster', tint, ceilTint, floorTint, faces = 'zZxX', cut = [], lampOpt = {}, light = 6, dark = false, gone = [], window: pane } = {}) {
  // `window`: [from, to, height] of the shop window in the wall towards the hall (side z).
  // `cut` becomes a closed block in the room; `gone` belongs to the neighbour, and the caller builds the walls between.
  const y = Y[level], none = [...cut, ...gone]; k.sheet(a, c, b, d, y, true, floor, { light: 9, tint: floorTint }, none); k.sheet(a, c, b, d, y + h, false, ceil, { light: 3, tint: ceilTint }, none)
  const o = { light, tint }, seg = (p, q, fn) => { const n = Math.max(1, Math.ceil((q - p) / 22)); for (let i = 0; i < n; i++) fn(p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n) }
  if (faces.includes('z')) for (const [p0, q0, u] of pane ? [[a, pane[0], 0], [pane[1], b, 0], [pane[0], pane[1], pane[2]]] : [[a, b, 0]]) if (q0 - p0 > 0.02) seg(p0, q0, (p, q) => k.quad([p, y + u, c], [q, y + u, c], [q, y + h, c], [p, y + h, c], wallMat, o)); if (faces.includes('Z')) seg(a, b, (p, q) => k.quad([q, y, d], [p, y, d], [p, y + h, d], [q, y + h, d], wallMat, o))
  if (faces.includes('x')) k.quad([a, y, d], [a, y, c], [a, y + h, c], [a, y + h, d], wallMat, o); if (faces.includes('X')) k.quad([b, y, c], [b, y, d], [b, y + h, d], [b, y + h, c], wallMat, o)
  // A wall drawn whole has no way through it.
  for (const [f, ...at] of [...(pane ? [['z', a, pane[0], c - 0.1, c], ['z', pane[1], b, c - 0.1, c]] : [['z', a, b, c - 0.1, c]]), ['Z', a, b, d, d + 0.1], ['x', a - 0.1, a, c, d], ['X', b, b + 0.1, c, d]]) if (faces.includes(f)) solid(level, ...at)
  for (const [p, q, r, s] of cut) { k.box(Math.max(a, p), y, Math.max(c, r), Math.min(b, q), y + h, Math.min(d, s), wallMat, { ...o, skip: 'yY' + (p <= a ? 'x' : '') + (q >= b ? 'X' : '') + (r <= c ? 'z' : '') + (s >= d ? 'Z' : '') }); solid(level, Math.max(a, p), Math.min(b, q), Math.max(c, r), Math.min(d, s)) }
  if (!dark) lamps(k, a + 0.5, b - 0.5, c + 0.5, d - 0.5, y + h, { skip: none, ...lampOpt })
}
// A shop's face in a wall: sign board, frame, rolled shutter box, glass wings beside the entrance.
export function front(k, level, axis, at, from, to, dir, { sign, h = 2.9, band = 0.95, board = 'f4f4f2', entrance, frame = '3b3f44', side, glow = 0.75, signW, windowBack } = {}) {
  const y = Y[level], mid = (from + to) / 2, len = to - from, [x, z] = axis === 'z' ? [at, mid] : [mid, at]
  const flip = { 0: 1, 1: 1, 2: -1, 3: -1 }[dir] // along the face, seen by the visitor, x runs this way in the world
  k.at(x, y, z, YAW[dir], () => {
    const L = len / 2; k.box(-L, h, -0.14, L, h + band, 0.12, 'satin', { tint: board, light: 6 }); k.box(-L, h - 0.07, -0.1, L, h, 0.1, 'steel', { tint: 'b9bdc0' })
    if (sign) { const A = k.aspect(sign), w = Math.min(signW || len * 0.92, band * 0.96 * A), H = w / A; k.sign(sign, 0, h + (band - H) / 2, -0.147, w, H, 0, { glow }) }
    for (const s of [-1, 1]) k.box(s * L - (s > 0 ? 0.09 : 0), 0, -0.1, s * L + (s < 0 ? 0.09 : 0), h, 0.1, 'satin', { tint: frame, skip: 'yY' })
    if (entrance) { // [from, to] in world units along the wall; the rest is shop window
      const e = entrance.map((v) => (v - mid) * (axis === 'z' ? (dir === 1 ? 1 : -1) : flip)).sort((p, q) => p - q)
      for (const [p, q] of [[-L + 0.09, e[0]], [e[1], L - 0.09]]) if (q - p > 0.2) {
        const n = Math.max(1, Math.round((q - p) / 1.6)); for (let i = 0; i <= n; i++) { const X = p + ((q - p) * i) / n; k.box(X - 0.025, 0, -0.04, X + 0.025, h, 0.04, 'steel', { tint: 'a7abae', skip: 'yY' }) }
        k.box(p, 0, -0.05, q, 0.1, 0.05, 'steel', { tint: '8f9396', skip: 'y' }); for (let i = 0; i < n; i++) k.glass([p + ((q - p) * i) / n + 0.025, 0.1, 0], [p + ((q - p) * (i + 1)) / n - 0.025, 0.1, 0], [p + ((q - p) * (i + 1)) / n - 0.025, h, 0], [p + ((q - p) * i) / n + 0.025, h, 0])
        const w0 = k.world([p, 0, 0]), w1 = k.world([q, 0, 0]); solid(level, Math.min(w0[0], w1[0]) - 0.06, Math.max(w0[0], w1[0]) + 0.06, Math.min(w0[2], w1[2]) - 0.06, Math.max(w0[2], w1[2]) + 0.06)
      }
    }
    if (side) { const A = k.aspect(side), H = 1.9; for (const s of [-1, 1]) k.sign(side, s * (L + 0.45), 0.6, -0.02, H * A, H, 0) }
  })
}
export { P, BANK, FLIGHTS }

// A stair outdoors, along x, with open sides and steel rails.
export function stairX(k, f, { mat = 'concrete', rail = '4a5157', solidUnder = true } = {}) {
  const n = 32, { a, b } = f.lanes[0], run = (f.u1 - f.u0) / n, rise = (f.y1 - f.y0) / n, s = Math.sign(run)
  for (let i = 0; i < n; i++) {
    const x0 = f.u0 + run * i, x1 = x0 + run, y = f.y0 + rise * (i + 1), l = Math.min(x0, x1), h = Math.max(x0, x1)
    k.quad([l, y, b], [h, y, b], [h, y, a], [l, y, a], mat); if (s > 0) k.quad([x0, y - rise, a], [x0, y - rise, b], [x0, y, b], [x0, y, a], mat, { tint: 'd8d5d0' }); else k.quad([x0, y - rise, b], [x0, y - rise, a], [x0, y, a], [x0, y, b], mat, { tint: 'd8d5d0' })
    const e = x0 + s * 0.03; k.quad([Math.min(e, e + s * 0.04), y + 0.003, b], [Math.max(e, e + s * 0.04), y + 0.003, b], [Math.max(e, e + s * 0.04), y + 0.003, a], [Math.min(e, e + s * 0.04), y + 0.003, a], 'satin', { tint: 'e0b400' })
  }
  const lo = f.u0, hi = f.u1, d = 0.55
  for (const [z, far] of [[a, false], [b, true]]) { const P = [[lo, f.y0 - 0.02, z], [hi, f.y1 - d, z], [hi, f.y1 + 0.12, z], [lo, f.y0 + 0.12 + rise, z]]; const q = far === s > 0 ? P : [P[1], P[0], P[3], P[2]]; k.quad(...q, mat, { light: 4 }); k.quad([q[1][0], q[1][1], z + (far ? -0.09 : 0.09)], [q[0][0], q[0][1], z + (far ? -0.09 : 0.09)], [q[3][0], q[3][1], z + (far ? -0.09 : 0.09)], [q[2][0], q[2][1], z + (far ? -0.09 : 0.09)], mat)
    const [m, r] = s > 0 ? [P[3], P[2]] : [P[2], P[3]], n = far ? z - 0.09 : z, e = far ? z : z + 0.09; k.quad([m[0], m[1], e], [r[0], r[1], e], [r[0], r[1], n], [m[0], m[1], n], mat, { light: 4 }) }
  { const p = [lo, f.y0 - 0.02], q = [hi, f.y1 - d]; const [m, r] = s > 0 ? [p, q] : [q, p]; k.quad([m[0], m[1], a], [r[0], r[1], a], [r[0], r[1], b], [m[0], m[1], b], mat, { light: 4 }) }
  for (const z of [a + 0.05, b - 0.05]) { k.tube([[lo, f.y0 + 1.05, z], [hi, f.y1 + 1.0, z]], 0.028, 'satin', 7, { tint: rail }); k.tube([[lo, f.y0 + 0.62, z], [hi, f.y1 + 0.57, z]], 0.016, 'satin', 5, { tint: rail }); for (let i = 0; i <= 8; i++) { const t = i / 8, x = lo + (hi - lo) * t, y = f.y0 + (f.y1 - f.y0) * t; k.block(x, y, z, 0.04, 1.03, 0.04, 'satin', { tint: rail, skip: 'yY' }) } }
  // It stops the visitor as far as there is no room under it for a head; two platforms share one stair.
  const cut = lo + s * ((2.2 + d) / (f.y1 - f.y0)) * Math.abs(hi - lo), start = lo + s * 0.36
  for (const p of { P2: ['P2', 'P3'], P4: ['P4', 'P5'] }[f.low] || [f.low]) { solid(p, Math.min(start, cut), Math.max(start, cut), a, b, f.y0); for (const z of [a, b]) solid(p, Math.min(lo, start), Math.max(lo, start), z - 0.05, z + 0.05, f.y0) }
  solid(f.high, Math.min(hi - s * 0.36, hi - s * 0.5), Math.max(hi - s * 0.36, hi - s * 0.5), a, b)
}
