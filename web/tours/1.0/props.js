// Furniture and goods. Each piece stands on the floor at the origin of its own frame and faces the
// near side (-z), like a visitor's counterpart. Sizes are in metres. `rnd` is a seeded generator.

const pick = (rnd, list) => list[(rnd() * list.length) | 0]
export const YAW = [0, -Math.PI / 2, Math.PI, Math.PI / 2] // facing the near side, right, far side, left

// ---- clothes
const TINTS = {
  casual: ['2f3e55', '8c2f39', 'd9d3c7', '4c6b4f', 'e0a93b', '1f2328', '6f8fae', 'c96f4a', 'ececec', '5b4636'],
  formal: ['1b1f26', '2b3a55', 'e9e7e2', '6b6f76', '7a2433', 'c8b79a', '3e4a3f', 'f4f3f0', '8a7a6a'],
  bright: ['d8433b', 'f0b323', '2f7fc1', '49a35c', 'ec7aa4', 'f3f1ea', '26415f', 'f08a3c'],
  soft: ['f2d7d5', 'ded1c1', 'c7a49a', '2a2629', 'efe9e2', 'a94a62', '8d97a5'],
}
const cloth = (rnd, set) => pick(rnd, TINTS[set] || TINTS.casual)
// Clothes seen end on along a rail: each has a front edge, a back edge and two hanging sides.
export function rail(k, len, y, rnd, { set = 'casual', kind = 'shirt', depth = 0.42, step = 0.075 } = {}) {
  const drop = { shirt: 0.72, tee: 0.62, dress: 0.98, trousers: 0.86, jacket: 0.78 }[kind]
  let tint = cloth(rnd, set), left = 0
  for (let x = -len / 2 + 0.05; x < len / 2 - 0.05; x += step) {
    if (left-- <= 0) { tint = cloth(rnd, set); left = 2 + rnd() * 5 }
    const t = step * 0.42, w = depth * (0.92 + 0.12 * rnd()), l = drop * (0.95 + 0.08 * rnd()), z = (rnd() - 0.5) * 0.04, s = 0.1, y1 = y - 0.05, y0 = y1 - l, lean = (rnd() - 0.5) * 0.05
    const f = -w / 2 + z, b = w / 2 + z
    k.quad([x + t + lean, y0, f], [x - t + lean, y0, f], [x - t, y1 - s, f + 0.03], [x + t, y1 - s, f + 0.03], 'fabric', { tint })
    k.quad([x - t + lean, y0, b], [x + t + lean, y0, b], [x + t, y1 - s, b - 0.03], [x - t, y1 - s, b - 0.03], 'fabric', { tint })
    k.quad([x + t, y1 - s, f + 0.03], [x - t, y1 - s, f + 0.03], [x - t, y1, 0], [x + t, y1, 0], 'fabric', { tint }); k.quad([x - t, y1 - s, b - 0.03], [x + t, y1 - s, b - 0.03], [x + t, y1, 0], [x - t, y1, 0], 'fabric', { tint })
    for (const q of [-1, 1]) { const X = x + q * t; const e = f + 0.03, g = b - 0.03; if (q < 0) { k.quad([X + lean, y0, f], [X + lean, y0, b], [X, y1 - s, g], [X, y1 - s, e], 'fabric', { tint }); k.tri([X, y1 - s, e], [X, y1 - s, g], [X, y1, 0], 'fabric', { tint }) } else { k.quad([X + lean, y0, b], [X + lean, y0, f], [X, y1 - s, e], [X, y1 - s, g], 'fabric', { tint }); k.tri([X, y1 - s, g], [X, y1 - s, e], [X, y1, 0], 'fabric', { tint }) } }
  }
}
export function rack(k, rnd, { len = 1.5, set, kind = 'shirt', twoWay = false } = {}) {
  const y = 1.42
  for (const x of [-len / 2, len / 2]) { k.block(x, 0.03, 0, 0.035, y, 0.035, 'chrome'); k.block(x, 0, 0, 0.05, 0.04, 0.52, 'steel') }
  k.block(0, y, 0, len, 0.032, 0.032, 'chrome'); k.block(0, 0.12, 0, len, 0.025, 0.025, 'chrome', { skip: 'xX' })
  rail(k, len - 0.08, y, rnd, { set, kind })
}
// Clothes facing the visitor on a wall, two rows, with a rail between them.
export function clothesWall(k, len, h, rnd, { set = 'casual', back = 'f0eee9' } = {}) {
  k.box(-len / 2, 0, -0.04, len / 2, h, 0, 'satin', { tint: back, skip: 'ZyxX', light: 4 })
  for (let y = 0.35; y < h - 0.25; y += 0.3) k.quad([len / 2, y, -0.043], [-len / 2, y, -0.043], [-len / 2, y + 0.012, -0.043], [len / 2, y + 0.012, -0.043], 'matt', { tint: '9a978f' })
  const kinds = ['shirt', 'tee', 'jacket', 'dress', 'trousers']
  let x = -len / 2 + 0.1
  while (x < len / 2 - 0.6) {
    const w = Math.min(len / 2 - 0.1 - x, 1.0 + rnd() * 0.6), upper = pick(rnd, kinds.slice(0, 3)), lower = pick(rnd, kinds)
    if (rnd() < 0.55) { for (let i = 0; i < 2; i++) { const cx = x + (w * (i + 0.5)) / 2, tint = cloth(rnd, set); k.print(upper, [cx - 0.27, 1.42, -0.16], [cx + 0.27, 1.42, -0.16], [cx + 0.27, 2.16, -0.12], [cx - 0.27, 2.16, -0.12], { tint, n: [[0, 0.1, -1]] }) } } else k.at(x + w / 2, 0, -0.28, 0, () => rail(k, w * 0.92, 2.12, rnd, { set, kind: upper, depth: 0.4 }))
    k.at(x + w / 2, 0, -0.28, 0, () => rail(k, w * 0.92, 1.2, rnd, { set, kind: lower, depth: 0.4 }))
    for (const y of [1.17, 2.09]) k.box(x, y, -0.3, x + w, y + 0.03, -0.27, 'chrome', { skip: 'xX' })
    x += w + 0.06
  }
}
export function foldTable(k, rnd, { w = 1.5, d = 0.9, set, mat = 'oakWood' } = {}) {
  k.box(-w / 2, 0.72, -d / 2, w / 2, 0.78, d / 2, mat); for (const x of [-1, 1]) k.box(x * (w / 2 - 0.05) - 0.03, 0, -d / 2 + 0.05, x * (w / 2 - 0.05) + 0.03, 0.72, d / 2 - 0.05, mat, { skip: 'yY' }); k.box(-w / 2 + 0.08, 0.22, -d / 2 + 0.06, w / 2 - 0.08, 0.25, d / 2 - 0.06, mat)
  for (const [y0, rows] of [[0.78, 2], [0.25, 1]]) for (let r = 0; r < rows; r++) for (let x = -w / 2 + 0.24; x < w / 2 - 0.15; x += 0.36) {
    const n = 2 + ((rnd() * 5) | 0), z = rows === 2 ? (r - 0.5) * 0.42 : 0; let y = y0
    for (let i = 0; i < n; i++) { const t = 0.03 + rnd() * 0.012, j = (rnd() - 0.5) * 0.015; k.block(x + j, y, z, 0.29, t, 0.3, 'fabric', { tint: cloth(rnd, set), skip: i < n - 1 ? 'yY' : 'y' }); y += t }
  }
}
const oval = (cx, y, cz, rx, rz, n = 10) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * 2 * Math.PI; return [cx + rx * Math.cos(a), y, cz + rz * Math.sin(a)] })
export function mannequin(k, rnd, { set = 'casual', skirt = false, y0 = 0.06 } = {}) {
  const skin = 'e9e6e1', top = cloth(rnd, set), low = cloth(rnd, set), S = { smooth: true }
  k.cyl(0, 0, 0, 0.19, 0.02, 'chrome', 16)
  k.at(0, y0, 0, (rnd() - 0.5) * 0.5, () => {
    if (skirt) { k.loft([oval(0, 0.52, 0, 0.23, 0.19), oval(0, 0.8, 0, 0.19, 0.15), oval(0, 1.03, 0, 0.14, 0.11)], 'fabric', { ...S, tint: low }); for (const x of [-0.08, 0.08]) k.loft([oval(x, 0.02, 0, 0.04, 0.06, 8), oval(x, 0.3, 0.01, 0.055, 0.06, 8), oval(x, 0.56, 0, 0.065, 0.07, 8)], 'satin', { ...S, tint: skin }) } else for (const s of [-1, 1]) k.loft([oval(s * 0.1, 0.03, -0.01, 0.055, 0.08, 8), oval(s * 0.1, 0.1, 0.01, 0.062, 0.068, 8), oval(s * 0.095, 0.5, 0, 0.072, 0.08, 8), oval(s * 0.085, 0.86, 0, 0.095, 0.105, 8), oval(s * 0.07, 0.98, 0, 0.11, 0.115, 8)], 'fabric', { ...S, tint: low })
    k.loft([oval(0, 0.88, 0, 0.175, 0.13), oval(0, 1.02, 0, 0.15, 0.112), oval(0, 1.14, 0, 0.145, 0.108), oval(0, 1.3, -0.01, 0.175, 0.13), oval(0, 1.42, 0, 0.19, 0.115), oval(0, 1.49, 0, 0.13, 0.08), oval(0, 1.52, 0, 0.055, 0.055)], 'fabric', { ...S, tint: top })
    k.loft([oval(0, 1.51, 0, 0.05, 0.05, 8), oval(0, 1.58, -0.005, 0.05, 0.052, 8), oval(0, 1.62, -0.015, 0.068, 0.085, 8), oval(0, 1.7, -0.01, 0.079, 0.1, 8), oval(0, 1.78, 0, 0.07, 0.088, 8), oval(0, 1.825, 0, 0.032, 0.04, 8), oval(0, 1.832, 0, 0.004, 0.004, 8)], 'satin', { ...S, tint: skin })
    for (const s of [-1, 1]) { const bend = 0.03 + rnd() * 0.05; k.tube([[s * 0.19, 1.43, 0], [s * 0.235, 1.3, 0], [s * 0.255, 1.12, -bend]], 0.045, 'fabric', 7, { tint: top }); k.tube([[s * 0.255, 1.13, -bend], [s * 0.25, 0.98, -bend * 2], [s * 0.235, 0.84, -bend * 3]], 0.032, 'satin', 6, { tint: skin }) }
  })
}
// ---- shoes
export function shoe(k, tint, sole = 'f1f0ec') {
  const at = (z, w, h, y = 0.02) => [[w, y, z], [w * 0.98, y + h * 0.55, z], [w * 0.55, y + h, z], [-w * 0.55, y + h, z], [-w * 0.98, y + h * 0.55, z], [-w, y, z]]
  k.loft([at(-0.14, 0.018, 0.02), at(-0.125, 0.036, 0.04), at(-0.07, 0.046, 0.052), at(-0.01, 0.042, 0.075), at(0.05, 0.036, 0.1), at(0.1, 0.034, 0.1), at(0.132, 0.026, 0.09), at(0.142, 0.012, 0.06)], 'satin', { smooth: true, closed: false, tint })
  k.box(-0.043, 0, -0.136, 0.043, 0.022, 0.138, 'matt', { tint: sole, skip: 'yY' })
}
export function shoeTable(k, rnd, { w = 2.2, d = 0.9 } = {}) {
  const col = ['1f2a3c', 'b3262e', 'e9e7e2', '2b2b2d', '3c6ea5', '8b5e3c', 'd98f2f', '5a6b50']
  k.box(-w / 2, 0.62, -d / 2, w / 2, 0.74, d / 2, 'satin', { tint: '55555a' }); k.box(-w / 2 + 0.05, 0.742, -d / 2 + 0.05, w / 2 - 0.05, 0.745, d / 2 - 0.05, 'gloss', { tint: 'e4ebe9', skip: 'y' }); k.box(-w / 2 + 0.1, 0, -d / 2 + 0.1, w / 2 - 0.1, 0.62, d / 2 - 0.1, 'satin', { tint: 'd8d5cf', skip: 'yY' })
  const n = Math.round(w / 0.62)
  for (let i = 0; i < n; i++) { const a = -w / 2 + 0.1 + ((w - 0.2) * i) / n, b = a + (w - 0.2) / n - 0.02; k.print('shoebox', [a, 0.03, -d / 2 + 0.09], [b, 0.03, -d / 2 + 0.09], [b, 0.6, -d / 2 + 0.09], [a, 0.6, -d / 2 + 0.09]); k.print('shoebox', [b, 0.03, d / 2 - 0.09], [a, 0.03, d / 2 - 0.09], [a, 0.6, d / 2 - 0.09], [b, 0.6, d / 2 - 0.09]) }
  for (let x = -w / 2 + 0.2; x < w / 2 - 0.12; x += 0.27) for (const z of [-0.22, 0.2]) { const t = pick(rnd, col); k.at(x, 0.746, z, (rnd() - 0.5) * 0.35 + (z > 0 ? Math.PI : 0), () => { shoe(k, t, rnd() < 0.7 ? 'f1f0ec' : '2a2a2a') }) }
}
export function shoeWall(k, len, h, rnd) {
  const col = ['1f2a3c', 'b3262e', 'e9e7e2', '2b2b2d', '3c6ea5', '8b5e3c', 'd98f2f', '5a6b50', 'f0b9c0']
  k.box(-len / 2, 0, -0.05, len / 2, h, 0, 'satin', { tint: 'f0ece4', skip: 'ZyxX', light: 4 })
  k.box(-len / 2, 0, -0.36, len / 2, 0.42, -0.05, 'satin', { tint: 'e4dfd6', skip: 'yZ' })
  for (let i = 0, n = Math.round(len / 0.75); i < n; i++) { const a = -len / 2 + (len * i) / n, b = a + len / n; k.print('shoebox', [a, 0.03, -0.365], [b, 0.03, -0.365], [b, 0.4, -0.365], [a, 0.4, -0.365]) }
  for (let y = 0.62; y < Math.min(h - 0.35, 2.2); y += 0.32) { k.box(-len / 2, y - 0.02, -0.33, len / 2, y, -0.05, 'gloss', { tint: 'f3f2ee', skip: 'Z' }); for (let x = -len / 2 + 0.16; x < len / 2 - 0.1; x += 0.3) { const t = pick(rnd, col), yaw = Math.PI / 2 + (rnd() - 0.5) * 0.3; k.at(x, y, -0.19, yaw, () => shoe(k, t, rnd() < 0.7 ? 'f1f0ec' : '2a2a2a')) } }
  k.box(-len / 2, h - 0.12, -0.36, len / 2, h - 0.08, -0.05, 'satin', { tint: 'f3f2ee', skip: 'Z' }); k.box(-len / 2 + 0.05, h - 0.125, -0.3, len / 2 - 0.05, h - 0.12, -0.26, 'lamp', { tint: 'fff0d8', glow: 5, skip: 'xXzZY' })
}
// ---- appliances and electronics
export function appliances(k, rnd, n, { kind = 'washer', w = 0.6, h = 0.86, d = 0.6, plinth = 0.1, step = 0.64, stack = 0 } = {}) {
  const L = n * step
  if (plinth) k.box(-L / 2, 0, -d / 2 - 0.03, L / 2, plinth, d / 2, 'satin', { tint: 'f1c40f', skip: 'yZ', mats: { Y: 'satin' } })
  for (let i = 0; i < n; i++) for (let s = 0; s <= stack; s++) {
    const x = -L / 2 + step * (i + 0.5), y = plinth + s * (h + 0.02), tone = kind === 'washer' ? pick(rnd, ['f1f2f2', 'f1f2f2', 'c4c8cb']) : 'b9bdc0'
    k.block(x, y, 0, w, h, d, 'gloss', { tint: tone, skip: 'zy' }); k.print(kind, [x - w / 2, y, -d / 2], [x + w / 2, y, -d / 2], [x + w / 2, y + h, -d / 2], [x - w / 2, y + h, -d / 2], { mat: 'printGloss', tint: tone === 'c4c8cb' ? 'd0d3d5' : undefined })
    if (kind === 'washer' && s === stack && rnd() < 0.5) { const p = pick(rnd, ['kontaktRed', 'pack4', 'pack1']); k.box(x - 0.1, y + h, -0.1, x + 0.1, y + h + 0.16, -0.085, 'satin', { tint: 'f4f4f4' }); k.print(p, [x - 0.095, y + h + 0.01, -0.102], [x + 0.095, y + h + 0.01, -0.102], [x + 0.095, y + h + 0.15, -0.102], [x - 0.095, y + h + 0.15, -0.102]) }
  }
}
export function tv(k, name, w, { y = 0.9, glow = 0.9, z = 0 } = {}) {
  const h = w * 0.5625
  k.box(-w / 2 - 0.012, y - 0.012, z - 0.02, w / 2 + 0.012, y + h + 0.012, z + 0.03, 'gloss', { tint: '15171a' })
  k.print(name, [-w / 2, y, z - 0.022], [w / 2, y, z - 0.022], [w / 2, y + h, z - 0.022], [-w / 2, y + h, z - 0.022], { glow, mat: 'printGloss' })
}
export function tvWall(k, len, h, rnd, { tint = 'e9ebee', head } = {}) {
  k.box(-len / 2, 0, -0.06, len / 2, h, 0, 'satin', { tint, skip: 'ZyxX', light: 4 })
  k.box(-len / 2, 0.42, -0.45, len / 2, 0.48, -0.06, 'satin', { tint: 'f4f5f5', skip: 'Z' }); k.box(-len / 2, 0, -0.4, len / 2, 0.42, -0.06, 'satin', { tint: 'd7dade', skip: 'yYZ' })
  for (let x = -len / 2 + 0.62; x < len / 2 - 0.5; x += 1.22) { const name = pick(rnd, ['tv1', 'tv2', 'tv3', 'tv4']); k.at(x, 0, -0.09, 0, () => tv(k, name, 1.08, { y: 1.42 })); k.at(x, 0, -0.09, 0, () => tv(k, name, 1.0, { y: 0.7 })); k.block(x, 0.48, -0.25, 0.8, 0.07, 0.1, 'satin', { tint: '1c1e21' }) }
  if (head) { const w = Math.min(len * 0.7, 0.42 * k.aspect(head)); k.sign(head, 0, h - 0.6, -0.065, w, w / k.aspect(head), 0, { glow: 0.5 }) }
}
export function tvStand(k, rnd, { tint = 'f3f3f2', w = 1.5 } = {}) {
  k.block(0, 0, 0, w, 0.55, 0.5, 'satin', { tint, skip: 'y' }); k.block(0, 0.55, 0, 0.5, 0.06, 0.24, 'gloss', { tint: '1b1d20' }); const name = pick(rnd, ['tv1', 'tv2', 'tv3', 'tv4'])
  tv(k, name, w * 0.95, { y: 0.62 }); k.at(0, 0, 0.06, Math.PI, () => k.print('pack3', [-0.2, 0.8, -0.025], [0.2, 0.8, -0.025], [0.2, 1.1, -0.025], [-0.2, 1.1, -0.025]))
}
export function laptopTable(k, rnd, { w = 2.4, d = 1.0, tint = 'f1f1ef' } = {}) {
  k.box(-w / 2, 0.78, -d / 2, w / 2, 0.84, d / 2, 'gloss', { tint }); k.box(-w / 2 + 0.06, 0, -d / 2 + 0.06, w / 2 - 0.06, 0.78, d / 2 - 0.06, 'satin', { tint: 'd3d5d6', skip: 'yY' })
  for (const s of [-1, 1]) for (let x = -w / 2 + 0.3; x < w / 2 - 0.15; x += 0.52) k.at(x, 0.84, s * 0.26, s > 0 ? Math.PI : 0, () => {
    k.block(0, 0, 0, 0.35, 0.018, 0.24, 'satin', { tint: 'aeb2b6' }); k.quad([0.155, 0.0185, -0.02], [-0.155, 0.0185, -0.02], [-0.155, 0.0185, 0.09], [0.155, 0.0185, 0.09], 'matt', { tint: '24272b' })
    k.quad([0.175, 0.015, 0.12], [-0.175, 0.015, 0.12], [-0.175, 0.245, 0.17], [0.175, 0.245, 0.17], 'satin', { tint: '1a1c1f' }); k.quad([-0.175, 0.015, 0.125], [0.175, 0.015, 0.125], [0.175, 0.245, 0.175], [-0.175, 0.245, 0.175], 'satin', { tint: 'b5b9bd' })
    k.print(pick(rnd, ['desk', 'tv1', 'tv4']), [-0.165, 0.025, 0.119], [0.165, 0.025, 0.119], [0.165, 0.236, 0.166], [-0.165, 0.236, 0.166], { glow: 0.7, mat: 'printGloss' })
  })
}
export function phoneTable(k, rnd, { w = 2.6, d = 0.9 } = {}) {
  const out = []; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI; out.push([w / 2 - d / 2 + (d / 2) * Math.cos(a), (d / 2) * Math.sin(a)]) } for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + (i / 12) * Math.PI; out.push([-w / 2 + d / 2 + (d / 2) * Math.cos(a), (d / 2) * Math.sin(a)]) }
  k.extrude(out, 'y', 0.8, 0.95, 'gloss', { tint: 'f4f4f2' }); k.box(-w / 2 + 0.7, 0.03, -0.12, w / 2 - 0.7, 0.8, 0.12, 'satin', { tint: 'e8e8e6', skip: 'yY' }); k.box(-w / 2 + 0.5, 0, -0.28, w / 2 - 0.5, 0.04, 0.28, 'satin', { tint: '6f7a86', skip: 'y' })
  k.box(-0.055, 0.95, -0.055, 0.055, 1.32, 0.055, 'satin', { tint: 'ee6424' }); for (const dir of [0, 1, 2, 3]) k.at(0, 0, 0, YAW[dir], () => k.print('zoomPost', [-0.05, 0.96, -0.057], [0.05, 0.96, -0.057], [0.05, 1.31, -0.057], [-0.05, 1.31, -0.057], { glow: 0.7 }))
  for (const s of [-1, 1]) for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.34) if (Math.abs(x) > 0.12) k.at(x, 0.95, s * 0.24, s > 0 ? Math.PI : 0, () => { k.quad([0.04, 0.02, -0.07], [-0.04, 0.02, -0.07], [-0.04, 0.11, 0.05], [0.04, 0.11, 0.05], 'gloss', { tint: '101215' }); k.print('phoneFace', [-0.036, 0.026, -0.066], [0.036, 0.026, -0.066], [0.036, 0.107, 0.045], [-0.036, 0.107, 0.045], { glow: 0.8, mat: 'printGloss' }); k.block(0, 0, 0.02, 0.05, 0.07, 0.03, 'gloss', { tint: 'e6e8ea', skip: 'yz' }); k.block(0.09, 0, -0.09, 0.07, 0.03, 0.004, 'satin', { tint: 'f7f7f7' }) })
}
// A picture of shelves with real depth: boards and uprights in front of it.
export function shelfWall(k, name, len, h, { rows = 5, bay = 1.4, depth = 0.34, tint = 'f3f3f1', glow = 0, y0 = 0.35, light = true, tintPic } = {}) {
  const n = Math.max(1, Math.round(len / bay)), b = len / n
  k.box(-len / 2, 0, -depth, len / 2, y0, 0, 'satin', { tint, skip: 'yZ' })
  for (let i = 0; i < n; i++) { const a = -len / 2 + i * b, flip = i % 2; k.print(name, [flip ? a + b : a, y0, -depth * 0.55], [flip ? a : a + b, y0, -depth * 0.55], [flip ? a : a + b, h, -depth * 0.55], [flip ? a + b : a, h, -depth * 0.55], { glow, n: [[0, 0, -1]], tint: tintPic, both: true }) }
  for (let i = 0; i <= n; i++) { const x = -len / 2 + i * b; k.box(x - 0.015, y0, -depth, x + 0.015, h, 0, 'satin', { tint, skip: 'yZ' }) }
  for (let r = 0; r <= rows; r++) { const y = y0 + ((h - y0) * r) / rows; k.box(-len / 2, y - 0.012, -depth, len / 2, y + 0.012, -depth * 0.55, 'satin', { tint, skip: 'xXZ' }) }
  if (light) k.box(-len / 2 + 0.04, h - 0.03, -depth + 0.02, len / 2 - 0.04, h - 0.025, -depth + 0.06, 'lamp', { tint: 'fff3df', glow: 5, skip: 'xXzZY' })
}
// Free-standing double shelf with boxes of goods.
export function gondola(k, rnd, { len = 2.4, h = 1.6, d = 0.8, packs = ['pack1', 'pack2', 'pack3', 'pack4'], tint = 'eceded', edge = 'f1c40f', name = 'shelfGoods' } = {}) {
  k.box(-len / 2, 0, -d / 2, len / 2, 0.12, d / 2, 'satin', { tint: edge, skip: 'y' }); k.box(-len / 2, 0.12, -0.03, len / 2, h, 0.03, 'satin', { tint, skip: 'y' })
  for (let y = 0.12; y < h - 0.2; y += 0.42) {
    if (y > 0.2) k.box(-len / 2, y - 0.02, -d / 2 + 0.03, len / 2, y, d / 2 - 0.03, 'satin', { tint: 'f6f6f5' })
    for (const s of [-1, 1]) { let x = -len / 2 + 0.06; while (x < len / 2 - 0.2) { const w = Math.min(0.22 + rnd() * 0.2, len / 2 - 0.04 - x), bh = 0.2 + rnd() * 0.17, bd = 0.24, z = s * 0.2, p = pick(rnd, packs), f = z + (s * bd) / 2; k.box(x, y, z - bd / 2, x + w, y + bh, z + bd / 2, 'satin', { tint: { pack1: 'e9e7e2', pack2: 'c9a77c', pack3: '26292e', pack4: 'dfe7ee', pack5: 'e8792a' }[p] || 'e9e7e2', skip: s < 0 ? 'yz' : 'yZ' }); s < 0 ? k.print(p, [x, y, f], [x + w, y, f], [x + w, y + bh, f], [x, y + bh, f]) : k.print(p, [x + w, y, f], [x, y, f], [x, y + bh, f], [x + w, y + bh, f]); x += w + 0.015 + rnd() * 0.05 } }
  }
}
// ---- jewellery
export function jewelCase(k, rnd, { len = 1.8, wood = 'darkWood' } = {}) {
  const d = 0.62
  k.box(-len / 2, 0, -d / 2, len / 2, 0.78, d / 2, wood, { skip: 'yY' }); k.box(-len / 2 - 0.015, 0.76, -d / 2 - 0.015, len / 2 + 0.015, 0.79, d / 2 + 0.015, 'gold', { skip: 'y', mats: { Y: 'matt' }, tint: 'c9a45c' })
  k.box(-len / 2 + 0.02, 0.79, -d / 2 + 0.02, len / 2 - 0.02, 0.795, d / 2 - 0.02, 'fabric', { tint: '2b2029', skip: 'y' })
  k.print('jewel1', [-len / 2 + 0.05, 0.8, -d / 2 + 0.05], [len / 2 - 0.05, 0.8, -d / 2 + 0.05], [len / 2 - 0.05, 0.9, d / 2 - 0.08], [-len / 2 + 0.05, 0.9, d / 2 - 0.08], { glow: 0.35 })
  for (let i = 0, n = Math.round(len / 0.2); i < n; i++) { const x = -len / 2 + 0.12 + ((len - 0.24) * i) / Math.max(1, n - 1), z = -0.12 + rnd() * 0.2, r = 0.022 + rnd() * 0.02; k.cyl(x, 0.83, z, r, 0.05 + rnd() * 0.05, 'gold', 7, { r1: r * 0.5, tint: rnd() < 0.8 ? 'e8b84d' : 'e6e8ea' }) }
  const y0 = 0.79, y1 = 1.08, a = -len / 2, b = len / 2, f = -d / 2, r = d / 2
  k.glass([b, y0, f], [a, y0, f], [a, y1, f], [b, y1, f]); k.glass([a, y1, f], [a, y1, r], [b, y1, r], [b, y1, f]); k.glass([a, y0, f], [a, y0, r], [a, y1, r], [a, y1, f]); k.glass([b, y0, r], [b, y0, f], [b, y1, f], [b, y1, r])
  k.box(a, y1 - 0.02, f, b, y1 + 0.004, f + 0.015, 'gold', { tint: 'd8b566', skip: 'xX' }); k.box(a + 0.03, y1 - 0.03, f + 0.02, b - 0.03, y1 - 0.02, f + 0.045, 'lamp', { tint: 'fff1d6', glow: 6, skip: 'xXzZY' })
}
export function jewelTower(k, rnd, { w = 0.8, h = 2.05 } = {}) {
  const r = w / 2; k.block(0, 0, 0, w, 0.7, w, 'darkWood', { skip: 'yY' }); k.block(0, 0.7, 0, w + 0.03, 0.04, w + 0.03, 'gold', { tint: 'c9a45c' }); k.block(0, h - 0.12, 0, w + 0.05, 0.14, w + 0.05, 'darkWood', { mats: { y: 'lamp' }, tint: 'ffffff' })
  k.lamp(0, h - 0.125, 0, w * 0.7, w * 0.7, 7, { tint: 'fff0d2', glow: 6 })
  for (const y of [0.76, 1.16, 1.54]) { k.block(0, y, 0, w - 0.06, 0.012, w - 0.06, 'gloss', { tint: 'cfe0da' }); for (let i = 0; i < 9; i++) { const x = (rnd() - 0.5) * (w - 0.2), z = (rnd() - 0.5) * (w - 0.2), q = 0.02 + rnd() * 0.035; k.cyl(x, y + 0.012, z, q, 0.08 + rnd() * 0.18, 'gold', 8, { r1: q * (0.3 + rnd()), tint: rnd() < 0.8 ? 'e3b34a' : 'dfe2e4' }) } }
  for (const [a, b] of [[[-r, -r], [r, -r]], [[r, -r], [r, r]], [[r, r], [-r, r]], [[-r, r], [-r, -r]]]) k.glass([b[0], 0.74, b[1]], [a[0], 0.74, a[1]], [a[0], h - 0.12, a[1]], [b[0], h - 0.12, b[1]])
  for (const x of [-r, r]) for (const z of [-r, r]) k.block(x, 0.74, z, 0.025, h - 0.86, 0.025, 'gold', { tint: 'b98f45', skip: 'yY' })
}
// ---- counters, public furniture
export function counter(k, { len = 2, d = 0.65, h = 1.0, mat = 'satin', tint = 'f1f1ef', top = 'graniteDark', logo, till = true } = {}) {
  k.box(-len / 2, 0.08, -d / 2, len / 2, h, d / 2, mat, { tint: mat === 'satin' ? tint : undefined, skip: 'yY', light: 6 }); k.box(-len / 2 + 0.04, 0, -d / 2 + 0.04, len / 2 - 0.04, 0.08, d / 2 - 0.04, 'satin', { tint: '3a3d41', skip: 'yY' }); k.box(-len / 2 - 0.03, h, -d / 2 - 0.04, len / 2 + 0.03, h + 0.045, d / 2 + 0.02, top)
  if (logo) { const a = k.aspect(logo), w = Math.min(len * 0.8, 0.5 * a); k.sign(logo, 0, (h - w / a) / 2 + 0.06, -d / 2 - 0.006, w, w / a, 0) }
  if (till) { k.block(len * 0.22, h + 0.045, 0.05, 0.2, 0.02, 0.18, 'satin', { tint: '1b1e21' }); k.block(len * 0.22, h + 0.06, 0.06, 0.04, 0.14, 0.03, 'satin', { tint: '1b1e21' }); k.at(len * 0.22, h + 0.16, 0.04, Math.PI, () => tv(k, 'desk', 0.38, { y: 0, glow: 0.6 })); k.box(len * 0.22 - 0.2, h + 0.15, 0.0, len * 0.22 + 0.2, h + 0.39, 0.015, 'satin', { tint: '202327' }) }
}
export function gates(k, w, n) { for (let i = 0; i <= n; i++) { const x = -w / 2 + (w * i) / n; k.box(x - 0.025, 0, -0.18, x + 0.025, 1.5, 0.18, 'satin', { tint: 'd9dcde', skip: 'y' }); k.box(x - 0.04, 0, -0.24, x + 0.04, 0.09, 0.24, 'satin', { tint: '4a4e53', skip: 'y' }) } }
export function bin(k, { tint = '2c3034' } = {}) { k.cyl(0, 0, 0, 0.17, 0.62, 'satin', 16, { tint, caps: '' }); k.cyl(0, 0.62, 0, 0.18, 0.05, 'steel', 16); k.disc(0, 0.672, 0, 0.11, true, 'matt', 12, { tint: '0c0d0e' }) }
export function extinguisher(k) { k.cyl(0, 0.75, -0.09, 0.07, 0.42, 'gloss', 12, { tint: 'c41f27' }); k.cyl(0, 1.17, -0.09, 0.03, 0.07, 'satin', 8, { tint: '1c1c1c' }); k.tube([[0.03, 1.2, -0.09], [0.1, 1.15, -0.1], [0.085, 0.95, -0.1]], 0.012, 'rubber', 5, { tint: '1a1a1a' }); k.box(-0.09, 1.38, -0.012, 0.09, 1.56, 0, 'satin', { tint: 'c41f27', skip: 'Z' }) }
export function plant(k, rnd, { h = 1.5 } = {}) {
  k.cyl(0, 0, 0, 0.21, 0.46, 'satin', 16, { r1: 0.27, tint: 'e9e6e0' }); k.disc(0, 0.44, 0, 0.255, true, 'ballast', 12, { tint: '6d5a48' })
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.1 + 0.5 * ((i % 5) / 5), l = h * (0.55 + 0.45 * rnd()), c = Math.cos(a), s = Math.sin(a), w = 0.07; const p = (t) => [c * r * t * t * 1.3, 0.44 + l * (t - 0.28 * t * t * (r * 1.6)), s * r * t * t * 1.3]
    for (let j = 0; j < 3; j++) { const p0 = p(j / 3), p1 = p((j + 1) / 3), q0 = 1 - j / 3, q1 = 1 - (j + 1) / 3; k.print('strap', [p0[0] - s * w, p0[1], p0[2] + c * w], [p0[0] + s * w, p0[1], p0[2] - c * w], [p1[0] + s * w, p1[1], p1[2] - c * w], [p1[0] - s * w, p1[1], p1[2] + c * w], { crop: [0, q1, 1, q0], n: [[c * 0.3, 0.95, s * 0.3]] }) } }
}
// Airport-like steel seats, as in the waiting hall.
export function seats(k, n = 4, { both = true } = {}) {
  const w = 0.58, L = n * w
  k.box(-L / 2, 0.36, -0.03, L / 2, 0.42, 0.03, 'steel', { tint: '9da2a6', skip: 'xX' })
  for (const x of [-L / 2 + 0.3, L / 2 - 0.3]) { k.box(x - 0.03, 0, -0.03, x + 0.03, 0.36, 0.03, 'steel', { skip: 'yY' }); k.box(x - 0.035, 0, both ? -0.52 : -0.4, x + 0.035, 0.03, both ? 0.52 : 0.2, 'steel') }
  for (const s of both ? [-1, 1] : [-1]) for (let i = 0; i < n; i++) k.at(-L / 2 + w * (i + 0.5), 0, 0, s > 0 ? Math.PI : 0, () => {
    const q = 0.25; const path = [[-0.52, 0.43], [-0.5, 0.445], [-0.3, 0.415], [-0.14, 0.4], [-0.075, 0.45], [-0.02, 0.86], [-0.005, 0.88]]
    const ring = (d) => path.map(([z, y], i) => { const p = path[Math.max(0, i - 1)], r = path[Math.min(path.length - 1, i + 1)], dz = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dz, dy); return [z - (dy / l) * d, y + (dz / l) * d] })
    const up = ring(0.012), lo = ring(-0.012)
    for (let i = 0; i + 1 < path.length; i++) { k.quad([q, up[i][1], up[i][0]], [-q, up[i][1], up[i][0]], [-q, up[i + 1][1], up[i + 1][0]], [q, up[i + 1][1], up[i + 1][0]], 'diamond', { tint: 'b9c0c6' }); k.quad([-q, lo[i][1], lo[i][0]], [q, lo[i][1], lo[i][0]], [q, lo[i + 1][1], lo[i + 1][0]], [-q, lo[i + 1][1], lo[i + 1][0]], 'steel', { tint: '8f969c' }); for (const X of [-q, q]) { const e = [[X, lo[i][1], lo[i][0]], [X, up[i][1], up[i][0]], [X, up[i + 1][1], up[i + 1][0]], [X, lo[i + 1][1], lo[i + 1][0]]]; k.quad(...e, 'steel', { tint: '8f969c', both: true }) } }
    { const e = path.length - 1; k.quad([q, up[e][1], up[e][0]], [-q, up[e][1], up[e][0]], [-q, lo[e][1], lo[e][0]], [q, lo[e][1], lo[e][0]], 'steel', { tint: '8f969c', both: true }) }
    for (const x of [-q - 0.02, q + 0.02]) k.box(x - 0.018, 0.4, -0.42, x + 0.018, 0.62, -0.36, 'steel', { skip: 'yY', tint: '8f969c' }), k.box(x - 0.025, 0.62, -0.46, x + 0.025, 0.65, -0.08, 'rubber', { tint: '24272a' })
  })
}
export function bench(k, len = 1.8) { for (const x of [-len / 2 + 0.2, len / 2 - 0.2]) { k.box(x - 0.03, 0, -0.22, x + 0.03, 0.42, 0.2, 'satin', { tint: '2b2f33', skip: 'yY' }); k.box(x - 0.03, 0.42, 0.16, x + 0.03, 0.84, 0.2, 'satin', { tint: '2b2f33', skip: 'y' }) } for (let i = 0; i < 4; i++) k.box(-len / 2, 0.42, -0.24 + i * 0.11, len / 2, 0.45, -0.15 + i * 0.11, 'oakWood', { tint: 'b98f66' }); for (let i = 0; i < 3; i++) k.box(-len / 2, 0.52 + i * 0.115, 0.13, len / 2, 0.61 + i * 0.115, 0.16, 'oakWood', { tint: 'b98f66' }) }
export function atm(k, { front = 'atm' } = {}) { k.box(-0.42, 0, -0.32, 0.42, 1.95, 0.32, 'gloss', { tint: '1766a8', skip: 'y' }); k.sign('atm', 0, 1.62, -0.325, 0.78, 0.2, 0, { glow: 0.8 }); k.box(-0.32, 0.92, -0.34, 0.32, 1.5, -0.32, 'satin', { tint: '1d2126', skip: 'Z' }); k.sign('desk', 0, 1.14, -0.345, 0.42, 0.28, 0, { glow: 0.9, mat: 'printGloss' }); k.box(-0.34, 0.78, -0.46, 0.34, 0.84, -0.32, 'steel', { skip: 'Z' }); k.box(-0.12, 0.845, -0.42, 0.08, 0.86, -0.34, 'satin', { tint: '9ea3a7' }); k.box(-0.2, 0.62, -0.33, 0.2, 0.68, -0.32, 'satin', { tint: '101316', skip: 'Z' }) }
export function kiosk(k) { const w = 0.27; const P = [[-0.3, 0], [0.2, 0], [0.2, 1.45], [0.02, 1.62], [-0.2, 0.95]]; for (let i = 1; i + 1 < P.length; i++) for (const s of [-1, 1]) { const a = P[0], b = P[i], c = P[i + 1], X = s * w; s > 0 ? k.tri([X, b[1], b[0]], [X, a[1], a[0]], [X, c[1], c[0]], 'gloss', { tint: 'eef0f1' }) : k.tri([X, a[1], a[0]], [X, b[1], b[0]], [X, c[1], c[0]], 'gloss', { tint: 'eef0f1' }) }
  k.quad([-w, 0, 0.2], [w, 0, 0.2], [w, 1.45, 0.2], [-w, 1.45, 0.2], 'gloss', { tint: 'eef0f1' }); k.quad([-w, 1.45, 0.2], [w, 1.45, 0.2], [w, 1.62, 0.02], [-w, 1.62, 0.02], 'gloss', { tint: 'eef0f1' })
  k.print('kiosk', [-w, 0, -0.3], [w, 0, -0.3], [w, 0.95, -0.2], [-w, 0.95, -0.2], { crop: [0, 0.42, 1, 1], mat: 'printGloss' }); k.print('kiosk', [-w, 0.95, -0.2], [w, 0.95, -0.2], [w, 1.62, 0.02], [-w, 1.62, 0.02], { crop: [0, 0, 1, 0.42], glow: 0.35, mat: 'printGloss' }) }
