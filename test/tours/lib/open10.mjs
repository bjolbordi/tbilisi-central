// Shared by the browser checks of tour 1.0: opens the site, opens the tour, waits for the station.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { launch } from '../../ui/cdp.mjs'

export async function openTour({ width = 1366, height = 768, scale = 1, touch = false, reduced = false, tier = '', lang = 'ka', open = true } = {}) {
  const url = new URL(process.env.TC_URL || 'http://127.0.0.1:3311/ka'); url.pathname = `/${lang}`
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-tour10-')), page = await launch({ profileDir, width, height })
  const close = async () => { await page.close(); for (let i = 0, gone = 0; i < 30 && gone < 4; i++) { try { gone = fs.existsSync(profileDir) ? 0 : gone + 1; fs.rmSync(profileDir, { recursive: true, force: true }) } catch { gone = 0 } await page.sleep(120) } } // the browser's helpers may write once more while they leave
  const size = (w, h, mobile = touch) => page.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile })
  await size(width, height); if (touch) await page.cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  if (reduced) await page.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await page.goto(url.href); await page.waitFor(`!!document.querySelector('.tourBtn') && !!document.querySelector('#tour').onclose`, { timeout: 15000, label: 'the page with the tour button' })
  if (tier) await page.eval(`(document.querySelector('#tour').dataset.tier = ${JSON.stringify(tier)}, 1)`)
  if (open) { await page.eval(`(document.querySelector('.tourBtn').focus(), document.querySelector('.tourBtn').click(), 1)`); await page.waitFor(`document.querySelector('#tour').dataset.state === 'ready'`, { timeout: 45000, label: 'the station' }) }
  const state = () => page.eval(`(() => { const t = document.querySelector('#tour'), c = t.querySelector('canvas'), q = (s) => t.querySelector(s); const [x, z, yaw, pitch] = (c.dataset.position || '').split(',').map(Number)
    return { ...c.dataset, x, z, yaw, pitch, y: +c.dataset.height, floor: t.dataset.floor ?? null, zone: q('#zone').textContent, badge: q('#badge').textContent, main: q('#advance').getAttribute('aria-label'), other: q('#otherRide').hidden ? '' : q('#otherRide').getAttribute('aria-label'), sheet: ['routes', 'guide', 'choices'].find((id) => !q('#' + id).hidden) || '', focus: document.activeElement?.id || document.activeElement?.tagName || '' } })()`)
  const click = (selector) => page.eval(`(() => { const b = document.querySelector('#tour').querySelector(${JSON.stringify(selector)}); if (!b) throw new Error('not there: ' + ${JSON.stringify(selector)}); b.click(); return 1 })()`)
  const send = (type, code, key) => page.cmd('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: { Escape: 27, Tab: 9, Enter: 13, Home: 36, End: 35, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[code] || key.toUpperCase().charCodeAt(0), ...(type === 'keyDown' && code === 'Enter' ? { text: '\r' } : {}) })
  const down = (code, key = code) => send('keyDown', code, key), up = (code, key = code) => send('keyUp', code, key), press = async (code) => { await down(code); await up(code); await page.sleep(60) }
  const until = async (test, label, timeout = 9000) => { const t = Date.now(); let s; do { s = await state(); if (test(s)) return s; await page.sleep(60) } while (Date.now() - t < timeout); throw new Error(`waited in vain for ${label}: ${JSON.stringify(s)}`) }
  return { page, state, click, down, up, press, until, size, close }
}
// Counts what passed and says what did not.
export function tally(name) {
  let good = 0; const bad = []
  return { ok(value, text) { if (value) good++; else { bad.push(text); console.log(`FAIL ${text}`) } return !!value }, end() { console.log(`${name}: ${good} passed, ${bad.length} failed`); process.exitCode = bad.length ? 1 : 0 } }
}
