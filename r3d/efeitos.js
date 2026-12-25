/* r3d/efeitos.js — as partículas do jogo (`parts` do game.js) no 3D. SÓ LÊ: quem as cria, move e apaga é o game.js.
   No 2D o `y` mistura distância e altura. Cada partícula nasce com `y0` (o y de tela), `h` (quanto desse y é ALTURA) e `alto` (altura a mais, só no 3D: as copas daqui são maiores). Assim: chão = y0 + h; altura = h + alto + o que ela subiu.
   · dot, spark, leaf, heart, ring → um desenho só, com os dados numa textura (reenviar buffer de vértices por quadro trava a placa: ver enxame() em mata.js)
   · fly → a figura do item voa até o peito do jogador      · text → HTML por cima da tela, com projeta()
   · catch → pesca3d.js (o peixe de verdade)   · ghost → lavoura.js (a própria planta sobe e some)   · fall → vegetacao.js (a própria árvore tomba) */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

export const CABE = 320, FORMA = { dot: 0, ring: 1, leaf: 2, spark: 3, heart: 4 }, DE_OUTROS = ['catch', 'ghost', 'fall'];
const FIGURAS = 8, AR = 3.8, fr = v => v - Math.floor(v), suave = t => t * t * (3 - 2 * t);

/* Onde a partícula está, em metros: escreve [x, altura, z] em `s`. */
export function lugarDe(p, s) {
  const h = p.h || 0, y0 = p.y0 === undefined ? p.y : p.y0, t = p.life / p.max; s[0] = p.x * M;
  if (p.k === 'ring') { s[1] = .03; s[2] = p.y * M; return s; }
  if (p.k === 'leaf' && p.max > 2) { s[1] = AR * (1 - t) + .02; s[2] = (p.y + fr(p.rot * 7.31) * 700) * M; return s; }      // folha ao vento: no 2D cruza a tela de cima a baixo; aqui cai do alto, em volta do jogador
  const vz = p.vz !== undefined ? p.vz : p.rot === undefined ? 0 : (fr(p.rot * 13.7) - .5) * 1.6 * Math.max(20, Math.abs(p.vx));      // no 2D não há fundo: espalha para os dois lados
  s[1] = Math.max(.02, (h + (p.alto || 0) + y0 - p.y) * M); s[2] = (y0 + h + vz * p.life) * M; return s;
}
export function opacidadeDe(p) { const t = p.life / p.max; return p.k === 'ring' ? (1 - t) * .8 : p.k === 'leaf' ? p.max > 2 ? Math.min(1, (1 - t) * 4, t * 8) : 1 - t : p.k === 'spark' ? 1 - t : 1 - t * t; }

const VERT = `uniform sampler2D uD; attribute float aId; varying vec2 vQ; varying vec4 vC; varying float vF;
void main() {
  int i = int(aId); vec4 a = texelFetch(uD, ivec2(i, 0), 0), c = texelFetch(uD, ivec2(i, 1), 0), e = texelFetch(uD, ivec2(i, 2), 0); vQ = position.xy; vC = c; vF = e.x; float s = sin(e.y), k = cos(e.y);
  if (e.x > .5 && e.x < 1.5) gl_Position = projectionMatrix * viewMatrix * vec4(a.x + position.x * a.w, a.y, a.z + position.y * a.w, 1.);      // anel: deitado no chão
  else { vec4 v = viewMatrix * vec4(a.xyz, 1.); v.xy += mat2(k, s, -s, k) * (position.xy * a.w); gl_Position = projectionMatrix * v; }
}`;
const FRAG = `uniform vec3 uTom; varying vec2 vQ; varying vec4 vC; varying float vF;
void main() {
  vec2 q = vQ; float a, d = length(q);
  if (vF < .5) a = smoothstep(1., .75, d);
  else if (vF < 1.5) a = smoothstep(.76, .86, d) * smoothstep(1., .92, d);
  else if (vF < 2.5) a = smoothstep(1., .85, length(q * vec2(1., 2.1)));
  else if (vF < 3.5) a = smoothstep(1., .8, abs(q.x) * 2.6 + abs(q.y));
  else { q = q * 1.25 + vec2(0., .1); float r = q.x * q.x + q.y * q.y - .62; a = smoothstep(.03, -.03, r * r * r - q.x * q.x * q.y * q.y * q.y); }
  a *= vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb * (vF > 2.5 && vF < 3.5 ? vec3(1.) : uTom), a);
  #include <colorspace_fragment>
}`;

