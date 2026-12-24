'use strict';
/* Testes UNITÁRIOS das matas (floresta.js), em Node puro, sem navegador:   node tests/floresta.test.js
   O layout é determinístico e só DADOS: trilhas, clareiras, acuris e árvores. O desenho, a colisão e o machado são do game.js (cenário de navegador `floresta`). */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const F = require('../floresta.js');

const L = F.layout(), key = (x, y) => x + ',' + y;
const trees = new Set(L.trees.map(t => key(t[0], t[1]))), acuris = new Set(L.acuris.map(a => key(a[0], a[1]))), embaubas = new Set(L.embaubas.map(a => key(a[0], a[1]))), seam = new Set(L.seamClear.map(c => key(c[0], c[1])));
const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

test('as constantes batem com o game.js (fazenda 64 × 49; a mata cresce 14 linhas para cima e 14 para baixo)', () => {
  const game = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8'), m = /LEGACY_MW = (\d+), LEGACY_MH = (\d+), MW = (\d+), MH = (\d+);/.exec(game); assert.ok(m);
  assert.deepStrictEqual([F.MW, F.BASE_H], [+m[3], +m[4]]); assert.deepStrictEqual([F.NORTH, F.SOUTH, F.MINY, F.MAXY], [14, 14, -14, 62]);
  assert.ok(/const NORTH = Floresta\.NORTH, SOUTH = Floresta\.SOUTH, MHS = MH \+ SOUTH, MHT = NORTH \+ MHS, MINY = -NORTH;/.test(game), 'o game.js deriva o mapa inteiro do Floresta');
});
test('o layout é determinístico (a mesma mata em todo jogo) e só mexe na mata e nas células das trilhas', () => {
  const again = F.layout(); assert.deepStrictEqual(again, L);
  for (const [x, y] of L.trees) assert.ok(F.inWild(x, y) && x >= 0 && x < F.MW && y >= F.MINY && y <= F.MAXY, 'árvore fora da mata: ' + x + ',' + y);
  for (const [x, y] of L.seamClear) assert.ok(!F.inWild(x, y) && F.inTrail(x, y), 'a limpeza só vale para a trilha dentro da fazenda: ' + x + ',' + y);
  assert.strictEqual(trees.size, L.trees.length, 'nenhuma árvore repetida');
});
test('a moldura externa do mapa inteiro é toda árvore; trilhas e clareiras nunca têm árvore comum', () => {
  for (let y = F.MINY; y <= F.MAXY; y++) for (let x = 0; x < F.MW; x++) {
    if (F.isBorder(x, y) && F.inWild(x, y)) assert.ok(trees.has(key(x, y)), 'moldura sem árvore: ' + x + ',' + y);
    else if (F.inWild(x, y) && !F.isBorder(x, y) && (F.inTrail(x, y) || F.clearingAt(x, y))) assert.ok(!trees.has(key(x, y)), 'árvore na trilha/clareira: ' + x + ',' + y);
  }
});
test('densidade da mata: ~60% dos tiles de mata têm árvore (nem deserto, nem parede maciça)', () => {
  let n = 0, t = 0; for (let y = F.MINY + 1; y < F.MAXY; y++) for (let x = 1; x < F.MW - 1; x++) if (F.kindAt(x, y) === 'mata') { n++; if (trees.has(key(x, y)) || acuris.has(key(x, y)) || embaubas.has(key(x, y))) t++; }
  assert.ok(n > 800 && t / n > .5 && t / n < .7, (t / n).toFixed(3) + ' de ' + n);
});
test('clareiras e trilhas cabem na sua mata, e as duas matas têm as suas (onça e queixada em cada uma)', () => {
  for (const c of F.CLEARINGS) { const z = F.ZONES[c.zone]; assert.ok(c.x >= z.x && c.x + c.w <= z.x + z.w && c.y >= z.y && c.y + c.h <= z.y + z.h, c.id + ' cabe em ' + z.name); }
  for (const z of ['norte', 'sul']) for (const h of ['onca', 'queixada']) assert.ok(F.CLEARINGS.some(c => c.zone === z && c.habitat === h), z + '/' + h);
  for (const t of F.TRAILS) assert.ok(t.x >= 1 && t.x + t.w <= F.MW - 1 && t.y >= F.MINY + 1 && t.y + t.h <= F.MAXY, t.id + ' dentro do mapa');
  assert.strictEqual(F.ZONES.norte.y + F.ZONES.norte.h, 0, 'a mata norte termina na linha 0 (a casa)'); assert.strictEqual(F.ZONES.sul.y, F.BASE_H, 'a mata sul começa depois da fazenda');
});
test('palmeiras ACURI: ≥ 8 em cada mata, ao redor das clareiras do queixada, fora de trilhas e fora da moldura; cada acuri é uma célula sem árvore comum', () => {
  for (const z of ['norte', 'sul']) assert.ok(L.acuris.filter(a => F.zoneAt(a[0], a[1]) === z).length >= 8, 'acuris na mata ' + z);
  for (const [x, y, v] of L.acuris) { assert.ok(F.inWild(x, y) && !F.isBorder(x, y) && !F.inTrail(x, y), 'acuri em lugar inválido: ' + x + ',' + y); assert.ok(v === 0 || v === 1); assert.ok(!trees.has(key(x, y))); }
  assert.strictEqual(acuris.size, L.acuris.length, 'nenhuma acuri repetida');
  for (const c of F.CLEARINGS.filter(c => c.habitat === 'queixada')) assert.ok(L.acuris.filter(([x, y]) => x >= c.x - 3 && x < c.x + c.w + 3 && y >= c.y - 3 && y < c.y + c.h + 3).length >= 5, 'acuris perto de ' + c.id);
});
test('embaúbas: 10 em cada mata, na BEIRA das clareiras e das trilhas (nunca dentro delas), fora da moldura, sem colidir com acuri ou árvore comum, com despensa e dependentes na tabela do ecossistema', () => {
  for (const z of ['norte', 'sul']) assert.ok(L.embaubas.filter(a => F.zoneAt(a[0], a[1]) === z).length >= 8, 'embaúbas na mata ' + z);
  const rd = (rc, x, y) => Math.max(rc.x - x, 0, x - (rc.x + rc.w - 1)) + Math.max(rc.y - y, 0, y - (rc.y + rc.h - 1));
  for (const [x, y, v] of L.embaubas) {
    assert.ok(F.inWild(x, y) && !F.isBorder(x, y) && !F.inTrail(x, y) && !F.clearingAt(x, y), 'embaúba em lugar inválido: ' + x + ',' + y); assert.ok(v === 0 || v === 1);
    assert.ok(!trees.has(key(x, y)) && !acuris.has(key(x, y)), 'embaúba sobre outra árvore: ' + x + ',' + y);
    assert.ok(F.TRAILS.some(t => rd(t, x, y) <= 2) || F.CLEARINGS.some(c => rd(c, x, y) <= 4), 'embaúba longe de trilha e clareira (é pioneira): ' + x + ',' + y);
  }
  assert.strictEqual(embaubas.size, L.embaubas.length, 'nenhuma embaúba repetida'); assert.ok(F.isEmbauba(L.embaubas[0][0], L.embaubas[0][1]) && !F.isEmbauba(0, 0));
  assert.ok(F.ARVORES.embauba.fruits > 0 && F.ARVORES.embauba.leaves > 0 && F.ARVORES.acuri.fruits === 3);
  assert.ok(F.DEPENDENTES.embauba.tucano && F.DEPENDENTES.embauba.preguica && F.DEPENDENTES.embauba.formiga_azteca && F.DEPENDENTES.acuri.queixada, 'a teia de quem depende de quem');
});
test('ÁGUA: um córrego e poças em cada mata, na mata (não na fazenda), sem árvore dentro, atravessando o tronco da trilha (o vau), sem tapar clareira, e as árvores especiais fora da água', () => {
  const water = new Set(); for (const r of F.WATER) { assert.ok(F.ZONES[r.zone] && r.x >= 1 && r.x + r.w <= F.MW - 1 && r.y > F.MINY && r.y + r.h <= F.MAXY && F.inWild(r.x, r.y) && F.inWild(r.x + r.w - 1, r.y + r.h - 1), r.id + ' dentro da mata'); for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { water.add(key(x, y)); assert.strictEqual(F.zoneAt(x, y), r.zone, r.id + ' na zona certa'); assert.ok(F.inWater(x, y) && F.kindAt(x, y) === 'agua' && F.waterAt(x, y) !== null); } }
  for (const z of ['norte', 'sul']) { assert.ok(F.WATER.some(r => r.zone === z && r.kind === 'corrego') && F.WATER.some(r => r.zone === z && r.kind === 'poca'), 'córrego e poça em ' + z); }
  for (const [x, y] of L.trees) assert.ok(!water.has(key(x, y)), 'árvore na água: ' + x + ',' + y);
  for (const [x, y] of [...L.acuris, ...L.embaubas]) assert.ok(!water.has(key(x, y)), 'acuri/embaúba na água: ' + x + ',' + y);
  for (const c of F.CLEARINGS.filter(c => c.habitat !== 'capivara')) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) assert.ok(!water.has(key(x, y)), c.id + ' tem água dentro: ' + x + ',' + y);      // (a VÁRZEA é a clareira com a poça dentro)
  const ford = F.TRAILS.filter(t => F.WATER.some(r => r.kind === 'corrego' && t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y)); assert.ok(ford.some(t => t.id === 'tronco_norte') && ford.some(t => t.id === 'tronco_sul'), 'o córrego cruza o tronco da trilha em cada mata (vau)');
  assert.ok(!F.inWater(8, 2) && !F.inWater(30, 20) && F.waterAt(8, 2) === null, 'a fazenda não tem esta água (o lago dela é do game.js)');
  assert.ok(F.DEPENDENTES.agua.queixada && F.DEPENDENTES.agua.pantera && F.DEPENDENTES.queixada.pantera, 'a cadeia: água para todos e a pantera caça o queixada');
  // beira da água: perto de clareira (os bichos vêm beber ali): a poça do norte fica entre a clareira da onça e a dos queixadas
  const pn = F.WATER.find(r => r.id === 'poca_norte'), co = F.CLEARINGS.find(c => c.id === 'clareira_onca_norte'), cq = F.CLEARINGS.find(c => c.id === 'clareira_queixada_norte'); assert.ok(pn.x > co.x + co.w - 1 && pn.x + pn.w - 1 < cq.x, 'poça entre as duas clareiras');
});
test('VÁRZEAS: uma clareira de capim por mata, colada na trilha, com uma poça inteira dentro (onde as capivaras pastam e nadam) e nenhuma árvore especial dentro', () => {
  const vz = F.CLEARINGS.filter(c => c.habitat === 'capivara'); assert.deepStrictEqual(vz.map(c => c.zone).sort(), ['norte', 'sul']);
  for (const c of vz) {
    const z = F.ZONES[c.zone]; assert.ok(c.x >= z.x && c.x + c.w <= z.x + z.w && c.y >= z.y && c.y + c.h <= z.y + z.h, c.id + ' cabe na mata');
    const pool = F.WATER.filter(r => r.kind === 'poca' && r.x >= c.x && r.x + r.w <= c.x + c.w && r.y >= c.y && r.y + r.h <= c.y + c.h); assert.strictEqual(pool.length, 1, c.id + ' tem exatamente 1 poça dentro');
    assert.ok(F.TRAILS.some(t => t.y <= c.y + c.h && t.y + t.h >= c.y - 1 && t.x < c.x + c.w && t.x + t.w > c.x), c.id + ' encosta numa trilha (alcançável a pé)');
    for (const [x, y] of [...L.acuris, ...L.embaubas]) assert.ok(!inRect(c, x, y), c.id + ' tem árvore especial dentro: ' + x + ',' + y);
    for (const [x, y] of L.trees) assert.ok(!inRect(c, x, y), c.id + ' tem árvore comum dentro: ' + x + ',' + y);
    for (const cl of F.CLEARINGS.filter(o => o !== c)) assert.ok(c.x + c.w <= cl.x || cl.x + cl.w <= c.x || c.y + c.h <= cl.y || cl.y + cl.h <= c.y, c.id + ' não sobrepõe ' + cl.id);
  }
  assert.ok(F.DEPENDENTES.capivara.jacare && F.DEPENDENTES.agua.jacare && F.DEPENDENTES.queixada.jacare);
});
test('ACESSÍVEL a pé: da fazenda dá para chegar em TODA clareira (busca em largura, sem atravessar árvore nem acuri; a fazenda só é aberta nas trilhas)', () => {
  const free = (x, y) => {
    if (x < 0 || x >= F.MW || y < F.MINY || y > F.MAXY) return false;
    if (F.inWild(x, y)) return !trees.has(key(x, y)) && !acuris.has(key(x, y)) && !embaubas.has(key(x, y));
    return seam.has(key(x, y)) || (y > 4 && y < 44);                       // a faixa de árvores da fazenda (y 0..4 e 44..48) só passa pelas trilhas
  };
  const bfs = (sx, sy) => { const seen = new Set([key(sx, sy)]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!seen.has(key(nx, ny)) && free(nx, ny)) { seen.add(key(nx, ny)); q.push([nx, ny]); } } } return seen; };
  const fromNorth = bfs(12, 5), fromSouth = bfs(24, 43);
  for (const c of F.CLEARINGS) { const reach = c.zone === 'norte' ? fromNorth : fromSouth; for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (!acuris.has(key(x, y)) && !embaubas.has(key(x, y))) assert.ok(reach.has(key(x, y)), c.id + ' inalcançável em ' + x + ',' + y); }
  // as 4 saídas da fazenda existem de verdade (norte x 12–13 e 52–53 em y 0..4; sul x 24–25 e 56–57 em y 44..48)
  for (const [x, y] of [[12, 0], [13, 4], [52, 0], [53, 4], [24, 44], [25, 48], [56, 44], [57, 48]]) assert.ok(seam.has(key(x, y)), 'saída ' + x + ',' + y);
  assert.ok(fromNorth.has(key(52, 5)) && fromSouth.has(key(56, 43)), 'as duas trilhas de cada lado se encontram na fazenda');
});
test('kindAt/zoneAt: mata, trilha e clareira; a fazenda não é mata (continua arável)', () => {
  assert.strictEqual(F.kindAt(8, 2), null); assert.strictEqual(F.kindAt(12, -3), 'trilha'); assert.strictEqual(F.kindAt(25, -11), 'clareira'); assert.strictEqual(F.kindAt(3, -5), 'mata'); assert.strictEqual(F.kindAt(50, 58), 'clareira');
  assert.strictEqual(F.zoneAt(8, -1), 'norte'); assert.strictEqual(F.zoneAt(8, 49), 'sul'); assert.strictEqual(F.zoneAt(8, 48), null);
  const c = F.CLEARINGS[0]; assert.ok(inRect(c, c.x, c.y) && !inRect(c, c.x + c.w, c.y));
});
test('JERIVÁS e INGAZEIROS: 5 e 4 por mata, no lugar de uma árvore comum (a mata não muda de densidade), com chão livre ao pé, perto de trilha ou clareira; a despensa e os dependentes na tabela', () => {
  const copas = new Set(L.copas.map(t => key(t[0], t[1]))), esp = [...L.jerivas, ...L.ingas], rd = (rc, x, y) => Math.max(rc.x - x, 0, x - (rc.x + rc.w - 1)) + Math.max(rc.y - y, 0, y - (rc.y + rc.h - 1));
  for (const z of ['norte', 'sul']) { assert.strictEqual(L.jerivas.filter(a => F.zoneAt(a[0], a[1]) === z).length, 5); assert.strictEqual(L.ingas.filter(a => F.zoneAt(a[0], a[1]) === z).length, 4); }
  assert.strictEqual(L.copas.length, L.trees.length + esp.length); assert.strictEqual(new Set(esp.map(a => key(a[0], a[1]))).size, esp.length);
  for (const [x, y, v] of esp) {
    assert.ok(copas.has(key(x, y)) && !trees.has(key(x, y)), 'não ocupa o lugar de uma árvore: ' + x + ',' + y); assert.ok(!F.isBorder(x, y) && (v === 0 || v === 1)); assert.ok(F.TRAILS.some(t => rd(t, x, y) <= 2) || F.CLEARINGS.some(c => rd(c, x, y) <= 2), 'longe de tudo: ' + x + ',' + y);
    const p = key(x, y + 1); assert.ok(!copas.has(p) && !acuris.has(p) && !embaubas.has(p) && !F.inWater(x, y + 1) && F.inWild(x, y + 1), 'sem chão ao pé: ' + x + ',' + y);
  }
  assert.ok(F.isJeriva(17, -12) && F.isInga(33, -9) && !F.isInga(17, -12)); assert.ok(F.ARVORES.jeriva.fruits > 0 && F.ARVORES.inga.fruits > 0 && F.DEPENDENTES.jeriva.esquilo && F.DEPENDENTES.jeriva.macaco && F.DEPENDENTES.inga.macaco && F.DEPENDENTES.acuri.macaco);
});