export function rollup(k, name) { k.box(-0.42, 0, -0.1, 0.42, 0.07, 0.1, 'steel'); k.box(-0.4, 0.07, -0.006, 0.4, 2.0, 0.006, 'satin', { tint: 'e6e6e4', skip: 'y' }); k.sign(name, 0, 0.09, -0.008, 0.78, 1.9, 0) }
export function chair(k, tint = 'b8322e') { k.box(-0.18, 0.44, -0.18, 0.18, 0.465, 0.18, 'paint', { tint }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.quad([x * 0.17 + 0.02, 0.44, z * 0.17], [x * 0.17 - 0.02, 0.44, z * 0.17], [x * 0.21 - 0.02, 0, z * 0.21], [x * 0.21 + 0.02, 0, z * 0.21], 'paint', { tint, both: true }); for (const x of [-0.17, 0.17]) k.box(x - 0.014, 0.46, 0.165, x + 0.014, 0.85, 0.19, 'paint', { tint, skip: 'yY' }); k.box(-0.185, 0.78, 0.165, 0.185, 0.86, 0.19, 'paint', { tint }); k.box(-0.05, 0.46, 0.17, 0.05, 0.8, 0.185, 'paint', { tint, skip: 'yY' }) }
export function diner(k, rnd, { seats: n = 4, tint = 'b8322e', wood = 'rustic' } = {}) {
  const w = n > 2 ? 1.2 : 0.7; k.box(-w / 2, 0.72, -0.35, w / 2, 0.76, 0.35, wood); k.block(0, 0.03, 0, 0.07, 0.69, 0.07, 'satin', { tint: '23262a', skip: 'yY' }); k.block(0, 0, 0, Math.min(w * 0.7, 0.6), 0.03, 0.42, 'satin', { tint: '23262a' })
  for (const s of [-1, 1]) for (let i = 0; i < n / 2; i++) { const x = n > 2 ? (i - 0.5) * 0.58 : 0; k.at(x + (rnd() - 0.5) * 0.05, 0, s * (0.52 + rnd() * 0.08), (s > 0 ? 0 : Math.PI) + (rnd() - 0.5) * 0.25, () => chair(k, tint)) }
  if (rnd() < 0.7) { const x = (rnd() - 0.5) * w * 0.5; k.box(x - 0.16, 0.76, -0.12, x + 0.16, 0.775, 0.12, 'satin', { tint: '8a2f2a' }); k.cyl(x + 0.08, 0.775, 0, 0.035, 0.11, 'satin', 10, { r1: 0.043, tint: 'f3f1ec' }); k.cyl(x - 0.06, 0.775, 0.01, 0.08, 0.02, 'gloss', 12, { r1: 0.1, tint: 'f7f6f2' }) }
}
// ---- outside
// A tree: trunk, boughs, and a crown of several rounded masses made of sprays of leaves that
// grow outwards. `n`: how many sprays; the far ones need fewer.
export function tree(k, rnd, { h = 7, pic = 'tree1', n = 170 } = {}) {
  const t = h * 0.34, top = [(rnd() - 0.5) * 0.5, t, (rnd() - 0.5) * 0.5], near = n > 100
  k.loft([0, 0.06, 0.35, 1].map((q) => { const r = h * 0.021 * (1.2 - 0.5 * q + (q === 0 ? 0.35 : 0)); return oval(top[0] * q, t * q, top[2] * q, r, r, near ? 12 : 7) }), 'bark', { smooth: true })
  const lobes = [[top[0], t + h * 0.4, top[2], h * 0.2]], turn = rnd() * 6
  for (let i = 0; i < 6; i++) { const a = turn + i * 1.047 + rnd() * 0.4, r = h * (0.17 + 0.05 * rnd()), y = t + h * (0.13 + 0.17 * rnd()), at = [top[0] + Math.cos(a) * r, y, top[2] + Math.sin(a) * r]; lobes.push([...at, h * (0.14 + 0.04 * rnd())]); k.tube([[top[0], t * 0.93, top[2]], [top[0] + Math.cos(a) * r * 0.4, t + (y - t) * 0.5, top[2] + Math.sin(a) * r * 0.4], at], h * 0.0075, 'bark', near ? 6 : 4) }
  k.tube([[top[0], t * 0.9, top[2]], [top[0], t + h * 0.38, top[2]]], h * 0.009, 'bark', near ? 6 : 4)
  const mid = [top[0], t + h * 0.22, top[2]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l) }, big = near ? 1 : Math.sqrt(170 / n) * 0.8
  for (let i = 0; i < n; i++) {
    const L = lobes[i % 7], u = 1 - 1.75 * ((i + 0.5) / n), a = i * 2.39996 + rnd() * 0.5, q = Math.sqrt(Math.max(0, 1 - u * u)), dir = [Math.cos(a) * q, u, Math.sin(a) * q], deep = 0.45 + 0.6 * Math.sqrt(rnd())
    const c = [0, 1, 2].map((d) => L[d] + dir[d] * L[3] * deep), s = h * (0.082 + 0.03 * rnd()) * big
    // The spray points outwards and a little up, turned at random about its own stem.
    const Y = unit([dir[0] * 0.8 + (rnd() - 0.5) * 0.9, dir[1] * 0.5 + 0.35 + (rnd() - 0.5) * 0.7, dir[2] * 0.8 + (rnd() - 0.5) * 0.9]), b = rnd() * 6.283, w = unit([Math.cos(b), rnd() - 0.5, Math.sin(b)]), dot = w[0] * Y[0] + w[1] * Y[1] + w[2] * Y[2], X = unit(w.map((v, d) => v - Y[d] * dot))
    const P = (m, o) => [0, 1, 2].map((d) => c[d] + X[d] * m * s + Y[d] * o * s), N = (m, o) => { const p = P(m * 0.7, o * 0.7); return unit([0, 1, 2].map((d) => (p[d] - mid[d]) * 0.6 + (p[d] - L[d]) * 1.1 + (d === 1 ? h * 0.05 : 0))) }
    const shade = Math.round(178 + 62 * (deep - 0.45) / 0.6 + 12 * (rnd() - 0.5)); k.print(pic, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), { mat: 'leaf', n: [N(1, -1), N(-1, -1), N(-1, 1), N(1, 1)], tint: [shade * 0.93, shade * 0.97, shade - 12].map(Math.round) })
  }
}
export function lampPost(k, { h = 6 } = {}) { k.cyl(0, 0, 0, 0.11, 0.6, 'satin', 10, { tint: '3a4046' }); k.cyl(0, 0.6, 0, 0.065, h - 0.6, 'satin', 10, { r1: 0.045, tint: '3a4046' }); k.box(-0.9, h - 0.03, -0.09, 0.9, h + 0.04, 0.09, 'satin', { tint: '3a4046' }); for (const x of [-0.62, 0.62]) k.box(x - 0.24, h - 0.045, -0.075, x + 0.24, h - 0.03, 0.075, 'lamp', { tint: 'fff3df', glow: 0.8, skip: 'xXzZY' }) }
// A saloon car: a skin over many cross-sections, with real wheel arches, glass and door gaps.
const along = (pts, z) => { // smooth line through [z, value] pairs
  let i = 0; while (i < pts.length - 2 && z > pts[i + 1][0]) i++
  const at = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], h = c[0] - b[0], t = Math.max(0, Math.min(1, (z - b[0]) / h))
  const lim = (m, p, q) => (p * q <= 0 ? 0 : Math.sign(m) * Math.min(Math.abs(m), 3 * Math.min(Math.abs(p), Math.abs(q)))), s0 = b === a ? 0 : (b[1] - a[1]) / (b[0] - a[0]), s1 = (c[1] - b[1]) / h, s2 = d === c ? 0 : (d[1] - c[1]) / (d[0] - c[0]), m0 = lim((s0 + s1) / 2, s0, s1), m1 = lim((s1 + s2) / 2, s1, s2)
  return b[1] * (2 * t ** 3 - 3 * t * t + 1) + m0 * h * (t ** 3 - 2 * t * t + t) + c[1] * (3 * t * t - 2 * t ** 3) + m1 * h * (t ** 3 - t * t)
}
const CAR = {
  top: [[-2.2, 0.66], [-2.05, 0.78], [-1.6, 0.89], [-1.02, 0.98], [-0.28, 1.37], [0.2, 1.46], [0.75, 1.43], [1.2, 1.28], [1.68, 1.08], [2.05, 1.05], [2.2, 0.95]],
  belt: [[-2.2, 0.62], [-2.05, 0.7], [-1.6, 0.81], [-1.0, 0.89], [0.4, 0.93], [1.6, 0.97], [2.05, 0.96], [2.2, 0.88]],
  half: [[-2.2, 0.66], [-2.1, 0.78], [-1.8, 0.87], [-1.2, 0.91], [1.3, 0.915], [1.9, 0.87], [2.1, 0.8], [2.2, 0.7]],
  roof: [[-2.2, 0.5], [-1.9, 0.68], [-1.05, 0.72], [-0.28, 0.58], [0.6, 0.57], [1.2, 0.6], [1.75, 0.68], [2.05, 0.66], [2.2, 0.54]],
}
// Closes the end of a skin: `s` is the way the end faces along z.
export function cap(k, ring, s, mat, o = {}) { const n = ring.length; for (let j = 0; j < n / 2 - 1; j++) k.quad(ring[j], ring[j + 1], ring[n - 2 - j], ring[n - 1 - j], (typeof mat === 'function' ? mat(j) : mat), { ...o, tint: typeof o.tint === 'function' ? o.tint(j) : o.tint, both: true, n: [[0, 0, s]] }) }
const AXLE = 1.34, ARCH = 0.385, GAPS = [-0.62, 0.3, 1.02]
const CUTS = [...new Set([-2.2, -2.14, -2.05, -1.9, ...[-AXLE, AXLE].flatMap((m) => [-1, -0.92, -0.72, -0.4, 0, 0.4, 0.72, 0.92, 1].map((t) => +(m + t * ARCH).toFixed(3))), -1.02, -0.8, -0.28, -0.05, 0.06, 0.2, 0.56, 0.8, 1.2, 1.68, 1.82, 1.95, 2.06, 2.15, 2.2, ...GAPS.flatMap((g) => [g, +(g + 0.014).toFixed(3)])])].sort((p, q) => p - q)
export function car(k, tint = 'b9bdc1', { taxi = false } = {}) {
  const ring = (z) => {
    const w = along(CAR.half, z), belt = along(CAR.belt, z), top = Math.max(belt + 0.035, along(CAR.top, z)), r = along(CAR.roof, z), d = Math.min(Math.abs(z - AXLE), Math.abs(z + AXLE)), lo = Math.max(Math.abs(z) > 2 ? 0.27 : 0.2, d < ARCH ? 0.31 + Math.sqrt(ARCH * ARCH - d * d) : 0), mid = Math.max(lo + 0.02, 0.5)
    const side = [[w * 0.93, lo], [w * 0.985, lo + 0.015], [w, mid], [w * 0.99, belt - 0.05], [w * 0.95, belt], [r + 0.02, top - 0.045], [r * 0.86, top - 0.006], [r * 0.4, top + 0.01]]
    return [...side.map(([x, y]) => [x, y, z]), ...side.reverse().map(([x, y]) => [-x, y, z])]
  }
  const R = CUTS.map(ring), z = (i) => (CUTS[i] + CUTS[i + 1]) / 2, dark = '14181b'
  const kind = (i, j) => { const e = j < 7 ? j : 14 - j, m = z(i); if (CUTS[i + 1] - CUTS[i] < 0.0145 && GAPS.includes(CUTS[i]) && e >= 1 && e <= 3) return 'gap'
    if (e === 4 && m > -0.62 && m < 1.45 && !(m > 0.26 && m < 0.36)) return 'glass'; if (e >= 5 && ((m > -1.0 && m < -0.28) || (m > 0.8 && m < 1.68))) return 'glass'
    if (e === 3 && m < -1.95) return 'lamp'; if ((e === 3 || e === 2) && m > 2.0) return e === 3 ? 'tail' : ''; return e === 0 ? 'under' : '' }
  k.loft(R, 'car', { smooth: true, closed: false, tint, matAt: (i, j) => ({ glass: 'gloss', lamp: 'gloss', tail: 'gloss', gap: 'matt', under: 'matt' })[kind(i, j)], tintAt: (i, j) => ({ glass: dark, lamp: 'eef3f5', tail: 'a3131a', gap: '202326', under: '202326' })[kind(i, j)] || tint })
  for (const [g, s] of [[R[0], -1], [R.at(-1), 1]]) cap(k, g, s, (j) => (j < 1 ? 'matt' : 'car'), { tint: (j) => (j < 1 ? '1d2023' : tint) })
  k.box(-0.5, 0.42, -2.225, 0.5, 0.54, -2.19, 'satin', { tint: '16191b', skip: 'Z' }); for (const s of [-1, 1]) { k.box(-0.26, s < 0 ? 0.33 : 0.6, s * 2.215 - 0.012, 0.26, s < 0 ? 0.42 : 0.71, s * 2.215 + 0.012, 'satin', { tint: 'f1f2f0' }); k.box(s * 0.97 - 0.09, 0.92, -0.72, s * 0.97 + 0.09, 1.04, -0.58, 'car', { tint }) }
  for (const s of [-1, 1]) for (const c of [-AXLE, AXLE]) k.at(s * 0.79, 0.31, c, 0, () => {
    const n = 18, r = 0.31, X = s * 0.12, P = (i, q, x = X) => [x, q * Math.sin((i / n) * 6.28319), q * Math.cos((i / n) * 6.28319)], N = (i) => [0, Math.sin((i / n) * 6.28319), Math.cos((i / n) * 6.28319)]
    for (let i = 0; i < n; i++) { k.quad(P(i, r, -X), P(i, r), P(i + 1, r), P(i + 1, r, -X), 'rubber', { tint: '1b1c1d', n: [N(i), N(i), N(i + 1), N(i + 1)], both: true })
      for (const [p, m, x, col] of [[r, 0.205, X, '1b1c1d'], [0.205, 0.05, i % 3 === 2 ? X - s * 0.07 : X - s * 0.015, i % 3 === 2 ? '15171a' : 'b4b9bd'], [0.05, 0, X, '8d9296']]) { k.quad(P(i, p, x), P(i + 1, p, x), P(i + 1, m, x), P(i, m, x), 'satin', { tint: col, n: [[s, 0, 0]], both: true }) } }
  })
  for (const c of [-AXLE, AXLE]) k.box(-0.7, 0.3, c - 0.36, 0.7, 0.66, c + 0.36, 'matt', { tint: '131516', skip: 'yY' })
  if (taxi) k.block(0, 1.46, 0.15, 0.4, 0.14, 0.16, 'satin', { tint: 'f4c21f' })
}
