// Shared by the tools of the 3D tour: a page of our own in headless Chrome, with folders mapped to
// addresses of a server that only this machine can reach. Nothing is installed or downloaded.
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch } from '../../test/ui/cdp.mjs'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' }

// `dirs`: { '/prefix/': '/folder' }. Results come back as POST /out/<name> into `out`.
export async function lab(dirs, { out, width = 1280, height = 800 } = {}) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0])
    if (req.method === 'POST' && url.startsWith('/out/') && out) {
      const file = path.join(out, path.normalize(url.slice(5)).replace(/^(\.\.[/\\])+/, '')); fs.mkdirSync(path.dirname(file), { recursive: true })
      const chunks = []; req.on('data', (d) => chunks.push(d)); req.on('end', () => { fs.writeFileSync(file, Buffer.concat(chunks)); res.end('ok') }); return
    }
    if (url === '/') { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;background:#222}canvas{display:block}</style>'); return }
    const prefix = Object.keys(dirs).filter((p) => url.startsWith(p)).sort((a, b) => b.length - a.length)[0]
    const file = prefix && path.join(dirs[prefix], path.normalize('/' + url.slice(prefix.length)))
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; res.end(); return }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store'); fs.createReadStream(file).pipe(res)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`, profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-lab-'))
  const browser = await launch({ profileDir, width, height }), page = browser.page || browser
  await page.goto(url + '/')
  const close = async () => { await browser.close?.(); server.close(); for (let i = 0; i < 20; i++) try { fs.rmSync(profileDir, { recursive: true, force: true }); break } catch { await new Promise((r) => setTimeout(r, 150)) } }
  return { page, url, close }
}
