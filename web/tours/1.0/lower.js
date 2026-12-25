// The three lower floors: the gold market (-1), the entrance floor (0) and the shops at platform
// height (1), with their two halls, A and B. Positions come from plan.js; what a shop looks like
// inside comes from the project's own photographs of 2017 and is a likeness, not an inventory.
import { FLIGHTS, STAIRS } from './plan.js'
import { random } from './kit.js'
import { Y, CLEAR, WINGS, solid, stand, wall, balustrade, flight, liftDoor, serviceDoor, lamps, room, front } from './shell.js'
import * as P from './props.js'

export const VOID = { A: [-1.2, 11.6, 7.6, 13.4], B: [60.9, 73.3, 7.6, 13.4] }
const SKY = { A: [-2.2, 13, 1.5, 9], B: [60.5, 75.5, 3, 17] }
const run = (id) => FLIGHTS.find((f) => f.id === id)

function hallFloor(k, level, wing, holes = [], z1 = 24) {
  const [a, b] = WINGS[wing], y = Y[level]
  k.sheet(a, 0, b, z1, y, true, 'granite', { light: 9 }, holes)
  // Dark granite bands, as in the photographs: along the walls and across the hall.
  const strip = (p, q, r, s) => k.sheet(p, r, q, s, y + 0.004, true, 'graniteDark', { light: 5 }, holes)
  strip(a + 0.55, a + 0.85, 0.2, z1 - 0.2); strip(b - 0.85, b - 0.55, 0.2, z1 - 0.2)
  for (const z of [3.1, 14.7]) if (z < z1) strip(a + 0.85, b - 0.85, z, z + 0.3)
}
function voidEdge(k, [a, b, c, d], y0, y1) {
  const o = { light: 4 }
  k.quad([a, y0, d], [a, y0, c], [a, y1, c], [a, y1, d], 'plaster', o); k.quad([b, y0, c], [b, y0, d], [b, y1, d], [b, y1, c], 'plaster', o); k.quad([a, y0, c], [b, y0, c], [b, y1, c], [a, y1, c], 'plaster', o); k.quad([b, y0, d], [a, y0, d], [a, y1, d], [b, y1, d], 'plaster', o)
  // a steel lip at the top
  for (const [p, q, r, s] of [[a, a + 0.05, c, d], [b - 0.05, b, c, d], [a, b, c, c + 0.05], [a, b, d - 0.05, d]]) k.box(p, y1 - 0.16, r, q, y1 + 0.006, s, 'steel', { tint: 'c5c8ca' })
}
function voidRail(k, level, V, X) {
  const [a, b, c, d] = V; solid(level, a, b, c, d - 0.36)
  balustrade(k, level, [[X - 4.05, d], [a, d], [a, c], [b, c], [b, d], [X + 4.05, d]])
}
// What every one of the lower halls has on its two side walls: lift, stairs, small things.
function cores(k, level, wing) {
  const [a, b] = WINGS[wing]
  if (wing === 'A') { liftDoor(k, level, a, 14.2, 1, { name: 'liftHotel', tint: '6fa9cf', frame: '2f7fb4' }); liftDoor(k, level, b, 14.2, 3, { name: 'liftHotel', tint: '6fa9cf', frame: '2f7fb4' }) } else liftDoor(k, level, b, 14.2, 3, { name: 'lift' })
  serviceDoor(k, level, a, STAIRS, 1, { name: 'stairs', glass: true, w: 1.2 }); serviceDoor(k, level, b, STAIRS, 3, { name: 'stairs', glass: true, w: 1.2 })
  if (wing === 'B' || level !== '1') stand(k, level, a + 0.02, wing === 'A' ? 12.6 : 18.3, 1, 0, 0, () => P.extinguisher(k)); stand(k, level, b - 0.02, 18.3, 3, 0, 0, () => P.extinguisher(k))
}
function redLift(k, level, z1 = 24, top = CLEAR) {
  const y = Y[level]; k.box(-4.2, y, 18, -1.3, y + top, z1, 'satin', { tint: 'b3202f', skip: 'xyYZ', light: 6 }); solid(level, -4.2, -1.3, 18, z1)
  liftDoor(k, level, -2.75, 18, 0, { name: 'liftRed', tint: 'c62a39', frame: 'a81a29', wide: 2.6 })
}
const plants = (k, level, list) => { const r = random(41); for (const [x, z, h] of list) stand(k, level, x, z, 0, 0.6, 0.6, () => P.plant(k, r, { h })) }
const bins = (k, level, list) => { for (const [x, z] of list) stand(k, level, x, z, 0, 0.36, 0.36, () => P.bin(k)) }
const hang = (k, name, x, y, z, w, dirs = [0, 2], drop = 0.5) => { const h = w / k.aspect(name); k.box(x - w / 2, y - h, z - 0.05, x + w / 2, y, z + 0.05, 'satin', { tint: '1d2a35' }); for (const d of dirs) k.sign(name, x, y - h, z + (d === 0 ? -0.053 : 0.053), w, h, d, { glow: 0.55 }); for (const s of [-1, 1]) k.box(x + s * w * 0.4 - 0.01, y, z - 0.01, x + s * w * 0.4 + 0.01, y + drop, z + 0.01, 'steel', { skip: 'yY' }) }

