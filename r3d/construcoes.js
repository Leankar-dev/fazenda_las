/* r3d/construcoes.js — casa, empório, poço, cercas, cochos e tudo o que o jogador compra para os recintos.
   ONDE cada coisa fica vem do quadro (`estruturas`: as constantes do jogo e o que está em S). Aqui só se diz QUAL modelo é e como ele preenche os tiles que barram o jogador. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { junta, juntaPorMaterial, SOMBRA_LOTE } from './junta.js';

const T = 1.1, ESMAECE = .25;

/* tipo do jogo → partes. Cada parte: [modelo, x, z, { sx, sy, sz, giro }], em metros a partir do centro dos tiles (+z = sul).
   'encaixa' no lugar das partes = um modelo só, esticado até tocar as bordas dos tiles. */
const encaixa = modelo => ({ encaixa: modelo }), monta = (...partes) => ({ partes }), enfeite = (modelo, o) => monta([modelo, 0, 0, o]);
export const PECAS = {
  // a frente da casa tem recuos (varanda, chaminé): os canteiros e os barris ocupam os vãos, que também barram o jogador
  casa: monta(['casa', 0, 0, { sx: 1.035 }], ['canteiro_alface', -2.72, 1.97, { sx: .94, sz: 1.5 }], ['canteiro_alface', 2.5, 2.4, { sx: 1.3, sz: .65 }], ...[1.95, 2.72, 3.46].map(x => ['barril', x, -2.36, { sx: .9, sz: .9 }])),
  emporio: monta(['emporio', 0, .02, { sz: 1.1 }]),
  placa: monta(['placa', 0, 0], ...[-1.45, -.75, 0, .75, 1.45].flatMap((x, i) => [[i % 2 ? 'flor' : 'trevo', x, .34], ['trevo', x, -.3]])),
  caixa_vendas: monta(['caixa_vendas', 0, .05, { sz: .72 }]),
  poco: monta(['poco', -.03, .05, { sx: 1.14, sz: 1.12 }]),
  galinheiro: monta(['galinheiro', 0, -.02, { sx: .95, sz: 1.05 }], ['ninho_galinha', -.62, .85], ['ninho_galinha', .62, .85]),
  doca: monta(['doca', 0, 0]),
  watering_trough: encaixa('cocho_agua'), feed_trough: encaixa('cocho_racao'), cocho_ovelha: encaixa('cocho_racao'), hay_bale: encaixa('fardo_feno'), feno_redondo: encaixa('rolo_feno'), salt_lick: encaixa('sal'),
  pig_feeder: encaixa('comedouro_porco'), la_bruta: encaixa('la_bruta'), oficina_anim: monta(['oficina', -.38, .04, { sx: .9, sz: 1.5 }], ['barril', 1.27, -.45]), coelheira: encaixa('coelheira'),
  bebedouro_coelho: monta(['fardo_feno', 0, .01, { sz: 1.3 }], ['bebedouro', 0, .34]),
  tigela_racao: monta(['tigela', -.27, -.16, { sx: 1.4, sz: 1.4 }], ['tigela', .27, -.16, { sx: 1.4, sz: 1.4 }], ['tigela', -.27, .24, { sx: 1.4, sz: 1.4 }], ['tigela', .27, .24, { sx: 1.4, sz: 1.4 }]),
  fardos_feno: enfeite('fardo_feno', { sx: .85, sz: .85 }), estacao_tosquia: enfeite('tosquia'), canteiro_alface: enfeite('canteiro_alface'), toca_coelho: enfeite('toca_coelho'), pasto_tufo: enfeite('capim'),
};
const SEMPRE = ['casa', 'emporio', 'placa', 'caixa_vendas', 'poco', 'galinheiro', 'doca', 'watering_trough', 'feed_trough', 'hay_bale', 'feno_redondo', 'salt_lick', 'pig_feeder', 'pasto_tufo'];      // existem em todo jogo: carregam antes de abrir

/* Quanto o modelo encolhe da borda dos tiles, em m. A colisão do jogador não é centrada no pé: vindo do norte ele para a 3 px da borda, do sul a 9, dos lados a 11.
   Com essas folgas, um corpo de ~48 cm de largura encosta sem entrar na parede. */
