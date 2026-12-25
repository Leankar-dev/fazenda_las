/* r3d/clima.js — a chuva: gotas em volta da câmera, anéis no chão e o quanto tudo está molhado (0..1, que muda aos poucos).
   As gotas NÃO são movidas pela CPU: a posição sai de uma conta no shader (lugar inicial + queda, dando a volta numa caixa que acompanha o jogador). Nenhum buffer é reenviado por quadro (ver enxame() em mata.js). */
import * as THREE from './vendor/three.module.js';
import { sorte } from './vegetacao.js';

export const GOTAS = 1300, ANEIS = 130, CAIXA = [26, 13, 26];
const MUDA = 1.6, ANEL = .45;      // s para começar ou parar de chover; s que dura cada anel
const VOLTA = 'vec2 volta(vec2 s, vec2 c, vec2 l) { return c + mod(s - c, l) - l * .5; }';      // o ponto da grade infinita mais perto do centro: andar não arrasta a chuva junto

export function criaClima() {
  const u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uTom: { value: new THREE.Color(1, 1, 1) }, uK: { value: 0 } }, comum = { uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false }, grupo = new THREE.Group(), fim = '\n#include <colorspace_fragment>\n'; let molhado = null;
  // position = lugar na caixa (0..1); aV = [velocidade, comprimento, 0 = ponta de baixo ou 1 = de cima, lado]. São tiras finas e não linhas: uma linha tem sempre 1 px e some nas telas densas
  const pg = [], vg = [], ig = []; for (let i = 0; i < GOTAS; i++) { for (const [l, p] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pg.push(sorte(i, 1), sorte(i, 2), sorte(i, 3)); vg.push(11 + 4 * sorte(i, 4), .45 + .4 * sorte(i, 5), p, l); } const a = i * 4; ig.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pg, 3)); gg.setAttribute('aV', new THREE.Float32BufferAttribute(vg, 4)); gg.setIndex(ig);
  const mg = new THREE.ShaderMaterial({ ...comum, vertexShader: `uniform float uT; uniform vec3 uC; attribute vec4 aV; varying float vA; ${VOLTA}
    void main() { vec3 L = vec3(${CAIXA.map(v => v.toFixed(1)).join()}); float y = mod(position.y * L.y - uT * aV.x, L.y); vec3 p = vec3(0., y, 0.); p.xz = volta(position.xz * L.xz, uC.xz, L.xz); p.x += (y - L.y * .5) * .18; p += vec3(.18, 1., 0.) * aV.y * aV.z;      // cai inclinada, como no 2D
      vec4 v = viewMatrix * vec4(p, 1.); vA = mix(.62, .06, aV.z) * smoothstep(2., 6., -v.z); v.x += aV.w * .011 * clamp(-v.z / 13., .4, 1.6);      /* rente à câmera seria um risco enorme: some */ gl_Position = projectionMatrix * v; }`, fragmentShader: `uniform vec3 uTom; uniform float uK; varying float vA; void main() { gl_FragColor = vec4(vec3(.80, .89, 1.) * uTom, vA * uK); ${fim} }` });
  const gotas = new THREE.Mesh(gg, mg);
  // anéis: cada um renasce noutro lugar a cada ANEL segundos
  const pa = [], ua = [], ia = []; for (let i = 0; i < ANEIS; i++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pa.push(x, y, 0); ua.push(i, sorte(i, 6)); } const a = i * 4; ia.push(a, a + 2, a + 1, a, a + 3, a + 2); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); ga.setAttribute('uv', new THREE.Float32BufferAttribute(ua, 2)); ga.setIndex(ia);
  const ma = new THREE.ShaderMaterial({ ...comum, vertexShader: `uniform float uT; uniform vec3 uC; varying vec2 vQ; varying float vU; ${VOLTA}
    void main() { float t = uT / ${ANEL} + uv.y, n = mod(floor(t), 512.); vU = fract(t); vQ = position.xy; vec2 s = fract(sin(vec2(uv.x * 12.9898 + n * 7.23, uv.x * 78.233 + n * 3.71)) * 43758.5453) * 20.; vec2 c = volta(s, uC.xz, vec2(20.)); float r = .03 + .15 * vU;
      gl_Position = projectionMatrix * viewMatrix * vec4(c.x + position.x * r, .025, c.y + position.y * r, 1.); }`, fragmentShader: `uniform vec3 uTom; uniform float uK; varying vec2 vQ; varying float vU; void main() { float d = length(vQ), a = smoothstep(.62, .8, d) * smoothstep(1., .86, d); gl_FragColor = vec4(vec3(.85, .92, 1.) * uTom, a * (1. - vU) * .7 * uK); ${fim} }` });
  const aneis = new THREE.Mesh(ga, ma); for (const o of [gotas, aneis]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 3; grupo.add(o); }
  return {
    grupo, gotas, aneis, molhado: () => molhado || 0,
    atualiza(q, dt, centro) {      // devolve quanto está chovendo, 0..1. Ao abrir já com chuva, começa molhado
      const quer = q.chuva ? 1 : 0; molhado = molhado === null ? quer : molhado < quer ? Math.min(quer, molhado + dt / MUDA) : Math.max(quer, molhado - dt / MUDA);
      gotas.visible = aneis.visible = molhado > 0; u.uT.value = q.tempo % 3600; u.uC.value.copy(centro); u.uK.value = molhado; return molhado;
    },
    tom(c) { u.uTom.value.setRGB(...c, THREE.SRGBColorSpace); },
    descarta() { for (const x of [gg, mg, ga, ma]) x.dispose(); },
  };
}