// ---- floor -1
function gold(k) {
  const L = '-1', y = Y[L], c = y + CLEAR
  for (const wing of ['A', 'B']) {
    const [a, b] = WINGS[wing], V = VOID[wing], X = wing === 'A' ? 5.2 : 67.1
    k.zone(`L-1${wing === 'A' ? 'W' : 'E'}`); hallFloor(k, L, wing); k.sheet(a, 0, b, 24, c, false, 'panel', { light: 4 }, [V]); voidEdge(k, V, c, 0)
    lamps(k, a + 0.6, b - 0.6, 0.6, 23.6, c, { sx: 2.4, sz: 2.4, skip: [V, ...(wing === 'A' ? [[-4.2, 15, 18, 24]] : [])] })
    flight(k, run(`${wing}-10`), { closed: 'all', ad: 'elitRed' });
    cores(k, L, wing); k.probe(`L-1${wing === 'A' ? 'W' : 'E'}`, X, y + 1.9, wing === 'A' ? 15.6 : 16.5, [[a, y, 0], [b, c, wing === 'A' ? 18.6 : 24]])
  }
  k.zone('L-1W')
  const O = { y0: y, y1: c }
  wall(k, L, 'z', -4.2, 0, 24, O.y0, O.y1, { side: -1, open: [[1.2, 5.2, y + 2.3, y + 1.05], [5.7, 9.4, y + 2.95]] })
  front(k, L, 'z', -4.2, 5.7, 9.4, 1, { sign: 'gold', h: 2.6, band: 0.6, board: '24160f', frame: '4a3527' })
  k.sign('exchange', -4.17, y + 2.5, 3.2, 3.0, 0.586, 1, { glow: 0.7 }); k.box(-4.5, y + 1.05, 1.2, -3.95, y + 1.1, 5.2, 'graniteDark'); solid(L, -4.5, -3.95, 1.2, 5.2); k.glass([-4.35, y + 1.1, 1.2], [-4.35, y + 1.1, 5.2], [-4.35, y + 2.3, 5.2], [-4.35, y + 2.3, 1.2])
  room(k, L, [-7.2, -4.5, 0.4, 5.4], { h: 2.9, floor: 'tileBeige', faces: 'zZx', wallMat: 'satin', tint: 'e8e3d8', lampOpt: { sx: 1.5, sz: 2.4 } }); k.at(-6.9, y, 3, YAW1, () => P.shelfWall(k, 'pack2', 4, 2.2, { rows: 3, bay: 1, light: false })); k.at(-5.1, y, 3.2, YAW1, () => { k.block(0, 0, 0, 3.8, 1.04, 0.5, 'oakWood', { tint: 'a58a6a' }); for (const x of [-1, 1]) { k.block(x - 0.35, 1.04, 0, 0.3, 0.02, 0.22, 'satin', { tint: '1b1e21' }); k.box(x - 0.6, 1.1, 0.03, x - 0.1, 1.42, 0.06, 'gloss', { tint: '15171a' }); k.block(x + 0.35, 1.04, 0, 0.34, 0.16, 0.26, 'satin', { tint: 'c9ccce' }) } })
  k.box(-4.42, y + 1.9, 1.35, -4.38, y + 2.25, 5.05, 'satin', { tint: '1d3f77', light: 3 })
  serviceDoor(k, L, -4.2, 10.9, 1, { name: 'wc', w: 0.95 })
  wall(k, L, 'z', 15, 0, 24, O.y0, O.y1, { side: 1, open: [[0.7, 12.2, y + 2.95]] }); front(k, L, 'z', 15, 0.7, 12.2, 3, { sign: 'gold', h: 2.6, band: 0.72, board: '24160f', frame: '4a3527' })
  wall(k, L, 'x', 24, -4.2, 15, O.y0, O.y1, { side: 1 })
  wall(k, L, 'x', 18.6, -1.3, 15, O.y0, O.y1, { side: 1, t: 0.15, open: [[-0.1, 6.1, y + 2.9], [6.7, 12, y + 2.9]] }); redLift(k, L)
  front(k, L, 'x', 18.6, -0.1, 6.1, 0, { sign: 'pharmacy', h: 2.5, band: 0.75, board: '137a4b', entrance: [2.2, 4.0] }); front(k, L, 'x', 18.6, 6.7, 12, 0, { sign: 'beauty', h: 2.5, band: 0.75, board: 'ece6e1', entrance: [8.4, 10] })
  const r = random(3)
  room(k, L, [-0.3, 6.35, 18.75, 23.7], { h: 3, window: [-0.1, 6.1, 2.9], floor: 'tileLight', lampOpt: { sx: 1.8, sz: 1.8 } }); k.at(3, y, 23.68, 0, () => P.shelfWall(k, 'medicine', 6.3, 2.4, { rows: 6, bay: 1.3 })); stand(k, L, 3, 21.9, 0, 3.4, 0.6, () => P.counter(k, { len: 3.4, d: 0.6, tint: 'e7f1ec' })); k.at(-0.28, y, 21, -Math.PI / 2, () => P.shelfWall(k, 'medicine', 3, 2.2, { rows: 6, bay: 1.5 }))
  solid(L, -0.3, 6.35, 23.25, 23.7); solid(L, -0.3, 0.15, 19.4, 22.6); solid(L, 6.5, 12.25, 23.3, 23.7); room(k, L, [6.5, 12.25, 18.75, 23.7], { h: 3, window: [6.7, 12, 2.9], floor: 'tileBeige', tint: 'f3e9e4', lampOpt: { sx: 1.8, sz: 1.8 } }); for (const x of [7.7, 9.3, 10.9]) { k.at(x, y, 23.66, 0, () => { k.box(-0.42, 0.95, -0.03, 0.42, 2.1, 0, 'chrome', { tint: 'dfe6ea' }); k.box(-0.5, 0.78, -0.35, 0.5, 0.82, 0, 'darkWood') }); stand(k, L, x, 22.6, 0, 0.6, 0.6, () => { k.cyl(0, 0, 0, 0.26, 0.03, 'chrome', 14); k.cyl(0, 0.03, 0, 0.035, 0.42, 'chrome', 8); k.box(-0.27, 0.45, -0.25, 0.27, 0.55, 0.24, 'satin', { tint: '1e2023' }); k.box(-0.25, 0.55, -0.26, 0.25, 1.05, -0.17, 'satin', { tint: '1e2023' }) }) }
  hang(k, 'wayMain', 5.2, y + 3.55, 2.4, 3.2, [0], 0.25); bins(k, L, [[-3.8, 0.8], [14.6, 0.5], [-3.8, 12.3]]); plants(k, L, [[14.4, 17.4, 1.3], [14.45, 12.7, 1.2]])
  stand(k, L, 13.6, 18.3, 0, 0, 0, () => k.sign('planBoard', 0, 1.0, 0.27, 1.8, 1.2, 0, { glow: 0.3 }))
  // Gold market A and B: rows of glass cases under a plain ceiling with pipes.
  const market = (zone, box, cut, rows, seed) => {
    k.zone(zone); const q = random(seed), [a, b, z0, z1] = box
    room(k, L, box, { h: 3.7, floor: 'granite', ceil: 'plaster', ceilTint: 'e9e4da', wallMat: 'plaster', tint: 'e6dcc9', faces: 'zZ', cut, lampOpt: { sx: 3, sz: 3, power: 30, tint: 'ffe9c8' } })
    for (const z of [z0 + 5.5, z0 + 17]) { k.tube([[a, y + 3.35, z], [b, y + 3.35, z]], 0.16, 'steel', 10, { tint: 'c9ccce' }); for (let x = a + 3; x < b - 1; x += 6) k.box(x - 0.2, y + 3.1, z - 0.2, x + 0.2, y + 3.3, z + 0.2, 'steel', { tint: 'b4b7b9' }) }
    k.tube([[a, y + 3.5, z0 + 11.4], [b, y + 3.5, z0 + 11.4]], 0.05, 'satin', 7, { tint: 'c0392b' })
    for (const [z, dir] of rows) for (let x = a + 2.2; x < b - 1.6; x += 4.2) { if (cut.some(([p, r2, s, t]) => x > p - 1.4 && x < r2 + 1.4 && z > s - 1 && z < t + 1)) continue; const wood = q() < 0.6 ? 'darkWood' : 'oakWood'; stand(k, L, x, z, dir, 2.6, 0.62, () => P.jewelCase(k, q, { len: 2.6, wood })); if (q() < 0.4) stand(k, L, x + 1.75, z, 0, 0.5, 0.5, () => P.jewelTower(k, q, { w: 0.5, h: 1.95 })) }
  }
  market('L-1W', [-26.7, -4.5, 0.3, 23.7], [[-8.2, -4.5, 12.4, 23.1], [-7.4, -4.5, 0.3, 5.5], [-7.8, -4.5, 9.6, 12.4]], [[2.2, 2], [4.6, 0], [10.2, 2], [12.4, 0], [18, 2], [20.4, 0]], 11)
  wall(k, L, 'z', -26.7, 0, 24, O.y0, O.y1, { side: -1, mat: 'plaster', tint: 'e6dcc9', skirt: false })
  market('L-1M', [15.3, 58.2, 0.3, 23.7], [[15.3, 19.2, 12.4, 23.1], [54.3, 58.2, 16.2, 23.1]], [[2.2, 2], [4.6, 0], [9.6, 2], [12, 0], [17.4, 2], [19.8, 0], [22.9, 0]], 12); k.probe('L-1M', 37, y + 2, 7.4, [[15, y, 0], [58, y + 3.7, 24]])
  // Hall B
  k.zone('L-1E')
  wall(k, L, 'z', 58.5, 0, 24, O.y0, O.y1, { side: -1, open: [[0.7, 15.6, y + 2.95]] }); front(k, L, 'z', 58.5, 0.7, 15.6, 1, { sign: 'gold', h: 2.6, band: 0.72, board: '24160f', frame: '4a3527' })
  wall(k, L, 'z', 77.5, 0, 24, O.y0, O.y1, { side: 1, open: [[0.7, 12.2, y + 3.0]] }); front(k, L, 'z', 77.5, 0.7, 12.2, 3, { sign: 'elit', h: 2.7, band: 0.95, entrance: [4.6, 8.6] })
  wall(k, L, 'x', 24, 58.5, 77.5, O.y0, O.y1, { side: 1 }); for (const [x, n] of [[62, 'tcPoster'], [66.4, 'planBoard'], [71.2, 'tcPoster']]) { const A = k.aspect(n), h = n === 'planBoard' ? 1.5 : 2; k.box(x - (h * A) / 2 - 0.05, y + 0.75, 23.95, x + (h * A) / 2 + 0.05, y + 0.85 + h, 24, 'steel', { skip: 'Z' }); k.sign(n, x, y + 0.8, 23.945, h * A, h, 0, { glow: 0.35 }) }
  for (const x of [62.6, 71.6]) stand(k, L, x, 20.6, 0, 2.3, 0.9, () => P.seats(k, 4, { both: false })); plants(k, L, [[59.2, 23.2, 1.5], [76.8, 23.2, 1.5]]); bins(k, L, [[59, 17.6], [77.1, 13]]); hang(k, 'wayShops', 67.1, y + 3.55, 2.4, 3, [0], 0.25)
  electronics(k, L, [77.8, 116.7, 0.3, 23.7], [[77.8, 81.7, 12.4, 23.1]], 'L-1E', 21, { floorMat: 'tileLight', accent: 'c41f2a', head: 'elitRed' })
}
const YAW1 = -Math.PI / 2, YAW3 = Math.PI / 2

