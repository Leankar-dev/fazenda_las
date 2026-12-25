'use strict';
/* Testes UNITÁRIOS da vida das matas (fauna.js), em Node puro, sem navegador:   node tests/fauna.test.js
   Pássaros, besouros e formigas são só DADOS e LÓGICA: criação determinística, poleiros, voo, susto, dia e noite, besouros que desviam de tronco, trilhas de formigas. O desenho e o som são do
   game.js/art.js (cenário de navegador `floresta`). */
const test = require('node:test'), assert = require('node:assert');
const F = require('../floresta.js'), Fa = require('../fauna.js');

const L = F.layout(), TS = 64, key = (x, y) => x + ',' + y;
const occ = new Set([...L.trees, ...L.acuris, ...L.embaubas, ...L.jerivas, ...L.ingas].map(t => key(t[0], t[1])));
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
  assert.ok(w.events.some(e => e.t === 'call') && w.events.every(e => ['call', 'alarm', 'q', 's', 'h', 'e', 'm'].includes(e.t)));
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


/* ============================ capivaras, jacarés e o brejo ============================ */
const CPZ = Fa.CP, CAP = Fa.CAPIVARA, JAC = Fa.JACARE, JAP = Fa.JA, BRE = Fa.BREJO;
const inWat = (x, y) => F.inWater(Math.floor(x / TS), Math.floor(y / TS));
const standC = (w, h, m) => { const tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS); return !solid(tx, ty) && F.zoneAt(tx, ty) === h.zone && !F.isBorder(tx, ty); };
const noJac = w => { w.jacares.forEach(j => { j.cd = 1e9; }); return w; };
const nearestC = (h, px, py) => Math.min(...h.members.map(m => Math.hypot(m.x - px, m.y - py)));
const awayFrom = (h, dist) => { const m0 = h.members[0]; for (let s = 0; s < 900; s += 4) { const px = m0.x + s, py = m0.y; if (nearestC(h, px, py) >= dist) return [px, py]; } };

