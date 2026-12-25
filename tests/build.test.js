'use strict';
/* Testes do BUILD do site e da lógica do SERVICE WORKER (Fase 3), em Node puro, sem navegador:   node tests/build.test.js
   O build (tools/build-site.js) roda de verdade numa pasta temporária. O service-worker.js gerado roda numa sandbox (vm) com `caches`/`fetch` falsos:
   instalação, offline, atualização entre versões e isolamento do cache de outros projetos. O comportamento no navegador real (offline de verdade, instalável,
   deploy novo sem perder o save) é conferido por `node tests/pwa.js` (opt-in). Código de saída 0 = tudo passou. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { build, ROOT } = require('../tools/build-site.js');

const tests = []; const test = (name, fn) => tests.push([name, fn]);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fazenda-build-'));
const listAll = (dir, base = dir, out = []) => { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); fs.statSync(p).isDirectory() ? listAll(p, base, out) : out.push(path.relative(base, p).split(path.sep).join('/')); } return out.sort(); };
const dirs = [];
const built = (opts) => { const d = tmp(); dirs.push(d); return Object.assign(build(path.join(d, 'site'), opts), { dir: path.join(d, 'site') }); };

/* ============================ build ============================ */
test('build: publica só o necessário (nada de docs, tests, tools, .github, .jpeg, README) e todos os assets', () => {
  const b = built(), all = listAll(b.dir);
  for (const f of all) assert.ok(/^(index\.html|style\.css|art\.js|animais\.js|pesca\.js|rebanho\.js|floresta.js|fauna.js|save.js|game\.js|manifest\.webmanifest|service-worker\.js|pwa\/[^/]+|assets\/.+|r3d-[0-9a-f]{12}\/.+|assets3d\/.+)$/.test(f), 'arquivo inesperado publicado: ' + f);
  assert.ok(!all.some(f => /\.jpe?g$/i.test(f)), 'nenhum .jpeg');
  const src = listAll(path.join(ROOT, 'assets')); assert.deepStrictEqual(all.filter(f => f.startsWith('assets/')).map(f => f.slice(7)), src, 'os assets publicados são exatamente os do repositório (caixa dos nomes incluída)');
  for (const f of ['index.html', 'service-worker.js', 'manifest.webmanifest', 'pwa/icon-192.png', 'pwa/icon-512.png', 'pwa/icon-maskable-512.png', 'pwa/icon-180.png']) assert.ok(all.includes(f), 'falta ' + f);
});
test('build: determinístico (mesmo conteúdo → mesma versão, mesmos arquivos) e a versão pode ser forçada', () => {
  const a = built(), b = built(); assert.strictEqual(a.version, b.version); assert.match(a.version, /^[0-9a-f]{12}$/);
  assert.strictEqual(fs.readFileSync(path.join(a.dir, 'service-worker.js'), 'utf8'), fs.readFileSync(path.join(b.dir, 'service-worker.js'), 'utf8'));
  assert.strictEqual(built({ version: 'teste-1' }).version, 'teste-1');
});
test('build: index.html publicado — ?v= em TODO css/js, manifesto, ícone, meta de versão e registro do SW; o do repositório continua limpo', () => {
  const b = built({ version: 'v9' }), html = fs.readFileSync(path.join(b.dir, 'index.html'), 'utf8'), repo = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const f of ['style.css', 'art.js', 'animais.js', 'pesca.js', 'rebanho.js', 'floresta.js', 'fauna.js', 'save.js', 'game.js']) assert.ok(html.includes('"' + f + '?v=v9"'), f + ' sem ?v=');
  assert.ok(!/(?:href|src)="(?:style\.css|[a-z]+\.js)"/.test(html), 'sobrou css/js sem versão');
  for (const s of ['rel="manifest" href="manifest.webmanifest"', 'rel="apple-touch-icon"', 'name="theme-color"', 'name="fazenda-build" content="v9"', 'serviceWorker.register("service-worker.js")']) assert.ok(html.includes(s), 'falta ' + s);
  assert.ok(!/serviceWorker|manifest|fazenda-build/.test(repo), 'o index.html do repositório (file://) não deve registrar SW nem citar manifesto');
});
test('build: manifesto válido — ícones existem e têm o tamanho declarado; start_url/scope relativos (o site funciona na raiz do domínio ou numa subpasta)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.strictEqual(m.start_url, './'); assert.strictEqual(m.scope, './'); assert.ok(m.name && m.short_name && /^#[0-9a-f]{6}$/i.test(m.theme_color) && /^#[0-9a-f]{6}$/i.test(m.background_color));
  assert.ok(m.icons.some(i => i.sizes === '192x192' && i.purpose === 'any') && m.icons.some(i => i.sizes === '512x512' && i.purpose === 'any') && m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) {
    assert.ok(!i.src.startsWith('/'), 'src relativo: ' + i.src); const buf = fs.readFileSync(path.join(ROOT, i.src));
    assert.strictEqual(buf.toString('latin1', 1, 4), 'PNG'); const [w, h] = [buf.readUInt32BE(16), buf.readUInt32BE(20)]; assert.strictEqual(w + 'x' + h, i.sizes, i.src);
  }
});
test('service worker: marcadores trocados, lista de arquivos == o que foi publicado (nenhum a mais, nenhum a menos) e o código vai com ?v=', () => {
  const b = built({ version: 'v1' }), sw = fs.readFileSync(path.join(b.dir, 'service-worker.js'), 'utf8');
  assert.ok(sw.includes("const VERSION = 'v1';") && !/__VERSION__|__PRECACHE__/.test(sw));
  const files = listAll(b.dir).filter(f => f !== 'service-worker.js' && !b.files3d.includes(f)), pre = b.precache.map(u => u.split('?')[0]).sort();
  assert.deepStrictEqual(pre, files); assert.strictEqual(new Set(b.precache).size, b.precache.length, 'sem duplicados');
  for (const f of ['style.css', 'art.js', 'animais.js', 'pesca.js', 'rebanho.js', 'floresta.js', 'fauna.js', 'save.js', 'game.js']) assert.ok(b.precache.includes(f + '?v=v1'));
  assert.ok(b.precache.includes('index.html') && !b.precache.includes('service-worker.js'), 'o SW não guarda a si mesmo');
});
test('build: falha (código 1) se o index.html deixar de citar um arquivo de código — nunca publica um site pela metade', () => {
  const cp = require('child_process'), d = tmp(); dirs.push(d);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); assert.ok(html.includes('src="game.js"'));
  // roda o build num projeto-cópia mínimo com o index.html sem o game.js
  const proj = path.join(d, 'p'); fs.mkdirSync(proj); fs.cpSync(path.join(ROOT, 'tools'), path.join(proj, 'tools'), { recursive: true });
  for (const f of ['style.css', 'art.js', 'animais.js', 'pesca.js', 'rebanho.js', 'floresta.js', 'fauna.js', 'save.js', 'game.js', 'manifest.webmanifest']) fs.copyFileSync(path.join(ROOT, f), path.join(proj, f));
  fs.cpSync(path.join(ROOT, 'pwa'), path.join(proj, 'pwa'), { recursive: true }); fs.mkdirSync(path.join(proj, 'assets')); fs.copyFileSync(path.join(ROOT, 'assets', 'tile_bare.png'), path.join(proj, 'assets', 'tile_bare.png'));
  for (const f of ['r3d/main.js', 'assets3d/manifesto.json']) { fs.mkdirSync(path.join(proj, path.dirname(f))); fs.copyFileSync(path.join(ROOT, f), path.join(proj, f)); }
  fs.writeFileSync(path.join(proj, 'index.html'), html.replace('<script src="game.js"></script>', ''));
  const r = cp.spawnSync(process.execPath, [path.join(proj, 'tools', 'build-site.js'), '--out=_site'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 1, r.stdout + r.stderr); assert.match(r.stderr, /8 de 9/);
  fs.writeFileSync(path.join(proj, 'index.html'), html); const ok = cp.spawnSync(process.execPath, [path.join(proj, 'tools', 'build-site.js'), '--out=_site'], { encoding: 'utf8' });
  assert.strictEqual(ok.status, 0, ok.stderr);
});

