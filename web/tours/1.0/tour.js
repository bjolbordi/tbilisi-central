// The tour: what the visitor's hands do, where that takes them, and the words around the picture.
// The station itself comes from stage.js, fetched when the tour is first opened.
import { stationPlan, levels, nodes } from './plan.js'
import { Walker, EYE, planSpot, planFree, nearby, heightOf } from './walk.js'
import { mark, iconOf, STOP_ICONS } from './icons.js'
import { floorMap, smallMap, follow } from './map.js'
import { say } from './words.js'

const { sin, cos, PI, abs, min, max, hypot, atan2 } = Math
const tour = document.getElementById('tour'), $ = (s) => tour.querySelector(s)
const canvas = $('canvas'), stick = $('#stick'), dock = $('#stops'), routes = $('#routes'), guide = $('#guide'), choices = $('#choices'), veil = $('#veil'), mini = $('#mini'), other = $('#otherRide'), advance = $('#advance'), hint = $('#hint'), load = $('#load')
const still = matchMedia('(prefers-reduced-motion: reduce)')
const LEVELS = ['-1', '0', '1', '3', '4', '5', '6', 'P1', 'P2', 'P3', 'P4', 'P5']
const num = (id) => String(id).replace('-', '−') // a minus sign, not a hyphen
const caption = (id) => say(id === 'out' ? 'მოედანი' : String(id).startsWith('P') ? id : `რუკა ${num(id)}`)
const plate = (id) => say({ '-1': 'ქვედა', 0: 'I დონე', 1: 'II დონე', 3: 'III დონე' }[id] || levels[id].name)
const turn = (a) => atan2(sin(a), cos(a))

// ---- the visitor
const me = new Walker()
let yaw = 0, pitch = 0, zoom = 1
let selected = null, action = null // the place chosen on the map; what the big button does
let flight = null, fade = null, goal = null, rush = 0 // carried by the camera, through a door, to a point on the floor, to the end of an escalator
let speed = [0, 0]
const keys = new Set(), held = (k) => +keys.has(k), joy = { id: null, x: 0, y: 0 }
const level = () => levels[me.level]
const inside = () => me.level !== 'out'
const eye = () => (flight ? flight.eye : [me.x, me.y + EYE, me.z])
const reset = () => { keys.clear(); joy.id = null; joy.x = joy.y = 0; stick.firstChild.style.transform = ''; drag = null }

// ---- the picture
let stage = null, coming = null, Zones = null, raf = 0, last = 0, drawn = 0, drewLast = false, dirty = true, cut = true, rested = 0
const lens = () => { const a = canvas.width / canvas.height; return max(0.86, min(1.42, a * 1.3)) * zoom }
function view() {
  const p = eye(), on = me.on, zones = on ? [Zones.zoneAt(on.f.low, me.x), Zones.zoneAt(on.f.high, me.x)] : [Zones.zoneAt(me.level, p[0])]
  if (flight) zones.push(Zones.zoneAt(flight.from, flight.path[0][0]), Zones.zoneAt(flight.to, flight.path.at(-1)[0]))
  // The polished floor that mirrors the hall: on stairs the lower one, until the eye is above the next.
  const floor = flight ? flight.floor : on ? (on.f.y1 < p[1] && cos(yaw - (on.f.axis === 'z' ? 0 : PI / 2)) * on.f.sign > 0 ? on.f.y1 : on.f.y0) : me.y
  return { eye: p, yaw, pitch, zoom: lens(), zones: [...new Set(zones)], floor }
}
function paint(now) { stage.draw(view(), now, { cut, still: still.matches }); cut = dirty = false; drawn = now }

function frame(now) {
  if (!tour.open) return
  raf = requestAnimationFrame(frame)
  const gap = now - last, dt = min(0.1, gap / 1000); last = now
  if (!stage?.ready || tour.dataset.state !== 'ready') return
  if (veil.hidden) move(now, dt)
  if (dirty) words()
  const alive = stage.belts && !still.matches
  if (dirty || stage.settling || (alive && now - drawn > 30)) {
    const steady = drewLast && dirty; paint(now); rested = now; if (steady && stage.pace(gap)) dirty = true; drewLast = true
  } else { drewLast = false; if (now - rested > 250 && stage.idle(view().zones)) dirty = true }
}

