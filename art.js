'use strict';
/* ============================================================
   art.js  -  arte procedural complementar (plantações, empório,
   árvores, pedras, galinhas...) no mesmo estilo "pintado" dos
   assets recortados da folha do Elias.
   ============================================================ */
const Art = (() => {
  const TAU = Math.PI * 2;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // todo canvas que fica guardado nasce aqui: se a placa de vídeo reiniciar, o navegador o apaga e avisa, e `Art.aoPerder` (game.js) refaz os desenhos
  function novo(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.addEventListener('contextrestored', () => { if (out.aoPerder) out.aoPerder(); });
    return c;
  }
  function mk(w, h, fn) {
    const c = novo(w, h);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    fn(g, w, h);
    return c;
  }

  function shadow(g, x, y, rx, ry, a = 0.28) {
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
  }
  function ball(g, x, y, r, c1, c2, sy = 1) {
    const gr = g.createRadialGradient(x - r * .35, y - r * .35 * sy, r * .1, x, y, r);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, y, r, r * sy, 0, 0, TAU); g.fill();
  }
  function leaf(g, x, y, ang, len, wid, c1 = '#5fae3a', c2 = '#2f7a24') {
    g.save(); g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, c2); gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(len * .5, -wid, len, 0);
    g.quadraticCurveTo(len * .5, wid, 0, 0); g.fill();
    g.strokeStyle = 'rgba(0,50,0,.35)'; g.lineWidth = .8; g.stroke();
    g.beginPath(); g.moveTo(len * .08, 0); g.lineTo(len * .85, 0);
    g.strokeStyle = 'rgba(230,255,170,.28)'; g.stroke();
    g.restore();
  }
  function mound(g, x, y, rx, ry) {
    shadow(g, x, y + 2, rx + 3, ry, .25);
    const gr = g.createRadialGradient(x - rx * .3, y - ry * 1.2, 1, x, y, rx);
    gr.addColorStop(0, '#7b5434'); gr.addColorStop(1, '#3f2815');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,220,170,.18)';
    g.beginPath(); g.ellipse(x - rx * .25, y - ry * .35, rx * .45, ry * .3, 0, 0, TAU); g.fill();
  }

  /* ---------------- PLANTAÇÕES  (64 x 96, base em y=70) ---------------- */
  const CW = 64, CH = 96, BX = 32, BY = 70;

  function carrot(g, s) {
    mound(g, BX, BY, s === 0 ? 12 : 14, s === 0 ? 5 : 6);
    if (s === 0) {
      g.fillStyle = '#d9c28f';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(BX - 5 + i * 5, BY - 1, 1.4, .9, 0, 0, TAU); g.fill(); }
      return;
    }
    const n = [0, 2, 5, 7, 9][s], len = [0, 11, 20, 28, 34][s];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? .5 : i / (n - 1);
      const a = -Math.PI / 2 - 1 + t * 2;
      leaf(g, BX + (t - .5) * 6, BY - 2, a, len * (0.82 + ((i * 37) % 5) * .05), 3.4 + s * .5, '#7bd04a', '#2f8a2c');
    }
    if (s === 4) {
      ball(g, BX, BY - 1, 6.5, '#ffb866', '#d9651a', .8);
      ball(g, BX - 7, BY, 4.5, '#ffb866', '#d9651a', .8);
      ball(g, BX + 7, BY, 4.5, '#ffb866', '#d9651a', .8);
    }
  }

  function tomato(g, s) {
    mound(g, BX, BY, 14, 6);
    if (s === 0) { g.fillStyle = '#d9c28f'; g.beginPath(); g.ellipse(BX, BY - 1, 1.6, 1, 0, 0, TAU); g.fill(); return; }
    if (s === 1) {
      g.strokeStyle = '#4c9a30'; g.lineWidth = 2; g.beginPath(); g.moveTo(BX, BY - 2); g.lineTo(BX, BY - 14); g.stroke();
      leaf(g, BX, BY - 12, -2.5, 10, 4); leaf(g, BX, BY - 12, -.65, 10, 4);
      return;
    }
    const h = [0, 0, 28, 44, 48][s];
    // estaca
    g.strokeStyle = '#8a6137'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(BX + 9, BY); g.lineTo(BX + 9, BY - h - 6); g.stroke();
    g.strokeStyle = '#4c9a30'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(BX, BY - 2); g.quadraticCurveTo(BX + 3, BY - h * .5, BX + 1, BY - h); g.stroke();
    const rows = s === 2 ? 4 : 7;
    for (let i = 0; i < rows; i++) {
      const y = BY - 6 - i * (h - 8) / rows, side = i % 2 ? 1 : -1;
      leaf(g, BX + 1, y, side < 0 ? -2.7 + (i % 3) * .15 : -.45 - (i % 3) * .15, 15 + (i % 3) * 2, 6.5, '#79c447', '#2c7d28');
    }
    if (s >= 3) {
      const pos = [[-11, -14], [11, -20], [-6, -28], [8, -34], [-12, -38], [2, -10]];
      const cnt = s === 3 ? 3 : 6;
      for (let i = 0; i < cnt; i++) {
        const [dx, dy] = pos[i], x = BX + dx, y = BY + dy;
        if (s === 3) {
          if (i === 0) ball(g, x, y, 4.2, '#9be06a', '#4d9b2e');
          else { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); g.fillStyle = '#fff6a8'; g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); }
        } else {
          ball(g, x, y, 5.5, '#ff8a70', '#c4201a');
          g.fillStyle = '#2f8a2c'; g.beginPath(); g.arc(x, y - 4.5, 2, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - 1.8, y - 1.8, 1.5, 1, -.6, 0, TAU); g.fill();
        }
      }
    }
  }

  function corn(g, s) {
    mound(g, BX, BY, 14, 6);
    if (s === 0) { g.fillStyle = '#e9d27a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(BX - 5 + i * 5, BY - 1, 1.8, 1, 0, 0, TAU); g.fill(); } return; }
    if (s <= 2) {
      const n = s === 1 ? 3 : 5, len = s === 1 ? 14 : 28;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), a = -Math.PI / 2 - .8 + t * 1.6;
        leaf(g, BX + (t - .5) * 5, BY - 2, a, len * (.8 + (i % 2) * .25), 3, '#8ad44f', '#2f8a2c');
      }
      return;
    }
    const h = s === 3 ? 52 : 64;
    // caule
    const gr = g.createLinearGradient(BX - 3, 0, BX + 3, 0);
    gr.addColorStop(0, '#4f9a2c'); gr.addColorStop(1, '#7cc545');
    g.fillStyle = gr; g.fillRect(BX - 2.6, BY - h, 5.2, h);
    for (let i = 0; i < 6; i++) {
      const y = BY - 8 - i * (h - 14) / 5, side = i % 2 ? 1 : -1;
      leaf(g, BX, y, side < 0 ? -Math.PI + .35 + (i % 3) * .08 : -.35 - (i % 3) * .08, 26 - i * 1.2, 4.6, '#8ad44f', '#2f8a2c');
      // folha caindo
      g.strokeStyle = 'rgba(40,110,30,.0)';
    }
    if (s === 3) {
      leaf(g, BX, BY - h, -Math.PI / 2 - .5, 16, 3.4); leaf(g, BX, BY - h, -Math.PI / 2 + .5, 16, 3.4);
    } else {
      // pendão
      g.strokeStyle = '#d8c46a'; g.lineWidth = 1.4;
      for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(BX, BY - h + 2); g.quadraticCurveTo(BX + i * 2, BY - h - 8, BX + i * 3.6, BY - h - 12 + Math.abs(i)); g.stroke(); }
      // espigas
      [[8, -30], [-8, -42]].forEach(([dx, dy], i) => {
        g.save(); g.translate(BX + dx, BY + dy); g.rotate(dx > 0 ? .25 : -.25);
        const husk = g.createLinearGradient(-4, 0, 4, 0); husk.addColorStop(0, '#2f8a2c'); husk.addColorStop(1, '#79c447');
        g.fillStyle = husk; g.beginPath(); g.ellipse(0, 2, 5, 12, 0, 0, TAU); g.fill();
        const cob = g.createLinearGradient(-3, 0, 3, 0); cob.addColorStop(0, '#f2b40f'); cob.addColorStop(1, '#ffe66d');
        g.fillStyle = cob; g.beginPath(); g.ellipse(0, -5, 3.6, 8, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(160,100,0,.35)';
        for (let j = -10; j < 2; j += 3) { g.fillRect(-3, j, 6, .8); }
        g.restore();
      });
    }
  }

  function pumpkin(g, s) {
    mound(g, BX, BY, 15, 6);
    if (s === 0) { g.fillStyle = '#efe0b4'; for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(BX - 3 + i * 6, BY - 1, 2.4, 1.2, 0, 0, TAU); g.fill(); } return; }
    if (s === 1) {
      g.strokeStyle = '#4c9a30'; g.lineWidth = 2; g.beginPath(); g.moveTo(BX, BY - 2); g.lineTo(BX, BY - 8); g.stroke();
      ball(g, BX - 6, BY - 9, 6, '#8ad44f', '#2f8a2c', .7); ball(g, BX + 6, BY - 9, 6, '#8ad44f', '#2f8a2c', .7);
      return;
    }
    // vinha
    g.strokeStyle = '#3f8a2a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(BX, BY - 2); g.quadraticCurveTo(BX - 20, BY - 10, BX - 24, BY + 2); g.stroke();
    g.beginPath(); g.moveTo(BX, BY - 2); g.quadraticCurveTo(BX + 20, BY - 12, BX + 25, BY); g.stroke();
    const lv = [[-20, -6, 9], [-8, -14, 9], [10, -15, 10], [22, -5, 9], [0, -22, s >= 3 ? 8 : 6]];
    if (s === 4) {
      // abóbora grande
      ball(g, BX - 9, BY - 11, 11, '#ffb04a', '#cf5c0e', .82);
      ball(g, BX + 9, BY - 11, 11, '#ffb04a', '#cf5c0e', .82);
      ball(g, BX, BY - 12, 13.5, '#ffbb58', '#c4500a', .85);
      g.strokeStyle = 'rgba(140,50,0,.45)'; g.lineWidth = 1.2;
      for (const k of [-6, 0, 6]) { g.beginPath(); g.ellipse(BX + k, BY - 12, 5 + Math.abs(k) * .2, 11.4, 0, 0, TAU); g.stroke(); }
      g.strokeStyle = '#5a7a25'; g.lineWidth = 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(BX, BY - 24); g.quadraticCurveTo(BX + 2, BY - 30, BX + 6, BY - 30); g.stroke();
      ball(g, BX - 14, BY - 24, 7, '#8ad44f', '#2f8a2c', .75);
      ball(g, BX + 15, BY - 25, 7, '#8ad44f', '#2f8a2c', .75);
    } else {
      lv.forEach(([dx, dy, r], i) => ball(g, BX + dx, BY + dy, r, '#8ad44f', '#2f8a2c', .72));
      if (s === 3) ball(g, BX + 2, BY - 8, 6, '#c9d65a', '#6d9a2a', .85);
    }
  }

  const CROP_FN = { cenoura: carrot, tomate: tomato, milho: corn, abobora: pumpkin };
  const crops = {};
  const fazCrops = () => { for (const k in CROP_FN) crops[k] = [0, 1, 2, 3, 4].map(s => mk(CW, CH, g => CROP_FN[k](g, s))); };

  /* ---------------- BARRACA / EMPÓRIO (3x2 tiles; 192x150) ---------------- */
  function drawStall() {
    return mk(192, 150, (g, W, H) => {
      shadow(g, W / 2, H - 6, 92, 9, .3);
      // fundo
      const bg = g.createLinearGradient(0, 40, 0, H); bg.addColorStop(0, '#b98350'); bg.addColorStop(1, '#8c5c33');
      g.fillStyle = bg; g.fillRect(10, 40, 172, H - 48);
      g.strokeStyle = 'rgba(50,25,5,.4)'; g.lineWidth = 1.3;
      for (let x = 20; x < 182; x += 14) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, H - 10); g.stroke(); }
      // prateleira
      g.fillStyle = '#6e4521'; g.fillRect(14, 74, 164, 6);
      for (let i = 0; i < 6; i++) ball(g, 28 + i * 24, 68, 6, ['#ff8a70', '#ffd24d', '#8ad44f', '#ffb04a'][i % 4], ['#c4201a', '#d9a010', '#3d8a2a', '#cf5c0e'][i % 4]);
      // balcão
      const ct = g.createLinearGradient(0, 96, 0, H); ct.addColorStop(0, '#d29a62'); ct.addColorStop(1, '#8c5c33');
      g.fillStyle = ct; g.fillRect(4, 96, 184, H - 102);
      g.fillStyle = '#e8b887'; g.fillRect(0, 92, 192, 9);
      g.strokeStyle = 'rgba(50,25,5,.35)';
      for (let x = 16; x < 188; x += 22) { g.beginPath(); g.moveTo(x, 102); g.lineTo(x, H - 8); g.stroke(); }
      // caixotes com legumes
      const items = [['#ff9a3a', '#c9560a'], ['#ff6a50', '#b81a14'], ['#ffd84a', '#c89a10']];
      for (let i = 0; i < 3; i++) {
        const x = 18 + i * 56;
        g.fillStyle = '#7a4d27'; g.fillRect(x, 106, 44, 26);
        g.strokeStyle = '#4e3017'; g.lineWidth = 1.5; g.strokeRect(x, 106, 44, 26);
        for (let j = 0; j < 6; j++) ball(g, x + 7 + j * 6.2, 104 + (j % 2) * 3, 6, items[i][0], items[i][1]);
      }
      // postes
      g.fillStyle = '#5c3a1c'; g.fillRect(2, 22, 8, H - 26); g.fillRect(182, 22, 8, H - 26);
      // toldo listrado
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#f4ead2' : '#c8372b';
        g.beginPath(); g.moveTo(i * 24, 14); g.lineTo(i * 24 + 24, 14); g.lineTo(i * 24 + 24, 40);
        g.arc(i * 24 + 12, 40, 12, 0, Math.PI); g.lineTo(i * 24, 14); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 14, W, 4);
      // placa
      g.fillStyle = '#5c3a1c'; g.fillRect(34, 0, 124, 22);
      g.fillStyle = '#e8c88a'; g.fillRect(37, 3, 118, 16);
      g.fillStyle = '#4a2b0e'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('EMPÓRIO', W / 2, 11.5);
    });
  }

  /* ---------------- PLACA "FAZENDA LAS" (3x1; 192x104) ---------------- */
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function drawSign() {
    return mk(192, 104, (g, W, H) => {
      shadow(g, W / 2, H - 9, 84, 8, .3);
      // postes
      for (const px of [24, 158]) {
        const pg = g.createLinearGradient(px, 0, px + 10, 0); pg.addColorStop(0, '#8c5c33'); pg.addColorStop(1, '#4e3017');
        g.fillStyle = pg; g.fillRect(px, 40, 10, H - 46);
        g.fillStyle = '#4e3017'; g.fillRect(px - 1, H - 12, 12, 5);
      }
      // tabuleiro de madeira
      const bx = 5, by = 6, bw = 182, bh = 58;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(bx + 3, by + 5, bw, bh);
      g.fillStyle = '#4a2b0e'; rrect(g, bx, by, bw, bh, 7); g.fill();
      const wg = g.createLinearGradient(0, by, 0, by + bh); wg.addColorStop(0, '#e2b878'); wg.addColorStop(1, '#bf8a4c');
      g.fillStyle = wg; rrect(g, bx + 4, by + 4, bw - 8, bh - 8, 4); g.fill();
      g.strokeStyle = 'rgba(80,45,12,.35)'; g.lineWidth = 1.2;
      for (const y of [by + 20, by + 38]) { g.beginPath(); g.moveTo(bx + 4, y); g.lineTo(bx + bw - 4, y); g.stroke(); }
      g.strokeStyle = 'rgba(80,45,12,.18)';
      for (let x = bx + 16; x < bx + bw - 10; x += 34) { g.beginPath(); g.moveTo(x, by + 5); g.lineTo(x + 3, by + 19); g.moveTo(x + 14, by + 21); g.lineTo(x + 11, by + 37); g.stroke(); }
      // pregos
      g.fillStyle = '#3a3a3a';
      for (const [nx, ny] of [[bx + 10, by + 10], [bx + bw - 10, by + 10], [bx + 10, by + bh - 10], [bx + bw - 10, by + bh - 10]]) { g.beginPath(); g.arc(nx, ny, 2, 0, TAU); g.fill(); }
      // texto
      const txt = 'FAZENDA LAS';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 30; g.font = `bold ${fs}px Georgia, serif`;
      const maxW = bw - 36; const tw = g.measureText(txt).width; if (tw > maxW) { fs = Math.floor(fs * maxW / tw); g.font = `bold ${fs}px Georgia, serif`; }
      g.fillStyle = 'rgba(255,240,205,.7)'; g.fillText(txt, W / 2 + 1, by + bh / 2 + 2);
      g.fillStyle = '#3b1f08'; g.fillText(txt, W / 2, by + bh / 2 + 1);
      // mato e florzinhas na base
      for (const bxx of [18, 166]) {
        for (let i = 0; i < 5; i++) leaf(g, bxx + 5 + (i - 2) * 4, H - 9, -Math.PI / 2 + (i - 2) * .45, 10 + (i % 2) * 4, 3);
      }
      for (const [fx, fy, c] of [[14, H - 12, '#ffd24d'], [30, H - 10, '#ff8a70'], [162, H - 11, '#ff8a70'], [178, H - 12, '#ffd24d']]) {
        ball(g, fx, fy, 3, '#fff6c8', c);
      }
    });
  }

  /* ---------------- CAIXA DE VENDAS (2x1; 128x90) ---------------- */
  function drawBin() {
    return mk(128, 92, (g, W, H) => {
      shadow(g, W / 2, H - 6, 58, 8, .3);
      // interior
      g.fillStyle = '#2b1a0c'; g.beginPath(); g.moveTo(14, 30); g.lineTo(114, 30); g.lineTo(122, 44); g.lineTo(6, 44); g.fill();
      // frente
      const fr = g.createLinearGradient(0, 40, 0, H); fr.addColorStop(0, '#b27a43'); fr.addColorStop(1, '#7e4f26');
      g.fillStyle = fr; g.fillRect(6, 44, 116, H - 52);
      g.strokeStyle = 'rgba(40,20,5,.5)'; g.lineWidth = 1.5;
      for (let y = 56; y < H - 8; y += 12) { g.beginPath(); g.moveTo(6, y); g.lineTo(122, y); g.stroke(); }
      g.strokeStyle = '#4e3017'; g.lineWidth = 3; g.strokeRect(6, 44, 116, H - 52);
      // cantos metálicos
      g.fillStyle = '#6b6b6b'; for (const x of [6, 116]) g.fillRect(x, 44, 6, H - 52);
      // tampa aberta
      g.save(); g.translate(14, 30); g.rotate(-.35);
      g.fillStyle = '#9b6a38'; g.fillRect(0, -16, 100, 16); g.strokeStyle = '#4e3017'; g.lineWidth = 2; g.strokeRect(0, -16, 100, 16);
      g.restore();
      // moedas
      ball(g, 44, 36, 4, '#ffe680', '#c9971a'); ball(g, 58, 38, 4, '#ffe680', '#c9971a'); ball(g, 74, 35, 4, '#ffe680', '#c9971a');
      g.fillStyle = '#f4ead2'; g.fillRect(30, 56, 68, 20);
      g.fillStyle = '#4a2b0e'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('VENDAS', W / 2, 66.5);
    });
  }

  /* ---------------- POÇO (2x2; 128x128) ---------------- */
  function drawWell() {
    return mk(128, 138, (g, W, H) => {
      shadow(g, 64, 112, 54, 14, .32);
      // anel de pedra (traseira)
      const st = g.createLinearGradient(0, 70, 0, 118); st.addColorStop(0, '#b4b0a6'); st.addColorStop(1, '#6f6c64');
      g.fillStyle = st; g.beginPath(); g.ellipse(64, 96, 44, 22, 0, 0, TAU); g.fill();
      g.fillStyle = st; g.fillRect(20, 86, 88, 22);
      g.beginPath(); g.ellipse(64, 108, 44, 18, 0, 0, Math.PI); g.fill();
      // tijolos
      g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 1.2;
      for (let x = 24; x < 108; x += 14) { g.beginPath(); g.moveTo(x, 90); g.lineTo(x, 118); g.stroke(); }
      g.beginPath(); g.ellipse(64, 104, 44, 17, 0, 0.1, Math.PI - .1); g.stroke();
      // borda superior
      g.fillStyle = '#cfcabd'; g.beginPath(); g.ellipse(64, 88, 44, 21, 0, 0, TAU); g.fill();
      const wg = g.createRadialGradient(64, 88, 2, 64, 88, 34); wg.addColorStop(0, '#3a7da8'); wg.addColorStop(1, '#1f4c6e');
      g.fillStyle = wg; g.beginPath(); g.ellipse(64, 89, 34, 15, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(58, 88, 14, 5, 0, 3.4, 5.6); g.stroke();
      // postes
      g.fillStyle = '#6e4521'; g.fillRect(24, 22, 8, 76); g.fillRect(96, 22, 8, 76);
      g.fillStyle = '#8a5b30'; g.fillRect(24, 22, 3, 76); g.fillRect(96, 22, 3, 76);
      // telhado
      g.fillStyle = '#7a3a22'; g.beginPath(); g.moveTo(8, 38); g.lineTo(64, 2); g.lineTo(120, 38); g.lineTo(112, 42); g.lineTo(64, 14); g.lineTo(16, 42); g.closePath(); g.fill();
      const rf = g.createLinearGradient(0, 4, 0, 40); rf.addColorStop(0, '#b0522e'); rf.addColorStop(1, '#7a3a22');
      g.fillStyle = rf; g.beginPath(); g.moveTo(10, 38); g.lineTo(64, 4); g.lineTo(118, 38); g.lineTo(108, 40); g.lineTo(64, 14); g.lineTo(20, 40); g.closePath(); g.fill();
      g.fillStyle = '#5a2c18'; g.beginPath(); g.moveTo(4, 40); g.lineTo(64, 0); g.lineTo(124, 40); g.lineTo(120, 44); g.lineTo(64, 9); g.lineTo(8, 44); g.closePath(); g.fill();
      // corda e balde
      g.strokeStyle = '#c9b98a'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 14); g.lineTo(64, 56); g.stroke();
      g.fillStyle = '#8a5b30'; g.beginPath(); g.moveTo(54, 56); g.lineTo(74, 56); g.lineTo(71, 72); g.lineTo(57, 72); g.fill();
      g.strokeStyle = '#4e3017'; g.lineWidth = 1.5; g.strokeRect(54, 56, 20, 2);
      // pedras na frente
      g.fillStyle = st; g.beginPath(); g.ellipse(24, 112, 10, 6, 0, 0, TAU); g.ellipse(106, 114, 9, 5, 0, 0, TAU); g.fill();
    });
  }

  /* ---------------- GALINHEIRO (2x2; 128x120) ---------------- */
  function drawCoop() {
    return mk(128, 124, (g, W, H) => {
      shadow(g, 64, H - 10, 56, 10, .3);
      const wall = g.createLinearGradient(0, 40, 0, H); wall.addColorStop(0, '#c8955a'); wall.addColorStop(1, '#8c5c33');
      g.fillStyle = wall; g.fillRect(14, 50, 100, H - 62);
      g.strokeStyle = 'rgba(50,25,5,.4)'; g.lineWidth = 1.3;
      for (let x = 24; x < 114; x += 12) { g.beginPath(); g.moveTo(x, 50); g.lineTo(x, H - 12); g.stroke(); }
      // telhado
      const rf = g.createLinearGradient(0, 8, 0, 56); rf.addColorStop(0, '#c8502e'); rf.addColorStop(1, '#8a2f1a');
      g.fillStyle = rf; g.beginPath(); g.moveTo(2, 58); g.lineTo(64, 6); g.lineTo(126, 58); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.2;
      for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(2 + i * 6, 58 - i * 10.4); g.lineTo(126 - i * 6, 58 - i * 10.4); g.stroke(); }
      g.strokeStyle = '#5a2c18'; g.lineWidth = 4; g.beginPath(); g.moveTo(2, 58); g.lineTo(64, 6); g.lineTo(126, 58); g.stroke();
      // porta redonda + rampa
      g.fillStyle = '#2a1608'; g.beginPath(); g.arc(64, 92, 14, Math.PI, 0); g.lineTo(78, H - 12); g.lineTo(50, H - 12); g.fill();
      g.strokeStyle = '#efe6d2'; g.lineWidth = 3; g.beginPath(); g.arc(64, 92, 16, Math.PI, 0); g.stroke();
      g.fillStyle = '#a8763f'; g.beginPath(); g.moveTo(48, H - 12); g.lineTo(80, H - 12); g.lineTo(88, H - 2); g.lineTo(42, H - 2); g.fill();
      g.strokeStyle = '#5c3a1c'; g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(46 + i * 2, H - 10 + i * 2); g.lineTo(82 - i * 2, H - 10 + i * 2); g.stroke(); }
      // feno
      g.fillStyle = '#e0b84a'; g.beginPath(); g.ellipse(26, H - 12, 14, 6, 0, 0, TAU); g.ellipse(104, H - 10, 12, 5, 0, 0, TAU); g.fill();
    });
  }

  /* ---------------- ACURI (palmeira da mata) ----------------
     Attalea phalerata: tronco liso, grosso e alto, coberto de restos das bainhas das folhas perto da copa; folhas pinadas enormes que arqueiam em todas as direções; sob a copa pende o CACHO
     de frutos ovais marrom-alaranjados (o alimento dos queixadas). Duas variações (v 0 e 1: a 1 é mais alta). O desenho tem a base do tronco no centro da base da imagem; alguns frutos caídos no chão. */
  function drawAcuri(v) {
    return mk(176, 248, (g, W, H) => {
      const r = mulberry32(900 + v * 13), cx = 88, base = H - 10, top = v === 0 ? 92 : 70, lean = v === 0 ? 6 : -7, crownX = cx + lean;
      shadow(g, cx, base, 38, 10, .32);
      // frutos caídos
      for (const [dx, dy, a] of [[-26, 2, .5], [20, 4, -.4], [-8, 7, .2], [30, -1, .9], [-34, -2, -.7]]) { g.save(); g.translate(cx + dx, base + dy); g.rotate(a); ball(g, 0, 0, 5.2, '#d8933a', '#7a4418', .72); g.restore(); }
      // tronco: coluna curva, mais grossa na base, com anéis e restos de bainhas perto da copa
      const tg = g.createLinearGradient(cx - 9, 0, cx + 9, 0); tg.addColorStop(0, '#a98458'); tg.addColorStop(.55, '#7c5a36'); tg.addColorStop(1, '#4e3620');
      g.fillStyle = tg; g.beginPath(); g.moveTo(cx - 12, base); g.quadraticCurveTo(cx - 8 + lean * .3, (base + top) / 2, crownX - 7, top + 6); g.lineTo(crownX + 7, top + 6); g.quadraticCurveTo(cx + 8 + lean * .3, (base + top) / 2, cx + 12, base); g.closePath(); g.fill();
      g.fillStyle = '#6a4a2a'; g.beginPath(); g.moveTo(cx - 22, base + 2); g.quadraticCurveTo(cx - 12, base - 6, cx - 9, base - 22); g.lineTo(cx + 9, base - 22); g.quadraticCurveTo(cx + 12, base - 6, cx + 22, base + 2); g.closePath(); g.fill();      // base alargada
      g.strokeStyle = 'rgba(40,24,10,.38)'; g.lineWidth = 1.4;
      for (let y = base - 24; y > top + 22; y -= 9 + r() * 4) { const k = (base - y) / (base - top), x = cx + lean * k, w = 11 - 4 * k; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + 3, x + w, y); g.stroke(); }      // anéis
      g.strokeStyle = 'rgba(30,18,6,.55)'; g.lineWidth = 2;
      for (let i = 0; i < 16; i++) { const y = top + 8 + i * 4.4, k = (base - y) / (base - top), x = cx + lean * k + (r() - .5) * 12, d = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 7, y + 5); g.stroke(); }      // bainhas velhas junto da copa
      // folhas de trás (mais escuras) e da frente: arqueiam para cima e para os lados, as de baixo pendem
      const fronds = [];
      for (let i = 0; i < 14; i++) { const a = -Math.PI + (i + .5) / 14 * Math.PI + (r() - .5) * .22; fronds.push({ a, len: 58 + r() * 26 - Math.abs(Math.cos(a)) * 0, front: i % 2 === 1, droop: (r() * .5 + .35) * (Math.abs(Math.cos(a)) > .7 ? 1 : .4) }); }
      for (let i = 0; i < 5; i++) { const a = -Math.PI * .5 + (i - 2) * .32 + (r() - .5) * .1; fronds.push({ a, len: 44 + r() * 14, front: false, droop: .08, up: true }); }      // folhas novas, eretas
      fronds.sort((p, q) => Number(p.front) - Number(q.front));
      for (const f of fronds) {
        const ex = crownX + Math.cos(f.a) * f.len, ey = top + Math.sin(f.a) * f.len * (f.up ? 1 : .62) + f.droop * f.len * .85, mx = crownX + Math.cos(f.a) * f.len * .55, my = top + Math.sin(f.a) * f.len * .78 - (f.up ? 0 : 10);
        const dark = f.front ? '#2f8a2c' : '#1f5e22', lite = f.front ? '#7ac94a' : '#3f9a38';
        g.strokeStyle = '#2a5a1e'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(crownX, top); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        const N = 15;
        for (let k = 1; k <= N; k++) {      // folíolos: pares de lâminas finas ao longo da nervura
          const t = k / (N + 1), px = (1 - t) * (1 - t) * crownX + 2 * (1 - t) * t * mx + t * t * ex, py = (1 - t) * (1 - t) * top + 2 * (1 - t) * t * my + t * t * ey;
          const tx = 2 * (1 - t) * (mx - crownX) + 2 * t * (ex - mx), ty = 2 * (1 - t) * (my - top) + 2 * t * (ey - my), ta = Math.atan2(ty, tx), l = (1 - t * .55) * 17;
          for (const sgn of [-1, 1]) { const aa = ta + sgn * (.95 - t * .25); g.strokeStyle = (k + (sgn > 0 ? 1 : 0)) % 2 ? dark : lite; g.lineWidth = 2.1 - t * .8; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(aa) * l, py + Math.sin(aa) * l + t * 3); g.stroke(); }
        }
      }
      // cacho de frutos sob a copa, com a haste (espata) marrom
      const hx = crownX + 6, hy = top + 10;
      g.strokeStyle = '#5a3c1c'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(hx - 2, hy - 4); g.quadraticCurveTo(hx + 12, hy + 8, hx + 9, hy + 22); g.stroke();
      g.fillStyle = '#6e4a24'; g.beginPath(); g.ellipse(hx + 2, hy + 4, 7, 12, -.4, 0, TAU); g.fill();
      for (let i = 0; i < 15; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 13, fx = hx + 9 + Math.cos(a) * d * .85, fy = hy + 22 + Math.sin(a) * d * 1.25; ball(g, fx, fy, 5.4 + r() * 1.4, '#f0b04a', '#9a5a20', 1.18); }
      g.fillStyle = 'rgba(255,240,190,.45)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(hx + 4 + r() * 12, hy + 14 + r() * 18, 1.3, 0, TAU); g.fill(); }
    });
  }

  /* A palmeira JERIVÁ: tronco alto, fino e liso, copa plumosa e cachos de coquinho laranja. `fruto` false = os bichos já comeram: só as hastes vazias. */
  function drawJeriva(v, fruto) {
    return mk(168, 292, (g, W, H) => {
      const r = mulberry32(1500 + v * 23), cx = W / 2, base = H - 10, top = 84 + v * 10, lean = v ? -9 : 7, copaX = cx + lean;
      shadow(g, cx, base, 30, 8, .3); g.lineCap = 'round';
      const lado = (y, s) => { const k = (base - y) / (base - top); return cx + lean * k * k + s * (9.5 - 3.6 * k + (k < .1 ? (1 - k * 10) * 4 : 0)); }, tg = g.createLinearGradient(cx - 11, 0, cx + 11, 0); tg.addColorStop(0, '#a99c86'); tg.addColorStop(.4, '#8d806a'); tg.addColorStop(1, '#54493a');
      g.fillStyle = tg; g.beginPath(); g.moveTo(lado(base, -1), base); for (let y = base; y >= top; y -= 8) g.lineTo(lado(y, -1), y); for (let y = top; y <= base; y += 8) g.lineTo(lado(y, 1), y); g.closePath(); g.fill();
      for (let y = base - 10; y > top + 16; y -= 9 + r() * 4) { g.strokeStyle = 'rgba(50,40,28,.34)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(lado(y, -1), y); g.quadraticCurveTo((lado(y, -1) + lado(y, 1)) / 2, y + 3, lado(y, 1), y); g.stroke(); }
      const folha = (a, len, frente) => {
        const mx = copaX + Math.cos(a) * len * .6, my = top + Math.sin(a) * len * .75 - 18, ex = copaX + Math.cos(a) * len, ey = top + Math.sin(a) * len * .5 + (Math.abs(Math.cos(a)) ** 1.5) * len * .5, N = 20;
        g.strokeStyle = '#54652a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(copaX, top); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        for (let k = 2; k <= N; k++) {      // folíolos soltos, que pendem: a copa parece uma pluma
          const t = k / N, q = 1 - t, px = q * q * copaX + 2 * q * t * mx + t * t * ex, py = q * q * top + 2 * q * t * my + t * t * ey, l = 21 * Math.sin(Math.PI * Math.min(.95, .2 + t * .72)) + 3;
          for (const s of [-1, 1]) { g.strokeStyle = r() < .5 ? (frente ? '#4f9a38' : '#2c6a2a') : (frente ? '#86bf55' : '#468a3a'); g.lineWidth = 1.7; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + s * l * .5, py + (s < 0 ? -3 : 2), px + s * l * .62 + Math.cos(a) * 5, py + l * (.55 + r() * .3)); g.stroke(); }
        }
      };
      for (let i = 0; i < 11; i++) folha(-Math.PI + (i + .5) / 11 * Math.PI + (r() - .5) * .2, 62 + r() * 14, false);
      for (const [dx, len] of [[-13, 50], [12, 56]]) {
        const hx = copaX + dx, hy = top + 8; g.strokeStyle = '#a58a45'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(copaX + dx * .3, top + 2); g.quadraticCurveTo(hx + dx * .5, hy + 4, hx + dx * .35, hy + len); g.stroke();
        for (let i = 0; i < 9; i++) { const y = hy + 12 + i * (len - 14) / 9; g.lineWidth = 1; g.beginPath(); g.moveTo(hx + dx * .4, y); g.lineTo(hx + dx * .4 + (i % 2 ? 7 : -7), y + 7); g.stroke(); }
        if (fruto) for (let i = 0; i < 34; i++) { const t = r(); ball(g, hx + dx * .38 + (r() - .5) * 19 * (1.1 - t * .55), hy + 10 + t * (len - 6), 3 + r() * .8, '#ffb43c', '#c9641a', 1.05); }
      }
      for (let i = 0; i < 8; i++) folha(-Math.PI + (i + .5) / 8 * Math.PI + (r() - .5) * .24, 54 + r() * 14, true);
    });
  }
  /* O INGAZEIRO: tronco curto que se abre em galhos, copa larga e baixa, e as vagens compridas penduradas embaixo dela. */
  function drawInga(v, fruto) {
    return mk(188, 188, (g, W, H) => {
      const r = mulberry32(1700 + v * 31), cx = W / 2, base = H - 10, cy = 68;
      shadow(g, cx, base, 46, 11, .3); g.lineCap = 'round';
      for (const [dx, dy, l] of [[-42, 88, 7], [40, 84, 7], [-14, 72, 8], [18, 74, 7]]) { g.strokeStyle = '#75654f'; g.lineWidth = l; g.beginPath(); g.moveTo(cx, base - 38); g.quadraticCurveTo(cx + dx * .3, base - 58, cx + dx, dy); g.stroke(); }
      const tg = g.createLinearGradient(cx - 12, 0, cx + 12, 0); tg.addColorStop(0, '#b0a28a'); tg.addColorStop(.5, '#85765e'); tg.addColorStop(1, '#53473a'); g.fillStyle = tg; g.beginPath(); g.moveTo(cx - 15, base + 1); g.quadraticCurveTo(cx - 8, base - 14, cx - 9, base - 50); g.lineTo(cx + 9, base - 50); g.quadraticCurveTo(cx + 8, base - 14, cx + 15, base + 1); g.closePath(); g.fill();
      const tufos = []; for (let i = 0; i < 30; i++) { const a = i * 2.4, d = Math.sqrt((i + .5) / 30); tufos.push([cx + Math.cos(a) * d * 64, cy + Math.sin(a) * d * 30, 17 + r() * 8]); } tufos.sort((p, q) => q[1] - p[1]);
      for (const [x, y, q] of tufos) { g.fillStyle = '#23481f'; g.beginPath(); g.ellipse(x, y + 7, q * 1.12, q * .8, 0, 0, TAU); g.fill(); }
      const vagens = () => { for (let i = 0; i < 13; i++) { const x = cx - 62 + i * 10.3 + (r() - .5) * 6, y = cy + 22 + Math.sqrt(Math.max(0, 1 - ((x - cx) / 72) ** 2)) * 12, l = 19 + r() * 9, c = (r() - .5) * 9; g.strokeStyle = '#5c6a1e'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + c, y + l * .5, x + c * .4, y + l); g.stroke(); g.strokeStyle = '#bccb55'; g.lineWidth = 3.8; g.stroke(); g.fillStyle = 'rgba(80,95,25,.6)'; for (let k = 1; k < 5; k++) g.fillRect(x + c * .5 - 1.5, y + l * k / 5, 3, 1.2); } };
      for (const [x, y, q] of tufos) {      // folhas compostas: pares de folíolos pontudos em cada tufo
        for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * q, px = x + Math.cos(a) * d * 1.1, py = y + Math.sin(a) * d * .85, luz = (y - py + q) / (2 * q) + (cy - y) / 90, b = r() * .7 + (Math.cos(a) > 0 ? .1 : 2.3); g.fillStyle = luz > .85 ? '#8fc452' : luz > .55 ? '#5f9a3c' : luz > .3 ? '#417a30' : '#2d5a26'; g.beginPath(); g.ellipse(px, py, 7, 2.7, b, 0, TAU); g.fill(); }
      }
      if (fruto) vagens();
    });
  }

  /* ---------------- ÁRVORES / PEDRAS / MATO ---------------- */
  function drawTree(v) {
    return mk(128, 176, (g, W, H) => {
      const r = mulberry32(100 + v * 7);
      shadow(g, 64, H - 10, 40, 10, .3);
      if (v === 2) { // pinheiro
        const tg = g.createLinearGradient(54, 0, 74, 0); tg.addColorStop(0, '#6e4521'); tg.addColorStop(1, '#4a2e15');
        g.fillStyle = tg; g.fillRect(56, H - 40, 16, 32);
        const layers = [[H - 34, 50], [H - 62, 42], [H - 90, 34], [H - 116, 26], [H - 138, 18]];
        layers.forEach(([y, w], i) => {
          const gr = g.createLinearGradient(0, y - 40, 0, y); gr.addColorStop(0, '#3c8a3a'); gr.addColorStop(1, '#1e5a2a');
          g.fillStyle = gr; g.beginPath(); g.moveTo(64, y - 40); g.lineTo(64 + w, y); g.lineTo(64 - w, y); g.closePath(); g.fill();
          g.fillStyle = 'rgba(190,255,150,.14)'; g.beginPath(); g.moveTo(64, y - 40); g.lineTo(64 - w * .15, y); g.lineTo(64 - w, y); g.closePath(); g.fill();
        });
        return;
      }
      const tg = g.createLinearGradient(48, 0, 80, 0); tg.addColorStop(0, '#7a4e26'); tg.addColorStop(.6, '#5a3819'); tg.addColorStop(1, '#3f2710');
      g.fillStyle = tg;
      g.beginPath(); g.moveTo(52, H - 8); g.quadraticCurveTo(58, H - 50, 56, H - 90); g.lineTo(72, H - 90); g.quadraticCurveTo(70, H - 50, 78, H - 8); g.closePath(); g.fill();
      // raízes
      g.beginPath(); g.moveTo(44, H - 6); g.quadraticCurveTo(54, H - 18, 56, H - 30); g.lineTo(70, H - 30); g.quadraticCurveTo(76, H - 18, 86, H - 6); g.closePath(); g.fill();
      const cols = v === 0 ? [['#3f9a3a', '#256e2c'], ['#5fb84a', '#2f8a2c'], ['#8ad45a', '#3f9a3a']] : [['#2f7f3a', '#1b5a2a'], ['#468f3c', '#256e2c'], ['#6cb04a', '#2f8a2c']];
      for (let layer = 0; layer < 3; layer++) {
        const n = 7 - layer * 1;
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, d = (r() * .5 + .25) * (46 - layer * 12);
          const cx = 64 + Math.cos(a) * d, cy = 70 + Math.sin(a) * d * .8 - layer * 6, rad = 24 - layer * 3 + r() * 6;
          ball(g, cx, cy, rad, cols[layer][0], cols[layer][1]);
        }
      }
      g.fillStyle = 'rgba(255,255,200,.12)';
      for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(40 + r() * 40, 36 + r() * 40, 2 + r() * 4, 0, TAU); g.fill(); }
      if (v === 1) for (let i = 0; i < 6; i++) ball(g, 36 + r() * 56, 40 + r() * 50, 4, '#ff7a6a', '#c4201a');
    });
  }
  function drawRock(v) {
    return mk(64, 52, (g, W, H) => {
      shadow(g, 32, H - 8, 26, 7, .3);
      const r = mulberry32(300 + v);
      const pts = []; const n = 9;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; const rr = 1 + (r() - .5) * .3; pts.push([32 + Math.cos(a) * 25 * rr, 28 + Math.sin(a) * 17 * rr]); }
      const gr = g.createLinearGradient(10, 8, 52, 44); gr.addColorStop(0, '#c0bdb2'); gr.addColorStop(.5, '#8f8c82'); gr.addColorStop(1, '#5a5850');
      g.fillStyle = gr; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,30,30,.5)'; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(24, 18, 9, 4, -.3, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(30,30,30,.4)'; g.beginPath(); g.moveTo(34, 18); g.lineTo(38, 28); g.lineTo(33, 36); g.stroke();
      if (v === 1) { g.fillStyle = 'rgba(90,150,60,.65)'; g.beginPath(); g.ellipse(40, 40, 8, 3, 0, 0, TAU); g.fill(); }
    });
  }
  function drawStump() {
    return mk(64, 60, (g, W, H) => {
      shadow(g, 32, H - 8, 26, 7, .3);
      const sg = g.createLinearGradient(8, 0, 56, 0); sg.addColorStop(0, '#7a4e26'); sg.addColorStop(.6, '#5a3819'); sg.addColorStop(1, '#3f2710');
      g.fillStyle = sg; g.beginPath(); g.moveTo(10, 24); g.lineTo(10, 46); g.quadraticCurveTo(32, 56, 54, 46); g.lineTo(54, 24); g.fill();
      g.fillStyle = '#d9ae72'; g.beginPath(); g.ellipse(32, 24, 22, 11, 0, 0, TAU); g.fill();
      g.strokeStyle = '#a77a43'; g.lineWidth = 1.2;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.ellipse(32, 24, 22 - i * 5, 11 - i * 2.4, 0, 0, TAU); g.stroke(); }
      g.strokeStyle = '#4a2e15'; g.lineWidth = 2; g.beginPath(); g.ellipse(32, 24, 22, 11, 0, 0, TAU); g.stroke();
    });
  }
  function drawBush(v) {
    return mk(64, 52, (g, W, H) => {
      const r = mulberry32(500 + v);
      shadow(g, 32, H - 8, 22, 6, .25);
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + (i / 11 - .5) * 2.4;
        leaf(g, 32 + (r() - .5) * 8, H - 10, a, 22 + r() * 12, 2.6, '#8ad44f', '#2f7a24');
      }
      if (v < 2) for (let i = 0; i < 5; i++) {
        const x = 18 + r() * 28, y = 12 + r() * 16;
        g.fillStyle = v === 0 ? '#ff8fb8' : '#ffe14d'; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1, 0, TAU); g.fill();
      }
    });
  }

  /* ---------------- ÁRVORES FRUTÍFERAS (muda / jovem / adulta) ---------------- */
  const FT = {
    maca:    { dark: ['#3f9a3a', '#256e2c'], mid: ['#5fb84a', '#2f8a2c'], light: ['#8ad45a', '#3f9a3a'], fruit: ['#ff7a6a', '#c4201a'] },
    laranja: { dark: ['#2f8a46', '#1b6a30'], mid: ['#46a653', '#26793a'], light: ['#6cc46a', '#34903f'], fruit: ['#ffc04a', '#e8730a'] },
    pessego: { dark: ['#5aa63e', '#34792a'], mid: ['#7cc653', '#3f9a30'], light: ['#a3de6c', '#5aae3c'], fruit: ['#ffc7a6', '#ee7d55'], blossom: '#ffb6d0' },
    limao:   { dark: ['#4a9a3a', '#2c702a'], mid: ['#6cb644', '#3a8a2c'], light: ['#a6dd4f', '#5aa832'], fruit: ['#fff27a', '#dcb400'] },
  };
  function drawFruit(g, sp, x, y, r) {          // uma fruta desenhada (também usada nos ícones)
    const f = FT[sp].fruit;
    g.save(); g.translate(x, y);
    if (sp === 'limao') {
      const gr = g.createRadialGradient(-r * .3, -r * .3, 1, 0, 0, r * 1.2); gr.addColorStop(0, f[0]); gr.addColorStop(1, f[1]);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 1.18, r * .86, -.35, 0, TAU); g.fill();
      g.fillStyle = f[1]; g.beginPath(); g.arc(-r * 1.2, r * .4, r * .22, 0, TAU); g.arc(r * 1.2, -r * .4, r * .22, 0, TAU); g.fill();
    } else {
      ball(g, 0, 0, r, f[0], f[1], sp === 'pessego' ? .96 : 1);
      if (sp === 'laranja') { g.fillStyle = 'rgba(190,80,0,.35)'; for (const [dx, dy] of [[-.4, -.2], [.3, .3], [.1, -.5], [-.2, .5], [.5, -.1]]) { g.beginPath(); g.arc(dx * r, dy * r, r * .09, 0, TAU); g.fill(); } }
      if (sp === 'pessego') { g.strokeStyle = 'rgba(190,60,40,.45)'; g.lineWidth = Math.max(.8, r * .1); g.beginPath(); g.arc(r * .1, 0, r * .8, 2.4, 3.9); g.stroke(); }
      if (sp === 'maca' || sp === 'pessego') { g.strokeStyle = '#5a3819'; g.lineWidth = Math.max(1, r * .16); g.beginPath(); g.moveTo(0, -r * .85); g.lineTo(r * .12, -r * 1.25); g.stroke(); }
    }
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-r * .38, -r * .38, r * .24, r * .15, -.7, 0, TAU); g.fill();
    if (sp !== 'limao') { leaf(g, r * .1, -r * .95, -.5, r * .75, r * .3, '#79c447', '#2c7d28'); }
    g.restore();
  }
  function drawFruitTree(sp, stage, fruit) {
    const c = FT[sp];
    return mk(128, 176, (g, W, H) => {
      const r = mulberry32(900 + sp.length * 31 + stage * 7), base = H - 8, s = [.34, .66, 1][stage];
      shadow(g, 64, H - 10, 40 * s + 8, 10 * s + 3, .3);
      if (stage === 0) mound(g, 64, base - 2, 14, 5);
      const th = [24, 54, 84][stage], tw = [3.2, 7, 12][stage];
      const tg = g.createLinearGradient(64 - tw, 0, 64 + tw, 0); tg.addColorStop(0, '#7a4e26'); tg.addColorStop(.6, '#5a3819'); tg.addColorStop(1, '#3f2710');
      g.fillStyle = tg; g.beginPath(); g.moveTo(64 - tw * 1.5, base); g.quadraticCurveTo(64 - tw * .9, base - th * .5, 64 - tw * .6, base - th);
      g.lineTo(64 + tw * .6, base - th); g.quadraticCurveTo(64 + tw * .9, base - th * .5, 64 + tw * 1.5, base); g.closePath(); g.fill();
      const R = [15, 28, 44][stage], k = R / 44, cx = 64, cy = base - th - R * .3, cols = [c.dark, c.mid, c.light];
      for (let layer = 0; layer < 3; layer++) {
        const n = stage === 0 ? 4 - layer : 7 - layer;
        for (let i = 0; i < n; i++) {
          const a = r() * TAU, d = (r() * .5 + .25) * (46 - layer * 12) * k;
          ball(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * .8 - layer * 6 * k, (24 - layer * 3 + r() * 6) * k, cols[layer][0], cols[layer][1]);
        }
      }
      g.fillStyle = 'rgba(255,255,200,.12)';
      for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(cx - 26 * k + r() * 52 * k, cy - 22 * k + r() * 30 * k, (2 + r() * 4) * k, 0, TAU); g.fill(); }
      if (c.blossom && !(stage === 2 && fruit) && stage > 0) {     // flores do pessegueiro
        g.fillStyle = c.blossom; for (let i = 0; i < 16; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R * .95; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * .7, 2.2, 0, TAU); g.fill(); }
      }
      if (stage === 2 && fruit) {
        for (let i = 0; i < 11; i++) { const a = r() * TAU, d = Math.sqrt(r()) * .88; drawFruit(g, sp, cx + Math.cos(a) * d * R, cy + Math.sin(a) * d * R * .7 + 4, 6.8); }
      }
    });
  }
  const FRUIT_SP = Object.keys(FT);
  const fruitIcon = sp => mk(48, 48, g => { drawFruit(g, sp, 17, 29, 10.5); drawFruit(g, sp, 31, 26, 13.5); });
  const saplingIcon = sp => mk(48, 48, g => {
    mound(g, 24, 40, 14, 5); g.strokeStyle = '#6e4521'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(24, 40); g.quadraticCurveTo(25, 28, 24, 18); g.stroke();
    const c = FT[sp]; leaf(g, 24, 28, -2.7, 13, 5, c.light[0], c.dark[1]); leaf(g, 24, 24, -.45, 13, 5, c.mid[0], c.dark[1]); leaf(g, 24, 18, -Math.PI / 2 - .3, 14, 5, c.light[0], c.dark[1]); leaf(g, 24, 18, -Math.PI / 2 + .5, 12, 4.5, c.mid[0], c.dark[1]);
    if (c.blossom) { g.fillStyle = c.blossom; for (const [x, y] of [[17, 22], [31, 20], [24, 10]]) { g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); } }
  });

  /* ---------------- MACHADO (mesma orientação da picareta: cabo para baixo/direita, cabeça para cima/esquerda) ---------------- */
  function drawAxeSprite() {
    return mk(72, 72, g => {
      g.translate(36, 42); g.rotate(-Math.PI / 4);
      const hg = g.createLinearGradient(-4, 0, 4, 0); hg.addColorStop(0, '#c99660'); hg.addColorStop(.55, '#8a5b30'); hg.addColorStop(1, '#5a3819');
      g.fillStyle = hg; g.beginPath(); g.moveTo(-3.4, 34); g.lineTo(3.4, 34); g.lineTo(2.7, -30); g.lineTo(-2.7, -30); g.closePath(); g.fill();
      g.fillStyle = '#4e3017'; g.fillRect(-3.6, 20, 7.2, 14);
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; for (let y = 22; y < 34; y += 3.5) { g.beginPath(); g.moveTo(-3.6, y); g.lineTo(3.6, y + 1.5); g.stroke(); }
      const sg = g.createLinearGradient(-4, -36, 24, -12); sg.addColorStop(0, '#f2f5f7'); sg.addColorStop(.5, '#9aa4ac'); sg.addColorStop(1, '#5a636a');
      g.fillStyle = sg; g.beginPath(); g.moveTo(-4, -31); g.lineTo(4, -31); g.bezierCurveTo(10, -36, 20, -38, 23, -33); g.bezierCurveTo(19, -28, 19, -21, 23, -15); g.bezierCurveTo(19, -11, 10, -12, 4, -16); g.lineTo(-4, -16); g.closePath(); g.fill();
      g.strokeStyle = '#3a4249'; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(8, -33); g.bezierCurveTo(15, -35, 20, -35, 21.5, -32); g.stroke();
      g.fillStyle = '#3a4249'; g.fillRect(-5, -31, 3, 15);
    });
  }

  /* ---------------- ITENS DESENHADOS EM TEMPO REAL ---------------- */
  function drawChicken(g, x, y, dir, t, moving, peck) {
    g.save(); g.translate(x, y); g.scale(dir, 1);
    shadow(g, 0, 2, 11, 4, .25);
    const bob = moving ? Math.abs(Math.sin(t * 14)) * 2 : 0;
    g.translate(0, -bob);
    // pernas
    g.strokeStyle = '#e29a2a'; g.lineWidth = 1.8;
    const l = moving ? Math.sin(t * 14) * 3 : 0;
    g.beginPath(); g.moveTo(-3, -7); g.lineTo(-3 + l, 0); g.moveTo(3, -7); g.lineTo(3 - l, 0); g.stroke();
    // corpo
    ball(g, 0, -13, 10, '#ffffff', '#d9d4c4', .85);
    // cauda
    g.fillStyle = '#e8e2d0'; g.beginPath(); g.moveTo(-8, -15); g.quadraticCurveTo(-17, -22, -13, -9); g.quadraticCurveTo(-9, -10, -8, -15); g.fill();
    // asa
    g.fillStyle = '#e1dccb'; g.beginPath(); g.ellipse(-1, -12, 5, 3.5, .3, 0, TAU); g.fill();
    // cabeça
    const hy = peck ? -11 : -22, hx = peck ? 11 : 8;
    ball(g, hx, hy, 5.2, '#ffffff', '#d9d4c4');
    g.fillStyle = '#d8281e'; g.beginPath(); g.arc(hx - 1, hy - 5, 2.2, 0, TAU); g.arc(hx + 1.5, hy - 5, 1.8, 0, TAU); g.fill();
    g.fillStyle = '#f0a020'; g.beginPath(); g.moveTo(hx + 4.5, hy - 1); g.lineTo(hx + 9, hy + .5); g.lineTo(hx + 4.5, hy + 2); g.fill();
    g.fillStyle = '#d8281e'; g.beginPath(); g.ellipse(hx + 4, hy + 3.5, 1.3, 2, 0, 0, TAU); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(hx + 1.8, hy - 1.2, 1, 0, TAU); g.fill();
    g.restore();
  }
  function drawEgg(g, x, y) {
    shadow(g, x, y + 2, 6, 2.5, .25);
    const gr = g.createRadialGradient(x - 2, y - 6, 1, x, y - 4, 7);
    gr.addColorStop(0, '#fffaf0'); gr.addColorStop(1, '#e4d3b0');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y - 4, 5, 6.5, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(120,90,40,.4)'; g.lineWidth = .8; g.stroke();
  }
  function drawCan(g, x, y, tilt, sc = 1) {
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(sc, sc);
    // cano
    g.strokeStyle = '#6f7b84'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(8, 4); g.lineTo(26, -8); g.stroke();
    g.fillStyle = '#8f9ba4'; g.beginPath(); g.moveTo(24, -14); g.lineTo(32, -6); g.lineTo(26, -2); g.lineTo(20, -8); g.fill();
    // corpo
    const gr = g.createLinearGradient(-14, 0, 12, 0); gr.addColorStop(0, '#6fb0d0'); gr.addColorStop(1, '#2f7a9f');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-14, -10); g.lineTo(10, -10); g.lineTo(12, 12); g.lineTo(-14, 12); g.closePath(); g.fill();
    g.strokeStyle = '#1f566f'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-11, -8, 4, 18);
    g.strokeStyle = '#1f566f'; g.lineWidth = 3; g.beginPath(); g.arc(-14, 0, 8, Math.PI * .5, Math.PI * 1.5); g.stroke();
    g.beginPath(); g.arc(0, -10, 10, Math.PI, 0); g.stroke();
    g.restore();
  }

  /* ---------------- EMBAÚBA (árvore da mata) ----------------
     Cecropia pachystachya: tronco fino, reto e claro, marcado por ANÉIS (as cicatrizes das folhas); raízes escora (pernas) na base; poucos galhos que sobem em candelabro, cada um terminando num tufo
     de folhas GRANDES em forma de mão aberta (9 lobos), verdes por cima e prateadas por baixo (as que pendem mostram o lado branco); do galho pendem os "dedos" do fruto (amarelo-esverdeados).
     Duas variações (a 1 é mais baixa e inclinada). O tronco é o lugar das formigas Azteca: `embaubaTrunk(v, f)` dá o ponto do tronco (f: 0 = pé, 1 = copa) em coordenadas do sprite, relativas à base
     (o jogo desenha com a base da imagem no pé da árvore). */
  const EMB = [{ top: 116, lean: 5 }, { top: 138, lean: -7 }], EMB_W = 208, EMB_H = 270, EMB_CX = 104;
  function embaubaTrunk(v, f) {
    const e = EMB[v], base = EMB_H - 10, y = base - 26 - (base - 26 - (e.top + 22)) * f, k = (base - y) / (base - e.top), x = EMB_CX + e.lean * k;
    return { x: x - EMB_W / 2, y: y - EMB_H, w: 10 - 3 * f };
  }
  /* O ponto do tronco a `h` px ACIMA DO CHÃO (a preguiça sobe e pendura no galho), em coordenadas do sprite relativas à base (como `embaubaTrunk`): x acompanha a inclinação da árvore, y = -10 - h
     (o pé da árvore fica 10 px acima da borda de baixo da imagem). O galho da preguiça fica a SL.branchH (fauna.js) = 96 px (v 0) ou 74 px (v 1): o topo da copa (EMB.top) + 48. */
  function embaubaAt(v, h) {
    const e = EMB[v], base = EMB_H - 10, k = Math.max(0, h) / (base - e.top);
    return { x: EMB_CX + e.lean * k - EMB_W / 2, y: -10 - h };
  }
  function lobedLeaf(g, x, y, R, rot, squash, silver, r) {
    const N = 9; g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, squash);
    const pts = []; for (let i = 0; i < N * 2; i++) { const a = i * Math.PI / N, rr = i % 2 ? R * .6 : R * (.92 + r() * .12); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    g.beginPath(); for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p[0], p[1], mx, my); }
    g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); g.closePath();
    const gr = g.createRadialGradient(-R * .2, -R * .25, R * .1, 0, 0, R); if (silver) { gr.addColorStop(0, '#f1f6ee'); gr.addColorStop(1, '#aebfa8'); } else { gr.addColorStop(0, '#7ccf52'); gr.addColorStop(.6, '#3f9a3c'); gr.addColorStop(1, '#25682c'); }
    g.fillStyle = gr; g.fill(); g.strokeStyle = silver ? 'rgba(70,90,70,.55)' : 'rgba(18,60,20,.5)'; g.lineWidth = 1.1; g.stroke();
    g.strokeStyle = silver ? 'rgba(90,110,88,.6)' : 'rgba(200,245,150,.5)'; g.lineWidth = 1;
    for (let i = 0; i < N; i++) { const a = i * TAU / N; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R * .8, Math.sin(a) * R * .8); g.stroke(); }
    g.fillStyle = silver ? '#8a9c82' : '#2c6a26'; g.beginPath(); g.arc(0, 0, R * .09, 0, TAU); g.fill();
    g.restore();
  }
  function drawEmbauba(v) {
    return mk(EMB_W, EMB_H, (g, W, H) => {
      const r = mulberry32(1200 + v * 17), e = EMB[v], cx = EMB_CX, base = H - 10, top = e.top, crownX = cx + e.lean;
      shadow(g, cx, base, 34, 9, .3);
      // raízes escora: pernas finas que saem do tronco e abrem para o chão
      g.lineCap = 'round';
      for (const [dx, up] of [[-26, 34], [-13, 40], [14, 38], [27, 32]]) {
        g.strokeStyle = '#6f6048'; g.lineWidth = 4.2; g.beginPath(); g.moveTo(cx + Math.sign(dx) * 3, base - up); g.quadraticCurveTo(cx + dx * .5, base - up * .3, cx + dx, base + 1); g.stroke();
        g.strokeStyle = 'rgba(210,195,160,.45)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx + Math.sign(dx) * 2, base - up); g.quadraticCurveTo(cx + dx * .45, base - up * .3, cx + dx - Math.sign(dx), base - 1); g.stroke();
      }
      // tronco claro e liso, com anéis
      const tg = g.createLinearGradient(cx - 8, 0, cx + 8, 0); tg.addColorStop(0, '#d8cfb4'); tg.addColorStop(.5, '#b4a98c'); tg.addColorStop(1, '#7c7158');
      g.fillStyle = tg; g.beginPath(); g.moveTo(cx - 8, base - 6); g.quadraticCurveTo(cx - 6 + e.lean * .3, (base + top) / 2, crownX - 5, top + 18); g.lineTo(crownX + 5, top + 18); g.quadraticCurveTo(cx + 6 + e.lean * .3, (base + top) / 2, cx + 8, base - 6); g.closePath(); g.fill();
      for (let y = base - 26; y > top + 22; y -= 11 + r() * 3) { const k = (base - y) / (base - top), x = cx + e.lean * k, w = 8 - 3 * k; g.strokeStyle = 'rgba(70,58,38,.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + 2.6, x + w, y); g.stroke(); g.strokeStyle = 'rgba(255,250,230,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - w + 1, y - 2); g.quadraticCurveTo(x, y + .6, x + w - 1, y - 2); g.stroke(); }
      // galhos em candelabro e as folhas
      const tips = v === 0 ? [[-48, -12], [-24, -44], [4, -64], [32, -42], [50, -10]] : [[-44, -8], [-14, -40], [20, -50], [46, -16]];
      const sil = v === 0 ? [[-54, 28, -1.0], [52, 30, 1.0], [-26, 38, -.5]] : [[-50, 32, -.9], [48, 32, .9]];
      for (const [dx, dy, rot] of sil) lobedLeaf(g, crownX + dx, top + dy, 31, rot, .78, true, r);          // as de baixo pendem: aparece o lado prateado
      g.strokeStyle = '#7a6a50'; for (const [dx, dy] of tips) { g.lineWidth = 4.2; g.beginPath(); g.moveTo(crownX, top + 20); g.quadraticCurveTo(crownX + dx * .35, top + dy * .55 + 12, crownX + dx, top + dy); g.stroke(); }
      // os dedos do fruto (espigas pendentes), presos no galho da frente
      const fx = crownX + (v === 0 ? 12 : -10), fy = top + 22;
      g.strokeStyle = '#6a5a3c'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(fx, fy - 6); g.lineTo(fx, fy + 2); g.stroke();
      for (let i = 0; i < 5; i++) { const ox = (i - 2) * 4.6 + (r() - .5) * 2, len = 26 + r() * 10, fg = g.createLinearGradient(0, fy, 0, fy + len); fg.addColorStop(0, '#d2dc6c'); fg.addColorStop(1, '#8aa63a'); g.fillStyle = fg; g.beginPath(); g.moveTo(fx + ox - 2, fy + 2); g.lineTo(fx + ox - 1.7, fy + len); g.quadraticCurveTo(fx + ox, fy + len + 4, fx + ox + 1.7, fy + len); g.lineTo(fx + ox + 2, fy + 2); g.closePath(); g.fill(); g.strokeStyle = 'rgba(70,90,20,.45)'; g.lineWidth = .8; g.stroke(); }
      for (const [dx, dy] of tips) lobedLeaf(g, crownX + dx, top + dy, 36 + r() * 6, (r() - .5) * .5, .56 + r() * .08, false, r);        // as de cima, abertas para o céu
      lobedLeaf(g, crownX + 4, top - 18, 29, 0, .62, false, r);
    });
  }

  /* ---------------- PÁSSAROS ----------------
     Um desenhista só, comandado por uma "cara" de cada espécie (cores, bico, cauda, tamanho). Cada pássaro tem 5 quadros virados para a direita: EMPOLEIRADO (pés na origem) e VOANDO em 4 batidas de asa
     (centro na origem). O jogo espelha, inclina e dimensiona (sing/peck/preen) por cima. */
  const BIRD_LOOK = {
    tucano: { s: 1.1, back: '#1b181b', belly: '#1b181b', head: '#1b181b', throat: '#f6f1e2', rump: '#f2ecd8', wing: '#2a252a', bill: { c1: '#ffb02a', c2: '#e2561a', len: 24, h: 9.5, tip: '#1d1819', curve: .16 }, tail: { len: 15, w: 7.4, c: '#1b181b' }, ring: '#3aa0e2', leg: '#6a8aa6' },
    arara_azul: { s: 1.35, back: '#2c44b8', belly: '#3452cc', head: '#2c44b8', wing: '#1c2d98', bill: { c1: '#2a2a2e', c2: '#111', len: 10.5, h: 8.4, tip: '#111', hook: 1 }, tail: { len: 34, w: 6, c: '#1c2d98' }, face: '#f1c814', ring: '#f1c814', leg: '#4a4448' },
    arara_vermelha: { s: 1.3, back: '#d82a1c', belly: '#e03a22', head: '#d82a1c', wing: '#2b76d2', wing2: '#e9c01c', bill: { c1: '#f2e9d2', c2: '#d8caa6', len: 10, h: 8, tip: '#2a2428', hook: 1 }, tail: { len: 34, w: 6, c: '#d82a1c', end: '#2b76d2' }, face: '#f6f0e6', ring: '#e8e0d0', leg: '#6a5a58' },
    bem_te_vi: { s: .86, back: '#7b5a37', belly: '#f4d02c', head: '#171515', throat: '#fbfbf4', brow: '#ffffff', wing: '#5f4429', bill: { c1: '#2a2626', c2: '#171515', len: 8, h: 3.8, tip: '#171515' }, tail: { len: 14, w: 5.4, c: '#5f4429' }, leg: '#2a2626' },
    sabia: { s: .9, back: '#8a6a52', belly: '#dc7a2c', head: '#6e5240', throat: '#e7dccf', wing: '#715646', bill: { c1: '#eab42c', c2: '#d99a1a', len: 7, h: 3.4, tip: '#d99a1a' }, tail: { len: 14, w: 5.4, c: '#6e5240' }, ring: '#eab42c', leg: '#d99a1a' },
    sanhaco: { s: .8, back: '#8da7c6', belly: '#aebfd4', head: '#8da7c6', wing: '#5c80b4', bill: { c1: '#4a4e56', c2: '#33363c', len: 6.2, h: 3.6, tip: '#33363c' }, tail: { len: 13, w: 5, c: '#5c80b4' }, leg: '#33363c' },
    martim_pescador: { s: .86, back: '#44708c', belly: '#c9732e', head: '#44708c', throat: '#f6f3ea', wing: '#2f566e', bill: { c1: '#2a2a2e', c2: '#16161a', len: 15, h: 6.6, tip: '#16161a' }, tail: { len: 11, w: 5, c: '#2f566e' }, ring: '#f6f3ea', leg: '#3a3030' },
    tie: { s: .8, back: '#c4182a', belly: '#d4202e', head: '#c4182a', wing: '#2b0c12', bill: { c1: '#e2dfd2', c2: '#bdbbb0', len: 6.4, h: 3.6, tip: '#bdbbb0' }, tail: { len: 13, w: 5.4, c: '#2b0c12' }, leg: '#3a3030' },
  };
  const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = c => Math.round(clampN(c + (k < 0 ? c * k : (255 - c) * k), 0, 255)); return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; }
  function billPath(g, x, y, b) {
    const ph = b.h / 2, L = b.len;
    if (b.hook) { g.beginPath(); g.moveTo(x - 1, y - ph); g.quadraticCurveTo(x + L * .7, y - ph - 1, x + L, y + ph * .2); g.quadraticCurveTo(x + L - 1, y + ph * 1.6, x + L * .55, y + ph * 1.1); g.lineTo(x - 1, y + ph); g.closePath(); return; }
    g.beginPath(); g.moveTo(x - 1, y - ph); g.quadraticCurveTo(x + L * .6, y - ph - (b.curve || 0) * L * .35, x + L, y + (b.curve || 0) * L * .22); g.quadraticCurveTo(x + L * .6, y + ph * .9 + (b.curve || 0) * L * .12, x - 1, y + ph); g.closePath();
  }
  function drawBill(g, x, y, b) {
    billPath(g, x, y, b); const gr = g.createLinearGradient(x, y - b.h / 2, x, y + b.h / 2); gr.addColorStop(0, b.c1); gr.addColorStop(1, b.c2); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(30,20,10,.55)'; g.lineWidth = .9; g.stroke();
    if (b.tip && b.tip !== b.c2 && !b.hook) { g.save(); billPath(g, x, y, b); g.clip(); g.fillStyle = b.tip; g.fillRect(x + b.len * .82, y - b.h, b.len, b.h * 2); g.restore(); }
    if (b.hook) { g.save(); billPath(g, x, y, b); g.clip(); g.fillStyle = b.tip; g.fillRect(x, y + b.h * .1, b.len, b.h); g.restore(); }
  }
  function drawBirdPerched(g, L) {
    const t = L.tail; g.save(); g.scale(L.s, L.s);
    g.save(); g.translate(-6, -14); g.rotate(2.7); g.fillStyle = t.c; g.beginPath(); g.moveTo(0, -t.w / 2); g.lineTo(t.len, -t.w * .38); g.quadraticCurveTo(t.len + 2, 0, t.len, t.w * .38); g.lineTo(0, t.w / 2); g.closePath(); g.fill(); if (t.end) { g.fillStyle = t.end; g.fillRect(t.len * .78, -t.w * .42, t.len * .24, t.w * .84); } g.restore();
    g.strokeStyle = L.leg; g.lineWidth = 1.7; g.lineCap = 'round'; for (const dx of [-1.5, 2.5]) { g.beginPath(); g.moveTo(dx, -8); g.lineTo(dx, -.5); g.stroke(); g.beginPath(); g.moveTo(dx - 2, 0); g.lineTo(dx + 2.4, 0); g.stroke(); }
    g.save(); g.translate(0, -17); g.rotate(-.62);
    g.fillStyle = L.back; g.beginPath(); g.ellipse(0, 0, 11, 7.6, 0, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, 11, 7.6, 0, 0, TAU); g.clip(); g.fillStyle = L.belly; g.beginPath(); g.ellipse(3.2, 3.4, 10.5, 5.8, .1, 0, TAU); g.fill(); if (L.rump) { g.fillStyle = L.rump; g.fillRect(-12, -5, 4, 4); } g.restore();
    g.restore();
    g.fillStyle = L.wing; g.beginPath(); g.ellipse(-3.2, -17.5, 8.6, 4.2, -.66, 0, TAU); g.fill(); if (L.wing2) { g.fillStyle = L.wing2; g.beginPath(); g.ellipse(-.4, -19.2, 4.6, 1.8, -.66, 0, TAU); g.fill(); }
    g.fillStyle = L.head; g.beginPath(); g.arc(7.4, -28.6, 5.6, 0, TAU); g.fill();
    if (L.throat) { g.fillStyle = L.throat; g.beginPath(); g.ellipse(9.4, -24.2, 3.8, 3.2, .3, 0, TAU); g.fill(); }
    if (L.face) { g.fillStyle = L.face; g.beginPath(); g.ellipse(10.6, -27, 3.2, 2.6, 0, 0, TAU); g.fill(); }
    if (L.brow) { g.strokeStyle = L.brow; g.lineWidth = 1.5; g.beginPath(); g.moveTo(4.8, -31.4); g.lineTo(11.2, -30); g.stroke(); }
    drawBill(g, 11.6, -28.4, L.bill);
    if (L.ring) { g.strokeStyle = L.ring; g.lineWidth = 1.5; g.beginPath(); g.arc(8.4, -29.6, 2.5, 0, TAU); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(8.4, -29.6, 1.7, 0, TAU); g.fill(); g.fillStyle = '#100c0a'; g.beginPath(); g.arc(8.8, -29.6, 1.1, 0, TAU); g.fill();
    g.restore();
  }
  function drawBirdFlying(g, L, el) {          // el: elevação da asa (1 = para cima, 0 = aberta, -1 = para baixo)
    const t = L.tail; g.save(); g.scale(L.s, L.s); g.rotate(-.1);
    g.fillStyle = t.c; g.beginPath(); g.moveTo(-7, -2.6); g.lineTo(-7 - t.len * 1.05, -1.4); g.quadraticCurveTo(-9 - t.len * 1.05, 0, -7 - t.len * 1.05, 1.6); g.lineTo(-7, 2.6); g.closePath(); g.fill(); if (t.end) { g.fillStyle = t.end; g.fillRect(-7 - t.len * 1.05, -2, t.len * .24, 3.6); }
    const wing = (far) => {
      const sx = 1, sy = -2.2, Lw = (far ? 15 : 19) + (L.s > 1.2 ? 4 : 0), tipx = sx - 4 - Lw * .28 * (1 - Math.abs(el) * .3), tipy = sy - Lw * .92 * el + (el < 0 ? 2 : 0);
      g.fillStyle = far ? shade(L.wing, -.18) : L.wing; g.beginPath(); g.moveTo(sx + 5, sy); g.quadraticCurveTo(tipx + 9, tipy + (el > 0 ? 5 : -5), tipx, tipy); g.quadraticCurveTo(tipx - 3, tipy + (el > 0 ? 7 : -7), sx - 10, sy + 1); g.closePath(); g.fill();
      if (!far && L.wing2) { g.fillStyle = L.wing2; g.beginPath(); g.moveTo(sx + 2, sy); g.quadraticCurveTo(tipx + 9, tipy * .7, tipx + 3, tipy * .65); g.lineTo(sx - 5, sy + .5); g.closePath(); g.fill(); }
    };
    wing(true);
    g.fillStyle = L.back; g.beginPath(); g.ellipse(0, 0, 11.5, 5.2, 0, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, 11.5, 5.2, 0, 0, TAU); g.clip(); g.fillStyle = L.belly; g.beginPath(); g.ellipse(1, 3.2, 11, 3.6, 0, 0, TAU); g.fill(); g.restore();
    g.fillStyle = L.head; g.beginPath(); g.arc(11.4, -1.4, 4.7, 0, TAU); g.fill();
    if (L.throat) { g.fillStyle = L.throat; g.beginPath(); g.ellipse(12.2, 1.2, 3, 2.2, .2, 0, TAU); g.fill(); }
    if (L.face) { g.fillStyle = L.face; g.beginPath(); g.ellipse(13.6, -.6, 2.6, 2.2, 0, 0, TAU); g.fill(); }
    drawBill(g, 14.8, -1.2, L.bill);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(12.6, -2.4, 1.5, 0, TAU); g.fill(); g.fillStyle = '#100c0a'; g.beginPath(); g.arc(12.9, -2.4, .95, 0, TAU); g.fill();
    wing(false);
    g.restore();
  }
  function drawBirds() {
    const out = {};
    for (const id in BIRD_LOOK) {
      const L = Object.assign({}, BIRD_LOOK[id]); L.s *= 1.15; const big = L.s * 70 + 30 | 0, W = Math.round(big * 1.7), H = Math.round(big * 1.35);
      out[id] = {
        w: W, h: H, perch: mk(W, H, g => { g.translate(W * .46, H - 6); drawBirdPerched(g, L); }),
        fly: [1, 0, -1, 0].map(el => mk(W, H, g => { g.translate(W * .52, H * .55); drawBirdFlying(g, L, el); })),
      };
    }
    return out;
  }
  /* Desenha um pássaro (estado do fauna.js): sombra no chão e o sprite (empoleirado com seus gestos, ou voando com as batidas de asa) no ar. `al` = transparência (aparece/some). */
  function drawBird(g, sprites, b, time) {
    const sp = sprites[b.sp]; if (!sp || b.al <= 0) return;
    const flying = b.state === 'fly', h = b.h;
    g.save(); g.globalAlpha = b.al * clampN(.34 - h / 520, .12, .34); g.fillStyle = '#000'; g.beginPath(); g.ellipse(b.x, b.y, 9 * (1 - Math.min(.4, h / 400)), 3.2, 0, 0, TAU); g.fill(); g.restore();
    g.save(); g.globalAlpha = b.al;
    if (flying) {
      const im = sp.fly[Math.floor((time * 11 + b.phase * 3) % 4)], desc = b.to && b.from && b.to.h < b.from.h;
      g.translate(b.x, b.y - h - 4); g.scale(b.dir, 1); g.rotate(desc ? .14 : -.1); g.drawImage(im, -sp.w * .52, -sp.h * .55);
    } else {
      const a = b.at, bob = Math.sin(time * 2 + b.phase) * .35;
      g.translate(b.x, b.y - h); g.scale(b.dir, 1);
      if (b.anim === 'peck') { const k = Math.max(0, Math.sin(a * 9)); g.rotate(k * .42); g.translate(0, k * 1.5); }
      else if (b.anim === 'preen') g.rotate(Math.sin(a * 7) * .07 - .06);
      else if (b.anim === 'sing') { g.rotate(-.12); g.scale(1 + Math.sin(a * 22) * .025, 1 - Math.sin(a * 22) * .03); }
      else g.translate(0, bob);
      g.drawImage(sp.perch, -sp.w * .46, -sp.h + 6);
    }
    g.restore();
  }

  /* ---------------- BESOUROS (vistos de cima, andando) e FORMIGAS ---------------- */
  function drawBeetle(g, kind, x, y, ang, leg, moving, al) {
    g.save(); g.globalAlpha = al; g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 2.2, kind === 'rinoceronte' ? 9.5 : 6.6, 3.6, 0, 0, TAU); g.fill();
    g.rotate(kind === 'rola_bosta' ? ang + Math.PI : ang);
    const big = kind === 'rinoceronte' ? 1.55 : kind === 'joaninha' ? .78 : kind === 'esmeralda' ? 1.02 : .95;
    g.scale(big * 1.3, big * 1.3);
    if (kind === 'rola_bosta') { g.save(); g.rotate(Math.PI); ball(g, 11.5, 0, 5.2, '#8a5a30', '#3c2410'); g.strokeStyle = 'rgba(30,16,6,.45)'; g.lineWidth = .8; g.beginPath(); g.arc(11.5, 0, 3.1, leg * .9, leg * .9 + 2.2); g.stroke(); g.restore(); }
    g.strokeStyle = '#1b1410'; g.lineWidth = .9; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { const ph = moving ? Math.sin(leg * 1.6 + i * 2.1 + (sd > 0 ? Math.PI : 0)) : 0, bx = 2.8 - i * 3.2; g.beginPath(); g.moveTo(bx, sd * 2.2); g.lineTo(bx + ph * 1.6 + (i - 1) * .9, sd * 6.4); g.stroke(); }
    if (kind === 'joaninha') {
      g.fillStyle = '#16100e'; g.beginPath(); g.arc(4.8, 0, 2, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(5.6, -1.7, .9, .9); g.fillRect(5.6, .8, .9, .9);
      ball(g, -.6, 0, 5.3, '#ef3a2c', '#aa1810'); g.fillStyle = '#16100e'; for (const [dx, dy] of [[-2, -2.4], [-2, 2.4], [1, -1.4], [1, 1.4], [-4, 0]]) { g.beginPath(); g.arc(dx, dy, .95, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(20,10,8,.6)'; g.lineWidth = .6; g.beginPath(); g.moveTo(3.8, 0); g.lineTo(-5.6, 0); g.stroke();
    } else {
      const pal = kind === 'esmeralda' ? ['#58f09a', '#0d7a50'] : kind === 'rinoceronte' ? ['#7a4126', '#3a1c0e'] : ['#3a3a44', '#0e0e12'];
      if (kind === 'rinoceronte') { g.strokeStyle = '#2a140a'; g.lineWidth = 2; g.beginPath(); g.moveTo(8.6, 0); g.quadraticCurveTo(12.8, -.4, 13.6, -3.6); g.stroke(); g.lineWidth = 1.3; g.beginPath(); g.moveTo(6, 0); g.lineTo(8.4, 0); g.stroke(); }
      g.fillStyle = kind === 'esmeralda' ? '#0d6a44' : '#16100e'; g.beginPath(); g.ellipse(7.9, 0, 2.2, 2.4, 0, 0, TAU); g.fill();
      ball(g, -1.6, 0, 6.2, pal[0], pal[1], .76);
      g.fillStyle = kind === 'esmeralda' ? '#14a874' : kind === 'rinoceronte' ? '#5a2e18' : '#2a2a32'; g.beginPath(); g.ellipse(4.2, 0, 2.7, 3.3, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = .7; g.beginPath(); g.moveTo(2.2, 0); g.lineTo(-7.4, 0); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-2.6, -2, 2.2, .9, -.2, 0, TAU); g.fill();
      g.strokeStyle = '#1b1410'; g.lineWidth = .6; g.beginPath(); g.moveTo(9, -.8); g.lineTo(11, -2); g.moveTo(9, .8); g.lineTo(11, 2); g.stroke();
    }
    g.restore();
  }
  /* uma formiga de lado a lado (de cima): `col` = cor do corpo; `carry` = cor do pedaço de folha que ela leva (ou null); `big` = escala */
  function drawAnt(g, x, y, ang, t, col, carry, big) {
    g.save(); g.translate(x, y); g.rotate(ang); const s = big || 1; g.scale(s, s);
    g.strokeStyle = col; g.lineWidth = .7; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { const ph = Math.sin(t * 16 + i * 2.1 + (sd > 0 ? Math.PI : 0)) * 1.1; g.beginPath(); g.moveTo(-.4 + (i - 1) * 1.1, 0); g.lineTo(-.4 + (i - 1) * 1.1 + ph, sd * 3); g.stroke(); }
    g.fillStyle = col; g.beginPath(); g.ellipse(-3.2, 0, 2.5, 1.9, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-.3, 0, 1.5, 1.2, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(2.2, 0, 1.45, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(3.2, -.6); g.lineTo(4.6, -1.8); g.moveTo(3.2, .6); g.lineTo(4.6, 1.8); g.stroke();
    g.restore();
    if (carry) { g.save(); g.translate(x + Math.cos(ang) * 1.4, y - 4.2 * s); g.rotate(Math.sin(t * 5 + x) * .08 + .35); g.fillStyle = carry; g.beginPath(); g.ellipse(0, 0, 3.8 * s, 2.5 * s, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(20,70,20,.55)'; g.lineWidth = .5; g.beginPath(); g.moveTo(-3.4 * s, 0); g.lineTo(3.4 * s, 0); g.stroke(); g.restore(); }
  }
  function drawNest(v) {          // formigueiro de saúva: monte de terra solta com a boca de entrada
    return mk(76, 42, (g, W, H) => {
      const r = mulberry32(2300 + v), c1 = v ? '#a8683a' : '#9a7448', c2 = v ? '#6a3a1e' : '#5e4528';
      shadow(g, 38, 31, 31, 7, .3);
      const gr = g.createRadialGradient(32, 14, 3, 38, 26, 36); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.moveTo(5, 32); g.quadraticCurveTo(10, 14, 38, 10); g.quadraticCurveTo(66, 14, 71, 32); g.quadraticCurveTo(38, 38, 5, 32); g.fill();
      for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 30, x = 38 + Math.cos(a) * d, y = 28 + Math.sin(a) * d * .42 - 4; g.fillStyle = `rgba(${r() < .5 ? '60,34,16' : '190,140,90'},${.35 + r() * .35})`; g.beginPath(); g.ellipse(x, y, 1.4 + r() * 2, 1 + r() * 1.2, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#1a0e06'; g.beginPath(); g.ellipse(36, 22, 6.5, 3, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(36, 23.4, 5, 2, 0, 0, TAU); g.fill();
      g.fillStyle = '#6a8a3a'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(18 + r() * 40, 30 + r() * 4, 2.4, 1.3, r(), 0, TAU); g.fill(); }      // pedacinhos de folha na boca do ninho
    });
  }

  /* ---------------- ícones de HUD (dataURL) ---------------- */
  function icon(canvas, size = 48) {
    const c = mk(size, size, g => {
      const sc = Math.min(size / canvas.width, size / canvas.height);
      const w = canvas.width * sc, h = canvas.height * sc;
      g.drawImage(canvas, (size - w) / 2, (size - h) / 2, w, h);
    });
    return c.toDataURL();
  }

  const out = {
    TAU, novo, aoPerder: null, mk, ball, leaf, shadow, mulberry32, crops, drawCan, drawChicken, drawEgg, icon, drawBird, drawBeetle, drawAnt, embaubaTrunk, embaubaAt, BIRD_LOOK,
    CW, CH, FRUIT_SP,
    stall: null, sign: null, bin: null, well: null, coop: null, trees: [], rocks: [], stump: null, bushes: [], acuri: [], embauba: [], jeriva: [], inga: [], birds: null, nests: [],
    init() {
      fazCrops();
      this.stall = drawStall(); this.sign = drawSign(); this.bin = drawBin(); this.well = drawWell(); this.coop = drawCoop();
      this.trees = [0, 1, 2].map(drawTree); this.acuri = [0, 1].map(drawAcuri); this.embauba = [0, 1].map(drawEmbauba); this.jeriva = [0, 1].map(v => [drawJeriva(v, false), drawJeriva(v, true)]); this.inga = [0, 1].map(v => [drawInga(v, false), drawInga(v, true)]); this.birds = drawBirds(); this.nests = [0, 1].map(drawNest); this.rocks = [0, 1].map(drawRock); this.stump = drawStump();
      this.bushes = [0, 1, 2].map(drawBush);
      // ícone do regador
      this.canIcon = mk(48, 48, g => drawCan(g, 22, 28, -.15, 1.05));
      this.fruitTrees = {}; this.fruitIcons = {}; this.saplingIcons = {};
      for (const sp of FRUIT_SP) {
        this.fruitTrees[sp] = [drawFruitTree(sp, 0, false), drawFruitTree(sp, 1, false), drawFruitTree(sp, 2, false), drawFruitTree(sp, 2, true)];
        this.fruitIcons[sp] = fruitIcon(sp); this.saplingIcons[sp] = saplingIcon(sp);
      }
      this.axe = drawAxeSprite();
    }
  };
  return out;
})();
