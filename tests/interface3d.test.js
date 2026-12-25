'use strict';
/* Testes UNITÁRIOS da interface do 3D (alvo, etiquetas, balões, câmera, toque), em Node puro, sem navegador:   node tests/interface3d.test.js */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), { pathToFileURL } = require('url');
const abre = n => import(pathToFileURL(path.join(__dirname, '..', 'r3d', n)).href), L = 1280, A = 720;

/* ---- um documento de mentira: o mínimo que rotulos.js usa ---- */
let medidas = 0;
const elemento = () => ({ className: '', hidden: false, textContent: '', style: {}, attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = v; }, appendChild(o) { this.children.push(o); return o; }, replaceChildren() { this.children.length = 0; }, get offsetWidth() { medidas++; return this.textContent.length * 8; }, offsetHeight: 26 });
global.document = { createElement: elemento };
const lugar = o => /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(o.style.transform).slice(1).map(Number);
const quadro = o => ({ tempo: 0, jogador: { x: 0, y: 0 }, alvo: null, baloes: [], pesca: { linha: null }, ...o });
const alvo = o => ({ x: 0, y: 0, bom: true, motivo: '', dica: '', id: '', ...o });
const rotulos = async (projeta = (x, y, h) => ({ x: 600 + x, y: 400 + y - h * 50 }), altura = () => 0) => { const R = await abre('rotulos.js'), camada = elemento(), r = R.criaRotulos(camada, projeta, altura); r.tamanho(L, A); return { R, r, camada }; };

/* ---- o alvo ---- */
test('alvo: "pode", "não pode" e "nada" têm FORMAS diferentes, não só cores', async () => {
  const { formaDe, DESENHOS, criaAlvo } = await abre('alvo.js');
  assert.deepStrictEqual([alvo({}), alvo({ bom: false, motivo: 'Use a picareta (5)' }), alvo({ bom: false }), null].map(formaDe), ['pode', 'nao', 'nada', '']);
  const f = Object.values(DESENHOS).map(q => JSON.stringify(q)); assert.strictEqual(new Set(f).size, 3);
  for (const q of Object.values(DESENHOS).flat()) for (const [x, z] of q) assert.ok(Math.abs(x) <= .55 && Math.abs(z) <= .55, 'sai do tile');
  const a = criaAlvo(), vis = () => a.grupo.children.filter(o => o.visible).length;
  for (const o of [{}, { bom: false, motivo: 'x' }, { bom: false }]) { a.atualiza(quadro({ alvo: alvo({ ...o, x: 640, y: 320 }) })); assert.strictEqual(vis(), 1); assert.ok(a.grupo.visible && Math.abs(a.grupo.position.x - 11) < 1e-6 && Math.abs(a.grupo.position.z - 5.5) < 1e-6); }
  a.atualiza(quadro({})); assert.strictEqual(a.grupo.visible, false); a.descarta();
});
test('alvo: parado para quem pediu menos movimento', async () => {
  const { criaAlvo } = await abre('alvo.js'), brilho = calmo => { const a = criaAlvo(), v = new Set(); for (let t = 0; t < 1; t += .1) { a.atualiza(quadro({ tempo: t, alvo: alvo({}) }), calmo); a.grupo.traverse(o => { if (o.isMesh && o.parent.visible) v.add(o.material.opacity.toFixed(3)); }); } return v.size; };
  assert.ok(brilho(false) > 6); assert.ok(brilho(true) <= 3);
});

