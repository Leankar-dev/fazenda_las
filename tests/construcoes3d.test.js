'use strict';
/* Testes UNITÁRIOS das construções do 3D (r3d/construcoes.js, modelos.js), em Node puro, com os GLB de verdade:   node tests/construcoes3d.test.js
   O que se cobra é o contato: a colisão do jogo é por tiles, e o jogador que encosta num lado de cada peça tem de estar encostado no que se VÊ (tolerância de 15 cm). */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..'), abre = f => import(pathToFileURL(path.join(R, 'r3d', f)).href);
const Animals = require('../animais.js'), Rebanho = require('../rebanho.js'), LISTA = JSON.parse(fs.readFileSync(path.join(R, 'assets3d/manifesto.json'), 'utf8')).modelos;
const T = 1.1, M = T / 64, CORPO = .24, TOL = .15, cache = {};

// o GLB sem texturas (o Node não tem imagem): só a geometria interessa
async function malhas(nome) {
  if (cache[nome]) return cache[nome];
  const { GLTFLoader } = await abre('vendor/GLTFLoader.js'), { MeshoptDecoder } = await abre('vendor/meshopt_decoder.module.js'), { malhasDe } = await abre('modelos.js');
  const b = fs.readFileSync(path.join(R, 'assets3d', LISTA[nome].arquivo)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n);
  delete j.textures; delete j.images; delete j.samplers; j.materials = (j.materials || []).map(m => ({ name: m.name })); j.extensionsUsed = (j.extensionsUsed || []).filter(e => !/texture|materials/.test(e)); j.extensionsRequired = (j.extensionsRequired || []).filter(e => !/texture|materials/.test(e));
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]);
  const cab = Buffer.alloc(20); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + t.length + bin.length, 8); cab.writeUInt32LE(t.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
  const g = new GLTFLoader(); g.setMeshoptDecoder(MeshoptDecoder); const tudo = Buffer.concat([cab, t, bin]);
  return cache[nome] = malhasDe((await g.parseAsync(tudo.buffer.slice(tudo.byteOffset, tudo.byteOffset + tudo.length), '')).scene);
}
// pontos da superfície da peça montada, em m, a partir do centro dos tiles
async function pontos(tipo, w, h) {
  const C = await abre('construcoes.js'), { corpoDe } = await abre('modelos.js'), { Vector3 } = await abre('vendor/three.module.js'), d = C.PECAS[tipo], out = [];
  const partes = d.encaixa ? [await (async () => { const q = C.encaixe(corpoDe(await malhas(d.encaixa)), w, h); return [d.encaixa, q.x, q.z, q]; })()] : d.partes;
  for (const [nome, x, z, { sx = 1, sy = 1, sz = 1 } = {}] of partes) for (const { geo, m4 } of await malhas(nome)) {
    const P = geo.attributes.position, I = geo.index, v = [0, 1, 2].map(() => new Vector3()), N = i => Math.min(40, Math.ceil(i / .07));
    for (let i = 0; i < I.count; i += 3) {
      v.forEach((q, k) => { q.fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(m4); q.set(q.x * sx + x, q.y * sy, q.z * sz + z); });
      const n = Math.max(1, N(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]))));
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const c = n - a - b, y = (v[0].y * a + v[1].y * b + v[2].y * c) / n; if (y > .05 && y < 1.5) out.push([(v[0].x * a + v[1].x * b + v[2].x * c) / n, y, (v[0].z * a + v[1].z * b + v[2].z * c) / n]); }
    }
  }
  return out;
}
/* A folga entre o corpo e a peça, andando rente a cada lado: a colisão para o CENTRO do jogador a 11 px (lados), 9 px (vindo do sul) ou 3 px (vindo do norte) da borda dos tiles (boxBlocked, game.js).
   Positiva = parou longe; negativa = entrou. Abaixo de 35 cm (degrau, rampa) o pé passa por cima: não conta como entrar. */
function folgas(pts, w, h, redonda) {
  const X = w * T / 2, Z = h * T / 2, r = [];
  for (const [lado, para, borda, eixo, sinal] of [['sul', 9 * M, Z, 2, 1], ['norte', 3 * M, Z, 2, -1], ['leste', 11 * M, X, 0, 1], ['oeste', 11 * M, X, 0, -1]]) {
    const meia = redonda ? .3 : (eixo === 2 ? X : Z) - .1;      // num poço redondo o canto do tile é vazio mesmo: vale o meio de cada lado
     let longe = -9, entra = 9;
    for (let u = -meia; u <= meia + 1e-9; u += .1) {
      let perto = -9, alto = -9; for (const p of pts) if (Math.abs(p[2 - eixo] - u) < CORPO) { const s = p[eixo] * sinal; if (s > perto) perto = s; if (p[1] > .35 && s > alto) alto = s; }
      longe = Math.max(longe, borda + para - CORPO - perto); entra = Math.min(entra, borda + para - CORPO - alto);
    }
    r.push([lado, longe, entra]);
  }
  return r;
}
const comprado = () => { const S = { min: 600, digs: [], truffleList: [], ...Rebanho.defaults() }; for (const k of ['portao', 'estacao', 'cocho', 'saco', 'oficina', 'bebedouro', 'tigela', 'alface', 'toca']) S.reb.gear[k] = 1; S.reb.coelheiras = 4; S.reb.feed.feno = 3; return S; };
const FIXAS = [['casa', 7, 5], ['emporio', 3, 2], ['placa', 3, 1], ['caixa_vendas', 2, 1], ['poco', 2, 2], ['galinheiro', 2, 2]];