// ---- moving
function move(now, dt) {
  if (fade) return passing(now)
  if (flight) return flying(now)
  const turning = held('ArrowRight') - held('ArrowLeft'), tilt = held('KeyQ') - held('KeyE')
  if (turning || tilt) { yaw += turning * dt * 1.9; pitch = max(-1.32, min(1.32, pitch + tilt * dt)); if (turning) selected = null; dirty = true }
  let a = joy.x + held('KeyD') - held('KeyA'), b = joy.y + held('KeyW') + held('ArrowUp') - held('KeyS') - held('ArrowDown')
  const size = max(1, hypot(a, b)), pace = inside() ? 4.4 : 5.6
  if (a || b) { goal = null; rush = 0; if (selected) selected = null; if (zoom !== 1) zoom = max(1, zoom - dt * 3) }
  let want = [((a * cos(yaw) + b * sin(yaw)) / size) * pace, ((b * cos(yaw) - a * sin(yaw)) / size) * pace]
  if (rush && me.on) { const { f } = me.on, v = rush * f.sign * 6; want = f.axis === 'z' ? [0, v] : [v, 0] } else if (goal && !me.on) want = toGoal(pace, dt)
  const k = still.matches ? 1 : 1 - Math.exp(-dt * 11); speed = speed.map((v, i) => v + (want[i] - v) * k); if (!want[0] && !want[1] && hypot(...speed) < 0.05) speed = [0, 0]
  const was = me.on, floor = me.level
  const moved = me.step(speed[0] * dt, speed[1] * dt, dt)
  if (goal && !goal.board && !me.on) { goal.stuck = moved ? 0 : (goal.stuck || 0) + dt; if (goal.stuck > 0.25) goal = null }
  if (me.on && !was) { if (goal?.board) selected = null; goal = null; if (still.matches && me.on.lane.belt) landing(me.on.up) }
  if (!me.on && was) rush = 0
  if (me.wrongWay > 1.55) tell(me.on ? '' : say(nearLane() > 0 ? 'ეს ესკალატორი ზემოთ მიდის' : 'ეს ესკალატორი ქვემოთ მიდის'))
  if (me.level !== floor) arrive()
  if (moved) dirty = true
}
// The way the nearest belt carries: 1 up, -1 down.
function nearLane() { let best = 1, d = 9; for (const f of stationPlan.flights) for (const l of f.lanes) if (l.belt && (abs(f.y0 - me.y) < 0.1 || abs(f.y1 - me.y) < 0.1)) { const at = abs(f.y0 - me.y) < 0.1 ? f.u0 : f.u1, q = hypot(max(l.a - me.x, 0, me.x - l.b), me.z - at); if (q < d) { d = q; best = l.belt } } return best }
function toGoal(pace, dt) {
  const leg = goal.legs[0], x = leg[0] - me.x, z = leg[1] - me.z, d = hypot(x, z)
  if (goal.yaw != null) yaw += turn(goal.yaw - yaw) * min(1, dt * 5)
  if (d < 0.1) { goal.legs.shift(); if (!goal.legs.length) { goal = null; return [0, 0] } return toGoal(pace, dt) }
  const v = min(pace, max(0.7, d * 5)); return [(x / d) * v, (z / d) * v]
}
// Can someone walk there in a straight line? Tried out by a double who takes the same steps.
function clear(from, legs) {
  const w = new Walker().put(from.x, from.z, from.y)
  for (const [x, z] of legs) for (let i = 0; i < 160; i++) { const a = x - w.x, b = z - w.z, d = hypot(a, b); if (w.on || d < 0.1) break; const s = min(0.12, d); w.step((a / d) * s, (b / d) * s, 0); if (i === 159) return null }
  const [x, z] = legs.at(-1); return w.on || hypot(x - w.x, z - w.z) < 0.15 ? w : null
}

