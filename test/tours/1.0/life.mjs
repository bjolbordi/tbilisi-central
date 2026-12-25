// Opening, closing, opening again; the keyboard inside the sheets; weaker machines; a lost
// graphics card; a broken connection; and that the baked light belongs to this building.
import { openTour, tally } from '../lib/open10.mjs'

const t = tally('life'), WAIT = { timeout: 45000 }
const canvasColours = `(() => { const c = document.querySelector('#tour canvas'), k = document.createElement('canvas'); k.width = 64; k.height = 36; const g = k.getContext('2d'); stationStage.draw({ eye: [5.2, -3.58, -46], yaw: 0, pitch: 0.04, zoom: 1, zones: ['out'], floor: -5.2 }, performance.now(), { cut: true, still: true }); g.drawImage(c, 0, 0, 64, 36); return new Set(new Uint32Array(g.getImageData(0, 0, 64, 36).data.buffer)).size })()`
async function doors() {
  const { page, state, click, press, close } = await openTour({ width: 1000, height: 640 })
  try {
    const tab = async () => { await press('Tab'); return page.eval(`(() => { const a = document.activeElement; return { id: a.id || a.dataset.stop || a.className, sheet: a.closest('#routes,#guide,#choices')?.id || '', inside: !!a.closest('#tour') } })()`) }
    t.ok(await page.eval(`(async () => { const { LIGHT } = await import('/static/tours/1.0/light.js'); return stationStage.signature === undefined || stationStage.signature === LIGHT.signature })()`), 'the baked light belongs to another building'); t.ok(await page.eval(canvasColours) > 200, 'the picture is empty')
    await click('#mapToggle'); let s = await state(); t.ok(s.sheet === 'routes', 'the list does not open'); t.ok(await page.eval(`document.querySelector('#mapToggle').getAttribute('aria-expanded') === 'true' && document.querySelector('canvas').inert`), 'the picture behind the list still answers')
    for (let i = 0; i < 6; i++) { const a = await tab(); if (a.inside) t.ok(a.sheet === 'routes', `Tab leaves the list for ${a.id}`) }
    await press('Escape'); s = await state(); t.ok(!s.sheet && await page.eval(`document.querySelector('#tour').open`), 'Esc closes more than the list')
    await click('[data-help]'); s = await state(); t.ok(s.sheet === 'guide', 'the help does not open'); await page.eval(`(document.querySelector('#veil').click(), 1)`); s = await state(); t.ok(!s.sheet, 'a press beside the help does not close it')
    await page.eval(`(document.querySelector('[data-stop="0"]').focus(), 1)`); await press('ArrowRight'); t.ok(await page.eval(`document.activeElement.dataset.stop`) === '1', 'the arrows do not go along the stops'); await press('End'); t.ok(await page.eval(`document.activeElement.dataset.stop`) === '4', 'End does not go to the last stop')
    await click('[data-stop="3"]'); await press('Escape'); await page.sleep(200); t.ok(await page.eval(`!document.querySelector('#tour').open`), 'Esc does not close the tour'); t.ok(await page.eval(`document.activeElement.classList.contains('tourBtn')`), 'the focus does not come back to the button that opened the tour')
    const t0 = Date.now(); await page.eval(`(document.querySelector('.tourBtn').click(), 1)`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'ready'`, WAIT); s = await state(); t.ok(Date.now() - t0 < 1500 && s.level === 'out' && s.z === -46, `the second opening takes ${Date.now() - t0} ms and begins at ${s.level} ${s.z}`)
    // The graphics card is taken away and given back.
    await page.eval(`(() => { const c = document.querySelector('#tour canvas'), g = c.getContext('webgl2'); window.lost = g.getExtension('WEBGL_lose_context'); lost.loseContext(); return 1 })()`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'loading'`, WAIT); await page.sleep(300); await page.eval(`(lost.restoreContext(), 1)`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'ready'`, WAIT); t.ok(await page.eval(canvasColours) > 200, 'after a lost context the picture is empty')
    t.ok(!page.problems.length, page.problems.slice(0, 3).join(' | '))
  } finally { await close() }
}
async function weaker(tier) {
  const { page, state, click, until, close } = await openTour({ width: 390, height: 844, touch: true, tier, scale: 2 })
  try { t.ok((await state()).tier === tier, `asked for ${tier}, got ${(await state()).tier}`); t.ok(await page.eval(canvasColours) > 200, `${tier}: the picture is empty`); await click('[data-stop="0"]'); await click('#advance'); await until((s) => s.level === '0', `${tier}: the way in`); t.ok(!page.problems.length, `${tier}: ${page.problems.slice(0, 3).join(' | ')}`) } finally { await close() }
}
async function broken() {
  const { page, close } = await openTour({ width: 1000, height: 640, open: false })
  try {
    await page.cmd('Network.enable'); await page.cmd('Network.setBlockedURLs', { urls: ['*/tours/1.0/light/*'] }); await page.eval(`(document.querySelector('.tourBtn').click(), 1)`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'failed'`, WAIT)
    const s = await page.eval(`(() => { const l = document.querySelector('#load'); return { text: l.innerText, again: !l.querySelector('button').hidden } })()`); t.ok(/ინტერნეტი/.test(s.text) && s.again, `without a connection it says "${s.text}"`)
    await page.cmd('Network.setBlockedURLs', { urls: [] }); await page.eval(`(document.querySelector('#load button').click(), 1)`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'ready'`, WAIT); t.ok(await page.eval(canvasColours) > 200, 'after the second try the picture is empty')
  } finally { await close() }
}
const run = (name, f) => f.catch((e) => t.ok(false, `${name}: ${e.message}`))
await Promise.all([run('doors', doors()), run('mid', weaker('mid')), run('low', weaker('low')), run('broken', broken())])
t.end()
