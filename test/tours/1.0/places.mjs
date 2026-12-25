// Tour 1.0, without a browser: every place of the map can be reached on foot, nobody can stand in
// a wall, every flight carries both ways it should, and nothing hangs at head height over a flight.
import { FLOORS, FLIGHTS, levels, nodes } from '../../../web/tours/1.0/plan.js';
import { build } from '../../../web/tours/1.0/build.js';
import { MATERIALS, STRIDE } from '../../../web/tours/1.0/kit.js';
import { Walker, free, planSpot, planFree, nearby, heightOf, heightOn, join, EYE } from '../../../web/tours/1.0/walk.js';

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail) });
const kit = build();
check('no picture is missing', kit.missing.size === 0, [...kit.missing].join());

// Flood each height from the arrival places of its floors; doors join floors of one height.
const STEP = 0.2, reached = new Map(), key = (y, i, j) => `${y.toFixed(1)}|${i}|${j}`;
const queue = [];
const visit = (y, i, j) => { const k = key(y, i, j); if (reached.has(k) || !free(y, i * STEP, j * STEP)) return; reached.set(k, 1); queue.push([y, i, j]); };
visit(-5.2, Math.round(5.2 / STEP), Math.round(-46 / STEP));
for (let done = 0, more = true; more;) {
  for (; done < queue.length; done++) { const [y, i, j] = queue[done]; visit(y, i + 1, j); visit(y, i - 1, j); visit(y, i, j + 1); visit(y, i, j - 1); }
  more = false;
  // a flight whose one end can be reached opens the other
  for (const f of FLIGHTS) for (const [y, u, out, Y, U, back, dir] of [[f.y0, f.u0, -f.sign, f.y1, f.u1, f.sign, 1], [f.y1, f.u1, f.sign, f.y0, f.u0, -f.sign, -1]]) for (const l of f.lanes) {
    if (l.belt && l.belt !== dir) continue;
    const s = (l.a + l.b) / 2, near = (a, b, c) => { const [x, z] = join(f, b + c * 0.5, s); return [a, Math.round(x / STEP), Math.round(z / STEP)]; };
    const p = near(y, u, out), q = near(Y, U, back);
    if (reached.has(key(...p)) && !reached.has(key(...q))) { if (free(q[0], q[1] * STEP, q[2] * STEP)) { visit(...q); more = true; } else check(`the end of ${f.id} is open`, false, q.map((v, i) => (i ? v * STEP : v)).join()); }
  }
}
const close = (y, x, z) => { const i = Math.round(x / STEP), j = Math.round(z / STEP); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (reached.has(key(y, i + a, j + b))) return true; return false; };
for (const L of Object.values(levels)) {
  const y = heightOf(L.id, L.at[0], L.at[1]);
  check(`arrival ${L.id}`, planFree(L, L.at[0], L.at[1]), L.at.join());
  if (!['5', '6'].includes(L.id)) check(`on foot to ${L.id}`, close(y, L.at[0], L.at[1]));
}
for (const n of nodes) {
  const [x, z] = planSpot(n), L = levels[n.level], y = n.y ?? heightOf(n.level, x, z), bad = [];
  if (!planFree(L, x, z, y)) bad.push('stands in a wall'); if (!['5', '6'].includes(n.level) && !close(y, x, z)) bad.push('cannot be reached'); if (n.to.length && nearby(L, x, z, y) !== n) bad.push(`the action there is ${nearby(L, x, z, y)?.name}`);
  if (planSpot(n) === L.at) bad.push('has no place of its own');
  if (bad.length) check(`${n.level} ${n.name} (${n.id})`, false, `${bad.join(', ')} at ${x.toFixed(1)},${z.toFixed(1)}`);
}
check(`${nodes.length} places have a spot`, true);

