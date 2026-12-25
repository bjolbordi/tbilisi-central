// Moving: keys, mouse and fingers, the way in, belts and stairs, belts that run the other way.
import { openTour, tally } from '../lib/open10.mjs'

const t = tally('hands'), near = (a, b, d) => Math.abs(a - b) <= d
const put = (page, x, z, y) => page.eval(`(document.querySelector('[data-stop="1"]').click(), stationMe.put(${x}, ${z}, ${y}), 1)`)
async function desktop() {
  const { page, state, click, down, up, press, until, close } = await openTour({ width: 1200, height: 700 })
  try {
    const mouse = (type, x, y, more = {}) => page.cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more })
    let s = await state(); t.ok(s.level === 'out' && near(s.x, 5.2, 0.01) && near(s.z, -46, 0.01) && s.focus === 'CANVAS', `the tour begins at ${JSON.stringify(s)}`)
    // Steps on the square.
    await down('KeyW', 'w'); await page.sleep(600); await up('KeyW', 'w'); await page.sleep(400); s = await state(); t.ok(s.z > -44.5 && near(s.x, 5.2, 0.3), `W leads to ${s.x}, ${s.z}`)
    const z = s.z; await page.sleep(250); s = await state(); t.ok(near(s.z, z, 0.02), 'the visitor goes on after the key is let go')
    await down('KeyD', 'd'); await page.sleep(400); await up('KeyD', 'd'); await page.sleep(300); s = await state(); t.ok(s.x > 6, `D leads to x ${s.x}`)
    await down('ArrowLeft'); await page.sleep(300); await up('ArrowLeft'); s = await state(); t.ok(s.yaw < -0.3, `the left arrow turns to ${s.yaw}`)
    await down('KeyQ', 'q'); await page.sleep(300); await up('KeyQ', 'q'); s = await state(); t.ok(s.pitch > 0.2, `Q looks to ${s.pitch}`)
    // The mouse turns the head, the wheel brings the view closer.
    await mouse('mousePressed', 600, 300); await mouse('mouseMoved', 650, 320); await mouse('mouseMoved', 700, 340); await mouse('mouseReleased', 700, 340); await page.sleep(120); const m = await state(); t.ok(m.yaw > s.yaw + 0.2 && m.pitch < s.pitch, `the mouse turns from ${s.yaw} to ${m.yaw}`)
    // In at the main entrance.
    await click('[data-stop="0"]'); await page.eval(`(document.querySelector('#tour canvas').focus(), 1)`); await page.sleep(100); await press('Enter'); await page.sleep(500); s = await state(); t.ok(s.level === 'out', 'the way in is a jump'); s = await until((v) => v.level === '0', 'the way in'); t.ok(near(s.x, 9.5, 0.05) && near(s.z, 1.9, 0.05), `the way in ends at ${s.x}, ${s.z}`)
    // Up the belt by the button, step by step: 0, 1, 3, then 4.
    await click('[data-stop="2"]'); await page.sleep(150); s = await state(); t.ok(/1$/.test(s.main), `in front of the escalator the button says "${s.main}"`)
    await click('#advance'); s = await until((v) => v.belt === '1', 'the belt to 1'); await page.sleep(700); const r = await state(); t.ok(r.y > s.y + 0.2 && r.belt === '1', `the belt carries from ${s.y} to ${r.y}`)
    await click('#advance'); s = await until((v) => v.level === '1' && !v.belt, 'floor 1'); t.ok(near(s.y, 5.2, 0.001), `floor 1 at ${s.y}`)
    await page.sleep(500); s = await state(); t.ok(/3$/.test(s.main) && /0$/.test(s.other), `at the top the buttons say "${s.main}" and "${s.other}"`); await click('#advance'); await until((v) => v.belt === '3', 'the belt to 3'); await click('#advance'); s = await until((v) => v.level === '3' && !v.belt, 'floor 3', 12000)
    // Down again by the belt on the left.
    await page.eval(`(() => { const n = stationPlan.levels[3].links.find((m) => m.run.bank === 'A' && !m.up); document.querySelector('#mapToggle').click(); document.querySelector('[data-node="' + n.id + '"]').click() })()`); await page.sleep(150); s = await state(); t.ok(/1$/.test(s.main), `on 3 the button says "${s.main}"`)
    await click('#advance'); await until((v) => v.belt === '1', 'the belt down to 1'); await click('#advance'); s = await until((v) => v.level === '1' && !v.belt, 'floor 1 from above', 12000)
    // The stair between the belts, on foot, both ways.
    await put(page, 5.2, 3.6, 0); await page.eval(`(document.querySelector('canvas').focus(), 1)`); await page.sleep(100); await down('KeyW', 'w'); await page.sleep(900); s = await state(); t.ok(s.y > 0.5 && s.belt !== '', `on the stair after 0.9 s: height ${s.y}`); await until((v) => v.level === '1' && !v.belt, 'the top of the stair', 12000); await up('KeyW', 'w')
    await down('KeyS', 's'); s = await until((v) => v.y < 4.4, 'down the stair backwards'); await up('KeyS', 's')
    // A belt that comes down cannot be climbed, and the tour says so.
    await put(page, 2.05, 3.4, 0); await page.sleep(100); await down('KeyW', 'w'); await page.sleep(2600); s = await state(); const said = await page.eval(`document.querySelector('#hint').textContent`); await up('KeyW', 'w'); t.ok(s.level === '0' && s.y < 1.2 && /ქვემოთ/.test(said), `against the belt: height ${s.y}, "${said}"`)
    // A tap on the floor.
    await click('[data-stop="1"]'); await page.sleep(150); s = await state(); await mouse('mousePressed', 700, 560); await mouse('mouseReleased', 700, 560); await page.sleep(1500); const q = await state(); t.ok(Math.hypot(q.x - s.x, q.z - s.z) > 0.6 && q.level === '0', `a tap on the floor moves from ${s.x},${s.z} to ${q.x},${q.z}`)
    // The outside stairs up to the terrace.
    await click('[data-stop="0"]'); await page.eval(`(stationMe.put(-24.5, -15, -5.2), document.querySelector('#tour canvas').focus(), 1)`); await down('ArrowRight'); await until((v) => v.yaw > 1.45, 'a turn to the stairs'); await up('ArrowRight'); await down('KeyW', 'w'); s = await until((v) => v.y > -0.01, 'the terrace', 12000); await up('KeyW', 'w'); t.ok(s.level === 'out', `the terrace belongs to ${s.level}`)
    // Through walls one does not go: into the front from the square, held for two seconds.
    await click('[data-stop="0"]'); await page.eval(`(stationMe.put(40, -3, -5.2), 1)`); await down('KeyW', 'w'); await page.sleep(1600); await up('KeyW', 'w'); s = await state(); t.ok(s.z < 0 && s.level === 'out', `the wall lets through to ${s.z}`)
    t.ok(!page.problems.length, page.problems.slice(0, 3).join(' | '))
  } finally { await close() }
}
async function phone() {
  const { page, state, until, close } = await openTour({ width: 390, height: 844, touch: true, scale: 2 })
  try {
    const touch = (type, ...at) => page.cmd('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y, id = 0]) => ({ x, y, id })) })
    const box = (s) => page.eval(`(() => { const r = document.querySelector('#tour ${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`), tap = async (s) => { const p = await box(s); await touch('touchStart', p); await touch('touchEnd') }
    // The circle walks, a second finger looks around at the same time.
    const c = await box('#stick'), a = await state(); await touch('touchStart', c); await touch('touchMove', [c[0], c[1] - 34]); await page.sleep(700); const m = await state(); t.ok(m.z > a.z + 1.2, `the circle walks from ${a.z} to ${m.z}`)
    await touch('touchStart', [c[0], c[1] - 34, 0], [280, 400, 1]); for (const dx of [20, 50, 80]) await touch('touchMove', [c[0], c[1] - 34, 0], [280 - dx, 400, 1]); await page.sleep(120); const b = await state(); t.ok(b.yaw > m.yaw + 0.15 && b.z > m.z, `the second finger turns from ${m.yaw} to ${b.yaw}`)
    await touch('touchEnd'); await page.sleep(500); const e = await state(); await page.sleep(300); const f = await state(); t.ok(near(e.z, f.z, 0.02), 'the visitor goes on after the finger is lifted'); t.ok(await page.eval(`!document.querySelector('#stick').firstChild.style.transform`), 'the circle does not come back')
    // By touch alone: in, up the belt, to the platform.
    await tap('[data-stop="0"]'); await page.sleep(250); await tap('#advance'); await until((s) => s.level === '0', 'the way in by touch'); await tap('[data-stop="2"]'); await page.sleep(250); await tap('#advance'); await until((s) => s.belt === '1', 'the belt by touch'); await tap('#advance'); await until((s) => s.level === '1' && !s.belt, 'floor 1 by touch')
    await tap('[data-stop="4"]'); await page.sleep(250); t.ok((await state()).level === 'P1', 'the platform by touch')
    t.ok(!page.problems.length, page.problems.slice(0, 3).join(' | '))
  } finally { await close() }
}
// A failure in one half is told, and both browsers are still closed.
const run = (name, f) => f.catch((e) => t.ok(false, `${name}: ${e.message}`))
await Promise.all([run('desktop', desktop()), run('phone', phone())])
t.end()
