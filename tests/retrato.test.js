'use strict';
/* Testes UNITÁRIOS dos retratos (Fase 0 do 3D), em Node puro, sem navegador:   node tests/retrato.test.js
   `retrato()` de animais.js, pesca.js e fauna.js entrega os DADOS do que há para desenhar (espécie, posição, animação), sem desenhar: é o que o r3d/ recebe. O que se cobra: id único e estável, campos
   completos e finitos, nomes de clipe que existem nos modelos, objetos reaproveitados (nada criado por quadro) e nenhum efeito no jogo. O montaQuadro() do game.js é coberto no navegador (cenário `quadro`). */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const Rebanho = globalThis.Rebanho = require('../rebanho.js');      // no navegador são scripts clássicos: o animais.js lê o Rebanho do escopo global
const Animals = require('../animais.js'), Pesca = require('../pesca.js'), Fauna = require('../fauna.js'), Floresta = require('../floresta.js');

const manifesto = path.join(__dirname, '..', 'assets3d', 'manifesto.json');
const MODELOS = JSON.parse(fs.readFileSync(manifesto, 'utf8')).modelos;
const DIRS = [0, 1, 2, 3];
const ids = l => l.map(f => f.id);
function confere(lista) {
  assert.strictEqual(new Set(ids(lista)).size, lista.length, 'ids repetidos');
  for (const f of lista) {
    const onde = f.id + ' ' + f.especie + ' ' + f.estado;
    for (const k of ['x', 'y', 'alt', 't', 'escala', 'alfa']) assert.ok(Number.isFinite(f[k]), onde + ': ' + k + ' = ' + f[k]);
    assert.ok(DIRS.includes(f.dir), onde + ': dir = ' + f.dir); assert.ok(f.escala > 0 && f.alfa >= 0 && f.alfa <= 1, onde + ': escala/alfa');
    assert.strictEqual(typeof f.estado, 'string', onde);
    const m = MODELOS[f.especie]; assert.ok(m, 'sem modelo 3D: ' + f.especie);
    if (m.clipes && Object.keys(m.clipes).length) assert.ok(m.clipes[f.anim], onde + ': o modelo não tem o clipe "' + f.anim + '"');
  }
}

