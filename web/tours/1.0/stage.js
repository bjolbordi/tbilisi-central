// The station on the screen: loads the pictures, builds the shape, and draws what someone standing
// at a point sees, as finely as the device allows. Knows nothing of buttons or walking.
import { build } from './build.js'
import { TEXTURES, PAGE } from './kit.js'
import { SHEETS } from './prints.js'
import { Renderer } from './render.js'
import { LOOK } from './look.js'
import { LIGHT } from './light.js'
import { BELT } from './walk.js'

const STEP = 9 / 32 // depth of one step of an escalator
const WINGS = ['W', 'M', 'E'], wide = (l) => WINGS.map((w) => `L${l}${w}`)
export const wingAt = (x) => (x < 15 ? 'W' : x < 58.5 ? 'M' : 'E')
export const zoneAt = (level, x) => (/^-?[01]$/.test(level) ? `L${level}${wingAt(x)}` : /^P/.test(level) ? (level === 'P1' && x > -16 && x < 32 ? 'P1d' : 'P') : level === 'out' ? 'out' : `L${level}`)
// What can be seen from each part of the building. The checks compare the pictures with everything
// switched on, so a part missing here does not go unnoticed (test/tours/1.0/seen.mjs).
const HALL = ['L3', 'L3b', 'L4'], OPEN = ['out', 'far']
const SEES = {}
for (const w of WINGS) {
  SEES[`L-1${w}`] = [...wide(-1), ...wide(0), `L1${w}`, ...OPEN]
  SEES[`L0${w}`] = [...wide(0), ...wide(-1), ...wide(1), ...OPEN, ...(w === 'W' ? HALL : [])]
  SEES[`L1${w}`] = [...wide(1), ...wide(0), `L-1${w}`, 'P', ...OPEN, ...(w === 'W' ? HALL : [])]
}
SEES.L1E.push('L3', 'L-1M')
SEES.L3 = SEES.L3b = SEES.L4 = [...HALL, 'L1W', 'L1M', 'L0W', 'L-1W', 'P', ...OPEN]
for (const l of ['L5', 'L6']) SEES[l] = [l, 'P', ...OPEN]
SEES.P = ['P', ...wide(1), ...HALL, ...OPEN]
SEES.P1d = [...SEES.P, ...wide(0), 'L-1W', 'L-1M'] // through the doors of the hall, down the escalators
SEES.out = [...OPEN, 'P', ...wide(-1), ...wide(0), ...wide(1), ...HALL]
const known = new Map()
export function sees(zones) {
  const key = zones.join(); if (!known.has(key)) { const s = new Set(zones.flatMap((z) => SEES[z] || SEES.out)); known.set(key, (z) => s.has(z)) } return known.get(key)
}

// From the finest picture to the lightest. The tour starts at one of them and goes down when the
// device cannot keep up.
export const GRADES = [
  { scale: 1, mirror: 0.5, samples: 4, bloom: true },
  { scale: 0.85, mirror: 0.4, samples: 4, bloom: true },
  { scale: 0.72, mirror: 0.34, samples: 2, bloom: true },
  { scale: 0.6, mirror: 0.25, samples: 2, bloom: true },
  { scale: 0.55, mirror: 0, samples: 0, bloom: false },
  { scale: 0.4, mirror: 0, samples: 0, bloom: false },
]
const TIERS = {
  high: { grade: 0, set: 1024, prints: 'prints', sheet: 2048, sky: 'sky', shadow: 4096, dpr: 2, pixels: 3.4e6, probe: 128 },
  mid: { grade: 1, set: 512, prints: 'prints-s', sheet: 1024, sky: 'sky-s', shadow: 2048, dpr: 2, pixels: 1.5e6, probe: 64 },
  low: { grade: 4, set: 512, prints: 'prints-s', sheet: 1024, sky: 'sky-s', shadow: 2048, dpr: 1, pixels: 0.8e6, probe: 64 },
}
function tierOf(name) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'low'
  const small = Math.min(screen.width, screen.height) < 900 && matchMedia('(pointer: coarse)').matches
  return small || navigator.deviceMemory < 4 ? 'mid' : 'high'
}
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }
const picture = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await r.blob(); try { return await createImageBitmap(b, RAW) } catch { return createImageBitmap(b) } }