// Straight to a place: the picture changes at once.
function put(x, z, heading, y, { poi = null, tilt = 0.035 } = {}) {
  me.put(x, z, y); yaw = heading; pitch = tilt; zoom = 1; flight = goal = null; rush = 0; speed = [0, 0]; selected = poi; cut = dirty = true; arrive()
}
const land = (id) => { const [x, z, h] = levels[id].at; put(x, z, h, heightOf(id, x, z)) }
const visit = (n) => { const [x, z, h] = planSpot(n); put(x, z, h, n.y ?? heightOf(n.level, x, z), { poi: n }) }
// Through a door, by lift or by the closed stairs: the picture goes dark for a moment.
function pass(done, { climb = 0 } = {}) {
  reset(); goal = null; canvas.focus({ preventScroll: true })
  if (still.matches) { done(); return }
  fade = { start: performance.now(), done, climb, pitch }
}
function passing(now) {
  const t = (now - fade.start) / 260
  if (fade.done && t >= 1) { const { done } = fade; done(); fade.done = null; fade.start = now + 90 } else if (!fade.done && t >= 1) { canvas.style.opacity = ''; fade = null; return }
  canvas.style.opacity = String(fade.done ? max(0, 1 - t) : max(0, min(1, t))); if (fade.done && fade.climb) pitch = fade.pitch + (fade.climb * 0.3 - fade.pitch) * max(0, t)
  dirty = true
}
// Along a line of points, without steps: over the terrace to the entrance, or through a door.
function fly(path, heading, to, y, time, tilt = 0.035) {
  const [x, , z] = path.at(-1); if (still.matches) return put(x, z, heading, y, { tilt })
  flight = { path: [eye(), ...path], from: me.level, to, y, yaw, pitch, heading: yaw + turn(heading - yaw), tilt, start: performance.now(), time, eye: eye(), floor: me.y }; goal = null; reset(); canvas.focus({ preventScroll: true })
}
function flying(now) {
  const f = flight, t = min(1, (now - f.start) / f.time), u = t * t * (3 - 2 * t), P = f.path, q = u * (P.length - 1), i = min(P.length - 2, Math.floor(q)), v = q - i
  const at = (j) => P[max(0, min(P.length - 1, j))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
  f.eye = b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * v + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * v * v + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v ** 3))
  const w = min(1, t * 1.5), s = w * w * (3 - 2 * w); yaw = f.yaw + (f.heading - f.yaw) * s; pitch = f.pitch * (1 - s) + f.tilt * s + (f.dip || 0) * sin(PI * t); if (t > 0.35) f.floor = f.y; dirty = true
  if (t >= 1) { const [x, , z] = P.at(-1); flight = null; me.put(x, z, f.y); arrive() }
}
// The other end of the flight the visitor stands on.
function landing(up) {
  const { f, s, lane } = me.on, y = up ? f.y1 : f.y0, at = up ? f.u1 + f.sign * 0.5 : f.u0 - f.sign * 0.5, [x, z] = f.axis === 'z' ? [s, at] : [at, s]; void lane
  const tilt = pitch, h = yaw; put(x, z, h, y, { tilt })
}

// ---- what a place offers
function use(n) {
  if (!n) return openMap()
  if (!n.to.length) return visit(n)
  if (n.run) return board(n)
  if (n.to.length === 1 && !['steps', 'lift', 'hotel', 'red'].includes(n.type)) return through(n, n.to[0])
  choose(n)
}
function board(n) {
  const lane = [n.x, n.near + n.heading * 0.5], [x, z, h] = planSpot(n); selected = null; canvas.focus({ preventScroll: true }); reset()
  const same = abs(me.y - (n.up ? n.run.y0 : n.run.y1)) < 0.05 && !me.on
  const legs = same && (hypot(me.x - x, me.z - z) < 0.3 || abs(me.x - n.x) < 0.3 ? clear(me, [lane]) && [lane] : hypot(me.x - x, me.z - z) < 6 && clear(me, [[x, z], lane]) && [[x, z], lane])
  if (!legs) put(x, z, h, n.up ? n.run.y0 : n.run.y1)
  goal = { legs: legs || [lane], yaw: h, board: true }; dirty = true
  if (still.matches) { const w = me.on ? me : clear(me, goal.legs); if (w?.on) { me.on = w.on; me.settle(); yaw = h; goal = null; landing(n.up) } }
}
function through(n, id) {
  if (n.run) return board(n)
  const same = (a, b) => abs(a - b) < 0.05
  // Doors on the level: one walks through them.
  if (id === 'out' && inside()) {
    const twin = levels.out.items.find((m) => same(m.y, me.y)); if (!twin) return pass(() => land('out'))
    return doorway(n, [n.x, -3.4], PI, 'out')
  }
  if (n.level === 'out') return doorway(n, [n.x, 1.9], levels[id].at[2], id)
  if ((n.level === '1' && id === 'P1') || (n.level === 'P1' && id === '1')) return doorway(n, [n.x, id === 'P1' ? 26.6 : 21.9], id === 'P1' ? 0.9 : PI, id)
  // Lifts, stairs behind doors, and the ways to the far platforms.
  const L = levels[id], there = L.items.find((m) => m.type === n.type && m.name === n.name && m.to.includes(n.level)) || L.items.find((m) => m.type === n.type && m.to.includes(n.level)) || L.items.find((m) => m.to.includes(n.level))
  pass(() => { if (!there) return land(id); const [x, z, h] = planSpot(there); put(x, z, h + PI, there.y ?? heightOf(id, x, z)) }, { climb: n.type === 'steps' ? Math.sign(L.y - levels[n.level].y) : 0 })
}
function doorway(n, [x, z], heading, to) {
  const far = hypot(me.x - x, me.z - z), y = me.y + EYE, front = n.z < 1 ? Math.sign(me.z - n.z) * 0.9 : 0
  fly([[x, y, n.z + front], [x, y, z]], heading, to, me.y, max(900, min(2600, far * 330)))
}
// From the square: up over the edge of the terrace and in at the main entrance.
function enter() {
  const [x, z, h] = levels[0].at, y = levels[0].y + EYE
  if (still.matches || me.y > -1 || me.z > -15 || abs(me.x - 5.2) > 15) return still.matches ? land('0') : pass(() => land('0'))
  const from = eye(), k = max(0.35, min(1, (-15 - me.z) / 30)); fly([[from[0] * 0.6 + 3.4, 1.2, -14 - 17 * k], [8.6, 4.4, -15.5], [x, y + 0.55, -6.5], [x, y, z]], h, '0', 0, 2600 + 2600 * k)
}