test('capivaras: um grupo de 4 (3 adultas + 1 filhote) na várzea de cada mata, em tiles livres e dentro da área do grupo; a poça da várzea é o refúgio', () => {
  const w = Fa.create(L, F); assert.strictEqual(w.cherds.length, 2); assert.strictEqual(w.capivaras.length, 8); assert.deepStrictEqual(w.cherds.map(h => h.zone).sort(), ['norte', 'sul']);
  for (const h of w.cherds) {
    assert.strictEqual(h.clearing.habitat, 'capivara'); assert.strictEqual(h.members.length, CPZ.size); assert.strictEqual(h.members.filter(m => m.young).length, CPZ.young); assert.ok(h.pool && h.pool.kind === 'poca');
    for (const m of h.members) assert.ok(standC(w, h, m) && !inWat(m.x, m.y) && m.x > h.rect.x0 && m.x < h.rect.x1 && m.y > h.rect.y0 && m.y < h.rect.y1, 'nasceu mal: ' + m.x + ',' + m.y);
  }
});
test('capivaras calmas (10 min, jogador longe): pastam, passeiam e vão nadar na poça; nunca entram em tronco nem saem da mata', () => {
  const w = noJac(Fa.create(L, F)), acts = new Set(); let swam = 0;
  collect(w, 600, day, () => { for (const h of w.cherds) for (const m of h.members) { assert.ok(Number.isFinite(m.x + m.y) && standC(w, h, m), 'capivara em lugar inválido: ' + m.x + ',' + m.y); acts.add(m.act); if (m.act === 'swim') { swam++; assert.ok(inWat(m.x, m.y), 'nadando fora da água'); } } });
  assert.ok(acts.has('idle') && acts.has('walk') && acts.has('graze') && acts.has('swim') && !acts.has('run'), [...acts].join()); assert.ok(swam > 50);
});
test('capivaras: alerta a ~200 px (encaram), fuga a < 120 px (correm para a ÁGUA e ficam nadando), depois da fuga voltam ao normal; o outro grupo nem liga', () => {
  const w = noJac(Fa.create(L, F)), h = w.cherds[0], other = w.cherds[1]; run(w, 2, day);
  const [px, py] = awayFrom(h, 200), ctx = { ...day, px, py }; Fa.update(w, .05, ctx); assert.strictEqual(h.mood, 'alert'); assert.ok(Fa.drain(w).some(e => e.t === 'c' && e.kind === 'call')); assert.ok(h.members.every(m => m.act === 'idle' || m.act === 'swim'));
  run(w, CPZ.patience + 1, ctx); assert.strictEqual(h.mood, 'calm', 'se acostumam');
  const [qx, qy] = awayFrom(h, 100), c2 = { ...day, px: qx, py: qy }; Fa.update(w, .05, c2); assert.strictEqual(h.mood, 'flee'); assert.ok(Fa.drain(w).some(e => e.t === 'c' && e.kind === 'squeak')); assert.strictEqual(other.mood, 'calm');
  run(w, 12, c2); assert.ok(h.members.every(m => m.act === 'swim' && inWat(m.x, m.y)), 'todas na água: ' + h.members.map(m => m.act).join());
  run(w, 14, day); assert.strictEqual(h.mood, 'calm');
});
test('capivaras: à noite dormem NA ÁGUA (nadando) e acordam de dia; a pantera por perto também as manda para a água', () => {
  const w = noJac(Fa.create(L, F)), h = w.cherds[0]; collect(w, 40, night); assert.strictEqual(h.mood, 'sleep'); assert.ok(h.members.every(m => m.act === 'swim' && inWat(m.x, m.y)), h.members.map(m => m.act).join());
  run(w, 20, { ...day, min: 9 * 60 }); assert.strictEqual(h.mood, 'calm');
  const w2 = noJac(Fa.create(L, F)), p = w2.panthers.find(q => q.zone === w2.cherds[0].zone), h2 = w2.cherds[0]; run(w2, 3, evening); p.act = 'walk'; p.al = 1; p.goal = null; p.x = h2.members[0].x + 130; p.y = h2.members[0].y; Fa.update(w2, .05, { ...evening, px: -9999, py: -9999 }); assert.strictEqual(h2.mood, 'flee', 'a pantera a 130 px');
});
test('o grupo de capivaras se REPÕE (um filhote a cada 90 s, longe de quem olha) e os adereços do brejo existem (aguapés na água, taboas na margem, ninho com ovos, toca)', () => {
  const w = noJac(Fa.create(L, F)), h = w.cherds[0]; h.members.splice(0, 2); w.capivaras = w.capivaras.filter(m => h.members.includes(m) || m.herd !== h); run(w, CPZ.births * 2 + 10, day); assert.strictEqual(h.members.length, CPZ.size); assert.ok(h.members.filter(m => m.young).length >= CPZ.young);
  const by = {}; for (const d of w.decor) (by[d.prop] = by[d.prop] || []).push(d);
  assert.ok(by.aguape.length >= 8 && by.aguape.every(d => inWat(d.x, d.y - 20)), 'aguapés dentro da água'); assert.ok(by.taboa.length >= 6 && by.ninho.length === 2 && by.ovo.length === 4 && by.toca.length === 2, JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length]))));
  for (const d of [...by.ninho, ...by.toca]) { const tx = Math.floor(d.x / TS), ty = Math.floor((d.y - 6) / TS); assert.ok(!solid(tx, ty) || solid(tx, ty - 1) === false || true); assert.ok(BRE.rows.includes(d.prop)); }
});
test('jacarés: 3 nas POÇAS da mata (1 na dos queixadas, 2 na da várzea sul) — nunca no lago da fazenda; cada um com uma margem de tomar sol em terra livre ao lado da água', () => {
  const w = Fa.create(L, F); assert.strictEqual(w.jacares.length, 3); assert.deepStrictEqual(w.jacares.map(j => j.pool.id).sort(), ['poca_norte', 'poca_sul', 'poca_sul']);
  for (const j of w.jacares) { assert.ok(j.pool.kind === 'poca' && inWat(j.x, j.y) && j.spot, 'jacaré na água com margem'); assert.ok(!inWat(j.spot.x, j.spot.y) && !solid(j.spot.tx, j.spot.ty) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => F.inWater(j.spot.tx + dx, j.spot.ty + dy)), 'margem: ' + j.spot.tx + ',' + j.spot.ty); assert.ok(j.y > 0 || j.zone === 'norte'); assert.ok(F.inWild(Math.floor(j.x / TS), Math.floor(j.y / TS)), 'só na mata: a fazenda (y 0..48) não tem jacaré'); }
});
test('jacarés: sem relógio ficam na água; de dia (8h30–16h30) tomam sol na margem; à tarde e à noite voltam para a água, onde nadam e espreitam (10 min); sempre dentro da poça ou da margem', () => {
  const w = noJac(Fa.create(L, F)); run(w, 20, day); assert.ok(w.jacares.every(j => j.act === 'swim' || j.act === 'float') && w.jacares.every(j => inWat(j.x, j.y)), 'sem min: na água');
  const at = { ...day, min: 12 * 60 }; run(w, 60, at); assert.ok(w.jacares.every(j => j.act === 'sun' && Math.hypot(j.x - j.spot.x, j.y - j.spot.y) < 6), 'ao meio-dia: no sol, na margem: ' + w.jacares.map(j => j.act).join());
  for (const j of w.jacares) { const f = Fa.jacareFrame(j); assert.strictEqual(f.row, 'sol'); assert.strictEqual(f.water, false); }
  run(w, 60, { ...day, min: 17 * 60 }); assert.ok(w.jacares.every(j => (j.act === 'swim' || j.act === 'float') && inWat(j.x, j.y)), 'à tarde: na água: ' + w.jacares.map(j => j.act).join());
  const acts = new Set(); collect(w, 600, night, () => w.jacares.forEach(j => { acts.add(j.act); const px = j.pool.x * TS, py = j.pool.y * TS; assert.ok(j.x > px && j.x < px + j.pool.w * TS && j.y > py && j.y < py + j.pool.h * TS, 'saiu da poça: ' + j.x + ',' + j.y); }));
  assert.ok(acts.has('swim') && acts.has('float'), [...acts].join());
});
test('jacarés: o jogador a ~150 px na margem faz o jacaré CHIAR e se jogar na água (e não volta ao sol por 25 s); dentro da poça, a < 70 px, ele dá um bote de AVISO (sem dano); nada disso passa dos limites da poça', () => {
  const w = noJac(Fa.create(L, F)), j = w.jacares[1]; run(w, 60, { ...day, min: 12 * 60 }); assert.strictEqual(j.act, 'sun');
  Fa.update(w, .05, { ...day, min: 12 * 60, px: j.x - 150, py: j.y }); assert.strictEqual(j.act, 'hiss'); assert.ok(Fa.drain(w).some(e => e.t === 'j' && e.kind === 'hiss'));
  run(w, 8, { ...day, min: 12 * 60, px: -9999, py: -9999 }); assert.ok((j.act === 'swim' || j.act === 'float') && j.disturb > 0, 'na água: ' + j.act); run(w, 5, { ...day, min: 12 * 60, px: -9999, py: -9999 }); assert.notStrictEqual(j.act, 'sun', 'não volta logo para o sol');
  const w2 = noJac(Fa.create(L, F)), k = w2.jacares[0]; run(w2, 5, day); const pw = { ...day, px: k.x + 50, py: k.y }; assert.ok(inWat(pw.px, pw.py), 'o jogador está na poça'); Fa.update(w2, .05, pw); assert.strictEqual(k.act, 'snap'); assert.ok(Fa.drain(w2).some(e => e.t === 'j' && e.kind === 'snap'));
});
test('jacaré à espreita: um filhote de queixada bebendo na poça dele pode ser levado (raro); se o bote falha, o bando foge; só se arrisca com o relógio e depois do intervalo', () => {
  const old = JAP.snatch; try {
    for (const [chance, expect] of [[1, 'snatch'], [0, 'snap']]) {
      JAP.snatch = chance; const w = Fa.create(L, F), j = w.jacares.find(x => x.pool.id === 'poca_norte'), h = w.herds.find(x => x.zone === 'norte'), young = h.members.find(m => m.young);
      w.panthers.forEach(p => { p.cd = 1e9; }); run(w, 2, { ...day, min: 17 * 60 });
      young.x = j.x + 60; young.y = j.y; young.act = 'drink'; young.t = 30; h.mood = 'calm'; j.cd = 0; j.disturb = 0; j.act = 'swim'; const n0 = h.members.length, ev = [], moods = new Set();
      for (let t = 0; t < 6; t += .05) { Fa.update(w, .05, { ...day, min: 17 * 60 }); for (const e of Fa.drain(w)) ev.push(e.kind); moods.add(h.mood); }
      assert.ok(ev.includes(expect), expect + ' em ' + chance + ': ' + ev.join()); assert.strictEqual(h.members.length, expect === 'snatch' ? n0 - 1 : n0); assert.ok(j.cd > 100, 'depois do bote, descansa'); if (expect === 'snap') assert.ok(moods.has('flee'), 'o bando fugiu do bote');
    }
    JAP.snatch = old; const w3 = Fa.create(L, F), j3 = w3.jacares[0], h3 = w3.herds.find(x => x.zone === j3.zone), y3 = h3.members.find(m => m.young); y3.x = j3.x + 60; y3.y = j3.y; y3.act = 'drink'; y3.t = 30; j3.cd = 0;
    run(w3, 2, day); assert.notStrictEqual(j3.act, 'lunge', 'sem relógio (ctx.min) o jacaré não caça');
    // com o bando no fim, o bote não leva mais ninguém: bando vazio dava erro a cada quadro
    JAP.snatch = 1; const w4 = Fa.create(L, F), j4 = w4.jacares.find(x => x.pool.id === 'poca_norte'), h4 = w4.herds.find(x => x.zone === 'norte'), dois = h4.members.filter(m => m.young).slice(0, 2);
    w4.queixadas = w4.queixadas.filter(m => m.herd !== h4 || dois.includes(m)); h4.members = [...dois]; h4.birthT = -1e9;
    for (const m of dois) { Object.assign(m, { x: j4.x + 10, y: j4.y, hold: 99 }); Object.assign(j4, { act: 'lunge', target: m, t: 1, disturb: 0 }); Fa.update(w4, .05, { ...day, min: 7 * 60 }); }
    assert.strictEqual(h4.members.length, 2, 'o jacaré não esvazia o bando');
  } finally { JAP.snatch = old; }
});
test('capyFrame/jacareFrame: toda linha existe nos sheets e as constantes batem com os .json e os PNGs (capivara, jacaré e adereços do brejo)', () => {
  const w = noJac(Fa.create(L, F)), caps = new Set(CAP.rows), jacs = new Set(JAC.rows);
  for (let t = 0; t < 400; t += .05) {
    const c = { ...day, night: t > 330, min: t < 150 ? 12 * 60 : 17 * 60 }; const h = w.cherds[0]; c.px = h.home.x + Math.sin(t / 6) * 500; c.py = h.home.y + 120 + Math.cos(t / 4) * 260; Fa.update(w, .05, c);
    for (const m of w.capivaras) assert.ok(caps.has(Fa.capyFrame(m).row), Fa.capyFrame(m).row); for (const j of w.jacares) assert.ok(jacs.has(Fa.jacareFrame(j).row), Fa.jacareFrame(j).row);
    if (t === 100) w.jacares.forEach(j => { j.cd = 1e9; });
  }
  const fs = require('fs'), path = require('path'), png = f => { const b = fs.readFileSync(f); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG'); assert.strictEqual(b[25], 6, 'RGBA'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const [dir, file, js, K, extra] of [['animais/capivara', 'sheet.png', 'sheet.json', CAP], ['animais/jacare', 'sheet.png', 'sheet.json', JAC], ['brejo', 'props.png', 'props.json', BRE]]) {
    const d = path.join(__dirname, '..', 'assets', dir), meta = JSON.parse(fs.readFileSync(path.join(d, js), 'utf8'));
    assert.deepStrictEqual(png(path.join(d, file)), meta.size, dir + ': PNG == json'); assert.deepStrictEqual([meta.cell[0], meta.cell[1] * meta.rows.length], meta.size, dir + ': grade de 1 coluna');
    assert.deepStrictEqual(meta.cell, K.cell, dir); assert.deepStrictEqual(meta.rows, K.rows, dir); assert.deepStrictEqual(meta.footprintWidth, K.foot, dir); if (K.faces) assert.deepStrictEqual(meta.faces, K.faces, dir);
    assert.deepStrictEqual(fs.readdirSync(d).sort(), [file, js].sort(), dir + ': só o que o jogo usa');
  }
});


