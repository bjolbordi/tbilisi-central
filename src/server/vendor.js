// React for the browser, taken from node_modules as installed.
//
// React is published as CommonJS and this project has no bundler, so at start the server wraps the
// four files React needs into ES modules and serves them under /vendor/react-<version>/. The pages
// name them in an import map, so the components can say `import { useState } from 'react'` exactly
// as they would with a bundler, and Node can load the same files for tests.
//
// Nothing is written to disk and nothing is fetched from another site.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { HttpError } from './content.js';

const require = createRequire(import.meta.url);

const packageDir = (name) => path.dirname(require.resolve(`${name}/package.json`));
// Names a CommonJS build puts on `exports`, read from its text so nothing has to be run here.
const exportNames = (source) => [...new Set([...source.matchAll(/^\s*exports\.([A-Za-z_$][\w$]*)\s*=/gm)].map((m) => m[1]))];

export function buildVendor({ dev = false } = {}) {
  const kind = dev ? 'development' : 'production';
  let version;
  try {
    version = require('react/package.json').version;
    packageDir('react-dom');
    packageDir('scheduler');
  } catch {
    throw new Error('React is not installed. Run "npm install" once in the project folder (it fetches react and react-dom, nothing else).');
  }
  const read = (pkg, file) => fs.readFileSync(path.join(packageDir(pkg), 'cjs', `${file}.${kind}.js`), 'utf8');
  const sources = {
    react: read('react', 'react'),
    scheduler: read('scheduler', 'scheduler'),
    'react-dom': read('react-dom', 'react-dom'),
    'react-dom/client': read('react-dom', 'react-dom-client'),
  };
  const base = `/vendor/react-${version}${dev ? '-dev' : ''}`;

  // One module holds the four builds, so they share a single React; the three below it are the
  // public faces with real named exports.
  const core = [
    `// React ${version}, ${kind} build, wrapped for the browser by src/server/vendor.js.`,
    `const process = { env: { NODE_ENV: ${JSON.stringify(kind)} } };`,
    'const defs = {',
    ...Object.entries(sources).map(([name, source]) => `${JSON.stringify(name)}: function (module, exports, require) {\n${source}\n},`),
    '};',
    'const loaded = {};',
    'function load(name) {',
    '  if (loaded[name]) return loaded[name].exports;',
    '  if (!defs[name]) throw new Error("vendor: unknown module " + name);',
    '  const module = loaded[name] = { exports: {} };',
    '  defs[name](module, module.exports, load);',
    '  return module.exports;',
    '}',
    'void process;',
    "export const React = load('react');",
    "export const ReactDOM = load('react-dom');",
    "export const ReactDOMClient = load('react-dom/client');",
    '',
  ].join('\n');
  const face = (binding, source) => [
    `import { ${binding} } from './core.js';`,
    `export default ${binding};`,
    `export const { ${exportNames(source).join(', ')} } = ${binding};`,
    '',
  ].join('\n');

  const files = {
    'core.js': core,
    'react.js': face('React', sources.react),
    'react-dom.js': face('ReactDOM', sources['react-dom']),
    'react-dom-client.js': face('ReactDOMClient', sources['react-dom/client']),
  };
  const importMap = JSON.stringify({ imports: { react: `${base}/react.js`, 'react-dom': `${base}/react-dom.js`, 'react-dom/client': `${base}/react-dom-client.js` } });
  return {
    version, kind, base, files, importMap,
    // The import map is the one inline script on a page; its hash goes into script-src, so the
    // policy still refuses every other inline script.
    importMapTag: `<script type="importmap">${importMap}</script>`,
    cspSource: `'sha256-${crypto.createHash('sha256').update(importMap).digest('base64')}'`,
  };
}

// The encodings a browser may ask for, best first. React is by far the largest script of a page
// (about 650 KB as text, about 90 KB as brotli), so these files are worth compressing here even
// though the server leaves everything else to a proxy in front of it.
const ENCODINGS = [
  ['br', (text) => zlib.brotliCompressSync(text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })],
  ['gzip', (text) => zlib.gzipSync(text, { level: 9 })],
];

export function registerVendor(app) {
  const { vendor } = app;
  const escaped = vendor.base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Compressed copies, made the first time each is asked for and kept while the server runs.
  const packed = new Map();
  const pack = (file, name, compress) => {
    const key = `${file}:${name}`;
    if (!packed.has(key)) packed.set(key, compress(vendor.files[file]));
    return packed.get(key);
  };
  app.routes.push({
    method: 'GET', re: new RegExp(`^${escaped}/([\\w.-]+)$`), keys: ['file'], opts: {},
    handler: (ctx) => {
      const text = vendor.files[ctx.params.file];
      if (text === undefined) throw new HttpError(404, 'notFound');
      const { res, req } = ctx;
      const accepted = String(req.headers['accept-encoding'] || '').toLowerCase().split(',').map((part) => part.split(';')[0].trim());
      const encoding = ENCODINGS.find(([name]) => accepted.includes(name));
      const etag = `"${crypto.createHash('sha1').update(text).digest('hex').slice(0, 16)}${encoding ? `-${encoding[0]}` : ''}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Vary', 'Accept-Encoding');
      // The version is part of the address, so a browser may keep the file for good.
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (req.headers['if-none-match'] === etag) { res.writeHead(304); res.end(); return undefined; }
      const body = encoding ? pack(ctx.params.file, ...encoding) : Buffer.from(text);
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      if (encoding) res.setHeader('Content-Encoding', encoding[0]);
      res.setHeader('Content-Length', body.length);
      res.writeHead(200);
      res.end(req.method === 'HEAD' ? undefined : body);
      return undefined;
    },
  });
}
