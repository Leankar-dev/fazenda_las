/* r3d/suaviza.js — tira o serrilhado com uma passada só (FXAA), sobre a imagem pronta.
   Por que não o MSAA do navegador: com a tela cheia de folha sobre folha ele custava 7 ms por quadro na placa integrada; esta passada custa cerca de 1 ms. */
import * as THREE from './vendor/three.module.js';

const FRAG = `
uniform sampler2D tela; uniform vec2 px; varying vec2 vUv;
float luz(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec3 m = texture2D(tela, vUv).rgb; float M = luz(m), a = luz(texture2D(tela, vUv + px * vec2(-1., -1.)).rgb), b = luz(texture2D(tela, vUv + px * vec2(1., -1.)).rgb), c = luz(texture2D(tela, vUv + px * vec2(-1., 1.)).rgb), d = luz(texture2D(tela, vUv + px).rgb);
  float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d))); if (hi - lo < max(.04, hi * .125)) { gl_FragColor = vec4(m, 1.); return; }
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03125, .0078)), -6., 6.) * px;      // ao longo da borda
  vec3 p = .5 * (texture2D(tela, vUv - dir / 6.).rgb + texture2D(tela, vUv + dir / 6.).rgb), q = .5 * p + .25 * (texture2D(tela, vUv - dir * .5).rgb + texture2D(tela, vUv + dir * .5).rgb); float l = luz(q);
  gl_FragColor = vec4(l < lo || l > hi ? p : q, 1.);
}`;

export function criaSuaviza(r) {
  const mat = new THREE.ShaderMaterial({ uniforms: { tela: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  const geo = new THREE.PlaneGeometry(2, 2), cena = new THREE.Scene(), cam = new THREE.Camera(), tam = new THREE.Vector2(), quad = new THREE.Mesh(geo, mat); quad.frustumCulled = false; cena.add(quad); let tex = null;
  return {
    passa() {
      r.getDrawingBufferSize(tam); if (!tex || tex.image.width !== tam.x || tex.image.height !== tam.y) { if (tex) tex.dispose(); tex = new THREE.FramebufferTexture(tam.x, tam.y); tex.minFilter = tex.magFilter = THREE.LinearFilter; mat.uniforms.tela.value = tex; mat.uniforms.px.value.set(1 / tam.x, 1 / tam.y); }
      r.copyFramebufferToTexture(tex); r.autoClear = false; r.info.autoReset = false; r.render(cena, cam); r.autoClear = true; r.info.autoReset = true;      // sem zerar as medidas do quadro
    },
    descarta() { if (tex) tex.dispose(); geo.dispose(); mat.dispose(); },
  };
}
