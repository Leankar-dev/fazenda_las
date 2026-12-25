/* r3d/terreno.js — o chão (uma malha, um draw), o lago e a água rasa das matas.
   `mapa` vem do game.js (mapa3d) com as MESMAS constantes que o 2D usa em buildGround(): nada de número copiado aqui. Retângulos em tiles. */
import * as THREE from './vendor/three.module.js';

export const T = 1.1;                          // metros por tile
const FUNDO = 1; export const NIVEL = -.13;                 // profundidade do lago; o nível da água, abaixo da grama
const K = 4;                                   // texels da máscara por tile: a interpolação da GPU esfuma as bordas em ~¼ de tile (ctx.filter não existe no Safari)
const FORA = 150;                              // o chão continua, em tiles, além do mapa: some na névoa. Não há um segundo plano por baixo, que cobriria a água

/* A máscara diz que chão vai em cada lugar: R = caminho/terra batida · G = canteiro arado · B = mata/lama · preto = grama. */
function mascara(mapa) {
  const { largura: W, y0, y1, base, lago, canteiro, caminho, terra, trilhas, clareiras, aguas } = mapa;
  const cv = document.createElement('canvas'); cv.width = W * K; cv.height = (y1 - y0) * K;
  const g = cv.getContext('2d'); g.scale(K, K); g.translate(0, -y0);
  const ret = (r, cor, m = 0) => { g.fillStyle = cor; g.fillRect(r.x - m, r.y - m, r.w + 2 * m, r.h + 2 * m); };
  const elipse = (e, k, cor) => { g.fillStyle = cor; g.beginPath(); g.ellipse(e.x, e.y, e.rx * k, e.ry * k, 0, 0, 7); g.fill(); };
  g.fillStyle = '#000'; g.fillRect(0, y0, W, y1 - y0);
  ret({ x: 0, y: y0, w: W, h: -y0 }, '#0000ff'); ret({ x: 0, y: base, w: W, h: y1 - base }, '#0000ff');
  for (const c of clareiras) { ret(c, '#000080', .5); ret(c, '#000000'); }
  for (const t of trilhas) ret(t, '#ff0000');
  for (const a of aguas) ret(a, '#0000ff', .4);
  for (const e of terra) { elipse(e, 1, '#700000'); elipse(e, .75, '#c00000'); }
  elipse({ x: lago.cx, y: lago.cy, rx: lago.rx, ry: lago.ry }, 1.1, '#0000ff');
  ret(canteiro, '#00ff00'); ret(caminho, '#ff0000');
  return cv;
}

// coordenadas da malha: finas em volta do lago (é o único relevo), largas no resto
function eixo(ini, fim, a, b) {
  const v = [ini - FORA, ini]; for (let x = ini + 4; x < a; x += 4) v.push(x);
  for (let x = a; x < b; x += .25) v.push(x);
  for (let x = b; x < fim; x += 4) v.push(x);
  v.push(fim, fim + FORA); return v;
}
function malha({ largura: W, y0, y1, lago }) {
  const xs = eixo(0, W, lago.cx - lago.rx - 1, lago.cx + lago.rx + 1), ys = eixo(y0, y1, lago.cy - lago.ry - 1, lago.cy + lago.ry + 1), pos = [], ind = [];
  for (const y of ys) for (const x of xs) {
    const e = Math.hypot((x - lago.cx) / lago.rx, (y - lago.cy) / lago.ry), f = Math.min(1, Math.max(0, (1.04 - e) * 3));
    pos.push(x * T, -FUNDO * f * f * (3 - 2 * f), y * T);
  }
  const n = xs.length; for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; ind.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); return g;
}