/* ---------------- animais.js ---------------- */
function fazenda() {
  const S = Object.assign({ gold: 1e7, day: 5, min: 9 * 60, milk: 0, harvest: { cenoura: 0 }, owned: { vaca: 2, porco: 2, cavalo: 1, ...Rebanho.OWNED_DEFAULT }, milked: [], meatDone: [], truffleList: [], digs: [] }, Rebanho.defaults());
  for (const id of ['portao', 'tesoura', 'coelheira', 'coelheira']) Rebanho.buy(S, id);
  for (let i = 0; i < 3; i++) { Rebanho.buyAnimal(S, 'ovelha'); Rebanho.buyAnimal(S, 'coelho'); }
  const P = { x: 8 * 64, y: 7 * 64, dir: 0, moving: false, wk: 0 };
  Animals.bind({ P, MW: 64, MH: 49, time: () => 0, icons: {}, shadow() { }, Snd: { moo() { }, oink() { }, bark() { }, baa() { }, thump() { } }, heart() { }, takeTruffle() { },
    blocked: () => false, isWater: () => false, boxBlocked: () => false, onScreen: () => true });
  Animals.spawn(S); return { S, P };
}
test('animais: um retrato por bicho, completo, com clipes que os modelos têm, durante 200 s de jogo', () => {
  const { S } = fazenda(), out = []; let vistos = new Set();
  for (let i = 0; i < 4000; i++) { Animals.update(.05, S); out.length = 0; Animals.retrato(out, S); confere(out); for (const f of out) vistos.add(f.anim); }
  assert.strictEqual(out.length, Animals.list.length); assert.deepStrictEqual(out.map(f => f.especie), Animals.list.map(a => a.kind));
  for (const a of ['idle', 'walk', 'eat']) assert.ok(vistos.has(a), 'nunca apareceu: ' + a);
});
test('animais: a posição, a direção e a altura do pulo são as do bicho', () => {
  const { S } = fazenda(), a = Animals.list[2]; Object.assign(a, { x: 123, y: 456, dir: 2, moving: true, hop: .125 });
  const f = Animals.retrato([], S)[2]; assert.deepStrictEqual([f.x, f.y, f.dir, f.anim], [123, 456, 2, 'walk']); assert.ok(Math.abs(f.alt - 9) < 1e-9, 'topo do pulo = 9 px: ' + f.alt);
});
test('animais: id e objeto são os mesmos entre quadros, e a compra de um bicho não muda os dos outros', () => {
  const { S } = fazenda(), a = Animals.retrato([], S); for (let i = 0; i < 200; i++) Animals.update(.05, S); const b = Animals.retrato([], S);
  assert.deepStrictEqual(ids(a), ids(b)); a.forEach((f, i) => assert.strictEqual(f, b[i], 'o objeto foi recriado'));
  Animals.add('vaca'); const c = Animals.retrato([], S); assert.strictEqual(c.length, b.length + 1); assert.deepStrictEqual(ids(c).slice(0, -1), ids(b)); confere(c);
});
test('animais: estados — ovelha tosquiada, vaca pronta, cavalo montado; à noite o rebanho dorme', () => {
  const { S, P } = fazenda(), de = k => Animals.retrato([], S).filter(f => f.especie === k);
  assert.strictEqual(de('vaca')[0].estado, 'pronto'); assert.notStrictEqual(de('ovelha')[0].estado, 'tosquiada');
  assert.ok(Rebanho.shear(S, 0).ok); assert.deepStrictEqual(de('ovelha').map(f => f.estado === 'tosquiada'), [true, false, false]);
  Animals.mount(Animals.horse); P.x = 700; P.y = 800; P.moving = true; P.wk = 1; Animals.update(.05, S);
  const h = de('cavalo')[0]; assert.deepStrictEqual([h.estado, h.x, h.y, h.anim], ['montado', 700, 800, 'run']); Animals.dismount(); assert.notStrictEqual(de('cavalo')[0].estado, 'montado');
  S.min = 21 * 60; Animals.update(.05, S); for (const f of [...de('ovelha'), ...de('coelho')]) assert.strictEqual(f.anim, 'sleep', f.especie); assert.notStrictEqual(de('vaca')[0].estado, 'pronto', 'o balão some às 18h, como no 2D');
});
test('animais: o cenário tem as cercas (com as travas certas) e só a decoração comprada; montes e trufas entram e saem', () => {
  const { S } = fazenda(), a = Animals.retratoCenario([], S), cercas = a.filter(e => e.tipo.startsWith('cerca_')); assert.strictEqual(new Set(ids(a)).size, a.length);
  let n = 0; for (let y = 0; y < 49; y++) for (let x = 0; x < 64; x++) if (Animals.isFence(x, y)) n++; assert.strictEqual(cercas.length, n);
  const em = (x, y) => cercas.find(e => e.id === 'cerca:' + x + ',' + y);
  for (const e of cercas) { const [x, y] = e.id.slice(6).split(',').map(Number); assert.deepStrictEqual([e.x, e.y], [(x + .5) * 64, (y + .5) * 64]); assert.strictEqual(!!(e.liga & 1), !!em(x + 1, y) && em(x + 1, y).tipo === e.tipo); assert.strictEqual(!!(e.liga & 2), !!em(x, y + 1) && em(x, y + 1).tipo === e.tipo); }
  assert.ok(cercas.some(e => e.alto), 'os postes do portão são altos'); for (const t of cercas.map(e => e.tipo)) assert.ok(MODELOS[t], t);
  assert.ok(!a.some(e => e.tipo === 'oficina_anim')); Rebanho.buy(S, 'oficina'); assert.ok(Animals.retratoCenario([], S).some(e => e.tipo === 'oficina_anim'), 'comprou a oficina: aparece');
  S.digs.push([10, 12]); S.truffleList.push([900, 901]); const b = Animals.retratoCenario([], S), t = b.find(e => e.tipo === 'tesouro'), tr = b.find(e => e.tipo === 'trufa');
  assert.deepStrictEqual([t.x, t.y, tr.x, tr.y], [672, 800, 900, 901]); assert.strictEqual(Animals.retratoCenario([], S).find(e => e.tipo === 'trufa'), tr, 'mesmo objeto');
  S.digs.length = S.truffleList.length = 0; assert.ok(!Animals.retratoCenario([], S).some(e => e.tipo === 'trufa' || e.tipo === 'tesouro'));
});

