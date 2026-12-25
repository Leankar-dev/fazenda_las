'use strict';
/* Testes UNITÁRIOS da fase 8 do 3D, em Node puro: a hora do dia (r3d/luz.js), a chuva (r3d/clima.js) e as partículas (r3d/efeitos.js):   node tests/clima3d.test.js */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), { abre } = require('./glb.js');
const M = 1.1 / 64, perto = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} e não ${b}`), brilho = c => c[0] * .3 + c[1] * .59 + c[2] * .11, JOGO = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const horas = (a, b, n = 400) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

async function cenario() {
  const T = await abre('vendor/three.module.js'), L = await abre('luz.js'), { criaUniformes } = await abre('vegetacao.js'), cena = new T.Scene(), uni = criaUniformes(), luz = L.criaLuz(cena, uni), cam = new T.PerspectiveCamera(42, 16 / 9, .3, 400), centro = new T.Vector3(10, 1, 20); luz.qualidade(2048); cam.position.set(10, 9, 30);
  const q = { hora: 12, tempo: 0, chuva: false, jogador: { x: 10 / M, y: 20 / M }, estruturas: [{ tipo: 'casa', x: 500, y: 300 }, { tipo: 'emporio', x: 1000, y: 300 }] };
  return { T, L, cena, uni, luz, cam, centro, q, em: (h, c = 0) => { q.hora = h; return luz.atualiza(q, c, centro, cam); } };
}

test('luz: branca das 8h às 17h, laranja no fim da tarde, azul à noite, como lightColor() no 2D', async () => {
  const { luzDe } = await abre('luz.js'), a = luzDe(8), b = luzDe(17), t = luzDe(18.5), n = luzDe(23.9);
  assert.deepStrictEqual(a.luz, b.luz); assert.strictEqual(a.forca, b.forca); assert.strictEqual(a.noite, 0); assert.ok(t.luz[0] > t.luz[2] * 1.8, 'laranja'); assert.ok(n.luz[2] > n.luz[0] * 1.4 && n.ceu[2] > n.ceu[0] * 1.4, 'azul'); assert.strictEqual(n.noite, 1);
  assert.deepStrictEqual(luzDe(5), luzDe(6)); assert.deepStrictEqual(luzDe(25), luzDe(24));
});
test('luz: a noite é escura mas legível, e a chuva escurece o dia mais do que a noite', async () => {
  const { luzDe } = await abre('luz.js'), total = l => l.forca * brilho(l.luz) * l.dir[1] + l.forcaCeu * brilho(l.ceu) + l.ambiente, d = total(luzDe(12)), n = total(luzDe(23.9)); assert.ok(n < d * .75 && n > d * .3, `noite ${n} dia ${d}`);
  for (const h of horas(6, 24)) assert.ok(total(luzDe(h)) > n * .72, 'mais escuro que a meia-noite às ' + h + ': ' + total(luzDe(h)) + ' < ' + n); const cai = h => total(luzDe(h, 1)) / total(luzDe(h)); assert.ok(cai(12) < .6 && cai(23.9) > .75, cai(12) + ' ' + cai(23.9)); assert.ok(luzDe(12, 1).longe < luzDe(12).longe * .7, 'a chuva fecha a vista');
});
test('sol e lua: o sol vai de leste a oeste, a lua assume com a luz apagada, e nada salta de um minuto para o outro', async () => {
  const { luzDe, TROCA } = await abre('luz.js'); assert.ok(luzDe(6.5).dir[0] > .5 && luzDe(18).dir[0] < -.5, 'leste → oeste'); assert.ok(luzDe(12).dir[1] > luzDe(7).dir[1] && luzDe(12).dir[1] > luzDe(18).dir[1], 'mais alto ao meio-dia');
  assert.ok(!luzDe(TROCA - .01).lua && luzDe(TROCA + .01).lua); assert.ok(luzDe(TROCA - .01).forca < .05 && luzDe(TROCA + .01).forca < .05, 'a troca acontece no escuro');
  let a = luzDe(6); for (const h of horas(6, 24, 18 * 60)) { const b = luzDe(h); perto(Math.hypot(...b.dir), 1, 1e-9, 'direção unitária'); assert.ok(b.dir[1] > Math.sin(23 * Math.PI / 180), 'sombra comprida demais às ' + h); if (a.lua === b.lua) assert.ok(Math.hypot(...a.dir.map((v, i) => v - b.dir[i])) < .02, 'a direção saltou às ' + h); assert.ok(Math.abs(a.forca - b.forca) < .06 && Math.abs(a.ambiente - b.ambiente) < .02 && Math.abs(a.forcaCeu - b.forcaCeu) < .04, 'a força saltou às ' + h); a = b; }
});
test('sombra: anda em passos de um texel, vista de onde a luz vem, e não foge do jogador', async () => {
  const { T, L } = await cenario(), passo = 2 * L.RAIO / 2048; for (const h of [7, 12, 18, 22]) {
    const d = new T.Vector3(...L.luzDe(h).dir), x = new T.Vector3(0, 1, 0).cross(d).normalize(), y = d.clone().cross(x), dif = []; for (let i = 0; i < 50; i++) { const p = new T.Vector3(3 + i * .0131, 0, 7 + i * .0077), s = L.encaixa(p.clone(), d, passo); assert.ok(s.distanceTo(p) < passo); dif.push(s.dot(x) / passo, s.dot(y) / passo); }
    for (const v of dif) perto(v, Math.round(v), 1e-6, 'fora da grade às ' + h); }
});
test('lâmpadas: varanda, empório e lanterna acendem ao anoitecer, sem nunca mudar a quantidade de luzes', async () => {
  const c = await cenario(), conta = () => { let n = 0; c.cena.traverse(o => { if (o.isLight && o.visible) n++; }); return n; }, n = conta(); assert.strictEqual(c.luz.pontos.length, 3);
  c.em(12); assert.ok(c.luz.pontos.every(p => p.intensity === 0) && c.luz.halos.every(h => !h.visible)); assert.strictEqual(conta(), n); c.em(22); assert.ok(c.luz.pontos.every(p => p.intensity > 3) && c.luz.halos.every(h => h.visible)); assert.strictEqual(conta(), n);
  perto(c.luz.pontos[0].position.x, 500 * M + .38, 1e-9, 'varanda'); const l = c.luz.pontos[2].position; assert.ok(Math.hypot(l.x - 10, l.z - 20) < 1.2 && l.z > 20, 'a lanterna fica do lado da câmera'); c.q.jogador.x += 640; c.em(22); perto(c.luz.pontos[2].position.x - l.x, 0, 1e-9, 'mesmo vetor'); assert.ok(c.luz.pontos[2].position.x > 20, 'segue o jogador');
  c.q.estruturas = []; c.em(22); assert.strictEqual(c.luz.pontos[0].intensity, 0); assert.ok(!c.luz.halos[0].visible); c.luz.descarta();
});
test('a folhagem, a névoa e o céu escurecem junto', async () => {
  const c = await cenario(); c.em(12); const d = c.uni.uCeu.value.clone(), e = c.cena.environmentIntensity, f = c.cena.fog.color.clone(); assert.deepStrictEqual(d.toArray().map(v => +v.toFixed(3)), [.42, .47, .52], 'de dia, a cor de sempre'); perto(e, .55, 1e-9, 'céu de dia');
  c.em(23.9); const n = c.uni.uCeu.value; assert.ok(n.r < d.r * .3 && n.b / n.r > d.b / d.r * 1.2, 'escura e azulada'); assert.ok(c.cena.environmentIntensity < e * .4 && c.cena.fog.color.r < f.r * .3); c.em(12); perto(c.uni.uCeu.value.r, .42, 1e-9, 'volta de manhã');
});

test('chuva: começa e para aos poucos, abre já molhada, e nenhum buffer é reenviado', async () => {
  const T = await abre('vendor/three.module.js'), { criaClima } = await abre('clima.js'), centro = new T.Vector3(), c = criaClima(), q = { chuva: false, tempo: 0 }, passo = (s, dt = .05) => { let v; for (let t = 0; t < s - 1e-9; t += dt) { q.tempo += dt; v = c.atualiza(q, dt, centro); } return v; };
  assert.strictEqual(passo(.1), 0); assert.ok(!c.gotas.visible && !c.aneis.visible); q.chuva = true; const m = passo(.5); assert.ok(m > .2 && m < .5, m); assert.ok(c.gotas.visible); assert.strictEqual(passo(3), 1); q.chuva = false; assert.ok(passo(.5) > .5); assert.strictEqual(passo(3), 0); assert.ok(!c.gotas.visible);
  for (const o of [c.gotas, c.aneis]) for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) assert.strictEqual(a.version, 0); const d = criaClima(); assert.strictEqual(d.atualiza({ chuva: true, tempo: 0 }, .016, centro), 1); c.descarta(); d.descarta();
});
test('shaders: chaves e parênteses fecham (um // no meio da linha come o resto dela, e o Node não compila GLSL)', async () => {
  const { criaClima } = await abre('clima.js'), { criaEfeitos } = await abre('efeitos.js'), c = criaClima(), e = criaEfeitos(camada(), () => null);
  for (const m of [c.gotas.material, c.aneis.material, e.pontos.material]) for (const s of [m.vertexShader, m.fragmentShader]) { const l = s.replace(/\/\*[^]*?\*\//g, '').replace(/\/\/.*/g, ''); for (const [a, b] of ['{}', '()']) assert.strictEqual(l.split(a).length, l.split(b).length, l); assert.ok(!/\S[ \t]*#include/.test(l), '#include tem de abrir a linha'); }
});

// um HTML de mentira: só o que os textos usam
function camada() { const filhos = []; global.document = { createElement: () => ({ style: {}, hidden: false, textContent: '' }) }; return { filhos, appendChild: o => (filhos.push(o), o), replaceChildren: () => { filhos.length = 0; } }; }
const TOM = [1, 1, 1], base = o => ({ x: 100, y: 200, y0: 200, h: 0, alto: 0, vx: 0, vy: 0, life: 0, max: 1, r: 3, c: '#ff0000', rot: 1, ...o });

test('partículas: todo tipo que o game.js cria tem tradução', async () => {
  const { FORMA, DE_OUTROS } = await abre('efeitos.js'), usados = new Set([...JOGO.matchAll(/(?:parts\.push|nasce)\(\{ k: '(\w+)'/g), ...JOGO.matchAll(/kind: '(leaf|spark|dot)'/g)].map(m => m[1])); assert.ok(usados.size >= 9, [...usados].join());
  for (const k of usados) assert.ok(FORMA[k] !== undefined || DE_OUTROS.includes(k) || ['text', 'fly'].includes(k), 'sem tradução: ' + k); for (const m of JOGO.matchAll(/parts\.push\(\{ k: '(\w+)'/g)) assert.ok(['ring', 'catch', 'ghost', 'fall', 'leaf'].includes(m[1]), m[1] + ' tem de nascer por nasce(), que diz a altura');
});
test('partículas: o y da tela vira chão e altura', async () => {
  const { lugarDe } = await abre('efeitos.js'), s = [0, 0, 0], p = base({ y: 170, y0: 170, h: 30 }); lugarDe(p, s); perto(s[0], 100 * M, 1e-9, 'x'); perto(s[1], 30 * M, 1e-9, 'altura'); perto(s[2], 200 * M, 1e-9, 'o chão é embaixo dela'); p.y = 150; lugarDe(p, s); perto(s[1], 50 * M, 1e-9, 'subiu'); perto(s[2], 200 * M, 1e-9, 'subir não a leva para o norte');
  p.y = 400; lugarDe(p, s); perto(s[1], .02, 1e-9, 'para no chão'); p.y = 170; p.alto = 100; lugarDe(p, s); perto(s[1], 130 * M, 1e-9, 'altura a mais do 3D'); p.vz = 60; p.life = .5; lugarDe(p, s); perto(s[2], 230 * M, 1e-9, 'vz'); lugarDe(base({ k: 'ring', y: 210 }), s); assert.ok(s[1] < .05); perto(s[2], 210 * M, 1e-9, 'anel');
  const f = base({ k: 'leaf', max: 6, life: 0 }); lugarDe(f, s); const alto = s[1]; f.life = 5.9; lugarDe(f, s); assert.ok(alto > 3 && s[1] < .2, 'a folha ao vento cai do alto até o chão');
});
test('partículas: um desenho só, com forma, cor e opacidade; o excesso é ignorado', async () => {
  const { criaEfeitos, CABE, FORMA } = await abre('efeitos.js'), e = criaEfeitos(camada(), () => null), q = { jogador: { x: 0, y: 0 }, particulas: [base({ k: 'dot' }), base({ k: 'ring', r: 4, grow: 20, life: .5, c: 'rgba(0,255,0,.9)' }), base({ k: 'heart' }), base({ k: 'ghost' }), base({ k: 'spark' })] };
  e.atualiza(q, TOM); assert.strictEqual(e.pontos.geometry.drawRange.count, 4 * 6); const L = CABE * 4; assert.deepStrictEqual([0, 1, 2, 3].map(i => e.dados[L * 2 + i * 4]), [FORMA.dot, FORMA.ring, FORMA.heart, FORMA.spark]); assert.deepStrictEqual([...e.dados.slice(L, L + 4)], [1, 0, 0, 1]); assert.deepStrictEqual([...e.dados.slice(L + 4, L + 7)], [0, 1, 0]); perto(e.dados[4 + 3], 14 * M, 1e-6, 'o anel abre'); perto(e.dados[L + 7], .4, 1e-6, 'e some');
  q.particulas = Array.from({ length: CABE + 50 }, () => base({ k: 'dot' })); e.atualiza(q, TOM); assert.strictEqual(e.pontos.geometry.drawRange.count, CABE * 6); q.particulas = []; e.atualiza(q, TOM); assert.ok(!e.pontos.visible); for (const a of Object.values(e.pontos.geometry.attributes)) assert.strictEqual(a.version, 0, 'buffer reenviado'); e.descarta();
});
test('textos: viram HTML no ponto certo da tela, são reaproveitados e somem; o item voa até o peito', async () => {
  const { criaEfeitos } = await abre('efeitos.js'), c = camada(); let onde = null; const e = criaEfeitos(c, (x, y, a) => (onde = [x, y, a], x < 0 ? null : { x: 300, y: 200 })), p = base({ k: 'text', text: '+1 <b>milho</b>', c: '#fff', y: 170, y0: 170, h: 30 }), q = { jogador: { x: 400, y: 200 }, particulas: [p] };
  e.atualiza(q, TOM); perto(onde[0], 100, 1e-6, 'x'); perto(onde[1], 200, 1e-6, 'y'); perto(onde[2], 30 * M, 1e-9, 'altura'); const o = c.filhos[0]; assert.strictEqual(o.textContent, '+1 <b>milho</b>'); assert.match(o.style.transform, /300\.0px, 200\.0px/); assert.ok(!o.hidden); p.x = -5; e.atualiza(q, TOM); assert.ok(o.hidden, 'atrás da câmera'); q.particulas = []; e.atualiza(q, TOM); assert.ok(o.hidden && e.textos.size === 0);
  q.particulas = [base({ k: 'text', text: 'z' })]; e.atualiza(q, TOM); assert.strictEqual(c.filhos.length, 1, 'o mesmo elemento'); assert.ok(!o.hidden && o.textContent === 'z');
  const f = base({ k: 'fly', img: { width: 48, height: 48 }, bend: 20, h: 10, y: 190, y0: 190 }); q.particulas = [f]; e.atualiza(q, TOM); perto(e.itens[0].position.x, 100 * M, 1e-6, 'sai da planta'); f.life = 1; e.atualiza(q, TOM); perto(e.itens[0].position.x, 400 * M, 1e-6, 'chega ao jogador'); perto(e.itens[0].position.y, 1.15, 1e-6, 'no peito'); q.particulas = []; e.atualiza(q, TOM); assert.ok(e.itens.every(i => !i.visible)); e.descarta(); assert.strictEqual(c.filhos.length, 0);
});