/* ============================ o visual 3D no site (fase 11) ============================ */
test('3D: vai ao ar numa pasta com a versão no nome, com os créditos, e NADA dele entra no que o 2D baixa', () => {
  const b = built(), all = listAll(b.dir); assert.match(b.pasta3d, /^r3d-[0-9a-f]{12}$/); assert.ok(!all.some(f => f.startsWith('r3d/')), 'r3d/ sem versão misturaria módulos novos e antigos');
  assert.ok(!b.precache.some(u => /3d/i.test(u)), 'o 3D não entra no precache'); assert.ok(!b.files.some(f => /3d/i.test(f)));
  assert.deepStrictEqual(all.filter(f => /^(r3d-|assets3d\/)/.test(f)), [...b.files3d].sort());
  for (const f of [b.pasta3d + '/vendor/LICENSE-three.txt', 'assets3d/CREDITOS.md']) assert.ok(all.includes(f), 'a licença tem de ir junto: ' + f);
  assert.ok(fs.readFileSync(path.join(b.dir, 'index.html'), 'utf8').includes('<meta name="fazenda-3d" content="' + b.pasta3d + '">')); assert.ok(!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('fazenda-3d'));
});
test('3D: lista.json bate com os arquivos publicados (nome, tamanho e hash) e cabe com folga no limite do cache', () => {
  const b = built(), l = JSON.parse(fs.readFileSync(path.join(b.dir, b.pasta3d, 'lista.json'), 'utf8')), le = f => fs.readFileSync(path.join(b.dir, f));
  for (const [f, n] of Object.entries(l.codigo)) assert.strictEqual(le(b.pasta3d + '/' + f).length, n, f);
  for (const [f, [h, n]] of Object.entries(l.assets)) { const d = le('assets3d/' + f); assert.strictEqual(d.length, n, f); assert.strictEqual(require('crypto').createHash('sha256').update(d).digest('hex').slice(0, 12), h, f); }
  const n = Object.keys(l.codigo).length, a = Object.keys(l.assets).length; assert.strictEqual(n + a + 1 + 2, b.files3d.length, 'só a lista e os 2 textos ficam de fora');
  const lim = +fs.readFileSync(path.join(b.dir, 'service-worker.js'), 'utf8').match(/LIMITE_3D = (\d+)/)[1]; assert.ok(a + 2 * (n + 1) < lim * .75, 'aumente o LIMITE_3D: ' + (a + 2 * (n + 1)) + ' de ' + lim);
});
test('3D: todo import e todo asset citado existe com a MESMA caixa de letras (o Pages diferencia maiúsculas; o Windows não)', () => {
  const cod = new Set(listAll(path.join(ROOT, 'r3d'))), as = new Set(listAll(path.join(ROOT, 'assets3d'))); let n = 0;
  for (const f of cod) if (f.endsWith('.js')) for (const m of fs.readFileSync(path.join(ROOT, 'r3d', f), 'utf8').matchAll(/^(?:import|export|\}).*?from\s+'(\.[^']+)'/gm)) { n++; const alvo = path.posix.join(path.posix.dirname(f), m[1]); assert.ok(cod.has(alvo), f + ' importa ' + m[1]); }
  assert.ok(n > 60, 'imports lidos: ' + n);
  for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets3d/manifesto.json'), 'utf8')).modelos)) assert.ok(as.has(v.arquivo), k + ': ' + v.arquivo);
  for (const k of fs.readFileSync(path.join(ROOT, 'r3d/terreno.js'), 'utf8').match(/nomes = \[([^\]]+)\]/)[1].match(/\w+/g)) for (const s of ['_cor', '_normal']) assert.ok(as.has('terreno/' + k + s + '.webp'), k + s);
  assert.ok(as.has('terreno/ceu.hdr'));
});
test('3D: mudar só o 3D muda a pasta dele, mas não a versão do site nem o service worker (quem joga em 2D não baixa tudo de novo)', () => {
  const a = built(), b = built({ version3d: 'outra' }); assert.strictEqual(b.pasta3d, 'r3d-outra'); assert.strictEqual(a.version, b.version); assert.strictEqual(a.pasta3d, built().pasta3d, 'determinístico');
  const sw = x => fs.readFileSync(path.join(x.dir, 'service-worker.js'), 'utf8'); assert.strictEqual(sw(a), sw(b));
});

