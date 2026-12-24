'use strict';
/* ============================================================
   floresta.js  -  as DUAS MATAS da fazenda (norte e sul): layout, trilhas, clareiras (onça, queixada e VÁRZEA), ÁGUA (córregos e poças), palmeiras ACURI e JERIVÁ, árvores EMBAÚBA e INGAZEIRO
   Este módulo é só DADOS e LÓGICA (sem DOM): o game.js planta as árvores, desenha o chão e o mapa, e os testes (tests/floresta.test.js) conferem o layout em Node.

   COMO O MUNDO CRESCEU (sem mexer em nada que já existia): a fazenda continua 64 × 49 (y 0..48, a casa em y 0..4). A mata NORTE fica ACIMA da casa (y -14..-1) e a mata SUL abaixo
   da fazenda (y 49..62). Coordenadas de tile podem ser NEGATIVAS (a origem não mexe: posições em px, plantas, `felled` e o jogador de um save antigo continuam valendo).
   Como o chão arável `S.soil` só cobre y 0..48, a mata é SELVAGEM: não se ara, não se planta (o jogo recusa), e o save não ganha nenhum campo novo (só `felled`, que já aceita qualquer tile do mapa).

     • TRAILS ...... trilhas de terra (2 tiles de largura) que ligam a fazenda às clareiras: duas saindo da fazenda para o norte (x 12–13 ao lado da casa e x 52–53) e duas para o sul
     • CLEARINGS ... clareiras SEM árvore, reservadas para os bichos da mata que virão (onça, queixada...): o campo `habitat` diz para quem cada uma é
     • VÁRZEA ...... uma clareira de capim com uma poça dentro, em cada mata (`habitat: 'capivara'`): as capivaras pastam e nadam ali. É onde mora o jacaré-do-pantanal, que fica nas poças (nunca no lago
                     da fazenda, que é do pescador): no norte, na poça entre a clareira da onça e a dos queixadas (o ponto de encontro de todo mundo); no sul, na poça da várzea.
     • WATER ....... um CÓRREGO raso com poças em cada mata, para os bichos beberem (sem água a mata não sustenta queixada nem pantera). É ATRAVESSÁVEL a pé (raso, com pedras): onde cruza o tronco
                     da trilha é o "vau". Nasce entre as duas clareiras do norte (a poça fica entre a clareira da onça e a dos queixadas: ponto de encontro de caça e presa) e, no sul, corre pela folga
                     entre as duas clareiras. Não nasce árvore na água.
     • ACURI ....... a palmeira acuri (Attalea phalerata): o FRUTO dela alimenta os bichos da mata (o queixada vai comê-lo). Fica ao redor das clareiras de queixada e espalhada pela mata.
                     É solida, não se derruba (o machado só avisa) e cada uma carrega `fruits` (cachos) para a futura IA dos bichos consumirem.
     • EMBAÚBA ..... a árvore pioneira (Cecropia pachystachya): nasce na BEIRA das clareiras e das trilhas, onde bate sol. É a base de uma teia: o fruto (cachos em "dedos") e a folha alimentam
                     tucano, sanhaço e a preguiça (2 por mata, no galho), e o tronco oco abriga a formiga AZTECA, que a defende. Também é sólida, não se derruba e carrega `fruits` e `leaves`.
     • JERIVÁ ...... a palmeira alta (Syagrus romanzoffiana): os cachos de coquinho alimentam o esquilo caxinguelê (que também os ENTERRA) e o macaco-prego.
     • INGAZEIRO ... a árvore de copa larga da beira d'água (Inga vera): a vagem de polpa doce é a comida preferida do macaco-prego.
                     Os dois são sólidos, não se derrubam, e o fruto ACABA e volta aos poucos (quem controla é a fauna.js). Cada um ocupa o lugar de uma árvore comum: a mata não fica nem mais cheia nem mais vazia.
     • ECOSSISTEMA . a tabela de quem depende de quem (`ARVORES` + `DEPENDENTES`): é por ela que os bichos que virão (preguiça, queixada, onça, harpia...) vão achar comida. A fauna que já vive aqui
                     (pássaros, besouros, formigas) está em fauna.js.
     • layout() .... as árvores (determinístico: mesma mata em todo jogo), as acuris, as embaúbas e as células da fazenda que as trilhas atravessam (o jogo limpa as árvores velhas delas)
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
    { id: 'varzea_norte', zone: 'norte', habitat: 'capivara', x: 30, y: -6, w: 14, h: 5 },           // colada na trilha (y -8..-7); a poça de baixo (poca_norte_2) fica dentro
    { id: 'varzea_sul', zone: 'sul', habitat: 'capivara', x: 36, y: 49, w: 17, h: 5 },              // colada no tronco do sul (y 54..55); a poça (poca_sul) fica dentro
  ];
  /* A água: segmentos retangulares (córrego = 2 tiles de largura; poça = lagoinha rasa). `kind` só muda o desenho e o nome. Raso e atravessável: o jogador atravessa (com respingos) e os bichos vadeiam. */
  const WATER = [
    { id: 'poca_norte', zone: 'norte', kind: 'poca', x: 34, y: -12, w: 6, h: 3 },               // entre a clareira da onça (x 18–32) e a dos queixadas (x 40–58): onde os dois vêm beber
    { id: 'corrego_norte', zone: 'norte', kind: 'corrego', x: 36, y: -13, w: 2, h: 11 },        // nasce na moldura de cima, desce pela poça, cruza o tronco da trilha (o vau) e acaba na poça de baixo
    { id: 'poca_norte_2', zone: 'norte', kind: 'poca', x: 35, y: -5, w: 4, h: 3 },
    { id: 'poca_sul', zone: 'sul', kind: 'poca', x: 41, y: 50, w: 7, h: 3 },                      // a poça do pé da fazenda; dela o córrego desce pela folga entre as duas clareiras do sul
    { id: 'corrego_sul', zone: 'sul', kind: 'corrego', x: 44, y: 50, w: 2, h: 12 },              // cruza o tronco da trilha (o vau) e sai pela moldura de baixo
  ];
  const ZONES = {
    norte: { id: 'norte', name: 'Mata do Norte', x: 1, y: MINY + 1, w: MW - 2, h: -MINY - 1 },            // acima da casa: y -13..-1
    sul: { id: 'sul', name: 'Mata do Sul', x: 1, y: BASE_H, w: MW - 2, h: SOUTH - 1 },               // abaixo da fazenda: y 49..61
  };
  /* acuris: [x, y, variação 0|1]. Ao redor das clareiras do queixada (onde ele vai comer) e algumas no meio da mata, perto das trilhas. */
  const ACURI_POS = [
    [42, -12, 0], [45, -10, 1], [48, -13, 0], [51, -11, 1], [54, -9, 0], [56, -13, 1], [58, -10, 0], [44, -9, 0], [26, -4, 1], [45, -3, 0], [47, -5, 1],      // norte
    [48, 57, 0], [51, 60, 1], [54, 57, 0], [57, 60, 1], [59, 57, 0], [47, 60, 0], [33, 50, 1], [55, 51, 0], [38, 58, 1],                                     // sul
  ];

  /* embaúbas: [x, y, variação 0|1]. Beira de trilha e de clareira (pioneira: precisa de luz), nunca dentro delas; entre as clareiras e nas pontas, onde o jogador passa e os bichos vão procurar o fruto. */
  const EMBAUBA_POS = [
    [16, -11, 0], [33, -11, 1], [39, -9, 0], [35, -9, 1], [60, -11, 0], [22, -6, 1], [29, -6, 0], [44, -6, 1], [16, -6, 0], [58, -5, 1],                    // norte
    [30, 53, 0], [34, 51, 1], [53, 53, 0], [54, 50, 1], [27, 58, 1], [43, 59, 1], [43, 57, 0], [61, 58, 1], [22, 53, 0], [35, 49, 1],                      // sul
  ];
  /* jerivás e ingazeiros: [x, y, variação 0|1]. Sempre no lugar de uma árvore comum, com chão livre ao pé (o bicho desce ali) e perto de trilha ou clareira (o jogador os vê). */
  const JERIVA_POS = [
    [17, -12, 0], [20, -5, 1], [28, -3, 0], [50, -3, 1], [56, -7, 0],                    // norte
    [23, 51, 0], [31, 53, 1], [54, 51, 0], [59, 54, 1], [26, 59, 0],                     // sul
  ];
  const INGA_POS = [
    [14, -4, 0], [33, -9, 1], [44, -5, 0], [55, -2, 1],                                  // norte
    [34, 49, 0], [28, 53, 1], [55, 53, 0], [24, 56, 1],                                  // sul
  ];
  /* A despensa de cada árvore da mata (o que os bichos que virão podem comer) e quem depende dela. `fruits` = cachos de fruto, `leaves` = folhas novas; o jogo copia isso para cada árvore. */
  const ARVORES = {
    acuri: { name: 'Acuri', sci: 'Attalea phalerata', fruits: 3, leaves: 0 },
    embauba: { name: 'Embaúba', sci: 'Cecropia pachystachya', fruits: 4, leaves: 3 },
    jeriva: { name: 'Jerivá', sci: 'Syagrus romanzoffiana', fruits: 6, leaves: 0 },
    inga: { name: 'Ingazeiro', sci: 'Inga vera', fruits: 5, leaves: 0 },
  };
  const DEPENDENTES = {
    jeriva: { esquilo: 'coquinho (come e enterra; na falta de fruto, volta ao que enterrou)', macaco: 'coquinho (quebra com pedra)' },
    inga: { macaco: 'vagem (a polpa doce)' },
    acuri: { queixada: 'fruto', macaco: 'coco (derruba do cacho e quebra com pedra; o que sobra no chão é do queixada)', arara_azul: 'fruto (o coco da acuri é o prato dela)' },
    capivara: { jacare: 'presa (os filhotes, na beira da água)', pantera: 'presa (futuro)' },
    queixada: { jacare: 'presa (os filhotes que bebem na poça dele)', pantera: 'presa (a onça-preta caça o bando nas clareiras, de madrugada e ao entardecer)' },
    agua: { queixada: 'beber', capivara: 'beber, nadar e dormir (a salvo da pantera)', jacare: 'mora (as poças; nunca o lago da fazenda)', pantera: 'beber', martim_pescador: 'pescar', aves: 'beber e se banhar' },
    capim: { capivara: 'pasto (a várzea)' },
    embauba: { tucano: 'fruto', sanhaco: 'fruto', preguica: 'folha (mora no galho: 2 por mata)', formiga_azteca: 'mora no tronco oco e defende a árvore' },
    preguica: { harpia: 'presa (a harpia mergulha, a derruba do galho e come a carcaça; o jogador pode espantá-la: Fauna.killSloth)' },
    embauba_copa: { harpia: 'poleiro (uma harpia por mata, no alto das embaúbas)' },
  };

  const inWild = (x, y) => y < 0 || y >= BASE_H;                                   // mata: fora do terreno arável da fazenda
  const inTrail = (x, y) => TRAILS.some(t => inRect(t, x, y));
  const waterAt = (x, y) => WATER.find(r => inRect(r, x, y)) || null;
  const inWater = (x, y) => inWild(x, y) && WATER.some(r => inRect(r, x, y));
  const clearingAt = (x, y) => CLEARINGS.find(c => inRect(c, x, y)) || null;
  const kindAt = (x, y) => !inWild(x, y) ? null : inWater(x, y) ? 'agua' : inTrail(x, y) ? 'trilha' : clearingAt(x, y) ? 'clareira' : 'mata';
  const zoneAt = (x, y) => y < 0 ? 'norte' : y >= BASE_H ? 'sul' : null;
  const isBorder = (x, y) => x === 0 || x === MW - 1 || y === MINY || y === MAXY;   // a moldura externa do mapa inteiro
  const isAcuri = (x, y) => ACURI_POS.some(a => a[0] === x && a[1] === y);
  const isEmbauba = (x, y) => EMBAUBA_POS.some(a => a[0] === x && a[1] === y);
  const isJeriva = (x, y) => JERIVA_POS.some(a => a[0] === x && a[1] === y), isInga = (x, y) => INGA_POS.some(a => a[0] === x && a[1] === y);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const DENSITY = .6;                                                              // chance de árvore em cada tile da mata
  /* O layout: as árvores de TODAS as células da mata que não são trilha nem clareira (mais a moldura externa), as acuris, as embaúbas, os jerivás, os ingazeiros e as células da FAZENDA que as trilhas atravessam.
     `copas` = as árvores comuns MAIS os jerivás e ingazeiros, na ordem do sorteio: é a lista que os pássaros e as formigas usam. */
  function layout() {
    const r = rng(20261128), trees = [], acuris = [], embaubas = [], copas = [], seamClear = [];
    for (let y = MINY; y <= MAXY; y++) {
      if (!inWild(0, y)) {
        if (inTrail(12, y) || inTrail(24, y) || inTrail(52, y) || inTrail(56, y)) for (let x = 0; x < MW; x++) if (inTrail(x, y)) seamClear.push([x, y]);
        continue;
      }
      for (let x = 0; x < MW; x++) {
        const q = r(), u = r(), v = u < .46 ? 0 : u < .92 ? 2 : 1;                // (sempre sorteia: mexer numa trilha não muda o resto da mata) · variações: mais copas verdes (0) e pinheiros (2); a macieira (1) é rara
        if (isAcuri(x, y) || isEmbauba(x, y)) continue;
        if (isBorder(x, y)) { trees.push([x, y, v]); copas.push([x, y, v]); continue; }
        if (inTrail(x, y) || clearingAt(x, y) || inWater(x, y)) continue;
        if (q < DENSITY) { copas.push([x, y, v]); if (!isJeriva(x, y) && !isInga(x, y)) trees.push([x, y, v]); }
      }
    }
    for (const [x, y, v] of ACURI_POS) acuris.push([x, y, v]);
    for (const [x, y, v] of EMBAUBA_POS) embaubas.push([x, y, v]);
    return { trees, acuris, embaubas, jerivas: JERIVA_POS.map(p => [...p]), ingas: INGA_POS.map(p => [...p]), copas, seamClear };
  }

  return { MW, BASE_H, NORTH, SOUTH, MINY, MAXY, TRAILS, CLEARINGS, ZONES, ACURI_POS, EMBAUBA_POS, JERIVA_POS, INGA_POS, ARVORES, DEPENDENTES, WATER, waterAt, inWater, inWild, inTrail, clearingAt, kindAt, zoneAt, isBorder, isAcuri, isEmbauba, isJeriva, isInga, layout, DENSITY };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Floresta;      // testes em Node: require('../floresta.js')