// ---- the big button, the map and the names
function words() {
  const L = level(), id = L.id, out = !inside(), on = me.on
  let title, label, symbol, turnHead = null
  if (on || flight) { action = on ? null : action } else {
    const ahead = L.links.find((m) => me.x > m.lane.a - 0.5 && me.x < m.lane.b + 0.5 && (m.near - me.z) * m.heading >= -0.1 && abs(m.near - me.z) < 2.9 && cos(yaw) * m.heading > 0.3)
    const n = ahead || nearby(L, me.x, me.z, me.y), off = n && cos(yaw - atan2((n.run ? n.x : max(n.a, min(n.b, me.x))) - me.x, (n.run ? n.near + n.heading : max(n.c, min(n.d, me.z))) - me.z)) < -0.3 && selected !== n
    action = n?.to.length && !off ? n : null; if (selected && !selected.to.length && hypot(me.x - planSpot(selected)[0], me.z - planSpot(selected)[1]) < 0.6) action = null
    turnHead = off ? null : n
  }
  const up = on && (on.lane.belt ? on.lane.belt > 0 : on.up)
  if (on) { title = say(on.lane.belt ? 'ესკალატორი' : 'კიბე') + ' · ' + caption(up ? on.f.high : on.f.low); label = say(up ? 'ბოლომდე ასვლა' : 'ბოლომდე ჩასვლა'); symbol = up ? 'up' : 'down' } else {
    const shown = action || (selected?.level === id ? selected : turnHead); title = shown?.run ? say(`ესკალატორი ${shown.run.bank}`) : say(shown?.name || L.name)
    const n = action
    if (!n) { label = say(out ? 'შესვლა' : 'სივრცეები'); symbol = out ? 'enter' : 'map' } else if (n.run) { label = say(n.up ? 'ასვლა' : 'ჩასვლა') + ' · ' + caption(n.to[0]); symbol = iconOf(n) } else if (n.level === 'out') { label = say('შესვლა') + ' · ' + caption(n.to[0]); symbol = 'enter' } else if (n.to[0] === 'out') { label = say(n.level === '3' ? 'მოედანზე დაბრუნება' : 'გასვლა'); symbol = 'leave' } else if (n.level === '1' && n.type === 'rail') { label = say('ბაქანზე გასვლა'); symbol = 'train' } else { label = say(n.name); symbol = iconOf(n) }
  }
  const text = out ? title : `${num(id)} · ${title}`; if ($('#zone').textContent !== text) $('#zone').textContent = text
  button(advance, label, symbol)
  const pair = !on && !flight && action?.run && L.links.find((m) => m !== action && m.run.bank === action.run.bank && hypot(m.x - me.x, m.near - me.z) < 7.2 && m.up !== action.up)
  other.hidden = !pair; if (pair) { button(other, say(pair.up ? 'ასვლა' : 'ჩასვლა') + ' · ' + caption(pair.to[0]), iconOf(pair)); other.onclick = () => board(pair) }
  if (!out) follow(mini.querySelector('svg'), L, me.x, me.z, yaw)
  $('#alta').setAttribute('aria-pressed', String(selected?.name === 'Alta'))
  Object.assign(canvas.dataset, { level: id, position: [me.x, me.z, yaw, pitch].map((v) => v.toFixed(2)).join(), height: me.y.toFixed(3), belt: on ? String(up ? on.f.high : on.f.low) : '', action: action?.id ?? '', grade: stage?.grade ?? '' })
  stopAt(out ? 0 : id.startsWith('P') ? 4 : on?.lane.belt || selected?.run ? 2 : id === '3' || id === '4' ? 3 : 1)
}
function button(el, label, symbol) {
  const key = `${symbol}|${label}`; if (el.dataset.ui === key) return
  el.dataset.ui = key; const [title, to] = label.split(/ · (?:რუკა|map) /); el.innerHTML = `<i>${mark(symbol)}</i><span>${title}</span>${to == null ? '' : `<b>${to}</b>`}`; el.setAttribute('aria-label', label)
}
// On a new floor: its map and its marks.
function arrive() {
  const L = level(), out = !inside(); dirty = true; if (out) delete tour.dataset.floor; else tour.dataset.floor = L.id
  $('#badge').textContent = say(out ? '3D · პირობითი მოდელი' : L.id === '5' || L.id === '6' ? 'მხოლოდ სართულის ნიშანი' : 'ძველი რუკა · დასაზუსტებელი')
  mini.hidden = out; if (!out) mini.innerHTML = `<strong>${caption(L.id)}</strong><span>${plate(L.id)}</span>${smallMap(L)}`
}
let telling = 0
function tell(text) { if (!text) return; clearTimeout(telling); hint.textContent = text; hint.dataset.on = ''; telling = setTimeout(() => { delete hint.dataset.on }, 2200) }