/* ============================ sprites do cavalo (sheet) ============================ */
const pngInfo = f => { const b = fs.readFileSync(f); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] }; };
test('cavalo: sheet.png, sheet.json e as constantes HORSE do animais.js batem entre si (tamanho, grade, pegada da sombra, quadro de repouso)', () => {
  const dir = path.join(ROOT, 'assets', 'animais', 'cavalo'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8')), png = pngInfo(path.join(dir, 'sheet.png'));
  assert.deepStrictEqual([png.w, png.h], meta.size, 'tamanho do PNG == json'); assert.strictEqual(png.colorType, 6, 'RGBA (fundo transparente)');
  assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme: colunas x célula');
  const src = fs.readFileSync(path.join(ROOT, 'animais.js'), 'utf8'), blk = /const HORSE = (\{[\s\S]*?\n  \});/.exec(src); assert.ok(blk, 'bloco HORSE no animais.js');
  const H = new Function('return ' + blk[1])();
  assert.deepStrictEqual(H.cell, meta.cell); assert.strictEqual(H.cols, meta.columns); assert.strictEqual(H.ref, meta.bodyHeight);
  assert.deepStrictEqual(H.foot, meta.footprintWidth); assert.deepStrictEqual(H.idle, meta.idleFrame); assert.deepStrictEqual(H.loop, meta.loop); assert.deepStrictEqual(H.ride, meta.ride);
  for (const d of meta.rows) assert.ok(meta.loop[d].includes(meta.idleFrame[d]) && meta.loop[d].every(i => i >= 0 && i < meta.columns), 'loop/repouso coerentes: ' + d);
  for (const d of meta.rows) assert.ok(meta.ride[d].length >= 2 && meta.ride[d].every(i => i >= 0 && i < meta.columns && !meta.loop[d].includes(i)), 'trote usa quadros próprios: ' + d);
  assert.deepStrictEqual(Object.keys(H.rows), meta.rows, 'ordem das linhas'); assert.deepStrictEqual(Object.values(H.rows), meta.rows.map((_, i) => i));
  for (const d of meta.rows) assert.ok(H.idle[d] >= 0 && H.idle[d] < meta.columns);
  const ic = pngInfo(path.join(dir, 'icon.png')); assert.deepStrictEqual([ic.w, ic.h], [96, 96], 'ícone da loja 96x96');
});
test('vaca: sheet.png, sheet.json e as constantes COW do animais.js batem entre si; os 8 PNGs antigos foram removidos e a loja usa o ícone novo', () => {
  const dir = path.join(ROOT, 'assets', 'animais', 'vaca'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8')), png = pngInfo(path.join(dir, 'sheet.png'));
  assert.deepStrictEqual([png.w, png.h], meta.size, 'tamanho do PNG == json'); assert.strictEqual(png.colorType, 6, 'RGBA (fundo transparente)');
  assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade uniforme: colunas x célula');
  const src = fs.readFileSync(path.join(ROOT, 'animais.js'), 'utf8'), blk = /const COW = (\{[\s\S]*?\n  \});/.exec(src); assert.ok(blk, 'bloco COW no animais.js');
  const C = new Function('return ' + blk[1])();
  assert.deepStrictEqual(C.cell, meta.cell); assert.strictEqual(C.cols, meta.columns); assert.strictEqual(C.ref, meta.bodyHeight);
  assert.deepStrictEqual(C.foot, meta.footprintWidth); assert.deepStrictEqual(C.idle, meta.idleFrame); assert.deepStrictEqual(C.loop, meta.loop);
  assert.deepStrictEqual(Object.keys(C.rows), meta.rows, 'ordem das linhas'); assert.deepStrictEqual(Object.values(C.rows), meta.rows.map((_, i) => i));
  for (const d of meta.rows) assert.ok(meta.loop[d].includes(meta.idleFrame[d]) && meta.loop[d].every(i => i >= 0 && i < meta.columns), 'loop/repouso coerentes: ' + d);
  const ic = pngInfo(path.join(dir, 'icon.png')); assert.deepStrictEqual([ic.w, ic.h], [96, 96], 'ícone da loja 96x96');
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['icon.png', 'sheet.json', 'sheet.png'], 'a pasta tem EXATAMENTE o que o jogo usa');
  const game = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'); assert.ok(src.includes('vaca/icon.png') && !/vaca\/(front|back|profile|bottomup|topdown)/.test(game + src), 'ninguém cita os sprites antigos');
});
test('cavalo: os 7 PNGs antigos foram removidos e a loja usa o ícone novo', () => {
  const dir = path.join(ROOT, 'assets', 'animais', 'cavalo'), left = fs.readdirSync(dir).sort();
  assert.deepStrictEqual(left, ['icon.png', 'sheet.json', 'sheet.png'], 'sobrou arquivo antigo: ' + left);
  const game = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'), animais = fs.readFileSync(path.join(ROOT, 'animais.js'), 'utf8'); assert.ok(animais.includes("cavalo/icon.png") && !/cavalo\/(front|back|profile|bottomup)/.test(game + animais), 'ninguém cita os sprites antigos');
});
test('personagens: walk_sheet.png × walk_sheet.json × constantes WALKERS do game.js batem nos DOIS (grade, altura, laço, repouso); pastas só com o que o jogo usa', () => {
  const game = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'), blk = /const WALKERS = (\{[\s\S]*?\n  \});/.exec(game); assert.ok(blk, 'bloco WALKERS no game.js');
  const WALKERS = new Function('return ' + blk[1])(), tools = /TOOL_SPRITES = (\[[^\]]*\])/.exec(game); assert.ok(tools); const T = new Function('return ' + tools[1])();
  assert.deepStrictEqual(Object.keys(WALKERS).sort(), ['fazendeira', 'fazendeiro', 'leandro']);
  for (const id of Object.keys(WALKERS)) {
    const dir = path.join(ROOT, 'assets', id), meta = JSON.parse(fs.readFileSync(path.join(dir, 'walk_sheet.json'), 'utf8')), png = pngInfo(path.join(dir, 'walk_sheet.png')), W = WALKERS[id];
    assert.strictEqual(meta.character, id, id + ': o json é do personagem certo');
    assert.deepStrictEqual([png.w, png.h], meta.size, id); assert.strictEqual(png.colorType, 6, id + ': RGBA (fundo transparente)'); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size);
    assert.deepStrictEqual(W.cell, meta.cell, id); assert.strictEqual(W.cols, meta.columns, id); assert.strictEqual(W.ref, meta.bodyHeight, id); assert.deepStrictEqual(W.loop, meta.loop, id); assert.deepStrictEqual(W.idle, meta.idleFrame, id);
    assert.deepStrictEqual(Object.keys(W.rows), meta.rows, id); assert.deepStrictEqual(Object.values(W.rows), meta.rows.map((_, i) => i), id);
    for (const d of meta.rows) assert.ok(meta.loop[d].includes(meta.idleFrame[d]) && meta.loop[d].every(i => i >= 0 && i < meta.columns), id + ': loop/repouso coerentes: ' + d);
    const front = pngInfo(path.join(dir, 'front.png')); assert.deepStrictEqual([front.w, front.h], meta.frontSize, id); assert.ok(front.h >= 300, id + ': retrato em alta (título e cartões mostram até 340 px)');
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), [...T.map(n => n + '.png'), 'front.png', 'walk_sheet.json', 'walk_sheet.png'].sort(), id + ': a pasta tem EXATAMENTE o que o jogo usa (sem sobras nem faltas)');
    assert.ok(new RegExp(id + ": \{[^}]*front: 'front\.png'").test(game), id + ': retrato front.png no CHARACTERS');
  }
  // diferenças de fonte tratadas
  const E = WALKERS.fazendeiro, K = WALKERS.fazendeira;
  assert.ok(!E.loop.up.includes(3), 'fazendeiro: o 4º quadro de costas (sem chapéu na fonte) fica fora do laço'); assert.ok(E.loop.right.length === 4 && E.loop.left.length === 4 && E.loop.down.length === 4, 'fazendeiro: o 5º quadro repetido fica fora do laço');
  assert.ok(Object.values(K.loop).every(l => l.length === 5), 'fazendeira: ciclo real de 5 quadros (nenhum repete o 1º)');
  assert.ok(!/BODY_SPRITES|front_stand|drawSide|drawFrontBack|walker: true/.test(game), 'sobrou código do desenho antigo (sprites estáticos com pernas giradas)');
});
test('rebanho (arte): sheets da ovelha e do coelho e props — cada PNG existe, é RGBA e tem o tamanho que o json declara; a grade das sheets fecha; a pasta não tem sobras', () => {
  for (const [animal, rows] of [['ovelha', 10], ['coelho', 8]]) {
    const dir = path.join(ROOT, 'assets', 'animais', animal), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8')), png = pngInfo(path.join(dir, 'sheet.png'));
    assert.strictEqual(png.colorType, 6, animal + ': RGBA'); assert.deepStrictEqual([png.w, png.h], [meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], animal + ': tamanho do PNG == célula x grade');
    assert.strictEqual(meta.rows.length, rows, animal + ': linhas');
    for (const r of meta.rows) { assert.ok(meta.frames[r] >= 1 && meta.frames[r] <= meta.columns, animal + '/' + r + ': quadros na grade'); assert.ok(meta.footprintWidth[r] > 0 && meta.footprintWidth[r] <= meta.cell[0], animal + '/' + r + ': pegada cabe na célula'); for (const f of meta.loop[r]) assert.ok(f < meta.frames[r], animal + '/' + r + ': laço dentro dos quadros'); }
    const ic = pngInfo(path.join(dir, 'icon.png')); assert.deepStrictEqual([ic.w, ic.h], [96, 96], animal + ': ícone da loja 96x96');
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['icon.png', 'sheet.json', 'sheet.png'], animal + ': a pasta tem EXATAMENTE o que o jogo usa');
  }
  const pd = path.join(ROOT, 'assets', 'animais', 'props'), pm = JSON.parse(fs.readFileSync(path.join(pd, 'rebanho.json'), 'utf8')).items;
  for (const [name, it] of Object.entries(pm)) { const png = pngInfo(path.join(pd, name + '.png')); assert.strictEqual(png.colorType, 6, name + ': RGBA'); assert.deepStrictEqual([png.w, png.h], it.size, name + ': tamanho do PNG == rebanho.json'); assert.ok(it.group && it.source && it.note, name + ': metadados'); }
  const an = pm.oficina_anim; assert.strictEqual(an.cell[0] * an.frames, an.size[0]); assert.deepStrictEqual(an.cell, pm.oficina.size, 'quadros da oficina têm o tamanho da oficina parada');
  for (const n of ['tesoura_tosa', 'fardos_feno', 'cocho_ovelha', 'estacao_tosquia', 'portao_aprisco', 'coelheira', 'bebedouro_coelho', 'tigela_racao', 'toca_coelho', 'canteiro_alface', 'la_bruta', 'fio_la', 'pele_coelho', 'carne_coelho', 'queijo', 'pele_curtida', 'oficina']) assert.ok(pm[n], 'falta o item do plano: ' + n);
});
test('border collie: sheet.png × sheet.json × constante COLLIE do animais.js batem (célula, linhas, pegadas, altura); os ciclos só citam poses que existem; a pasta só tem o que o jogo usa', () => {
  const src = fs.readFileSync(path.join(ROOT, 'animais.js'), 'utf8'), blk = /const COLLIE = (\{[\s\S]*?\n  \});/.exec(src); assert.ok(blk, 'bloco COLLIE no animais.js');
  const C = new Function('return ' + blk[1])(), dir = path.join(ROOT, 'assets', 'animais', 'collie'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'sheet.json'), 'utf8')), png = pngInfo(path.join(dir, 'sheet.png'));
  assert.strictEqual(png.colorType, 6, 'RGBA (fundo transparente)'); assert.deepStrictEqual([png.w, png.h], meta.size); assert.deepStrictEqual([meta.cell[0] * meta.columns, meta.cell[1] * meta.rows.length], meta.size, 'grade de 1 coluna');
  assert.deepStrictEqual(C.cell, meta.cell); assert.strictEqual(C.cols, meta.columns); assert.strictEqual(C.ref, meta.bodyHeight); assert.deepStrictEqual(Object.keys(C.rows), meta.rows); meta.rows.forEach((n, i) => assert.strictEqual(C.rows[n], i, n));
  assert.deepStrictEqual(C.foot, meta.footprintWidth);
  for (const [d, acts] of Object.entries(C.cycle)) { assert.ok(['right', 'left', 'down', 'up'].includes(d)); for (const [g, L] of Object.entries(acts)) { assert.ok(L.length >= 1 && L.every(r => r in C.rows), d + '/' + g + ' cita pose inexistente'); } }
  assert.deepStrictEqual(Object.keys(C.cycle).sort(), ['down', 'left', 'right', 'up']); for (const d of Object.keys(C.cycle)) assert.deepStrictEqual(Object.keys(C.cycle[d]).sort(), ['idle', 'run', 'walk']);
  assert.ok(C.cycle.right.idle[0].endsWith('right') && C.cycle.left.idle[0].endsWith('left'), 'parado de lado olha para o lado certo'); assert.strictEqual(meta.faces[C.cycle.right.walk[0]], 'right'); assert.strictEqual(meta.faces[C.cycle.left.run[0]], 'left');
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['sheet.json', 'sheet.png'], 'a pasta tem EXATAMENTE o que o jogo usa');
  assert.ok(/collie: \{ pen: null[^\n]*sheet: 'collie'/.test(src), 'KINDS.collie usa a sheet');
});
test('ovelha e coelho: sheet.png × sheet.json × constantes SHEEP/RABBIT do animais.js batem (célula, grade, linhas, pegada, quadros, repouso); recintos cabem no mapa', () => {
  const src = fs.readFileSync(path.join(ROOT, 'animais.js'), 'utf8');
  for (const [animal, NAME] of [['ovelha', 'SHEEP'], ['coelho', 'RABBIT']]) {
    const blk = new RegExp('const ' + NAME + ' = (\\{[\\s\\S]*?\\n  \\});').exec(src); assert.ok(blk, 'bloco ' + NAME + ' no animais.js');
    const C = new Function('return ' + blk[1])(), meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'animais', animal, 'sheet.json'), 'utf8'));
    assert.deepStrictEqual(C.cell, meta.cell, NAME + ': célula'); assert.strictEqual(C.cols, meta.columns, NAME + ': colunas'); assert.strictEqual(C.ref, meta.bodyHeight, NAME + ': altura de referência');
    assert.deepStrictEqual(Object.keys(C.rows), meta.rows, NAME + ': nomes das linhas, na ordem'); meta.rows.forEach((n, i) => assert.strictEqual(C.rows[n], i, NAME + ': linha ' + n));
    assert.deepStrictEqual(C.foot, meta.footprintWidth, NAME + ': pegada da sombra'); assert.deepStrictEqual(C.frames, meta.frames, NAME + ': quadros por linha'); assert.strictEqual(C.idle, 0); assert.strictEqual(meta.idle[meta.rows[0]], 0);
    if (animal === 'coelho') { assert.deepStrictEqual(C.hop, meta.loop.right, 'laço do pulo'); assert.deepStrictEqual(C.air, [meta.hopFrames.launch, meta.hopFrames.apex, meta.hopFrames.fall], 'quadros no ar'); }
    else { assert.deepStrictEqual(C.loop.walk, meta.loop.right, 'laço de andar'); assert.deepStrictEqual(C.loop.eat, meta.loop.eat_left, 'laço de pastar'); }
  }
  const pens = /const PENS = \{[\s\S]*?\n  \};/.exec(src); assert.ok(pens, 'PENS no animais.js');
  const areas = [...pens[0].matchAll(/area: \{ x0: (\d+), y0: (\d+), x1: (\d+), y1: (\d+) \}/g)].map(m => m.slice(1).map(Number)); assert.strictEqual(areas.length, 3, '3 recintos');
  const game = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'), mm = /MW = (\d+), MH = (\d+);/.exec(game); const [MW, MH] = [+mm[1], +mm[2]];
  for (const [x0, y0, x1, y1] of areas) assert.ok(x0 >= 3 && y0 >= 6 && x1 <= MW - 2 && y1 <= MH - 2, 'o recinto cabe no mapa (sem a moldura): ' + [x0, y0, x1, y1]);
  for (let i = 0; i < areas.length; i++) for (let j = i + 1; j < areas.length; j++) { const a = areas[i], c = areas[j]; assert.ok(a[2] < c[0] || c[2] < a[0] || a[3] < c[1] || c[3] < a[1], 'recintos ' + i + ' e ' + j + ' não se sobrepõem'); }
});
test('casa: casa.png × casa.json × constantes HOUSE_ART do game.js batem; o celeiro procedural foi removido do art.js', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'casa.json'), 'utf8')), png = pngInfo(path.join(ROOT, 'assets', 'casa.png'));
  assert.deepStrictEqual([png.w, png.h], meta.size); assert.strictEqual(png.colorType, 6, 'RGBA (fundo transparente)');
  const game = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8'), blk = /const HOUSE_ART = (\{[^;]*\});/.exec(game); assert.ok(blk, 'HOUSE_ART no game.js');
  const H = new Function('return ' + blk[1])(); assert.deepStrictEqual([H.w, H.h], meta.display); assert.deepStrictEqual(H.door, meta.door); assert.deepStrictEqual(H.lights, meta.lights);
  assert.ok(meta.display[0] <= 7 * 64 && meta.display[1] <= 5 * 64, 'cabe no bloco da casa (7x5 tiles)'); assert.ok(meta.lights.length >= 6);
  for (const [x, y] of [meta.door, ...meta.lights]) assert.ok(x > 0 && y > 0 && x < meta.display[0] && y < meta.display[1], 'ponto dentro do sprite: ' + x + ',' + y);
  assert.ok(/HOUSE\s*=\s*\{ x: 5,\s+y: 0, w: 7, h: 5 \}/.test(game), 'o bloco sólido da casa continua 7x5 em (5,0): a porta (linha 4, colunas 7-9) depende disto');
  const art = fs.readFileSync(path.join(ROOT, 'art.js'), 'utf8'); assert.ok(!/drawBarn|this\.barn|barn:/.test(art) && !/Art\.barn|BARN/.test(game), 'sobrou código do celeiro antigo');
  assert.ok(/HOUSE_X = HOUSE\.x \* TS \+ Math\.round/.test(game), 'a posição do sprite é arredondada (px inteiros)');
  assert.ok(game.includes("'casa'") && /IMGS\.casa/.test(game), 'o jogo carrega e desenha a casa');
  const porch = Math.round(H.door[0] + Math.round((7 * 64 - H.w) / 2) + 5 * 64); assert.ok(porch >= 7 * 64 && porch <= 10 * 64, 'a porta desenhada fica sobre a linha de interação (colunas 7-9): x=' + porch);
});
test('assets: toda imagem citada por literal no código existe com a CAIXA exata (o Pages é case-sensitive, o Windows não)', () => {
  const real = new Set(listAll(path.join(ROOT, 'assets')).map(f => 'assets/' + f)); let n = 0;
  for (const f of ['game.js', 'animais.js', 'pesca.js', 'rebanho.js', 'art.js', 'style.css', 'index.html']) {
    for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/assets\/[A-Za-z0-9_\-./]+\.(?:png|json)/g)) { n++; assert.ok(real.has(m[0]), f + ' cita ' + m[0] + ' que não existe (confira a caixa)'); }
  }
  assert.ok(n >= 4, 'achou poucas referências: ' + n);
});

