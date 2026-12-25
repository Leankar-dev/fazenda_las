'use strict';
/* ============================================================
   fauna.js  -  a VIDA MIÚDA das matas: pássaros, besouros e formigas (mais a formiga Azteca que mora na embaúba)
   Este módulo é só DADOS e LÓGICA (sem DOM, sem desenho): o game.js desenha (via art.js) e liga o som; os testes (tests/fauna.test.js) conferem em Node.

   POR QUE EXISTE: a mata é um ECOSSISTEMA. A embaúba e a acuri dão fruto (floresta.js: ARVORES/DEPENDENTES); quem come, quem mora nelas e quem passa por baixo está aqui, para que os bichos grandes que
   virão (preguiça, queixada, onça...) encontrem a teia já montada. Cada pássaro sabe de que árvore gosta (`prefer`) e o que come (`eats`); cada perch guarda a árvore (`tx`, `ty`).

   NADA disto vai para o save (é só vida de ambiente, recriada igual a cada partida: `create` é determinístico). Coordenadas em PIXELS do mundo (1 tile = 64 px; y negativo = mata norte), como o resto do jogo.
     • BIRDS ...... 8 espécies (tucano-toco, arara-azul, arara-vermelha, bem-te-vi, sabiá-laranjeira, sanhaço-cinzento, tiê-sangue e o martim-pescador da água). Ficam EMPOLEIRADOS nas copas (embaúba, acuri, árvore comum que dá para a
                     trilha) ou no chão da clareira/trilha, mudam de poleiro de vez em quando, fogem de quem chega perto (o bando inteiro) e só aparecem de dia sem chuva.
     • BEETLES ..... rola-bosta (empurra a bolinha), besouro-rinoceronte, besouro-esmeralda e joaninha: andam e param pelo chão da mata, desviam de tronco e correm de quem chega perto.
     • TRAILS ...... trilhas de formigas-saúva (uma fila de formigas indo ao tronco e voltando com um pedaço de folha), cada uma saindo de um FORMIGUEIRO. A saúva não sobe na embaúba: ali manda a Azteca.
     • AZTECA ...... as formigas do tronco da embaúba: `aztecaAt` dá a posição (fração do tronco, sentido) de cada uma num instante.
     • ÁGUA ........ o córrego e as poças de cada mata (floresta.js: WATER). As margens viram pontos de BEBER (`w.banks`): queixadas e pantera bebem de tempos em tempos e o martim-pescador
                     (ave nova) mora nelas. Sem água a mata não sustenta ninguém.
     • PANTERA ..... a onça-preta (uma em cada mata, na clareira da onça): solitária, ativa de madrugada, ao entardecer e à noite; de dia (9h30–15h30) descansa NA TOCA, fora da vista (o sprite
                     não tem pose deitada). Patrulha, bebe e CAÇA o bando de queixadas: espreita devagar, dá o bote correndo e, se alcança, abate (o queixada vira carcaça, a pantera come). Foge do
                     jogador (rosna a ~270 px, corre a < 150 px). O bando foge dela como foge de você, e as aves se assustam. O bando se REPÕE: nasce um filhote a cada ~60 s.
     • CAPIVARAS ... um grupo de 4 (3 adultas e 1 filhote) na VÁRZEA de cada mata (floresta.js: habitat 'capivara'): pastam o capim, passeiam e nadam na poça. Ao ver o jogador (ou a pantera, ou o
                     jacaré em ataque) o grupo corre para a ÁGUA e nada; à noite DORME na água (a salvo). As poses são estáticas (perfil, frente, costas, pastando, nadando): o jogo anima por código.
     • JACARÉS ..... o jacaré-do-pantanal mora nas POÇAS da mata (nunca no lago de pesca da fazenda: o lago é o canto sossegado do jogador; a poça é o ponto de encontro dos bichos): toma sol na margem
                     de dia (8h30–16h30, de boca aberta), nada e espreita de frente (só os olhos) de manhã, à tarde e à noite. Chiando para o jogador a ~190 px e se jogando na água; se o jogador entra na poça
                     perto dele, ele dá um bote de aviso (sem dano). Espreita quem bebe na poça: um bote em filhote de queixada ou capivara pode levá-lo (raro); o bando foge do bote.
     • BREJO ....... adereços fixos nas poças e na várzea: aguapés, taboas, o ninho com ovos do jacaré e a toca da capivara.
     • QUEIXADAS ... um BANDO de 6 (4 adultos e 2 filhotes) em cada clareira dos queixadas (floresta.js: habitat 'queixada'). Calmos: andam juntos, fuçam e COMEM o fruto caído das acuris (cada acuri
                     tem `fallen`, que se repõe devagar: é a dependência do ecossistema, Floresta.DEPENDENTES.acuri.queixada); com o jogador a < 300 px ficam em ALERTA (encaram e estalam os dentes: a
                     sentinela usa o quadro de "ataque"); a < 165 px o bando todo FOGE (corre) para o canto mais longe da clareira; de noite DORMEM deitados. O sprite é assets/animais/queixada/sheet.png.
     • PREGUIÇAS ... a preguiça-comum (Bradypus variegatus): 2 por mata, cada uma com a SUA embaúba (a folha dela é o prato; floresta.js: DEPENDENTES.embauba.preguica). Passa o dia PENDURADA num galho
                     (de frente, mastigando; de vez em quando de costas) e dorme ENCOLHIDA em bolinha de noite, na chuva e na sesta (12h30–14h30). Em duas janelas do dia (9h30–12h e 15h–17h30) desce o tronco
                     DE COSTAS, passeia devagar (7 px/s) por perto da árvore, senta, às vezes cochila e volta a subir. Se o jogador chega a 230 px acena (uma vez a cada 50 s); a < 105 px (ou com pantera/jacaré
                     atacando por perto) corre para o tronco e sobe. Se o jogador chega perto do galho, ela o encara. `killSloth(w, s)` (a HARPIA) derruba a preguiça do galho (cai, fica deitada
                     `SL.carcass` s para a harpia comer) e, passado `SL.respawn` s, uma nova nasce na mesma embaúba, longe de quem olha. O sprite é assets/animais/preguica/sheet.png.
     • HARPIAS ..... a harpia (Harpia harpyja): UMA em cada mata, de sentinela no alto de uma embaúba (os poleiros mais altos). De dia, com fome (`HP.hungry`, devagar: ~6 min) e fora do intervalo,
                     escolhe uma PREGUIÇA da mata (de preferência uma no chão) que o jogador não esteja guardando (a < 300 px), assobia, decola, voa até perto, MERGULHA de garras à frente e a derruba
                     (`killSloth`, 85%). Pousa ao lado da carcaça e COME por ~38 s (de asas abertas, protegendo a presa, se o jogador chega a 230 px); sacia, espera ~5 min e volta ao poleiro. O jogador
                     PODE SALVAR a preguiça: a < 170 px da harpia caçando (ou a < 130 px da presa) ela desiste, grita e vai para outro poleiro; a < 120 px da harpia empoleirada ou comendo ela também
                     sai voando. A harpia NUNCA ataca o jogador. De noite dorme em bolinha no poleiro; na chuva não caça. O sprite é assets/animais/harpia/sheet.png.
     • ESQUILOS .... o caxinguelê (Guerlinguetus brasiliensis): 4 por mata. Com fome vai de copa em copa até um JERIVÁ com fruto; come ali ou desce e ENTERRA o coquinho (até 4 covas). Sem fruto no pé, volta às
                     covas. Com o jogador a < 115 px (no chão) corre para o tronco. De noite e na chuva some no oco.
     • MACACOS ..... o macaco-prego (Sapajus): uma TROPA de 5 (1 filhote) por mata, sempre em volta de uma árvore com comida (`tropa.alvo`: ingazeiro, jerivá ou acuri), que troca de tempos em tempos. Na acuri
                     DERRUBA o cacho (o fruto a mais no chão alimenta os queixadas) e QUEBRA o coco com uma pedra. Um grito de alarme faz a tropa inteira subir. Dorme na copa. O fruto que falta em
                     cada pé está em `w.frutas['x,y']` (volta 1 a cada FRUTA_VOLTA s).
   ============================================================ */