// ---- the sheets: list of places, choice of floors, help
let opener = null
const head = (title, symbol) => `<div class="tcHead">${mark(symbol)}<b>${title}</b><button data-dismiss aria-label="${say('დახურვა')}">${mark('close')}</button></div>`
function show(sheet) {
  reset(); opener = tour.contains(document.activeElement) ? document.activeElement : canvas
  for (const p of [guide, choices, routes]) p.hidden = p !== sheet
  veil.hidden = false; for (const el of tour.children) el.inert = el !== sheet && el !== veil
  sheet.scrollTop = 0; sheet.querySelector('[data-dismiss]').focus({ preventScroll: true })
  $('#mapToggle').setAttribute('aria-expanded', sheet === routes); $('[data-help]').setAttribute('aria-expanded', sheet === guide)
}
function dismiss(back = true) {
  if (veil.hidden) return
  for (const el of tour.children) el.inert = false
  veil.hidden = guide.hidden = routes.hidden = choices.hidden = true; $('#mapToggle').setAttribute('aria-expanded', 'false'); $('[data-help]').setAttribute('aria-expanded', 'false')
  if (back && tour.open) (opener?.isConnected && !opener.hidden ? opener : canvas).focus({ preventScroll: true }); opener = null
}
function list(id) {
  const L = levels[id], row = (n) => `<button class="tcPlace" data-node="${n.id}"><i style="--tone:#${n.color}">${mark(iconOf(n))}</i><span>${say(n.name).replace(/-1$/, '−1')}${n.note && !n.to.length ? `<em>${say(n.note)}</em>` : ''}</span>${mark('next')}</button>`
  const ways = L.items.filter((n) => n.to.length).sort((a, b) => !!b.run - !!a.run || !!b.up - !!a.up), bays = L.items.filter((n) => !n.to.length)
  routes.innerHTML = `${head(say('სივრცეები'), 'layers')}<div class="floorTabs" role="group" aria-label="${say('სართულები და ბაქნები')}">${LEVELS.map((f) => `<button data-level="${f}" aria-label="${caption(f)}" aria-pressed="${f === String(id)}">${num(f)}</button>`).join('')}</div><div class="tcBody">
<button class="tcFloor" data-land="${id}"><span>${mark('map')}${say(L.name)}</span>${floorMap(L)}<em>${say('ძველი რუკა · ადგილები დასაზუსტებელია')}</em></button>
${ways.length ? `<h3>${say('გადასასვლელები')}</h3><p class="routeHint">${say('კავშირები და მიმართულებები დასაზუსტებელია.')}</p>${ways.map(row).join('')}` : ''}${bays.length ? `<h3>${say('ობიექტები')}</h3>${bays.map(row).join('')}` : ''}
<button class="tcPlace" data-square><i>${mark('square')}</i><span>${say('მოედანი')}</span>${mark('next')}</button>
<p>${say('სამი მთავარი დონე პირობითად შეესაბამება რუკის 0, 1 და 3 ნიშნულებს. „მეორე“ აქ არის 1. ქვედა დონეა −1. ოფიციალური ნუმერაცია დასაზუსტებელია.')}</p>
<p>${say('Vestel აღარ არის. Manamo და re:invent ძველ ადგილზე აღარ არიან. Daiso, მერაბის დარბაზი და გადატანილი ობიექტები რუკაზე დასაზუსტებელია.')} ${say('მასალები, ავეჯი და საქონელი საილუსტრაციოა.')}</p></div>`
  routes.scrollTop = 0
}
function openMap() { list(inside() ? me.level : '0'); show(routes) }
function choose(n) {
  choices.setAttribute('aria-label', say('დანიშნულების არჩევა'))
  choices.innerHTML = `${head(say(n.name), iconOf(n))}<div class="tcBody"><h3>${say('პირობითი კავშირები')}</h3>${n.to.map((id, i) => `<button class="tcPlace" data-choice="${i}"><i>${mark(String(id).startsWith('P') ? 'train' : levels[id].y > levels[n.level].y ? 'up' : 'down')}</i><span>${caption(id)}<em>${plate(id)}</em></span>${mark('next')}</button>`).join('')}</div>`
  show(choices); choices.onclick = (e) => { const b = e.target.closest('[data-choice]'); if (!b) return; dismiss(false); canvas.focus({ preventScroll: true }); through(n, n.to[b.dataset.choice]) }
  choices.querySelector('[data-choice]').focus({ preventScroll: true })
}
routes.onclick = (e) => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return
  if ('level' in d) { list(d.level); routes.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); return }
  const spot = e.target.closest('[data-item]')?.dataset.item, to = 'node' in d ? () => visit(nodes[d.node]) : 'land' in d ? () => (spot ? visit(nodes[spot]) : land(d.land)) : 'square' in d ? () => land('out') : null
  if (to) { dismiss(false); canvas.focus({ preventScroll: true }); to() }
}
veil.onclick = () => dismiss()
tour.addEventListener('click', (e) => { if (e.target.closest('[data-dismiss]')) dismiss() })

