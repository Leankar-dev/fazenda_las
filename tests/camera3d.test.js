'use strict';
/* Testes UNITÁRIOS da câmera do 3D (r3d/camera.js), em Node puro, sem navegador:   node tests/camera3d.test.js
   O que se cobra é a mira: o tile que aparece num ponto da tela é o tile que o clique acerta, em qualquer ângulo. É a conta de que todo o jogo em 3D depende. */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), { pathToFileURL } = require('url');
const F = require('../floresta.js');
const TS = 64, L = 1280, A = 720, carrega = () => import(pathToFileURL(path.join(__dirname, '..', 'r3d', 'camera.js')).href);
const rng = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const nova = (C, x, y, giro = 0) => { const c = C.criaCamera(); c.tamanho(L, A); c.gira(giro, 0); c.atualiza({ x, y }, 1); return c; };

test('200 tiles, do mapa inteiro, em 5 ângulos: projetar o centro e converter de volta devolve o mesmo tile', async () => {
  const C = await carrega(), r = rng(11);
  for (const giro of [0, .9, 2.4, Math.PI, -1.3]) for (let i = 0; i < 200; i++) {
    const tx = Math.floor(r() * F.MW), ty = F.MINY + Math.floor(r() * (F.MAXY - F.MINY + 1)), c = nova(C, (tx + (r() - .5) * 8) * TS, (ty + (r() - .5) * 6) * TS, giro);
    const q = c.projeta((tx + .5) * TS, (ty + .5) * TS), v = q && c.tileEm(q.x, q.y); assert.ok(v, 'sem volta: ' + [tx, ty, giro]);
    assert.deepStrictEqual([Math.floor(v.x / TS), Math.floor(v.y / TS)], [tx, ty], 'giro ' + giro); assert.ok(Math.hypot(v.x - (tx + .5) * TS, v.y - (ty + .5) * TS) < .01);
  }
});
test('a mira vale até perto das bordas do tile, com a câmera perto, longe, deitada e em pé', async () => {
  const C = await carrega();
  for (const zoom of [.1, 10]) for (const inc of [-9, 9]) { const c = C.criaCamera(); c.tamanho(390, 844); c.gira(.7, inc); c.aproxima(zoom); for (let i = 0; i < 200; i++) c.atualiza({ x: 640, y: -320 }, .05);
    for (const [dx, dy] of [[1, 1], [63, 1], [1, 63], [63, 63]]) { const q = c.projeta(640 + dx, -320 + dy), v = c.tileEm(q.x, q.y); assert.deepStrictEqual([Math.floor(v.x / TS), Math.floor(v.y / TS)], [10, -5], [zoom, inc, dx, dy].join()); } }
});
test('sem giro, o norte do mapa fica para cima e o leste para a direita; girando 90° o "para cima" muda, como diz giro()', async () => {
  const C = await carrega();
  for (const giro of [0, Math.PI / 2, 2]) {
    const c = nova(C, 2000, 1000, giro), g = c.giro(), o = c.projeta(2000, 1000), para = (ax, ay) => c.projeta(2000 + ax * Math.cos(g) * 64 + ay * Math.sin(g) * 64, 1000 + ay * Math.cos(g) * 64 - ax * Math.sin(g) * 64);
    const cima = para(0, -1), dir = para(1, 0); assert.ok(cima.y < o.y - 10 && Math.abs(cima.x - o.x) < 1e-6, 'para cima, giro ' + giro); assert.ok(dir.x > o.x + 10 && Math.abs(dir.y - o.y) < 1e-6, 'para a direita, giro ' + giro);
  }
});
test('no céu não há tile; atrás da câmera não há projeção nem está à vista', async () => {
  const C = await carrega(), c = nova(C, 2000, 1000); c.gira(0, -9); c.atualiza({ x: 2000, y: 1000 }, 1);
  const c2 = C.criaCamera(); c2.tamanho(L, 6000); c2.gira(0, -9); c2.aproxima(1); c2.atualiza({ x: 2000, y: 1000 }, 1); c2.cam.rotateX(1); c2.cam.updateMatrixWorld(); assert.strictEqual(c2.tileEm(L / 2, 0), null);
  assert.strictEqual(c.projeta(2000, 1000 + 64 * 60), null); assert.strictEqual(c.naTela(2000, 1000 + 64 * 60), false); assert.strictEqual(c.naTela(2000, 1000), true); assert.strictEqual(c.naTela(2000 + 64 * 50, 1000), false);
});
test('a câmera segue com suavidade, igual a 30 e a 120 quadros por segundo, e pula quando o jogador muda de lugar de repente', async () => {
  const C = await carrega(), anda = fps => { const c = nova(C, 0, 0); for (let i = 0; i < fps / 2; i++) c.atualiza({ x: 200, y: 0 }, 1 / fps); return c.alvo().x; };
  assert.ok(Math.abs(anda(30) - anda(120)) < 1e-6); const c = nova(C, 0, 0); c.atualiza({ x: 200, y: 0 }, 1 / 60); const x = c.alvo().x / C.M; assert.ok(x > 1 && x < 60, 'um quadro não chega lá: ' + x);
  c.atualiza({ x: 3000, y: 2000 }, 1 / 60); assert.ok(Math.abs(c.alvo().x / C.M - 3000) < 1e-6);
});
test('a imagem não estica: com a tela larga ou em pé, 1 m no centro tem o mesmo tamanho para o lado, e segue a altura da tela', async () => {
  const C = await carrega();
  for (const [w, h] of [[1280, 720], [390, 720], [1280, 1440]]) { const c = C.criaCamera(); c.tamanho(w, h); c.atualiza({ x: 2000, y: 1000 }, 1);
    const m = 1 / C.M, lado = c.projeta(2000 + m / 2, 1000, 1).x - c.projeta(2000 - m / 2, 1000, 1).x, certo = h / 2 / Math.tan(21 * Math.PI / 180) / 13; assert.ok(Math.abs(lado - certo) < .01, [w, h, lado, certo].join()); }
});
