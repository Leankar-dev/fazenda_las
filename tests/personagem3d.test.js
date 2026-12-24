'use strict';
/* Testes UNITÁRIOS do jogador em 3D (r3d/personagem.js e r3d/ferramentas.js), em Node puro, com os GLB de verdade:   node tests/personagem3d.test.js
   Cobra o que se vê: o pé que apoia não anda, a mão está no cabo, a ferramenta chega ao alvo no instante em que o jogo aplica a ação, e trocar de pessoa não deixa buraco. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { R, abre, glb, LISTA } = require('./glb.js');
const M = 1.1 / 64, QUEM = ['fazendeiro', 'fazendeira', 'leandro'];

async function cena(quem = 'fazendeiro', prepara) {
  const T = await abre('vendor/three.module.js'), P = await abre('personagem.js'), F = await abre('ferramentas.js'), cache = {};
  const modelos = { carrega: n => cache[n] ||= glb(n).then(g => ({ cena: g.scene, clipes: g.animations, ficha: LISTA[n] })) }, fe = await F.criaFerramentas(modelos), p = await P.criaPersonagem(modelos, fe, quem, prepara);
  const j = { x: 640, y: 640, alt: 0, dir: 0, quem, acao: 'parado', detalhe: '', t: 0, ferramenta: 'forcado', montado: false, passo: 0 }, q = { tempo: 10, estruturas: [], pesca: { linha: null }, jogador: j };
  const passa = (n = 1, dt = 1 / 60, f) => { for (let i = 0; i < n; i++) { q.tempo += dt; if (f) f(dt, i); p.atualiza(q, dt); } };
  const anda = (seg, vel, { mult = 1, ang = 0, dt = 1 / 60, ve } = {}) => { j.acao = mult > 1 ? 'corre' : 'anda'; passa(Math.round(seg / dt), dt, (d, i) => { if (ve && i) ve(i); j.x += Math.sin(ang) * vel * d; j.y += Math.cos(ang) * vel * d; j.passo += d * mult; }); };
  const em = o => o.getWorldPosition(new T.Vector3()), palma = l => { const m = p.pessoa[l]; m.mao.updateWorldMatrix(true, false); return m.centro.clone().applyMatrix4(m.mao.matrixWorld); };
  const aoCabo = l => { const f = p.ferramenta(); f.updateWorldMatrix(true, false); const d = palma(l).sub(em(f)), e = new T.Vector3(0, 1, 0).transformDirection(f.matrixWorld); return d.addScaledVector(e, -d.dot(e)).length(); };
  const ponta = (x, y, z) => { const f = p.ferramenta(); f.updateWorldMatrix(true, false); return new T.Vector3(x, y, z).applyMatrix4(f.matrixWorld).sub(p.grupo.position); };
  return { T, F, p, q, j, passa, anda, em, palma, aoCabo, ponta };
}

test('pés: quem apoia não patina, em toda velocidade do jogo, a 30 e a 60 quadros, reto e na diagonal', async () => {
  for (const quem of QUEM) {
    const c = await cena(quem);
    for (const [nome, vel, o] of [['cansado', 112, {}], ['anda', 172, {}], ['30 fps', 172, { dt: 1 / 30 }], ['diagonal', 172, { ang: .785 }], ['corre', 258, { mult: 1.5 }], ['botas', 351, { mult: 1.5 }]]) {
      const antes = [null, null], y0 = c.p.pessoa.pernas[0].ty; let pior = 0, apoios = 0, ar = 0;
      c.anda(3, vel, { ...o, ve: i => { if (i < 20) return; c.p.pes.forEach((f, k) => { const d = c.em(c.p.pessoa.pernas[k].dedo); if (f.modo !== 'chao') { antes[k] = null; ar++; return; } if (antes[k]) { pior = Math.max(pior, Math.hypot(d.x - antes[k].x, d.z - antes[k].z)); apoios++; } antes[k] = d; assert.ok(d.y > y0 - .01 && d.y < y0 + .05, quem + ' ' + nome + ': pé de apoio fora do chão, ' + d.y); }); } });
      assert.ok(pior < .006, `${quem} ${nome}: o pé andou ${(pior * 1000).toFixed(1)} mm num quadro`); assert.ok(apoios > 20 && ar > 20, quem + ' ' + nome + ': os pés se alternam');
    }
  }
});

test('pés: cada um toca o chão junto com o som do passo (P.passo), andando', async () => {
  const c = await cena(), F = 8; let ant = c.p.pes.map(f => f.modo); const toques = [];
  c.anda(4, 172, { ve: i => { const m = c.p.pes.map(f => f.modo); if (i > 60) m.forEach((x, k) => { if (x === 'chao' && ant[k] === 'ar') toques.push(((c.j.passo * F - Math.PI / 2) / Math.PI) % 1); }); ant = m; } });
  assert.ok(toques.length >= 6); for (const t of toques) assert.ok(Math.min(t, 1 - t) < .12, 'fase do toque ' + t);
  assert.match(fs.readFileSync(path.join(R, 'game.js'), 'utf8'), /const WALK_FREQ = 8;/, 'o ritmo do game.js mudou: acerte PASSO em personagem.js');
});

test('pés no ar: vão sem salto de onde saíram até a frente do corpo', async () => {
  const c = await cena(), ant = [null, null], modo = ['', '']; let salto = 0; const frente = [];
  c.anda(3, 172, { ve: i => { if (i < 30) return; c.p.pes.forEach((f, k) => { if (ant[k]) salto = Math.max(salto, ant[k].distanceTo(f.p)); if (modo[k] === 'ar' && f.modo === 'chao') frente.push(f.p.z - c.j.y * M); ant[k] = f.p.clone(); modo[k] = f.modo; }); } });
  assert.ok(salto < .2, 'salto de ' + salto.toFixed(2) + ' m'); assert.ok(frente.length > 4 && frente.every(z => z > .15 && z < .6), 'toca à frente: ' + frente.map(z => z.toFixed(2)));
});

test('parado: os dois pés voltam para baixo do corpo, um de cada vez, e ficam quietos', async () => {
  const c = await cena(); let juntos = 0; for (const s of [1.3, 1.42, 1.55, 1.7]) { c.anda(s, 172); c.j.acao = 'parado'; c.passa(60, 1 / 60, (d, i) => { if (c.p.pes.every(f => f.modo === 'ar' && (i > 14 || f.passo))) juntos++; }); } for (const d of [1, 0, 3]) { c.j.dir = d; c.passa(60, 1 / 60, () => { if (c.p.pes.every(f => f.modo === 'ar')) juntos++; }); } assert.strictEqual(juntos, 0, 'os dois no ar ao mesmo tempo, ao parar ou ao virar parado');
  const a = c.p.pes.map(f => f.p.clone()); for (const f of c.p.pes) assert.ok(Math.hypot(f.p.x - c.j.x * M, f.p.z - c.j.y * M) < .25); c.passa(60); c.p.pes.forEach((f, i) => assert.strictEqual(f.p.distanceTo(a[i]), 0));
});

test('corpo: olha para onde anda, também na diagonal, e gira aos poucos; na ação, manda o P.dir', async () => {
  const c = await cena(); c.anda(1, 172, { ang: .785 }); assert.ok(Math.abs(c.p.grupo.rotation.y - .785) < .02);
  c.j.acao = 'forcado'; c.j.dir = 3; c.passa(1); assert.ok(c.p.grupo.rotation.y < 1.2, 'sem virar de estalo'); c.passa(20); assert.ok(Math.abs(c.p.grupo.rotation.y - Math.PI / 2) < .02);
  c.j.acao = 'parado'; c.passa(5); c.j.dir = 1; c.passa(60); assert.ok(Math.abs(Math.cos(c.p.grupo.rotation.y) + 1) < .001, 'parado, o jogo virou o jogador');
});

test('pega: cada ferramenta na mão direita ao andar, correr e usar; a esquerda entra no cabo das de duas mãos', async () => {
  for (const quem of QUEM) {
    const c = await cena(quem);
    for (const n of ['forcado', 'machado', 'picareta', 'regador', 'sementes', 'vara']) {
      c.j.ferramenta = n; c.j.acao = 'parado'; c.passa(20); assert.strictEqual(c.p.ferramenta().name, n); assert.ok(c.p.ferramenta().parent === c.p.pessoa.dir.mao, 'filha do osso da mão'); assert.ok(c.aoCabo('dir') < .005);
      c.anda(.6, 258, { mult: 1.5, ve: () => assert.ok(c.aoCabo('dir') < .005) }); c.j.acao = 'parado'; c.passa(20);
      for (let u = 0; u <= 1; u += .05) { c.j.acao = n === 'vara' ? 'pesca' : n; c.j.t = n === 'vara' ? 1 : u; c.passa(1, .02); assert.ok(c.aoCabo('dir') < .005, n); if (n !== 'regador' && n !== 'sementes' && u > .35 && u < .72) assert.ok(c.aoCabo('esq') < .04, `${quem} ${n} u ${u.toFixed(2)}: mão esquerda a ${c.aoCabo('esq').toFixed(3)} m do cabo`); }
      c.j.acao = 'parado'; c.passa(20);
    }
    c.j.ferramenta = 'luvas'; c.passa(2); assert.ok(c.p.ferramenta() === null); assert.ok(c.p.pessoa.luva.visible && c.p.pessoa.luva.geometry.index.count > 900, 'luvas vestidas'); c.j.ferramenta = 'vara'; c.passa(1); assert.ok(!c.p.pessoa.luva.visible);
  }
});

test('golpe: a ferramenta bate no instante em que o jogo aplica a ação (act.dur * .55), à frente do jogador', async () => {
  assert.match(fs.readFileSync(path.join(R, 'game.js'), 'utf8'), /act\.t >= act\.dur \* \.55\)/); const { GOLPE } = await abre('ferramentas.js'); assert.strictEqual(GOLPE, .55);
  for (const quem of QUEM) {
    const c = await cena(quem), N = 40;
    for (const [n, p, ate] of [['forcado', [0, 1.47, .05], .05], ['machado', [0, .74, .17], .95], ['picareta', [0, .75, .3], .62]]) {
      c.j.ferramenta = n; c.j.acao = 'parado'; c.passa(20); const y = [], z = []; for (let i = 0; i <= N; i++) { c.j.acao = n; c.j.t = i / N; c.passa(1, .42 / N); const v = c.ponta(...p); y.push(v.y); z.push(v.z); } const g = GOLPE * N;
      assert.ok(y[g] < ate && y[g] > -.12, `${quem} ${n}: no golpe a ponta está a ${y[g].toFixed(2)} m do chão`); assert.ok(z[g] > .5 && z[g] < 1.2, n + ' à frente'); assert.ok(y[g - 6] - y[g] > .12, n + ' vem de cima até o golpe'); assert.ok(y[g - 3] - y[g] > y[g - 6] - y[g - 3], n + ' acelera até bater'); y.forEach((v, i) => assert.ok(!i || Math.abs(v - y[i - 1]) < .4, n + ' sem salto')); assert.ok(y[g + 2] > y[g] - .06, n + ' para no golpe');
      c.j.acao = 'parado'; c.passa(20);
    }
    c.j.ferramenta = 'regador'; c.passa(20); const bico = () => c.ponta(0, .5, 0).y - c.ponta(0, 0, 0).y; assert.ok(Math.abs(bico()) < .05, 'levando, o regador fica de pé'); for (let i = 0; i <= 22; i++) { c.j.acao = 'regador'; c.j.t = i / 40; c.passa(1, .011); } assert.ok(bico() < -.2, 'regando, o bico desce');
  }
});

test('transições: começar, parar, usar e trocar de ação não dão salto nas mãos nem no quadril', async () => {
  const c = await cena(), rel = o => c.em(o).sub(c.p.grupo.position), salto = f => { const a = [rel(c.p.pessoa.quadris), rel(c.p.pessoa.esq.mao)]; f(); return Math.max(rel(c.p.pessoa.quadris).distanceTo(a[0]), rel(c.p.pessoa.esq.mao).distanceTo(a[1])); };
  c.j.ferramenta = 'machado'; c.passa(30); let m = 0; const ve = f => { m = Math.max(m, salto(f)); };
  for (let i = 0; i < 40; i++) ve(() => c.anda(1 / 60, 172)); c.j.acao = 'parado'; for (let i = 0; i < 40; i++) ve(() => c.passa(1)); assert.ok(m < .09, 'andar e parar: ' + m);
  m = 0; for (let i = 0; i <= 27; i++) { c.j.acao = 'machado'; c.j.t = i / 27; if (i < 3) ve(() => c.passa(1)); else c.passa(1); } c.j.acao = 'parado'; for (let i = 0; i < 20; i++) ve(() => c.passa(1)); assert.ok(m < .16, 'entrar e sair da ação: ' + m);
});

test('trocar de pessoa: a antiga fica em cena até a nova estar pronta; e a última escolha é a que vale', async () => {
  const soltar = []; let livre = true; const c = await cena('fazendeiro', () => livre ? null : new Promise(r => soltar.push(r))), eu = c.p.pessoa; livre = false; const espera = () => new Promise(r => setTimeout(r, 20));
  c.j.quem = 'fazendeira'; c.passa(3); c.j.quem = 'leandro'; c.passa(3); for (let i = 0; i < 100 && soltar.length < 2; i++) await espera(); assert.strictEqual(soltar.length, 2, 'cada pessoa é preparada antes de entrar em cena'); c.passa(2); assert.ok(c.p.pessoa === eu); assert.strictEqual(c.p.grupo.children.length, 1);
  soltar.reverse(); for (const f of soltar) { f(); await espera(); } c.passa(2); assert.ok(c.p.pessoa !== eu); assert.strictEqual(c.p.grupo.children.length, 1); assert.ok(Math.abs(c.p.pessoa.esc - LISTA.leandro.altura_m / LISTA.elias.altura_m) < 1e-6); assert.ok(c.aoCabo('dir') < .005, 'a ferramenta passou para a mão nova');
  c.p.descarta();
});

test('pular no mapa (dormir, desmaiar) não dá passo gigante; montado, senta e guarda a ferramenta', async () => {
  const c = await cena(); c.anda(.5, 172); c.j.x += 2000; c.j.acao = 'parado'; c.passa(1); for (const f of c.p.pes) assert.ok(Math.hypot(f.p.x - c.j.x * M, f.p.z - c.j.y * M) < .3);
  c.j.montado = true; c.passa(30); assert.ok(c.p.ferramenta() === null); const L = c.p.pessoa.pernas[0]; assert.ok(c.em(L.coxa).y - c.em(L.joelho).y < .25, 'coxa quase deitada'); c.j.montado = false; c.passa(30); assert.strictEqual(c.p.ferramenta().name, 'forcado'); assert.ok(c.em(L.coxa).y - c.em(L.joelho).y > .3);
});

test('luvas: o ponto do shader em que elas estufam existe nesta versão do three', async () => {
  const c = await cena(), T = c.T, m = c.p.pessoa.luva.material, s = { vertexShader: T.ShaderLib.standard.vertexShader }; assert.ok(T.ShaderChunk.skinnormal_vertex.includes('objectNormal') && s.vertexShader.indexOf('skinnormal_vertex') < s.vertexShader.indexOf('skinning_vertex')); m.onBeforeCompile(s); assert.ok(s.vertexShader.includes('transformed += normalize( objectNormal ) * .0035'));
});

test('as três pessoas dividem shader e formato de vértice: trocar no meio do jogo não compila nada', async () => {
  const jeito = o => Object.entries(o.geometry.attributes).map(([k, a]) => k + (a.data || a).array.constructor.name + a.itemSize + a.normalized).sort().join() + !!o.material.map + o.material.side + (o.material.alphaTest > 0), l = [];
  for (const quem of QUEM) { const L = (await cena(quem)).p.pessoa.malhas; l.push(new Set(L.map(jeito))); assert.ok(L[0].customDepthMaterial && L.every(o => o.customDepthMaterial === L[0].customDepthMaterial && o.material.shadowSide === 2), 'um só material de sombra'); } for (const k of l[2]) assert.ok(l[0].has(k), 'só do Leandro: ' + k); for (const k of l[1]) assert.ok(l[0].has(k), 'só da Karen: ' + k);
});