const FOLGA = { lado: .05, sul: .08, norte: .19 };
export function encaixe(c, w, h) {
  const prende = v => Math.max(.8, Math.min(1.5, v)), sx = prende((w * T - 2 * FOLGA.lado) / (c.x1 - c.x0)), sz = prende((h * T - FOLGA.sul - FOLGA.norte) / (c.z1 - c.z0));
  return { x: -(c.x0 + c.x1) / 2 * sx, z: (FOLGA.norte - FOLGA.sul) / 2 - (c.z0 + c.z1) / 2 * sz, sx, sy: 1, sz };
}
const FRENTE = { casa: 1 };      // a porta fica no fundo da varanda, 1,4 tile para dentro: daqui (z, em m) para a frente, o clique vale a fileira da frente, que é a da porta no jogo
export const modelosDe = tipo => { const p = PECAS[tipo]; return !p ? [] : p.encaixa ? [p.encaixa] : [...new Set(p.partes.map(q => q[0]))]; };

/* o chão que não é Y = 0: tábuas da doca e o primeiro degrau da casa. `e` = a estrutura (do quadro); devolve a altura em m */
const PISOS = { doca: [{ x: 0, z: 0, w: 4.4, h: 1.1, y: .265 }], casa: [{ x: .38, z: 3.0, w: 1.3, h: .5, y: .12 }] };
export function pisoEm(estruturas, x, y) {
  for (const e of estruturas) if (PISOS[e.tipo]) for (const p of PISOS[e.tipo]) if (Math.abs((x - e.x) * M - p.x) <= p.w / 2 && Math.abs((y - e.y) * M - p.z) <= p.h / 2) return p.y;
  return 0;
}

/* Cercas. O módulo vai de um mourão (x = -0,55) até o próximo: 1 tile. No jogo o mourão fica no CENTRO do tile e `liga` diz para onde sai a trava: 1 = leste, 2 = sul.
   Tile sem trava (canto, ponta, lado do portão) leva só o mourão. Devolve { modulos, postes } como listas de [x, z, giro, escalaY] em metros. */
export function planoCercas(cercas) {
  const modulos = [], postes = [];
  for (const c of cercas) {
    const x = c.x * M, z = c.y * M;
    if (c.liga & 1) modulos.push([x + T / 2, z, 0, 1]);
    if (c.liga & 2) modulos.push([x, z + T / 2, -Math.PI / 2, 1]);
    if (!c.liga || c.alto) postes.push([x, z, 0, c.alto ? 1.25 : 1]);
  }
  return { modulos, postes };
}
// só os triângulos inteiros dentro de x0..x1 (em m, já com a matriz do nó): separa o mourão da cerca e a folha do portão, que vêm num GLB único
export function recorta(geo, m4, x0, x1) {
  const P = geo.attributes.position, I = geo.index, v = new THREE.Vector3(), fica = [], dentro = i => { const x = v.fromBufferAttribute(P, i).applyMatrix4(m4).x; return x >= x0 && x <= x1; };
  for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (t.every(dentro)) fica.push(...t); }
  const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(fica); return g;
}

