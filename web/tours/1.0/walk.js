// How the visitor moves: what stops them, how stairs and escalators carry them, where they stand
// in front of each place on the map. No drawing and no page here, so the checks run it in Node.
import { FLOORS, FLIGHTS, RISE, levels } from './plan.js'

export const EYE = 1.62, BODY = 0.3
export const BELT = 1.15 // how fast an escalator carries, metres a second along the floor
const same = (a, b) => Math.abs(a - b) < 0.05
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

const inside = (f, x, z) => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1
export const floorAt = (y, x, z) => { let best = null; for (const f of FLOORS) if (same(f.y, y) && inside(f, x, z) && (!best || f.terrace || f.deck)) best = f; return best }

// The first half metre of a flight belongs to the floor it starts from.
const mouth = (y, x, z) => FLIGHTS.some((f) => { const [u, s] = split(f, x, z); return (same(f.y0, y) && Math.abs(u - f.u0) < 0.5 || same(f.y1, y) && Math.abs(u - f.u1) < 0.5) && laneOf(f, s) })
// Can someone stand here? Floors of the same height that touch are one surface.
export function free(y, x, z, r = BODY) {
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const px = x + r * Math.cos(a), pz = z + r * Math.sin(a); if (!floorAt(y, px, pz) && !mouth(y, px, pz)) return false }
  for (const f of FLOORS) {
    if (!same(f.y, y) || x < f.x0 - 1 || x > f.x1 + 1 || z < f.z0 - 1 || z > f.z1 + 1) continue
    for (const [a, b, c, d] of f.walls) { const dx = x - clamp(x, a, b), dz = z - clamp(z, c, d); if (dx * dx + dz * dz < r * r - 1e-9) return false }
  }
  return true
}

// ---- stairs and escalators. `u` runs along the flight, `s` across it.
const split = (f, x, z) => (f.axis === 'z' ? [z, x] : [x, z])
export const join = (f, u, s) => (f.axis === 'z' ? [s, u] : [u, s])
export const heightOn = (f, u) => f.y0 + (f.y1 - f.y0) * clamp((u - f.u0) / (f.u1 - f.u0), 0, 1)
const laneOf = (f, s, slack = 0.02) => f.lanes.find((l) => s >= l.a - slack && s <= l.b + slack)
const keep = (l) => { const m = Math.min(BODY, (l.b - l.a) / 2 - 0.05); return [l.a + m, l.b - m] }

// Which flight does a step from (x, z) to (nx, nz) on a floor of height y lead onto?
function entry(y, x, z, nx, nz) {
  for (const f of FLIGHTS) {
    const [u, s] = split(f, x, z), [nu, ns] = split(f, nx, nz)
    for (const [end, at, to] of [[f.y0, f.u0, f.sign], [f.y1, f.u1, -f.sign]]) {
      if (!same(end, y) || (u - at) * to > 0.12 || (nu - at) * to < 0 || (nu - u) * to <= 0) continue
      const lane = laneOf(f, ns) ; if (lane) return { f, lane, low: end === f.y0 && at === f.u0 }
    }
  }
  return null
}