// Ride and climb every lane, there and back. Platforms 2 and 3, 4 and 5 are two sides of one island.
const pair = (id) => ({ P3: 'P2', P5: 'P4' })[id] || id;
for (const f of FLIGHTS) for (const l of f.lanes) for (const up of l.belt ? [l.belt > 0] : [true, false]) {
  const [y, u, out, Y] = up ? [f.y0, f.u0, -f.sign, f.y1] : [f.y1, f.u1, f.sign, f.y0], [x, z] = join(f, u + out * 0.9, (l.a + l.b) / 2), w = new Walker().put(x, z, y), [dx, dz] = join(f, -out, 0);
  let been = false; for (let t = 0; t < 30 && !(been && !w.on && !w.glide); t += 1 / 60) { been ||= !!w.on; const v = (l.belt && w.on) || (been && !w.on) ? 0 : 4 / 60; w.step(dx * v, dz * v, 1 / 60); }
  check(`${f.id} ${l.belt ? 'belt' : 'stair'} ${up ? 'up' : 'down'}`, w.y === Y && !w.on && pair(w.level) === pair(up ? f.high : f.low), `y ${w.y} level ${w.level} at ${w.x.toFixed(2)},${w.z.toFixed(2)}`);
  if (l.belt) { const v = new Walker(), [a, b] = join(f, (up ? f.u1 : f.u0) + (up ? 1 : -1) * f.sign * 0.9, (l.a + l.b) / 2); v.put(a, b, Y); for (let i = 0; i < 120; i++) v.step(-dx * 0.06, -dz * 0.06, 1 / 60); check(`${f.id} belt ${up ? 'up' : 'down'} cannot be entered against its way`, !v.on && v.y === Y, `y ${v.y}`); }
}

// Head room: nothing solid in a box around the head of someone on a flight.
{
  const tri = []; for (const c of kit.chunks.values()) for (const l of ['solid', 'print']) { const ix = c.index[l]; for (let i = 0; i < ix.length; i += 3) tri.push([c, ix[i], ix[i + 1], ix[i + 2]]); }
  const box = (t) => { const [c, ...v] = t, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const i of v) for (let k = 0; k < 3; k++) { const q = c.f[i * 8 + k]; lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); } return [lo, hi]; };
  const all = tri.map((t) => [t, ...box(t)]);
  // clips the triangle against the head's box to be exact, not only its bounds
  const meets = ([c, ...v], lo, hi) => { let poly = v.map((i) => [c.f[i * 8], c.f[i * 8 + 1], c.f[i * 8 + 2]]); for (let k = 0; k < 3; k++) for (const [s, lim] of [[1, lo[k]], [-1, -hi[k]]]) { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = a[k] * s - lim, db = b[k] * s - lim; if (da >= 0) out.push(a); if (da * db < 0) out.push(a.map((q, j) => q + ((b[j] - q) * da) / (da - db))); } poly = out; if (poly.length < 3) return false; } return true; };
  for (const f of FLIGHTS) for (const l of f.lanes) {
    const hits = new Set(), [x0, z0] = join(f, Math.min(f.u0, f.u1) - 1.5, l.a), [x1, z1] = join(f, Math.max(f.u0, f.u1) + 1.5, l.b), boxes = all.filter(([, a, b]) => b[0] > x0 && a[0] < x1 && b[2] > z0 && a[2] < z1);
    for (let i = 0; i <= 90; i++) { const u = f.u0 - f.sign * 1 + ((f.u1 - f.u0 + f.sign * 2) * i) / 90, y = heightOn(f, u) + EYE, s = (l.a + l.b) / 2, w = Math.max(0.05, (l.b - l.a) / 2 - 0.3), [ax, az] = join(f, u, s), [hw, hd] = f.axis === 'z' ? [w, 0.12] : [0.12, w], lo = [ax - hw, y - 0.55, az - hd], hi = [ax + hw, y + 0.22, az + hd];
      for (const [t, a, b] of boxes) if (a[0] < hi[0] && b[0] > lo[0] && a[1] < hi[1] && b[1] > lo[1] && a[2] < hi[2] && b[2] > lo[2] && meets(t, lo, hi)) hits.add(`${MATERIALS[t[0].b[t[1] * STRIDE + 15] & 127].name} in ${t[0].zone} at ${ax.toFixed(1)},${y.toFixed(1)},${az.toFixed(1)}`); }
    check(`head room on ${f.id} ${l.belt ? (l.belt > 0 ? 'up belt' : 'down belt') : 'stair'}`, !hits.size, [...hits].slice(0, 3).join('; '));
  }
}
check('nobody can leave the building through a wall', [...reached.keys()].every((k) => { const [y, i, j] = k.split('|').map(Number); const x = i * STEP, z = j * STEP; return FLOORS.some((f) => Math.abs(f.y - y) < 0.06 && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) || FLIGHTS.some((f) => [[f.y0, f.u0], [f.y1, f.u1]].some(([h, u]) => Math.abs(h - y) < 0.06 && Math.abs((f.axis === 'z' ? z : x) - u) < 0.51)); }));

for (const r of results) if (!r.ok) console.log(`FAIL  ${r.name}  -> ${r.detail}`);
const bad = results.filter((r) => !r.ok).length;
console.log(`${results.length - bad} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