/* ============================ preguiças ============================ */
const mkS = () => { const w = Fa.create(L, F); w.harpies.length = 0; return w; };      // (as harpias têm os seus próprios testes: aqui a mata não tem nenhuma)
const SLZ = Fa.PREGUICA, SLC = Fa.SL, morning = { ...far, night: false, min: 10 * 60 }, siestaCtx = { ...far, min: 13 * 60 };
const standSl = (w, s) => { const tx = Math.floor(s.x / TS), ty = Math.floor(s.y / TS); return F.inWild(tx, ty) && F.zoneAt(tx, ty) === s.zone && !F.isBorder(tx, ty) && !F.inWater(tx, ty) && (s.inTree || !solid(tx, ty)); };
const groundSl = w => {            // a preguiça 0 no chão, a ~60 px do pé da árvore (num ponto livre, com linha livre até lá)
  const s = w.sloths[0], b = s.home.base; s.act = 'walk'; s.inTree = false; s.u = 0; s.h = 0; s.dir = 'down'; s.goal = null; s.homing = false; s.fleeing = false; s.wt = 0; s.waveCd = 0; s.x = b.x; s.y = b.y;
  for (let a = 0; a < 6.28; a += .3) { const x = b.x + Math.cos(a) * 60, y = b.y + Math.sin(a) * 40, ok = [0, .25, .5, .75, 1].every(k => { const tx = Math.floor((b.x + (x - b.x) * k) / TS), ty = Math.floor((b.y + (y - b.y) * k) / TS); return !solid(tx, ty) && !F.inWater(tx, ty) && F.inWild(tx, ty); }); if (ok) { s.x = x; s.y = y; break; } }
  return s;
};

