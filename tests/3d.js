'use strict';
/* O VISUAL 3D NO NAVEGADOR REAL (fase 12) — opt-in, fora do `run.js`:   node tests/3d.js [cenario ...] [--list] [--chrome=caminho] [--atualiza] [--jobs=N]
   O run.js abre o jogo por file://, onde o 3D não existe; aqui o projeto é servido por http e o Chrome corre em tempo real (tests/cdp.js, Node 22+, sem dependências).
   PARIDADE: o mesmo roteiro (andar, arar, plantar, regar, colher, pescar, montar, vender, dormir, salvar), com a mesma semente e o relógio na mão do teste, joga em 2D, em 3D e trocando de visual no meio.
   O estado do jogo e o save têm de sair IDÊNTICOS. Precisa de uma placa de vídeo, mesmo integrada: por software cada quadro leva segundos.
   CAPTURAS: comparadas com tests/referencias3d/*.png, reduzidas, com tolerância (cada placa desenha um pouco diferente). Depois de uma mudança visual de propósito, confira e grave de novo: --atualiza. */
const fs = require('fs'), path = require('path');
const { sleep, abreChrome, serve } = require('./cdp'), lib = require('./lib');
const REF = path.join(__dirname, 'referencias3d'), ATUALIZA = process.argv.includes('--atualiza'), opt = n => (process.argv.find(a => a.startsWith('--' + n + '=')) || '').split('=')[1];

/* Roda na página, ANTES do jogo: o laço do jogo fica parado, e tudo o que é do jogo (sorteios e setTimeout) corre dentro de semeado(), com semente e tempo fixos.
   O three e os carregamentos ficam de fora, com o Math.random e o relógio de verdade: eles não podem mudar o jogo, e é isso que se prova. */
const NA_MAO = `(() => {
  let s = 20261225, vt = 0, n = 0; const nat = Math.random, st = window.setTimeout, ct = window.clearTimeout, raf = window.requestAnimationFrame.bind(window), fila = [];
  const sem = () => (s = s * 48271 % 2147483647) / 2147483647;
  window.requestAnimationFrame = cb => cb.name === 'frame' ? 0 : raf(cb);
  window.clearTimeout = id => { if (id < 0) { const i = fila.findIndex(x => x.id === id); if (i >= 0) fila.splice(i, 1); } else ct(id); };
  window.semeado = f => { Math.random = sem; window.setTimeout = (cb, ms = 0) => { fila.push({ id: --n, t: vt + ms, cb }); return n; }; try { return f(); } finally { Math.random = nat; window.setTimeout = st; } };
  window.passa = (vezes, dt = 1 / 30) => { for (let i = 0; i < vezes; i++) semeado(() => { vt += dt * 1000; for (;;) { const k = fila.findIndex(x => x.t <= vt); if (k < 0) break; fila.splice(k, 1)[0].cb(); } __game.tick(dt); }); };
  window.quadro = () => new Promise(r => raf(r));
  window.espera3d = async () => { for (let i = 0; i < 6000; i++) { await quadro(); if (__game.r3d) { __game.desenha(1 / 30); if (__game.r3d.completo) return true; } } return false; };
})();`;

