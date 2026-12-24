'use strict';
/* Testes UNITÁRIOS da lavoura do 3D (r3d/lavoura.js), em Node puro, com os GLB de verdade:   node tests/lavoura3d.test.js
   Cobra que o que se vê bate com o estado do jogo: o texel de cada tile, a planta e o estágio certos, a sede, a colheita, e que nada se refaz sem motivo. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..'), abre = f => import(pathToFileURL(path.join(R, 'r3d', f)).href), LISTA = JSON.parse(fs.readFileSync(path.join(R, 'assets3d/manifesto.json'), 'utf8')).modelos, cache = {};
const px = t => (t + .5) * 64, M = 1.1 / 64;
const ficha = (tx, ty, o = {}) => ({ id: 'c' + tx + ',' + ty, especie: 'cenoura', tx, ty, x: px(tx), y: px(ty), estagio: 0, molhado: true, pulso: 1, novo: false, ...o });

// o GLB sem texturas: o Node não tem imagem, mas o material `folhas` precisa de um mapa qualquer
async function malhas(nome) {
  if (cache[nome]) return cache[nome];
  const { GLTFLoader } = await abre('vendor/GLTFLoader.js'), { MeshoptDecoder } = await abre('vendor/meshopt_decoder.module.js'), { malhasDe } = await abre('modelos.js'), T = await abre('vendor/three.module.js');
  const b = fs.readFileSync(path.join(R, 'assets3d', LISTA[nome].arquivo)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(20 + n);
  delete j.textures; delete j.images; delete j.samplers; j.materials = j.materials.map(({ name, doubleSided, pbrMetallicRoughness: { baseColorFactor, roughnessFactor } = {} }) => ({ name, doubleSided, pbrMetallicRoughness: { baseColorFactor, roughnessFactor } })); j.extensionsUsed = j.extensionsUsed.filter(e => !/texture|materials/.test(e)); j.extensionsRequired = (j.extensionsRequired || []).filter(e => !/texture|materials/.test(e));
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]);
  const cab = Buffer.alloc(20); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + t.length + bin.length, 8); cab.writeUInt32LE(t.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
  const g = new GLTFLoader(); g.setMeshoptDecoder(MeshoptDecoder); const tudo = Buffer.concat([cab, t, bin]);
  const l = malhasDe((await g.parseAsync(tudo.buffer.slice(tudo.byteOffset, tudo.byteOffset + tudo.length), '')).scene); for (const p of l) if (p.mat.name === 'folhas') p.mat.map = new T.Texture(); return cache[nome] = l;
}
async function cena() {
  const L = await abre('lavoura.js'), T = await abre('vendor/three.module.js'), uT = { value: 0 }, lav = await L.criaLavoura({ carrega: async n => ({ malhas: await malhas(n) }) }, uT);
  const cam = new T.PerspectiveCamera(45, 16 / 9, .1, 300); cam.position.set(px(0) * M, 8, px(0) * M + 7); cam.lookAt(px(0) * M, 0, px(0) * M); cam.updateMatrixWorld();
  const q = { tempo: 10, cultivos: [], jogador: { x: px(0), y: px(0) } }, passa = (dt = .02) => { q.tempo += dt; lav.atualiza(q, dt, cam); };
  const vistos = () => Object.fromEntries([...lav.lotes].filter(([, l]) => l.n).map(([k, l]) => [k, l.n])), refez = () => [...lav.lotes.values()].reduce((s, l) => s + l.refez, 0), est = (k, i = 0) => [...lav.lotes.get(k).geo.attributes.aEst.array.slice(i * 4, i * 4 + 4)], pul = (k, i = 0) => [...lav.lotes.get(k).geo.attributes.aPul.array.slice(i * 3, i * 3 + 3)];
  return { L, T, lav, q, cam, passa, vistos, refez, est, pul };
}

test('solo: ao abrir, cada texel já é o estado do tile; depois só sobe o que mudou, com transição', async () => {
  const { criaSolo } = await abre('lavoura.js'), s = criaSolo(4, 3), solo = [0, 1, 2, 0, 0, 0, 0, 0, 2, 0, 0, 1], le = i => [...s.dados.slice(i * 4, i * 4 + 2)];
  s.atualiza(solo, 5); assert.deepStrictEqual([le(0), le(1), le(2), le(8), le(11)], [[0, 0], [255, 0], [255, 255], [255, 255], [255, 0]]); assert.strictEqual(s.textura.updateRanges.length, 0, 'a primeira subida é inteira');
  let v = s.textura.version; s.atualiza(solo, 5.05); assert.strictEqual(s.textura.version, v, 'nada mudou, nada sobe');
  solo[1] = 2; solo[5] = 1; s.atualiza(solo, 5.1); assert.ok(le(1)[1] > 0 && le(1)[1] < 255, 'molhar é gradual'); assert.deepStrictEqual([...new Set(s.textura.updateRanges.map(r => r.start / 4))].sort(), [1, 5]); assert.ok(s.textura.updateRanges.every(r => r.count === 4));
  for (let i = 1; i <= 12; i++) s.atualiza(solo, 5.1 + i * .05); assert.deepStrictEqual([le(1), le(5), le(2)], [[255, 255], [255, 0], [255, 255]]); v = s.textura.version; s.atualiza(solo, 6); assert.strictEqual(s.textura.version, v);
  solo[1] = 0; solo[2] = 1; for (let i = 1; i <= 12; i++) s.atualiza(solo, 6 + i * .05); assert.deepStrictEqual([le(1), le(2)], [[0, 0], [255, 0]]);
});

test('cada cultura e estágio mostra o seu modelo, uma malha só, no centro do tile', async () => {
  const c = await cena(); let i = 0; for (const especie of c.L.CULTURAS) for (let e = 0; e < 5; e++, i++) c.q.cultivos.push(ficha(i % 5 - 2, Math.floor(i / 5) - 2, { especie, estagio: e }));
  c.passa(); const v = c.vistos(); for (const n of c.L.CULTURAS) for (let e = 0; e < 5; e++) assert.strictEqual(v[n + e], 1, n + e); assert.strictEqual(v.faisca, 4, 'uma faísca por planta madura');
  const m = new c.T.Matrix4(), f = c.q.cultivos.find(f => f.especie === 'milho' && f.estagio === 3); c.lav.lotes.get('milho3').im.getMatrixAt(0, m); assert.ok(Math.abs(m.elements[12] - f.x * M) < 1e-4 && Math.abs(m.elements[14] - f.y * M) < 1e-4);
  for (const n of c.L.CULTURAS) { const a = [0, 1, 2, 3, 4].map(e => c.lav.lotes.get(n + e).geo.userData.altura); assert.ok(a[0] < a[1] && a[1] < a[2] && a[2] <= a[3], n + ' cresce: ' + a); }
  // a raiz da cenoura madura sai da terra no pé dela, e não ao lado
  const g = c.lav.lotes.get('cenoura4').geo, P = g.attributes.position, U = g.attributes.aUso, C = g.attributes.aCor; let n = 0, topo = 0; const terra = []; for (let i = 0; i < P.count; i++) if (U.getX(i) === 2) terra.push([P.getX(i), P.getZ(i)]);
  for (let i = 0; i < P.count; i++) if (U.getX(i) === 0 && C.getX(i) > 2 * C.getY(i)) { n++; topo = Math.max(topo, P.getY(i)); assert.ok(terra.some(t => Math.hypot(t[0] - P.getX(i), t[1] - P.getZ(i)) < .13), 'raiz longe do montinho'); } assert.ok(n > 50 && topo > .15, 'raiz visível: ' + topo);
  for (const [k, l] of c.lav.lotes) if (l.sombra) assert.ok(l.geo.userData.sombra > 0 && l.geo.userData.sombra < l.geo.index.count, k + ': sombra sem as bolinhas');
});

test('sede: planta seca fica marcada, regar desmarca com transição; madura nunca pede água', async () => {
  const c = await cena(), f = ficha(0, 0, { especie: 'tomate', estagio: 2, molhado: false }); c.q.cultivos = [f, ficha(1, 0, { especie: 'tomate', estagio: 4, molhado: false })]; c.passa();
  assert.deepStrictEqual(c.est('tomate2').slice(0, 2), [1, 1], 'ao abrir já está murcha, sem animação'); assert.strictEqual(c.est('tomate4')[0], 0);
  f.molhado = true; c.passa(); const [sede, antes, quando] = c.est('tomate2'); assert.deepStrictEqual([sede, antes], [0, 1]); assert.ok(Math.abs(quando - c.q.tempo) < .01);
  f.molhado = false; c.passa(); assert.deepStrictEqual(c.est('tomate2').slice(0, 2), [1, 0], 'secou no dia seguinte: murcha a partir de em pé');
});

test('nada se refaz à toa: só quando um cultivo muda, e só o lote dele', async () => {
  const c = await cena(), f = ficha(0, 0, { especie: 'milho', estagio: 1 }), g = ficha(1, 0, { especie: 'abobora', estagio: 1 }); c.q.cultivos = [f, g]; c.passa(); const n = c.refez(), ab = c.lav.lotes.get('abobora1').refez;
  for (let i = 0; i < 100; i++) c.passa(); assert.strictEqual(c.refez(), n); f.estagio = 2; c.passa(); assert.strictEqual(c.lav.lotes.get('abobora1').refez, ab); assert.deepStrictEqual(c.vistos(), { milho2: 1, abobora1: 1 });
});

test('plantar e crescer animam; colher sobe, some e libera o tile; arrancada antes da hora some na hora', async () => {
  const c = await cena(), f = ficha(0, 0, { pulso: .1, novo: true }); c.q.cultivos = [f]; c.passa(); assert.strictEqual(c.pul('cenoura0')[1], 1); assert.ok(Math.abs(c.pul('cenoura0')[0] - (c.q.tempo - .055)) < .01);
  f.pulso = 1; f.novo = false; c.passa(); f.estagio = 4; f.pulso = .05; c.passa(); assert.deepStrictEqual(c.pul('cenoura4').slice(1), [0, 1]); f.pulso = 1; c.passa();
  c.q.cultivos = []; c.passa(); assert.deepStrictEqual(c.vistos(), { cenoura4: 1 }, 'a faísca apaga e a planta sobe'); assert.strictEqual(c.pul('cenoura4')[1], 2); for (let i = 0; i < 25; i++) c.passa(); assert.deepStrictEqual(c.vistos(), {}); assert.strictEqual(c.lav.itens.size, 0);
  c.q.cultivos = [ficha(0, 0, { estagio: 2 })]; c.passa(); c.q.cultivos = []; c.passa(); c.passa(); assert.deepStrictEqual(c.vistos(), {});
});

test('replantar no mesmo tile, ou carregar outro jogo, troca a planta na hora', async () => {
  const c = await cena(); c.q.cultivos = [ficha(0, 0, { especie: 'milho', estagio: 3 })]; c.passa(); c.q.cultivos = [ficha(0, 0, { especie: 'cenoura', estagio: 0 })]; c.passa(); assert.deepStrictEqual(c.vistos(), { cenoura0: 1 });
});

test('fora da tela não custa nada, e volta quando a câmera volta', async () => {
  const c = await cena(); c.q.cultivos = [ficha(0, 0), ficha(0, 40)]; c.passa(); c.passa(.2); assert.deepStrictEqual(c.vistos(), { cenoura0: 1 });
  c.cam.position.z += 40 * 1.1; c.cam.updateMatrixWorld(); c.passa(.2); assert.deepStrictEqual(c.vistos(), { cenoura0: 1 }); const m = new c.T.Matrix4(); c.lav.lotes.get('cenoura0').im.getMatrixAt(0, m); assert.ok(m.elements[14] > 40);
});

test('clique: o alto do milho vale o tile do milho; a cenoura baixa deixa o chão responder', async () => {
  const c = await cena(); c.q.cultivos = [ficha(1, -1, { especie: 'milho', estagio: 4 }), ficha(-1, 0, { estagio: 4 })]; c.passa(); const raio = (x, y, z) => new c.T.Ray(c.cam.position.clone(), new c.T.Vector3(x, y, z).sub(c.cam.position).normalize());
  const a = c.lav.acerta(raio(px(1) * M, 1.3, px(-1) * M), c.q.jogador); assert.deepStrictEqual([a.x, a.y], [px(1), px(-1)]); assert.strictEqual(c.lav.acerta(raio(px(-1) * M, .2, px(0) * M), c.q.jogador), null);
});

test('shader: cada encaixe existe nesta versão do three', async () => {
  const c = await cena(), T = c.T, l = c.lav.lotes.get('milho4');
  for (const [m, lib] of [[l.mat, 'standard'], [l.sombra, 'depth']]) { const s = { uniforms: {}, vertexShader: T.ShaderLib[lib].vertexShader, fragmentShader: T.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(s); assert.match(s.vertexShader, /attribute vec4 aCor/); assert.match(s.vertexShader, /float xSede = mix/); assert.match(s.fragmentShader, /varying vec4 vCor/); assert.match(s.fragmentShader, /bool folha/); if (lib === 'standard') { assert.match(s.fragmentShader, /roughnessFactor = vCor\.a/); assert.match(s.fragmentShader, /totalEmissiveRadiance \+=/); } }
  const t = fs.readFileSync(path.join(R, 'r3d/terreno.js'), 'utf8'); for (const k of t.match(/replace\('#include <\w+>'/g).map(s => s.slice(9, -1))) assert.ok(T.ShaderLib.standard.fragmentShader.includes(k) || T.ShaderLib.standard.vertexShader.includes(k), k);
});