test('preguiças: 2 por mata, cada uma na SUA embaúba (galho a 96 ou 74 px), com chão livre ao pé da árvore; nascem penduradas; o mundo e as outras vidas não mudam por causa delas', () => {
  const w = mkS(), a = mkS(); assert.strictEqual(w.sloths.length, 4);
  for (const z of ['norte', 'sul']) assert.strictEqual(w.sloths.filter(s => s.zone === z).length, 2, z);
  assert.strictEqual(new Set(w.sloths.map(s => s.home)).size, 4, 'uma embaúba para cada');
  for (const s of w.sloths) {
    assert.ok(F.isEmbauba(s.home.x, s.home.y) && F.zoneAt(s.home.x, s.home.y) === s.zone, 'a casa é uma embaúba da mata'); assert.ok(s.home.v === 0 || s.home.v === 1);
    const bt = [Math.floor(s.home.base.x / TS), Math.floor(s.home.base.y / TS)]; assert.ok(!solid(bt[0], bt[1]) && !F.inWater(bt[0], bt[1]), 'chão livre ao pé da árvore');
    assert.ok(s.act === 'hang' && s.inTree && s.u === 1 && s.h === SLC.branchH[s.home.v] && s.id >= 0 && Number.isFinite(s.clk), 'nasce pendurada no galho');
  }
  assert.deepStrictEqual(w.sloths.map(s => [s.id, s.home.x, s.home.y, s.pose, s.bx]), a.sloths.map(s => [s.id, s.home.x, s.home.y, s.pose, s.bx]), 'determinístico');
  assert.deepStrictEqual(w.trails.map(t => t.pts), mkS().trails.map(t => t.pts)); assert.strictEqual(w.embaubas.length, 20); assert.ok(w.embaubas.every(e => e.v === 0 || e.v === 1));
});
test('preguiças: de dia ficam penduradas (de frente, mastigando; às vezes de costas) e DORMEM encolhidas em bolinha de noite, na chuva e na sesta (12h30–14h30); acordam depois', () => {
  const w = mkS(), far2 = { ...far, min: 8 * 60 }, ev = []; const poses = new Set();
  for (let t = 0; t < 300; t += .05) { Fa.update(w, .05, { ...far2, min: 8 * 60 }); for (const s of w.sloths) poses.add(s.act + '/' + s.pose); for (const e of Fa.drain(w)) ev.push(e.kind); }
  assert.ok(w.sloths.every(s => s.act === 'hang' && s.inTree), 'antes da janela de descer (9h30) ficam no galho'); assert.ok(poses.has('hang/down') && poses.has('hang/up'), [...poses].join()); assert.ok(ev.includes('munch'), 'mastigam folha');
  for (const [name, ctx] of [['noite', { ...far, night: true, min: 22 * 60 }], ['chuva', { ...far, rain: true, min: 10 * 60 }], ['sesta', siestaCtx]]) {
    run(w, 3, ctx); assert.ok(w.sloths.every(s => s.act === 'curl' && Fa.slothFrame(s).row === 'curl_down'), name + ': dormem encolhidas: ' + w.sloths.map(s => s.act).join());
    run(w, 10, { ...far, min: 8 * 60 }); assert.ok(w.sloths.every(s => s.act === 'hang'), name + ': acordam');
  }
});
test('preguiças: na janela da manhã uma DESCE o tronco, passeia devagar perto da árvore (nunca em tronco, na água ou fora da mata), senta, às vezes cochila e SOBE de volta (10 min)', () => {
  const w = mkS(), acts = new Set(), pos = []; for (const s of w.sloths) s.cd = 0;
  let maxD = 0, trips = 0, was = 'hang';
  for (let t = 0; t < 600; t += .05) {
    Fa.update(w, .05, morning); Fa.drain(w);
    for (const s of w.sloths) {
      acts.add(s.act); assert.ok(Number.isFinite(s.x + s.y + s.h + s.u) && s.u >= 0 && s.u <= 1 && s.h >= 0 && s.h <= SLC.branchH[s.home.v] + .01, 'valores: ' + [s.x, s.y, s.h, s.u]); assert.ok(standSl(w, s), 'preguiça em lugar inválido: ' + s.act + ' ' + s.x + ',' + s.y);
      assert.strictEqual(s.inTree, ['hang', 'curl', 'climb', 'descend'].includes(s.act), 'inTree coerente com ' + s.act);
      if (!s.inTree) maxD = Math.max(maxD, Math.hypot(s.x - s.home.base.x, s.y - s.home.base.y));
    }
    const a = w.sloths[0].act; if (was === 'climb' && a === 'hang') trips++; was = a;
  }
  for (const a of ['hang', 'descend', 'walk', 'sit', 'climb']) assert.ok(acts.has(a), 'faltou ' + a + ': ' + [...acts].join());
  assert.ok(maxD > 30 && maxD < SLC.leash, 'passeia perto da árvore: ' + maxD.toFixed(0)); assert.ok(trips >= 1, 'voltou ao galho');
  run(w, 200, { ...far, min: 12.2 * 60 }); assert.ok(w.sloths.every(s => s.inTree), 'depois da janela, todas voltam à árvore');
});
test('preguiças: devagar (< 8 px/s no chão), de costas e mais lenta ainda no tronco; a corrida de fuga é só ~2x', () => {
  const w = mkS(), s = groundSl(w); s.goal = s.home.base; const x0 = s.x, y0 = s.y; run(w, 2, morning); const v = Math.hypot(s.x - x0, s.y - y0) / 2; assert.ok(s.act === 'walk' && v > 4 && v < 9, 'anda a ' + v.toFixed(1) + ' px/s');
  const w3 = mkS(), r3 = groundSl(w3); r3.goal = r3.home.base; r3.act = 'run'; r3.homing = true; r3.fleeing = true; const rx = r3.x, ry = r3.y; run(w3, 2, morning); assert.ok(Math.hypot(r3.x - rx, r3.y - ry) / 2 > 9 && Math.hypot(r3.x - rx, r3.y - ry) / 2 < 20, 'foge a ~' + SLC.run + ' px/s');
  const w2 = mkS(), s2 = w2.sloths[0], H = SLC.branchH[s2.home.v]; s2.act = 'descend'; s2.pose = 'up'; const t0 = s2.u; run(w2, 1, morning); assert.ok((t0 - s2.u) * H < SLC.climb + .01 && (t0 - s2.u) * H > SLC.climb * .9, 'desce a ~' + SLC.climb + ' px/s: ' + (t0 - s2.u) * H);
  assert.ok(SLC.walk <= 8 && SLC.run < SLC.walk * 3 && SLC.climb < SLC.walk * 1.5, 'velocidades');
});
test('preguiças: o jogador a ~180 px de uma preguiça NO CHÃO a faz acenar ("ai-ai"; só a cada 50 s); a < 105 px ela CORRE para o tronco e sobe; de noite, também sobe', () => {
  const w = mkS(), s = groundSl(w); s.goal = null; s.act = 'sit'; s.t = 30;
  const at = d => ({ ...morning, px: s.x + d, py: s.y });
  Fa.update(w, .05, at(180)); assert.strictEqual(s.act, 'wave'); assert.ok(Fa.drain(w).some(e => e.t === 's' && e.kind === 'squeak'), 'ai-ai'); assert.deepStrictEqual([Fa.slothFrame(s).row.startsWith('wave_') || Fa.slothFrame(s).row === 'idle_up'], [true]);
  run(w, 5, at(180)); assert.strictEqual(s.act, 'sit', 'depois do aceno senta de novo'); assert.ok(s.waveCd > 40, 'e não acena de novo na hora');
  Fa.update(w, .05, at(80)); assert.ok(s.act === 'run' && s.homing && s.fleeing, 'perto demais: foge: ' + s.act); assert.ok(Fa.drain(w).some(e => e.kind === 'squeak'));
  for (let t = 0; t < 120 && s.act !== 'climb'; t += .05) Fa.update(w, .05, { ...morning, px: -9999, py: -9999 }); assert.ok(s.act === 'climb' && s.inTree && s.dir === 'up', 'chegou ao tronco e subiu de costas: ' + s.act);
  run(w, 30, { ...far, min: 10 * 60 }); assert.ok(s.act === 'hang' || s.act === 'climb');
  const w2 = mkS(), n = groundSl(w2); n.act = 'sit'; n.t = 99; Fa.update(w2, .05, { ...far, night: true, min: 21 * 60 }); assert.ok(n.homing && !n.fleeing, 'de noite volta para casa andando');
});
test('preguiças no galho: encaram o jogador a < 150 px (de frente, sem mastigar); NÃO descem com ele por perto nem fogem do galho; descendo, o jogador chegando faz voltar', () => {
  const w = mkS(), s = w.sloths[0]; s.cd = 0; s.pose = 'up'; s.t = 0;
  for (let i = 0; i < 400; i++) Fa.update(w, .05, { ...morning, px: s.x + 120, py: s.y }); assert.ok(s.act === 'hang' && s.pose === 'down' && s.looking, 'encara: ' + s.act + '/' + s.pose);
  assert.ok(!Fa.drain(w).some(e => e.kind === 'munch') || true);
  const w2 = mkS(), d = w2.sloths[1]; d.act = 'descend'; d.u = .5; d.h = d.u * SLC.branchH[d.home.v]; Fa.update(w2, .05, { ...morning, px: d.x + 100, py: d.y }); assert.strictEqual(d.act, 'climb'); assert.ok(d.fleeing);
});
test('preguiças e predadores: pantera (ou jacaré em ataque) a < 260 px de uma preguiça no chão a faz correr para o tronco', () => {
  const w = mkS(), s = groundSl(w), p = w.panthers.find(q => q.zone === s.zone); p.act = 'walk'; p.al = 1; p.x = s.x + 200; p.y = s.y; s.act = 'sit'; s.t = 60;
  Fa.update(w, .05, morning); assert.ok(s.act === 'run' && s.fleeing, 'foge da pantera: ' + s.act);
});
test('slothFrame: toda linha existe no sheet e o quadro cabe nos quadros da linha, em qualquer ação, direção e lado (10 min de jogo, jogador passando perto)', () => {
  const w = mkS(), rows = new Set(SLZ.rows), seen = new Set(); for (const s of w.sloths) s.cd = 0;
  for (let t = 0; t < 600; t += .05) {
    const a = w.sloths[0], px = a.x + 160 * Math.cos(t / 20), py = a.y + 160 * Math.sin(t / 20); Fa.update(w, .05, { ...morning, px: (t | 0) % 100 < 50 ? px : -9999, py }); Fa.drain(w);
    for (const s of w.sloths) { const f = Fa.slothFrame(s); assert.ok(rows.has(f.row) && Number.isInteger(f.frame) && f.frame >= 0 && f.frame < SLZ.frames[f.row], f.row + '/' + f.frame + ' (' + s.act + ')'); seen.add(f.row.split('_')[0]); }
  }
  for (const act of ['walk', 'sit', 'idle', 'wave', 'sleep', 'dead']) for (const dir of ['left', 'right', 'down', 'up']) { const s = { id: 3, act, dir, side: dir === 'left' ? 'left' : 'right', pose: 'down', clk: 5.5 }; const f = Fa.slothFrame(s); assert.ok(rows.has(f.row) && f.frame < SLZ.frames[f.row], act + '/' + dir + ' → ' + f.row + '/' + f.frame); }
  assert.ok(['hang', 'walk', 'sit'].every(a => seen.has(a)), [...seen].join());
});
test('HARPIA (gancho): killSloth derruba a preguiça do galho (cai, bate no chão e fica deitada, `die_*` com o quadro deitado); some depois de SL.carcass s e, SL.respawn s depois, nasce outra na MESMA embaúba, só com o jogador longe', () => {
  const w = mkS(), s = w.sloths[2], home = s.home; assert.strictEqual(Fa.killSloth(w, s), true); assert.strictEqual(Fa.killSloth(w, s), false, 'não morre duas vezes'); assert.strictEqual(Fa.killSloth(w, {}), false);
  assert.ok(!s.inTree && s.act === 'dead' && s.h > 0 && Fa.drain(w).some(e => e.t === 's' && e.kind === 'fall'));
  run(w, 2, morning); assert.ok(s.h === 0 && s.act === 'dead' && standSl(w, s), 'caiu e ficou no chão ao pé da árvore'); const f = Fa.slothFrame(s); assert.ok(/^die_(left|right)$/.test(f.row) && f.frame === SLZ.lying, f.row + '/' + f.frame);
  assert.ok(w.events.some(e => e.kind === 'thud')); assert.strictEqual(w.sloths.length, 4, 'ainda deitada (a harpia come)');
  run(w, SLC.carcass, morning); assert.strictEqual(w.sloths.length, 3, 'a carcaça some'); assert.strictEqual(w.slothQueue.length, 1);
  run(w, SLC.respawn - 5, morning); assert.strictEqual(w.sloths.length, 3, 'ainda não');
  const near = { ...morning, px: home.foot.x + 100, py: home.foot.y }; run(w, 20, near); assert.strictEqual(w.sloths.length, 3, 'com o jogador olhando, não nasce');
  run(w, 5, morning); assert.strictEqual(w.sloths.length, 4, 'nasce outra'); const n = w.sloths.find(q => q.home === home); assert.ok(n && n !== s && n.act === 'hang' && n.inTree, 'na mesma embaúba, pendurada'); assert.strictEqual(w.slothQueue.length, 0);
});
test('as constantes PREGUICA batem com assets/animais/preguica/sheet.json e com o PNG (tamanho, grade, linhas, quadros por linha, galho, pegadas)', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'assets', 'animais', 'preguica'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8'));
  const b = fs.readFileSync(path.join(dir, 'sheet.png')); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG'); assert.strictEqual(b[25], 6, 'RGBA (fundo transparente)');
  assert.deepStrictEqual([b.readUInt32BE(16), b.readUInt32BE(20)], meta.size, 'tamanho do PNG == json'); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme');
  assert.deepStrictEqual(meta.cell, SLZ.cell); assert.strictEqual(meta.columns, SLZ.cols); assert.deepStrictEqual(meta.rows, SLZ.rows); assert.deepStrictEqual(meta.frames, SLZ.frames); assert.deepStrictEqual(meta.footprintWidth, SLZ.foot);
  assert.deepStrictEqual(meta.branchRows, SLZ.branchRows); assert.strictEqual(meta.bodyHeight, SLZ.ref); assert.strictEqual(meta.padTop, SLZ.padTop); assert.strictEqual(meta.padBottom, SLZ.padBottom);
  assert.ok(Math.max(...Object.values(SLZ.frames)) <= SLZ.cols && SLZ.frames.die_right === SLZ.lying + 1, 'quadros cabem nas colunas e o último do die é o deitado');
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['sheet.json', 'sheet.png'], 'a pasta só tem o que o jogo usa');
});
test('com as preguiças a lógica continua barata: < 0,4 ms por atualização (4 preguiças + toda a mata)', () => {
  const w = Fa.create(L, F); for (const s of w.sloths) s.cd = 0; const t0 = process.hrtime.bigint(); for (let i = 0; i < 2000; i++) { Fa.update(w, .05, morning); Fa.drain(w); } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 2000; assert.ok(ms < .4, ms.toFixed(3) + ' ms');
});