const Fauna = (() => {
  const TS = 64;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* Pássaros. `count` é POR MATA (norte e sul têm os mesmos). `prefer` sorteia o tipo de poleiro: embauba | acuri | arvore | chao. `flee` é a distância (px) em que o bicho se assusta com o jogador; `speed` o voo (px/s);
     `hop` o tempo parado no poleiro (s); `hopR` o alcance do próximo poleiro (px); `flock` o tamanho do grupo (sai junto). */
  const BIRDS = {
    tucano: { name: 'Tucano-toco', sci: 'Ramphastos toco', count: 2, flock: 1, prefer: ['embauba', 'embauba', 'acuri', 'arvore'], eats: 'fruto da embaúba', flee: 110, speed: 95, hop: [6, 13], hopR: [160, 520], call: 'tucano' },
    arara_azul: { name: 'Arara-azul', sci: 'Anodorhynchus hyacinthinus', count: 2, flock: 2, prefer: ['acuri', 'acuri', 'arvore'], eats: 'fruto da acuri', flee: 150, speed: 125, hop: [8, 16], hopR: [220, 720], call: 'arara' },
    arara_vermelha: { name: 'Arara-vermelha', sci: 'Ara chloropterus', count: 2, flock: 2, prefer: ['arvore', 'acuri', 'embauba'], eats: 'sementes', flee: 150, speed: 125, hop: [8, 16], hopR: [220, 720], call: 'arara' },
    bem_te_vi: { name: 'Bem-te-vi', sci: 'Pitangus sulphuratus', count: 3, flock: 1, prefer: ['chao', 'arvore', 'arvore'], eats: 'insetos', flee: 85, speed: 100, hop: [3, 8], hopR: [90, 320], call: 'bemtevi' },
    sabia: { name: 'Sabiá-laranjeira', sci: 'Turdus rufiventris', count: 3, flock: 1, prefer: ['chao', 'chao', 'arvore'], eats: 'minhoca e fruto', flee: 75, speed: 85, hop: [2, 6], hopR: [50, 220], call: 'sabia' },
    sanhaco: { name: 'Sanhaço-cinzento', sci: 'Thraupis sayaca', count: 4, flock: 4, prefer: ['embauba', 'embauba', 'arvore'], eats: 'fruto da embaúba', flee: 95, speed: 110, hop: [3, 8], hopR: [90, 340], call: 'sanhaco' },
    tie: { name: 'Tiê-sangue', sci: 'Ramphocelus bresilius', count: 2, flock: 1, prefer: ['arvore', 'embauba', 'chao'], eats: 'frutinhos', flee: 85, speed: 105, hop: [3, 8], hopR: [90, 320], call: 'tie' },
    martim_pescador: { name: 'Martim-pescador', sci: 'Megaceryle torquata', count: 1, flock: 1, prefer: ['margem'], eats: 'peixinhos do córrego', flee: 110, speed: 120, hop: [6, 14], hopR: [120, 520], call: 'martim' },
  };
  /* Besouros (também POR MATA). `speed` em px/s; `night`: ativo à noite (os outros só de dia, sem chuva). */
  const BEETLES = {
    rola_bosta: { name: 'Rola-bosta', sci: 'Canthon sp.', count: 3, speed: 9, night: true, ball: true },
    rinoceronte: { name: 'Besouro-rinoceronte', sci: 'Megasoma sp.', count: 2, speed: 7, night: true },
    esmeralda: { name: 'Besouro-esmeralda', sci: 'Plusiotis sp.', count: 3, speed: 11, night: false },
    joaninha: { name: 'Joaninha', sci: 'Coccinellidae', count: 3, speed: 12, night: false },
  };
  const AZTECA = { perTree: 7, speed: .16 };                         // formigas por embaúba; fração do tronco por segundo
  const ANT = { perTrail: 10, trails: 2, nests: 3 };                // formigas por trilha; trilhas por formigueiro; formigueiros por mata

  /* O sprite sheet dos queixadas (assets/animais/queixada/sheet.png + sheet.json, gerados por tools/make-peccary-sprites.py): 4 colunas (quadros) x 20 linhas '<ação>_<direção>'.
     As constantes são IGUAIS às do sheet.json (tests/build.test.js confere). `h` = altura do bicho adulto de lado na tela (px); `fps` = quadros/s de cada ação. */
  const QUEIXADA = {
    cell: [80, 111], cols: 4, ref: 76, h: 52,
    actions: ['idle', 'walk', 'run', 'attack', 'die'], dirs: ['right', 'left', 'down', 'up'],
    foot: { idle_right: 52, idle_left: 54, idle_down: 42, idle_up: 40, walk_right: 54, walk_left: 55, walk_down: 43, walk_up: 41, run_right: 56, run_left: 56, run_down: 42, run_up: 40, attack_right: 56, attack_left: 56, attack_down: 41, attack_up: 40, die_right: 56, die_left: 61, die_down: 44, die_up: 40 },
    fps: { idle: 2.2, walk: 6, run: 11, attack: 7, die: 4 }, lying: 3,         // `lying` = o quadro do 'die' com o bicho deitado (usado para dormir)
  };
  /* O sprite sheet das PREGUIÇAS (assets/animais/preguica/sheet.png + sheet.json, gerados por tools/make-sloth-sprites.py): 6 colunas (quadros) x 27 linhas '<ação>_<direção>'; cada linha tem de 2 a 6 quadros
     (`frames`). A fonte só tem a preguiça virada para a direita: a esquerda é o espelho, já assado. Linhas de GALHO (`branchRows`: hang_down, hang_up, curl_down) têm o galho no topo da célula (o jogo prende o
     galho na embaúba); as outras têm os PÉS na base. As constantes são IGUAIS às do sheet.json (tests/fauna.test.js confere). `h` = altura da preguiça de pé na tela (px; `ref` é a dela no sheet). */
  const PREGUICA = {
    cell: [98, 87], cols: 6, ref: 69, h: 46, padTop: 2, padBottom: 2,
    rows: ['idle_right', 'idle_left', 'idle_down', 'idle_up', 'walk_right', 'walk_left', 'walk_down', 'walk_up', 'run_right', 'run_left', 'run_down', 'run_up', 'hang_down', 'hang_up', 'curl_down', 'sit_right', 'sit_left', 'sit_down', 'sleep_right', 'sleep_left', 'sleep_down', 'sleep_up', 'wave_right', 'wave_left', 'wave_down', 'die_right', 'die_left'],
    frames: { idle_right: 6, idle_left: 6, idle_down: 3, idle_up: 4, walk_right: 6, walk_left: 6, walk_down: 3, walk_up: 4, run_right: 6, run_left: 6, run_down: 3, run_up: 4, hang_down: 6, hang_up: 4, curl_down: 3, sit_right: 3, sit_left: 3, sit_down: 3, sleep_right: 2, sleep_left: 2, sleep_down: 3, sleep_up: 2, wave_right: 3, wave_left: 3, wave_down: 2, die_right: 4, die_left: 4 },
    foot: { idle_right: 50, idle_left: 50, idle_down: 46, idle_up: 41, walk_right: 54, walk_left: 54, walk_down: 39, walk_up: 40, run_right: 53, run_left: 53, run_down: 43, run_up: 38, hang_down: 58, hang_up: 44, curl_down: 44, sit_right: 47, sit_left: 47, sit_down: 53, sleep_right: 69, sleep_left: 69, sleep_down: 54, sleep_up: 60, wave_right: 54, wave_left: 54, wave_down: 59, die_right: 56, die_left: 56 },
    branchRows: ['hang_down', 'hang_up', 'curl_down'],
    fps: { idle: 1.2, walk: 2.2, run: 4.5, hang: 1.3, climb: 2.2, sit: 1.4, wave: 2.8, die: 3 }, lying: 3,         // `lying` = o quadro do 'die' com a preguiça deitada
  };
  /* O comportamento das preguiças (px, px/s, s; horas em minutos do dia). `homes` = a embaúba de cada uma [x, y] (tile; na BEIRA DA TRILHA, com a terra aberta ao pé: o jogador a vê e as árvores da frente não a escondem). `branchH` = altura do galho acima do chão por
     variação da embaúba (art.js: topo da copa + 48 px). `climb` = px/s no tronco; `leash` = quanto se afasta da árvore. */
  const SL = {
    homes: { norte: [[35, -9], [39, -9]], sul: [[30, 53], [53, 53]] }, branchH: [96, 74], side: 15,
    walk: 7, run: 17, climb: 9, look: 150, shy: 230, alert: 230, flee: 105, predator: 260, leash: 125, waveCd: 50,
    siesta: [12.5 * 60, 14.5 * 60], windows: [[9.5 * 60, 12 * 60], [15 * 60, 17.5 * 60]], tripCd: [70, 160], carcass: 70, respawn: 150,
  };
  /* Que quadro mostrar para uma preguiça (a ação vem do comportamento): no galho (de frente / de costas / encolhida em bolinha), subindo e descendo o tronco (de costas), andando, sentada, dormindo, acenando
     e deitada. `frame` sempre cabe nos quadros da linha. */
  function slothFrame(s) {
    const Z = PREGUICA, side = s.side === 'left' ? 'left' : 'right', d = s.dir, fr = (row, rate) => ({ row, frame: Math.floor(s.clk * rate + s.id) % Z.frames[row] });
    switch (s.act) {
      case 'hang': return fr(s.pose === 'up' ? 'hang_up' : 'hang_down', Z.fps.hang);
      case 'curl': return { row: 'curl_down', frame: s.id % Z.frames.curl_down };
      case 'climb': case 'descend': return fr('walk_up', Z.fps.climb);
      case 'dead': return { row: 'die_' + side, frame: Math.min(Z.lying, Math.floor(s.clk * Z.fps.die)) };
      case 'sleep': { const row = d === 'down' ? 'sleep_down' : d === 'up' ? 'sleep_up' : 'sleep_' + side; return { row, frame: s.id % Z.frames[row] }; }
      case 'sit': return d === 'up' ? fr('idle_up', Z.fps.idle) : fr('sit_' + (d === 'down' ? 'down' : side), Z.fps.sit);
      case 'wave': return d === 'up' ? fr('idle_up', Z.fps.idle) : fr('wave_' + (d === 'down' ? 'down' : side), Z.fps.wave);
      case 'walk': case 'run': return fr(s.act + '_' + d, Z.fps[s.act]);
      default: return fr('idle_' + d, Z.fps.idle);
    }
  }
  /* O sprite sheet da HARPIA (assets/animais/harpia/sheet.png + sheet.json, gerados por tools/make-harpy-sprites.py): 7 colunas (quadros) x 33 linhas '<ação>_<direção>'; cada linha tem de 1 a 7 quadros
     (`frames`). A esquerda é o espelho da direita, já assado. Linhas de VOO e MERGULHO (`centerRows`) têm o centro do corpo no meio da célula (o jogo as desenha na altura `h` do voo); as demais, os
     PÉS (ou o galho) na base. Não há andando/correndo de frente: `*_down` é a parada de frente. As constantes são IGUAIS às do sheet.json (tests/fauna.test.js confere). `h` = altura da harpia de pé na tela. */
  const HARPIA = {
    cell: [118, 82], cols: 7, ref: 74, h: 58, padBottom: 2,
    rows: ['idle_right', 'idle_left', 'idle_down', 'idle_up', 'walk_right', 'walk_left', 'walk_down', 'walk_up', 'run_right', 'run_left', 'run_down', 'run_up', 'fly_right', 'fly_left', 'fly_down', 'fly_up', 'strike_right', 'strike_left', 'land_right', 'land_left', 'perch_right', 'perch_left', 'perch_up', 'sleep_right', 'sleep_left', 'eat_right', 'eat_left', 'call_right', 'call_left', 'mantle_right', 'mantle_left', 'die_right', 'die_left'],
    frames: { idle_right: 2, idle_left: 2, idle_down: 1, idle_up: 3, walk_right: 7, walk_left: 7, walk_down: 1, walk_up: 4, run_right: 5, run_left: 5, run_down: 1, run_up: 4, fly_right: 5, fly_left: 5, fly_down: 2, fly_up: 1, strike_right: 7, strike_left: 7, land_right: 2, land_left: 2, perch_right: 2, perch_left: 2, perch_up: 2, sleep_right: 1, sleep_left: 1, eat_right: 3, eat_left: 3, call_right: 2, call_left: 2, mantle_right: 2, mantle_left: 2, die_right: 3, die_left: 3 },
    foot: { idle_right: 55, idle_left: 55, idle_down: 45, idle_up: 40, walk_right: 56, walk_left: 56, walk_down: 45, walk_up: 33, run_right: 71, run_left: 71, run_down: 45, run_up: 32, fly_right: 72, fly_left: 72, fly_down: 83, fly_up: 89, strike_right: 69, strike_left: 69, land_right: 68, land_left: 68, perch_right: 56, perch_left: 56, perch_up: 46, sleep_right: 63, sleep_left: 63, eat_right: 52, eat_left: 52, call_right: 38, call_left: 38, mantle_right: 60, mantle_left: 60, die_right: 60, die_left: 60 },
    centerRows: ['fly_right', 'fly_left', 'fly_down', 'fly_up', 'strike_right', 'strike_left'],
    fps: { idle: 1, perch: .8, fly: 5.5, land: 6, eat: 1.6, call: 2.5, mantle: 3 }, dive: 5, grab: 6,         // `dive`/`grab` = os quadros do 'strike' (asas para trás no mergulho; garras à frente e bico aberto na pegada)
  };
  /* O comportamento da harpia (px, px/s, s; horas em minutos do dia). `alt` = altitude da aproximação; `stoop` = a que distância (no chão) da presa ela começa o mergulho. */
  const HP = {
    active: [6.5 * 60, 17.5 * 60], hungry: 60, hunger: .17, cd: 300, cd0: [80, 150], cruise: 88, dive: 250, alt: 160, stoop: 180, eat: 38, kill: .85,
    shy: 120, scare: 170, guard: 130, safeTarget: 300, mantle: 230, perchMin: 380,
  };
  /* Que quadro mostrar para uma harpia (a ação vem do comportamento): no poleiro (de lado, ou de costas), dormindo em bolinha, chamando (bico aberto), decolando e pousando (asas erguidas), voando, mergulhando
     (asas para trás) e pegando (garras à frente), comendo (cabeça baixa; de asas abertas se o jogador está perto). `frame` sempre cabe nos quadros da linha. */
  function harpyFrame(hp) {
    const Z = HARPIA, side = hp.side === 'left' ? 'left' : 'right', fr = (row, rate) => ({ row, frame: Math.floor(hp.clk * rate + hp.id) % Z.frames[row] });
    switch (hp.act) {
      case 'sleep': return { row: 'sleep_' + side, frame: 0 };
      case 'perch': return fr(hp.pose === 'back' ? 'perch_up' : 'perch_' + side, Z.fps.perch);
      case 'call': return fr('call_' + side, Z.fps.call);
      case 'takeoff': case 'landing': return fr('land_' + side, Z.fps.land);
      case 'dive': return { row: 'strike_' + side, frame: Z.dive };
      case 'grab': return { row: 'strike_' + side, frame: Z.grab };
      case 'eat': return hp.guard ? fr('mantle_' + side, Z.fps.mantle) : fr('eat_' + side, Z.fps.eat);
      case 'descend': if (hp.h < 26) return fr('land_' + side, Z.fps.land);                 // (a última braçada: asas erguidas, garras para baixo)
      // fall through
      default: return fr('fly_' + (hp.dir === 'down' || hp.dir === 'up' ? hp.dir : side), Z.fps.fly);      // 'move' e 'hunt'
    }
  }
  /* O sprite sheet das panteras (assets/animais/pantera/sheet.png + sheet.json, gerados por tools/make-panther-sprites.py): 4 colunas x 16 linhas '<ação>_<direção>'; idle e attack têm 1 quadro,
     walk e run têm 4. SEM pose deitada ou de morte (a pantera descansa na toca, fora da vista). As constantes são IGUAIS às do sheet.json (tests/fauna.test.js confere). `h` = altura do
     corpo na caminhada (a referência `ref`) na tela, em px. */
  const PANTERA = {
    cell: [238, 161], cols: 4, ref: 118, h: 64,
    actions: ['idle', 'walk', 'run', 'attack'], dirs: ['right', 'left', 'down', 'up'], frames: { idle: 1, walk: 4, run: 4, attack: 1 },
    foot: { idle_right: 166, idle_left: 185, idle_down: 50, idle_up: 48, walk_right: 95, walk_left: 109, walk_down: 54, walk_up: 43, run_right: 89, run_left: 102, run_down: 55, run_up: 42, attack_right: 154, attack_left: 190, attack_down: 84, attack_up: 90 },
    fps: { walk: 5, run: 10 },
  };
  /* O comportamento da pantera (px, px/s, s; horas em minutos do dia). */
  const P = { walk: 34, stalk: 24, run: 190, alert: 270, flee: 150, safe: 430, hungry: 60, hunger: .5, thirst: .8, pounce: 210, chaseMax: 2.8, kill: .6, eat: 22, carcass: 70, hideFrom: 9.5 * 60, hideTo: 15.5 * 60, huntCd: 40, birth: 60 };
  /* Que quadro mostrar para uma pantera: parada/bebendo/comendo = perfil parado; andando/espreitando = caminhada (4 quadros); correndo/caçando/fugindo = corrida; rosnando/dando o bote = ataque. */
  function pantherFrame(p) {
    const act = p.act === 'walk' || p.act === 'stalk' ? 'walk' : p.act === 'chase' || p.act === 'flee' ? 'run' : p.act === 'snarl' || p.act === 'kill' ? 'attack' : 'idle';
    return { row: act + '_' + p.dir, frame: act === 'walk' || act === 'run' ? Math.floor(p.clk * PANTERA.fps[act] + p.id) % PANTERA.cols : 0 };
  }
  /* Capivara, jacaré e adereços do brejo: poses ESTÁTICAS (uma por linha, 1 coluna) de assets/animais/capivara/sheet.png, assets/animais/jacare/sheet.png e assets/brejo/props.png (gerados por
     tools/make-pantanal-sprites.py de docs/onca_jacare_capivara.jpeg). As constantes são IGUAIS às dos .json (tests/fauna.test.js confere). `faces` = para onde a pose OLHA (o jogo espelha);
     `scale` = tamanho na tela (px de tela por px do sprite). */
  const CAPIVARA = {
    cell: [122, 91], rows: ['frente', 'costas', 'perfil', 'pastando', 'nadando_adulta', 'nadando_filhote', 'filhote'], scale: .58,
    faces: { frente: 'front', costas: 'back', perfil: 'left', pastando: 'left', nadando_adulta: 'left', nadando_filhote: 'left', filhote: 'front' },
    foot: { frente: 90, costas: 69, perfil: 90, pastando: 103, nadando_adulta: 46, nadando_filhote: 42, filhote: 62 },
  };
  const JACARE = {
    cell: [140, 89], rows: ['frente', 'costas', 'perfil', 'nadando', 'sol'], scale: .95,
    faces: { frente: 'front', costas: 'back', perfil: 'left', nadando: 'left', sol: 'right' },
    foot: { frente: 98, costas: 104, perfil: 117, nadando: 85, sol: 123 },
  };
  const BREJO = { cell: [118, 116], rows: ['toca', 'aguape', 'ovo', 'ninho', 'taboa'], foot: { toca: 111, aguape: 95, ovo: 42, ninho: 88, taboa: 106 }, scale: { toca: .5, aguape: .44, ovo: .28, ninho: .55, taboa: .56 } };
  const CP = { size: 4, young: 1, walk: 20, run: 80, alert: 230, flee: 140, safe: 360, patience: 8, births: 90 };
  const JA = { walk: 38, swim: 20, lunge: 125, sunFrom: 8.5 * 60, sunTo: 16.5 * 60, hiss: 190, hissWater: 130, snap: 72, huntR: 125, cd: 240, snatch: .22 };
  const JA_POOLS = { poca_norte: 1, poca_sul: 2 };                         // quantos jacarés em cada poça (a do norte é a dos queixadas e da pantera; a do sul é a da várzea)
  /* Que pose mostrar: capivara (nada = só a cabeça e o dorso; filhote em terra = a pose de frente; pastando também serve de "bebendo") e jacaré (de lado na água, de frente à espreita, de boca aberta
     tomando sol / chiando / no bote). `flip` = espelhar (as poses olham para a esquerda, menos o `sol`, que olha para a direita). */
  function capyFrame(m) {
    const flip = m.side === 'right';
    if (m.act === 'swim') return { row: m.young ? 'nadando_filhote' : 'nadando_adulta', flip };
    if (m.young) return { row: 'filhote', flip };
    if (m.act === 'graze') return { row: 'pastando', flip };
    if (m.dir === 'down') return { row: 'frente', flip };
    if (m.dir === 'up') return { row: 'costas', flip };
    return { row: 'perfil', flip: m.dir === 'right' };
  }
  function jacareFrame(j) {
    const left = j.side === 'left';
    switch (j.act) {
      case 'sun': return { row: 'sol', flip: left, water: false };
      case 'hiss': case 'snap': return j.land ? { row: 'sol', flip: left, water: false } : { row: 'perfil', flip: !left, water: true };
      case 'lunge': return { row: 'perfil', flip: !left, water: !j.land };
      case 'walk': return j.land ? (j.dir === 'up' ? { row: 'costas', flip: false, water: false } : { row: 'perfil', flip: !left, water: false }) : { row: 'nadando', flip: !left, water: true };
      case 'float': return { row: 'frente', flip: false, water: true };
      default: return { row: 'nadando', flip: !left, water: true };
    }
  }
  /* O comportamento do bando (px, px/s, s). */
  const Q = { size: 6, young: 2, walk: 24, run: 108, alert: 300, flee: 165, safe: 400, patience: 9, leash: 3 * TS, rest: 20.5 * 60, regen: 22, maxFallen: 4 };
  const dirOf = (a, cur) => {                                        // direção do sprite para um ângulo, com histerese (não pisca entre 'right' e 'down' andando na diagonal)
    const c = Math.cos(a), s = Math.sin(a), side = cur === 'left' || cur === 'right';
    if (side ? Math.abs(s) > Math.abs(c) * 1.35 : Math.abs(c) > Math.abs(s) * 1.35) return Math.abs(c) > Math.abs(s) ? (c > 0 ? 'right' : 'left') : (s > 0 ? 'down' : 'up');
    return side ? (c > 0 ? 'right' : 'left') : (s > 0 ? 'down' : 'up');
  };
  /* ESQUILO caxinguelê e MACACO-PREGO: a folha (assets/animais/esquilo|macaco/sheet.png, feita por tools/3d/sprites.mjs a partir dos modelos 3D) e o comportamento, juntos (px, px/s, s). `scale` = tamanho na tela;
     o chão fica `padBottom` px acima da base da célula. `alcance` = o maior pulo entre copas (tiles); `fome` = segundos até ter fome; `golpe` = uma pedrada. FRUTA_VOLTA = segundos para um fruto nascer de novo. */
  const FRUTA_VOLTA = 55, QUADROS = { idle_side: 4, idle_down: 4, idle_up: 4, walk_side: 6, walk_down: 6, walk_up: 6, run_side: 6, run_down: 6, run_up: 6, sit_side: 4, sit_down: 4, sleep_side: 2, climb: 6, descend: 6 };
  const ESQUILO = { cell: [72, 66], cols: 6, padBottom: 6, scale: .68, rows: [...Object.keys(QUADROS), 'dig_side'], frames: { ...QUADROS, dig_side: 4 }, fps: { walk: 11, run: 14 }, count: 4, covas: 4, alcance: 2.9, anda: 42, corre: 165, sobe: 85, salto: 200, foge: 115, predador: 200, fome: 38, come: [6, 10] };
  const MACACO = { cell: [168, 124], cols: 6, padBottom: 6, scale: .66, rows: [...Object.keys(QUADROS), 'crack_side'], frames: { ...QUADROS, crack_side: 6 }, fps: { walk: 8, run: 11 }, count: 5, alcance: 3.4, anda: 36, corre: 130, sobe: 60, salto: 165, foge: 140, predador: 280, fome: 42, come: [8, 14], golpe: .9 };
  /* Que quadro do sprite sheet mostrar para um queixada (a ação vem do comportamento): deitado dormindo = último quadro do 'die'; comendo = parado (o jogo balança a cabeça por cima). */
  function queixadaFrame(m) {
    if (m.act === 'sleep') return { row: 'die_' + m.side, frame: QUEIXADA.lying };
    if (m.act === 'dead') return { row: 'die_' + m.side, frame: Math.min(QUEIXADA.lying, Math.floor(m.clk * QUEIXADA.fps.die)) };      // cai (toca o 'die' uma vez) e fica deitado
    const act = m.act === 'eat' || m.act === 'drink' ? 'idle' : m.act;
    return { row: act + '_' + m.dir, frame: Math.floor(m.clk * QUEIXADA.fps[act] + m.id) % QUEIXADA.cols };
  }

  /* Onde a formiga Azteca está AGORA no tronco da embaúba: f (0 = pé, 1 = copa), dir (+1 sobe, -1 desce), off (lado, px). Cada árvore e cada formiga têm a sua fase. */
  function aztecaAt(treeSeed, k, time) {
    const ph = (((treeSeed * 0.731 + k * 0.37) % 2) + 2) % 2, spd = AZTECA.speed * (.7 + .6 * ((k * 0.618) % 1));
    const p = (ph + time * spd) % 2;
    return { f: p < 1 ? p : 2 - p, dir: p < 1 ? 1 : -1, off: ((k % 3) - 1) * 2.4 };
  }

  /* A posição de uma formiga saúva (ponto + direção em que anda + lado da fila) na trilha `tr`. */
  function antAt(tr, a) {
    const pts = tr.pts, cum = tr.cum; let i = 1; while (i < pts.length - 1 && cum[i] < a.u) i++;
    const x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1], seg = cum[i] - cum[i - 1] || 1, t = clamp((a.u - cum[i - 1]) / seg, 0, 1);
    const ang = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(ang) * a.lane, ny = Math.cos(ang) * a.lane;
    return { x: lerp(x0, x1, t) + nx, y: lerp(y0, y1, t) + ny, ang: a.v > 0 ? ang : ang + Math.PI };
  }

  /* ---------- criação (determinística: a mesma vida em todo jogo) ---------- */
  function create(L, F, seed = 20261129) {
    const r = rng(seed), occ = new Set();
    for (const list of [L.trees, L.acuris, L.embaubas, L.jerivas, L.ingas]) for (const [x, y] of list) occ.add(x + ',' + y);
    const isOcc = (x, y) => occ.has(x + ',' + y);
    const rectDist = (rc, x, y) => Math.max(rc.x - x, 0, x - (rc.x + rc.w - 1)) + Math.max(rc.y - y, 0, y - (rc.y + rc.h - 1));      // "distância" Manhattan até um retângulo (0 = dentro)
    const nearOpen = (x, y, d) => F.TRAILS.some(t => rectDist(t, x, y) <= d) || F.CLEARINGS.some(c => rectDist(c, x, y) <= d);
    const w = { F, r, time: 0, solid: (tx, ty) => isOcc(tx, ty), perch: { norte: {}, sul: {} }, birds: [], beetles: [], trails: [], nests: [], embaubas: [], acuri: [], herds: [], queixadas: [], panthers: [], carcasses: [], banks: [], cherds: [], capivaras: [], jacares: [], decor: [], sloths: [], slothQueue: [], harpies: [], esquilos: [], macacos: [], tropas: [], frutas: {}, copas: null, nid: 0, events: [], callCd: 0 };
    for (const z of ['norte', 'sul']) for (const k of ['embauba', 'acuri', 'arvore', 'chao', 'margem']) w.perch[z][k] = [];
    const isBlk = (x, y) => isOcc(x, y) || F.inWater(x, y);                         // (árvore ou água: onde formiga, formigueiro e besouro não vão)

    // ---- poleiros: a copa das árvores que dão para a trilha/clareira (e cuja frente está livre, para o bicho aparecer), todas as acuris e embaúbas, e o chão aberto
    const addPerch = (kind, x, y, h, px, py) => { const zone = F.zoneAt(x, y); if (zone) w.perch[zone][kind].push({ kind, zone, tx: x, ty: y, x: px, y: py, h, taken: null }); };
    for (const [x, y] of L.copas) if (!F.isBorder(x, y) && nearOpen(x, y, 3) && F.inWild(x, y + 1) && !isOcc(x, y + 1)) addPerch('arvore', x, y, 104 + r() * 22, x * TS + 32 + (r() - .5) * 44, (y + 1) * TS + 4);
    for (const [x, y] of L.acuris) for (const dx of [-20, 20]) addPerch('acuri', x, y, 152 + r() * 10, x * TS + 32 + dx, (y + 1) * TS + 4);
    for (const [x, y, v] of L.embaubas) { for (const dx of [-24, 6, 26]) addPerch('embauba', x, y, 168 + r() * 24, x * TS + 32 + dx, (y + 1) * TS + 4); w.embaubas.push({ x, y, v, seed: x * 31 + y * 17 }); }
    for (let y = F.MINY; y <= F.MAXY; y++) for (let x = 1; x < F.MW - 1; x++) if (F.inWild(x, y) && !isOcc(x, y) && (F.kindAt(x, y) === 'clareira' || F.kindAt(x, y) === 'trilha') && r() < .5) addPerch('chao', x, y, 0, x * TS + 14 + r() * 36, y * TS + 20 + r() * 34);

    // ---- as MARGENS: tiles de terra livres ao lado da água; o ponto fica puxado 20 px para dentro da margem do lado da água (o bicho bebe de frente para ela); poleiro baixo do martim-pescador
    { const seen = new Set();
      for (const wr of F.WATER) for (let y = wr.y; y < wr.y + wr.h; y++) for (let x = wr.x; x < wr.x + wr.w; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (seen.has(k) || F.inWater(nx, ny) || !F.inWild(nx, ny) || F.isBorder(nx, ny) || isOcc(nx, ny) || F.zoneAt(nx, ny) !== wr.zone) continue;
        seen.add(k); const b = { x: nx * TS + 32 - dx * 20, y: ny * TS + 36 - dy * 16, tx: nx, ty: ny, zone: wr.zone, water: wr.id }; w.banks.push(b);
        if (seen.size % 2 === 0) w.perch[wr.zone].margem.push({ kind: 'margem', zone: wr.zone, tx: nx, ty: ny, x: b.x, y: b.y, h: 26 + r() * 10, taken: null });
      } }

    // ---- pássaros: cada espécie, em cada mata, num poleiro do seu gosto; os de bando (sanhaço, araras) nascem juntos
    let id = 0;
    for (const z of ['norte', 'sul']) for (const sp in BIRDS) {
      const S = BIRDS[sp];
      for (let k = 0; k < S.count; k += S.flock) {
        const first = pickAny(w, z, S.prefer), n = Math.min(S.flock, S.count - k);
        for (let j = 0; j < n; j++) {
          const b = { id: id++, sp, zone: z, state: 'perch', perch: null, to: null, x: 0, y: 0, h: 0, dir: r() < .5 ? -1 : 1, al: 1, u: 0, dur: 1, from: null, arc: 0, wait: S.hop[0] + r() * (S.hop[1] - S.hop[0]), anim: 'idle', animT: 1 + r() * 2, at: 0, callCd: 4 + r() * 12, flush: -1, rest: 0, phase: r() * 9 };
          const p = j === 0 ? first : nearPerch(w, first, S.prefer) || pickAny(w, z, S.prefer);
          sit(b, p); w.birds.push(b);
        }
      }
    }

    // ---- besouros: o chão aberto e as beiras da mata
    for (const z of ['norte', 'sul']) for (const kind in BEETLES) for (let k = 0; k < BEETLES[kind].count; k++) {
      let x, y, tries = 0; const Z = F.ZONES[z];
      do { x = 2 + Math.floor(r() * (F.MW - 4)); y = Z.y + 1 + Math.floor(r() * (Z.h - 2)); tries++; } while (tries < 200 && (isBlk(x, y) || F.isBorder(x, y) || !nearOpen(x, y, 4)));
      w.beetles.push({ id: id++, k: kind, zone: z, x: x * TS + 10 + r() * 44, y: y * TS + 10 + r() * 44, ang: r() * 6.28, state: 'walk', t: 2 + r() * 6, al: 1, fleeT: 0, leg: r() * 9 });
    }

    // ---- os bandos de queixadas: um em cada clareira dos queixadas, em tiles livres; a despensa são as acuris (o fruto caído)
    for (const [x, y] of L.acuris) w.acuri.push({ x, y, zone: F.zoneAt(x, y), fallen: 3, t: r() * Q.regen });
    for (const c of F.CLEARINGS.filter(c => c.habitat === 'queixada')) {
      const h = { id: w.herds.length, zone: c.zone, clearing: c, rect: { x0: (c.x - 3) * TS, y0: (c.y - 3) * TS, x1: (c.x + c.w + 3) * TS, y1: (c.y + c.h + 3) * TS }, home: { x: (c.x + c.w / 2) * TS, y: (c.y + c.h / 2) * TS }, members: [], mood: 'calm', alertT: 0, fleeT: 0, cd: 0, refuge: null, callCd: 6 + r() * 10 };
      w.herds.push(h);
      const free = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return F.inWild(tx, ty) && F.zoneAt(tx, ty) === c.zone && !F.isBorder(tx, ty) && !isOcc(tx, ty); };
      const spot = (cx, cy, rad) => { for (let k = 0; k < 60; k++) { const a = r() * 6.2832, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (free(x, y)) return [x, y]; } return null; };
      const cx = (c.x + 3 + r() * (c.w - 6)) * TS, cy = (c.y + 1 + r() * (c.h - 2)) * TS;
      for (let k = 0; k < Q.size; k++) {
        const [x, y] = spot(cx, cy, 90) || spot(h.home.x, h.home.y, 200) || [h.home.x, h.home.y], bed = spot(h.home.x, h.home.y, 150) || [x, y];
        const m = { id: id++, herd: h, young: k >= Q.size - Q.young, size: k >= Q.size - Q.young ? .78 : 1, x, y, ang: r() * 6.28, dir: ['right', 'left', 'down', 'up'][Math.floor(r() * 4)], side: r() < .5 ? 'left' : 'right', act: 'idle', t: 1 + r() * 4, clk: r() * 9, turn: r() < .5 ? 1 : -1, sp: .9 + r() * .2, goal: null, food: null, purpose: null, thirst: r() * 60, thirstMax: 70 + r() * 50, bed: { x: bed[0], y: bed[1] }, guard: false, eatT: 0 };
        m.side = m.dir === 'left' || m.dir === 'right' ? m.dir : m.side; h.members.push(m); w.queixadas.push(m);
      }
    }

    // ---- as panteras: uma em cada mata, na clareira da onça. Nascem NA TOCA (escondidas): aparecem quando o relógio manda (ctx.min). O retângulo de caça cobre a faixa das clareiras e as trilhas.
    for (const c of F.CLEARINGS.filter(c => c.habitat === 'onca')) {
      const Z = F.ZONES[c.zone], rect = { x0: Math.max(Z.x, 2) * TS, x1: (Z.x + Z.w - 1) * TS, y0: Math.max(Z.y, c.y - 2) * TS, y1: Math.min(Z.y + Z.h - 1, c.y + c.h + 8) * TS };
      const freeP = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return F.inWild(tx, ty) && F.zoneAt(tx, ty) === c.zone && !F.isBorder(tx, ty) && !isOcc(tx, ty); };
      let den = null; for (let k = 0; k < 80 && !den; k++) { const x = (c.x + 1 + r() * (c.w - 2)) * TS, y = (c.y + 1 + r() * (c.h - 2)) * TS; if (freeP(x, y)) den = { x, y }; }
      den = den || { x: (c.x + c.w / 2) * TS, y: (c.y + c.h / 2) * TS };
      w.panthers.push({ id: id++, zone: c.zone, clearing: c, rect, den, x: den.x, y: den.y, ang: 0, dir: 'down', side: 'right', act: 'den', t: 0, clk: r() * 9, al: 0, hunger: 25 + r() * 25, thirst: r() * 50, thirstMax: 70 + r() * 40, cd: 15, snarlCd: 0, goal: null, purpose: null, target: null, chaseT: 0, eatT: 0, fleeT: 0, refuge: null, carcass: null, turn: r() < .5 ? 1 : -1, leaving: false });
    }
    // ---- as capivaras: um grupo em cada várzea (3 adultas + 1 filhote), em tiles livres; a poça da várzea é o refúgio
    for (const c of F.CLEARINGS.filter(c => c.habitat === 'capivara')) {
      const pool = F.WATER.find(rr => rr.kind === 'poca' && rr.zone === c.zone && rr.x >= c.x && rr.x + rr.w <= c.x + c.w && rr.y >= c.y && rr.y + rr.h <= c.y + c.h);
      const h = { id: w.cherds.length, zone: c.zone, clearing: c, pool, rect: { x0: (c.x - 2) * TS, y0: (c.y - 2) * TS, x1: (c.x + c.w + 2) * TS, y1: (c.y + c.h + 2) * TS }, home: { x: (c.x + c.w / 2) * TS, y: (c.y + c.h / 2) * TS }, members: [], mood: 'calm', alertT: 0, fleeT: 0, cd: 0, birthT: 0 };
      w.cherds.push(h);
      for (let k = 0; k < CP.size; k++) {
        let x = h.home.x, y = h.home.y;
        for (let t = 0; t < 60; t++) { const px = (c.x + 1 + r() * (c.w - 2)) * TS, py = (c.y + 1 + r() * (c.h - 2)) * TS, tx = Math.floor(px / TS), ty = Math.floor(py / TS); if (!isOcc(tx, ty) && !F.inWater(tx, ty)) { x = px; y = py; break; } }
        const young = k >= CP.size - CP.young, m = { id: id++, herd: h, young, size: young ? .7 : 1, x, y, ang: r() * 6.28, dir: ['right', 'left', 'down', 'up'][Math.floor(r() * 4)], side: r() < .5 ? 'left' : 'right', act: 'idle', t: 1 + r() * 4, clk: r() * 9, turn: r() < .5 ? 1 : -1, sp: .9 + r() * .2, goal: null, goalKind: null, wt: 0 };
        h.members.push(m); w.capivaras.push(m);
      }
    }

    // ---- os jacarés: nas poças da mata (JA_POOLS), cada um com a sua margem de tomar sol (fora das clareiras dos queixadas e da onça, para o sol ser sossegado)
    for (const pool of F.WATER.filter(rr => rr.kind === 'poca' && JA_POOLS[rr.id])) {
      const banks = w.banks.filter(b => b.water === pool.id).sort((a, b) => (F.clearingAt(a.tx, a.ty) ? 1 : 0) - (F.clearingAt(b.tx, b.ty) ? 1 : 0));
      for (let k = 0; k < JA_POOLS[pool.id]; k++) {
        const spot = banks[k * 2 % Math.max(1, banks.length)] || banks[0], cx = (pool.x + pool.w / 2) * TS, cy = (pool.y + pool.h / 2) * TS;
        w.jacares.push({ id: id++, zone: pool.zone, pool, x: cx + (k - .5) * 90, y: cy + (r() - .5) * 50, ang: 0, dir: 'left', side: r() < .5 ? 'left' : 'right', act: 'swim', t: 2 + r() * 4, clk: r() * 9, size: k === 0 ? 1 : .85, spot: spot ? { x: spot.x, y: spot.y, tx: spot.tx, ty: spot.ty } : null, goal: null, land: false, cd: 200 + r() * 120, disturb: 0, target: null, id2: k });
      }
    }

    // ---- o brejo: aguapés nas poças, taboas nas margens, o ninho (com ovos) do jacaré e a toca da capivara
    for (const pool of F.WATER.filter(rr => rr.kind === 'poca')) {
      for (let k = 0; k < 4; k++) w.decor.push({ prop: 'aguape', zone: pool.zone, x: (pool.x + .6 + r() * (pool.w - 1.2)) * TS, y: (pool.y + .8 + r() * (pool.h - 1.2)) * TS + 20, ph: r() * 6.28 });
      const bs = w.banks.filter(b => b.water === pool.id);
      for (let k = 0; k < 4 && bs.length; k++) { const b = bs[Math.floor(r() * bs.length)]; w.decor.push({ prop: 'taboa', zone: pool.zone, x: b.x + (r() - .5) * 30, y: b.y + 18, ph: 0 }); }
    }
    for (const j of w.jacares.filter(jj => jj.id2 === 0)) {
      const pool = j.pool, bs = w.banks.filter(b => b.water === pool.id && !(j.spot && b.tx === j.spot.tx && b.ty === j.spot.ty) && !F.clearingAt(b.tx, b.ty)), b = bs[Math.floor(r() * bs.length)] || w.banks.find(q => q.water === pool.id);
      if (b) { w.decor.push({ prop: 'ninho', zone: pool.zone, x: b.x, y: b.y + 20, ph: 0 }); w.decor.push({ prop: 'ovo', zone: pool.zone, x: b.x - 7, y: b.y + 17, ph: 0 }); w.decor.push({ prop: 'ovo', zone: pool.zone, x: b.x + 7, y: b.y + 19, ph: 0 }); }
    }
    for (const h of w.cherds) {
      const c = h.clearing; let placed = false;
      for (let t = 0; t < 80 && !placed; t++) { const tx = c.x + (t % 2 ? c.w - 1 : 0), ty = c.y + 1 + Math.floor(r() * (c.h - 2)); if (!isOcc(tx, ty) && !F.inWater(tx, ty)) { w.decor.push({ prop: 'toca', zone: c.zone, x: (tx + .5) * TS, y: (ty + 1) * TS - 6, ph: 0 }); placed = true; } }
    }
    w.nid = id;

    // ---- formigueiros e as trilhas das saúvas: saem do formigueiro e vão até o pé de uma árvore (nunca embaúba), em linha reta livre de tronco
    const clear = (ax, ay, bx, by, tx, ty) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (let i = 0; i <= n; i++) { const t = i / n, cx = Math.floor(lerp(ax, bx, t) / TS), cy = Math.floor(lerp(ay, by, t) / TS); if (isBlk(cx, cy) && !(cx === tx && cy === ty)) return false; } return true; };
    const wild = L.copas.filter(([x, y]) => !F.isBorder(x, y));
    for (const z of ['norte', 'sul']) {
      const Z = F.ZONES[z]; let made = 0, tries = 0;
      while (made < ANT.nests && tries++ < 3000) {
        const x = 2 + Math.floor(r() * (F.MW - 4)), y = Z.y + 2 + Math.floor(r() * (Z.h - 4));
        if (F.kindAt(x, y) !== 'mata' || isBlk(x, y) || !nearOpen(x, y, 5) || w.nests.some(n => Math.hypot(n.x - x * TS, n.y - y * TS) < 9 * TS)) continue;
        const nx = x * TS + 20 + r() * 24, ny = y * TS + 26 + r() * 20, targets = [];
        for (const [tx, ty] of wild) { const d = Math.hypot(tx * TS + 32 - nx, (ty + 1) * TS - ny); if (d > 150 && d < 440 && !isBlk(tx, ty + 1) && clear(nx, ny, tx * TS + 32, (ty + 1) * TS + 2, tx, ty)) targets.push([tx, ty]); }
        if (targets.length < ANT.trails) continue;
        const nest = { x: nx, y: ny, zone: z, v: made % 2 }; w.nests.push(nest); made++;
        for (let q = 0; q < ANT.trails; q++) {
          const [tx, ty] = targets.splice(Math.floor(r() * targets.length), 1)[0], ex = tx * TS + 32, ey = (ty + 1) * TS + 2, N = 4;
          const len0 = Math.hypot(ex - nx, ey - ny), px = -(ey - ny) / len0, py = (ex - nx) / len0, wobs = Array.from({ length: N - 1 }, () => (r() - .5) * 18);
          let pts = null;
          for (const k of [1, .5, 0]) {                       // a fila ondula um pouco; se a ondulação esbarra num tronco, ondula menos (sem ondular a reta já é livre)
            const c = [[nx, ny]]; for (let i = 1; i < N; i++) c.push([lerp(nx, ex, i / N) + px * wobs[i - 1] * k, lerp(ny, ey, i / N) + py * wobs[i - 1] * k]); c.push([ex, ey]);
            if (c.every((p, i) => i === 0 || clear(c[i - 1][0], c[i - 1][1], p[0], p[1], tx, ty))) { pts = c; break; }
          }
          if (!pts) continue;
          const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          const tr = { nest, zone: z, pts, cum, len: cum[cum.length - 1], tx, ty, ants: [] };
          for (let i = 0; i < ANT.perTrail; i++) tr.ants.push({ u: r() * tr.len, v: r() < .5 ? 1 : -1, sp: 15 + r() * 9, lane: (r() - .5) * 6, carry: false, leaf: r() < .5 ? 0 : 1 });
          for (const a of tr.ants) a.carry = a.v < 0;
          w.trails.push(tr);
        }
      }
    }

    // ---- as preguiças: cada uma na SUA embaúba (SL.homes), pendurada no galho. Sorteio à parte (rng próprio): mexer aqui não muda o resto da mata
    w.rs = rng(seed + 7770);
    for (const z of ['norte', 'sul']) for (const [hx, hy] of SL.homes[z]) {
      const e = w.embaubas.find(q => q.x === hx && q.y === hy); if (!e) continue;
      const base = { x: hx * TS + 32, y: (hy + 1) * TS + 18 }, tx = hx, ty = hy + 1;
      if (isOcc(tx, ty) || F.inWater(tx, ty) || !F.inWild(tx, ty)) continue;                    // (sem chão livre ao pé da árvore, sem preguiça)
      const home = { x: hx, y: hy, v: e.v, zone: z, base, foot: { x: hx * TS + 32, y: (hy + 1) * TS - 6 }, galho: { kind: 'galho', x: hx * TS + 32, y: (hy + 1) * TS - 6, h: SL.branchH[e.v], tx: hx, ty: hy } };
      w.sloths.push(newSloth(w, home, 'hang'));
    }
    // ---- as harpias: uma em cada mata, num dos poleiros mais altos (a copa das embaúbas). Sorteio à parte (rng próprio)
    w.rh = rng(seed + 9910);
    for (const z of ['norte', 'sul']) {
      const hp = { id: w.nid++, zone: z, x: 0, y: 0, h: 0, ang: 0, dir: 'down', side: w.rh() < .5 ? 'left' : 'right', pose: 'side', act: 'perch', t: 3 + w.rh() * 5, clk: w.rh() * 9, hunger: 25 + w.rh() * 25, cd: HP.cd0[0] + w.rh() * (HP.cd0[1] - HP.cd0[0]), perch: null, to: null, target: null, meal: null, next: 'move', guard: false, won: false, eatT: 0 };
      const free = w.perch[z].embauba.filter(p => !p.taken), p = free[Math.floor(w.rh() * free.length)] || w.perch[z].embauba[0];
      if (!p) continue;
      p.taken = hp; hp.perch = p; hp.x = p.x; hp.y = p.y; hp.h = p.h; w.harpies.push(hp);
    }
    povoaCopas(w, L, seed);      // esquilos e macacos-prego
    return w;
  }

  /* ---------- poleiros ---------- */
  function pickAny(w, zone, prefer) {
    for (let k = 0; k < 12; k++) { const arr = w.perch[zone][prefer[Math.floor(w.r() * prefer.length)]]; if (arr.length) { const p = arr[Math.floor(w.r() * arr.length)]; if (!p.taken) return p; } }
    for (const kind of ['arvore', 'chao', 'margem', 'embauba', 'acuri']) { const p = w.perch[zone][kind].find(q => !q.taken); if (p) return p; }
    return w.perch[zone].arvore[0];
  }
  function nearPerch(w, p, prefer) {                                 // um poleiro livre e perto (para o bando ficar junto)
    const list = []; for (const kind of prefer) for (const q of w.perch[p.zone][kind]) if (!q.taken && Math.hypot(q.x - p.x, q.y - p.y) < 300) list.push(q);
    return list.length ? list[Math.floor(w.r() * list.length)] : null;
  }
  function sit(b, p) { b.perch = p; if (p) { p.taken = b; b.x = p.x; b.y = p.y; b.h = p.h; } }
  function release(b) { if (b.perch) { b.perch.taken = null; b.perch = null; } if (b.to) { b.to.taken = null; b.to = null; } }

  /* o próximo poleiro: dentro do alcance [dmin, dmax] a partir do bicho, de preferência do seu gosto, livre, e (se `away`) mais longe do jogador do que o bicho está */
  function choose(w, b, dmin, dmax, away) {
    const S = BIRDS[b.sp], zone = w.perch[b.zone];
    for (let k = 0; k < 24; k++) {
      const arr = zone[k < 16 ? S.prefer[Math.floor(w.r() * S.prefer.length)] : ['arvore', 'chao', 'embauba', 'acuri'][k & 3]];      // (as 8 últimas tentativas aceitam qualquer poleiro)
      if (!arr.length) continue;
      const p = arr[Math.floor(w.r() * arr.length)], d = Math.hypot(p.x - b.x, p.y - b.y);
      if (p.taken || p === b.perch || d < dmin || d > dmax) continue;
      if (away && Math.hypot(p.x - away.px, p.y - away.py) < Math.hypot(b.x - away.px, b.y - away.py) + 90) continue;
      return p;
    }
    return null;
  }
  function takeOff(w, b, p, speedMul) {
    const S = BIRDS[b.sp]; if (!p) return false;
    release(b); p.taken = b; b.to = p; b.from = { x: b.x, y: b.y, h: b.h };
    const d = Math.hypot(p.x - b.x, p.y - b.y), ground = p.h === 0 && b.from.h === 0;
    b.dur = Math.max(ground ? .35 : .7, d / (S.speed * speedMul)); b.u = 0; b.arc = ground ? 7 : clamp(d * .16, 10, 64); b.state = 'fly'; b.at = 0;
    if (Math.abs(p.x - b.x) > 3) b.dir = p.x > b.x ? 1 : -1;
    return true;
  }
  function startle(w, b, ctx) {
    const S = BIRDS[b.sp], p = choose(w, b, 260, 1100, ctx) || choose(w, b, 140, 1400, null);
    if (takeOff(w, b, p, 1.6)) {
      w.events.push({ t: 'alarm', sp: b.sp, x: b.x, y: b.y - b.h });
      for (const m of w.birds) if (m !== b && m.sp === b.sp && m.zone === b.zone && m.state === 'perch' && m.flush < 0 && Math.hypot(m.x - b.x, m.y - b.y) < 520) m.flush = .08 + w.r() * .4;      // o bando sai junto
    }
  }
  function nextAnim(w, b) {
    const S = BIRDS[b.sp], q = w.r(), eater = b.perch && (b.perch.kind === 'embauba' || b.perch.kind === 'acuri' || b.perch.kind === 'chao');
    b.at = 0;
    if (q < .44) { b.anim = 'idle'; b.animT = 1.2 + w.r() * 2.2; }
    else if (q < .58) { b.anim = 'look'; b.animT = .9 + w.r(); b.dir = -b.dir; }
    else if (q < .8) { b.anim = eater ? 'peck' : 'idle'; b.animT = .9 + w.r() * 1.2; }
    else if (q < .9) { b.anim = 'preen'; b.animT = 1.2 + w.r() * 1.2; }
    else { b.anim = 'sing'; b.animT = 1.1 + w.r() * .9; if (b.callCd <= 0) { b.callCd = 12 + w.r() * 20; w.events.push({ t: 'call', sp: b.sp, call: S.call, x: b.x, y: b.y - b.h }); } }
  }

  /* ---------- atualização ---------- */
  function updateBird(w, b, dt, ctx, active) {
    const S = BIRDS[b.sp]; b.callCd -= dt;
    if (b.state === 'gone') {
      if (active) { b.rest -= dt; if (b.rest <= 0) { const p = pickAny(w, b.zone, S.prefer); sit(b, p); b.state = 'perch'; b.al = 0; b.anim = 'idle'; b.animT = 1; b.wait = S.hop[0] + w.r() * (S.hop[1] - S.hop[0]); } }
      return;
    }
    b.al = clamp(b.al + (active ? 1 : -1) * dt * .6, 0, 1);
    if (!active && b.al <= 0) { release(b); b.state = 'gone'; b.rest = w.r() * 12; return; }                  // de noite e na chuva a mata fica sem eles
    b.at += dt;
    if (b.state === 'perch') {
      const dx = b.x - ctx.px, dy = b.y - ctx.py, cat = b.al > .4 ? w.panthers.find(p => p.al > .4 && p.zone === b.zone && Math.hypot(p.x - b.x, p.y - b.y) < S.flee * 1.5) : null;      // a pantera também assusta
      if (b.flush >= 0) { b.flush -= dt; if (b.flush < 0) { startle(w, b, ctx); b.flush = -1; return; } }
      else if (b.al > .4 && dx * dx + dy * dy < S.flee * S.flee) { startle(w, b, ctx); return; }
      else if (cat) { startle(w, b, { px: cat.x, py: cat.y }); return; }
      b.animT -= dt; if (b.animT <= 0) nextAnim(w, b);
      b.wait -= dt;
      if (b.wait <= 0) { b.wait = S.hop[0] + w.r() * (S.hop[1] - S.hop[0]); takeOff(w, b, choose(w, b, S.hopR[0], S.hopR[1], null), 1); }
      return;
    }
    // voando
    b.u += dt / b.dur;
    if (b.u >= 1) { const to = b.to; b.to = null; if (b.perch) b.perch.taken = null; sit(b, to); b.state = 'perch'; b.anim = 'idle'; b.animT = .6 + w.r(); b.wait = S.hop[0] + w.r() * (S.hop[1] - S.hop[0]); b.at = 0; return; }
    const e = b.u * b.u * (3 - 2 * b.u), f = b.from, p = b.to;
    b.x = lerp(f.x, p.x, b.u); b.y = lerp(f.y, p.y, b.u); b.h = lerp(f.h, p.h, e) + Math.sin(Math.PI * b.u) * b.arc;
  }

  function updateBeetle(w, e, dt, ctx, active) {
    const S = BEETLES[e.k], F = w.F; e.al = clamp(e.al + ((S.night || active) ? 1 : -1) * dt * .8, 0, 1);
    if (e.al <= 0) return;
    const dx = e.x - ctx.px, dy = e.y - ctx.py;
    if (dx * dx + dy * dy < 62 * 62) { e.fleeT = 1.4; e.ang = Math.atan2(dy, dx) + (w.r() - .5) * .8; e.state = 'walk'; }
    e.t -= dt; if (e.fleeT > 0) e.fleeT -= dt;
    if (e.state === 'pause') { if (e.t <= 0) { e.state = 'walk'; e.t = 3 + w.r() * 7; e.ang += (w.r() - .5) * 2.4; } return; }
    const sp = S.speed * (e.fleeT > 0 ? 3 : 1);
    e.ang += Math.sin(w.time * .9 + e.id) * .5 * dt; e.leg += dt * sp * .55;
    const nx = e.x + Math.cos(e.ang) * sp * dt, ny = e.y + Math.sin(e.ang) * sp * dt, tx = Math.floor(nx / TS), ty = Math.floor(ny / TS);
    if (F.inWild(tx, ty) && F.zoneAt(tx, ty) === e.zone && !F.isBorder(tx, ty) && !F.inWater(tx, ty) && !(ctx.blocked || w.solid)(tx, ty)) { e.x = nx; e.y = ny; }
    else e.ang += Math.PI * (.6 + w.r() * .8);
    if (e.fleeT <= 0 && e.t <= 0) { e.state = 'pause'; e.t = 1 + w.r() * 3.5; }
  }

  /* ---------- os bandos de queixadas ---------- */
  const faceTo = (m, tx, ty) => { m.ang = Math.atan2(ty - m.y, tx - m.x); m.dir = dirOf(m.ang, m.dir); if (m.dir === 'left' || m.dir === 'right') m.side = m.dir; };
  function canStand(w, h, x, y, ctx) {
    const F = w.F, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    return x > h.rect.x0 && x < h.rect.x1 && y > h.rect.y0 && y < h.rect.y1 && F.inWild(tx, ty) && F.zoneAt(tx, ty) === h.zone && !F.isBorder(tx, ty) && !(ctx.blocked || w.solid)(tx, ty);
  }
  function stepTo(w, h, m, tx, ty, speed, dt, ctx) {                 // anda em direção ao ponto, desviando de tronco (tenta ângulos cada vez mais abertos); false = não conseguiu andar
    const base = Math.atan2(ty - m.y, tx - m.x);
    for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6]) {
      const a = base + off * m.turn, nx = m.x + Math.cos(a) * speed * dt, ny = m.y + Math.sin(a) * speed * dt;
      if (canStand(w, h, nx, ny, ctx)) { m.x = nx; m.y = ny; m.ang = a; m.dir = dirOf(a, m.dir); if (m.dir === 'left' || m.dir === 'right') m.side = m.dir; return true; }
    }
    return false;
  }
  function separate(w, h, m, ctx) {                                  // os bichos do bando não se sobrepõem
    for (const o of h.members) {
      if (o === m) continue; const dx = m.x - o.x, dy = m.y - o.y, d = Math.hypot(dx, dy);
      if (d < 24 && d > .01) { const k = (24 - d) / d * .5, nx = m.x + dx * k, ny = m.y + dy * k; if (canStand(w, h, nx, ny, ctx)) { m.x = nx; m.y = ny; } }
    }
  }
  function pickFood(w, h, m, ctx) {                                  // uma acuri da mata com fruto caído, perto do bando, e um lugar livre ao pé dela para comer
    const near = w.acuri.filter(a => a.zone === h.zone && a.fallen > 0 && Math.hypot(a.x * TS + 32 - h.home.x, (a.y + 1) * TS - h.home.y) < 9 * TS).sort((p, q) => p.fallen - q.fallen);
    for (let k = 0; k < 6 && near.length; k++) {
      const a = near[Math.floor(w.r() * near.length)], sx = a.x * TS + 32 + (w.r() - .5) * 70, sy = (a.y + 1) * TS + 10 + w.r() * 14;
      if (canStand(w, h, sx, sy, ctx)) { m.food = a; m.goal = { x: sx, y: sy }; return true; }
    }
    return false;
  }
  function pickBank(w, h, m, ctx) {                                  // uma margem de água na clareira do bando (ou colada nela) para beber
    const near = w.banks.filter(b => b.zone === h.zone && Math.hypot(b.x - h.home.x, b.y - h.home.y) < 12 * TS && b.tx >= h.clearing.x - 1 && b.tx < h.clearing.x + h.clearing.w + 1 && b.ty >= h.clearing.y - 1 && b.ty < h.clearing.y + h.clearing.h + 1);      // (só as margens na clareira do bando ou coladas nela: as de dentro da mata fechada o bando não alcança)
    for (let k = 0; k < 8 && near.length; k++) {
      const b = near[Math.floor(w.r() * near.length)], gx = b.x + (w.r() - .5) * 20, gy = b.y + (w.r() - .5) * 14;
      if (canStand(w, h, gx, gy, ctx)) { m.goal = { x: gx, y: gy }; m.purpose = 'water'; m.food = null; return true; }
    }
    return false;
  }
  function startFlee(w, h, ctx) {                                    // o canto da clareira (ou da mata em volta) mais longe do jogador, que o bando consiga pisar
    let best = null, bd = -1;
    for (let k = 0; k < 24; k++) {
      const x = h.rect.x0 + (.1 + w.r() * .8) * (h.rect.x1 - h.rect.x0), y = h.rect.y0 + (.1 + w.r() * .8) * (h.rect.y1 - h.rect.y0), d = Math.hypot(x - ctx.px, y - ctx.py);
      if (d > bd && canStand(w, h, x, y, ctx)) { bd = d; best = { x, y }; }
    }
    h.refuge = best || h.home; h.fleeT = 3;
    w.events.push({ t: 'q', kind: 'squeal', x: h.members[0].x, y: h.members[0].y });
  }
  function predatorsOf(w, zone) {                                    // quem assusta os bandos: a pantera na rua e o jacaré em ataque
    const out = []; for (const p of w.panthers) if (p.zone === zone && p.al > .3 && p.act !== 'den') out.push(p);
    for (const j of w.jacares) if (j.zone === zone && (j.act === 'lunge' || j.act === 'snap')) out.push(j); return out;
  }
  function updateHerd(w, h, dt, ctx) {
    let dmin = Infinity, near = [], dCat = Infinity, cat = null;
    for (const m of h.members) { const d = Math.hypot(m.x - ctx.px, m.y - ctx.py); if (d < dmin) dmin = d; near.push([d, m]); }
    for (const pa of predatorsOf(w, h.zone)) for (const m of h.members) { const d = Math.hypot(m.x - pa.x, m.y - pa.y); if (d < dCat) { dCat = d; cat = pa; } }
    const T = cat && dCat < dmin ? { x: cat.x, y: cat.y, blocked: ctx.blocked } : { x: ctx.px, y: ctx.py, blocked: ctx.blocked }, tctx = { px: T.x, py: T.y, blocked: ctx.blocked };      // de quem o bando se afasta
    h.cd -= dt; h.callCd -= dt;
    let want;                                                        // o humor do bando: a noite dorme; o jogador (ou a pantera) perto assusta; um pouco mais longe põe em alerta (do jogador o bando se acostuma; da pantera, não)
    if (ctx.night) want = dmin < Q.flee * .6 || dCat < Q.flee ? 'flee' : 'sleep';
    else if (dmin < Q.flee || dCat < Q.flee * 1.15) want = 'flee';
    else if (h.mood === 'flee' && (h.fleeT > 0 || Math.min(dmin, dCat) < Q.safe)) want = 'flee';
    else if (dCat < Q.alert * .9 || (dmin < Q.alert && h.alertT < Q.patience && h.cd <= 0)) want = 'alert';
    else want = 'calm';
    if (dmin > Q.alert * 1.4) h.alertT = 0;
    if (want !== h.mood) {
      const was = h.mood; h.mood = want;
      if (want === 'flee' && (was !== 'flee')) startFlee(w, h, tctx);
      else if (want === 'alert') { h.alertT = 0; near.sort((a, b) => a[0] - b[0]); let g = 0; near.forEach(([, m]) => { m.guard = !m.young && g++ < 2; }); w.events.push({ t: 'q', kind: 'clack', x: near[0][1].x, y: near[0][1].y }); }
      else if (want === 'calm') { h.cd = was === 'flee' ? 5 : 0; for (const m of h.members) { m.guard = false; m.act = 'idle'; m.t = .5 + w.r() * 2; m.goal = null; m.food = null; } }
      else if (want === 'sleep') for (const m of h.members) { m.guard = false; m.act = 'walk'; m.goal = m.bed; m.food = null; m.t = 14; }
    }
    if (h.mood === 'alert') h.alertT += dt;
    if (h.mood === 'flee') h.fleeT -= dt;
    if (h.members.length < Q.size) {                                // o bando se REPÕE: um filhote a cada P.birth s, longe de quem olha
      h.birthT = (h.birthT || 0) + dt;
      if (h.birthT >= P.birth && Math.hypot(h.home.x - ctx.px, h.home.y - ctx.py) > 380) {
        for (let k = 0; k < 40; k++) {
          const x = h.rect.x0 + (.1 + w.r() * .8) * (h.rect.x1 - h.rect.x0), y = h.rect.y0 + (.1 + w.r() * .8) * (h.rect.y1 - h.rect.y0);
          if (!canStand(w, h, x, y, ctx) || Math.hypot(x - ctx.px, y - ctx.py) < 380) continue;
          const m = { id: w.nid++, herd: h, young: true, size: .78, x, y, ang: 0, dir: 'down', side: 'left', act: 'idle', t: 1, clk: 0, turn: 1, sp: 1, goal: null, food: null, purpose: null, thirst: 0, thirstMax: 70 + w.r() * 50, bed: { x, y }, guard: false, eatT: 0 };
          h.members.push(m); w.queixadas.push(m); h.birthT = 0; w.events.push({ t: 'q', kind: 'born', x, y }); break;
        }
      }
    }
    if (h.mood === 'calm' && h.callCd <= 0) { h.callCd = 12 + w.r() * 20; const m = h.members[Math.floor(w.r() * h.members.length)]; w.events.push({ t: 'q', kind: 'grunt', x: m.x, y: m.y }); }
    let cx = 0, cy = 0; for (const m of h.members) { cx += m.x; cy += m.y; } cx /= h.members.length; cy /= h.members.length;
    for (const m of h.members) {
      m.clk += dt; if (m.hold > 0) { m.hold -= dt; continue; }       // (pega de surpresa pelo bote do jacaré: fica parado um instante)
      if (h.mood === 'calm' && m.act !== 'drink') m.thirst += dt;
      if (h.mood === 'flee') {
        const gx = h.refuge.x + (m.id % 3 - 1) * 26, gy = h.refuge.y + (m.id % 2 ? 18 : -18);
        if (Math.hypot(gx - m.x, gy - m.y) > 22 && stepTo(w, h, m, gx, gy, Q.run * m.sp, dt, ctx)) m.act = 'run';
        else { m.act = 'idle'; faceTo(m, T.x, T.y); }
      } else if (h.mood === 'alert') {
        m.act = m.guard ? 'attack' : 'idle'; faceTo(m, T.x, T.y);
      } else if (h.mood === 'sleep') {
        if (m.act !== 'sleep') { m.t -= dt; if (m.t > 0 && Math.hypot(m.bed.x - m.x, m.bed.y - m.y) > 10 && stepTo(w, h, m, m.bed.x, m.bed.y, Q.walk * 1.4 * m.sp, dt, ctx)) m.act = 'walk'; else { m.act = 'sleep'; m.t = 0; } }
      } else {
        m.t -= dt; m.wt = m.act === 'walk' ? (m.wt || 0) + dt : 0;
        if (m.act === 'walk') {
          const g = m.goal;
          if (!g || m.wt > 28 || Math.hypot(g.x - m.x, g.y - m.y) < 10 || !stepTo(w, h, m, g.x, g.y, Q.walk * m.sp, dt, ctx)) {      // (28 s andando sem chegar: desiste e escolhe de novo)
            if (m.purpose === 'water' && g && Math.hypot(g.x - m.x, g.y - m.y) < 40) { m.act = 'drink'; m.eatT = 0; m.t = 6 + w.r() * 3; m.thirst = 0; m.thirstMax = 70 + w.r() * 50; w.events.push({ t: 'q', kind: 'drink', x: m.x, y: m.y }); }
            else if (m.food && g && Math.hypot(g.x - m.x, g.y - m.y) < 40 && m.food.fallen > 0) { m.food.fallen--; m.act = 'eat'; m.eatT = 0; m.t = 5 + w.r() * 4; faceTo(m, m.food.x * TS + 32, (m.food.y + 1) * TS - 8); w.events.push({ t: 'q', kind: 'eat', x: m.x, y: m.y }); }
            else { m.act = 'idle'; m.t = 1.5 + w.r() * 3; m.food = null; }
            m.goal = null; m.purpose = null;
          }
        } else if (m.act === 'eat' || m.act === 'drink') {
          m.eatT += dt; if (m.eatT > (m.act === 'drink' ? 1.6 : 1.3)) { m.eatT = 0; w.events.push({ t: 'q', kind: m.act, x: m.x, y: m.y }); }
          if (m.t <= 0) { m.act = 'idle'; m.t = 1 + w.r() * 2; m.food = null; }
        } else if (m.t <= 0) {                                       // parado: escolhe o que fazer
          const q = w.r(), far = Math.hypot(cx - m.x, cy - m.y) > 220;
          if (m.thirst > m.thirstMax && pickBank(w, h, m, ctx)) m.act = 'walk';
          else if (far) { m.goal = { x: cx + (w.r() - .5) * 90, y: cy + (w.r() - .5) * 60 }; m.act = 'walk'; }
          else if (q < .4 && pickFood(w, h, m, ctx)) { m.act = 'walk'; m.purpose = 'food'; }
          else if (q < .8) { m.goal = { x: cx + (w.r() - .5) * 220, y: cy + (w.r() - .5) * 120 }; m.act = 'walk'; }
          else m.t = 2 + w.r() * 4;
          if (m.act === 'walk' && m.goal && !canStand(w, h, m.goal.x, m.goal.y, ctx)) { m.act = 'idle'; m.t = 1; m.goal = null; }
        }
      }
      if (m.act === 'walk' || m.act === 'run') separate(w, h, m, ctx);
    }
  }

  /* ---------- as capivaras ---------- */
  const inWaterPx = (w, x, y) => w.F.inWater(Math.floor(x / TS), Math.floor(y / TS));
  const waterSpot = (w, h) => { const r = h.pool; return { x: (r.x + .5 + w.r() * (r.w - 1)) * TS, y: (r.y + .5 + w.r() * (r.h - 1)) * TS }; };
  function landSpot(w, h, ctx, near) {                               // um ponto de capim (da várzea, fora da água) onde dá para ficar; `near` = {x, y, r} para perto de um ponto
    const c = h.clearing;
    for (let k = 0; k < 40; k++) {
      const a = w.r() * 6.2832, d = near ? Math.sqrt(w.r()) * near.r : 0, x = near ? near.x + Math.cos(a) * d : (c.x + .5 + w.r() * (c.w - 1)) * TS, y = near ? near.y + Math.sin(a) * d : (c.y + .5 + w.r() * (c.h - 1)) * TS;
      if (!inWaterPx(w, x, y) && canStand(w, h, x, y, ctx)) return { x, y };
    }
    return null;
  }
  function updateCapyHerd(w, h, dt, ctx) {
    let dpl = Infinity, near = null;
    for (const m of h.members) { const d = Math.hypot(m.x - ctx.px, m.y - ctx.py); if (d < dpl) dpl = d; }
    let dpr = Infinity, pred = null; for (const pa of predatorsOf(w, h.zone)) for (const m of h.members) { const d = Math.hypot(m.x - pa.x, m.y - pa.y); if (d < dpr) { dpr = d; pred = pa; } }
    const T = pred && dpr < dpl ? pred : { x: ctx.px, y: ctx.py };
    h.cd -= dt;
    let want;                                                        // calmo / alerta (encara) / foge (para a água) / dorme (na água); do jogador o grupo se acostuma, da pantera e do jacaré não
    if (ctx.night) want = dpl < 90 || dpr < Q.flee ? 'flee' : 'sleep';
    else if (dpl < CP.flee || dpr < Q.flee * 1.15) want = 'flee';
    else if (h.mood === 'flee' && (h.fleeT > 0 || Math.min(dpl, dpr) < CP.safe)) want = 'flee';
    else if (dpr < Q.alert * .9 || (dpl < CP.alert && h.alertT < CP.patience && h.cd <= 0)) want = 'alert';
    else want = 'calm';
    if (dpl > CP.alert * 1.4) h.alertT = 0;
    if (want !== h.mood) {
      const was = h.mood; h.mood = want;
      if (want === 'flee') { h.fleeT = 5; for (const m of h.members) { m.goal = waterSpot(w, h); m.goalKind = 'water'; } w.events.push({ t: 'c', kind: 'squeak', x: h.members[0].x, y: h.members[0].y }); }
      else if (want === 'alert') { h.alertT = 0; w.events.push({ t: 'c', kind: 'call', x: h.members[0].x, y: h.members[0].y }); }
      else if (want === 'calm') { h.cd = was === 'flee' ? 4 : 0; for (const m of h.members) { m.goal = null; m.t = 3 + w.r() * 6; if (m.act !== 'swim') m.act = 'idle'; } }
      else if (want === 'sleep') for (const m of h.members) { m.goal = waterSpot(w, h); m.goalKind = 'water'; }
    }
    if (h.mood === 'alert') h.alertT += dt;
    if (h.mood === 'flee') h.fleeT -= dt;
    if (h.members.length < CP.size) {                                // o grupo se repõe (um filhote a cada CP.births s, longe de quem olha)
      h.birthT += dt;
      if (h.birthT >= CP.births && Math.hypot(h.home.x - ctx.px, h.home.y - ctx.py) > 380) {
        const sp = landSpot(w, h, ctx); if (sp && Math.hypot(sp.x - ctx.px, sp.y - ctx.py) > 380) {
          const m = { id: w.nid++, herd: h, young: true, size: .7, x: sp.x, y: sp.y, ang: 0, dir: 'down', side: 'left', act: 'idle', t: 1, clk: 0, turn: 1, sp: 1, goal: null, goalKind: null, wt: 0 };
          h.members.push(m); w.capivaras.push(m); h.birthT = 0; w.events.push({ t: 'c', kind: 'squeak', x: sp.x, y: sp.y });
        }
      }
    }
    for (const m of h.members) {
      m.clk += dt; if (m.hold > 0) { m.hold -= dt; continue; }
      const inW = inWaterPx(w, m.x, m.y);
      if (h.mood === 'flee' || h.mood === 'sleep') {
        const g = m.goal || (m.goal = waterSpot(w, h));
        if (inW && Math.hypot(g.x - m.x, g.y - m.y) < 22) { m.act = 'swim'; m.dir = m.dir; }
        else if (stepTo(w, h, m, g.x, g.y, (h.mood === 'flee' ? CP.run : CP.walk * 1.4) * m.sp, dt, ctx)) m.act = inW ? 'swim' : 'walk';
        else m.act = inW ? 'swim' : 'idle';
        if (m.act === 'swim' && (m.clk | 0) % 4 === 0 && w.r() < dt * 2) m.goal = waterSpot(w, h);          // boiando: muda de lugar devagar
      } else if (h.mood === 'alert') {
        if (m.act !== 'swim') { m.act = 'idle'; faceTo(m, T.x, T.y); }
      } else {
        m.t -= dt; m.wt = m.act === 'walk' ? m.wt + dt : 0;
        if (m.act === 'swim') {                                      // nadando por prazer: deriva na poça, depois sai para o capim
          if (m.goal && Math.hypot(m.goal.x - m.x, m.goal.y - m.y) > 12) stepTo(w, h, m, m.goal.x, m.goal.y, 9 * m.sp, dt, ctx); else if (w.r() < dt * .4) m.goal = waterSpot(w, h);
          if (m.t <= 0) { const sp = landSpot(w, h, ctx, { x: h.pool.x * TS + h.pool.w * TS / 2, y: h.pool.y * TS + h.pool.h * TS / 2, r: 280 }); if (sp) { m.goal = sp; m.act = 'walk'; m.t = 4; } else m.t = 3; }
        } else if (m.act === 'walk') {
          const g = m.goal;
          if (!g || m.wt > 26 || Math.hypot(g.x - m.x, g.y - m.y) < 10 || !stepTo(w, h, m, g.x, g.y, CP.walk * m.sp, dt, ctx)) {
            if (m.goalKind === 'water' && g && inW) { m.act = 'swim'; m.t = 8 + w.r() * 8; }
            else if (m.goalKind === 'graze') { m.act = 'graze'; m.t = 6 + w.r() * 6; }
            else { m.act = 'idle'; m.t = 1.5 + w.r() * 3; }
            m.goal = null; m.goalKind = null;
          }
        } else if (m.act === 'graze') { if (m.t <= 0) { m.act = 'idle'; m.t = 1 + w.r() * 2; } }
        else if (m.t <= 0) {                                         // parado: pasta, passeia, ou vai nadar
          const q = w.r(); let cx = 0, cy = 0; for (const o of h.members) { cx += o.x; cy += o.y; } cx /= h.members.length; cy /= h.members.length;
          if (q < .15) { m.goal = waterSpot(w, h); m.goalKind = 'water'; m.act = 'walk'; }
          else if (q < .6) { const sp = landSpot(w, h, ctx, { x: cx, y: cy, r: 200 }); if (sp) { m.goal = sp; m.goalKind = 'graze'; m.act = 'walk'; } else m.t = 2; }
          else if (q < .8) { const sp = landSpot(w, h, ctx, { x: cx, y: cy, r: 160 }); if (sp) { m.goal = sp; m.goalKind = 'walk'; m.act = 'walk'; } else m.t = 2; }
          else m.t = 2 + w.r() * 4;
        }
      }
      if (m.act === 'walk') separate(w, h, m, ctx);
    }
  }

  /* ---------- os jacarés ---------- */
  function updateJacare(w, j, dt, ctx) {
    const F = w.F, pool = j.pool, x0 = pool.x * TS + 18, x1 = (pool.x + pool.w) * TS - 18, y0 = pool.y * TS + 16, y1 = (pool.y + pool.h) * TS - 16;
    j.clk += dt; j.cd -= dt; j.disturb -= dt; j.t -= dt;
    const dpl = Math.hypot(j.x - ctx.px, j.y - ctx.py), plWater = inWaterPx(w, ctx.px, ctx.py), timed = ctx.min !== undefined;
    const bask = timed && ctx.min >= JA.sunFrom && ctx.min < JA.sunTo && !ctx.rain && j.disturb <= 0 && !!j.spot;
    const poolPt = () => ({ x: x0 + w.r() * (x1 - x0), y: y0 + w.r() * (y1 - y0) });
    const face = (tx, ty) => { j.ang = Math.atan2(ty - j.y, tx - j.x); j.dir = dirOf(j.ang, j.dir); j.side = tx < j.x ? 'left' : 'right'; };
    const go = (gx, gy, sp) => { const d = Math.hypot(gx - j.x, gy - j.y); if (d < 1) return true; const k = Math.min(1, sp * dt / d); j.x += (gx - j.x) * k; j.y += (gy - j.y) * k; face(gx, gy); return d - sp * dt < 2; };
    j.land = !inWaterPx(w, j.x, j.y);
    const away = () => { let b = null, bd = -1; for (let k = 0; k < 8; k++) { const p = poolPt(), d = Math.hypot(p.x - ctx.px, p.y - ctx.py); if (d > bd) { bd = d; b = p; } } return b; };
    // incomodado: o jogador na margem a < JA.hiss ou dentro da poça a < JA.hissWater faz o jacaré chiar; dentro da poça a < JA.snap, um bote de aviso (sem dano)
    if (j.act !== 'hiss' && j.act !== 'snap' && j.act !== 'lunge' && j.disturb <= 0) {
      if (plWater && dpl < JA.snap) { j.act = 'snap'; j.t = .8; face(ctx.px, ctx.py); w.events.push({ t: 'j', kind: 'snap', x: j.x, y: j.y }); }
      else if (dpl < (plWater ? JA.hissWater : JA.hiss)) { j.act = 'hiss'; j.t = 1.3; face(ctx.px, ctx.py); w.events.push({ t: 'j', kind: 'hiss', x: j.x, y: j.y }); }
    }
    switch (j.act) {
      case 'hiss': case 'snap':
        if (j.t <= 0) { j.disturb = 25; j.act = 'walk'; j.goal = j.land ? { ...poolPt(), water: true } : { ...away(), water: true }; }
        break;
      case 'sun':
        if (!bask) { j.act = 'walk'; j.goal = { ...poolPt(), water: true }; }
        break;
      case 'walk': {
        const g = j.goal || (j.goal = { ...poolPt(), water: true });
        if (go(g.x, g.y, j.land ? JA.walk : JA.swim * 1.4)) {
          if (g.spot) { j.act = 'sun'; j.side = pool.x * TS + pool.w * TS / 2 > j.x ? 'right' : 'left'; }
          else { j.act = 'swim'; j.t = 2 + w.r() * 3; w.events.push({ t: 'j', kind: 'splash', x: j.x, y: j.y }); }
          j.goal = null;
        }
        break;
      }
      case 'lunge': {
        const t = j.target;
        if (!t || (t.herd && !t.herd.members.includes(t))) { j.act = 'swim'; j.goal = null; j.target = null; j.cd = JA.cd; break; }
        const d = Math.hypot(t.x - j.x, t.y - j.y); go(t.x, t.y, JA.lunge);
        if (d < 30 || j.t <= 0) {
          if (d < 34 && t.young && t.herd.members.length > 2 && w.r() < JA.snatch) {      // levou um filhote para debaixo da água (some com o chape); nunca esvazia o bando
            const h = t.herd; h.members.splice(h.members.indexOf(t), 1); const list = h.members === undefined ? null : (w.queixadas.includes(t) ? w.queixadas : w.capivaras); if (list) list.splice(list.indexOf(t), 1);
            w.events.push({ t: 'j', kind: 'snatch', x: t.x, y: t.y });
          } else w.events.push({ t: 'j', kind: 'snap', x: j.x, y: j.y });
          j.act = 'swim'; j.goal = null; j.target = null; j.cd = JA.cd; j.t = 3;
        }
        break;
      }
      case 'float':
        if (j.t <= 0) { j.act = 'swim'; j.goal = null; }
        break;
      default: {                                                     // 'swim'
        if (!j.goal || go(j.goal.x, j.goal.y, JA.swim)) { if (j.goal && w.r() < .6) { j.act = 'float'; j.t = 3 + w.r() * 6; } j.goal = poolPt(); }
        else if (j.goal) go(j.goal.x, j.goal.y, 0);
      }
    }
    // da água: vai tomar sol na hora; ou espreita quem bebe perto (filhote de queixada ou de capivara é o alvo mais fácil)
    if ((j.act === 'swim' || j.act === 'float') && bask) { j.act = 'walk'; j.goal = { x: j.spot.x, y: j.spot.y, spot: true }; }
    else if ((j.act === 'swim' || j.act === 'float') && timed && j.cd <= 0 && j.disturb <= 0) {
      let best = null, bd = JA.huntR;
      for (const m of [...w.queixadas, ...w.capivaras]) if ((m.act === 'drink' || m.act === 'graze') && m.herd.zone === j.zone) { const d = Math.hypot(m.x - j.x, m.y - j.y) * (m.young ? .8 : 1); if (d < bd) { bd = d; best = m; } }
      if (best) { j.act = 'lunge'; j.target = best; best.hold = 1.1; j.t = 1.4; w.events.push({ t: 'j', kind: 'splash', x: j.x, y: j.y }); }
    }
  }

  /* ---------- as panteras ---------- */
  function canStandP(w, p, x, y, ctx) {
    const F = w.F, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    return x > p.rect.x0 && x < p.rect.x1 && y > p.rect.y0 && y < p.rect.y1 && F.inWild(tx, ty) && F.zoneAt(tx, ty) === p.zone && !F.isBorder(tx, ty) && !(ctx.blocked || w.solid)(tx, ty);
  }
  function stepP(w, p, tx, ty, speed, dt, ctx) {                     // anda em direção ao ponto desviando de tronco (a pantera passa pela água rasa)
    const base = Math.atan2(ty - p.y, tx - p.x);
    for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6]) {
      const a = base + off * p.turn, nx = p.x + Math.cos(a) * speed * dt, ny = p.y + Math.sin(a) * speed * dt;
      if (canStandP(w, p, nx, ny, ctx)) { p.x = nx; p.y = ny; p.ang = a; p.dir = dirOf(a, p.dir); if (p.dir === 'left' || p.dir === 'right') p.side = p.dir; return true; }
    }
    return false;
  }
  /* NAVEGAÇÃO: a mata é densa (60% de árvore), então só desviar de tronco não leva a pantera a lugar nenhum. Busca em largura (8 vizinhos, sem cortar quina de tronco) pelos tiles livres do retângulo de
     caça: as clareiras e as trilhas formam o caminho. `moveP` segue os pontos do caminho (refeito de tempos em tempos, porque a presa se mexe). */
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], pk = (x, y) => (y + 64) * 100 + x;
  function bfsP(w, p, ctx) {
    const sx = Math.floor(p.x / TS), sy = Math.floor(p.y / TS), par = new Map([[pk(sx, sy), null]]), q = [[sx, sy]], memo = new Map();
    const open = (x, y) => { const k = pk(x, y); let v = memo.get(k); if (v === undefined) { v = canStandP(w, p, (x + .5) * TS, (y + .5) * TS, ctx); memo.set(k, v); } return v; };
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of D8) { const nx = x + dx, ny = y + dy, k = pk(nx, ny); if (par.has(k) || !open(nx, ny)) continue; if (dx && dy && !(open(x + dx, y) && open(x, y + dy))) continue; par.set(k, [x, y]); q.push([nx, ny]); }
    }
    return { par, q, sx, sy };
  }
  function pathTo(b, gx, gy) {                                       // pontos (centros de tile) do caminho até o tile de (gx, gy) — ou até o tile alcançável mais perto dele
    let tx = Math.floor(gx / TS), ty = Math.floor(gy / TS);
    if (!b.par.has(pk(tx, ty))) { let bd = Infinity; for (const [x, y] of b.q) { const d = Math.hypot((x + .5) * TS - gx, (y + .5) * TS - gy); if (d < bd) { bd = d; tx = x; ty = y; } } }
    const out = []; let c = [tx, ty];
    while (c && !(c[0] === b.sx && c[1] === b.sy)) { out.push({ x: (c[0] + .5) * TS, y: (c[1] + .5) * TS }); c = b.par.get(pk(c[0], c[1])); }
    return out.reverse();
  }
  function moveP(w, p, gx, gy, speed, dt, ctx, repath) {
    p.pathT = (p.pathT || 0) - dt;
    if (!p.path || p.pathT <= 0 || Math.hypot((p.pgx || 0) - gx, (p.pgy || 0) - gy) > 70) { p.path = pathTo(bfsP(w, p, ctx), gx, gy); p.pgx = gx; p.pgy = gy; p.pathT = repath; }
    while (p.path.length && Math.hypot(p.path[0].x - p.x, p.path[0].y - p.y) < 14) p.path.shift();
    const wp = p.path.length ? p.path[0] : { x: gx, y: gy };
    return stepP(w, p, wp.x, wp.y, speed, dt, ctx);
  }
  function pickReach(w, p, ctx, minD, maxD) {                        // um ponto ALCANÇÁVEL (a pé) a [minD, maxD] px da pantera
    const b = bfsP(w, p, ctx), c = b.q.filter(([x, y]) => { const d = Math.hypot((x + .5) * TS - p.x, (y + .5) * TS - p.y); return d >= minD && d <= maxD; });
    if (!c.length) return null; const [x, y] = c[Math.floor(w.r() * c.length)]; return { x: (x + .5) * TS + (w.r() - .5) * 30, y: (y + .5) * TS + (w.r() - .5) * 30 };
  }
  const faceP = (p, tx, ty) => { p.ang = Math.atan2(ty - p.y, tx - p.x); p.dir = dirOf(p.ang, p.dir); if (p.dir === 'left' || p.dir === 'right') p.side = p.dir; };
  function farPoint(w, p, ctx, fx, fy, minD) {                       // um ponto ALCANÇÁVEL do retângulo de caça, o mais longe possível de (fx, fy) (até minD)
    const b = bfsP(w, p, ctx); let best = null, bd = -1;
    for (let k = 0; k < 40; k++) { const [x, y] = b.q[Math.floor(w.r() * b.q.length)], px = (x + .5) * TS, py = (y + .5) * TS, d = Math.hypot(px - fx, py - fy); if (d > bd) { bd = d; best = { x: px, y: py }; if (d >= minD) break; } }
    return best || p.den;
  }
  function findPrey(w, p) {                                          // o queixada mais fácil (filhote pesa mais na escolha) do bando da mesma mata, desde que o bando tenha 3 ou mais
    let best = null, bs = Infinity;
    for (const h of w.herds) if (h.zone === p.zone && h.members.length >= 3) for (const m of h.members) { const sc = Math.hypot(m.x - p.x, m.y - p.y) * (m.young ? .7 : 1); if (sc < bs) { bs = sc; best = m; } }
    return best;
  }
  function updatePanther(w, p, dt, ctx) {
    p.clk += dt; p.hunger = Math.min(100, p.hunger + dt * P.hunger); p.cd -= dt; p.snarlCd -= dt;
    if (p.act !== 'drink') p.thirst += dt * P.thirst;
    const active = ctx.min !== undefined && (ctx.min < P.hideFrom || ctx.min >= P.hideTo), dpl = Math.hypot(p.x - ctx.px, p.y - ctx.py);
    if (p.act === 'den') {                                           // escondida na toca: sai quando o relógio manda
      if (active) { p.act = 'idle'; p.t = 2; p.al = 0; p.x = p.den.x; p.y = p.den.y; p.path = null; p.hunger = Math.max(p.hunger, 20); }
      return;
    }
    const busy = p.act === 'chase' || p.act === 'kill' || p.act === 'eat';
    p.al = Math.max(0, Math.min(1, p.al + (active ? 1 : -1) * dt * .5));
    if (!active && p.al <= 0 && !busy) { p.act = 'den'; p.target = null; p.goal = null; return; }
    // o jogador: rosna a P.alert, foge a P.flee (mesmo comendo; só o bote em andamento termina)
    if (p.act !== 'kill' && p.act !== 'flee' && dpl < P.flee) {
      p.act = 'flee'; p.fleeT = 3; p.refuge = farPoint(w, p, ctx, ctx.px, ctx.py, 650); p.target = null; p.carcass = null; p.cd = Math.max(p.cd, P.huntCd * .5); w.events.push({ t: 'p', kind: 'growl', x: p.x, y: p.y });
    } else if ((p.act === 'idle' || p.act === 'walk' || p.act === 'stalk' || p.act === 'drink') && dpl < P.alert && p.snarlCd <= 0) {
      p.act = 'snarl'; p.t = 2.5; p.snarlCd = 25; p.goal = null; p.target = null; faceP(p, ctx.px, ctx.py); w.events.push({ t: 'p', kind: 'growl', x: p.x, y: p.y });
    }
    switch (p.act) {
      case 'flee': {
        p.fleeT -= dt; const g = p.refuge || p.den;
        if (Math.hypot(g.x - p.x, g.y - p.y) > 24 && moveP(w, p, g.x, g.y, P.run, dt, ctx, .8)) { /* correndo */ } else { p.act = 'idle'; p.t = 3; faceP(p, ctx.px, ctx.py); }
        if (p.fleeT <= 0 && dpl > P.safe) { p.act = 'idle'; p.t = 3; }
        break;
      }
      case 'snarl': {
        p.t -= dt; faceP(p, ctx.px, ctx.py);
        if (p.t <= 0) { p.act = 'walk'; p.leaving = true; p.goal = farPoint(w, p, ctx, ctx.px, ctx.py, 600); }      // depois do rosnado, se afasta andando
        break;
      }
      case 'walk': {
        const g = p.goal;
        if (!g || Math.hypot(g.x - p.x, g.y - p.y) < 14 || !moveP(w, p, g.x, g.y, P.walk, dt, ctx, 1.5)) {
          if (p.purpose === 'water' && g && Math.hypot(g.x - p.x, g.y - p.y) < 40) { p.act = 'drink'; p.t = 8 + w.r() * 3; p.eatT = 0; p.thirst = 0; p.thirstMax = 70 + w.r() * 40; w.events.push({ t: 'p', kind: 'drink', x: p.x, y: p.y }); }
          else { p.act = 'idle'; p.t = 2 + w.r() * 4; }
          p.goal = null; p.purpose = null; p.leaving = false;
        }
        break;
      }
      case 'drink': {
        p.t -= dt; p.eatT += dt; if (p.eatT > 1.5) { p.eatT = 0; w.events.push({ t: 'p', kind: 'drink', x: p.x, y: p.y }); }
        if (p.t <= 0) { p.act = 'idle'; p.t = 2; }
        break;
      }
      case 'stalk': {                                                // espreita: anda devagar até chegar perto o bastante para o bote; desiste se o jogador chega perto
        const t = p.target;
        if (!t || t.act === 'dead' || !t.herd.members.includes(t) || dpl < 320) { p.act = 'idle'; p.t = 2; p.target = null; p.cd = 15; break; }
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < P.pounce) { p.act = 'chase'; p.chaseT = 0; w.events.push({ t: 'p', kind: 'growl', x: p.x, y: p.y }); break; }
        if (!moveP(w, p, t.x, t.y, P.stalk, dt, ctx, 1)) { p.act = 'idle'; p.t = 2; p.target = null; p.cd = 10; }
        break;
      }
      case 'chase': {
        const t = p.target; p.chaseT += dt;
        if (!t || t.act === 'dead' || !t.herd.members.includes(t)) { p.act = 'idle'; p.t = 4; p.target = null; break; }
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < 30) {                                                // alcançou: o bote (1,3 s); o resultado é sorteado (a presa pode escapar para a mata)
          p.act = 'kill'; p.t = 1.3; faceP(p, t.x, t.y);
          if (w.r() < P.kill) {
            const h = t.herd; h.members.splice(h.members.indexOf(t), 1); w.queixadas.splice(w.queixadas.indexOf(t), 1);
            t.act = 'dead'; t.clk = 0; t.age = 0; t.guard = false; w.carcasses.push(t); p.carcass = t; w.events.push({ t: 'p', kind: 'roar', x: p.x, y: p.y }); w.events.push({ t: 'q', kind: 'squeal', x: t.x, y: t.y });
          } else { p.carcass = null; p.hunger = Math.max(0, p.hunger - 8); p.cd = P.huntCd; w.events.push({ t: 'p', kind: 'miss', x: p.x, y: p.y }); }
          break;
        }
        if (p.chaseT > P.chaseMax || !moveP(w, p, t.x, t.y, P.run, dt, ctx, .3)) { p.act = 'idle'; p.t = 8; p.target = null; p.cd = P.huntCd; w.events.push({ t: 'p', kind: 'miss', x: p.x, y: p.y }); }      // cansou: a presa escapou
        break;
      }
      case 'kill': {
        p.t -= dt;
        if (p.t <= 0) { if (p.carcass) { p.act = 'eat'; p.eatT = 0; p.t = P.eat; faceP(p, p.carcass.x, p.carcass.y); } else { p.act = 'idle'; p.t = 8; p.target = null; } }
        break;
      }
      case 'eat': {
        p.t -= dt; p.eatT += dt; if (p.eatT > 1.4) { p.eatT = 0; w.events.push({ t: 'p', kind: 'eat', x: p.x, y: p.y }); }
        if (p.t <= 0) { p.hunger = 0; p.thirst += 40; p.cd = P.huntCd * 2; p.act = 'idle'; p.t = 4; p.carcass = null; p.target = null; }
        break;
      }
      default: {                                                     // 'idle': decide
        p.t -= dt;
        if (p.t <= 0) {
          const bank = p.thirst > p.thirstMax ? w.banks.filter(b => b.zone === p.zone && canStandP(w, p, b.x, b.y, ctx)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] : null;
          const prey = !bank && p.hunger > P.hungry && p.cd <= 0 && dpl > 400 ? findPrey(w, p) : null;
          if (bank) { p.goal = { x: bank.x, y: bank.y }; p.purpose = 'water'; p.act = 'walk'; }
          else if (prey) { p.target = prey; p.act = 'stalk'; }
          else if (w.r() < .7) { p.goal = pickReach(w, p, ctx, 150, 520); if (p.goal) p.act = 'walk'; else p.t = 2; }
          else p.t = 3 + w.r() * 4;
        }
      }
    }
  }

  /* ---------- as preguiças ---------- */
  function newSloth(w, home, act) {
    const r = w.rs || w.r, s = { id: w.nid++, zone: home.zone, home, x: home.foot.x, y: home.foot.y, h: SL.branchH[home.v], u: 1, inTree: true, act, pose: r() < .5 ? 'down' : 'up', dir: 'down', side: r() < .5 ? 'left' : 'right', bx: r() < .5 ? -1 : 1,
      t: 2 + r() * 6, clk: r() * 9, turn: r() < .5 ? 1 : -1, sp: .9 + r() * .2, cd: 20 + r() * 80, waveCd: 0, munchT: 2 + r() * 3, goal: null, homing: false, fleeing: false, wt: 0, looking: false, deadT: 0, vy: 0 };
    return s;
  }
  const slothFace = (s, tx, ty) => { s.ang = Math.atan2(ty - s.y, tx - s.x); s.dir = dirOf(s.ang, s.dir); if (s.dir === 'left' || s.dir === 'right') s.side = s.dir; };
  function canStandS(w, s, x, y, ctx) {
    const F = w.F, tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    return Math.hypot(x - s.home.base.x, y - s.home.base.y) < SL.leash && F.inWild(tx, ty) && F.zoneAt(tx, ty) === s.zone && !F.isBorder(tx, ty) && !F.inWater(tx, ty) && !(ctx.blocked || w.solid)(tx, ty);
  }
  function stepS(w, s, tx, ty, speed, dt, ctx) {                     // anda em direção ao ponto, desviando de tronco; false = não conseguiu andar
    const base = Math.atan2(ty - s.y, tx - s.x);
    for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6]) {
      const a = base + off * s.turn, nx = s.x + Math.cos(a) * speed * dt, ny = s.y + Math.sin(a) * speed * dt;
      if (canStandS(w, s, nx, ny, ctx)) { s.x = nx; s.y = ny; s.ang = a; s.dir = dirOf(a, s.dir); if (s.dir === 'left' || s.dir === 'right') s.side = s.dir; return true; }
    }
    return false;
  }
  function slothSpot(w, s, ctx) {                                    // um ponto de passeio com LINHA LIVRE até o pé da árvore (ida e volta em reta, sem se perder na mata)
    const b = s.home.base;
    for (let k = 0; k < 40; k++) {
      const a = w.rs() * 6.2832, d = 40 + w.rs() * (SL.leash - 56), x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d * .7; let ok = canStandS(w, s, x, y, ctx);
      for (let i = 1; ok && i < 10; i++) ok = canStandS(w, s, b.x + (x - b.x) * i / 10, b.y + (y - b.y) * i / 10, ctx);
      if (ok) return { x, y };
    }
    return null;
  }
  function goHome(s, fleeing) { s.homing = true; s.fleeing = fleeing; s.goal = s.home.base; s.act = fleeing ? 'run' : 'walk'; s.wt = 0; }
  /* Derruba a preguiça (a Harpia): ela cai do galho e fica deitada SL.carcass s (a harpia come); depois some e, SL.respawn s depois, uma nova nasce na mesma embaúba, longe de quem olha. */
  function killSloth(w, s) {
    if (!s || s.act === 'dead' || !w.sloths.includes(s)) return false;
    s.act = 'dead'; s.clk = 0; s.deadT = 0; s.vy = 0; s.inTree = false; s.homing = false; s.goal = null;
    w.events.push({ t: 's', kind: 'fall', x: s.x, y: s.y, h: s.h }); return true;
  }
  function updateSloth(w, s, dt, ctx) {
    s.clk += dt; s.cd -= dt; s.waveCd -= dt;
    if (s.act === 'dead') {                                          // cai do galho (gravidade), fica deitada no pé da árvore e some
      s.deadT += dt;
      if (s.h > 0) { s.vy += 520 * dt; s.h = Math.max(0, s.h - s.vy * dt); if (s.h <= 0) { s.y = s.home.base.y - 4; s.u = 0; w.events.push({ t: 's', kind: 'thud', x: s.x, y: s.y, h: 0 }); } }
      return;
    }
    const timed = ctx.min !== undefined, siesta = timed && ctx.min >= SL.siesta[0] && ctx.min < SL.siesta[1];
    const rest = !!ctx.night || !!ctx.rain || siesta, open = !timed || SL.windows.some(([a, b]) => ctx.min >= a && ctx.min < b);
    const dpl = Math.hypot(s.x - ctx.px, s.y - ctx.py), H = SL.branchH[s.home.v], rate = SL.climb / H;
    switch (s.act) {
      case 'curl':                                                   // dorme encolhida no galho
        if (!rest) { s.act = 'hang'; s.pose = 'up'; s.t = 3 + w.rs() * 4; }
        return;
      case 'hang':
        if (rest) { s.act = 'curl'; return; }
        s.looking = dpl < SL.look; if (s.looking) s.pose = 'down';
        s.t -= dt; s.munchT -= dt;
        if (s.pose === 'down' && !s.looking && s.munchT <= 0) { s.munchT = 2.4 + w.rs() * 2.4; w.events.push({ t: 's', kind: 'munch', x: s.x + s.bx * SL.side, y: s.y, h: s.h - 14 }); }      // mastiga folha da embaúba
        if (s.t <= 0) {
          s.t = 7 + w.rs() * 12;
          if (!s.looking) s.pose = w.rs() < .4 ? 'up' : 'down';
          if (open && s.cd <= 0 && !s.looking && dpl > SL.shy && w.rs() < .5) { s.act = 'descend'; s.pose = 'up'; }
        }
        return;
      case 'descend': case 'climb': {
        const up = s.act === 'climb';
        if (!up && (rest || dpl < SL.flee * 1.5)) { s.act = 'climb'; s.fleeing = dpl < SL.flee * 1.5; return; }       // a noite chegou ou o jogador apareceu: volta
        s.u = clamp(s.u + (up ? 1 : -1) * rate * (s.fleeing ? 2.4 : 1) * dt, 0, 1); s.h = s.u * H;
        if (up && s.u >= 1) { s.act = rest ? 'curl' : 'hang'; s.pose = 'up'; s.t = 4 + w.rs() * 6; s.cd = SL.tripCd[0] + w.rs() * (SL.tripCd[1] - SL.tripCd[0]); s.fleeing = false; s.homing = false; s.inTree = true; s.x = s.home.foot.x; s.y = s.home.foot.y; }
        else if (!up && s.u <= 0) {                                  // chegou ao chão: vai passear (se não houver ponto livre, volta a subir)
          s.inTree = false; s.h = 0; s.u = 0; s.x = s.home.base.x; s.y = s.home.base.y; s.dir = 'down'; s.goal = slothSpot(w, s, ctx);
          if (s.goal) { s.act = 'walk'; s.wt = 0; s.homing = false; } else { s.inTree = true; s.act = 'climb'; s.x = s.home.foot.x; s.y = s.home.foot.y; }
        }
        return;
      }
    }
    // ---- no chão: andando, correndo, sentada, dormindo, acenando
    let dPred = Infinity; for (const pa of predatorsOf(w, s.zone)) dPred = Math.min(dPred, Math.hypot(pa.x - s.x, pa.y - s.y));
    for (const hp of w.harpies) if (hp.zone === s.zone && (hp.act === 'hunt' || hp.act === 'dive')) dPred = Math.min(dPred, Math.hypot(hp.x - s.x, hp.y - s.y));      // a harpia caçando assusta quem está no chão
    const threat = dpl < SL.flee || dPred < SL.predator;
    if (threat && (!s.homing || !s.fleeing)) { goHome(s, true); w.events.push({ t: 's', kind: 'squeak', x: s.x, y: s.y, h: 0 }); }
    else if (rest && !s.homing) goHome(s, false);
    if (!s.homing && s.waveCd <= 0 && dpl < SL.alert && dpl > SL.flee * 1.2 && s.act !== 'wave' && s.act !== 'sleep') {      // o jogador chegou perto, mas não assusta: ela acena
      s.act = 'wave'; s.t = 2.8; s.waveCd = SL.waveCd; slothFace(s, ctx.px, ctx.py); w.events.push({ t: 's', kind: 'squeak', x: s.x, y: s.y, h: 0 });
    }
    switch (s.act) {
      case 'walk': case 'run': {
        s.wt += dt; const g = s.goal || s.home.base, d = Math.hypot(g.x - s.x, g.y - s.y);
        if (d > 8 && s.wt < 45 && stepS(w, s, g.x, g.y, (s.act === 'run' ? SL.run : SL.walk) * s.sp, dt, ctx)) break;
        if (s.homing) {                                              // chegou ao pé da árvore (ou não consegue: encosta no tronco) e sobe de costas
          s.act = 'climb'; s.inTree = true; s.u = .001; s.h = .1; s.x = s.home.foot.x; s.y = s.home.foot.y; s.dir = 'up';
        } else { s.act = 'sit'; s.t = 5 + w.rs() * 5; s.dir = 'down'; s.goal = null; }
        break;
      }
      case 'sit': s.t -= dt; if (s.t <= 0) { if (w.rs() < .3) { s.act = 'sleep'; s.t = 6 + w.rs() * 4; } else goHome(s, false); } break;
      case 'sleep': s.t -= dt; if (s.t <= 0) goHome(s, false); break;
      case 'wave': s.t -= dt; if (s.t <= 0) { s.act = 'sit'; s.t = 4 + w.rs() * 3; } break;
      default: s.act = 'sit'; s.t = 3;
    }
  }

  /* ---------- as harpias ---------- */
  const harpyFace = (hp, tx, ty) => { const dx = tx - hp.x, dy = ty - hp.y; hp.ang = Math.atan2(dy, dx); hp.dir = dirOf(hp.ang, hp.dir); if (Math.abs(dx) > 2) hp.side = dx < 0 ? 'left' : 'right'; };
  function harpyFly(hp, tx, ty, th, sp, dt) {                         // voa em direção ao ponto (x, y, altura); devolve o que falta (px, em 3D)
    const dx = tx - hp.x, dy = ty - hp.y, dh = th - hp.h, d = Math.hypot(dx, dy, dh); if (d < 1e-3) return 0;
    const k = Math.min(1, sp * dt / d); hp.x += dx * k; hp.y += dy * k; hp.h += dh * k; if (Math.hypot(dx, dy) > 3) harpyFace(hp, tx, ty);
    return Math.max(0, d - sp * dt);
  }
  function harpyPerch(w, hp, minD) {                                  // um poleiro livre, longe do atual (o mais alto da mata: copa de embaúba); marcado como dela
    const list = w.perch[hp.zone].embauba.filter(p => !p.taken && p !== hp.perch), far = list.filter(p => Math.hypot(p.x - hp.x, p.y - hp.y) >= minD), pool = far.length ? far : list;
    const p = pool[Math.floor(w.rh() * pool.length)] || hp.perch; if (p) p.taken = hp; return p;
  }
  function harpyLeave(w, hp) { if (hp.perch && hp.perch.taken === hp) hp.perch.taken = null; hp.perch = null; }
  function harpyMove(w, hp, scared) {                                 // para outro poleiro (assustada, depois de comer, caçada desfeita)
    hp.target = null; hp.meal = null; hp.guard = false; hp.next = 'move'; hp.act = 'takeoff'; hp.t = .7; hp.to = harpyPerch(w, hp, HP.perchMin);
    if (scared) w.events.push({ t: 'h', kind: 'scare', x: hp.x, y: hp.y, h: hp.h });
  }
  function findSloth(w, hp, ctx) {                                    // a preguiça mais fácil da mata: no chão pesa mais; nunca uma que o jogador está guardando
    let best = null, bs = Infinity;
    for (const s of w.sloths) {
      if (s.act === 'dead' || s.zone !== hp.zone || Math.hypot(s.x - ctx.px, s.y - ctx.py) < HP.safeTarget) continue;
      const sc = Math.hypot(s.x - hp.x, s.y - hp.y) * (s.inTree ? 1 : .6) + w.rh() * 60; if (sc < bs) { bs = sc; best = s; }
    }
    return best;
  }
  const slothSpotOf = s => s.inTree ? { x: s.home.foot.x + (s.bx || 0) * SL.side, y: s.home.foot.y, h: Math.max(10, s.h - 22) } : { x: s.x, y: s.y, h: 12 };
  function updateHarpy(w, hp, dt, ctx) {
    hp.clk += dt; hp.cd -= dt; hp.hunger = Math.min(100, hp.hunger + dt * HP.hunger);
    const timed = ctx.min !== undefined, active = (timed ? ctx.min >= HP.active[0] && ctx.min < HP.active[1] : !!ctx.day) && !ctx.rain, dpl = Math.hypot(hp.x - ctx.px, hp.y - ctx.py);
    const tg = hp.target, tgOk = tg && tg.act !== 'dead' && w.sloths.includes(tg);
    switch (hp.act) {
      case 'sleep': if (active) { hp.act = 'perch'; hp.t = 2; } break;
      case 'perch':
        if (!active) { hp.act = 'sleep'; break; }
        if (dpl < HP.shy) { harpyMove(w, hp, true); break; }                    // gente embaixo: sai voando
        hp.t -= dt; if (hp.t <= 0) { hp.t = 5 + w.rh() * 9; const q = w.rh(); if (q < .3) hp.side = hp.side === 'left' ? 'right' : 'left'; hp.pose = q > .8 ? 'back' : 'side'; }
        if (hp.hunger > HP.hungry && hp.cd <= 0 && dpl > 240) {
          const s = findSloth(w, hp, ctx);
          if (s) { hp.target = s; hp.act = 'call'; hp.t = 1.4; hp.pose = 'side'; harpyFace(hp, s.x, s.y); w.events.push({ t: 'h', kind: 'call', x: hp.x, y: hp.y, h: hp.h }); }
        }
        break;
      case 'call':
        hp.t -= dt; if (dpl < HP.shy) { harpyMove(w, hp, true); break; }
        if (!tgOk) { hp.act = 'perch'; hp.target = null; hp.cd = 30; break; }
        harpyFace(hp, tg.x, tg.y); if (hp.t <= 0) { hp.act = 'takeoff'; hp.t = .7; hp.next = 'hunt'; }
        break;
      case 'takeoff':                                                          // asas erguidas: larga o poleiro e segue para a caça ou para o poleiro novo
        hp.t -= dt; if (hp.t > 0) break;
        harpyLeave(w, hp); hp.act = hp.next; if (hp.act === 'hunt') { hp.dt = 0; } else if (!hp.to) hp.to = harpyPerch(w, hp, HP.perchMin);
        break;
      case 'hunt': case 'dive': {
        if (!tgOk) { hp.cd = HP.cd * .3; harpyMove(w, hp, false); break; }
        const sp = slothSpotOf(tg);
        if (dpl < HP.scare || Math.hypot(sp.x - ctx.px, sp.y - ctx.py) < HP.guard) { hp.cd = HP.cd * .5; harpyMove(w, hp, true); break; }      // o jogador a espanta (e salva a preguiça)
        if (hp.act === 'hunt') {
          harpyFly(hp, sp.x, sp.y, HP.alt, HP.cruise, dt);
          if (Math.hypot(sp.x - hp.x, sp.y - hp.y) < HP.stoop) { hp.act = 'dive'; w.events.push({ t: 'h', kind: 'strike', x: hp.x, y: hp.y, h: hp.h }); }
        } else if (harpyFly(hp, sp.x, sp.y, sp.h, HP.dive, dt) < 12) {
          hp.act = 'grab'; hp.t = .6; hp.won = w.rh() < HP.kill;
          if (hp.won) {
            const wasTree = tg.inTree, meal = wasTree ? { x: tg.home.foot.x + 22, y: tg.home.base.y + 4 } : { x: tg.x + 22, y: tg.y + 4 };
            hp.won = killSloth(w, tg); hp.meal = meal; if (hp.won) w.events.push({ t: 'h', kind: 'kill', x: hp.x, y: hp.y, h: hp.h });
          }
          if (!hp.won) w.events.push({ t: 'h', kind: 'miss', x: hp.x, y: hp.y, h: hp.h });
        }
        break;
      }
      case 'grab':                                                             // a pegada: ou levou, ou errou (a preguiça se agarra ao galho)
        hp.t -= dt; if (hp.t > 0) break;
        if (hp.won) { hp.act = 'descend'; harpyFace(hp, hp.meal.x, hp.meal.y); }
        else { hp.cd = HP.cd * .4; hp.hunger = Math.max(0, hp.hunger - 12); harpyMove(w, hp, false); }
        break;
      case 'descend':                                                          // desce em espiral até a carcaça (pouso com asas erguidas)
        if (harpyFly(hp, hp.meal.x, hp.meal.y, 0, HP.cruise * .8, dt) < 2) { hp.act = 'eat'; hp.h = 0; hp.t = HP.eat; hp.eatT = 0; harpyFace(hp, hp.meal.x - 22, hp.meal.y); }
        break;
      case 'eat':
        hp.t -= dt; hp.guard = dpl < HP.mantle; hp.eatT += dt;
        if (hp.eatT > 1.5) { hp.eatT = 0; w.events.push({ t: 'h', kind: 'eat', x: hp.x, y: hp.y, h: 0 }); }
        if (dpl < HP.shy) { hp.hunger *= .5; hp.cd = HP.cd * .5; harpyMove(w, hp, true); }                      // foge da gente, deixando a carcaça
        else if (hp.t <= 0) { hp.hunger = 0; hp.cd = HP.cd + w.rh() * 60; harpyMove(w, hp, false); }
        break;
      case 'move':
        if (!hp.to) hp.to = harpyPerch(w, hp, HP.perchMin);
        if (!hp.to) { hp.act = 'perch'; break; }
        if (harpyFly(hp, hp.to.x, hp.to.y, hp.to.h, HP.cruise, dt) < 2) { hp.act = 'landing'; hp.t = .7; }
        break;
      case 'landing':
        hp.t -= dt; if (hp.t <= 0) { hp.perch = hp.to; hp.to = null; hp.x = hp.perch.x; hp.y = hp.perch.y; hp.h = hp.perch.h; hp.act = 'perch'; hp.t = 4 + w.rh() * 5; }
        break;
      default: hp.act = 'move';
    }
  }

  /* ---------- esquilos e macacos-prego: a vida no alto ----------
     A mata é densa demais para andar por baixo, então eles viajam POR CIMA: cada árvore é um nó (`w.copas`), e de uma copa se pula para as vizinhas ao alcance. Só descem ao pé de uma árvore com chão livre.
     Sorteio à parte (`w.re`), e as fichas novas no fim: os outros bichos da mata continuam com a mesma vida. */
  const noDe = (w, x, y) => w.copas.get(x + ',' + y);
  const viva = (w, n, ctx) => (ctx.blocked || w.solid)(n.tx, n.ty);                              // a árvore ainda está de pé? (as comuns o jogador derruba)
  const peDe = n => ({ x: n.x, y: (n.ty + 1) * TS + 18 });
  function vizinhas(w, n) {                                                                      // as copas em volta, da mais perto para a mais longe (calculado uma vez)
    if (n.viz) return n.viz; n.viz = []; const R = 4;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const m = (dx || dy) && noDe(w, n.tx + dx, n.ty + dy), d = Math.hypot(dx, dy); if (m && m.zone === n.zone && d <= MACACO.alcance) n.viz.push([m, d]); }
    n.viz.sort((a, b) => a[1] - b[1]); return n.viz;
  }
  function alcancaveis(w, a, ctx, chega) {                                                       // busca em largura pelas copas; devolve o caminho até a primeira que serve (ou null)
    const de = new Map([[a.no, null]]), fila = [a.no];
    for (let i = 0; i < fila.length; i++) {
      const n = fila[i]; if (n !== a.no && chega(n)) { const c = []; for (let k = n; k !== a.no; k = de.get(k)) c.push(k); return c.reverse(); }
      for (const [m, d] of vizinhas(w, n)) { if (d > a.E.alcance) break; if (!de.has(m) && viva(w, m, ctx)) { de.set(m, n); fila.push(m); } }
    }
    return null;
  }
  function povoaCopas(w, L, seed) {
    const F = w.F, r = w.re = rng(seed + 5550), ALT = { arvore: 100, acuri: 146, embauba: 172, jeriva: 196, inga: 112 }; w.copas = new Map();
    for (const [lista, tipo] of [[L.trees, 'arvore'], [L.acuris, 'acuri'], [L.embaubas, 'embauba'], [L.jerivas, 'jeriva'], [L.ingas, 'inga']]) for (const [x, y] of lista) if (!F.isBorder(x, y)) w.copas.set(x + ',' + y, { kind: 'copa', tipo, zone: F.zoneAt(x, y), tx: x, ty: y, x: x * TS + 32, y: (y + 1) * TS - 6, h: ALT[tipo], viz: null, fruta: null });
    for (const tipo of ['jeriva', 'inga']) for (const [x, y] of L[tipo + 's']) { const n = noDe(w, x, y), max = F.ARVORES[tipo].fruits; w.frutas[x + ',' + y] = n.fruta = { tipo, zone: n.zone, no: n, frutos: max, max, t: r() * FRUTA_VOLTA }; }
    for (const a of w.acuri) { const n = noDe(w, a.x, a.y); n.fruta = { tipo: 'acuri', zone: n.zone, no: n, acuri: a }; }
    for (const z of ['norte', 'sul']) for (const p of w.perch[z].arvore) if (F.isJeriva(p.tx, p.ty)) p.h += 84;      // o pássaro pousa na copa do jerivá, não no meio do tronco
    const novo = (E, especie, no, extra) => ({ id: w.nid++, especie, E, zone: no.zone, no, bx: 0, x: no.x, y: no.y, h: no.h, inTree: true, act: 'idle', t: 1 + r() * 4, clk: r() * 9, dir: 'down', side: r() < .5 ? 'left' : 'right', ang: 0, size: .94 + r() * .12, al: 1, fome: r(), rota: [], quer: '', leva: false, goal: null, volta: false, wt: 0, foge: false, turn: r() < .5 ? 1 : -1, cd: 0, toc: 0, u: 0, dur: 1, de: null, ...extra });
    for (const z of ['norte', 'sul']) {
      const js = L.jerivas.map(([x, y]) => noDe(w, x, y)).filter(n => n.zone === z), is = L.ingas.map(([x, y]) => noDe(w, x, y)).filter(n => n.zone === z);
      for (let k = 0; k < ESQUILO.count; k++) w.esquilos.push(novo(ESQUILO, 'esquilo', js[k % js.length], { covas: [] }));
      const T = { zone: z, membros: [], alvo: is[1].fruta, t: 30 + r() * 30, alarme: 0 }, perto = [is[1], ...vizinhas(w, is[1]).map(v => v[0])]; w.tropas.push(T);
      for (let k = 0; k < MACACO.count; k++) { const m = novo(MACACO, 'macaco', perto[k % perto.length], { tropa: T, young: k === MACACO.count - 1 }); if (m.young) m.size = .62; T.membros.push(m); w.macacos.push(m); }
    }
  }
  function olha(a, dx, dy) { a.ang = Math.atan2(dy, dx); a.dir = dirOf(a.ang, a.dir); if (Math.abs(dx) > 1) a.side = dx < 0 ? 'left' : 'right'; }
  const grita = (w, a, kind) => w.events.push({ t: a.especie === 'macaco' ? 'm' : 'e', kind, x: a.x, y: a.y, h: a.h });
  function pula(w, a, n) { a.de = { x: a.x, y: a.y, h: a.h }; a.no = n; a.bx = (w.re() - .5) * 30; a.u = 0; a.inTree = true; a.act = 'jump'; a.dur = Math.max(.35, Math.hypot(n.x - a.x, n.y - a.y, n.h - a.h) / a.E.salto); olha(a, n.x + a.bx - a.x, n.y - a.y); }
  const chaoLivre = (w, a, x, y, ctx) => { const F = w.F, tx = Math.floor(x / TS), ty = Math.floor(y / TS); return F.inWild(tx, ty) && F.zoneAt(tx, ty) === a.zone && !F.isBorder(tx, ty) && !F.inWater(tx, ty) && !(ctx.blocked || w.solid)(tx, ty); };
  function pontoNoChao(w, a, ctx) {                                                              // um lugar com linha livre até o pé da árvore, longe de quem já está comendo; de preferência na trilha ou na clareira, onde se vê o perigo chegar (e o jogador os vê)
    const b = peDe(a.no); if (!chaoLivre(w, a, b.x, b.y, ctx)) return null;
    for (let k = 0; k < 30; k++) {
      const g = w.re() * 6.2832, d = 34 + w.re() * 80, x = b.x + Math.cos(g) * d, y = b.y + Math.sin(g) * d * .7; let ok = (k >= 20 || w.F.kindAt(Math.floor(x / TS), Math.floor(y / TS)) !== 'mata') && ![...w.macacos, ...w.esquilos].some(o => o !== a && !o.inTree && Math.hypot(o.x - x, o.y - y) < 40);
      for (let i = 1; ok && i <= 8; i++) ok = chaoLivre(w, a, b.x + (x - b.x) * i / 8, b.y + (y - b.y) * i / 8, ctx);
      if (ok) return { x, y };
    }
    return null;
  }
  function andaChao(w, a, g, v, dt, ctx) {
    const base = Math.atan2(g.y - a.y, g.x - a.x);
    for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const q = base + off * a.turn, x = a.x + Math.cos(q) * v * dt, y = a.y + Math.sin(q) * v * dt; if (chaoLivre(w, a, x, y, ctx)) { a.x = x; a.y = y; olha(a, Math.cos(q), Math.sin(q)); return true; } }
    return false;
  }
  const temFruto = f => !!f && (f.acuri ? true : f.frutos > 0), espera = (w, a, m, n) => { a.act = 'idle'; a.t = m + w.re() * (n - m); }, come = (w, a) => { a.act = 'sit'; a.quer = 'comendo'; a.leva = false; a.t = a.E.come[0] + w.re() * (a.E.come[1] - a.E.come[0]); grita(w, a, 'come'); };
  function vai(w, a, ctx, chega, quer) { if (chega(a.no)) { a.quer = quer; a.rota = []; return true; } const c = alcancaveis(w, a, ctx, chega); if (!c) return false; a.rota = c; a.quer = quer; return true; }
  function passeia(w, a, ctx, perto) {                                                           // muda de galho sem motivo (o macaco fica perto da tropa)
    const op = vizinhas(w, a.no).filter(([m, d]) => d <= a.E.alcance && viva(w, m, ctx) && (!perto || Math.hypot(m.tx - perto.tx, m.ty - perto.ty) <= 5)); a.quer = '';
    if (op.length) a.rota = [op[Math.floor(w.re() * op.length)][0]]; else if (perto) vai(w, a, ctx, n => Math.hypot(n.tx - perto.tx, n.ty - perto.ty) <= 4, '');
  }
  const dplLonge = (a, ctx) => Math.hypot(a.x - ctx.px, a.y - ctx.py) > a.E.foge * 1.4;
  function decide(w, a, ctx) {                                                                   // no galho, sem pressa: o que fazer agora?
    const q = a.quer, f = a.no.fruta; a.quer = '';
    if (a.especie === 'esquilo') {
      if (q === 'colhe' && f && f.frutos > 0) { f.frutos--; if (a.covas.length < ESQUILO.covas && w.re() < .55) { a.leva = true; a.quer = 'enterra'; a.act = 'descend'; a.u = 1; } else come(w, a); return; }
      if (q === 'desenterra' && a.covas.some(c => c.no === a.no)) { a.quer = 'desenterra'; a.act = 'descend'; a.u = 1; return; }
      if (a.fome >= 1) {
        if (vai(w, a, ctx, n => n.fruta && n.fruta.tipo === 'jeriva' && n.fruta.frutos > 0, 'colhe')) return espera(w, a, .1, .4);
        if (a.covas.length && vai(w, a, ctx, n => a.covas.some(c => c.no === n), 'desenterra')) return espera(w, a, .1, .4);      // sem fruto no pé: a despensa enterrada
      }
      if (w.re() < .3 && pontoNoChao(w, a, ctx) && dplLonge(a, ctx)) { a.quer = 'fuca'; a.act = 'descend'; a.u = 1; return; }      // desce para fuçar as folhas
      passeia(w, a, ctx, null); return espera(w, a, .5, 5);
    }
    const T = a.tropa, alvo = T.alvo, junto = T.membros.filter(m => m !== a && m.no === alvo.no && !m.young).length;
    if (q === 'colhe' && f && temFruto(f)) {
      if (f.acuri) { a.quer = 'desce'; a.act = 'derruba'; a.t = 1.6; return; }
      f.frutos--; if (f.tipo === 'jeriva' && !a.young && w.re() < .6) { a.leva = true; a.quer = 'quebra'; a.act = 'descend'; a.u = 1; } else come(w, a); return;
    }
    if (a.fome >= 1 && temFruto(alvo) && (a.young ? !alvo.acuri : junto < 2) && vai(w, a, ctx, n => n === alvo.no, 'colhe')) return espera(w, a, .1, .5);
    if (w.re() < .16 && pontoNoChao(w, a, ctx) && dplLonge(a, ctx)) { a.quer = 'senta'; a.act = 'descend'; a.u = 1; return; }                       // desce para catar bicho no chão
    passeia(w, a, ctx, alvo.no); espera(w, a, .8, 5);
  }
  function chegouAoChao(w, a, ctx) {
    a.inTree = false; a.h = 0; a.u = 0; const b = peDe(a.no); a.x = b.x; a.y = b.y; a.dir = 'down'; a.volta = false; a.wt = 0;
    const cova = a.quer === 'desenterra' && a.covas.find(c => c.no === a.no); a.goal = cova || pontoNoChao(w, a, ctx); a.act = 'walk'; if (!a.goal) paraCasa(a, false);
  }
  function paraCasa(a, foge) { a.volta = true; a.foge = foge; a.goal = peDe(a.no); a.act = foge ? 'run' : 'walk'; a.wt = 0; }
  function updateArboreo(w, a, dt, ctx) {
    const E = a.E, r = w.re, macaco = a.especie === 'macaco', dorme = !!ctx.night || !!ctx.rain, dpl = Math.hypot(a.x - ctx.px, a.y - ctx.py); a.clk += dt; a.cd -= dt; a.fome += dt / E.fome;
    a.al = clamp(a.al + (!macaco && a.act === 'sleep' ? -dt : dt), 0, 1);                        // o esquilo dorme no oco: some
    if (a.act !== 'jump' && a.inTree && !viva(w, a.no, ctx)) {                                   // derrubaram a árvore: pula para a mais próxima de pé
      let m = null, md = Infinity; for (const n of w.copas.values()) if (n.zone === a.zone && n !== a.no) { const d = Math.hypot(n.x - a.x, n.y - a.y); if (d < md && viva(w, n, ctx)) { md = d; m = n; } }
      a.rota = []; a.quer = ''; a.leva = false; if (m) { grita(w, a, 'alarme'); pula(w, a, m); } return;
    }
    const H = a.no.h;
    if (a.act === 'jump') {
      a.u = Math.min(1, a.u + dt / a.dur); a.x = lerp(a.de.x, a.no.x + a.bx, a.u); a.y = lerp(a.de.y, a.no.y, a.u); a.h = lerp(a.de.h, H, a.u) + Math.sin(Math.PI * a.u) * 26;
      if (a.u >= 1) { a.h = H; if (a.rota.length) espera(w, a, .08, .4); else espera(w, a, .4, 1.4); } return;
    }
    if (a.act === 'climb' || a.act === 'descend') {
      const sobe = a.act === 'climb'; if (!sobe && (dorme || dpl < E.foge * 1.2)) { a.act = 'climb'; a.foge = true; a.quer = ''; a.leva = false; return; }
      a.u = clamp(a.u + (sobe ? 1 : -1) * E.sobe * (a.foge ? 1.8 : 1) * dt / H, 0, 1); a.h = a.u * H; a.x = a.no.x + a.bx * a.u; a.y = a.no.y;
      if (sobe && a.u >= 1) { a.foge = false; espera(w, a, 1, 3); } else if (!sobe && a.u <= 0) chegouAoChao(w, a, ctx); return;
    }
    if (a.inTree) {
      if (dorme) { a.act = 'sleep'; a.rota = []; a.quer = ''; a.leva = false; return; }
      if (a.act === 'sleep') return espera(w, a, .5, 6);
      if (macaco && !a.young && dpl < E.foge && a.cd <= 0) { a.cd = 25; a.act = 'alerta'; a.t = 2.2; olha(a, ctx.px - a.x, ctx.py - a.y); grita(w, a, 'alarme'); return; }
      a.t -= dt; if (a.t > 0) return;
      if (a.act === 'derruba') { const c = a.no.fruta.acuri; c.fallen = Math.min(Q.maxFallen, c.fallen + 2); grita(w, a, 'derruba'); a.quer = 'quebra'; a.act = 'descend'; a.u = 1; return; }
      if (a.act === 'sit') { a.fome = 0; a.quer = ''; return espera(w, a, 1, 5); }
      if (a.rota.length) { const n = a.rota.shift(); if (viva(w, n, ctx)) return pula(w, a, n); a.rota = []; a.quer = ''; }
      return decide(w, a, ctx);
    }
    // ---- no chão
    let dp = Infinity; for (const p of predatorsOf(w, a.zone)) dp = Math.min(dp, Math.hypot(p.x - a.x, p.y - a.y));
    const susto = dpl < E.foge || dp < E.predador || (macaco && a.tropa.alarme > 0);
    if (susto && !(a.volta && a.foge)) { if (!macaco || a.tropa.alarme <= 0) grita(w, a, 'alarme'); if (macaco) a.tropa.alarme = 3; a.quer = ''; a.leva = false; paraCasa(a, true); }      // um grita, a tropa inteira sobe
    else if (dorme && !a.volta) paraCasa(a, false);
    if (a.act === 'walk' || a.act === 'run') {
      a.wt += dt; const g = a.goal; if (Math.hypot(g.x - a.x, g.y - a.y) > 6 && a.wt < 20 && andaChao(w, a, g, a.act === 'run' ? E.corre : E.anda, dt, ctx)) return;
      if (a.volta) { a.inTree = true; a.act = 'climb'; a.u = .001; a.h = .1; a.bx = 0; a.x = a.no.x; a.y = a.no.y; a.dir = 'up'; a.quer = ''; return; }
      if (a.quer === 'senta') { a.act = 'idle'; a.t = 5 + r() * 7; } else if (a.especie === 'esquilo') { a.act = 'dig'; a.t = 3; }
      else { const f = a.no.fruta; if (f && f.acuri) { if (f.acuri.fallen <= 0) return paraCasa(a, false); f.acuri.fallen--; } a.leva = true; a.act = 'crack'; a.t = E.golpe * (7 + Math.floor(r() * 5)); a.clk = 0; a.toc = 0; }
      a.dir = a.side; return;
    }
    a.t -= dt;
    if (a.act === 'crack') { const n = Math.floor(a.clk / E.golpe + .4); if (n > a.toc) { a.toc = n; grita(w, a, 'toc'); } if (a.t <= 0) { grita(w, a, 'quebra'); come(w, a); } return; }
    if (a.t > 0) return;
    if (a.act === 'dig') {
      if (a.quer === 'enterra') { a.covas.push({ no: a.no, x: a.x, y: a.y }); a.leva = false; grita(w, a, 'enterra'); paraCasa(a, false); }
      else if (a.quer === 'fuca') { if (r() < .5) come(w, a); else paraCasa(a, false); }
      else { const i = a.covas.findIndex(c => c.no === a.no); if (i >= 0) a.covas.splice(i, 1); come(w, a); } return;
    }
    if (a.act === 'sit') a.fome = 0; paraCasa(a, false);
  }
  function updateTropa(w, T, dt, ctx) {                                                          // a tropa muda de árvore de comida de tempos em tempos, ou quando o fruto acaba
    T.t -= dt; T.alarme = Math.max(0, T.alarme - dt); if (T.t > 0 && temFruto(T.alvo)) return; T.t = 45 + w.re() * 50;
    const chefe = T.membros[0], op = []; for (const n of w.copas.values()) if (n.zone === T.zone && n.fruta && n.fruta !== T.alvo && temFruto(n.fruta) && chaoLivre(w, chefe, peDe(n).x, peDe(n).y, ctx)) op.push([Math.hypot(n.x - chefe.x, n.y - chefe.y) * (n.fruta.tipo === 'inga' ? .7 : 1), n]);
    op.sort((a, b) => a[0] - b[0]); for (let k = 0; k < 3 && op.length; k++) { const n = op.splice(Math.floor(w.re() * Math.min(3, op.length)), 1)[0][1]; if (chefe.no === n || alcancaveis(w, chefe, ctx, m => m === n)) { T.alvo = n.fruta; return; } }
  }
  /* Que quadro mostrar (esquilo e macaco têm as mesmas linhas): a folha só tem o perfil direito, e `flip` manda espelhar. */
  function arboreoFrame(a) {
    const E = a.E, lado = a.dir === 'left' || a.dir === 'right', v = lado ? 'side' : a.dir, flip = lado ? a.dir === 'left' : false, fr = (row, fps, flip = false) => ({ row, frame: Math.floor(a.clk * fps + (a.act === 'crack' ? 0 : a.id)) % E.frames[row], flip });
    switch (a.act) {
      case 'walk': return fr('walk_' + v, E.fps.walk, flip);
      case 'run': case 'jump': return fr('run_' + v, E.fps.run, flip);
      case 'climb': return fr('climb', E.fps.walk);
      case 'descend': return fr('descend', E.fps.walk);
      case 'sit': return fr(v === 'side' ? 'sit_side' : 'sit_down', 2.5, flip);
      case 'sleep': return fr('sleep_side', .8, a.side === 'left');
      case 'dig': return fr('dig_side', 6, a.side === 'left');
      case 'crack': return fr('crack_side', E.frames.crack_side / E.golpe, a.side === 'left');
      default: return fr('idle_' + v, 1.6, flip);
    }
  }

  function update(w, dt, ctx) {
    dt = Math.min(dt, .1); w.time += dt;
    const active = !!ctx.day && !ctx.rain;
    for (const b of w.birds) updateBird(w, b, dt, ctx, active);
    for (const e of w.beetles) updateBeetle(w, e, dt, ctx, active);
    for (const a of w.acuri) { a.t += dt; if (a.t >= Q.regen) { a.t = 0; if (a.fallen < Q.maxFallen) a.fallen++; } }      // as acuris deixam cair fruto devagar
    for (const h of w.herds) updateHerd(w, h, dt, ctx);
    for (const p of w.panthers) updatePanther(w, p, dt, ctx);
    for (const h of w.cherds) updateCapyHerd(w, h, dt, ctx);
    for (const j of w.jacares) updateJacare(w, j, dt, ctx);
    for (const hp of w.harpies) updateHarpy(w, hp, dt, ctx);
    for (let i = w.sloths.length - 1; i >= 0; i--) {
      const s = w.sloths[i]; updateSloth(w, s, dt, ctx);
      if (s.act === 'dead' && s.deadT > SL.carcass) { w.sloths.splice(i, 1); w.slothQueue.push({ home: s.home, t: SL.respawn }); }      // a preguiça comida some; outra nasce depois
    }
    for (let i = w.slothQueue.length - 1; i >= 0; i--) {              // a repovoação: no galho de sempre, longe de quem olha
      const q = w.slothQueue[i]; q.t -= dt;
      if (q.t <= 0 && Math.hypot(q.home.foot.x - ctx.px, q.home.foot.y - ctx.py) > 380) { w.slothQueue.splice(i, 1); const s = newSloth(w, q.home, 'hang'); w.sloths.push(s); w.events.push({ t: 's', kind: 'squeak', x: s.x, y: s.y, h: s.h }); }
    }
    for (const k in w.frutas) { const f = w.frutas[k]; if (f.frutos < f.max && (f.t += dt) >= FRUTA_VOLTA) { f.t = 0; f.frutos++; } }      // jerivá e ingá: o fruto comido volta devagar
    for (const T of w.tropas) updateTropa(w, T, dt, ctx);
    for (const a of w.esquilos) updateArboreo(w, a, dt, ctx);
    for (const a of w.macacos) updateArboreo(w, a, dt, ctx);
    for (let i = w.carcasses.length - 1; i >= 0; i--) { const c = w.carcasses[i]; c.clk += dt; c.age += dt; if (c.age > P.carcass) w.carcasses.splice(i, 1); }      // a carcaça fica um tempo (a pantera come) e some
    for (const tr of w.trails) for (const a of tr.ants) {
      a.u += a.v * a.sp * dt;
      if (a.u >= tr.len) { a.u = tr.len; a.v = -1; a.carry = true; } else if (a.u <= 0) { a.u = 0; a.v = 1; a.carry = false; }
    }
  }
  /* ---------------- retrato (os DADOS do que há para desenhar: é o que o 3D lê) ----------------
     Um objeto por bicho, reaproveitado quadro a quadro, com `id` estável. x, y = px do mundo, no chão; alt = altura (px); dir: 0 baixo · 1 cima · 2 esquerda · 3 direita; ang = rumo em rad (só besouros; os demais, null);
     anim = nome do clipe do modelo; estado = a ação do comportamento (`act`); alfa = 0..1. Quem está invisível (na toca, longe) não entra. Quem lê não escreve.
     pouso = onde a ave está ou para onde voa ({ x, y, h, kind?, tx?, ty? }: o poleiro, a presa ou a carcaça; o 3D tira dele a altura da copa); na preguiça, o galho dela; no esquilo e no macaco, a árvore em que estão ou para onde pulam (null no chão); nos demais, null. */
  const DIRN = { down: 0, up: 1, left: 2, right: 3 };
  const ANIM = {          // ação do comportamento → clipe do modelo (a que falta aqui é 'idle')
    walk: 'walk', stalk: 'walk', climb: 'walk', descend: 'walk', run: 'run', chase: 'run', flee: 'run', lunge: 'run', eat: 'eat', drink: 'eat', graze: 'eat', kill: 'eat', sleep: 'sleep', dead: 'sleep', swim: 'swim', float: 'swim',
    jump: 'run', dig: 'eat', crack: 'crack', hang: 'hang', curl: 'hang', move: 'fly', hunt: 'fly', takeoff: 'fly', landing: 'fly', dive: 'strike', grab: 'strike',
  };
  const FICHAS = new WeakMap();
  function mostra(out, e, especie, alt, dir, anim, t, escala, estado, alfa) {
    let f = FICHAS.get(e); if (!f) FICHAS.set(e, f = { id: 'f' + e.id, especie, x: 0, y: 0, alt: 0, dir: 0, ang: null, anim: '', t: 0, escala: 1, estado: '', alfa: 1, pouso: null });
    f.x = e.x; f.y = e.y; f.alt = alt; f.dir = dir; f.anim = anim; f.t = t; f.escala = escala; f.estado = estado; f.alfa = alfa; out.push(f); return f;
  }
  const ato = (out, e, especie, anim, escala, alfa) => mostra(out, e, especie, e.h || 0, DIRN[e.dir] || 0, anim || ANIM[e.act] || 'idle', e.clk, escala, e.act, alfa);
  const harpyAlvo = hp => { switch (hp.act) { case 'hunt': case 'dive': case 'grab': return hp.target ? (hp.target.inTree || hp.target.h > 0 ? hp.target.home.galho : hp.target) : null; case 'descend': case 'eat': return hp.meal; default: return hp.perch || hp.to; } };
  function retrato(out, w) {
    for (const b of w.birds) if (b.al > 0) mostra(out, b, b.sp, b.h, b.dir > 0 ? 3 : 2, b.state === 'fly' ? 'fly' : b.anim === 'peck' ? 'eat' : 'idle', w.time + b.phase, 1, b.state === 'fly' ? 'fly' : b.anim, b.al).pouso = b.state === 'fly' ? b.to : b.perch;
    for (const e of w.beetles) if (e.al > 0) mostra(out, e, e.k, 0, Math.cos(e.ang) > 0 ? 3 : 2, e.state === 'walk' ? 'walk' : 'idle', e.leg, 1, e.state, e.al).ang = e.ang;
    for (const m of w.queixadas) ato(out, m, 'queixada', '', m.size, 1);
    for (const c of w.carcasses) ato(out, c, 'queixada', '', c.size, Math.min(1, (P.carcass - c.age) / 8));
    for (const p of w.panthers) if (p.al > 0) ato(out, p, 'pantera', '', 1, p.al);
    for (const m of w.capivaras) ato(out, m, 'capivara', '', m.size, 1);
    for (const j of w.jacares) ato(out, j, 'jacare', jacareFrame(j).water ? 'swim' : '', j.size, 1);
    for (const a of w.esquilos) if (a.al > 0) ato(out, a, 'esquilo', a.act === 'sit' ? 'sit' : '', a.size, a.al).pouso = a.inTree ? a.no : null;
    for (const a of w.macacos) ato(out, a, 'macaco', a.act === 'sit' ? 'sit' : '', a.size, 1).pouso = a.inTree ? a.no : null;
    for (const s of w.sloths) ato(out, s, 'preguica', '', 1, s.act === 'dead' ? Math.max(0, Math.min(1, (SL.carcass - s.deadT) / 10)) : 1).pouso = s.home.galho;
    for (const hp of w.harpies) ato(out, hp, 'harpia', hp.act === 'descend' ? 'glide' : '', 1, 1).pouso = harpyAlvo(hp);
    return out;
  }
  function retratoCenario(out, w) {          // o que é parado nas matas: adereços do brejo e formigueiros
    for (const lista of [w.decor, w.nests]) for (let i = 0; i < lista.length; i++) {
      const d = lista[i]; let f = FICHAS.get(d); if (!f) { const tipo = d.prop || 'formigueiro'; FICHAS.set(d, f = { id: tipo + ':m' + i, tipo, x: d.x, y: d.y, w: 0, h: 0 }); }
      out.push(f);
    }
    return out;
  }
  // as saúvas a menos de `raio` px do ponto: { x, y, ang, folha }. Objetos reaproveitados, como nos retratos
  function retratoFormigas(out, w, x, y, raio) {
    out.length = 0;
    for (const tr of w.trails) if (Math.hypot(tr.pts[0][0] - x, tr.pts[0][1] - y) < raio + tr.len) for (const a of tr.ants) {
      const p = antAt(tr, a); if (Math.hypot(p.x - x, p.y - y) > raio) continue; let f = FICHAS.get(a); if (!f) FICHAS.set(a, f = { x: 0, y: 0, ang: 0, folha: false }); f.x = p.x; f.y = p.y; f.ang = p.ang; f.folha = a.carry; out.push(f);
    }
    return out;
  }
  function drain(w) { const e = w.events; w.events = []; return e; }

  return { TS, BIRDS, BEETLES, AZTECA, ANT, QUEIXADA, Q, PANTERA, P, CAPIVARA, CP, JACARE, JA, JA_POOLS, BREJO, queixadaFrame, pantherFrame, capyFrame, jacareFrame, PREGUICA, SL, slothFrame, killSloth, HARPIA, HP, harpyFrame, ESQUILO, MACACO, FRUTA_VOLTA, arboreoFrame, create, update, drain, antAt, aztecaAt, retrato, retratoCenario, retratoFormigas };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Fauna;      // testes em Node: require('../fauna.js')
