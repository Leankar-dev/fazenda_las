'use strict';
/* Testes UNITÁRIOS da qualidade do 3D (níveis, modo Auto, malhas juntadas, discos de sombra), em Node puro, sem navegador:   node tests/qualidade3d.test.js */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), { pathToFileURL } = require('url');
const abre = n => import(pathToFileURL(path.join(__dirname, '..', 'r3d', n)).href);
// `s` segundos de quadros de `ms` (um em cada 10 leva `pico`); devolve [segundo, nível] a cada troca
const joga = (a, s, ms, { pico = ms, trabalho = null } = {}) => { const r = []; let t = 0; for (let i = 0; t < s * 1000; i++) { const d = i % 10 ? ms : pico; t += d; const n = a.quadro(d, trabalho); if (n) r.push([Math.round(t / 1000), n]); } return r; };

test('níveis: cada um pede mais que o anterior, e a Baixa não tem sombra nem capim', async () => {
  const { NIVEIS: N, ORDEM } = await abre('qualidade.js'); assert.deepStrictEqual(ORDEM, ['baixa', 'media', 'alta']); assert.deepStrictEqual(Object.keys(N), ORDEM);
  for (const k of ['dpr', 'sombra', 'corte', 'capim', 'alcance']) for (let i = 1; i < 3; i++) assert.ok(N[ORDEM[i]][k] > N[ORDEM[i - 1]][k], k);
  assert.strictEqual(N.baixa.sombra + N.baixa.capim, 0); assert.strictEqual(N.baixa.dpr, 1);
});
test('percentil: o quadro que 1 em cada 20 passa', async () => {
  const { percentil } = await abre('qualidade.js'), l = Array.from({ length: 100 }, (_, i) => 100 - i); assert.strictEqual(percentil(l, .95), 96); assert.strictEqual(percentil(l, .5), 51); assert.strictEqual(l[0], 100, 'não mexe na lista'); assert.strictEqual(percentil([], .95), 0);
});
test('Auto: liso a 60 por segundo, não desce; 10% de quadros lentos em duas janelas seguidas fazem descer, um nível por vez; muito lento, basta uma', async () => {
  const { criaAuto } = await abre('qualidade.js'); assert.deepStrictEqual(joga(criaAuto('media'), 50, 16.7), []);
  const r = joga(criaAuto('alta'), 30, 16.7, { pico: 40 }); assert.deepStrictEqual(r.map(x => x[1]), ['media', 'baixa']); assert.ok(r[0][0] >= 11 && r[0][0] <= 14 && r[1][0] - r[0][0] >= 11, r.join(' ')); assert.ok(joga(criaAuto('alta'), 10, 16.7, { pico: 60 })[0][0] <= 8);
  const a = criaAuto('media'), janela = ms => { for (let t = 0; t < 5000; t += ms) if (a.quadro(ms)) return true; return false; }; for (let t = 0; t < 2000; t += 16) a.quadro(16);
  for (let k = 0; k < 6; k++) assert.deepStrictEqual([janela(33), janela(16.7)], [false, false], 'tropeços soltos não somam'); assert.deepStrictEqual([janela(33), janela(33)], [false, true]);
  assert.strictEqual(criaAuto('xx').nivel(), 'baixa');
});
test('Auto: o veredito para quem não escolheu o 3D', async () => {
  const { criaAuto } = await abre('qualidade.js'), v = (inicio, s, ms, o) => { const a = criaAuto(inicio); joga(a, s, ms, o); return a.veredito(); };
  assert.strictEqual(v('media', 55, 16.7), null, 'cedo demais'); assert.strictEqual(v('media', 70, 16.7), 'sim'); assert.strictEqual(v('baixa', 14, 40), null, 'duas janelas ruins ainda não'); assert.strictEqual(v('baixa', 19, 40), 'nao');
  assert.strictEqual(v('alta', 26, 40), null, 'lento acima da Baixa: primeiro desce'); assert.strictEqual(v('alta', 60, 40), 'nao'); assert.strictEqual(v('baixa', 70, 40, { trabalho: 4 }), 'sim', 'o navegador é que segura os quadros: não é culpa do 3D');
  const a = criaAuto('baixa'); joga(a, 70, 16.7); assert.strictEqual(a.veredito(), 'sim'); joga(a, 200, 50); assert.strictEqual(a.veredito(), 'sim', 'vale o primeiro');
});
test('Auto: só sobe depois de 60 s SEGUIDOS de folga', async () => {
  const { criaAuto } = await abre('qualidade.js'); let a = criaAuto('baixa'), r = joga(a, 70, 16.7); assert.strictEqual(r.length, 1); assert.ok(r[0][0] >= 60 && r[0][0] <= 68, r.join()); assert.strictEqual(a.nivel(), 'media');
  a = criaAuto('baixa'); assert.deepStrictEqual([...joga(a, 50, 16.7), ...joga(a, 6, 20.5), ...joga(a, 50, 16.7)], [], 'um trecho menos liso recomeça a conta');
  a = criaAuto('alta'); assert.deepStrictEqual(joga(a, 200, 16.7), [], 'não há acima da alta'); assert.strictEqual(a.nivel(), 'alta');
});
test('Auto: subiu e não aguentou, espera o dobro antes de tentar de novo, com teto', async () => {
  const { criaAuto, FOLGA_MAX } = await abre('qualidade.js'), a = criaAuto('media'), esperas = [];
  const troca = ms => { let t = 0; for (;;) { t += ms; const n = a.quadro(ms); if (n) return [t / 1000, n]; assert.ok(t < 2e6, 'nunca trocou'); } };
  for (let k = 0; k < 6; k++) { const [t, n] = troca(16.7); assert.strictEqual(n, 'alta', 'volta ' + k); esperas.push(t); assert.strictEqual(troca(33)[1], 'media'); }
  assert.ok(esperas[1] > esperas[0] * 1.8 && esperas[2] > esperas[1] * 1.8, esperas.join()); assert.strictEqual(a.espera(), FOLGA_MAX);
});
test('Auto: com o trabalho cronometrado, não desce quando a culpa não é do 3D, nem sobe sem sobra', async () => {
  const { criaAuto } = await abre('qualidade.js'); assert.deepStrictEqual(joga(criaAuto('media'), 30, 33, { trabalho: 5 }), [], 'economia de bateria a 30 por segundo');
  assert.strictEqual(joga(criaAuto('media'), 13, 33, { trabalho: 25 }).length, 1); assert.deepStrictEqual(joga(criaAuto('media'), 200, 16.7, { trabalho: 9.5 }), []); assert.strictEqual(joga(criaAuto('media'), 70, 16.7, { trabalho: 5 }).length, 1); assert.strictEqual(joga(criaAuto('baixa'), 70, 16.7, { trabalho: 9.5 })[0][1], 'media');
});
test('Auto: a aba escondida não conta como quadro lento, e recomeça a janela', async () => {
  const { criaAuto } = await abre('qualidade.js'), a = criaAuto('media'); for (let k = 0; k < 40; k++) { assert.strictEqual(a.quadro(60000), null); assert.deepStrictEqual(joga(a, 3, 60), []); }
});
test('cronômetro: sem a extensão responde null; com ela, a mediana, sem perguntar todo quadro', async () => {
  const { criaCronometro } = await abre('qualidade.js'), s = criaCronometro({ getExtension: () => null }); s.comeca(); s.termina(); assert.strictEqual(s.ms(), null);
  let abertas = 0, feitas = 0, soltas = 0; const c = criaCronometro({ QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, getExtension: () => ({ TIME_ELAPSED_EXT: 9 }), createQuery: () => ({ n: ++feitas }), beginQuery() { assert.strictEqual(abertas++, 0); }, endQuery() { abertas--; }, getQueryParameter: (q, p) => p === 2 ? true : 8e6, deleteQuery() { soltas++; } });
  for (let i = 0; i < 120; i++) { c.comeca(); c.termina(); } assert.ok(Math.abs(c.ms() - 8) < 1e-9); assert.ok(feitas === 20, feitas); for (let i = 0; i < 1; i++) { c.comeca(); c.termina(); } assert.strictEqual(feitas, soltas + 1, 'uma ainda sem resposta'); c.descarta(); assert.strictEqual(soltas, feitas); assert.strictEqual(abertas, 0);
});

