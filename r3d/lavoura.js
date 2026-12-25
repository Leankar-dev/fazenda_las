/* r3d/lavoura.js — o ciclo central do jogo: solo arado e molhado, e as plantações.
   Cada estado se lê por FORMA e por cor, porque só a cor falha para quem é daltônico:
   arado = sulcos em relevo · molhado = escuro e com brilho nos sulcos · com sede = planta caída e amarelada · madura = fruto, balanço e uma faísca que pisca. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { cilindro, sorte } from './vegetacao.js';

/* ---- o solo: uma textura com 1 texel por tile (R = arado, G = molhado), lida pelo material do chão (terreno.js) ---- */
const PASSA = .4;      // s: o mesmo tempo da animação do 2D
export function criaSolo(largura, altura) {
  const dados = new Uint8Array(largura * altura * 4), visto = new Uint8Array(largura * altura), anda = new Map(); let abriu = false, antes = 0;
  const textura = new THREE.DataTexture(dados, largura, altura); textura.needsUpdate = true;
  const grava = (i, r, g) => { r = Math.round(r); g = Math.round(g); if (dados[i * 4] === r && dados[i * 4 + 1] === g) return; dados[i * 4] = r; dados[i * 4 + 1] = g; if (abriu) textura.addUpdateRange(i * 4, 4); textura.needsUpdate = true; };      // sobe só o texel que mudou
  return {
    textura, dados,
    atualiza(solo, tempo) {
      const dt = Math.min(.1, Math.max(0, tempo - antes)); antes = tempo;
      for (let i = 0; i < visto.length; i++) { const s = solo[i] || 0; if (s === visto[i]) continue; visto[i] = s; if (abriu) anda.set(i, PASSA); else grava(i, s ? 255 : 0, s === 2 ? 255 : 0); }
      const vai = (de, para, k) => Math.abs(para - de) < 3 ? para : de + (para - de) * k;
      for (const [i, t] of anda) { const k = t <= dt ? 1 : dt / t, s = visto[i]; grava(i, vai(dados[i * 4], s ? 255 : 0, k), vai(dados[i * 4 + 1], s === 2 ? 255 : 0, k)); if (k === 1) anda.delete(i); else anda.set(i, t - dt); }
      abriu = true;
    },
    descarta() { textura.dispose(); },
  };
}

/* ---- as plantas ---- */
export const CULTURAS = ['cenoura', 'tomate', 'milho', 'abobora'], ESTAGIOS = 5;
const PES = [.4, 2.5, 4.6].map(a => [Math.cos(a) * .25, Math.sin(a) * .25]), SOME = .4;      // onde nascem as 3 plantas de cada tile (tools/3d/natureza.py); s da planta colhida subindo
// madura não pede água: regar já não muda nada, e caída pareceria estragada
export const comSede = f => !f.molhado && f.estagio < 4;

/* Junta as malhas de um estágio numa só: 1 draw no lugar de até 6. A cor lisa de cada parte vai no vértice (rgb + rugosidade); `aUso`: 1 = folha (textura), 0 = cor lisa, 2 = terra.
   As partes de duas faces ganham o verso como geometria, com a normal invertida: `DoubleSide` deixaria o verso cinza. */