function materialChao(mapa, tx, cv, solo) {
  const { largura: W, y0, y1 } = mapa, m = new THREE.CanvasTexture(cv); m.flipY = false;      // com flipY (o padrão) o mapa sairia espelhado no eixo Z
  m.generateMipmaps = false; m.minFilter = THREE.LinearFilter;
  const mt = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .6 }), molha = { value: 0 };
  mt.onBeforeCompile = h => {
    Object.assign(h.uniforms, { uMolha: molha, uM: { value: m }, uA: { value: tx.grama }, uB: { value: tx.caminho }, uC: { value: tx.lama }, uS: { value: solo }, uSt: { value: new THREE.Vector2(W, mapa.base) }, uD: { value: tx.mata }, uT: { value: new THREE.Vector4(1 / (W * T), 1 / ((y1 - y0) * T), 0, -y0 / (y1 - y0)) } });
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform sampler2D uM, uA, uB, uC, uD; uniform vec4 uT; uniform sampler2D uS; uniform vec2 uSt; uniform float uMolha; float xAra, xAgua, xInc, xPoca;\nvec2 soloEm(vec2 c) { return c.x < 0. || c.y < 0. || c.x >= uSt.x || c.y >= uSt.y ? vec2(0.) : texelFetch(uS, ivec2(c), 0).rg; }').replace('#include <map_fragment>', `
      vec2 p = vP.xz; vec3 m = texture2D(uM, p * uT.xy + uT.zw).rgb;
      vec3 g1 = texture2D(uA, p * .33).rgb, g2 = texture2D(uA, p * .071 + .3).rgb;                         // duas escalas da mesma grama: quebra a repetição
      vec3 c = g1 * mix(.75, 1.35, g2.g * 1.6) * vec3(.74, 1.02, .50), b = texture2D(uB, p * .30).rgb, t = texture2D(uC, p.yx * .52).rgb, f = texture2D(uD, p * .28).rgb;
      float q = dot(g1, vec3(.33)) - .25;                                                                  // o desenho da grama irregulariza as bordas
      c = mix(c, f, smoothstep(.25, .75, m.b + q)); c = mix(c, b * vec3(1.12, 1., .85), smoothstep(.3, .7, m.r + q)); c = mix(c, t * vec3(1.75, 1.32, .98), smoothstep(.35, .65, m.g + q));      // canteiro sem arar: terra lisa e clara
      // solo arado e molhado (lavoura.js): 1 texel por tile. A borda só existe onde o vizinho não é igual, e o grão da terra a irregulariza
      vec2 tl = p / ${T.toFixed(1)}, cl = floor(tl), k = tl - cl; xAra = xAgua = xInc = 0.;
      vec2 s0 = soloEm(cl); if (s0.r > 0.) {
        vec2 s1 = soloEm(cl - vec2(1., 0.)), s2 = soloEm(cl + vec2(1., 0.)), s3 = soloEm(cl - vec2(0., 1.)), s4 = soloEm(cl + vec2(0., 1.)); vec4 e = vec4(k.x, 1. - k.x, k.y, 1. - k.y);
        vec4 ea = max(e, vec4(s1.r, s2.r, s3.r, s4.r)), eg = max(e, vec4(s1.g, s2.g, s3.g, s4.g)); float gr = (t.r - .2) * .35;
        xAra = s0.r * smoothstep(.0, .09, min(min(ea.x, ea.y), min(ea.z, ea.w)) - .02 + gr * .3); xAgua = xAra * s0.g * smoothstep(.0, .16, min(min(eg.x, eg.y), min(eg.z, eg.w)) + gr * .3);
        float fs = k.y * 4. * 6.2832 + (t.g - .2) * 1.6, sulco = .5 - .5 * cos(fs); xInc = sin(fs) * .85 * xAra;      // 4 leiras por tile, de oeste a leste como no 2D: 0 = fundo do sulco, 1 = crista
        vec3 ar = t * vec3(1.30, .90, .62) * mix(.62, 1.35, sulco); ar = mix(ar, ar * vec3(.44, .39, .38), xAgua); c = mix(c, ar, xAra); xAgua *= mix(1., .45, sulco);
      }
      c *= smoothstep(-1.4, .0, vP.y) * .6 + .4;                                                           // o fundo do lago escurece
      xPoca = uMolha * smoothstep(.45, .75, m.r + q) * smoothstep(.42, .30, g2.g + b.g * .25);                 // na terra batida a água junta em manchas
      diffuseColor.rgb = c * (1. - .36 * uMolha) * (1. - .25 * xPoca);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(roughnessFactor, .62, uMolha), .4, xAgua), .16, xPoca);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (xAra > 0.) normal = normalize((viewMatrix * vec4(0., 1., -xInc, 0.)).xyz);');
  };
  return { mt, m, molha };
}