const ROTEIRO = `async troca => {
  semeado(() => __game.startGame(false, 'fazendeiro'));      // o primeiro começo esperou a trava entre abas, fora da semente: começa de novo, dentro dela
  const G = __game, S = G.S, P = G.P, T = G.TS, fez = {}, $ = id => document.getElementById(id);
  const corre = async (n, dt) => { for (let i = 0; i < n; i += 12) { passa(Math.min(12, n - i), dt); if (G.r3d) { G.desenha(.4); if (i % 72 === 0) await quadro(); } } };
  const tecla = (k, tipo) => semeado(() => window.dispatchEvent(new KeyboardEvent(tipo, { key: k, bubbles: true, cancelable: true }))), aperta = k => { tecla(k, 'keydown'); tecla(k, 'keyup'); }, segura = async (k, n) => { tecla(k, 'keydown'); await corre(n); tecla(k, 'keyup'); };
  const clica = sel => semeado(() => { const b = $('modalBox').querySelector(sel); if (!b) throw new Error('sem botão ' + sel); b.click(); }), poe = (x, y, dir) => { P.x = x * T; P.y = y * T; P.dir = dir; }, livra = (x, y) => { const o = G.obs.find(q => q.x === x && q.y === y); if (o) semeado(() => G.obs.splice(G.obs.indexOf(o), 1)); };
  const muda = async v => { if (!troca) return; G.mudaVisual(v); if (v === '3d' && !await espera3d()) throw new Error('o 3D não voltou'); }, marcos = [], marca = nome => marcos.push([nome, JSON.stringify(S)]);
  // andar
  const x0 = P.x, y0 = P.y; await segura('s', 50); await segura('d', 45); tecla('w', 'keydown'); await segura('a', 20); tecla('w', 'keyup'); fez.andar = Math.hypot(P.x - x0, P.y - y0) > 100; marca('andar');
  // lavoura: 3 canteiros
  S.energy = 100; for (const x of [10, 11, 12]) for (const y of [10, 11]) livra(x, y);
  for (const x of [10, 11, 12]) { poe(x + .5, 10.5, 0); aperta('1'); aperta(' '); await corre(30); aperta('3'); aperta(' '); await corre(24); aperta('2'); aperta(' '); await corre(36); }
  fez.lavoura = [10, 11, 12].every(x => S.crops[x + ',11'] && S.soil[G.idx(x, 11)] === 2); marca('lavoura'); await muda('3d');
  // loja, vara e pesca
  S.gold = 5000; semeado(() => G.openShop()); clica('[data-a=shoptab][data-k=pesca]'); clica('[data-a=gear][data-k=rod1]'); semeado(() => G.closeModal()); const D = G.DOCK; aperta('7');
  for (let i = 0; i < 12 && !S.stat.fish; i++) { S.energy = 100; poe(D.x + D.w - .5, D.y + .5, 3); aperta(' '); for (let j = 0; j < 600 && G.cast; j++) { await corre(1); if (G.cast && G.cast.phase === 'bite') aperta(' '); } await corre(30); }
  fez.pescar = S.stat.fish > 0; marca('pesca'); await muda('2d');
  // montar e cavalgar
  S.owned.cavalo = 1; semeado(() => G.Animals.add('cavalo')); const h = G.Animals.list.find(a => a.kind === 'cavalo'); poe(h.x / T, h.y / T - 1, 0); aperta('e'); fez.montar = G.Animals.isRiding(); await muda('3d'); const hx = P.x; await segura('a', 40); fez.cavalgar = Math.abs(P.x - hx) > 60; aperta('e'); fez.montar = fez.montar && !G.Animals.isRiding(); await corre(20); marca('cavalo');
  // dormir até a cenoura amadurecer, regando
  for (let d = 0; d < 6 && G.cropStage(S.crops['10,11']) < 4; d++) {
    aperta('2'); for (const x of [10, 11, 12]) if (S.soil[G.idx(x, 11)] === 1) { S.water = 5; S.energy = 100; poe(x + .5, 10.5, 0); aperta(' '); await corre(36); }
    if (d === 1) await muda('2d');
    S.min = 18 * 60 + 5; poe(8.5, 5.5, 1); const dia = S.day; await corre(2); aperta('e'); clica('[data-a=sleep]'); await corre(110); fez.dormir = S.day === dia + 1; if (!fez.dormir) break; marca('dia ' + S.day);
  }
  await muda('3d');
  // colher e vender
  const c0 = S.stat.harvest; for (const x of [10, 11, 12]) { poe(x + .5, 10.5, 0); aperta('e'); await corre(20); } fez.colher = S.stat.harvest >= c0 + 3; const ouro = S.gold; semeado(() => G.sellAll()); await corre(20); fez.vender = S.gold > ouro; marca('colheita');
  // uma noite com chuva nas matas, para os bichos de lá também andarem
  S.rain = true; S.min = 17 * 60; poe(31, 55, 0); await corre(300); marca('mata');
  // os queixadas dormindo ao norte, fora da vista do 2D e dentro da do 3D: os efeitos que dependem da vista ("z", poeira) não podem gastar sorteios do jogo
  S.rain = false; S.min = 21 * 60; const q = G.fauna.queixadas[0], em2d = m => m.x > G.cam.x - 40 && m.x < G.cam.x + innerWidth / G.getZoom() + 40 && m.y > G.cam.y - 40 && m.y < G.cam.y + innerHeight / G.getZoom() + 80; let so3d = 0;
  for (let i = 0; i < 40; i++) { poe(q.x / T, q.y / T + 7.5, 1); await corre(12); if (G.r3d) so3d += G.fauna.queixadas.some(m => G.r3d.naTela(m.x, m.y) && !em2d(m)); } marca('queixadas');
  semeado(() => G.save()); const raw = Object.keys(localStorage).filter(k => /slot:1$/.test(k)).map(k => localStorage.getItem(k))[0]; fez.salvar = !!raw;
  const limpo = o => { const v = new WeakSet(); return JSON.stringify(o, (k, x) => { if (x && typeof x === 'object') { if (v.has(x) || x instanceof Node) return '#'; v.add(x); } return x; }); };
  return { fez, marcos, save: JSON.stringify(JSON.parse(raw).data), mundo: { jogador: limpo(P), bichos: limpo(G.Animals.list), galinhas: limpo(G.chickens), ovos: limpo(G.eggs), mata: limpo(G.fauna), arvores: limpo(G.trees), obstaculos: limpo(G.obs) }, em3d: !!G.r3d, so3d, dia: S.day, sorteio: semeado(() => Math.random()) };
}`;