// ---- the row of stops
const STOPS = ['მოედანი', 'მაღაზიები', 'ესკალატორი', 'დარბაზი', 'ბაქანი']
function goStop(i) {
  dismiss(false); canvas.style.opacity = ''; fade = null
  if (i === 2) return visit(levels[0].links.find((m) => m.run.bank === 'A' && m.up))
  land(['out', '0', , '3', 'P1'][i])
}
function stopAt(i) { if (dock.dataset.active === String(i)) return; dock.dataset.active = i; dock.style.setProperty('--current', i); [...dock.children].forEach((el, j) => el.setAttribute('aria-current', j === i)) }
dock.onclick = (e) => { const b = e.target.closest('[data-stop]'); if (b) { goStop(+b.dataset.stop); (e.detail ? canvas : b).focus({ preventScroll: true }) } }
dock.onkeydown = (e) => {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
  e.preventDefault(); e.stopPropagation(); const i = +e.target.dataset.stop
  dock.children[e.key === 'Home' ? 0 : e.key === 'End' ? 4 : (i + (e.key === 'ArrowRight' ? 1 : 4)) % 5].focus()
}
advance.onclick = () => {
  if (fade || flight) return
  if (me.on) { const up = me.on.lane.belt ? me.on.lane.belt > 0 : me.on.up; canvas.focus({ preventScroll: true }); if (still.matches) landing(up); else rush = up ? 1 : -1; return }
  if (!action && !inside()) return enter()
  if (action?.level === 'out') return through(action, action.to[0])
  use(action)
}
$('#alta').onclick = () => visit(levels[0].items.find((n) => n.name === 'Alta'))
$('#mapToggle').onclick = () => (routes.hidden ? openMap() : dismiss(false)); mini.onclick = openMap
$('[data-exit]').onclick = () => tour.close(); $('[data-help]').onclick = () => show(guide)

