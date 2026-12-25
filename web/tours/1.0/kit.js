// Turns simple shapes into the vertex data the renderer draws. The same code runs in the browser
// and in the light baker (tools/tour-light), so everything here is deterministic: no random
// numbers except the seeded ones, no dependence on time or on the screen.
//
// One vertex, 32 bytes:
//   position 3 x f32 | normal 3 x i8, material u8 | uv 2 x f32 | light 4 x u8 | tint 3 x u8, glow u8
// `light` is either a place in the light map (2 x u16, material + 128) or the vertex's own light.
//
// The world is the visitor's: x to the right, y up, z ahead. That is a left-handed frame, so a
// face listed anticlockwise on paper turns clockwise on the screen; the renderer knows (frontFace).

export const STRIDE = 32

// Materials: [texture, size of one repeat in metres, roughness x, metal, normal strength, flags]
export const MIRROR = 1, LAMP = 2, BELT = 4, PRINT = 8, LEAF = 16
const M = {
  plain: ['plain', 1, 1, 0, 0.3], gloss: ['plain', 1, 0.28, 0, 0.1], satin: ['plain', 1, 0.6, 0, 0.2], matt: ['plain', 1, 1.8, 0, 0.3],
  granite: ['granite', 2.4, 1, 0, 1, MIRROR], graniteWall: ['granite', 2.4, 1.4, 0, 1], graniteDark: ['graniteDark', 2.4, 1, 0, 1, MIRROR], skirting: ['graniteDark', 2.4, 1.2, 0, 1],
  stone: ['stone', 2.4, 1, 0, 1], plaster: ['plaster', 3, 1, 0, 1], concrete: ['concrete', 4, 1, 0, 1], concreteFloor: ['concretePolished', 5, 1, 0, 1, MIRROR],
  panel: ['panel', 1.2, 1, 0, 1], mineral: ['mineral', 3.6, 1, 0, 1], oak: ['oak', 2, 1, 0, 1, MIRROR], oakWood: ['oak', 2, 1.3, 0, 1], rustic: ['rustic', 1.6, 1, 0, 1], darkWood: ['darkWood', 1.6, 1, 0, 1], darkFloor: ['darkWood', 2.4, 1.1, 0, 1, MIRROR],
  tileBeige: ['tileBeige', 2.4, 1, 0, 1, MIRROR], tileLight: ['tileLight', 2.4, 1, 0, 1, MIRROR], asphalt: ['asphalt', 4, 1, 0, 1], paver: ['paver', 2.4, 1, 0, 1],
  steel: ['steel', 1, 1, 0.72, 0.7], chrome: ['plain', 1, 0.16, 1, 0.1], paint: ['steel', 1, 1.5, 0, 0.4], car: ['plain', 1, 0.16, 0.25, 0.03], rubber: ['plain', 1, 1.25, 0, 0.6], gold: ['plain', 1, 0.42, 1, 0.3],
  groove: ['groove', 1, 1, 0.4, 1], belt: ['groove', 1, 1, 0.4, 1, BELT], diamond: ['diamond', 1, 1, 0.5, 1], corrugated: ['corrugated', 1.6, 1, 0.2, 1], grass: ['grass', 2.2, 1, 0, 1], ballast: ['ballast', 1.8, 1, 0, 1],
  bark: ['bark', 1, 1, 0, 1], fabric: ['fabric', 0.6, 1, 0, 1], blocks: ['blocks', 24, 1, 0, 1], lamp: ['plain', 1, 1, 0, 0, LAMP], glow: ['plain', 1, 1, 0, 0],
  print: ['', 1, 1, 0, 0, PRINT], printGloss: ['', 1, 0.35, 0, 0, PRINT], leaf: ['', 1, 1.6, 0, 0, LEAF],
}
export const MATERIALS = Object.entries(M).map(([name, [tex, size, rough, metal, normal, flags = 0]], index) => ({ name, index, tex, size, rough, metal, normal, flags }))
export const MAT = Object.fromEntries(MATERIALS.map((m) => [m.name, m]))
export const TEXTURES = [...new Set(MATERIALS.map((m) => m.tex).filter(Boolean))]