/* ============================ service worker (sandbox) ============================ */
const ORIGIN = 'https://fazendalas.leankar.dev', BASE = ORIGIN + '/';
class Req { constructor(u, init = {}) { this.url = new URL(u, BASE).href; this.method = init.method || 'GET'; this.mode = init.mode || 'cors'; this.cache = init.cache || 'default'; } }
class Res { constructor(body, init = {}) { this.body = body; this.ok = init.ok !== false; this.type = init.type || 'basic'; this.status = this.ok ? 200 : 404; } text() { return Promise.resolve(this.body); } async json() { return JSON.parse(this.body); } async arrayBuffer() { return new TextEncoder().encode(this.body).buffer; } clone() { return new Res(this.body, { ok: this.ok, type: this.type }); } }
const stripQ = u => u.split('?')[0];
class FakeCache {
  constructor() { this.m = new Map(); }
  key(r) { return typeof r === 'string' ? new URL(r, BASE).href : r.url; }
  async addAll(reqs) { for (const r of reqs) { const res = await fakeNet(r); if (!res.ok) throw new Error('addAll: ' + r.url + ' → ' + res.status); this.m.set(r.url, res); } }
  async put(r, res) { this.m.set(this.key(r), res); }
  async keys() { return [...this.m.keys()].map(url => ({ url })); }
  async delete(r) { return this.m.delete(this.key(r)); }
  async match(r, o = {}) { const k = this.key(r); if (this.m.has(k)) return this.m.get(k); if (o.ignoreSearch) for (const [u, v] of this.m) if (stripQ(u) === stripQ(k)) return v; }
}
let net, caches, netLog;
async function fakeNet(r) { netLog.push(r.url); const h = net(r); if (h instanceof Error) throw h; return h; }

