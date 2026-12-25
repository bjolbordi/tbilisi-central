// The controls at six window sizes in both languages: nothing leaves the screen, nothing covers
// anything else, no word is cut, and everything can be hit with a finger.
import fs from 'node:fs'
import path from 'node:path'
import { openTour, tally } from '../lib/open10.mjs'

const t = tally('frames'), out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true })
const SIZES = [[1366, 768], [390, 844, true], [320, 568, true], [844, 390, true], [568, 320, true], [768, 1024, true]]
const LOOK = `(() => {
  const T = document.querySelector('#tour'), q = (s) => T.querySelector(s), W = innerWidth, H = innerHeight, bad = [], seen = (e) => e && !e.hidden && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0
  const sheet = ['#routes', '#guide', '#choices'].find((s) => seen(q(s))), all = sheet ? [sheet] : ['.hud', '#mapToggle', '#mini', '#alta', '#stick', '#advance', '#otherRide', '#stops'], R = (e) => e.getBoundingClientRect(), on = all.filter((s) => seen(q(s)))
  for (const s of on) { const r = R(q(s)); if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) bad.push(s + ' leaves the screen ' + [r.left, r.top, r.right, r.bottom].map(Math.round)) }
  for (const [i, a] of on.entries()) for (const b of on.slice(i + 1)) { const p = R(q(a)), r = R(q(b)), w = Math.min(p.right, r.right) - Math.max(p.left, r.left), h = Math.min(p.bottom, r.bottom) - Math.max(p.top, r.top); if (w > 1 && h > 1) bad.push(a + ' covers ' + b + ' by ' + Math.round(w) + 'x' + Math.round(h)) }
  const root = sheet ? q(sheet) : T
  for (const b of root.querySelectorAll('button')) { if (!seen(b) || (!sheet && b.closest('#routes,#guide,#choices,#load'))) continue; const r = R(b); if (r.width < 32 || r.height < 32) bad.push('small button ' + (b.id || b.getAttribute('aria-label') || b.textContent) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); if (!(b.getAttribute('aria-label') || b.textContent).trim()) bad.push('button without a name ' + b.outerHTML.slice(0, 60)) }
  for (const e of root.querySelectorAll('span,b,em,h3,p,strong,kbd')) { if (!seen(e) || R(e).width < 2 || e.closest('svg') || (!sheet && e.closest('#routes,#guide,#choices,#load,#hint'))) continue; if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push('cut: "' + e.textContent.slice(0, 40) + '" ' + e.scrollWidth + ' > ' + e.clientWidth); const r = R(e), box = R(e.closest('button,.tcBody,.tcHead,.hud') || T); if (r.right > box.right + 1 || r.left < box.left - 1) bad.push('sticks out: "' + e.textContent.slice(0, 40) + '"') }
  if (sheet && root.scrollWidth > root.clientWidth + 1) bad.push(sheet + ' scrolls sideways')
  return bad
})()`
async function one([w, h, touch], lang) {
  const at = `${w}x${h} ${lang}`, { page, click, close } = await openTour({ width: w, height: h, touch, lang, reduced: w === 768 })
  try {
    const look = async (name) => { await page.sleep(180); for (const b of await page.eval(LOOK)) t.ok(false, `${at} ${name}: ${b}`); t.ok(true); if (out) await page.shot(path.join(out, `${w}x${h}-${lang}-${name}.png`)) }
    await look('square'); await click('[data-stop="2"]'); await look('belt'); await click('[data-stop="3"]'); await look('hall')
    for (const id of ['-1', '0', '1', '3', '4', 'P1']) { await click('#mapToggle'); await click(`.floorTabs [data-level="${id}"]`); await look(`map ${id}`); const row = await page.eval(`(() => { const b = [...document.querySelectorAll('#routes button')].at(-1), s = document.querySelector('#routes'); b.scrollIntoView(); const r = b.getBoundingClientRect(), p = s.getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= p.bottom + 1 })()`); t.ok(row, `${at} map ${id}: the end of the list cannot be reached`); await click('#routes [data-dismiss]') }
    await click('[data-help]'); await look('help'); await click('#guide [data-dismiss]')
    await page.eval(`(() => { const n = stationPlan.levels[0].items.find((m) => m.type === 'hotel'); document.querySelector('#mapToggle').click(); document.querySelector('.floorTabs [data-level="0"]').click(); document.querySelector('[data-node="' + n.id + '"]').click() })()`); await page.sleep(150); await look('lift'); await click('#advance'); await look('floors')
    // Every name the line on top can carry.
    const long = await page.eval(`(async () => { const { say } = await import('/static/tours/1.0/words.js'), z = document.querySelector('#tour #zone'), was = z.textContent, cut = []; for (const n of [...stationPlan.nodes, ...Object.values(stationPlan.levels)]) { z.textContent = String(n.level || n.id).replace('-', '−') + ' · ' + say(n.run ? 'ესკალატორი ' + n.run.bank : n.name); if (z.scrollWidth > z.clientWidth + 1) cut.push(z.textContent + ' ' + z.scrollWidth + ' > ' + z.clientWidth) } z.textContent = was; return [...new Set(cut)] })()`); t.ok(!long.length, `${at}: names too long for the line on top: ${long.join(' | ')}`)
    if (lang === 'en') { const left = await page.eval(`(() => { const T = document.querySelector('#tour'), found = new Set(), add = (s) => { if (/[\\u10A0-\\u10FF]/.test(s || '')) found.add(s.trim().slice(0, 50)) }; document.querySelector('#choices [data-dismiss]').click(); document.querySelector('#mapToggle').click(); for (const L of ['-1', '0', '1', '3', '4', '5', '6', 'P1', 'P2', 'P3', 'P4', 'P5']) { T.querySelector('.floorTabs [data-level="' + L + '"]').click(); const w = document.createTreeWalker(T, NodeFilter.SHOW_TEXT); while (w.nextNode()) add(w.currentNode.data); for (const e of T.querySelectorAll('[aria-label]')) add(e.getAttribute('aria-label')) } return [...found] })()`); t.ok(!left.length, `${at}: Georgian words left in English: ${left.join(' | ')}`) }
    t.ok(!page.problems.length, `${at}: ${page.problems.slice(0, 3).join(' | ')}`)
  } catch (e) { t.ok(false, `${at}: ${e.message}`) } finally { await close() }
}
const jobs = SIZES.flatMap((s) => ['ka', 'en'].map((l) => [s, l]))
await Promise.all([0, 1].map(async () => { while (jobs.length) await one(...jobs.shift()) }))
t.end()
