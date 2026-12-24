/* Sprites 2D fotografados dos modelos 3D: o esquilo e o macaco-prego não têm folha desenhada, então o 2D mostra o mesmo bicho do 3D.
   uso: node sprites.mjs [pasta dos GLB = ../../assets3d] [pasta final = ../../assets/animais]      (precisa do Chrome instalado; `npm install` nesta pasta)
   Cada linha da folha é uma pose/direção; "side" olha para a direita e o jogo espelha. O ponto do chão (origem do modelo) fica no meio da célula, a `padBottom` px da base. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core'; import sharp from 'sharp';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.resolve(AQUI, '../..'), lib = createRequire(import.meta.url)(RAIZ + '/tests/lib.js');
const GLB = path.resolve(process.argv[2] || RAIZ + '/assets3d'), SAI = path.resolve(process.argv[3] || RAIZ + '/assets/animais');
// linha: [nome, clipe, vista, quadros, peça na mão]      vista: side (perfil), down (de frente), up (de costas), sobe/desce (no tronco, de costas para quem olha)
const comum = [['idle_side', 'idle', 'side', 4], ['idle_down', 'idle', 'down', 4], ['idle_up', 'idle', 'up', 4], ['walk_side', 'walk', 'side', 6], ['walk_down', 'walk', 'down', 6], ['walk_up', 'walk', 'up', 6], ['run_side', 'run', 'side', 6], ['run_down', 'run', 'down', 6], ['run_up', 'run', 'up', 6], ['sit_side', 'sit', 'side', 4, 'coco'], ['sit_down', 'sit', 'down', 4, 'coco'], ['sleep_side', 'sleep', 'side', 2], ['climb', 'walk', 'sobe', 6], ['descend', 'walk', 'desce', 6]];
const FOLHAS = { esquilo: { modelo: 'esquilo', cell: [72, 66], linhas: [...comum, ['dig_side', 'eat', 'side', 4]] }, macaco: { modelo: 'macaco', cell: [168, 124], linhas: [...comum, ['crack_side', 'crack', 'side', 6, 'pedra']] } };
const PXM = 144, PAD = 6, COLS = 6;      // pixels da folha por metro do modelo (o jogo desenha a 90 px/m)

const pagina = `<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"/r3d/vendor/three.module.js"}}</script><script type="module">
import * as T from 'three'; import { GLTFLoader } from '/r3d/vendor/GLTFLoader.js'; import { MeshoptDecoder } from '/r3d/vendor/meshopt_decoder.module.js';
const S = 4, r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
window.foto = async (url, cel, linhas, PXM, PAD, COLS) => {
  const g = await L.loadAsync(url), [w, h] = cel, cena = new T.Scene(), pivo = new T.Group(); pivo.rotation.order = 'YXZ'; const sol = new T.DirectionalLight(0xfff1d8, 3.2); sol.position.set(-1.5, 3, 2.4); cena.add(pivo, sol, new T.HemisphereLight(0xdfeeff, 0x8a7a55, 1.9)); pivo.add(g.scene);
  const EL = 22 * Math.PI / 180, W = w / PXM, H = h / PXM, base = PAD / PXM, cam = new T.OrthographicCamera(-W / 2, W / 2, H - base, -base, -10, 10); cam.position.set(0, Math.sin(EL), Math.cos(EL)); cam.lookAt(0, 0, 0); r.setSize(w * S, h * S);
  const mix = new T.AnimationMixer(g.scene), mao = [g.scene.getObjectByName('DE_pe'), g.scene.getObjectByName('DD_pe')], peca = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshStandardMaterial({ roughness: .6 })); cena.add(peca);
  const c = document.createElement('canvas'); c.width = w * COLS; c.height = h * linhas.length; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const a = new T.Vector3(), b = new T.Vector3();
  linhas.forEach(([, clipe, vista, n, tem], j) => {
    pivo.rotation.set(vista === 'sobe' ? -Math.PI / 2 : vista === 'desce' ? Math.PI / 2 : 0, vista === 'side' ? Math.PI / 2 : vista === 'up' || vista === 'sobe' ? Math.PI : 0, 0); pivo.position.y = vista === 'sobe' || vista === 'desce' ? H * .42 : 0; const cl = T.AnimationClip.findByName(g.animations, clipe), t0 = Math.min(...cl.tracks.map(k => k.times[0])), dur = cl.duration - t0;
    for (let i = 0; i < n; i++) {
      mix.stopAllAction(); const ac = mix.clipAction(cl); ac.play(); ac.time = t0 + dur * i / n; mix.update(0); cena.updateMatrixWorld(true); peca.visible = !!tem;
      if (tem) { mao[0].getWorldPosition(a); mao[1].getWorldPosition(b); peca.position.copy(a).add(b).multiplyScalar(.5); const e = linhas.length && w > 100 ? 1 : .55; if (tem === 'pedra') { peca.scale.set(.05, .035, .045); peca.material.color.set(0x8d8b86); } else { peca.scale.setScalar(.026 * e); peca.material.color.set(0xe58a1e); } }
      r.render(cena, cam); x.drawImage(r.domElement, i * w, j * h, w, h);
    }
  }); return c.toDataURL('image/png');
}; window.pronto = 1;</script>`;
const TIPO = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(pagina); } const f = u.startsWith('/glb/') ? path.join(GLB, u.slice(5)) : path.join(RAIZ, u); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', TIPO[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(s); }).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const b = await puppeteer.launch({ executablePath: lib.findChrome(), headless: true, args: ['--enable-unsafe-swiftshader', '--no-first-run'] }), g = await b.newPage(); g.on('pageerror', e => console.error('erro na página:', e.message));
await g.goto(`http://127.0.0.1:${srv.address().port}/`); await g.waitForFunction('window.pronto', { timeout: 20000 });
for (const [nome, F] of Object.entries(FOLHAS)) {
  const png = Buffer.from((await g.evaluate((...a) => foto(...a), `/glb/bichos/${F.modelo}.glb`, F.cell, F.linhas, PXM, PAD, COLS)).split(',')[1], 'base64'), d = path.join(SAI, nome); fs.mkdirSync(d, { recursive: true });
  await sharp(png).png({ palette: true, colours: 256, quality: 92, effort: 9 }).toFile(d + '/sheet.png');
  fs.writeFileSync(d + '/sheet.json', JSON.stringify({ cell: F.cell, cols: COLS, pxm: PXM, padBottom: PAD, rows: F.linhas.map(l => l[0]), frames: Object.fromEntries(F.linhas.map(l => [l[0], l[3]])) }, null, 1) + '\n'); console.log(nome, F.linhas.length + ' linhas', Math.round(fs.statSync(d + '/sheet.png').size / 1024) + ' KB');
}
await b.close(); srv.close(); process.exit(0);