/* monta um SW da versão `ver` (build real) dentro de uma sandbox que compartilha `caches` e a "rede" `net(req)` */
const prontos = {};      // montar o site copia 40 MB: uma vez por versão
function loadSW(ver, htmlFor) {
  const b = prontos[ver] ||= built({ version: ver }), src = fs.readFileSync(path.join(b.dir, 'service-worker.js'), 'utf8'), handlers = {};
  const self = { location: new URL('service-worker.js', BASE), addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting: async () => { self.skipped = true; }, clients: { claim: async () => { self.claimed = true; } } };
  const ctx = vm.createContext({ self, caches, Request: Req, Response: Res, URL, Promise, setTimeout, clearTimeout, crypto: globalThis.crypto, Uint8Array, fetch: (r, o) => fakeNet(Object.assign(r instanceof Req ? r : new Req(r), o || {})) });
  vm.runInContext(src, ctx);
  const fire = async (type, ev) => { const ps = []; ev.waitUntil = p => ps.push(p); ev.respondWith = p => { ev.response = p; }; handlers[type](ev); await Promise.all(ps); return ev.response; };
  return { b, self, install: () => fire('install', {}), activate: () => fire('activate', {}), fetch: (req) => fire('fetch', { request: req }) };
}
const reset = (netImpl) => { netLog = []; net = netImpl; const store = new Map(); caches = { open: async n => { if (!store.has(n)) store.set(n, new FakeCache()); return store.get(n); }, keys: async () => [...store.keys()], delete: async n => store.delete(n), store }; };
const pageFor = ver => '<!doctype html><meta name="fazenda-build" content="' + ver + '"><title>jogo ' + ver + '</title>';
/* "servidor": serve a página da versão atual no ar, e qualquer outro arquivo com o nome */
const serverOf = () => { const s = { ver: 'v1', online: true, down: new Set() }; s.handler = r => { if (!s.online) return new Error('offline'); const p = stripQ(r.url); if (s.down.has(p)) return new Res('', { ok: false }); return new Res(p.endsWith('/') || p.endsWith('index.html') ? pageFor(s.ver) : 'conteudo de ' + r.url + ' ' + new URL(r.url).search); }; return s; };