export const rgb = (hex) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]
export function random(seed) { // mulberry32
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a) => Math.hypot(a[0], a[1], a[2])
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

export const PAGE = 2048 // side of a light map page, in texels
const CELL = 26 // side of a chunk, in metres

class Chunk {
  constructor(key, zone) {
    this.key = key; this.zone = zone; this.count = 0
    this.buf = new ArrayBuffer(STRIDE * 256); this.f = new Float32Array(this.buf); this.b = new Uint8Array(this.buf); this.i8 = new Int8Array(this.buf)
    this.index = { solid: [], print: [], leaf: [], glass: [] }
    this.min = [Infinity, Infinity, Infinity]; this.max = [-Infinity, -Infinity, -Infinity]
  }
  grow() {
    const next = new ArrayBuffer(this.buf.byteLength * 2)
    new Uint8Array(next).set(this.b); this.buf = next; this.f = new Float32Array(next); this.b = new Uint8Array(next); this.i8 = new Int8Array(next)
  }
  vertex(p, n, mat, u, v, tint, glow) {
    if ((this.count + 1) * STRIDE > this.buf.byteLength) this.grow()
    const o = this.count * STRIDE, w = o >> 2
    this.f[w] = p[0]; this.f[w + 1] = p[1]; this.f[w + 2] = p[2]
    this.i8[o + 12] = Math.round(n[0] * 127); this.i8[o + 13] = Math.round(n[1] * 127); this.i8[o + 14] = Math.round(n[2] * 127); this.b[o + 15] = mat
    this.f[w + 4] = u; this.f[w + 5] = v
    this.b[o + 24] = this.b[o + 25] = this.b[o + 26] = 128; this.b[o + 27] = 0
    this.b[o + 28] = tint[0]; this.b[o + 29] = tint[1]; this.b[o + 30] = tint[2]; this.b[o + 31] = glow
    for (let k = 0; k < 3; k++) { if (p[k] < this.min[k]) this.min[k] = p[k]; if (p[k] > this.max[k]) this.max[k] = p[k] }
    return this.count++
  }
}

const WHITE = [255, 255, 255]