/* reduz a imagem (dataURL) a uma grade de médias e devolve a diferença para a referência: média e pior célula, de 0 a 1 */
const COMPARA = `async (a, b, w, h) => {
  const le = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; let f = i; for (let k = i.width; k > w * 2; k /= 2) { const m = document.createElement('canvas'); m.width = f.width / 2; m.height = f.height / 2; m.getContext('2d').drawImage(f, 0, 0, m.width, m.height); f = m; } g.drawImage(f, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const p = await le(a), q = await le(b); let soma = 0, pior = 0; for (let i = 0; i < p.length; i += 4) { const d = (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 765; soma += d; pior = Math.max(pior, d); } return { media: soma / (w * h), pior };
}`;

const C = {};      // nome → async ({ ok, chrome, abre }) => …
const pronto = t => t.until(`!!document.getElementById('btnNew') && !document.getElementById('btnNew').disabled`, 40000);
const novo = async t => { await pronto(t); await t.ev(`document.getElementById('btnNew').click(); document.querySelector('.charCard').click()`); return t.until(`!!window.__game`, 20000); };
const faixa = t => t.ev(`document.getElementById('saveBanner').classList.contains('hidden') ? '' : document.getElementById('sbMsg').textContent`);
const em3d = (t, ms = 60000) => t.until(`!!__game.r3d && __game.r3d.completo`, ms), em2d = t => t.ev(`!__game.r3d && !document.getElementById('game').hidden && document.getElementById('game3d').hidden`);