test('SW install: guarda TUDO da lista; um arquivo que falha impede a instalação (o SW antigo continua valendo)', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1');
  await a.install(); const c = await caches.open('fazenda-las-v1'); assert.strictEqual(c.m.size, a.b.precache.length); assert.ok(a.self.skipped);
  assert.ok(netLog.length >= a.b.precache.length);
  reset(srv.handler); srv.down.add(BASE + 'assets/tile_bare.png'); const b = loadSW('v2');
  await assert.rejects(b.install(), /addAll/); assert.ok(!b.self.skipped, 'não assume o controle com instalação incompleta');
});
test('SW activate: apaga só os caches fazenda-las-* antigos — nunca o de outro projeto da mesma origem', async () => {
  const srv = serverOf(); reset(srv.handler); await caches.open('fazenda-las-v0'); await caches.open('outro-projeto-v1'); await caches.open('workbox-precache');
  const a = loadSW('v1'); await a.install(); await a.activate();
  assert.deepStrictEqual([...caches.store.keys()].sort(), ['fazenda-las-v1', 'outro-projeto-v1', 'workbox-precache']); assert.ok(a.self.claimed);
});
test('SW OFFLINE: depois de instalado, a página e todos os arquivos vêm do cache (nenhuma ida à rede)', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install(); await a.activate(); srv.online = false; netLog = [];
  for (const u of ['', 'index.html', 'index.html?debug', '?source=pwa']) { const res = await a.fetch(new Req(BASE + u, { mode: 'navigate' })); assert.ok((await res.text()).includes('jogo v1'), 'página offline: ' + u); }
  for (const u of a.b.precache) { const res = await a.fetch(new Req(u)); assert.ok(res.ok, u); }
  assert.strictEqual(netLog.length, 4, 'só as 4 navegações tentaram a rede (e caíram no cache); os arquivos não');
});
test('SW: imagem pedida com ?r= (nova tentativa do jogo) acha a do cache; script/css com ?v= de OUTRA versão NÃO é servido do cache (nunca mistura código)', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install(); srv.online = false;
  assert.ok((await a.fetch(new Req('assets/tile_bare.png?r=1'))).ok, 'png com ?r= vem do cache');
  await assert.rejects(a.fetch(new Req('game.js?v=v2')), /offline/); assert.ok((await a.fetch(new Req('game.js?v=v1'))).ok);
  await assert.rejects(a.fetch(new Req('game.js')), /offline/, 'sem ?v= também não: o HTML sempre cita com ?v=');
});
test('SW: com rede, a página vem da REDE (HTML novo chega) e só é guardada se for da versão do SW; um HTML novo não contamina o cache antigo', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install(); await a.activate();
  srv.ver = 'v2'; const res = await a.fetch(new Req(BASE, { mode: 'navigate' })); assert.ok((await res.text()).includes('jogo v2'), 'online: HTML novo');
  srv.online = false; const off = await a.fetch(new Req(BASE, { mode: 'navigate' })); assert.ok((await off.text()).includes('jogo v1'), 'o cache da v1 continua com o HTML da v1 (não citaria scripts ?v=v2 que ele não tem)');
});
test('SW: atualização v1 → v2 — a v2 instala e assume, apaga a v1, e offline passa a servir a v2 inteira', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install(); await a.activate();
  srv.ver = 'v2'; const b = loadSW('v2'); await b.install(); await b.activate();
  assert.deepStrictEqual([...caches.store.keys()], ['fazenda-las-v2']); srv.online = false;
  assert.ok((await (await b.fetch(new Req(BASE, { mode: 'navigate' }))).text()).includes('jogo v2')); assert.ok((await b.fetch(new Req('game.js?v=v2'))).ok);
  await assert.rejects(b.fetch(new Req('game.js?v=v1')), /offline/, 'código da v1 não sobrou no cache');
});
test('SW: página que o servidor recusa (404) não é guardada nem mascarada; sem rede e sem cache a falha é a normal; POST e outras origens passam direto', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install();
  srv.down.add(BASE + 'nada'); const r = await a.fetch(new Req(BASE + 'nada', { mode: 'navigate' })); assert.strictEqual(r.ok, false);
  const c = await caches.open('fazenda-las-v1'); assert.ok(!c.m.has(BASE + 'nada'));
  assert.strictEqual(await a.fetch(new Req(BASE + 'x', { method: 'POST' })), undefined, 'POST: o SW não responde (vai à rede)');
  assert.strictEqual(await a.fetch(Object.assign(new Req(BASE + 'x'), { url: 'https://outro.com/x.png' })), undefined, 'outra origem: o SW não responde');
  reset(srv.handler); const b = loadSW('v1'); srv.online = false; await assert.rejects(b.fetch(new Req(BASE, { mode: 'navigate' })), /offline/);
});
test('SW: rede travada (sem resposta) cai no cache depois do limite, em vez de deixar o jogador olhando uma tela em branco', async () => {
  const srv = serverOf(); reset(srv.handler); const a = loadSW('v1'); await a.install();
  net = r => (r.mode === 'navigate' ? new Promise(() => { /* nunca responde */ }) : srv.handler(r));
  const t0 = Date.now(); const res = await a.fetch(new Req(BASE, { mode: 'navigate' })); const dt = Date.now() - t0;
  assert.ok((await res.text()).includes('jogo v1')); assert.ok(dt >= 3500 && dt < 8000, 'esperou ~4 s: ' + dt);
});