export class Stage {
  constructor(canvas, { base = new URL('.', import.meta.url).href, version = '', tier } = {}) {
    this.r = new Renderer(canvas); this.canvas = canvas; this.base = base; this.version = version
    this.tier = TIERS[tier] ? tier : tierOf(this.r.name); this.set = TIERS[this.tier]; this.grade = this.set.grade
    this.exposure = 1; this.goal = 1; this.slow = 0; this.calm = 0; this.last = 0; this.ready = false
  }
  // Everything the station needs, side by side; `said` hears the share that has arrived.
  async load(said = () => {}) {
    const { r, set, base, version: v } = this, q = v ? `?v=${v}` : '', at = (p) => `${base}${p}${q}`, lit = (p) => `${base}light/${p}.webp?v=${LIGHT.stamp}`
    let done = 0; const total = TEXTURES.length * 2 + SHEETS + 1 + LIGHT.pages + 1
    const get = async (url) => { const p = await picture(url); said(++done / (total + 4)); return p }
    const A = r.layers('alb', set.set, set.set, TEXTURES.length, { srgb: true, aniso: 8 }), N = r.layers('nr', 512, 512, TEXTURES.length, { aniso: 4 })
    const P = r.layers('prints', set.sheet, set.sheet, SHEETS, { srgb: true, aniso: 8 }), L = r.layers('light', PAGE, PAGE, LIGHT.pages, { mips: false })
    const all = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)))
    await Promise.all([
      all(TEXTURES.length, async (i) => { const p = await get(at(`tex/${set.set}/${TEXTURES[i]}.webp`)); A.put(i, p); p.close() }),
      all(TEXTURES.length, async (i) => { const p = await get(at(`tex/nr/${TEXTURES[i]}.webp`)); r.pack('nr', i, p, 512); p.close() }),
      all(SHEETS, async (i) => { const p = await get(at(`tex/${set.prints}/${i}.webp`)); P.put(i, p); p.close() }),
      all(LIGHT.pages, async (i) => { const p = await get(lit(i)); L.put(i, p); p.close() }),
      get(lit('v')).then((p) => { r.lightVertices(p); p.close() }),
      get(at(`tex/${set.sky}.webp`)).then((p) => { r.sky(p); p.close() }),
    ])
    A.done(); N.done(); P.done(); Object.assign(r.look, LOOK); r.lit = 1
    await breath(); const kit = build(); said((total + 2) / (total + 4)); await breath()
    if (kit.signature() !== LIGHT.signature) console.error('The light of the tour was baked for another shape of the station.')
    r.upload(kit); r.castSun(set.shadow); this.rooms = [...kit.probes]; this.ready = true; said(1)
  }
  resize(width = innerWidth, height = innerHeight) {
    const s = this.set, ratio = Math.min(devicePixelRatio || 1, s.dpr, Math.sqrt(s.pixels / (width * height))) * GRADES[this.grade].scale
    const w = Math.max(320, Math.round(width * ratio)), h = Math.max(200, Math.round((w * height) / width))
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
  }
  // Reflections of a room are drawn once, when somebody first comes near it.
  room(names) {
    const i = this.rooms.findIndex((p) => names.includes(p.name)); if (i < 0) return false
    const [p] = this.rooms.splice(i, 1); this.r.shootRoom(p, this.set.probe, sees([p.name])); return true
  }
  // cam: eye, yaw, pitch, zones, floor, zoom. `cut`: the visitor has just been put somewhere else.
  draw(cam, now, { cut = false, still = false } = {}) {
    const { r } = this, g = GRADES[this.grade], dt = Math.min(0.1, (now - this.last) / 1000); this.last = now
    if (cut) { this.room(['out']); for (const z of cam.zones) this.room([z]); if (cam.zones.includes('L3')) this.room(['L3b']) } else this.room(cam.zones)
    const lum = r.brightness(); if (lum != null) this.goal = r.auto(lum)
    const go = () => r.frame({ ...cam, exposure: this.exposure, sees: sees(cam.zones), haze: 0.0011 }, { mirror: g.mirror, samples: g.samples, bloom: g.bloom, meter: true })
    r.time = still ? 0.3 : ((now / 1000) * BELT / STEP) % 1
    if (cut) { r.brightness(true); go(); const l = r.brightness(true); if (l != null) this.goal = r.auto(l); this.exposure = this.goal } else this.exposure *= Math.exp(Math.log(this.goal / this.exposure) * (still ? 1 : 1 - Math.exp(-dt / 0.4)))
    go()
  }
  // Is there a reason to draw again although nobody moved?
  get settling() { return !!this.r.waiting || Math.abs(Math.log(this.goal / this.exposure)) > 0.012 }
  get belts() { return !!this.r.belts }
  // Rooms not yet drawn for reflections, taken one at a time while the visitor stands still.
  idle(zones) { return this.room([...zones, 'L0W', 'L1W', 'L3', 'L3b', 'P', 'L-1W', 'L0E', 'L1E']) }
  // Called with the time between two frames that were both drawn. Goes down a grade when they are slow.
  pace(ms) {
    if (ms > 700) return false
    this.slow = Math.max(0, this.slow + (ms > 90 ? 3 : ms > 34 ? 1 : ms > 25 ? 0.5 : -1)); if (this.slow < 24 || this.grade >= GRADES.length - 1) return false
    this.slow = 0; this.grade += ms > 120 ? Math.min(2, GRADES.length - 1 - this.grade) : 1; this.resize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight); return true
  }
}
const breath = () => new Promise((r) => setTimeout(r, 0))
