'use strict';
/* ============================================================
   floresta.js  -  as DUAS MATAS da fazenda (norte e sul): layout, trilhas, clareiras e palmeiras ACURI
   Este módulo é só DADOS e LÓGICA (sem DOM): o game.js planta as árvores, desenha o chão e o mapa, e os testes (tests/floresta.test.js) conferem o layout em Node.

   COMO O MUNDO CRESCEU (sem mexer em nada que já existia): a fazenda continua 64 × 49 (y 0..48, a casa em y 0..4). A mata NORTE fica ACIMA da casa (y -14..-1) e a mata SUL abaixo
   da fazenda (y 49..62). Coordenadas de tile podem ser NEGATIVAS (a origem não mexe: posições em px, plantas, `felled` e o jogador de um save antigo continuam valendo).
   Como o chão arável `S.soil` só cobre y 0..48, a mata é SELVAGEM: não se ara, não se planta (o jogo recusa), e o save não ganha nenhum campo novo (só `felled`, que já aceita qualquer tile do mapa).

     • TRAILS ...... trilhas de terra (2 tiles de largura) que ligam a fazenda às clareiras: duas saindo da fazenda para o norte (x 12–13 ao lado da casa e x 52–53) e duas para o sul
     • CLEARINGS ... clareiras SEM árvore, reservadas para os bichos da mata que virão (onça, queixada...): o campo `habitat` diz para quem cada uma é
     • ACURI ....... a palmeira acuri (Attalea phalerata): o FRUTO dela alimenta os bichos da mata (o queixada vai comê-lo). Fica ao redor das clareiras de queixada e espalhada pela mata.
                     É solida, não se derruba (o machado só avisa) e cada uma carrega `fruits` (cachos) para a futura IA dos bichos consumirem.
     • layout() .... as árvores (determinístico: mesma mata em todo jogo), as acuris e as células da fazenda que as trilhas atravessam (o jogo limpa as árvores velhas delas)
   ============================================================ */
const Floresta = (() => {
  const MW = 64, BASE_H = 49, NORTH = 14, SOUTH = 14;
  const MINY = -NORTH, MAXY = BASE_H + SOUTH - 1;              // linhas do mapa inteiro: -14 .. 62
  const inRect = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

  const TRAILS = [
    { id: 'trilha_norte_oeste', x: 12, y: -8, w: 2, h: 13 },        // sai da fazenda ao lado da casa (entre a casa e o empório) e sobe até o tronco
    { id: 'trilha_norte_leste', x: 52, y: -8, w: 2, h: 13 },
    { id: 'tronco_norte', x: 12, y: -8, w: 42, h: 2 },              // leste-oeste, encostada nas clareiras do norte
    { id: 'trilha_sul_oeste', x: 24, y: 44, w: 2, h: 12 },          // desce da fazenda (a faixa de mata do fundo) até o tronco do sul
    { id: 'trilha_sul_leste', x: 56, y: 44, w: 2, h: 12 },
    { id: 'tronco_sul', x: 24, y: 54, w: 34, h: 2 },
  ];
  const CLEARINGS = [
    { id: 'clareira_onca_norte', zone: 'norte', habitat: 'onca', x: 18, y: -13, w: 15, h: 5 },
    { id: 'clareira_queixada_norte', zone: 'norte', habitat: 'queixada', x: 40, y: -13, w: 19, h: 5 },
    { id: 'clareira_onca_sul', zone: 'sul', habitat: 'onca', x: 28, y: 56, w: 15, h: 5 },
    { id: 'clareira_queixada_sul', zone: 'sul', habitat: 'queixada', x: 46, y: 56, w: 15, h: 5 },
  ];
  const ZONES = {
    norte: { id: 'norte', name: 'Mata do Norte', x: 1, y: MINY + 1, w: MW - 2, h: -MINY - 1 },            // acima da casa: y -13..-1
    sul: { id: 'sul', name: 'Mata do Sul', x: 1, y: BASE_H, w: MW - 2, h: SOUTH - 1 },               // abaixo da fazenda: y 49..61
  };
  /* acuris: [x, y, variação 0|1]. Ao redor das clareiras do queixada (onde ele vai comer) e algumas no meio da mata, perto das trilhas. */
  const ACURI_POS = [
    [42, -12, 0], [45, -10, 1], [48, -13, 0], [51, -11, 1], [54, -9, 0], [56, -13, 1], [58, -10, 0], [44, -9, 0], [26, -4, 1], [38, -3, 0], [47, -5, 1],      // norte
    [48, 57, 0], [51, 60, 1], [54, 57, 0], [57, 60, 1], [59, 57, 0], [47, 60, 0], [33, 50, 1], [44, 51, 0], [38, 58, 1],                                     // sul
  ];

  const inWild = (x, y) => y < 0 || y >= BASE_H;                                   // mata: fora do terreno arável da fazenda
  const inTrail = (x, y) => TRAILS.some(t => inRect(t, x, y));
  const clearingAt = (x, y) => CLEARINGS.find(c => inRect(c, x, y)) || null;
  const kindAt = (x, y) => !inWild(x, y) ? null : inTrail(x, y) ? 'trilha' : clearingAt(x, y) ? 'clareira' : 'mata';
  const zoneAt = (x, y) => y < 0 ? 'norte' : y >= BASE_H ? 'sul' : null;
  const isBorder = (x, y) => x === 0 || x === MW - 1 || y === MINY || y === MAXY;   // a moldura externa do mapa inteiro
  const isAcuri = (x, y) => ACURI_POS.some(a => a[0] === x && a[1] === y);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const DENSITY = .6;                                                              // chance de árvore em cada tile da mata
  /* O layout: as árvores de TODAS as células da mata que não são trilha nem clareira (mais a moldura externa), as acuris e as células da FAZENDA que as trilhas atravessam. */
  function layout() {
    const r = rng(20261128), trees = [], acuris = [], seamClear = [];
    for (let y = MINY; y <= MAXY; y++) {
      if (!inWild(0, y)) {
        if (inTrail(12, y) || inTrail(24, y) || inTrail(52, y) || inTrail(56, y)) for (let x = 0; x < MW; x++) if (inTrail(x, y)) seamClear.push([x, y]);
        continue;
      }
      for (let x = 0; x < MW; x++) {
        const q = r(), u = r(), v = u < .46 ? 0 : u < .92 ? 2 : 1;                // (sempre sorteia: mexer numa trilha não muda o resto da mata) · variações: mais copas verdes (0) e pinheiros (2); a macieira (1) é rara
        if (isAcuri(x, y)) continue;
        if (isBorder(x, y)) { trees.push([x, y, v]); continue; }
        if (inTrail(x, y) || clearingAt(x, y)) continue;
        if (q < DENSITY) trees.push([x, y, v]);
      }
    }
    for (const [x, y, v] of ACURI_POS) acuris.push([x, y, v]);
    return { trees, acuris, seamClear };
  }

  return { MW, BASE_H, NORTH, SOUTH, MINY, MAXY, TRAILS, CLEARINGS, ZONES, ACURI_POS, inWild, inTrail, clearingAt, kindAt, zoneAt, isBorder, isAcuri, layout, DENSITY };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Floresta;      // testes em Node: require('../floresta.js')
