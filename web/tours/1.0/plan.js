// The station as one connected space, measured from the centre's drawing.
//
// Every plate of the drawing was straightened (an affine transform along its own edges), so the
// rectangles below are read from the print itself: x to the right, z away from the near edge, in
// the drawing's own units. The drawing has no scale and no dimensions. The real proportions of
// one thing are known, an escalator climbs at 30 degrees, and that fixes the depth of the plates
// against their width (`depth` below). Everything here stays a provisional model of an old map.

export const RISE = 5.2

const COLOR = {
  tech: 'f3ca35', fashion: 'da465e', service: '9875bc', gold: '96bc42', old: '737780', gate: '16836e', exit: 'c6383a',
  rail: 'ac1f31', lift: '869da3', hotel: '339ccd', red: 'ce2341', steps: '34495c', ride: '425765', seat: '647580', food: '9065bb', train: 'a31224',
}

// Plates. `ox`, `oz`: where the plate's own zero lies in the world; `depth`: its z scale.
export const PLATES = {
  '-1': { y: -RISE, ox: 0, oz: 0, depth: 1.5, x0: -27, x1: 117, d: 16 },
  0: { y: 0, ox: 0, oz: 0, depth: 1.5, x0: -27, x1: 117, d: 16 },
  1: { y: RISE, ox: 0, oz: 0, depth: 1.5, x0: -27, x1: 117, d: 16 },
  3: { y: 2 * RISE, ox: 5.2, oz: 17.8, depth: 1.2, x0: -16, x1: 16, d: 50 },
  4: { y: 3 * RISE, ox: 5.2, oz: 50.7, depth: 1.2, x0: -16, x1: 16, d: 16 },
}

// Banks of escalators: a wide stair between two belts, as the drawing and the photographs show.
// Seen from the lower end the belt on the right goes up and the one on the left comes down.
export const BANK = { A: 5.2, B: 67.1 }
const STAIR = 2.3, BELT = 3.15, HALF = 0.62
const lanes = (X) => [
  { a: X - BELT - HALF, b: X - BELT + HALF, belt: -1 },
  { a: X - STAIR, b: X + STAIR, belt: 0 },
  { a: X + BELT - HALF, b: X + BELT + HALF, belt: 1 },
]
export const FLIGHTS = [
  { id: 'A-10', bank: 'A', low: '-1', high: '0', axis: 'z', X: BANK.A, u0: 4.4, u1: 13.4, lanes: lanes(BANK.A) },
  { id: 'A01', bank: 'A', low: '0', high: '1', axis: 'z', X: BANK.A, u0: 4.4, u1: 13.4, lanes: lanes(BANK.A) },
  { id: 'A13', bank: 'A', low: '1', high: '3', axis: 'z', X: BANK.A, u0: 16.7, u1: 25.7, lanes: lanes(BANK.A) },
  { id: 'B-10', bank: 'B', low: '-1', high: '0', axis: 'z', X: BANK.B, u0: 4.4, u1: 13.4, lanes: lanes(BANK.B) },
  { id: 'B01', bank: 'B', low: '0', high: '1', axis: 'z', X: BANK.B, u0: 4.4, u1: 13.4, lanes: lanes(BANK.B) },
  { id: 'C34', bank: 'C', low: '3', high: '4', axis: 'z', X: 5.2, u0: 47, u1: 56, lanes: [
    { a: 4.35 - HALF, b: 4.35 + HALF, belt: -1 }, { a: 6.05 - HALF, b: 6.05 + HALF, belt: 1 }] },
  // Outside stairs: hall to the island platforms, and the square to the upper drive.
  { id: 'P23R', low: 'P2', high: '3', axis: 'x', X: 42.2, u0: 33.2, u1: 24.2, lanes: [{ a: 40.6, b: 43.8, belt: 0 }] },
  { id: 'P23L', low: 'P2', high: '3', axis: 'x', X: 42.2, u0: -22.8, u1: -13.8, lanes: [{ a: 40.6, b: 43.8, belt: 0 }] },
  { id: 'P45R', low: 'P4', high: '3', axis: 'x', X: 56.8, u0: 33.2, u1: 24.2, lanes: [{ a: 55.2, b: 58.4, belt: 0 }] },
  { id: 'P45L', low: 'P4', high: '3', axis: 'x', X: 56.8, u0: -22.8, u1: -13.8, lanes: [{ a: 55.2, b: 58.4, belt: 0 }] },
  { id: 'SqL', low: 'out', high: 'out', axis: 'x', X: -15, u0: -22.5, u1: -13.5, lanes: [{ a: -16.6, b: -13.4, belt: 0 }] },
  { id: 'SqR', low: 'out', high: 'out', axis: 'x', X: -15, u0: 34.5, u1: 25.5, lanes: [{ a: -16.6, b: -13.4, belt: 0 }] },
].map((f) => ({ ...f, y0: 0, y1: 0 }))

