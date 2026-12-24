'use strict';
/* Testes UNITÁRIOS da vida das matas (r3d/mata.js) e da pesca (r3d/pesca3d.js) em 3D, em Node puro, com os GLB, a fauna.js e a pesca.js de verdade:   node tests/mata3d.test.js */
const test = require('node:test'), assert = require('node:assert'), { abre, glb, LISTA } = require('./glb.js');
const Fauna = require('../fauna.js'), Floresta = require('../floresta.js'), Pesca = require('../pesca.js');
const M = 1.1 / 64, espera = () => new Promise(r => setTimeout(r, 5)), perto = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} e não ${b}`);

/* uma mata de verdade: a fauna do jogo, e as árvores do mapa com os modelos leves de verdade */
async function mata() {
  const T = await abre('vendor/three.module.js'), { criaMata, ...X } = await abre('mata.js'), B = await abre('bichos.js'), { malhasDe } = await abre('modelos.js'), cache = {};
  const modelos = { carrega: n => cache[n] ||= glb(n).then(g => ({ cena: g.scene, clipes: g.animations, ficha: LISTA[n], malhas: malhasDe(g.scene) })) };
  const L = Floresta.layout(), w = Fauna.create(L, Floresta), occ = new Map(), esp = { arvore: 'arvore_1', acuri: 'acuri', embauba: 'embauba', jeriva: 'jeriva', inga: 'inga' }, folhas = {}; for (const k in esp) folhas[k] = (await modelos.carrega(esp[k] + '_lod1')).malhas;
  for (const [l, k] of [[L.trees, 'arvore'], [L.acuris, 'acuri'], [L.embaubas, 'embauba'], [L.jerivas, 'jeriva'], [L.ingas, 'inga']]) for (const [x, y] of l) occ.set(x + ',' + y, { modelo: esp[k], x: (x + .5) * 1.1, z: (y + .5) * 1.1, escala: 1, giro: x, malhas: folhas[k] });
  const veg = { arvoreEm: (x, y) => occ.get(x + ',' + y) || null }, v = criaMata(modelos, veg, w.perch.norte.margem), b = await B.criaBichos(modelos, undefined, [], v), cam = new T.PerspectiveCamera(42, 16 / 9, .3, 400);
  const q = { tempo: 0, noite: 0, bichos: [], formigas: [], estruturas: [], jogador: { x: 0, y: 0, detalhe: '' } }, ctx = { px: -9999, py: -9999, day: true, rain: false, min: 600, blocked: (x, y) => occ.has(x + ',' + y) };
  const olha = (x, y) => { q.jogador.x = x; q.jogador.y = y; cam.position.set(x * M, 12, y * M + 14); cam.lookAt(x * M, 2, y * M); cam.updateMatrixWorld(); };
  const passo = (dt = 1 / 30) => { q.tempo += dt; Fauna.update(w, dt, ctx); q.bichos.length = 0; Fauna.retrato(q.bichos, w); Fauna.retratoFormigas(q.formigas, w, q.jogador.x, q.jogador.y, 560); b.atualiza(q, dt, cam); v.atualiza(q, dt); };
  const vivo = o => b.vivos.get('f' + o.id), pronto = async o => { for (let i = 0; i < 400; i++) { passo(1e-3); if (vivo(o) && vivo(o).corpo) return vivo(o); await espera(); } throw new Error('não carregou'); };
  return { T, X, B, L, w, v, b, q, ctx, cam, occ, olha, passo, vivo, pronto, modelos, tudo: () => Promise.all([...new Set(Object.entries(X.ESPECIES_MATA).map(([k, e]) => e.modelo || k))].map(modelos.carrega)) };
}

test('tabela: toda espécie da fauna.js tem corpo ou é inseto, com modelo no manifesto', async () => {
  const { ESPECIES_MATA: E } = await abre('mata.js'), bichos = [...Object.keys(Fauna.BIRDS), 'queixada', 'pantera', 'capivara', 'jacare', 'preguica', 'esquilo', 'macaco', 'harpia', 'passaro'];
  assert.deepStrictEqual(Object.keys(E).sort(), bichos.sort()); for (const k in E) assert.ok(LISTA[E[k].modelo || k].clipes, k); for (const k in Fauna.BEETLES) assert.strictEqual(LISTA[k].categoria, 'insetos');
});

test('retrato: o pouso é o poleiro ou o destino da ave, a presa e a carcaça da harpia, o galho da preguiça', () => {
  const w = Fauna.create(Floresta.layout(), Floresta), de = o => Fauna.retrato([], w).find(f => f.id === 'f' + o.id).pouso, b = w.birds[0], h = w.harpies[0], s = w.sloths[0];
  assert.strictEqual(de(b), b.perch); const p = b.perch; b.state = 'fly'; b.to = { x: 1, y: 2, h: 3 }; assert.strictEqual(de(b), b.to); b.state = 'perch'; b.perch = p; assert.strictEqual(de(s), s.home.galho); assert.strictEqual(s.home.galho.h, s.h);
  assert.strictEqual(de(h), h.perch); h.target = s; h.act = 'hunt'; assert.strictEqual(de(h), s.home.galho); s.inTree = false; s.h = 0; assert.strictEqual(de(h), s); h.meal = { x: 5, y: 6 }; h.act = 'eat'; assert.strictEqual(de(h), h.meal); assert.strictEqual(de(w.queixadas[0]), null);
  const t = w.trails[0], l = Fauna.retratoFormigas([], w, t.pts[0][0], t.pts[0][1], 200); assert.ok(l.length > 3 && l.every(a => Math.hypot(a.x - t.pts[0][0], a.y - t.pts[0][1]) <= 200)); assert.strictEqual(Fauna.retratoFormigas([], w, -9e4, 0, 200).length, 0); assert.strictEqual(Fauna.retratoFormigas([], w, t.pts[0][0], t.pts[0][1], 200)[0], l[0], 'mesmo objeto');
});

test('poleiro: a ave pousa em cima da copa de verdade; na margem, na estaca; no chão, no chão; árvore cortada, no chão', async () => {
  const c = await mata(), casos = []; for (const kind of ['embauba', 'acuri', 'arvore', 'margem', 'chao']) casos.push(c.w.perch.norte[kind].find(p => !p.taken));
  const a = c.w.birds.find(b => b.sp === 'tucano'); let y = {};
  for (const P of casos) { a.state = 'perch'; a.perch = P; Object.assign(a, { x: P.x, y: P.y, h: P.h, wait: 1e9, animT: 1e9 }); c.olha(P.x, P.y); const v = await c.pronto(a); for (let i = 0; i < 60; i++) c.passo(); y[P.kind] = v.corpo.raiz.position.y; assert.ok(Math.hypot(v.corpo.raiz.position.x - P.x * M, v.corpo.raiz.position.z - P.y * M) < .8, P.kind); }
  assert.ok(y.embauba > 4 && y.embauba < 7.3, 'embaúba ' + y.embauba); assert.ok(y.acuri > 1.8 && y.acuri < 3.5, 'acuri ' + y.acuri); assert.ok(y.arvore > 2.5 && y.arvore < 5.6, 'árvore ' + y.arvore); perto(y.margem, casos[3].h * M, .01, 'margem'); perto(y.chao, 0, .01, 'chão');
  const P = casos[0]; Object.assign(a, { perch: P, x: P.x, y: P.y, h: P.h }); c.occ.delete(P.tx + ',' + P.ty); c.olha(P.x, P.y); for (let i = 0; i < 60; i++) c.passo(); perto(c.vivo(a).corpo.raiz.position.y, 0, .02, 'cortada');
  const Q = casos[1], k = Q.tx + ',' + Q.ty, antes = c.v.copa(Q).y; assert.ok(c.v.copa(Q) === c.v.copa(Q), 'calculado uma vez só'); c.occ.set(k, { ...c.occ.get(k), escala: 1.3 }); assert.ok(c.v.copa(Q).y > antes + .3, 'outra árvore no lugar: outra altura');
});

test('voo: de uma copa a outra sem saltos, de asas abertas, e pousa exatamente no destino', async () => {
  const c = await mata(), a = c.w.birds.find(b => b.sp === 'tucano'), P = c.w.perch.norte.chao.find(p => !p.taken), D = c.w.perch.norte.embauba.filter(p => !p.taken).sort((m, n) => Math.hypot(m.x - P.x, m.y - P.y) - Math.hypot(n.x - P.x, n.y - P.y))[0]; Object.assign(a, { state: 'perch', perch: P, x: P.x, y: P.y, h: 0, wait: 1e9, animT: 1e9 }); c.olha(P.x, P.y); const v = await c.pronto(a); for (let i = 0; i < 30; i++) c.passo();
  assert.ok(!v.corpo.asas.asa_aberta.visible && v.corpo.asas.asa_fechada.visible); Object.assign(a, { state: 'fly', from: { x: P.x, y: P.y, h: 0 }, to: D, u: 0, dur: Math.max(1.5, Math.hypot(D.x - P.x, D.y - P.y) / 95), arc: 20 }); let ant = v.corpo.raiz.position.y, salto = 0, tomba = 0, abriu = false, n = 0;
  while (a.state === 'fly' && n++ < 900) { c.olha(a.x, a.y); c.passo(); salto = Math.max(salto, Math.abs(v.corpo.raiz.position.y - ant)); ant = v.corpo.raiz.position.y; tomba = Math.max(tomba, Math.abs(v.pitch)); abriu ||= v.corpo.asas.asa_aberta.visible && !v.corpo.asas.asa_fechada.visible; } a.wait = 1e9; a.animT = 1e9; for (let i = 0; i < 30; i++) { c.passo(); salto = Math.max(salto, Math.abs(v.corpo.raiz.position.y - ant)); ant = v.corpo.raiz.position.y; }
  assert.ok(abriu); assert.ok(salto < .35, 'salto ' + salto); perto(ant, c.v.copa(D).y, .02, 'pouso'); assert.ok(tomba > .1, 'inclina para subir'); assert.ok(Math.abs(v.pitch) < .02, 'nivelada'); assert.ok(!v.corpo.asas.asa_aberta.visible);
});

test('caçada: a harpia sai da copa, caça por cima das árvores, as garras chegam na preguiça, as duas descem e ela come no chão', async () => {
  const c = await mata(), h = c.w.harpies[0], s = c.w.sloths.find(s => s.zone === h.zone); c.olha(s.x, s.y); await c.pronto(h).catch(() => { }); for (const x of c.w.sloths) if (x !== s && x.zone === h.zone) c.w.sloths.splice(c.w.sloths.indexOf(x), 1);
  const vs = await c.pronto(s); Object.assign(h, { hunger: 100, cd: 0, t: 0 }); const rh = c.w.rh; c.w.rh = () => h.act === 'dive' ? .1 : rh(); const visto = {}, clipes = {}; const asas = {}; let min = 9, inclina = 0, desce = 0, caca = 99, salto = 0, ant = null;
  for (let i = 0; i < 3000 && !(h.act === 'eat' && h.t < 35); i++) { c.olha(h.x, h.y); c.passo(); const v = c.vivo(h); if (!v || !v.corpo) continue; const p = v.corpo.raiz.position, d = p.distanceTo(vs.corpo.raiz.position); if (!visto[h.act]) visto[h.act] = p.y; (clipes[h.act] ||= new Set()).add(v.clipe); asas[h.act] ||= v.corpo.asas.asa_aberta.visible; if (h.act === 'descend') { desce++; if (desce > 20) inclina = Math.max(inclina, Math.abs(v.pitch)); } if (h.act === 'dive' || h.act === 'grab') min = Math.min(min, d); if (h.act === 'hunt' && Math.hypot(h.x - h.target.x, h.y - h.target.y) < 300) caca = Math.min(caca, p.y); if (ant !== null) salto = Math.max(salto, Math.abs(p.y - ant)); ant = p.y; }
  assert.deepStrictEqual(Object.keys(visto).filter(k => k !== 'perch').join(), 'call,takeoff,hunt,dive,grab,descend,eat'); assert.ok(asas.dive && asas.grab, 'mergulha de asas abertas'); assert.ok(inclina > 0 && inclina < .32, 'desce nivelada: ' + inclina); assert.ok(caca > 6.5, 'por cima das copas: ' + caca); assert.ok(min < .6, 'garras a ' + min + ' m da preguiça'); perto(ant, 0, .05, 'come no chão'); assert.ok(salto < .5, 'salto ' + salto);
  assert.ok(clipes.hunt.has('glide') && clipes.dive.has('strike') && clipes.eat.has('eat')); assert.ok(vs.corpo.raiz.position.y < .25 && Math.abs(vs.corpo.raiz.position.x - ant) >= 0, 'a preguiça caiu'); assert.ok(c.vivo(h).corpo.raiz.position.distanceTo(vs.corpo.raiz.position) < 1.2, 'come ao lado dela');
});

test('preguiça: pendura no galho, abraça o tronco para descer (patas andando) e anda no chão', async () => {
  const c = await mata(), s = c.w.sloths[0], V = c.T.Vector3; s.t = 1e9; s.cd = 1e9; c.olha(s.x, s.y); const v = await c.pronto(s), g = c.v.galho(s.home.galho), up = () => new V(0, 1, 0).applyQuaternion(v.corpo.raiz.quaternion), frente = () => new V(0, 0, 1).applyQuaternion(v.corpo.raiz.quaternion); for (let i = 0; i < 40; i++) c.passo();
  assert.strictEqual(v.clipe, 'hang'); perto(v.corpo.raiz.position.y, c.X.GALHO, .05, 'no galho'); perto(Math.abs(frente().x), 1, .01, 'ao longo do galho'); assert.ok(g.o.visible && Math.abs(v.corpo.raiz.position.x - g.x) < 1.2);
  s.act = 'descend'; const fase = v.fase; for (let i = 0; i < 120; i++) c.passo(); assert.ok(frente().y > .99 && up().z > .99, 'cabeça para cima, costas para fora'); assert.ok(v.clipe === 'walk' || v.clipe === 'run'); assert.ok(v.fase !== fase); assert.ok(v.corpo.raiz.position.y < 2.4 && v.corpo.raiz.position.y >= .35); perto(v.corpo.raiz.position.z, g.z + c.X.TRONCO, .05, 'no tronco');
  Object.assign(s, { act: 'sit', inTree: false, h: 0, u: 0, t: 1e9, x: s.home.base.x, y: s.home.base.y }); for (let i = 0; i < 90; i++) c.passo(); assert.ok(up().y > .99); perto(v.corpo.raiz.position.y, 0, .03, 'no chão');
});

test('água e morte: quem nada afunda até a lâmina e volta; a carcaça tomba e some pontilhada', async () => {
  const c = await mata(), a = c.w.capivaras[0]; c.olha(a.x, a.y); const v = await c.pronto(a); const Q = { ...c.q }, f = c.q.bichos.find(f => f.id === 'f' + a.id), so = (o, n = 90) => { Object.assign(f, o); for (let i = 0; i < n; i++) c.b.atualiza({ ...Q, bichos: [f] }, 1 / 30, c.cam); };
  so({ anim: 'swim', estado: 'swim' }); perto(v.corpo.raiz.position.y, -.4, .02, 'nadando'); assert.strictEqual(v.clipe, 'swim'); so({ anim: 'idle', estado: 'idle' }); perto(v.corpo.raiz.position.y, 0, .02, 'saiu'); const mat = v.corpo.malhas[0].material; so({ estado: 'dead', anim: 'sleep', alfa: .5 }); assert.ok(v.tomba > 1.3); const m = v.corpo.malhas[0].material; assert.ok(m !== mat && m.alphaHash && m.opacity === .5); so({ estado: 'idle', alfa: 1 }, 2); assert.ok(v.corpo.malhas[0].material === mat);
});

test('longe o corpo volta ao conjunto; perto, volta a aparecer; a fazenda não espera pela mata', async () => {
  const c = await mata(), a = c.w.queixadas[0]; c.olha(a.x, a.y); const v = await c.pronto(a); assert.strictEqual(v.corpo.tipo.nome, 'queixada'); c.olha(a.x + 80 / M, a.y); c.passo(); assert.ok(!v.corpo && c.b.livres.get('queixada').length > 0); c.olha(a.x, a.y); c.passo(); await espera(); c.passo(); assert.ok(v.corpo);
  const n = [...c.b.vivos.values()].filter(x => x.corpo).length; assert.ok(n < c.q.bichos.length, 'só os de perto têm corpo'); assert.strictEqual(c.b.acerta(new c.T.Ray(c.cam.position.clone(), new c.T.Vector3(a.x * M, .4, a.y * M).sub(c.cam.position).normalize())), null, 'clicar num bicho da mata é clicar no chão, como no 2D');
});

test('olhos da pantera: acendem à noite e apagam de dia, na altura dos olhos do modelo', async () => {
  const c = await mata(), p = c.w.panthers[0]; p.al = 1; c.ctx.min = 1230; c.ctx.day = false; c.olha(p.x, p.y); const v = await c.pronto(p), l = []; v.corpo.raiz.traverse(o => { if (o.name === 'brilho') l.push(o); }); assert.strictEqual(l.length, 2); c.q.noite = .9; c.passo(); assert.ok(l[0].material.visible && l[0].material.opacity > .9); const r = v.corpo.raiz, e = l[0].getWorldPosition(new c.T.Vector3()); const o = LISTA.pantera.olho; perto(l[0].position.distanceTo(l[1].position) * l[0].parent.getWorldScale(new c.T.Vector3()).x, 2 * (o[0] + .02), .01, 'um de cada lado'); assert.ok(e.y > .55 && e.y < 1, 'altura ' + e.y); assert.ok(Math.hypot(e.x - r.position.x, e.z - r.position.z) > .5); c.q.noite = 0; c.passo(); assert.ok(!l[0].material.visible);
  const j = c.w.jacares[0]; c.olha(j.x, j.y); for (const w of [v, await c.pronto(j)]) { c.passo(); w.corpo.raiz.updateMatrixWorld(true); const m = w.corpo.malhas[0], u = new c.T.Vector3(); w.corpo.raiz.traverse(o => { if (o.name !== 'brilho') return; const q = o.getWorldPosition(new c.T.Vector3()); let d = 9; for (let i = 0; i < m.geometry.attributes.position.count; i++) d = Math.min(d, m.getVertexPosition(i, u).applyMatrix4(m.matrixWorld).distanceTo(q)); assert.ok(d < .05, w.corpo.tipo.nome + ': o brilho está a ' + d + ' m da pele'); }); }
});

test('insetos: só perto do jogador; a borboleta bate as asas; o vagalume brilha pelo alfa', async () => {
  const c = await mata(), e = c.w.beetles[0]; c.olha(e.x, e.y); for (let i = 0; i < 60; i++) { c.passo(1e-3); await espera(); } const l = c.v.lotes.get(e.k); assert.ok(l && l.n >= 1 && l.ims[0].count === l.n); c.olha(e.x + 40 / M, e.y); c.passo(); assert.ok(!l.ims[0].count);
  const b = { id: 'g1', especie: 'borboleta', x: 0, y: 0, alt: 26, dir: 0, anim: 'fly', t: 0, escala: 1, estado: '#7fc8ff', alfa: 1 }, g = { id: 'g2', especie: 'vagalume', x: 0, y: 0, alt: 0, dir: 0, anim: 'fly', t: 0, escala: 1, estado: '', alfa: .5 }, q = { ...c.q, bichos: [b, g], jogador: { x: 0, y: 0 } }; c.v.atualiza(q, .01); for (let i = 0; i < 40; i++) await espera(); const bl = c.v.lotes.get('borboleta_azul'), asa = bl.ims.find(i => i.userData.asa === 1), m = [0, .09].map(t => { b.t = t; c.v.atualiza(q, .01); return asa.getMatrixAt(0, new c.T.Matrix4()).elements.slice(); }); assert.ok(m[0].some((x, i) => Math.abs(x - m[1][i]) > .01));
  assert.ok(c.v.vagalumes.visible); perto(c.v.vagalumes.userData.luzes[0].w, .5, 1e-6, 'brilho'); const t = c.w.trails[0]; c.olha(...t.pts[0]); c.passo(); assert.ok(c.v.formigas.count > 3);
  const versoes = () => { let n = 0; c.v.grupo.traverse(o => { for (const a of Object.values((o.geometry || {}).attributes || {})) n += (a.data || a).version; if (o.isInstancedMesh) n += o.instanceMatrix.version; }); return n; }, antes = versoes(); for (let i = 0; i < 5; i++) { c.passo(); c.v.atualiza(q, .01); } assert.strictEqual(versoes(), antes, 'reenviar buffer de vértices a cada quadro derruba o fps na mata');
});

test('patas: nos clipes de voo ficam abaixo do dorso, em toda ave', async () => {
  const c = await mata(); await c.tudo(); for (let i = 0; i < 400 && c.b.livres.size < Object.keys(c.X.ESPECIES_MATA).length - 1; i++) await espera(); let n = 0;
  for (const [nome, E] of Object.entries(c.X.ESPECIES_MATA)) { if (!E.ave || E.modelo) continue; const k = c.b.livres.get(nome)[0], corpo = k.malhas.find(o => o.name === 'corpo001'), v = new c.T.Vector3(), G = corpo.geometry.attributes; assert.ok(k, nome);
    for (const cl of ['fly', 'glide']) { for (const x in k.acoes) k.acoes[x].a.setEffectiveWeight(+(x === cl)); k.acoes[cl].a.time = k.acoes[cl].t0 + .1; k.mix.update(0); k.raiz.updateMatrixWorld(true); let y = 0, m = 0; for (let i = 0; i < G.skinIndex.count; i++) if (/^pe[DE]$/.test(corpo.skeleton.bones[G.skinIndex.getX(i)].name) && G.skinWeight.getX(i) > .8) { y += corpo.getVertexPosition(i, v).applyMatrix4(corpo.matrixWorld).y; m++; } const dorso = k.raiz.getObjectByName('raiz').getWorldPosition(new c.T.Vector3()).y; assert.ok(m > 10 && y / m < dorso * .5, nome + ' ' + cl + ': patas a ' + y / m + ', dorso a ' + dorso); n++; } }
  assert.strictEqual(n, 18);
});

/* ---------------- pesca ---------------- */
async function lago() {
  const T = await abre('vendor/three.module.js'), P3 = await abre('pesca3d.js'), { NIVEL } = await abre('terreno.js'), cache = {}, modelos = { carrega: n => cache[n] ||= glb(n).then(g => ({ cena: g.scene, clipes: g.animations, ficha: LISTA[n] })) }, p = await P3.criaPesca(modelos);
  let sem = 5; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647, lake = Pesca.createLake({ inWater: (x, y) => x > 0 && x < 900 && y > 0 && y < 600, rnd, bounds: { x0: 0, y0: 0, x1: 900, y1: 600 } }), S = { gold: 0, up: { rod: 1, reel: 2 }, stat: { fish: 0 }, min: 600, ...Pesca.defaults() }; S.up.rod = 1;
  const vara = new T.Group(), d = new T.Group(); d.add(new T.Object3D()); vara.add(d); vara.position.set(400 * M, 1.2, 640 * M); const q = { tempo: 0, pesca: { peixes: [], linha: null, nitido: false }, jogador: { x: 400, y: 640 } };
  const passo = (cast, dt = 1 / 60) => { q.tempo += dt; lake.update(dt); const ev = cast ? Pesca.update(cast, dt, { S, lake, rnd: () => .99, activity: 1 }) : []; const vivo = cast && cast.phase !== 'done' ? cast : null; Pesca.retrato(q.pesca, lake, vivo); p.atualiza(q, dt, vivo ? vara : null); return ev; };
  return { T, p, q, lake, S, passo, NIVEL, vara, rnd, P3 };
}
test('pesca: as durações são as da pesca.js, e a ponta da vara é a do modelo', async () => {
  const { VOO, BRIGA, PONTA } = await abre('pesca3d.js'); assert.strictEqual(VOO[1], Pesca.FLY_T); assert.strictEqual(BRIGA, Pesca.FIGHT_T); const T = await abre('vendor/three.module.js'); for (const n of ['vara_spinning', 'vara_fly']) { const g = await glb(n), b = new T.Box3().setFromObject(g.scene); perto(b.max.y, PONTA.y, .01, n); }
});
for (const sp of Pesca.FISH_KEYS) test('pesca completa: ' + sp + ' — a boia voa da vara à água, afunda na mordida, o peixe sai da água se debatendo e vai para a mão', async () => {
  const c = await lago(); for (let i = 0; i < 3; i++) Object.assign(c.lake.add(sp), { x: 380 + i * 30, y: 380 }); c.passo(null); const [f0] = c.q.pesca.peixes, v = c.p.vivos.get(f0.id); assert.ok(v.c.raiz.position.y < c.NIVEL && v.c.malha.material === v.c.t.molhado); assert.ok(!c.p.boia.visible && !c.p.linha.visible);
  const cast = Pesca.startCast(c.S, c.lake, 400, 400, c.rnd); assert.ok(cast.fish); const b = c.p.boia.position; c.passo(cast, .05); assert.ok(b.distanceTo(c.p.ponta) < .4, 'sai da vara'); let arco = 0; const reta = t => { const u = Math.max(0, Math.min(1, (t - .16) / .34)); return c.p.ponta.y + (c.NIVEL - c.p.ponta.y) * u; }; while (cast.phase === 'fly') { c.passo(cast); arco = Math.max(arco, b.y - reta(cast.t)); } assert.ok(arco > .5, 'em arco: ' + arco); c.passo(cast); perto(b.x, 400 * M, .01, 'x'); perto(b.y, c.NIVEL, .03, 'flutua'); assert.ok(c.p.aneis.some(a => a.visible) || (c.passo(cast, .1), c.p.aneis.some(a => a.visible)), 'anel ao cair');
  const lp = c.p.linha.userData.pontos; perto(lp[0].y, c.p.ponta.y, 1e-3, 'linha na ponta'); perto(lp[23].x, b.x, 1e-3, 'linha na boia'); for (let i = 0; i < 24; i++) assert.ok(lp[i].y >= c.NIVEL); assert.strictEqual(c.p.linha.geometry.attributes.position.version, 0, 'a linha não reenvia buffer: derruba o fps'); { const y0 = c.vara.position.y; c.vara.position.y = -2.1; c.passo(cast, 1e-4); for (let i = 1; i < 23; i++) assert.ok(lp[i].y >= c.NIVEL, 'a linha não mergulha'); c.vara.position.y = y0; }
  for (let i = 0; i < 900 && cast.phase !== 'bite'; i++) c.passo(cast); assert.strictEqual(cast.phase, 'bite'); let fundo = 9; for (let i = 0; i < 20; i++) { c.passo(cast); fundo = Math.min(fundo, b.y); } assert.ok(fundo < c.NIVEL - .07, 'afundou'); const F = c.q.pesca.peixes.find(f => f.estado === 'hooked'), P = c.p.vivos.get(F.id); assert.strictEqual(Pesca.press(cast), 'hook');
  let y = -9, debate = false; while (cast.phase === 'fight') { const ev = c.passo(cast); if (ev.includes('caught')) break; y = Math.max(y, P.p.y); debate = P.c.acoes.flop.a.getEffectiveWeight() === 1 && P.c.acoes.swim.a.getEffectiveWeight() === 0; } assert.ok(y > .4, 'saiu da água: ' + y); assert.ok(P.c.malha.material === P.c.t.seco); assert.ok(debate, 'se debate'); assert.strictEqual(c.p.soltos.length, 1); for (let i = 0; i < 40; i++) c.passo(null); assert.strictEqual(c.p.soltos.length, 0); assert.ok(P.c.raiz.parent === null && c.p.livres.get(sp).includes(P.c), 'voltou ao conjunto'); assert.strictEqual(c.p.vivos.size, 2);
});
test('pesca: o peixe que se solta cai de volta na água e some a linha; com os óculos, as cores aparecem', async () => {
  const c = await lago(), f = c.lake.add('achiga'); Object.assign(f, { x: 400, y: 380 }); const cast = Pesca.startCast(c.S, c.lake, 400, 400, c.rnd); for (let i = 0; i < 900 && cast.phase !== 'bite'; i++) c.passo(cast); Pesca.press(cast); for (let i = 0; i < 40; i++) c.passo(cast); const v = [...c.p.vivos.values()][0]; assert.ok(v.p.y > .3); Pesca.cancel(cast); c.passo(null); for (let i = 0; i < 60; i++) c.passo(null); assert.ok(v.p.y < c.NIVEL && !c.p.soltos.length && !c.p.linha.visible && v.c.malha.material === v.c.t.molhado); assert.strictEqual(v.c.t.molhado.opacity, .5); c.q.pesca.nitido = true; c.passo(null); assert.ok(v.c.t.molhado.opacity > .9);
});

test('esquilo e macaco-prego: em cima da copa de verdade, pulam em arco sem saltos, descem abraçados ao tronco e quebram o coco no chão com a pedra na mão', async () => {
  const c = await mata(), m = c.w.macacos.find(a => a.tropa.zone === 'norte'), V = c.T.Vector3, eixo = (v, x, y, z) => new V(x, y, z).applyQuaternion(v.corpo.raiz.quaternion); c.w.macacos = [m]; c.w.tropas = []; const n = c.w.copas.get('33,-9'); Object.assign(m, { no: n, x: n.x, y: n.y, h: n.h, bx: 0, act: 'idle', t: 1e9, rota: [] });
  c.olha(m.x, m.y); const v = await c.pronto(m), p = v.corpo.raiz.position; for (let i = 0; i < 60; i++) c.passo(); perto(p.y, c.v.copa(n).y, .05, 'na copa'); assert.ok(p.y > 2.5); assert.ok(eixo(v, 0, 1, 0).y > .99, 'de pé');
  const d = n.viz ? n.viz[0][0] : [...c.w.copas.values()].filter(k => k !== n && Math.hypot(k.tx - n.tx, k.ty - n.ty) < 3)[0]; m.rota = [d]; m.t = 0; let salto = 0, ant = p.clone(), pulou = 0; for (let i = 0; i < 90; i++) { if (m.act === 'idle') m.t = Math.max(m.t, m.no === d ? 1e9 : 0); c.passo(); if (m.act === 'jump') pulou++; salto = Math.max(salto, p.distanceTo(ant)); ant.copy(p); }
  assert.ok(pulou > 5 && m.no === d); assert.ok(salto < .45, 'salto ' + salto); perto(p.y, c.v.copa(d).y, .05, 'na outra copa');
  Object.assign(m, { no: n, x: n.x, y: n.y, act: 'descend', u: 1, quer: 'senta' }); const alto = c.v.copa(n).y; for (let i = 0; i < 45 && m.act === 'descend'; i++) c.passo(); assert.strictEqual(m.act, 'descend'); assert.ok(eixo(v, 0, 0, 1).y < -.95 && eixo(v, 0, 1, 0).z > .95, 'de cabeça para baixo, costas para fora'); assert.ok(p.y > .1 && p.y < alto); assert.ok(v.clipe === 'walk' || v.clipe === 'run');
  Object.assign(m, { act: 'crack', inTree: false, h: 0, y: n.y + 60, t: 1e9 }); for (let i = 0; i < 60; i++) c.passo(); perto(p.y, 0, .02, 'no chão'); assert.strictEqual(v.clipe, 'crack'); const k = v.corpo.mao; assert.ok(k.pedra.visible && k.coco.visible && !k.fruto.visible); let min = 9; for (let i = 0; i < 30; i++) { c.passo(); min = Math.min(min, k.pedra.position.y); } assert.ok(min < .2, 'a pedra desce até o coco: ' + min);
  m.act = 'sit'; c.passo(); assert.ok(k.fruto.visible && !k.pedra.visible); m.act = 'walk'; m.goal = { x: m.x, y: m.y }; m.act = 'idle'; c.passo(); assert.ok(!k.fruto.visible && !k.pedra.visible && !k.coco.visible, 'mãos vazias'); c.b.descarta(); c.v.descarta();
});