export function junta(partes, nome) {
  const pos = [], nor = [], uv = [], cor = [], uso = [], ind = [], p = new THREE.Vector3(), n = new THREE.Vector3(), mn = new THREE.Matrix3(); let altura = 0, sombra = 0;
  // bolinhas (frutos, terra) no fim da lista: a passada de sombra para antes delas. São a maior parte dos triângulos, e a sombra delas cai debaixo das folhas
  const bola = p => /^(fruto|verde|terra)$/.test(p.mat.name) ? 1 : 0;
  for (const parte of [...partes].sort((a, b) => bola(a) - bola(b))) {
    const { geo, mat, m4 } = parte;
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, I = geo.index, folha = mat.name === 'folhas', terra = mat.name === 'terra', dupla = mat.side === THREE.DoubleSide; mn.getNormalMatrix(m4);
    for (let lado = 0; lado < (dupla ? 2 : 1); lado++) {
      const base = pos.length / 3, ys = [];
      for (let i = 0; i < P.count; i++) {
        p.fromBufferAttribute(P, i).applyMatrix4(m4); n.fromBufferAttribute(N, i).applyMatrix3(mn).normalize(); if (lado) n.negate();
        if (nome === 'cenoura' && mat.name === 'fruto') { const [cx, cz] = PES.reduce((a, b) => Math.hypot(p.x - a[0], p.z - a[1]) < Math.hypot(p.x - b[0], p.z - b[1]) ? a : b); p.set(cx + (p.x - cx) * 2, p.y * 2.3, cz + (p.z - cz) * 2); }      // o ombro da cenoura sai da terra: senão a madura parece igual à quase madura
        pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); ys.push(p.y); altura = Math.max(altura, p.y);
        const c = mat.name === 'madeira' ? MADEIRA : mat.color; cor.push(c.r, c.g, c.b, mat.roughness); uso.push(folha ? 1 : terra ? 2 : 0);
      }
      for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (terra && Math.max(ys[a], ys[b], ys[c]) <= .001) continue; ind.push(base + a, base + (lado ? c : b), base + (lado ? b : c)); }      // metade do montinho fica debaixo do chão
    }
    if (!bola(parte)) sombra = ind.length;
  }
  const g = new THREE.BufferGeometry(), at = (k, v, t) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, t)); at('position', pos, 3); at('normal', nor, 3); at('uv', uv, 2); at('aCor', cor, 4); at('aUso', uso, 1); g.setIndex(ind); Object.assign(g.userData, { altura, sombra }); return g;
}
const MADEIRA = new THREE.Color(0x6b4a2c);

// aEst: com sede (0/1), como estava antes (0/1), quando mudou, número ao acaso · aPul: quando começou o pulso, tipo (0 cresceu, 1 nasceu, 2 colhida), madura (0/1)
const VERT = `
  float xSede = mix(aEst.y, aEst.x, clamp((uT - aEst.z) / .7, 0., 1.)), xPulso = clamp((uT - aPul.x) / (aPul.y > 1.5 ? ${SOME.toFixed(2)} : .55), 0., 1.), xV = xPulso - 1.;
  if (aUso < 1.5) {                                          // a terra do pé não murcha nem balança
    float h = max(0., transformed.y), r = length(transformed.xz); vec2 fora = r > .01 ? transformed.xz / r : vec2(0.);
    transformed.y -= xSede * h * (.30 + .55 * min(r, .6)); transformed.xz += xSede * (fora * .10 + vec2(cos(aEst.w * 6.28), sin(aEst.w * 6.28)) * .16) * h;
    transformed.x += uVento * sin(uT * 1.6 + aEst.w * 6.28) * (.012 + .035 * aPul.z) * h * (1. - .7 * xSede);
  }
  transformed *= xPulso >= 1. && aPul.y < 1.5 ? 1. : aPul.y > 1.5 ? 1. - xPulso : aPul.y > .5 ? max(.01, 1. + 2.70158 * xV * xV * xV + 1.70158 * xV * xV) : 1. + .2 * sin(xPulso * 3.1416);
  if (aPul.y > 1.5) transformed.y += xPulso * .8;`;