/* ---------------- pesca.js ---------------- */
const novoLago = () => { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const lake = Pesca.createLake({ inWater: (x, y) => Math.hypot(x - 500, y - 500) < 190, rnd, bounds: { x0: 300, y0: 300, x1: 700, y1: 700 } }); lake.restock(); return { lake, rnd }; };
test('pesca: um retrato por peixe, com id estável mesmo quando outro sai do lago', () => {
  const { lake } = novoLago(), out = { peixes: [], linha: null }; Pesca.retrato(out, lake, null); assert.strictEqual(out.peixes.length, Pesca.LAKE_TARGET); assert.strictEqual(out.linha, null);
  const antes = ids(out.peixes); assert.strictEqual(new Set(antes).size, antes.length); const obj = out.peixes[3];
  for (let i = 0; i < 100; i++) lake.update(.05); lake.remove(lake.fish[1]); Pesca.retrato(out, lake, null);
  assert.deepStrictEqual(ids(out.peixes), antes.filter((_, i) => i !== 1)); assert.strictEqual(out.peixes[2], obj);
  lake.add(); Pesca.retrato(out, lake, null); assert.strictEqual(new Set(ids(out.peixes)).size, out.peixes.length, 'peixe novo com id repetido');
  out.peixes.forEach((p, i) => { const f = lake.fish[i]; assert.deepStrictEqual([p.especie, p.x, p.y, p.ang], [f.sp, f.x, f.y, f.ang]); assert.ok(MODELOS[p.especie].clipes[p.anim]); });
});
test('pesca: a linha aparece com o lançamento, segue a fase e some no fim', () => {
  const { lake, rnd } = novoLago(), S = { gold: 0, min: 600, up: { rod: 1, reel: 0, basket: 0, can: 0, boots: 0 }, ...Pesca.defaults() }; S.up.rod = 1;
  const f = lake.fish[0], c = Pesca.startCast(S, lake, f.x, f.y, rnd), out = { peixes: [], linha: null }; assert.ok(!c.error, c.error); Pesca.retrato(out, lake, c);
  assert.deepStrictEqual([out.linha.fase, out.linha.x, out.linha.y, out.linha.peixe], ['fly', f.x, f.y, c.fish.sp]); assert.ok(MODELOS[out.linha.vara]);
  for (let i = 0; i < 400 && c.phase !== 'bite'; i++) { Pesca.update(c, .05, { S, lake, rnd }); lake.update(.05); }
  Pesca.retrato(out, lake, c); assert.strictEqual(out.linha.fase, 'bite'); assert.strictEqual(out.peixes[lake.fish.indexOf(c.fish)].anim, 'flop', 'o peixe fisgado se debate');
  Pesca.retrato(out, lake, null); assert.strictEqual(out.linha, null); Pesca.retrato(out, null, null); assert.strictEqual(out.peixes.length, 0);
});

/* ---------------- fauna.js ---------------- */
const mata = () => { const L = Floresta.layout(), occ = new Set([...L.trees, ...L.acuris, ...L.embaubas, ...L.jerivas, ...L.ingas].map(t => t[0] + ',' + t[1])); return { w: Fauna.create(L, Floresta), blocked: (x, y) => occ.has(x + ',' + y) }; };
test('fauna: retratos completos e com clipes que os modelos têm ao longo de um dia inteiro, com bicho morrendo e nascendo', () => {
  const { w, blocked } = mata(), out = [], vistos = new Set(), dono = new Map();
  for (let i = 0; i < 24000; i++) {
    const min = 360 + i * .045; Fauna.update(w, .05, { px: -9999, py: -9999, day: min < 1140, rain: false, min, blocked });
    if (i === 4000) Fauna.killSloth(w, w.sloths[0]);
    if (i % 10) continue;
    out.length = 0; Fauna.retrato(out, w); confere(out);
    for (const f of out) { vistos.add(f.especie + ':' + f.anim); if (dono.has(f.id)) assert.strictEqual(dono.get(f.id), f.especie, 'o id mudou de dono: ' + f.id); dono.set(f.id, f.especie); }
  }
  for (const v of ['tucano:fly', 'queixada:walk', 'queixada:sleep', 'pantera:walk', 'capivara:eat', 'jacare:swim', 'preguica:hang', 'esquilo:run', 'esquilo:eat', 'macaco:sit', 'macaco:crack', 'harpia:fly', 'rola_bosta:walk']) assert.ok(vistos.has(v), 'nunca apareceu: ' + v + ' (' + [...vistos].join(' ') + ')');
});
test('fauna: quem está invisível não entra (a pantera na toca), a altura é a do bicho e o objeto é reaproveitado', () => {
  const { w } = mata(), a = Fauna.retrato([], w), b = Fauna.retrato([], w); a.forEach((f, i) => assert.strictEqual(f, b[i]));
  assert.ok(w.panthers.every(p => p.al === 0)); assert.ok(!a.some(f => f.especie === 'pantera')); w.panthers[0].al = .5; const p = Fauna.retrato([], w).find(f => f.especie === 'pantera'); assert.strictEqual(p.alfa, .5);
  const hp = a.find(f => f.especie === 'harpia'); assert.strictEqual(hp.alt, w.harpies[0].h); assert.ok(hp.alt > 90, 'no alto da embaúba');
  const c = Fauna.retratoCenario([], w); assert.strictEqual(c.length, w.decor.length + w.nests.length); assert.strictEqual(new Set(ids(c)).size, c.length);
});

/* ---------------- só leitura ---------------- */
test('tirar o retrato não muda nada no jogo: nem o estado salvo, nem os bichos, nem o lago, nem a mata', () => {
  const { S } = fazenda(), { lake } = novoLago(), { w } = mata(); Rebanho.shear(S, 0); S.digs.push([3, 4]);
  const semCiclo = o => { const visto = new WeakSet(); return JSON.stringify(o, (k, v) => { if (v && typeof v === 'object') { if (visto.has(v)) return '#'; visto.add(v); } return v; }); };
  const foto = () => [S, Animals.list, lake.fish, w].map(semCiclo), antes = foto();
  for (let i = 0; i < 5; i++) { Animals.retrato([], S); Animals.retratoCenario([], S); Pesca.retrato({ peixes: [], linha: null }, lake, null); Fauna.retrato([], w); Fauna.retratoCenario([], w); }
  assert.deepStrictEqual(foto(), antes);
});