C.carrega = async ({ ok, abre }) => {
  const t = await abre('?debug&3d=1'); await novo(t); ok('o 3D abre e chega inteiro (mata, bichos, pesca)', await em3d(t));
  ok('só o canvas do 3D está à vista, e a barra de carga saiu', await t.ev(`document.getElementById('game').hidden && !document.getElementById('game3d').hidden && document.getElementById('carga3d').classList.contains('hidden')`));
  const m = await t.ev(`__game.r3d.medidas()`); ok('há cena desenhada', m.tris > 1e5 || m.triangulos > 1e5, JSON.stringify(m)); ok('sem erros JS', !t.erros.length, t.erros.join(' | ')); ok('sem aviso de falha', !await faixa(t));
};
C.paridade = async ({ ok, abre }) => {
  const joga = async (url, troca) => { const t = await abre('?debug&' + url, { antes: NA_MAO }); await novo(t); if (/3d=1/.test(url)) ok('o 3D abriu para o roteiro', await t.ev('espera3d()')); const r = await t.ev(`(${ROTEIRO})(${troca})`); ok(`sem erros JS (${url}${troca ? ', trocando' : ''})`, !t.erros.length, t.erros.join(' | ')); await t.fecha(); return r; };
  const [d2, d3, tr] = await Promise.all([joga('3d=0', false), joga('3d=1', false), joga('3d=0', true)]);
  for (const k in d2.fez) ok('o roteiro fez de fato: ' + k, d2.fez[k] === true); ok('as corridas 3D acabaram em 3D, e a 2D em 2D', !d2.em3d && d3.em3d && tr.em3d); ok('houve bicho que só o 3D via', d3.so3d > 5 && tr.so3d > 5, d3.so3d + ' ' + tr.so3d);
  for (const [nome, r] of [['3D', d3], ['2D ↔ 3D', tr]]) {
    const dif = d2.marcos.findIndex(([, s], i) => r.marcos[i][1] !== s), campos = dif < 0 ? '' : (() => { const a = JSON.parse(d2.marcos[dif][1]), b = JSON.parse(r.marcos[dif][1]); return Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => k + ': ' + JSON.stringify(a[k]).slice(0, 80) + ' x ' + JSON.stringify(b[k]).slice(0, 80)).join(' · '); })();
    ok(`${nome} = 2D: o estado S é idêntico em cada etapa (${d2.marcos.length})`, dif < 0, dif < 0 ? '' : d2.marcos[dif][0] + ' → ' + campos); ok(`${nome} = 2D: o save gravado é idêntico`, r.save === d2.save && r.dia === d2.dia);
    for (const k in d2.mundo) ok(`${nome} = 2D: ${k} no mesmo lugar`, r.mundo[k] === d2.mundo[k]); ok(`${nome} = 2D: os mesmos sorteios, na mesma conta`, r.sorteio === d2.sorteio);
  }
};
C['sem-webgl'] = async ({ ok, abre, srv }) => {
  const n = srv.hits.length, t = await abre('?debug&3d=1', { antes: `{ const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }` }); await novo(t); await sleep(800);
  ok('sem WebGL2: joga em 2D, com aviso', await em2d(t) && /WebGL2/.test(await faixa(t)), await faixa(t)); await t.ev(`__game.openMenu(); document.querySelector('#modalBox [data-a=visual]').click()`);
  ok('no menu, o 3D aparece desligado e diz por quê', await t.ev(`document.querySelector('#modalBox input[value="3d"]').disabled && /WebGL2/.test(document.getElementById('modalBox').textContent)`)); ok('sem erros JS', !t.erros.length, t.erros.join(' | '));
};
C['glb-ausente'] = async ({ ok, chrome }) => {
  for (const [glb, quando] of [['casa', 'na abertura'], ['boia', 'na segunda etapa, com o 3D já aberto'], ['queixada', 'um bicho da mata']]) {
    const s = await serve(lib.ROOT, (rel, r) => { if (!rel.endsWith('/' + glb + '.glb')) return false; r.statusCode = 404; r.end(); return true; }), t = await chrome.aba(); await t.abre(s.url + '?debug&3d=1'); await novo(t);
    if (glb === 'queixada') { ok(`sem ${glb}.glb (${quando}): só ele falta, o 3D continua`, await em3d(t) && await t.until(`performance.getEntriesByType('resource').some(r => /queixada/.test(r.name))`, 40000) && (await sleep(800), await t.ev(`!!__game.r3d`)) && !await faixa(t), await faixa(t)); await t.fecha(); await s.fecha(); continue; }
    ok(`sem ${glb}.glb (${quando}): volta ao 2D com aviso`, await t.until(`!document.getElementById('saveBanner').classList.contains('hidden') && !__game.r3d`, 60000) && await em2d(t) && /2D/.test(await faixa(t)), await faixa(t));
    const m = await t.ev(`__game.S.min`); await sleep(700); ok('e o jogo continua andando', await t.ev(`__game.S.min`) > m); await t.fecha(); await s.fecha();
  }
};
C['contexto-perdido'] = async ({ ok, abre }) => {
  const t = await abre('?debug&3d=1'), cai = () => t.ev(`document.getElementById('game3d').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`), janela = () => t.ev(`document.getElementById('modal').classList.contains('hidden') ? '' : document.getElementById('modalBox').innerText`);
  await novo(t); await em3d(t); await t.ev(`__game.S.gold = 4321`); await cai(); await sleep(500); ok('a placa caiu: 2D por baixo e a pergunta na tela', await em2d(t) && /3D parou/.test(await janela()), await janela());
  ok('o jogo foi salvo', await t.ev(`JSON.parse(localStorage.getItem('fazenda_las:v2:slot:1')).data.gold`) === 4321); const m = await t.ev(`__game.S.min`); await sleep(700); ok('e está pausado', await t.ev(`__game.S.min`) === m);
  await t.ev(`document.querySelector('[data-a=volta3d]').click()`); ok('"Tentar o 3D de novo" volta ao mesmo jogo', await em3d(t) && await t.ev(`__game.S.gold`) === 4321); await cai(); await sleep(500); await t.ev(`document.querySelector('[data-a=fica2d]').click()`);
  ok('"Continuar em 2D" fica gravado', await em2d(t) && !await janela() && await t.ev(`JSON.parse(localStorage.getItem('fazenda_las:v2:cfg')).visual`) === '2d');
};
/* a placa reinicia no 2D: o navegador apaga as centenas de canvas em que o jogo guarda os desenhos. O laço fica parado, então a tela de antes e a de depois têm de ser a mesma */
C['placa-reinicia'] = async ({ ok }) => {
  const c = await abreChrome({ chrome: opt('chrome') }), s = await serve(lib.ROOT);
  try {
    const t = await c.aba({ antes: NA_MAO }); await t.abre(s.url + '?debug&3d=0'); await novo(t); await t.ev(`__game.P.x = 13 * 64; __game.P.y = 9 * 64; passa(3); document.getElementById('game').addEventListener('contextrestored', () => window.__voltou = 1); 1`);
    const foto = () => t.ev(`(() => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = 96; c.height = 54; __game.desenha(0); g.drawImage(document.getElementById('game'), 0, 0, 96, 54); return [...g.getImageData(0, 0, 96, 54).data]; })()`);
    const dif = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length, a = await foto(), a2 = await foto(); ok('com o laço parado, duas fotos são iguais', dif(a, a2) < .5, dif(a, a2));
    await c.derrubaPlaca(); ok('os canvas foram mesmo perdidos', await t.until(`!!window.__voltou`, 15000)); await sleep(1500); const b = await foto(); ok('a tela volta igual: chão, casa, árvores e personagem', dif(a, b) < .5, 'diferença média ' + dif(a, b).toFixed(2));
    ok('todos os quadros do personagem e dos bichos têm desenho', await t.ev(`(() => { const G = __game, vazio = c => { const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < a.length; i += 4) if (a[i] > 40) return false; return true; }; return [G.IMGS.walk.down[0], G.IMGS.back, G.Animals.IMGS.ovelha.frames.left[0], G.Animals.IMGS.cavalo.frames.left ? G.Animals.IMGS.cavalo.frames.left[0] : G.Animals.IMGS.cavalo.walk.left[0], G.QIMGS.frames.idle_left[0], G.HAIMGS.frames.idle_left[0], G.SLIMGS.frames.hang_down[0], G.PAIMGS.frames.idle_left[0], G.MAIMGS.frames.idle_side[0], G.CAPIMGS.frames.perfil, Art.crops.milho[4], Art.stall, Art.trees[0], Art.fruitTrees.maca[3]].map(vazio).indexOf(true); })()`) === -1);
    await t.ev(`__game.toast('oi'); passa(30); __game.desenha(0)`); ok('sem erros JS', !t.erros.length, t.erros.join(' | '));
  } finally { await c.fecha(); await s.fecha(); }
};
/* a virada: quem começa em 3D. Uma placa de verdade é simulada tirando a exigência failIfMajorPerformanceCaveat, para o teste valer também no desenho por software */
const PLACA = `{ const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return g.call(this, k, o && o.failIfMajorPerformanceCaveat ? { ...o, failIfMajorPerformanceCaveat: false } : o); }; Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 8 }); }`;
C.virada = async ({ ok, chrome }) => {
  const caso = async (nome, { antes = PLACA, cfg, celular }, quer) => {
    const s = await serve(lib.ROOT), t = await chrome.aba({ celular, antes: antes + (cfg ? `if (!localStorage.getItem('fazenda_las:v2:cfg')) localStorage.setItem('fazenda_las:v2:cfg', ${JSON.stringify(JSON.stringify(cfg))});` : '') }); await t.abre(s.url + '?debug'); await novo(t);
    if (quer) ok(nome + ': começa em 3D', await em3d(t)); else { await sleep(1500); ok(nome + ': fica em 2D, sem baixar nada do 3D e sem aviso', await em2d(t) && !s.hits.some(h => /3d\//.test(h)) && !await faixa(t), s.hits.filter(h => /3d\//.test(h)).slice(0, 3) + await faixa(t)); }
    return { t, async fim() { await t.fecha(); await s.fecha(); } };
  };
  const a = await caso('jogador novo, computador com placa', { antes: PLACA + `window.avisos = ''; addEventListener('DOMContentLoaded', () => new MutationObserver(l => { for (const m of l) for (const o of m.addedNodes) avisos += o.textContent + '|'; }).observe(document.getElementById('toast'), { childList: true }));` }, true); ok('e é avisado de como voltar', await a.t.ev(`/Prefere o 2D/.test(avisos)`)); await a.t.ev(`__game.openMenu(); document.querySelector('#modalBox [data-a=visual]').click(); { const o = document.querySelector('#modalBox input[value="2d"]'); o.checked = true; o.dispatchEvent(new Event('input', { bubbles: true })); }`); ok('escolher 2D no menu fica gravado', await em2d(a.t) && await a.t.ev(`JSON.parse(localStorage.getItem('fazenda_las:v2:cfg')).visual`) === '2d'); await a.fim();
  await lib.pool([['quem já escolheu 2D', { cfg: { visual: '2d' } }], ['aparelho reprovado antes', { cfg: { visual: 'auto', prova3d: 'nao' } }], ['celular', { celular: true }], ['economia de dados', { antes: PLACA + `Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true, effectiveType: '4g' }) });` }], ['computador fraco', { antes: PLACA + `Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 2 });` }], ['desenho por software', { antes: PLACA + `{ const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return o && o.failIfMajorPerformanceCaveat ? null : g.call(this, k, o); }; }` }]].map(([nome, o]) => async () => (await caso(nome, o, false)).fim()), 3);
  // reprovado jogando: o relógio dos quadros anda 50 ms por quadro, desde o começo, na Baixa
  const r = await caso('aparelho lento', { cfg: { visual: 'auto', auto3d: 'baixa' }, antes: PLACA + `{ let t = 0; Object.defineProperty(DocumentTimeline.prototype, 'currentTime', { get: () => t += 50 }); }` }, true);
  ok('lento até na Baixa: volta ao 2D, explica e lembra', await r.t.until(`!__game.r3d`, 60000) && /lento neste aparelho/.test(await faixa(r.t)) && await r.t.ev(`(c => c.prova3d === 'nao' && c.visual === 'auto')(JSON.parse(localStorage.getItem('fazenda_las:v2:cfg')))`), await faixa(r.t)); await r.fim();
};
C.capturas = async ({ ok, abre }) => {
  const t = await abre('?debug&3d=1', { antes: NA_MAO + `localStorage.setItem('fazenda_las:v2:cfg', JSON.stringify({ visual: '3d', qualidade: 'media' }));` }); await novo(t); ok('o 3D abriu', await t.ev('espera3d()'));
  if (/swiftshader|llvmpipe|basic render/i.test(await t.ev(`(g => { const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; })(document.getElementById('game3d').getContext('webgl2'))`))) { console.log('capturas: PULADAS (desenho por software)'); return; }
  await t.ev(`(() => { semeado(() => __game.startGame(false, 'fazendeiro')); const c = document.createElement('style'); c.textContent = 'body > *:not(#palco) { visibility: hidden !important } #textos3d, #rotulos3d { display: none }'; document.head.append(c); const S = __game.S; for (const k in S.crops) delete S.crops[k]; ['cenoura', 'tomate', 'milho', 'abobora'].forEach((q, i) => { for (let y = 10; y < 13; y++) { S.crops[(10 + i) + ',' + y] = { t: q, age: 99 }; S.soil[__game.idx(10 + i, y)] = 2; const o = __game.obs.find(b => b.x === 10 + i && b.y === y); if (o) __game.obs.splice(__game.obs.indexOf(o), 1); } }); })()`);
  for (const [nome, x, y, hora, chuva] of [['fazenda', 12, 9, 10, false], ['mata', 31, 55, 15, false], ['noite', 9, 7, 20.5, false], ['chuva', 36, 22, 12, true]]) {
    await t.ev(`(async () => { const G = __game; G.S.min = ${hora} * 60; G.S.rain = ${chuva}; G.P.x = ${x} * 64; G.P.y = ${y} * 64; G.P.dir = 0; semeado(() => G.tick(0)); for (let i = 0; i < 90; i++) { G.desenha(.1); await quadro(); } })()`);
    const foto = 'data:image/png;base64,' + (await t.send('Page.captureScreenshot', { format: 'png' })).result.data, arq = path.join(REF, nome + '.png');
    if (ATUALIZA) { fs.writeFileSync(arq, Buffer.from((await t.ev(`(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 480; c.height = 270; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 480, 270); return c.toDataURL('image/png'); })(${JSON.stringify(foto)})`)).split(',')[1], 'base64')); console.log('gravada ' + arq); continue; }
    const d = await t.ev(`(${COMPARA})(${JSON.stringify(foto)}, ${JSON.stringify('data:image/png;base64,' + fs.readFileSync(arq).toString('base64'))}, 32, 18)`); ok(`captura "${nome}" igual à referência`, d.media < .012 && d.pior < .08, `média ${d.media.toFixed(4)} · pior célula ${d.pior.toFixed(3)}`); if (process.env.VERBOSE) console.log(nome, d);
  }
};

async function main() {
  if (process.argv.includes('--list')) { console.log(Object.keys(C).join('\n')); return 0; }
  const quer = process.argv.slice(2).filter(a => !a.startsWith('--')), nomes = ATUALIZA ? ['capturas'] : quer.length ? quer : Object.keys(C), ruim = nomes.filter(n => !C[n]); if (ruim.length) { console.error('cenário desconhecido: ' + ruim.join(', ')); return 2; }
  const chrome = await abreChrome({ chrome: opt('chrome') }), srv = await serve(lib.ROOT); let passou = 0, falhou = 0;
  try {
    await lib.pool(nomes.map(n => async () => {
      const t0 = Date.now(), l = [], abas = [], ok = (nome, c, d) => l.push([!!c, nome, d]), abre = async (q, o) => { const t = await chrome.aba(o); abas.push(t); await t.abre(srv.url + q); return t; };
      try { await C[n]({ ok, chrome, abre, srv }); } catch (e) { ok('EXCEÇÃO no teste', false, e && e.stack || e); } for (const t of abas) try { await t.fecha(); } catch (e) { /* já fechou */ }
      const f = l.filter(x => !x[0]); passou += l.length - f.length; falhou += f.length; console.log((f.length ? 'FALHOU ' : 'ok     ') + n + '  (' + (l.length - f.length) + '/' + l.length + ')  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); for (const x of process.env.VERBOSE ? l : f) console.log('   ' + (x[0] ? '✓ ' : '✗ ') + x[1] + (x[2] && !x[0] ? '  → ' + String(x[2]).slice(0, 900) : ''));
    }), +opt('jobs') || 2);
  } finally { await srv.fecha(); await chrome.fecha(); }
  console.log('\n' + passou + ' verificações passaram, ' + falhou + ' falharam'); return falhou ? 1 : 0;
}
main().then(c => process.exit(c), e => { console.error(e); process.exit(2); });
