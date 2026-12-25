// Draws every sign, screen and picture of the 3D tour and packs them into square sheets.
// Runs in the lab page (prints.mjs). Sources: the project's own logos and its own gallery
// photographs, straightened; everything else is drawn here. Nothing states a fact that the
// project has not confirmed: boards carry no departure times, shops carry no prices.
const SIDE = 2048, GAP = 6
const KA = '"SF Georgian", ".SF Georgian", "Helvetica Neue", Helvetica, sans-serif', LAT = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const LOGO = '/project/web/assets/logos/', LOGO25 = '/project/web/assets/logos-2025/', BRAND = '/project/web/assets/brand/', PHOTO = '/photos/594be7'
const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.g = c.getContext('2d', { willReadFrequently: true }); c.g.imageSmoothingQuality = 'high'; return c }
const rnd = ((a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 })(7)
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const trim = (c) => {
  const { width: w, height: h } = c, d = c.g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1); o.g.drawImage(c, -x0, -y0); return o
}
// A small logo made large and crisp again: every pixel goes to the nearest of the logo's own colours.
async function logo(src, colors, { k = 5, crop, ground = '#ffffff', as } = {}) {
  const im = await load(src), [cx, cy, cw, ch] = crop || [0, 0, im.width, im.height], c = canvas(cw * k, ch * k)
  c.g.drawImage(im, cx, cy, cw, ch, 0, 0, cw * k, ch * k)
  const id = c.g.getImageData(0, 0, c.width, c.height), d = id.data, G = hex(ground), list = colors.map(hex), out = as ? list.map(() => hex(as)) : list
  for (let i = 0; i < d.length; i += 4) {
    let best = 0, share = -1
    for (let j = 0; j < list.length; j++) { // how far from the ground towards this colour, and how close to that line
      const v = list[j].map((q, n) => q - G[n]), p = [d[i] - G[0], d[i + 1] - G[1], d[i + 2] - G[2]], L = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, t = Math.max(0, Math.min(1.1, (v[0] * p[0] + v[1] * p[1] + v[2] * p[2]) / L))
      const off = Math.hypot(...p.map((q, n) => q - v[n] * t)) / Math.sqrt(L), s = t - off * 1.6; if (s > share) { share = s; best = j }
    }
    const a = Math.max(0, Math.min(1, (share - 0.36) / 0.24)); d[i] = out[best][0]; d[i + 1] = out[best][1]; d[i + 2] = out[best][2]; d[i + 3] = a * 255
  }
  c.g.putImageData(id, 0, 0); return trim(c)
}
// A flat surface seen at an angle in a photograph, straightened. Corners: top left, top right, bottom right, bottom left.
async function straight(id, q, w, h, { gain = 1, blur = 0 } = {}) {
  const im = await load(`${PHOTO}${id}.jpg`), s = canvas(im.width, im.height); s.g.drawImage(im, 0, 0)
  const S = s.g.getImageData(0, 0, s.width, s.height).data, o = canvas(w, h), D = o.g.createImageData(w, h)
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det, hh = (dx1 * sy - sx * dy1) / det, a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w, v = (j + 0.5) / h, z = g * u + hh * v + 1, x = Math.max(0, Math.min(s.width - 1.01, (a * u + b * v + x0) / z)), y = Math.max(0, Math.min(s.height - 1.01, (d * u + e * v + y0) / z)), X = x | 0, Y = y | 0, fx = x - X, fy = y - Y, n = (j * w + i) * 4
    for (let k = 0; k < 3; k++) { const at = (p, r) => S[(r * s.width + p) * 4 + k]; D.data[n + k] = gain * ((at(X, Y) * (1 - fx) + at(X + 1, Y) * fx) * (1 - fy) + (at(X, Y + 1) * (1 - fx) + at(X + 1, Y + 1) * fx) * fy) }
    D.data[n + 3] = 255
  }
  o.g.putImageData(D, 0, 0); if (blur) { const t = canvas(w, h); t.g.filter = `blur(${blur}px)`; t.g.drawImage(o, 0, 0); return t }
  return o
}
const items = []
const add = (name, w, h, draw, alpha = false) => { const c = canvas(w, h); if (draw instanceof HTMLCanvasElement) c.g.drawImage(draw, 0, 0, w, h); else draw(c.g, w, h); items.push({ name, w, h, c, alpha }) }
const fill = (g, w, h, col) => { g.fillStyle = col; g.fillRect(0, 0, w, h) }
const grad = (g, x0, y0, x1, y1, ...stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => q.addColorStop(p, c)); return q }
const place = (g, im, x, y, w, h, ax = 0.5, ay = 0.5) => { const k = Math.min(w / im.width, h / im.height), W = im.width * k, H = im.height * k; g.drawImage(im, x + (w - W) * ax, y + (h - H) * ay, W, H) }
const text = (g, s, x, y, size, col, { w = 600, font = KA, align = 'center', space = 0, max } = {}) => { g.font = `${w} ${size}px ${font}`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.letterSpacing = `${space}px`; if (max) { const m = g.measureText(s).width; if (m > max) g.font = `${w} ${size * max / m}px ${font}` } g.fillText(s, x, y); g.letterSpacing = '0px' }
const round = (g, x, y, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
// The soft unevenness of a lit box sign, so it does not look like a flat drawing.
const glowBox = (g, w, h, k = 0.1) => { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = grad(g, 0, 0, 0, h, [0, `rgba(120,118,112,${k * 1.4})`], [0.25, 'rgba(255,255,255,0)'], [0.75, 'rgba(255,255,255,0)'], [1, `rgba(110,108,102,${k * 1.8})`]); g.fillRect(0, 0, w, h); g.restore() }
const arrow = (g, x, y, r, dir, col) => { g.save(); g.translate(x, y); g.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir]); g.strokeStyle = col; g.lineWidth = r * 0.3; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, r * 0.85); g.lineTo(0, -r * 0.8); g.moveTo(-r * 0.62, -r * 0.18); g.lineTo(0, -r * 0.85); g.lineTo(r * 0.62, -r * 0.18); g.stroke(); g.restore() }
const man = (g, x, y, k, col, skirt) => { g.fillStyle = col; g.beginPath(); g.arc(x, y - 38 * k, 8.5 * k, 0, 7); g.fill(); g.beginPath(); if (skirt) { g.moveTo(x - 9 * k, y - 27 * k); g.lineTo(x + 9 * k, y - 27 * k); g.lineTo(x + 21 * k, y + 14 * k); g.lineTo(x - 21 * k, y + 14 * k) } else g.roundRect(x - 14 * k, y - 28 * k, 28 * k, 40 * k, 6 * k); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.roundRect(x + s * 7 * k - 5 * k, y + 8 * k, 10 * k, 36 * k, 4 * k); g.fill() } }

