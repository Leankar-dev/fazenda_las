/* r3d/mata.js — a vida das matas: que tamanho, altura e pose tem cada bicho, ave e inseto. Os corpos são de bichos.js (o mesmo conjunto reaproveitado da fazenda); aqui fica só o que é da mata.
   ALTURA: no 2D ela é um deslocamento em px na tela, com copas de 1,6 a 3,3 m; no 3D as copas têm de 3 a 7 m. `f.pouso` diz onde o bicho está ou para onde vai: a diferença entre a altura do jogo e a da
   copa DE VERDADE é somada aos poucos, pela distância que falta. Quem decide aonde ir, quando pousar e quem pega quem é a fauna.js. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

const ave = (escala, extra) => ({ ave: true, escala, alcance: 42, ...extra }), miuda = extra => ave(1.45, { alcance: 34, ...extra }), VOO = { hunt: 'glide', move: 'fly', takeoff: 'fly', landing: 'fly', descend: 'fly', dive: 'strike', grab: 'strike', eat: 'eat', sleep: 'sleep' };
/* `afunda` = quanto o corpo desce ao nadar (a água da mata é uma lâmina no chão: o que fica abaixo dela o chão tapa); `alcance` = de quão longe se desenha, em m. As aves miúdas são um pouco maiores que as de verdade: com 20 cm, seriam um ponto na tela. */
export const ESPECIES_MATA = {
  queixada: { escala: 1, alcance: 55 }, pantera: { escala: 1, alcance: 55, olhos: 0xd8ff7a }, capivara: { escala: .95, alcance: 55, afunda: .4 }, jacare: { escala: .95, alcance: 55, afunda: .19, olhos: 0xffb060 }, preguica: { escala: 1.15, alcance: 50 },
  esquilo: { escala: 1.4, alcance: 26 }, macaco: { escala: 1.15, alcance: 40 },
  harpia: ave(1.05, { alcance: 60, clipe: f => VOO[f.estado] || 'idle' }), tucano: ave(1.3), arara_azul: ave(1.2), arara_vermelha: ave(1.2), bem_te_vi: miuda(), sabia: miuda(), sanhaco: miuda(), tie: miuda(), martim_pescador: miuda({ escala: 1.25 }),
  passaro: miuda({ modelo: 'sabia', sobe: 4.7 }),      // os que só passam: por cima das copas, não através da casa
};
/* Nos clipes de voo dos modelos, as pernas giram demais e as patas passam por cima do dorso. Aqui a coxa volta o que sobrou, e elas ficam recolhidas sob o corpo. */
export function baixaPatas(clipes, angulo = -1.2) {
  const g = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angulo), t = new THREE.Quaternion();
  for (const c of clipes) if (c.name === 'fly' || c.name === 'glide') for (const k of c.tracks) if (/^coxa[DE]\.quaternion$/.test(k.name)) { k.values = k.values.slice(); for (let i = 0; i < k.values.length; i += 4) t.fromArray(k.values, i).multiply(g).toArray(k.values, i); }
  return clipes;
}
export const GALHO = 2.7, CACA = 4.6, TRONCO = .17;      // altura do galho da preguiça; quanto a harpia sobe além da altura do jogo ao caçar (fica acima das copas); raio do tronco da embaúba. Em m
const PERTO_INSETO = 9, PERTO_BORBOLETA = 14, CORES = { '#ffb347': 'borboleta_laranja', '#7fc8ff': 'borboleta_azul', '#ff9ad5': 'borboleta_laranja', '#ffe66d': 'borboleta_amarela', '#c9a0ff': 'borboleta_azul' };
const suave = t => t * t * (3 - 2 * t), prende = (v, a, b) => Math.max(a, Math.min(b, v)), giraAte = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, noGalho = f => /^(hang|curl|climb|descend)$/.test(f.estado);

