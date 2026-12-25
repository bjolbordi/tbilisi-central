// The floor map: a small window that follows the visitor, and the whole floor for the list.
import { FLOORS, FLIGHTS } from './plan.js'
import { say } from './words.js'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const n = (v) => +v.toFixed(2)
const rect = (a, b, c, d, more) => `<rect x="${n(a)}" y="${n(-d)}" width="${n(b - a)}" height="${n(d - c)}" ${more}/>`
const short = (name) => name.replace(/ · (ძველი ადგილი|მარცხენა|მარჯვენა)$/, '')

// `unit`: how many pixels one metre takes on the screen, for the size of the letters.
function drawing(L, unit) {
  const own = FLOORS.filter((f) => f.level === L.id && !(L.id === 'out' && f.terrace)), size = 9.5 / unit, line = 1 / unit
  const floor = own.map((f) => rect(f.x0, f.x1, f.z0, f.z1, 'fill="#dce5ec"')).join('')
  const items = L.items.filter((i) => !i.run && i.type !== 'seat').map((i) => rect(i.a, i.b, i.c, i.d, `fill="#${i.color}" stroke="#142436" stroke-width="${n(line)}" data-item="${i.id}"`) + (i.strip ? rect(...i.strip, `fill="#${i.color}" data-item="${i.id}"`) : '')).join('')
  const seats = L.items.filter((i) => i.type === 'seat').map((i) => rect(i.a, i.b, i.c, i.d, 'fill="#8b98a3"')).join('')
  // Stairs grey, belts dark with an arrow the way they carry.
  const flights = FLIGHTS.filter((f) => f.low === L.id || f.high === L.id).map((f) => f.lanes.map((l) => {
    const [u, v] = [Math.min(f.u0, f.u1), Math.max(f.u0, f.u1)], box = f.axis === 'z' ? [l.a, l.b, u, v] : [u, v, l.a, l.b]; if (!l.belt) return rect(...box, `fill="#aeb9c3" stroke="#5d6b78" stroke-width="${n(line * 0.7)}"`)
    const x = (l.a + l.b) / 2, z = (u + v) / 2, s = l.belt * f.sign, w = 0.42
    return rect(...box, 'fill="#22364a"') + `<path d="M${n(x - w)} ${n(-z + s * 0.7)}L${n(x)} ${n(-z - s * 0.9)} ${n(x + w)} ${n(-z + s * 0.7)}Z" fill="#ffdb62"/>`
  }).join('')).join('')
  const names = L.items.filter((i) => !i.run && !i.to.length).map((i) => {
    const text = short(say(i.name)), long = text.length * size * 0.58, x = (i.a + i.b) / 2, z = (i.c + i.d) / 2; if (long > i.b - i.a || size > (i.d - i.c) * 0.9) return ''
    return `<text x="${n(x)}" y="${n(-z + size * 0.35)}" font-size="${n(size)}" text-anchor="middle">${esc(text)}</text>`
  }).join('')
  return floor + seats + items + flights + names
}
const box = (L) => { const h = Math.max(L.d, 13); return [L.x - 1, -(L.z + L.d) - 1 - (h - L.d) / 2, L.w + 2, h + 2] }
export function floorMap(L) { const [x, y, w, h] = box(L); return `<svg viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}" aria-hidden="true">${drawing(L, Math.min(318 / w, 190 / h))}</svg>` }

const WIDE = 50, HIGH = 26
export function smallMap(L) { return `<svg viewBox="0 0 ${WIDE} ${HIGH}" aria-hidden="true">${drawing(L, 4.4)}<g id="marker"><circle r="2.2" fill="#ffd042" stroke="#091932" stroke-width=".5"/><path d="M0 -1.55L1.1 1.05 0 .45 -1.1 1.05Z" fill="#091932"/></g></svg>` }
// Moves the window so that the visitor stays in it, and turns the arrow.
export function follow(svg, L, x, z, yaw) {
  const mid = (at, from, size, room) => (size + 2 <= room ? from + size / 2 - room / 2 : Math.max(from - 1, Math.min(from + size + 1 - room, at - room / 2)))
  svg.setAttribute('viewBox', `${n(mid(x, L.x, L.w, WIDE))} ${n(mid(-z, -(L.z + L.d), L.d, HIGH))} ${WIDE} ${HIGH}`)
  svg.querySelector('#marker').setAttribute('transform', `translate(${n(x)} ${n(-z)}) rotate(${n((yaw * 180) / Math.PI)})`)
}