test('encostar em cada peça sólida: nenhum lado deixa o jogador longe da parede nem dentro dela (15 cm)', async () => {
  const solidas = new Map(FIXAS.map(([t, w, h]) => [t, [w, h]])); for (const e of Animals.retratoCenario([], comprado())) if (e.solido && e.liga === undefined) solidas.set(e.tipo, [e.w, e.h]);
  assert.ok(solidas.size >= 17, 'todas as sólidas: ' + [...solidas.keys()]); const mal = [];
  for (const [tipo, [w, h]] of solidas) for (const [lado, longe, entra] of folgas(await pontos(tipo, w, h), w, h, ['poco', 'pig_feeder'].includes(tipo))) if (longe > TOL || entra < -TOL) mal.push(`${tipo} ${lado}: para a ${longe.toFixed(2)} m, entra ${(-entra).toFixed(2)} m`);
  assert.deepStrictEqual(mal, []);
});
test('tudo o que o jogo põe em cena e barra o jogador tem modelo, e todo modelo usado está no manifesto', async () => {
  const C = await abre('construcoes.js'), sem = ['pegadas_coelho'];
  for (const e of Animals.retratoCenario([], comprado())) if (e.liga === undefined && e.tipo !== 'portao_aprisco' && !sem.includes(e.tipo)) assert.ok(C.PECAS[e.tipo], 'sem modelo: ' + e.tipo);
  for (const t in C.PECAS) for (const n of C.modelosDe(t)) assert.ok(LISTA[n], n); for (const n of ['portao', 'cerca_madeira', 'cerca_arame', 'cerca_estacas']) assert.ok(LISTA[n], n);
});
test('cercas: um mourão no centro de CADA tile de cerca, trava só entre vizinhos, e as aberturas dos portões livres', async () => {
  const C = await abre('construcoes.js');
  for (const pen of Animals.PEN_LIST) {
    const cs = Animals.retratoCenario([], comprado()).filter(e => e.tipo === 'cerca_' + pen.fence), { modulos, postes } = C.planoCercas(cs), k = (x, z) => Math.round(x / T * 2) + ',' + Math.round(z / T * 2);
    // o módulo gira em torno do próprio centro: o mourão dele fica em -0,55 m ao longo do eixo já girado
    const mour = new Set([...postes.map(([x, z]) => k(x, z)), ...modulos.map(([x, z, a]) => k(x - Math.cos(a) * T / 2, z + Math.sin(a) * T / 2))]), pontas = modulos.map(([x, z, a]) => k(x + Math.cos(a) * T / 2, z - Math.sin(a) * T / 2)), tiles = new Set(cs.map(e => k(e.x * M, e.y * M)));
    assert.deepStrictEqual([...mour].sort(), [...tiles].sort(), pen.id); assert.ok(pontas.every(p => tiles.has(p)), pen.id + ': a trava termina no mourão seguinte');
    for (const g of pen.gates) for (let y = g.y0; y <= g.y1; y++) assert.ok(!tiles.has(k((g.x + .5) * T, (y + .5) * T)) && !modulos.some(([x, z]) => Math.abs(x - (g.x + .5) * T) < .01 && z > g.y0 * T && z < (g.y1 + 1) * T), 'abertura livre: ' + pen.id);
    assert.strictEqual(postes.filter(p => p[3] > 1).length, pen.gates.length * 2, 'dois mourões altos por portão');
  }
});
test('recorta: separa o mourão da trava e a folha do portão dos batentes, sem perder nem repetir triângulo', async () => {
  const C = await abre('construcoes.js'), { corpoDe } = await abre('modelos.js'); let total = 0, soma = 0;
  for (const { geo, m4 } of await malhas('portao')) { total += geo.index.count; const ps = [[-9, -1.021], [1.021, 9], [-1.021, 1.021]].map(([a, b]) => C.recorta(geo, m4, a, b)); soma += ps.reduce((s, g) => s + g.index.count, 0); }
  assert.strictEqual(soma, total);
  for (const n of ['cerca_madeira', 'cerca_arame', 'cerca_estacas']) { const c = corpoDe((await malhas(n)).map(({ geo, m4 }) => ({ geo: C.recorta(geo, m4, -.63, -.47), m4 })), .05, 1.3); assert.ok(c.altura > .9 && c.x1 - c.x0 > .08 && c.x1 - c.x0 < .16, n + ': só o mourão ' + JSON.stringify(c)); }
});
test('o corpo acha a parede no meio de um triângulo grande e ignora o que está acima do jogador', async () => {
  const { corpoDe } = await abre('modelos.js'), { BufferGeometry, Float32BufferAttribute, Matrix4 } = await abre('vendor/three.module.js');
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -5, 0, 1, -5, 0, 0, 5, 2, /* beiral */ -9, 3, 0, 9, 3, 0, 0, 3, 9], 3)); const c = corpoDe([{ geo: g, m4: new Matrix4() }]);
  assert.ok(Math.abs(c.x1 - .495) < 1e-3 && c.x1 === -c.x0 && Math.abs(c.z1 - 1.26) < 1e-6 && c.altura === 5, JSON.stringify(c));
});
test('piso: a doca e o degrau da casa levantam o pé; em volta é o chão', async () => {
  const C = await abre('construcoes.js'), E = [{ tipo: 'casa', x: 544, y: 160 }, { tipo: 'doca', x: 34 * 64, y: 9.5 * 64 }];
  assert.strictEqual(C.pisoEm(E, 34 * 64, 9.5 * 64), .265); assert.strictEqual(C.pisoEm(E, 32 * 64 - 5, 9.5 * 64), 0); assert.strictEqual(C.pisoEm(E, 34 * 64, 10.1 * 64), 0); assert.strictEqual(C.pisoEm(E, 560, 329), .12); assert.strictEqual(C.pisoEm(E, 400, 329), 0);
});
