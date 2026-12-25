/* r3d/contorno.js — o contorno em volta do bicho ou objeto que vai receber a ação.
   Desenha só esse objeto, chapado, numa imagem à parte, e pinta a borda dela sobre o quadro pronto. A linha tem a mesma grossura de perto e de longe, e o custo não depende da cena.
   (Inflar a malha pela normal, o jeito comum, abre buracos nas quinas das construções.) */
import * as THREE from './vendor/three.module.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const FRAG = `
uniform sampler2D mapa; uniform vec2 px; uniform vec3 cor; varying vec2 vUv;
float m(vec2 d) { return texture2D(mapa, vUv + d * px).a; }
void main() {
  float c = m(vec2(0.)); if (c > .98) discard;
  float f = max(max(max(m(vec2(1., 0.)), m(vec2(-1., 0.))), max(m(vec2(0., 1.)), m(vec2(0., -1.)))), max(max(m(vec2(.7, .7)), m(vec2(-.7, .7))), max(m(vec2(.7, -.7)), m(vec2(-.7, -.7)))));
  if (f < .02) discard; gl_FragColor = vec4(cor, f * (1. - c) * .95);
}`;

export function criaContorno(r) {
  const branco = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false }), sala = new THREE.Scene(), tam = new THREE.Vector2(), limpo = new THREE.Color();
  sala.matrixWorldAutoUpdate = false;      // o objeto continua sendo da cena principal: aqui ele só é desenhado de novo, com as matrizes que já tem
  const mapa = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false }), mat = new THREE.ShaderMaterial({ uniforms: { mapa: { value: mapa.texture }, px: { value: new THREE.Vector2() }, cor: { value: new THREE.Color(0xffe680) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  mat.uniforms.cor.value.set(1, .9, .5); const geo = new THREE.PlaneGeometry(2, 2), quad = new THREE.Mesh(geo, mat), tela = new THREE.Scene(), cam0 = new THREE.Camera(); quad.frustumCulled = false; tela.add(quad); let agora = null;
  return {
    objeto: () => agora,
    /* objeto = o que contornar (ou null); proprio = usa os materiais dele (folha recortada) em vez do branco chapado */
    passa(objeto, cam, proprio = false) {
      agora = objeto; if (!objeto) return;
      r.getDrawingBufferSize(tam); const w = Math.ceil(tam.x / 2), h = Math.ceil(tam.y / 2); if (mapa.width !== w || mapa.height !== h) mapa.setSize(w, h);
      const k = 1.15 * Math.max(1, tam.y / 900); mat.uniforms.px.value.set(k * 2 / tam.x, k * 2 / tam.y); sala.children = [objeto]; sala.overrideMaterial = proprio ? null : branco;
      const a = r.getClearAlpha(); r.getClearColor(limpo); r.info.autoReset = false;
      try { r.setRenderTarget(mapa); r.setClearColor(0x000000, 0); r.clear(); r.render(sala, cam); }
      finally { r.setRenderTarget(null); r.setClearColor(limpo, a); sala.children = []; }
      r.autoClear = false; r.render(tela, cam0); r.autoClear = true; r.info.autoReset = true;
    },
    descarta() { mapa.dispose(); mat.dispose(); geo.dispose(); branco.dispose(); },
  };
}