// An electronics store: televisions on the far walls, white goods in rows, laptops near the door.
function electronics(k, L, box, cut, zone, seed, { floorMat = 'tileLight', accent = 'd9243c', head = 'kontaktRed', dark = false, gate } = {}) {
  // `gate`: [from, to, height] of a doorway in the wall on the right, where the televisions would hang.
  k.zone(zone); const q = random(seed), [a, b, c, d] = box, y = Y[L], [t0, t1] = gate ? (gate[0] - c > d - gate[1] ? [c, gate[0] - 0.3] : [gate[1] + 0.3, d]) : [c, d]
  room(k, L, box, { h: 3.5, floor: floorMat, ceil: dark ? 'satin' : 'mineral', ceilTint: dark ? '1c1e20' : undefined, tint: 'f0f0ee', cut, faces: gate ? 'zZ' : 'zZX', lampOpt: { sx: 3, sz: 3, panel: [1.2, 0.3], power: 7.5, tint: 'fff8ee' } })
  if (gate) for (const [p, s, u] of [[c, gate[0], 0], [gate[1], d, 0], [gate[0], gate[1], gate[2]]]) if (s - p > 0.02) k.quad([b, y + u, p], [b, y + u, s], [b, y + 3.5, s], [b, y + 3.5, p], 'plaster', { light: 5, tint: 'f0f0ee' })
  k.at(b - 0.02, y, (t0 + t1) / 2, YAW3, () => P.tvWall(k, t1 - t0 - 0.4, 3.4, q, { head })); solid(L, b - 0.5, b, t0, t1)
  k.at((a + b) / 2 + 3, y, d - 0.02, 0, () => P.shelfWall(k, 'shelfGoods', b - a - 9, 2.3, { rows: 4, bay: 2 })); solid(L, a + 7.4, b, d - 0.4, d)
  k.box(a + 8, y + 2.5, d - 0.5, b - 1, y + 3.1, d - 0.45, 'satin', { tint: accent, light: 4 })
  for (let z = c + 2.0, r = 0; z < d - 2.4; z += 3.0, r++) for (let x = a + 5.4; x < b - 3; x += 5.2) {
    if (cut.some(([p, s, t, u]) => x > p - 3 && x < s + 3 && z > t - 1.4 && z < u + 1.2)) continue
    const kind = (r + Math.floor(x / 9)) % 5, face = r % 2 ? 2 : 0
    if (kind === 0) stand(k, L, x, z, face, 3.84, 1.25, () => { k.at(0, 0, -0.31, 0, () => P.appliances(k, q, 6)); k.at(0, 0, 0.31, Math.PI, () => P.appliances(k, q, 6)) })
    else if (kind === 1) stand(k, L, x, z, face, 3.5, 0.7, () => P.appliances(k, q, 5, { kind: 'fridge', w: 0.66, h: 1.85, d: 0.66, step: 0.7, plinth: 0.06 }))
    else if (kind === 2) stand(k, L, x, z, face, 3.0, 1.0, () => P.laptopTable(k, q, { w: 3.0 }))
    else if (kind === 3) stand(k, L, x, z, face, 3.2, 0.8, () => P.gondola(k, q, { len: 3.2, edge: accent }))
    else { stand(k, L, x - 1, z, face, 1.5, 0.5, () => P.tvStand(k, q)); stand(k, L, x + 1, z, face, 1.5, 0.5, () => P.tvStand(k, q, { tint: accent })) }
  }
}
// A clothes shop: racks, folding tables, mannequins by the door, full walls behind.
function clothes(k, L, box, cut, zone, seed, { set = 'casual', floorMat = 'tileBeige', h = 3.7, walls = 'zZX', from, tint = 'f1ede6', ceilMat = 'mineral', kinds = ['shirt', 'tee', 'jacket', 'dress', 'trousers'], sx = 2.6, sz = 2.3, lamp = {} } = {}) {
  k.zone(zone); const q = random(seed), [a, b, c, d] = box, y = Y[L]
  room(k, L, box, { h, floor: floorMat, ceil: ceilMat, tint, cut, faces: walls, lampOpt: { sx: 2.4, sz: 2.4, power: 40, tint: 'fff0dc', ...lamp } })
  const free = (x, z, w = 1.2) => !cut.some(([p, r, s, t]) => x > p - w && x < r + w && z > s - 0.9 && z < t + 0.9)
  const cw = (x, z, yaw, len) => k.at(x, y, z, yaw, () => P.clothesWall(k, len, h - 0.5, q, { set }))
  const near = cut.filter((v) => v[2] <= c + 0.1), far = cut.filter((v) => v[3] >= d - 1)
  if (walls.includes('z')) cw((a + b) / 2, c + 0.02, Math.PI, b - a - 0.6); if (walls.includes('Z')) { const p = Math.max(a, ...far.filter((v) => v[0] <= a + 0.1).map((v) => v[1])), r = Math.min(b, ...far.filter((v) => v[1] >= b - 0.1).map((v) => v[0])); cw((p + r) / 2, d - 0.02, 0, r - p - 0.6) }
  if (walls.includes('X')) cw(b - 0.02, (c + d) / 2, YAW3, d - c - 1); if (walls.includes('x')) cw(a + 0.02, (c + d) / 2, YAW1, d - c - 1)
  for (const s of [[a, b, c, c + 0.5], [a, b, d - 0.5, d], ...(walls.includes('X') ? [[b - 0.5, b, c, d]] : []), ...(walls.includes('x') ? [[a, a + 0.5, c, d]] : [])]) solid(L, ...s)
  const door = from ?? (walls.includes('X') ? 'left' : 'right')
  let r = 0
  for (let z = c + 2.1; z < d - 1.6; z += sz, r++) for (let x = a + 2.4; x < b - 1.6; x += sx) {
    const X = door === 'left' ? x : b - (x - a); if (!free(X, z)) continue
    const deep = door === 'left' ? X - a : b - X, v = q()
    if (deep < 3.2) { if (r % 2 === 0) stand(k, L, X, z, 0, 1.5, 0.9, () => P.foldTable(k, q, { set })); else if (v < 0.7) stand(k, L, X, z, 0, 0.7, 0.5, () => k.at(0, 0, 0, door === 'left' ? YAW3 : YAW1, () => P.mannequin(k, q, { set, skirt: q() < 0.4 }))) } else if (v < 0.78) { const kind = kinds[(q() * kinds.length) | 0]; stand(k, L, X, z, 0, 1.6, 0.5, () => P.rack(k, q, { len: 1.6, set, kind })) } else if (v < 0.92) stand(k, L, X, z, 0, 1.5, 0.9, () => P.foldTable(k, q, { set })); else stand(k, L, X, z, 0, 0.6, 0.5, () => P.mannequin(k, q, { set, skirt: q() < 0.4 }))
  }
}
function shoes(k, L, box, cut, zone, seed, { from = 'right', floorMat = 'tileBeige', h = 3.5 } = {}) {
  k.zone(zone); const q = random(seed), [a, b, c, d] = box, y = Y[L]
  room(k, L, box, { h, floor: floorMat, tint: 'efe6d8', cut, faces: from === 'right' ? 'zZx' : 'zZX', lampOpt: { sx: 2.2, sz: 2.2, power: 36, tint: 'ffe6c4' } })
  k.at((a + b) / 2, y, c + 0.02, Math.PI, () => P.shoeWall(k, b - a - 0.6, 2.5, q)); if (from === 'right') k.at(a + 0.02, y, (c + d) / 2, YAW1, () => P.shoeWall(k, d - c - 1.2, 2.5, q)); else k.at(b - 0.02, y, (c + d) / 2, YAW3, () => P.shoeWall(k, d - c - 1.2, 2.5, q))
  solid(L, a, b, c, c + 0.45); solid(L, from === 'right' ? a : b - 0.45, from === 'right' ? a + 0.45 : b, c, d)
  if (d - c > 6) for (let z = c + 2.4; z < d - 1.4; z += 2.3) for (let x = a + 2.4; x < b - 1.8; x += 3.6) { if (cut.some(([p, r, s, t]) => x > p - 1.4 && x < r + 1.4 && z > s - 0.9 && z < t + 0.9)) continue; stand(k, L, x, z, 0, 2.2, 0.9, () => P.shoeTable(k, q)) }
}