// ondas: um mapa de normais que se repete, feito de senos (sem baixar textura)
function ondas() {
  const N = 128, d = new Uint8Array(N * N * 4), h = (x, y) => { let v = 0; for (const [a, b, c] of [[1, 2, 0], [3, -1, 1], [-2, 3, 2], [5, 2, 3], [-4, -5, 4], [7, 6, 5]]) v += Math.sin((x * a + y * b) / N * Math.PI * 2 + c) / Math.hypot(a, b); return v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 128 + (h(x + 1, y) - h(x - 1, y)) * 130; d[i + 1] = 128 + (h(x, y + 1) - h(x, y - 1)) * 130; d[i + 2] = d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function geometriaRasa({ x, y, w, h, kind }) {      // retângulo de cantos redondos, no chão, com uv em metros
  const r = kind === 'poca' ? .53 : .22, s = new THREE.Shape(), a = x * T, b = -y * T, c = a + w * T, d = b - h * T;
  s.moveTo(a + r, b); s.lineTo(c - r, b); s.quadraticCurveTo(c, b, c, b - r); s.lineTo(c, d + r); s.quadraticCurveTo(c, d, c - r, d); s.lineTo(a + r, d); s.quadraticCurveTo(a, d, a, d + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a + r, b);
  return new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2);
}

export async function criaTerreno(mapa, pasta, anisotropia, solo) {      // solo: a textura de estado de lavoura.js
  const tl = new THREE.TextureLoader(), nomes = ['grama', 'caminho', 'lama', 'mata'], tx = {};
  await Promise.all(nomes.map(async n => { const t = await tl.loadAsync(pasta + 'terreno/' + n + '_cor.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropia; t.colorSpace = THREE.SRGBColorSpace; tx[n] = t; }));
  const grupo = new THREE.Group(), cv = mascara(mapa), { mt, m, molha: umido } = materialChao(mapa, tx, cv, solo), chao = new THREE.Mesh(malha(mapa), mt); chao.receiveShadow = true; grupo.add(chao);
  const { lago } = mapa, on = ondas(), onR = on.clone(); onR.needsUpdate = true; on.repeat.set(5, 4); onR.repeat.set(.35, .35);
  const agua = new THREE.MeshPhysicalMaterial({ color: 0x24484c, roughness: .06, transparent: true, depthWrite: false, opacity: .88, envMapIntensity: 1.7, normalMap: on, normalScale: new THREE.Vector2(.35, .35) });
  const l = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), agua); l.scale.set(lago.rx * T * 1.02, 1, lago.ry * T * 1.02); l.position.set(lago.cx * T, NIVEL, lago.cy * T); l.receiveShadow = true; grupo.add(l);
  // a água das matas é rasa e se atravessa a pé: uma lâmina no nível do chão, sem relevo (polygonOffset: não briga com o chão)
  const rasa = agua.clone(); rasa.normalMap = onR; rasa.opacity = .7; rasa.color.set(0x2f5a58); rasa.polygonOffset = true; rasa.polygonOffsetFactor = -2; rasa.polygonOffsetUnits = -2;
  Object.assign(rasa, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });      // onde o córrego cruza a poça, só a primeira lâmina pinta: somadas, apareceria a emenda
  mapa.aguas.forEach((a, i) => { const w = new THREE.Mesh(geometriaRasa(a), rasa); w.position.y = .012 + i * .002; w.receiveShadow = true; grupo.add(w); });
  // que chão há neste ponto (em tiles)? Lê a mesma máscara que pinta: 'grama', 'mata' ou '' (caminho, canteiro, água, fora do mapa)
  const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, molha = (a, x, y) => x > a.x - .2 && x < a.x + a.w + .2 && y > a.y - .2 && y < a.y + a.h + .2;
  const chaoEm = (x, y) => {
    if (x < 0 || y < mapa.y0 || x >= mapa.largura || y >= mapa.y1) return ''; const i = (Math.floor((y - mapa.y0) * K) * cv.width + Math.floor(x * K)) * 4;
    if (px[i] > 50 || px[i + 1] > 50) return ''; if (px[i + 2] < 50) return 'grama'; return px[i + 2] < 200 || mapa.aguas.some(a => molha(a, x, y)) || Math.hypot((x - lago.cx) / lago.rx, (y - lago.cy) / lago.ry) < 1.12 ? '' : 'mata';
  };
  return {
    chaoEm,
    grupo, umido, atualiza(tempo, chuva = 0) { umido.value = chuva; on.offset.set(tempo * .012 % 1, tempo * .02 % 1); onR.offset.set(tempo * .015 % 1, -tempo * .05 % 1); },
    descarta() { grupo.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const x of [mt, agua, rasa, m, on, onR, ...Object.values(tx)]) x.dispose(); },
  };
}