test('junta(): os vértices vão para o lugar de cada peça, os índices apontam para os seus, e a normal gira junto', async () => {
  const { junta, juntaPorMaterial } = await abre('junta.js'), T = await abre('vendor/three.module.js'), cx = new T.BoxGeometry(1, 1, 1), pl = new T.PlaneGeometry(1, 1), m = (x, g) => new T.Matrix4().makeRotationY(g).setPosition(x, 0, 0);
  const g = junta([{ geo: cx, m4: m(5, 0) }, { geo: pl, m4: m(-5, Math.PI / 2) }]); assert.strictEqual(g.index.count, cx.index.count + pl.index.count); assert.strictEqual(g.attributes.position.count, 28); g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.max.x - 5.5) < 1e-6 && Math.abs(g.boundingBox.min.x + 5) < 1e-6);
  for (let i = cx.index.count; i < g.index.count; i++) { const v = g.index.getX(i); assert.ok(v >= 24 && Math.abs(g.attributes.position.getX(v) + 5) < 1e-6 && Math.abs(g.attributes.normal.getX(v) - 1) < 1e-6); }
  assert.deepStrictEqual(Object.keys(junta([{ geo: cx, m4: m(0, 0) }], ['position']).attributes), ['position']); const sem = pl.clone(); sem.deleteAttribute('uv'); assert.ok(!junta([{ geo: cx, m4: m(0, 0) }, { geo: sem, m4: m(0, 0) }]).attributes.uv);
  const a = {}, b = {}, l = juntaPorMaterial([{ geo: cx, mat: a, m4: m(0, 0) }, { geo: cx, mat: b, m4: m(1, 0) }, { geo: pl, mat: a, m4: m(2, 0) }]); assert.deepStrictEqual(l.map(p => [p.mat === a, p.geo.index.count]), [[true, 42], [false, 36]]);
});
test('discos: um sob o jogador, cada bicho no chão, cada construção e cada árvore perto; nada sob quem voa ou está longe', async () => {
  const { criaDiscos } = await abre('discos.js'), T = await abre('vendor/three.module.js'), d = criaDiscos(), bicho = (y, visible = true) => ({ x: 1, z: 2, escala: 1, corpo: { raiz: { visible, position: { y } }, tipo: { ficha: { altura_m: 1.5 } } } });
  const q = { jogador: { x: 640, y: 640, montado: false }, estruturas: [{ tipo: 'casa', solido: true, x: 300, y: 300, w: 7, h: 5 }, { tipo: 'doca', solido: true, x: 0, y: 0, w: 1, h: 1 }, { tipo: 'cerca_madeira', solido: true, liga: 1, x: 0, y: 0, w: 1, h: 1 }] }, planta = x => ({ arvore: true, partes: [{ e: { lotes: [], altura: 5 }, escala: 1, x, z: 11 }] });
  d.atualiza(q, .1, { forca: 3 }, null, null); assert.deepStrictEqual(d.quantos(), [1, 1], 'a mata e os bichos podem não ter chegado');
  d.atualiza(q, 1, { forca: 3 }, { vivos: new Map([[1, bicho(0)], [2, bicho(4)], [3, bicho(0, false)]]) }, { itens: new Map([[1, planta(12)], [2, planta(90)]]) }); assert.deepStrictEqual(d.quantos(), [2, 2]);
  const m = new T.Matrix4(), p = new T.Vector3(); d.grupo.children[1].getMatrixAt(0, m); p.setFromMatrixPosition(m); assert.ok(Math.abs(p.x - 11) < 1e-5 && Math.abs(p.z - 11) < 1e-5 && p.y > 0 && p.y < .05);
  q.jogador.montado = true; d.atualiza(q, .01, { forca: 0 }, null, null); assert.deepStrictEqual(d.quantos(), [2, 0], 'montado: o disco é o do cavalo'); d.descarta();
});
test('buffers regravados com o jogo andando são marcados como dinâmicos (sem isso a placa para a cada lista)', async () => {
  const { Lote, folhagem, criaUniformes } = await abre('vegetacao.js'), { criaDiscos } = await abre('discos.js'), T = await abre('vendor/three.module.js'), g = new T.Group(), mat = new T.MeshStandardMaterial(), geo = new T.BoxGeometry(), l = new Lote([{ geo, mat, m4: new T.Matrix4() }], [folhagem(mat, criaUniformes())], g); l.garante(10);
  assert.ok([l.pe, l.ims[0].instanceMatrix, ...criaDiscos().grupo.children.map(o => o.instanceMatrix)].every(a => a.usage === T.DynamicDrawUsage)); l.solta();
});
test('osso não é percorrido no desenho, a não ser que carregue uma malha', async () => {
  const { semOssos } = await abre('bichos.js'), T = await abre('vendor/three.module.js'), r = new T.Group(), a = new T.Bone(), b = new T.Bone(), c = new T.Bone(), olho = new T.Mesh(); r.add(a, c); a.add(b); b.add(olho); semOssos(r); assert.deepStrictEqual([r, a, b, c, olho].map(o => o.visible), [true, true, true, false, true]);
});
