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
test('população: 8 espécies de pássaro, 4 de besouro, os mesmos números nas duas matas; nenhum pássaro sem poleiro', () => {
  const w = Fa.create(L, F);
  assert.strictEqual(Object.keys(Fa.BIRDS).length, 8); assert.strictEqual(Object.keys(Fa.BEETLES).length, 4);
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
      else if (k === 'margem') assert.ok(p.h >= 26 && p.h <= 36 && !solid(p.tx, p.ty) && !F.inWater(p.tx, p.ty), 'margem: ' + p.tx + ',' + p.ty);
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
  assert.ok(w.events.some(e => e.t === 'call') && w.events.every(e => ['call', 'alarm', 'q'].includes(e.t)));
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

/* ============================ queixadas ============================ */
const Q = Fa.Q, QZ = Fa.QUEIXADA, ROWS = QZ.actions.flatMap(a => QZ.dirs.map(d => a + '_' + d));
const dmin = (h, px, py) => Math.min(...h.members.map(m => Math.hypot(m.x - px, m.y - py)));
const standable = (w, h, m) => { const tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS); return !solid(tx, ty) && F.zoneAt(tx, ty) === h.zone && !F.isBorder(tx, ty); };
const playerAt = (h, dist) => {                                        // um ponto cuja distância ao bicho MAIS PERTO do bando é `dist`, vindo de fora da clareira
  const m0 = h.members[0]; let cx = 0, cy = 0; for (const m of h.members) { cx += m.x; cy += m.y; } cx /= h.members.length; cy /= h.members.length;
  const L2 = Math.hypot(m0.x - cx, m0.y - cy) || 1, ux = (m0.x - cx) / L2 || 1, uy = (m0.y - cy) / L2;
  for (let s = 0; s < 900; s += 4) { const px = m0.x + ux * s, py = m0.y + uy * s; if (dmin(h, px, py) >= dist) return [px, py]; }
};
const day = { px: -9999, py: -9999, day: true, rain: false, night: false, blocked: solid };

test('queixadas: um bando de 6 (2 filhotes) em cada clareira dos queixadas (norte e sul), em tiles livres e dentro da área do bando; uma despensa por acuri', () => {
  const w = Fa.create(L, F); assert.strictEqual(w.herds.length, 2); assert.strictEqual(w.queixadas.length, 12); assert.strictEqual(w.acuri.length, L.acuris.length);
  for (const h of w.herds) {
    assert.strictEqual(h.clearing.habitat, 'queixada'); assert.strictEqual(h.members.length, Q.size); assert.strictEqual(h.members.filter(m => m.young).length, Q.young);
    for (const m of h.members) { assert.ok(standable(w, h, m) && m.x > h.rect.x0 && m.x < h.rect.x1 && m.y > h.rect.y0 && m.y < h.rect.y1, 'nasceu fora: ' + m.x + ',' + m.y); assert.ok(m.size === (m.young ? .78 : 1)); assert.ok(!solid(Math.floor(m.bed.x / TS), Math.floor(m.bed.y / TS)), 'cama em tronco'); }
  }
  assert.deepStrictEqual(w.herds.map(h => h.zone).sort(), ['norte', 'sul']); assert.ok(w.acuri.every(a => a.fallen === 3));
});
test('queixadas calmos (10 min, jogador longe): andam, ficam juntos, nunca entram em tronco nem saem da mata, e COMEM o fruto caído das acuris (que se repõe devagar)', () => {
  const w = Fa.create(L, F), ev = []; let moved = 0; const start = w.queixadas.map(m => [m.x, m.y]), acts = new Set();
  for (let t = 0; t < 600; t += .05) {
    Fa.update(w, .05, day); for (const e of Fa.drain(w)) if (e.t === 'q') ev.push(e.kind);
    for (const h of w.herds) for (const m of h.members) { assert.ok(Number.isFinite(m.x + m.y + m.ang) && standable(w, h, m), 'queixada em lugar inválido: ' + m.x + ',' + m.y); acts.add(m.act); }
    for (const a of w.acuri) assert.ok(a.fallen >= 0 && a.fallen <= Q.maxFallen);
  }
  w.queixadas.forEach((m, i) => { if (Math.hypot(m.x - start[i][0], m.y - start[i][1]) > 40) moved++; });
  assert.ok(moved >= 8, 'a maioria se mexeu: ' + moved); assert.ok(acts.has('walk') && acts.has('idle') && acts.has('eat') && !acts.has('run') && !acts.has('sleep') && !acts.has('attack'), [...acts].join());
  assert.ok(ev.filter(k => k === 'eat').length >= 10 && ev.includes('grunt') && !ev.includes('squeal') && !ev.includes('clack'), 'eventos: ' + JSON.stringify(count(ev, k => k)));
  for (const h of w.herds) { let cx = 0, cy = 0; for (const m of h.members) { cx += m.x; cy += m.y; } cx /= Q.size; cy /= Q.size; assert.ok(h.members.filter(m => Math.hypot(m.x - cx, m.y - cy) < 520).length >= 4 && h.members.every(m => m.x > h.rect.x0 && m.x < h.rect.x1 && m.y > h.rect.y0 && m.y < h.rect.y1), 'o bando ficou junto na sua área (mesmo com idas à água, um ou outro se afasta)'); }
});
test('alerta: o jogador a ~230 px pára o bando (encaram; 2 sentinelas estalam os dentes no quadro de ataque); depois de 9 s o bando se acostuma e volta ao normal', () => {
  const w = Fa.create(L, F), h = w.herds[0]; run(w, 2, day);
  const [px, py] = playerAt(h, 230), ctx = { ...day, px, py }, pos = h.members.map(m => [m.x, m.y]);
  assert.ok(dmin(h, px, py) > Q.flee && dmin(h, px, py) < Q.alert);
  Fa.update(w, .05, ctx); assert.strictEqual(h.mood, 'alert'); assert.ok(Fa.drain(w).some(e => e.t === 'q' && e.kind === 'clack'));
  assert.strictEqual(h.members.filter(m => m.guard).length, 2); assert.ok(h.members.filter(m => m.guard).every(m => m.act === 'attack' && !m.young) && h.members.filter(m => !m.guard).every(m => m.act === 'idle'));
  run(w, 3, ctx); h.members.forEach((m, i) => assert.ok(Math.hypot(m.x - pos[i][0], m.y - pos[i][1]) < 30, 'em alerta o bando fica parado')); assert.strictEqual(h.mood, 'alert');
  run(w, Q.patience + 1, ctx); assert.strictEqual(h.mood, 'calm', 'depois de um tempo se acostuma'); assert.ok(h.members.every(m => !m.guard && m.act !== 'attack'));
});
test('fuga: o jogador a < 165 px faz o bando todo correr para longe; sai da fuga quando ele se afasta; o outro bando nem liga', () => {
  const w = Fa.create(L, F), h = w.herds[0], other = w.herds[1]; run(w, 2, day);
  const [px, py] = playerAt(h, 110), ctx = { ...day, px, py }, d0 = h.members.reduce((s, m) => s + Math.hypot(m.x - px, m.y - py), 0);
  Fa.update(w, .05, ctx); assert.strictEqual(h.mood, 'flee'); assert.ok(Fa.drain(w).some(e => e.t === 'q' && e.kind === 'squeal')); assert.strictEqual(other.mood, 'calm');
  const seen = new Set(); for (let t = 0; t < 4; t += .05) { Fa.update(w, .05, ctx); h.members.forEach(m => { seen.add(m.act); assert.ok(standable(w, h, m)); }); }
  const d1 = h.members.reduce((s, m) => s + Math.hypot(m.x - px, m.y - py), 0); assert.ok(seen.has('run') && d1 > d0 + 6 * 60, 'fugiu: ' + Math.round(d0 / 6) + ' → ' + Math.round(d1 / 6));
  run(w, 8, day); assert.strictEqual(h.mood, 'calm', 'o jogador se foi: volta ao normal');
});
test('noite: o bando vai para as camas e dorme deitado (quadro "die" deitado); de dia acorda; o jogador muito perto acorda e assusta', () => {
  const w = Fa.create(L, F), h = w.herds[0], night = { ...day, night: true };
  run(w, 30, night); assert.strictEqual(h.mood, 'sleep'); assert.ok(h.members.every(m => m.act === 'sleep'), h.members.map(m => m.act).join());
  for (const m of h.members) { const f = Fa.queixadaFrame(m); assert.ok(/^die_(left|right)$/.test(f.row) && f.frame === QZ.lying, f.row); }
  const [px, py] = playerAt(h, 120); Fa.update(w, .05, { ...night, px, py }); assert.strictEqual(h.mood, 'sleep', 'a 120 px ainda dorme (só acorda MUITO perto)');
  const m0 = h.members[0]; Fa.update(w, .05, { ...night, px: m0.x + 40, py: m0.y }); assert.strictEqual(h.mood, 'flee');
  run(w, 8, day); assert.strictEqual(h.mood, 'calm'); assert.ok(h.members.every(m => m.act !== 'sleep'));
});
test('queixadaFrame: toda linha existe no sheet (ação_direção) e o quadro cabe nas 4 colunas, em qualquer estado, por 5 min de jogo com o jogador passando por perto', () => {
  const w = Fa.create(L, F), rowSet = new Set(ROWS), seen = new Set(), h = w.herds[0], ctx = { ...day };
  for (let t = 0; t < 300; t += .05) {
    ctx.night = t > 240; ctx.px = h.home.x + Math.sin(t / 7) * 500; ctx.py = h.home.y + 200 + Math.cos(t / 5) * 240; Fa.update(w, .05, ctx);
    for (const m of w.queixadas) { const f = Fa.queixadaFrame(m); assert.ok(rowSet.has(f.row) && Number.isInteger(f.frame) && f.frame >= 0 && f.frame < QZ.cols, f.row + '/' + f.frame); seen.add(f.row.split('_')[0]); }
  }
  assert.ok(['idle', 'walk', 'run', 'attack', 'die'].every(a => seen.has(a)), [...seen].join());
});
test('as constantes QUEIXADA batem com assets/animais/queixada/sheet.json e com o PNG (tamanho, grade, linhas, pegadas)', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'assets', 'animais', 'queixada'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8'));
  const b = fs.readFileSync(path.join(dir, 'sheet.png')); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG'); assert.strictEqual(b[25], 6, 'RGBA (fundo transparente)');
  assert.deepStrictEqual([b.readUInt32BE(16), b.readUInt32BE(20)], meta.size, 'tamanho do PNG == json'); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme');
  assert.deepStrictEqual(meta.cell, QZ.cell); assert.strictEqual(meta.columns, QZ.cols); assert.deepStrictEqual(meta.rows, ROWS); assert.deepStrictEqual(meta.footprintWidth, QZ.foot); assert.strictEqual(meta.bodyHeight, QZ.ref);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['sheet.json', 'sheet.png'], 'a pasta só tem o que o jogo usa');
});