/* ---- etiquetas ---- */
test('cabe(): a caixa nunca sai da tela, e some quando o alvo está longe demais', async () => {
  const { cabe, MARGEM: m } = await abre('rotulos.js');
  assert.deepStrictEqual(cabe({ x: 600, y: 400 }, 100, 30, L, A), { x: 550, y: 370 });
  for (const x of [-100, 0, 5, 640, 1279, 1400]) for (const y of [-80, 0, 10, 719, 800]) { const p = cabe({ x, y }, 200, 30, L, A); assert.ok(p.x >= m && p.x + 200 <= L - m && p.y >= m && p.y + 30 <= A - m, [x, y, p.x, p.y].join()); }
  assert.strictEqual(cabe({ x: -900, y: 300 }, 100, 30, L, A), null); assert.strictEqual(cabe({ x: 600, y: 1200 }, 100, 30, L, A), null); assert.strictEqual(cabe(null, 100, 30, L, A), null);
});
test('a etiqueta diz a dica do alvo, por cima dele, e só mede o texto quando ele muda', async () => {
  const { r } = await rotulos(undefined, id => id === 'vaca' ? 1.5 : 0); medidas = 0;
  for (let i = 0; i < 20; i++) r.atualiza(quadro({ alvo: alvo({ dica: 'E — Ordenhar', id: 'vaca' }) })); assert.strictEqual(medidas, 1); assert.strictEqual(r.dica.textContent, 'E — Ordenhar'); const alta = lugar(r.dica)[1];
  r.atualiza(quadro({ alvo: alvo({ dica: 'E — Ordenhar' }) })); assert.ok(lugar(r.dica)[1] > alta + 40, 'acima da cabeça do bicho');
  r.atualiza(quadro({ alvo: alvo({ dica: 'Use a picareta (5)', bom: false }) })); assert.strictEqual(medidas, 2); assert.match(r.dica.className, /nao/); r.atualiza(quadro({ alvo: alvo({}) })); assert.strictEqual(r.dica.hidden, true); r.atualiza(quadro({})); assert.strictEqual(r.dica.hidden, true);
  assert.strictEqual(r.dica.attrs.role, 'status');
});
test('balões: só os mais próximos, nunca mais elementos do que o limite, e não no próprio alvo', async () => {
  const { R, r, camada } = await rotulos(), antes = camada.children.length, l = Array.from({ length: 40 }, (_, i) => ({ dono: 'b' + i, x: (40 - i) * 8, y: 0, icone: i + '.png' }));
  r.atualiza(quadro({ baloes: l })); assert.strictEqual(camada.children.length, antes); const vis = () => r.pool.filter(p => !p.o.hidden).map(p => p.src).sort();
  assert.deepStrictEqual(vis(), l.slice(-R.BALOES).map(b => b.icone).sort()); r.atualiza(quadro({ baloes: l, alvo: alvo({ id: 'b39', dica: 'E — Pegar carne' }) })); assert.ok(!vis().includes('39.png'));
  r.atualiza(quadro({ baloes: [{ dono: 'x', x: 5000, y: 0, icone: 'x.png' }] })); assert.deepStrictEqual(vis(), []); r.atualiza(quadro({})); assert.deepStrictEqual(vis(), []);
  r.descarta(); assert.strictEqual(camada.children.length, 0);
});
test('o "!" aparece sobre a cabeça só enquanto o peixe morde', async () => {
  const { r } = await rotulos(); for (const [fase, v] of [['wait', false], ['bite', true], ['fight', false]]) { r.atualiza(quadro({ pesca: { linha: { fase } } })); assert.strictEqual(!r.fisga.hidden, v, fase); } r.atualiza(quadro({})); assert.strictEqual(r.fisga.hidden, true);
});

