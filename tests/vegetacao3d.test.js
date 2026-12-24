'use strict';
/* Testes UNITÁRIOS da vegetação do 3D (r3d/vegetacao.js, capim.js), em Node puro:   node tests/vegetacao3d.test.js
   Cobra o que não dá para ver num print: quem entra em cada lista (perto, longe, frutos, sombra), a troca de nível sem buraco nem sobra, a árvore cortada e o shader encaixado no three. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..'), abre = f => import(pathToFileURL(path.join(R, 'r3d', f)).href), LISTA = JSON.parse(fs.readFileSync(path.join(R, 'assets3d/manifesto.json'), 'utf8')).modelos;
const px = t => (t + .5) * 64, M = 1.1 / 64;
const arvore = (tx, ty, o = {}) => ({ id: o.especie + tx + ',' + ty, x: px(tx), y: px(ty), especie: 'arvore', v: 0, estagio: 2, fruto: false, treme: 0, pulso: 1, ...o });
const coisa = (tx, ty, tipo, v = 0) => ({ id: tipo + tx + ',' + ty, x: px(tx), y: px(ty), tipo, v, treme: 0, pulso: 1 });

// uma cena de mentira: caixas no lugar dos GLB, jogador no tile (0, 0), câmera 9 m ao sul e 4 m acima dele
async function cena() {
  const V = await abre('vegetacao.js'), T = await abre('vendor/three.module.js'), pedidos = [];
  const mat = new T.MeshStandardMaterial({ alphaTest: .45 }), malha = no => ({ geo: new T.BoxGeometry(1, 4, 1).translate(0, 2, 0), mat, m4: new T.Matrix4(), no });
  const modelos = { async carrega(n) { pedidos.push(n); assert.ok(LISTA[n], n + ' não existe no manifesto'); return { cena: new T.Group(), corpo: { altura: 4 }, malhas: [malha(n), ...(LISTA[n].nos.includes('frutos') ? [malha('frutos')] : [])] }; } };
  const veg = await V.criaVegetacao(modelos, V.criaUniformes()), cam = new T.PerspectiveCamera(45, 16 / 9, .1, 300), alvo = new T.Vector3(px(0) * M, 1, px(0) * M);
  cam.position.set(alvo.x, 5, alvo.z + 9); cam.lookAt(alvo); cam.updateMatrixWorld();
  const q = { arvores: [], obstaculos: [], jogador: { x: px(0), y: px(0) } }, anda = async (dt = 1) => { veg.atualiza(q, dt, cam, alvo); await new Promise(r => setImmediate(r)); veg.atualiza(q, 1, cam, alvo); };
  return { V, T, veg, cam, alvo, q, anda, pedidos, n: (e, l) => { const x = veg.especies.get(e); return x && x.lotes && x[l] ? x[l].n : 0; } };
}

test('todo desenho pedido existe no manifesto, com _lod1 para as árvores, e o tronco fica no meio do tile', async () => {
  const V = await abre('vegetacao.js'), tudo = [];
  for (let i = 0; i < 40; i++) { for (const v of [0, 1, 2]) for (const e of ['arvore', 'acuri', 'embauba', 'jeriva', 'inga']) tudo.push(arvore(i, i % 7, { especie: e, v })); for (const e of V.FRUTEIRAS) for (const estagio of [0, 1, 2]) tudo.push(arvore(i, 3, { especie: e, estagio })); for (const t of ['pedra', 'mato', 'toco']) for (const v of [0, 1, 2]) tudo.push(coisa(i, 5, t, v)); }
  for (const f of tudo) {
    const p = V.partesDe(f); assert.deepStrictEqual(p, V.partesDe({ ...f, id: 'outro' }), 'o mesmo tile dá sempre o mesmo desenho');
    for (const k of p) { assert.ok(LISTA[k.modelo], k.modelo); if (V.COM_LOD.has(k.modelo)) assert.ok(LISTA[k.modelo + '_lod1'], k.modelo + '_lod1'); assert.ok(Math.abs(k.x) <= .22 && Math.abs(k.z) <= .22, k.modelo + ' fora do meio do tile'); }
  }
});

test('fruteira: muda, jovem e adulta; os frutos só aparecem quando há fruta madura', async () => {
  const c = await cena(), f = arvore(1, 0, { especie: 'maca', estagio: 0 }); c.q.arvores.push(f); await c.anda();
  assert.deepStrictEqual([c.n('maca_muda', 'perto'), c.n('maca', 'perto')], [1, 0]);
  c.q.arvores[0] = { ...f, estagio: 1 }; await c.anda(); assert.deepStrictEqual([c.n('maca_muda', 'perto'), c.n('maca_jovem', 'perto')], [0, 1]);
  c.q.arvores[0] = { ...f, estagio: 2 }; await c.anda(); assert.deepStrictEqual([c.n('maca', 'perto'), c.n('maca', 'frutos')], [1, 0]);
  c.q.arvores[0] = { ...f, estagio: 2, fruto: true }; await c.anda(); assert.deepStrictEqual([c.n('maca', 'perto'), c.n('maca', 'frutos')], [1, 1]);
  c.q.arvores[0] = arvore(0, -18, { especie: 'maca', fruto: true }); await c.anda(); assert.deepStrictEqual([c.n('maca', 'perto'), c.n('maca', 'frutos')], [0, 1], 'a fruta madura aparece de longe');
});

test('listas: perto só o cheio, longe só o leve, na faixa os dois; fora da tela, nada', async () => {
  const c = await cena(), casos = [[0, 0, 1, 0], [0, -25, 0, 1], [0, 40, 0, 0]];
  for (const [x, y, perto, longe] of casos) { c.q.arvores = [arvore(x, y)]; await c.anda(); assert.deepStrictEqual([c.n('arvore_1', 'perto'), c.n('arvore_1', 'longe')], [perto, longe], `tile ${x},${y}`); }
  // toda árvore à vista está em pelo menos um nível, e em todo nível que o shader pode pedir ANTES da próxima lista (a câmera anda até FOLGA)
  for (let y = -30; y < 0; y++) { c.q.arvores = [arvore(0, y)]; await c.anda(); const p = c.veg.itens.values().next().value.partes[0], d = Math.hypot(p.x - c.cam.position.x, 2.2 - c.cam.position.y, p.z - c.cam.position.z), { CORTE: k, FAIXA: a, FOLGA: g } = c.V; if (d - g < k + a) assert.strictEqual(c.n('arvore_1', 'perto'), 1, 'perto ' + d); if (d + g > k - a) assert.strictEqual(c.n('arvore_1', 'longe'), 1, 'longe ' + d); }
  assert.ok(c.V.FOLGA >= 1.2, 'a sobra tem de cobrir o que a câmera anda em 1/8 s, com folga');
});

test('árvore logo atrás da câmera continua fazendo sombra', async () => {
  const c = await cena(), W = c.veg.especies; let achou = false;
  for (let x = -14; x <= 14; x++) for (let y = -4; y < 12; y++) { c.q.arvores = [arvore(x, y)]; c.veg.atualiza(c.q, 1, c.cam, c.alvo); const e = W.get('arvore_1'); if (!e.perto.n && !e.longe.n && e.sombra.n) achou = true; if (e.perto.n && Math.hypot(x, y) < 9) assert.strictEqual(e.sombra.n, 1, 'à vista e perto, mas sem sombra'); }
  assert.ok(achou);
});

test('cortar: a árvore sai das listas, tomba para longe do jogador e some; as outras ficam', async () => {
  const c = await cena(); c.q.arvores = [arvore(1, 0), arvore(-3, -3)]; await c.anda(); assert.strictEqual(c.n('arvore_1', 'perto'), 2);
  c.q.arvores = [c.q.arvores[1]]; c.veg.atualiza(c.q, .13, c.cam, c.alvo); assert.strictEqual(c.n('arvore_1', 'perto'), 1);
  assert.strictEqual(c.veg.quedas.length, 1); const l = c.veg.quedas[0].lotes[0], filhos = c.veg.grupo.children.length, m = new c.T.Matrix4();
  for (let i = 0; i < 14; i++) c.veg.atualiza(c.q, .05, c.cam, c.alvo); l.ims[0].getMatrixAt(0, m); assert.ok(new c.T.Vector3(0, 1, 0).transformDirection(m).x > .8, 'tomba para o lado oposto ao do jogador');
  for (let i = 0; i < 12; i++) c.veg.atualiza(c.q, .05, c.cam, c.alvo); assert.strictEqual(c.veg.quedas.length, 0); assert.ok(c.veg.grupo.children.length < filhos, 'sobrou malha da árvore tombada');
});

test('clique: o tronco e a pedra respondem pelo tile deles; a copa não', async () => {
  const c = await cena(); c.q.arvores = [arvore(1, -1)]; c.q.obstaculos = [coisa(-1, 0, 'pedra')]; await c.anda(); const j = c.q.jogador;
  const raio = (x, y, z) => new c.T.Ray(c.cam.position.clone(), new c.T.Vector3(x, y, z).sub(c.cam.position).normalize());
  const a = c.veg.acerta(raio(px(1) * M, 1, px(-1) * M), j); assert.deepStrictEqual([a.x, a.y], [px(1), px(-1)]); const p = c.veg.acerta(raio(px(-1) * M, .3, px(0) * M), j); assert.deepStrictEqual([p.x, p.y], [px(-1), px(0)]);
  assert.strictEqual(c.veg.acerta(raio(px(1) * M, 4, px(-1) * M), j), null); assert.strictEqual(c.veg.acerta(raio(px(3) * M, 0, px(3) * M), j), null);
});

test('shader: cada encaixe existe nesta versão do three, e os dois níveis nunca apagam nem pintam o mesmo pixel', async () => {
  const V = await abre('vegetacao.js'), T = await abre('vendor/three.module.js'), base = new T.MeshStandardMaterial({ alphaTest: .45 });
  const roda = (op, lib) => { const s = { uniforms: {}, vertexShader: T.ShaderLib[lib].vertexShader, fragmentShader: T.ShaderLib[lib].fragmentShader }, m = V.folhagem(base, V.criaUniformes(), op); m.onBeforeCompile(s); return { ...s, m }; };
  const p = roda({ nivel: 0, furo: true, vento: .1, passada: 'z' }, 'basic'), l = roda({ nivel: 1, furo: true, vento: .1, passada: 'z' }, 'basic'), cor = roda({ nivel: 0, furo: true, vento: .1, passada: 'cor' }, 'lambert'), mato = roda({ raio: 17, vento: .1 }, 'standard');
  for (const s of [p, l, cor, mato]) { assert.match(s.vertexShader, /instanceMatrix \* vec4\(transformed/); assert.match(s.vertexShader, /varying vec4 vVeg/); assert.ok(!s.vertexShader.includes('#include <project_vertex>')); assert.match(s.fragmentShader, /varying vec4 vVeg/); }
  const conta = s => s.fragmentShader.match(/if \((smoothstep\([^)]*\)) (<=|>) ponto\) discard/), a = conta(p), b = conta(l); assert.strictEqual(a[1], b[1]); assert.deepStrictEqual([a[2], b[2]], ['>', '<=']);
  assert.match(p.fragmentShader, /uFuro\.w - \.5/); assert.match(cor.fragmentShader, /uSolo, uCeu/); assert.ok(!/ponto\) discard/.test(cor.fragmentShader)); assert.match(mato.fragmentShader, /diffuseColor\.rgb \*= \.8/);
  assert.strictEqual(cor.m.depthFunc, T.EqualDepth); assert.strictEqual(p.m.colorWrite, false); assert.strictEqual(p.m.alphaTest, .45);
  const tronco = s => s.vertexShader.slice(s.vertexShader.indexOf('vec4 mvPosition = instanceMatrix'), s.vertexShader.indexOf('gl_Position = projectionMatrix')); assert.strictEqual(tronco(p), tronco(cor), 'as duas passadas têm de cair no mesmo ponto');
  assert.notStrictEqual(p.m.customProgramCacheKey(), l.m.customProgramCacheKey());
});

test('capim: não nasce em construção, terra arada nem plantação; nasce em tile de cerca', async () => {
  const { ocupados } = await abre('capim.js'), solo = new Uint8Array(20); solo[7] = 1;
  const s = ocupados({ estruturas: [{ solido: true, x: 4 * 64, y: 3 * 64, w: 2, h: 2 }, { solido: true, liga: 3, x: px(9), y: px(9), w: 1, h: 1 }, { solido: false, x: px(8), y: px(8), w: 1, h: 1 }], solo, cultivos: [{ tx: 1, ty: 1 }] }, 5);
  assert.deepStrictEqual([...s].sort(), ['1,1', '2,1', '3,2', '3,3', '4,2', '4,3']);
});

test('jerivá e ingazeiro: o fruto some quando os bichos comem tudo e volta depois; os cachos da acuri estão sempre lá', async () => {
  const c = await cena(), f = arvore(1, 0, { especie: 'jeriva', fruto: true }), g = arvore(3, 0, { especie: 'inga', fruto: false }), a = arvore(5, 0, { especie: 'acuri', fruto: false }); c.q.arvores.push(f, g, a); await c.anda(); assert.deepStrictEqual([c.n('jeriva', 'frutos'), c.n('inga', 'frutos'), c.n('acuri', 'frutos'), c.n('inga', 'perto')], [1, 0, 1, 1]);
  c.q.arvores[0] = { ...f, fruto: false }; c.q.arvores[1] = { ...g, fruto: true }; await c.anda(); assert.deepStrictEqual([c.n('jeriva', 'frutos'), c.n('inga', 'frutos')], [0, 1]);
});
