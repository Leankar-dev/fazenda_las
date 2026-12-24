/* Servidor estático mínimo, só na sua máquina, para ver a vitrine 3D.   uso: node tools/3d/servidor.mjs [porta] */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORTA = +process.argv[2] || 8123;
const TIPO = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm' };
http.createServer((q, r) => {
  let p; try { p = path.join(RAIZ, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400).end(); return; }
  if (p !== RAIZ && !p.startsWith(RAIZ + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(p, (e, s) => { if (e || !s.isFile()) { r.writeHead(404).end('não achei'); return; } r.writeHead(200, { 'content-type': TIPO[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(p).pipe(r); });
}).listen(PORTA, '127.0.0.1', () => console.log(`Vitrine: http://localhost:${PORTA}/tools/3d/vitrine.html`));
