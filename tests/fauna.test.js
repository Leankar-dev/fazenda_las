'use strict';
/* Testes UNITÁRIOS da vida das matas (fauna.js), em Node puro, sem navegador:   node tests/fauna.test.js
   Pássaros, besouros e formigas são só DADOS e LÓGICA: criação determinística, poleiros, voo, susto, dia e noite, besouros que desviam de tronco, trilhas de formigas. O desenho e o som são do
   game.js/art.js (cenário de navegador `floresta`). */
const test = require('node:test'), assert = require('node:assert');
const F = require('../floresta.js'), Fa = require('../fauna.js');

const L = F.layout(), TS = 64, key = (x, y) => x + ',' + y;
const occ = new Set([...L.trees, ...L.acuris, ...L.embaubas].map(t => key(t[0], t[1])));
const solid = (tx, ty) => occ.has(key(tx, ty));
const count = (arr, f) => arr.reduce((m, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const far = { px: -9999, py: -9999, day: true, rain: false, blocked: solid };      // jogador longe: ninguém se assusta
const run = (w, secs, ctx, dt = .05) => { for (let t = 0; t < secs; t += dt) Fa.update(w, dt, ctx); };

test('o mundo é determinístico: a mesma vida em todo jogo', () => {
  const a = Fa.create(L, F), b = Fa.create(L, F);
  const snap = w => JSON.stringify({ b: w.birds.map(x => [x.sp, x.zone, x.x, x.y, x.h, x.dir]), e: w.beetles.map(x => [x.k, x.x, x.y]), t: w.trails.map(t => [t.pts, t.ants.map(q => q.u)]), n: w.nests.map(n => [n.x, n.y]) });
  assert.strictEqual(snap(a), snap(b));
  run(a, 30, far); run(b, 30, far); assert.strictEqual(snap(a), snap(b), 'e a simulação também');
});
test('população: 7 espécies de pássaro, 4 de besouro, os mesmos números nas duas matas; nenhum pássaro sem poleiro', () => {
  const w = Fa.create(L, F);
  assert.strictEqual(Object.keys(Fa.BIRDS).length, 7); assert.strictEqual(Object.keys(Fa.BEETLES).length, 4);
  for (const z of ['norte', 'sul']) {
    for (const sp in Fa.BIRDS) assert.strictEqual(w.birds.filter(b => b.sp === sp && b.zone === z).length, Fa.BIRDS[sp].count, sp + '/' + z);
    for (const k in Fa.BEETLES) assert.strictEqual(w.beetles.filter(b => b.k === k && b.zone === z).length, Fa.BEETLES[k].count, k + '/' + z);
  }
  for (const b of w.birds) { assert.ok(b.perch && b.perch.taken === b, 'sem poleiro: ' + b.sp); assert.ok(Number.isFinite(b.x + b.y + b.h)); }
  assert.strictEqual(new Set(w.birds.map(b => b.perch)).size, w.birds.length, 'dois pássaros no mesmo poleiro');
});
test('poleiros: copa de árvore que dá para a trilha/clareira, acuri, embaúba e chão aberto; todos dentro da sua mata, nunca na moldura nem na fazenda', () => {
  const w = Fa.create(L, F);
  for (const z of ['norte', 'sul']) {
    assert.ok(w.perch[z].embauba.length >= 20 && w.perch[z].acuri.length >= 10 && w.perch[z].arvore.length >= 20 && w.perch[z].chao.length >= 40, z + ' ' + JSON.stringify(count(Object.entries(w.perch[z]), e => e[0] + e[1].length)));
    for (const k in w.perch[z]) for (const p of w.perch[z][k]) {
      assert.strictEqual(F.zoneAt(p.tx, p.ty), z, 'poleiro fora da mata'); assert.ok(!F.isBorder(p.tx, p.ty), 'poleiro na moldura'); assert.ok(p.h >= 0);
      if (k === 'chao') assert.ok(!solid(p.tx, p.ty) && p.h === 0 && ['clareira', 'trilha'].includes(F.kindAt(p.tx, p.ty)), 'chão em tronco: ' + p.tx + ',' + p.ty);
      else assert.ok(p.h > 90, 'copa baixa demais: ' + k);
      if (k === 'arvore') assert.ok(!solid(p.tx, p.ty + 1), 'o tile da frente tem de estar livre (o bicho aparece): ' + p.tx + ',' + p.ty);
    }
  }
  assert.strictEqual(w.embaubas.length, 20);
});
test('de dia os pássaros ficam e mudam de poleiro; passam por empoleirado e voando; tudo finito, dentro da mata e sem dois no mesmo poleiro (10 min de jogo)', () => {
  const w = Fa.create(L, F), seen = new Set(), ctx = { ...far };
  for (let t = 0; t < 600; t += .05) {
    Fa.update(w, .05, ctx);
    for (const b of w.birds) { seen.add(b.state); assert.ok(Number.isFinite(b.x + b.y + b.h + b.al) && b.al >= 0 && b.al <= 1 && b.h >= 0, b.sp + ' ' + [b.x, b.y, b.h, b.al]); }
    if (((t * 20) | 0) % 200 === 0) { const taken = w.birds.filter(b => b.state !== 'gone').map(b => (b.state === 'fly' ? b.to : b.perch)); assert.strictEqual(new Set(taken).size, taken.length, 'poleiro repetido em t=' + t.toFixed(0)); }
  }
  assert.ok(seen.has('perch') && seen.has('fly'));
  for (const b of w.birds) { const tx = Math.floor(b.x / TS), ty = Math.floor(b.y / TS); assert.strictEqual(F.zoneAt(tx, ty), b.zone, b.sp + ' saiu da mata: ' + tx + ',' + ty); }
  assert.ok(w.events.some(e => e.t === 'call') && w.events.every(e => e.t === 'call' || e.t === 'alarm'));
  assert.ok(w.events.length === Fa.drain(w).length && w.events.length === 0, 'drain esvazia a fila');
});
test('susto: quem chega perto faz o pássaro voar para longe, e o bando que está por perto sai junto; de longe ninguém se assusta', () => {
  const w = Fa.create(L, F), b0 = w.birds.find(b => b.sp === 'sanhaco' && b.zone === 'norte'), x0 = b0.x, y0 = b0.y;
  const mates = w.birds.filter(b => b.sp === 'sanhaco' && b.zone === 'norte' && b !== b0 && Math.hypot(b.x - x0, b.y - y0) < 500), spots = mates.map(m => m.perch);
  assert.ok(mates.length >= 1, 'o bando de sanhaços nasce junto');
  const ctx = { px: x0 + 30, py: y0 + 20, day: true, rain: false, blocked: solid };
  Fa.update(w, .05, ctx);
  assert.strictEqual(b0.state, 'fly', 'voou'); assert.ok(w.events.some(e => e.t === 'alarm'));
  assert.ok(Math.hypot(b0.to.x - ctx.px, b0.to.y - ctx.py) > 250, 'foge PARA LONGE de quem chegou');
  run(w, 1, ctx); mates.forEach((m, i) => assert.ok(m.state === 'fly' || m.perch !== spots[i], 'o bando reagiu: ' + i));
  const quiet = Fa.create(L, F), q = quiet.birds[0]; Fa.update(quiet, .05, { px: q.x + 600, py: q.y, day: true, rain: false, blocked: solid }); assert.strictEqual(q.state, 'perch', 'longe não assusta');
});
test('noite e chuva: os pássaros somem (fade) e voltam de manhã; os besouros do dia também somem, os da noite ficam', () => {
  const w = Fa.create(L, F);
  run(w, 5, far); assert.ok(w.birds.every(b => b.al > .9));
  run(w, 6, { ...far, day: false }); assert.ok(w.birds.every(b => b.state === 'gone' && b.al === 0 && !b.perch), 'de noite não sobra pássaro');
  assert.ok(w.beetles.filter(b => !Fa.BEETLES[b.k].night).every(b => b.al === 0) && w.beetles.filter(b => Fa.BEETLES[b.k].night).every(b => b.al > .9), 'besouros da noite ficam');
  assert.strictEqual(new Set(w.birds.map(b => b.perch)).size, 1, 'sem poleiros presos (só o `null`)');
  run(w, 40, far); assert.ok(w.birds.every(b => b.state !== 'gone' && b.al > .9 && (b.perch || b.to)), 'de manhã todos voltam, cada um com seu poleiro (ou a caminho dele)');
  run(w, 6, { ...far, rain: true }); assert.ok(w.birds.every(b => b.state === 'gone'), 'na chuva também');
});
test('besouros: andam, páram, desviam de tronco e de fora da mata, correm do jogador e nunca entram em árvore (5 min de jogo)', () => {
  const w = Fa.create(L, F); let moved = 0; const start = w.beetles.map(e => [e.x, e.y]);
  for (let t = 0; t < 300; t += .05) {
    Fa.update(w, .05, far);
    for (const e of w.beetles) { const tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS); assert.ok(Number.isFinite(e.x + e.y + e.ang) && !solid(tx, ty) && F.zoneAt(tx, ty) === e.zone && !F.isBorder(tx, ty), e.k + ' em ' + tx + ',' + ty); }
  }
  w.beetles.forEach((e, i) => { if (Math.hypot(e.x - start[i][0], e.y - start[i][1]) > 20) moved++; }); assert.ok(moved >= w.beetles.length * .6, 'a maioria se mexeu: ' + moved);
  const e = w.beetles[0]; e.state = 'walk'; e.fleeT = 0;
  Fa.update(w, .05, { px: e.x + 30, py: e.y, day: true, rain: false, blocked: solid }); assert.ok(e.fleeT > 1, 'o jogador perto faz o besouro correr');
});
test('formigas saúva: 6 formigueiros (3 por mata), 2 trilhas cada, em linha livre de tronco até o PÉ de uma árvore comum (nunca embaúba); a fila vai e volta carregando folha', () => {
  const w = Fa.create(L, F), emb = new Set(L.embaubas.map(e => key(e[0], e[1])));
  assert.strictEqual(w.nests.length, 6); assert.strictEqual(w.trails.length, 12);
  for (const z of ['norte', 'sul']) assert.strictEqual(w.nests.filter(n => n.zone === z).length, 3);
  for (const tr of w.trails) {
    assert.ok(tr.len > 140 && tr.len < 460 && tr.ants.length === Fa.ANT.perTrail, 'trilha ' + tr.len); assert.ok(!emb.has(key(tr.tx, tr.ty)), 'a saúva não vai na embaúba (Azteca manda lá)');
    for (let i = 1; i < tr.pts.length; i++) { const [ax, ay] = tr.pts[i - 1], [bx, by] = tr.pts[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (let k = 0; k < n; k++) { const cx = Math.floor((ax + (bx - ax) * k / n) / TS), cy = Math.floor((ay + (by - ay) * k / n) / TS); assert.ok(!solid(cx, cy) || (cx === tr.tx && cy === tr.ty), 'trilha atravessa tronco em ' + cx + ',' + cy); } }
    const e = tr.pts[tr.pts.length - 1]; assert.strictEqual([Math.floor(e[0] / TS), Math.floor(e[1] / TS) - 1].join(), [tr.tx, tr.ty].join(), 'termina no pé da árvore');
  }
  run(w, 120, far);
  for (const tr of w.trails) for (const a of tr.ants) { assert.ok(a.u >= 0 && a.u <= tr.len); assert.strictEqual(a.carry, a.v < 0, 'só volta carregando'); const p = Fa.antAt(tr, a); assert.ok(Number.isFinite(p.x + p.y + p.ang)); }
  assert.ok(w.trails.every(tr => tr.ants.some(a => a.v > 0) && tr.ants.some(a => a.v < 0)), 'a fila tem os dois sentidos');
});
test('formiga Azteca: sobe e desce o tronco da embaúba (f entre 0 e 1, os dois sentidos, fases diferentes)', () => {
  const dirs = new Set(), fs = new Set();
  for (let t = 0; t < 60; t += .5) for (let k = 0; k < Fa.AZTECA.perTree; k++) { const a = Fa.aztecaAt(500, k, t); assert.ok(a.f >= 0 && a.f <= 1 && Number.isFinite(a.off)); dirs.add(a.dir); if (t === 10) fs.add(a.f.toFixed(2)); }
  assert.deepStrictEqual([...dirs].sort(), [-1, 1]); assert.ok(fs.size >= 5, 'cada formiga em um ponto');
  assert.notStrictEqual(Fa.aztecaAt(500, 0, 3).f, Fa.aztecaAt(777, 0, 3).f, 'cada árvore com a sua fase');
});
test('a lógica da fauna é barata: < 0,5 ms por atualização com o jogador andando no meio da mata (a 60 fps o quadro tem 16,7 ms)', () => {
  const w = Fa.create(L, F), ctx = { px: 30 * TS, py: -10 * TS, day: true, rain: false, blocked: solid };
  for (let i = 0; i < 2000; i++) Fa.update(w, .05, ctx);
  const N = 20000, t0 = process.hrtime.bigint(); for (let i = 0; i < N; i++) { ctx.px = 30 * TS + Math.sin(i / 200) * 400; Fa.update(w, .05, ctx); if ((i & 63) === 0) Fa.drain(w); } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
  assert.ok(ms < .5, ms.toFixed(4) + ' ms');
});