// The walkable floors. Two floors at the same height that touch are one surface.
export const FLOORS = [
  { level: 'out', y: -RISE, x0: -62, x1: 140, z0: -62, z1: 0 },
  { level: 'out', y: 0, x0: -40, x1: 130, z0: -13.2, z1: 0, terrace: true },
  { level: 'out', y: 0, x0: -13.5, x1: -10.5, z0: -16.8, z1: -13.2, terrace: true },
  { level: 'out', y: 0, x0: 22.5, x1: 25.5, z0: -16.8, z1: -13.2, terrace: true },
  { level: '-1', y: -RISE, x0: -27, x1: 117, z0: 0, z1: 24 },
  { level: '0', y: 0, x0: -27, x1: 117, z0: 0, z1: 24 },
  { level: '1', y: RISE, x0: -27, x1: 117, z0: 0, z1: 24 },
  { level: '3', y: 2 * RISE, x0: -10.8, x1: 21.2, z0: 17.8, z1: 77.8 },
  { level: '3', y: 2 * RISE, x0: 21.2, x1: 24.2, z0: 40.4, z1: 58.6, deck: true },
  { level: '3', y: 2 * RISE, x0: -13.8, x1: -10.8, z0: 40.4, z1: 58.6, deck: true },
  { level: '4', y: 3 * RISE, x0: -10.8, x1: 21.2, z0: 50.7, z1: 69.9 },
  { level: '5', y: 24.7, x0: 0.2, x1: 12.2, z0: 13, z1: 21 },
  { level: '6', y: 28.5, x0: 0.2, x1: 12.2, z0: 13, z1: 21 },
  { level: 'P1', y: RISE, x0: -58, x1: 128, z0: 24, z1: 30.4 },
  { level: 'P2', y: RISE, x0: -58, x1: 128, z0: 38, z1: 41.75 },
  { level: 'P3', y: RISE, x0: -58, x1: 128, z0: 41.75, z1: 45.5 },
  { level: 'P4', y: RISE, x0: -58, x1: 128, z0: 53, z1: 56.75 },
  { level: 'P5', y: RISE, x0: -58, x1: 128, z0: 56.75, z1: 60.5 },
].map((f) => ({ ...f, walls: [], holes: [] }))

// Tracks: centre lines, and the platform each one serves.
export const TRACKS = [{ z: 32.25, p: 'P1' }, { z: 36.1, p: 'P2' }, { z: 47.35, p: 'P3' }, { z: 51.15, p: 'P4' }, { z: 62.35, p: 'P5' }]
export const RAIL = RISE - 1.1

export const levels = {}
export const nodes = []

function level(id, name, at) {
  const own = FLOORS.filter((f) => f.level === id && !f.deck)
  const x = Math.min(...own.map((f) => f.x0)), z = Math.min(...own.map((f) => f.z0))
  levels[id] = { id, name, at, y: own[0].y, x, z, w: Math.max(...own.map((f) => f.x1)) - x, d: Math.max(...own.map((f) => f.z1)) - z, items: [], links: [], bands: [] }
}
// Items. The rectangle is in world units; `dir` is the side the visitor meets:
// 0 the near side, 1 the right, 2 the far side, 3 the left.
function item(id, type, name, [a, b, c, d], dir = 0, more = {}) {
  const n = { id: nodes.length, level: id, type, name, a, b, c, d, dir, to: [], note: '', color: COLOR[type], x: (a + b) / 2, z: (c + d) / 2, ...more }
  nodes.push(n); levels[id].items.push(n)
  return n
}
// The same, given in the units of the drawing.
function drawn(id, type, name, [a, b, c, d], dir, more) {
  const p = PLATES[id]
  return item(id, type, name, [p.ox + a, p.ox + b, p.oz + c * p.depth, p.oz + d * p.depth], dir, more)
}