export async function criaConstrucoes(modelos) {
  const grupo = new THREE.Group(), pecas = new Map(), luzes = [], raio = new THREE.Raycaster(), lixo = []; let volta = 0, noite = -1, fechado = false, portao = null, cercas = null; const prontas = new Map();
  const cc = Object.fromEntries(await Promise.all(['madeira', 'arame', 'estacas'].map(async n => ['cerca_' + n, await modelos.carrega('cerca_' + n)])));
  await Promise.all(SEMPRE.flatMap(modelosDe).map(n => modelos.carrega(n)));

  /* ---- peças: um grupo por estrutura ---- */
  const lugar = new THREE.Matrix4(), eixoY = new THREE.Vector3(0, 1, 0), gira = new THREE.Quaternion();
  const poe = (l, modelo, x, z, { sx = 1, sy = 1, sz = 1, giro = 0 } = {}) => { lugar.compose(new THREE.Vector3(x, 0, z), gira.setFromAxisAngle(eixoY, giro), new THREE.Vector3(sx, sy, sz)); for (const p of modelo.malhas) l.push({ geo: p.geo, mat: p.mat, m4: lugar.clone().multiply(p.m4) }); };
  // as malhas de um tipo de peça, uma por material. Peças iguais dividem a geometria
  function malhasDaPeca(e) {
    const k = e.tipo + '|' + e.w + '|' + e.h; if (!prontas.has(k)) prontas.set(k, (async () => {
      const d = PECAS[e.tipo], l = []; if (d.encaixa) { const m = await modelos.carrega(d.encaixa), q = encaixe(m.corpo, e.w, e.h); poe(l, m, q.x, q.z, q); } else for (const [n, x, z, o] of d.partes) poe(l, await modelos.carrega(n), x, z, o);
      const r = juntaPorMaterial(l); for (const p of r) if (fechado) p.geo.dispose(); else lixo.push(p.geo); return r;
    })()); return prontas.get(k);
  }
  async function monta3d(p, e) {
    const g = new THREE.Group(), l = await malhasDaPeca(e);
    if (fechado || pecas.get(p.id) !== p) return;      // vendida, ou o 3D fechou, enquanto carregava
    for (const { geo, mat } of l) { const o = new THREE.Mesh(geo, mat); o.castShadow = recortada(mat); o.receiveShadow = true; o.matrixAutoUpdate = false; g.add(o); }
    g.position.set(e.x * M, 0, e.y * M); grupo.add(g); p.fixa = sombraVelha = true; g.updateMatrixWorld(true); p.grupo = g; p.caixa = new THREE.Box3().setFromObject(g);
    if (e.solido) { p.cobre = p.caixa.clone(); const fx = e.w * T / 2, fz = e.h * T / 2; p.cobre.min.x = g.position.x - fx; p.cobre.max.x = g.position.x + fx; p.cobre.min.z = g.position.z - fz; p.cobre.max.z = g.position.z + fz; }
    g.traverse(o => { if (o.isMesh && o.material.name === 'janela_luz' && !luzes.includes(o.material)) { luzes.push(o.material); noite = -1; } });
  }
  function nova(e) { const p = { id: e.id, e, grupo: null, caixa: null, cobre: null, alfa: 1, malhas: null, volta: 0 }; pecas.set(e.id, p); p.pronta = (e.tipo === 'portao_aprisco' ? montaPortao(p, e) : MIUDOS[e.tipo] ? montaMiudo(p, e) : monta3d(p, e)).catch(err => { if (!fechado) console.warn('3D: ' + e.tipo + ' não carregou', err); }); return p; }
  function tira(p) { pecas.delete(p.id); if (p.fixa) sombraVelha = true; if (p.malhas) for (const m of p.malhas) if (m.claro) m.claro.dispose(); if (p.grupo) grupo.remove(p.grupo); if (portao && portao.p === p) portao = null; }

  /* ---- a sombra de tudo o que não se mexe sai de UMA malha só (duas, com a dos panos, que têm dois lados): a passada de sombra não vê cor, e peça por peça eram ~100 desenhos por quadro.
     Folha recortada fica de fora: a sombra dela precisa da textura. ---- */
  const recortada = m => m.alphaTest > 0 || m.transparent; let sombraVelha = false, sombras = [];
  function refazSombra() {
    sombraVelha = false; for (const s of sombras) { grupo.remove(s); s.geometry.dispose(); s.dispose(); } sombras = []; const l = [[], []];
    for (const p of pecas.values()) if (p.fixa) for (const o of p.grupo.children) if (!recortada(o.material)) l[o.material.side === THREE.DoubleSide ? 1 : 0].push({ geo: o.geometry, m4: o.matrixWorld });
    l.forEach((ps, i) => { if (!ps.length) return; const s = new THREE.InstancedMesh(junta(ps, ['position']), sombraMat[i], 1); s.setMatrixAt(0, lugar.identity()); s.castShadow = true; s.customDepthMaterial = SOMBRA_LOTE; s.frustumCulled = false; s.count = 0; s.onBeforeShadow = () => { s.count = 1; }; s.onBeforeRender = () => { s.count = 0; }; s.raycast = () => { }; grupo.add(s); sombras.push(s); });      // existe só na passada de sombra
  }
  const sombraMat = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })]; lixo.push(...sombraMat);

  /* ---- o que não tem modelo: ovo, trufa e o monte de terra do tesouro ---- */
  const lisa = (cor, r) => { const m = new THREE.MeshStandardMaterial({ color: cor, roughness: r }); lixo.push(m); return m; }, bola = new THREE.SphereGeometry(1, 18, 12); lixo.push(bola);
  const casca = lisa(0xf3e4cf, .55), escura = lisa(0x3a261a, .95), terra = lisa(0x6b4527, 1), MIUDOS = { ovo: [casca, .032, .042, .032], trufa: [escura, .09, .075, .09], tesouro: [terra, .34, .16, .28] };
  async function montaMiudo(p, e) { const [m, x, y, z] = MIUDOS[e.tipo], o = new THREE.Mesh(bola, m); o.scale.set(x, y, z); o.position.set(e.x * M, e.tipo === 'tesouro' ? 0 : y * .9, e.y * M); o.castShadow = o.receiveShadow = true; grupo.add(o); p.grupo = o; }

  /* ---- o portão do aprisco: fecha a abertura de 2 tiles e gira a folha quando alguém chega perto ---- */
  async function montaPortao(p, e) {
    const m = await modelos.carrega('portao'); if (fechado || pecas.get(p.id) !== p) return;
    const g = new THREE.Group(), folha = new THREE.Group(), LARGO = 1.4, estica = new THREE.Matrix4().makeScale(LARGO, 1, 1), dobra = 1.02 * LARGO; folha.position.x = -dobra;
    for (const { geo, mat, m4 } of m.malhas) for (const [x0, x1, pai] of [[-9, -1.021, g], [1.021, 9, g], [-1.021, 1.021, folha]]) {
      const c = recorta(geo, m4, x0, x1); lixo.push(c); if (!c.index.count) continue;
      const o = new THREE.Mesh(c, mat); o.matrixAutoUpdate = false; o.matrix.copy(m4).premultiply(estica); if (pai === folha) o.matrix.premultiply(new THREE.Matrix4().makeTranslation(dobra, 0, 0)); o.castShadow = o.receiveShadow = true; pai.add(o);
    }
    g.add(folha); g.rotation.y = -Math.PI / 2; g.position.set(e.x * M, 0, (e.y - 32) * M); grupo.add(g); p.grupo = g; portao = { p, folha, x: e.x, y: e.y - 32 };      // a ficha é do tile de baixo da abertura: o meio dela fica meio tile acima
  }

  /* ---- cercas: um InstancedMesh por malha, um módulo por tile ---- */
  function montaCercas(lista) {
    cercas = new THREE.Group(); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), esc = new THREE.Vector3();
    const instancia = (geo, mat, m4, pts) => {
      if (!pts.length) return; const im = new THREE.InstancedMesh(geo, mat, pts.length); im.castShadow = im.receiveShadow = true; im.customDepthMaterial = SOMBRA_LOTE;
      pts.forEach(([x, z, a, sy], i) => im.setMatrixAt(i, m.compose(pos.set(x, 0, z), q.setFromAxisAngle(Y, a), esc.set(1, sy, 1)).multiply(m4))); im.computeBoundingSphere(); lixo.push(im); cercas.add(im);
    };
    for (const tipo in cc) {
      const { modulos, postes } = planoCercas(lista.filter(e => e.tipo === tipo));
      for (const { geo, mat, m4 } of cc[tipo].malhas) { instancia(geo, mat, m4, modulos); const p = recorta(geo, new THREE.Matrix4().makeTranslation(T / 2, 0, 0).multiply(m4), -.08, .08); lixo.push(p); if (p.index.count) instancia(p, mat, new THREE.Matrix4().makeTranslation(T / 2, 0, 0).multiply(m4), postes); }
    }
    grupo.add(cercas);
  }

  /* ---- esmaecimento: o que fica entre a câmera e o jogador vai a 25% ---- */
  const de = new THREE.Vector3(), dir = new THREE.Vector3(), toque = new THREE.Vector3(), linha = new THREE.Ray();
  const tapa = (p, cam, j) => p.cobre && [.35, 1, 1.6].some(h => { dir.set(j.x * M, h, j.y * M).sub(cam); const d = dir.length(); linha.set(cam, dir.divideScalar(d)); return linha.intersectBox(p.cobre, toque) && toque.distanceTo(cam) < d - .05; });
  function esmaece(p, alvo, dt) {
    if (p.alfa === alvo) return;
    p.alfa += (alvo - p.alfa) * (1 - Math.exp(-dt * 9)); if (Math.abs(alvo - p.alfa) < .01) p.alfa = alvo;
    if (!p.malhas) { p.malhas = []; p.grupo.traverse(o => { if (o.isMesh) p.malhas.push({ o, cheio: o.material, claro: null }); }); }
    for (const m of p.malhas) {
      if (p.alfa === 1) { m.o.material = m.cheio; continue; }
      if (!m.claro) { m.claro = m.cheio.clone(); m.claro.transparent = true; }      // o material é dividido com os outros clones: só esta cópia fica transparente
      m.claro.opacity = p.alfa; m.claro.emissiveIntensity = m.cheio.emissiveIntensity; m.o.material = m.claro;
    }
  }

  return {
    grupo, pecas,
    atualiza(q, dt, cam) {
      volta++; if (!cercas) montaCercas(q.estruturas);
      for (const e of q.estruturas) { if (!PECAS[e.tipo] && !MIUDOS[e.tipo] && e.tipo !== 'portao_aprisco') continue; (pecas.get(e.id) || nova(e)).volta = volta; }
      for (const p of pecas.values()) if (p.volta !== volta) tira(p); else if (p.cobre) esmaece(p, tapa(p, cam, q.jogador) ? ESMAECE : 1, dt);
      if (sombraVelha) refazSombra();
      if (q.noite !== noite) { noite = q.noite; for (const m of luzes) { m.emissive.set(0xffb45a); m.emissiveIntensity = noite * 1.6; } }
      if (portao) { const j = q.jogador, perto = Math.hypot(j.x - portao.x, j.y - portao.y) < 150; portao.folha.rotation.y += ((perto ? 1.45 : 0) - portao.folha.rotation.y) * (1 - Math.exp(-dt * 5)); }
    },
    /* O raio do clique bate numa construção antes do chão? Devolve o ponto em px (e a distância `d`, em m), trazido para dentro dos tiles dela: clicar no telhado do poço é clicar no poço, não no chão atrás dele.
       Peça esmaecida não conta: quem a atravessa com o olhar quer o que está atrás. */
    acerta(ray) {
      let melhor = null; raio.ray.copy(ray);
      for (const p of pecas.values()) {
        if (!p.cobre || p.alfa < .9 || !ray.intersectBox(p.caixa, toque)) continue;
        const h = raio.intersectObject(p.grupo, true)[0]; if (h && h.point.y > 0 && (!melhor || h.distance < melhor.d)) melhor = { d: h.distance, p, x: h.point.x / M, y: h.point.z / M };
      }
      if (!melhor) return null; const d = melhor.d; const { e } = melhor.p; if ((melhor.y - e.y) * M >= FRENTE[e.tipo]) melhor.y = Infinity;
      const fx = e.w * 32 - 1, fy = e.h * 32 - 1;
      return { x: Math.max(e.x - fx, Math.min(e.x + fx, melhor.x)), y: Math.max(e.y - fy, Math.min(e.y + fy, melhor.y)), d };
    },
    alturaDe(id) { const p = pecas.get(id); return !p || !p.grupo ? 0 : p.caixa ? Math.min(2.2, p.caixa.max.y) : .3; },
    async espera(q) { for (const e of q.estruturas) { const p = pecas.get(e.id); if (p) await p.pronta; } },
    descarta() { fechado = true; for (const p of [...pecas.values()]) tira(p); for (const s of sombras) { s.geometry.dispose(); s.dispose(); } for (const x of lixo) x.dispose(); },
  };
}
