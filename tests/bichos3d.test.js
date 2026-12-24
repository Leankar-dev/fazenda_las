'use strict';
/* Testes UNITÁRIOS dos bichos da fazenda em 3D (r3d/bichos.js) e da montaria (com r3d/personagem.js), em Node puro, com os GLB de verdade:   node tests/bichos3d.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { R, abre, glb, LISTA } = require('./glb.js');
const M = 1.1 / 64, px = m => m / M, espera = () => new Promise(r => setTimeout(r, 5));

async function cena(especies = [], prepara) {
  const T = await abre('vendor/three.module.js'), B = await abre('bichos.js'), cache = {}, modelos = { carrega: n => cache[n] ||= glb(n).then(g => ({ cena: g.scene, clipes: g.animations, ficha: LISTA[n] })) };
  const b = await B.criaBichos(modelos, prepara, especies), cam = new T.PerspectiveCamera(42, 16 / 9, .3, 400); cam.position.set(0, 8, 10); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const j = { x: 0, y: 0, alt: 0, dir: 0, quem: 'fazendeiro', acao: 'parado', detalhe: '', t: 0, ferramenta: 'forcado', montado: false, passo: 0 }, q = { tempo: 1, estruturas: [], pesca: { linha: null }, bichos: [], jogador: j };
  let n = 0; const bicho = (especie, x = 0, z = 0, o = {}) => { const f = { id: 'a' + ++n, especie, x: px(x), y: px(z), alt: 0, dir: 0, anim: 'idle', t: 0, escala: 1, estado: '', alfa: 1, ...o }; q.bichos.push(f); return f; };
  const passa = (k = 1, dt = 1 / 60, f) => { for (let i = 0; i < k; i++) { q.tempo += dt; if (f) f(dt, i); b.atualiza(q, dt, cam); } }, vivo = f => b.vivos.get(f.id);
  const anda = (f, vel, k, ang = Math.PI / 2, dt = 1 / 60) => { f.anim = 'walk'; passa(k, dt, d => { f.x += px(Math.sin(ang) * vel * d); f.y += px(Math.cos(ang) * vel * d); }); };
  return { T, B, b, q, j, cam, modelos, bicho, passa, vivo, anda, monta: async () => { passa(1); await espera(); passa(1); } };
}

test('tabela: toda espécie que a fazenda põe em cena tem modelo no manifesto, e todo estado da IA vira um clipe que existe', async () => {
  const { ESPECIES } = await abre('bichos.js'), A = fs.readFileSync(path.join(R, 'animais.js'), 'utf8'), kinds = [...A.slice(A.indexOf('const KINDS = {'), A.indexOf('\n  };', A.indexOf('const KINDS = {'))).matchAll(/^ {4}(\w+): \{ pen/gm)].map(m => m[1]);
  assert.ok(kinds.length >= 7); assert.deepStrictEqual(Object.keys(ESPECIES).sort(), [...kinds, 'galinha'].sort());
  const c = await cena(Object.keys(ESPECIES)), fs_ = Object.keys(ESPECIES).map((e, i) => c.bicho(e, i - 4, 0)); await c.monta(); for (const f of fs_) assert.ok(LISTA[f.especie] && c.vivo(f).corpo, f.especie);
  for (const [anim, clipe] of [['idle', 'idle'], ['eat', 'eat'], ['sleep', 'sleep'], ['xyz', 'idle']]) { for (const f of fs_) f.anim = anim; c.passa(30); for (const f of fs_) { const v = c.vivo(f); assert.strictEqual(v.clipe, clipe, f.especie + ' ' + anim); const A2 = v.corpo.acoes; assert.ok(Math.abs(Object.values(A2).reduce((s, a) => s + a.peso, 0) - 1) < .01 && A2[clipe].peso > .99, 'um clipe só, depois da transição'); } }
});

test('passo: a pata anda com a distância, corre só quando vai depressa e para quando o bicho para', async () => {
  const c = await cena(['cachorro', 'cavalo']), f = c.bicho('cachorro'); await c.monta(); c.anda(f, .6, 40); const v = c.vivo(f); assert.strictEqual(v.clipe, 'walk');
  const a = v.fase; c.anda(f, .6, 6); const d1 = (v.fase - a + 1) % 1, b = v.fase; c.anda(f, .3, 6); const d2 = (v.fase - b + 1) % 1; assert.ok(Math.abs(d1 / d2 - 2) < .05, 'metade da velocidade, metade do passo: ' + d1 / d2);
  const passo = .6 * .1 / d1, ficha = LISTA.cachorro; assert.ok(Math.abs(passo - ficha.vel_mps.walk * v.escala * ficha.clipes.walk) < .04, 'metros por passada: ' + passo);
  c.anda(f, 3, 60); assert.strictEqual(v.clipe, 'run'); f.anim = 'idle'; c.passa(30); const p = v.fase; c.passa(30); assert.strictEqual(v.clipe, 'idle'); assert.strictEqual(v.fase, p);
  assert.ok(Math.abs(v.giro - Math.PI / 2) < .02, 'olha para onde andou'); f.dir = 1; c.passa(90); assert.ok(Math.abs(Math.cos(v.giro) + 1) < .01, 'parado, o jogo o virou');
});

test('conjunto: quem sai de cena devolve o corpo, parado, e o próximo da espécie o reaproveita', async () => {
  const c = await cena(['vaca']), f = c.bicho('vaca'); await c.monta(); const corpo = c.vivo(f).corpo, filhos = () => c.b.grupo.children.filter(o => o === corpo.raiz).length; assert.strictEqual(filhos(), 1);
  c.q.bichos.length = 0; c.passa(1); assert.strictEqual(c.b.vivos.size, 0); assert.strictEqual(filhos(), 0); assert.ok(Object.values(corpo.acoes).every(a => a.peso === 0)); const g = c.bicho('vaca', 1, 0); await c.monta(); assert.ok(c.vivo(g).corpo === corpo); const h = c.bicho('vaca', 2, 0); await c.monta(); assert.ok(c.vivo(h).corpo !== corpo);
  const o = x => x.corpo.malhas[0]; assert.ok(o(c.vivo(g)).geometry === o(c.vivo(h)).geometry, 'geometria dividida'); assert.ok(o(c.vivo(g)).skeleton !== o(c.vivo(h)).skeleton, 'esqueleto de cada um');
});

test('vendido enquanto o modelo baixa: não aparece depois', async () => {
  const c = await cena(); c.bicho('porco'); c.passa(1); c.q.bichos.length = 0; c.passa(1); for (let i = 0; i < 40; i++) await espera(); c.passa(1); assert.strictEqual(c.b.vivos.size, 0); assert.ok(!c.b.grupo.children.some(o => o.getObjectByName && o.getObjectByName('porco')));
});

test('tosquia: troca de modelo no mesmo lugar, e a de lã fica até a nova estar pronta', async () => {
  let solta = null, prende = false; const c = await cena(['ovelha'], () => prende ? new Promise(r => { solta = r; }) : null), f = c.bicho('ovelha', 1, 1); await c.monta(); prende = true; const v = c.vivo(f), giro = v.giro, la = v.corpo; f.estado = 'tosquiada'; c.passa(1);
  for (let i = 0; i < 200 && !solta; i++) await espera(); c.passa(1); assert.ok(v.corpo === la); solta(); await espera(); c.passa(1); assert.strictEqual(v.corpo.tipo.nome, 'ovelha_tosquiada'); assert.ok(la.raiz.parent === null); assert.ok(Math.abs(v.corpo.raiz.position.x - 1) < 1e-6 && v.giro === giro); f.estado = ''; await c.monta(); assert.ok(v.corpo === la, 'a lã cresceu: o corpo de antes');
  f.estado = 'tosquiada'; c.passa(1); f.estado = ''; c.passa(1); await c.monta(); assert.strictEqual(v.corpo.tipo.nome, 'ovelha', 'vale o último estado');
  const d = await cena(['ovelha']), g = d.bicho('ovelha'); await d.monta(); g.estado = 'tosquiada'; d.passa(1); g.estado = ''; d.passa(1); for (let i = 0; i < 60; i++) await espera(); d.passa(1); assert.strictEqual(d.vivo(g).corpo.tipo.nome, 'ovelha', 'mudou de ideia enquanto o outro baixava');
});

test('custo: três níveis num índice só; 30 bichos com sombra cabem em 200 mil triângulos; longe e fora da tela gastam menos', async () => {
  const n = { vaca: 4, porco: 4, cavalo: 4, ovelha: 6, coelho: 4, cachorro: 1, collie: 1, galinha: 6 }, c = await cena(Object.keys(n)), l = []; for (const e in n) for (let i = 0; i < n[e]; i++) l.push(c.bicho(e, (l.length % 6) - 3, Math.floor(l.length / 6) - 3)); await c.monta(); let tri = 0;
  for (const f of l) for (const o of c.vivo(f).corpo.malhas) { if (!o.visible) continue; const g = o.geometry, F = o.userData.faixas; assert.strictEqual(F.length, 3); assert.ok(F[1][1] < F[0][1] * .5 && F[2][1] < F[0][1] * .25 && F[2][0] + F[2][1] === g.index.count); o.onBeforeRender(); assert.deepStrictEqual([g.drawRange.start, g.drawRange.count], F[c.vivo(f).corpo.lod]); tri += g.drawRange.count / 3; if (o.castShadow) { o.onBeforeShadow(); assert.strictEqual(g.drawRange.start, F[2][0]); tri += g.drawRange.count / 3; } } assert.ok(tri < 200e3, 'triângulos: ' + tri);
  const conta = f => { const m = c.vivo(f).corpo.mix, u = m.update.bind(m); let k = 0; m.update = d => { k++; return u(d); }; return () => k; }, perto = conta(l[0]), longe = c.bicho('vaca', 0, -17.5), fora = c.bicho('vaca', 0, 60); await c.monta(); const kl = conta(longe), kf = conta(fora); c.passa(60); assert.strictEqual(perto(), 60 + 2); assert.ok(kl() >= 8 && kl() <= 11, 'a mais de 25 m, 10 por segundo: ' + kl()); assert.strictEqual(kf(), 0); assert.ok(!c.vivo(fora).corpo.raiz.visible);
  c.cam.position.set(0, 2, 5); c.cam.lookAt(0, 0, 0); c.cam.updateMatrixWorld(); c.passa(1); assert.ok(c.vivo(l[0]).corpo.lod === (c.cam.position.distanceTo(c.vivo(l[0]).corpo.raiz.position) < 7.5 ? 0 : 1) && l.some(f => c.vivo(f).corpo.lod === 0), 'de perto, a malha inteira');
});

test('clique: mirar no corpo acerta o bicho; o que está montado não atrapalha', async () => {
  const c = await cena(['vaca', 'cavalo']), v = c.bicho('vaca', 2, -1); await c.monta(); const ray = new c.T.Ray(c.cam.position.clone(), new c.T.Vector3(2, 1, -1).sub(c.cam.position).normalize()), a = c.b.acerta(ray); assert.ok(a && a.x === v.x && a.y === v.y); assert.strictEqual(c.b.acerta(new c.T.Ray(c.cam.position.clone(), new c.T.Vector3(-4, 0, 0).sub(c.cam.position).normalize())), null);
  c.q.bichos.length = 0; c.bicho('cavalo', 2, -1, { estado: 'montado' }); await c.monta(); assert.strictEqual(c.b.acerta(ray), null);
});

test('galinha: assustada, abre as asas e bate; no chão, asas fechadas', async () => {
  const c = await cena(['galinha']), f = c.bicho('galinha'); await c.monta(); const A = () => { const a = c.vivo(f).corpo.asas; return [a.asa_aberta.visible, a.asa_fechada.visible]; }; assert.deepStrictEqual(A(), [false, true]); f.alt = 6; c.passa(3); assert.strictEqual(c.vivo(f).clipe, 'fly'); assert.deepStrictEqual(A(), [true, false]); assert.ok(c.vivo(f).corpo.raiz.position.y > .09); f.alt = 0; c.passa(20); assert.deepStrictEqual(A(), [false, true]);
});

test('ordenha: o balde aparece embaixo da vaca mais próxima, só enquanto ordenha', async () => {
  const c = await cena(['vaca', 'porco']); c.bicho('porco', .3, 0); c.bicho('vaca', 5, 0); c.bicho('vaca', 1, 0, { dir: 3 }); c.bicho('vaca', 0, 2.4); await c.monta(); assert.ok(!c.b.balde.visible); c.j.detalhe = 'milk'; c.passa(1); assert.ok(c.b.balde.visible && Math.abs(c.b.balde.position.x - .67) < .02 && Math.abs(c.b.balde.position.z) < .02); c.j.detalhe = ''; c.passa(1); assert.ok(!c.b.balde.visible);
});

test('montaria: no galope, em qualquer pessoa, o quadril fica no assento, um pé de cada lado, as mãos nas rédeas', async () => {
  const P = await abre('personagem.js'), F = await abre('ferramentas.js');
  for (const quem of ['fazendeiro', 'fazendeira', 'leandro']) {
    const c = await cena(['cavalo']), p = await P.criaPersonagem(c.modelos, await F.criaFerramentas(c.modelos), quem), f = c.bicho('cavalo', 0, 0, { estado: 'montado', anim: 'run', dir: 3 }), em = o => o.getWorldPosition(new c.T.Vector3()); c.j.quem = quem; c.j.montado = true; await c.monta(); const v = c.vivo(f); assert.ok(v.corpo.arreio.every(s => s.visible), 'com sela');
    const quadro = d => { const curva = c.q.tempo > 1.9; f[curva ? 'y' : 'x'] += px(5.5 * d); f.dir = curva ? 0 : 3; c.j.x = f.x; c.j.y = f.y; c.j.passo += d; c.q.tempo += d; c.b.atualiza(c.q, d, c.cam); p.atualiza(c.q, d, c.b.sela); c.b.puxaRedeas(p.punhos()); };
    for (let i = 0; i < 90; i++) { quadro(1 / 60); if (i < 10) continue;
      const S = c.b.sela, h = em(p.pessoa.quadris), y = v.giro, lado = o => (o.x - S.p.x) * Math.cos(y) - (o.z - S.p.z) * Math.sin(y), frente = o => (o.x - S.p.x) * Math.sin(y) + (o.z - S.p.z) * Math.cos(y);
      assert.ok(Math.abs(lado(h)) < .04 && Math.abs(frente(h)) < .08 && Math.abs(h.y - S.p.y - .1 * p.pessoa.esc) < .005, quem + ': quadril fora da sela'); assert.ok(Math.abs(p.grupo.rotation.y - y) < 1e-6, 'gira com o cavalo'); assert.ok(S.p.y > 1.2 && S.p.y < 1.75, 'altura do assento ' + S.p.y);
      const pe = p.pessoa.pernas.map(L => em(L.pe)); assert.ok(lado(pe[0]) > .27 && lado(pe[1]) < -.27, quem + ': pés ' + pe.map(lado)); for (const o of pe) assert.ok(o.y > .3 && o.y < S.p.y - .4);
      p.punhos().forEach((m, k) => { assert.ok(frente(m) > .2 && m.y > S.p.y + .1, 'mãos à frente'); const r = c.b.grupo.children.filter(o => o.geometry && o.geometry.type === 'CylinderGeometry')[2 + k]; assert.ok(r.visible); r.updateMatrixWorld(); assert.ok(new c.T.Vector3(0, 0, 1).applyMatrix4(r.matrixWorld).distanceTo(m) < .01, 'a rédea termina na mão'); });
    }
    assert.strictEqual(v.clipe, 'run'); assert.strictEqual(p.ferramenta(), null); f.estado = ''; c.j.montado = false; f.anim = 'idle'; for (let i = 0; i < 20; i++) { c.b.atualiza(c.q, 1 / 60, c.cam); p.atualiza(c.q, 1 / 60, c.b.sela); } assert.ok(c.b.sela === null && p.punhos() === null && v.corpo.arreio.every(s => !s.visible)); assert.ok(Math.abs(em(p.pessoa.quadris).y - p.pessoa.quadrilY) < .06, 'de pé no chão');
  }
});

test('montar e desmontar: o cavalo desliza até o jogador, sem saltar na tela, e termina no lugar exato', async () => {
  const c = await cena(['cavalo']), f = c.bicho('cavalo'); await c.monta(); const r = c.vivo(f).corpo.raiz, x0 = r.position.x; f.x = px(1.2); c.passa(1); assert.ok(r.position.x - x0 < .3, 'andou ' + r.position.x); let m = 0, a = r.position.x; c.passa(60, 1 / 60, () => { m = Math.max(m, Math.abs(r.position.x - a)); a = r.position.x; }); assert.ok(m < .25); assert.ok(Math.abs(r.position.x - 1.2) < .01);
  f.x = px(30); c.passa(1); assert.ok(Math.abs(r.position.x - 30) < 1e-6, 'dormiu: já está lá');
});

test('clipes enxutos: menos da metade das trilhas, e a mesma pose do original (1 mm)', async () => {
  const { enxuga } = await abre('bichos.js'), T = await abre('vendor/three.module.js');
  for (const n of ['cavalo', 'galinha', 'coelho']) {
    const a = await glb(n), b = await glb(n), e = enxuga(b.animations, b.scene), ossos = g => { const l = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isBone) l.push(o.getWorldPosition(new T.Vector3())); }); return l; }; assert.ok(e.every((c, i) => c.tracks.length < a.animations[i].tracks.length / 2));
    a.animations.forEach((c, i) => { const m1 = new T.AnimationMixer(a.scene), m2 = new T.AnimationMixer(b.scene); m1.clipAction(c).play(); m2.clipAction(e[i]).play(); for (const u of [.2, .5, .8]) { m1.setTime(c.duration * u); m2.setTime(c.duration * u); const A = ossos(a), B = ossos(b); A.forEach((p, k) => assert.ok(p.distanceTo(B[k]) < .001, n + ' ' + c.name)); } m1.stopAllAction(); m2.stopAllAction(); });
  }
});