/* ---- câmera ---- */
const camera = async (w = L, h = A) => { const C = await abre('camera.js'), c = C.criaCamera(), anda = (s = 2) => { for (let i = 0; i < s * 60; i++) c.atualiza({ x: 2000, y: 1000 }, 1 / 60); }; c.tamanho(w, h); anda(.1); return { C, c, anda }; };
const dif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
test('R: a câmera vai para as costas do jogador, olhe ele para onde olhar; de novo, norte para cima', async () => {
  const { c, anda } = await camera(), olha = [[0, 1], [0, -1], [-1, 0], [1, 0]];
  for (let dir = 0; dir < 4; dir++) {
    c.gira(1.1 + dir, .3); assert.strictEqual(c.atras(dir), 'atras'); anda(); const p = c.projeta(2000, 1000), f = c.projeta(2000 + olha[dir][0] * 128, 1000 + olha[dir][1] * 128); assert.ok(f.y < p.y - 20 && Math.abs(f.x - p.x) < 1, 'à frente do jogador = para cima na tela, dir ' + dir);
    if (dir !== 1) { assert.strictEqual(c.atras(dir), 'norte'); anda(); assert.ok(dif(c.giro(), 0) < .01); }
  }
  c.atras(0); c.atualiza({ x: 2000, y: 1000 }, 1 / 60); const meio = c.giro(); c.gira(.01, 0); anda(); assert.ok(dif(c.giro(), meio + .01) < 1e-6, 'girar com a mão interrompe a volta');
});
test('movimento reduzido: a volta é um corte, sem deslizar', async () => { const { c } = await camera(); c.opcoes.calmo = true; c.gira(1, 0); c.atras(0); c.atualiza({ x: 2000, y: 1000 }, 1 / 60); assert.ok(dif(c.giro(), Math.PI) < 1e-6); });
test('três distâncias prontas, em roda, a partir de qualquer zoom', async () => {
  const { C, c } = await camera(); assert.deepStrictEqual([1, 2, 3, 4].map(() => c.proxima()), [2, 0, 1, 2]); c.aproxima(.5); assert.strictEqual(c.proxima(), 1); assert.strictEqual(c.distancia(), C.DISTANCIAS[1]);
  const pe = (await camera(360, 640)).c; pe.aproxima(.01); pe.proxima(); assert.ok(pe.distancia() > C.DISTANCIAS[0], 'em pé, o "perto" fica mais longe');
});
test('sensibilidade e inversão valem para o arrasto, não para as teclas', async () => {
  const gira = async op => { const { c, anda } = await camera(); Object.assign(c.opcoes, op); const y0 = c.cam.position.y; c.arrasta(100, 40); anda(.1); return [c.giro(), c.cam.position.y - y0]; };
  const [g, i] = await gira({}); assert.ok(g < 0 && i > 0); assert.ok(Math.abs((await gira({ sens: 2 }))[0] - g * 2) < 1e-9); const x = await gira({ invX: true }), y = await gira({ invY: true }); assert.ok(Math.abs(x[0] + g) < 1e-9 && Math.abs(x[1] - i) < 1e-6); assert.ok(Math.abs(y[0] - g) < 1e-9 && y[1] < 0);
  const { c } = await camera(); c.opcoes.invX = true; c.gira(.5, 0); assert.ok(Math.abs(c.giro() - .5) < 1e-9);
});
test('tela em pé: a cena sobe para o tile da frente não ficar sob os botões, e a mira continua certa', async () => {
  const { c } = await camera(360, 640), p = c.projeta(2000, 1000, 1), deitada = (await camera(640, 360)).c.projeta(2000, 1000, 1); assert.ok(Math.abs(p.x - 180) < .5 && p.y < 640 * .42, JSON.stringify(p)); assert.ok(Math.abs(deitada.y - 180) < .5);
  for (const [x, y] of [[2030, 1090], [1900, 900], [2100, 1010]]) { const q = c.projeta(x, y), v = c.tileEm(q.x, q.y); assert.ok(Math.hypot(v.x - x, v.y - y) < .01); }
});

/* ---- mouse e toque ---- */
test('toque: o dedo que arrasta gira, o toque curto não, dois dedos só aproximam; nada captura o ponteiro da página', async () => {
  const { ligaControles } = await abre('camera.js'), ouve = {}, feito = [], canvas = { addEventListener: (n, f, o) => { ouve[n] = f; o.signal.addEventListener('abort', () => delete ouve[n]); }, setPointerCapture() { }, requestPointerLock() { assert.fail('pointer lock'); } };
  const solta = ligaControles(canvas, { arrasta: (x, y) => feito.push(['gira', x, y]), aproxima: k => feito.push(['zoom', k]) }), ev = (n, id, x, y, extra) => ouve[n]({ pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, type: n, preventDefault() { }, ...extra });
  ev('pointerdown', 1, 100, 100); for (let i = 0; i < 6; i++) ev('pointermove', 1, 105 - i % 2 * 8, 103); ev('pointerup', 1, 105, 103); assert.deepStrictEqual(feito, []);
  ev('pointerdown', 1, 100, 100); ev('pointermove', 1, 120, 100); ev('pointermove', 1, 130, 95); assert.deepStrictEqual(feito, [['gira', 10, -5]]); feito.length = 0;
  ev('pointerdown', 2, 230, 95); ev('pointermove', 2, 330, 95); assert.deepStrictEqual(feito, [['zoom', .5]]); feito.length = 0; ev('pointerup', 2, 330, 95); ev('pointermove', 1, 200, 95); assert.deepStrictEqual(feito, [], 'o dedo que sobrou da pinça não gira'); ev('pointerup', 1, 200, 95);
  const m = { pointerType: 'mouse', button: 2, buttons: 2 }; ev('pointerdown', 9, 0, 0, m); ev('pointermove', 9, 7, 3, m); assert.deepStrictEqual(feito, [['gira', 7, 3]]); solta(); assert.deepStrictEqual(Object.keys(ouve), []);
});