const ATR = 'attribute vec4 aCor, aEst; attribute vec3 aPul; attribute float aUso; uniform float uT, uVento; varying vec4 vCor; varying vec3 vEst;';
function material(uT, mapa, sombra, uVento) {
  const m = sombra ? new THREE.MeshDepthMaterial({ map: mapa, alphaTest: .45 }) : new THREE.MeshStandardMaterial({ map: mapa, alphaTest: .45 });
  m.onBeforeCompile = s => {
    s.uniforms.uT = uT; s.uniforms.uVento = uVento;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ATR).replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT + '\nvCor = aCor; vEst = vec3(aUso, xSede, aPul.z * (.5 + .5 * sin(uT * 4. + aEst.w * 6.28)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCor; varying vec3 vEst;').replace('#include <map_fragment>', `
      bool folha = vEst.x > .5 && vEst.x < 1.5; if (folha) diffuseColor *= texture2D(map, vMapUv);${sombra ? '' : `
      else diffuseColor.rgb *= vCor.rgb;
      if (vEst.x < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .6, .1)) * vec3(1.75, 1.25, .5), vEst.y * .75);
      else diffuseColor.rgb *= mix(.55, 1.25, vEst.y);`}`);
    if (!sombra) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCor.a;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vEst.x < 1.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .85, .45) * vEst.z * .22;');
  };
  m.customProgramCacheKey = () => 'lavoura' + (sombra ? 's' : ''); return m;
}
// a faísca da planta madura: um losango de quatro pontas sempre de frente para a câmera
function faisca(uT) {
  const m = new THREE.ShaderMaterial({ uniforms: { uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'attribute vec4 aEst; uniform float uT; varying vec2 vQ; varying float vB; void main() { vQ = position.xy * 2.; vB = .5 + .5 * sin(uT * 4. + aEst.w * 6.28); vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy * (.16 + .16 * vB); gl_Position = projectionMatrix * c; }',
    fragmentShader: 'varying vec2 vQ; varying float vB; void main() { vec2 q = abs(vQ); float e = max(0., 1. - length(q)) * .035 / (q.x * q.y + .035); gl_FragColor = vec4(vec3(1., .93, .6) * e * (.35 + .65 * vB), 1.); }' });
  return { geo: new THREE.PlaneGeometry(1, 1), m };
}

/* Um InstancedMesh por cultura e estágio. As animações (murchar, nascer, balançar) rodam na placa de vídeo, a partir da hora em que cada mudança aconteceu: a lista só se refaz quando um cultivo muda ou entra e sai da tela. */
export async function criaLavoura(modelos, uT, uVento = { value: 1 }) {
  const grupo = new THREE.Group(), lotes = new Map(), itens = new Map(), mats = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), pos = new THREE.Vector3(), um = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), fr = new THREE.Frustum(), mp = new THREE.Matrix4(), esf = new THREE.Sphere(new THREE.Vector3(), 2.2); let volta = 0, falta = 0;
  const lote = (geo, mat, sombra) => ({ geo, mat, sombra, im: null, cabe: 0, n: 0, refez: 0, sujo: false });
  await Promise.all(CULTURAS.map(async nome => {
    const { malhas } = await modelos.carrega(nome), mapa = malhas.find(p => p.mat.name === 'folhas').mat.map, mat = material(uT, mapa, false, uVento), sombra = material(uT, mapa, true, uVento); mats.push(mat, sombra);
    for (let e = 0; e < ESTAGIOS; e++) lotes.set(nome + e, lote(junta(malhas.filter(p => p.no === 'estagio_' + e), nome), mat, e ? sombra : null));      // o broto não faz sombra que se note
  }));
  { const { geo, m } = faisca(uT); mats.push(m); lotes.set('faisca', lote(geo, m, null)); }
  function garante(l, n) {
    if (n <= l.cabe) return; if (l.im) { grupo.remove(l.im); l.im.dispose(); l.geo.dispose(); } l.cabe = Math.ceil(n * 1.5) + 8;
    l.geo.setAttribute('aEst', new THREE.InstancedBufferAttribute(new Float32Array(l.cabe * 4), 4).setUsage(THREE.DynamicDrawUsage)); l.geo.setAttribute('aPul', new THREE.InstancedBufferAttribute(new Float32Array(l.cabe * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const im = l.im = new THREE.InstancedMesh(l.geo, l.mat, l.cabe); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = !!l.sombra; im.receiveShadow = true; if (l.sombra) { im.customDepthMaterial = l.sombra; im.onBeforeShadow = () => l.geo.setDrawRange(0, l.geo.userData.sombra); im.onAfterShadow = () => l.geo.setDrawRange(0, Infinity); } grupo.add(im);
  }
  for (const l of lotes.values()) garante(l, 1);      // vazios, mas em cena nos primeiros quadros: o shader compila ao abrir, e não com um engasgo na primeira semente
  const chaveDe = t => t.especie + t.estagio, suja = t => { lotes.get(chaveDe(t)).sujo = true; if (t.estagio === 4) lotes.get('faisca').sujo = true; };
  function refaz(k, l) {
    const da = [...itens.values()].filter(t => t.ve && (k === 'faisca' ? t.estagio === 4 && !t.saiu : chaveDe(t) === k)); garante(l, da.length); l.sujo = false; l.refez++; l.n = da.length; if (!l.im) return; const E = l.geo.attributes.aEst, P = l.geo.attributes.aPul;
    da.forEach((t, i) => { const alto = k === 'faisca' ? lotes.get(chaveDe(t)).geo.userData.altura * .8 + .12 : 0; l.im.setMatrixAt(i, m4.compose(pos.set(t.x, alto, t.z), q4.setFromAxisAngle(Y, alto ? 0 : t.giro), um)); E.setXYZW(i, t.sede, t.antes, t.quando, t.s); P.setXYZ(i, t.pulso, t.tipo, t.estagio === 4 ? 1 : 0); });
    l.im.count = da.length; l.im.visible = volta < 4 || da.length > 0; l.im.instanceMatrix.needsUpdate = E.needsUpdate = P.needsUpdate = true;
  }
  return {
    grupo, itens, lotes,
    atualiza(q, dt, cam) {
      volta++; const agora = q.tempo; for (const l of lotes.values()) { l.sujo = false; if (volta === 4) l.im.visible = l.n > 0; }
      for (const f of q.cultivos) {
        let t = itens.get(f.id); const sede = comSede(f) ? 1 : 0;
        if (!t || t.f !== f) { if (t) suja(t); t = { f, especie: f.especie, estagio: f.estagio, x: f.x * M, z: f.y * M, sede, antes: sede, quando: agora, pulso: -9, tipo: 0, s: sorte(f.tx, f.ty, 3), giro: Math.floor(sorte(f.tx, f.ty, 4) * 4) * Math.PI / 2 + (sorte(f.tx, f.ty, 5) - .5) * .5, ve: true, saiu: 0, crescendo: false }; itens.set(f.id, t); suja(t); }
        else { if (t.estagio !== f.estagio) { suja(t); t.estagio = f.estagio; suja(t); } if (t.sede !== sede) { t.antes = t.sede; t.sede = sede; t.quando = agora; suja(t); } }
        const cresce = f.pulso < 1; if (cresce && !t.crescendo) { t.pulso = agora - f.pulso * .55; t.tipo = f.novo ? 1 : 0; suja(t); } t.crescendo = cresce; t.volta = volta;
      }
      for (const [id, t] of itens) if (t.volta !== volta) {      // colhida: sobe encolhendo e some
        if (!t.saiu && t.estagio === 4 && t.ve) { t.saiu = agora; t.pulso = agora; t.tipo = 2; suja(t); } else if (!t.saiu || agora - t.saiu > SOME || agora < t.saiu) { suja(t); itens.delete(id); }
      }
      if ((falta -= dt) <= 0) { falta = 1 / 8; fr.setFromProjectionMatrix(mp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const t of itens.values()) { esf.center.set(t.x, .8, t.z); const ve = fr.intersectsSphere(esf); if (ve !== t.ve) { t.ve = ve; suja(t); } } }      // a folga da esfera (2,2 m) cobre a sombra e o que a câmera anda até a próxima conta
      for (const [k, l] of lotes) if (l.sujo) refaz(k, l);
    },
    // clicar no alto do milho ou do tomateiro vale a planta, não o tile atrás dela
    acerta(ray, j) {
      let r = null; for (const t of itens.values()) { if (t.saiu || Math.abs(t.f.x - j.x) > 224 || Math.abs(t.f.y - j.y) > 224) continue; const h = lotes.get(chaveDe(t)).geo.userData.altura * .85; if (h < .5) continue; const d = cilindro(ray, t.x, t.z, .34, h); if (d !== null && (!r || d < r.d)) r = { x: t.f.x, y: t.f.y, d }; }
      return r;
    },
    descarta() { for (const l of lotes.values()) { if (l.im) { grupo.remove(l.im); l.im.dispose(); } l.geo.dispose(); } for (const m of mats) m.dispose(); },
  };
}
