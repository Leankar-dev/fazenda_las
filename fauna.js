'use strict';
/* ============================================================
   fauna.js  -  a VIDA MIÚDA das matas: pássaros, besouros e formigas (mais a formiga Azteca que mora na embaúba)
   Este módulo é só DADOS e LÓGICA (sem DOM, sem desenho): o game.js desenha (via art.js) e liga o som; os testes (tests/fauna.test.js) conferem em Node.

   POR QUE EXISTE: a mata é um ECOSSISTEMA. A embaúba e a acuri dão fruto (floresta.js: ARVORES/DEPENDENTES); quem come, quem mora nelas e quem passa por baixo está aqui, para que os bichos grandes que
   virão (preguiça, queixada, onça...) encontrem a teia já montada. Cada pássaro sabe de que árvore gosta (`prefer`) e o que come (`eats`); cada perch guarda a árvore (`tx`, `ty`).

   NADA disto vai para o save (é só vida de ambiente, recriada igual a cada partida: `create` é determinístico). Coordenadas em PIXELS do mundo (1 tile = 64 px; y negativo = mata norte), como o resto do jogo.
     • BIRDS ...... 7 espécies (tucano-toco, arara-azul, arara-vermelha, bem-te-vi, sabiá-laranjeira, sanhaço-cinzento, tiê-sangue). Ficam EMPOLEIRADOS nas copas (embaúba, acuri, árvore comum que dá para a
                     trilha) ou no chão da clareira/trilha, mudam de poleiro de vez em quando, fogem de quem chega perto (o bando inteiro) e só aparecem de dia sem chuva.
     • BEETLES ..... rola-bosta (empurra a bolinha), besouro-rinoceronte, besouro-esmeralda e joaninha: andam e param pelo chão da mata, desviam de tronco e correm de quem chega perto.
     • TRAILS ...... trilhas de formigas-saúva (uma fila de formigas indo ao tronco e voltando com um pedaço de folha), cada uma saindo de um FORMIGUEIRO. A saúva não sobe na embaúba: ali manda a Azteca.
     • AZTECA ...... as formigas do tronco da embaúba: `aztecaAt` dá a posição (fração do tronco, sentido) de cada uma num instante.
     • QUEIXADAS ... um BANDO de 6 (4 adultos e 2 filhotes) em cada clareira dos queixadas (floresta.js: habitat 'queixada'). Calmos: andam juntos, fuçam e COMEM o fruto caído das acuris (cada acuri
                     tem `fallen`, que se repõe devagar: é a dependência do ecossistema, Floresta.DEPENDENTES.acuri.queixada); com o jogador a < 300 px ficam em ALERTA (encaram e estalam os dentes: a
                     sentinela usa o quadro de "ataque"); a < 165 px o bando todo FOGE (corre) para o canto mais longe da clareira; de noite DORMEM deitados. O sprite é assets/animais/queixada/sheet.png.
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
  /* O comportamento do bando (px, px/s, s). */
  const Q = { size: 6, young: 2, walk: 24, run: 108, alert: 300, flee: 165, safe: 400, patience: 9, leash: 3 * TS, rest: 20.5 * 60, regen: 22, maxFallen: 4 };
  const dirOf = (a, cur) => {                                        // direção do sprite para um ângulo, com histerese (não pisca entre 'right' e 'down' andando na diagonal)
    const c = Math.cos(a), s = Math.sin(a), side = cur === 'left' || cur === 'right';
    if (side ? Math.abs(s) > Math.abs(c) * 1.35 : Math.abs(c) > Math.abs(s) * 1.35) return Math.abs(c) > Math.abs(s) ? (c > 0 ? 'right' : 'left') : (s > 0 ? 'down' : 'up');
    return side ? (c > 0 ? 'right' : 'left') : (s > 0 ? 'down' : 'up');
  };
  /* Que quadro do sprite sheet mostrar para um queixada (a ação vem do comportamento): deitado dormindo = último quadro do 'die'; comendo = parado (o jogo balança a cabeça por cima). */
  function queixadaFrame(m) {
    if (m.act === 'sleep') return { row: 'die_' + m.side, frame: QUEIXADA.lying };
    const act = m.act === 'eat' ? 'idle' : m.act;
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
    for (const list of [L.trees, L.acuris, L.embaubas]) for (const [x, y] of list) occ.add(x + ',' + y);
    const isOcc = (x, y) => occ.has(x + ',' + y);
    const rectDist = (rc, x, y) => Math.max(rc.x - x, 0, x - (rc.x + rc.w - 1)) + Math.max(rc.y - y, 0, y - (rc.y + rc.h - 1));      // "distância" Manhattan até um retângulo (0 = dentro)
    const nearOpen = (x, y, d) => F.TRAILS.some(t => rectDist(t, x, y) <= d) || F.CLEARINGS.some(c => rectDist(c, x, y) <= d);
    const w = { F, r, time: 0, solid: (tx, ty) => isOcc(tx, ty), perch: { norte: {}, sul: {} }, birds: [], beetles: [], trails: [], nests: [], embaubas: [], acuri: [], herds: [], queixadas: [], events: [], callCd: 0 };
    for (const z of ['norte', 'sul']) for (const k of ['embauba', 'acuri', 'arvore', 'chao']) w.perch[z][k] = [];

    // ---- poleiros: a copa das árvores que dão para a trilha/clareira (e cuja frente está livre, para o bicho aparecer), todas as acuris e embaúbas, e o chão aberto
    const addPerch = (kind, x, y, h, px, py) => { const zone = F.zoneAt(x, y); if (zone) w.perch[zone][kind].push({ kind, zone, tx: x, ty: y, x: px, y: py, h, taken: null }); };
    for (const [x, y] of L.trees) if (!F.isBorder(x, y) && nearOpen(x, y, 3) && F.inWild(x, y + 1) && !isOcc(x, y + 1)) addPerch('arvore', x, y, 104 + r() * 22, x * TS + 32 + (r() - .5) * 44, (y + 1) * TS + 4);
    for (const [x, y] of L.acuris) for (const dx of [-20, 20]) addPerch('acuri', x, y, 152 + r() * 10, x * TS + 32 + dx, (y + 1) * TS + 4);
    for (const [x, y] of L.embaubas) { for (const dx of [-24, 6, 26]) addPerch('embauba', x, y, 168 + r() * 24, x * TS + 32 + dx, (y + 1) * TS + 4); w.embaubas.push({ x, y, seed: x * 31 + y * 17 }); }
    for (let y = F.MINY; y <= F.MAXY; y++) for (let x = 1; x < F.MW - 1; x++) if (F.inWild(x, y) && !isOcc(x, y) && (F.kindAt(x, y) === 'clareira' || F.kindAt(x, y) === 'trilha') && r() < .5) addPerch('chao', x, y, 0, x * TS + 14 + r() * 36, y * TS + 20 + r() * 34);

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
      do { x = 2 + Math.floor(r() * (F.MW - 4)); y = Z.y + 1 + Math.floor(r() * (Z.h - 2)); tries++; } while (tries < 200 && (isOcc(x, y) || F.isBorder(x, y) || !nearOpen(x, y, 4)));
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
        const m = { id: id++, herd: h, young: k >= Q.size - Q.young, size: k >= Q.size - Q.young ? .78 : 1, x, y, ang: r() * 6.28, dir: ['right', 'left', 'down', 'up'][Math.floor(r() * 4)], side: r() < .5 ? 'left' : 'right', act: 'idle', t: 1 + r() * 4, clk: r() * 9, turn: r() < .5 ? 1 : -1, sp: .9 + r() * .2, goal: null, food: null, bed: { x: bed[0], y: bed[1] }, guard: false, eatT: 0 };
        m.side = m.dir === 'left' || m.dir === 'right' ? m.dir : m.side; h.members.push(m); w.queixadas.push(m);
      }
    }

    // ---- formigueiros e as trilhas das saúvas: saem do formigueiro e vão até o pé de uma árvore (nunca embaúba), em linha reta livre de tronco
    const clear = (ax, ay, bx, by, tx, ty) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (let i = 0; i <= n; i++) { const t = i / n, cx = Math.floor(lerp(ax, bx, t) / TS), cy = Math.floor(lerp(ay, by, t) / TS); if (isOcc(cx, cy) && !(cx === tx && cy === ty)) return false; } return true; };
    const wild = L.trees.filter(([x, y]) => !F.isBorder(x, y));
    for (const z of ['norte', 'sul']) {
      const Z = F.ZONES[z]; let made = 0, tries = 0;
      while (made < ANT.nests && tries++ < 600) {
        const x = 2 + Math.floor(r() * (F.MW - 4)), y = Z.y + 2 + Math.floor(r() * (Z.h - 4));
        if (F.kindAt(x, y) !== 'mata' || isOcc(x, y) || !nearOpen(x, y, 5) || w.nests.some(n => Math.hypot(n.x - x * TS, n.y - y * TS) < 9 * TS)) continue;
        const nx = x * TS + 20 + r() * 24, ny = y * TS + 26 + r() * 20, targets = [];
        for (const [tx, ty] of wild) { const d = Math.hypot(tx * TS + 32 - nx, (ty + 1) * TS - ny); if (d > 150 && d < 440 && !isOcc(tx, ty + 1) && clear(nx, ny, tx * TS + 32, (ty + 1) * TS + 2, tx, ty)) targets.push([tx, ty]); }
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
    return w;
  }

  /* ---------- poleiros ---------- */
  function pickAny(w, zone, prefer) {
    for (let k = 0; k < 12; k++) { const arr = w.perch[zone][prefer[Math.floor(w.r() * prefer.length)]]; if (arr.length) { const p = arr[Math.floor(w.r() * arr.length)]; if (!p.taken) return p; } }
    for (const kind of ['arvore', 'chao', 'embauba', 'acuri']) { const p = w.perch[zone][kind].find(q => !q.taken); if (p) return p; }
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
      const arr = zone[k < 16 ? S.prefer[Math.floor(w.r() * S.prefer.length)] : ['arvore', 'chao', 'embauba', 'acuri'][k & 3]];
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
      const dx = b.x - ctx.px, dy = b.y - ctx.py;
      if (b.flush >= 0) { b.flush -= dt; if (b.flush < 0) { startle(w, b, ctx); b.flush = -1; return; } }
      else if (b.al > .4 && dx * dx + dy * dy < S.flee * S.flee) { startle(w, b, ctx); return; }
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
    if (F.inWild(tx, ty) && F.zoneAt(tx, ty) === e.zone && !F.isBorder(tx, ty) && !(ctx.blocked || w.solid)(tx, ty)) { e.x = nx; e.y = ny; }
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
  function startFlee(w, h, ctx) {                                    // o canto da clareira (ou da mata em volta) mais longe do jogador, que o bando consiga pisar
    let best = null, bd = -1;
    for (let k = 0; k < 24; k++) {
      const x = h.rect.x0 + (.1 + w.r() * .8) * (h.rect.x1 - h.rect.x0), y = h.rect.y0 + (.1 + w.r() * .8) * (h.rect.y1 - h.rect.y0), d = Math.hypot(x - ctx.px, y - ctx.py);
      if (d > bd && canStand(w, h, x, y, ctx)) { bd = d; best = { x, y }; }
    }
    h.refuge = best || h.home; h.fleeT = 3;
    w.events.push({ t: 'q', kind: 'squeal', x: h.members[0].x, y: h.members[0].y });
  }
  function updateHerd(w, h, dt, ctx) {
    let dmin = Infinity, near = [];
    for (const m of h.members) { const d = Math.hypot(m.x - ctx.px, m.y - ctx.py); if (d < dmin) dmin = d; near.push([d, m]); }
    h.cd -= dt; h.callCd -= dt;
    let want;                                                        // o humor do bando: a noite dorme; o jogador perto assusta; um pouco mais longe põe em alerta (por um tempo: depois o bando se acostuma)
    if (ctx.night) want = dmin < Q.flee * .6 ? 'flee' : 'sleep';
    else if (dmin < Q.flee) want = 'flee';
    else if (h.mood === 'flee' && (h.fleeT > 0 || dmin < Q.safe)) want = 'flee';
    else if (dmin < Q.alert && h.alertT < Q.patience && h.cd <= 0) want = 'alert';
    else want = 'calm';
    if (dmin > Q.alert * 1.4) h.alertT = 0;
    if (want !== h.mood) {
      const was = h.mood; h.mood = want;
      if (want === 'flee' && (was !== 'flee')) startFlee(w, h, ctx);
      else if (want === 'alert') { h.alertT = 0; near.sort((a, b) => a[0] - b[0]); let g = 0; near.forEach(([, m]) => { m.guard = !m.young && g++ < 2; }); w.events.push({ t: 'q', kind: 'clack', x: near[0][1].x, y: near[0][1].y }); }
      else if (want === 'calm') { h.cd = was === 'flee' ? 5 : 0; for (const m of h.members) { m.guard = false; m.act = 'idle'; m.t = .5 + w.r() * 2; m.goal = null; m.food = null; } }
      else if (want === 'sleep') for (const m of h.members) { m.guard = false; m.act = 'walk'; m.goal = m.bed; m.food = null; m.t = 14; }
    }
    if (h.mood === 'alert') h.alertT += dt;
    if (h.mood === 'flee') h.fleeT -= dt;
    if (h.mood === 'calm' && h.callCd <= 0) { h.callCd = 12 + w.r() * 20; const m = h.members[Math.floor(w.r() * h.members.length)]; w.events.push({ t: 'q', kind: 'grunt', x: m.x, y: m.y }); }
    let cx = 0, cy = 0; for (const m of h.members) { cx += m.x; cy += m.y; } cx /= h.members.length; cy /= h.members.length;
    for (const m of h.members) {
      m.clk += dt;
      if (h.mood === 'flee') {
        const gx = h.refuge.x + (m.id % 3 - 1) * 26, gy = h.refuge.y + (m.id % 2 ? 18 : -18);
        if (Math.hypot(gx - m.x, gy - m.y) > 22 && stepTo(w, h, m, gx, gy, Q.run * m.sp, dt, ctx)) m.act = 'run';
        else { m.act = 'idle'; faceTo(m, ctx.px, ctx.py); }
      } else if (h.mood === 'alert') {
        m.act = m.guard ? 'attack' : 'idle'; faceTo(m, ctx.px, ctx.py);
      } else if (h.mood === 'sleep') {
        if (m.act !== 'sleep') { m.t -= dt; if (m.t > 0 && Math.hypot(m.bed.x - m.x, m.bed.y - m.y) > 10 && stepTo(w, h, m, m.bed.x, m.bed.y, Q.walk * 1.4 * m.sp, dt, ctx)) m.act = 'walk'; else { m.act = 'sleep'; m.t = 0; } }
      } else {
        m.t -= dt;
        if (m.act === 'walk') {
          const g = m.goal;
          if (!g || Math.hypot(g.x - m.x, g.y - m.y) < 10 || !stepTo(w, h, m, g.x, g.y, Q.walk * m.sp, dt, ctx)) {
            if (m.food && g && Math.hypot(g.x - m.x, g.y - m.y) < 40 && m.food.fallen > 0) { m.food.fallen--; m.act = 'eat'; m.eatT = 0; m.t = 5 + w.r() * 4; faceTo(m, m.food.x * TS + 32, (m.food.y + 1) * TS - 8); w.events.push({ t: 'q', kind: 'eat', x: m.x, y: m.y }); }
            else { m.act = 'idle'; m.t = 1.5 + w.r() * 3; m.food = null; }
            m.goal = null;
          }
        } else if (m.act === 'eat') {
          m.eatT += dt; if (m.eatT > 1.3) { m.eatT = 0; w.events.push({ t: 'q', kind: 'eat', x: m.x, y: m.y }); }
          if (m.t <= 0) { m.act = 'idle'; m.t = 1 + w.r() * 2; m.food = null; }
        } else if (m.t <= 0) {                                       // parado: escolhe o que fazer
          const q = w.r(), far = Math.hypot(cx - m.x, cy - m.y) > 220;
          if (far) { m.goal = { x: cx + (w.r() - .5) * 90, y: cy + (w.r() - .5) * 60 }; m.act = 'walk'; }
          else if (q < .4 && pickFood(w, h, m, ctx)) m.act = 'walk';
          else if (q < .8) { m.goal = { x: cx + (w.r() - .5) * 220, y: cy + (w.r() - .5) * 120 }; m.act = 'walk'; }
          else m.t = 2 + w.r() * 4;
          if (m.act === 'walk' && m.goal && !canStand(w, h, m.goal.x, m.goal.y, ctx)) { m.act = 'idle'; m.t = 1; m.goal = null; }
        }
      }
      if (m.act === 'walk' || m.act === 'run') separate(w, h, m, ctx);
    }
  }

  function update(w, dt, ctx) {
    dt = Math.min(dt, .1); w.time += dt;
    const active = !!ctx.day && !ctx.rain;
    for (const b of w.birds) updateBird(w, b, dt, ctx, active);
    for (const e of w.beetles) updateBeetle(w, e, dt, ctx, active);
    for (const a of w.acuri) { a.t += dt; if (a.t >= Q.regen) { a.t = 0; if (a.fallen < Q.maxFallen) a.fallen++; } }      // as acuris deixam cair fruto devagar
    for (const h of w.herds) updateHerd(w, h, dt, ctx);
    for (const tr of w.trails) for (const a of tr.ants) {
      a.u += a.v * a.sp * dt;
      if (a.u >= tr.len) { a.u = tr.len; a.v = -1; a.carry = true; } else if (a.u <= 0) { a.u = 0; a.v = 1; a.carry = false; }
    }
  }
  function drain(w) { const e = w.events; w.events = []; return e; }

  return { TS, BIRDS, BEETLES, AZTECA, ANT, QUEIXADA, Q, queixadaFrame, create, update, drain, antAt, aztecaAt };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Fauna;      // testes em Node: require('../fauna.js')