export const STAIRS = 17.2 // where the doors of the four staircases stand along the halls
const OLD_LINK = 'მიმართულება დასაზუსტებელია'
function cores(id) {
  const ends = id === '-1' ? ['0'] : id === '0' ? ['-1', '1'] : ['0', '3']
  const own = ends.filter((v) => v !== '3')
  // Stairs behind the halls: x, z, the side of the door.
  for (const [i, [a, b, dir]] of [[-8.2, -4.2, 1], [15, 19, 3], [54.5, 58.5, 1], [77.5, 81.5, 3]].entries()) {
    item(id, 'steps', `კიბე ${i + 1}`, [a, b, 16.4, 22.9], dir, { to: ends, note: OLD_LINK, mouth: [a, b, STAIRS - 0.6, STAIRS + 0.6] })
  }
  // The drawing colours the first two lifts blue, the hotel's, on all three floors; the third is grey.
  for (const [i, [a, b, dir]] of [[-8.2, -4.2, 1], [15, 19, 3], [77.5, 81.5, 3]].entries()) {
    const hotel = i < 2
    item(id, hotel ? 'hotel' : 'lift', hotel ? `სასტუმროს ლიფტი ${i + 1}` : 'ლიფტი', [a, b, 12.6, 15.8], dir, { to: hotel ? [...own, '5', '6'] : own })
  }
  item(id, 'red', 'წითელი ლიფტი', [-3.8, -1.4, 18, 20.4], 0, { to: ['-1', '0', '1', '3'].filter((v) => v !== id) })
  if (id !== '1') {
    item(id, 'exit', 'გასასვლელი', [-2.1, 1.1, 0, 0.3], 2, { to: ['out'] })
    item(id, 'gate', 'შესასვლელი', [7.9, 11.1, 0, 0.3], 2, { to: ['out'] })
  }
}

level('-1', 'ოქროს ბირჟა', [9.5, 1.9, -0.22])
drawn('-1', 'gold', 'Gold Market · A', [-25.8, -4.2, 0.1, 15.5], 1, { spot: [-1.6, 8.0, -Math.PI / 2] })
drawn('-1', 'gold', 'Gold Market · B', [15, 58.5, 0.1, 15.5], 3, { spot: [12.4, 7.2, Math.PI / 2] })
drawn('-1', 'tech', 'Elit Electronics', [77.5, 116, 0.1, 15.5], 3, { spot: [73.9, 6.6, Math.PI / 2] })
drawn('-1', 'service', 'აფთიაქი', [-0.4, 6.3, 12.4, 15.7], 0)
drawn('-1', 'service', 'სილამაზის სალონი', [6.5, 12.2, 12.4, 15.7], 0)
drawn('-1', 'service', 'WC', [-7.7, -4.2, 6.5, 8.1], 1)
drawn('-1', 'service', 'ვალუტის გაცვლა', [-7.2, -4.2, 0.8, 3.5], 1)
cores('-1')

