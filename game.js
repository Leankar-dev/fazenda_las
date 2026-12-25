'use strict';
/* ============================================================
   FAZENDA LAS  -  HTML5 Canvas + JavaScript puro
   Assets: recortados das folhas "Game Asset Sheet" de Elias, Karen e Leandro
   (assets/fazendeiro, assets/fazendeira, assets/leandro, assets/tile_*.png)
   + arte procedural em art.js
   ============================================================ */
(() => {
  const TS = 64;
  /* MAPA. Dobrado em ÁREA na Fase 3 do plano das ovelhas (docs/melhorias/ovelhas_coelhos): 46 x 34 -> 64 x 49 tiles, crescendo para LESTE e SUL (a origem não mexe: posições em px, plantas,
     árvores cortadas e o jogador continuam valendo). Só o vetor `S.soil` é indexado por `y*MW+x`: o save.js (migração 2→3) o remonta; tests/build.test.js confere que as constantes batem. */
  const LEGACY_MW = 46, LEGACY_MH = 34, MW = 64, MH = 49;
  /* AS MATAS (floresta.js): a fazenda (y 0..48) ganhou uma mata ACIMA da casa (y -14..-1) e outra ABAIXO do fundo (y 49..62). Os tiles da mata têm y NEGATIVO (norte) ou >= MH (sul): a origem não mexe.
     `idx` põe a mata norte DEPOIS das linhas da fazenda e do sul (os índices y*MW+x de 0 a MH*MW-1 continuam os de sempre, e o `S.soil` do save não muda: a mata é selvagem, não se ara). */
  const NORTH = Floresta.NORTH, SOUTH = Floresta.SOUTH, MHS = MH + SOUTH, MHT = NORTH + MHS, MINY = -NORTH;
  const DAY_START = 6 * 60, DAY_END = 24 * 60;
  const MIN_PER_SEC = 4;                    // 1 dia = 270 s
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // sorteios dos EFEITOS (poeira, faíscas, "z" de sono): alguns só acontecem com o bicho à vista, e a vista do 2D não é a do 3D. Num gerador à parte, eles não mexem nos sorteios do jogo: a mesma semente dá o mesmo jogo nos dois
  let semFx = 1 + Date.now() % 2147483645; const acasoFx = () => (semFx = semFx * 48271 % 2147483647) / 2147483647, rndFx = (a, b) => a + acasoFx() * (b - a);
  const DX = [0, 0, -1, 1], DY = [1, 0 - 1, 0, 0];   // 0 baixo, 1 cima, 2 esq, 3 dir
  const idx = (x, y) => y >= 0 ? y * MW + x : (MHS + NORTH + y) * MW + x;
  const inb = (x, y) => x >= 0 && x < MW && y >= MINY && y < MHS;

  /* ---------------- personagens ---------------- */
  const CHARACTERS = {
    fazendeiro: { id: 'fazendeiro', name: 'Elias', role: 'O Fazendeiro', desc: 'Colete de couro, camisa xadrez azul e muita vontade de plantar.', folder: 'assets/fazendeiro', front: 'front.png' },
    fazendeira: { id: 'fazendeira', name: 'Karen', role: 'A Fazendeira', desc: 'Camisa xadrez vermelha, cinto de ferramentas e mão boa para a terra.', folder: 'assets/fazendeira', front: 'front.png' },
    leandro: { id: 'leandro', name: 'Leandro', role: 'O Fazendeiro da Cidade', desc: 'Óculos, jaqueta cinza e jeans: veio da cidade com ideias novas e muita vontade de plantar.', folder: 'assets/leandro', front: 'front.png' },
  };
  const CHAR_IDS = Object.keys(CHARACTERS);
  for (const id of CHAR_IDS) CHARACTERS[id].defName = CHARACTERS[id].name;     // nome padrão (o jogador pode trocar)
  const NAME_MAX = 16;
  // limpa o nome digitado: sem < > & " (vai parar em innerHTML), espaços normalizados, até 16 letras; vazio = nome padrão
  const cleanName = (v, def) => (String(v == null ? '' : v).replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim()) || def;
  function applyNames(names) { for (const id of CHAR_IDS) CHARACTERS[id].name = cleanName(names && names[id], CHARACTERS[id].defName); }
  let CHAR = CHARACTERS.fazendeiro;
  const charSrc = n => CHAR.folder + '/' + n + '.png';
  /* Sprites do personagem. FERRAMENTAS e cesto: arquivos soltos (TOOL_SPRITES), iguais para todos (cada pasta tem a sua cópia). CORPO: cada personagem tem uma SPRITE SHEET de caminhada
     (assets/<pasta>/walk_sheet.png, gerada por tools/make-walker-sprites.py: 4 direções x 5 quadros) + `front.png`, o retrato (título, escolha, HUD).
     Constantes de WALKERS = walk_sheet.json de cada um (tests/build.test.js confere). Os quadros são fatiados em canvas uma vez ao carregar. */
  const TOOL_SPRITES = ['basket', 'glove1', 'glove2', 'pickaxe', 'pitchfork', 'seedbag_empty'];
  const SPRITE_KEYS = [...TOOL_SPRITES, 'front_walk', 'back', 'left_stand', 'walk'];      // o que fica em IMGS para o personagem ativo (o resto é undefined: nada do anterior sobra)
  const WALKERS = {
    fazendeiro: {
      cell: [112, 172], cols: 5, ref: 162,                                     // ref = altura do personagem (chapéu aos pés) em px da sheet: na tela vira 104
      rows: { right: 0, left: 1, down: 2, up: 3 },
      loop: { right: [0, 1, 2, 3], left: [0, 1, 2, 3], down: [0, 1, 2, 3], up: [0, 1, 2, 4] },   // quadros do ciclo (o 5º repete o 1º; costas sem o 4º: sem chapéu na fonte)
      idle: { right: 1, left: 3, down: 0, up: 0 },                             // quadro de repouso (pernas mais juntas)
      justo: { right: [19, 7, 73, 163], up: [23, 9, 68, 161] },                // caixa [x, y, l, a] do desenho no repouso: só para quando o navegador não deixa ler os pixels (file://)
    },
    fazendeira: {
      cell: [112, 172], cols: 5, ref: 162,
      rows: { right: 0, left: 1, down: 2, up: 3 },
      loop: { right: [0, 1, 2, 3, 4], left: [0, 1, 2, 3, 4], down: [0, 1, 2, 3, 4], up: [0, 1, 2, 3, 4] },   // ciclo real de 5 quadros (nenhum repete o 1º); de costas o chapéu foi composto (a fonte não o tinha)
      idle: { right: 4, left: 4, down: 4, up: 1 },
      justo: { right: [20, 9, 76, 161], up: [25, 9, 63, 161] },
    },
    leandro: {                                                                  // sem chapéu: óculos, cabelo grisalho, jaqueta cinza e jeans
      cell: [112, 172], cols: 5, ref: 162,
      rows: { right: 0, left: 1, down: 2, up: 3 },
      loop: { right: [0, 1, 2, 3, 4], left: [0, 1, 2, 3, 4], down: [0, 1, 2, 3, 4], up: [0, 1, 2, 3, 4] },   // ciclo real de 5 quadros (nenhum repete o 1º)
      idle: { right: 2, left: 3, down: 0, up: 0 },
      justo: { right: [12, 8, 81, 162], up: [21, 8, 72, 162] },
    },
  };
  const DIR_NAMES = ['down', 'up', 'left', 'right'];                           // P.dir: 0 baixo · 1 cima · 2 esquerda · 3 direita
  const TILE_LIST = ['casa', 'tile_bare', 'tile_muddy', 'tile_loose', 'tile_grassA', 'tile_grassB', 'tile_grassC', 'tile_grassD', 'tile_wood'];
  const CHAR_IMGS = {};
  const CAPIMGS = {}, JACIMGS = {}, BRIMGS = {};      // poses estáticas (1 coluna, 1 pose por linha): capivara, jacaré e os adereços do brejo; X.frames[linha] = canvas
  const PAIMGS = {};                      // sprite sheet das panteras (assets/animais/pantera/sheet.png): PAIMGS.frames[linha][quadro] e PAIMGS.eyes[linha][quadro] (onde estão os olhos amarelos, para brilhar à noite)
  const QIMGS = {};                       // sprite sheet dos queixadas (assets/animais/queixada/sheet.png) recortado em QIMGS.frames[linha][quadro]
  const SLIMGS = {};                      // sprite sheet das preguiças (assets/animais/preguica/sheet.png) recortado em SLIMGS.frames[linha][quadro] (cada linha tem os seus quadros: Fauna.PREGUICA.frames)
  const ESIMGS = {}, MAIMGS = {};         // sprite sheets do esquilo e do macaco-prego (assets/animais/esquilo|macaco/sheet.png), recortados em .frames[linha][quadro]
  const HAIMGS = {};                      // sprite sheet das harpias (assets/animais/harpia/sheet.png) recortado em HAIMGS.frames[linha][quadro]
  const PIMGS = {};                       // sprites de pesca (assets/pesca/*.png): peixes, equipamentos, boia, doca, estaca, margem
  // recorta a sheet dos queixadas em canvas (quadros), uma vez: linha = '<ação>_<direção>' (fauna.js: QUEIXADA). Sheet que não carregou = quadros vazios (nunca lança).
  function sliceQueixada() {
    const Z = Fauna.QUEIXADA, sh = QIMGS.sheet, [cw, ch] = Z.cell, rows = Z.actions.flatMap(a => Z.dirs.map(d => a + '_' + d));
    const ok = !!sh && sh.width >= cw * Z.cols && sh.height >= ch * rows.length; QIMGS.frames = {};
    rows.forEach((n, r) => {
      QIMGS.frames[n] = [];
      for (let f = 0; f < Z.cols; f++) { const c = Art.novo(cw, ch); if (ok) c.getContext('2d').drawImage(sh, f * cw, r * ch, cw, ch, 0, 0, cw, ch); QIMGS.frames[n].push(c); }
    });
  }
  // recorta a sheet das harpias em canvas (quadros), uma vez: linha = '<ação>_<direção>' (fauna.js: HARPIA), só os quadros que a linha tem. Sheet que não carregou = quadros vazios (nunca lança).
  function sliceHarpy() {
    const Z = Fauna.HARPIA, sh = HAIMGS.sheet, [cw, ch] = Z.cell, ok = !!sh && sh.width >= cw * Z.cols && sh.height >= ch * Z.rows.length; HAIMGS.frames = {};
    Z.rows.forEach((n, r) => {
      HAIMGS.frames[n] = [];
      for (let f = 0; f < Z.frames[n]; f++) { const c = Art.novo(cw, ch); if (ok) c.getContext('2d').drawImage(sh, f * cw, r * ch, cw, ch, 0, 0, cw, ch); HAIMGS.frames[n].push(c); }
    });
  }
  // recorta a sheet das preguiças em canvas (quadros), uma vez: linha = '<ação>_<direção>' (fauna.js: PREGUICA), só os quadros que a linha tem. Sheet que não carregou = quadros vazios (nunca lança).
  function sliceSloth() {
    const Z = Fauna.PREGUICA, sh = SLIMGS.sheet, [cw, ch] = Z.cell, ok = !!sh && sh.width >= cw * Z.cols && sh.height >= ch * Z.rows.length; SLIMGS.frames = {};
    Z.rows.forEach((n, r) => {
      SLIMGS.frames[n] = [];
      for (let f = 0; f < Z.frames[n]; f++) { const c = Art.novo(cw, ch); if (ok) c.getContext('2d').drawImage(sh, f * cw, r * ch, cw, ch, 0, 0, cw, ch); SLIMGS.frames[n].push(c); }
    });
  }
  function sliceArboreo(store, Z) {
    const sh = store.sheet, [cw, ch] = Z.cell, ok = !!sh && sh.width >= cw * Z.cols && sh.height >= ch * Z.rows.length; store.frames = {};
    Z.rows.forEach((n, r) => { store.frames[n] = Array.from({ length: Z.frames[n] }, (_, f) => { const c = Art.novo(cw, ch); if (ok) c.getContext('2d').drawImage(sh, f * cw, r * ch, cw, ch, 0, 0, cw, ch); return c; }); });
  }
  // recorta uma folha de POSES (1 coluna, 1 pose por linha: capivara, jacaré, adereços do brejo) em canvas; folha que não carregou = quadros vazios (nunca lança)
  function slicePoses(store, Z) {
    const sh = store.sheet, [cw, ch] = Z.cell, ok = !!sh && sh.width >= cw && sh.height >= ch * Z.rows.length; store.frames = {};
    Z.rows.forEach((n, r) => { const c = Art.novo(cw, ch); if (ok) c.getContext('2d').drawImage(sh, 0, r * ch, cw, ch, 0, 0, cw, ch); store.frames[n] = c; });
  }
  // recorta a sheet das panteras (fauna.js: PANTERA): linha = '<ação>_<direção>', só os quadros que existem (idle e attack têm 1). Acha os OLHOS (amarelos) de cada quadro: o brilho noturno sai deles.
  function slicePantera() {
    const Z = Fauna.PANTERA, sh = PAIMGS.sheet, [cw, ch] = Z.cell, rows = Z.actions.flatMap(a => Z.dirs.map(d => a + '_' + d));
    const ok = !!sh && sh.width >= cw * Z.cols && sh.height >= ch * rows.length; PAIMGS.frames = {}; PAIMGS.eyes = {};
    rows.forEach((n, r) => {
      PAIMGS.frames[n] = []; PAIMGS.eyes[n] = [];
      for (let f = 0; f < Z.cols; f++) {
        const c = Art.novo(cw, ch); const eyes = [];
        if (ok && f < Z.frames[n.split('_')[0]]) {
          const cg = c.getContext('2d'); cg.drawImage(sh, f * cw, r * ch, cw, ch, 0, 0, cw, ch);
          try {
            const d = cg.getImageData(0, 0, cw, ch).data, pts = []; let mx = 0;
            for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = (y * ch * 0 + y * cw + x) * 4; if (d[i + 3] > 200 && d[i] > 190 && d[i + 1] > 130 && d[i + 2] < 90) { pts.push([x, y]); mx += x; } }
            if (pts.length >= 3) { mx /= pts.length; const L = pts.filter(p => p[0] < mx), R = pts.filter(p => p[0] >= mx), mean = a => a.reduce((s, p) => [s[0] + p[0] / a.length, s[1] + p[1] / a.length], [0, 0]); const spread = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])); if (spread > 14 && L.length >= 2 && R.length >= 2) eyes.push(mean(L), mean(R)); else eyes.push(mean(pts)); }
          } catch (e) { /* sem leitura de pixels: sem brilho */ }
        }
        PAIMGS.frames[n].push(c); PAIMGS.eyes[n].push(eyes);
      }
    });
  }
  // recorta a sheet de UM personagem em canvas (quadros) e deriva as imagens que o cavaleiro usa (`back`, `left_stand` = recortes justos do repouso; `left_stand` olha para a DIREITA, como no sprite antigo). Sheet que não carregou = quadros vazios.
  function sliceWalker(ci, W) {
    const sh = ci.sheet, [cw, ch] = W.cell, ok = !!sh && sh.width >= cw * W.cols && sh.height >= ch * DIR_NAMES.length, walk = {};
    for (const d of DIR_NAMES) {
      walk[d] = [];
      for (let f = 0; f < W.cols; f++) {
        const c = Art.novo(cw, ch);
        if (ok) c.getContext('2d').drawImage(sh, f * cw, W.rows[d] * ch, cw, ch, 0, 0, cw, ch);
        walk[d].push(c);
      }
    }
    const corta = (c, [x, y, w, h]) => { const o = Art.novo(w, h); o.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h); return o; };
    const tight = dir => {      // recorte justo do conteúdo (o desenho do cavaleiro escala pela altura do sprite)
      const c = walk[dir][W.idle[dir]]; let d;
      try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (e) { return corta(c, W.justo[dir]); }      // aberto por file://: o navegador desenha a imagem, mas proíbe ler os pixels
      let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) if (d[(y * c.width + xx) * 4 + 3] > 20) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return c;
      return corta(c, [x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
    };
    ci.walk = walk; ci.back = tight('up'); ci.left_stand = tight('right');
  }

  /* ---------------- dados ---------------- */
  const CROPS = {
    cenoura: { name: 'Cenoura', seed: 10, sell: 32, days: 2 },
    tomate:  { name: 'Tomate',  seed: 24, sell: 70, days: 3 },
    milho:   { name: 'Milho',   seed: 40, sell: 118, days: 4 },
    abobora: { name: 'Abóbora', seed: 70, sell: 215, days: 5 },
  };
  const CROP_KEYS = Object.keys(CROPS);
  // árvores frutíferas: a mesma chave guarda a muda (S.seeds) e a fruta colhida (S.harvest)
  const TREE_SP = {
    maca:    { name: 'Macieira',    fruit: 'Maçã',    cost: 120, sell: 30 },
    laranja: { name: 'Laranjeira',  fruit: 'Laranja', cost: 150, sell: 36 },
    pessego: { name: 'Pessegueiro', fruit: 'Pêssego', cost: 180, sell: 44 },
    limao:   { name: 'Limoeiro',    fruit: 'Limão',   cost: 140, sell: 28 },
  };
  const TREE_KEYS = Object.keys(TREE_SP);
  const PROD_KEYS = CROP_KEYS.concat(TREE_KEYS);        // tudo que vira semente/muda e colheita
  const TREE_ADULT = 4, TREE_REGROW = 3;                // dias até dar frutas / entre colheitas
  const FRUIT_COLORS = { maca: ['#ff7a6a', '#c4201a'], laranja: ['#ffc04a', '#e8730a'], pessego: ['#ffc7a6', '#ee7d55'], limao: ['#fff27a', '#dcb400'] };
  const prodName = k => CROPS[k] ? CROPS[k].name : TREE_SP[k].fruit;
  const prodSell = k => CROPS[k] ? CROPS[k].sell : TREE_SP[k].sell;
  const seedName = k => CROPS[k] ? 'sementes de ' + CROPS[k].name.toLowerCase() : 'muda de ' + TREE_SP[k].name.toLowerCase();
  const isTreeKey = k => !!TREE_SP[k];
  const treeStage = o => o.age < 2 ? 0 : o.age < TREE_ADULT ? 1 : 2;
  const TOOLS = [
    { id: 'forcado',  name: 'Forcado — arar a terra e arrancar mato',      img: 'pitchfork' },
    { id: 'regador',  name: 'Regador — regar e encher no poço/lagoa',      img: null },
    { id: 'sementes', name: 'Sementes — plantar (Q troca a semente)',      img: 'seedbag_empty' },
    { id: 'luvas',    name: 'Luvas — colher plantas e frutas, ordenhar vacas',           img: 'glove2' },
    { id: 'picareta', name: 'Picareta — quebrar pedras e tocos',           img: 'pickaxe' },
    { id: 'machado',  name: 'Machado — cortar árvores (rende madeira)',    img: null },
    { id: 'vara',     name: 'Vara de pesca — de frente para o lago, ESPAÇO lança; aperte de novo quando a boia afundar', img: null },
  ];
  const BASKET_CAP = [20, 40, 80], BASKET_COST = [0, 150, 400];
  const CAN_CAP = [15, 30, 50], CAN_COST = [0, 120, 350];
  const BOOTS = [1, 1.18, 1.36], BOOTS_COST = [0, 220, 520];
  const EGG_PRICE = 28, STONE_PRICE = 9, WOOD_PRICE = 10, MILK_PRICE = 42, TRUFFLE_PRICE = 80, MEAT_PRICE = 30;
  const SLEEP_FROM = 18 * 60;                           // só dá para dormir a partir das 18:00
  const MAX_BUSH = 140;                                 // limite de mato no mapa (nasce mato novo toda noite)
  const N_CHICKENS = 6;                                  // galinhas no galinheiro (botam ovos 2× por dia)
  const ANIMAL_SHOP = Animals.shopCatalog();            // preço, limite, ícone e texto de cada bicho à venda moram em animais.js (KINDS[k].shop)
  const GOALS = [
    { at: 400,   reward: { seeds: { tomate: 6 } },  text: 'Sementes de tomate liberadas! (+6)' },
    { at: 1500,  reward: { seeds: { milho: 6 } },   text: 'Sementes de milho liberadas! (+6)' },
    { at: 4000,  reward: { seeds: { abobora: 6 } }, text: 'Sementes de abóbora liberadas! (+6)' },
    { at: 10000, reward: { gold: 500 },             text: 'Fazenda dos Sonhos! +500 ◎' },
  ];

  /* ---------------- layout do mapa ---------------- */
  const HOUSE = { x: 5,  y: 0, w: 7, h: 5 };       // a casa principal (bloco sólido de 7x5 tiles; a porta é a linha de baixo, colunas 7-9)
  /* arte da casa (assets/casa.png, gerada por tools/make-house-sprite.py; tests/build.test.js confere estas constantes com assets/casa.json): desenhada em 403x320 px,
     centrada no bloco com a base na base dele. `door` e `lights` em px de tela relativos ao canto do sprite (luzes = janelas, acendem à noite). */
  const HOUSE_ART = { w: 403, h: 320, door: [219, 214], lights: [[82, 121], [58, 189], [107, 210], [166, 214], [228, 93], [263, 195], [298, 195], [363, 169]] };
  const HOUSE_X = HOUSE.x * TS + Math.round((HOUSE.w * TS - HOUSE_ART.w) / 2), HOUSE_Y = (HOUSE.y + HOUSE.h) * TS - HOUSE_ART.h;      // posição do sprite, em px INTEIROS (meio pixel borraria a arte)
  const STALL = { x: 14, y: 3, w: 3, h: 2 };
  const SIGN  = { x: 14, y: 6, w: 3, h: 1 };     // placa "FAZENDA LAS" na frente do empório (logo abaixo da trilha)
  const BIN   = { x: 18, y: 4, w: 2, h: 1 };
  const WELL  = { x: 21, y: 3, w: 2, h: 2 };
  const COOP  = { x: 26, y: 7, w: 2, h: 2 };
  const POND  = { cx: 38.5, cy: 9, rx: 6, ry: 4.4 };
  /* DOCA: tábuas sobre a margem OESTE do lago (x=32 é terra; 33-35 eram água). É andável (não é água nem sólida) e de lá a boia alcança mais longe. O jogador entra pelo oeste, pela terra. */
  const DOCK  = { x: 32, y: 9, w: 4, h: 1 };
  const PLOT  = { x0: 6, y0: 8, x1: 17, y1: 15 };
  const PATH_Y = 5, PATH_X0 = 5, PATH_X1 = 24;
  const SPAWN = { x: 8.5 * TS, y: 6.2 * TS };
  const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  const onDock = (x, y) => inRect(DOCK, x, y);
  const dockZone = { x: DOCK.x - 6, y: DOCK.y - 2, w: DOCK.w + 6, h: DOCK.h + 4 };      // entrada da doca: sem árvores, pedras ou mato
  /* ÁREAS RESERVADAS do mundo novo: a Fase 4 constrói aqui o curral ampliado, o pasto das ovelhas, a coelheira e a horta 2. Sem árvores, pedras nem mato (só vale para o terreno NOVO;
     o legado fica como era até a Fase 4 limpar). x/y/w/h em tiles. */
  const RESERVED = [
    { x: 29, y: 15, w: 17, h: 18 },      // curral grande ampliado (30–44 × 16–31) + folga
    { x: 45, y: 15, w: 18, h: 17 },      // pasto das ovelhas (47–62 × 16–30) + corredor até o curral
    { x: 45, y: 32, w: 15, h: 12 },      // coelheira (47–58 × 33–42)
    { x: 5,  y: 35, w: 14, h: 10 },      // horta 2 (6–17 × 36–43)
  ];
  const inReserved = (x, y) => RESERVED.some(r => inRect(r, x, y));
  const isLegacyCell = (x, y) => x < LEGACY_MW && y < LEGACY_MH;
  // aleatório por POSIÇÃO (não depende da ordem em que as células são visitadas): usado onde o mapa antigo precisa continuar igual ao crescer
  const hash2 = (x, y, seed) => { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const isWater = (x, y) => {
    const dx = (x + .5 - POND.cx) / POND.rx, dy = (y + .5 - POND.cy) / POND.ry;
    return dx * dx + dy * dy < 1 && !onDock(x, y);
  };
  const isPath = (x, y) => y === PATH_Y && x >= PATH_X0 && x <= PATH_X1;

  /* ---------------- estado ---------------- */
  let S = null;
  let IMGS = {};
  const solid = new Uint8Array(MW * MHT);
  const groundVar = new Uint8Array(MW * MHT);
  const trees = [];
  const treeGrid = new Array(MW * MHT).fill(null);
  const legacySolid = new Uint8Array(MW * MHT);      // o `solid` do mundo ANTIGO logo depois de gerado (antes dos recintos de hoje): o sorteio dos obstáculos antigos tem de ver o mesmo
  const legacyTree = new Uint8Array(MW * MHT);      // 1 = aqui o mapa ANTIGO tinha árvore (mesmo as que o mapa novo afinou): o gerador de obstáculos do mapa antigo precisa pular as mesmas células, para sortear igual
  let obs = [];
  const obsGrid = new Array(MW * MHT).fill(null);
  let groundCanvas = null, groundN = null, groundS = null, tilledTile = null, wetTile = null;      // chão: a fazenda (groundCanvas) e as duas matas (groundN/groundS, tiras separadas: um canvas único passaria do limite do Safari)
  let canvas, g, W = 0, H = 0, zoom = 1, dpr = 1;
  const cam = { x: 0, y: 0 };
  const keys = {};
  let paused = true, running = false, modalOpen = false, sleeping = false, hudT = 0;
  let mouse = { x: 0, y: 0, on: false }, mouseMode = false;
  let dedo = matchMedia('(pointer:coarse)').matches;      // a última entrada foi toque? As dicas do 3D falam do botão que a pessoa tem na mão
  window.addEventListener('pointerdown', e => { dedo = e.pointerType === 'touch'; }, true);
  let act = null, cooldown = 0;
  let lake = null, cast = null, castCd = 0, shopTab = 'farm';      // pesca: o lago com os peixes, o lançamento ativo, intervalo entre lançamentos; aba da loja
  let chickens = [], eggs = [];
  let parts = [];
  let rain = [];
  let time = 0, lastSave = 0, chirpT = 3;
  let stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  const hint = { text: '', x: 0, y: 0 };
  // animações / ambiente
  const tileFx = new Map();
  let butterflies = [], birds = [], flies = [], splashes = [], clouds = [], cloudSprites = null;
  let birdT = 14, leafT = 1, shakeT = 0, dispGold = 0, moodT = 0;
  let fauna = null, faunaSndT = 0;      // a vida das matas (fauna.js): pássaros, besouros e formigas; só ambiente, não vai para o save
  const easeOutBack = u => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);

  function newState() {
    return {
      day: 1, min: DAY_START, gold: 100, earned: 0, energy: 100, water: 15,
      seeds: { cenoura: 8, tomate: 0, milho: 0, abobora: 0, maca: 0, laranja: 0, pessego: 0, limao: 0 },
      harvest: { cenoura: 0, tomate: 0, milho: 0, abobora: 0, maca: 0, laranja: 0, pessego: 0, limao: 0 },
      eggs: 0, stone: 0, wood: 0, milk: 0, truffle: 0, meat: 0, laid: 1,
      owned: { vaca: 0, porco: 0, cavalo: 0, ...Rebanho.OWNED_DEFAULT }, milked: [], meatDone: [], digs: [], truffleList: [],
      up: { basket: 0, can: 0, boots: 0, rod: 0, reel: 0 },
      ...Pesca.defaults(),                      // fish · gear · bait (pesca.js)
      ...Rebanho.defaults(),                    // reb: lã, carne, peles, acessórios, comida, relógios de tosquia/coleta (rebanho.js)
      char: 'fazendeiro', selSeed: 'cenoura', tool: 0, dir: 0, px: SPAWN.x, py: SPAWN.y,
      rain: false, soil: new Array(MW * MH).fill(0), crops: {}, obs: [], eggList: [], names: {},
      obsInit: false, world: 3, felled: [], goal: 0, stat: { till: 0, plant: 0, water: 0, harvest: 0, sold: 0, sleep: 0, fish: 0 }, won: false,
    };
  }

  /* ---------------- mundo ---------------- */
  function buildStatic() {
    solid.fill(0); trees.length = 0; treeGrid.fill(null); legacyTree.fill(0);
    const felled = new Set((S.felled || []).map(f => f[0] + ',' + f[1]));
    const r = Art.mulberry32(1234);
    const mark = (rect) => { for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) solid[idx(x, y)] = 1; };
    [HOUSE, STALL, SIGN, BIN, WELL, COOP].forEach(mark);
    Animals.markSolidLegacy(solid, MW);      // só o curral ANTIGO: o gerador do mundo antigo tem de enxergar o que enxergava (mapa-golden)
    const plant = (x, y, tv) => { const i = idx(x, y); if (felled.has(x + ',' + y)) return; solid[i] = 1; const tr = { x, y, v: tv, border: Floresta.isBorder(x, y), hp: 5 }; trees.push(tr); treeGrid[i] = tr; };
    // CAMADA 1 — o mapa ANTIGO (46 × 34), exatamente como era: mesma ordem, mesmos sorteios (cada célula consome o gerador igual, mesmo as que depois são descartadas), para que as árvores e o
    // mato do mapa antigo (e as `felled` de um save) continuem valendo. tests: cenário `mapa-golden` × tests/fixtures/mapa_golden_46x34.json.
    for (let y = 0; y < LEGACY_MH; y++) for (let x = 0; x < LEGACY_MW; x++) {
      const i = idx(x, y);
      if (isWater(x, y)) { solid[i] = 1; continue; }
      if (solid[i]) continue;
      const border = x === 0 || x === LEGACY_MW - 1 || y === LEGACY_MH - 1 || y === 0;
      const nearPond = Math.hypot(x - POND.cx, (y - POND.cy) * 1.3) < POND.rx + 1.5;
      let forest = false;
      if (!border) {
        if (y === 1 && x > 12) forest = r() < .55;
        else if (y === 2 && x > 24) forest = r() < .5;
        else if (x <= 2 && y > 1) forest = r() < .45;
        else if (x >= LEGACY_MW - 3 && y > 1) forest = r() < .5;
        else if (y >= LEGACY_MH - 3) forest = r() < .5;
        else if (x >= 30 && y >= 15 && !nearPond) forest = r() < .22;
        else if (x >= 30 && y <= 3 && !nearPond) forest = r() < .4;
        if (nearPond && r() < .06 && !isPath(x, y) && !isWater(x, y) && Math.hypot(x - POND.cx, (y - POND.cy) * 1.3) > POND.rx + .6) forest = true;
      }
      if (Animals.inLegacyArea(x, y, 1)) forest = false;
      if (!border && inRect(dockZone, x, y)) forest = false;
      if (border || forest) {
        const tv = Math.floor(r() * 3);                       // (sempre sorteia, para o mapa não mudar)
        // A antiga moldura leste/sul (x = 45, y = 33) e a faixa de mata de 3 tiles ao longo dela ficam no MEIO do mapa novo: a moldura vira passagem (sobra 30%) e a faixa afina (sobra 60%).
        if (!felled.has(x + ',' + y)) legacyTree[i] = 1;
        const oldEdge = (x === LEGACY_MW - 1 || y === LEGACY_MH - 1) && x !== 0 && y !== 0, oldBand = (x >= LEGACY_MW - 3 || y >= LEGACY_MH - 3) && x !== 0 && y !== 0;
        if (oldEdge && hash2(x, y, 11) >= .3) continue;
        if (!oldEdge && oldBand && hash2(x, y, 12) >= .6) continue;
        plant(x, y, tv);
      }
    }
    legacySolid.set(solid);
    // CAMADA 2 — o terreno NOVO (leste e sul), com gerador próprio: moldura nova, faixa de mata nas bordas novas e árvores esparsas; as áreas reservadas ficam limpas.
    const rn = Art.mulberry32(4711);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (isLegacyCell(x, y)) continue;
      const i = idx(x, y); if (solid[i]) continue;
      const border = x === 0 || x === MW - 1 || y === MH - 1 || y === 0;
      let forest = false;
      if (!border) {
        if (x >= MW - 3 || y >= MH - 3) forest = rn() < .5;
        else if (y === 1 && x > 12) forest = rn() < .55;
        else if (y === 2 && x > 24) forest = rn() < .5;
        else if (y <= 3) forest = rn() < .4;
        else forest = rn() < .06;
        if (inReserved(x, y) || Animals.inArea(x, y, 1)) forest = false;
      }
      if (border || forest) plant(x, y, Math.floor(rn() * 3));
    }
    // CAMADA 3 — os recintos de HOJE (curral ampliado, pasto, coelheira) e o corredor entre eles: sem árvores; as cercas e decorações ANTIGAS saem e as novas entram (Fase 4 do plano das ovelhas)
    Animals.relayout(solid, MW);
    for (let k = trees.length - 1; k >= 0; k--) { const t = trees[k]; if (!t.border && Animals.keepClear(t.x, t.y)) { solid[idx(t.x, t.y)] = 0; treeGrid[idx(t.x, t.y)] = null; trees.splice(k, 1); } }
    // CAMADA 4 — as MATAS (floresta.js): a norte, acima da casa, e a sul, abaixo do fundo; as trilhas atravessam a faixa de árvores da fazenda (as árvores velhas delas saem) e as palmeiras ACURI
    // (solidas, protegidas do machado, com cachos de fruto para os bichos da mata) ficam ao redor das clareiras, e as EMBAÚBAS (idem) na beira das clareiras e das trilhas. Tudo determinístico: a mesma mata em todo jogo; só as árvores derrubadas (`felled`) mudam.
    const FL = Floresta.layout();
    for (const [x, y] of FL.seamClear) { const i = idx(x, y), t = treeGrid[i]; if (t) { trees.splice(trees.indexOf(t), 1); treeGrid[i] = null; solid[i] = 0; } }
    for (const [x, y, v] of FL.trees) plant(x, y, v);
    for (const [x, y, v] of FL.acuris) { const i = idx(x, y), tr = { x, y, v, border: false, acuri: true, hp: 1e9, fruits: Floresta.ARVORES.acuri.fruits }; solid[i] = 1; trees.push(tr); treeGrid[i] = tr; }
    for (const [x, y, v] of FL.embaubas) { const i = idx(x, y), E = Floresta.ARVORES.embauba, tr = { x, y, v, border: false, embauba: true, hp: 1e9, fruits: E.fruits, leaves: E.leaves, ants: Fauna.AZTECA.perTree }; solid[i] = 1; trees.push(tr); treeGrid[i] = tr; }      // a embaúba: sólida, intocável, com fruto e folha para os bichos e formigas Azteca no tronco
    for (const [lista, especie] of [[FL.jerivas, 'jeriva'], [FL.ingas, 'inga']]) for (const [x, y, v] of lista) { const i = idx(x, y), tr = { x, y, v, border: false, [especie]: true, comida: especie, hp: 1e9 }; solid[i] = 1; trees.push(tr); treeGrid[i] = tr; }      // jerivá e ingazeiro: a comida de esquilos e macacos (quantos frutos restam: fauna.frutas)
    Animals.markSolid(solid, MW, S);      // (inclui o que o jogador já comprou para o pasto e a coelheira)
    trees.sort((a, b) => a.y - b.y);
    // variação do chão
    const r2 = Art.mulberry32(99);
    const gv = q => q < .5 ? 0 : q < .66 ? 1 : q < .82 ? 2 : q < .93 ? 3 : 4, r3 = Art.mulberry32(4712);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) groundVar[idx(x, y)] = gv(isLegacyCell(x, y) ? r2() : r3());      // a variação do chão antigo continua a mesma
    const r4 = Art.mulberry32(4713); for (let y = MINY; y < MHS; y++) if (Floresta.inWild(0, y)) for (let x = 0; x < MW; x++) groundVar[idx(x, y)] = gv(r4());      // o chão das matas
  }

  /* Obstáculos (pedras, tocos, árvores frutíferas selvagens, mato). O mapa ANTIGO (x 2..43, y 6..31) é gerado exatamente como era (mesmo gerador, mesma ordem); o terreno NOVO tem gerador
     próprio. Um save antigo já tem `S.obs` só do mapa antigo: `genNewLandObstacles()` completa o terreno novo uma única vez (S.world 2 → 3). */
  function genObstacles() {
    const list = [], r = Art.mulberry32(777);
    for (let y = 6; y < LEGACY_MH - 2; y++) for (let x = 2; x < LEGACY_MW - 2; x++) { if (legacyTree[idx(x, y)]) continue; obstacleAt(list, r, x, y, legacySolid); }      // (as células de árvore do mapa antigo continuam "ocupadas", afinadas ou não)
    return list.concat(genNewLandObstacles());
  }
  function genNewLandObstacles() {
    const list = [], r = Art.mulberry32(778);
    for (let y = 6; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
      if (x < LEGACY_MW - 2 && y < LEGACY_MH - 2) continue;       // essa região é do gerador antigo
      if (inReserved(x, y)) continue;
      obstacleAt(list, r, x, y, solid);
    }
    return list;
  }
  function obstacleAt(list, r, x, y, solidMap) {
    if (solidMap[idx(x, y)] || isPath(x, y)) return;
    if (Math.hypot(x - POND.cx, (y - POND.cy) * 1.2) < POND.rx + 1.3) return;
    if (x >= PLOT.x0 - 1 && x <= PLOT.x1 + 1 && y >= PLOT.y0 - 1 && y <= PLOT.y1 + 1) return;
    if (x >= 5 && x <= 12 && y <= 7) return;
    if (inRect({ x: COOP.x - 1, y: COOP.y - 1, w: 4, h: 5 }, x, y)) return;
    if (isLegacyCell(x, y) ? Animals.inLegacyArea(x, y, 2) : Animals.inAnyPen(x, y, 2)) return;      // (o mapa antigo sorteia como antes; o terreno novo já conta os recintos novos)
    if (inRect(dockZone, x, y) || Floresta.inTrail(x, y)) return;
    const q = r();
    if (q < .03) list.push(['rock', x, y, Math.floor(r() * 2), 3]);
    else if (q < .045) list.push(['stump', x, y, 0, 4]);
    else if (q < .056) list.push(['ftree', x, y, Math.floor(r() * 4), 6, 8, r() < .7 ? 1 : 0, 0]);   // árvore frutífera selvagem
    else if (q < .13) list.push(['bush', x, y, Math.floor(r() * 3), 1]);
  }

  function loadObs(list) {
    obs = []; obsGrid.fill(null);
    for (const o of list) addObs(o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7]);
  }
  function addObs(type, x, y, v, hp, age, fruit, cd) {
    const o = { type, x, y, v, hp };
    if (type === 'ftree') { o.age = age || 0; o.fruit = fruit ? 1 : 0; o.cd = cd || 0; }     // v = espécie (índice em TREE_KEYS)
    obs.push(o); obsGrid[idx(x, y)] = o; return o;
  }
  function removeObs(o) {
    obs.splice(obs.indexOf(o), 1); obsGrid[idx(o.x, o.y)] = null;
  }
  const obsAt = (x, y) => inb(x, y) ? obsGrid[idx(x, y)] : null;
  const blocked = (x, y) => !inb(x, y) || solid[idx(x, y)] || obsGrid[idx(x, y)] !== null;

  /* A ÁGUA das matas (floresta.js: WATER), desenhada no chão: margem molhada esfumada, água em degradê com reflexos fixos, vau de pedras onde o córrego cruza a trilha, juncos e vitórias-régias.
     O brilho que se mexe é desenhado a cada quadro por drawWaterFx. */
  const rrPath = (c, x, y, w, h, rd) => { c.beginPath(); c.moveTo(x + rd, y); c.arcTo(x + w, y, x + w, y + h, rd); c.arcTo(x + w, y + h, x, y + h, rd); c.arcTo(x, y + h, x, y, rd); c.arcTo(x, y, x + w, y, rd); c.closePath(); };
  function drawWaterGround(c, r, ty0, ty1, Y) {
    for (const wr of Floresta.WATER) {
      if (wr.y < ty0 || wr.y >= ty1) continue;
      const x = wr.x * TS, y = Y(wr.y), w = wr.w * TS, h = wr.h * TS, rd = wr.kind === 'poca' ? 34 : 14;
      for (const [gw, a] of [[24, .14], [15, .2], [7, .3]]) { c.fillStyle = `rgba(48,34,18,${a})`; rrPath(c, x - gw, y - gw, w + 2 * gw, h + 2 * gw, rd + gw); c.fill(); }          // a margem molhada, esfumada
      const gr = c.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#4f9cbf'); gr.addColorStop(1, '#245f84'); c.fillStyle = gr; rrPath(c, x, y, w, h, rd); c.fill();
      c.save(); rrPath(c, x, y, w, h, rd); c.clip();
      for (let i = 0; i < Math.ceil(w * h / 3200); i++) { const px = x + r() * w, py = y + r() * h; c.fillStyle = r() < .55 ? 'rgba(10,48,40,.16)' : 'rgba(225,246,255,.2)'; c.beginPath(); c.ellipse(px, py, 8 + r() * 22, 2 + r() * 4, 0, 0, 7); c.fill(); }
      c.restore();
      c.strokeStyle = 'rgba(210,240,255,.42)'; c.lineWidth = 2; rrPath(c, x + 1, y + 1, w - 2, h - 2, rd); c.stroke();
      if (wr.kind === 'poca') for (let i = 0; i < 5; i++) {                                                                                                            // vitórias-régias
        const px = x + 30 + r() * (w - 60), py = y + 26 + r() * (h - 52), rr2 = 9 + r() * 7; c.fillStyle = '#3f9a44'; c.beginPath(); c.ellipse(px, py, rr2, rr2 * .6, 0, .35, 6.2); c.lineTo(px, py); c.fill();
        c.strokeStyle = 'rgba(20,70,24,.5)'; c.lineWidth = 1; c.stroke(); if (r() < .6) { c.fillStyle = r() < .5 ? '#fff6e8' : '#f6a8c8'; c.beginPath(); c.arc(px + 2, py - 2, 2.6, 0, 7); c.fill(); }
      }
      for (let i = 0; i < Math.ceil((w + h) / 16); i++) {                                                                                                              // juncos e taboas na margem
        const side = r() < .5, px = side ? x + r() * w : (r() < .5 ? x - 4 - r() * 8 : x + w + 4 + r() * 8), py = side ? (r() < .5 ? y - 2 - r() * 8 : y + h + 2 + r() * 8) : y + r() * h;
        for (let j = 0; j < 4; j++) { c.strokeStyle = j % 2 ? '#2f8a35' : '#4fae45'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(px + j * 2.4, py); c.quadraticCurveTo(px + j * 2.4 + (j - 1.5) * 2.4, py - 12, px + j * 2.4 + (j - 1.5) * 5, py - 20 - r() * 8); c.stroke(); }
        if (r() < .3) { c.fillStyle = '#6a4424'; c.fillRect(px + 2.5, py - 30, 3, 9); }
      }
    }
    for (const t of Floresta.TRAILS) for (const wr of Floresta.WATER) {                                                                                                // o vau: pedras na travessia
      const ox0 = Math.max(t.x, wr.x), ox1 = Math.min(t.x + t.w, wr.x + wr.w), oy0 = Math.max(t.y, wr.y), oy1 = Math.min(t.y + t.h, wr.y + wr.h);
      if (ox1 <= ox0 || oy1 <= oy0 || oy0 < ty0 || oy0 >= ty1) continue;
      for (let y = oy0; y < oy1; y++) for (let x = ox0; x < ox1; x++) for (let k = 0; k < 3; k++) {
        const px = x * TS + 10 + k * 20 + r() * 8, py = Y(y) + 14 + r() * 36, g1 = c.createRadialGradient(px - 3, py - 3, 1, px, py, 11); g1.addColorStop(0, '#c9c4b8'); g1.addColorStop(1, '#6f6a60');
        c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(px + 2, py + 5, 11, 5, 0, 0, 7); c.fill(); c.fillStyle = g1; c.beginPath(); c.ellipse(px, py, 10 + r() * 3, 7, 0, 0, 7); c.fill();
      }
    }
  }
  function drawWaterFx(x0, y0, x1, y1) {                 // o brilho que corre pela água (a cada quadro): estrias de luz descendo o córrego e à deriva nas poças
    for (const wr of Floresta.WATER) {
      if (wr.x > x1 || wr.x + wr.w < x0 || wr.y > y1 || wr.y + wr.h < y0) continue;
      const x = wr.x * TS, y = wr.y * TS, w = wr.w * TS, h = wr.h * TS, creek = wr.kind === 'corrego', n = Math.ceil(w * h / 4800);
      g.save(); rrPath(g, x, y, w, h, creek ? 14 : 34); g.clip();
      for (let i = 0; i < n; i++) {
        const ph = i * 1.7 + wr.x, px = creek ? x + (i * 97.3) % (w - 20) : x + (i * 97.3 + time * 7) % w, py = creek ? y + (i * 53.1 + time * 24) % h : y + (i * 53.1) % h + Math.sin(time * 1.3 + ph) * 3;
        g.fillStyle = `rgba(255,255,255,${.1 + .1 * Math.sin(time * 2 + ph)})`; g.fillRect(px, py, creek ? 3 : 14 + (i % 3) * 8, creek ? 14 : 2);
      }
      g.restore();
    }
  }
  let wadeT = 0;
  /* O chão das MATAS: tiras 64 × 14 tiles (uma por mata). Grama escura e úmida com serrapilheira, samambaias e cogumelos; trilhas de terra; clareiras claras e floridas, com a borda esfumada. */
  function buildWildGround() {
    const names = ['tile_grassC', 'tile_grassA', 'tile_grassD', 'tile_grassB', 'tile_grassC'], FW = TS + 40;
    const feather = Art.mk(FW, FW, f => { const m = f.createRadialGradient(FW / 2, FW / 2, 8, FW / 2, FW / 2, FW / 2); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(.62, 'rgba(0,0,0,.8)'); m.addColorStop(1, 'rgba(0,0,0,0)'); f.fillStyle = m; f.fillRect(0, 0, FW, FW); });
    const tmp = Art.mk(FW, FW, () => { }), tg = tmp.getContext('2d');
    const patchOn = (c, r, img, x, y, a) => { tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, FW, FW); tg.save(); tg.translate(FW / 2, FW / 2); tg.rotate(Math.floor(r() * 4) * Math.PI / 2); tg.drawImage(img, -FW / 2, -FW / 2, FW, FW); tg.restore(); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(feather, 0, 0); c.globalAlpha = a; c.drawImage(tmp, x - 20, y - 20); c.globalAlpha = 1; };
    const trails = (c, r, ty0, ty1) => { for (const t of Floresta.TRAILS) for (let y = t.y - .5; y < t.y + t.h + .5; y += .5) for (let x = t.x - .5; x < t.x + t.w + .5; x += .5) { if (y < ty0 || y >= ty1) continue; patchOn(c, r, IMGS[((x * 2 | 0) + (y * 2 | 0)) % 7 === 0 ? 'tile_loose' : 'tile_bare'], x * TS, (y - ty0) * TS, .92); } };      // trilhas de terra batida
    const strip = (ty0, ty1, seed) => Art.mk(MW * TS, (ty1 - ty0) * TS, c => {
      const r = Art.mulberry32(seed), Y = y => (y - ty0) * TS;
      for (let y = ty0; y < ty1; y++) for (let x = 0; x < MW; x++) {
        c.save(); c.translate(x * TS + TS / 2, Y(y) + TS / 2); c.rotate(Math.floor(r() * 4) * Math.PI / 2); c.drawImage(IMGS[names[groundVar[idx(x, y)]]], -TS / 2 - .5, -TS / 2 - .5, TS + 1, TS + 1); c.restore();
      }
      const patch = (img, x, y, a) => patchOn(c, r, img, x, y, a);
      for (let y = ty0; y < ty1; y++) for (let x = 0; x < MW; x++) { c.fillStyle = 'rgba(6,36,14,.34)'; c.fillRect(x * TS, Y(y), TS, TS); }                       // sombra da copa: o chão da mata é mais escuro
      for (let i = 0; i < 70; i++) { const x = r() * MW * TS, y = r() * (ty1 - ty0) * TS, rad = 50 + r() * 90, gr = c.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${r() < .5 ? '4,26,8' : '120,150,60'},${.16 + r() * .08})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
      const inZone = (x, y) => y >= ty0 && y < ty1;
      for (const cl of Floresta.CLEARINGS) if (cl.y >= ty0 && cl.y < ty1) for (let y = cl.y - 1; y < cl.y + cl.h + 1; y += .5) for (let x = cl.x - 1; x < cl.x + cl.w + 1; x += .5) { if (!inZone(x, y)) continue; patch(IMGS[names[1 + ((x * 2 + y * 2) & 1) * 2]], x * TS, Y(y), .9); }      // clareira: grama clara
      trails(c, r, ty0, ty1);
      drawWaterGround(c, r, ty0, ty1, Y);
      const kindOf = (x, y) => Floresta.kindAt(x, y);
      for (let y = ty0; y < ty1; y++) for (let x = 0; x < MW; x++) {                                                                                       // detalhes do chão
        const k = kindOf(x, y), px = x * TS, py = Y(y);
        if (k === 'mata') {
          for (let i = 0; i < 4; i++) { c.fillStyle = ['rgba(150,96,36,.40)', 'rgba(190,130,40,.34)', 'rgba(90,60,24,.40)'][i % 3]; c.beginPath(); c.ellipse(px + r() * TS, py + r() * TS, 2 + r() * 2.5, 1.2 + r() * 1.4, r() * 3, 0, 7); c.fill(); }      // folhas secas
          if (r() < .2) { const fx = px + 8 + r() * 48, fy = py + 22 + r() * 36; c.strokeStyle = r() < .5 ? '#2f7a2c' : '#3f9a38'; c.lineWidth = 2; for (let j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(fx, fy); c.quadraticCurveTo(fx + j * 5, fy - 12, fx + j * 8, fy - 14 + Math.abs(j) * 3); c.stroke(); } }      // samambaia
          if (r() < .035) { const mx = px + 10 + r() * 44, my = py + 20 + r() * 34; c.fillStyle = '#e8dcc0'; c.fillRect(mx - 1, my, 2.4, 5); c.fillStyle = r() < .5 ? '#c8402a' : '#d8a040'; c.beginPath(); c.ellipse(mx, my, 5, 3.4, 0, Math.PI, 0); c.fill(); }      // cogumelo
        } else if (k === 'clareira' && r() < .22) { const fx = px + 8 + r() * 48, fy = py + 10 + r() * 44; c.fillStyle = ['#f6f1c8', '#f2a0c0', '#ffd860', '#ffffff'][Math.floor(r() * 4)]; c.beginPath(); c.arc(fx, fy, 2.2, 0, 7); c.fill(); c.fillStyle = '#e0b030'; c.fillRect(fx - .5, fy - .5, 1.2, 1.2); }      // florzinhas
      }
    });
    groundN = strip(MINY, 0, 6161); groundS = strip(MH, MHS, 6162);
    trails(groundCanvas.getContext('2d'), Art.mulberry32(6163), 0, MH);      // o trecho das trilhas que cruza a faixa de árvores da fazenda (y 0..4 e 44..48)
  }

  function buildGround() {
    const r = Art.mulberry32(4242);
    const names = ['tile_grassC', 'tile_grassA', 'tile_grassD', 'tile_grassB', 'tile_grassC'];
    groundCanvas = Art.mk(MW * TS, MH * TS, c => {
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const img = IMGS[names[groundVar[idx(x, y)]]];
        c.save(); c.translate(x * TS + TS / 2, y * TS + TS / 2);
        c.rotate(Math.floor(r() * 4) * Math.PI / 2);
        c.drawImage(img, -TS / 2 - .5, -TS / 2 - .5, TS + 1, TS + 1);
        c.restore();
      }
      // 2ª camada: tiles com borda esfumada sobre as emendas (some com a grade)
      const feather = Art.mk(TS + 40, TS + 40, f => {
        const m = f.createRadialGradient((TS + 40) / 2, (TS + 40) / 2, 8, (TS + 40) / 2, (TS + 40) / 2, (TS + 40) / 2);
        m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(.62, 'rgba(0,0,0,.8)'); m.addColorStop(1, 'rgba(0,0,0,0)');
        f.fillStyle = m; f.fillRect(0, 0, TS + 40, TS + 40);
      });
      const tmp = Art.mk(TS + 40, TS + 40, () => { });
      const tg = tmp.getContext('2d');
      for (let y = 0; y <= MH; y++) for (let x = 0; x <= MW; x++) {
        tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, TS + 40, TS + 40);
        const im = IMGS[names[Math.floor(r() * 5)]];
        tg.save(); tg.translate((TS + 40) / 2, (TS + 40) / 2); tg.rotate(Math.floor(r() * 4) * Math.PI / 2);
        tg.drawImage(im, -(TS + 40) / 2, -(TS + 40) / 2, TS + 40, TS + 40); tg.restore();
        tg.globalCompositeOperation = 'destination-in'; tg.drawImage(feather, 0, 0);
        c.globalAlpha = .85; c.drawImage(tmp, x * TS - 20, y * TS - 20); c.globalAlpha = 1;
      }
      // terra batida (lagoa)
      c.save();
      c.beginPath(); c.ellipse(POND.cx * TS, POND.cy * TS, (POND.rx + .5) * TS, (POND.ry + .5) * TS, 0, 0, Math.PI * 2); c.clip();
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (Math.abs(x + .5 - POND.cx) > POND.rx + 1 || Math.abs(y + .5 - POND.cy) > POND.ry + 1) continue;
        c.drawImage(IMGS['tile_muddy'], x * TS, y * TS, TS + 1, TS + 1);
      }
      c.restore();
      // MARGEM ROCHOSA do lago (assets/pesca/margem.png: pedras com musgo, como na folha de pesca): faixa molhada + remendos do tile com a borda esfumada + juncos.
      // A água é desenhada depois (drawPond), então a faixa pode entrar um pouco sob ela. O lado da doca fica livre.
      {
        const sh = PIMGS.margem, cx = POND.cx * TS, cy = POND.cy * TS, rr = Art.mulberry32(5150), N = 170, pw = Math.min(96, sh.width), ph = Math.min(96, sh.height);
        const dockSide = (x, y) => x < (DOCK.x + 1.2) * TS && Math.abs(y - (DOCK.y + .5) * TS) < 1.1 * TS;
        c.save(); c.strokeStyle = 'rgba(28,48,44,.42)'; c.lineWidth = 30; c.beginPath(); c.ellipse(cx, cy, POND.rx * TS * 1.0, POND.ry * TS * 1.0, 0, 0, Math.PI * 2); c.stroke(); c.restore();      // terra molhada
        for (let i = 0; i < N; i++) {
          const a = i / N * Math.PI * 2 + (rr() - .5) * .04, k = .99 + rr() * .1, x = cx + Math.cos(a) * POND.rx * TS * k, y = cy + Math.sin(a) * POND.ry * TS * k;
          tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, TS + 40, TS + 40);
          const sx = rr() * (sh.width - pw), sy = rr() * Math.max(1, (sh.height - ph) * .5);                 // só a metade de cima do tile (pedra e musgo; embaixo é água)
          tg.save(); tg.translate((TS + 40) / 2, (TS + 40) / 2); tg.rotate(Math.floor(rr() * 4) * Math.PI / 2); tg.drawImage(sh, sx, sy, pw, ph, -(TS + 40) / 2, -(TS + 40) / 2, TS + 40, TS + 40); tg.restore();
          tg.globalCompositeOperation = 'destination-in'; tg.drawImage(feather, 0, 0);
          if (!dockSide(x, y)) { c.globalAlpha = .96; c.drawImage(tmp, x - (TS + 40) / 2, y - (TS + 40) / 2); c.globalAlpha = 1; }
        }
        for (let i = 0; i < 16; i++) {                                                                        // juncos (taboas) em tufos
          const a = rr() * Math.PI * 2, x = cx + Math.cos(a) * POND.rx * TS * (1.04 + rr() * .06), y = cy + Math.sin(a) * POND.ry * TS * (1.04 + rr() * .06);
          if (dockSide(x, y)) continue;
          for (let j = 0; j < 4; j++) {
            const bx = x + (j - 1.5) * 5 + rr() * 3, h = 26 + rr() * 16, lean = (rr() - .5) * 7;
            c.strokeStyle = '#5d7f2f'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, y); c.quadraticCurveTo(bx + lean * .4, y - h * .5, bx + lean, y - h); c.stroke();
            if (j % 2 === 0) { c.fillStyle = '#6b4423'; c.beginPath(); c.ellipse(bx + lean, y - h + 3, 2.4, 6, 0, 0, 7); c.fill(); }
          }
        }
      }
      // canteiro inicial de terra nua: miolo sem rotação + borda esfumada
      for (let y = PLOT.y0 + 1; y < PLOT.y1; y++) for (let x = PLOT.x0 + 1; x < PLOT.x1; x++) {
        c.drawImage(IMGS['tile_bare'], x * TS, y * TS, TS + 1, TS + 1);
      }
      const px0 = PLOT.x0 * TS, py0 = PLOT.y0 * TS, px1 = (PLOT.x1 + 1) * TS, py1 = (PLOT.y1 + 1) * TS;
      for (let y = py0 - 8; y < py1 - 24; y += 32) for (let x = px0 - 8; x < px1 - 24; x += 32) {
        tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, TS + 40, TS + 40);
        tg.drawImage(IMGS[((x / 32 | 0) + (y / 32 | 0)) % 7 === 0 ? 'tile_loose' : 'tile_bare'], 0, 0, TS + 40, TS + 40);
        tg.globalCompositeOperation = 'destination-in'; tg.drawImage(feather, 0, 0);
        c.globalAlpha = .9; c.drawImage(tmp, x - 20, y - 20); c.globalAlpha = 1;
      }
      // trilha de tábuas
      for (let x = PATH_X0; x <= PATH_X1; x++) {
        c.drawImage(IMGS['tile_wood'], x * TS, PATH_Y * TS, TS, TS);
        c.fillStyle = 'rgba(30,15,0,.4)'; c.fillRect(x * TS, PATH_Y * TS + 31, TS, 2);
        c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x * TS, PATH_Y * TS, 2, TS);
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x * TS, (PATH_Y + 1) * TS - 3, TS, 3);
      }
      Animals.drawGround(c, Art.mk);          // palha, terra e poças do curral
      // manchas suaves para quebrar a repetição
      for (let i = 0, n = Math.round(700 * MW * MH / (LEGACY_MW * LEGACY_MH)); i < n; i++) {      // (a quantidade acompanha a área)
        const x = r() * MW * TS, y = r() * MH * TS, rad = 40 + r() * 110;
        const gr = c.createRadialGradient(x, y, 0, x, y, rad);
        const col = r() < .5 ? '20,80,10' : '210,235,120';
        gr.addColorStop(0, `rgba(${col},${r() < .5 ? .1 : .07})`); gr.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });
    buildWildGround();
    // tiles de solo arado / molhado
    tilledTile = Art.mk(TS, TS, c => {
      c.drawImage(IMGS['tile_loose'], 0, 0, TS, TS);
      c.fillStyle = 'rgba(110,60,25,.22)'; c.fillRect(0, 0, TS, TS);
      for (let i = 0; i < 4; i++) {
        const y = 6 + i * 16;
        const gr = c.createLinearGradient(0, y, 0, y + 10);
        gr.addColorStop(0, 'rgba(255,225,170,.18)'); gr.addColorStop(.45, 'rgba(255,225,170,.0)'); gr.addColorStop(.6, 'rgba(35,18,5,.28)'); gr.addColorStop(1, 'rgba(35,18,5,0)');
        c.fillStyle = gr; c.fillRect(0, y, TS, 10);
      }
    });
    wetTile = Art.mk(TS, TS, c => {
      c.drawImage(tilledTile, 0, 0);
      c.fillStyle = 'rgba(45,25,12,.46)'; c.fillRect(0, 0, TS, TS);
      c.fillStyle = 'rgba(110,160,210,.10)'; c.fillRect(0, 0, TS, TS);
      for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(200,230,255,.16)'; c.fillRect(3, 9 + i * 16, TS - 6, 1.5); }
    });
  }

  /* ---------------- configurações (do navegador, não do jogo salvo) ---------------- */
  const cfg = { music: true, sfx: true, visual: 'auto', prova3d: '', qualidade: 'auto', auto3d: '', sombras: true, capim: true, camSens: 1, camInvX: false, camInvY: false, baixou3d: false };      // visual: 'auto' (ninguém escolheu: decide o quer3d()) | '2d' | '3d'; o resto só vale no 3D. prova3d: o que o modo Auto achou deste aparelho ('' ainda não sabe | 'sim' | 'nao'). auto3d: em que nível o modo Auto parou da última vez. baixou3d: quer o 3D guardado para jogar offline
  try { Object.assign(cfg, SaveManager.cfg.load()); } catch (e) { /* ignore */ }
  if (!['2d', '3d'].includes(cfg.visual)) cfg.visual = 'auto';
  if (!['sim', 'nao'].includes(cfg.prova3d)) cfg.prova3d = '';
  if (!['auto', 'baixa', 'media', 'alta'].includes(cfg.qualidade)) cfg.qualidade = 'auto';
  if (!['baixa', 'media', 'alta'].includes(cfg.auto3d)) cfg.auto3d = '';
  cfg.camSens = Number.isFinite(cfg.camSens) ? Math.max(.3, Math.min(2.5, cfg.camSens)) : 1;
  const saveCfg = () => SaveManager.cfg.save(cfg);

  /* ---------------- som ---------------- */
  const Snd = (() => {
    let ctx = null, master = null, sfxBus = null, musicBus = null, delayIn = null, noiseBuf = null, rainGain = null;
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = .5; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = cfg.sfx ? 1 : 0; sfxBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = cfg.music ? .5 : 0; musicBus.connect(master);
        // eco suave para dar espaço à música
        delayIn = ctx.createGain(); delayIn.gain.value = .32;
        const dl = ctx.createDelay(1); dl.delayTime.value = .36;
        const fb = ctx.createGain(); fb.gain.value = .36;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
        delayIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(musicBus);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // chuva ambiente (loop de ruído filtrado)
        const rs = ctx.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true;
        const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2600; rf.Q.value = .5;
        const rf2 = ctx.createBiquadFilter(); rf2.type = 'highpass'; rf2.frequency.value = 700;
        rainGain = ctx.createGain(); rainGain.gain.value = 0;
        rs.connect(rf); rf.connect(rf2); rf2.connect(rainGain); rainGain.connect(sfxBus); rs.start();
      } catch (e) { ctx = null; }
    }

    /* ---------- efeitos ---------- */
    function tone(f, d, type = 'sine', v = .2, slide = 0, delay = 0) {
      if (!ctx || !cfg.sfx) return;
      const t = ctx.currentTime + delay, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, f + slide), t + d);
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(v, t + .01); gn.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(gn); gn.connect(sfxBus); o.start(t); o.stop(t + d + .02);
    }
    function noise(d, v = .2, f = 800, type = 'lowpass', delay = 0, f2 = 0) {
      if (!ctx || !cfg.sfx) return;
      const t = ctx.currentTime + delay, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), gn = ctx.createGain();
      s.buffer = noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.linearRampToValueAtTime(f2, t + d);
      gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(.0001, t + d);
      s.connect(fl); fl.connect(gn); gn.connect(sfxBus); s.start(t, Math.random() * .5); s.stop(t + d + .02);
    }

    /* ---------- música generativa ---------- */
    // acordes [baixo, [notas]] em MIDI; escalas pentatônicas por clima
    const MOODS = {
      day: { bpm: 92, vol: 1, arp: .8, mel: .55, oct: 0,
        prog: [[36, [60, 64, 67]], [33, [57, 60, 64]], [41, [57, 60, 65]], [31, [55, 59, 62]]],
        scale: [60, 62, 64, 67, 69, 72, 74, 76, 79] },
      night: { bpm: 66, vol: .8, arp: .35, mel: .3, oct: 12,
        prog: [[33, [57, 60, 64]], [29, [53, 57, 60]], [36, [55, 60, 64]], [28, [55, 59, 64]]],
        scale: [57, 60, 62, 64, 67, 69, 72, 76] },
      rain: { bpm: 72, vol: .85, arp: .5, mel: .28, oct: 0,
        prog: [[29, [53, 57, 60]], [31, [55, 59, 62]], [33, [57, 60, 64]], [31, [55, 59, 62]]],
        scale: [57, 60, 62, 65, 67, 69, 72] },
    };
    let wantMood = 'day', mood = MOODS.day, moodName = 'day', step = 0, nextT = 0, timer = null, melIdx = 3, playing = false;

    function env(g, t, a, peak, d, rel) { // ataque, sustenta até d-rel, release
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setValueAtTime(peak, t + Math.max(a, d - rel)); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    }
    function voice(type, f, t, d, peak, a = .01, rel = .3, send = .5, detune = 0) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f; o.detune.value = detune;
      env(g, t, a, peak, d, rel);
      o.connect(g); g.connect(musicBus);
      if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(delayIn); }
      o.start(t); o.stop(t + d + .05);
      return o;
    }
    function pluck(m, t, v) {            // dedilhado de violão/harpa
      const f = mtof(m);
      voice('triangle', f, t, .9, .09 * v, .004, .85, .55);
      voice('sine', f * 2, t, .35, .03 * v, .004, .3, .4);
    }
    function pad(notes, t, d, v) {       // cama de acordes suave
      for (const m of notes) {
        voice('sine', mtof(m), t, d, .045 * v, .9, 1.4, .25, -4);
        voice('triangle', mtof(m), t, d, .015 * v, 1.1, 1.4, .25, 5);
      }
    }
    function flute(m, t, d, v) {         // melodia com leve vibrato
      const o = voice('sine', mtof(m), t, d, .08 * v, .05, .5, .7);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 5;
      lfo.connect(lg); lg.connect(o.detune); lfo.start(t + .15); lfo.stop(t + d + .05);
      voice('triangle', mtof(m) * 2, t + .02, d * .6, .012 * v, .05, .3, .5);
    }
    function bell(m, t, v) {             // caixinha de música (noite)
      const f = mtof(m);
      voice('sine', f, t, 1.8, .07 * v, .003, 1.7, .8);
      voice('sine', f * 2.76, t, .5, .02 * v, .003, .45, .6);
    }
    function cricket(t) {
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 300;
        const tt = t + i * .075; g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(.012, tt + .01); g.gain.linearRampToValueAtTime(0, tt + .06);
        o.connect(g); g.connect(sfxBus); o.start(tt); o.stop(tt + .08);
      }
    }

    function schedule(i, t) {
      const eighth = 60 / mood.bpm / 2, bar = Math.floor(i / 8) % 4, k = i % 8, chord = mood.prog[bar];
      if (k === 0) {
        if (bar === 0) { moodName = wantMood; mood = MOODS[moodName]; }
        pad(chord[1], t, eighth * 8 + .5, mood.vol);
        voice('triangle', mtof(chord[0] + 12), t, eighth * 3, .13 * mood.vol, .02, .5, .15);
      } else if (k === 4) {
        voice('triangle', mtof(chord[0] + (moodName === 'night' ? 12 : 19)), t, eighth * 2.5, .08 * mood.vol, .02, .4, .15);
      }
      // dedilhado
      const pat = [0, 1, 2, 1, 2, 1, 0, 1][k];
      if (Math.random() < mood.arp) pluck(chord[1][pat] + (moodName === 'night' ? 12 : 0) + (k % 4 === 3 ? 12 : 0), t + (Math.random() * .012), mood.vol);
      // melodia
      if (k % 2 === 0 && Math.random() < mood.mel) {
        const sc = mood.scale;
        melIdx = clamp(melIdx + pick([-2, -1, -1, 0, 1, 1, 2]), 0, sc.length - 1);
        const m = sc[melIdx];
        if (moodName === 'night') bell(m + 12, t, mood.vol); else flute(m, t, eighth * pick([1.5, 2, 3, 4]), mood.vol);
      }
      if (moodName === 'night' && Math.random() < .12) cricket(t + Math.random() * eighth);
    }
    function pump() {
      if (!ctx || !playing || ctx.state !== 'running') return;
      while (nextT < ctx.currentTime + .35) {
        if (nextT < ctx.currentTime) nextT = ctx.currentTime + .05;
        schedule(step, nextT); nextT += 60 / mood.bpm / 2; step++;
      }
    }

    return {
      init,
      get muted() { return !cfg.sfx; },
      get musicOn() { return cfg.music; },
      toggle() { cfg.sfx = !cfg.sfx; if (sfxBus) sfxBus.gain.value = cfg.sfx ? 1 : 0; saveCfg(); return !cfg.sfx; },
      toggleMusic() {
        cfg.music = !cfg.music; saveCfg();
        if (musicBus) musicBus.gain.setTargetAtTime(cfg.music ? .5 : 0, ctx.currentTime, .25);
        return !cfg.music;
      },
      startMusic() {
        if (!ctx || playing) return;
        playing = true; step = 0; nextT = ctx.currentTime + .3;
        timer = setInterval(pump, 90);
      },
      setMood(m, raining) {
        wantMood = m;
        if (rainGain) rainGain.gain.setTargetAtTime(raining ? .13 : 0, ctx.currentTime, 1.2);
      },
      suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
      resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
      till()    { noise(.16, .5, 420, 'lowpass', 0, 200); tone(95, .12, 'triangle', .25, -40); },
      water()   { noise(.35, .22, 2200, 'bandpass', 0, 3400); },
      plant()   { tone(420, .1, 'sine', .22, 200); tone(640, .12, 'sine', .15, 100, .06); },
      harvest() { tone(520, .1, 'triangle', .22); tone(780, .14, 'triangle', .22, 0, .08); },
      coin()    { tone(1046, .09, 'square', .1); tone(1568, .22, 'square', .1, 0, .08); },
      rock()    { noise(.1, .6, 1800, 'highpass'); tone(150, .14, 'square', .15, -60); },
      pop()     { tone(300, .08, 'sine', .25, 400); },
      error()   { tone(160, .2, 'sawtooth', .13, -50); },
      buy()     { tone(660, .08, 'triangle', .2); tone(990, .16, 'triangle', .2, 0, .07); },
      cast()    { noise(.2, .22, 1800, 'bandpass', 0, 2600); tone(520, .14, 'sine', .14, -260); },
      splash()  { noise(.32, .3, 900, 'lowpass', 0, 1800); tone(280, .16, 'sine', .12, -90); },
      bite()    { tone(880, .08, 'square', .12); tone(1175, .1, 'square', .12, 0, .09); },
      reel()    { noise(.55, .2, 3000, 'highpass', 0, 5200); },
      catchfish() { tone(523, .1, 'triangle', .2); tone(659, .1, 'triangle', .2, 0, .09); tone(988, .24, 'triangle', .22, 0, .18); },
      sleep()   { [523, 659, 784, 1046].forEach((f, i) => tone(f, .5, 'sine', .15, 0, i * .18)); },
      level()   { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .3, 'triangle', .18, 0, i * .1)); },
      chirp()   { const f = rnd(2400, 3600); tone(f, .07, 'sine', .06, 500); tone(f + 300, .07, 'sine', .06, 500, .1); if (Math.random() < .5) tone(f + 500, .06, 'sine', .05, 300, .2); },
      call(kind, v = 1) {      // o canto de cada pássaro da mata (v = volume pela distância)
        const q = Math.max(.15, v);
        switch (kind) {
          case 'tucano': tone(820, .14, 'sawtooth', .045 * q, -160); tone(760, .14, 'sawtooth', .045 * q, -160, .22); tone(800, .14, 'sawtooth', .04 * q, -160, .44); break;
          case 'arara': tone(560, .3, 'sawtooth', .06 * q, 200); tone(420, .24, 'sawtooth', .045 * q, -140, .06); break;
          case 'bemtevi': tone(1900, .1, 'sine', .07 * q, 200); tone(2350, .08, 'sine', .07 * q, -100, .16); tone(2700, .2, 'sine', .08 * q, 300, .28); break;
          case 'sabia': [2200, 2650, 2400, 3050, 2750, 3200].forEach((f, i) => tone(f, .09, 'sine', .05 * q, 90, i * .1)); break;
          case 'sanhaco': tone(4300, .05, 'sine', .04 * q, 300); tone(4600, .05, 'sine', .04 * q, 300, .09); tone(4200, .06, 'sine', .035 * q, 200, .18); break;
          case 'martim': [0, .07, .14, .21, .28].forEach(d => tone(1900, .04, 'square', .03 * q, 200, d)); break;
          default: tone(3400, .08, 'sine', .05 * q, -400); tone(3000, .1, 'sine', .05 * q, -200, .11);
        }
      },
      queixada(kind, v = 1) {      // o bando: grunhido, estalo de dentes (alerta), guincho (fuga) e o crocar do fruto
        const q = Math.max(.15, v);
        if (kind === 'grunt') { tone(118, .13, 'sawtooth', .06 * q, -34); tone(104, .15, 'sawtooth', .055 * q, -30, .17); noise(.1, .05 * q, 500, 'lowpass', .02, 300); }
        else if (kind === 'clack') [0, .07, .14, .22, .3, .37].forEach(d => noise(.03, .13 * q, 2600, 'highpass', d, 4200));
        else if (kind === 'born') tone(1300, .08, 'sine', .05 * q, 300);
        else if (kind === 'squeal') { tone(880, .2, 'sawtooth', .05 * q, -420); tone(700, .24, 'sawtooth', .045 * q, -300, .13); noise(.2, .05 * q, 900, 'bandpass', 0, 500); }
        else noise(.07, .05 * q, 1700, 'bandpass', 0, 900);
      },
      pantera(kind, v = 1) {      // a onça-preta: rosnado grave, rugido do bote, bebendo, mastigando, errou o bote
        const q = Math.max(.2, v);
        if (kind === 'roar') { tone(64, 1, 'sawtooth', .14 * q, 40); tone(128, .8, 'sawtooth', .07 * q, 30, .05); noise(.9, .09 * q, 500, 'lowpass'); }
        else if (kind === 'growl') { tone(78, .7, 'sawtooth', .09 * q, -18); tone(92, .6, 'square', .04 * q, -20, .05); noise(.5, .04 * q, 300, 'lowpass'); }
        else if (kind === 'drink') { noise(.12, .04 * q, 1800, 'bandpass', 0, 900); noise(.1, .035 * q, 1600, 'bandpass', .22, 800); }
        else if (kind === 'eat') { noise(.08, .07 * q, 900, 'bandpass', 0, 500); tone(120, .07, 'square', .03 * q, -40); }
        else tone(300, .25, 'sawtooth', .06 * q, -150);
      },
      jacare(kind, v = 1) {      // chiado (ar saindo), bote (estalo + baque), levou o filhote (chape) e mergulho
        const q = Math.max(.2, v);
        if (kind === 'hiss') { noise(.7, .09 * q, 3200, 'highpass', 0, 6000); tone(110, .5, 'sawtooth', .04 * q, -30); }
        else if (kind === 'snap') { noise(.08, .2 * q, 900, 'bandpass', 0, 500); tone(80, .12, 'square', .12 * q, -40); noise(.25, .1 * q, 900, 'lowpass', .05, 1800); }
        else if (kind === 'snatch') { noise(.4, .22 * q, 800, 'lowpass', 0, 2200); tone(70, .3, 'square', .14 * q, -30); }
        else noise(.3, .09 * q, 900, 'lowpass', 0, 1800);
      },
      capivara(kind, v = 1) {      // o assobio da capivara (chamado) e o guincho de susto
        const q = Math.max(.2, v);
        if (kind === 'squeak') { tone(1500, .07, 'sine', .07 * q, 500); tone(1900, .06, 'sine', .06 * q, 300, .1); }
        else if (kind === 'call') { tone(900, .14, 'sine', .06 * q, 500); tone(1200, .1, 'sine', .05 * q, 200, .16); }
        else noise(.2, .05 * q, 1200, 'lowpass', 0, 1800);
      },
      harpia(kind, v = 1) {        // o assobio agudo e descendente da harpia (chamado), o grito do mergulho, a pegada e o susto
        const q = Math.max(.2, v);
        if (kind === 'call') { tone(2300, .38, 'sine', .06 * q, -1000); tone(2100, .34, 'sine', .05 * q, -900, .46); }
        else if (kind === 'strike') { noise(.4, .08 * q, 2200, 'bandpass', 0, 3200); tone(1700, .22, 'sawtooth', .04 * q, -900, .05); }
        else if (kind === 'kill') { tone(95, .13, 'sine', .1 * q, -40); noise(.1, .07 * q, 700, 'lowpass', 0, 500); tone(1900, .1, 'square', .03 * q, -700); }
        else if (kind === 'scare') { tone(2500, .2, 'sawtooth', .045 * q, -1400); noise(.25, .05 * q, 1800, 'highpass', 0, 3000); }
        else noise(.12, .04 * q, 1500, 'bandpass', 0, 700);
      },
      preguica(kind, v = 1) {      // o "ai-ai" agudo e curtinho da preguiça (aceno, susto, filhote nascendo) e o baque de quem cai
        const q = Math.max(.2, v);
        if (kind === 'thud' || kind === 'fall') { tone(90, .12, 'sine', .1 * q, -40); noise(.1, .06 * q, 400, 'lowpass', 0, 300); }
        else { tone(1750, .11, 'sine', .055 * q, -650); tone(1500, .14, 'sine', .05 * q, -500, .15); }
      },
      esquilo(kind, v = 1) {       // o "tchac-tchac" de alarme, o roer do coquinho e as patinhas na folha seca
        const q = Math.max(.2, v);
        if (kind === 'alarme') for (let i = 0; i < 4; i++) tone(1500 - i * 60, .05, 'square', .03 * q, -500, i * .09);
        else if (kind === 'enterra') noise(.18, .05 * q, 2600, 'highpass', 0, 1800);
        else for (let i = 0; i < 5; i++) noise(.025, .06 * q, 2900, 'bandpass', i * .07, 2400);
      },
      macaco(kind, v = 1) {        // o assobio de alarme, a pedrada no coco, o coco que racha e o cacho que cai
        const q = Math.max(.2, v);
        if (kind === 'alarme') { tone(1150, .16, 'sawtooth', .04 * q, 650); tone(1300, .2, 'sawtooth', .04 * q, -500, .2); }
        else if (kind === 'toc') { tone(420, .05, 'square', .06 * q, -180); noise(.04, .14 * q, 1500, 'bandpass', 0, 900); }
        else if (kind === 'quebra') { noise(.12, .2 * q, 1900, 'bandpass', 0, 800); tone(260, .08, 'square', .05 * q, -120); }
        else if (kind === 'derruba') { noise(.3, .09 * q, 1200, 'bandpass', 0, 600); tone(110, .1, 'sine', .1 * q, -40, .25); }
        else tone(620, .09, 'sine', .035 * q, 140);
      },
      wade() { noise(.1, .04, 1500, 'bandpass', 0, 900); },
      flutter(v = 1) { noise(.2, .07 * Math.max(.2, v), 2400, 'highpass', 0, 1600); },
      step()    { noise(.05, .06, 600, 'lowpass'); },
      egg()     { tone(880, .08, 'sine', .15); tone(1175, .12, 'sine', .15, 0, .07); },
      baa(q)    { tone(330, .5, 'sawtooth', q ? .035 : .08, -70); tone(520, .38, 'sine', q ? .02 : .05, -120, .04); tone(300, .3, 'sawtooth', q ? .02 : .05, 20, .22); },
      thump()   { tone(95, .09, 'sine', .14, -40); noise(.05, .07, 320, 'lowpass'); },
      shear()   { noise(.12, .16, 3500, 'highpass', 0, 6200); noise(.12, .14, 3200, 'highpass', .13, 5800); noise(.1, .12, 3000, 'highpass', .27, 5400); },
      moo(q)    { tone(110, .75, 'sawtooth', q ? .04 : .09, -35); tone(165, .6, 'sine', q ? .03 : .07, -45, .03); },
      oink()    { noise(.12, .2, 700, 'bandpass', 0, 400); tone(190, .12, 'square', .06, -70); tone(150, .1, 'square', .05, -40, .15); noise(.1, .16, 600, 'bandpass', .15, 350); },
      bark()    { noise(.09, .3, 900, 'bandpass', 0, 500); tone(380, .1, 'square', .09, -160); tone(340, .09, 'square', .08, -140, .16); noise(.08, .25, 800, 'bandpass', .16, 400); },
      chop()    { noise(.1, .55, 1400, 'highpass'); tone(130, .13, 'square', .16, -70); noise(.14, .25, 500, 'lowpass', .02); },
      neigh()   { tone(520, .5, 'sawtooth', .07, 380); tone(900, .28, 'sawtooth', .05, -300, .35); },
      cluck()   { tone(520, .05, 'square', .04, 120); tone(430, .06, 'square', .04, -60, .07); },
      whoosh()  { noise(.18, .12, 1200, 'bandpass', 0, 400); },
    };
  })();

  /* ---------------- util UI ---------------- */
  function toast(msg, cls = '') {
    const box = $('toast');
    const small = matchMedia('(pointer:coarse), (max-width: 760px)').matches;
    while (box.children.length > (small ? 1 : 3)) box.removeChild(box.firstChild);
    const d = document.createElement('div'); d.textContent = msg; if (cls) d.className = cls;
    box.appendChild(d);
    setTimeout(() => d.classList.add('out'), small ? 1800 : 2600);
    setTimeout(() => d.remove(), small ? 2300 : 3100);
  }
  function fmt(n) { return Math.floor(n).toLocaleString('pt-BR'); }
  function cropIcon(k) { return ICONS[k]; }
  const ICONS = {};

  /* ---------------- partículas ---------------- */
  // `y` é da tela: mistura o lugar no chão e a altura. Quem cria a partícula diz quanto desse y é ALTURA (`h`), e `alto` é a altura a mais no 3D, onde as copas são maiores. O 2D não lê nada disso; o r3d/efeitos.js, sim
  const nasce = (p, h = 0, alto = 0) => { p.y0 = p.y; p.h = h; p.alto = alto; parts.push(p); return p; };
  function burst(x, y, n, cols, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + rndFx(-.8, .8) : rndFx(0, 6.283), sp = rndFx(o.min || 30, o.max || 110);
      nasce({ k: o.kind || 'dot', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 40), g: o.g === undefined ? 380 : o.g,
        life: 0, max: rndFx(.35, .7) * (o.life || 1), r: rndFx(o.r0 || 2, o.r1 || 4), c: cols[Math.floor(acasoFx() * cols.length)], rot: rndFx(0, 6) }, o.h, o.alto);
    }
  }
  function ring(x, y, c, r, grow, max) { parts.push({ k: 'ring', x, y, vx: 0, vy: 0, g: 0, life: 0, max, r, grow, c }); }
  function bump(el) { if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function floatText(x, y, text, color = '#ffe680', h = 0) {
    return nasce({ k: 'text', x, y, vx: 0, vy: -38, g: 0, life: 0, max: 1.3, text, c: color }, h);
  }
  function fly(x, y, canvasImg, h = 0) {
    nasce({ k: 'fly', x, y, sx: x, sy: y, life: 0, max: .65, img: canvasImg, vx: 0, vy: 0, g: 0, bend: rnd(-60, 60) }, h);
  }

  /* ---------------- salvar / carregar ---------------- */
  // Grava o jogo. Devolve { ok: true } ou { ok: false, error }. Em falha (cota cheia, modo privado, storage bloqueado)
  // avisa o jogador: o autosave avisa uma vez e repete no máximo a cada 60 s; o botão "Salvar" (manual) sempre avisa.
  let saveFailing = false, lastSaveWarn = -1e9;
  const isQuotaError = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  function saveErrorText(e) {
    return isQuotaError(e) ? 'Sem espaço no navegador para salvar! Libere espaço (dados do site) — o progresso NÃO está sendo salvo.'
      : 'O navegador não deixou salvar (modo privado ou dados do site bloqueados) — o progresso NÃO está sendo salvo.';
  }
  // `pt`/`pk` das plantas são só da animação de brotar/crescer (dependem de `time`, que reinicia a cada sessão): não vão para o save.
  // Devolve uma cópia — o estado vivo mantém `pt`/`pk` até o render terminar a animação.
  const TRANSIENT_CROP_KEYS = ['pt', 'pk'];
  function persistentCrops(crops) {
    const out = {};
    for (const k in crops) { const c = Object.assign({}, crops[k]); for (const f of TRANSIENT_CROP_KEYS) delete c[f]; out[k] = c; }
    return out;
  }
  /* R2 — aba velha NÃO sobrescreve aba nova: a lógica (rev, aba velha, save apagado por outra aba) mora no SaveManager (save.js).
     Aqui ficam só a INTERFACE: o aviso (modal "outra aba") e os toasts. O que o SaveManager precisa do jogo para gravar entra por configure(), mais abaixo. */
  let staleShown = false, eraseForced = false;
  function save(manual) {
    if (!S) return { ok: false, error: new Error('nenhum jogo em andamento') };
    const r = SaveManager.save(S);
    if (r.ok) { lastSaveAt = Date.now(); if (saveFailing) { saveFailing = false; toast('Salvamento restabelecido ✓', 'good'); } setSaveState('ok'); return r; }
    if (r.error && r.error.name === 'Conflict') {          // outra aba salvou (ou apagou) depois: esta aba não grava mais (nem em pagehide/visibilitychange)
      setSaveState('stale');
      if (manual === true) toast('⚠ Este jogo foi salvo em outra aba — esta aba não salva mais.', 'bad');
      return r;
    }
    if (r.error && r.error.name === 'LockLost') {          // 2c: outra aba está com o bloqueio de jogo (a tela "assumiu o jogo" já explica); esta aba não grava
      setSaveState('locked');
      if (manual === true) toast('⚠ Outra aba está com o jogo — esta aba não salva.', 'bad');
      return r;
    }
    if (r.error && r.error.name === 'FutureSchema') {      // o slot tem um save de versão MAIS NOVA: nunca é sobrescrito
      setSaveState('future');
      if (manual === true || time - lastSaveWarn > 60) { lastSaveWarn = time; toast('⚠ Este jogo está salvo numa versão mais nova — esta aba não vai sobrescrevê-lo. Atualize a página (Ctrl+F5).', 'bad'); Snd.error(); }
      return r;
    }
    saveFailing = true; setSaveState('fail', saveErrorText(r.error));
    if (manual === true || time - lastSaveWarn > 60) { lastSaveWarn = time; toast('⚠ ' + saveErrorText(r.error), 'bad'); Snd.error(); }
    return r;
  }
  /* ---- indicador de salvamento e faixa de aviso (Fase 2b) ----
     Um único estado diz o que o jogador precisa saber: ok (✓) · fail (não está salvando: vermelho + faixa "exporte agora") · stale (outra aba salvou) ·
     future (save de versão mais nova) · locked (outra aba está com o jogo). Só `fail` abre a faixa; "Dispensar" a esconde até o salvamento voltar e falhar de novo. */
  let saveState = 'ok', lastSaveAt = 0, bannerDismissed = false, lastExportAt = 0, durState = null;
  const clockOf = ms => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const SAVE_STATES = {
    ok: { ind: 'ok', tip: () => lastSaveAt ? 'Jogo salvo às ' + clockOf(lastSaveAt) : 'Salvamento ativo' },
    fail: { ind: 'bad', tip: d => d + ' Clique para abrir o menu e exportar o jogo.' },
    stale: { ind: 'warn', tip: () => 'Este jogo foi salvo em outra aba — esta aba não salva.' },
    future: { ind: 'warn', tip: () => 'Este jogo está salvo numa versão mais nova — esta aba não o sobrescreve.' },
    locked: { ind: 'bad', tip: () => 'Outra aba está com o jogo — esta aba não salva.' },
  };
  function showBanner(kind, msg) {
    const b = $('saveBanner'); b.dataset.kind = kind; b.classList.toggle('tip', kind === 'tip'); $('sbExport').classList.toggle('hidden', kind === 'visual');      // o aviso do visual 3D não tem a ver com exportar
    $('sbMsg').textContent = msg; $('sbExport').textContent = kind === 'tip' ? 'Exportar' : 'Exportar agora'; b.classList.remove('hidden');
  }
  function hideBanner(kind) { const b = $('saveBanner'); if (!kind || b.dataset.kind === kind) { b.classList.add('hidden'); delete b.dataset.kind; } }
  function setSaveState(st, detail) {
    const def = SAVE_STATES[st], was = saveState, el = $('saveInd'), tip = def.tip(detail); saveState = st;
    el.dataset.state = def.ind; el.title = tip; el.setAttribute('aria-label', 'Salvamento: ' + tip);
    if (st === 'fail') { if (was !== 'fail') bannerDismissed = false; if (!bannerDismissed) showBanner('fail', '⚠ ' + detail + ' Exporte o jogo para não perdê-lo.'); }
    else hideBanner('fail');
  }
  // baixa o jogo EM MEMÓRIA (o que o jogador vê), mesmo se esta aba não puder gravar (aba velha, sem espaço): é também a saída de emergência
  function exportCurrent() {
    try { const fn = saveFileName(); downloadText(fn, SaveManager.exportText(S)); lastExportAt = Date.now(); toast('Jogo exportado: ' + fn, 'good'); return true; }
    catch (e) { console.error(e); toast('⚠ Não foi possível exportar o jogo.', 'bad'); return false; }
  }
  // metas são os melhores momentos para lembrar de um backup (o jogador acabou de conquistar algo); não insiste se acabou de exportar ou se há um aviso de falha
  function suggestBackup(gl) {
    if (Date.now() - lastExportAt < 600000) return;
    setTimeout(() => {
      if (!running || saveState === 'fail' || $('saveBanner').dataset.kind === 'fail') return;
      showBanner('tip', '💾 Meta de ' + fmt(gl.at) + ' ◎ atingida! Que tal guardar um backup do seu jogo? Ele protege contra a limpeza do navegador e leva o jogo para outro aparelho.');
    }, 3500);
  }
  $('sbExport').addEventListener('click', () => { if (running && exportCurrent() && $('saveBanner').dataset.kind === 'tip') hideBanner('tip'); });
  $('sbClose').addEventListener('click', () => { if ($('saveBanner').dataset.kind === 'fail') bannerDismissed = true; hideBanner(); });
  $('saveInd').addEventListener('click', () => { if (running && !modalOpen) openMenu(); });
  // `navigator.storage.persist()`: só depois da 1ª interação (o Firefox pergunta ao jogador; no Chrome decide sozinho). O menu mostra o resultado.
  function durabilityText() {
    if (!durState) return '';
    if (!durState.supported) return '💾 Este navegador não informa se protege os dados do site: exporte um backup de vez em quando (Exportar).';
    if (durState.persisted) return '🔒 Armazenamento protegido: o navegador não apaga o jogo sozinho para liberar espaço.';
    return '⚠ O navegador pode apagar os dados do site se faltar espaço (no iPhone, também depois de ~7 dias sem abrir). Guarde um backup com Exportar.';
  }
  function askPersist() { return SaveManager.durability.request().then(r => { durState = r; return r; }); }

  /* ---- bloqueio de jogo: só UMA aba joga (Web Locks, Fase 2c; a lógica mora em SaveManager.playLock, no save.js) ----
     Aqui fica a INTERFACE. A aba sem o bloqueio nunca grava (SaveManager.fence). Três situações, uma tela (#lockOverlay):
       blocked  esta aba acabou de abrir e outra já joga → "Assumir aqui" (a outra salva e para) ou esperar a outra fechar (entra sozinho)
       yield    outra aba pediu o jogo: esta SALVOU e parou
       lost     outra aba tomou o jogo sem esperar (esta não respondeu): esta parou de salvar; oferece baixar o que está na memória */
  const LOCK_TEXT = {
    blocked: ['⚠ O FAZENDA LAS já está aberto em outra aba', 'Só uma aba joga por vez — senão os dois jogos se sobrescreveriam. Feche a outra aba (esta entra sozinha) ou clique em "Assumir aqui": a outra aba salva o jogo e para.'],
    yield: ['O jogo foi aberto em outra aba', 'Esta aba salvou o seu jogo e parou, para não sobrescrever a outra. Para jogar aqui de novo, recarregue a página e use "Assumir aqui".'],
    lost: ['Outra aba assumiu o jogo', 'Outra aba pediu o jogo e esta não respondeu a tempo, então ela passou a ser a que joga. Esta aba parou de salvar — o que você fez depois do último salvamento automático pode não estar no jogo salvo.'],
  };
  function showLock(kind, o = {}) {
    $('lkTitle').textContent = LOCK_TEXT[kind][0];
    $('lkMsg').textContent = LOCK_TEXT[kind][1] + (kind === 'yield' && o.saveOk === false ? ' ⚠ Não foi possível salvar antes de parar: baixe o seu jogo para não perder o progresso.' : '');
    $('lkTake').classList.toggle('hidden', kind !== 'blocked'); $('lkTake').disabled = false;
    $('lkDl').classList.toggle('hidden', !(kind !== 'blocked' && S)); $('lkReload').classList.toggle('hidden', kind === 'blocked');
    $('lockOverlay').classList.remove('hidden');
  }
  // outra aba ficou com o jogo: salva (se foi cedido de boa), para tudo e mostra a tela. A cerca do SaveManager já impede qualquer gravação daqui em diante.
  function haltPlay(kind) {
    let saveOk = true;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
    if (kind === 'yield' && running && S) saveOk = save().ok;
    running = false; paused = true; Snd.suspend();
    if (S) setSaveState('locked');
    showLock(kind, { saveOk });
  }
  $('lkDl').addEventListener('click', () => { try { downloadText(saveFileName('copia'), SaveManager.exportText(S)); } catch (e) { console.error(e); $('lkMsg').textContent = '⚠ Não foi possível gerar o arquivo.'; } });
  $('lkReload').addEventListener('click', () => { running = false; location.reload(); });
  function showStaleModal() {
    staleShown = true; currentModal = 'stale';
    setModal(`<h2>⚠ Jogo aberto em outra aba</h2><p>Outra aba salvou este jogo <b>depois</b> de você (ou o apagou). Para não desfazer o que ela fez, <b>esta aba parou de salvar</b>.</p>
      <div class="modalBtns"><button class="mb" data-a="stalereload">Recarregar (recomendado)</button><button class="mb alt" data-a="staleuse">Usar esta aba</button></div>
      <p><small>"Usar esta aba" guarda uma cópia do que a outra aba salvou e passa a salvar daqui.</small></p>`);
  }
  // Salva logo depois de um evento importante (compra, venda, plantio). Agrupa rajadas (ex.: plantar segurando Espaço,
  // comprar várias vezes) num único save ~0,8 s depois. Roda mesmo com o jogo pausado (a loja pausa o jogo).
  let saveTimer = 0;
  function requestSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = 0; if (running && S) { lastSave = time; save(); } }, 800);
  }
  /* R3 — limpa o estado lido: tipo errado, valor fora da faixa, estrutura quebrada e espécie desconhecida viram valores seguros em vez de
     travar o jogo. Devolve quantas CORREÇÕES foram feitas (valor presente porém inválido); chave ausente só recebe o padrão e não conta. */
  function sanitizeState(st) {
    const dflt = newState(), K = SaveManager.kit(), { bad, isObj, has, Pint, Pnum, clampInt, objOf, pairs } = K;      // ferramentas genéricas no save.js; as REGRAS abaixo são do jogo
    const tilePair = e => Number.isInteger(e[0]) && Number.isInteger(e[1]) && inb(e[0], e[1]);
    const posPair = e => Number.isFinite(e[0]) && Number.isFinite(e[1]) && e[0] >= 0 && e[1] >= MINY * TS && e[0] <= MW * TS && e[1] <= MHS * TS;

    Pint(st, 'day', 1, 1e6, 1); Pnum(st, 'gold', 0, 1e12, 100); Pnum(st, 'earned', 0, 1e12, 0); Pnum(st, 'min', DAY_START, DAY_END, DAY_START); Pnum(st, 'energy', 0, 100, 100);
    st.up = objOf(st.up, ['basket', 'can', 'boots', 'rod', 'reel'], dflt.up);
    Pint(st.up, 'basket', 0, BASKET_CAP.length - 1, 0); Pint(st.up, 'can', 0, CAN_CAP.length - 1, 0); Pint(st.up, 'boots', 0, BOOTS.length - 1, 0);
    Pnum(st, 'water', 0, CAN_CAP[st.up.can], Math.min(dflt.water, CAN_CAP[st.up.can]));
    Pint(st, 'world', 2, 3, 3);      // 2 = save do mapa antigo (46 × 34): o terreno novo ainda será povoado ao carregar
    Pint(st, 'goal', 0, GOALS.length, 0); Pint(st, 'tool', 0, TOOLS.length - 1, 0); Pint(st, 'dir', 0, 3, 0);
    if (!PROD_KEYS.includes(st.selSeed)) { bad(); st.selSeed = 'cenoura'; }
    if (typeof st.char !== 'string' || !has(CHARACTERS, st.char)) { bad(); st.char = 'fazendeiro'; }
    if (!Number.isFinite(st.px) || !Number.isFinite(st.py)) { if (st.px !== undefined || st.py !== undefined) bad(); st.px = SPAWN.x; st.py = SPAWN.y; }
    for (const k of ['eggs', 'stone', 'wood', 'milk', 'truffle', 'meat']) Pint(st, k, 0, 1e9, 0);
    if (st.laid !== 1 && st.laid !== 2) { bad(); st.laid = 1; }
    st.seeds = objOf(st.seeds, PROD_KEYS, dflt.seeds); st.harvest = objOf(st.harvest, PROD_KEYS, dflt.harvest);
    for (const k of PROD_KEYS) { Pint(st.seeds, k, 0, 1e6, dflt.seeds[k]); Pint(st.harvest, k, 0, 1e6, 0); }
    st.owned = objOf(st.owned, [...Object.keys(ANIMAL_SHOP), ...Rebanho.KINDS], dflt.owned);
    for (const k in ANIMAL_SHOP) Pint(st.owned, k, 0, ANIMAL_SHOP[k].max, 0);
    for (const k of Rebanho.KINDS) Pint(st.owned, k, 0, Rebanho.ANIMALS[k].max, 0);      // sem isso um save com 4000 porcos cria 4000 porcos
    st.stat = objOf(st.stat, Object.keys(dflt.stat), dflt.stat);
    for (const k in dflt.stat) Pint(st.stat, k, 0, 1e9, 0);
    Rebanho.sanitize(st, K);      // lã, peles, acessórios, comida e relógios (regras no rebanho.js)
    Pesca.sanitize(st, K);      // peixes, acessórios, iscas e níveis da vara/carretel (regras no pesca.js; save hostil não cria 1e9 peixes)
    // listas do dia
    st.milked = Array.isArray(st.milked) ? st.milked.slice(0, 16).map(v => !!v) : (bad(), []);
    st.meatDone = Array.isArray(st.meatDone) ? st.meatDone.slice(0, 16).map(v => v == null ? 0 : Number.isFinite(v) ? clampInt(v, 0, 0, 2) : (bad(), 0)) : (bad(), []);
    st.digs = pairs(st.digs, 8, tilePair); st.truffleList = pairs(st.truffleList, 16, posPair); st.eggList = pairs(st.eggList, 64, posPair);
    st.felled = pairs(st.felled, MW * MHT, tilePair);
    // chão: só 0 (nada), 1 (arado), 2 (molhado)
    let soilBad = false; st.soil = st.soil.map(v => (v === 0 || v === 1 || v === 2) ? v : (soilBad = true, 0)); if (soilBad) bad();
    // plantas: só espécies conhecidas, em tiles do mapa, com idade numérica (pt/pk da animação saem aqui)
    if (!isObj(st.crops)) { bad(); st.crops = {}; }
    else {
      const out = {};
      for (const k in st.crops) {
        const p = k.split(','), c = st.crops[k];
        if (p.length === 2 && /^[0-9]+$/.test(p[0]) && /^[0-9]+$/.test(p[1]) && inb(+p[0], +p[1]) && isObj(c) && CROP_KEYS.includes(c.t) && Number.isFinite(c.age) && c.age >= 0) out[k] = { t: c.t, age: Math.floor(c.age) };
        else bad();
      }
      st.crops = out;
    }
    // obstáculos: [tipo, x, y, variação, hp] (árvore frutífera: + idade, fruta, recarga). Lista inválida => regenera o mapa em vez de ficar sem nada
    const HP = { rock: 3, stump: 4, bush: 1, ftree: 6 };
    if (!Array.isArray(st.obs)) { bad(); st.obs = []; st.obsInit = false; }
    else {
      const seen = new Set(), out = [];
      for (const e of st.obs) {
        const okE = Array.isArray(e) && typeof e[0] === 'string' && has(HP, e[0]) && Number.isInteger(e[1]) && Number.isInteger(e[2]) && inb(e[1], e[2]) && !seen.has(e[1] + ',' + e[2]);
        if (!okE) { bad(); continue; }
        seen.add(e[1] + ',' + e[2]);
        const t = e[0], v = clampInt(e[3], 0, 0, 1e6), hp = Number.isFinite(e[4]) && e[4] > 0 ? Math.min(e[4], 12) : HP[t];
        if (t === 'ftree') out.push([t, e[1], e[2], v % TREE_KEYS.length, hp, clampInt(e[5], 0, 0, 999), e[6] ? 1 : 0, clampInt(e[7], 0, 0, 99)]);
        else out.push([t, e[1], e[2], t === 'rock' ? v % 2 : t === 'bush' ? v % 3 : 0, hp]);
      }
      st.obs = out; st.obsInit = !!st.obsInit;
    }
    st.rain = !!st.rain; st.won = !!st.won;
    if (!isObj(st.names)) st.names = {};
    return K.repairs();
  }
  // Regras do jogo para transformar um save lido (JÁ migrado pelo SaveManager) em estado: defaults, forma mínima e sanitização (R3).
  function hydrateState(s) {
    const state = SaveManager.deepMerge(newState(), s);      // defaults por deep merge: um campo novo em newState() (inclusive aninhado) já vale para saves antigos
    if (!Array.isArray(state.soil) || state.soil.length !== MW * MH || ![state.day, state.gold, state.min].every(Number.isFinite)) return { status: 'invalid', reason: 'shape' };
    const repaired = sanitizeState(state);      // (também descarta pt/pk de saves antigos: as plantas são reconstruídas só com t e age)
    if (s.laid === undefined) state.laid = state.min >= Animals.MIDDAY ? 2 : 1;      // save anterior às posturas de meio-dia: não repõe ovos ao carregar
    return { status: 'ok', state, repaired };
  }
  SaveManager.configure({
    hydrate: hydrateState,
    // o que vive FORA de S e precisa ir para o save (o SaveManager chama isto dentro de save(), depois da checagem de rev)
    prepare(st) {
      st.obs = obs.map(o => o.type === 'ftree' ? [o.type, o.x, o.y, o.v, o.hp, o.age, o.fruit, o.cd] : [o.type, o.x, o.y, o.v, o.hp]);
      st.eggList = eggs.map(e => [e.x, e.y]);
      st.px = P.x; st.py = P.y; st.dir = P.dir;
    },
    persist: st => Object.assign({}, st, { crops: persistentCrops(st.crops) }),      // sem pt/pk (animação); o estado vivo não muda
  });
  function downloadText(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const SAVE_PROBLEMS = {
    json: 'O arquivo do save está corrompido e não pôde ser lido.',
    crc: 'O save está danificado (a verificação de integridade falhou) e não havia uma versão anterior boa.',
    future: 'O save é de uma versão mais nova do jogo. Atualize a página (Ctrl+F5) e tente de novo — ele não foi alterado.',
    version: 'O save é de uma versão do jogo que este código não reconhece.',
    shape: 'O save está incompleto (faltam dados do mapa).',
    start: 'O save foi lido, mas o jogo não conseguiu iniciá-lo — o save não foi alterado.',
  };
  const IMPORT_PROBLEMS = {
    empty: 'O arquivo está vazio.',
    size: 'O arquivo é grande demais para ser um jogo salvo do FAZENDA LAS.',
    json: 'O arquivo não é um jogo salvo do FAZENDA LAS (ou está corrompido ou incompleto).',
    crc: 'O arquivo está danificado ou foi alterado (a verificação de integridade falhou).',
    future: 'O arquivo é de uma versão mais nova do jogo. Atualize a página (Ctrl+F5) e tente de novo.',
    version: 'O arquivo é de uma versão do jogo que este código não reconhece.',
    shape: 'O arquivo está incompleto (faltam dados do mapa).',
    lock: 'Outra aba está com o jogo: esta aba não grava.',
  };
  // fazenda-las-AAAA-MM-DD-slotN[-sufixo].json — a data é a LOCAL (toISOString seria UTC: à noite no Brasil já seria "amanhã")
  const saveFileName = (suffix, slot) => {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return 'fazenda-las-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-slot' + (slot || SaveManager.slot()) + (suffix ? '-' + suffix : '') + '.json';
  };
  // caixa "Problema com o jogo salvo" da tela inicial. found: { status:'invalid', reason, raw, backedUp, detail } ou { status:'none' } (só oferece restaurar)
  function renderSaveProblem(found, good) {
    const bad = found.status === 'invalid';
    if (!bad && !good) return;
    const sp = $('saveProblem'), ex = $('btnSpExport'), br = $('btnSpRestore');
    $('spMsg').textContent = bad ? SAVE_PROBLEMS[found.reason] + (found.detail ? ' (' + found.detail + ')' : '') + ' ' + (found.backedUp ? 'Uma cópia de segurança foi guardada neste navegador.' : 'Não foi possível guardar uma cópia neste navegador — baixe o arquivo antes de começar de novo!')
      : 'Não há jogo salvo, mas existe uma cópia de segurança.';
    ex.classList.toggle('hidden', !(bad && found.raw)); br.classList.toggle('hidden', !good);
    if (bad && found.raw) ex.onclick = () => downloadText(saveFileName('copia'), found.raw);
    if (good) {
      const label = 'Restaurar cópia (' + backupLabel(good) + ')'; let forced = false;
      br.textContent = label;
      br.onclick = () => {
        // R5: restaurar grava por cima do principal. Se ele está ilegível e NÃO tem cópia, tenta guardá-la agora; se não couber, só restaura no 2º clique
        if (bad && found.raw && !forced && !found.backedUp && !SaveManager.copies.add(found.raw, 'invalid')) {
          forced = true; br.textContent = 'Restaurar mesmo assim (o save atual será perdido)';
          $('spMsg').textContent = 'Não foi possível guardar uma cópia do save atual (ilegível) antes de restaurar. Baixe-o com "Baixar cópia" ou restaure mesmo assim — o save atual será perdido.';
          return;
        }
        if (SaveManager.copies.restore(good)) location.reload(); else $('spMsg').textContent = 'Não foi possível restaurar: o navegador bloqueou o armazenamento.';
      };
    }
    $('btnSpClose').onclick = () => sp.classList.add('hidden');
    sp.classList.remove('hidden');
  }
  const ago = iso => {      // "há 5 min" / "há 3 h" / "há 2 dias" / a data
    const ms = Date.now() - Date.parse(iso); if (!Number.isFinite(ms)) return ''; if (ms < 0) return 'agora';
    const m = Math.floor(ms / 60000); if (m < 1) return 'agora há pouco'; if (m < 60) return 'há ' + m + ' min'; const h = Math.floor(m / 60); if (h < 24) return 'há ' + h + ' h';
    const d = Math.floor(h / 24); return d < 30 ? 'há ' + d + (d === 1 ? ' dia' : ' dias') : new Date(iso).toLocaleDateString('pt-BR');
  };
  // 3 cartões de jogos salvos (tela de título). Tudo entra por textContent: o resumo vem de um arquivo que pode ser de terceiros.
  function renderSlotCards(cards, sel) {
    const box = $('slotCards'); box.textContent = '';
    for (const c of cards) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.slot = c.slot; b.setAttribute('aria-pressed', c.slot === sel ? 'true' : 'false');
      b.className = 'slotCard' + (c.slot === sel ? ' sel' : '') + (c.status === 'invalid' ? ' bad' : '') + (c.status === 'empty' ? ' empty' : '');
      const add = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = txt; b.appendChild(e); return e; };
      add('b', '', 'Jogo ' + c.slot);
      if (c.status === 'ok') {
        const sm = c.summary, ch = CHARACTERS[sm.char];
        if (ch) { const im = document.createElement('img'); im.alt = ''; im.src = ch.folder + '/' + ch.front; b.appendChild(im); }
        add('span', 'who', cleanName(sm.name, ch ? ch.defName : 'Fazendeiro'));
        add('small', '', 'Dia ' + sm.day + ' · ' + fmt(sm.gold) + ' ◎');
        add('small', '', (c.savedAt ? ago(c.savedAt) : 'data desconhecida') + (c.recovered ? ' · recuperado' : c.repaired ? ' · corrigido' : ''));
      } else if (c.status === 'invalid') { add('span', 'who', '⚠ Save ilegível'); add('small', '', 'Selecione para ver as opções'); }
      else add('span', 'who', 'Vazio');
      box.appendChild(b);
    }
  }
  const WHY_TEXT = { invalid: 'estava ilegível', repaired: 'foi corrigido ao abrir', replaced: 'foi substituído', deleted: 'foi apagado', stale: 'outra aba salvou por cima', future: 'é de uma versão mais nova', legacy: 'formato antigo' };
  const backupLabel = b => { const st = b.info.state, d = b.ts ? new Date(b.ts).toLocaleDateString('pt-BR') : 'data desconhecida'; return 'Dia ' + st.day + ' · ' + fmt(st.gold) + ' ◎ · ' + d + (WHY_TEXT[b.why] ? ' · ' + WHY_TEXT[b.why] : ''); };

  /* ---------------- jogador ---------------- */
  const P = { x: SPAWN.x, y: SPAWN.y, dir: 0, moving: false, walkT: 0, stepT: 0, wk: 0, idleT: 0, lastStep: 0 };
  const ptile = () => [Math.floor(P.x / TS), Math.floor(P.y / TS)];
  function boxBlocked(x, y) {
    const x0 = Math.floor((x - 11) / TS), x1 = Math.floor((x + 11) / TS), y0 = Math.floor((y - 9) / TS), y1 = Math.floor((y + 3) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocked(tx, ty)) return true;
    return false;
  }
  /* Onde o jogador fica se o tile (tx, ty) virar sólido (uma muda): o ponto livre mais perto em que o corpo não toca o tile, ou null.
     Sem isso, plantar com o corpo por cima da borda do tile prendia o jogador: todo passo dava em "bloqueado". */
  function saiDoTile(tx, ty) {
    const x0 = tx * TS - 11.1, x1 = (tx + 1) * TS + 11, y0 = ty * TS - 3.1, y1 = (ty + 1) * TS + 9;
    if (P.x < x0 || P.x >= x1 || P.y < y0 || P.y >= y1) return [P.x, P.y];
    return [[x0, P.y], [x1, P.y], [P.x, y0], [P.x, y1]].filter(([x, y]) => !boxBlocked(x, y)).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0] || null;
  }
  function facingTile() {
    const [tx, ty] = ptile(); return [tx + DX[P.dir], ty + DY[P.dir]];
  }
  function hoverTile() {
    if (r3d) { const q = r3d.tileEm(mouse.x, mouse.y); return q ? [Math.floor(q.x / TS), Math.floor(q.y / TS)] : [-1, -1]; }      // no céu: um tile que não existe
    return [Math.floor((mouse.x / zoom + cam.x) / TS), Math.floor((mouse.y / zoom + cam.y) / TS)];
  }
  function inReach(tx, ty) {
    const [px, py] = ptile(); return Math.abs(tx - px) <= 2 && Math.abs(ty - py) <= 2;
  }
  function targetTile() {
    if (mouseMode && mouse.on) { const [hx, hy] = hoverTile(); if (inb(hx, hy) && inReach(hx, hy)) return [hx, hy]; }
    const base = facingTile();
    return snapHarvest(base) || base;
  }
  // algo pronto para colher/ordenhar?
  function readyAt(tx, ty) {
    const it = interactAt(tx, ty); if (!it) return false;
    if (it.type === 'vaca') return !S.milked[it.ref.idx];
    if (it.type === 'porco') return !!it.ready;
    if (it.type === 'ftree') { const o = obsAt(tx, ty); return !!o && treeStage(o) === 2 && !!o.fruit; }
    return it.type === 'crop' || it.type === 'truffle' || it.type === 'dig' || it.type === 'egg';
  }
  // se o tile à frente não tem nada útil, procura um colhível ao lado ou logo atrás dele
  function snapHarvest(b) {
    const [bx, by] = b;
    if (!inb(bx, by) || interactAt(bx, by) || toolCheck(bx, by).ok) return null;
    const horiz = P.dir >= 2, px = horiz ? 0 : 1, py = horiz ? 1 : 0;
    for (const [tx, ty] of [[bx + px, by + py], [bx - px, by - py], [bx + DX[P.dir], by + DY[P.dir]]]) if (inb(tx, ty) && readyAt(tx, ty)) return [tx, ty];
    return null;
  }
  function faceTo(tx, ty) {
    const [px, py] = ptile(); const dx = tx - px, dy = ty - py;
    if (dx === 0 && dy === 0) return;
    if (Math.abs(dx) > Math.abs(dy)) P.dir = dx < 0 ? 2 : 3; else P.dir = dy < 0 ? 1 : 0;
  }

  function movePlayer(dt) {
    let ax = 0, ay = 0;
    if (!modalOpen && !paused) {
      if (keys['a'] || keys['arrowleft']) ax -= 1;
      if (keys['d'] || keys['arrowright']) ax += 1;
      if (keys['w'] || keys['arrowup']) ay -= 1;
      if (keys['s'] || keys['arrowdown']) ay += 1;
      if (stick.id !== null) { ax += stick.x; ay += stick.y; }
    }
    const m = Math.hypot(ax, ay);
    P.moving = m > .15;
    if (act && act.lock) { P.moving = false; return; }
    if (!P.moving) { P.stepT = 0; return; }
    if (keys['a'] || keys['d'] || keys['w'] || keys['s'] || keys['arrowleft'] || keys['arrowright'] || keys['arrowup'] || keys['arrowdown']) mouseMode = false;
    ax /= Math.max(1, m); ay /= Math.max(1, m);
    if (r3d) { const a = r3d.giro(), c = Math.cos(a), s = Math.sin(a), x = ax; ax = x * c + ay * s; ay = ay * c - x * s; }      // "para cima" é para longe da câmera; daqui em diante (P.dir, colisão) tudo é do mapa
    const sp = 172 * (keys['shift'] ? 1.5 : 1) * BOOTS[S.up.boots] * (S.energy <= 0 ? .65 : 1) * (Animals.isRiding() ? 1.85 : 1);
    if (Math.abs(ax) > Math.abs(ay) + .01) P.dir = ax < 0 ? 2 : 3; else if (Math.abs(ay) > Math.abs(ax) + .01) P.dir = ay < 0 ? 1 : 0;
    else if (ax !== 0 && (P.dir === 0 || P.dir === 1)) P.dir = ax < 0 ? 2 : 3;
    let nx = P.x + ax * sp * dt;
    if (!boxBlocked(nx, P.y)) P.x = nx;
    let ny = P.y + ay * sp * dt;
    if (!boxBlocked(P.x, ny)) P.y = ny;
    P.walkT += dt * (keys['shift'] ? 1.5 : 1);
    // o pé toca o chão no ponto de maior abertura das pernas (fase = pi/2 + k*pi)
    const stepK = Math.floor((P.walkT * WALK_FREQ - Math.PI / 2) / Math.PI);
    if (stepK !== P.lastStep) {
      P.lastStep = stepK; Snd.step();
      const fx = P.dir >= 2 ? (stepK % 2 ? 6 : -6) : (stepK % 2 ? 5 : -5);
      burst(P.x + fx, P.y, 3, ['#8a6a3c', '#a8895a', '#6e8f3a'], { min: 10, max: 45, up: 25, r0: 1, r1: 2.6, life: .8, dir: -Math.PI / 2 });
    }
  }

  /* ---------------- regras de ferramentas ---------------- */
  const cropAt = (x, y) => S.crops[x + ',' + y] || null;
  const cropStage = c => { const d = CROPS[c.t].days; return c.age >= d ? 4 : Math.floor(c.age / d * 4); };
  const basketUsed = () => PROD_KEYS.reduce((a, k) => a + S.harvest[k], 0);
  const basketCap = () => BASKET_CAP[S.up.basket];
  const canMax = () => CAN_CAP[S.up.can];

  function interactAt(tx, ty) {
    if (!inb(tx, ty)) return null;
    const an = Animals.at(tx, ty, S); if (an) return an;
    const ws = Animals.workshopAt(tx, ty, S); if (ws) return ws;
    if (ty === 4 && tx >= 7 && tx <= 9) return { type: 'door', label: S.min < SLEEP_FROM ? 'Dormir só depois das 18:00' : 'E — Dormir (encerra o dia)' };
    if (inRect(STALL, tx, ty)) return { type: 'shop', label: 'E — Empório' };
    if (inRect(BIN, tx, ty)) return { type: 'bin', label: 'E — Vender tudo' };
    if (inRect(WELL, tx, ty)) return { type: 'well', label: 'E — Encher o regador' };
    if (isWater(tx, ty) || Floresta.inWater(tx, ty)) return { type: 'water', label: 'E — Encher o regador' };
    if (inRect(COOP, tx, ty)) return { type: 'coop', label: 'Galinheiro' };
    const fo = obsAt(tx, ty);
    if (fo && fo.type === 'ftree') { const sp = TREE_SP[TREE_KEYS[fo.v]]; return { type: 'ftree', label: treeStage(fo) === 2 && fo.fruit ? 'E — Colher ' + sp.fruit.toLowerCase() : sp.name + (treeStage(fo) < 2 ? ' (muda)' : '') }; }
    const c = cropAt(tx, ty); if (c && cropStage(c) === 4) return { type: 'crop', label: 'E — Colher' };
    if (eggs.some(e => Math.floor(e.x / TS) === tx && Math.floor(e.y / TS) === ty)) return { type: 'egg', label: 'E — Pegar ovo' };
    return null;
  }

  // Luvas: frutas das árvores e leite das vacas (as plantas da horta seguem em toolCheck)
  function luvasCheck(tx, ty, ob) {
    { const ac = treeGrid[idx(tx, ty)]; if (ac && ac.acuri) return { ok: false, msg: 'Os frutos da acuri são dos bichos da mata.' }; if (ac && ac.embauba) return { ok: false, msg: 'Os frutos da embaúba são dos tucanos e dos sanhaços — e a formiga Azteca mora no tronco.' }; if (ac && ac.comida) return { ok: false, msg: ac.jeriva ? 'Os coquinhos do jerivá são dos esquilos e dos macacos.' : 'As vagens do ingazeiro são dos macacos-prego.' }; }
    if (ob && ob.type === 'ftree') {
      const sp = TREE_SP[TREE_KEYS[ob.v]], st = treeStage(ob);
      if (st < 2) return { ok: false, msg: sp.name + ' ainda é uma muda (' + Math.min(ob.age, TREE_ADULT) + '/' + TREE_ADULT + ' dias)' };
      if (!ob.fruit) return { ok: false, msg: 'Sem frutas agora — volte em ' + Math.max(1, ob.cd) + ' dia(s)' };
      return basketUsed() < basketCap() ? { ok: true, k: 'pickTree' } : { ok: false, msg: 'Cesto cheio — venda na caixa' };
    }
    const an = Animals.at(tx, ty, S);
    if (an && an.type === 'vaca') return S.milked[an.ref.idx] ? { ok: false, msg: 'Essa vaca já foi ordenhada hoje. Volte amanhã!' } : { ok: true, k: 'milk' };
    if (an && an.type === 'porco' && an.ready) return { ok: true, k: 'meat' };       // sem carne: cai no carinho (E)
    return null;
  }

  function toolCheck(tx, ty) {
    if (!inb(tx, ty)) return { ok: false };
    const id = TOOLS[S.tool].id, i = idx(tx, ty), ob = obsAt(tx, ty), c = cropAt(tx, ty);
    switch (id) {
      case 'forcado':
        if (Floresta.inWild(tx, ty) && !ob && !treeGrid[i]) return { ok: false, msg: 'A mata é selvagem: o solo aqui não se ara.' };
        if (ob) return ob.type === 'bush' ? { ok: true, k: 'weed' } : { ok: false, msg: ob.type === 'ftree' ? 'Use o machado (6)' : 'Use a picareta (5)' };
        if (treeGrid[i]) return { ok: false, msg: 'Use o machado (6)' };
        if (solid[i] || isPath(tx, ty) || onDock(tx, ty)) return { ok: false };
        return S.soil[i] === 0 ? { ok: true, k: 'till' } : { ok: false };
      case 'regador':
        if (isWater(tx, ty) || Floresta.inWater(tx, ty) || inRect(WELL, tx, ty)) return { ok: true, k: 'refill' };      // (o córrego da mata também enche o regador)
        if (S.soil[i] === 1) return S.water > 0 ? { ok: true, k: 'water' } : { ok: false, msg: 'Regador vazio — encha no poço ou na lagoa' };
        return { ok: false };
      case 'sementes':
        if (isTreeKey(S.selSeed)) {            // muda de árvore: vai em terra livre (sem arar)
          if (S.seeds[S.selSeed] <= 0) return { ok: false, msg: 'Sem ' + seedName(S.selSeed) + ' — compre no empório' };
          if (ob || solid[i] || c || isPath(tx, ty) || isWater(tx, ty) || onDock(tx, ty) || S.soil[i] !== 0 || Animals.inArea(tx, ty, 0)) return { ok: false };
          { const [px, py] = ptile(); if (px === tx && py === ty) return { ok: false, msg: 'Dê um passo para o lado: a muda vai no lugar onde você está' }; }
          if (!saiDoTile(tx, ty)) return { ok: false, msg: 'Afaste-se um pouco para plantar a muda aqui' };
          return { ok: true, k: 'plantTree' };
        }
        if (S.soil[i] > 0 && !c) return S.seeds[S.selSeed] > 0 ? { ok: true, k: 'plant' } : { ok: false, msg: 'Sem ' + seedName(S.selSeed) + ' — compre no empório' };
        return { ok: false };
      case 'luvas':
        { const lk = luvasCheck(tx, ty, ob); if (lk) return lk; }
        if (c) return cropStage(c) === 4 ? (basketUsed() < basketCap() ? { ok: true, k: 'harvest' } : { ok: false, msg: 'Cesto cheio — venda na caixa' }) : { ok: false, msg: 'Ainda não está madura' };
        return { ok: false };
      case 'picareta':
        if (ob && (ob.type === 'rock' || ob.type === 'stump')) return { ok: true, k: 'mine' };
        return { ok: false };
      case 'machado':
        if (ob && ob.type === 'ftree') return { ok: true, k: 'chop' };
        if (treeGrid[i] && treeGrid[i].acuri) return { ok: false, msg: 'A palmeira acuri alimenta os bichos da mata: deixe-a em pé.' };
        if (treeGrid[i] && treeGrid[i].embauba) return { ok: false, msg: 'A embaúba é casa das formigas e comida dos pássaros: deixe-a em pé.' };
        if (treeGrid[i] && treeGrid[i].comida) return { ok: false, msg: treeGrid[i].jeriva ? 'O jerivá alimenta esquilos e macacos: deixe-o em pé.' : 'O ingazeiro alimenta os macacos-prego: deixe-o em pé.' };
        if (treeGrid[i]) return { ok: true, k: 'chop' };
        if (ob && (ob.type === 'rock' || ob.type === 'stump')) return { ok: false, msg: 'Use a picareta (5)' };
        return { ok: false };
    }
    return { ok: false };
  }
  const COST = { weed: 1, till: 2.5, water: .7, plant: .4, plantTree: 1, harvest: .6, mine: 4, chop: 5, pickTree: .6, milk: .8, meat: .8, refill: 0, cast: 1.2 };

  /* ---------------- pesca ---------------- */
  // ponto "bem dentro da água": o ponto e os 4 vizinhos próximos são água (peixe e boia não ficam colados na margem nem na doca)
  const deepWater = (x, y) => { const w = (px, py) => isWater(Math.floor(px / TS), Math.floor(py / TS)); return w(x, y) && w(x + 12, y) && w(x - 12, y) && w(x, y + 10) && w(x, y - 10); };
  function initLake() {
    cast = null;
    lake = Pesca.createLake({ inWater: deepWater, rnd: Math.random, bounds: { x0: (POND.cx - POND.rx) * TS, y0: (POND.cy - POND.ry) * TS, x1: (POND.cx + POND.rx) * TS, y1: (POND.cy + POND.ry) * TS } });
    lake.restock(Pesca.LAKE_TARGET);
  }
  function cancelCast() { if (cast) { Pesca.cancel(cast); cast = null; } }
  function fishStart(tx, ty) {
    if (castCd > 0 || !lake) return;
    const f = Pesca.fx(S);
    if (!f.canFish) { toast('Compre uma vara no empório (aba Pesca) para pescar 🎣', 'bad'); Snd.error(); return; }
    if (!isWater(tx, ty)) { toast('Fique de frente para a água do lago (a doca ajuda) e use a vara 🎣', 'bad'); Snd.error(); return; }
    const cost = COST.cast * f.energyMul;
    if (S.energy < cost) { toast('Sem energia para pescar! Coma um peixe (F) ou uma torta no empório.', 'bad'); Snd.error(); return; }
    // onde a boia cai: segue na direção do olhar, até o alcance (maior na doca), sempre em água funda
    const reach = (onDock(Math.floor(P.x / TS), Math.floor(P.y / TS)) ? 4.4 : 2.6) * TS, ox = (tx + .5) * TS, oy = (ty + .5) * TS;
    let bx = ox, by = oy;
    for (let d = 16; d <= reach; d += 16) { const nx = ox + DX[P.dir] * d, ny = oy + DY[P.dir] * d; if (!deepWater(nx, ny)) break; bx = nx; by = ny; }
    const c = Pesca.startCast(S, lake, bx + rnd(-6, 6), by + rnd(-6, 6), Math.random, Pesca.activity(S));
    if (c.error) { toast(c.error, 'bad'); Snd.error(); return; }
    S.energy = Math.max(0, S.energy - cost); c.ox = P.x; c.oy = P.y; cast = c; Snd.cast();
    if (c.baitUsed && S.bait[c.baitUsed] === 0) toast('Acabaram as iscas ' + (c.baitUsed === 'viva' ? 'vivas' : 'de cera') + ' — compre mais no empório.');
  }
  function fishPress() {                       // espaço / clique / E com a linha na água: fisga (ou recolhe, se for cedo demais). Devolve true se havia lançamento.
    if (!cast) return false;
    const r = Pesca.press(cast);
    if (r === 'hook') Snd.reel(); else if (r === 'cancel') { cast = null; castCd = .3; toast('Você recolheu a linha. Espere a boia afundar (aparece um "!").'); Snd.pop(); }
    return true;
  }
  function fishEvent(e) {
    const c = cast;
    if (e === 'splash') { Snd.splash(); parts.push({ k: 'ring', x: c.bx, y: c.by, r: 4, grow: 30, life: 0, max: .8, c: '#ffffff' }); }
    else if (e === 'bite') Snd.bite();
    else if (e === 'nothing') toast('Nada mordeu por aqui. Os peixes aparecem na água: tente outro ponto do lago (da doca você alcança mais longe).');
    else if (e === 'escaped') { toast('Tarde demais — o peixe escapou! Aperte assim que a boia afundar (aparece um "!").', 'bad'); Snd.error(); }
    else if (e === 'lost') { toast('O peixe se soltou da linha! Um carretel melhor ou um puçá ajudam.', 'bad'); Snd.error(); }
    else if (e === 'caught') {
      const sp = c.fish.sp, F = Pesca.FISH[sp];
      S.fish[sp]++; S.stat.fish++; Snd.catchfish();
      toast('🐟 ' + F.name + ' pescado! Vale ' + Pesca.sellPrice(S, sp) + ' ◎ — venda na caixa ou coma (F).', 'good');
      parts.push({ k: 'catch', sx: c.bx, sy: c.by, sp, life: 0, max: .7 }); floatText(P.x, P.y - 100, '+1 ' + F.name, '#bfe9ff', 100); requestSave();
    }
  }
  function fishUpdate(dt) {
    if (castCd > 0) castCd -= dt;
    if (!cast) return;
    if (TOOLS[S.tool].id !== 'vara' || modalOpen || sleeping || Animals.isRiding() || Math.hypot(P.x - cast.ox, P.y - cast.oy) > 46) { cancelCast(); return; }      // trocar de ferramenta ou sair do lugar recolhe a linha
    for (const e of Pesca.update(cast, dt, { S, lake, rnd: Math.random, activity: Pesca.activity(S) })) fishEvent(e);
    if (cast && cast.phase === 'done') { cast = null; castCd = .35; }
  }
  // comer peixe: cada espécie devolve energia (a multiferramenta dá +25%); o peixe sai do cesto de pesca
  function openEatFish() {
    if (!S || modalOpen || sleeping) return;
    currentModal = 'eatfish';
    const rows = Pesca.FISH_KEYS.filter(k => S.fish[k] > 0).map(k => {
      const F = Pesca.FISH[k], gain = Pesca.eatGain(S, k);
      return `<div class="item"><img src="${Pesca.spriteUrl(k)}"><div class="txt"><b>${F.name} <small>(${S.fish[k]})</small></b><small>Recupera ${gain} de energia · ou vende por ${Pesca.sellPrice(S, k)} ◎</small></div>
        <div class="btns"><button class="mb" data-a="eatfish" data-k="${k}" ${S.energy >= 100 ? 'disabled' : ''}>Comer</button></div></div>`;
    }).join('');
    setModal(`<h2>🍽 Comer peixe</h2><p>Energia: <b>${Math.ceil(S.energy)}/100</b>. O peixe é assado na hora. Também dá para vendê-lo na caixa de vendas.</p>
      ${rows || '<p><small>Você não tem peixes. Compre uma vara no empório (aba Pesca) e pesque no lago.</small></p>'}
      <div class="modalBtns"><button class="mb alt" data-a="close">Fechar</button></div>`);
  }
  // aba "Pesca" do empório: varas, carretéis, iscas e acessórios (o que cada um faz está na descrição; tudo vem de Pesca.GEAR)
  /* ---------------- aba Rebanho da loja e oficina (Fase 6 do plano das ovelhas) ---------------- */
  function rebanhoShopHtml() {
    const fx = Rebanho.fx(S), why = c => !c.ok && c.why !== 'ouro insuficiente' ? '<small class="why">' + c.why + '</small>' : '';
    let html = `<p>Ovelhas dão <b>lã</b> (tosquie com <b>E</b>; precisa da tesoura) e coelhos dão <b>carne</b> e <b>pele</b>. Tudo vende na caixa de vendas. Cesto de lã: <b>${S.reb.wool}/${fx.woolCap}</b>.</p><h3>Animais</h3>`;
    for (const k of Rebanho.KINDS) {
      const a = Rebanho.ANIMALS[k], have = S.owned[k] | 0, c = Rebanho.canBuyAnimal(S, k);
      html += `<div class="item"><img src="${Rebanho.iconUrl(k)}"><div class="txt"><b>${a.name} <small>(${have}/${a.max})</small></b><small>${a.info}</small></div>
        <div class="btns">${have >= a.max ? '<small>no limite</small>' : `<button class="mb" data-a="rebanimal" data-k="${k}" ${c.ok ? '' : 'disabled'} title="${c.ok ? '' : c.why}">${a.cost} ◎</button>${why(c)}`}</div></div>`;
    }
    let group = '';
    for (const g of Rebanho.GEAR) {
      if (g.group !== group) { group = g.group; html += `<h3>${group}</h3>`; }
      const c = Rebanho.canBuy(S, g.id), o = Rebanho.offer(S, g.id), owned = g.kind === 'once' && !!S.reb.gear[g.id], full = g.kind === 'count' && (S.reb[g.key] | 0) >= g.max;
      const have = g.kind === 'count' ? ` <small>(${S.reb[g.key] | 0}/${g.max})</small>` : g.kind === 'feed' ? ` <small>(você tem ${S.reb.feed[g.id] | 0}/${Rebanho.FEED_CAP})</small>` : '';
      let btn = owned ? '<small>✓ comprado</small>' : full ? '<small>no limite</small>' : `<button class="mb" data-a="reb" data-k="${g.id}" ${c.ok ? '' : 'disabled'} title="${c.ok ? '' : c.why}">${o.cost} ◎</button>${why(c)}`;
      if (g.id === 'racao') { const cc = Rebanho.canBuy(S, 'racao', { ignoreGold: true }), has = S.harvest.cenoura | 0; btn += ` <button class="mb alt" data-a="rebcarrot" data-k="racao" ${cc.ok && has >= o.n ? '' : 'disabled'} title="Gasta ${o.n} ${o.n === 1 ? 'cenoura colhida' : 'cenouras colhidas'} (você tem ${has})">${o.n} 🥕</button>`; }
      html += `<div class="item"><img src="${Rebanho.spriteUrl(g.img)}"><div class="txt"><b>${o.name}${have}</b><small>${g.info}</small></div><div class="btns">${btn}</div></div>`;
    }
    return html;
  }
  function openWorkshop() {
    currentModal = 'workshop';
    const rows = Rebanho.RECIPES.map(r => {
      const c = Rebanho.canCraft(S, r.id), k = Object.keys(r.give)[0], P = Rebanho.PRODUCTS[k], have = Object.keys(r.take).map(t => (t === 'milk' ? 'leite' : Rebanho.PRODUCTS[t].name.toLowerCase()) + ' ' + (t === 'milk' ? S.milk | 0 : S.reb[t] | 0)).join(', ');
      return `<div class="item"><img src="${Rebanho.spriteUrl(P.img)}"><div class="txt"><b>${r.name} <small>(${r.info})</small></b><small>Vale ${P.price} ◎ · você tem: ${have}</small></div>
        <div class="btns"><button class="mb" data-a="craft" data-k="${r.id}" ${c.ok ? '' : 'disabled'} title="${c.ok ? '' : c.why}">Fazer</button>${!c.ok ? '<small class="why">' + c.why + '</small>' : ''}</div></div>`;
    }).join('');
    setModal(`<h2>🧶 Oficina</h2><p>Transforme o que a fazenda produz em itens mais valiosos. É instantâneo; venda o resultado na caixa de vendas.</p>${rows}<div class="modalBtns"><button class="mb alt" data-a="close">Fechar (Esc)</button></div>`);
  }

  function fishShopHtml() {
    const fx = Pesca.fx(S); let html = '', group = '';
    html += `<p>Pesque no lago (de preferência da doca): os peixes <b>vendem</b> na caixa de vendas ou <b>alimentam</b> você (F). Cesto de pesca: <b>${Pesca.fishCount(S)}/${fx.capacity}</b> · iscas: ${S.bait.cera} de cera, ${S.bait.viva} vivas.</p>`;
    for (const g of Pesca.GEAR) {
      if (g.group !== group) { group = g.group; html += `<h3>${group}</h3>`; }
      const c = Pesca.canBuy(S, g.id), o = Pesca.offer(S, g.id), owned = g.kind === 'level' ? (S.up[g.key] | 0) >= g.lvl : g.kind === 'once' ? !!S.gear[g.id] : false;
      const have = g.kind === 'bait' ? ' <small>(você tem ' + (S.bait[g.id] | 0) + '/' + fx.baitCap + ')</small>' : '';
      const btn = owned ? '<small>✓ comprado</small>' : `<button class="mb" data-a="gear" data-k="${g.id}" ${c.ok ? '' : 'disabled'} title="${c.ok ? '' : c.why}">${o.cost} ◎</button>${!c.ok && c.why !== 'ouro insuficiente' ? '<small class="why">' + c.why + '</small>' : ''}`;
      html += `<div class="item"><img src="${Pesca.spriteUrl(g.img)}"><div class="txt"><b>${o.name}${have}</b><small>${g.info}</small></div><div class="btns">${btn}</div></div>`;
    }
    return html;
  }

  let avisado = false;      // segurando o espaço, o mesmo "não dá" é dito uma vez só, e não a cada quadro. Um novo aperto ou uma ação que deu certo libera o aviso
  function recusa(msg, auto) { if (auto && avisado) return; avisado = true; toast(msg, 'bad'); Snd.error(); }
  function useTool(tx, ty, fromMouse, auto) {
    if (act || modalOpen || paused) return;
    if (!auto) avisado = false;
    if (fromMouse) faceTo(tx, ty);
    if (TOOLS[S.tool].id === 'vara' && !Animals.isRiding()) { if (!auto) { if (!fishPress()) fishStart(tx, ty); } return; }      // a vara: 1º aperto lança, o seguinte fisga (segurar o espaço não repete)
    let it = interactAt(tx, ty);
    const id = TOOLS[S.tool].id;
    if (it && it.type === 'cachorro' && toolCheck(tx, ty).ok) it = null;   // a ferramenta tem prioridade sobre o carinho (E ainda faz carinho)
    if (Animals.isRiding()) {            // montado: só interage (loja, caixa, poço...)
      if (auto) return;
      if (it) interact(tx, ty); else { toast('Desmonte (E) para usar as ferramentas', 'bad'); Snd.error(); }
      return;
    }
    const toolOwns = (id === 'machado' && it && it.type === 'ftree') || (id === 'luvas' && it && (it.type === 'ftree' || it.type === 'vaca' || (it.type === 'porco' && it.ready)));   // a ferramenta age em vez do atalho (E)
    if (auto && it && it.type !== 'crop' && it.type !== 'egg' && !toolOwns) return;
    if (it && it.type !== 'crop' && it.type !== 'egg' && !toolOwns && !(id === 'regador' && (it.type === 'water' || it.type === 'well'))) { interact(tx, ty); return; }
    const chk = toolCheck(tx, ty);
    if (!chk.ok) {
      if (chk.msg) recusa(chk.msg, auto);
      else if (it) { if (auto && it.type === 'crop' && basketUsed() >= basketCap()) { if (avisado) return; avisado = true; } interact(tx, ty); }      // (planta madura com o cesto cheio: também avisa uma vez)
      return;
    }
    if (S.energy < COST[chk.k]) { recusa('Sem energia! Coma uma torta no empório ou espere as 18:00 para dormir.', auto); return; }
    avisado = false;
    const dur = id === 'picareta' ? .42 : id === 'machado' ? .45 : id === 'forcado' ? .4 : id === 'regador' ? .45 : chk.k === 'milk' || chk.k === 'meat' ? .85 : chk.k === 'pickTree' ? .5 : .3;
    act = { tool: id, k: chk.k, tx, ty, t: 0, dur, applied: false, lock: true };
    if (chk.k === 'milk') {                       // a vaca fica parada durante a ordenha
      const an = Animals.at(tx, ty, S); if (an && an.ref) { an.ref.moving = false; an.ref.wait = 4; act.cow = an.ref; }
    }
    if (chk.k === 'meat') {                       // o porco fica parado enquanto você pega a carne
      const an = Animals.at(tx, ty, S); if (an && an.ref) { an.ref.moving = false; an.ref.wait = 4; act.pig = an.ref; }
    }
  }

  function applyAct(a) {
    const { tx, ty, k } = a, i = idx(tx, ty), cx = (tx + .5) * TS, cy = (ty + .5) * TS;
    S.energy = Math.max(0, S.energy - (COST[k] || 0));
    switch (k) {
      case 'weed': {
        const o = obsAt(tx, ty); if (!o) return;
        removeObs(o); Snd.pop();
        burst(cx, cy, 14, ['#5fae3a', '#8ad44f', '#3f8a2a'], { kind: 'leaf', min: 40, max: 120, up: 80, r0: 2, r1: 4 });
        if (Math.random() < .2) { const s = pick(CROP_KEYS.slice(0, S.goal >= 1 ? 2 : 1)); S.seeds[s]++; floatText(cx, cy - 20, '+1 semente de ' + CROPS[s].name.toLowerCase(), '#bff08a', 20); }
        break;
      }
      case 'till':
        S.soil[i] = S.rain ? 2 : 1; S.stat.till++;      // na chuva a terra já nasce molhada
        Snd.till(); tileFx.set(i, { t: time, k: 'till' });
        burst(cx, cy, 14, ['#6e4a2a', '#8a6038', '#4a2e18'], { min: 40, max: 120, up: 100, r0: 2, r1: 4.5 });
        break;
      case 'water':
        S.soil[i] = 2; S.water = Math.max(0, S.water - 1); S.stat.water++; Snd.water(); tileFx.set(i, { t: time, k: 'water' });
        ring(cx, cy + 6, '#cfeeff', 4, 22, .6);
        burst(cx, cy - 8, 14, ['#8fd8ff', '#bfe9ff', '#5fb0e8'], { h: 8, min: 20, max: 80, up: 60, r0: 1.5, r1: 3 });
        break;
      case 'refill':
        S.water = canMax(); Snd.water(); ring(cx, cy, '#e6f6ff', 6, 34, .9); ring(cx, cy, '#cfeeff', 2, 22, .7);
        burst(cx, cy, 16, ['#8fd8ff', '#bfe9ff', '#ffffff'], { min: 30, max: 100, up: 120, r0: 1.5, r1: 3.5 });
        toast('Regador cheio! (' + S.water + ')', 'good');
        break;
      case 'plant':
        S.crops[tx + ',' + ty] = { t: S.selSeed, age: 0, pt: time, pk: 'new' }; S.seeds[S.selSeed]--; S.stat.plant++; Snd.plant(); requestSave();
        burst(cx, cy, 8, ['#e9d27a', '#d9c28f', '#8a6038'], { min: 20, max: 70, up: 60, r0: 1.4, r1: 2.6 });
        break;
      case 'harvest': harvestAt(tx, ty); break;
      case 'pickTree': { const o = obsAt(tx, ty); if (o && o.type === 'ftree' && treeStage(o) === 2 && o.fruit) harvestTree(o); break; }
      case 'milk': { const cow = a.cow || (Animals.at(tx, ty, S) || {}).ref; if (cow) milkCow(cow); break; }
      case 'meat': { const pig = a.pig || (Animals.at(tx, ty, S) || {}).ref; if (pig) takeMeat(pig); break; }
      case 'plantTree': {
        const livre = saiDoTile(tx, ty); if (!livre) return; [P.x, P.y] = livre;
        const k = S.selSeed, o = addObs('ftree', tx, ty, TREE_KEYS.indexOf(k), 6, 0, 0, 0); o.pt = time;
        S.seeds[k]--; S.stat.plant++; Snd.plant(); requestSave();
        burst(cx, cy, 10, ['#6e4a2a', '#8a6038', '#5fae3a'], { min: 20, max: 80, up: 70, r0: 1.5, r1: 3 });
        break;
      }
      case 'chop': {
        const o = obsAt(tx, ty), tr = treeGrid[i];
        Snd.chop(); shakeT = .12;
        burst(cx, cy - 6, 8, ['#d9ae72', '#a77a43', '#7a4e26'], { h: 6, min: 50, max: 140, up: 110, r0: 1.6, r1: 3.6 });
        burst(cx, cy - 36, 4, ['#5fae3a', '#8ad44f'], { h: 36, alto: 150, kind: 'leaf', min: 30, max: 90, up: 40, r0: 2, r1: 3.5, life: 1.2 });
        if (o && o.type === 'ftree') {
          o.shake = .25; o.hp -= o.age < 2 ? 3 : o.age < TREE_ADULT ? 1.5 : 1;
          if (o.hp <= 0) {
            removeObs(o);
            const n = o.age < 2 ? 1 : o.age < TREE_ADULT ? 2 : 3 + (Math.random() < .5 ? 1 : 0); S.wood += n;
            fellFx(tx, ty, Art.fruitTrees[TREE_KEYS[o.v]][treeStage(o) < 2 ? treeStage(o) : (o.fruit ? 3 : 2)], n);
          }
        } else if (tr) { tr.shake = .25; if (--tr.hp <= 0) fellTree(tr); }
        break;
      }
      case 'mine': {
        const o = obsAt(tx, ty); if (!o) return;
        o.hp--; Snd.rock(); o.shake = .25; shakeT = .16;
        burst(cx, cy, 12, o.type === 'rock' ? ['#bdb9ae', '#8f8c82', '#6b6960'] : ['#d9ae72', '#a77a43', '#7a4e26'], { min: 50, max: 150, up: 120, r0: 2, r1: 4 });
        if (o.hp <= 0) {
          removeObs(o);
          if (o.type === 'rock') { const n = 1 + Math.floor(Math.random() * 2); S.stone += n; floatText(cx, cy - 24, '+' + n + ' pedra', '#d6d3c8', 24); }
          else { const n = 2; S.wood += n; floatText(cx, cy - 24, '+' + n + ' madeira', '#e0b57a', 24); }
          Snd.pop();
        }
        break;
      }
    }
  }

  function harvestAt(tx, ty) {
    const key = tx + ',' + ty, c = S.crops[key]; if (!c || cropStage(c) < 4) return;
    if (basketUsed() >= basketCap()) { toast('Cesto cheio — venda na caixa de vendas', 'bad'); Snd.error(); return; }
    delete S.crops[key];
    S.soil[idx(tx, ty)] = S.rain ? 2 : 1; S.harvest[c.t]++; S.stat.harvest++;
    Snd.harvest();
    const cx = (tx + .5) * TS, cy = (ty + .5) * TS;
    burst(cx, cy - 10, 10, ['#ffe680', '#ffffff', '#bff08a'], { h: 10, kind: 'spark', min: 30, max: 100, up: 60, r0: 1.5, r1: 3 });
    fly(cx, cy - 10, ICONS_CANVAS[c.t], 10);
    parts.push({ k: 'ghost', x: cx, y: (ty + 1) * TS - 6, vx: 0, vy: -34, g: 0, life: 0, max: .4, img: Art.crops[c.t][4] });
    P.hop = .3; bump($('bag'));
    floatText(cx, cy - 30, '+1 ' + CROPS[c.t].name, '#ffffff', 30);
  }

  function harvestTree(o) {
    const key = TREE_KEYS[o.v], sp = TREE_SP[key], free = basketCap() - basketUsed();
    if (free <= 0) { toast('Cesto cheio — venda na caixa de vendas', 'bad'); Snd.error(); return; }
    const n = Math.min(free, 2 + Math.floor(Math.random() * 3));
    S.harvest[key] += n; S.stat.harvest++; o.fruit = 0; o.cd = TREE_REGROW; o.shake = .3; P.hop = .3;
    Snd.harvest(); const cx = (o.x + .5) * TS, cy = o.y * TS;
    burst(cx, cy + 6, 12, FRUIT_COLORS[key], { h: 26, alto: 80, min: 20, max: 70, up: 30, r0: 2.4, r1: 4.2, life: 1.1 });
    fly(cx, cy + 20, ICONS_CANVAS[key], 80); floatText(cx, cy - 6, '+' + n + ' ' + sp.fruit, '#ffffff', 120); bump($('bag'));
  }
  function fellFx(tx, ty, img, n) {                 // animação da árvore tombando + madeira
    const cx = (tx + .5) * TS, cy = (ty + .5) * TS;
    parts.push({ k: 'fall', x: cx, y: (ty + 1) * TS + 4, vx: 0, vy: 0, g: 0, life: 0, max: .85, img, dirn: P.x < cx ? 1 : -1 });
    burst(cx, cy - 30, 26, ['#5fae3a', '#8ad44f', '#3f8a2a'], { h: 30, alto: 170, kind: 'leaf', min: 60, max: 190, up: 100, r0: 2, r1: 4.5, life: 1.8 });
    burst(cx, cy, 14, ['#d9ae72', '#a77a43', '#7a4e26'], { min: 60, max: 170, up: 120, r0: 2, r1: 4.5 });
    floatText(cx, cy - 44, '+' + n + ' madeira', '#e0b57a', 44); Snd.rock(); shakeT = .25; bump($('bag'));
  }
  function fellTree(tr) {                           // árvore do cenário: some e deixa um toco
    const i = idx(tr.x, tr.y);
    trees.splice(trees.indexOf(tr), 1); treeGrid[i] = null; solid[i] = 0;
    S.felled.push([tr.x, tr.y]); addObs('stump', tr.x, tr.y, 0, 4);
    const n = 3 + Math.floor(Math.random() * 3); S.wood += n;
    fellFx(tr.x, tr.y, Art.trees[tr.v], n);
  }

  function interact(tx, ty) {
    if (cast && fishPress()) return;
    const it = interactAt(tx, ty);
    if (Animals.isRiding() && (!it || it.type === 'dismount' || it.type === 'cavalo')) { Animals.dismount(); Snd.pop(); toast('Você desmontou.'); return; }
    if (!it) return;
    switch (it.type) {
      case 'door':
        if (S.min < SLEEP_FROM) { toast('Ainda é cedo para dormir — só depois das 18:00 🌆', 'bad'); Snd.error(); } else confirmSleep();
        break;
      case 'shop': openShop(); break;
      case 'bin': sellAll(); break;
      case 'oficina': openWorkshop(); break;
      case 'well': case 'water':
        if (S.water >= canMax()) toast('O regador já está cheio.'); else { Snd.water(); S.water = canMax(); burst((tx + .5) * TS, (ty + .5) * TS, 16, ['#8fd8ff', '#bfe9ff', '#fff'], { min: 30, max: 100, up: 120 }); toast('Regador cheio! (' + S.water + ')', 'good'); }
        break;
      case 'coop': toast('As galinhas botam ovos 2× por dia: ao amanhecer e ao meio-dia. Pegue-os e venda!'); break;
      case 'crop': {
        const chk = { ok: basketUsed() < basketCap() };
        if (!chk.ok) { toast('Cesto cheio — venda na caixa de vendas', 'bad'); Snd.error(); }
        else { act = { tool: 'luvas', k: 'harvest', tx, ty, t: 0, dur: .3, applied: false, lock: true }; }
        break;
      }
      case 'egg': pickEggAt(tx, ty); break;
      case 'cachorro': case 'porco': {
        const a = it.ref; if (!a) break;
        if (it.type === 'porco' && it.ready) { takeMeat(a); break; }
        const isDog = a.kind === 'cachorro' || a.kind === 'collie'; a.love = 1.6; a.hop = .25; if (isDog) Snd.bark(); else Snd.oink();
        for (let i = 0; i < 3; i++) setTimeout(() => heart(a.x + rnd(-12, 12), a.y - 36, 36), i * 120);
        floatText(a.x, a.y - 52, a.kind === 'collie' ? 'Wuf! 💕' : isDog ? 'Au au! 💕' : 'Oinc! 💕', '#ffd0dc', 52); break;
      }
      case 'vaca': milkCow(it.ref); break;
      case 'ovelha': shearSheep(it.ref, it); break;
      case 'coelho': takeRabbit(it.ref, it); break;
      case 'cavalo': {
        const a = it.ref; if (!Animals.mount(a)) break;
        if (!boxBlocked(a.x, a.y)) { P.x = a.x; P.y = a.y; }
        P.hop = .3; Snd.neigh(); toast('Montou! Cavalgue mais rápido. Pressione E para desmontar.', 'good'); break;
      }
      case 'dismount': Animals.dismount(); Snd.pop(); break;
      case 'truffle': {
        for (let i = S.truffleList.length - 1; i >= 0; i--) { const t = S.truffleList[i]; if (Math.floor(t[0] / TS) === tx && Math.floor(t[1] / TS) === ty) { S.truffleList.splice(i, 1); takeTruffle(t); } }
        break;
      }
      case 'ftree': {
        const o = obsAt(tx, ty); if (!o) break;
        const st = treeStage(o), sp = TREE_SP[TREE_KEYS[o.v]];
        if (st < 2) toast(sp.name + ' crescendo (' + Math.min(o.age, TREE_ADULT) + '/' + TREE_ADULT + ' dias)');
        else if (!o.fruit) toast(sp.name + ': sem frutas agora — volte em ' + Math.max(1, o.cd) + ' dia(s)');
        else harvestTree(o);
        break;
      }
      case 'dig': digTreasure(it.ref); break;
    }
  }

  function milkCow(a) {
    if (S.milked[a.idx]) { toast('Essa vaca já foi ordenhada hoje. Volte amanhã!'); return; }
    S.milked[a.idx] = true; S.milk++; S.stat.harvest++; a.hop = .25; a.moving = false; a.wait = Math.max(a.wait, 2.5);
    Snd.moo(); Snd.harvest();
    burst(a.x - 6, a.y - 14, 12, ['#ffffff', '#f4f8ff', '#dbe9ff'], { h: 14, min: 25, max: 80, up: 60, r0: 1.8, r1: 3.4, life: 1 });
    floatText(a.x, a.y - 78, '+1 leite', '#ffffff', 78); fly(a.x, a.y - 30, ICONS_CANVAS.milk, 30); bump($('bag'));
  }
  function takeMeat(a) {
    if (!Animals.meatReady(S, a)) { toast('Esse porco já deu carne agora. Volte ' + (S.min < Animals.MIDDAY ? 'à tarde (13:00)' : 'amanhã') + '!'); return; }
    S.meatDone[a.idx] = (S.meatDone[a.idx] || 0) + 1; S.meat++; S.stat.harvest++; a.hop = .25; a.moving = false; a.wait = Math.max(a.wait, 2.5);
    Snd.oink(); Snd.harvest();
    burst(a.x, a.y - 16, 12, ['#ffb0b8', '#ff8f9c', '#fff0f0'], { h: 16, min: 25, max: 80, up: 60, r0: 1.8, r1: 3.4, life: 1 });
    floatText(a.x, a.y - 60, '+1 carne', '#ffd0d6', 60); fly(a.x, a.y - 24, ICONS_CANVAS.meat, 24); bump($('bag'));
  }
  /* ovelhas e coelhos (Fase 5): a regra é do rebanho.js; aqui só o efeito (som, partículas, texto, ícone voando até o cesto) */
  function petAnimal(a, voice, txt) {
    a.love = 1.6; a.hop = .25; voice();
    for (let i = 0; i < 3; i++) setTimeout(() => heart(a.x + rnd(-12, 12), a.y - 30, 30), i * 120);
    floatText(a.x, a.y - 46, txt, '#ffd0dc', 46);
  }
  function shearSheep(a, it) {
    const r = Rebanho.shear(S, a.idx);
    if (!r.ok) {                                      // nunca um beep mudo: diz o motivo e ainda faz carinho
      toast(r.why.charAt(0).toUpperCase() + r.why.slice(1) + (r.why === 'precisa da tesoura de tosa' ? ' — ela vai à venda no empório' : ''), r.why === 'precisa da tesoura de tosa' || /cheio/.test(r.why) ? 'bad' : undefined);
      petAnimal(a, Snd.baa, 'Bééé 💕'); return;
    }
    S.stat.harvest++; a.hop = .25; a.moving = false; a.graze = 0; a.wait = Math.max(a.wait, 2.5);
    Snd.shear(); Snd.harvest();
    burst(a.x, a.y - 22, 14, ['#ffffff', '#f6f1e4', '#e8dfc8'], { h: 22, min: 25, max: 85, up: 55, r0: 2, r1: 4, life: 1.1 });
    floatText(a.x, a.y - 66, '+' + r.gained + ' lã', '#fff7e0', 66); fly(a.x, a.y - 28, Animals.IMGS.props.la_bruta, 28); bump($('bag')); requestSave();
  }
  function takeRabbit(a, it) {
    const r = Rebanho.collectRabbit(S, a.idx);
    if (!r.ok) { toast(r.why.charAt(0).toUpperCase() + r.why.slice(1) + '. Volte amanhã!'); petAnimal(a, Snd.thump, 'Fiu 💕'); return; }
    S.stat.harvest++; a.hop = .25; a.moving = false; a.wait = Math.max(a.wait, 2.5); a.mode = 'alert';
    Snd.thump(); Snd.harvest();
    const meat = r.kind === 'rmeat';
    burst(a.x, a.y - 14, 10, meat ? ['#ffb0b8', '#ff8f9c', '#fff0f0'] : ['#f3ead9', '#d9ccb4', '#ffffff'], { h: 14, min: 25, max: 75, up: 55, r0: 1.6, r1: 3, life: 1 });
    floatText(a.x, a.y - 52, '+' + r.gained + (meat ? ' carne' : ' pele') + (r.extra ? ' ✨' : ''), meat ? '#ffd0d6' : '#f3ead9', 52); fly(a.x, a.y - 22, Animals.IMGS.props[meat ? 'carne_coelho' : 'pele_coelho'], 22); bump($('bag')); requestSave();
  }
  function heart(x, y, h = 0) { nasce({ k: 'heart', x, y, vx: rnd(-10, 10), vy: -42, g: 0, life: 0, max: 1.1, r: rnd(5, 8), c: pick(['#ff6b8b', '#ff8fa8', '#ffb0c4']) }, h); }
  function takeTruffle(t) {
    S.truffle++; Snd.egg(); floatText(t[0], t[1] - 20, '+1 trufa', '#e6c9a8', 20); fly(t[0], t[1] - 8, ICONS_CANVAS.truffle, 8); bump($('bag'));
  }
  function digTreasure(d) {
    const i = S.digs.indexOf(d); if (i >= 0) S.digs.splice(i, 1);
    const cx = (d[0] + .5) * TS, cy = (d[1] + .6) * TS, q = Math.random();
    burst(cx, cy, 16, ['#6e4a2a', '#8a6038', '#4a2e18'], { min: 40, max: 130, up: 120, r0: 2, r1: 4.5 }); Snd.till();
    for (const dg of Animals.dogs()) dg.hop = .25; if (Animals.dogs().length) Snd.bark();
    if (q < .5) { const n = 25 + Math.floor(Math.random() * 60); S.gold += n; S.earned += n; floatText(cx, cy - 30, '+' + n + ' ◎', '#ffe680', 30); Snd.coin(); toast('O cachorro achou ' + n + ' ◎ enterrados!', 'gold'); checkGoals(); }
    else if (q < .85) { const ks = CROP_KEYS.filter(k => k === 'cenoura' || (k === 'tomate' && S.goal >= 1) || (k === 'milho' && S.goal >= 2) || (k === 'abobora' && S.goal >= 3)); const k = pick(ks), n = 2 + Math.floor(Math.random() * 3); S.seeds[k] += n; floatText(cx, cy - 30, '+' + n + ' ' + CROPS[k].name.toLowerCase(), '#bff08a', 30); Snd.harvest(); toast('Você desenterrou ' + n + ' sementes de ' + CROPS[k].name.toLowerCase() + '!', 'good'); }
    else { const n = 1 + Math.floor(Math.random() * 2); S.stone += n; floatText(cx, cy - 30, '+' + n + ' pedra', '#d6d3c8', 30); Snd.rock(); toast('Só pedras... mas rendem uns trocados.'); }
    burst(cx, cy - 10, 10, ['#ffe680', '#ffffff'], { h: 10, kind: 'spark', min: 30, max: 90, up: 70, r0: 1.5, r1: 3 });
  }

  function pickEggAt(tx, ty) {
    for (let i = eggs.length - 1; i >= 0; i--) {
      const e = eggs[i];
      if (Math.floor(e.x / TS) === tx && Math.floor(e.y / TS) === ty) takeEgg(i);
    }
  }
  function takeEgg(i) {
    const e = eggs[i]; eggs.splice(i, 1); S.eggs++; Snd.egg();
    floatText(e.x, e.y - 20, '+1 ovo', '#fffaf0', 20); fly(e.x, e.y - 8, ICONS_CANVAS.egg, 8);
  }

  function sellAll() {
    let total = 0, n = 0;
    for (const k of PROD_KEYS) { total += S.harvest[k] * prodSell(k); n += S.harvest[k]; }
    total += S.eggs * EGG_PRICE + S.stone * STONE_PRICE + S.wood * WOOD_PRICE + S.milk * MILK_PRICE + S.truffle * TRUFFLE_PRICE + S.meat * MEAT_PRICE;
    n += S.eggs + S.stone + S.wood + S.milk + S.truffle + S.meat;
    total += Pesca.fishValue(S); n += Pesca.fishCount(S);
    total += Rebanho.productValue(S); n += Rebanho.productCount(S);      // lã, fio, queijo, carne e peles de coelho
    if (!n) { toast('Nada para vender. Colha algo primeiro!', 'bad'); Snd.error(); return; }
    PROD_KEYS.forEach(k => S.harvest[k] = 0); for (const k of Pesca.FISH_KEYS) S.fish[k] = 0; S.eggs = S.stone = S.wood = S.milk = S.truffle = S.meat = 0;
    Rebanho.takeProducts(S);
    S.gold += total; S.earned += total; S.stat.sold += n;
    Snd.coin(); toast('Vendeu ' + n + ' itens por ' + fmt(total) + ' ◎', 'gold');
    const cx = (BIN.x + 1) * TS, cy = BIN.y * TS - 20;
    floatText(cx, cy, '+' + fmt(total) + ' ◎', '#ffe680');
    burst(cx, cy + 10, 18, ['#ffe680', '#ffd24d', '#fff3b0'], { kind: 'spark', min: 40, max: 140, up: 160, r0: 2, r1: 4 });
    checkGoals(); requestSave();
  }

  function checkGoals() {
    while (S.goal < GOALS.length && S.earned >= GOALS[S.goal].at) {
      const gl = GOALS[S.goal]; S.goal++;
      if (gl.reward.seeds) for (const k in gl.reward.seeds) S.seeds[k] += gl.reward.seeds[k];
      if (gl.reward.gold) S.gold += gl.reward.gold;
      Snd.level(); toast('🏆 Meta de ' + fmt(gl.at) + ' ◎ atingida! ' + gl.text, 'gold'); suggestBackup(gl);
      if (S.goal === GOALS.length && !S.won) { S.won = true; setTimeout(showWin, 1200); }
    }
  }

  // saves antigos podiam ter terra arada, mato, tesouro ou muda em cima da doca (tábuas sobre a água). A muda volta para a bolsa; terra com planta fica até a colheita
  function limpaDoca() {
    for (const o of [...obs]) if (onDock(o.x, o.y)) { if (o.type === 'ftree') S.seeds[TREE_KEYS[o.v]]++; removeObs(o); }
    S.digs = S.digs.filter(d => !onDock(d[0], d[1]));
    for (let y = DOCK.y; y < DOCK.y + DOCK.h; y++) for (let x = DOCK.x; x < DOCK.x + DOCK.w; x++) if (!cropAt(x, y)) S.soil[idx(x, y)] = 0;
  }

  function bushSpotOK(x, y) {
    if (blocked(x, y) || onDock(x, y) || isWater(x, y) || isPath(x, y) || S.soil[idx(x, y)] !== 0 || cropAt(x, y)) return false;
    if (Math.hypot(x * TS - P.x, y * TS - P.y) <= 3 * TS) return false;
    if (Animals.inArea(x, y, 2) || inRect({ x: COOP.x - 1, y: COOP.y - 1, w: 4, h: 5 }, x, y)) return false;
    if (S.digs.some(d => d[0] === x && d[1] === y)) return false;
    if (S.truffleList.some(t => Math.floor(t[0] / TS) === x && Math.floor(t[1] / TS) === y)) return false;
    if (eggs.some(e => Math.floor(e.x / TS) === x && Math.floor(e.y / TS) === y)) return false;
    return true;
  }

  // postura das galinhas (2× por dia: ao amanhecer e ao meio-dia); devolve quantos ovos apareceram
  function layEggs() {
    let n = 0;
    for (const ch of chickens) if (Math.random() < .8) {
      for (let tries = 0; tries < 16; tries++) {
        const tx = COOP.x + Math.floor(rnd(-2, 5)), ty = COOP.y + Math.floor(rnd(-1, 5));
        if (!blocked(tx, ty) && !isWater(tx, ty) && !eggs.some(e => Math.floor(e.x / TS) === tx && Math.floor(e.y / TS) === ty)) { eggs.push({ x: (tx + .5) * TS + rnd(-10, 10), y: (ty + .6) * TS }); n++; break; }
      }
    }
    return n;
  }

  /* ---------------- dia / sono ---------------- */
  function endDay(passedOut) {
    // crescimento
    for (const key in S.crops) {
      const c = S.crops[key], [x, y] = key.split(',').map(Number), i = idx(x, y);
      if (S.soil[i] === 2) c.age++;
    }
    for (let i = 0; i < S.soil.length; i++) if (S.soil[i] === 2) S.soil[i] = 1;
    for (const o of obs) if (o.type === 'ftree') {       // árvores frutíferas: crescem e voltam a dar frutas
      o.age++;
      if (o.age >= TREE_ADULT && !o.fruit) { if (o.cd > 0) o.cd--; if (o.cd <= 0) o.fruit = 1; }
    }
    S.day++; S.min = DAY_START;
    S.energy = passedOut ? Math.max(S.energy, 55) : 100;
    if (!passedOut) S.energy = 100;
    S.rain = S.day > 2 && Math.random() < .24;
    if (S.rain) { for (let i = 0; i < S.soil.length; i++) if (S.soil[i] > 0) S.soil[i] = 2; S.water = canMax(); }
    // ovos: 1ª postura da manhã (a 2ª vem ao meio-dia, em update)
    eggs.length = 0; layEggs(); S.laid = 1;
    // animais: ordenha e carne renovadas, trufas e tesouro do cachorro
    cancelCast(); if (lake) lake.restock(Pesca.LAKE_TARGET);      // amanhece com o lago cheio de peixes
    Animals.resetMorning(); S.milked = []; S.meatDone = []; S.truffleList = [];
    Rebanho.dailyTick(S);      // gasta o feno do cocho e a ração dos coelhos; a lã e o produto do coelho voltam pelos relógios de dia
    for (const pg of Animals.pigs()) if (Math.random() < .75) {
      for (let tries = 0; tries < 10; tries++) {
        const tx = Math.floor(rnd(Animals.IN.x0 + 1, Animals.IN.x1)), ty = Math.floor(rnd(Animals.IN.y0 + 1, Animals.IN.y1));
        if (!blocked(tx, ty)) { S.truffleList.push([(tx + .5) * TS + rnd(-8, 8), (ty + .65) * TS]); break; }
      }
    }
    for (let tries = 0; tries < 30; tries++) {
      const x = 3 + Math.floor(Math.random() * (MW - 6)), y = 7 + Math.floor(Math.random() * (MH - 12));
      if (!blocked(x, y) && !onDock(x, y) && !isWater(x, y) && !isPath(x, y) && S.soil[idx(x, y)] === 0 && !cropAt(x, y) && !Animals.inArea(x, y, 1) && !inRect(COOP, x, y) && !S.digs.some(d => d[0] === x && d[1] === y)) { S.digs.push([x, y]); break; }
    }
    while (S.digs.length > 3) S.digs.shift();
    // mato novo (com limite, e longe de curral, galinheiro, ovos, trufas e tesouros)
    let bushes = 0; for (const o of obs) if (o.type === 'bush') bushes++;
    for (let n = 0; n < 4 && bushes < MAX_BUSH; n++) {
      const x = 3 + Math.floor(Math.random() * (MW - 6)), y = 7 + Math.floor(Math.random() * (MH - 10));
      if (bushSpotOK(x, y)) { addObs('bush', x, y, Math.floor(Math.random() * 3), 1); bushes++; }
    }
    P.x = SPAWN.x; P.y = SPAWN.y; P.dir = 0; act = null;
    S.stat.sleep++;
    save();
  }

  function sleepSequence(passedOut) {
    modalOpen = true; paused = true; sleeping = true;
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;inset:0;background:#05030a;opacity:0;transition:opacity .9s;z-index:30;display:flex;align-items:center;justify-content:center;color:#f6ebcf;font:bold 26px Georgia,serif;text-align:center;padding:20px';
    f.innerHTML = passedOut ? 'Você desmaiou de cansaço...<br><small style="font-size:16px;font-weight:normal">acordou com energia parcial</small>' : 'Boa noite, ' + CHAR.name + '...';
    document.body.appendChild(f);
    Snd.sleep();
    requestAnimationFrame(() => f.style.opacity = 1);
    setTimeout(() => {
      endDay(passedOut);
      f.innerHTML = 'Dia ' + S.day + (S.rain ? '<br><small style="font-size:16px;font-weight:normal">🌧️ Está chovendo — as plantas foram regadas!</small>' : '<br><small style="font-size:16px;font-weight:normal">☀️ Bom dia!</small>');
      updateHud(true);
    }, 1100);
    setTimeout(() => { f.style.opacity = 0; }, 2300);
    setTimeout(() => { for (const k in S.crops) { S.crops[k].pt = time; S.crops[k].pk = 'grow'; }
      for (const o of obs) if (o.type === 'ftree') o.pt = time;
      for (const e of eggs) burst(e.x, e.y - 8, 10, ['#fffaf0', '#ffe680', '#ffffff'], { h: 8, kind: 'spark', min: 30, max: 90, up: 70, r0: 1.5, r1: 3 });
      f.remove(); sleeping = false; closeModal(); }, 3200);
  }


  /* ---------------- mapa da fazenda (tecla G, botão 🗺) ----------------
     A fazenda agora tem o dobro da área: o mapa mostra o terreno inteiro, os lugares conhecidos e onde o jogador está (com o retângulo do que a tela mostra). É um modal: pausa o jogo. */
  const LANDMARKS = () => [
    { n: 'Casa', e: '🏠', x: HOUSE.x + HOUSE.w / 2, y: HOUSE.y + HOUSE.h - .5 }, { n: 'Empório', e: '🛒', x: STALL.x + STALL.w / 2, y: STALL.y + 1 },
    { n: 'Caixa de vendas', e: '📦', x: BIN.x + BIN.w / 2, y: BIN.y + .5 }, { n: 'Poço', e: '💧', x: WELL.x + WELL.w / 2, y: WELL.y + 1 },
    { n: 'Galinheiro', e: '🐔', x: COOP.x + COOP.w / 2, y: COOP.y + 1 }, { n: 'Lago', e: '🎣', x: POND.cx, y: POND.cy },
    ...Floresta.CLEARINGS.map(c => ({ n: (c.habitat === 'capivara' ? 'Várzea das capivaras' : 'Clareira ' + (c.habitat === 'onca' ? 'da onça' : 'dos queixadas')) + ' (' + c.zone + ')', e: c.habitat === 'onca' ? '🐆' : c.habitat === 'capivara' ? '🌾' : '🐗', x: c.x + c.w / 2, y: c.y + c.h / 2 })),
    ...Floresta.WATER.filter(r => r.kind === 'poca').map(r => ({ n: 'Poça' + (Fauna.JA_POOLS[r.id] ? ' do jacaré' : '') + ' (' + r.zone + ')', e: Fauna.JA_POOLS[r.id] ? '🐊' : '🌊', x: r.x + r.w / 2, y: r.y + r.h / 2 })),
    ...Animals.PEN_LIST.map(p => ({ n: p.name, e: { curral: '🐄', pasto: '🐑', coelheira: '🐇' }[p.id] || '🐾', x: (p.in.x0 + p.in.x1 + 1) / 2, y: (p.in.y0 + p.in.y1 + 1) / 2 })),
  ];
  const MAP_COL = { agua: '#4a90c8', acuri: '#d98a2a', embauba: '#c9d24a', jeriva: '#f0a53a', inga: '#9fc23c', mata: '#4f7d3a', clareira: '#9cc060', trilha: '#b98a52', grass: '#6e9f47', water: '#4a90c8', tree: '#2c5a28', rock: '#8c8c8c', stump: '#7a5a3a', ftree: '#3f7d35', bush: '#58893a', build: '#9a6a3a', path: '#cda56e', till: '#7a5230', wet: '#4a3020', fence: '#b98350', pen: '#c9b87a' };
  function mapTileColor(x, y) {
    if (isWater(x, y)) return MAP_COL.water;
    if (isPath(x, y)) return MAP_COL.path;
    const s = S.soil[idx(x, y)]; if (s) return s === 2 ? MAP_COL.wet : MAP_COL.till;
    if (treeGrid[idx(x, y)]) return treeGrid[idx(x, y)].acuri ? MAP_COL.acuri : treeGrid[idx(x, y)].embauba ? MAP_COL.embauba : MAP_COL[treeGrid[idx(x, y)].comida] || MAP_COL.tree;
    if (Floresta.inWild(x, y)) { const k = Floresta.kindAt(x, y); return k === 'agua' ? MAP_COL.agua : k === 'trilha' ? MAP_COL.trilha : k === 'clareira' ? MAP_COL.clareira : MAP_COL.mata; }
    const o = obsAt(x, y); if (o) return MAP_COL[o.type] || MAP_COL.bush;
    if (Animals.isFence(x, y)) return MAP_COL.fence;
    if (solid[idx(x, y)]) return MAP_COL.build;
    if (Animals.inIn(x, y)) return MAP_COL.pen;
    return MAP_COL.grass;
  }
  let mapZ = 8, mapT = 0;
  function drawMap() {
    const cv = $('mapCv'); if (!cv) return; const c = cv.getContext('2d'), Z = mapZ;
    for (let y = MINY; y < MHS; y++) for (let x = 0; x < MW; x++) { c.fillStyle = mapTileColor(x, y); c.fillRect(x * Z, (y - MINY) * Z, Z, Z); }
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; if (!r3d) c.strokeRect(cam.x / TS * Z, (cam.y / TS - MINY) * Z, W / zoom / TS * Z, H / zoom / TS * Z);      // o que a tela mostra
    c.font = Math.max(12, Z * 1.8) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const l of LANDMARKS()) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(l.x * Z, (l.y - MINY) * Z, Z * 1.25, 0, 6.3); c.fill(); c.fillStyle = '#fff'; c.fillText(l.e, l.x * Z, (l.y - MINY) * Z + 1); }
    const px = P.x / TS * Z, py = (P.y / TS - MINY) * Z, pulse = 1 + .25 * Math.sin(mapT * 6);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(px, py, Z * .9 * pulse, 0, 6.3); c.fill(); c.fillStyle = '#e03030'; c.beginPath(); c.arc(px, py, Z * .55 * pulse, 0, 6.3); c.fill();
  }
  function openMap() {
    currentModal = 'map';
    mapZ = Math.max(4, Math.min(12, Math.floor(Math.min((innerWidth - 80) / MW, (innerHeight - 250) / MHT))));
    const names = LANDMARKS().map(l => l.e + ' ' + l.n).join(' &nbsp;·&nbsp; ');
    setModal(`<h2>🗺 Mapa da fazenda</h2><canvas id="mapCv" width="${MW * mapZ}" height="${MHT * mapZ}" style="display:block;margin:6px auto;max-width:100%;border:3px solid var(--wood-d);border-radius:6px;image-rendering:pixelated"></canvas>
      <p style="font-size:13px;text-align:center">${names}<br>● você · ▭ o que a tela mostra · a fazenda tem ${MW} × ${MH} tiles, mais a mata do norte (acima da casa) e a do sul (🌴 acuri · 🌿 embaúba · 🐿 jerivá · 🐒 ingazeiro · 🌊 córrego e poças · 🐊 jacaré)</p>
      <div class="modalBtns"><button class="mb" data-a="close">Fechar (G ou Esc)</button></div>`);
    mapT = 0; drawMap();
  }

  /* ---------------- modais ---------------- */
  function setModal(html) {
    const box = $('modalBox'), a = document.activeElement, era = box.contains(a) && a.dataset.a ? ['a', 'k', 'n'].filter(d => a.dataset[d]).map(d => `[data-${d}="${a.dataset[d]}"]`).join('') : '';
    box.innerHTML = html; $('modal').classList.remove('hidden'); modalOpen = true; paused = true; document.body.classList.add('modalOpen');
    // só com o teclado: o foco vai para a JANELA, não para um botão (quem ainda segura ESPAÇO compraria sem querer); depois de uma compra, volta ao mesmo botão
    ((era && box.querySelector(era + ':not(:disabled)')) || box).focus({ preventScroll: true });
  }
  function prendeFoco(e) {      // Tab dá a volta dentro da janela aberta
    const l = [...$('modalBox').querySelectorAll('button, input, select')].filter((o, i, t) => !o.disabled && o.offsetParent && (o.type !== 'radio' || o.checked || !t.some(r => r.type === 'radio' && r.name === o.name && r.checked))), a = document.activeElement, p = l[0], u = l[l.length - 1];      // num grupo de opções o Tab só para na marcada
    if (!p) { e.preventDefault(); return; }
    if (!$('modalBox').contains(a) || (e.shiftKey ? a === p || a === $('modalBox') : a === u)) { e.preventDefault(); (e.shiftKey ? u : p).focus(); }
  }
  function closeModal() {
    $('modal').classList.add('hidden'); modalOpen = false; paused = false; document.body.classList.remove('modalOpen'); if ($('modalBox').contains(document.activeElement)) document.activeElement.blur();
  }
  $('modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && currentModal !== 'win' && currentModal !== 'stale') closeModal(); });
  let currentModal = '', pendingResetRaw = null, pendingLeaveRaw = null;

  function confirmSleep() {
    currentModal = 'sleep';
    setModal(`<h2>🌙 Ir dormir?</h2><p>O dia termina agora. Plantas <b>regadas</b> crescem durante a noite, os ovos são repostos e sua energia volta a 100.</p>
      <div class="modalBtns"><button class="mb alt" data-a="close">Ainda não</button><button class="mb" data-a="sleep">Dormir</button></div>`);
  }

  function openShop() {
    currentModal = 'shop';
    const seedRows = CROP_KEYS.map(k => {
      const c = CROPS[k], unlocked = k === 'cenoura' || (k === 'tomate' && S.goal >= 1) || (k === 'milho' && S.goal >= 2) || (k === 'abobora' && S.goal >= 3);
      const need = k === 'tomate' ? GOALS[0].at : k === 'milho' ? GOALS[1].at : GOALS[2].at;
      const ok = unlocked || S.seeds[k] > 0;
      return `<div class="item"><img src="${ICONS[k]}"><div class="txt"><b>${c.name} <small>(${c.days} dias · vende ${c.sell} ◎)</small></b>
        <small>Semente ${c.seed} ◎ · você tem ${S.seeds[k]} ${unlocked ? '' : '· 🔒 ganhe ' + fmt(need) + ' ◎ para liberar'}</small></div>
        <div class="btns"><button class="mb" data-a="buy" data-k="${k}" data-n="1" ${!unlocked || S.gold < c.seed ? 'disabled' : ''}>+1</button>
        <button class="mb" data-a="buy" data-k="${k}" data-n="5" ${!unlocked || S.gold < c.seed * 5 ? 'disabled' : ''}>+5 · ${c.seed * 5}</button></div></div>`;
    }).join('');
    const treeRows = TREE_KEYS.map(k => {
      const t = TREE_SP[k];
      return `<div class="item"><img src="${ICONS[k + '_sapling']}"><div class="txt"><b>${t.name} <small>(${t.fruit.toLowerCase()} · vende ${t.sell} ◎)</small></b>
        <small>Muda ${t.cost} ◎ · adulta em ${TREE_ADULT} dias; depois 2–4 frutas a cada ${TREE_REGROW} dias · você tem ${S.seeds[k]}</small></div>
        <div class="btns"><button class="mb" data-a="buytree" data-k="${k}" ${S.gold < t.cost ? 'disabled' : ''}>${t.cost} ◎</button></div></div>`;
    }).join('');
    const animalRows = Object.keys(ANIMAL_SHOP).map(k => {
      const a = ANIMAL_SHOP[k], have = S.owned[k] || 0, maxed = have >= a.max;
      return `<div class="item"><img src="${a.img}"><div class="txt"><b>${a.name} <small>(${have}/${a.max})</small></b><small>${a.info}</small></div>
        <div class="btns">${maxed ? '<small>no limite</small>' : `<button class="mb" data-a="animal" data-k="${k}" ${S.gold < a.cost ? 'disabled' : ''}>${a.cost} ◎</button>`}</div></div>`;
    }).join('');
    const up = (name, img, lvl, costs, cur, nextTxt, key) => {
      const max = lvl >= costs.length - 1;
      return `<div class="item"><img src="${img}"><div class="txt"><b>${name}</b><small>${cur}${max ? ' · nível máximo' : ' → ' + nextTxt}</small></div>
        <div class="btns">${max ? '' : `<button class="mb" data-a="up" data-k="${key}" ${S.gold < costs[lvl + 1] ? 'disabled' : ''}>${costs[lvl + 1]} ◎</button>`}</div></div>`;
    };
    const tabs = `<div class="shopTabs"><button class="mb${shopTab === 'farm' ? '' : ' alt'}" data-a="shoptab" data-k="farm">🌾 Fazenda</button><button class="mb${shopTab === 'pesca' ? '' : ' alt'}" data-a="shoptab" data-k="pesca">🎣 Pesca</button><button class="mb${shopTab === 'rebanho' ? '' : ' alt'}" data-a="shoptab" data-k="rebanho">🐑 Rebanho</button></div>`;
    if (shopTab === 'rebanho') {
      setModal(`<span class="money">◎ ${fmt(S.gold)}</span><h2>🛒 Empório</h2>${tabs}${rebanhoShopHtml()}<div class="modalBtns"><button class="mb alt" data-a="close">Fechar (Esc)</button></div>`);
      return;
    }
    if (shopTab === 'pesca') {
      setModal(`<span class="money">◎ ${fmt(S.gold)}</span><h2>🛒 Empório</h2>${tabs}${fishShopHtml()}<div class="modalBtns"><button class="mb alt" data-a="close">Fechar (Esc)</button></div>`);
      return;
    }
    setModal(`<span class="money">◎ ${fmt(S.gold)}</span><h2>🛒 Empório</h2>${tabs}<p>Sementes, animais, comida e equipamento. Venda a colheita na caixa de vendas ao lado.</p>
      <h3>Sementes</h3>${seedRows}
      <h3>Árvores frutíferas <small style="text-transform:none;letter-spacing:0">(mudas · escolha com Q, plante em terra livre com a ferramenta 3)</small></h3>${treeRows}
      <h3>Animais do curral <small style="text-transform:none;letter-spacing:0">(a leste da fazenda)</small></h3>${animalRows}
      <h3>Comida</h3>
      <div class="item"><img src="${ICONS.pie}"><div class="txt"><b>Torta de maçã</b><small>Recupera 40 de energia · 22 ◎</small></div>
        <div class="btns"><button class="mb" data-a="eat" ${S.gold < 22 || S.energy >= 100 ? 'disabled' : ''}>Comer</button></div></div>
      <h3>Equipamento</h3>
      ${up('Cesto de vime', charSrc('basket'), S.up.basket, BASKET_COST, 'Capacidade ' + BASKET_CAP[S.up.basket], 'capacidade ' + BASKET_CAP[S.up.basket + 1], 'basket')}
      ${up('Regador maior', ICONS.can, S.up.can, CAN_COST, 'Capacidade ' + CAN_CAP[S.up.can], 'capacidade ' + CAN_CAP[S.up.can + 1], 'can')}
      ${up('Botas leves', ICONS.boots, S.up.boots, BOOTS_COST, 'Velocidade ' + Math.round(BOOTS[S.up.boots] * 100) + '%', 'velocidade ' + Math.round(BOOTS[S.up.boots + 1] * 100) + '%', 'boots')}
      <div class="modalBtns"><button class="mb alt" data-a="close">Fechar (Esc)</button></div>`);
  }

  function showWin() {
    if (!running) return; if (sleeping || modalOpen) { setTimeout(showWin, 600); return; }      // dormindo ou com uma janela aberta: espera a vez
    currentModal = 'win';
    setModal(`<h2>🏆 Fazenda dos Sonhos!</h2><p>Parabéns, ${CHAR.name}! Você ganhou mais de <b>${fmt(GOALS[GOALS.length - 1].at)} ◎</b> com a sua fazenda em <b>${S.day}</b> dias.
      O vilarejo inteiro fala dos seus tomates e abóboras. Você pode continuar jogando e deixar a fazenda ainda maior!</p>
      <div class="modalBtns"><button class="mb" data-a="close">Continuar jogando</button></div>`);
  }

  function openMenu() {
    currentModal = 'menu';
    setModal(`<h2>☰ Pausa</h2>
      <div class="help"><b>Mover:</b> <kbd>W A S D</kbd> ou setas &nbsp; <b>Correr:</b> <kbd>Shift</kbd><br>
      <b>Ferramentas:</b> <kbd>1</kbd> Forcado · <kbd>2</kbd> Regador · <kbd>3</kbd> Sementes · <kbd>4</kbd> Luvas · <kbd>5</kbd> Picareta · <kbd>6</kbd> Machado · <kbd>7</kbd> Vara de pesca (ou roda do mouse)<br>
      <b>Usar:</b> <kbd>Espaço</kbd> ou clique no terreno próximo &nbsp; <b>Interagir:</b> <kbd>E</kbd> &nbsp; <b>Trocar semente:</b> <kbd>Q</kbd> &nbsp; <b>Chamar os cachorros:</b> <kbd>C</kbd> &nbsp; <b>Comer peixe:</b> <kbd>F</kbd><br>
      <b>Mapa:</b> <kbd>G</kbd> &nbsp; <b>Música:</b> <kbd>M</kbd> &nbsp; <b>Efeitos:</b> <kbd>N</kbd> &nbsp; <b>Pausa:</b> <kbd>Esc</kbd>${r3d ? '<br>\n      <b>Câmera (3D):</b> ' + (dedo ? 'arraste um dedo para girar, dois para aproximar' : 'botão direito ou <kbd>Z</kbd> <kbd>X</kbd> gira · roda ou <kbd>V</kbd> aproxima · <kbd>R</kbd> volta para trás de você') : ''}</div>
      ${durabilityText() ? `<div class="help" id="durLine">${durabilityText()}</div>` : ''}
      <h3>Como jogar</h3>
      <div class="help">① Are a terra com o <b>Forcado</b> → ② plante com as <b>Sementes</b> → ③ regue com o <b>Regador</b> (encha no poço ou na lagoa) →
      ④ depois das 18:00, durma na porta da casa para as plantas crescerem → ⑤ colha com as <b>Luvas</b> → ⑥ venda na <b>Caixa de Vendas</b>.<br>
      <b>Ovelhas e coelhos</b> (aba 🐑 Rebanho do empório): com a tesoura, <b>E</b> tosquia a ovelha (a lã volta em 2 dias); <b>E</b> no coelho dá carne ou pele (uma por dia). A <b>oficina</b> transforma lã em fio, leite em queijo e pele crua em pele curtida. Pedras e tocos saem com a <b>Picareta</b>, o mato com o <b>Forcado</b>. As galinhas botam ovos 2× por dia (manhã e meio-dia) e os porcos dão carne 2× por dia. Dias com chuva regam tudo sozinhos!</div>
      <div class="modalBtns"><button class="mb" data-a="visual">🎨 Visual</button><button class="mb red" data-a="resetask">Novo jogo</button><button class="mb alt" data-a="switchslot">Trocar de jogo</button><button class="mb alt" data-a="chars">Trocar personagem</button><button class="mb alt" data-a="eatfish_open">🍽 Comer peixe (F)</button><button class="mb alt" data-a="rename">Alterar nome</button><button class="mb alt" data-a="save">Salvar</button><button class="mb alt" data-a="export" title="Baixa o jogo como um arquivo .json (backup ou para levar a outro aparelho)">Exportar</button><button class="mb" data-a="close">Continuar</button></div>`);
  }

  /* ---------------- Visual: 2D ou 3D, e as opções do 3D ---------------- */
  function openVisual() {
    currentModal = 'visual'; const pode = pode3d(), v = quer3d() && !pode ? '3d' : '2d';
    const escolha = (nome, valor, atual, titulo, info, off) => `<label class="opcao${off ? ' off' : ''}"><input type="radio" name="${nome}" data-cfg="${nome}" value="${valor}" ${atual === valor ? 'checked' : ''} ${off ? 'disabled' : ''}><span><b>${titulo}</b>${info ? `<small>${info}</small>` : ''}</span></label>`;
    const liga = (nome, titulo, info) => `<label class="opcao"><input type="checkbox" data-cfg="${nome}" ${cfg[nome] ? 'checked' : ''}><span><b>${titulo}</b>${info ? `<small>${info}</small>` : ''}</span></label>`;
    setModal(`<h2>🎨 Visual</h2>
      <fieldset class="opcoes"><legend>Modo</legend>${escolha('visual', '2d', v, '2D', 'O visual original, leve em qualquer aparelho')}${escolha('visual', '3d', v, PADRAO_3D ? '3D' : '3D (beta)', pode || 'O jogo continua de onde está', !!pode)}</fieldset>
      <fieldset class="opcoes"><legend>Qualidade do 3D</legend>${escolha('qualidade', 'auto', cfg.qualidade, 'Auto', '<span id="nivelTxt"></span>')}${escolha('qualidade', 'baixa', cfg.qualidade, 'Baixa')}${escolha('qualidade', 'media', cfg.qualidade, 'Média')}${escolha('qualidade', 'alta', cfg.qualidade, 'Alta', 'Pede placa de vídeo')}</fieldset>
      <fieldset class="opcoes"><legend>Cena do 3D</legend>${liga('sombras', 'Sombras', 'Na qualidade Baixa, viram discos no chão')}${liga('capim', 'Capim', 'A qualidade Baixa fica sem')}</fieldset>
      <fieldset class="opcoes"><legend>Câmera do 3D</legend><label class="opcao faixa"><span><b>Sensibilidade</b></span><input type="range" min="0.3" max="2.5" step="0.1" value="${cfg.camSens}" data-cfg="camSens"><output id="sensTxt">${cfg.camSens.toFixed(1).replace('.', ',')}×</output></label>${liga('camInvX', 'Inverter horizontal')}${liga('camInvY', 'Inverter vertical')}</fieldset>
      ${meta3d && !pode ? '<fieldset class="opcoes"><legend>3D sem internet</legend><div class="opcao baixa"><span><b>Baixar 3D para jogar offline</b><small id="baixaTxt" role="status">Vendo o tamanho…</small></span><button class="mb alt" id="baixaBtn" data-a="baixa3d" disabled>Baixar</button></div></fieldset>' : ''}
      <div class="modalBtns"><button class="mb alt" data-a="menu">Voltar</button><button class="mb" data-a="close">Jogar</button></div>`);
    mostraNivel(); mostraBaixa();
  }
  function mostraNivel() { const o = $('nivelTxt'); if (o) o.textContent = 'Mede e ajusta sozinho' + (r3d && cfg.qualidade === 'auto' ? ' · agora: ' + { baixa: 'Baixa', media: 'Média', alta: 'Alta' }[r3d.nivel()] : ''); }
  $('modalBox').addEventListener('input', e => {
    const o = e.target, k = o.dataset.cfg; if (!k) return;
    if (k === 'visual') { mudaVisual(o.value); return; }
    cfg[k] = o.type === 'checkbox' ? o.checked : k === 'camSens' ? +o.value : o.value; saveCfg(); if (k === 'camSens') $('sensTxt').textContent = cfg.camSens.toFixed(1).replace('.', ',') + '×';
    if (r3d) r3d.ajusta(opcoes3d()); mostraNivel();
  });

  function openCharPicker() {
    currentModal = 'chars';
    setModal(`<h2>👤 Trocar personagem</h2><p>É só visual: seu progresso na fazenda continua o mesmo.</p><div class="cards inModal">${CHAR_IDS.map(id => cardHtml(CHARACTERS[id], id === S.char)).join('')}</div><div class="modalBtns"><button class="mb alt" data-a="close">Voltar</button></div>`);
  }
  function cardHtml(c, cur, edit) {
    const card = `<button class="charCard${cur ? ' cur' : ''}" data-a="char" data-k="${c.id}"><img src="${c.folder}/${c.front}" alt="${c.name}"><b class="cn">${c.name}</b><span class="role">${c.role}</span><small>${c.desc}</small>${cur ? '<em>em uso</em>' : ''}</button>`;
    if (!edit) return card;
    return `<div class="charWrap">${card}<label class="nameField"><span>Nome</span><input type="text" maxlength="${NAME_MAX}" data-k="${c.id}" data-def="${c.defName}" value="${c.name}" placeholder="${c.defName}" autocomplete="off" autocapitalize="words" spellcheck="false"></label></div>`;
  }
  function openRename() {
    currentModal = 'rename';
    setModal(`<h2>✏️ Alterar nomes</h2><p>Escolha como cada personagem se chama. Seu progresso na fazenda continua o mesmo.</p>
      <div class="renameRows">${CHAR_IDS.map(id => `<label class="renameRow"><img src="${CHARACTERS[id].folder}/${CHARACTERS[id].front}" alt=""><span>${CHARACTERS[id].role}</span><input type="text" maxlength="${NAME_MAX}" data-k="${id}" data-def="${CHARACTERS[id].defName}" value="${CHARACTERS[id].name}" placeholder="${CHARACTERS[id].defName}" autocomplete="off" autocapitalize="words" spellcheck="false"></label>`).join('')}</div>
      <div class="modalBtns"><button class="mb alt" data-a="close">Cancelar</button><button class="mb" data-a="renamesave">Salvar</button></div>`);
    const el = $('modalBox').querySelector('input[data-k="' + S.char + '"]'); if (el) { el.focus(); el.select(); }
  }

  $('modalBox').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input')) { const ok = $('modalBox').querySelector('[data-a=renamesave]'); if (ok) ok.click(); }
  });
  $('modalBox').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'close') closeModal();
    else if (a === 'visual') openVisual();
    else if (a === 'baixa3d') baixa3d();
    else if (a === 'apaga3d') apaga3d();
    else if (a === 'volta3d') { closeModal(); mudaVisual('3d'); }
    else if (a === 'fica2d') { closeModal(); mudaVisual('2d'); }
    else if (a === 'menu') openMenu();
    else if (a === 'sleep') { closeModal(); sleepSequence(false); }
    else if (a === 'shoptab') { shopTab = ['pesca', 'rebanho'].includes(b.dataset.k) ? b.dataset.k : 'farm'; Snd.pop(); openShop(); }
    else if (a === 'rebanimal') {
      const k = b.dataset.k, an = Rebanho.ANIMALS[k], r = Rebanho.buyAnimal(S, k);
      if (r.ok) { Animals.add(k); Snd.buy(); if (k === 'ovelha') Snd.baa(); else Snd.thump(); toast('Comprou ' + (k === 'ovelha' ? 'uma ovelha' : 'um coelho') + ' (−' + an.cost + ' ◎) — já está ' + (k === 'ovelha' ? 'no pasto' : 'na coelheira') + '! 🐾', 'good'); requestSave(); openShop(); }
      else { toast(r.why.charAt(0).toUpperCase() + r.why.slice(1), 'bad'); Snd.error(); }
    }
    else if (a === 'reb' || a === 'rebcarrot') {
      const id = b.dataset.k, r = a === 'reb' ? Rebanho.buy(S, id) : Rebanho.buyFeedWithCarrots(S);
      if (r.ok) {
        Animals.syncGear(solid, MW, S); Snd.level();
        toast(a === 'reb' ? 'Comprou: ' + r.name + ' (−' + r.cost + ' ◎)' + (id === 'portao' ? ' — o pasto está aberto: compre ovelhas!' : id === 'coelheira' ? ' — instalada na coelheira (' + S.reb.coelheiras + '/' + Rebanho.HUTCH_MAX + ')' : id === 'oficina' ? ' — fica no pasto: use E nela' : '') : 'Ração feita com ' + r.n + (r.n === 1 ? ' cenoura' : ' cenouras') + ' (+' + r.n + ')', 'good');
        requestSave(); openShop();
      } else { toast(r.why.charAt(0).toUpperCase() + r.why.slice(1), 'bad'); Snd.error(); }
    }
    else if (a === 'craft') {
      const r = Rebanho.craft(S, b.dataset.k);
      if (r.ok) { Animals.spinWorkshop(); Snd.level(); const k = Object.keys(r.give)[0]; toast('Fez: ' + Rebanho.PRODUCTS[k].name.toLowerCase() + ' (vale ' + Rebanho.PRODUCTS[k].price + ' ◎ na caixa de vendas)', 'good'); requestSave(); openWorkshop(); }
      else { toast(r.why.charAt(0).toUpperCase() + r.why.slice(1), 'bad'); Snd.error(); }
    }
    else if (a === 'gear') {
      const id = b.dataset.k, r = Pesca.buy(S, id);
      if (r.ok) { Snd.level(); toast('Comprou: ' + r.name + ' (−' + r.cost + ' ◎)' + (id === 'rod1' ? ' — selecione a vara (7) e pesque no lago!' : ''), 'good'); requestSave(); openShop(); } else { Snd.error(); toast('Não deu: ' + r.why, 'bad'); }
    }
    else if (a === 'eatfish_open') { closeModal(); openEatFish(); }
    else if (a === 'eatfish') {
      const k = b.dataset.k;
      if (S.fish[k] > 0 && S.energy < 100) {
        const gain = Math.min(Pesca.eatGain(S, k), 100 - S.energy); S.fish[k]--; S.energy += gain; Snd.buy();
        toast('Você comeu um(a) ' + Pesca.FISH[k].name.toLowerCase() + ' assado! +' + Math.round(gain) + ' de energia', 'good'); requestSave(); openEatFish();
      } else Snd.error();
    }
    else if (a === 'buy') {
      const k = b.dataset.k, n = +b.dataset.n, c = CROPS[k]; const cost = c.seed * n;
      if (S.gold >= cost) { S.gold -= cost; S.seeds[k] += n; Snd.buy(); if (S.seeds[k] === n) { S.selSeed = k; } toast('Comprou ' + n + (n > 1 ? ' sementes' : ' semente') + ' de ' + c.name.toLowerCase() + ' (−' + cost + ' ◎)', 'good'); requestSave(); openShop(); } else Snd.error();
    } else if (a === 'buytree') {
      const k = b.dataset.k, t = TREE_SP[k];
      if (t && S.gold >= t.cost) { S.gold -= t.cost; S.seeds[k]++; if (S.seeds[k] === 1) S.selSeed = k; Snd.buy(); toast('Comprou uma muda de ' + t.name.toLowerCase() + ' (−' + t.cost + ' ◎). Plante com a ferramenta 3!', 'good'); requestSave(); openShop(); } else Snd.error();
    } else if (a === 'animal') {
      const k = b.dataset.k, an = ANIMAL_SHOP[k];
      if (an && S.gold >= an.cost && (S.owned[k] || 0) < an.max) { S.gold -= an.cost; S.owned[k] = (S.owned[k] || 0) + 1; Animals.add(k); Snd.buy(); if (k === 'vaca') Snd.moo(); else if (k === 'porco') Snd.oink(); else Snd.neigh(); toast('Comprou ' + an.name.toLowerCase() + ' (−' + an.cost + ' ◎) — já está no curral! 🐾', 'good'); requestSave(); openShop(); } else Snd.error();
    } else if (a === 'eat') {
      if (S.gold >= 22 && S.energy < 100) { const g = Math.min(40, 100 - S.energy); S.gold -= 22; S.energy += g; Snd.buy(); toast('Você comeu uma torta de maçã! Delícia! +' + Math.round(g) + ' de energia (−22 ◎)', 'good'); requestSave(); openShop(); }
    } else if (a === 'up') {
      const k = b.dataset.k, costs = k === 'basket' ? BASKET_COST : k === 'can' ? CAN_COST : BOOTS_COST, lvl = S.up[k] + 1;
      if (S.gold >= costs[lvl]) {
        S.gold -= costs[lvl]; S.up[k] = lvl; Snd.level(); if (k === 'can') S.water = canMax();
        const msg = k === 'basket' ? 'Cesto de vime melhorado! Capacidade ' + BASKET_CAP[lvl]
          : k === 'can' ? 'Regador maior! Capacidade ' + CAN_CAP[lvl] + ' (já está cheio)'
          : 'Botas leves! Velocidade ' + Math.round(BOOTS[lvl] * 100) + '%';
        toast(msg + ' (−' + costs[lvl] + ' ◎)', 'good'); requestSave(); openShop();
      } else Snd.error();
    } else if (a === 'chars') openCharPicker();
    else if (a === 'rename') openRename();
    else if (a === 'renamesave') {
      S.names = {}; $('modalBox').querySelectorAll('input[data-k]').forEach(i => { S.names[i.dataset.k] = cleanName(i.value, i.dataset.def); });
      applyNames(S.names); $('nameInfo').textContent = CHAR.name;
      Snd.pop(); toast('Nome salvo: ' + CHAR.name + '!', 'good'); save(); closeModal();
    }
    else if (a === 'char') { const k = b.dataset.k; if (CHARACTERS[k]) { S.char = k; setCharacter(k); buildHotbar(); Snd.pop(); toast('Agora você joga com ' + CHAR.name + '!', 'good'); save(); closeModal(); } }
    else if (a === 'save') { if (save(true).ok) toast('Jogo salvo!', 'good'); }
    else if (a === 'export') exportCurrent();
    else if (a === 'resetask') { currentModal = 'reset'; setModal(`<h2>Novo jogo</h2><p>Começar um novo jogo? O jogo atual será substituído (uma cópia de segurança fica guardada neste navegador).</p><div class="modalBtns"><button class="mb red" data-a="reset">Sim, apagar</button><button class="mb" data-a="close">Cancelar</button></div>`); }
    else if (a === 'reset' || a === 'resetforce') {       // R1: guarda cópia do jogo atual ANTES de apagar
      if (a === 'reset') save();                           // inclui o que foi feito desde o último autosave (se esta aba ainda pode salvar)
      const raw = SaveManager.peekBest().raw;
      if (a === 'reset' && raw !== null && !SaveManager.copies.add(raw, 'replaced')) {
        pendingResetRaw = raw; currentModal = 'reset';
        setModal(`<h2>Novo jogo</h2><p>Não foi possível guardar uma cópia do jogo atual (sem espaço no navegador). Baixe o save antes ou apague mesmo assim.</p>
          <div class="modalBtns"><button class="mb alt" data-a="resetdl">Baixar cópia (.json)</button><button class="mb red" data-a="resetforce">Apagar mesmo assim</button><button class="mb" data-a="close">Cancelar</button></div>`);
      } else { SaveManager.removeMain(); running = false; location.reload(); }
    }
    else if (a === 'switchslot') {       // salva e volta à tela de título (que já abre neste jogo). Sem salvar, sair perderia o progresso desta aba: nunca em silêncio
      const r = save(true), en = r.error && r.error.name;
      if (r.ok) { running = false; location.reload(); }
      else if (en === 'Conflict') showStaleModal();          // outra aba salvou depois: o aviso oferece Recarregar ou "Usar esta aba" (guarda a cópia da outra)
      else if (en === 'FutureSchema') {                                              // o slot tem um save de versão mais nova: sair agora descarta o progresso desta sessão
        try { pendingLeaveRaw = SaveManager.exportText(S); } catch (e) { pendingLeaveRaw = null; }
        currentModal = 'leave';
        setModal(`<h2>Não foi possível salvar</h2><p>Este jogo está salvo numa versão mais nova e esta aba não o sobrescreve. Se sair agora, o progresso desta sessão se perde.</p>
          <div class="modalBtns">${pendingLeaveRaw !== null ? '<button class="mb alt" data-a="leavedl">Baixar cópia (.json)</button>' : ''}<button class="mb red" data-a="leaveforce">Sair mesmo assim</button><button class="mb" data-a="close">Cancelar</button></div>`);
      }
      // outro erro (cota, bloqueio): fica no jogo — o toast de save() já avisou
    }
    else if (a === 'leavedl') { if (pendingLeaveRaw !== null) downloadText(saveFileName('copia'), pendingLeaveRaw); }
    else if (a === 'leaveforce') { running = false; location.reload(); }
    else if (a === 'resetdl') { if (pendingResetRaw !== null) downloadText(saveFileName('copia'), pendingResetRaw); }
    else if (a === 'stalereload') { running = false; location.reload(); }
    else if (a === 'staleuse') {       // R2: assume o controle: guarda o que a outra aba salvou e volta a gravar daqui
      SaveManager.session.takeOver();       // guarda o que a outra aba salvou, assume o rev dela e permite recriar um save que ela APAGOU (escolha do jogador)
      staleShown = false; const r = save(true); closeModal();
      if (r.ok) toast('Esta aba agora salva o jogo. A cópia da outra aba ficou guardada.', 'good');
    }
    updateHud(true);
  });

  /* ---------------- HUD ---------------- */
  const ICONS_CANVAS = {};
  const hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function buildHotbar() {
    const hb = $('hotbar'); hb.innerHTML = '';
    for (const k of Object.keys(hudCache)) if (k.startsWith('slot')) delete hudCache[k];
    TOOLS.forEach((t, i) => {
      const d = document.createElement('div'); d.className = 'slot'; d.dataset.i = i;
      const src = t.id === 'regador' ? ICONS.can : t.id === 'machado' ? ICONS.axe : t.id === 'sementes' ? null : t.id === 'vara' ? Pesca.spriteUrl('vara_spinning') : charSrc(t.img);
      d.innerHTML = `<span class="k">${i + 1}</span><img src="${src || ICONS[S.selSeed + '_seed']}" id="slotimg${i}"><span class="n" id="slotn${i}"></span>`;
      d.addEventListener('mousedown', e => { e.preventDefault(); selectTool(i); });
      hb.appendChild(d);
    });
  }
  function selectTool(i) {
    if (i === S.tool) return; cancelCast(); S.tool = i; Snd.pop(); updateHud(true);
  }
  function cycleSeed(dirn = 1) {
    const avail = PROD_KEYS.filter(k => S.seeds[k] > 0);
    if (!avail.length) { toast('Você não tem sementes — compre na loja', 'bad'); return; }
    let i = avail.indexOf(S.selSeed); i = (i + dirn + avail.length) % avail.length; S.selSeed = avail[i];
    S.tool = 2; Snd.pop(); updateHud(true);
  }
  function updateHud(force) {
    if (!S) return;
    const hh = Math.floor(S.min / 60), mm = Math.floor(S.min % 60 / 10) * 10;
    setText('dayInfo', 'Dia ' + S.day);
    setText('timeInfo', String(hh % 24).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + (hh >= 20 ? ' 🌙' : ''));
    setText('weatherInfo', S.rain ? '🌧️' : (hh >= 19 ? '🌆' : '☀️'));
    if (hudCache.moneyTxt === undefined) setText('moneyTxt', fmt(dispGold));
    const e = $('energyBar'); e.style.width = clamp(S.energy, 0, 100) + '%'; e.parentElement.classList.toggle('low', S.energy < 20);
    setText('energyTxt', 'Energia ' + Math.ceil(S.energy));
    $('waterBar').style.width = (S.water / canMax() * 100) + '%'; setText('waterTxt', 'Água ' + S.water + '/' + canMax());
    const gl = GOALS[Math.min(S.goal, GOALS.length - 1)], prev = S.goal > 0 ? GOALS[S.goal - 1].at : 0;
    if (S.goal >= GOALS.length) { setText('goalLabel', '🏆 Todas as metas concluídas!'); $('goalBar').style.width = '100%'; }
    else { setText('goalLabel', 'Meta: ' + fmt(S.earned) + ' / ' + fmt(gl.at) + ' ◎ ganhos'); $('goalBar').style.width = clamp((S.earned - prev) / (gl.at - prev) * 100, 0, 100) + '%'; }
    // hotbar
    document.querySelectorAll('.slot').forEach((el, i) => {
      el.classList.toggle('sel', i === S.tool);
      if (i === S.tool && hudCache.tool !== S.tool) { hudCache.tool = S.tool; bump(el); }
    });
    const si = $('slotimg2'); if (si) { const src = S.seeds[S.selSeed] > 0 || true ? ICONS[S.selSeed + '_seed'] : ''; if (si.getAttribute('src') !== src) si.setAttribute('src', src); }
    setText('slotn2', S.seeds[S.selSeed]);
    setText('slotn1', ''); setText('slotn3', ''); setText('slotn4', '');
    { const fx = Pesca.fx(S), nb = S.bait.cera + S.bait.viva; setText('slotn6', fx.canFish ? (nb || '') : '🔒'); document.querySelectorAll('.slot')[6].classList.toggle('locked', !fx.canFish); }
    setText('toolName', TOOLS[S.tool].name + (S.tool === 2 ? ' · ' + (CROPS[S.selSeed] ? CROPS[S.selSeed].name : 'Muda de ' + TREE_SP[S.selSeed].name.toLowerCase()) : ''));
    // cesto
    const items = [];
    for (const k of PROD_KEYS) if (S.harvest[k]) items.push([ICONS[k], prodName(k), S.harvest[k]]);
    if (S.eggs) items.push([ICONS.egg, 'Ovos', S.eggs]);
    if (S.milk) items.push([ICONS.milk, 'Leite', S.milk]);
    if (S.meat) items.push([ICONS.meat, 'Carne', S.meat]);
    if (S.truffle) items.push([ICONS.truffle, 'Trufas', S.truffle]);
    for (const k of Pesca.FISH_KEYS) if (S.fish[k]) items.push([Pesca.spriteUrl(k), Pesca.FISH[k].name, S.fish[k]]);
    for (const k of Rebanho.PRODUCT_KEYS) if (S.reb[k]) items.push([Rebanho.spriteUrl(Rebanho.PRODUCTS[k].img), Rebanho.PRODUCTS[k].name, S.reb[k]]);
    if (S.stone) items.push([ICONS.stone, 'Pedras', S.stone]);
    if (S.wood) items.push([ICONS.wood, 'Madeira', S.wood]);
    const key = basketUsed() + '|' + basketCap() + '|' + items.map(i => i[1] + i[2]).join(',');
    if (hudCache.bag !== key) {
      if (hudCache.bag !== undefined) bump($('bag'));
      hudCache.bag = key;
      $('bag').innerHTML = `<div class="head"><img src="${charSrc('basket')}"> Cesto <small>${basketUsed()}/${basketCap()}</small></div>` +
        (items.length ? items.map(i => `<div class="row"><img src="${i[0]}">${i[1]}<b>${i[2]}</b></div>`).join('') : '<div class="empty">vazio</div>');
    }
    // tutorial
    const t = r3d && dedo ? tutorialToque(tutorialText()) : tutorialText();
    const tu = $('tutorial'), tg = $('tutToggle');
    if (!t) { tu.classList.add('hidden'); tg.classList.add('hidden'); return; }
    const compact = compactUI();
    if (hudCache.tut !== t) { hudCache.tut = t; tu.innerHTML = t; if (compact) showTut(); }
    const collapsed = compact && tutCollapsed;
    tu.classList.toggle('hidden', collapsed);
    tg.classList.toggle('hidden', !collapsed);
  }
  // no celular a dica some sozinha (vira o botão 💡) para não tampar o jogo
  let tutCollapsed = false, tutTimer = 0;
  function compactUI() { return matchMedia('(pointer:coarse), (max-width: 760px)').matches; }
  function showTut() { tutCollapsed = false; clearTimeout(tutTimer); tutTimer = setTimeout(hideTut, 7000); }
  function hideTut() { tutCollapsed = true; clearTimeout(tutTimer); }
  $('tutorial').addEventListener('click', hideTut);
  $('tutToggle').addEventListener('click', showTut);
  // as mesmas dicas para quem joga com o dedo, no 3D: fala dos botões da tela, não das teclas
  const tutorialToque = t => t.replace('Mova-se com <b>WASD</b>.', 'Mova-se com o <b>direcional</b>.').replace(/[Pp]ressione <b>(\d)<\/b> \((.+?)\)/, (m, n, nome) => (m[0] === 'P' ? 'T' : 't') + 'oque em <b>' + n + '</b> (' + nome + ')').replaceAll('<b>ESPAÇO</b>', '<b>AGIR</b>').replace(/ sobre a terra/, ' de frente para a terra').replace('pressione <b>E</b>', 'toque em <b>E</b>');
  function tutorialText() {
    const st = S.stat;
    if (st.till < 3) return 'Mova-se com <b>WASD</b>. Pressione <b>1</b> (Forcado) e <b>ESPAÇO</b> para arar a terra à sua frente (' + st.till + '/3).';
    if (st.plant < 3) return 'Agora pressione <b>3</b> (Sementes) e <b>ESPAÇO</b> sobre a terra arada para plantar (' + st.plant + '/3).';
    if (st.water < 3) return 'Pegue o Regador (<b>2</b>) e regue as plantas. Encha o regador no <b>poço</b> com <b>E</b> (' + st.water + '/3).';
    if (st.sleep < 1) return 'Depois das <b>18:00</b>, vá até a porta da casa (a porta vermelha do pórtico, no topo) e pressione <b>E</b> para <b>dormir</b> — as plantas regadas crescem de noite.';
    if (st.harvest < 1) return 'Quando a planta estiver madura, use as <b>Luvas</b> (<b>4</b>) ou <b>E</b> para colher.';
    if (st.sold < 1) return 'Venda a colheita na <b>Caixa de Vendas</b> com <b>E</b>. Depois compre mais sementes na loja!';
    if (S.up.rod >= 1 && st.fish < 1) return 'Pescar: selecione a <b>vara</b> (<b>7</b>), fique de frente para o lago (a <b>doca</b> a oeste ajuda) e use <b>ESPAÇO</b>. Quando a boia afundar e aparecer o <b>!</b>, aperte de novo!';
    if (S.up.rod < 1 && st.fish < 1 && S.earned >= 200) return 'Novidade: o lago tem <b>peixes</b>! Compre uma <b>vara</b> no empório (aba <b>Pesca</b>) — peixe vende bem e ainda recupera energia.';
    return '';
  }

  /* ---------------- entrada ---------------- */
  window.addEventListener('keydown', e => {
    if (!e.key) return;      // o preenchimento automático do navegador dispara keydown sem tecla
    const k = e.key.toLowerCase(), num = /^[1-7]$/.test(k) ? k : (/^Digit([1-7])$/.exec(e.code) || [])[1];      // correndo (Shift), o 3 chega como '#': vale a tecla física
    if (e.target && e.target.tagName === 'INPUT') {      // digitando um nome: não é comando do jogo (espaço, setas, letras...)
      if (k === 'tab' && running && modalOpen) prendeFoco(e);
      if (k === 'escape' && running && modalOpen && currentModal !== 'stale') closeModal();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;            // Ctrl+C/N/M/E... são do navegador, não do jogo
    if (modalOpen) { if (k === 'tab') prendeFoco(e); }      // numa janela (e na tela de título) Tab, espaço e setas são da página: é como se escolhe um botão sem mouse
    else if (running && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab', 'pageup', 'pagedown'].includes(k)) e.preventDefault();
    if (!running) return;
    if (sleeping) return;
    if (k === 'escape') { if (modalOpen) { if (currentModal !== 'stale') closeModal(); } else openMenu(); return; }
    if (modalOpen) { if (k === 'e' && currentModal === 'shop') closeModal(); else if (k === 'g' && currentModal === 'map') closeModal(); return; }
    if (keys[k]) { /* repetição */ } else keys[k] = true;
    if (e.repeat && k !== ' ') return;
    if (num) selectTool(+num - 1);
    else if (k === 'f') openEatFish();
    else if (k === 'q' || k === 'tab') cycleSeed(e.shiftKey ? -1 : 1);
    else if (k === 'c') callDog();
    else if (k === 'g') openMap();
    else if (k === 'm') toggleMusic();
    else if (k === 'n') toggleSfx();
    else if (r3d && k === 'r') cameraAtras();
    else if (r3d && k === 'v') cameraDistancia();
    else if (k === 'e') { const [tx, ty] = targetTile(); if (mouseMode) faceTo(tx, ty); interact(tx, ty); }
    else if (k === ' ') { const [tx, ty] = targetTile(); if (mouseMode) faceTo(tx, ty); useTool(tx, ty, false, e.repeat); }
  });
  window.addEventListener('keyup', e => { if (e.key) keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  function bindCanvas() {
    let direito = null;
    const palco = $('palco');      // o PAI dos dois canvas (#game e #game3d): o clique vale seja qual for o que está à vista
    palco.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouseMode = true; });
    palco.addEventListener('mouseleave', () => { mouse.on = false; });
    palco.addEventListener('mousedown', e => {
      if (!running || modalOpen) return; Snd.init();
      if (r3d && e.button === 2) { direito = [e.clientX, e.clientY]; return; }      // no 3D o botão direito também gira a câmera: só interage ao SOLTAR sem ter arrastado
      clica(e);
    });
    palco.addEventListener('mouseup', e => {
      const d = direito; if (e.button !== 2 || !d) return; direito = null;
      if (running && !modalOpen && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 6) clica(e);
    });
    const clica = e => {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouseMode = true;
      const [tx, ty] = hoverTile();
      if (!inb(tx, ty)) return;
      if (!inReach(tx, ty)) { toast('Muito longe — chegue mais perto', ''); return; }
      if (e.button === 2) interact(tx, ty); else useTool(tx, ty, true);
    };
    palco.addEventListener('contextmenu', e => e.preventDefault());
    palco.addEventListener('wheel', e => { if (!running || modalOpen || r3d) return;      // no 3D a roda aproxima a câmera (r3d/camera.js)
      e.preventDefault(); selectTool((S.tool + (e.deltaY > 0 ? 1 : TOOLS.length - 1)) % TOOLS.length); }, { passive: false });
    // toque
    const touch = $('touch'), st = $('stick'), kn = $('knob');
    const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    if (isTouch) touch.classList.remove('hidden');
    const sMove = e => {
      const t = [...e.changedTouches].find(t => t.identifier === stick.id); if (!t) return;
      const dx = t.clientX - stick.ox, dy = t.clientY - stick.oy, m = Math.min(1, Math.hypot(dx, dy) / 50);
      const a = Math.atan2(dy, dx); stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m;
      kn.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; e.preventDefault();
    };
    st.addEventListener('touchstart', e => { Snd.init(); const t = e.changedTouches[0]; stick.id = t.identifier; const r = st.getBoundingClientRect(); stick.ox = r.left + r.width / 2; stick.oy = r.top + r.height / 2; sMove(e); }, { passive: false });
    st.addEventListener('touchmove', sMove, { passive: false });
    const sEnd = e => { if ([...e.changedTouches].some(t => t.identifier === stick.id)) { stick.id = null; stick.x = stick.y = 0; kn.style.transform = ''; } };
    st.addEventListener('touchend', sEnd); st.addEventListener('touchcancel', sEnd);
    const tb = (id, fn) => $(id).addEventListener('touchstart', e => { e.preventDefault(); Snd.init(); if (running && !modalOpen) fn(); }, { passive: false });
    tb('tbAct', () => { mouseMode = false; const [tx, ty] = facingTile(); useTool(tx, ty, false); });
    tb('tbUse', () => { mouseMode = false; const [tx, ty] = facingTile(); interact(tx, ty); });
    tb('tbTool', () => selectTool((S.tool + 1) % TOOLS.length));
    tb('tbSeed', () => cycleSeed(1));
    tb('tbDog', () => callDog());
  }
  /* a câmera do 3D: R volta para trás do jogador (de novo: norte para cima), V troca entre três distâncias, Z e X giram, PageUp e PageDown inclinam */
  function cameraAtras() { if (r3d && r3d.atras(P.dir) === 'norte') toast('Câmera: norte para cima'); }
  function cameraDistancia() { if (r3d) toast('Câmera: ' + ['perto', 'média', 'longe'][r3d.distancia()]); }
  function cameraTeclas(dt) {
    if (!r3d || modalOpen) return; const g = (keys['x'] ? 1 : 0) - (keys['z'] ? 1 : 0), i = (keys['pageup'] ? 1 : 0) - (keys['pagedown'] ? 1 : 0);
    if (g || i) r3d.gira(g * 1.9 * dt * cfg.camSens, i * .9 * dt * cfg.camSens);
  }
  $('camAtras').addEventListener('click', () => { if (running && !modalOpen) cameraAtras(); });
  $('camDist').addEventListener('click', () => { if (running && !modalOpen) cameraDistancia(); });
  // assobia para os cachorros (o cachorro e o border collie): eles largam o passeio, vêm correndo e acompanham você por um tempo
  function callDog() {
    const was = Animals.dogFollowing();
    if (!Animals.callDog()) return;
    Snd.bark(); floatText(P.x, P.y - 96, 'Vem cá! 🐕', '#fff3c0', 96); setTimeout(() => { if (running && !Snd.muted) Snd.bark(); }, 280);
    toast(was ? 'Os cachorros continuam com você. 🐕🐕' : 'Você chamou o cachorro e o border collie! Eles estão vindo. 🐕🐕', 'good');
  }
  function toggleMusic() { Snd.init(); const off = Snd.toggleMusic(); $('btnMusic').textContent = off ? '🔕' : '🎵'; toast(off ? 'Música desligada' : 'Música ligada 🎵'); }
  function toggleSfx() { Snd.init(); const off = Snd.toggle(); $('btnMute').textContent = off ? '🔇' : '🔊'; toast(off ? 'Efeitos sonoros desligados' : 'Efeitos sonoros ligados'); }
  $('btnMute').addEventListener('click', toggleSfx);
  $('btnMusic').addEventListener('click', toggleMusic);
  $('btnMap').addEventListener('click', () => { if (running && !modalOpen && !sleeping) openMap(); });
  $('btnMenu').addEventListener('click', () => { if (running && !modalOpen) openMenu(); });

  /* ---------------- galinhas ---------------- */
  function spawnChickens() {
    chickens = [];
    for (let i = 0; i < N_CHICKENS; i++) chickens.push({ x: (COOP.x + .6 + i * .75) * TS, y: (COOP.y + 2.6 + (i % 2) * .6) * TS, tx: 0, ty: 0, dir: i % 2 ? 1 : -1, wait: rnd(0, 2), moving: false, peck: 0, off: rnd(0, 9) });
  }
  function updateChickens(dt) {
    for (const c of chickens) {
      if (c.cd > 0) c.cd -= dt; if (c.flee > 0) c.flee -= dt; if (c.hop > 0) c.hop -= dt;
      if (P.moving && !(c.flee > 0) && Math.hypot(c.x - P.x, c.y - P.y) < 72) {   // assusta as galinhas
        c.flee = 1.1; c.moving = true; c.hop = .3;
        const a = Math.atan2(c.y - P.y, c.x - P.x) + rnd(-.5, .5);
        c.tx = c.x + Math.cos(a) * 130; c.ty = c.y + Math.sin(a) * 90;
        if (!(c.cd > 0)) { Snd.cluck(); c.cd = 3; }
      }
      if (c.moving) {
        const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
        if (d < 3) { c.moving = false; c.wait = rnd(1, 4); }
        else {
          const spd = c.flee > 0 ? 105 : 38, nx = c.x + dx / d * spd * dt, ny = c.y + dy / d * spd * dt;
          if ((blocked(Math.floor(nx / TS), Math.floor(ny / TS)) || isWater(Math.floor(nx / TS), Math.floor(ny / TS))) && !blocked(Math.floor(c.x / TS), Math.floor(c.y / TS))) {      // (quem ficou sob uma muda recém-plantada pode sair)
            c.moving = false; c.wait = .5; }
          else { c.x = nx; c.y = ny; if (Math.abs(dx) > 2) c.dir = dx < 0 ? -1 : 1; }
        }
      } else {
        c.wait -= dt; c.peck = Math.sin(time * 9 + c.off) > .2 && c.wait > .3 ? 1 : 0;
        if (c.wait <= 0) {
          c.tx = (COOP.x + 1) * TS + rnd(-3.3, 4.2) * TS; c.ty = (COOP.y + 2.5) * TS + rnd(-1.4, 3) * TS; c.moving = true;
        }
      }
    }
    // pegar ovos ao chegar perto
    for (let i = eggs.length - 1; i >= 0; i--) {
      if (Math.hypot(eggs[i].x - P.x, eggs[i].y - P.y) < 30) takeEgg(i);
    }
  }

  /* ---------------- atualização ---------------- */
  function update(dt) {
    time += dt;
    if (SaveManager.session.isStale() && saveState !== 'stale' && saveState !== 'locked') setSaveState('stale');      // o indicador avisa já (o evento `storage` marca a aba velha antes do próximo save)
    if (SaveManager.session.isStale() && !staleShown && !modalOpen && !sleeping) showStaleModal();      // R2: avisa quando der (não por cima de loja/sono)
    if (!paused) {
      S.min += dt * MIN_PER_SEC;
      if (S.min >= DAY_END) { sleepSequence(true); return; }
      if (cooldown > 0) cooldown -= dt;
      movePlayer(dt);
      { const mv = P.moving && !(act && act.lock); P.wk += ((mv ? 1 : 0) - P.wk) * Math.min(1, dt * 11); P.idleT = (mv || act) ? 0 : P.idleT + dt; }
      if (act) {
        act.t += dt;
        if (!act.applied && act.t >= act.dur * .55) { act.applied = true; applyAct(act); }
        if (act.t >= act.dur) { act = null; cooldown = .04; }
      }
      if (keys[' '] && !act && cooldown <= 0 && !modalOpen) {
        const [tx, ty] = targetTile(); if (mouseMode) faceTo(tx, ty); useTool(tx, ty, false, true);
      }
      if (act && act.tool === 'regador' && act.t > act.dur * .3 && act.k === 'water' && Math.random() < .6) {
        const cx = (act.tx + .5) * TS, cy = (act.ty + .5) * TS;
        nasce({ k: 'dot', x: P.x + DX[P.dir] * 22, y: P.y - 34, vx: DX[P.dir] * 60 + rnd(-10, 10), vy: rnd(-10, 20), vz: DY[P.dir] * 60, g: 500, life: 0, max: .35, r: 2.2, c: '#9fdcff' }, 34, 14);      // vz: no 3D o jato também vai para o norte ou o sul
      }
      if (S.laid < 2 && S.min >= Animals.MIDDAY) {          // 2ª postura do dia
        S.laid = 2;
        if (layEggs()) { Snd.cluck(); toast('🥚 As galinhas botaram mais ovos! Pegue-os no galinheiro.', 'good'); }
      }
      updateChickens(dt);
      Animals.update(dt, S);
      if (lake) lake.update(dt, Pesca.activity(S));
      fishUpdate(dt);
      chirpT -= dt;
      if (chirpT <= 0) { chirpT = rnd(4, 11); if (S.min < 18 * 60 && !S.rain && !Snd.muted) Snd.chirp(); }
      if (time - lastSave > 25) { lastSave = time; save(); }
    }
    // partículas
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      if (p.k === 'fly' || p.k === 'catch') continue;
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    // chuva
    if (S && S.rain && running) {
      while (rain.length < 220) rain.push({ x: Math.random() * W, y: Math.random() * H, l: rnd(10, 22), s: rnd(700, 1000) });
      for (const r of rain) { r.y += r.s * dt; r.x -= r.s * .18 * dt; if (r.y > H) { r.y = -20; r.x = Math.random() * (W + 200); } if (r.x < -20) r.x = W + 10; }
    } else rain.length = 0;
    // atravessando o córrego: respingos e barulho de água rasa
    if (running && !paused && P.moving && Floresta.inWater(Math.floor(P.x / TS), Math.floor(P.y / TS))) { wadeT -= dt; if (wadeT <= 0) { wadeT = .26; ring(P.x, P.y - 2, 'rgba(215,240,255,.9)', 3, 15, .6); burst(P.x, P.y - 4, 3, ['#bfe9ff', '#ffffff'], { h: 4, min: 20, max: 60, up: 60, r0: 1.2, r1: 2.4, life: .6 }); if (!Snd.muted) Snd.wade(); } }
    // câmera
    const vw = W / zoom, vh = H / zoom;
    const tx = clamp(P.x - vw / 2, 0, Math.max(0, MW * TS - vw)), ty = clamp(P.y - 40 - vh / 2, MINY * TS, Math.max(MINY * TS, MHS * TS - vh));
    if (MW * TS < vw) cam.x = (MW * TS - vw) / 2; else cam.x = lerp(cam.x, tx, Math.min(1, dt * 8));
    if (MHT * TS < vh) cam.y = MINY * TS + (MHT * TS - vh) / 2; else cam.y = lerp(cam.y, ty, Math.min(1, dt * 8));
    for (const o of obs) if (o.shake > 0) o.shake -= dt;
    for (const t of trees) if (t.shake > 0) t.shake -= dt;
    if (shakeT > 0) shakeT -= dt;
    if (P.hop > 0) P.hop -= dt;
    updateAmbient(dt);
    // dinheiro "rola" até o valor real
    if (dispGold !== S.gold) {
      const prev = dispGold; dispGold += (S.gold - dispGold) * Math.min(1, dt * 7);
      if (Math.abs(S.gold - dispGold) < 1) dispGold = S.gold;
      setText('moneyTxt', fmt(dispGold));
      if (S.gold > prev && !hudCache.moneyBump) { hudCache.moneyBump = 1; bump($('money')); setTimeout(() => hudCache.moneyBump = 0, 350); }
    }
    moodT -= dt; if (moodT <= 0) { moodT = .5; Snd.setMood(S.rain ? 'rain' : (S.min >= 19.5 * 60 ? 'night' : 'day'), S.rain); }
    hudT += dt; if (hudT > .1) { hudT = 0; updateHud(); }
  }


  /* ---------------- ambiente animado ---------------- */
  function makeCloudSprites() {
    cloudSprites = [0, 1].map(v => Art.mk(360, 200, c => {
      const r = Art.mulberry32(50 + v);
      for (let i = 0; i < 9; i++) {
        const x = 60 + r() * 240, y = 60 + r() * 80, rad = 40 + r() * 50;
        const gr = c.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(10,35,10,.5)'); gr.addColorStop(1, 'rgba(10,35,10,0)');
        c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }));
  }
  function initAmbient() {
    clouds = []; butterflies = []; birds = []; flies = []; splashes = [];
    fauna = Fauna.create(Floresta.layout(), Floresta);
    for (let i = 0; i < 6; i++) clouds.push({ x: rnd(0, MW * TS), y: rnd(MINY * TS, MHS * TS), v: i % 2, s: rnd(1.3, 2.3), sp: rnd(9, 20) });
  }
  const BF_COLS = ['#ffb347', '#7fc8ff', '#ff9ad5', '#ffe66d', '#c9a0ff'];

  function updateAmbient(dt) {
    const vw = W / zoom, vh = H / zoom, dayOK = S.min < 18 * 60 && !S.rain, nn = nightness();
    for (const c of clouds) { c.x += c.sp * dt; if (c.x > MW * TS + 100) { c.x = -360 * c.s; c.y = rnd(MINY * TS, MHS * TS); } }
    // borboletas
    if (dayOK && butterflies.length < 6 && Math.random() < dt * 1.5)
      butterflies.push({ x: cam.x + rnd(0, vw), y: cam.y + rnd(0, vh), a: rnd(0, 6.28), sp: rnd(26, 46), t: rnd(0, 9), col: pick(BF_COLS), al: 0 });
    for (let i = butterflies.length - 1; i >= 0; i--) {
      const b = butterflies[i]; b.t += dt; b.a += Math.sin(b.t * 1.7 + b.sp) * 2.4 * dt;
      b.x += Math.cos(b.a) * b.sp * dt; b.y += Math.sin(b.a) * b.sp * dt * .7;
      b.al = dayOK ? Math.min(1, b.al + dt) : b.al - dt;
      if ((!dayOK && b.al <= 0) || b.x < cam.x - 260 || b.x > cam.x + vw + 260 || b.y < cam.y - 200 || b.y > cam.y + vh + 200) butterflies.splice(i, 1);
    }
    // pássaros cruzando o céu
    birdT -= dt;
    if (dayOK && birdT <= 0) {
      birdT = rnd(25, 50); const n = 1 + Math.floor(rnd(0, 3)), dir = Math.random() < .5 ? 1 : -1, y0 = cam.y + rnd(.1, .6) * vh;
      for (let k = 0; k < n; k++) birds.push({ x: dir > 0 ? cam.x - 80 - k * 46 : cam.x + vw + 80 + k * 46, y: y0 + rnd(-30, 30), dir, sp: rnd(110, 150), t: rnd(0, 9) });
      Snd.chirp();
    }
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i]; b.t += dt; b.x += b.dir * b.sp * dt; b.y += Math.sin(b.t * 2) * 12 * dt;
      if (b.x < cam.x - 300 || b.x > cam.x + vw + 300) birds.splice(i, 1);
    }
    // vagalumes à noite
    if (nn > .35 && !S.rain) {
      while (flies.length < 24) flies.push({ x: cam.x + rnd(0, vw), y: cam.y + rnd(0, vh), a: rnd(0, 6.28), t: rnd(0, 9), ph: rnd(0, 6.28) });
    } else if (flies.length) flies.length = Math.max(0, flies.length - 1);
    for (const f of flies) {
      f.t += dt; f.a += Math.sin(f.t * 1.3 + f.ph) * 2 * dt; f.x += Math.cos(f.a) * 18 * dt; f.y += Math.sin(f.a) * 14 * dt - 2 * dt;
      if (f.x < cam.x - 40) f.x += vw + 80; else if (f.x > cam.x + vw + 40) f.x -= vw + 80;
      if (f.y < cam.y - 40) f.y += vh + 80; else if (f.y > cam.y + vh + 40) f.y -= vh + 80;
    }
    // a vida das matas (fauna.js): de dia e sem chuva os pássaros aparecem; os eventos viram som
    if (fauna) { Fauna.update(fauna, dt, { px: P.x, py: P.y, day: S.min < 18 * 60, rain: S.rain, night: S.min >= Fauna.Q.rest, min: S.min, blocked }); for (const ev of Fauna.drain(fauna)) faunaSound(ev); queixadaFx(dt); }
    // folhas ao vento
    leafT -= dt;
    if (leafT <= 0 && !S.rain && S.min < 19 * 60) {
      leafT = rnd(.5, 1.3);
      parts.push({ k: 'leaf', x: cam.x + rnd(-100, vw), y: cam.y - 10, vx: rnd(18, 45), vy: rnd(24, 46), g: 0, life: 0, max: rnd(5, 8), r: rnd(2.5, 4), c: pick(['#7bc043', '#a8d65a', '#d9a441']), rot: rnd(0, 6) });
    }
    // respingos de chuva (espaço de tela)
    if (S.rain) {
      if (Math.random() < dt * 45) splashes.push({ x: Math.random() * W, y: Math.random() * H, l: 0 });
    }
    for (let i = splashes.length - 1; i >= 0; i--) { splashes[i].l += dt; if (splashes[i].l > .35) splashes.splice(i, 1); }
  }

  /* ---------------- a vida das matas: formigas, besouros e pássaros ---------------- */
  let macacoToastT = -999, faunaSndP = 0, hissToastT = -99, harpToastT = -99;
  function faunaSound(ev) {
    if ((ev.kind === 'drink') && running) ring(ev.x, ev.y - 2, 'rgba(220,242,255,.9)', 2, 13, .75);      // marolas na água de quem bebe
    if (ev.t === 'p') {                                  // a pantera: ouve-se de mais longe (14 tiles); o rugido do bote e o rosnado têm o seu próprio intervalo
      const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS; if (Snd.muted || !running || d > 14 || time - faunaSndP < 1) return;
      faunaSndP = time; Snd.pantera(ev.kind, clamp(1 - d / 14, .2, 1)); return;
    }
    if ((ev.t === 'j' || ev.t === 'c') && running) {      // jacaré e capivara: respingos (o visual não depende do som), chiado/bote do jacaré (susto, sem dano) e os sons
      const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS;
      if (ev.kind === 'splash' || ev.kind === 'snatch') { ring(ev.x, ev.y, 'rgba(225,245,255,.85)', 4, 26, .8); burst(ev.x, ev.y - 4, ev.kind === 'snatch' ? 14 : 7, ['#bfe9ff', '#ffffff', '#8fd0f0'], { h: 4, min: 25, max: 90, up: 90, r0: 1.4, r1: 3, life: .8 }); }
      if (ev.t === 'j' && ev.kind === 'snap' && d < 5) shakeT = Math.max(shakeT, .2);
      if (ev.t === 'j' && ev.kind === 'hiss' && d < 6 && time - hissToastT > 45) { hissToastT = time; toast('🐊 Chiii! O jacaré não gosta de visita: dê espaço a ele.', 'bad'); }
      if (Snd.muted || d > 12 || time - faunaSndP < .6) return;
      faunaSndP = time; if (ev.t === 'j') Snd.jacare(ev.kind, clamp(1 - d / 12, .2, 1)); else Snd.capivara(ev.kind, clamp(1 - d / 12, .2, 1)); return;
    }
    if (ev.t === 'h') {                                  // harpia: ouve-se de longe (16 tiles); o mergulho avisa o jogador (uma vez por 40 s); penas ao pegar a presa, migalhas ao comer
      const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS;
      if (running && ev.kind === 'strike' && d < 14 && time - harpToastT > 40) { harpToastT = time; toast('🦅 A harpia mergulhou sobre uma preguiça! Corra até lá para espantá-la.', 'bad'); }
      if (running && ev.kind === 'scare' && d < 12 && time - harpToastT > 25) { harpToastT = time; toast('🦅 A harpia foi embora (e a preguiça respira aliviada).', 'good'); }
      if (running && ev.kind === 'kill') burst(ev.x, ev.y - ev.h, 10, ['#2b2f3a', '#e9edf2', '#454b5a'], { h: ev.h, min: 15, max: 60, up: -20, r0: 1.4, r1: 3, life: 1.1, g: 70 });
      if (running && ev.kind === 'eat') burst(ev.x, ev.y - 10, 2, ['#8a5a32', '#6a4020'], { h: 10, min: 8, max: 26, up: 24, r0: 1.2, r1: 2.2, life: .7, g: 70 });
      if (ev.kind === 'eat' || Snd.muted || !running || d > 16 || time - faunaSndP < 1) return;
      faunaSndP = time; Snd.harpia(ev.kind, clamp(1 - d / 16, .2, 1)); return;
    }
    if (ev.t === 's') {                                  // preguiça: folhinha que cai quando mastiga (visual), "ai-ai" do aceno e o baque da queda (som, só perto)
      if (ev.kind === 'munch' && running) burst(ev.x, ev.y - ev.h, 2, ['#6fbf3a', '#3f9a3c', '#9bd45a'], { h: ev.h, alto: 150 - ev.h, min: 4, max: 14, up: -6, r0: 1.4, r1: 2.4, life: 1.1, g: 40 });
      if (ev.kind === 'thud' && running) burst(ev.x, ev.y, 8, ['#b8a07a', '#9a8460', '#6fbf3a'], { min: 10, max: 40, up: 30, r0: 1.4, r1: 3, life: .7, g: 80 });
      const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS; if (ev.kind === 'munch' || Snd.muted || !running || d > 9 || time - faunaSndP < .6) return;
      faunaSndP = time; Snd.preguica(ev.kind, clamp(1 - d / 9, .2, 1)); return;
    }
    if (ev.t === 'e' || ev.t === 'm') {                   // esquilo e macaco-prego: cascas, terra e folhas (visual) e os sons, só perto
      const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS; if (!running) return;
      if (ev.kind === 'enterra') burst(ev.x, ev.y, 7, ['#7a5230', '#9a7046', '#5c3d22'], { min: 10, max: 40, up: 36, r0: 1.2, r1: 2.4, life: .7, g: 90 });
      else if (ev.kind === 'quebra' || ev.kind === 'toc') burst(ev.x, ev.y - 5, ev.kind === 'toc' ? 2 : 9, ['#d8933a', '#7a4418', '#f3e6c8'], { h: 5, min: 15, max: 55, up: 45, r0: 1.1, r1: 2.3, life: .7, g: 100 });
      else if (ev.kind === 'derruba') burst(ev.x, ev.y - ev.h + 10, 8, ['#6fbf3a', '#f0b04a', '#3f9a3c'], { h: ev.h - 10, min: 8, max: 34, up: -8, r0: 1.4, r1: 2.8, life: 1.2, g: 70 });
      if (ev.kind === 'quebra' && d < 9 && time - macacoToastT > 240) { macacoToastT = time; toast('🐒 O macaco-prego usou uma pedra para quebrar o coco!', 'good'); }
      if (Snd.muted || d > 10 || time - faunaSndP < (ev.kind === 'toc' ? .3 : .6)) return;
      faunaSndP = time; Snd[ev.t === 'e' ? 'esquilo' : 'macaco'](ev.kind, clamp(1 - d / 10, .2, 1)); return;
    }
    if (ev.t === 'q' && ev.kind === 'eat' && running) burst(ev.x, ev.y - 10, 4, ['#d8933a', '#f0b04a', '#7a4418'], { h: 10, min: 15, max: 50, up: 45, r0: 1.2, r1: 2.4, life: .8 });      // migalhas do fruto da acuri (o visual não depende do som)
    if (Snd.muted || !running || time - faunaSndT < .5) return;
    const d = Math.hypot(ev.x - P.x, ev.y - P.y) / TS; if (d > 10) return;
    faunaSndT = time; const v = clamp(1 - d / 10, .15, 1);
    if (ev.t === 'call') Snd.call(ev.call, v); else if (ev.t === 'q') Snd.queixada(ev.kind, v); else Snd.flutter(v);
  }
  let zzT = 2;
  function queixadaFx(dt) {                              // poeira de quem corre e os "z" de quem dorme (só o que aparece na tela)
    if (!fauna) return;
    const vw = W / zoom, vh = H / zoom, seen = m => r3d ? r3d.naTela(m.x, m.y) : m.x > cam.x - 40 && m.x < cam.x + vw + 40 && m.y > cam.y - 40 && m.y < cam.y + vh + 80;
    zzT -= dt; let z = false; if (zzT <= 0) { zzT = rndFx(1.6, 3); z = true; }
    for (const m of [...fauna.capivaras, ...fauna.jacares]) if ((m.act === 'walk' || m.act === 'run' || m.act === 'lunge') && seen(m) && Floresta.inWater(Math.floor(m.x / TS), Math.floor(m.y / TS)) && acasoFx() < dt * 5) ring(m.x, m.y + 1, 'rgba(225,245,255,.8)', 3, 16, .6);      // marolas de quem anda dentro d'água
    for (const s of fauna.sloths) if ((s.act === 'sleep' || s.act === 'curl') && z && seen(s) && acasoFx() < .5) floatText(s.x + (s.act === 'curl' ? s.bx * 14 : s.side === 'left' ? -14 : 14), s.y - s.h - (s.act === 'curl' ? 24 : 20), 'z', '#cfe3ff', s.h + (s.act === 'curl' ? 24 : 20)).alto = s.act === 'curl' ? 157 - s.h : 0;      // (no 3D o galho fica mais alto: mata.js, GALHO)
    for (const m of fauna.queixadas) {
      if (!seen(m)) continue;
      if (m.act === 'run' && acasoFx() < dt * 9) burst(m.x - Math.cos(m.ang) * 14, m.y - 2, 1, ['#b8a07a', '#9a8460', '#cdb98f'], { h: 2, min: 8, max: 26, up: 22, r0: 1.6, r1: 3.4, life: .8, g: 60 });
      else if (m.act === 'sleep' && z && acasoFx() < .5) floatText(m.x + (m.side === 'left' ? -14 : 14), m.y - 22, 'z', '#cfe3ff', 22);
    }
  }
  function drawAztecas(t) {                              // as formigas Azteca subindo e descendo o tronco da embaúba (desenhadas dentro do balanço da árvore)
    const seed = t.x * 31 + t.y * 17;
    for (let k = 0; k < Fauna.AZTECA.perTree; k++) {
      const a = Fauna.aztecaAt(seed, k, time), p = Art.embaubaTrunk(t.v, a.f);
      Art.drawAnt(g, p.x + a.off * p.w / 10, p.y, a.dir > 0 ? -Math.PI / 2 : Math.PI / 2, time * .9 + k, '#d98a1e', null, 1.2);
    }
  }
  function drawFaunaGround(vx0, vy0, vx1, vy1) {         // as filas de saúvas no chão (por baixo de tudo)
    if (!fauna) return;
    const seen = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
    for (const tr of fauna.trails) {
      const a = tr.pts[0], b = tr.pts[tr.pts.length - 1];
      if (!seen((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 260)) continue;
      g.save(); g.strokeStyle = 'rgba(60,36,18,.2)'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 1; i < tr.pts.length; i++) g.lineTo(tr.pts[i][0], tr.pts[i][1]); g.stroke(); g.restore();
      for (const an of tr.ants) { const p = Fauna.antAt(tr, an); if (!seen(p.x, p.y, 16)) continue; Art.drawAnt(g, p.x, p.y, p.ang, time + an.u * .1, '#45210f', an.carry ? (an.leaf ? '#8ad44f' : '#5fbf3a') : null, 1.15); }
    }
  }
  const temFruto = t => { const f = fauna && fauna.frutas[t.x + ',' + t.y]; return !f || f.frutos > 0; };      // jerivá e ingazeiro: ainda há fruto no pé?
  function drawFaunaSorted(list, vx0, vy0, vx1, vy1) {   // formigueiros, besouros e pássaros empoleirados: entram na ordem de profundidade com as árvores
    if (!fauna) return;
    const seen = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
    for (const n of fauna.nests) if (seen(n.x, n.y, 60)) list.push({ y: n.y + 4, d: () => g.drawImage(Art.nests[n.v], n.x - 38, n.y - 30) });
    for (const e of fauna.beetles) if (e.al > 0 && seen(e.x, e.y, 30)) list.push({ y: e.y, d: () => Art.drawBeetle(g, e.k, e.x, e.y, e.ang, e.leg, e.state === 'walk', e.al) });
    for (const m of fauna.queixadas) if (seen(m.x, m.y - 40, 70)) list.push({ y: m.y, d: () => drawQueixada(m) });
    for (const c of fauna.carcasses) if (seen(c.x, c.y - 40, 70)) list.push({ y: c.y, d: () => drawQueixada(c, Math.min(1, (Fauna.P.carcass - c.age) / 8)) });
    for (const p of fauna.panthers) if (p.al > 0 && seen(p.x, p.y - 60, 130)) list.push({ y: p.y, d: () => drawPantera(p) });
    for (const s of fauna.sloths) if (!s.inTree && seen(s.x, s.y - s.h - 30, 70)) list.push({ y: s.y, d: () => drawPreguica(s) });
    for (const hp of fauna.harpies) if (!harpyAir(hp) && seen(hp.x, hp.y - hp.h - 30, 90)) list.push({ y: hp.y + 2, d: () => drawHarpia(hp) });      // (a harpia no poleiro ou no chão; em voo: drawFlyers, por cima das copas)      // (as penduradas e as subindo o tronco são desenhadas junto da embaúba: drawPreguicaTree)
    for (const l of [fauna.esquilos, fauna.macacos]) for (const a of l) if (a.act !== 'jump' && a.al > 0 && seen(a.x, a.y - a.h, 80)) list.push({ y: a.y, d: () => drawArboreo(a) });      // (os que estão pulando: drawFlyers)
    for (const d of fauna.decor) if (seen(d.x, d.y - 40, 90)) list.push({ y: d.y, d: () => drawBrejo(d) });
    for (const m of fauna.capivaras) if (seen(m.x, m.y - 30, 70)) list.push({ y: m.y, d: () => drawCapivara(m) });
    for (const j of fauna.jacares) if (seen(j.x, j.y - 30, 110)) list.push({ y: j.y, d: () => drawJacare(j) });
    for (const b of fauna.birds) if (b.state === 'perch' && b.al > 0 && seen(b.x, b.y - b.h, 90)) list.push({ y: b.y + 2, d: () => Art.drawBird(g, Art.birds, b, time) });
  }
  function drawBrejo(d) {                               // os adereços do brejo: aguapés (boiam), taboas (balançam ao vento), ninho com ovos, toca da capivara
    const Z = Fauna.BREJO, im = BRIMGS.frames && BRIMGS.frames[d.prop]; if (!im) return;
    const sc = Z.scale[d.prop], w = Z.cell[0] * sc, h = Z.cell[1] * sc;
    g.save(); g.translate(d.x, d.y + (d.prop === 'aguape' ? Math.sin(time * 1.1 + d.ph) * 1.2 : 0));
    if (d.prop === 'taboa') g.transform(1, 0, Math.sin(time * 1.6 + d.x * .01) * .05 * windAmt(), 1, 0, 0);
    g.drawImage(im, -w / 2, -h + 2 * sc, w, h); g.restore();
  }
  const ripple = (x, y, k, rx, ry) => { g.strokeStyle = `rgba(235,250,255,${.6 * (1 - k)})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, rx + k * 16, ry + k * 6, 0, 0, 7); g.stroke(); };
  function drawCapivara(m) {                            // pose estática (capyFrame): aqui se escala, ancora nos pés e dá vida (passo, respirar, abaixar a cabeça para pastar, marolas ao nadar)
    const Z = Fauna.CAPIVARA, f = Fauna.capyFrame(m), img = CAPIMGS.frames && CAPIMGS.frames[f.row]; if (!img) return;
    const swim = m.act === 'swim', moving = m.act === 'walk' || m.act === 'run', sc = Z.scale * (f.row === 'filhote' || swim ? 1 : m.size), w = Z.cell[0] * sc, h = Z.cell[1] * sc;
    if (!swim) Art.shadow(g, m.x, m.y - 1, Z.foot[f.row] * sc * .45, 4.5, .28);
    g.save(); g.translate(m.x, m.y - (moving ? Math.abs(Math.sin(m.clk * (m.act === 'run' ? 11 : 6))) * (m.act === 'run' ? 2.6 : 1.6) : swim ? Math.sin(m.clk * 1.5) * .8 : 0));
    if (m.act === 'graze') { const k = Math.max(0, Math.sin(m.clk * 2.2)); g.rotate((f.flip ? 1 : -1) * k * .05); g.translate(0, k * 1.2); }
    else if (moving) g.rotate(Math.sin(m.clk * 8) * .025);
    else g.scale(1, 1 + Math.sin(m.clk * 1.7 + m.id) * .012);
    if (f.flip) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h + 2 * sc, w, h); g.restore();
    if (swim) { ripple(m.x, m.y + 1, (m.clk * .7) % 1, 10, 3.5); ripple(m.x, m.y + 1, (m.clk * .7 + .5) % 1, 10, 3.5); g.fillStyle = 'rgba(78,150,185,.5)'; g.beginPath(); g.ellipse(m.x, m.y + 1.5, w * .3, 4, 0, 0, 7); g.fill(); }      // o corpo fica debaixo d'água
  }
  function drawJacare(j) {                              // o jacaré: de lado nadando, de frente à espreita (só olhos e focinho), de boca aberta no sol / chiando / no bote
    const Z = Fauna.JACARE, f = Fauna.jacareFrame(j), img = JACIMGS.frames && JACIMGS.frames[f.row]; if (!img) return;
    const sc = Z.scale * j.size, w = Z.cell[0] * sc, h = Z.cell[1] * sc, shake = j.act === 'hiss' || j.act === 'snap';
    if (!f.water) Art.shadow(g, j.x, j.y - 1, Z.foot[f.row] * sc * .42, 5, .3);
    g.save(); g.translate(j.x + (shake ? Math.sin(time * 60) * 1.4 : 0), j.y + (f.water ? Math.sin(j.clk * 1.3) * .9 : 0));
    if (j.act === 'sun') g.scale(1, 1 + Math.sin(j.clk * 1.3) * .012); else if (j.act === 'snap' || j.act === 'lunge') g.rotate((f.flip ? 1 : -1) * -.05);
    if (f.flip) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h + 2 * sc, w, h); g.restore();
    if (f.water) { const k = (j.clk * .5) % 1; ripple(j.x, j.y + 1, k, w * .3, 4); ripple(j.x, j.y + 1, (k + .5) % 1, w * .3, 4); g.fillStyle = j.act === 'float' ? 'rgba(78,150,185,.62)' : 'rgba(78,150,185,.5)'; g.beginPath(); g.ellipse(j.x, j.y + 1.5, w * (j.act === 'float' ? .4 : .36), j.act === 'float' ? 8 : 6, 0, 0, 7); g.fill(); }
  }
  function drawPantera(p) {                             // a pantera: quadro do fauna.js (ação + direção); aqui se escala, ancora nos pés e dá vida (respirar, abaixar a cabeça para beber/comer, agachar ao espreitar)
    const Z = Fauna.PANTERA, f = Fauna.pantherFrame(p), img = PAIMGS.frames && PAIMGS.frames[f.row] && PAIMGS.frames[f.row][f.frame]; if (!img) return;
    const sc = Z.h / Z.ref, w = Z.cell[0] * sc, h = Z.cell[1] * sc, moving = p.act === 'walk' || p.act === 'stalk' || p.act === 'chase' || p.act === 'flee', side = p.side === 'right' ? 1 : -1;
    g.save(); g.globalAlpha = p.al; Art.shadow(g, p.x, p.y - 1, Z.foot[f.row] * sc * .5, 6, .32);
    g.translate(p.x, p.y - (moving ? Math.abs(Math.sin(p.clk * (p.act === 'walk' || p.act === 'stalk' ? 5 : 10) * Math.PI)) * (p.act === 'walk' || p.act === 'stalk' ? .8 : 2.2) : 0));
    if (p.act === 'drink' || p.act === 'eat') { const k = (Math.sin(p.clk * 3) + 1) / 2; g.rotate(side * (.06 + k * .06)); g.translate(0, 2 + k * 1.6); }      // cabeça baixa
    else if (p.act === 'stalk') g.scale(1, .95);                                                                                                         // espreita agachada
    else if (p.act === 'idle') g.scale(1, 1 + Math.sin(p.clk * 1.6) * .012);                                                                              // respira
    else if (p.act === 'snarl' || p.act === 'kill') g.scale(1 + Math.sin(p.clk * 16) * .012, 1);
    g.drawImage(img, -w / 2, -h + 2 * sc, w, h); g.restore();
  }
  function drawQueixada(m, alpha) {                            // um queixada do bando: o quadro vem do fauna.js (ação + direção), aqui só se escala, ancora nos pés e dá vida (balanço, fuçar, respirar)
    const Z = Fauna.QUEIXADA, f = Fauna.queixadaFrame(m), img = QIMGS.frames && QIMGS.frames[f.row] && QIMGS.frames[f.row][f.frame]; if (!img) return;
    const sc = Z.h / Z.ref * m.size, w = Z.cell[0] * sc, h = Z.cell[1] * sc, moving = m.act === 'walk' || m.act === 'run';
    Art.shadow(g, m.x, m.y - 1, Z.foot[f.row] * sc * .5, 5 * m.size + 1, .3 * (alpha === undefined ? 1 : alpha));
    g.save(); if (alpha !== undefined) g.globalAlpha = alpha; g.translate(m.x, m.y - (moving ? Math.abs(Math.sin(m.clk * Z.fps[m.act] * Math.PI)) * (m.act === 'run' ? 2 : 1) : 0));
    if (m.act === 'eat' || m.act === 'drink') {           // fuça o chão (ou bebe): a cabeça desce e sobe
      const k = Math.max(0, Math.sin(m.clk * 5)), side = m.dir === 'right' ? 1 : m.dir === 'left' ? -1 : 0;
      g.rotate(side * k * .08); g.translate(0, k * 1.6); if (!side) g.scale(1, 1 - k * .035);
    } else if (m.act === 'sleep') g.scale(1, 1 + Math.sin(m.clk * 1.5) * .014);      // respira
    g.drawImage(img, -w / 2, -h + 3 * sc, w, h); g.restore();
  }
  function drawPreguica(s) {                          // uma preguiça no chão (ou caindo do galho): o quadro vem do fauna.js (ação + direção); aqui só se escala, ancora nos pés e dá vida (balanço, respirar, mastigar)
    const Z = Fauna.PREGUICA, f = Fauna.slothFrame(s), img = SLIMGS.frames && SLIMGS.frames[f.row] && SLIMGS.frames[f.row][f.frame]; if (!img) return;
    const sc = Z.h / Z.ref, w = Z.cell[0] * sc, h = Z.cell[1] * sc, moving = s.act === 'walk' || s.act === 'run', dead = s.act === 'dead';
    Art.shadow(g, s.x, s.y - 1, Z.foot[f.row] * sc * .5, 5, .3 * (1 - clamp(s.h / 140, 0, .75)));
    g.save(); if (dead) g.globalAlpha = clamp((Fauna.SL.carcass - s.deadT) / 10, 0, 1);                              // a carcaça desbota no fim (a harpia terminou de comer)
    g.translate(s.x, s.y - s.h - (moving ? Math.abs(Math.sin(s.clk * Z.fps[s.act] * Math.PI)) * 1.2 : 0));
    if (s.act === 'sleep') g.scale(1, 1 + Math.sin(s.clk * 1.2) * .016);                       // respira
    else if (dead && s.h > 0) g.rotate(s.clk * 5 * (s.side === 'left' ? -1 : 1));              // despenca rodando
    g.drawImage(img, -w / 2, -h + Z.padBottom * sc, w, h); g.restore();
  }
  function drawPreguicaTree(t) {                       // as preguiças DESTA embaúba (já dentro do balanço da árvore, origem = base da imagem): penduradas no galho, encolhidas em bolinha, ou subindo/descendo o tronco de costas
    if (!fauna) return;
    const Z = Fauna.PREGUICA, SLc = Fauna.SL, H = SLc.branchH[t.v], sc = Z.h / Z.ref, w = Z.cell[0] * sc, h = Z.cell[1] * sc;
    for (const s of fauna.sloths) {
      if (!s.inTree || s.home.x !== t.x || s.home.y !== t.y) continue;
      const f = Fauna.slothFrame(s), img = SLIMGS.frames && SLIMGS.frames[f.row] && SLIMGS.frames[f.row][f.frame]; if (!img) continue;
      if (Z.branchRows.includes(f.row)) {              // o topo do galho na altura do galho, um pouco para o lado do tronco; o jogo balança o corpo de leve (e mastiga)
        const p = Art.embaubaAt(t.v, H), x = p.x + s.bx * SLc.side, breath = f.row === 'curl_down' ? Math.sin(s.clk * 1.1 + s.id) * .018 : 0, munch = f.row === 'hang_down' && !s.looking ? Math.max(0, Math.sin(s.clk * 5 + s.id)) : 0;
        g.save(); g.translate(x, p.y - Z.padTop * sc); g.rotate(Math.sin(time * .8 + s.id) * .02);
        g.translate(0, munch * .9); g.scale(1, 1 + breath);
        g.drawImage(img, -w / 2, 0, w, h); g.restore();
      } else {                                          // no tronco: os pés sobem de 0 até (galho - a altura do corpo), para a cabeça chegar ao galho quando ela se pendura
        const fh = s.u * Math.max(0, H - Z.h), p = Art.embaubaAt(t.v, fh);
        g.drawImage(img, p.x - w / 2, p.y - h + Z.padBottom * sc, w, h);
      }
    }
  }
  function drawArboreo(a) {                           // esquilo ou macaco-prego: na copa, no tronco, no chão ou no meio de um pulo. O quadro vem do fauna.js; aqui se escala, ancora nos pés e espelha
    const Z = a.E, f = Fauna.arboreoFrame(a), S_ = a.especie === 'macaco' ? MAIMGS : ESIMGS, img = S_.frames && S_.frames[f.row] && S_.frames[f.row][f.frame]; if (!img) return;
    const sc = Z.scale * a.size, w = Z.cell[0] * sc, h = Z.cell[1] * sc, tronco = a.act === 'climb' || a.act === 'descend';
    if (a.h < 40 && !tronco) Art.shadow(g, a.x, a.y - 1, a.especie === 'macaco' ? 17 * a.size : 11, 4, .28);
    if (a.act === 'crack') { g.fillStyle = '#b5702c'; g.beginPath(); g.ellipse(a.x + (a.side === 'left' ? -1 : 1) * 21 * a.size, a.y - 2, 5, 4, 0, 0, 7); g.fill(); g.fillStyle = '#7a4418'; g.fillRect(a.x + (a.side === 'left' ? -1 : 1) * 21 * a.size - 4, a.y - 2, 8, 1.4); }      // o coco que ele está quebrando
    g.save(); g.globalAlpha = a.al; g.translate(a.x + (a.act === 'derruba' ? Math.sin(a.clk * 30) * 2 : 0), a.y - a.h);
    if (a.act === 'jump') g.rotate((a.side === 'left' ? -1 : 1) * (a.u - .5) * .7);
    if (f.flip) g.scale(-1, 1);
    g.drawImage(img, -w / 2, -h + Z.padBottom * sc, w, h); g.restore();
  }
  const harpyAir = hp => hp.act === 'move' || hp.act === 'hunt' || hp.act === 'dive' || hp.act === 'grab' || (hp.act === 'descend' && hp.h > 30);
  function drawHarpia(hp) {                           // a harpia: o quadro vem do fauna.js (ação + direção); aqui só se escala e ancora (pés, ou o centro do corpo no voo), com a sombra no chão
    const Z = Fauna.HARPIA, f = Fauna.harpyFrame(hp), img = HAIMGS.frames && HAIMGS.frames[f.row] && HAIMGS.frames[f.row][f.frame]; if (!img) return;
    const sc = Z.h / Z.ref, w = Z.cell[0] * sc, h = Z.cell[1] * sc, center = Z.centerRows.includes(f.row), air = harpyAir(hp), onPerch = hp.act === 'perch' || hp.act === 'sleep' || hp.act === 'call' || hp.act === 'landing' || (hp.act === 'takeoff' && hp.h > 40);
    if (!onPerch) Art.shadow(g, hp.x, hp.y, Z.foot[f.row] * sc * .5, 5 + (air ? 2 : 0), .3 * (air ? clamp(1 - hp.h / 300, .25, 1) : 1));
    const bob = air ? Math.sin(time * 3 + hp.id) * 1.5 : hp.act === 'sleep' ? Math.sin(hp.clk * 1.2) * .6 : 0;
    g.save(); g.translate(hp.x, hp.y - hp.h + bob);
    if (hp.act === 'dive') g.rotate((hp.side === 'left' ? -1 : 1) * .12);
    if (center) g.drawImage(img, -w / 2, -h / 2, w, h); else g.drawImage(img, -w / 2, -h + Z.padBottom * sc, w, h);
    g.restore();
  }
  function drawFlyers(vx0, vy0, vx1, vy1) {             // pássaros da mata em voo: por cima de tudo (passam sobre as copas)
    if (!fauna) return;
    for (const b of fauna.birds) if (b.state === 'fly' && b.al > 0 && b.x > vx0 - 120 && b.x < vx1 + 120 && b.y - b.h > vy0 - 120 && b.y - b.h < vy1 + 120) Art.drawBird(g, Art.birds, b, time);
    for (const l of [fauna.esquilos, fauna.macacos]) for (const a of l) if (a.act === 'jump' && a.x > vx0 - 90 && a.x < vx1 + 90 && a.y - a.h > vy0 - 90 && a.y - a.h < vy1 + 90) drawArboreo(a);
    for (const hp of fauna.harpies) if (harpyAir(hp) && hp.x > vx0 - 150 && hp.x < vx1 + 150 && hp.y - hp.h > vy0 - 150 && hp.y - hp.h < vy1 + 150) drawHarpia(hp);
  }

  function drawSkyLife() {
    // sombras de pássaros e borboletas no chão + corpos
    for (const b of butterflies) {
      const fy = b.y - 26 + Math.sin(b.t * 2.3) * 5, flap = Math.abs(Math.cos(b.t * 16));
      g.save(); g.globalAlpha = b.al * .16; g.fillStyle = '#000'; g.beginPath(); g.ellipse(b.x, b.y + 4, 5, 2, 0, 0, 7); g.fill(); g.restore();
      g.save(); g.globalAlpha = b.al; g.translate(b.x, fy); g.rotate(Math.cos(b.a) * .25); g.scale(1.6, 1.6);
      g.fillStyle = b.col; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .6;
      for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * 3.4 * (.35 + flap * .65), -1.5, 4 * (.3 + flap * .7), 5.4, sx * -.45, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = '#2b1a0a'; g.fillRect(-.8, -4.5, 1.6, 9);
      g.restore();
    }
    for (const b of birds) {
      g.save(); g.globalAlpha = .14; g.fillStyle = '#000'; g.beginPath(); g.ellipse(b.x + 14, b.y + 70, 9, 3, 0, 0, 7); g.fill(); g.restore();
      const fl = Math.sin(b.t * 13) * 6;
      g.save(); g.translate(b.x, b.y - 34 + Math.sin(b.t * 2) * 3); g.scale(b.dir, 1);
      g.strokeStyle = '#2d2a2a'; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-10, -fl); g.quadraticCurveTo(-5, -fl * .3 - 3, 0, 0); g.quadraticCurveTo(5, -fl * .3 - 3, 10, -fl); g.stroke();
      g.fillStyle = '#2d2a2a'; g.beginPath(); g.ellipse(1, 1, 4, 2.4, 0, 0, 7); g.fill();
      g.restore();
    }
  }

  /* ---------------- desenho ---------------- */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    g.imageSmoothingQuality = 'high';                 // mudar o tamanho do canvas reseta o contexto
    zoom = clamp(Math.min(W / 1180, H / 720), .62, 1.5);
    if (r3d) r3d.redimensiona();
  }

  function lightColor() {
    const h = S.min / 60;
    const stops = [[6, [255, 212, 168]], [8, [255, 255, 255]], [17, [255, 255, 255]], [19, [255, 196, 146]], [21, [124, 132, 200]], [24, [78, 90, 160]]];
    let c = stops[stops.length - 1][1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (h >= stops[i][0] && h <= stops[i + 1][0]) { const t = (h - stops[i][0]) / (stops[i + 1][0] - stops[i][0]); c = stops[i][1].map((v, j) => lerp(v, stops[i + 1][1][j], t)); break; }
    }
    if (S.rain) c = [c[0] * .74, c[1] * .8, c[2] * .9];
    return c;
  }
  const nightness = () => clamp((S.min / 60 - 18) / 3, 0, 1);

  const windAmt = () => (.7 + .5 * Math.sin(time * .35) + .25 * Math.sin(time * 1.1)) * (S.rain ? 1.8 : 1);

  const WALK_FREQ = 8;                 // rad/s da fase de caminhada (1 passo = pi)

  // o quadro vem da FASE da caminhada (ciclo de `loop` quadros por passada dupla); parado = quadro de repouso. Sem pernas girando por código:
  // as pernas já estão desenhadas em cada quadro. Fica o respiro parado, o avanço ao usar ferramenta e o pulo.
  function drawPlayerSprite() {
    const W = WALKERS[CHAR.id], dir = P.dir, wk = P.wk, name = DIR_NAMES[dir], loop = W.loop[name], ph = P.walkT * WALK_FREQ / (2 * Math.PI);
    const fr = wk > .12 ? loop[Math.floor(((ph % 1) + 1) % 1 * loop.length)] : W.idle[name];
    const img = IMGS.walk[name][fr], sc = 104 / W.ref, w = img.width * sc, h = img.height * sc;
    const bob = Math.sin(time * 2) * .6 * (1 - wk);
    let ox = 0, oy = 0;
    if (act) { const k = Math.sin(clamp(act.t / act.dur, 0, 1) * Math.PI); ox = DX[dir] * 5 * k; oy = DY[dir] * 4 * k + 2 * k; }
    const hop = P.hop > 0 ? Math.sin(P.hop / .3 * Math.PI) * 14 : 0;
    g.drawImage(img, P.x + ox - w / 2, P.y - bob + oy - hop - h + 6, w, h);
  }
  // pescando: vara na mão, linha e boia; quando o peixe morde aparece o balão "!" sobre a cabeça (é o sinal para apertar)
  function drawCast() {
    const dir = P.dir, hand = [P.x + (dir === 2 ? -16 : dir === 3 ? 16 : dir === 0 ? 14 : -14), P.y - (dir === 1 ? 52 : 44)];
    Pesca.drawLine(g, cast, hand, PIMGS, time);
    if (cast.phase === 'bite') {
      const by = P.y - 124 + Math.sin(time * 18) * 2.5;
      g.save(); g.fillStyle = 'rgba(255,255,255,.96)'; g.strokeStyle = '#b3261e'; g.lineWidth = 2.5; g.beginPath(); g.arc(P.x, by, 16, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(P.x - 5, by + 14); g.lineTo(P.x, by + 22); g.lineTo(P.x + 5, by + 14); g.fill();
      g.fillStyle = '#b3261e'; g.font = 'bold 22px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', P.x, by + 1); g.restore();
    }
  }
  function drawActTool(behind) {
    if (!act) return;
    const isBehind = P.dir === 1; if (isBehind !== behind) return;
    const u = clamp(act.t / act.dur, 0, 1), tx = act.tx, ty = act.ty;
    const hx = P.x + (P.dir === 2 ? -16 : P.dir === 3 ? 16 : P.dir === 0 ? 14 : -14), hy = P.y - (P.dir === 1 ? 52 : 44);
    if (act.tool === 'forcado') {
      const im = IMGS.pitchfork, h = 78, w = im.width * h / im.height;
      const cx = (tx + .5) * TS, cy = (ty + .78) * TS;
      let off; if (u < .55) { const s = u / .55; off = -70 * (1 - s * s); } else off = -(u - .55) / .45 * 16;
      g.save(); g.translate(cx, cy + off); g.rotate(Math.PI + (P.dir === 2 ? .22 : P.dir === 3 ? -.22 : 0)); g.drawImage(im, -w / 2, 0, w, h); g.restore();
    } else if (act.tool === 'picareta' || act.tool === 'machado') {
      const im = act.tool === 'machado' ? Art.axe : IMGS.pickaxe, sz = 78, s = u < .55 ? (u / .55) : 1;
      const a = lerp(-.5, 1.5, s * s) * (u > .55 ? lerp(1, .85, (u - .55) / .45) : 1);
      g.save(); g.translate(hx, hy); if (P.dir === 2) g.scale(-1, 1);
      g.rotate(a); g.drawImage(im, -sz * .9, -sz * .9, sz, sz); g.restore();
    } else if (act.tool === 'regador') {
      const s = Math.sin(u * Math.PI); const side = P.dir === 2 ? -1 : 1;
      g.save(); g.translate(hx + DX[P.dir] * 10, hy - 2 + DY[P.dir] * 6); g.scale(side, 1); Art.drawCan(g, 0, 0, s * .55, 1.1); g.restore();
    } else if (act.tool === 'sementes') {
      const im = IMGS.seedbag_empty, h = 30, w = im.width * h / im.height, s = Math.sin(u * Math.PI);
      g.save(); g.translate(hx + DX[P.dir] * 8, hy + 10 - s * 14); g.rotate((P.dir === 2 ? -1 : 1) * s * .6); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
    } else if (act.tool === 'luvas') {
      const im = IMGS.glove1, h = 30, w = im.width * h / im.height, s = Math.sin(u * Math.PI), cxp = (tx + .5) * TS, cyp = (ty + .5) * TS;
      if (act.k === 'milk') {                     // balde embaixo da vaca e mãos apertando
        const b = Animals.IMGS.props.milk_bucket;
        if (b) { const bw = 32, bh = bw * b.height / b.width; g.save(); g.translate(cxp - 8, cyp + 16); g.rotate(Math.sin(u * Math.PI * 5) * .07); g.drawImage(b, -bw / 2, -bh, bw, bh); g.restore(); }
        g.save(); g.translate(cxp + 6, cyp - 10 + Math.sin(u * Math.PI * 6) * 4); g.rotate(.5); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
      } else if (act.k === 'pickTree') {          // luva sobe até a copa
        g.save(); g.globalAlpha = .7 + s * .3; g.translate(cxp, cyp - 54 - s * 22); g.rotate(Math.sin(u * 12) * .12); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
      } else {
        g.save(); g.globalAlpha = .6 + s * .4; g.translate(cxp, cyp - 18 - s * 16); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
      }
    }
  }

  // o que a mira diz de um tile: { bom (dá para agir), texto (etiqueta), pesca }. Um objeto só, reaproveitado. O 2D (drawIndicator) e o 3D (montaQuadro) leem daqui
  const MIRA = { bom: false, texto: '', pesca: false, k: '', motivo: '', com: null };      // k = o que a ferramenta faria; motivo = por que não dá; com = o que o E encontrou (estes três só o 3D usa)
  const ACAO = { till: 'Arar', weed: 'Arrancar o mato', water: 'Regar', refill: 'Encher o regador', plant: 'Plantar', plantTree: 'Plantar a muda', harvest: 'Colher', mine: 'Quebrar', chop: 'Cortar', pickTree: 'Colher', milk: 'Ordenhar', meat: 'Pegar carne' };
  function infoAlvo(tx, ty) {
    const chk = toolCheck(tx, ty), it = interactAt(tx, ty), fishing = TOOLS[S.tool].id === 'vara' && isWater(tx, ty);      // com a vara, a água é lugar de pescar (não de encher o regador)
    MIRA.pesca = fishing; MIRA.bom = !!(fishing ? Pesca.fx(S).canFish : (chk.ok || (it && it.type !== 'coop')));
    MIRA.texto = it ? it.label : ''; MIRA.k = !fishing && chk.ok ? chk.k : ''; MIRA.motivo = !MIRA.bom && chk.msg || ''; MIRA.com = it;
    if (fishing) MIRA.texto = cast ? (cast.phase === 'bite' ? 'ESPAÇO — Fisgar agora!' : cast.phase === 'wait' ? 'Esperando o peixe… (ESPAÇO recolhe)' : '') : (Pesca.fx(S).canFish ? 'ESPAÇO — Lançar a vara' : 'Compre uma vara no empório (aba Pesca)');
    return MIRA;
  }
  function drawIndicator(tx, ty) {
    const { bom: good, texto, pesca: fishing } = infoAlvo(tx, ty);
    const x = tx * TS, y = ty * TS, pulse = .75 + Math.sin(time * 6) * .25;
    g.save();
    g.lineWidth = 3; g.strokeStyle = good ? `rgba(255,240,150,${pulse})` : 'rgba(255,255,255,.35)';
    g.fillStyle = good ? 'rgba(255,240,150,.12)' : 'rgba(255,255,255,.05)';
    g.fillRect(x + 2, y + 2, TS - 4, TS - 4);
    const L = 14; g.beginPath();
    [[x + 3, y + 3, 1, 1], [x + TS - 3, y + 3, -1, 1], [x + 3, y + TS - 3, 1, -1], [x + TS - 3, y + TS - 3, -1, -1]].forEach(([cx, cy, sx, sy]) => { g.moveTo(cx, cy + sy * L); g.lineTo(cx, cy); g.lineTo(cx + sx * L, cy); });
    g.stroke(); g.restore();
    hint.text = texto;
    hint.x = x + TS / 2; hint.y = fishing ? y + TS + 30 : y - 6;      // pescando, o aviso vai para BAIXO do alvo: em cima ele escondia a vara
  }

  function drawHint() {
    if (!hint.text) return;
    g.save(); g.font = 'bold 13px "Trebuchet MS", sans-serif'; g.textAlign = 'center';
    const w = g.measureText(hint.text).width + 16, x = hint.x, y = hint.y - 16;
    g.fillStyle = 'rgba(30,18,8,.88)'; g.strokeStyle = '#ffd24d'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x - w / 2, y - 13, w, 24, 8); g.fill(); g.stroke();
    g.fillStyle = '#fff3c4'; g.textBaseline = 'middle'; g.fillText(hint.text, x, y); g.restore();
  }

  function drawPond() {
    const cx = POND.cx * TS, cy = POND.cy * TS, rx = POND.rx * TS * .96, ry = POND.ry * TS * .96;
    g.save();
    // borda
    g.fillStyle = 'rgba(60,40,20,.5)'; g.beginPath(); g.ellipse(cx, cy + 3, rx + 6, ry + 6, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(cx - rx * .3, cy - ry * .3, 10, cx, cy, rx);
    gr.addColorStop(0, '#5fb8d8'); gr.addColorStop(.6, '#2f86b4'); gr.addColorStop(1, '#1d5f8a');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 9; i++) {
      const a = (time * .15 + i * .7) % 1, px = cx + Math.sin(i * 2.3) * rx * .6, py = cy + Math.cos(i * 1.7) * ry * .55;
      g.strokeStyle = `rgba(255,255,255,${.35 * (1 - a)})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(px, py, 12 + a * 40, 4 + a * 14, 0, 0, 7); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.13)';
    for (let i = 0; i < 6; i++) { const px = cx + Math.sin(time * .5 + i * 1.9) * rx * .7, py = cy + Math.cos(time * .4 + i * 2.7) * ry * .6; g.beginPath(); g.ellipse(px, py, 22, 3, 0, 0, 7); g.fill(); }
    g.restore();
    if (lake) Pesca.drawFish(g, lake, PIMGS, Pesca.fx(S).seeFish);      // os peixes nadando (sem os óculos polarizados: silhuetas escuras)
    // vitórias-régias
    const lp = [[-.55, -.2, 15], [.35, .25, 17], [-.1, .45, 12], [.6, -.35, 13]];
    for (const [ox, oy, r] of lp) {
      const x = cx + ox * rx, y = cy + oy * ry + Math.sin(time * 1.3 + ox * 5) * 1.2;
      g.fillStyle = '#3f9a3a'; g.beginPath(); g.ellipse(x, y, r, r * .55, 0, .3, 6.0); g.lineTo(x, y); g.fill();
      g.strokeStyle = '#256e2c'; g.lineWidth = 1.2; g.stroke();
      if (ox > 0) { g.fillStyle = '#ffd1e8'; g.beginPath(); g.arc(x + 2, y - 3, 4, 0, 7); g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); g.arc(x + 2, y - 3, 1.6, 0, 7); g.fill(); }
    }
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, rx - 3, ry - 3, 0, 3.5, 5.4); g.stroke();
    g.restore();
  }

  // DOCA (assets/pesca/doca.png): a arte é uma plataforma; duas lado a lado formam o píer de 4 tiles (x=32 em terra, 33-35 sobre a água). As ESTACAS vão na lista ordenada (drawBuildings).
  function drawDock() {
    const dk = PIMGS.doca; if (!dk || !dk.width) return;
    const w = 136, h = w * dk.height / dk.width, y = DOCK.y * TS + TS - h * .66;
    for (let i = 0; i < 2; i++) g.drawImage(dk, DOCK.x * TS - 4 + i * 124, y, w, h);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect((DOCK.x + 1) * TS, (DOCK.y + 1) * TS - 4, (DOCK.w - 1) * TS, 5);            // sombra na água sob o fim das tábuas
  }
  function drawSoilLayer(x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = S.soil[idx(x, y)]; if (!s) continue;
      const fxo = tileFx.get(idx(x, y)); let u = 1;
      if (fxo) { u = (time - fxo.t) / .4; if (u >= 1 || u < 0) { tileFx.delete(idx(x, y)); u = 1; } }
      if (u < 1 && fxo.k === 'till') {
        g.save(); g.translate(x * TS + TS / 2, y * TS + TS / 2); const sc = .6 + .4 * easeOutBack(u); g.scale(sc, sc); g.globalAlpha = Math.min(1, u * 2);
        g.drawImage(tilledTile, -TS / 2, -TS / 2); g.restore();
      } else if (u < 1 && fxo.k === 'water' && s === 2) {
        g.drawImage(tilledTile, x * TS, y * TS); g.globalAlpha = u; g.drawImage(wetTile, x * TS, y * TS); g.globalAlpha = 1;
      } else g.drawImage(s === 2 ? wetTile : tilledTile, x * TS, y * TS);
      // bordas onde não há solo arado
      g.fillStyle = 'rgba(30,15,5,.34)';
      if (!inb(x, y - 1) || !S.soil[idx(x, y - 1)]) g.fillRect(x * TS, y * TS, TS, 3);
      if (!inb(x, y + 1) || !S.soil[idx(x, y + 1)]) g.fillRect(x * TS, y * TS + TS - 4, TS, 4);
      if (!inb(x - 1, y) || !S.soil[idx(x - 1, y)]) g.fillRect(x * TS, y * TS, 3, TS);
      if (!inb(x + 1, y) || !S.soil[idx(x + 1, y)]) g.fillRect(x * TS + TS - 3, y * TS, 3, TS);
    }
  }

  function drawBuildings(list, x0, y0, x1, y1) {
    const vis = (r) => r.x <= x1 + 1 && r.x + r.w >= x0 - 1 && r.y <= y1 + 1 && r.y + r.h >= y0 - 1;
    if (PIMGS.estaca && PIMGS.estaca.width && vis({ x: DOCK.x, y: DOCK.y - 1, w: DOCK.w, h: 3 })) {        // estacas da doca: 2 no fim (lado da água) e 1 no meio
      const e = PIMGS.estaca, eh = 62, ew = eh * e.width / e.height;
      for (const [px, py] of [[(DOCK.x + DOCK.w) * TS - 6, DOCK.y * TS + 12], [(DOCK.x + DOCK.w) * TS - 6, (DOCK.y + 1) * TS + 8], [(DOCK.x + 2) * TS, (DOCK.y + 1) * TS + 8]])
        list.push({ y: py, d: () => { g.drawImage(e, px - ew / 2, py - eh + 6, ew, eh); } });
    }
    if (vis(HOUSE)) list.push({ y: (HOUSE.y + HOUSE.h) * TS - 10, d: () => g.drawImage(IMGS.casa, HOUSE_X, HOUSE_Y, HOUSE_ART.w, HOUSE_ART.h) });
    if (vis(STALL)) list.push({ y: (STALL.y + STALL.h) * TS - 8, d: () => g.drawImage(Art.stall, STALL.x * TS, (STALL.y + STALL.h) * TS - 150 + 6) });
    if (vis(SIGN)) list.push({ y: (SIGN.y + 1) * TS - 6, d: () => g.drawImage(Art.sign, SIGN.x * TS, (SIGN.y + 1) * TS - 104 + 8) });
    if (vis(BIN)) list.push({ y: (BIN.y + 1) * TS - 6, d: () => g.drawImage(Art.bin, BIN.x * TS, (BIN.y + 1) * TS - 92 + 10) });
    if (vis(WELL)) list.push({ y: (WELL.y + WELL.h) * TS - 8, d: () => g.drawImage(Art.well, WELL.x * TS, (WELL.y + WELL.h) * TS - 138 + 10) });
    if (vis(COOP)) list.push({ y: (COOP.y + COOP.h) * TS - 8, d: () => g.drawImage(Art.coop, COOP.x * TS, (COOP.y + COOP.h) * TS - 124 + 8) });
  }

  function render() {
    g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    g.fillStyle = '#1e3d1a'; g.fillRect(0, 0, W / zoom, H / zoom);
    const shk = shakeT > 0 ? shakeT * 22 : 0;
    g.save(); g.translate(-Math.round(cam.x) + (shk ? rnd(-shk, shk) : 0), -Math.round(cam.y) + (shk ? rnd(-shk, shk) : 0));
    const vw = W / zoom, vh = H / zoom;
    const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(MINY, Math.floor(cam.y / TS) - 1);
    const x1 = Math.min(MW - 1, Math.ceil((cam.x + vw) / TS) + 1), y1 = Math.min(MHS - 1, Math.ceil((cam.y + vh) / TS) + 1);
    // chão
    const sx = x0 * TS, sy = y0 * TS, sw = (x1 - x0 + 1) * TS, sh = (y1 - y0 + 1) * TS;
    for (const [cv, t0, t1] of [[groundN, MINY, 0], [groundCanvas, 0, MH], [groundS, MH, MHS]]) {      // a fazenda e as duas matas (tiras separadas)
      const a = Math.max(y0, t0), b = Math.min(y1 + 1, t1); if (b > a) g.drawImage(cv, sx, (a - t0) * TS, sw, (b - a) * TS, sx, a * TS, sw, (b - a) * TS);
    }
    drawSoilLayer(x0, y0, x1, y1);
    drawPond(); drawDock(); drawWaterFx(cam.x, cam.y, cam.x + vw, cam.y + vh);
    { // sombras de nuvens
      const a = .3 * (1 - nightness()) * (S.rain ? .3 : 1);
      if (a > .01 && cloudSprites) {
        g.save(); g.globalAlpha = a;
        for (const c of clouds) { const w = 360 * c.s, h = 200 * c.s; if (c.x + w < cam.x || c.x > cam.x + vw || c.y + h < cam.y || c.y > cam.y + vh) continue; g.drawImage(cloudSprites[c.v], c.x, c.y, w, h); }
        g.restore();
      }
    }
    drawFaunaGround(cam.x, cam.y, cam.x + vw, cam.y + vh);
    hint.text = '';
    if (!modalOpen) { const [tx, ty] = targetTile(); if (inb(tx, ty) && !(act && act.lock && false)) drawIndicator(tx, ty); }

    // itens ordenados por profundidade
    const list = [];
    drawBuildings(list, x0, y0, x1, y1);
    drawFaunaSorted(list, cam.x, cam.y, cam.x + vw, cam.y + vh);
    for (const t of trees) {
      if (t.x < x0 - 1 || t.x > x1 + 1 || t.y < y0 - (t.acuri || t.embauba ? 4 : 2) || t.y > y1 + (t.jeriva ? 4 : 3)) continue;
      list.push({ y: (t.y + 1) * TS - 8, d: () => { const im = t.embauba ? Art.embauba[t.v] : t.acuri ? Art.acuri[t.v] : t.comida ? Art[t.comida][t.v][+temFruto(t)] : Art.trees[t.v]; g.save(); g.translate(t.x * TS + 32 + (t.shake > 0 ? Math.sin(t.shake * 80) * 3 : 0), (t.y + 1) * TS + 4); g.rotate(Math.sin(time * .9 + t.x * .7 + t.y * .3) * (t.embauba ? .014 : t.acuri ? .016 : .011) * windAmt()); g.drawImage(im, -im.width / 2, -im.height); if (t.embauba) { drawAztecas(t); drawPreguicaTree(t); } g.restore(); } });
    }
    for (const o of obs) {
      if (o.x < x0 || o.x > x1 || o.y < y0 || o.y > y1 + 1) continue;
      list.push({
        y: (o.y + 1) * TS - 10, d: () => {
          const sh = o.shake > 0 ? Math.sin(o.shake * 80) * 3 : 0;
          const im = o.type === 'rock' ? Art.rocks[o.v] : o.type === 'stump' ? Art.stump : Art.bushes[o.v];
          if (o.type === 'ftree') {
            const key = TREE_KEYS[o.v], st = treeStage(o), fim = Art.fruitTrees[key][st < 2 ? st : (o.fruit ? 3 : 2)];
            let sc = 1;
            if (o.pt !== undefined) { const u = (time - o.pt) / .55; if (u >= 0 && u < 1) sc = Math.max(.01, easeOutBack(u)); else delete o.pt; }
            g.save(); g.translate(o.x * TS + 32 + sh, (o.y + 1) * TS + 4); g.rotate(Math.sin(time * .9 + o.x * .7 + o.y * .3) * .011 * windAmt()); if (sc !== 1) g.scale(sc, sc);
            g.drawImage(fim, -64, -176); g.restore();
            if (st === 2 && o.fruit) { const tw = (Math.sin(time * 4 + o.x * 2 + o.y) + 1) / 2; g.fillStyle = `rgba(255,245,170,${.25 + tw * .55})`; g.beginPath(); g.arc(o.x * TS + 44, (o.y + 1) * TS - 108, 2 + tw * 2.4, 0, 7); g.fill(); }
            if (st === 2 && o.fruit && Math.hypot(P.x - (o.x + .5) * TS, P.y - (o.y + .5) * TS) < 6 * TS) {   // balão: fruta pronta
              const bx = (o.x + .5) * TS, by = (o.y + 1) * TS - 150 + Math.sin(time * 3 + o.x) * 2.5, ic = ICONS_CANVAS[key];
              g.save(); g.fillStyle = 'rgba(255,255,255,.93)'; g.strokeStyle = '#6b4a2a'; g.lineWidth = 2;
              g.beginPath(); g.arc(bx, by, 15, 0, 7); g.fill(); g.stroke();
              g.beginPath(); g.moveTo(bx - 4, by + 13); g.lineTo(bx, by + 20); g.lineTo(bx + 4, by + 13); g.fill();
              if (ic) g.drawImage(ic, bx - 12, by - 12, 24, 24);
              g.restore();
            }
            return;
          }
          if (o.type === 'bush') {
            g.save(); g.translate(o.x * TS + TS / 2 + sh, (o.y + 1) * TS + 4);
            g.transform(1, 0, Math.sin(time * 2 + o.x * 1.7 + o.y) * .09 * windAmt(), 1, 0, 0); g.drawImage(im, -im.width / 2, -im.height); g.restore();
          } else g.drawImage(im, o.x * TS + (TS - im.width) / 2 + sh, (o.y + 1) * TS - im.height + 4);
        }
      });
    }
    for (const key in S.crops) {
      const c = S.crops[key], i = key.indexOf(','), x = +key.slice(0, i), y = +key.slice(i + 1);
      if (x < x0 || x > x1 || y < y0 - 1 || y > y1 + 1) continue;
      list.push({
        y: (y + 1) * TS - 20, d: () => {
          const st = cropStage(c), sway = st >= 3 ? Math.sin(time * 1.6 + x * 1.3 + y) * .018 : 0;
          const spr = Art.crops[c.t][st];
          let sc = 1;
          if (c.pt !== undefined) {
            const u = (time - c.pt) / .55;
            if (u >= 0 && u < 1) sc = c.pk === 'new' ? Math.max(.01, easeOutBack(u)) : 1 + .2 * Math.sin(u * Math.PI);
            else { delete c.pt; delete c.pk; }
          }
          g.save(); g.translate(x * TS + 32, (y + 1) * TS - 6); g.rotate(sway * windAmt()); if (sc !== 1) g.scale(sc, sc); g.drawImage(spr, -32, -spr.height + 6); g.restore();
          if (st === 4) { const s = (Math.sin(time * 4 + x * 2 + y) + 1) / 2; g.fillStyle = `rgba(255,245,170,${.2 + s * .4})`; g.beginPath(); g.arc(x * TS + 50, y * TS + 14, 2 + s * 2.4, 0, 7); g.fill(); }
        }
      });
    }
    Animals.collect(list, { x0, y0, x1, y1 }, g, S, time);
    for (const e of eggs) list.push({ y: e.y, d: () => Art.drawEgg(g, e.x, e.y) });
    for (const ch of chickens) list.push({ y: ch.y, d: () => Art.drawChicken(g, ch.x, ch.y - (ch.hop > 0 ? Math.abs(Math.sin(ch.hop / .3 * Math.PI)) * 9 : 0), ch.dir, time + ch.off * (ch.flee > 0 ? 1.8 : 1), ch.moving, ch.peck) });
    list.push({
      y: P.y, d: () => {
        if (Animals.isRiding()) { Animals.drawMounted(g, P, IMGS, S); return; }
        Art.shadow(g, P.x, P.y - 1, 17, 6, .34);
        drawActTool(true); drawPlayerSprite(); drawActTool(false);
        if (cast) drawCast();
      }
    });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.d();

    drawSkyLife(); drawFlyers(cam.x, cam.y, cam.x + vw, cam.y + vh);
    // partículas
    for (const p of parts) {
      const t = p.life / p.max;
      if (p.k === 'text') {
        g.save(); g.globalAlpha = 1 - t * t; g.font = 'bold 17px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.fillStyle = p.c;
        g.strokeText(p.text, p.x, p.y); g.fillText(p.text, p.x, p.y); g.restore();
      } else if (p.k === 'fly') {
        const tx = P.x, ty = P.y - 50, e = t * t * (3 - 2 * t);
        const x = lerp(p.sx, tx, e) + Math.sin(e * Math.PI) * p.bend, y = lerp(p.sy, ty, e) - Math.sin(e * Math.PI) * 30;
        g.save(); g.globalAlpha = 1 - t * .6; const s = 1 - t * .5; g.translate(x, y); g.scale(s, s); g.drawImage(p.img, -14, -14, 28, 28); g.restore();
      } else if (p.k === 'catch') {                          // o peixe pescado pula da água até o personagem
        const e = t * t * (3 - 2 * t), tx = P.x, ty = P.y - 60, x = lerp(p.sx, tx, e), y = lerp(p.sy, ty, e) - Math.sin(e * Math.PI) * 46, im = PIMGS[p.sp];
        if (im && im.width) { const w = Pesca.FISH[p.sp].len * 1.25, h = w * im.height / im.width; g.save(); g.globalAlpha = 1 - t * t; g.translate(x, y); g.rotate(Math.sin(t * 14) * .5); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }
      } else if (p.k === 'heart') {
        g.save(); g.globalAlpha = 1 - t * t; g.translate(p.x + Math.sin(p.life * 6) * 3, p.y); const hs = p.r / 8 * (1 + Math.sin(p.life * 12) * .08); g.scale(hs, hs); g.fillStyle = p.c;
        g.beginPath(); g.moveTo(0, 3); g.bezierCurveTo(-9, -4, -5, -11, 0, -6); g.bezierCurveTo(5, -11, 9, -4, 0, 3); g.fill(); g.restore();
      } else if (p.k === 'ring') {
        g.save(); g.globalAlpha = (1 - t) * .8; g.strokeStyle = p.c; g.lineWidth = 2 * (1 - t) + .5;
        g.beginPath(); g.ellipse(p.x, p.y, p.r + t * p.grow, (p.r + t * p.grow) * .45, 0, 0, 7); g.stroke(); g.restore();
      } else if (p.k === 'fall') {
        g.save(); g.globalAlpha = 1 - t * t; g.translate(p.x, p.y); g.rotate(p.dirn * t * t * 1.45); g.drawImage(p.img, -64, -176); g.restore();
      } else if (p.k === 'ghost') {
        g.save(); g.globalAlpha = 1 - t; g.translate(p.x, p.y); const s2 = 1 + t * .25; g.scale(s2, s2 * (1 - t * .4)); g.drawImage(p.img, -32, -p.img.height + 6); g.restore();
      } else if (p.k === 'leaf') {
        g.save(); g.globalAlpha = p.max > 2 ? Math.min(1, (1 - t) * 4, t * 8) : 1 - t; g.translate(p.x, p.y); g.rotate(p.rot + p.life * 6); g.fillStyle = p.c; g.beginPath(); g.ellipse(0, 0, p.r * 1.5, p.r * .7, 0, 0, 7); g.fill(); g.restore();
      } else if (p.k === 'spark') {
        g.save(); g.globalAlpha = 1 - t; g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; const r = p.r * (1 - t * .5);
        g.beginPath(); g.moveTo(0, -r * 1.6); g.lineTo(r * .5, 0); g.lineTo(0, r * 1.6); g.lineTo(-r * .5, 0); g.closePath(); g.fill(); g.restore();
      } else {
        g.globalAlpha = 1 - t * t; g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * (1 - t * .4), 0, 7); g.fill(); g.globalAlpha = 1;
      }
    }
    drawHint();
    g.restore();

    // iluminação
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lc = lightColor();
    if (lc[0] < 254 || lc[2] < 254) {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${lc[0] | 0},${lc[1] | 0},${lc[2] | 0})`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
    const nn = nightness();
    if (nn > .05) { // brilho das luzes
      g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0); g.translate(-Math.round(cam.x), -Math.round(cam.y));
      g.globalCompositeOperation = 'lighter';
      const lamp = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,210,120,${a * nn * (1 + .07 * Math.sin(time * 13) + .05 * Math.sin(time * 29.7))})`); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
      for (const [lx, ly] of HOUSE_ART.lights) lamp(HOUSE_X + lx, HOUSE_Y + ly, 46, .5);      // as janelas da casa acendem; a porta ganha um brilho maior
      lamp(HOUSE_X + HOUSE_ART.door[0], HOUSE_Y + HOUSE_ART.door[1] + 6, 80, .38); lamp(STALL.x * TS + 96, 4.4 * TS, 110, .4);
      lamp(P.x, P.y - 40, 130, .28);
      if (fauna) for (const p of fauna.panthers) {         // os olhos da pantera brilham no escuro (amarelos), de longe
        if (p.al < .2 || nn < .3) continue;
        const Z = Fauna.PANTERA, f = Fauna.pantherFrame(p), eyes = PAIMGS.eyes && PAIMGS.eyes[f.row] && PAIMGS.eyes[f.row][f.frame], sc = Z.h / Z.ref; if (!eyes) continue;
        for (const [ex, ey] of eyes) { const x = p.x - Z.cell[0] * sc / 2 + ex * sc, y = p.y - Z.cell[1] * sc + 2 * sc + ey * sc, a = Math.min(1, nn * 1.1) * p.al, gr = g.createRadialGradient(x, y, 0, x, y, 11); gr.addColorStop(0, `rgba(255,225,90,${.9 * a})`); gr.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = gr; g.fillRect(x - 11, y - 11, 22, 22); g.fillStyle = `rgba(255,250,200,${a})`; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
      }
      for (const f of flies) {
        const gl = nn * Math.max(0, .5 + .5 * Math.sin(f.t * 2.2 + f.ph)); if (gl < .05) continue;
        const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 16); gr.addColorStop(0, `rgba(230,255,140,${gl})`); gr.addColorStop(1, 'rgba(200,255,100,0)');
        g.fillStyle = gr; g.fillRect(f.x - 16, f.y - 16, 32, 32);
        g.fillStyle = `rgba(255,255,210,${gl})`; g.beginPath(); g.arc(f.x, f.y, 1.4, 0, 7); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    // chuva (tela)
    if (S.rain) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.strokeStyle = 'rgba(200,225,255,.45)'; g.lineWidth = 1.4; g.beginPath();
      for (const r of rain) { g.moveTo(r.x, r.y); g.lineTo(r.x - r.l * .18, r.y - r.l); }
      g.stroke();
      g.strokeStyle = 'rgba(210,230,255,.5)'; g.lineWidth = 1;
      for (const sp of splashes) { const k = sp.l / .35; g.globalAlpha = (1 - k) * .6; g.beginPath(); g.ellipse(sp.x, sp.y, 2 + k * 11, (2 + k * 11) * .4, 0, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(70,90,120,.12)'; g.fillRect(0, 0, W, H);
    }
    // vinheta
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .45, W / 2, H / 2, Math.max(W, H) * .78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${.28 + nn * .2})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  /* ---------------- o quadro: O QUE há para desenhar, sem dizer COMO ----------------
     montaQuadro() devolve sempre o MESMO objeto, com as mesmas listas e fichas atualizadas (nada é recriado a 60 Hz): vale só até a próxima chamada, e quem lê NÃO escreve nele. O 2D não usa isto: é o que o r3d/ recebe.
     Posições em px do mundo, no chão (x, y); `alt` = altura do chão em px; `id` estável entre quadros. dir: 0 baixo · 1 cima · 2 esquerda · 3 direita. `anim` = nome do clipe do modelo.
     Bichos: Animals.retrato, Fauna.retrato e, daqui, galinhas, borboletas, pássaros de passagem e vaga-lumes. `solo` e `particulas` são as próprias listas do jogo. `estacao` é null: o jogo ainda não tem estações. */
  const ESTRUTURAS = [['casa', HOUSE], ['emporio', STALL], ['placa', SIGN], ['caixa_vendas', BIN], ['poco', WELL], ['galinheiro', COOP], ['doca', DOCK]]
    .map(([tipo, r]) => ({ id: tipo, tipo, x: (r.x + r.w / 2) * TS, y: (r.y + r.h / 2) * TS, w: r.w, h: r.h, solido: tipo !== 'doca' }));
  // o mapa que o r3d/ recebe uma vez, ao abrir: as mesmas constantes de buildGround(). Em tiles; x, y = canto (retângulos) ou centro (elipses)
  const mapa3d = () => ({
    largura: MW, y0: MINY, y1: MHS, base: MH, lago: POND, doca: DOCK, trilhas: Floresta.TRAILS, clareiras: Floresta.CLEARINGS, aguas: Floresta.WATER,
    canteiro: { x: PLOT.x0, y: PLOT.y0, w: PLOT.x1 - PLOT.x0 + 1, h: PLOT.y1 - PLOT.y0 + 1 }, caminho: { x: PATH_X0, y: PATH_Y, w: PATH_X1 - PATH_X0 + 1, h: 1 },
    terra: Animals.PEN_LIST.flatMap(p => p.patches).filter(([n]) => !n.startsWith('grass')).map(([, x, y, rx, ry]) => ({ x, y, rx, ry })),
    poleiros: fauna ? [...fauna.perch.norte.margem, ...fauna.perch.sul.margem].map(({ x, y, h }) => ({ x, y, h })) : [],      // em px
  });
  const QUADRO = {
    tempo: 0, hora: 0, noite: 0, chuva: false, estacao: null,
    jogador: { x: 0, y: 0, alt: 0, dir: 0, quem: '', acao: 'parado', detalhe: '', t: 0, ferramenta: '', montado: false, passo: 0 },
    bichos: [], cultivos: [], solo: null, arvores: [], obstaculos: [], estruturas: [], pesca: { peixes: [], linha: null, nitido: false }, formigas: [], particulas: null, alvo: null, baloes: [],
  };
  const ALVO = { tx: 0, ty: 0, x: 0, y: 0, bom: false, texto: '', dica: '', motivo: '', id: '' };      // dica = a etiqueta do 3D (diz também o que a ferramenta faz); id = o bicho, a construção ou a planta que recebe a ação, ou ''
  // no 3D a etiqueta ensina a jogar: além do E, diz o que a ferramenta na mão faz ali, com o botão que a pessoa está usando
  function dicaDe(m) {
    const usar = dedo ? 'AGIR' : mouseMode ? 'Clique' : 'ESPAÇO'; if (m.pesca) return m.texto.replace('ESPAÇO', usar);
    return m.texto.startsWith('E — ') ? m.texto : m.k ? usar + ' — ' + ACAO[m.k] : m.texto || m.motivo;
  }
  function idDoAlvo(tx, ty, m) {
    if (m.pesca || !m.bom) return ''; const it = m.com, o = obsAt(tx, ty) || treeGrid[idx(tx, ty)];
    if (it && it.ref && it.ref.kind) return 'a' + it.ref.id;
    if (o && FICHAS.has(o)) return FICHAS.get(o).id;
    if (it) for (const e of QUADRO.estruturas) if (e.liga === undefined && e.tipo !== 'doca' && (e.w ? Math.abs((tx + .5) * TS - e.x) < e.w * TS / 2 && Math.abs((ty + .5) * TS - e.y) < e.h * TS / 2 : Math.floor(e.x / TS) === tx && Math.floor(e.y / TS) === ty)) return e.id;
    return '';
  }
  // balões de "pronto" (o mesmo critério do 2D): o desenho é o ícone do produto; `dono` = o id de quem está pronto
  const BALOES = new WeakMap(), LONGE_BALAO = 9 * TS;
  function poeBalao(o, dono, x, y, icone) {
    if (!icone || Math.hypot(x - P.x, y - P.y) > LONGE_BALAO) return; let b = BALOES.get(o); if (!b) BALOES.set(o, b = { dono, x: 0, y: 0, icone: '', d: 0 });
    b.x = x; b.y = y; b.icone = icone; QUADRO.baloes.push(b);
  }
  const iconeDe = r => r.icon ? ICONS[r.icon] : ICONS[{ milk_bucket: 'milk' }[r.prop]] || (Animals.IMGS.props[r.prop] || {}).src;
  const FICHAS = new WeakMap(); let nextFicha = 1;
  const ficha = (obj, novo) => { let f = FICHAS.get(obj); if (!f) FICHAS.set(obj, f = novo('g' + nextFicha++)); return f; };
  const fichaBicho = (o, especie, y, alt, dir, anim, t, alfa) => {
    const f = ficha(o, id => ({ id, especie, x: 0, y: 0, alt: 0, dir: 0, anim: '', t: 0, escala: 1, estado: '', alfa: 1 }));
    f.x = o.x; f.y = y; f.alt = alt; f.dir = dir; f.anim = anim; f.t = t; f.alfa = alfa; QUADRO.bichos.push(f); return f;
  };
  const pulso = o => { if (o.pt === undefined) return 1; const u = (time - o.pt) / .55; return u >= 0 && u < 1 ? u : 1; };      // 0..1 da animação de plantar/crescer; 1 = parado
  const centro = (o, f) => { f.x = (o.x + .5) * TS; f.y = (o.y + .5) * TS; return f; };
  function montaQuadro() {
    const Q = QUADRO, J = Q.jogador;
    Q.tempo = time; Q.hora = S.min / 60; Q.noite = nightness(); Q.chuva = !!S.rain;
    J.x = P.x; J.y = P.y; J.dir = P.dir; J.quem = CHAR.id; J.montado = Animals.isRiding(); J.ferramenta = TOOLS[S.tool].id; J.passo = P.walkT;
    J.alt = P.hop > 0 ? Math.sin(P.hop / .3 * Math.PI) * 14 : 0;
    J.acao = act ? act.tool : cast ? 'pesca' : P.moving ? (keys['shift'] ? 'corre' : 'anda') : 'parado';      // usando ferramenta: o id dela, com t = 0..1; pescando: t da fase; senão t = relógio do jogo
    J.detalhe = act ? act.k : '';      // o que a ferramenta está fazendo: 'till', 'refill', 'milk', 'pickTree'...
    J.t = act ? clamp(act.t / act.dur, 0, 1) : cast ? cast.t : time;

    Q.bichos.length = 0; Animals.retrato(Q.bichos, S); if (fauna) Fauna.retrato(Q.bichos, fauna);
    for (const c of chickens) fichaBicho(c, 'galinha', c.y, c.hop > 0 ? Math.abs(Math.sin(c.hop / .3 * Math.PI)) * 9 : 0, c.dir > 0 ? 3 : 2, c.moving ? 'walk' : c.peck > 0 ? 'eat' : 'idle', time + c.off, 1);
    for (const b of butterflies) fichaBicho(b, 'borboleta', b.y, 26 - Math.sin(b.t * 2.3) * 5, Math.cos(b.a) > 0 ? 3 : 2, 'fly', b.t, b.al).estado = b.col;      // estado = a cor da asa
    for (const b of birds) fichaBicho(b, 'passaro', b.y + 70, 104 - Math.sin(b.t * 2) * 3, b.dir > 0 ? 3 : 2, 'fly', b.t, 1);                                  // (no 2D a sombra fica 70 px abaixo: é o chão dele)
    for (const f of flies) fichaBicho(f, 'vagalume', f.y, 0, 0, 'fly', f.t, nightness() * Math.max(0, .5 + .5 * Math.sin(f.t * 2.2 + f.ph)));

    Q.solo = S.soil; Q.cultivos.length = 0;
    for (const key in S.crops) {
      const c = S.crops[key], f = ficha(c, () => { const i = key.indexOf(','), x = +key.slice(0, i), y = +key.slice(i + 1); return { id: 'c' + key, especie: c.t, tx: x, ty: y, x: (x + .5) * TS, y: (y + .5) * TS, estagio: 0, molhado: false, pulso: 1, novo: false }; });
      f.estagio = cropStage(c); f.molhado = S.soil[idx(f.tx, f.ty)] === 2; f.pulso = pulso(c); f.novo = c.pk === 'new'; Q.cultivos.push(f);      // estagio 0..4 (4 = maduro)
    }
    Q.arvores.length = 0; Q.obstaculos.length = 0;
    for (const t of trees) {
      const f = ficha(t, id => centro(t, { id, especie: t.embauba ? 'embauba' : t.acuri ? 'acuri' : t.comida || 'arvore', v: t.v, x: 0, y: 0, estagio: 2, fruto: false, treme: 0, pulso: 1 }));
      f.treme = t.shake > 0 ? t.shake : 0; if (t.comida) f.fruto = temFruto(t); Q.arvores.push(f);
    }
    for (const o of obs) {      // frutíferas entram com as árvores (estagio 0 muda · 1 jovem · 2 adulta); pedra, toco e mato são obstáculos
      const fruta = o.type === 'ftree', f = ficha(o, id => centro(o, fruta ? { id, especie: TREE_KEYS[o.v], v: 0, x: 0, y: 0, estagio: 0, fruto: false, treme: 0, pulso: 1 } : { id, tipo: o.type === 'rock' ? 'pedra' : o.type === 'stump' ? 'toco' : 'mato', v: o.v, x: 0, y: 0, treme: 0 }));
      f.treme = o.shake > 0 ? o.shake : 0;
      if (fruta) { f.estagio = treeStage(o); f.fruto = !!o.fruit; f.pulso = pulso(o); Q.arvores.push(f); } else Q.obstaculos.push(f);
    }
    Q.estruturas.length = 0; for (const e of ESTRUTURAS) Q.estruturas.push(e);
    Animals.retratoCenario(Q.estruturas, S); if (fauna) Fauna.retratoCenario(Q.estruturas, fauna);
    for (const e of eggs) Q.estruturas.push(ficha(e, id => ({ id, tipo: 'ovo', x: e.x, y: e.y, w: 0, h: 0 })));
    Pesca.retrato(Q.pesca, lake, cast); Q.pesca.nitido = !!(S.gear && S.gear.oculos); if (fauna) Fauna.retratoFormigas(Q.formigas, fauna, P.x, P.y, 560); Q.particulas = parts;

    Q.alvo = null;
    if (!modalOpen) { const [tx, ty] = targetTile(); if (inb(tx, ty)) { const m = infoAlvo(tx, ty); ALVO.tx = tx; ALVO.ty = ty; ALVO.x = (tx + .5) * TS; ALVO.y = (ty + .5) * TS; ALVO.bom = m.bom; ALVO.texto = m.texto; ALVO.motivo = m.motivo; ALVO.dica = dicaDe(m); ALVO.id = idDoAlvo(tx, ty, m); Q.alvo = ALVO; } }
    Q.baloes.length = 0;
    if (S.min < 18 * 60) for (const a of Animals.list) { const f = Animals.KINDS[a.kind].balloon, r = f && f(S, a); if (r) poeBalao(a, 'a' + a.id, a.x, a.y, iconeDe(r)); }
    for (const o of obs) if (o.type === 'ftree' && o.fruit && treeStage(o) === 2) poeBalao(o, FICHAS.get(o).id, (o.x + .5) * TS, (o.y + .5) * TS, ICONS[TREE_KEYS[o.v]]);
    return Q;
  }

  /* ---------------- o 3D (r3d/), opcional ----------------
     Só é baixado quando o visual pedido é '3d', a página veio por http(s) (módulo ES não abre por file://) e há WebGL2. Qualquer falha — ao baixar, ao criar ou no meio do jogo — avisa na faixa e volta ao 2D.
     São DOIS canvas porque um que já deu contexto '2d' nunca dá 'webgl2'. `?3d=1` (ou `?3d=0`) na URL vale só para esta visita: não muda a configuração. */
  let r3d = null, r3dAbrindo = false;
  let url3d = /[?&]3d=([01])\b/.exec(location.search);
  /* A virada: quem nunca escolheu um visual joga em 3D, SE o aparelho parece dar conta (computador, placa de vídeo de verdade, internet que não é a do celular). A prova é o próprio jogo: o modo Auto mede,
     e se nem na qualidade Baixa anda bem, volta ao 2D e lembra (cfg.prova3d). Quem escolheu 2D ou 3D no menu manda sempre. Para desfazer a virada: PADRAO_3D = false (o 3D vira opção "beta"). */
  const PADRAO_3D = true; let apto = null;
  function aparelhoApto() {
    if (apto !== null) return apto; const c = navigator.connection || {}; if (pode3d() || fraco() || c.saveData || c.type === 'cellular' || /[23]g/.test(c.effectiveType || '')) return apto = false;
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), solta = gl && gl.getExtension('WEBGL_lose_context'); if (solta) solta.loseContext(); return apto = !!gl;      // recusa o desenho por software
  }
  const quer3d = () => url3d ? url3d[1] === '1' : cfg.visual === '3d' || cfg.visual === 'auto' && PADRAO_3D && cfg.prova3d !== 'nao' && aparelhoApto();
  function julgou(v) {      // o modo Auto deu o veredito
    if (url3d || cfg.visual !== 'auto' || cfg.prova3d) return; cfg.prova3d = v; saveCfg(); if (v === 'nao') sai3d('O 3D ficou lento neste aparelho. Para tentar de novo: ☰ → 🎨 Visual.');
  }
  function temWebGL2() {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const solta = gl.getExtension('WEBGL_lose_context'); if (solta) solta.loseContext();      // o navegador limita quantos contextos existem
    return true;
  }
  let tem3d = null;
  // '' se o 3D pode abrir aqui; senão, por que não
  function pode3d() { if (!/^https?:$/.test(location.protocol)) return 'Só funciona no site, não ao abrir o arquivo direto'; if (tem3d === null) tem3d = temWebGL2(); return tem3d ? '' : 'Este navegador não oferece o visual 3D (WebGL2)'; }

  /* O 3D no site publicado: o build diz a pasta do código (com a versão no nome) numa <meta>, e a lista.json de lá traz tamanhos e hashes. No repositório não há meta: vale r3d/ e nada disto aparece.
     Quem guarda os arquivos é o service worker, no cache `fazenda3d`, à medida que são pedidos. "Baixar 3D" só pede todos de uma vez. */
  const meta3d = document.querySelector('meta[name="fazenda-3d"]'), pasta3d = meta3d ? meta3d.content + '/' : 'r3d/', CACHE_3D = 'fazenda3d'; let lista3d = null, baixando3d = null;
  async function pegaLista3d() {
    if (!meta3d || lista3d) return lista3d;
    const r = await fetch(pasta3d + 'lista.json'); if (!r.ok) throw Object.assign(new Error('lista.json: ' + r.status), { velha: r.status === 404 });      // 404: saiu um deploy novo com esta aba aberta, e a pasta antiga não existe mais
    return lista3d = await r.json();
  }
  const VELHA = 'Saiu uma versão nova do jogo: recarregue a página para usar o 3D.', porque3d = (e, geral) => e && e.velha ? VELHA : !navigator.onLine ? 'Sem internet, e o 3D ainda não foi todo baixado.' : geral;
  const todos3d = l => [[pasta3d + 'lista.json', 0], ...Object.entries(l.codigo).map(([f, b]) => [pasta3d + f, b]), ...Object.entries(l.assets).map(([f, [h, b]]) => ['assets3d/' + f + '?v=' + h, b])];
  const soma3d = l => l.reduce((t, x) => t + x[1], 0), mb3d = b => Math.max(1, Math.round(b / 1e6)) + ' MB';
  async function falta3d() {      // [url, bytes] do que ainda não está guardado
    const l = todos3d(await pegaLista3d()); if (!await caches.has(CACHE_3D)) return l;
    const tem = new Set((await (await caches.open(CACHE_3D)).keys()).map(r => r.url)); return l.filter(([u]) => !tem.has(new URL(u, document.baseURI).href));
  }
  const guarda3d = () => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller && 'caches' in window;
  async function mostraBaixa(aviso) {
    const o = () => $('baixaTxt'); if (!o()) return; let txt = aviso, a = 'baixa3d', rotulo = 'Baixar', off = false;
    if (baixando3d) { txt = 'Baixando… ' + Math.floor(100 * baixando3d.feito / baixando3d.total) + '%. Pode continuar jogando'; off = true; }
    else if (!guarda3d()) { txt = 'Recarregue a página para liberar'; off = true; }
    else try {
      const falta = await falta3d(), total = soma3d(todos3d(lista3d)), resta = soma3d(falta); if (baixando3d) return;
      if (!falta.length) { txt = aviso || 'Pronto: abre sem internet. Ocupa ' + mb3d(total); a = 'apaga3d'; rotulo = 'Apagar'; }
      else if (!aviso) txt = resta < total ? 'Faltam ' + mb3d(resta) + ' de ' + mb3d(total) : 'Ocupa ' + mb3d(total) + ' neste aparelho';
    } catch (e) { txt = aviso || porque3d(e, 'Não foi possível ver o tamanho agora'); }
    if (!o()) return; if (o().textContent !== txt) o().textContent = txt; const b = $('baixaBtn'); b.textContent = rotulo; b.dataset.a = a; b.disabled = off;
  }
  // baixa o que falta, 4 por vez. Interrompido, continua de onde parou. cfg.baixou3d: a pessoa quer o 3D guardado, então cada versão nova completa sozinha (sem isso ele deixaria de abrir offline)
  async function baixa3d() {
    if (baixando3d || !guarda3d()) return; baixando3d = { feito: 0, total: 1 }; mostraBaixa(); let erro = null;
    try {
      const fila = await falta3d(); baixando3d.total = Math.max(1, soma3d(fila)); cfg.baixou3d = true; saveCfg();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });      // pede ao navegador para não apagar sozinho
      const tira = async () => { for (let x; !erro && (x = fila.shift());) try { const r = await fetch(x[0]); if (!r.ok) throw Object.assign(new Error(x[0] + ': ' + r.status), { velha: r.status === 404 }); await r.arrayBuffer(); baixando3d.feito += x[1]; mostraBaixa(); } catch (e) { erro = erro || e; } };
      await Promise.all([tira(), tira(), tira(), tira()]);
      if (!erro && (await falta3d()).length) erro = new Error('o navegador não guardou tudo');
    } catch (e) { erro = e; }
    baixando3d = null; if (erro) console.warn('baixar 3D:', erro);
    mostraBaixa(!erro ? '' : erro.velha ? VELHA : /guardou/.test(erro.message) ? 'Não coube tudo: libere espaço no aparelho e tente de novo' : 'A internet caiu. Toque em Baixar para continuar de onde parou');
  }
  async function apaga3d() { cfg.baixou3d = false; saveCfg(); try { await caches.delete(CACHE_3D); } catch (e) { console.error(e); } mostraBaixa(); }
  if (meta3d) addEventListener('load', () => setTimeout(() => { const c = navigator.connection; if (cfg.baixou3d && navigator.onLine && !(c && c.saveData)) falta3d().then(l => { if (l.length) baixa3d(); }, e => console.warn('3D offline:', e)); }, 8000));
  const calmo = matchMedia('(prefers-reduced-motion: reduce)'), fraco = () => matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const opcoes3d = () => ({ qualidade: cfg.qualidade, inicio: cfg.auto3d || (fraco() ? 'baixa' : 'media'), sombras: cfg.sombras, capim: cfg.capim, sens: cfg.camSens, invX: cfg.camInvX, invY: cfg.camInvY, calmo: calmo.matches });
  calmo.addEventListener('change', () => { if (r3d) r3d.ajusta(opcoes3d()); });
  // quem está à vista leva o papel e o nome para o leitor de tela
  function mostra3d(on) {
    for (const [id, vale] of [['game', !on], ['game3d', on]]) { const c = $(id); c.hidden = !vale; if (vale) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', on ? 'Fazenda em 3D: área de jogo' : 'Fazenda: área de jogo'); } else { c.removeAttribute('role'); c.removeAttribute('aria-label'); } }
    document.body.classList.toggle('em3d', on);
  }
  function barra3d(f, etapa) {      // f = 0..1, ou null para esconder. O jogo continua por baixo
    const b = $('carga3d'); b.classList.toggle('hidden', f === null || f >= 1 && etapa === 2); if (f === null) return; const p = Math.round(f * 100);
    $('carga3dTxt').textContent = (etapa === 1 ? 'Abrindo o 3D… ' : 'Chegando a mata e os bichos… ') + p + '%'; $('carga3dBarra').style.width = p + '%'; b.setAttribute('aria-valuenow', p);
  }
  function sai3d(motivo) {      // volta ao 2D; com motivo, avisa (sem cobrir o aviso de que o jogo não está salvando, que é mais grave)
    const v = r3d; r3d = null; mostra3d(false); barra3d(null);
    if (v) try { v.descarta(); } catch (e) { console.error(e); }
    if (motivo && saveState !== 'fail') showBanner('visual', '⚠ ' + motivo + ' O jogo continua em 2D.');
  }
  let avisou3d = false;
  async function entra3d() {
    if (r3d || r3dAbrindo || !quer3d() || !/^https?:$/.test(location.protocol)) return;
    if (!temWebGL2()) { sai3d('Este navegador não oferece o visual 3D (WebGL2).'); return; }
    r3dAbrindo = true; perdeu3d = false; barra3d(0, 1);
    try {
      const lista = await pegaLista3d(), mod = await import('./' + pasta3d + 'main.js'), v = await mod.cria({ versoes: lista && lista.assets, canvas: $('game3d'), textos: $('textos3d'), rotulos: $('rotulos3d'), manifesto: 'assets3d/manifesto.json', opcoes: opcoes3d(), mapa: mapa3d(), quadro: montaQuadro(), progresso: (f, etapa) => { if (r3d || r3dAbrindo) barra3d(f, etapa); }, falhou: e => { console.error(e); sai3d('O visual 3D não terminou de carregar.'); }, mudouNivel: n => { cfg.auto3d = n; saveCfg(); mostraNivel(); }, julgou });
      if (perdeu3d) { v.descarta(); throw new Error('a placa de vídeo caiu durante a abertura'); }
      if (!quer3d()) { v.descarta(); barra3d(null); return; }      // desligaram enquanto baixava
      r3d = v; mostra3d(true); r3d.ajusta(opcoes3d()); updateHud(true);
      if (cfg.visual === 'auto' && !cfg.prova3d && !url3d) toast('A fazenda agora é em 3D! Prefere o 2D? ☰ → 🎨 Visual', 'good');
      if (!avisou3d) { avisou3d = true; toast(dedo ? 'Câmera: arraste um dedo para girar, dois para aproximar' : 'Câmera: botão direito gira, a roda aproxima, R volta para trás de você'); }
    } catch (e) { console.error(e); sai3d(cfg.visual === 'auto' && !url3d && !navigator.onLine ? '' : porque3d(e, 'Não foi possível abrir o visual 3D.')); }
    finally { r3dAbrindo = false; if (perdeu3d) canvasNovo(); }
  }
  function mudaVisual(v) { url3d = null; cfg.visual = v === '3d' ? '3d' : '2d'; saveCfg();      // a escolha no menu vale mais que a da URL
    if (!running) return; if (quer3d()) entra3d(); else sai3d(); }
  /* A placa de vídeo pode cair no meio do jogo (o driver reinicia, o computador dorme, falta memória). Salva, pausa e pergunta: 2D ou tentar o 3D de novo.
     Um canvas que perdeu a placa pode nunca mais funcionar: entra outro no lugar. */
  let perdeu3d = false;
  function canvasNovo() { const v = $('game3d'), n = v.cloneNode(false); v.replaceWith(n); ouvePlaca(n); }
  function ouvePlaca(c) {
    c.addEventListener('webglcontextlost', () => {
      if (r3dAbrindo) { perdeu3d = true; return; } if (!r3d) return;
      const janela = modalOpen || sleeping; sai3d(janela ? 'A placa de vídeo interrompeu o visual 3D.' : ''); canvasNovo(); if (saveState !== 'stale') save(); if (janela || modalOpen) return;      // numa loja ou dormindo o jogo já está parado: basta o aviso na faixa
      currentModal = 'placa'; setModal(`<h2>⚠ O visual 3D parou</h2><p>A placa de vídeo interrompeu o 3D. O jogo está pausado${saveState === 'ok' ? ' e salvo' : ''}, e continua de onde estava.</p>
        <div class="modalBtns"><button class="mb alt" data-a="volta3d">Tentar o 3D de novo</button><button class="mb" data-a="fica2d">Continuar em 2D</button></div>`);
    });
  }
  ouvePlaca($('game3d'));

  /* ---------------- laço principal ---------------- */
  let last = 0;
  function desenha(dt) {
    if (!r3d) { render(); return; }
    try { r3d.desenha(montaQuadro(), dt); } catch (e) { console.error(e); sai3d('O visual 3D parou de funcionar.'); render(); }
  }
  function frame(ts) {
    requestAnimationFrame(frame);      // antes de tudo: um erro num quadro não pode parar o jogo para sempre
    const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
    if (running) { cameraTeclas(dt); update(dt); desenha(dt); }
  }

  /* ---------------- início ---------------- */
  function makeIcons() {
    const mkc = (fn) => Art.mk(48, 48, fn);
    // ícone feito com uma IMAGEM de arquivo: em file:// o navegador proíbe exportar esse canvas (toDataURL lança) e vale a reserva
    const exporta = (fn, reserva) => { try { return mkc(fn).toDataURL(); } catch (e) { return reserva(); } };
    const saco = gg => {                        // reserva do saco de sementes: desenhado por código
      const gr = gg.createLinearGradient(8, 0, 40, 0); gr.addColorStop(0, '#d9b98a'); gr.addColorStop(1, '#a57c4c'); gg.fillStyle = gr; gg.strokeStyle = '#6b4a28'; gg.lineWidth = 1.5;
      gg.beginPath(); gg.moveTo(12, 5); gg.lineTo(36, 5); gg.lineTo(34, 12); gg.quadraticCurveTo(41, 28, 37, 43); gg.lineTo(11, 43); gg.quadraticCurveTo(7, 28, 14, 12); gg.closePath(); gg.fill(); gg.stroke();
      gg.beginPath(); gg.moveTo(14, 12); gg.lineTo(34, 12); gg.stroke();
    };
    for (const k of CROP_KEYS) {
      const c = Art.crops[k][4]; ICONS[k] = Art.icon(c, 48);
      ICONS_CANVAS[k] = mkc(gg => { const sc = Math.min(44 / c.width, 44 / (c.height * .8)); gg.drawImage(c, 0, 12, c.width, c.height - 12, 24 - c.width * sc / 2, 24 - (c.height - 12) * sc / 2, c.width * sc, (c.height - 12) * sc); });
      const small = gg => gg.drawImage(c, 0, 20, 64, 52, 24, 22, 26, 22);
      ICONS[k + '_seed'] = exporta(gg => {
        const bag = IMGS.seedbag_empty, hh = 40, ww = bag.width * hh / bag.height; gg.drawImage(bag, 24 - ww / 2, 4, ww, hh);
        small(gg);
      }, () => mkc(gg => { saco(gg); small(gg); }).toDataURL());
    }
    ICONS.can = Art.icon(Art.canIcon, 48);
    const mb = Animals.IMGS.props.milk_bucket;
    ICONS.milk = exporta(gg => { const sc = Math.min(40 / mb.width, 42 / mb.height); gg.drawImage(mb, 24 - mb.width * sc / 2, 24 - mb.height * sc / 2, mb.width * sc, mb.height * sc); }, () => mb.src);
    ICONS_CANVAS.milk = mkc(gg => { const sc = Math.min(40 / mb.width, 42 / mb.height); gg.drawImage(mb, 24 - mb.width * sc / 2, 24 - mb.height * sc / 2, mb.width * sc, mb.height * sc); });
    const trufa = gg => {
      const gr = gg.createRadialGradient(20, 20, 2, 24, 26, 18); gr.addColorStop(0, '#7a5a42'); gr.addColorStop(1, '#2a1a10');
      gg.fillStyle = gr; gg.beginPath(); gg.arc(24, 26, 15, 0, 7); gg.fill();
      gg.fillStyle = 'rgba(255,230,190,.25)'; for (const [x, y] of [[18, 20], [28, 18], [26, 28], [17, 31], [31, 27]]) { gg.beginPath(); gg.arc(x, y, 2, 0, 7); gg.fill(); }
    };
    ICONS.truffle = mkc(trufa).toDataURL(); ICONS_CANVAS.truffle = mkc(trufa);
    const carne = gg => {                       // presunto: pedaço rosado com osso
      gg.fillStyle = '#f4ead6'; gg.strokeStyle = '#c9b88e'; gg.lineWidth = 1.5;
      gg.fillRect(32, 30, 11, 5); gg.beginPath(); gg.arc(43, 29, 3.4, 0, 7); gg.arc(43, 36, 3.4, 0, 7); gg.fill(); gg.stroke();
      const gr = gg.createRadialGradient(18, 18, 3, 22, 24, 20); gr.addColorStop(0, '#f6a0a6'); gr.addColorStop(.6, '#d9566a'); gr.addColorStop(1, '#9c2a3e');
      gg.fillStyle = gr; gg.beginPath(); gg.ellipse(22, 25, 17, 14, -.5, 0, 7); gg.fill();
      gg.strokeStyle = '#7a1e30'; gg.lineWidth = 2; gg.stroke();
      gg.strokeStyle = 'rgba(255,225,225,.55)'; gg.lineWidth = 2; gg.beginPath(); gg.arc(22, 25, 8, 3.6, 5.2); gg.stroke();
    };
    ICONS.meat = mkc(carne).toDataURL(); ICONS_CANVAS.meat = mkc(carne);
    for (const k of TREE_KEYS) {
      ICONS[k] = Art.fruitIcons[k].toDataURL(); ICONS_CANVAS[k] = Art.fruitIcons[k];
      ICONS[k + '_sapling'] = Art.saplingIcons[k].toDataURL(); ICONS[k + '_seed'] = ICONS[k + '_sapling'];
    }
    ICONS.axe = Art.axe.toDataURL();
    ICONS.egg = mkc(gg => Art.drawEgg(gg, 24, 34)).toDataURL();
    ICONS_CANVAS.egg = mkc(gg => Art.drawEgg(gg, 24, 34));
    ICONS.stone = mkc(gg => gg.drawImage(Art.rocks[0], 4, 8, 40, 32)).toDataURL();
    ICONS.wood = mkc(gg => gg.drawImage(Art.stump, 6, 6, 36, 34)).toDataURL();
    ICONS.pie = mkc(gg => {
      gg.fillStyle = '#c98b3c'; gg.beginPath(); gg.ellipse(24, 30, 19, 9, 0, 0, 7); gg.fill();
      Art.ball(gg, 24, 24, 17, '#f0b868', '#b86a22', .62); gg.strokeStyle = '#8a4a14'; gg.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { gg.beginPath(); gg.moveTo(24 + i * 6, 14); gg.lineTo(24 + i * 6 + 2, 26); gg.stroke(); }
    }).toDataURL();
    ICONS.boots = mkc(gg => {
      const gr = gg.createLinearGradient(0, 8, 0, 40); gr.addColorStop(0, '#a8703a'); gr.addColorStop(1, '#5c3a1c');
      gg.fillStyle = gr; gg.beginPath(); gg.moveTo(14, 6); gg.lineTo(28, 6); gg.lineTo(28, 26); gg.quadraticCurveTo(44, 26, 44, 36); gg.lineTo(44, 40); gg.lineTo(12, 40); gg.lineTo(12, 30); gg.closePath(); gg.fill();
      gg.strokeStyle = '#3b240f'; gg.lineWidth = 2; gg.stroke(); gg.fillStyle = '#3b240f'; gg.fillRect(12, 38, 32, 4);
    }).toDataURL();
    // retrato
    const p = $('portrait').getContext('2d'), im = IMGS.front_walk;
    p.fillStyle = '#9ec8e8'; p.fillRect(0, 0, 72, 72);
    const gr = p.createLinearGradient(0, 40, 0, 72); gr.addColorStop(0, '#9ec8e8'); gr.addColorStop(1, '#7fb050'); p.fillStyle = gr; p.fillRect(0, 40, 72, 32);
    p.imageSmoothingQuality = 'high';
    const sh = im.height * .26, sw = im.width * .86;
    p.drawImage(im, im.width * .07, 0, sw, sh, 0, 0, 72, 72 * sh / sw);
  }

  // seleciona o personagem ativo: troca os sprites, ícones e retrato
  function setCharacter(id) {
    CHAR = CHARACTERS[id] || CHARACTERS.fazendeiro;
    for (const n of SPRITE_KEYS) IMGS[n] = CHAR_IMGS[CHAR.id][n];      // chaves que o personagem não tem ficam undefined (nada do anterior sobra)
    makeIcons();
    $('nameInfo').textContent = CHAR.name;
    hudCache.bag = undefined; hudCache.slot2 = undefined;
  }

  /* Todos os desenhos guardados em canvas: os quadros recortados das folhas e os feitos por código. Só depende das imagens já carregadas: pode rodar de novo a qualquer hora. */
  function preparaDesenhos() {
    for (const id of CHAR_IDS) sliceWalker(CHAR_IMGS[id], WALKERS[id]);
    Animals.recorta(); sliceQueixada(); sliceSloth(); sliceArboreo(ESIMGS, Fauna.ESQUILO); sliceArboreo(MAIMGS, Fauna.MACACO); sliceHarpy(); slicePantera();
    slicePoses(CAPIMGS, Fauna.CAPIVARA); slicePoses(JACIMGS, Fauna.JACARE); slicePoses(BRIMGS, Fauna.BREJO);
    Pesca.makeTints(PIMGS); Art.init(); makeCloudSprites();
  }
  /* Quando a placa de vídeo reinicia (atualização do driver, volta da suspensão, pouca memória no celular) o navegador APAGA todo canvas: personagens, bichos e chão sumiriam até recarregar a página.
     Cada canvas perdido avisa (Art.novo); são centenas ao mesmo tempo, e tudo é refeito uma vez só. */
  let refazendo = 0;
  function refazDesenhos() {
    clearTimeout(refazendo); refazendo = setTimeout(() => {
      resize(); preparaDesenhos(); setCharacter(CHAR.id); if (!groundCanvas) return;
      buildGround(); updateHud(true); if (modalOpen && currentModal === 'map') drawMap();
    }, 80);
  }

  let startStorageErr = null;      // resultado da sonda do storage no boot: se falhou, o jogo já começa com o aviso "não está salvando"
  function startGame(loadIt, charId, names) {
    Snd.init();
    const loaded = loadIt ? SaveManager.load() : null;
    if (loadIt && !(loaded && loaded.status === 'ok')) return false;      // N5: o jogo do slot mudou desde que o título foi montado (outra aba o apagou/corrompeu): NÃO começa um jogo novo em silêncio
    const prev = loadIt ? null : Object.assign(SaveManager.peek(), { raw: SaveManager.peekBest().raw });      // jogo novo: o save anterior só é substituído DEPOIS que o jogo novo iniciar (e com cópia)
    SaveManager.session.reset(); staleShown = false;
    S = loaded && loaded.status === 'ok' ? loaded.state : newState();
    if (!loadIt) { S.char = CHARACTERS[charId] ? charId : 'fazendeiro'; }
    if (!CHARACTERS[S.char]) S.char = 'fazendeiro';
    if (!loadIt) { S.names = {}; for (const id of CHAR_IDS) S.names[id] = cleanName(names && names[id], CHARACTERS[id].defName); }
    applyNames(S.names);
    setCharacter(S.char);
    buildStatic();
    initLake();
    loadObs(S.obsInit ? S.obs : genObstacles()); S.obsInit = true;
    if (S.world < 3) { for (const o of genNewLandObstacles()) if (!obsAt(o[1], o[2])) addObs(o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7]); }      // save do mapa antigo: povoa o terreno novo (uma vez)
    S.world = 3;
    // limpar obstáculos sobre solo/ cultivo inválido
    for (const o of [...obs]) if (solid[idx(o.x, o.y)] || Floresta.inTrail(o.x, o.y) || (o.type === 'ftree' ? Animals.inAnyPen(o.x, o.y, 0) : Animals.keepClear(o.x, o.y)) || (o.type === 'bush' && inRect(COOP, o.x, o.y))) removeObs(o);      // (frutíferas só saem de DENTRO dos recintos: uma que o jogador plantou ao lado fica)   // (também limpa mato que saves antigos deixaram no curral)
    limpaDoca();
    buildGround();
    spawnChickens();
    Animals.bind({ P, blocked, isWater, boxBlocked, shadow: Art.shadow, Snd, heart, takeTruffle, time: () => time, MW, MH, icons: ICONS_CANVAS,
      onScreen: (x, y) => r3d ? r3d.naTela(x, y) : x > cam.x - 100 && x < cam.x + W / zoom + 100 && y > cam.y - 100 && y < cam.y + H / zoom + 100 });
    Animals.spawn(S);
    eggs = (S.eggList || []).map(e => ({ x: e[0], y: e[1] }));
    P.x = S.px; P.y = S.py; P.dir = S.dir || 0;
    if (boxBlocked(P.x, P.y)) { P.x = SPAWN.x; P.y = SPAWN.y; }
    cam.x = clamp(P.x - W / zoom / 2, 0, Math.max(0, MW * TS - W / zoom)); cam.y = clamp(P.y - 40 - H / zoom / 2, MINY * TS, Math.max(MINY * TS, MHS * TS - H / zoom));
    dispGold = S.gold; initAmbient();
    buildHotbar(); updateHud(true);
    Snd.startMusic(); Snd.setMood(S.rain ? 'rain' : 'day', S.rain);
    $('title').classList.add('hidden'); $('hud').classList.remove('hidden');
    running = true; paused = false; modalOpen = false;
    hideBanner(); bannerDismissed = false; lastSaveAt = 0; saveFailing = false; setSaveState('ok');
    if (startStorageErr) { saveFailing = true; setSaveState('fail', saveErrorText(startStorageErr)); }      // a sonda do boot já viu que o storage não funciona
    if (!loadIt || S.day === 1) toast('Bem-vindo à fazenda, ' + CHAR.name + '! 🌾', 'good');
    if (S.rain) toast('🌧️ Hoje está chovendo — as plantas já estão regadas.');
    if (loadIt) { SaveManager.session.adopt(loaded); if (loaded.recovered) toast('⚠ O save principal estava danificado — recuperamos a versão anterior. Uma cópia do danificado ficou guardada.', 'bad'); if (loaded.repaired) toast('⚠ O save tinha dados inválidos que foram corrigidos. Uma cópia do original ficou guardada.', 'bad'); }
    else {      // R1: jogo novo iniciou — agora sim substitui o save anterior, depois de guardar uma cópia dele
      if (prev.raw !== null && !SaveManager.copies.add(prev.raw, 'replaced') && !eraseForced) toast('⚠ Não foi possível guardar cópia do jogo anterior (sem espaço no navegador).', 'bad');
      SaveManager.session.startNew(prev); save();
    }
    entra3d();      // (sem esperar: enquanto o 3D baixa, ou se ele não vier, o jogo aparece em 2D)
    if (loadIt) openMenu();      // Continuar: o jogo começa PAUSADO (menu aberto): nenhum tempo de jogo se perde e o clique serve de gesto para o áudio
    if (/[?&]debug\b/.test(location.search)) window.__game = { tick: dt => update(dt), desenha, get fauna() { return fauna; }, Fauna, ESIMGS, MAIMGS, QIMGS, SLIMGS, HAIMGS, PAIMGS, CAPIMGS, JACIMGS, BRIMGS, closeModal, openMenu, openMap, Rebanho, openWorkshop, solid, S, P, get act() { return act; }, useTool, interact, toast, endDay, sleepSequence, cropStage, targetTile, facingTile, chickens, get eggs() { return eggs; }, save, openShop, selectTool, startGame, setCharacter, get CHAR() { return CHAR; }, get IMGS() { return IMGS; }, WALKERS, PIMGS, DOCK, POND, get lake() { return lake; }, get cast() { return cast; }, fishStart, fishPress, openEatFish, openShop, deepWater, sellAll, Animals, get trees() { return trees; }, treeGrid, idx, inb, MINY, MHS, MHT, Floresta, cam, getZoom: () => zoom, step: (dt) => { update(dt); render(); }, montaQuadro, mudaVisual, get r3d() { return r3d; }, get obs() { return obs; }, TS, blocked, MW, MH };
  }

  async function boot() {
    const status = $('loading');
    const fail = msg => { $('loadTxt').textContent = msg; status.classList.remove('hidden'); status.classList.add('err'); };
    try {
      canvas = $('game'); g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high';
      resize(); window.addEventListener('resize', resize);
      bindCanvas();
      // carregamento de imagens com tempo limite e novas tentativas: uma imagem travada na rede
      // não pode deixar o jogo preso em "Carregando..." para sempre
      let total = 0, done = 0;
      const tick = () => { $('loadTxt').textContent = 'Carregando... ' + Math.round(done / total * 100) + '%'; };
      const load = (src, store, key) => { total++; return new Promise(res => {
        let tries = 0;
        const attempt = () => {
          const i = new Image(); let over = false;
          const end = ok => {
            if (over) return; over = true; clearTimeout(tm);
            if (ok) store[key] = i;
            else if (++tries < 3) { attempt(); return; }
            else { console.warn('falha ao carregar', src); store[key] = Art.mk(8, 8, () => { }); }
            done++; tick(); res();
          };
          const tm = setTimeout(() => end(false), 15000);
          i.onload = () => end(true); i.onerror = () => end(false);
          i.src = tries ? src + '?r=' + tries : src;
        };
        attempt();
      }); };
      const jobs = TILE_LIST.map(n => load('assets/' + n + '.png', IMGS, n));
      for (const id of CHAR_IDS) {
        const C = CHARACTERS[id], ci = CHAR_IMGS[id] = {};
        for (const n of TOOL_SPRITES) jobs.push(load(C.folder + '/' + n + '.png', ci, n));
        jobs.push(load(C.folder + '/walk_sheet.png', ci, 'sheet'));
        jobs.push(load(C.folder + '/' + C.front, ci, 'front_walk'));
      }
      jobs.push(...Animals.load(load));
      jobs.push(load('assets/animais/queixada/sheet.png', QIMGS, 'sheet'));
      jobs.push(load('assets/animais/preguica/sheet.png', SLIMGS, 'sheet'));
      jobs.push(load('assets/animais/esquilo/sheet.png', ESIMGS, 'sheet'));
      jobs.push(load('assets/animais/macaco/sheet.png', MAIMGS, 'sheet'));
      jobs.push(load('assets/animais/harpia/sheet.png', HAIMGS, 'sheet'));
      jobs.push(load('assets/animais/pantera/sheet.png', PAIMGS, 'sheet'));
      jobs.push(load('assets/animais/capivara/sheet.png', CAPIMGS, 'sheet'));
      jobs.push(load('assets/animais/jacare/sheet.png', JACIMGS, 'sheet'));
      jobs.push(load('assets/brejo/props.png', BRIMGS, 'sheet'));
      for (const n of Pesca.SPRITES) jobs.push(load(Pesca.spriteUrl(n), PIMGS, n));
      await Promise.all(jobs);
      preparaDesenhos(); setCharacter('fazendeiro'); Art.aoPerder = refazDesenhos;
      $('btnMusic').textContent = Snd.musicOn ? '🎵' : '🔕'; $('btnMute').textContent = Snd.muted ? '🔇' : '🔊';
      status.classList.add('hidden');
      /* Fase 2c — bloqueio de jogo ANTES de ler qualquer coisa do storage: uma aba que não joga não inicia, não lê slots para mostrar e não grava. */
      const lock = SaveManager.playLock;
      SaveManager.fence(lock.allowed);
      lock.onYield(() => haltPlay('yield'));      // outra aba pediu o jogo (salva e para; o bloqueio é solto DEPOIS disto)
      lock.onLost(() => haltPlay('lost'));        // outra aba tomou o jogo sem esperar
      if (await lock.acquire() === 'blocked') {
        showLock('blocked');
        await new Promise(resolve => {            // entra quando a outra aba fechar (whenAvailable) ou quando o jogador pedir (Assumir aqui)
          lock.whenAvailable().then(ok => { if (ok) resolve(); });
          $('lkTake').onclick = async () => {
            $('lkTake').disabled = true; $('lkMsg').textContent = 'Pedindo o jogo à outra aba…';
            if (await lock.takeOver() === 'held') resolve();
            else { $('lkMsg').textContent = '⚠ Não foi possível assumir o jogo. Feche a outra aba e tente de novo.'; $('lkTake').disabled = false; }
          };
        });
        $('lockOverlay').classList.add('hidden');
      }
      /* Fase 2b — o storage funciona? (modo privado, dados do site bloqueados, cota cheia): avisa JÁ, antes de o jogador perder progresso */
      const probe = SaveManager.probe();
      const storageErr = probe.ok ? null : probe.error;
      if (storageErr) {
        $('swMsg').textContent = saveErrorText(storageErr) + ' Você ainda pode jogar e usar Exportar (☰) para baixar o jogo; ou abra numa janela normal (não anônima).';
        $('storageWarn').classList.remove('hidden');
        $('btnSwClose').onclick = () => $('storageWarn').classList.add('hidden');
      }
      startStorageErr = storageErr;
      SaveManager.durability.status().then(s => { if (!durState) durState = s; });
      // `persist()` só depois da 1ª interação do jogador (nunca no carregamento: o Firefox abre uma pergunta)
      const firstTouch = () => { document.removeEventListener('pointerdown', firstTouch, true); document.removeEventListener('keydown', firstTouch, true); askPersist(); };
      document.addEventListener('pointerdown', firstTouch, true); document.addEventListener('keydown', firstTouch, true);
      // 3 jogos salvos: `sel` é o cartão escolhido; Continuar / Novo jogo / Apagar agem sobre ele (o SaveManager trabalha no slot em uso)
      let cards = SaveManager.slots(), sel = 1, found = { status: 'none' }, has = false, bad = false, delForced = false;
      // Caixa de exportar/importar (#xferBox). `pending` = arquivo lido esperando confirmação · `xferForce` = o jogador aceitou importar sem cópia do jogo atual
      let pending = null, xferForce = false, xferRaw = null;
      const xferClose = () => { $('xferBox').classList.add('hidden'); pending = null; xferForce = false; xferRaw = null; };
      const xferOpen = o => {      // { title, msg, err, pick, yes, dl, no }
        for (const id of ['confirmNew', 'confirmDel', 'saveProblem']) $(id).classList.add('hidden');
        $('xferBox').classList.toggle('err', !!o.err); $('xferBox').classList.remove('hidden');
        $('xferTitle').textContent = o.title; $('xferMsg').textContent = o.msg;
        $('xferSlotRow').classList.toggle('hidden', !o.pick);
        $('btnXferYes').classList.toggle('hidden', !o.yes); if (o.yes) $('btnXferYes').textContent = o.yes;
        $('btnXferDl').classList.toggle('hidden', !o.dl); $('btnXferNo').textContent = o.no || 'Cancelar';
      };
      const selectSlot = n => {
        sel = n; SaveManager.useSlot(n); found = SaveManager.load(); has = found.status === 'ok'; bad = found.status === 'invalid';
        for (const id of ['confirmNew', 'confirmDel', 'saveProblem']) $(id).classList.add('hidden');
        xferClose(); eraseForced = false; delForced = false;
        $('btnContinue').classList.toggle('hidden', !has); $('btnDelete').classList.toggle('hidden', !(has || bad));
        $('btnExport').classList.toggle('hidden', !(has || (bad && found.reason === 'future')));      // um save de versão mais nova também se exporta (cópia fiel)
        // sem jogo neste slot: só oferece a cópia de segurança se NENHUM slot tem jogo (senão cada slot vazio mostraria o aviso)
        const offer = found.status === 'ok' || (found.status === 'none' && cards.some(c => c.status !== 'empty')) ? null : SaveManager.copies.list().find(b => b.info.status === 'ok');
        renderSaveProblem(found, offer);
        renderSlotCards(cards, sel);
      };
      const last = SaveManager.lastSlot();
      selectSlot(last && cards[last - 1].status !== 'empty' ? last : (cards.find(c => c.status !== 'empty') || cards[0]).slot);
      $('slotCards').addEventListener('click', e => { const b = e.target.closest('.slotCard'); if (b && +b.dataset.slot !== sel) selectSlot(+b.dataset.slot); });
      // vitrine do título e tela de seleção
      $('titleImg1').src = CHARACTERS.fazendeiro.folder + '/' + CHARACTERS.fazendeiro.front;
      $('titleImg2').src = CHARACTERS.fazendeira.folder + '/' + CHARACTERS.fazendeira.front;
      $('titleImg3').src = CHARACTERS.leandro.folder + '/' + CHARACTERS.leandro.front;
      $('cards').innerHTML = CHAR_IDS.map(id => cardHtml(CHARACTERS[id], false, true)).join('');
      const showSelect = on => { $('charSelect').classList.toggle('hidden', !on); $('titleBox').classList.toggle('hidden', on); };
      // mostra o indicador de progresso e só então gera o mapa (que é pesado e congela a tela por um instante)
      const staleTitle = () => {      // N5: "Continuar" achou o slot diferente do cartão: atualiza os cartões e conta o que houve
        cards = SaveManager.slots(); selectSlot(sel);
        if ($('saveProblem').classList.contains('hidden')) {      // slot agora vazio: selectSlot não mostra caixa
          $('spMsg').textContent = 'O Jogo ' + sel + ' mudou em outra aba (foi apagado) e não pôde ser aberto. A lista foi atualizada.';
          $('btnSpExport').classList.add('hidden'); $('btnSpRestore').classList.add('hidden');
          $('btnSpClose').onclick = () => $('saveProblem').classList.add('hidden'); $('saveProblem').classList.remove('hidden');
        }
      };
      let iniciando = false;      // Enter repetido ou clique duplo não começa o jogo duas vezes
      const begin = (loadIt, charId, names) => {
        if (iniciando || running) return; iniciando = true;
        $('busy').classList.remove('hidden');
        requestAnimationFrame(() => setTimeout(() => {
          try { if (startGame(loadIt, charId, names) === false) staleTitle(); }
          catch (e) {
            console.error(e); showSelect(false);
            if (loadIt) {      // R3: o save passou na leitura mas o jogo não conseguiu iniciá-lo: guarda cópia e oferece baixar (recarregar não resolve)
              const raw = SaveManager.peekBest().raw;
              fail('Não foi possível iniciar o jogo salvo.');
              renderSaveProblem({ status: 'invalid', reason: 'start', raw, backedUp: raw !== null && SaveManager.copies.add(raw, 'invalid'), detail: e.message }, null);
            } else fail('Não foi possível iniciar o jogo (' + e.message + '). Recarregue a página.');
          }
          $('busy').classList.add('hidden'); iniciando = false;
        }, 30));
      };
      // nomes digitados na tela de seleção (vão para o save do novo jogo)
      const typedNames = () => { const n = {}; $('cards').querySelectorAll('input[data-k]').forEach(i => { n[i.dataset.k] = cleanName(i.value, i.dataset.def); }); return n; };
      $('cards').addEventListener('click', e => { const b = e.target.closest('.charCard'); if (b) begin(false, b.dataset.k, typedNames()); });
      $('cards').addEventListener('input', e => {       // o cartão mostra o nome enquanto você digita
        const i = e.target.closest('input[data-k]'), cn = i && i.closest('.charWrap').querySelector('.cn');
        if (cn) cn.textContent = cleanName(i.value, i.dataset.def);
      });
      $('cards').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-k]')) begin(false, e.target.dataset.k, typedNames()); });
      $('cards').addEventListener('focusin', e => { if (e.target.matches('input[data-k]')) e.target.select(); });
      $('btnBack').onclick = () => showSelect(false);
      $('btnContinue').onclick = () => begin(true);
      // confirmação na própria tela (confirm() do navegador pode estar bloqueado e deixava o botão "morto")
      $('btnNew').onclick = () => {
        xferClose();
        if (!has && !bad) { showSelect(true); return; }
        eraseForced = false; $('btnYes').textContent = 'Sim, apagar'; $('btnNewDl').classList.add('hidden'); $('confirmDel').classList.add('hidden');
        $('confirmMsg').textContent = has ? 'Isso substituirá o jogo salvo (uma cópia de segurança fica guardada neste navegador). Começar do zero?'
          : 'O save atual não pôde ser lido' + (found.backedUp ? ' (a cópia de segurança fica guardada).' : ' e NÃO há cópia guardada — baixe o arquivo antes!') + ' Começar do zero?';
        $('confirmNew').classList.remove('hidden');
      };
      $('btnYes').onclick = () => {
        const raw = SaveManager.peekBest().raw;
        if (raw !== null && !eraseForced && !SaveManager.copies.add(raw, 'replaced')) {       // R1: não coube a cópia — oferece baixar antes de apagar
          eraseForced = true;
          $('confirmMsg').textContent = 'Não foi possível guardar uma cópia do jogo atual (sem espaço no navegador). Baixe o save antes ou apague mesmo assim.';
          $('btnYes').textContent = 'Apagar mesmo assim'; $('btnNewDl').classList.remove('hidden'); $('btnNewDl').onclick = () => downloadText(saveFileName('copia'), raw);
          return;
        }
        $('confirmNew').classList.add('hidden'); showSelect(true);
      };
      $('btnNo').onclick = () => { $('confirmNew').classList.add('hidden'); eraseForced = false; };
      // Apagar o jogo do cartão escolhido: guarda cópia ANTES (R1); se não couber, oferece baixar e só apaga no 2º clique. Nada é apagado em silêncio.
      $('btnDelete').onclick = () => {
        xferClose(); delForced = false; $('btnDelYes').textContent = 'Sim, apagar'; $('btnDelDl').classList.add('hidden'); $('confirmNew').classList.add('hidden');
        $('delMsg').textContent = (has ? 'Apagar o Jogo ' + sel + '? ' : 'O Jogo ' + sel + ' não pôde ser lido. Apagá-lo? ') + 'Uma cópia de segurança fica guardada neste navegador.';
        $('confirmDel').classList.remove('hidden');
      };
      $('btnDelYes').onclick = () => {
        const raw = SaveManager.peekBest().raw;
        if (raw !== null && !delForced && !SaveManager.copies.add(raw, 'deleted')) {
          delForced = true; $('delMsg').textContent = 'Não foi possível guardar uma cópia do Jogo ' + sel + ' (sem espaço no navegador). Baixe o save antes ou apague mesmo assim.';
          $('btnDelYes').textContent = 'Apagar mesmo assim'; $('btnDelDl').classList.remove('hidden'); $('btnDelDl').onclick = () => downloadText(saveFileName('copia'), raw);
          return;
        }
        SaveManager.removeMain(); cards = SaveManager.slots(); selectSlot(sel);
      };
      $('btnDelNo').onclick = () => { $('confirmDel').classList.add('hidden'); delForced = false; };
      /* ---- Exportar / Importar (Fase 2a) ---- */
      const describeGame = (sm, savedAt) => cleanName(sm.name, (CHARACTERS[sm.char] || {}).defName || 'Fazendeiro') + ' · Dia ' + sm.day + ' · ' + fmt(sm.gold) + ' ◎' + (savedAt ? ' · salvo ' + ago(savedAt) : '');
      const slotLabel = c => 'Jogo ' + c.slot + (c.status === 'ok' ? ' — Dia ' + c.summary.day + ' · ' + fmt(c.summary.gold) + ' ◎ (será substituído)' : c.status === 'invalid' ? ' — ilegível (será substituído)' : ' — vazio');
      const importRefused = msg => { xferClose(); xferOpen({ err: true, title: 'Não foi possível importar', msg: msg + ' Nada foi alterado.', no: 'Entendi' }); };
      const importPrompt = () => {      // confirmação com o resumo do arquivo e o destino escolhido; nada é gravado antes do "Importar"
        const dest = +$('xferSlot').value, c = cards[dest - 1], info = pending.info;
        xferOpen({ title: 'Importar jogo', pick: true, yes: 'Importar',
          msg: 'Jogo do arquivo: ' + describeGame(info.summary, info.savedAt) + '.' + (info.repaired ? ' ' + info.repaired + ' dado(s) inválido(s) serão corrigidos.' : '')
            + (c.status === 'empty' ? '' : ' O Jogo ' + dest + ' atual será substituído (uma cópia de segurança fica guardada neste navegador).') });
      };
      $('btnImport').onclick = () => $('fileImport').click();
      $('fileImport').onchange = async e => {
        const f = e.target.files && e.target.files[0]; e.target.value = '';          // zera para poder escolher o mesmo arquivo de novo
        if (!f) return;
        if (f.size > SaveManager.IMPORT_MAX) { importRefused(IMPORT_PROBLEMS.size); return; }
        let text; try { text = await f.text(); } catch (err) { importRefused('Não foi possível ler o arquivo.'); return; }
        const info = SaveManager.inspectImport(text);
        if (!info.ok) { importRefused(IMPORT_PROBLEMS[info.reason] || 'O arquivo não pôde ser usado.'); return; }
        cards = SaveManager.slots();
        xferClose(); pending = { text, info };
        const pick = $('xferSlot'); pick.textContent = '';
        for (const c of cards) { const o = document.createElement('option'); o.value = c.slot; o.textContent = slotLabel(c); pick.appendChild(o); }
        const free = cards.find(c => c.status === 'empty');
        pick.value = cards[sel - 1].status === 'empty' ? sel : free ? free.slot : sel;          // destino padrão: o cartão escolhido se estiver vazio, senão o 1º vazio (nunca substitui sem o jogador escolher)
        importPrompt();
      };
      $('xferSlot').onchange = () => { if (pending) importPrompt(); };
      $('btnXferYes').onclick = () => {
        if (!pending) return;
        const dest = +$('xferSlot').value, r = SaveManager.importInto(dest, pending.text, { force: xferForce });
        if (r.ok) {
          cards = SaveManager.slots(); selectSlot(dest);          // atualiza os cartões e fecha a caixa; depois mostra o resultado
          xferOpen({ title: '✓ Jogo importado', msg: 'O jogo foi gravado no Jogo ' + dest + ' (' + describeGame(r.summary) + ').' + (r.repaired ? ' ' + r.repaired + ' dado(s) inválido(s) foram corrigidos.' : '') + ' Clique em Continuar para jogar.', no: 'Entendi' });
          return;
        }
        if (r.reason === 'nocopy') {      // R1: não coube a cópia do jogo que seria substituído — oferece baixar; só importa por cima no 2º clique
          xferForce = true; xferRaw = r.raw;
          xferOpen({ err: true, title: 'Importar jogo', msg: 'Não foi possível guardar uma cópia do Jogo ' + dest + ' atual (sem espaço no navegador). Baixe-o antes ou importe mesmo assim — o jogo atual será perdido.', yes: 'Importar mesmo assim', dl: true });
          return;
        }
        importRefused(r.reason === 'write' ? (isQuotaError(r.error) ? 'Sem espaço no navegador para gravar o jogo. Libere espaço (dados do site) e tente de novo.' : 'O navegador não deixou gravar (modo privado ou dados do site bloqueados).') : (IMPORT_PROBLEMS[r.reason] || 'O arquivo não pôde ser usado.'));
      };
      $('btnXferDl').onclick = () => { if (xferRaw !== null) downloadText(saveFileName('copia', +$('xferSlot').value), xferRaw); };
      $('btnXferNo').onclick = xferClose;
      $('btnExport').onclick = () => {
        const r = SaveManager.exportSlot(sel);
        if (!r.ok) { xferOpen({ err: true, title: 'Não foi possível exportar', msg: 'O Jogo ' + sel + ' não pôde ser lido. Nada foi baixado.', no: 'Entendi' }); return; }
        const fn = saveFileName(); downloadText(fn, r.text);
        xferOpen({ title: '✓ Jogo exportado', msg: 'O Jogo ' + sel + ' foi baixado como ' + fn + '. Guarde o arquivo num lugar seguro: ele serve de backup e para levar o jogo a outro aparelho (botão Importar).'
          + (r.recovered ? ' (É a versão recuperada: o jogo salvo estava danificado.)' : '') + (r.future ? ' (É de uma versão mais nova do jogo: o arquivo é uma cópia fiel, sem alterações.)' : ''), no: 'Entendi' });
      };
      window.addEventListener('beforeunload', () => { if (running) save(); });
      window.addEventListener('pagehide', () => { if (running) save(); });       // iOS/celular: beforeunload não é confiável
      document.addEventListener('visibilitychange', () => { if (document.hidden) { if (running) { save(); if (!modalOpen) openMenu(); } Snd.suspend(); } else if (running || !S) Snd.resume(); });      // (a aba que cedeu o jogo continua em silêncio)
      $('btnNew').disabled = false; $('btnContinue').disabled = false; $('btnDelete').disabled = false; $('btnExport').disabled = false; $('btnImport').disabled = false;
    } catch (e) {
      console.error(e); fail('Erro ao carregar o jogo (' + e.message + '). Recarregue a página.');
    }
    requestAnimationFrame(frame);
  }
  boot();
})();