// ---- floor 0
function entrance(k) {
  const L = '0', y = 0, c = CLEAR
  for (const wing of ['A', 'B']) {
    const [a, b] = WINGS[wing], V = VOID[wing], X = wing === 'A' ? 5.2 : 67.1, W = wing === 'A' ? 'W' : 'E'
    k.zone('L0' + W); hallFloor(k, L, wing, wing === 'A' ? [V, [-1.2, 12.95, 16.7, 24], [12.95, 15, 18.5, 24]] : [V], wing === 'A' ? 24 : 18.9); k.sheet(a, 0, b, wing === 'A' ? 24 : 18.9, c, false, 'panel', { light: 4 }, [V]); voidEdge(k, V, c, Y[1])
    lamps(k, a + 0.6, b - 0.6, 0.6, wing === 'A' ? 16.4 : 18.6, c, { skip: [V] }); flight(k, run(`${wing}01`), { ad: 'elitRed' }); voidRail(k, L, V, X)
    cores(k, L, wing); k.probe('L0' + W, X, 2, wing === 'A' ? 15.2 : 16.2, [[a, 0, 0], [b, c, wing === 'A' ? 16.6 : 18.9]])
  }
  k.zone('L0W'); const O = [y, c]
  wall(k, L, 'z', -4.2, 0, 24, ...O, { side: -1, open: [[0.7, 7.1, 3], [7.7, 12.2, 3.2]] }); front(k, L, 'z', -4.2, 0.7, 7.1, 1, { sign: 'ceyo', h: 2.7, band: 0.9, entrance: [2.6, 5.2] })
  shoes(k, L, [-8.3, -4.5, 0.4, 7.35], [], 'L0W', 31, { h: 3.3 })
  // the passage to Beko and Alta
  room(k, L, [-8.4, -4.5, 7.5, 12.4], { h: 3.3, floor: 'granite', faces: 'zZ', wallMat: 'stone', lampOpt: { sx: 1.9, sz: 1.9 } }); k.sign('alta', -4.17, 3.26, 11.05, 2.1, 0.31, 1, { glow: 0.7 }); k.sign('beko', -4.17, 3.24, 8.9, 1.25, 0.36, 1, { glow: 0.7 })
  wall(k, L, 'z', -8.4, 0, 24, ...O, { side: -1, t: 0.15, open: [[7.75, 10.05, 2.6], [10.55, 12.25, 2.6]] }); k.sign('beko', -8.37, 2.66, 8.9, 2.0, 0.57, 1, { glow: 0.8 }); k.sign('alta', -8.37, 2.72, 11.4, 1.7, 0.25, 1, { glow: 0.8 })
  electronics(k, L, [-26.7, -8.55, 0.3, 10.2], [], 'L0W', 32, { accent: '0b6cb0', head: 'beko', gate: [7.75, 10.05, 2.6] })
  k.at(-26.68, y, 5.2, YAW1, () => P.shelfWall(k, 'shelfGoods', 9, 2.4, { rows: 4, bay: 2 })); solid(L, -26.7, -26.2, 0.3, 23.7); k.quad([-26.7, 0, 10.2], [-26.7, 0, 0.3], [-26.7, 3.5, 0.3], [-26.7, 3.5, 10.2], 'plaster', { light: 5 }); k.sign('beko', -26.62, 2.55, 5.2, 2.6, 0.745, 1, { glow: 0.6 })
  wall(k, L, 'x', 10.35, -26.7, -8.4, ...O, { side: 1, t: 0.1, mat: 'plaster', skirt: false })
  electronics(k, L, [-26.7, -8.55, 10.5, 23.7], [], 'L0W', 33, { accent: '5b2d8e', head: 'altaPanel', gate: [10.55, 12.25, 2.6] }); k.quad([-26.7, 0, 23.7], [-26.7, 0, 10.5], [-26.7, 3.5, 10.5], [-26.7, 3.5, 23.7], 'plaster', { light: 5 }); k.at(-26.68, y, 17, YAW1, () => P.shelfWall(k, 'shelfGoods', 11, 2.4, { rows: 4, bay: 2 }))
  // Alta behind the escalators
  k.zone('L0W'); wall(k, L, 'x', 16.65, -1.2, 13.1, ...O, { side: 1, t: 0.15, open: [[-0.9, 12.8, 3]] }); wall(k, L, 'z', 13.1, 16.65, 18.6, ...O, { side: -1, t: 0.15 }); wall(k, L, 'x', 18.45, 13.1, 15, ...O, { side: 1, t: 0.15 }); front(k, L, 'x', 16.65, -0.9, 12.8, 0, { sign: 'alta', h: 2.7, band: 0.95, entrance: [2.6, 9.2] }); wall(k, L, 'z', -1.2, 16.65, 24, ...O, { side: 1, t: 0.15 })
  k.quad([14.9, y, 18.6], [14.9, y, 23.7], [14.9, y + 3.4, 23.7], [14.9, y + 3.4, 18.6], 'plaster', { light: 5, tint: 'f2f0ee' })
  room(k, L, [-1.05, 14.9, 16.8, 23.7], { h: 3.4, floor: 'tileLight', tint: 'f2f0ee', faces: 'Zx', gone: [[12.95, 14.9, 16.8, 18.6]], lampOpt: { panel: [1.2, 0.3], power: 7.5, sx: 2.6, sz: 2.2, tint: 'fff8ee' } })
  { const q = random(34); k.at(6.9, y, 23.68, 0, () => P.tvWall(k, 14.6, 3.3, q, { tint: 'ecebee' })); solid(L, -1, 14.9, 23.2, 23.7); for (const [x, z, f] of [[1.4, 21.4, 'l'], [5.2, 21.4, 'w'], [9.6, 21.4, 'l'], [13, 21.4, 'f'], [1.0, 18.8, 'g'], [10.4, 18.8, 'w']]) { if (f === 'l') stand(k, L, x, z, 0, 2.6, 1, () => P.laptopTable(k, q, { w: 2.6 })); if (f === 'w') stand(k, L, x, z, 0, 3.2, 0.62, () => P.appliances(k, q, 5)); if (f === 'f') stand(k, L, x, z, 0, 2.1, 0.7, () => P.appliances(k, q, 3, { kind: 'fridge', w: 0.66, h: 1.85, d: 0.66, step: 0.7, plinth: 0.05 })); if (f === 'g') stand(k, L, x, z, 0, 2.4, 0.8, () => P.gondola(k, q, { len: 2.4, edge: '5b2d8e' })) } stand(k, L, 14.1, 19.8, 3, 1.6, 0.6, () => P.counter(k, { len: 1.6, tint: 'c91f2a', d: 0.6 })) }
  redLift(k, L); wall(k, L, 'x', 24, -4.2, -1.2, ...O, { side: 1 })
  // Metromart, walked through from hall to hall
  wall(k, L, 'z', 15, 0, 24, ...O, { side: 1, open: [[2.9, 12.2, 3]] }); front(k, L, 'z', 15, 2.9, 12.2, 3, { sign: 'metromart', h: 2.7, band: 0.95, board: '14722d', frame: '1d8a3a', entrance: [5, 10.2] })
  k.sign('metroPanel', 14.96, 0.5, 11.1, 1.3, 1.95, 3, { glow: 0.3 }); stand(k, L, 14.6, 1.85, 3, 0.86, 0.66, () => P.atm(k))
  bins(k, L, [[-3.8, 0.4], [14.5, 12.9]]); plants(k, L, [[-3.75, 12.7, 1.3]]); hang(k, 'wayMain', 5.2, c - 0.2, 2.6, 3.2, [0], 0.2); hang(k, 'wayDoors', 5.2, c - 0.2, 14.9, 2.4, [2], 0.2)
  k.zone('L0M'); const box = [15.3, 58.2, 0.3, 23.7], cut = [[15.3, 19.2, 12.4, 23.1], [54.3, 58.2, 16.2, 23.1]], q = random(35)
  room(k, L, box, { h: 3.6, floor: 'tileLight', ceil: 'satin', ceilTint: '2a2d2f', tint: 'eef1ec', faces: 'zZ', cut, lampOpt: { sx: 2.8, sz: 2.8, panel: [1.5, 0.16], power: 12, tint: 'fbfff6' } })
  for (const z of [6, 17.5]) { k.tube([[15.5, 3.3, z], [58, 3.3, z]], 0.17, 'steel', 10, { tint: 'c9ccce' }); for (let x = 18; x < 57; x += 5) k.cyl(x, 3.05, z, 0.15, 0.14, 'steel', 12, { caps: 'both' }) }
  k.at(36.8, y, 23.68, 0, () => P.shelfWall(k, 'shelfGoods', 34, 2.5, { rows: 4, bay: 2 })); k.at(36.8, y, 0.32, Math.PI, () => P.tvWall(k, 42, 3.2, q, { tint: 'e6ece4' })); solid(L, 19, 54, 23.3, 23.7); solid(L, 15.3, 58.2, 0.3, 0.8)
  for (let z = 3.4, r = 0; z < 22; z += 3.1, r++) for (let x = 21; x < 55; x += 5.4) { if (cut.some(([p, s, t, u]) => x > p - 2.4 && x < s + 2.4 && z > t - 1.3 && z < u + 1.2)) continue; const v = (r * 3 + Math.floor(x / 5.4)) % 6, f = r % 2 ? 2 : 0; if (Math.abs(z - 9.6) < 1.2) { if ((x - 21) % 10.8 < 1) stand(k, L, x, z, f, 1.8, 0.62, () => P.jewelCase(k, q, { len: 1.8, wood: 'oakWood' })); continue } if (v < 2) stand(k, L, x, z, f, 3.84, 1.25, () => { k.at(0, 0, -0.31, 0, () => P.appliances(k, q, 6)); k.at(0, 0, 0.31, Math.PI, () => P.appliances(k, q, 6)) }); else if (v === 2) stand(k, L, x, z, f, 3.5, 0.7, () => P.appliances(k, q, 5, { kind: 'fridge', w: 0.66, h: 1.85, d: 0.66, step: 0.7, plinth: 0.06 })); else if (v === 3) stand(k, L, x, z, f, 3.6, 0.65, () => P.appliances(k, q, 6, { kind: 'oven', w: 0.58, h: 0.58, d: 0.58, step: 0.6, plinth: 0.12, stack: 1 })); else stand(k, L, x, z, f, 3.4, 0.8, () => P.gondola(k, q, { len: 3.4, edge: '1d8a3a', h: 1.7 })) }
  for (const x of [17.4, 56]) for (const z of [4.4, 11]) stand(k, L, x, z, x < 30 ? 3 : 1, 1.6, 0.6, () => P.counter(k, { len: 1.6, d: 0.6, tint: '1d8a3a' })); k.probe('L0M', 36, 1.9, 8, [[15, 0, 0], [58, 3.6, 24]])
  for (const [x, n] of [[24, 'metromart'], [36, 'metromart'], [48, 'metromart']]) k.at(x, 0, 9.6, YAW1, () => { k.box(-0.98, 2.96, -0.055, 0.98, 3.39, 0.055, 'satin', { tint: '14722d' }); for (const s of [-0.7, 0.7]) k.box(s - 0.012, 3.39, -0.012, s + 0.012, 3.6, 0.012, 'satin', { tint: '3a4046', skip: 'yY' }); k.sign(n, 0, 3.0, -0.06, 1.9, 0.353, 0, { glow: 0.5 }) }), k.at(x, 0, 9.6, YAW3, () => { k.sign(n, 0, 3.0, -0.06, 1.9, 0.353, 0, { glow: 0.5 }) })
  // Hall B: bank, cash machines, Kontakt
  k.zone('L0E')
  wall(k, L, 'z', 58.5, 0, 24, ...O, { side: -1, open: [[0.7, 15.6, 3]] }); front(k, L, 'z', 58.5, 0.7, 15.6, 1, { sign: 'metromart', h: 2.7, band: 0.95, board: '14722d', frame: '1d8a3a', entrance: [3.4, 12.6] })
  wall(k, L, 'z', 77.5, 0, 24, ...O, { side: 1, open: [[0.7, 12.2, 3]] }); front(k, L, 'z', 77.5, 0.7, 12.2, 3, { sign: 'kontakt', h: 2.7, band: 0.95, entrance: [3.8, 9.2] })
  wall(k, L, 'x', 18.9, 58.5, 77.5, ...O, { side: 1, t: 0.15, open: [[61.9, 73.1, 3]] }); front(k, L, 'x', 18.9, 61.9, 73.1, 0, { sign: 'tbc', h: 2.7, band: 0.95, board: '1467aa', entrance: [66, 69], frame: 'c6c9cb', signW: 9.2 })
  serviceDoor(k, L, 60.2, 18.9, 0, { name: 'wc' }); serviceDoor(k, L, 75.3, 18.9, 0, { name: 'wc' })
  room(k, L, [61.7, 73.4, 19.05, 23.7], { h: 3.3, window: [61.9, 73.1, 3], floor: 'tileBeige', tint: 'f2f1ec', faces: 'zZxX', lampOpt: { sx: 2, sz: 1.8 } })
  k.sign('tbcWall', 67.5, 0.9, 23.66, 2.2, 2.2, 0, { glow: 0.25 }); for (const x of [63.8, 71.3]) stand(k, L, x, 22.2, 0, 2.6, 0.65, () => P.counter(k, { len: 2.6, mat: 'oakWood', tint: 'ffffff', top: 'gloss' })); stand(k, L, 63.4, 20.3, 0, 1.8, 0.7, () => P.seats(k, 3, { both: false })); for (const x of [65.6, 72.7]) stand(k, L, x, 18.45, 0, 0.55, 0.5, () => P.kiosk(k))
  bins(k, L, [[61.4, 18.6], [77.1, 12.8]]); plants(k, L, [[59.2, 18.3, 1.4], [76.9, 18.3, 1.4], [59.1, 0.9, 1.5]]); hang(k, 'wayShops', 67.1, c - 0.2, 2.6, 3, [0], 0.2); stand(k, L, 63.2, 16.4, 2, 2.3, 0.9, () => P.seats(k, 4, { both: false })); stand(k, L, 71, 16.4, 2, 2.3, 0.9, () => P.seats(k, 4, { both: false }))
  electronics(k, L, [77.8, 116.7, 0.3, 23.7], [[77.8, 81.7, 12.4, 23.1], [103.2, 116.7, 0.3, 8.8]], 'L0E', 36, { accent: 'd9243c' })
  k.box(103.1, 0, 0.3, 103.3, 3.5, 8.9, 'satin', { tint: 'efe8da' }); k.box(103.1, 2.6, 8.75, 116.2, 3.5, 8.95, 'satin', { tint: 'f4f0e8' }); k.sign('madame', 109.6, 2.68, 8.97, 3.8, 0.74, 2, { glow: 0.7 }); k.at(109.6, 0, 8.82, Math.PI, () => P.shelfWall(k, 'shelfGoods', 12.6, 2.4, { rows: 4, bay: 2 })); solid(L, 103.2, 116.7, 8.8, 9.3)
}