export class Kit {
  // `prints`: name -> { layer, u0, v0, u1, v1, w, h, alpha } of the signs and pictures (prints.json)
  constructor(prints = {}) {
    this.prints = prints; this.chunks = new Map(); this.charts = []; this.lights = []; this.probes = []; this.flats = []
    this.zoneName = 'out'; this.stack = [{ x: 0, y: 0, z: 0, c: 1, s: 0, k: 1 }]; this.missing = new Set(); this.densityScale = 1; this.plane = null
  }
  zone(name) { this.zoneName = name; return this }
  // A local frame: place, turn (clockwise seen from above, like the visitor's own heading) and scale.
  at(x, y, z, yaw, fn, k = 1) {
    const t = this.stack.at(-1), c = Math.cos(yaw), s = Math.sin(yaw), p = this.world([x, y, z])
    this.stack.push({ x: p[0], y: p[1], z: p[2], c: t.c * c - t.s * s, s: t.s * c + t.c * s, k: t.k * k })
    fn(); this.stack.pop()
  }
  world(p) { const t = this.stack.at(-1), x = p[0] * t.k, z = p[2] * t.k; return [t.x + x * t.c + z * t.s, t.y + p[1] * t.k, t.z - x * t.s + z * t.c] }
  turn(n) { const t = this.stack.at(-1); return [n[0] * t.c + n[2] * t.s, n[1], -n[0] * t.s + n[2] * t.c] }
  chunk(p) {
    const cx = Math.floor(p[0] / CELL), cz = Math.floor(p[2] / CELL), key = `${this.zoneName}|${cx}|${cz}`
    let c = this.chunks.get(key); if (!c) this.chunks.set(key, (c = new Chunk(key, this.zoneName)))
    return c
  }
  // A flat four-cornered face, corners anticlockwise seen from the front.
  // o.light: texels per metre of its own light map area; without it the light is kept per vertex.
  quad(A, B, C, D, mat, o = {}) {
    const a = this.world(A), b = this.world(B), c = this.world(C), d = this.world(D)
    const n = o.n ? null : unit(cross(sub(c, a), sub(d, b)))
    const m = MAT[mat]; if (!m) throw new Error(`no material ${mat}`)
    const tint = o.tint ? (typeof o.tint === 'string' ? rgb(o.tint) : o.tint) : WHITE, glow = Math.max(0, Math.min(255, Math.round((o.glow || 0) * 16)))
    const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], chunk = o.chunk || this.chunk(mid)
    let uv = o.uv
    if (!uv) {
      const f = n || this.turn(o.n[0]); let T = Math.abs(f[1]) > 0.8 ? [1, 0, 0] : unit([f[2], 0, -f[0]])
      if (o.turned) T = Math.abs(f[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]
      const Bt = cross(f, T), s = 1 / m.size
      uv = [a, b, c, d].map((p) => [dot(p, T) * s, dot(p, Bt) * s])
    }
    const base = chunk.count, P = [a, b, c, d]; if (n && mat !== 'belt') this.note(chunk, base, P, n)
    for (let i = 0; i < 4; i++) chunk.vertex(P[i], n || this.turn(o.n[i] || o.n[0]), m.index, uv[i][0], uv[i][1], tint, glow)
    const list = chunk.index[o.pipe || (m.flags & PRINT ? 'print' : m.flags & LEAF ? 'leaf' : 'solid')]
    list.push(base, base + 1, base + 2, base, base + 2, base + 3)
    if (o.both) list.push(base, base + 2, base + 1, base, base + 3, base + 2)
    if (o.light && this.plane) { // a piece of a larger flat surface with one light map area
      const q = this.plane, e = q.e, g = q.g, on = (v) => { const r = sub(v, q.P[0]); return [dot(r, e) / dot(e, e), dot(r, g) / dot(g, g)] }
      for (let i = 0; i < 4; i++) q.members.push({ chunk, i: base + i, at: on(P[i]) })
    } else if (o.light) {
      const e = sub(b, a), g = sub(d, a), w = Math.max(len(e), len(sub(c, d))), h = Math.max(len(g), len(sub(c, b))), q = o.light * this.densityScale
      this.charts.push({ chunk, base, w: Math.min(PAGE - 4, Math.max(2, Math.ceil(w * q - 1e-3) + 1)), h: Math.min(PAGE - 4, Math.max(2, Math.ceil(h * q - 1e-3) + 1)), id: this.charts.length, group: o.group })
    }
    return this
  }
  // Everything flat and lit that `fn` draws inside the rectangle A B C D shares its light map area:
  // a ceiling with a curved edge gets no seams between its pieces.
  surface(A, B, C, D, light, fn) {
    const P = [A, B, C, D].map((p) => this.world(p)), e = sub(P[1], P[0]), g = sub(P[3], P[0]), q = light * this.densityScale, side = (v) => Math.min(PAGE - 4, Math.max(2, Math.ceil(len(v) * q - 1e-3) + 1))
    const c = { P, e, g, N: unit(cross(sub(P[2], P[0]), sub(P[3], P[1]))), w: side(e), h: side(g), id: this.charts.length, members: [] }
    this.charts.push(c); this.plane = c; fn(); this.plane = null
    return this
  }
  tri(A, B, C, mat, o = {}) {
    const a = this.world(A), b = this.world(B), c = this.world(C), n = unit(cross(sub(b, a), sub(c, a))), m = MAT[mat]
    const tint = o.tint ? (typeof o.tint === 'string' ? rgb(o.tint) : o.tint) : WHITE, chunk = this.chunk(a), T = Math.abs(n[1]) > 0.8 ? [1, 0, 0] : unit([n[2], 0, -n[0]]), Bt = cross(n, T), s = 1 / m.size
    const base = chunk.count, N = o.n
    ;[a, b, c].forEach((p, i) => chunk.vertex(p, N ? this.turn(N[i]) : n, m.index, dot(p, T) * s, dot(p, Bt) * s, tint, Math.round((o.glow || 0) * 16)))
    chunk.index.solid.push(base, base + 1, base + 2); if (o.both) chunk.index.solid.push(base, base + 2, base + 1)
  }
  // An axis-aligned box between two corners. `skip`: faces nobody can see, from "xXyYzZ".
  box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
    const s = o.skip || '', M = o.mats || {}
    const big = (w, h) => (o.light && w * h > 0.5 ? o : { ...o, light: 0 })
    if (!s.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], M.z || mat, big(x1 - x0, y1 - y0))
    if (!s.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], M.Z || mat, big(x1 - x0, y1 - y0))
    if (!s.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], M.x || mat, big(z1 - z0, y1 - y0))
    if (!s.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], M.X || mat, big(z1 - z0, y1 - y0))
    if (!s.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], M.Y || o.top || mat, big(x1 - x0, z1 - z0))
    if (!s.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], M.y || mat, big(x1 - x0, z1 - z0))
    return this
  }
  // Box by its centre on the floor.
  block(x, y, z, w, h, d, mat, o) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, mat, o) }
  // A horizontal slab face with openings [x0, x1, z0, z1], cut into rectangles.
  sheet(x0, z0, x1, z1, y, up, mat, o = {}, holes = []) {
    let list = [[x0, z0, x1, z1]]
    for (const [a, c, b, d] of holes) list = list.flatMap(([l, f, r, t]) => {
      if (a >= r || c <= l || b >= t || d <= f) return [[l, f, r, t]]
      const lo = Math.max(l, a), hi = Math.min(r, c)
      return [[l, f, lo, t], [hi, f, r, t], [lo, f, hi, b], [lo, d, hi, t]].filter(([p, q, u, v]) => u - p > 1e-3 && v - q > 1e-3)
    })
    const step = o.split || 24
    for (const [l, f, r, t] of list) {
      const nx = Math.max(1, Math.ceil((r - l) / step - 1e-6)), nz = Math.max(1, Math.ceil((t - f) / step - 1e-6))
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const a = l + ((r - l) * i) / nx, c = l + ((r - l) * (i + 1)) / nx, b = f + ((t - f) * j) / nz, d = f + ((t - f) * (j + 1)) / nz
        if (up) this.quad([a, y, d], [c, y, d], [c, y, b], [a, y, b], mat, o); else this.quad([a, y, b], [c, y, b], [c, y, d], [a, y, d], mat, o)
      }
    }
    return this
  }
  // Upright cylinder or cone. o.r1: radius at the top. o.caps: 'both' | 'top' | ''.
  cyl(x, y, z, r, h, mat, seg = 12, o = {}) {
    const r1 = o.r1 ?? r, caps = o.caps ?? 'top', m = MAT[mat]
    const pt = (i, q, yy) => [x + q * Math.cos((i / seg) * 2 * Math.PI), yy, z + q * Math.sin((i / seg) * 2 * Math.PI)]
    const nn = (i) => [Math.cos((i / seg) * 2 * Math.PI), 0, Math.sin((i / seg) * 2 * Math.PI)]
    const k = Math.max(1, Math.round((2 * Math.PI * r) / m.size)) / seg
    for (let i = 0; i < seg; i++) this.quad(pt(i + 1, r, y), pt(i, r, y), pt(i, r1, y + h), pt(i + 1, r1, y + h), mat, { ...o, n: [nn(i + 1), nn(i), nn(i), nn(i + 1)], uv: [[-(i + 1) * k, y / m.size], [-i * k, y / m.size], [-i * k, (y + h) / m.size], [-(i + 1) * k, (y + h) / m.size]] })
    if (caps === 'top' || caps === 'both') this.disc(x, y + h, z, r1, true, mat, seg, o)
    if (caps === 'both') this.disc(x, y, z, r, false, mat, seg, o)
    return this
  }
  disc(x, y, z, r, up, mat, seg = 12, o = {}) {
    const pt = (i) => [x + r * Math.cos((i / seg) * 2 * Math.PI), y, z + r * Math.sin((i / seg) * 2 * Math.PI)], q = { ...o, light: 0, n: undefined, uv: undefined }
    for (let i = 0; i < seg; i += 2) if (up) this.quad([x, y, z], pt(i + 2), pt(i + 1), pt(i), mat, q); else this.quad([x, y, z], pt(i), pt(i + 1), pt(i + 2), mat, q)
    return this
  }
  // A round bar along a path of points.
  tube(path, r, mat, seg = 6, o = {}) {
    let u = null
    const rings = path.map((p, i) => {
      const t = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]))
      u = u ? unit(sub(u, t.map((q) => q * dot(u, t)))) : unit(Math.abs(t[1]) > 0.95 ? cross(t, [1, 0, 0]) : cross(t, [0, 1, 0]))
      const v = cross(t, u), w = u
      return Array.from({ length: seg }, (_, j) => { const a = (j / seg) * 2 * Math.PI, n = [0, 1, 2].map((k) => w[k] * Math.cos(a) + v[k] * Math.sin(a)); return { p: n.map((q, k) => p[k] + q * r), n } })
    })
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < seg; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % seg], c = rings[i + 1][(j + 1) % seg], d = rings[i + 1][j]
      this.quad(a.p, b.p, c.p, d.p, mat, { ...o, n: [a.n, b.n, c.n, d.n] })
    }
    return this
  }
  // Skin over a row of rings, each the same number of points. o.smooth: rounded shading.
  loft(rings, mat, o = {}) {
    const N = rings[0].length, closed = o.closed ?? true, last = closed ? N : N - 1, normals = []
    if (o.smooth) for (let i = 0; i < rings.length; i++) { normals.push([]); for (let j = 0; j < N; j++) {
      const wrap = (q) => (closed ? (q + N) % N : Math.max(0, Math.min(N - 1, q)))
      const du = sub(rings[i][wrap(j + 1)], rings[i][wrap(j - 1)]), dv = sub(rings[Math.min(i + 1, rings.length - 1)][j], rings[Math.max(i - 1, 0)][j]); normals[i].push(unit(cross(du, dv))) } }
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < last; j++) {
      const k = (j + 1) % N, q = o.tintAt ? { ...o, tint: o.tintAt(i, j) } : o
      this.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], o.matAt ? o.matAt(i, j) || mat : mat, o.smooth ? { ...q, n: [normals[i][j], normals[i][k], normals[i + 1][k], normals[i + 1][j]] } : q)
    }
    return this
  }
  // A flat outline pushed along one axis. `outline`: [u, v] pairs, anticlockwise seen from the end `to`.
  extrude(outline, axis, from, to, mat, o = {}) {
    const P = (u, v, w) => (axis === 'x' ? [w, v, -u] : axis === 'z' ? [u, v, w] : [u, w, -v])
    const n = outline.length
    for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; if (o.skipEdge?.includes(i)) continue; this.quad(P(a[0], a[1], to), P(a[0], a[1], from), P(b[0], b[1], from), P(b[0], b[1], to), o.edgeMat?.[i] || mat, o) }
    if (o.caps === false) return this
    for (let i = 1; i + 1 < n; i += 2) {
      const a = outline[0], b = outline[i], c = outline[i + 1], d = outline[Math.min(i + 2, n - 1)]
      this.quad(P(...a, to), P(...b, to), P(...c, to), P(...d, to), o.capMat || mat, { ...o, light: 0, n: [axis === 'x' ? [1, 0, 0] : axis === 'z' ? [0, 0, 1] : [0, 1, 0]] })
      this.quad(P(...a, from), P(...d, from), P(...c, from), P(...b, from), o.capMat || mat, { ...o, light: 0, n: [axis === 'x' ? [-1, 0, 0] : axis === 'z' ? [0, 0, -1] : [0, -1, 0]] })
    }
    return this
  }
  // A sheet of glass, seen from both sides. o.tint tells how much of the light it takes away.
  glass(a, b, c, d, o = {}) { return this.quad(a, b, c, d, 'gloss', { tint: 'd6e6de', ...o, pipe: 'glass', light: 0 }) }
  // A picture or sign from the print sheets on a four-cornered face: bottom left, bottom right,
  // top right, top left, as the visitor in front of it sees them.
  print(name, a, b, c, d, o = {}) {
    const p = this.prints[name]
    if (!p) { this.missing.add(name); return this.quad(b, a, d, c, 'plain', { tint: '8a8f94', ...o, light: 0 }) }
    const [l, t, r, m] = o.crop || [0, 0, 1, 1], u = (v) => p.layer + p.u0 + (p.u1 - p.u0) * v, v = (w) => p.v0 + (p.v1 - p.v0) * w
    return this.quad(b, a, d, c, o.mat || 'print', { ...o, light: 0, uv: [[u(r), v(m)], [u(l), v(m)], [u(l), v(t)], [u(r), v(t)]], pipe: p.alpha ? 'leaf' : 'print' })
  }
  // Upright picture, its foot centred on x, z. `dir` as in plan.js: 0 faces the near side, 1 the right, 2 the far side, 3 the left.
  sign(name, x, y, z, w, h, dir, o = {}) {
    const t = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir], hx = (t[0] * w) / 2, hz = (t[1] * w) / 2
    return this.print(name, [x - hx, y, z - hz], [x + hx, y, z + hz], [x + hx, y + h, z + hz], [x - hx, y + h, z - hz], o)
  }
  aspect(name) { const p = this.prints[name]; return p ? p.w / p.h : 2 }
  // A lamp the baker aims at directly: a downward rectangle, plus the face the visitor sees.
  lamp(x, y, z, w, d, power, o = {}) {
    const tint = o.tint || 'fff4e2', p = this.world([x, y, z]), t = this.stack.at(-1), flip = Math.abs(t.c) < 0.5
    this.lights.push({ p, w: flip ? d : w, d: flip ? w : d, power, tint: rgb(tint), zone: this.zoneName })
    if (o.hidden) return this
    if (o.round) return this.disc(x, y, z, w / 2, false, 'lamp', 10, { tint, glow: o.glow ?? 9 })
    return this.quad([x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], 'lamp', { tint, glow: o.glow ?? 7 })
  }
  probe(name, x, y, z, box) { this.probes.push({ name, p: [x, y, z], box }) }

  // Packs the light map areas and hands every vertex its place in them.
  // Flat upright and level surfaces, remembered so that those lying in one another can be parted.
  note(chunk, base, P, n) {
    const x = Math.abs(n[0]) > 0.99999 ? 0 : Math.abs(n[1]) > 0.99999 ? 1 : Math.abs(n[2]) > 0.99999 ? 2 : -1; if (x < 0) return
    const u = x ? 0 : 1, v = x === 2 ? 1 : 2, us = P.map((p) => p[u]), vs = P.map((p) => p[v]), r = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], area = (r[1] - r[0]) * (r[3] - r[2])
    if (area > 0.02 && P.every((p) => (p[u] - r[0] < 1e-3 || r[1] - p[u] < 1e-3) && (p[v] - r[2] < 1e-3 || r[3] - p[v] < 1e-3))) this.flats.push({ chunk, base, x, side: n[x] > 0 ? 1 : -1, at: P[0][x], r, area, up: 0 })
  }
  // Where two surfaces share a plane the card cannot tell which is in front and the picture
  // flickers: the smaller one, a shop's floor on the floor of the hall, is lifted by a hair.
  part() {
    const planes = new Map(); for (const f of this.flats) { const key = `${f.x}${f.side}${Math.round(f.at * 100)}`; const l = planes.get(key); l ? l.push(f) : planes.set(key, [f]) }
    for (const list of planes.values()) {
      if (list.length < 2) continue
      list.sort((a, b) => b.area - a.area || a.r[0] - b.r[0] || a.r[2] - b.r[2])
      for (let i = 1; i < list.length; i++) { const f = list[i]; let up = 0
        for (let j = 0; j < i; j++) { const g = list[j]; if (Math.abs(g.at - f.at) < 0.0012 && Math.min(f.r[1], g.r[1]) - Math.max(f.r[0], g.r[0]) > 0.004 && Math.min(f.r[3], g.r[3]) - Math.max(f.r[2], g.r[2]) > 0.004) up = Math.max(up, g.up + 0.0025) }
        if (up) { f.up = up; for (let q = 0; q < 4; q++) f.chunk.f[(f.base + q) * 8 + f.x] += f.side * up } }
    }
    this.flats.length = 0
  }
  finish() {
    this.part()
    const list = this.charts.slice().sort((a, b) => b.h - a.h || b.w - a.w || a.id - b.id), pages = []
    for (const c of list) {
      const w = c.w + 2, h = c.h + 2; let done = false
      for (const [pi, page] of pages.entries()) { for (const s of page.shelves) if (h <= s.h && h > s.h * 0.6 && s.x + w <= PAGE) { c.page = pi; c.x = s.x + 1; c.y = s.y + 1; s.x += w; done = true; break }
        if (!done && page.y + h <= PAGE) { page.shelves.push({ x: w, y: page.y, h }); c.page = pi; c.x = 1; c.y = page.y + 1; page.y += h; done = true }
        if (done) break }
      if (!done) { pages.push({ y: h, shelves: [{ x: w, y: 0, h }] }); c.page = pages.length - 1; c.x = 1; c.y = 1 }
    }
    this.pages = pages.length
    // Texel position, in eighths across and in quarters down; the pages lie one under the other.
    for (const c of this.charts) for (const { chunk, i, at: [cx, cy] } of c.members || [[0, 0], [1, 0], [1, 1], [0, 1]].map((at, i) => ({ chunk: c.chunk, i: c.base + i, at }))) {
      const o = i * STRIDE, b = chunk.b, u = (c.x + 0.5 + cx * (c.w - 1)) * 8, v = (c.page * PAGE + c.y + 0.5 + cy * (c.h - 1)) * 4
      b[o + 15] |= 128; b[o + 24] = u & 255; b[o + 25] = u >> 8; b[o + 26] = v & 255; b[o + 27] = v >> 8
    }
    return this
  }
  // A number that changes when any corner of the building moves: tells a stale light from a true one.
  signature() { let h = 2166136261; for (const c of this.chunks.values()) { h = Math.imul(h ^ c.count, 16777619); const n = c.count * 8; for (let i = 0; i < n; i += 8) for (let q = 0; q < 3; q++) h = Math.imul(h ^ Math.round(c.f[i + q] * 256), 16777619) } return h >>> 0 }
  stats() { let v = 0, t = 0; for (const c of this.chunks.values()) { v += c.count; for (const l of Object.values(c.index)) t += l.length / 3 } return { chunks: this.chunks.size, vertices: v, triangles: t, charts: this.charts.length, pages: this.pages, lights: this.lights.length } }
}