// ---- hands: keys, mouse, fingers
const MOVES = /^(Key[WASDQE]|Arrow(Left|Right|Up|Down))$/
tour.onkeydown = (e) => {
  if (!veil.hidden) { if (e.key === 'Escape') { e.preventDefault(); dismiss() } return }
  if (tour.dataset.state !== 'ready' || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Enter' && e.target === canvas) { e.preventDefault(); advance.click(); return }
  if (!MOVES.test(e.code)) return
  e.preventDefault(); if (fade || flight) return; keys.add(e.code)
}
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => reset())
let drag = null
canvas.onpointerdown = (e) => { if (e.button !== 0 || drag) return; canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now(), far: false } }
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return
  if (hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 7) drag.far = true
  if (flight || fade || !drag.far) return
  const gain = (e.pointerType === 'touch' ? -0.005 : 0.0038) / zoom
  yaw += (e.clientX - drag.x) * gain; pitch = max(-1.32, min(1.32, pitch - (e.clientY - drag.y) * gain)); drag.x = e.clientX; drag.y = e.clientY; if (goal && !goal.board) goal.yaw = null; dirty = true
}
canvas.onpointerup = (e) => { if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (!d.far && performance.now() - d.at < 400) tap(e.clientX, e.clientY) }
canvas.onlostpointercapture = () => { drag = null }
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (flight || fade) return; zoom = max(1, min(2.6, zoom * Math.exp(-e.deltaY * 0.0014))); dirty = true }, { passive: false })
// A tap on the floor walks there.
function tap(px, py) {
  if (flight || fade || me.on || tour.dataset.state !== 'ready') return
  const box = canvas.getBoundingClientRect(), f = lens(), nx = (((px - box.left) / box.width) * 2 - 1) * (box.width / box.height) / f, ny = (1 - ((py - box.top) / box.height) * 2) / f
  const cp = cos(pitch), sp = sin(pitch), up = cp * ny + sp, on = cp - sp * ny; if (up > -0.05) return
  const k = EYE / -up, x = me.x + (sin(yaw) * on + cos(yaw) * nx) * k, z = me.z + (cos(yaw) * on - sin(yaw) * nx) * k; if (hypot(x - me.x, z - me.z) > 24) return
  goal = { legs: [[x, z]] }; selected = null; const t = $('#target'); t.hidden = true; void t.offsetWidth; t.style.left = `${px - box.left}px`; t.style.top = `${py - box.top}px`; t.hidden = false
}
stick.onpointerdown = (e) => { stick.setPointerCapture(e.pointerId); joy.id = e.pointerId; stick.onpointermove(e) }
stick.onpointermove = (e) => {
  if (e.pointerId !== joy.id || flight || fade) return
  const r = stick.getBoundingClientRect(), a = e.clientX - r.left - r.width / 2, b = r.top + r.height / 2 - e.clientY, m = max(34, hypot(a, b))
  joy.x = a / m; joy.y = b / m; stick.firstChild.style.transform = `translate(${joy.x * 31}px,${-joy.y * 31}px)`
}
stick.onlostpointercapture = () => { joy.id = null; joy.x = joy.y = 0; stick.firstChild.style.transform = '' }