/* vegetacao: { arvoreEm(tx, ty) → { modelo, x, z, escala, giro, malhas } | null }; poleiros: os da beira d'água [{ x, y, h }] */
export function criaMata(modelos, vegetacao, poleiros = []) {
  const grupo = new THREE.Group(), lixo = [], raio = new THREE.Raycaster(), alvo = new THREE.Vector3(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), EU = new THREE.Euler(0, 0, 0, 'YXZ'), BAIXO = new THREE.Vector3(0, -1, 0), copas = new Map(), galhos = new Map(); let fim = false, noite = -1;
  const madeira = new THREE.MeshStandardMaterial({ color: 0x8a7f6e, roughness: .95 }), vara = new THREE.CylinderGeometry(.035, .06, 1, 7).translate(0, .5, 0); lixo.push(madeira, vara);

  // onde a ave pousa numa árvore: um raio de cima para baixo na copa do modelo, no lugar do poleiro; sem folha ali, mais para dentro. Guardado por poleiro; a árvore cortada vira chão
  function copa(P) {
    const t = vegetacao.arvoreEm(P.tx, P.ty); if (!t) return null; let c = copas.get(P); if (c && c.t === t) return c.p;
    m5.compose(p.set(t.x, 0, t.z), q.setFromAxisAngle(Y, t.giro), e.setScalar(t.escala)); const malhas = t.malhas.map(({ geo, m4: m }) => { const o = new THREE.Mesh(geo, COPA); o.matrixWorld.multiplyMatrices(m5, m); return o; }); let r = null;
    for (const k of [0, .3, .55, .8, 1]) { raio.set(p.set(P.x * M + (t.x - P.x * M) * k, 30, P.y * M + (t.z - P.y * M) * k), BAIXO); const h = raio.intersectObjects(malhas, false)[0]; if (h && h.point.y > 1.5) { r = h.point.clone(); r.y -= .04; break; } }
    copas.set(P, { t, p: r }); return r;
  }
  // o galho da preguiça: o modelo da embaúba só tem ramos no alto, e no jogo ela fica embaixo da copa. Um ramo por árvore, para um lado sempre igual
  function galho(P) {
    const t = vegetacao.arvoreEm(P.tx, P.ty); let g = galhos.get(P); if (!g) { const o = new THREE.Mesh(vara, madeira); o.castShadow = o.receiveShadow = true; grupo.add(o); galhos.set(P, g = { o, lado: P.tx % 2 ? 1 : -1, x: 0, z: 0 }); }
    g.x = t ? t.x : (P.tx + .5) * 64 * M; g.z = t ? t.z : (P.ty + .5) * 64 * M; g.o.visible = !!t; g.o.position.set(g.x, GALHO - .03, g.z); g.o.rotation.z = -g.lado * 1.5; g.o.scale.set(1, 1.35, 1); return g;
  }
  const lugar = (P, s) => {      // o quanto falta somar à posição do jogo quando a ave está pousada em P
    s.set(0, 0, 0); if (!P || !P.kind || P.kind === 'chao' || P.kind === 'margem') return s;
    const c = copa(P); return c ? s.set(c.x - P.x * M, c.y - P.h * M, c.z - P.y * M) : s.set(0, -P.h * M, 0);
  };

  function poeAve(b, f, dt, raiz, E) {
    const P = f.pouso || null, chave = f.estado === 'hunt' ? 'hunt' : P, ataque = f.estado === 'dive' || f.estado === 'grab';
    if (!b.off) { b.off = new THREE.Vector3(); b.de = new THREE.Vector3(); b.pitch = 0; b.pouso = undefined; }
    const falta = P ? Math.hypot(P.x - f.x, P.y - f.y, (P.h || 0) - f.alt) : 0;
    if (b.pouso !== chave) { const nova = b.pouso === undefined; b.pouso = chave; b.de.copy(b.off); b.d0 = falta; b.pr = 0; if (nova) { lugar(P, b.de); b.off.copy(b.de); } }
    b.pr = Math.max(b.pr, b.d0 > 8 ? prende(1 - falta / b.d0, 0, 1) : 1); let k = suave(b.pr);
    if (chave === 'hunt') { alvo.set(0, CACA, 0); k = suave(Math.min(1, b.pr * 2.5)); }
    else if (ataque && P && P.kind === 'galho') { const g = galho(P); alvo.set(g.x + g.lado * .6 - f.x * M, GALHO - .3 - f.alt * M, g.z - f.y * M); k = f.estado === 'grab' ? 1 : k; }      // as garras chegam na preguiça onde ela APARECE
    else lugar(P, alvo);
    alvo.lerpVectors(b.de, alvo, k).sub(b.off); b.off.addScaledVector(alvo, 1 - Math.exp(-dt * 14)); const y = f.alt * M + b.off.y + (E.sobe || 0), vy = dt > 0 && b.y !== undefined ? (y - b.y) / dt : 0; b.y = y;
    const voa = f.anim === 'fly' || f.anim === 'glide' || f.anim === 'strike', quer = voa ? prende(Math.atan2(vy, Math.max(1.5, b.rapidez)), -.9, .5) * (ataque ? .4 : .8) * Math.min(1, b.rapidez / 1.5) : 0; b.pitch += (quer - b.pitch) * (1 - Math.exp(-dt * 6));
    raiz.position.set(b.x + b.off.x, y, b.z + b.off.z); EU.set(-b.pitch, b.giro, 0); raiz.quaternion.setFromEuler(EU);
  }
  function poePreguica(b, f, dt, raiz) {
    const P = f.pouso, sobe = noGalho(f), pende = f.estado === 'hang' || f.estado === 'curl', g = P ? galho(P) : null, y = P ? f.alt / P.h * GALHO : 0;
    if (g && pende) { alvo.set(g.x + g.lado * .6, GALHO - .02, g.z); EU.set(0, g.lado * Math.PI / 2, 0); }      // pendurada, ao longo do galho
    else if (g && sobe) { alvo.set(g.x, Math.max(.4, y - .35), g.z + TRONCO); EU.set(-Math.PI / 2, Math.PI, 0); }      // abraçada ao tronco, de costas para quem olha
    else { alvo.set(b.x, y, b.z); EU.set(0, b.giro, f.estado === 'dead' ? 1.45 : 0); if (f.estado === 'dead') alvo.y += .16; }
    q.setFromEuler(EU); if (!b.pos) { b.pos = alvo.clone(); raiz.quaternion.copy(q); }
    const antes = b.pos.y, k = 1 - Math.exp(-dt * (f.estado === 'dead' ? 14 : 4)); b.pos.lerp(alvo, k); if (f.estado === 'dead') b.pos.y = alvo.y; raiz.position.copy(b.pos); raiz.quaternion.slerp(q, k);
    if (sobe && !pende && dt > 0) { const d = Math.abs(b.pos.y - antes); b.andou += d; b.rapidez = Math.max(.05, d / dt); }      // a escalada move as patas
  }
  /* Esquilo e macaco-prego. No jogo a altura é a da copa desenhada; aqui é a da copa do modelo (`copa`), e no tronco vale a mesma fração do caminho. O pulo vai de onde o corpo ESTÁ até a copa de destino. */
  function poeArboreo(b, f, dt, raiz, E) {
    const P = f.pouso, c = P && copa(P), tronco = f.estado === 'climb' || f.estado === 'descend', pula = f.estado === 'jump'; let livre = true;
    if (!b.pos) { b.pos = new THREE.Vector3(); b.de = new THREE.Vector3(); b.pr = 0; b.d0 = 0; b.alvoP = null; b.novo = true; }
    EU.set(0, b.giro, 0);
    if (P && c && !tronco) {
      const falta = Math.hypot(P.x - f.x, P.y - f.y); if (pula && b.alvoP !== P) { b.alvoP = P; b.de.copy(b.novo ? c : b.pos); b.d0 = falta; } else if (!pula) b.alvoP = null;
      alvo.set(c.x, c.y, c.z); if (pula) { const k = b.d0 > 4 ? prende(1 - falta / b.d0, 0, 1) : 1; alvo.lerpVectors(b.de, c, k); alvo.y += Math.sin(Math.PI * k) * .55; EU.x = (k - .5) * .9; livre = false; }
    } else if (P && tronco) { const t = vegetacao.arvoreEm(P.tx, P.ty), k = prende(f.alt / P.h, 0, 1), topo = c ? c.y : 2; alvo.set(t ? t.x : b.x, .12 + k * topo, (t ? t.z : b.z) + TRONCO); EU.set(f.estado === 'climb' ? -Math.PI / 2 : Math.PI / 2, f.estado === 'climb' ? Math.PI : 0, 0); }
    else alvo.set(b.x, 0, b.z);
    q.setFromEuler(EU); if (b.novo) { b.pos.copy(alvo); raiz.quaternion.copy(q); b.novo = false; } const y0 = b.pos.y;
    if (livre) b.pos.lerp(alvo, 1 - Math.exp(-dt * 10)); else b.pos.copy(alvo); raiz.position.copy(b.pos); raiz.quaternion.slerp(q, 1 - Math.exp(-dt * 9));
    if (tronco && dt > 0) { const d = Math.abs(b.pos.y - y0); b.andou += d; b.rapidez = Math.max(.05, d / dt); }      // a subida move as patas
    for (const o of b.corpo.malhas) if (o.material.name !== 'olho') o.castShadow = !P;      // no alto a sombra se perde na da copa: só quem está no chão a tem
    mao(b.corpo, f, raiz);
  }
  // o que ele tem nas mãos: o coquinho que come, ou a pedra (com o coco no chão, à frente)
  const pecas = { fruto: [new THREE.SphereGeometry(.024, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe58a1e, roughness: .6 })], pedra: [new THREE.IcosahedronGeometry(.05, 1).scale(1, .75, .9), new THREE.MeshStandardMaterial({ color: 0x8d8b86, roughness: .95 })], coco: [new THREE.SphereGeometry(.045, 9, 7).scale(1, .8, 1), new THREE.MeshStandardMaterial({ color: 0xa8662a, roughness: .8 })] }; for (const k in pecas) lixo.push(...pecas[k]);
  function mao(corpo, f, raiz) {
    const quebra = f.estado === 'crack', tem = quebra || f.estado === 'sit'; if (!corpo.mao) { if (!tem) return; corpo.mao = { d: raiz.getObjectByName('DD_pe'), e: raiz.getObjectByName('DE_pe') }; for (const k in pecas) { const o = new THREE.Mesh(...pecas[k]); o.name = 'na_mao'; raiz.add(o); corpo.mao[k] = o; } corpo.mao.coco.position.set(0, .035, .27); }
    const m = corpo.mao; m.fruto.visible = !quebra && tem; m.pedra.visible = m.coco.visible = quebra; if (!tem) return;
    raiz.updateMatrixWorld(true); m.d.getWorldPosition(p); m.e.getWorldPosition(e); p.add(e).multiplyScalar(.5); (quebra ? m.pedra : m.fruto).position.copy(raiz.worldToLocal(p));
  }
  function poeBicho(b, f, dt, raiz, E) {
    const nada = f.anim === 'swim' ? E.afunda || 0 : 0, tomba = f.estado === 'dead' ? 1.4 : 0, k = 1 - Math.exp(-dt * 5); b.fundo = b.fundo === undefined ? nada : b.fundo + (nada - b.fundo) * k; b.tomba = b.tomba === undefined ? tomba : b.tomba + (tomba - b.tomba) * k;
    raiz.position.set(b.x, f.alt * M - b.fundo + b.tomba * .1, b.z); EU.set(0, b.giro, b.tomba); raiz.quaternion.setFromEuler(EU);
  }

  /* ---- olhos que brilham à noite: dois pontos de luz presos à cabeça ---- */
  let brilho = null; const olhos = [];
  function poeOlhos(raiz, ficha, cor) {
    if (!brilho) { const n = 32, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 15.5, Math.floor(i / n) - 15.5) / 15.5, a = Math.max(0, 1 - r); d.set([255, 255, 255, 255 * Math.min(1, a * a * 1.6)], i * 4); } brilho = new THREE.DataTexture(d, n, n); brilho.needsUpdate = true; lixo.push(brilho); }
    let mat = olhos.find(o => o.cor === cor); if (!mat) { olhos.push(mat = { cor, m: new THREE.SpriteMaterial({ map: brilho, color: cor, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false }) }); lixo.push(mat.m); noite = -1; }
    const cabeca = raiz.getObjectByName('cabeca'), [x, frente, cima] = ficha.olho, s = cabeca.getWorldScale(new THREE.Vector3()).x; for (const lado of [1, -1]) { const o = new THREE.Sprite(mat.m); o.name = 'brilho'; o.scale.setScalar(.085 / s); o.position.copy(cabeca.worldToLocal(new THREE.Vector3(lado * (x + .02), cima, frente + .02))); cabeca.add(o); }      // olho no manifesto: [lado, frente, cima]
  }

  /* ---- insetos: instanciados, e só perto do jogador ---- */
  const lotes = new Map();
  function lote(nome, cabe, escala) {
    let l = lotes.get(nome); if (l) return l; lotes.set(nome, l = { n: 0, ims: [], cabe, escala });
    modelos.carrega(nome).then(m => { if (fim) return; l.ims = m.malhas.map(({ geo, mat, m4: b, no }) => { const im = enxame(geo, mat, cabe); im.userData = { b, asa: no === 'asa_d' ? 1 : no === 'asa_e' ? -1 : 0 }; grupo.add(im); return im; }); }, err => { if (!fim) console.warn('3D: ' + nome + ' não carregou', err); }); return l;
  }
  const poeInseto = (l, x, y, z, giro, asa = 0) => { if (l.n >= l.cabe) return; m5.compose(p.set(x, y, z), q.setFromAxisAngle(Y, giro), e.setScalar(l.escala)); for (const im of l.ims) { m4.copy(m5); if (im.userData.asa) m4.multiply(ASA.makeRotationZ(asa * im.userData.asa)); im.setMatrixAt(l.n, m4.multiply(im.userData.b)); } l.n++; }, ASA = new THREE.Matrix4();
  const corpo = new THREE.SphereGeometry(1, 7, 5).scale(.4, .4, .5), formiga = junta([corpo.clone().scale(1.1, 1, 1.2).translate(0, .4, -.9), corpo.clone().scale(.7, .8, 1).translate(0, .4, 0), corpo.clone().scale(.9, .9, .9).translate(0, .42, .75)]), folha = new THREE.CircleGeometry(.75, 6).rotateY(Math.PI / 2).translate(0, 1.25, .5), mf = new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: .5 }), ml = new THREE.MeshStandardMaterial({ color: 0x5fae35, roughness: .8, side: THREE.DoubleSide }); corpo.dispose();
  const FMAX = 80, formigas = enxame(formiga, mf, FMAX), folhas = enxame(folha, ml, FMAX); grupo.add(formigas, folhas); lixo.push(formiga, folha, mf, ml, formigas, folhas);
  const VMAX = 40, vg = new THREE.BufferGeometry(), luzes = Array.from({ length: VMAX }, () => new THREE.Vector4()); vg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(VMAX * 3).map((_, i) => i % 3 ? 0 : i / 3), 3)); vg.setDrawRange(0, 0);      // position.x = qual vagalume; o lugar e o brilho (w) vão por uniforme
  const vm = new THREE.PointsMaterial({ size: .42, color: new THREE.Color(.85, 1, .3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), vagalumes = new THREE.Points(vg, vm); vagalumes.userData.luzes = luzes; vm.onBeforeCompile = s => { s.uniforms.luzes = { value: luzes }; s.vertexShader = `uniform vec4 luzes[${VMAX}];\nvarying float vLuz;\n` + s.vertexShader.replace('#include <begin_vertex>', 'vec4 luz = luzes[int(position.x)]; vLuz = luz.w; vec3 transformed = luz.xyz;'); s.fragmentShader = 'varying float vLuz;\n' + s.fragmentShader.replace('#include <color_fragment>', 'float dl = length(gl_PointCoord - .5) * 2.; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., 1., .8), smoothstep(.3, .1, dl)) * vLuz * (smoothstep(.3, .15, dl) + .45 * pow(max(0., 1. - dl), 2.));'); }; vagalumes.frustumCulled = false; grupo.add(vagalumes); lixo.push(vg, vm);
  if (poleiros.length) { const im = new THREE.InstancedMesh(vara, madeira, poleiros.length); poleiros.forEach((P, i) => im.setMatrixAt(i, m4.compose(p.set(P.x * M, 0, P.y * M), q.setFromAxisAngle(Y, i * 2.4), e.set(.8, P.h * M, .8)))); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; grupo.add(im); lixo.push(im); }      // as estacas da beira d'água, onde o martim-pescador espreita
  const rumos = new WeakMap();

  return {
    grupo, especies: ESPECIES_MATA, baixaPatas, copa, galho, lotes, formigas, vagalumes, poeOlhos,
    // posição e giro do corpo neste quadro (bichos.js já calculou b.x, b.z, b.giro e b.rapidez)
    poe(b, f, dt, raiz, E) { (E.ave ? poeAve : f.especie === 'preguica' ? poePreguica : f.especie === 'esquilo' || f.especie === 'macaco' ? poeArboreo : poeBicho)(b, f, dt, raiz, E); },
    atualiza(Q, dt) {
      if (Q.noite !== noite) { noite = Q.noite; for (const o of olhos) { o.m.opacity = Math.min(1, noite * 1.3); o.m.visible = noite > .05; } vm.opacity = 1; }
      const jx = Q.jogador.x, jy = Q.jogador.y; for (const l of lotes.values()) l.n = 0; let v = 0;
      for (const f of Q.bichos) {
        if (f.ang === undefined && f.especie !== 'borboleta' && f.especie !== 'vagalume') continue; const d = Math.hypot(f.x - jx, f.y - jy) * M;
        if (f.especie === 'borboleta') {
          if (d > PERTO_BORBOLETA || f.alfa < .1) continue; let r = rumos.get(f); if (!r) rumos.set(f, r = { x: f.x, y: f.y, g: 0 }); if (Math.hypot(f.x - r.x, f.y - r.y) > .2) { r.g = giraAte(r.g, Math.atan2(f.x - r.x, f.y - r.y), 1 - Math.exp(-dt * 6)); } r.x = f.x; r.y = f.y;
          const l = lote(CORES[f.estado] || 'borboleta_azul', 12, .2); poeInseto(l, f.x * M, f.alt * M + .35, f.y * M, r.g, .25 + Math.sin(f.t * 17) * .95);
        } else if (f.especie === 'vagalume') { if (v < VMAX && d < 30 && f.alfa > .02) luzes[v++].set(f.x * M, .7 + .35 * Math.sin(f.t * .9 + f.x), f.y * M, f.alfa); }
        else if (f.ang !== null && d < PERTO_INSETO && f.alfa > .1) poeInseto(lote(f.especie, 12, f.especie === 'joaninha' ? .09 : .13), f.x * M, .01, f.y * M, Math.PI / 2 - f.ang);
      }
      for (const l of lotes.values()) for (const im of l.ims) im.mostra(l.n);
      vg.setDrawRange(0, v); vagalumes.visible = v > 0;
      let n = 0, c = 0; for (const a of Q.formigas || []) if (n < FMAX && Math.hypot(a.x - jx, a.y - jy) * M < PERTO_INSETO) { m4.compose(p.set(a.x * M, .012, a.y * M), q.setFromAxisAngle(Y, Math.PI / 2 - a.ang), e.setScalar(.028)); formigas.setMatrixAt(n++, m4); if (a.folha) folhas.setMatrixAt(c++, m4); }
      formigas.mostra(n); folhas.mostra(c);
    },
    descarta() { fim = true; for (const l of lotes.values()) for (const im of l.ims) im.dispose(); for (const x of lixo) x.dispose(); COPA.dispose(); },
  };
}
/* Muitas cópias que se movem a cada quadro. NÃO use InstancedMesh aqui: reenviar um buffer de vértices por quadro, por menor que seja, trava a fila da placa (ANGLE/D3D11) e a mata cai de 61 para 35 fps.
   O BatchedMesh guarda as matrizes numa textura, como os ossos dos bichos, e não tem esse custo. */
function enxame(geo, mat, cabe) {
  const im = new THREE.BatchedMesh(cabe, geo.attributes.position.count, geo.index.count, mat), g = im.addGeometry(geo); for (let i = 0; i < cabe; i++) im.setVisibleAt(im.addInstance(g), false);
  im.sortObjects = im.perObjectFrustumCulled = im.frustumCulled = im.visible = false; im.count = 0; im.mostra = n => { for (let i = Math.min(n, im.count); i < Math.max(n, im.count); i++) im.setVisibleAt(i, i < n); im.count = n; im.visible = n > 0; }; return im;
}
const COPA = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
function junta(gs) {      // várias esferas numa geometria só
  const P = [], N = [], I = []; for (const g of gs) { const o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(i + o); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