level('0', 'მთავარი შესასვლელი', [9.5, 1.9, -0.22])
drawn('0', 'tech', 'Alta', [-25.7, 14.8, 11.1, 15.6], 0, { spot: [2.4, 14.7, 0.0], strip: [-25.7, -8.4, 6.9, 11.1] })
drawn('0', 'tech', 'Beko', [-25.7, -8.4, 0.3, 6.8], 1, { spot: [-6.0, 8.7, -Math.PI / 2] })
drawn('0', 'fashion', 'Ceyo', [-8.3, -4.2, 0.3, 4.9], 1)
drawn('0', 'tech', 'Metromart', [15, 58.5, 0.1, 15.5], 3, { spot: [12.4, 7.2, Math.PI / 2] })
drawn('0', 'service', 'ATM', [13.6, 15, 0.75, 1.75], 3)
drawn('0', 'service', 'WC · A', [58.7, 61.4, 12.6, 15.7], 0)
drawn('0', 'service', 'TBC Bank', [61.6, 73.4, 12.6, 15.7], 0)
drawn('0', 'service', 'ATM · TBC', [72.2, 73.4, 11.9, 12.5], 0)
drawn('0', 'service', 'WC · B', [73.6, 77.3, 12.6, 15.7], 0)
drawn('0', 'tech', 'Kontakt Home', [77.5, 116, 0.1, 15.5], 3, { spot: [73.9, 6.6, Math.PI / 2] })
drawn('0', 'service', 'Madame Coco', [103.3, 116, 0.3, 5.8], 2)
cores('0')

level('1', 'მაღაზიები · P1', [5.2, 14.4, 0])
drawn('1', 'fashion', 'Terranova', [-25.8, -4.2, 0.1, 15.5], 1, { spot: [-0.9, 5.2, -Math.PI / 2] })
drawn('1', 'fashion', 'Penti', [0, 10.6, 1.3, 4.0], 2, { spot: [-2.4, 10.2, 2.24] })
drawn('1', 'service', 'ინფორმაცია', [12.2, 14.6, 9.6, 11.0], 3, { note: 'მდებარეობა დასაზუსტებელია' })
drawn('1', 'service', 'ATM', [13.7, 15, 15.05, 15.75], 3)
drawn('1', 'fashion', 'LC Waikiki', [15, 44.4, 2.1, 15.5], 3, { spot: [12.6, 7.9, Math.PI / 2] })
drawn('1', 'fashion', 'FLO', [44.6, 58.5, 2.1, 15.5], 1, { spot: [62.4, 5.6, -0.85] })
drawn('1', 'service', 'Lotus', [58.8, 77.2, 12.6, 15.7], 0)
drawn('1', 'old', 'ყოფილი re:invent', [77.5, 116, 0.1, 15.5], 3, { note: 'ძველ სივრცეში აღარ არის', spot: [73.4, 5.4, 1.3] })
item('1', 'rail', 'ბაქანი P1', [10.2, 14.8, 23.8, 24.1], 0, { to: ['P1'] })
cores('1')

level('3', 'სალაროები · ბაქნები', [5.2, 26.9, 0])
item('3', 'red', 'წითელი ლიფტი', [-3.8, -1.4, 18, 20.4], 2, { to: ['-1', '0', '1'] })
drawn('3', 'service', 'სალარო · მარცხენა', [-14.4, -9.2, 5.6, 14.4], 1)
drawn('3', 'service', 'სალარო · მარჯვენა', [9.7, 14.9, 5.7, 14.3], 3)
drawn('3', 'service', 'Silknet', [9.7, 14.9, 14.5, 16.4], 3)
for (const x of [-4.35, 4.5]) for (const z of [8.7, 11.4]) drawn('3', 'seat', 'მოსაცდელი', [x - 3.1, x + 3.1, z - 0.6, z + 0.6], 0)
drawn('3', 'fashion', 'FLO', [-5.6, 6.2, 15.9, 21.7], 0)
for (const s of [-1, 1]) {
  const side = s < 0 ? 'მარცხნივ' : 'მარჯვნივ', x = s < 0 ? -10.8 : 21.2, dir = s < 0 ? 1 : 3
  const door = (type, name, z, half, to) => item('3', type, name, [x - 0.2, x + 0.2, z - half, z + half], dir, { to })
  door('rail', `P2 · P3 ${side}`, 42.2, 1.6, ['P2', 'P3'])
  door('rail', `P4 · P5 ${side}`, 46.5, 1.6, ['P4', 'P5'])
  door('gate', `შესასვლელი ${side}`, s < 0 ? 65.9 : 70.1, 1.1, ['out'])
  door('exit', `გასასვლელი ${side}`, s < 0 ? 69.5 : 66.0, 1.1, ['out'])
}
drawn('3', 'service', 'Biblusi', [-14.4, -3.3, 25.3, 28.2], 0)
drawn('3', 'service', 'ATM', [-5.6, -4.2, 24.5, 25.2], 0)
drawn('3', 'tech', 'Zoommer', [-14.4, -3.3, 28.2, 39.2], 1)
drawn('3', 'old', 'ყოფილი Vestel', [4.2, 14.9, 27.1, 33.2], 3, { note: 'ცენტრში აღარ არის' })
drawn('3', 'old', 'Manamo · ძველი ადგილი', [4.2, 14.9, 33.4, 39.6], 3, { note: 'ახალი ადგილი დასაზუსტებელია' })
drawn('3', 'tech', 'Megatechnica', [-14.4, 15, 44.4, 49.8], 0)

