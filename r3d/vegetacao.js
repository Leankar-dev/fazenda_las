/* r3d/vegetacao.js — árvores, fruteiras, pedras, tocos e mato, em lotes de InstancedMesh.
   É o maior custo de GPU do jogo (1200 árvores, quase uma por tile nas matas). O que segura a conta:
   · dois níveis: o modelo cheio perto da CÂMERA e o `_lod1` longe. Na faixa entre os dois, cada pixel é de um nível ou do outro (pontilhado), e a troca não "salta";
   · folhas em duas passadas: primeiro só a profundidade, depois a cor do que ficou na frente;
   · só entra no lote o que a câmera vê, refeito 8 vezes por segundo;
   · a sombra sai do modelo leve, também a das árvores próximas: ninguém nota, e a passada de sombra custa um quinto. No miolo da mata ela cairia noutra copa: só existe perto do jogador.
   E, para o jogador não sumir debaixo das copas, abre-se um furo em volta dele em tudo o que está entre ele e a câmera. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { SOMBRA_LOTE } from './junta.js';

export const FAIXA = 1, FOLGA = 1.6;      // metade da faixa pontilhada em que o nível troca (ONDE troca é da qualidade: uCorte), e a sobra da lista (o jogador montado anda 1,4 m entre duas listas), em m
const VEZES = 8, ALCANCE_SOMBRA = 23, SOMBRA_MIOLO = 11, TOMBO = .85;
export const sorte = (x, y, k = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };      // o mesmo tile dá sempre a mesma árvore

// a que distância o raio bate num cilindro em pé no chão (centro x, z; raio R; altura h, em m)? null = não bate
export function cilindro({ origin: o, direction: v }, cx, cz, R, h) {
  const a = v.x * v.x + v.z * v.z; if (!a) return null; const x = o.x - cx, z = o.z - cz, b = x * v.x + z * v.z, D = b * b - a * (x * x + z * z - R * R); if (D < 0) return null;
  const t0 = (-b - Math.sqrt(D)) / a, t1 = (-b + Math.sqrt(D)) / a, y0 = o.y + v.y * t0, y1 = o.y + v.y * t1; return t0 < 0 || y0 < 0 || y1 > h ? null : y0 > h ? (h - o.y) / v.y : t0;
}

/* ---- o que cada coisa do quadro vira: lista de { modelo, x, z (m, a partir do centro do tile), escala, giro, frutos } ---- */
const ARVORES = ['arvore_1', 'arvore_2', 'pinheiro'], IDADE = ['_muda', '_jovem', ''];
export const FRUTEIRAS = ['maca', 'laranja', 'pessego', 'limao'], COM_LOD = new Set([...ARVORES, 'acuri', 'embauba', 'jeriva', 'inga', ...FRUTEIRAS]);
const MATOS = [[['mato_3', 0, 0, 1.25], ['samambaia', .22, .18, .65]], [['mato_2', 0, 0, .6], ['mato_3', -.15, -.12, .95]], [['samambaia', 0, .05, 1], ['mato_3', .16, -.12, 1.05]]];
export function partesDe(f, cerrada = false) {
  const x = Math.floor(f.x / 64), y = Math.floor(f.y / 64), h = k => sorte(x, y, k), giro = h(2) * Math.PI * 2, um = (modelo, escala, extra) => ({ modelo, x: 0, z: 0, escala, giro, frutos: false, ...extra });
  if (f.tipo === 'pedra') return [um('pedra_' + (f.v % 3 + 1), .95 + .15 * h(1))];
  if (f.tipo === 'toco') return [um('toco', .72)];
  if (f.tipo === 'mato') return MATOS[f.v % 3].map(([modelo, dx, dz, e]) => um(modelo, e * (.9 + .2 * h(1)), { x: dx, z: dz }));
  if (FRUTEIRAS.includes(f.especie)) return [um(f.especie + IDADE[f.estagio], .95 + .1 * h(1), { frutos: f.fruto })];
  const nativa = f.especie !== 'arvore', e = (nativa ? .92 : cerrada ? .72 : .85) + .25 * h(1);      // no miolo da mata as copas são menores: as árvores ficam a 1,1 m uma da outra
  return [um(nativa ? f.especie : ARVORES[f.v % 3], e, { x: (h(3) - .5) * .3, z: (h(4) - .5) * .3, frutos: nativa && (f.especie === 'jeriva' || f.especie === 'inga' ? f.fruto : true) })];      // os cachos da acuri e da embaúba são dos bichos: sempre lá; os do jerivá e do ingazeiro acabam e voltam. As maçãs da arvore_2 não aparecem: não dá para colher
}