export async function build() {
  await document.fonts.ready
  // ---- shop fascias
  const terra = await logo(LOGO25 + 'terranova.png', ['#141414'], { k: 3, as: '#ffffff' })
  add('terranova', 1024, 236, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, h, [0, '#1d2025'], [0.55, '#20272d'], [1, '#17323c'])); place(g, terra, 130, 50, w - 260, h - 100) })
  add('terranovaSide', 256, 512, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#2a2f37'], [1, '#15181c'])); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); place(g, terra, -190, -50, 380, 100); g.restore() })
  add('lcw', 1024, 186, await straight('6f421aa90d987ae07c', [[222, 138], [764, 138], [764, 235], [222, 235]], 1024, 186))
  const lcw = await logo(LOGO + 'lc_waikiki.jpg', ['#1c4da0'], { k: 8 })
  add('lcwSide', 128, 640, (g, w, h) => { fill(g, w, h, '#f4f5f6'); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); place(g, lcw, -290, -40, 580, 80); g.restore() })
  const flo = await logo(LOGO25 + 'flo.png', ['#e8622a'], { k: 2 }), floW = await logo(LOGO25 + 'flo.png', ['#e8622a'], { k: 2, as: '#ffffff' })
  add('flo', 1024, 236, (g, w, h) => { fill(g, w, h, '#f5f3ee'); place(g, flo, 0, 36, w, h - 72); glowBox(g, w, h) })
  add('floRed', 512, 256, (g, w, h) => { fill(g, w, h, '#e25a1f'); place(g, floW, 60, 60, w - 120, h - 120) })
  const penti = await logo(LOGO + 'penti.jpg', ['#c61d62'], { k: 5 })
  add('penti', 768, 220, (g, w, h) => { fill(g, w, h, '#f6f3f3'); place(g, penti, 0, 26, w, h - 52); glowBox(g, w, h) })
  const ceyo = await logo(LOGO + 'ceyo.jpg', ['#1a1a1a'], { k: 5 })
  add('ceyo', 768, 170, (g, w, h) => { fill(g, w, h, '#f4f2ee'); place(g, ceyo, 90, 44, w - 180, h - 88); glowBox(g, w, h) })
  add('elit', 1024, 88, await straight('6c421aa90d987adfeb', [[80, 83], [868, 77], [868, 137], [80, 147]], 1024, 88))
  const elit = await logo(LOGO + 'elit_electronics.jpg', ['#d8232a', '#7d7f82'], { k: 5 }), elitW = await logo(LOGO + 'elit_electronics.jpg', ['#d8232a', '#7d7f82'], { k: 5, as: '#ffffff' })
  add('elitRed', 768, 200, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#c9141d'], [1, '#a80f17'])); place(g, elitW, 60, 14, w - 120, h - 28) })
  add('elitCard', 384, 384, (g, w, h) => { fill(g, w, h, '#f3f3f3'); place(g, elit, 40, 40, w - 80, h - 80) })
  const tri = await logo(LOGO + 'tbc_bank.jpg', ['#12a4e2'], { k: 6, crop: [66, 26, 68, 52], as: '#ffffff' })
  const tbc = (g, w, h, k) => { text(g, 'თიბისი ბანკი', w / 2 - 62 * k, h / 2 + 3 * k, 46 * k, '#fff', { w: 400, align: 'right', space: 4 * k }); place(g, tri, w / 2 - 40 * k, h / 2 - 34 * k, 80 * k, 66 * k); text(g, 'TBC BANK', w / 2 + 62 * k, h / 2 + 2 * k, 46 * k, '#fff', { w: 300, font: LAT, align: 'left', space: 11 * k }) }
  add('tbc', 1024, 100, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#1669ad'], [1, '#12609f'])); tbc(g, w, h, 1) })
  add('tbcWall', 512, 512, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, h, [0, '#1f7fc6'], [1, '#0f4f8a'])); place(g, tri, 140, 110, w - 280, 190); text(g, 'თიბისი', w / 2, 370, 66, '#fff', { w: 500, space: 4 }) })
  add('kiosk', 192, 512, await straight('6c421aa90d987adfeb', [[826, 222], [932, 209], [885, 530], [801, 479]], 192, 512))
  const alta = await logo(LOGO + 'alta_ok.jpg', ['#5b2d8e', '#d6262e', '#f4871f'], { k: 6 })
  add('alta', 1024, 150, (g, w, h) => { fill(g, w, h, '#f4f3f5'); place(g, alta, 0, 26, w, h - 52); glowBox(g, w, h) })
  add('altaPanel', 512, 512, (g, w, h) => { fill(g, w, h, '#f3f1f2'); g.fillStyle = '#c91f2a'; g.fillRect(0, h - 54, w, 54); g.fillRect(0, 0, 26, h); place(g, alta, 70, 110, w - 120, h - 280) })
  const beko = await logo(LOGO25 + 'beko.png', ['#0b6cb0'], { k: 2 })
  add('beko', 768, 220, (g, w, h) => { fill(g, w, h, '#f3f5f6'); place(g, beko, 0, 24, w, h - 48); glowBox(g, w, h) })
  const metro = await logo(LOGO + 'metromart.jpg', ['#2f9a38', '#f28a1c'], { k: 6 }), metroW = canvas(metro.width, metro.height)
  { metroW.g.drawImage(metro, 0, 0); const d = metroW.g.getImageData(0, 0, metro.width, metro.height); for (let i = 0; i < d.data.length; i += 4) if (d.data[i] < 120) d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; metroW.g.putImageData(d, 0, 0) }
  add('metromart', 1024, 190, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#1d8a3a'], [1, '#14722d'])); place(g, metroW, 0, 44, w, h - 88) })
  add('metroPanel', 512, 768, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#2fa53a'], [1, '#13702c'])); g.fillStyle = '#8dc63f'; g.beginPath(); g.moveTo(0, h * 0.42); g.lineTo(w, h * 0.62); g.lineTo(w, h * 0.72); g.lineTo(0, h * 0.58); g.fill(); g.fillStyle = '#f3b51e'; g.beginPath(); g.moveTo(0, h * 0.6); g.lineTo(w, h * 0.74); g.lineTo(w, h * 0.79); g.lineTo(0, h * 0.67); g.fill(); place(g, metroW, 50, 70, w - 100, 150) })
  const kontakt = await logo(LOGO25 + 'kontakt.png', ['#d9243c', '#1e1e1e'], { k: 2 })
  add('kontakt', 1024, 200, (g, w, h) => { fill(g, w, h, '#f5f5f4'); place(g, kontakt, 0, 44, w, h - 88); glowBox(g, w, h) })
  add('kontaktRed', 512, 256, (g, w, h) => { fill(g, w, h, '#d9243c'); text(g, 'kontakt', w / 2, h / 2, 104, '#fff', { w: 700, font: LAT }) })
  const lotus = await logo(LOGO25 + 'lotus-centre.png', ['#2b8c86'], { k: 2 }), lotusW = await logo(LOGO25 + 'lotus-centre.png', ['#2b8c86'], { k: 2, as: '#ffffff' })
  add('lotus', 1024, 200, (g, w, h) => { fill(g, w, h, '#f3f4f2'); place(g, lotus, 0, 26, w, h - 52); glowBox(g, w, h) })
  add('lotusWall', 512, 512, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, h, [0, '#3a9d96'], [1, '#1f6f6b'])); place(g, lotusW, 60, 150, w - 120, 200) })
  const zoom = await logo(LOGO25 + 'zoommer.png', ['#ee6424'], { k: 2 }), zoomW = await logo(LOGO25 + 'zoommer.png', ['#ee6424'], { k: 2, as: '#ffffff', crop: [0, 210, 420, 80] })
  const zoomT = await logo(LOGO25 + 'zoommer.png', ['#ee6424'], { k: 2, crop: [0, 210, 420, 80] }), zoomO = await logo(LOGO25 + 'zoommer.png', ['#ee6424'], { k: 2, crop: [0, 0, 420, 206] })
  add('zoommer', 1024, 220, (g, w, h) => { fill(g, w, h, '#f5f4f2'); place(g, zoomO, 170, 40, 150, h - 80); place(g, zoomT, 330, 62, 540, h - 124); glowBox(g, w, h) })
  add('zoomPost', 128, 320, (g, w, h) => { fill(g, w, h, '#ee6424'); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); place(g, zoomW, -140, -40, 280, 80); g.restore() })
  const bib = await logo(LOGO + 'biblus.jpg', ['#1c4a9c', '#ee9f22'], { k: 5 })
  add('biblusi', 1024, 240, (g, w, h) => { fill(g, w, h, '#f4f4f2'); place(g, bib, 0, 26, w, h - 52); glowBox(g, w, h) })
  add('bookHead', 768, 64, (g, w, h) => { fill(g, w, h, '#1f4f96'); text(g, 'ქართული ლიტერატურა', w * 0.26, h / 2 + 2, 30, '#fff', { w: 500 }); text(g, 'საბავშვო', w * 0.76, h / 2 + 2, 30, '#fff', { w: 500 }) })
  const mega = await load(LOGO + 'megatechnic.jpg')
  add('mega', 384, 384, (g, w, h) => { g.drawImage(mega, 8, 8, 184, 184, 0, 0, w, h) })
  add('megaWide', 1024, 170, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#dd1f27'], [1, '#bf161e'])); text(g, 'მეგატექნიკა', w / 2, h / 2 + 6, 104, '#fff', { w: 800, space: 5 }) })
  const gold = await logo(LOGO + 'gold_market.jpg', ['#4a1a14'], { k: 5, as: '#e9c987' })
  add('gold', 1024, 150, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#2a1a14'], [1, '#1a100c'])); g.strokeStyle = '#b48a45'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); place(g, gold, 50, 46, w / 2 - 80, h - 92); text(g, 'ოქროს ბირჟა', w * 0.73, h / 2 + 4, 64, '#e9c987', { w: 600, space: 3 }) })
  const coco = await logo(LOGO + 'madame-coco.jpg', ['#b8903f'], { k: 5 })
  add('madame', 768, 150, (g, w, h) => { fill(g, w, h, '#f4f0e8'); place(g, coco, 60, 34, w - 120, h - 68); glowBox(g, w, h) })
  const cfs = await logo(LOGO + 'central_food_station.jpg', ['#2f5a2d', '#8aa04c'], { k: 5 })
  add('cfs', 512, 400, (g, w, h) => { fill(g, w, h, '#f6f3ea'); g.fillStyle = '#f6f3ea'; place(g, cfs, 30, 24, w - 60, h - 48) })
  add('cfsWide', 1024, 150, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#2f5a30'], [1, '#234724'])); g.strokeStyle = '#a9b96a'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); g.font = `italic 700 78px Georgia, serif`; g.fillStyle = '#f4efdc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Central Food Station', w / 2, h / 2 + 2) })
  add('silknet', 640, 150, (g, w, h) => { fill(g, w, h, '#f4f3f5'); text(g, 'silknet', w / 2, h / 2, 100, '#5a2a82', { w: 700, font: LAT, space: -2 }); glowBox(g, w, h) })
  const plate = (name, ka, en, bg, fg, w = 768, h = 150) => add(name, w, h, (g) => { fill(g, w, h, bg); text(g, ka, w / 2, h * 0.42, h * 0.42, fg, { w: 700, max: w - 60, space: 1 }); text(g, en, w / 2, h * 0.79, h * 0.17, fg, { w: 500, font: LAT, space: 4, max: w - 60 }); glowBox(g, w, h, 0.07) })
  plate('pharmacy', 'აფთიაქი', 'PHARMACY', '#137a4b', '#ffffff'); plate('beauty', 'სილამაზის სალონი', 'BEAUTY SALON', '#ece6e1', '#6b2f3d')
  plate('exchange', 'ვალუტის გაცვლა', 'EXCHANGE', '#163a63', '#f3c64a'); plate('info', 'ინფორმაცია', 'INFORMATION', '#163a63', '#ffffff')
  plate('cash', 'სალაროები', 'TICKETS', '#a51d2c', '#ffffff', 1024, 150); plate('waiting', 'მოსაცდელი დარბაზი', 'WAITING HALL', '#22303c', '#ffffff', 1024, 150)
  plate('atm', 'ბანკომატი', 'ATM', '#1669ad', '#ffffff', 384, 100); plate('exit', 'გასასვლელი', 'EXIT', '#128050', '#ffffff', 640, 140); plate('enter', 'შესასვლელი', 'ENTRANCE', '#22303c', '#ffffff', 640, 140)
  plate('lift', 'ლიფტი', 'LIFT', '#2a3742', '#ffffff', 384, 110); plate('liftHotel', 'სასტუმროს ლიფტი', 'HOTEL LIFT', '#1c6fa8', '#ffffff', 512, 110); plate('liftRed', 'წითელი ლიფტი', 'RED LIFT', '#b01c2c', '#ffffff', 512, 110); plate('stairs', 'კიბე', 'STAIRS', '#2a3742', '#ffffff', 384, 110)
  add('wc', 512, 200, (g, w, h) => { fill(g, w, h, '#22303c'); man(g, 90, 106, 1.5, '#fff', false); man(g, 200, 106, 1.5, '#fff', true); g.fillStyle = '#fff'; g.fillRect(143, 34, 4, 132); text(g, 'WC', 380, h / 2 + 4, 96, '#fff', { w: 600, font: LAT }) })
  add('runner', 256, 128, (g, w, h) => { fill(g, w, h, '#0f8f52'); g.strokeStyle = g.fillStyle = '#f4fff8'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 11; g.beginPath(); g.arc(104, 28, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(98, 46); g.lineTo(84, 74); g.lineTo(104, 88); g.lineTo(96, 112); g.moveTo(84, 74); g.lineTo(62, 94); g.lineTo(44, 92); g.moveTo(98, 48); g.lineTo(120, 64); g.moveTo(96, 48); g.lineTo(72, 58); g.stroke(); g.lineWidth = 9; arrow(g, 190, 64, 32, 'right', '#f4fff8') })
  for (let i = 1; i <= 6; i++) add('n' + i, 128, 128, (g, w, h) => { fill(g, w, h, '#16222c'); text(g, String(i), w / 2, h / 2 + 5, 100, '#ffb52e', { w: 700, font: LAT }) })
  // ---- the station's own signs
  const way = (name, w, rows) => add(name, w, 96 * rows.length + 16, (g, W, H) => { fill(g, W, H, '#1d2a35'); g.fillStyle = '#c2242f'; g.fillRect(0, H - 8, W, 8); rows.forEach(([dir, ka, en, no], i) => { const y = 8 + 96 * i + 46; const left = dir !== 'right'; arrow(g, left ? 56 : W - 56, y, 30, dir, '#fff'); let x = left ? 112 : W - 112; if (no) { round(g, left ? x : x - 66, y - 33, 66, 66, 10, '#f2b530'); text(g, no, left ? x + 33 : x - 33, y + 3, 48, '#16202a', { w: 700, font: LAT }); x += left ? 88 : -88 } text(g, ka, x, y - 13, 42, '#fff', { w: 600, align: left ? 'left' : 'right', max: W - 230 }); text(g, en, x, y + 25, 22, '#aebbc6', { w: 500, font: LAT, align: left ? 'left' : 'right', max: W - 230 }) }) })
  way('wayHall', 860, [['up', 'სალაროები · ბაქნები', 'Tickets · Platforms', '3']]); way('wayShops', 760, [['up', 'მაღაზიები', 'Shops', '1']]); way('wayGold', 760, [['down', 'ოქროს ბირჟა', 'Gold market', '−1']])
  way('wayMain', 860, [['up', 'მაღაზიები · სალაროები', 'Shops · Tickets'], ['down', 'ოქროს ბირჟა', 'Gold market', '−1']]); way('wayFood', 760, [['up', 'კვების სივრცე', 'Food court', '4']])
  way('wayP23L', 640, [['left', 'ბაქანი 2 · 3', 'Platforms 2 · 3']]); way('wayP23R', 640, [['right', 'ბაქანი 2 · 3', 'Platforms 2 · 3']]); way('wayP45L', 640, [['left', 'ბაქანი 4 · 5', 'Platforms 4 · 5']]); way('wayP45R', 640, [['right', 'ბაქანი 4 · 5', 'Platforms 4 · 5']])
  way('wayP1', 640, [['up', 'ბაქანი 1', 'Platform 1']]); way('wayBack', 700, [['up', 'დარბაზი · გასასვლელი', 'Hall · Exit', '3']]); way('wayBack1', 700, [['up', 'მაღაზიები · გასასვლელი', 'Shops · Exit', '1']]); way('wayDoors', 640, [['up', 'მოედანი', 'Station square']])
  for (let i = 1; i <= 5; i++) add('p' + i, 512, 150, (g, w, h) => { fill(g, w, h, '#12407a'); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); round(g, 26, 27, 96, 96, 10, '#fff'); text(g, String(i), 74, 80, 86, '#12407a', { w: 700, font: LAT }); text(g, 'ბაქანი ' + i, 146, 62, 54, '#fff', { w: 600, align: 'left' }); text(g, 'Platform ' + i, 146, 110, 28, '#c9d8ec', { w: 500, font: LAT, align: 'left' }) })
  add('station', 1024, 130, (g, w, h) => { fill(g, w, h, '#12407a'); text(g, 'თბილისი', w * 0.29, h / 2 + 4, 78, '#fff', { w: 700, space: 3 }); text(g, 'TBILISI', w * 0.72, h / 2 + 2, 70, '#fff', { w: 700, font: LAT, space: 6 }) })
  add('board', 1024, 420, (g, w, h) => {
    fill(g, w, h, '#0c1116'); g.fillStyle = '#182028'; g.fillRect(0, 0, w, 78); text(g, 'გამგზავრება', 34, 42, 42, '#fff', { w: 600, align: 'left' }); text(g, 'DEPARTURES', w - 34, 42, 30, '#ffb52e', { w: 600, font: LAT, align: 'right', space: 3 })
    ;[['დრო', 34], ['მიმართულება', 190], ['ბაქანი', 700], ['შენიშვნა', 840]].forEach(([t, x]) => text(g, t, x, 104, 22, '#7f8d99', { w: 500, align: 'left' }))
    for (let r = 0; r < 6; r++) { const y = 148 + r * 40; g.fillStyle = r % 2 ? '#0f151b' : '#131b22'; g.fillRect(0, y - 19, w, 38); for (const [x, n] of [[34, 5], [190, 22], [716, 2], [840, 7]]) for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(255,181,46,.5)'; g.fillRect(x + i * 19, y - 2, 11, 4) } }
    text(g, 'განრიგი ამ მოდელში არ ჩანს', w / 2, h - 22, 22, '#8b98a3', { w: 500 })
  })
  const kaW = await load(BRAND + 'tc-logo-ka-white.png'), kaB = await load(BRAND + 'tc-logo-ka-black.png'), enW = await load(BRAND + 'tc-logo-en-white.png')
  add('tcDark', 640, 260, (g, w, h) => { fill(g, w, h, '#16202a'); place(g, kaW, 60, 40, w - 120, h - 80) }); add('tcLight', 640, 260, (g, w, h) => { fill(g, w, h, '#f1efea'); place(g, kaB, 60, 40, w - 120, h - 80) })
  add('tcPoster', 512, 768, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#1b2935'], [1, '#0f171f'])); g.fillStyle = '#c2242f'; g.beginPath(); g.moveTo(0, h * 0.7); g.lineTo(w, h * 0.56); g.lineTo(w, h * 0.62); g.lineTo(0, h * 0.76); g.fill(); place(g, kaW, 60, 150, w - 120, 180); place(g, enW, 120, h - 170, w - 240, 90) })
  add('closed', 1024, 512, (g, w, h) => { fill(g, w, h, '#e9e6df'); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#e4e1da' : '#ebe8e2'; g.fillRect((i * w) / 8, 0, w / 8 - 2, h) } place(g, kaB, w / 2 - 200, 90, 400, 150); text(g, 'ფართი ზუსტდება', w / 2, 330, 58, '#2c363f', { w: 600 }); text(g, 'ძველი რუკის მიხედვით', w / 2, 392, 28, '#6c757d', { w: 500 }) })
  add('planBoard', 768, 512, (g, w, h) => { fill(g, w, h, '#f3f1ec'); g.fillStyle = '#1d2a35'; g.fillRect(0, 0, w, 70); text(g, 'სართულების რუკა', 30, 38, 34, '#fff', { w: 600, align: 'left' }); const row = (y, no, list) => { text(g, no, 52, y + 32, 40, '#1d2a35', { w: 700, font: LAT }); let x = 100; for (const [ww, c] of list) { g.fillStyle = c; g.fillRect(x, y, ww - 4, 64); x += ww } }; row(96, '4', [[180, '#d9d5cb'], [250, '#9065bb'], [200, '#d9d5cb']]); row(176, '3', [[160, '#d9d5cb'], [150, '#9875bc'], [120, '#647580'], [200, '#d9d5cb']]); row(256, '1', [[96, '#da465e'], [90, '#eceae4'], [130, '#da465e'], [70, '#e08a3c'], [90, '#eceae4'], [154, '#b9bfc4']]); row(336, '0', [[96, '#f3ca35'], [90, '#eceae4'], [200, '#5aa84a'], [90, '#eceae4'], [154, '#d95163']]); row(416, '−1', [[96, '#d5ab4f'], [90, '#eceae4'], [200, '#d5ab4f'], [90, '#eceae4'], [154, '#c9333b']]) })
  // ---- letters without a ground
  add('ltrKa', 1500, 150, (g, w, h) => text(g, 'თბილისი ცენტრალი', w / 2, h * 0.47, 128, '#f3c12d', { w: 800, space: 14, max: w - 20 }), true)
  add('ltrEn', 1500, 150, (g, w, h) => text(g, 'TBILISI CENTRAL', w / 2, h * 0.54, 142, '#f4f4f0', { w: 800, font: LAT, space: 16, max: w - 20 }), true)
  add('ltrHotel', 1500, 110, (g, w, h) => text(g, 'HOTEL TBILISI CENTRAL', w / 2, h * 0.55, 108, '#d02430', { w: 700, font: LAT, space: 14, max: w - 20 }), true)
  add('ltrStation', 1500, 150, (g, w, h) => text(g, 'თბილისი ცენტრალი · სადგური', w / 2, h * 0.47, 116, '#f2f3f3', { w: 700, space: 5, max: w - 160 }), true)
  add('clock', 256, 256, (g, w, h) => { g.fillStyle = '#23292e'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = '#f7f6f1'; g.beginPath(); g.arc(128, 128, 114, 0, 7); g.fill(); g.strokeStyle = '#1b2025'; for (let i = 0; i < 60; i++) { const a = (i / 30) * Math.PI, r = i % 5 ? 104 : 92; g.lineWidth = i % 5 ? 2 : 7; g.beginPath(); g.moveTo(128 + 110 * Math.sin(a), 128 - 110 * Math.cos(a)); g.lineTo(128 + r * Math.sin(a), 128 - r * Math.cos(a)); g.stroke() } g.lineCap = 'round'; for (const [a, r, l] of [[(10 + 9 / 60) / 6 * Math.PI, 58, 10], [9 / 30 * Math.PI, 88, 7]]) { g.lineWidth = l; g.beginPath(); g.moveTo(128 - 14 * Math.sin(a), 128 + 14 * Math.cos(a)); g.lineTo(128 + r * Math.sin(a), 128 - r * Math.cos(a)); g.stroke() } g.fillStyle = '#c2242f'; g.beginPath(); g.arc(128, 128, 8, 0, 7); g.fill() }, true)
  // ---- goods from the project's own photographs
  add('books1', 512, 1024, await straight('6c421aa90d987adfcd', [[206, 112], [334, 142], [334, 396], [206, 428]], 512, 1024))
  add('books2', 512, 1024, await straight('6c421aa90d987adfcd', [[72, 62], [196, 88], [196, 430], [72, 462]], 512, 1024))
  add('phones', 1024, 460, await straight('70421aa90d987ae09a', [[40, 176], [398, 217], [398, 372], [40, 380]], 1024, 460))
  add('jewel1', 640, 400, await straight('6d421aa90d987adff5', [[606, 415], [752, 440], [760, 640], [560, 560]], 640, 400, { gain: 1.1 }))
  add('jewel2', 640, 400, await straight('6f421aa90d987ae077', [[212, 205], [338, 200], [338, 350], [212, 355]], 640, 400, { gain: 1.05 }))
  add('shoebox', 512, 384, await straight('6d421aa90d987adffa', [[222, 400], [345, 470], [400, 640], [250, 560]], 512, 384))
  add('kidswear', 1024, 512, await straight('6e421aa90d987ae027', [[10, 180], [280, 184], [280, 372], [10, 392]], 1024, 512))
  // ---- drawn goods
  const box = (name, col, ink, label) => add(name, 256, 256, (g, w, h) => { fill(g, w, h, col); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h * 0.47, w, 5); g.fillStyle = ink; g.fillRect(0, h * 0.8, w, h * 0.06); round(g, 34, 40, 118, 118, 12, 'rgba(0,0,0,.12)'); g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); g.arc(93, 99, 34, 0, 7); g.stroke(); g.fillStyle = ink; for (let i = 0; i < 4; i++) g.fillRect(172, 54 + i * 22, 50 - (i % 2) * 16, 8); text(g, label, w / 2, h * 0.7, 24, ink, { w: 600, font: LAT }) })
  box('pack1', '#e9e7e2', '#2c4d7d', 'HOME'); box('pack2', '#c9a77c', '#4a3623', 'FRAGILE'); box('pack3', '#26292e', '#d7dadd', 'AUDIO'); box('pack4', '#dfe7ee', '#b3262f', 'KITCHEN'); box('pack5', '#e8792a', '#ffffff', 'SHOES')
  add('washer', 384, 512, (g, w, h) => {
    fill(g, w, h, grad(g, 0, 0, w, 0, [0, '#e3e5e7'], [0.5, '#f3f4f5'], [1, '#dcdee0'])); g.fillStyle = '#d3d6d9'; g.fillRect(0, 78, w, 3); round(g, 18, 18, 104, 44, 5, '#d9dcdf'); round(g, 232, 18, 118, 44, 5, '#1c2329'); g.fillStyle = '#59c1e8'; g.fillRect(246, 32, 50, 14); g.fillStyle = '#c7ccd0'; g.beginPath(); g.arc(178, 40, 23, 0, 7); g.fill(); g.fillStyle = '#eef0f1'; g.beginPath(); g.arc(178, 38, 18, 0, 7); g.fill()
    const ring = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, 282, r, 0, 7); g.fill() }; ring(150, '#c3c8cc'); ring(144, '#eef0f1'); ring(122, '#3a4249'); const q = g.createRadialGradient(w / 2 - 40, 230, 10, w / 2, 282, 112); q.addColorStop(0, '#6d7b86'); q.addColorStop(0.35, '#2b343b'); q.addColorStop(1, '#12171b'); ring(108, q); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2, 282, 92, 3.6, 4.7); g.stroke(); g.fillStyle = '#ced2d5'; g.fillRect(0, h - 38, w, 3); round(g, 300, h - 30, 50, 18, 4, '#cfd3d6')
  })
  add('fridge', 384, 768, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, 0, [0, '#9fa4a8'], [0.3, '#c9cdd0'], [0.55, '#b3b8bc'], [1, '#8d9296'])); g.fillStyle = '#4d5256'; g.fillRect(0, h * 0.36, w, 6); g.fillRect(w - 3, 0, 3, h); for (const [y, l] of [[h * 0.16, h * 0.17], [h * 0.4, h * 0.3]]) { round(g, 30, y, 13, l, 6, '#5f656a'); round(g, 27, y, 10, l, 5, '#e6e9ea') } round(g, w - 130, 60, 84, 44, 6, '#1a2026'); g.fillStyle = '#8ed0f0'; g.fillRect(w - 116, 76, 40, 12) })
  add('oven', 384, 384, (g, w, h) => { fill(g, w, h, '#2a2d31'); g.fillStyle = grad(g, 0, 0, 0, 74, [0, '#d3d6d8'], [1, '#a9adb1']); g.fillRect(0, 0, w, 74); for (const x of [52, 122, 262, 332]) { g.fillStyle = '#30343a'; g.beginPath(); g.arc(x, 38, 20, 0, 7); g.fill(); g.fillStyle = '#cfd3d6'; g.fillRect(x - 2, 20, 4, 16) } round(g, 166, 24, 52, 28, 4, '#0f1317'); round(g, 34, 92, w - 68, 13, 6, '#c4c8cb'); round(g, 40, 130, w - 80, 196, 8, '#0f1215'); g.fillStyle = grad(g, 40, 130, 300, 320, [0, 'rgba(255,190,120,.35)'], [0.6, 'rgba(255,150,70,.12)'], [1, 'rgba(0,0,0,0)']); g.fillRect(48, 138, w - 96, 180) })
  add('shelfGoods', 1024, 512, (g, w, h) => {
    fill(g, w, h, '#d9dcde'); const col = ['#c9342f', '#e9e6df', '#2c62a5', '#efb32c', '#3f8f56', '#f0efec', '#7a4a34', '#e47a2a', '#17212b', '#9fc3d8']
    for (let r = 0; r < 4; r++) { const y = r * 128; g.fillStyle = grad(g, 0, y, 0, y + 128, [0, '#6d7276'], [0.3, '#b9bdc0'], [1, '#d4d7d9']); g.fillRect(0, y, w, 128); let x = 6; while (x < w - 20) { const c = col[(rnd() * col.length) | 0], bw = 26 + rnd() * 46, bh = 58 + rnd() * 44, n = 1 + ((rnd() * 4) | 0); for (let i = 0; i < n && x < w - bw; i++) { g.fillStyle = c; g.fillRect(x, y + 116 - bh, bw - 2, bh); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 4, y + 116 - bh * 0.72, bw - 10, bh * 0.24); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + bw - 5, y + 116 - bh, 3, bh); x += bw } x += 4 } g.fillStyle = '#f4f5f5'; g.fillRect(0, y + 116, w, 12); g.fillStyle = '#c2242f'; for (let i = 20; i < w; i += 96) g.fillRect(i, y + 118, 40, 8) }
  })
  add('medicine', 1024, 512, (g, w, h) => { const col = ['#ffffff', '#e8f2ee', '#3c9b74', '#5b9bd0', '#f2d7c4', '#e8e4f0', '#d85c5c']; for (let r = 0; r < 6; r++) { const y = (r * h) / 6, H = h / 6; g.fillStyle = grad(g, 0, y, 0, y + H, [0, '#aebbb8'], [1, '#e6ecea']); g.fillRect(0, y, w, H); let x = 4; while (x < w - 12) { const bw = 20 + rnd() * 34, bh = 34 + rnd() * 32, c = col[(rnd() * col.length) | 0]; g.fillStyle = c; g.fillRect(x, y + H - 8 - bh, bw - 2, bh); g.fillStyle = 'rgba(30,60,60,.35)'; g.fillRect(x + 3, y + H - 8 - bh * 0.6, bw - 8, 4); g.fillRect(x + 3, y + H - 8 - bh * 0.45, (bw - 8) * 0.6, 3); x += bw } g.fillStyle = '#fbfcfc'; g.fillRect(0, y + H - 8, w, 8) } })
  const tv = (name, draw) => add(name, 512, 288, (g, w, h) => { draw(g, w, h); g.fillStyle = grad(g, 0, 0, w, h, [0, 'rgba(255,255,255,.10)'], [0.4, 'rgba(255,255,255,0)']); g.fillRect(0, 0, w, h) })
  const ridge = (g, w, y, amp, col, s) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 999); for (let x = 0; x <= w; x += 6) g.lineTo(x, y - amp * (0.5 * Math.sin(x * 0.011 * s + s) + 0.3 * Math.sin(x * 0.027 * s + 2 * s) + 0.2 * Math.sin(x * 0.07 * s))); g.lineTo(w, 999); g.fill() }
  tv('tv1', (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#1f4f9b'], [0.55, '#f0a25a'], [0.75, '#f6d8a0'])); ridge(g, w, 180, 60, '#7d6a92', 1); ridge(g, w, 215, 46, '#4b4270', 1.7); ridge(g, w, 250, 30, '#231f3d', 2.6) })
  tv('tv2', (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#58b4ea'], [0.5, '#bfe6f5'], [0.52, '#1a8fb0'], [1, '#0a4f77'])); ridge(g, w, 146, 26, '#3f7d5a', 1.3); g.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 90; i++) g.fillRect(rnd() * w, 152 + rnd() * 130, 10 + rnd() * 34, 2) })
  tv('tv3', (g, w, h) => { fill(g, w, h, '#0a0d18'); for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 90, q = g.createRadialGradient(x, y, 0, x, y, r), c = ['240,70,60', '250,160,40', '40,150,230', '30,200,160'][i % 4]; q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, w, h) } })
  tv('tv4', (g, w, h) => { fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#9fd3f2'], [0.6, '#e4f3e2'])); ridge(g, w, 160, 70, '#7fa58f', 0.9); ridge(g, w, 210, 36, '#4d8b4a', 1.9); ridge(g, w, 262, 22, '#2f6b2e', 2.4) })
  add('desk', 256, 160, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, h, [0, '#1c4f8f'], [1, '#3fa0d0'])); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(60, 30, 136, 84); g.fillStyle = '#d9dee2'; g.fillRect(60, 30, 136, 12); g.fillStyle = '#8fa0ad'; for (let i = 0; i < 5; i++) g.fillRect(70, 52 + i * 11, 90 - (i % 3) * 20, 4) })
  add('phoneFace', 128, 256, (g, w, h) => { fill(g, w, h, '#0b0d10'); g.fillStyle = grad(g, 0, 0, w, h, [0, '#2a7fd0'], [0.5, '#8bd0c8'], [1, '#f3b26a']); g.fillRect(6, 10, w - 12, h - 20); text(g, '10:09', w / 2, 62, 32, '#fff', { w: 300, font: LAT }) })
  const menu = (name, title, draw) => add(name, 640, 360, (g, w, h) => { fill(g, w, h, '#1d1a17'); g.fillStyle = '#c2242f'; g.fillRect(0, 0, w, 56); text(g, title, w / 2, 32, 34, '#fff', { w: 700 }); draw(g, w, h); g.fillStyle = 'rgba(255,255,255,.55)'; for (let c = 0; c < 2; c++) for (let i = 0; i < 6; i++) g.fillRect(330 + c * 150, 96 + i * 38, 110 - ((i * 37 + c * 20) % 40), 7) })
  menu('menu1', 'პიცა', (g) => { g.fillStyle = '#d99a4a'; g.beginPath(); g.arc(165, 205, 112, 0, 7); g.fill(); g.fillStyle = '#f0c456'; g.beginPath(); g.arc(165, 205, 98, 0, 7); g.fill(); for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 26 + (i * 31) % 62; g.fillStyle = i % 3 ? '#b93226' : '#4c7a34'; g.beginPath(); g.arc(165 + r * Math.cos(a), 205 + r * Math.sin(a), i % 3 ? 14 : 8, 0, 7); g.fill() } g.strokeStyle = 'rgba(120,70,20,.5)'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(165 - 110 * Math.cos(a), 205 - 110 * Math.sin(a)); g.lineTo(165 + 110 * Math.cos(a), 205 + 110 * Math.sin(a)); g.stroke() } })
  menu('menu2', 'ბურგერი', (g) => { g.fillStyle = '#d28a3c'; g.beginPath(); g.ellipse(165, 170, 104, 66, 0, Math.PI, 0); g.fill(); g.fillStyle = '#f6e3b4'; for (let i = 0; i < 16; i++) g.fillRect(92 + (i * 53) % 146, 118 + (i * 29) % 40, 7, 4); round(g, 56, 172, 218, 16, 8, '#5fa23c'); round(g, 62, 188, 206, 32, 12, '#6b3a22'); round(g, 56, 218, 218, 14, 4, '#f3b72e'); round(g, 58, 232, 214, 15, 7, '#c33527'); round(g, 62, 248, 206, 42, 18, '#d28a3c') })
  menu('menu3', 'ყავა', (g) => { round(g, 90, 140, 140, 130, 26, '#f3efe8'); g.lineWidth = 16; g.strokeStyle = '#f3efe8'; g.beginPath(); g.arc(238, 196, 32, -1.3, 1.5); g.stroke(); g.fillStyle = '#5a3420'; g.beginPath(); g.ellipse(160, 146, 62, 15, 0, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,.5)'; for (const x of [130, 160, 190]) { g.beginPath(); g.moveTo(x, 122); g.bezierCurveTo(x - 20, 106, x + 20, 96, x, 78); g.stroke() } })
  for (const [i, a, b, c] of [[1, '#c9b8a4', '#8a6f58', '#f2ece4'], [2, '#1f2c3a', '#4a6b86', '#dfe6ea'], [3, '#b5402f', '#e5a184', '#fbf0e8']]) add('poster' + i, 384, 640, (g, w, h) => { fill(g, w, h, grad(g, 0, 0, w, h, [0, a], [1, b])); for (let k = 0; k < 16; k++) { g.strokeStyle = k % 2 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.14)'; g.lineWidth = 16 + rnd() * 34; g.beginPath(); g.moveTo(-40, 60 + k * 44); g.bezierCurveTo(w * 0.3, k * 44 - 90 + i * 30, w * 0.7, 160 + k * 44, w + 40, 20 + k * 42); g.stroke() } round(g, 40, h - 150, w - 80, 96, 4, c); text(g, 'ახალი სეზონი', w / 2, h - 100, 38, '#23292f', { w: 600 }) })
  add('flag', 384, 256, (g, w, h) => { fill(g, w, h, '#f6f6f4'); g.fillStyle = '#d5152c'; g.fillRect(w / 2 - 25, 0, 50, h); g.fillRect(0, h / 2 - 25, w, 50); for (const x of [90, w - 90]) for (const y of [52, h - 52]) { for (let r = 0; r < 4; r++) { g.save(); g.translate(x, y); g.rotate((r * Math.PI) / 2); g.beginPath(); g.moveTo(-5, 0); g.lineTo(-13, -30); g.quadraticCurveTo(0, -24, 13, -30); g.lineTo(5, 0); g.fill(); g.restore() } } })
  // ---- the train, drawn from the colours of the double-deck trains that serve the station
  const pane = (g, x, y, ww, hh, r = 12) => { round(g, x - 4, y - 4, ww + 8, hh + 8, r + 3, '#1a1f24'); g.fillStyle = grad(g, x, y, x + ww * 0.6, y + hh, [0, '#51616d'], [0.4, '#20282f'], [1, '#141a1f']); g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(x + ww * 0.2, y); g.lineTo(x + ww * 0.42, y); g.lineTo(x + ww * 0.22, y + hh); g.lineTo(x, y + hh); g.fill() }
  add('trainSide', 2048, 288, (g, w, h) => {
    fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#d5d9dc'], [0.12, '#f1f2f3'], [0.7, '#f4f5f5'], [1, '#cfd3d6'])); g.fillStyle = '#c0182b'; g.fillRect(0, 112, w, 42); g.fillStyle = '#4a5056'; g.fillRect(0, h - 22, w, 22)
    const doors = [360, 1560]; for (let i = 0; i < 16; i++) { const x = 44 + i * 124; if (!doors.some((d) => x + 104 > d - 24 && x < d + 152)) { pane(g, x, 26, 104, 62); pane(g, x, 172, 104, 62) } }
    for (const d of doors) { g.fillStyle = '#b9bec2'; g.fillRect(d - 6, 60, 140, h - 82); g.fillStyle = '#eef0f1'; g.fillRect(d, 66, 62, h - 90); g.fillRect(d + 66, 66, 62, h - 90); pane(g, d + 14, 88, 34, 104, 8); pane(g, d + 80, 88, 34, 104, 8) }
    text(g, 'GR', 1020, 134, 34, '#fff', { w: 800, font: LAT }); g.fillStyle = 'rgba(40,46,52,.5)'; for (const x of [2, w - 5]) g.fillRect(x, 0, 3, h); for (let x = 200; x < w; x += 410) { g.fillStyle = 'rgba(40,46,52,.16)'; g.fillRect(x, 0, 2, h - 22) }
  })
  add('coachSide', 2048, 288, (g, w, h) => {
    fill(g, w, h, grad(g, 0, 0, 0, h, [0, '#5e6d4c'], [1, '#48563b'])); g.fillStyle = '#d9cf9c'; g.fillRect(0, 84, w, 108); g.fillStyle = '#39452f'; g.fillRect(0, h - 26, w, 26); g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 200; y < 262; y += 12) g.fillRect(0, y, w, 3)
    for (let i = 0; i < 11; i++) pane(g, 210 + i * 150, 92, 104, 84, 8); for (const d of [40, w - 126]) { g.fillStyle = '#3c4a32'; g.fillRect(d, 44, 86, h - 70); pane(g, d + 20, 66, 46, 74, 6) }
  })
  add('trainFace', 512, 420, (g, w, h) => { fill(g, w, h, '#f1f2f3'); g.fillStyle = '#c3162a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 236); g.quadraticCurveTo(w / 2, 316, w, 236); g.lineTo(w, h); g.fill(); g.fillStyle = grad(g, 0, 40, w, 230, [0, '#566570'], [0.5, '#1d252b'], [1, '#12181c']); g.beginPath(); g.moveTo(56, 44); g.quadraticCurveTo(w / 2, 20, w - 56, 44); g.lineTo(w - 30, 206); g.quadraticCurveTo(w / 2, 262, 30, 206); g.fill(); for (const x of [46, w - 126]) { round(g, x, 292, 80, 30, 14, '#22282d'); round(g, x + 6, 298, 38, 18, 9, '#fdfbe9'); round(g, x + 50, 298, 22, 18, 9, '#e94a3a') } text(g, 'GR', w / 2, 362, 60, '#fff', { w: 800, font: LAT }) })
  // ---- cut-out shapes: clothes on hangers, leaves
  const cloth = (name, shape, folds = 7) => add(name, 256, 352, (g, w, h) => { g.beginPath(); shape(g); g.save(); g.clip(); fill(g, w, h, '#efefef'); for (let i = 0; i < folds; i++) { const x = ((i + 0.5) / folds) * w; g.fillStyle = grad(g, x - 20, 0, x + 20, 0, [0, 'rgba(0,0,0,0)'], [0.45, `rgba(0,0,0,${0.18 + 0.14 * rnd()})`], [0.6, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']); g.save(); g.transform(1, 0, (rnd() - 0.5) * 0.12, 1, 0, 0); g.fillRect(x - 20, 40, 40, h); g.restore() } g.fillStyle = grad(g, 0, 0, 0, h, [0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']); g.fillRect(0, 0, w, h); g.restore(); g.strokeStyle = '#8d9296'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 34); g.lineTo(128, 20); g.arc(134, 13, 8, Math.PI, 0.4); g.stroke() }, true)
  cloth('shirt', (g) => { g.moveTo(98, 38); g.quadraticCurveTo(128, 60, 158, 38); g.lineTo(208, 62); g.lineTo(236, 210); g.lineTo(206, 218); g.lineTo(192, 130); g.lineTo(196, 296); g.quadraticCurveTo(128, 310, 60, 296); g.lineTo(64, 130); g.lineTo(50, 218); g.lineTo(20, 210); g.lineTo(48, 62); g.closePath() })
  cloth('tee', (g) => { g.moveTo(96, 38); g.quadraticCurveTo(128, 66, 160, 38); g.lineTo(212, 60); g.lineTo(240, 126); g.lineTo(202, 142); g.lineTo(194, 122); g.lineTo(196, 262); g.quadraticCurveTo(128, 272, 60, 262); g.lineTo(62, 122); g.lineTo(54, 142); g.lineTo(16, 126); g.lineTo(44, 60); g.closePath() }, 5)
  cloth('dress', (g) => { g.moveTo(100, 38); g.quadraticCurveTo(128, 78, 156, 38); g.lineTo(184, 54); g.lineTo(178, 128); g.lineTo(218, 332); g.quadraticCurveTo(128, 350, 38, 332); g.lineTo(78, 128); g.lineTo(72, 54); g.closePath() }, 9)
  cloth('trousers', (g) => { g.moveTo(66, 40); g.lineTo(190, 40); g.lineTo(200, 344); g.lineTo(142, 346); g.lineTo(130, 120); g.lineTo(114, 346); g.lineTo(56, 344); g.closePath() }, 5)
  cloth('jacket', (g) => { g.moveTo(92, 36); g.lineTo(128, 52); g.lineTo(164, 36); g.lineTo(214, 60); g.lineTo(242, 232); g.lineTo(206, 240); g.lineTo(196, 140); g.lineTo(202, 318); g.lineTo(54, 318); g.lineTo(60, 140); g.lineTo(50, 240); g.lineTo(14, 232); g.lineTo(42, 60); g.closePath() }, 6)
  const leafs = []
  for (const id of ['Leaf001', 'Leaf003']) { const col = await load(`/leaf/${id}_Color.png`), op = await load(`/leaf/${id}_Opacity.png`), s = 256, c = canvas(s, s), m = canvas(s, s); c.g.drawImage(col, 0, 0, s, s); m.g.drawImage(op, 0, 0, s, s); const a = c.g.getImageData(0, 0, s, s), b = m.g.getImageData(0, 0, s, s); for (let i = 0; i < a.data.length; i += 4) a.data[i + 3] = b.data[i]; c.g.putImageData(a, 0, 0); leafs.push(trim(c)) }
  // A spray of leaves for the crowns of the trees: thin twigs, leaves along them, gaps between.
  for (const [n, seed] of [['tree1', 0], ['tree2', 1]]) add(n, 512, 512, (g, w, h) => {
    const im = leafs[0], twigs = [], leaf = (x, y, a, s, light) => { g.save(); g.translate(x, y); g.rotate(a); g.filter = `brightness(${light.toFixed(2)}) saturate(${seed ? 0.72 : 0.9}) hue-rotate(${seed ? 12 : -4}deg)`; g.scale(1, 0.72 + 0.28 * rnd()); g.drawImage(im, -s / 2, -s * 0.08, s, (s * im.height) / im.width); g.restore() }
    const stem = (t) => [w * (0.5 + 0.05 * Math.sin(t * 4 + seed)), h * (0.97 - 0.78 * t)]
    for (let i = 0; i < 15; i++) { const t = 0.08 + (i / 15) * 0.9, d = i % 2 ? 1 : -1, [x, y] = stem(t), len = w * (0.42 - 0.22 * Math.abs(t - 0.42)) * (0.75 + 0.35 * rnd()), a = d * (1.15 - 0.55 * t + 0.25 * (rnd() - 0.5)); twigs.push([x, y, x + Math.sin(a) * len, y - Math.cos(a) * len, a]) }
    g.strokeStyle = '#4c4031'; g.lineCap = 'round'; g.lineWidth = 7; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(...stem(i / 12)); g.stroke(); g.lineWidth = 3.4; for (const [x, y, u, v] of twigs) { g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke() }
    for (const pass of [0, 1]) for (const [x, y, u, v, a] of twigs) for (let i = 0; i < 8; i++) { const t = 0.12 + (i / 7) * 0.88, side = i % 2 ? 1 : -1, s = 46 + 20 * rnd() - 10 * t; leaf(x + (u - x) * t + (rnd() - 0.5) * 16, y + (v - y) * t + (rnd() - 0.5) * 16, a + side * (0.55 + 0.7 * rnd()) + (i === 7 ? -side * 0.6 : 0), s, pass ? 0.82 + 0.4 * rnd() : 0.5 + 0.22 * rnd()) }
    for (let i = 0; i < 9; i++) { const [x, y] = stem(0.55 + i * 0.05); leaf(x, y, (rnd() - 0.5) * 2.4, 52, 0.9 + 0.3 * rnd()) }
  }, true)
  add('strap', 128, 512, (g, w, h) => { g.beginPath(); g.moveTo(58, h); g.bezierCurveTo(8, h * 0.6, 20, h * 0.2, 64, 4); g.bezierCurveTo(108, h * 0.2, 120, h * 0.6, 70, h); g.closePath(); g.fillStyle = grad(g, 0, 0, w, 0, [0, '#2f6a34'], [0.48, '#4d8d48'], [0.5, '#a3c98a'], [0.52, '#4d8d48'], [1, '#245428']); g.fill(); g.clip(); g.strokeStyle = 'rgba(20,50,20,.25)'; g.lineWidth = 2; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(64, 20 + i * 14); g.lineTo(0, i * 14 - 16); g.moveTo(64, 20 + i * 14); g.lineTo(w, i * 14 - 16); g.stroke() } }, true)

  // ---- packing: opaque first, cut-outs after, every picture with a border of its own edge colours
  const sheets = []
  for (const alpha of [false, true]) {
    const list = items.filter((i) => i.alpha === alpha).sort((a, b) => b.h - a.h || b.w - a.w), own = []
    for (const it of list) {
      const W = it.w + 2 * GAP, H = it.h + 2 * GAP; let spot = null
      for (const s of own) { for (const r of s.rows) if (H <= r.h && r.x + W <= SIDE && H > r.h * 0.55) { spot = [s, r.x, r.y]; r.x += W; break } if (!spot && s.y + H <= SIDE) { spot = [s, 0, s.y]; s.rows.push({ x: W, y: s.y, h: H }); s.y += H } if (spot) break }
      if (!spot) { const s = { c: canvas(SIDE, SIDE), rows: [{ x: W, y: 0, h: H }], y: H, alpha, no: sheets.length + own.length }; own.push(s); spot = [s, 0, 0] }
      const [s, x, y] = spot, g = s.c.g; it.layer = s.no; it.x = x + GAP; it.y = y + GAP
      if (!alpha) { g.drawImage(it.c, 0, 0, 1, it.h, x, it.y, GAP + 1, it.h); g.drawImage(it.c, it.w - 1, 0, 1, it.h, it.x + it.w - 1, it.y, GAP + 1, it.h); g.drawImage(it.c, 0, 0, it.w, 1, it.x, y, it.w, GAP + 1); g.drawImage(it.c, 0, it.h - 1, it.w, 1, it.x, it.y + it.h - 1, it.w, GAP + 1) }
      g.drawImage(it.c, it.x, it.y)
    }
    sheets.push(...own)
  }
  const meta = {}
  for (const i of items.sort((a, b) => (a.name < b.name ? -1 : 1))) meta[i.name] = [i.layer, i.x, i.y, i.w, i.h, i.alpha ? 1 : 0]
  for (const [n, s] of sheets.entries()) for (const [side, folder, q] of [[2048, 'prints', 0.86], [1024, 'prints-s', 0.84]]) {
    const o = canvas(side, side); o.g.drawImage(s.c, 0, 0, side, side)
    const blob = await new Promise((r) => o.toBlob(r, 'image/webp', q)); await fetch(`/out/${folder}/${n}.webp`, { method: 'POST', body: blob })
  }
  return { meta, sheets: sheets.length, items: items.length }
}
