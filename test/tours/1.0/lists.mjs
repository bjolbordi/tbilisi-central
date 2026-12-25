// Every line of the list of places, on every floor: it leads to the right spot, and from there the
// big button leads on to the floor it names. Reduced motion, so that nothing has to be waited for.
import { openTour, tally } from '../lib/open10.mjs'

const t = tally('lists'), { page, close } = await openTour({ width: 1000, height: 640, reduced: true })
try {
  const r = await page.eval(`(async () => {
    const bad = [], q = (s) => document.querySelector('#tour ' + s), { nodes, levels } = stationPlan, tick = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))), canvas = q('canvas'), num = (id) => String(id).replace('-', '−')
    let places = 0, ways = 0
    const free = (what) => { const L = levels[stationMe.level]; if (stationMe.on) return bad.push(what + ': left standing on a flight'); if (!planFree(L, stationMe.x, stationMe.z, stationMe.y)) bad.push(what + ': stands inside something at ' + [stationMe.x.toFixed(1), stationMe.z.toFixed(1)]) }
    const visit = async (n) => {
      if (q('#routes').hidden) q('#mapToggle').click()
      q('.floorTabs [data-level="' + (n.level === 'out' ? '0' : n.level) + '"]').click()
      const b = q('#routes [data-node="' + n.id + '"]'); if (!b) return bad.push(n.level + ' ' + n.name + ': not in the list') && false
      b.click(); await tick(); return true
    }
    for (const id of Object.keys(levels)) {
      if (id === 'out') continue
      q('#mapToggle').click(); const tab = q('.floorTabs [data-level="' + id + '"]'); tab.click(); if (q('.floorTabs [aria-pressed=true]').dataset.level !== id) bad.push('tab ' + id + ' does not open'); if (q('.floorTabs [aria-pressed=true]').textContent !== num(id)) bad.push('tab ' + id + ' is called ' + q('.floorTabs [aria-pressed=true]').textContent)
      const rows = q('#routes').querySelectorAll('[data-node]').length; if (rows !== levels[id].items.length) bad.push(id + ': ' + rows + ' lines for ' + levels[id].items.length + ' places')
      q('#routes [data-land]').click(); await tick(); if (canvas.dataset.level !== id) bad.push('the plan of ' + id + ' leads to ' + canvas.dataset.level); free('floor ' + id); if (!q('#zone').textContent.startsWith(num(id) + ' · ')) bad.push(id + ': the name on top is ' + q('#zone').textContent)
    }
    for (const n of nodes) {
      if (n.level === 'out') continue
      const what = n.level + ' ' + n.name; if (!(await visit(n))) continue
      places++; const [x, z] = planSpot(n); if (stationMe.level !== n.level || Math.hypot(stationMe.x - x, stationMe.z - z) > 0.6) { bad.push(what + ': came to ' + stationMe.level + ' ' + [stationMe.x, stationMe.z].map((v) => v.toFixed(1))); continue }
      free(what)
      if (!n.to.length) { if (q('#advance').dataset.ui.split('|')[0] !== 'map') bad.push(what + ': the button offers ' + q('#advance').getAttribute('aria-label')); continue }
      if (canvas.dataset.action !== String(n.id)) { bad.push(what + ': the button belongs to ' + nodes[canvas.dataset.action]?.name); continue }
      const asks = !n.run && (n.to.length > 1 || ['steps', 'lift', 'hotel', 'red'].includes(n.type))
      for (let i = 0; i < n.to.length; i++) {
        if (i) await visit(n)
        q('#advance').click(); await tick()
        if (asks) { const c = q('#choices'); if (c.hidden) { bad.push(what + ': no choice of floors'); break } const all = c.querySelectorAll('[data-choice]'); if (all.length !== n.to.length) bad.push(what + ': ' + all.length + ' floors to choose for ' + n.to.length); if (document.activeElement !== all[0]) bad.push(what + ': the first floor is not in focus'); all[i].click(); await tick() }
        ways++; if (stationMe.level !== n.to[i]) bad.push(what + ' to ' + n.to[i] + ': came to ' + stationMe.level); if (!q('#veil').hidden) bad.push(what + ': the sheet stays open'); free(what + ' to ' + n.to[i])
      }
    }
    // The square: its two doors, and the button that goes in.
    const stop = async (i) => { q('[data-stop="' + i + '"]').click(); await tick() }
    await stop(0); q('#advance').click(); await tick(); if (stationMe.level !== '0') bad.push('the way in from the square leads to ' + stationMe.level)
    for (const n of levels.out.items) { stationMe.put(n.x, -1.6, n.y); await stop(0); }
    for (const [i, level] of [[0, 'out'], [1, '0'], [2, '0'], [3, '3'], [4, 'P1']]) { await stop(i); if (stationMe.level !== level) bad.push('stop ' + i + ' is on ' + stationMe.level); if (q('#stops [aria-current=true]')?.dataset.stop !== String(i)) bad.push('stop ' + i + ' is not marked'); free('stop ' + i) }
    await stop(3); q('#alta').click(); await tick(); if (stationMe.level !== '0' || !q('#zone').textContent.includes('Alta')) bad.push('the Alta button leads to ' + q('#zone').textContent); if (q('#alta').getAttribute('aria-pressed') !== 'true') bad.push('the Alta button is not marked')
    // A shop on the drawing of the floor can be pressed too.
    q('#mapToggle').click(); q('.floorTabs [data-level="1"]').click(); const shop = levels[1].items.find((n) => n.name === 'LC Waikiki'); q('.tcFloor [data-item="' + shop.id + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await tick(); if (!q('#zone').textContent.includes('LC Waikiki')) bad.push('LC Waikiki on the plan leads to ' + q('#zone').textContent)
    return { bad, places, ways }
  })()`)
  for (const b of r.bad) t.ok(false, b)
  t.ok(r.places > 90, `only ${r.places} places`); t.ok(r.ways > 90, `only ${r.ways} ways`); console.log(`${r.places} places, ${r.ways} ways between floors`)
  t.ok(!page.problems.length, page.problems.slice(0, 3).join(' | '))
} finally { await close() }
t.end()