level('4', 'კვების სივრცე', [5.2, 57.6, 0])
drawn('4', 'food', 'Central Food Station', [-11.6, 11.8, 4.6, 15.9], 0, { spot: [2.0, 58.4, -0.1] })
drawn('4', 'service', 'WC', [6, 11.8, 13, 15.8], 0)

for (const id of ['5', '6']) {
  level(id, 'Hotel Tbilisi Central', [6.2, 14.6, 0])
  item(id, 'hotel', 'Hotel Tbilisi Central', [3.2, 9.2, 19.6, 21], 0, { to: ['-1', '0', '1'], note: 'მხოლოდ სართულის ნიშანი' })
}
for (const [i, z] of [[1, 24], [2, 38], [3, 45.5], [4, 53], [5, 60.5]]) {
  const id = `P${i}`, odd = i % 2, far = i === 1 ? 30.4 : z
  level(id, `ბაქანი P${i}`, i === 1 ? [12.4, 26.4, 1.05] : [16.4, i % 2 ? z - 2 : z + 2, 1.1])
  item(id, 'rail', 'დარბაზში დაბრუნება', i === 1 ? [10.2, 14.8, 24, 24.3] : odd ? [31.5, 33.4, z - 3.6, z - 1.7] : [31.5, 33.4, z + 1.7, z + 3.7], i === 1 ? 2 : 1, { to: [i === 1 ? '1' : '3'] })
  const t = TRACKS[i - 1].z
  item(id, 'train', id, [-49, 50, t - 1.5, t + 1.5], t > far - 0.1 ? 0 : 2)
}
level('out', 'მოედანი', [5.2, -46, 0])
item('out', 'gate', 'შესასვლელი · რუკა 0', [7.9, 11.1, -0.3, 0], 0, { to: ['0'], y: 0 })
item('out', 'gate', 'ოქროს ბირჟა · რუკა −1', [7.9, 11.1, -0.2, 0], 0, { to: ['-1'], y: -RISE })

// Heights, landings and list entries of the flights.
const yOf = (id) => (id === 'out' ? -RISE : FLOORS.find((f) => f.level === id).y)
for (const f of FLIGHTS) {
  f.y0 = yOf(f.low); f.y1 = f.high === 'out' ? 0 : yOf(f.high)
  f.sign = Math.sign(f.u1 - f.u0); f.ends = []
  if (f.axis !== 'z') continue
  for (const id of [f.low, f.high]) {
    const up = id === f.low, dest = up ? f.high : f.low
    const lane = f.lanes.find((l) => l.belt === (up ? 1 : -1))
    const n = item(id, 'ride', `ესკალატორი ${f.bank} · ${up ? 'ასვლა' : 'ჩასვლა'} ${dest}`, [f.lanes[0].a, f.lanes.at(-1).b, Math.min(f.u0, f.u1), Math.max(f.u0, f.u1)], up ? 0 : 2, { to: [dest], note: 'პირობითი კავშირი', run: f, bank: f.bank, up, lane })
    n.near = up ? f.u0 : f.u1; n.far = up ? f.u1 : f.u0; n.heading = Math.sign(n.far - n.near); n.x = (lane.a + lane.b) / 2
    f.ends.push(n); levels[id].links.push(n)
  }
}

export const stationPlan = { levels, nodes, flights: FLIGHTS, floors: FLOORS, rise: RISE, palette: COLOR }