/* ---- o material das folhagens: vento, troca de nível e furo em volta do jogador ---- */
export const criaUniformes = () => ({ uCam: { value: new THREE.Vector3() }, uJog: { value: new THREE.Vector3() }, uFuro: { value: new THREE.Vector4(0, 0, 1, 0) }, uT: { value: 0 }, uVento: { value: 1 }, uCorte: { value: 13 }, uCapim: { value: 17 }, uCeu: { value: new THREE.Color(.42, .47, .52) }, uSolo: { value: new THREE.Color(.16, .15, .12) } });      // uFuro: centro (px), raio (px), distância do jogador à câmera
export function folhagem(mat, uni, { nivel = -1, vento = 0, furo = false, raio = false, passada = '' } = {}) {
  const base = { map: mat.map, side: mat.side }, m = passada === 'z' ? new THREE.MeshBasicMaterial({ ...base, alphaTest: mat.alphaTest, colorWrite: false }) : passada === 'cor' ? new THREE.MeshLambertMaterial({ ...base, color: mat.color, depthFunc: THREE.EqualDepth, depthWrite: false }) : mat.clone(), chave = [nivel, vento, furo, raio, passada].join();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPe; uniform vec3 uCam, uJog; uniform float uT, uVento, uCapim; varying vec4 vVeg; invariant gl_Position;').replace('#include <project_vertex>', `
      vec4 mvPosition = instanceMatrix * vec4(transformed, 1.);
      ${raio ? `mvPosition.xyz = mix(vec3(aPe.x, 0., aPe.y), mvPosition.xyz, 1. - smoothstep(uCapim - 4., uCapim, distance(aPe.xy, uJog.xz)));` : ''}
      ${vento ? `mvPosition.xz += (sin(uT * 1.6 + aPe.x * .35 + aPe.y * .5) + .4 * sin(uT * 3.7 + mvPosition.x * 1.7 + mvPosition.z)) * uVento * ${vento.toFixed(4)} * mvPosition.y * mvPosition.y * vec2(.87, .5);` : ''}
      vVeg = vec4(mvPosition.y, distance(vec3(aPe.x, 2.2, aPe.y), uCam), aPe.z, 0.);
      mvPosition = modelViewMatrix * mvPosition; vVeg.w = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uFuro; uniform vec3 uCeu, uSolo; uniform float uCorte; varying vec4 vVeg;');
    if (passada === 'cor') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += mix(uSolo, uCeu, dot(normal, viewMatrix[1].xyz) * .5 + .5) * diffuseColor.rgb + uCeu * .03;');      // o Lambert não lê o céu da cena: a luz ambiente entra aqui
    else s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float ponto = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      ${nivel >= 0 ? `if (smoothstep(uCorte - ${FAIXA.toFixed(1)}, uCorte + ${FAIXA.toFixed(1)}, vVeg.y) ${nivel ? '<=' : '>'} ponto) discard;` : ''}
      ${furo ? 'if ((1. - smoothstep(.72, 1., distance(gl_FragCoord.xy, uFuro.xy) / uFuro.z)) * smoothstep(.5, 1., vVeg.x) * step(vVeg.w, uFuro.w - .5) > ponto) discard;' : ''}`);
    if (raio) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .8 + .4 * vVeg.z;');
  };
  m.customProgramCacheKey = () => 'folhagem' + chave; return m;
}

/* Um InstancedMesh por malha do modelo, todos com as mesmas plantas. A geometria é uma cópia rasa: divide os vértices e só acrescenta `aPe` (pé da planta x, z, e um número ao acaso). */
export class Lote {
  constructor(malhas, mats, grupo, { sombra = false, antes = null } = {}) { Object.assign(this, { malhas, mats, grupo, sombra, antes, zs: [], cabe: 0, n: 0, ims: [], pe: null }); }
  garante(n) {
    if (n <= this.cabe) return; this.solta(); this.cabe = Math.ceil(n * 1.3) + 8; this.pe = new THREE.InstancedBufferAttribute(new Float32Array(this.cabe * 3), 3).setUsage(THREE.DynamicDrawUsage);      // sem dizer que a lista muda, regravá-la com a placa ainda usando a anterior PARA a fila da placa: um tranco a cada lista
    this.ims = this.malhas.map(({ geo }, i) => {
      const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.setAttribute('aPe', this.pe);
      const im = new THREE.InstancedMesh(g, this.mats[i], this.cabe); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; im.receiveShadow = !this.sombra; im.castShadow = this.sombra;      // o corte é por conta própria: o volume que o three calcula não acompanha as listas
      if (this.sombra && !(this.mats[i].alphaTest > 0)) im.customDepthMaterial = SOMBRA_LOTE;
      if (this.sombra) { im.onBeforeShadow = () => { im.count = this.n; }; im.onBeforeRender = () => { im.count = 0; }; }      // existe só na passada de sombra
      this.grupo.add(im); return im;
    });
    // a passada de profundidade: mesma geometria e mesmas matrizes, sem cor, antes de tudo. Depois cada pixel de folha é iluminado uma vez só, e não uma por folha empilhada
    if (this.antes) this.zs = this.ims.map((im, i) => { const z = new THREE.InstancedMesh(im.geometry, this.antes[i], 1); z.instanceMatrix = im.instanceMatrix; z.frustumCulled = false; z.count = 0; z.renderOrder = -1; this.grupo.add(z); return z; });
  }
  poe(m, x, z, s) { const n = this.n++; for (let i = 0; i < this.ims.length; i++) this.ims[i].setMatrixAt(n, T1.multiplyMatrices(m, this.malhas[i].m4)); this.pe.setXYZ(n, x, z, s); }
  fecha() { if (!this.pe) return; const manda = (a, k) => { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }; for (const im of this.ims) { if (!this.sombra) im.count = this.n; if (this.n) manda(im.instanceMatrix, 16); } for (const z of this.zs) z.count = this.n; if (this.n) manda(this.pe, 3); }
  solta() { for (const im of this.ims) { this.grupo.remove(im); im.geometry.dispose(); im.dispose(); } for (const z of this.zs) this.grupo.remove(z); this.ims = []; this.zs = []; this.cabe = 0; }
}
const T1 = new THREE.Matrix4();

export async function criaVegetacao(modelos, uni) {
  const grupo = new THREE.Group(), itens = new Map(), especies = new Map(), mats = [], quedas = [], fila = []; let volta = 0, falta = 0, matas = null, fechado = false; const porTile = new Map();
  const fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), eixo = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), esf = new THREE.Sphere();

  async function abre(nome) {
    const lod = COM_LOD.has(nome), [cheio, leve] = await Promise.all([modelos.carrega(nome), lod ? modelos.carrega(nome + '_lod1') : null]); if (fechado) return;
    const baixo = !lod, m = (l, o) => l.map(({ mat }) => { const c = folhagem(mat, uni, { vento: baixo ? 0 : .0016, furo: !baixo, ...o }); mats.push(c); return c; }), corpo = cheio.malhas.filter(p => p.no !== 'frutos'), lote = (l, nivel) => new Lote(l, m(l, { nivel, passada: lod ? 'cor' : '' }), grupo, { antes: lod ? m(l, { nivel, passada: 'z' }) : null }), frutos = cheio.malhas.filter(p => p.no === 'frutos'), s = (leve || cheio).malhas;
    const e = especies.get(nome); e.altura = cheio.corpo.altura; e.lod = lod; e.pomar = FRUTEIRAS.includes(nome);
    e.perto = lote(corpo, lod ? 0 : -1); e.longe = lod ? lote(leve.malhas, 1) : null;
    e.frutos = frutos.length ? new Lote(frutos, m(frutos, { nivel: e.pomar ? -1 : 0 }), grupo) : null; e.sombra = new Lote(s, s.map(p => p.mat), grupo, { sombra: true }); e.lotes = [e.perto, e.longe, e.frutos, e.sombra].filter(Boolean); falta = 0;
  }
  const especie = nome => { let e = especies.get(nome); if (!e) { especies.set(nome, e = { usos: 0, lotes: null, pronta: null }); e.pronta = abre(nome).catch(err => { if (!fechado) console.warn('3D: ' + nome + ' não carregou', err); }); } return e; };
  // o que existe em todo jogo carrega antes de abrir; se faltar, o jogo volta ao 2D
  const base = [...ARVORES, 'acuri', 'embauba', 'jeriva', 'inga', 'pedra_1', 'pedra_2', 'pedra_3', 'toco', 'mato_2', 'mato_3', 'samambaia']; await Promise.all(base.flatMap(n => COM_LOD.has(n) ? [n, n + '_lod1'] : [n]).map(n => modelos.carrega(n))); await Promise.all(base.map(n => especie(n).pronta));

  function item(f) {
    const chave = f.tipo ? '' : f.estagio + '|' + f.fruto; let t = itens.get(f.id); if (t && t.chave === chave) return t;
    if (t) for (const p of t.partes) p.e.usos--;
    const x = Math.floor(f.x / 64), y = Math.floor(f.y / 64); let viz = 0; if (f.especie === 'arvore') for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if ((i || j) && matas.has((x + i) + ',' + (y + j))) viz++;
    t = { f, chave, volta: 0, s: sorte(x, y, 9), arvore: !f.tipo, miolo: viz >= 7, partes: partesDe(f, viz >= 4).map(p => { const e = especie(p.modelo); e.usos++; return { ...p, e, x: f.x * M + p.x, z: f.y * M + p.z, m: null }; }) }; itens.set(f.id, t); return t;
  }
  function matriz(p, f) {
    if (p.m && !(f.treme > 0) && !(f.pulso < 1)) return p.m;
    const k = p.escala * (f.pulso < 1 ? .55 + .45 * Math.sin(f.pulso * Math.PI / 2) : 1); q4.setFromAxisAngle(Y, p.giro); if (f.treme > 0) q4.premultiply(q5.setFromAxisAngle(eixo.set(.6, 0, .8), Math.sin(f.treme * 80) * .035));
    const m = m4.compose(pos.set(p.x, 0, p.z), q4, esc.set(k, k, k)); if (f.treme > 0 || f.pulso < 1) return m; return p.m = m.clone();
  }
  // a árvore cortada: some do quadro num golpe, e aqui tomba para longe do jogador
  function tomba(t, j) {
    const p = t.partes[0], e = p.e, copia = (l, op) => { const n = new Lote(l.malhas, l.mats, grupo, op); n.garante(1); return n; }, lotes = [copia(e.perto, { antes: e.perto.antes }), copia(e.longe, { antes: e.longe.antes }), copia(e.sombra, { sombra: true })];      // os mesmos materiais da árvore em pé: a cor não muda no golpe
    const dx = p.x - j.x * M, dz = p.z - j.y * M, d = Math.hypot(dx, dz) || 1; quedas.push({ p, s: t.s, lotes, t: 0, eixo: new THREE.Vector3(dz / d, 0, -dx / d) });
  }

  let comSombra = true;
  function listas(q, cam, alvo, sol) {
    const lx = sol ? -sol.x / sol.y : .76, lz = sol ? -sol.z / sol.y : -.58, comp = Math.hypot(lx, lz);      // quanto a sombra anda no chão para cada metro de altura
    volta++; if (!matas) { matas = new Set(); for (const f of q.arvores) matas.add(Math.floor(f.x / 64) + ',' + Math.floor(f.y / 64)); }
    for (const l of [q.arvores, q.obstaculos]) for (const f of l) item(f).volta = volta;
    for (const [id, t] of itens) if (t.volta !== volta) { itens.delete(id); for (const p of t.partes) p.e.usos--; if (t.arvore && t.partes[0].e.lotes && Math.hypot(t.f.x - q.jogador.x, t.f.y - q.jogador.y) < 400) tomba(t, q.jogador); }
    for (const e of especies.values()) if (e.lotes) for (const l of e.lotes) { l.garante(e.usos); l.n = 0; }
    fr.setFromProjectionMatrix(m5.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const c = cam.position, CORTE = uni.uCorte.value, longe = Math.min(cam.far, 110);
    // da mais perto para a mais longe: a placa de vídeo descarta de graça o que já nasce tapado
    fila.length = 0; for (const { f, partes, s, miolo } of itens.values()) for (const p of partes) if (p.e.lotes) { p.f = f; p.s = s; p.miolo = miolo; p.d = Math.hypot(p.x - c.x, 2.2 - c.y, p.z - c.z); if (p.d < longe) fila.push(p); }
    fila.sort((a, b) => a.d - b.d);
    for (const p of fila) {
      const { e, f, s, d } = p, h = e.altura * p.escala, ds = Math.hypot(p.x - alvo.x, p.z - alvo.z);
      esf.center.set(p.x, h / 2, p.z); esf.radius = h * .62 + FOLGA; const ve = fr.intersectsSphere(esf);
      if (comSombra && ds < (p.miolo ? SOMBRA_MIOLO : ALCANCE_SOMBRA)) { let vs = ve; if (!vs) { esf.center.x += h * lx / 2; esf.center.z += h * lz / 2; esf.radius += h * comp / 2; vs = fr.intersectsSphere(esf); } if (vs) e.sombra.poe(matriz(p, f), p.x, p.z, s); }      // fora da tela, mas com a sombra dentro dela
      if (!ve) continue; const m = matriz(p, f);
      if (!e.lod) { if (d < 45) e.perto.poe(m, p.x, p.z, s); continue; }
      if (d < CORTE + FAIXA + FOLGA) e.perto.poe(m, p.x, p.z, s);
      if (p.frutos && e.frutos && d < (e.pomar ? 40 : CORTE + FAIXA)) e.frutos.poe(m, p.x, p.z, s);      // a fruta madura avisa que dá para colher: aparece de longe
      if (d > CORTE - FAIXA - FOLGA) e.longe.poe(m, p.x, p.z, s);
    }
    for (const e of especies.values()) if (e.lotes) for (const l of e.lotes) l.fecha();
  }

  return {
    grupo, itens, especies, quedas,
    ajusta(sombra) { comSombra = sombra; falta = 0; },      // o nível mudou: as listas saem de novo já no próximo quadro
    /* As malhas soltas de UMA planta, para o contorno: [{ geo, mat, m4 }]. Árvore da mata vai só com o tronco: o contorno da copa inteira seria um borrão na tela toda */
    soltas(id) {
      const t = itens.get(id); if (!t) return null; const l = [];
      for (const p of t.partes) if (p.e.lotes) for (const { geo, mat, m4: no } of p.e.perto.malhas) if (!t.arvore || p.e.pomar || !mat.alphaTest) l.push({ geo, mat, m4: new THREE.Matrix4().multiplyMatrices(matriz(p, t.f), no) });
      return l.length ? l : null;
    },
    alturaDe(id) { const t = itens.get(id), p = t && t.partes[0]; return p && p.e.lotes ? Math.min(2.6, p.e.altura * p.escala) : 0; },
    // a árvore em pé neste tile: { x, z, escala, giro, malhas (as do modelo leve) }, ou null (cortada, ou ainda carregando). O mesmo objeto enquanto for a mesma árvore
    arvoreEm(tx, ty) {
      const k = tx + ',' + ty; let t = porTile.get(k); if (t && itens.get(t.f.id) !== t) { porTile.delete(k); t = null; }
      if (!t) { for (const i of itens.values()) if (i.arvore && Math.floor(i.f.x / 64) === tx && Math.floor(i.f.y / 64) === ty) { t = i; porTile.set(k, i); break; } }
      const p = t && t.partes[0]; if (!p || !p.e.lotes) return null; p.malhas ||= (p.e.longe || p.e.perto).malhas; return p;
    },
    atualiza(q, dt, cam, alvo, sol) {      // sol = de onde vem a luz (Vector3)
      let vivo = false; for (const l of [q.arvores, q.obstaculos]) for (const f of l) if (f.treme > 0 || f.pulso < 1) { vivo = true; break; }
      if ((falta -= dt) <= 0 || vivo || (this.tremia && !vivo)) { falta = 1 / VEZES; listas(q, cam, alvo, sol); } this.tremia = vivo;
      for (let i = quedas.length - 1; i >= 0; i--) { const k = quedas[i]; k.t += dt; const u = Math.min(1, k.t / TOMBO), e = k.p.escala * (k.t > TOMBO ? Math.max(.001, 1 - (k.t - TOMBO) / .35) : 1);
        if (k.t > TOMBO + .35) { for (const l of k.lotes) l.solta(); quedas.splice(i, 1); continue; }
        m4.compose(pos.set(k.p.x, 0, k.p.z), q5.setFromAxisAngle(k.eixo, u * u * 1.5).multiply(q4.setFromAxisAngle(Y, k.p.giro)), esc.set(e, e, e)); for (const l of k.lotes) { l.n = 0; l.poe(m4, k.p.x, k.p.z, k.s); l.fecha(); } }
    },
    /* O clique bate num tronco, pedra ou mato perto do jogador antes do chão? Só o tronco conta: a copa taparia os tiles de trás. */
    acerta(ray, j) {
      let r = null;
      for (const { f, arvore } of itens.values()) {
        if (Math.abs(f.x - j.x) > 224 || Math.abs(f.y - j.y) > 224) continue; const R = arvore ? .32 : .42, h = arvore ? (f.estagio ? 1.5 : .9) : .45;
        const d = cilindro(ray, f.x * M, f.y * M, R, h); if (d !== null && (!r || d < r.d)) r = { x: f.x, y: f.y, d };
      }
      return r;
    },
    descarta() { fechado = true; for (const k of quedas) for (const l of k.lotes) l.solta(); for (const e of especies.values()) if (e.lotes) for (const l of e.lotes) l.solta(); for (const m of mats) m.dispose(); },
  };
}