// ---- floor 1
function shops(k) {
  const L = '1', y = Y[1], c = y + CLEAR, TOP = 12.2
  const roof = (wing, z1) => { const [a, b] = WINGS[wing], S = SKY[wing]; k.box(a, 10.0, 0.08, b, TOP + 0.02, 0.24, 'plaster', { light: 5, skip: 'zYxX' }); k.sheet(a, 0, b, z1, TOP, false, 'panel', { light: 4 }, [S]); voidEdge(k, S, TOP, TOP + 0.75)
    const nx = 6, nz = wing === 'A' ? 4 : 7; for (let i = 1; i < nx; i++) { const x = S[0] + ((S[1] - S[0]) * i) / nx; k.box(x - 0.05, TOP + 0.45, S[2], x + 0.05, TOP + 0.75, S[3], 'satin', { tint: 'e6e7e6' }) } for (let i = 1; i < nz; i++) { const z = S[2] + ((S[3] - S[2]) * i) / nz; k.box(S[0], TOP + 0.5, z - 0.04, S[1], TOP + 0.75, z + 0.04, 'satin', { tint: 'e6e7e6' }) }
    k.glass([S[0], TOP + 0.76, S[3]], [S[1], TOP + 0.76, S[3]], [S[1], TOP + 0.76, S[2]], [S[0], TOP + 0.76, S[2]], { tint: 'e3efec' })
    lamps(k, a + 0.6, b - 0.6, 0.6, z1 - 0.6, TOP, { sx: 3.2, sz: 3.2, skip: [S], power: 130, size: 0.4, glow: 11 }) }
  const fascia = (axis, at, from, to, dir, o) => { front(k, L, axis, at, from, to, dir, { h: 3.0, band: 1.15, ...o }) }
  const upper = (at, from, to, dir, pic) => { // tinted glass between the sign and the ceiling, as in the photographs
    const s = dir === 1 ? 1 : -1; k.box(Math.min(at, at - s * 0.12), y + 4.2, from, Math.max(at, at - s * 0.12), TOP, to, 'gloss', { tint: '6f8379', skip: 'yYzZ', light: 5 }); const n = Math.round((to - from) / 2.2)
    for (let i = 0; i <= n; i++) { const z = from + ((to - from) * i) / n; k.box(at - 0.05 + s * 0.05, y + 4.15, z - 0.04, at + 0.05 + s * 0.05, TOP, z + 0.04, 'steel', { tint: 'aab0ae' }) } for (const Q of [y + 4.15, y + 5.5, TOP - 0.08]) k.box(at - 0.05 + s * 0.05, Q, from, at + 0.05 + s * 0.05, Q + 0.08, to, 'steel', { tint: 'aab0ae' })
    if (pic) for (let i = 0; i < n; i += 2) { const z0 = from + ((to - from) * i) / n + 0.1, z1 = from + ((to - from) * (i + 1)) / n - 0.1; k.sign(pic, at + s * 0.012, y + 4.25, (z0 + z1) / 2, z1 - z0, 1.22, dir, { crop: [0, 0.2, 1, 0.55] }) } }
  k.zone('L1W'); const VA = VOID.A
  hallFloor(k, L, 'A', [VA]); roof('A', 17.8); k.sheet(-4.2, 17.8, 15, 24, 9.6, false, 'panel', { light: 4 }, [[1.2, 9.2, 20.1, 24]]); voidRail(k, L, VA, 5.2);
  lamps(k, -4, 1, 18, 23.8, 9.6, { sx: 2.2, sz: 2.4 }); lamps(k, 9.4, 14.8, 18, 23.8, 9.6, { sx: 2.2, sz: 2.4 })
  flight(k, run('A13'), { closed: 21.7, ad: 'tcDark' })
  cores(k, L, 'A'); k.probe('L1W', 5.2, y + 2.6, 14.6, [[-4.2, y, 0], [15, TOP, 22]])
  const two = (axis, at, o) => { wall(k, L, axis, at, 0, 17.8, y, TOP, { ...o, open: o.open }); wall(k, L, axis, at, 17.8, 24, y, 9.6, { ...o, open: [] }) }
  two('z', -4.2, { side: -1, open: [[0.7, 12.2, y + 7]] }); fascia('z', -4.2, 0.7, 12.2, 1, { sign: 'terranova', board: '20262c', frame: '2a2f35', entrance: [3.1, 9.8] }); upper(-4.2, 0.7, 12.2, 1, 'poster2'); k.sign('terranovaSide', -4.17, y + 0.8, 12.75, 0.8, 1.6, 1, { glow: 0.3 })
  two('z', 15, { side: 1, open: [[0.3, 3.0, y + 3.4], [3.4, 12.2, y + 7]] }); fascia('z', 15, 3.4, 12.2, 3, { sign: 'lcw', board: 'eef0f2', frame: 'e6e8ea', entrance: [4.6, 11.0] }); upper(15, 3.4, 12.2, 3); k.sign('lcwSide', 14.97, y + 0.6, 12.75, 0.42, 2.1, 3, { glow: 0.3 })
  for (const [x, z] of [[-4.2, 16.02], [15, 16.02]]) { k.cyl(x, y, z, 0.42, TOP - y, 'stone', 20, { caps: '' }); solid(L, x - 0.4, x + 0.4, z - 0.4, z + 0.4) }
  k.quad([15, 9.6, 17.8], [-4.2, 9.6, 17.8], [-4.2, 10.4, 17.8], [15, 10.4, 17.8], 'plaster', { light: 5 })
  clothes(k, L, [-26.7, -4.5, 0.3, 23.7], [[-8.2, -4.5, 12.4, 23.7]], 'L1W', 51, { set: 'casual', walls: 'zZx', from: 'right', floorMat: 'oak', lamp: { power: 44 } })
  // Penti, on the gallery above the entrance
  k.zone('L1W'); { const q = random(52), a = 0, b = 10.6, z0 = 1.95, z1 = 6, h = 3.1
    k.box(a, y, z0, b, y + h, z0 + 0.12, 'satin', { tint: 'f3eef0', light: 5 }); k.box(a, y, z0, a + 0.12, y + h, z1, 'satin', { tint: 'f3eef0', light: 5 }); k.box(b - 0.12, y, z0, b, y + h, z1, 'satin', { tint: 'f3eef0', light: 5 }); k.box(a, y + h, z0, b, y + h + 0.16, z1, 'satin', { tint: 'f6f3f3', light: 5 })
    k.sheet(a + 0.12, z0 + 0.12, b - 0.12, z1, y + 0.006, true, 'oak', { light: 9 }); solid(L, a, b, z0, z0 + 0.5); solid(L, a, a + 0.3, z0, z1); solid(L, b - 0.3, b, z0, z1); k.box(a, y + h - 0.1, z1 - 0.1, b, y + h + 0.85, z1 + 0.06, 'satin', { tint: 'f6f3f3', light: 5 }); k.sign('penti', (a + b) / 2, y + h - 0.02, z1 + 0.065, 2.8, 0.8, 2, { glow: 0.8 })
    lamps(k, a + 0.3, b - 0.3, z0 + 0.3, z1 - 0.2, y + h, { sx: 1.7, sz: 1.7, power: 36 }); k.at((a + b) / 2, y, z0 + 0.14, Math.PI, () => P.clothesWall(k, b - a - 0.6, 2.7, q, { set: 'soft', back: 'f6eef0' })); for (const x of [2.2, 5.3, 8.4]) stand(k, L, x, 4.2, 2, 1.3, 0.7, () => P.foldTable(k, q, { w: 1.3, d: 0.7, set: 'soft' })); for (const x of [0.75, 9.85]) stand(k, L, x, 5.4, 2, 0.5, 0.5, () => P.mannequin(k, q, { set: 'soft', skirt: true })) }
  // the rear wall of glass towards platform 1, with its doors
  k.zone('L1W'); redLift(k, L, 20.6, 4.4); wall(k, L, 'x', 24, -4.2, 1.2, y, 9.6, { side: 1, mat: 'plaster', open: [[-3.8, 0.9, y + 3.6, y + 0.02]], solidTo: false }); solid(L, -4.2, 10.4, 23.9, 24.3); solid(L, 14.6, 15, 23.9, 24.3)
  k.box(1.2, y, 24, 9.2, 8.45, 24.3, 'plaster', { light: 5 }); k.box(9.2, 8.4, 24, 15, 9.6, 24.3, 'plaster', { light: 5 }); k.box(9.2, y, 24, 10.2, 8.4, 24.3, 'stone', { light: 5 }); k.box(14.78, y, 24, 15, 8.4, 24.3, 'stone', { light: 5, skip: 'Y' })
  for (let x = -3.8; x < 0.9; x += 1.55) k.glass([x, y + 0.02, 24.15], [x + 1.5, y + 0.02, 24.15], [x + 1.5, y + 3.6, 24.15], [x, y + 3.6, 24.15]); for (let i = 0; i <= 3; i++) k.box(-3.85 + i * 1.57, y, 24.08, -3.79 + i * 1.57, y + 3.6, 24.22, 'steel', { tint: '8f9598', skip: 'yY' })
  doors(k, L, 10.3, 14.7, 24.15, 2.5, 0.7); k.sign('wayP1', 12.5, y + 3.35, 23.94, 2.8, 0.49, 0, { glow: 0.6 }); k.sign('runner', 14.4, y + 3.35, 23.94, 0.7, 0.35, 0, { glow: 0.8 })
  stand(k, L, 13.4, 15.45, 3, 2.0, 1.5, () => { k.at(0, 0, 0.1, 0, () => P.counter(k, { len: 2, mat: 'satin', tint: '1c3f66', top: 'gloss' })); k.box(-1, 0, 0.62, 1, 2.5, 0.7, 'satin', { tint: '16324f' }); k.box(-1, 2.5, -0.35, 1, 3.0, 0.7, 'satin', { tint: '163a63' }); k.sign('info', 0, 2.55, -0.355, 1.9, 0.37, 0, { glow: 0.7 }); k.sign('planBoard', 0, 1.15, 0.612, 1.7, 1.13, 0, { glow: 0.4 }) })
  stand(k, L, 14.55, 22.9, 3, 0.86, 0.66, () => P.atm(k)); bins(k, L, [[-3.8, 12.9], [10.0, 23.5]]); plants(k, L, [[-0.55, 1.0, 1.4], [11.2, 1.0, 1.4]])
  hang(k, 'wayHall', 5.2, y + 4.3, 14.6, 3.6, [0], 2.6); hang(k, 'wayDoors', 5.2, y + 4.3, 14.72, 2.6, [2], 2.6)
  for (const [x, z, n] of [[-1.0, 0.75, 'poster1'], [11.6, 0.75, 'poster3']]) stand(k, L, x, z, 2, 0.84, 0.3, () => P.rollup(k, n)); balustrade(k, L, [[-4.2, 0.28], [15, 0.28]], { keep: false })
  // The way along the glass front from hall A to hall B
  k.zone('L1M'); k.sheet(15, 0, 58.5, 3.15, y, true, 'granite', { light: 9 }); k.sheet(15, 2.3, 58.5, 2.6, y + 0.004, true, 'graniteDark', { light: 5 }); k.sheet(15, 0, 58.5, 3.15, c, false, 'panel', { light: 4 }); lamps(k, 15.4, 58.1, 0.3, 3, c, { sx: 2.6, sz: 2.6 }); balustrade(k, L, [[15, 0.28], [58.5, 0.28]])
  const win = []; for (let x = 16.6; x < 57; x += 4.6) if (Math.abs(x + 1.6 - 44.5) > 1.9) win.push([x, x + 3.4, y + 2.9, y + 0.45]); wall(k, L, 'x', 3.15, 15, 58.5, y, c, { side: 1, open: win.map(([p, q, t, u]) => [p, q, t, u]) })
  for (const [i, [p, q]] of win.entries()) { const flo = p > 44; k.box(p, y + 0.45, 3.32, q, y + 2.9, 3.34, 'satin', { tint: flo ? 'e9dfcf' : 'dfe5ec', skip: 'yYxX', light: 5 }); k.sign(flo ? 'floRed' : i % 2 ? 'lcwSide' : 'poster' + (1 + (i % 3)), (p + q) / 2, y + (flo ? 1.1 : 0.6), 3.31, flo ? 2.4 : i % 2 ? 0.44 : 1.3, flo ? 1.2 : 2.15, 0, { glow: 0.2 }); k.glass([p, y + 0.45, 3.18], [q, y + 0.45, 3.18], [q, y + 2.9, 3.18], [p, y + 2.9, 3.18]); for (const X of [p, q]) k.box(X - 0.03, y + 0.45, 3.12, X + 0.03, y + 2.9, 3.2, 'steel', { tint: 'a9adb0' }) }
  for (const x of [22, 34, 46]) stand(k, L, x, 2.6, 0, 2.3, 0.8, () => P.seats(k, 4, { both: false })); plants(k, L, [[19, 2.7, 1.4], [29, 2.7, 1.4], [41, 2.7, 1.4], [53, 2.7, 1.4]]); k.probe('L1M', 36, y + 1.9, 1.6, [[15, y, 0], [58.5, c, 3.15]])
  clothes(k, L, [15.3, 44.4, 3.3, 23.7], [[15.3, 19.2, 12.4, 23.7]], 'L1M', 53, { set: 'formal', walls: 'zZX', from: 'left', lamp: { power: 44 } })
  k.zone('L1M'); wall(k, L, 'z', 44.45, 3.3, 23.7, y, c, { side: 1, t: 0.1, mat: 'plaster', skirt: false }); shoes(k, L, [44.7, 58.2, 3.3, 23.7], [[54.3, 58.2, 16.2, 23.7]], 'L1M', 54, { from: 'right' })
  // Hall B
  k.zone('L1E'); const VB = VOID.B; hallFloor(k, L, 'B', [VB], 18.9); roof('B', 18.9); voidRail(k, L, VB, 67.1); cores(k, L, 'B'); k.probe('L1E', 67.1, y + 2.6, 15.6, [[58.5, y, 0], [77.5, TOP, 18.9]])
  wall(k, L, 'z', 58.5, 0, 24, y, TOP, { side: -1, open: [[0.3, 3.0, y + 3.4], [3.4, 15.6, y + 7]] }); fascia('z', 58.5, 3.4, 15.6, 1, { sign: 'flo', entrance: [5.4, 13.6] }); upper(58.5, 3.4, 15.6, 1)
  wall(k, L, 'z', 77.5, 0, 24, y, TOP, { side: 1, open: [[0.7, 12.2, y + 7]] }); k.box(77.5, y, 0.7, 77.6, y + 3.1, 12.2, 'satin', { tint: 'e9e6df', skip: 'yYzZX', light: 6 }); solid(L, 77.4, 77.8, 0.7, 12.2); for (const z of [3.6, 9.3]) k.sign('closed', 77.48, y + 0.35, z, 5.2, 2.6, 3); k.box(77.4, y + 3.1, 0.7, 77.62, y + 4.2, 12.2, 'satin', { tint: 'd9d6cf', light: 6 }); upper(77.5, 0.7, 12.2, 3)
  wall(k, L, 'x', 18.9, 58.5, 77.5, y, TOP, { side: 1, t: 0.15, open: [[59.6, 76.4, y + 3]] }); fascia('x', 18.9, 59.6, 76.4, 0, { sign: 'lotus', entrance: [66, 69.4] })
  room(k, L, [58.8, 77.2, 19.05, 23.7], { h: 3.4, window: [59.6, 76.4, 3], floor: 'oak', tint: 'e6f0ee', faces: 'zZxX', lampOpt: { sx: 2.2, sz: 1.9, power: 38 } }); k.sign('lotusWall', 67.6, y + 0.8, 23.67, 2.3, 2.3, 0, { glow: 0.3 }); stand(k, L, 67.6, 22, 0, 3, 0.65, () => P.counter(k, { len: 3, tint: 'eef4f3' })); for (const x of [61.6, 73.8]) stand(k, L, x, 21.6, 0, 2.3, 0.8, () => P.seats(k, 4, { both: false })); plants(k, L, [[59.6, 22.8, 1.5], [76.4, 22.8, 1.5], [59.3, 18.1, 1.7], [76.8, 18.1, 1.7], [60.3, 6.9, 1.4], [73.9, 6.9, 1.4]])
  for (const [x, z] of [[58.5, 16.02], [77.5, 16.02]]) { k.cyl(x, y, z, 0.42, TOP - y, 'stone', 20, { caps: '' }); solid(L, x - 0.4, x + 0.4, z - 0.4, z + 0.4) } bins(k, L, [[59, 16.6], [77.1, 13]]); for (const x of [63, 71.2]) stand(k, L, x, 16.6, 2, 2.3, 0.9, () => P.seats(k, 4, { both: false })); balustrade(k, L, [[58.5, 0.28], [77.5, 0.28]])
}
// Sliding glass doors, standing open in the middle.
export function doors(k, L, a, b, z, h, gap = 0.5) { const y = Y[L], m = (a + b) / 2, w = (b - a) / 2; k.box(a - 0.06, y + h, z - 0.12, b + 0.06, y + h + 0.32, z + 0.12, 'steel', { tint: 'b3b7b9' }); for (const X of [a, b]) k.box(X - 0.06, y, z - 0.1, X + 0.06, y + h, z + 0.1, 'steel', { tint: 'b3b7b9', skip: 'yY' }); for (const s of [-1, 1]) { const p = m + s * w * gap, q = m + s * w; k.glass([Math.min(p, q), y + 0.03, z], [Math.max(p, q), y + 0.03, z], [Math.max(p, q), y + h, z], [Math.min(p, q), y + h, z]); k.box(p - 0.03, y, z - 0.03, p + 0.03, y + h, z + 0.03, 'steel', { skip: 'yY' }); k.box(Math.min(p, q), y + 0.98, z - 0.02, Math.max(p, q), y + 1.06, z + 0.02, 'satin', { tint: 'c2242f' }); for (const l of z > 23 ? [L, 'P1'] : [L]) solid(l, Math.min(p, q) - 0.04, Math.max(p, q) + 0.04, z - 0.08, z + 0.08) } }

export function lower(k) { gold(k); entrance(k); shops(k) }
export { hang, plants, bins }