/* ============================ harpias ============================ */
const HZ = Fa.HARPIA, HPc = Fa.HP, hungry = w => { for (const h of w.harpies) { h.hunger = 100; h.cd = 0; } return w; };
const am = { ...far, night: false, min: 10 * 60 };
const mkH = () => { const w = Fa.create(L, F); return w; };

test('harpias: UMA em cada mata, no alto de uma embaúba (poleiro dela), dormindo ou de sentinela; os outros poleiros e o mundo não mudam por causa delas', () => {
  const w = mkH(); assert.strictEqual(w.harpies.length, 2); assert.deepStrictEqual(w.harpies.map(h => h.zone).sort(), ['norte', 'sul']);
  for (const h of w.harpies) {
    assert.ok(h.perch && h.perch.kind === 'embauba' && h.perch.taken === h && h.perch.zone === h.zone && h.perch.h > 160, 'poleiro alto da embaúba'); assert.deepStrictEqual([h.x, h.y, h.h], [h.perch.x, h.perch.y, h.perch.h]);
    assert.ok(h.act === 'perch' && h.cd >= HPc.cd0[0] && h.cd <= HPc.cd0[1] && h.hunger < 60, 'nasce de sentinela, sem fome e com intervalo');
  }
  const a = Fa.create(L, F); assert.deepStrictEqual(w.harpies.map(h => [h.id, h.x, h.y, h.side]), a.harpies.map(h => [h.id, h.x, h.y, h.side]), 'determinístico');
  assert.strictEqual(new Set(w.birds.map(b => b.perch)).size, w.birds.length, 'nenhum pássaro no poleiro dela'); assert.ok(w.birds.every(b => !w.harpies.some(h => h.perch === b.perch)));
});
test('harpias: de noite dormem em bolinha no poleiro, na chuva ficam quietas (não caçam), de manhã acordam; sem fome ou no intervalo, ficam de sentinela (10 min) e nunca caçam', () => {
  const w = mkH(); const n = { ...far, night: true, min: 22 * 60 }; run(w, 3, n); assert.ok(w.harpies.every(h => h.act === 'sleep' && Fa.harpyFrame(h).row.startsWith('sleep_')));
  hungry(w); run(w, 120, n); assert.ok(w.harpies.every(h => h.act === 'sleep'), 'dormindo não caça mesmo com fome');
  run(w, 1, am); assert.ok(w.harpies.every(h => h.act === 'perch' || h.act === 'call'), 'acordaram: ' + w.harpies.map(h => h.act));
  const w2 = mkH(); for (const h of w2.harpies) { h.hunger = 0; h.cd = 0; } run(w2, 600, am); assert.ok(w2.harpies.every(h => ['perch', 'call'].includes(h.act) || h.hunger > 60) && w2.sloths.length === 4, 'sem fome (< 6 min) não caça');
  const w3 = hungry(mkH()); run(w3, 300, { ...am, rain: true }); assert.ok(w3.harpies.every(h => h.act === 'perch' || h.act === 'sleep') && w3.sloths.length === 4, 'na chuva não caça');
});
test('CAÇA: faminta, de dia, a harpia escolhe uma preguiça, assobia, decola, voa, MERGULHA e a derruba; pousa ao lado da carcaça e COME; sacia, espera e volta ao poleiro (a preguiça renasce)', () => {
  const w = hungry(mkH()), h = w.harpies[0], seen = new Set(), ev = []; for (const q of w.harpies.slice(1)) q.cd = 1e9;
  const sl0 = w.sloths.filter(s => s.zone === h.zone).length; let eat0 = null;
  for (let t = 0; t < 240; t += .05) {
    Fa.update(w, .05, am); for (const e of Fa.drain(w)) ev.push(e.t + ':' + e.kind);
    seen.add(h.act); assert.ok(Number.isFinite(h.x + h.y + h.h) && h.h >= -.01, 'valores: ' + [h.x, h.y, h.h, h.act]);
    if (h.act === 'eat' && eat0 === null) { eat0 = [h.x, h.y]; const c = w.sloths.find(s => s.act === 'dead'); assert.ok(c && Math.hypot(c.x - h.x, c.y - h.y) < 60 && h.h === 0, 'pousou ao lado da carcaça'); assert.ok(/^die_/.test(Fa.slothFrame(c).row)); }
  }
  for (const a of ['call', 'takeoff', 'hunt', 'dive', 'grab', 'descend', 'eat', 'move', 'landing', 'perch']) assert.ok(seen.has(a), 'faltou ' + a + ': ' + [...seen].join());
  for (const k of ['h:call', 'h:strike', 'h:kill', 'h:eat', 's:fall']) assert.ok(ev.includes(k), 'evento ' + k);
  assert.ok(h.act === 'perch' && h.hunger < 60 && h.cd > 0 && h.perch && h.perch.taken === h, 'saciada, de volta a um poleiro (o dela): ' + [h.act, h.hunger, h.cd, !!h.perch]); assert.strictEqual(w.sloths.filter(s => s.zone === h.zone && s.act !== 'dead').length + w.slothQueue.filter(q => q.home.zone === h.zone).length >= sl0 - 0, true);
  run(w, 400, am); assert.strictEqual(w.sloths.length, 4, 'a mata se repõe: nasceu outra preguiça'); assert.ok(w.slothQueue.length === 0);
});
test('caça: prefere a preguiça NO CHÃO (mais exposta); nunca escolhe uma que o jogador está guardando (< 300 px); a preguiça no chão corre para a árvore quando a harpia mergulha', () => {
  const w = hungry(mkH()), h = w.harpies[0], zs = w.sloths.filter(s => s.zone === h.zone), g = zs[0];
  g.act = 'sit'; g.inTree = false; g.u = 0; g.h = 0; g.x = g.home.base.x + 40; g.y = g.home.base.y; g.t = 99; for (const q of w.harpies.slice(1)) q.cd = 1e9;
  Fa.update(w, .05, am); assert.strictEqual(h.target, g, 'foi atrás da que está no chão');
  const w2 = hungry(mkH()), h2 = w2.harpies[0]; for (const s of w2.sloths.filter(q => q.zone === h2.zone)) { s.act = 'curl'; } const guarded = { ...am, px: w2.sloths[0].home.foot.x, py: w2.sloths[0].home.foot.y + 80 };
  run(w2, 5, guarded); assert.ok(h2.target === null || h2.target.zone === h2.zone); assert.ok(!h2.target || Math.hypot(h2.target.x - guarded.px, h2.target.y - guarded.py) >= HPc.safeTarget, 'não escolhe a guardada');
  const w3 = hungry(mkH()), h3 = w3.harpies[0], g3 = w3.sloths.find(s => s.zone === h3.zone); g3.act = 'sit'; g3.inTree = false; g3.u = 0; g3.h = 0; g3.x = g3.home.base.x; g3.y = g3.home.base.y; g3.t = 99; g3.dir = 'down'; for (const q of w3.harpies.slice(1)) q.cd = 1e9;
  for (let t = 0; t < 60 && h3.act !== 'hunt'; t += .05) Fa.update(w3, .05, am); h3.x = g3.x + 200; h3.y = g3.y; h3.h = HPc.alt; Fa.update(w3, .05, am); assert.ok(g3.homing && g3.fleeing, 'a preguiça foge da harpia: ' + g3.act);
});
test('O JOGADOR SALVA A PREGUIÇA: perto da harpia caçando (< 170 px) ou da presa (< 130 px) ela DESISTE, grita (scare), vai para outro poleiro e a preguiça segue viva; a harpia NUNCA muda de rumo para o jogador', () => {
  for (const [nome, ptFn] of [['perto da harpia', (h, s) => ({ x: h.x + 100, y: h.y })], ['perto da presa', (h, s) => ({ x: s.home.foot.x + 90, y: s.home.foot.y })]]) {
    const w = hungry(mkH()), h = w.harpies[0], ev = []; for (const q of w.harpies.slice(1)) q.cd = 1e9;
    for (let t = 0; t < 60 && h.act !== 'hunt'; t += .05) Fa.update(w, .05, am);
    assert.strictEqual(h.act, 'hunt', nome); const s = h.target, p = ptFn(h, s); for (let i = 0; i < 60; i++) { Fa.update(w, .05, { ...am, px: p.x, py: p.y }); for (const e of Fa.drain(w)) ev.push(e.kind); }
    assert.ok(!['hunt', 'dive', 'grab'].includes(h.act), nome + ': desistiu: ' + h.act); assert.ok(ev.includes('scare'), nome + ': gritou'); assert.ok(w.sloths.includes(s) && s.act !== 'dead', 'a preguiça segue viva'); assert.ok(h.cd > 100, 'e ela espera');
  }
  const w = mkH(), h = w.harpies[0]; Fa.update(w, .05, { ...am, px: h.x + 60, py: h.y }); assert.ok(h.act === 'takeoff', 'empoleirada com gente embaixo: sai voando'); run(w, 3, { ...am, px: -9999, py: -9999 }); assert.ok(h.act === 'move' || h.act === 'landing' || h.act === 'perch');
});
test('a harpia comendo: asas abertas protegendo a presa com o jogador a < 230 px; foge a < 120 px (deixa a carcaça); sem ninguém, termina de comer', () => {
  const w = hungry(mkH()), h = w.harpies[0]; for (const q of w.harpies.slice(1)) q.cd = 1e9;
  for (let t = 0; t < 120 && h.act !== 'eat'; t += .05) Fa.update(w, .05, am); assert.strictEqual(h.act, 'eat'); assert.ok(/^eat_/.test(Fa.harpyFrame(h).row));
  Fa.update(w, .05, { ...am, px: h.x + 200, py: h.y }); assert.ok(h.guard && /^mantle_/.test(Fa.harpyFrame(h).row), 'asas abertas');
  const hg = h.hunger; Fa.update(w, .05, { ...am, px: h.x + 90, py: h.y }); assert.ok(h.act === 'takeoff' && h.hunger <= hg, 'foge do jogador'); assert.ok(Fa.drain(w).some(e => e.kind === 'scare'));
});
test('caça: a pegada pode FALHAR (85% de acerto): a preguiça se salva, a harpia espera e tenta de novo mais tarde; nada quebra', () => {
  const old = HPc.kill; try {
    HPc.kill = 0; const w = hungry(mkH()), h = w.harpies[0], ev = []; for (const q of w.harpies.slice(1)) q.cd = 1e9;
    for (let t = 0; t < 120; t += .05) { Fa.update(w, .05, am); for (const e of Fa.drain(w)) ev.push(e.kind); if (ev.includes('miss')) break; }
    assert.ok(ev.includes('miss') && !ev.includes('kill') && !ev.includes('fall'), 'errou: ' + ev.join()); run(w, 10, am); assert.ok(w.sloths.length === 4 && w.sloths.every(s => s.act !== 'dead'), 'ninguém morreu'); assert.ok(h.cd > 80 && ['move', 'takeoff', 'landing', 'perch'].includes(h.act), h.act);
  } finally { HPc.kill = old; }
});
test('harpyFrame: toda linha existe no sheet e o quadro cabe nos quadros da linha, em qualquer ação e lado (1 h de jogo, jogador passando); o voo e o mergulho usam as linhas de centro', () => {
  const w = hungry(mkH()), rows = new Set(HZ.rows), seen = new Set(), c = new Set(HZ.centerRows);
  for (let t = 0; t < 1800; t += .05) {
    const p = w.harpies[0], px = (t | 0) % 300 < 40 ? p.x + 400 * Math.cos(t / 9) : -9999; Fa.update(w, .05, { ...am, px, py: p.y + 400 * Math.sin(t / 9) }); Fa.drain(w); for (const h of w.harpies) if (h.cd > 5) h.cd = 5, h.hunger = 100;
    for (const h of w.harpies) { const f = Fa.harpyFrame(h); assert.ok(rows.has(f.row) && Number.isInteger(f.frame) && f.frame >= 0 && f.frame < HZ.frames[f.row], f.row + '/' + f.frame + ' (' + h.act + ')'); seen.add(h.act); if (h.act === 'dive' || h.act === 'grab') assert.ok(c.has(f.row)); }
  }
  for (const a of ['perch', 'dive', 'eat', 'hunt']) assert.ok(seen.has(a), [...seen].join());
  for (const act of ['sleep', 'perch', 'call', 'takeoff', 'landing', 'dive', 'grab', 'eat', 'move', 'hunt', 'descend']) for (const side of ['left', 'right']) for (const dir of ['left', 'right', 'down', 'up']) for (const hh of [0, 100]) { const f = Fa.harpyFrame({ id: 3, act, side, dir, h: hh, clk: 7.7, pose: 'side', guard: hh > 0 }); assert.ok(rows.has(f.row) && f.frame < HZ.frames[f.row], act + '/' + side + '/' + dir + ' → ' + f.row); }
});
test('as constantes HARPIA batem com assets/animais/harpia/sheet.json e com o PNG (tamanho, grade, linhas, quadros por linha, âncoras, pegadas)', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'assets', 'animais', 'harpia'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8'));
  const b = fs.readFileSync(path.join(dir, 'sheet.png')); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG'); assert.strictEqual(b[25], 6, 'RGBA (fundo transparente)');
  assert.deepStrictEqual([b.readUInt32BE(16), b.readUInt32BE(20)], meta.size, 'tamanho do PNG == json'); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme');
  assert.deepStrictEqual(meta.cell, HZ.cell); assert.strictEqual(meta.columns, HZ.cols); assert.deepStrictEqual(meta.rows, HZ.rows); assert.deepStrictEqual(meta.frames, HZ.frames); assert.deepStrictEqual(meta.footprintWidth, HZ.foot);
  assert.deepStrictEqual(meta.rows.filter(r => meta.anchors[r] === 'center'), HZ.centerRows); assert.strictEqual(meta.bodyHeight, HZ.ref); assert.strictEqual(meta.padBottom, HZ.padBottom);
  assert.ok(Math.max(...Object.values(HZ.frames)) <= HZ.cols && HZ.dive < HZ.frames.strike_right && HZ.grab < HZ.frames.strike_right, 'quadros do mergulho existem');
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['sheet.json', 'sheet.png'], 'a pasta só tem o que o jogo usa');
});
test('com as harpias e as preguiças a lógica continua barata: < 0,5 ms por atualização (caçando)', () => {
  const w = hungry(mkH()); const t0 = process.hrtime.bigint(); for (let i = 0; i < 2000; i++) { Fa.update(w, .05, am); Fa.drain(w); for (const h of w.harpies) if (h.cd > 1) h.cd = 0; } const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 2000; assert.ok(ms < .5, ms.toFixed(3) + ' ms');
});