// ---- opening and closing
function state(name, part = 0) {
  tour.dataset.state = name; load.hidden = false; load.toggleAttribute('data-done', name === 'ready'); load.style.setProperty('--part', part); load.querySelector('[role=progressbar]').setAttribute('aria-valuenow', Math.round(part * 100))
  const bad = name === 'failed' || name === 'unable'; load.querySelector('b').textContent = say(bad ? '3D ტური ვერ ჩაიტვირთა' : 'სადგური იტვირთება'); load.querySelector('[role=progressbar]').hidden = bad
  load.querySelector('p').textContent = bad ? say(name === 'failed' ? 'შეამოწმეთ ინტერნეტი და სცადეთ თავიდან.' : 'ამ ბრაუზერში 3D ტური ვერ გაიხსნა. სცადეთ სხვა ბრაუზერი ან მოწყობილობა.') : ''; load.querySelector('button').hidden = name !== 'failed'
}
async function prepare() {
  state('loading')
  let made = false, over = false // pictures still on their way must not write over the word that it failed
  try {
    const m = await import('./stage.js'); Zones = m; let s
    try { s = new m.Stage(canvas, { version: new URL(import.meta.url).searchParams.get('v') || '', tier: tour.dataset.tier }) } catch (e) { made = true; throw e }
    s.resize(); await s.load((part) => over || state('loading', part)); stage = s; canvas.dataset.tier = s.tier
    dirty = cut = true; if (tour.open) { words(); paint(performance.now()) } state('ready', 1); window.stationStage = s
  } catch (e) { over = true; console.error(e); state(made ? 'unable' : 'failed'); coming = null }
}
function open() {
  const panel = document.getElementById('panel'); if (panel?.open) panel.close()
  if (!tour.open) tour.showModal()
  dismiss(false); land('out'); canvas.style.opacity = ''; fade = null
  if (stage?.ready) { stage.resize(); words() } else coming ||= prepare()
  cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); canvas.focus({ preventScroll: true })
}
load.querySelector('button').onclick = () => { coming = prepare() }
tour.onclose = () => { dismiss(false); canvas.style.opacity = ''; cancelAnimationFrame(raf); reset(); flight = fade = goal = null; rush = 0 }
addEventListener('resize', () => { if (tour.open && stage) { stage.resize(); dirty = true } })
// A phone may take the graphics back while the page sleeps: the station is then built again.
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (stage) { stage = null; coming = null; state('loading') } })
canvas.addEventListener('webglcontextrestored', () => { coming ||= prepare() })
document.addEventListener('click', (e) => { if (e.target.closest('[data-tour]')) open() })

// ---- the parts of the page that do not change
$('#mapToggle').innerHTML = mark('map') + say('სივრცეები'); $('#alta').insertAdjacentHTML('afterbegin', mark('locate')); $('#alta').setAttribute('aria-label', say('ალტა')); $('[data-exit]').innerHTML = mark('close'); $('[data-help]').innerHTML = mark('info')
mini.setAttribute('aria-label', say('სართულის რუკა')); dock.setAttribute('aria-label', say('ტურის გაჩერებები')); load.querySelector('button').textContent = say('ხელახლა ცდა'); load.style.backgroundImage = `url(${new URL('poster.webp', import.meta.url).href})`
stick.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 100" aria-hidden="true">${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 50 50)" d="M45 14l5-5 5 5"/>`).join('')}</svg>`)
dock.innerHTML = STOPS.map((s, i) => `<button data-stop="${i}">${mark(STOP_ICONS[i])}<span>${say(s)}</span></button>`).join('')
guide.innerHTML = `${head(say('ტურის მართვა'), 'pointer')}<div class="tcBody"><h3>${say('გადაადგილება')}</h3><div class="tcKeys"><kbd>W A S D</kbd>${say('სიარული')}<kbd>← ↑ ↓ →</kbd>${say('მოხვევა და მოძრაობა')}<kbd>Q E</kbd>${say('ზემოთ და ქვემოთ გახედვა')}<kbd>Enter</kbd>${say('მოქმედების არჩევა')}<kbd>Esc</kbd>${say('დახურვა')}</div>
<p>${say('ხედის შესაცვლელად მაუსს დააჭირეთ და გაამოძრავეთ. იატაკზე დაწკაპებით იქ მიხვალთ. მაუსის ბორბალი ხედს აახლოებს.')}</p><p>${say('ტელეფონზე მარცხენა წრე სიარულს მართავს. მოსახედად ეკრანზე თითი გაასრიალეთ, მისასვლელად იატაკს შეეხეთ.')}</p>
<h3>${say('ესკალატორები')}</h3><p>${say('ესკალატორის წინ დგომისას მარჯვენა ლენტა ზემოთ მიდის, მარცხენა ქვემოთ მოდის, შუაში კი ჩვეულებრივი კიბეა. დადექით და თვითონ წაგიყვანთ. ღილაკით ბოლომდე სწრაფად მიხვალთ.')}</p>
<h3>${say('რუკის შესახებ')}</h3><p>${say('ძველ რუკაზე ძირითადი დონეებია 0, 1 და 3. ქვედა დონეა −1. კავშირები და მდებარეობები დასაზუსტებელია. 5 და 6 სასტუმროს ნიშნულებია. მოდელი გზის გასაკვლევად არ გამოიყენოთ.')} ${say('მასალები, ავეჯი და საქონელი საილუსტრაციოა.')}</p></div>`
// For the automatic checks (test/tours/1.0).
Object.assign(window, { stationPlan, planSpot, planFree, stationMe: me })