/* camada = o elemento HTML dos textos; projeta = (x, y, alturaM) → { x, y } em px da tela, ou null */
export function criaEfeitos(camada, projeta) {
  const grupo = new THREE.Group(), dados = new Float32Array(CABE * 3 * 4), tex = new THREE.DataTexture(dados, CABE, 3, THREE.RGBAFormat, THREE.FloatType), P = [], I = [], id = []; for (let i = 0; i < CABE; i++) { P.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0); id.push(i, i, i, i); const a = i * 4; I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aId', new THREE.Float32BufferAttribute(id, 1)); geo.setIndex(I);
  const uTom = { value: new THREE.Color(1, 1, 1) }, mat = new THREE.ShaderMaterial({ uniforms: { uD: { value: tex }, uTom }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), pontos = new THREE.Mesh(geo, mat); pontos.frustumCulled = false; pontos.visible = false; pontos.renderOrder = 4; grupo.add(pontos);
  const cores = new Map(), corDe = c => { let k = cores.get(c); if (!k) { const n = /rgba?\(([^)]+)\)/.exec(c); k = n ? new THREE.Color().setRGB(...n[1].split(',').slice(0, 3).map(v => v / 255), THREE.SRGBColorSpace) : new THREE.Color(c); cores.set(c, k); } return k; };
  const figuras = new Map(), texDe = im => { let t = figuras.get(im); if (!t) { t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; figuras.set(im, t); } return t; };
  const itens = Array.from({ length: FIGURAS }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.visible = false; s.renderOrder = 5; grupo.add(s); return s; });
  const textos = new Map(), livres = []; let volta = 0; const s = [0, 0, 0];

  function escreve(p) {
    let e = textos.get(p); if (!e) { textos.set(p, e = { o: livres.pop() || camada.appendChild(document.createElement('span')), v: 0 }); e.o.textContent = p.text; e.o.style.color = p.c; } e.v = volta;
    lugarDe(p, s); const q = projeta(s[0] / M, s[2] / M, s[1]), t = p.life / p.max; e.o.hidden = !q; if (!q) return; e.o.style.opacity = 1 - t * t; e.o.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
  return {
    grupo, pontos, itens, textos, dados,
    atualiza(q, tom) {
      volta++; uTom.value.setRGB(...tom, THREE.SRGBColorSpace); let n = 0, f = 0; const j = q.jogador;
      for (const p of q.particulas || []) {
        const forma = FORMA[p.k];
        if (forma !== undefined) {
          if (n >= CABE) continue; const t = p.life / p.max, c = corDe(p.c), a = n * 4, b = a + CABE * 4, d = b + CABE * 4; lugarDe(p, s); let r = p.r * M, giro = 0;
          if (p.k === 'dot') r *= 1 - t * .4; else if (p.k === 'ring') r = (p.r + t * p.grow) * M; else if (p.k === 'leaf') { r *= 1.8; giro = p.rot + p.life * 6; } else if (p.k === 'spark') { r *= 2 * (1 - t * .5); giro = p.rot; } else { r *= 1.5 * (1 + Math.sin(p.life * 12) * .08); s[0] += Math.sin(p.life * 6) * .05; }
          dados[a] = s[0]; dados[a + 1] = s[1]; dados[a + 2] = s[2]; dados[a + 3] = r; dados[b] = c.r; dados[b + 1] = c.g; dados[b + 2] = c.b; dados[b + 3] = opacidadeDe(p); dados[d] = forma; dados[d + 1] = giro; n++;
        } else if (p.k === 'text') escreve(p);
        else if (p.k === 'fly' && f < FIGURAS && p.img && p.img.width) {
          const o = itens[f++], t = p.life / p.max, e = suave(t); lugarDe(p, s); o.visible = true; o.material.map = texDe(p.img); o.material.opacity = 1 - t * .6; o.scale.setScalar(.5 * (1 - t * .5));
          o.position.set(s[0] + (j.x * M - s[0]) * e + Math.sin(e * Math.PI) * p.bend * M, s[1] + (1.15 - s[1]) * e + Math.sin(e * Math.PI) * .55, s[2] + (j.y * M - s[2]) * e);
        }
      }
      for (let i = f; i < FIGURAS; i++) itens[i].visible = false;
      pontos.visible = n > 0; if (n) { geo.setDrawRange(0, n * 6); tex.needsUpdate = true; }
      for (const [p, e] of textos) if (e.v !== volta) { textos.delete(p); e.o.hidden = true; livres.push(e.o); }
    },
    descarta() { for (const x of [geo, mat, tex, ...figuras.values(), ...itens.map(o => o.material)]) x.dispose(); camada.replaceChildren(); textos.clear(); },
  };
}