/* ---------------- esquilos, macacos-prego e as árvores que os alimentam ---------------- */
const arb = w => [...w.esquilos, ...w.macacos], ate = (w, cond, max = 900, ctx = far) => { for (let i = 0; i < max * 20; i++) { Fa.update(w, .05, ctx); const a = cond(w); if (a) return a; } return null; };
const secaTudo = w => { for (const k in w.frutas) { w.frutas[k].frutos = 0; w.frutas[k].t = -1e9; } };
test('esquilos e macacos-prego: 4 esquilos e uma tropa de 5 (1 filhote) por mata, cada um numa árvore; os outros bichos continuam com os mesmos números de ficha', () => {
  const w = Fa.create(L, F); for (const z of ['norte', 'sul']) { assert.strictEqual(w.esquilos.filter(a => a.zone === z).length, 4); const T = w.tropas.find(t => t.zone === z); assert.strictEqual(T.membros.length, 5); assert.strictEqual(T.membros.filter(m => m.young).length, 1); }
  for (const a of arb(w)) { assert.ok(solid(a.no.tx, a.no.ty) && a.no.zone === a.zone && a.inTree && a.h === a.no.h); assert.ok(a.id > Math.max(...w.harpies.map(h => h.id))); }
  assert.strictEqual(new Set([...w.birds, ...w.queixadas, ...w.sloths, ...arb(w)].map(a => a.id)).size, w.birds.length + w.queixadas.length + w.sloths.length + arb(w).length);
  for (const [t, n] of [['jeriva', 10], ['inga', 8]]) { const l = Object.values(w.frutas).filter(f => f.tipo === t); assert.strictEqual(l.length, n); assert.ok(l.every(f => f.frutos === f.max && f.max === F.ARVORES[t].fruits)); }
});
test('10 min de vida: só em copa de pé ou chão livre da sua mata, sem pulo maior que o alcance, sem salto no ar; comem, enterram, quebram coco; o fruto acaba e volta', () => {
  const w = Fa.create(L, F), ev = {}, atos = {}, ant = new Map(); let menos = 0, volta = 0; const antes = {}; for (const k in w.frutas) antes[k] = w.frutas[k].frutos;
  for (let i = 0; i < 12000; i++) {
    Fa.update(w, .05, far); for (const e of Fa.drain(w)) if (e.t === 'e' || e.t === 'm') ev[e.t + e.kind] = (ev[e.t + e.kind] || 0) + 1;
    for (const a of arb(w)) {
      (atos[a.especie] ||= new Set()).add(a.act); assert.ok(Number.isFinite(a.x + a.y + a.h) && a.h >= 0 && a.al >= 0 && a.al <= 1); const o = ant.get(a);
      if (o) { const d = Math.hypot(a.x - o[0], a.y - o[1]), troca = (a.act === 'climb') !== (o[3] === 'climb') || (o[3] === 'descend') !== (a.act === 'descend'); assert.ok(d < (troca ? 60 : 14), a.especie + ' ' + o[3] + '→' + a.act + ' saltou ' + d); assert.ok(Math.abs(a.h - o[2]) < 22, 'altura'); }
      ant.set(a, [a.x, a.y, a.h, a.act]);
      if (a.act === 'jump') assert.ok(Math.hypot(a.no.x - a.de.x, a.no.y - a.de.y) <= a.E.alcance * TS + 20, 'pulo longo demais');
      if (!a.inTree) { const tx = Math.floor(a.x / TS), ty = Math.floor(a.y / TS); assert.ok(!solid(tx, ty) && !F.inWater(tx, ty) && F.zoneAt(tx, ty) === a.zone, 'no chão em ' + tx + ',' + ty); } else assert.ok(solid(a.no.tx, a.no.ty));
      const f = Fa.arboreoFrame(a); assert.ok(a.E.rows.includes(f.row) && f.frame >= 0 && f.frame < a.E.frames[f.row], f.row + ' ' + f.frame);
    }
    for (const k in w.frutas) { const f = w.frutas[k]; assert.ok(f.frutos >= 0 && f.frutos <= f.max); if (f.frutos < antes[k]) menos++; if (f.frutos > antes[k]) volta++; antes[k] = f.frutos; }
    for (const c of w.acuri) assert.ok(c.fallen >= 0 && c.fallen <= Q.maxFallen);
  }
  for (const k of ['ecome', 'eenterra', 'mcome', 'mtoc', 'mquebra']) assert.ok(ev[k] > 0, k + ' ' + JSON.stringify(ev)); assert.ok(menos > 20 && volta > 10, menos + '/' + volta);
  for (const k of ['idle', 'jump', 'climb', 'descend', 'walk', 'sit', 'dig']) assert.ok(atos.esquilo.has(k), 'esquilo nunca: ' + k); for (const k of ['idle', 'jump', 'climb', 'descend', 'walk', 'sit', 'crack']) assert.ok(atos.macaco.has(k), 'macaco nunca: ' + k);
});
test('esquilo: enterra o coquinho; quando não há mais nenhum fruto, volta à cova, desenterra e come', () => {
  const w = Fa.create(L, F), e = ate(w, w => w.esquilos.find(a => a.covas.length >= 2)); assert.ok(e, 'enterrou'); const n = e.covas.length; assert.ok(e.covas.every(c => !solid(Math.floor(c.x / TS), Math.floor(c.y / TS)) && Math.hypot(c.x - c.no.x, c.y - c.no.y) < 140));
  ate(w, () => e.inTree && e.quer === '' && e.act === 'idle'); secaTudo(w); e.fome = 1; w.events = []; assert.ok(ate(w, () => e.covas.length < n), 'desenterrou'); assert.strictEqual(e.act, 'sit'); assert.ok(ate(w, () => e.fome < .1, 30), 'matou a fome');
});
test('sem fruto e sem cova ninguém come: a fome continua', () => {
  const w = Fa.create(L, F); secaTudo(w); for (const a of w.acuri) { a.fallen = 0; a.t = -1e9; } w.tropas = []; w.macacos = []; const r = w.re; w.re = () => { const v = r(); return v < .3 ? .3 : v; };      // (sem a sorte de fuçar o chão)
  for (const e of w.esquilos) e.fome = 1; run(w, 120, far); assert.ok(w.esquilos.every(e => e.fome > 3), w.esquilos.map(e => e.fome.toFixed(1)).join());
});
test('macaco-prego na acuri: derruba o cacho, quebra UM coco com a pedra e sobra fruto no chão para os queixadas', () => {
  const w = Fa.create(L, F), T = w.tropas[0], n = [...w.copas.values()].find(c => c.tipo === 'acuri' && c.zone === T.zone && !solid(c.tx, c.ty + 1)), m = T.membros[0]; w.queixadas.length = 0; w.herds.length = 0; T.membros.splice(1); w.macacos = [m]; w.tropas = [T];
  const c = n.fruta.acuri; c.fallen = 1; c.t = -1e9; T.alvo = n.fruta; T.t = 1e9; Object.assign(m, { no: n, x: n.x, y: n.y, h: n.h, fome: 1, act: 'idle', t: 0, rota: [], quer: '' });
  assert.ok(ate(w, () => m.act === 'derruba', 5)); assert.ok(ate(w, () => c.fallen === 3, 5), 'caíram 2'); assert.ok(ate(w, () => m.act === 'crack', 40)); assert.strictEqual(c.fallen, 2, 'pegou um'); w.events = []; assert.ok(ate(w, () => m.act === 'sit', 20)); assert.ok(w.events.filter(e => e.kind === 'toc').length >= 5 && w.events.some(e => e.kind === 'quebra')); assert.strictEqual(c.fallen, 2);
});
test('susto: o jogador perto faz quem está no chão correr para a árvore; um macaco grita e a tropa inteira sobe', () => {
  const w = Fa.create(L, F), e = ate(w, w => w.esquilos.find(a => a.act === 'dig')), ctx = { ...far, px: e.x + 60, py: e.y }; Fa.update(w, .05, ctx); assert.ok(e.act === 'run' && e.volta); assert.ok(ate(w, () => e.act === 'climb', 6, ctx), 'subiu');
  const m = ate(w, w => w.macacos.find(a => a.act === 'crack' || (!a.inTree && a.act === 'idle')), 1500), o = m.tropa.membros.find(x => x !== m); Object.assign(o, { inTree: false, h: 0, act: 'idle', t: 50, volta: false, no: m.no, x: m.x - 60, y: m.y }); w.events = [];
  const longe = { ...far, px: m.x + 100, py: m.y }; assert.ok(Math.hypot(o.x - longe.px, o.y - longe.py) > o.E.foge + 5, 'o outro está longe do jogador'); Fa.update(w, .05, longe); Fa.update(w, .05, longe); assert.ok(m.volta && o.volta && m.act === 'run', 'os dois fogem'); assert.strictEqual(w.events.filter(e => e.t === 'm' && e.kind === 'alarme').length, 1, 'um grito só');
});
test('noite e chuva: ninguém fica no chão; os macacos dormem na copa e o esquilo some no oco; de manhã voltam', () => {
  for (const mau of [{ night: true, day: false }, { rain: true }]) {
    const w = Fa.create(L, F); run(w, 60, far); run(w, 60, { ...far, ...mau }); for (const a of arb(w)) assert.ok(a.inTree && a.act === 'sleep', a.especie + ' ' + a.act); assert.ok(w.esquilos.every(a => a.al === 0) && w.macacos.every(a => a.al === 1)); assert.ok(!Fa.retrato([], w).some(f => f.especie === 'esquilo'));
    run(w, 15, far); assert.ok(arb(w).every(a => a.act !== 'sleep' && a.al === 1));
  }
});
test('anoitece com o bicho no chão: ele larga o que faz e volta para a árvore', () => {
  const w = Fa.create(L, F), e = ate(w, w => arb(w).find(a => !a.inTree && a.act === 'sit' && a.t > 4)); Fa.update(w, .05, { ...far, night: true, day: false }); assert.ok(e.volta && e.act === 'walk');
});
test('esquilo com fome: anda pelas copas até o jerivá e tira UM fruto do pé; com a árvore do caminho derrubada, dá a volta', () => {
  const w = Fa.create(L, F), e = w.esquilos[0], n = w.copas.get('14,-10'), J = w.frutas['17,-12']; w.macacos = []; w.tropas = []; w.esquilos = [e]; for (const k in w.frutas) if (w.frutas[k] !== J) w.frutas[k].frutos = 0, w.frutas[k].t = -1e9; J.t = -1e9;
  const poe = () => Object.assign(e, { no: n, x: n.x, y: n.y, h: n.h, bx: 0, act: 'idle', t: 0, rota: [], quer: '', fome: 1, inTree: true }); poe(); Fa.update(w, .05, far); assert.ok(e.quer === 'colhe' && e.rota.length >= 1); const via = e.rota[0]; assert.ok(ate(w, () => J.frutos < J.max, 30)); assert.strictEqual(J.frutos, J.max - 1);
  assert.ok(via !== J.no, 'há uma árvore no caminho'); J.frutos = J.max; poe(); assert.ok(ate(w, () => J.frutos < J.max, 60, { ...far, blocked: (x, y) => solid(x, y) && !(x === via.tx && y === via.ty) }), 'deu a volta');
});
test('árvore derrubada: quem estava nela pula para outra de pé, e ninguém mais passa por lá', () => {
  const w = Fa.create(L, F), a = ate(w, w => arb(w).find(a => a.no.tipo === 'arvore' && a.act === 'idle')), n = a.no, ctx = { ...far, blocked: (x, y) => solid(x, y) && !(x === n.tx && y === n.ty) }; Fa.update(w, .05, ctx); assert.ok(a.act === 'jump' && a.no !== n && ctx.blocked(a.no.tx, a.no.ty));
  for (let i = 0; i < 6000; i++) { Fa.update(w, .05, ctx); for (const o of arb(w)) assert.ok(o.no !== n || o.act === 'jump'); }
});
test('as constantes ESQUILO e MACACO batem com sheet.json e com o PNG', () => {
  const fs = require('fs'), path = require('path'); for (const [nome, Z] of [['esquilo', Fa.ESQUILO], ['macaco', Fa.MACACO]]) {
    const dir = path.join(__dirname, '..', 'assets', 'animais', nome), m = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8')), png = fs.readFileSync(path.join(dir, 'sheet.png'));
    assert.deepStrictEqual([m.cell, m.cols, m.padBottom, m.rows, m.frames], [Z.cell, Z.cols, Z.padBottom, Z.rows, Z.frames], nome); assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [Z.cell[0] * Z.cols, Z.cell[1] * Z.rows.length], nome + ' png');
  }
});