// The visitor. `on` is set while they are on stairs or an escalator.
export class Walker {
  constructor() { this.x = 0; this.y = 0; this.z = 0; this.on = null; this.glide = null; this.wrongWay = 0; this.floor = null }
  put(x, z, y) { this.x = x; this.z = z; this.y = y; this.on = null; this.glide = null; this.wrongWay = 0; this.floor = floorAt(y, x, z); return this }
  get level() { return this.on ? this.on.level : this.floor?.level ?? 'out' }
  // Moves by (dx, dz) metres and lets `dt` seconds pass. Returns true when anything changed.
  step(dx, dz, dt) {
    const from = [this.x, this.y, this.z]
    this.wrongWay = Math.max(0, this.wrongWay - dt)
    if (this.glide && !this.on) { // carried a little way off the end of an escalator
      const g = this.glide, d = Math.min(g.left, BELT * dt); g.left -= d; if (g.left <= 1e-4) this.glide = null
      this.shift(g.dx * d, g.dz * d)
    }
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12))
    if (this.on) this.along(dx, dz, dt); else for (let i = 0; i < n && !this.on; i++) this.shift(dx / n, dz / n)
    return from[0] !== this.x || from[1] !== this.y || from[2] !== this.z
  }
  shift(dx, dz) {
    if (!dx && !dz) return
    const gate = entry(this.y, this.x, this.z, this.x + dx, this.z + dz)
    if (gate) {
      const against = gate.lane.belt && gate.lane.belt !== (gate.low ? 1 : -1)
      if (against) this.wrongWay = 1.6
      else { const [u, s] = split(gate.f, this.x + dx, this.z + dz), [a, b] = keep(gate.lane); this.on = { f: gate.f, lane: gate.lane, u, s: clamp(s, a, b), up: gate.low, level: this.level }; this.settle(); return }
    }
    const go = (x, z) => !(gate && entry(this.y, this.x, this.z, x, z)) && free(this.y, x, z)
    if (go(this.x + dx, this.z + dz)) { this.x += dx; this.z += dz } else if (dx && go(this.x + dx, this.z)) this.x += dx; else if (dz && go(this.x, this.z + dz)) this.z += dz; else if (!free(this.y, this.x, this.z)) this.free()
    this.floor = floorAt(this.y, this.x, this.z) || this.floor
  }
  along(dx, dz, dt) {
    const o = this.on, { f, lane } = o, [du, ds] = split(f, dx, dz), [a, b] = keep(lane)
    o.u += du * (lane.belt ? 0.55 : 0.8) + lane.belt * f.sign * BELT * dt; o.s = clamp(o.s + ds * 0.7, a, b)
    // off the end: onto the floor there
    const past = [(f.u0 - o.u) * f.sign, (o.u - f.u1) * f.sign]
    for (const [i, y, at, out, id] of [[0, f.y0, f.u0, -f.sign, f.low], [1, f.y1, f.u1, f.sign, f.high]]) {
      if (past[i] < 0) continue
      const [x, z] = join(f, at + out * Math.max(0.03, Math.min(0.1, past[i])), o.s); this.put(x, z, y); if (!this.floor) this.floor = FLOORS.find((q) => q.level === id && same(q.y, y))
      const [gx, gz] = join(f, out, 0); if (lane.belt) this.glide = { dx: gx, dz: gz, left: 0.95 }
      return
    }
    this.settle()
  }
  settle() { const o = this.on; [this.x, this.z] = join(o.f, o.u, o.s); this.y = heightOn(o.f, o.u); o.t = clamp((o.u - o.f.u0) / (o.f.u1 - o.f.u0), 0, 1) }
  // Out of a wall, should anyone ever end up in one.
  free() { for (let r = 0.1; r < 3; r += 0.1) for (let i = 0; i < 12; i++) { const x = this.x + r * Math.cos(i / 1.9099), z = this.z + r * Math.sin(i / 1.9099); if (free(this.y, x, z)) { this.x = x; this.z = z; return } } }
}

// ---- the map's places
const flat = (level, x, z) => { const own = FLOORS.filter((f) => f.level === level); return (level === 'out' ? own.filter((f) => !f.terrace) : own).find((f) => inside(f, x, z)) || own[0] }
export const heightOf = (level, x, z) => flat(String(level), x, z).y
export const planFree = (L, x, z, y = L.id === 'out' ? -RISE : L.y) => free(y, x, z, BODY - 0.02)

// The place someone standing here can use or is looking at.
export function nearby(L, x, z, y) {
  let best = null, min = Infinity
  for (const n of L.items) {
    if (n.y != null && y != null && Math.abs(n.y - y) > 1) continue
    const [a, b, c, d] = n.mouth || [n.a, n.b, n.c, n.d]
    const r = n.run ? Math.hypot(Math.max(n.lane.a - x, 0, x - n.lane.b), z - n.near) : Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - d))
    const score = r + (n.to.length ? 0 : 2.25)
    if (score < min && r < (n.to.length ? 2.15 : 1.3)) { best = n; min = score }
  }
  return best
}
const spots = new Map()
// Where to stand to see or use a place: [x, z, heading].
export function planSpot(n) {
  if (spots.has(n)) return spots.get(n)
  const L = levels[n.level], done = (s) => { spots.set(n, s); return s }
  if (n.spot && !n.run) return done(n.spot)
  if (n.run) return done([n.x, n.near - n.heading * 1.15, n.heading > 0 ? 0 : Math.PI])
  const [a, b, c, d] = n.mouth || [n.a, n.b, n.c, n.d], cx = (a + b) / 2, cz = (c + d) / 2
  const [ox, oz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][n.dir], half = (n.dir % 2 ? b - a : d - c) / 2, wide = (n.dir % 2 ? d - c : b - a) / 2
  const fits = (x, z) => planFree(L, x, z, n.y) && (!n.to.length || nearby(L, x, z, n.y) === n)
  for (const far of n.to.length ? [1.45, 1.1, 1.8, 0.75, 2.1, 0.5] : [Math.min(3.4, 1.5 + wide * 0.5), 2.4, 1.7, 1.2, 0.8, 3.4, 4.4]) for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.6, -2.6]) {
    if (Math.abs(off) > wide + 1.2) continue
    const x = cx + ox * (half + far) + (ox ? 0 : off), z = cz + oz * (half + far) + (ox ? off : 0)
    if (fits(x, z)) return done([x, z, Math.atan2(cx + (ox ? ox * half : 0) - x, cz + (ox ? 0 : oz * half) - z)])
  }
  return done(L.at)
}