/* ---- o cache do 3D: lista falsa pequena, para as regras ficarem à vista ---- */
const h12 = t => require('crypto').createHash('sha256').update(t).digest('hex').slice(0, 12);
const site3d = () => { const s = { ver: 'a', assets: { 'x.glb': 'vaca 1' }, online: true, velho: null, cheio: false };
  s.lista = () => ({ codigo: { 'main.js': 1 }, assets: Object.fromEntries(Object.entries(s.assets).map(([f, t]) => [f, [h12(t), t.length]])) });
  s.url = f => 'assets3d/' + f + '?v=' + h12(s.assets[f]);
  s.net = r => { if (!s.online) return new Error('offline'); const p = stripQ(r.url).slice(BASE.length), nao = new Res('', { ok: false });
    if (p.startsWith('r3d-')) return !p.startsWith('r3d-' + s.ver + '/') ? nao : new Res(p.endsWith('lista.json') ? JSON.stringify(s.lista()) : 'codigo ' + s.ver);
    const f = p.slice(9); return !(f in s.assets) ? nao : new Res(s.velho !== null && r.cache !== 'reload' ? s.velho : s.assets[f]); };
  return s; };
const guardados = async () => (await (await caches.open('fazenda3d')).keys()).map(r => r.url.slice(BASE.length)).sort();
const pede = async (sw, u) => (await sw.fetch(new Req(u))).text();
test('SW 3D: guarda conforme o uso, num cache à parte que o activate não apaga, e depois serve sem rede', async () => {
  const s = site3d(); reset(s.net); const a = loadSW('v1'); assert.strictEqual(await pede(a, 'r3d-a/main.js'), 'codigo a'); assert.strictEqual(await pede(a, s.url('x.glb')), 'vaca 1');
  await a.activate(); assert.deepStrictEqual(await guardados(), [s.url('x.glb'), 'r3d-a/main.js'].sort());
  s.online = false; assert.strictEqual(await pede(a, 'r3d-a/main.js'), 'codigo a'); assert.strictEqual(await pede(a, s.url('x.glb')), 'vaca 1'); await assert.rejects(a.fetch(new Req('r3d-a/outro.js')), /offline/);
});
test('SW 3D: a lista de uma versão nova limpa o que ela não cita, mas poupa a pasta de código anterior (aba aberta) e os assets iguais', async () => {
  const s = site3d(); s.assets['y.glb'] = 'porco'; reset(s.net); const a = loadSW('v1'), abre = async () => { for (const u of ['r3d-' + s.ver + '/lista.json', 'r3d-' + s.ver + '/main.js', ...Object.keys(s.assets).map(s.url)]) await pede(a, u); };
  await abre(); const vaca1 = s.url('x.glb'), porco = s.url('y.glb'); s.ver = 'b'; s.assets['x.glb'] = 'vaca 2'; netLog = []; await abre();
  assert.ok(!netLog.some(u => u.includes('y.glb')), 'o porco não mudou: não baixa de novo'); let g = await guardados(); assert.ok(!g.includes(vaca1) && g.includes(porco) && g.includes(s.url('x.glb')));
  assert.strictEqual(await pede(a, 'r3d-a/main.js'), 'codigo a', 'a aba aberta com a versão a ainda abre o 3D'); s.ver = 'c'; await abre(); g = await guardados();
  assert.ok(!g.some(u => u.startsWith('r3d-a/')) && g.includes('r3d-b/main.js') && g.includes('r3d-c/main.js'), g.join(' '));
});
test('SW 3D: conteúdo que não bate com o hash (CDN atrasada depois do deploy) é pedido de novo; se continuar errado, serve mas não guarda', async () => {
  const s = site3d(); s.velho = 'vaca 0'; reset(s.net); const a = loadSW('v1'); assert.strictEqual(await pede(a, s.url('x.glb')), 'vaca 1', 'a segunda tentativa pula o cache HTTP'); assert.strictEqual((await guardados()).length, 1);
  reset(s.net); const u = s.url('x.glb'); s.assets['x.glb'] = 'vaca 9'; assert.strictEqual(await pede(loadSW('v1'), u), 'vaca 9'); assert.deepStrictEqual(await guardados(), []);
});
test('SW 3D: 404 não é guardado; sem espaço o jogo segue pela rede; passou do limite, saem os mais antigos', async () => {
  const s = site3d(); reset(s.net); const a = loadSW('v1'); assert.strictEqual((await a.fetch(new Req('r3d-velha/main.js'))).ok, false); assert.deepStrictEqual(await guardados(), []);
  const c = await caches.open('fazenda3d'), put = c.put; c.put = async () => { throw new Error('QuotaExceededError'); }; assert.strictEqual(await pede(a, s.url('x.glb')), 'vaca 1'); c.put = put;
  for (let i = 0; i < 405; i++) await pede(a, 'r3d-a/m' + i + '.js'); const g = await guardados(); assert.strictEqual(g.length, 400); assert.ok(!g.includes('r3d-a/m4.js') && g.includes('r3d-a/m5.js') && g.includes('r3d-a/m404.js'));
});

(async () => {
  let pass = 0, fail = 0;
  for (const [name, fn] of tests) {
    try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('o teste travou (20 s)')), 20000).unref())]); pass++; console.log('ok     ' + name); } catch (e) { fail++; console.log('FALHOU ' + name + '\n   ✗ ' + (e && e.message || e).split('\n')[0]); if (process.env.VERBOSE) console.log(e && e.stack); }
  }
  for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* ignora */ } }
  console.log('\n' + pass + ' testes passaram, ' + fail + ' falharam');
  process.exit(fail ? 1 : 0);
})();