/* ============================ água, pantera e a cadeia ============================ */
const PZ = Fa.PANTERA, PP = Fa.P, PROWS = PZ.actions.flatMap(a => PZ.dirs.map(d => a + '_' + d));
const night = { ...day, night: true, min: 22 * 60 }, evening = { ...day, min: 18 * 60 }, noon = { ...day, min: 12 * 60 };
const standP = (w, p) => { const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS); return !solid(tx, ty) && F.zoneAt(tx, ty) === p.zone && !F.isBorder(tx, ty); };
const collect = (w, secs, ctx, f) => { const ev = []; for (let t = 0; t < secs; t += .05) { Fa.update(w, .05, ctx); for (const e of Fa.drain(w)) ev.push(e); if (f) f(t); } return ev; };

test('água: cada mata tem margens para beber (dentro da mata, em terra livre, ao lado da água) e o martim-pescador mora nelas', () => {
  const w = Fa.create(L, F);
  for (const z of ['norte', 'sul']) {
    const banks = w.banks.filter(b => b.zone === z); assert.ok(banks.length >= 10, z + ' ' + banks.length);
    for (const b of banks) { assert.ok(!F.inWater(b.tx, b.ty) && !solid(b.tx, b.ty) && F.zoneAt(b.tx, b.ty) === z && !F.isBorder(b.tx, b.ty), 'margem inválida ' + b.tx + ',' + b.ty); assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => F.inWater(b.tx + dx, b.ty + dy)), 'margem sem água do lado'); }
    assert.ok(w.perch[z].margem.length >= 8 && w.birds.filter(b => b.sp === 'martim_pescador' && b.zone === z && b.perch && b.perch.kind === 'margem').length === 1, 'martim-pescador na margem de ' + z);
  }
  for (const wr of F.WATER) assert.ok(w.banks.some(b => b.water === wr.id) || wr.kind === 'corrego', 'a água ' + wr.id + ' tem margem');
});
test('os queixadas BEBEM: de tempos em tempos o bando vai a uma margem perto de casa, bebe e a sede zera (10 min)', () => {
  const w = Fa.create(L, F); let drinks = 0; const at = new Set();
  const ev = collect(w, 600, day, () => { for (const m of w.queixadas) if (m.act === 'drink') { const tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS); at.add([[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].some(([dx, dy]) => F.inWater(tx + dx, ty + dy)) ? 'junto da água' : 'LONGE: ' + tx + ',' + ty); } });
  drinks = ev.filter(e => e.t === 'q' && e.kind === 'drink').length; assert.ok(drinks >= 6, 'bebeu: ' + drinks); assert.deepStrictEqual([...at], ['junto da água']);
  assert.ok(w.queixadas.every(m => m.thirst < 400), 'ninguém ficou sem beber para sempre');
});
test('panteras: uma em cada mata, na clareira da onça; nascem NA TOCA (fora da vista) e só saem no horário (madrugada, entardecer e noite); de dia voltam à toca', () => {
  const w = Fa.create(L, F); assert.strictEqual(w.panthers.length, 2); assert.deepStrictEqual(w.panthers.map(p => p.clearing.habitat), ['onca', 'onca']); assert.deepStrictEqual(w.panthers.map(p => p.zone).sort(), ['norte', 'sul']);
  assert.ok(w.panthers.every(p => p.act === 'den' && p.al === 0 && standP(w, p)));
  run(w, 5, noon); assert.ok(w.panthers.every(p => p.act === 'den'), 'ao meio-dia ficam na toca');
  run(w, 5, { ...day }); assert.ok(w.panthers.every(p => p.act === 'den'), 'sem relógio (ctx.min) ficam na toca');
  run(w, 4, evening); assert.ok(w.panthers.every(p => p.act !== 'den' && p.al > .9), 'ao entardecer saem');
  run(w, 3, { ...day, min: 10 * 60 }); assert.ok(w.panthers.every(p => p.act === 'den'), 'de manhã tarde voltam para a toca (somem)');
  const f = { 6: 1 }; void f;
});
test('panteras: patrulham, bebem (margem + sede zerada) e nunca entram em tronco nem saem da mata (10 min de noite, jogador longe)', () => {
  const w = Fa.create(L, F), acts = new Set(); let moved = 0; const start = w.panthers.map(p => [p.den.x, p.den.y]);
  const ev = collect(w, 600, night, () => w.panthers.forEach(p => { assert.ok(Number.isFinite(p.x + p.y + p.al) && standP(w, p), 'pantera em lugar inválido: ' + p.x + ',' + p.y); acts.add(p.act); }));
  w.panthers.forEach((p, i) => { if (Math.hypot(p.x - start[i][0], p.y - start[i][1]) > 150) moved++; });
  assert.ok(moved >= 1 && acts.has('walk') && acts.has('idle') && acts.has('drink'), [...acts].join() + ' mov ' + moved); assert.ok(ev.filter(e => e.t === 'p' && e.kind === 'drink').length >= 2, 'bebeu');
});
test('CAÇA: faminta, a pantera espreita o bando, dá o bote e abate; o queixada vira carcaça, a pantera come e se sacia; o bando foge dela e SE REPÕE sozinho', () => {
  const w = Fa.create(L, F), p = w.panthers[0], h = w.herds.find(x => x.zone === p.zone), old = PP.kill; PP.kill = 1;
  try {
    w.panthers.forEach(q => { if (q !== p) q.cd = 1e9; }); run(w, 3, evening); p.hunger = 100; p.cd = 0; p.thirst = 0; p.thirstMax = 1e9; const seen = new Set(), moods = new Set(), ev = []; let ate = false;
    for (let t = 0; t < 600 && !(ate && p.act !== 'eat'); t += .05) {
      Fa.update(w, .05, evening); for (const e of Fa.drain(w)) ev.push(e.kind); seen.add(p.act); moods.add(h.mood);
      if (p.act === 'eat') { ate = true; p.cd = 1e9; }                      // (só a primeira caça: depois de abater, nenhuma outra)
    }
    assert.ok(['stalk', 'chase', 'kill', 'eat'].every(a => seen.has(a)), [...seen].join()); assert.ok(ev.includes('roar') && ev.includes('squeal'), 'rugiu e o queixada guinchou');
    assert.strictEqual(h.members.length, Q.size - 1, 'o bando perdeu um'); assert.strictEqual(w.carcasses.length, 1); const c = w.carcasses[0]; assert.ok(c.act === 'dead' && /^die_(left|right)$/.test(Fa.queixadaFrame(c).row), 'carcaça deitada');
    assert.ok(moods.has('flee') || moods.has('alert'), 'o bando reagiu à pantera: ' + [...moods].join());
    assert.strictEqual(p.hunger, 0, 'a pantera se saciou'); assert.ok(p.thirst >= 40, 'e deu sede');
    PP.kill = old; w.panthers.forEach(q => { q.hunger = 0; q.cd = 1e9; });
    run(w, PP.carcass + 5, night); assert.strictEqual(w.carcasses.length, 0, 'a carcaça some depois de um tempo');
    run(w, PP.birth * 2 + 10, night); assert.strictEqual(h.members.length, Q.size, 'o bando se repôs (nasceram filhotes)'); assert.ok(h.members.filter(m => m.young).length >= Q.young);
  } finally { PP.kill = old; }
});
test('caça: se o bote falha, a presa escapa, a pantera descansa e não repete na hora; só caça com o bando de 3 ou mais', () => {
  const w = Fa.create(L, F), p = w.panthers[0], h = w.herds.find(x => x.zone === p.zone), old = PP.kill; PP.kill = 0;
  try {
    run(w, 3, evening); p.hunger = 100; p.cd = 0; p.thirst = 0; const ev = collect(w, 200, evening, () => { p.thirst = 0; });
    assert.ok(ev.some(e => e.kind === 'miss'), 'errou o bote'); assert.strictEqual(h.members.length, Q.size, 'ninguém morreu'); assert.strictEqual(w.carcasses.length, 0); assert.ok(p.cd > 0 || p.act !== 'stalk');
    h.members.splice(0, h.members.length - 2); p.hunger = 100; p.cd = 0; const before = p.act; collect(w, 30, evening, () => { p.thirst = 0; }); assert.ok(p.act !== 'stalk' && p.act !== 'chase', 'com 2 queixadas não caça: ' + before + ' → ' + p.act);
  } finally { PP.kill = old; }
});
test('a pantera e o jogador: rosna a ~230 px (e se afasta andando), corre a < 150 px; de dia ninguém a vê; tudo some com o jogador longe', () => {
  const w = Fa.create(L, F), p = w.panthers[0]; run(w, 3, evening); p.cd = 1e9; p.act = 'idle'; p.t = 100;
  Fa.update(w, .05, { ...evening, px: p.x + 230, py: p.y }); assert.strictEqual(p.act, 'snarl'); assert.ok(Fa.drain(w).some(e => e.t === 'p' && e.kind === 'growl')); assert.strictEqual(Fa.pantherFrame(p).row.startsWith('attack_'), true);
  run(w, 3, { ...evening, px: p.x + 230, py: p.y }); assert.ok(p.act === 'walk' && p.leaving, 'depois do rosnado se afasta andando: ' + p.act);
  Fa.update(w, .05, { ...evening, px: p.x + 100, py: p.y }); assert.strictEqual(p.act, 'flee'); const d0 = Math.hypot(p.x - (p.x + 100), 0);
  const px = p.x + 100, py = p.y; run(w, 3, { ...evening, px, py }); assert.ok(Math.hypot(p.x - px, p.y - py) > d0 + 150 && standP(w, p), 'fugiu: ' + Math.round(Math.hypot(p.x - px, p.y - py)));
});
test('o bando de queixadas foge da pantera (como foge do jogador) mesmo de dia, e as aves por perto levantam voo', () => {
  const w = Fa.create(L, F), p = w.panthers[0], h = w.herds.find(x => x.zone === p.zone); run(w, 3, evening);
  p.act = 'stalk'; p.target = h.members[0]; p.x = h.members[0].x + 140; p.y = h.members[0].y; p.cd = 1e9; Fa.update(w, .05, { ...evening, px: -9999, py: -9999 });
  assert.strictEqual(h.mood, 'flee', 'a 140 px da pantera o bando foge'); assert.ok(Fa.drain(w).some(e => e.t === 'q' && e.kind === 'squeal'));
  const w2 = Fa.create(L, F), p2 = w2.panthers[0], b = w2.birds.find(x => x.zone === p2.zone && x.state === 'perch'); run(w2, 3, evening);
  p2.act = 'walk'; p2.al = 1; p2.x = b.x + 60; p2.y = b.y; p2.goal = { x: p2.x, y: p2.y }; Fa.update(w2, .05, { ...evening, px: -9999, py: -9999 }); assert.strictEqual(b.state, 'fly', 'a ave levantou voo');
});
test('pantherFrame: toda linha existe no sheet, o quadro cabe nos quadros da ação e o brilho (idle/attack = quadro 0)', () => {
  const w = Fa.create(L, F), rowSet = new Set(PROWS), seen = new Set(); run(w, 3, evening);
  for (let t = 0; t < 240; t += .05) {
    const h = w.herds[0]; Fa.update(w, .05, { ...evening, px: h.home.x + Math.sin(t / 6) * 600, py: h.home.y + 250 + Math.cos(t / 4) * 300 });
    for (const p of w.panthers) { const f = Fa.pantherFrame(p), act = f.row.split('_')[0]; assert.ok(rowSet.has(f.row) && f.frame >= 0 && f.frame < PZ.frames[act], f.row + '/' + f.frame); seen.add(act); }
    if (t === 120) w.panthers.forEach(p => { p.hunger = 100; p.cd = 0; });
  }
  assert.ok(['idle', 'walk'].every(a => seen.has(a)), [...seen].join());
});
test('as constantes PANTERA batem com assets/animais/pantera/sheet.json e com o PNG (tamanho, grade, linhas, quadros, pegadas)', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'assets', 'animais', 'pantera'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8'));
  const b = fs.readFileSync(path.join(dir, 'sheet.png')); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG'); assert.strictEqual(b[25], 6, 'RGBA');
  assert.deepStrictEqual([b.readUInt32BE(16), b.readUInt32BE(20)], meta.size); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme');
  assert.deepStrictEqual(meta.cell, PZ.cell); assert.strictEqual(meta.columns, PZ.cols); assert.deepStrictEqual(meta.rows, PROWS); assert.deepStrictEqual(meta.footprintWidth, PZ.foot); assert.strictEqual(meta.bodyHeight, PZ.ref);
  assert.deepStrictEqual(Object.fromEntries(PZ.actions.map(a => [a, meta.frames[a + '_right']])), PZ.frames); for (const r of PROWS) assert.strictEqual(meta.frames[r], PZ.frames[r.split('_')[0]], r);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['sheet.json', 'sheet.png']);
});
test('com as panteras caçando (busca de caminho) a lógica continua barata: < 0,6 ms por atualização', () => {
  const w = Fa.create(L, F), ctx = { ...evening, px: 30 * TS, py: -4 * TS };
  for (let i = 0; i < 600; i++) Fa.update(w, .05, ctx); w.panthers.forEach(p => { p.hunger = 100; p.cd = 0; });
  const N = 12000, t0 = process.hrtime.bigint(); for (let i = 0; i < N; i++) { ctx.px = 30 * TS + Math.sin(i / 300) * 700; ctx.min = i % 6000 < 4500 ? 18 * 60 : 20 * 60; Fa.update(w, .05, ctx); if ((i & 63) === 0) { Fa.drain(w); w.panthers.forEach(p => { if (p.hunger < 60) p.hunger = 100; }); } }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N; assert.ok(ms < .6, ms.toFixed(4) + ' ms');
});
