/* r3d/alvo.js — a marca no chão do tile em que a próxima ação vai cair.
   Três FORMAS, e não só três cores: quem não distingue cores lê a mesma coisa.
     pode    cantos grossos com o miolo aceso    não pode    um X    nada    quatro pontos discretos */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

const A = .52, G = .075, L = .24;      // metade do lado, grossura e comprimento do canto, em m
export const formaDe = a => !a ? '' : a.bom ? 'pode' : a.motivo ? 'nao' : 'nada';

const ret = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const gira = (q, a) => q.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
const cantos = f => [0, 1, 2, 3].flatMap(i => f.map(q => gira(q, i * Math.PI / 2)));
export const DESENHOS = {
  pode: cantos([ret(-A, -A, -A + L, -A + G), ret(-A, -A + G, -A + G, -A + L)]),
  nao: [Math.PI / 4, -Math.PI / 4].map(a => gira(ret(-.34, -.05, .34, .05), a)),
  nada: cantos([ret(-A, -A, -A + .09, -A + .09)]),
};
function geometria(quads) {
  const P = [], I = []; for (const q of quads) { const n = P.length / 3; for (const [x, z] of q) P.push(x, 0, z); I.push(n, n + 2, n + 1, n, n + 3, n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}

export function criaAlvo() {
  const grupo = new THREE.Group(), lixo = [], tinta = (cor, opacity) => { const m = new THREE.MeshBasicMaterial({ color: cor, opacity, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); lixo.push(m); return m; };
  const poe = (quads, mat, pai) => { const o = new THREE.Mesh(geometria(quads), mat); o.renderOrder = 3; lixo.push(o.geometry); pai.add(o); return o; }, formas = {};
  // cada forma tem uma sombra escura por baixo, um pouco maior: aparece na grama clara e na terra escura
  for (const [n, cor, op] of [['pode', 0xffe680, 1], ['nao', 0xff8a70, .95], ['nada', 0xffffff, .5]]) { const g = formas[n] = new THREE.Group(); const s = poe(DESENHOS[n], tinta(0x1e1208, op * .45), g); s.scale.setScalar(1.045); s.position.y = -.004; s.renderOrder = 2; g.traco = poe(DESENHOS[n], tinta(cor, op), g); if (n === 'nao') for (const o of [s, g.traco]) { o.material.depthTest = false; o.renderOrder += 4; } grupo.add(g); }      // o X vai por cima: quase sempre o que não dá para usar (pedra, árvore) está em pé no próprio tile e o taparia
  const miolo = poe([ret(-A + G, -A + G, A - G, A - G)], tinta(0xffe680, .14), formas.pode); grupo.position.y = .025; let forma = '';
  return {
    grupo, forma: () => forma,
    atualiza(q, calmo = false) {
      const a = q.alvo; forma = formaDe(a); grupo.visible = !!a; for (const n in formas) formas[n].visible = n === forma; if (!a) return;
      grupo.position.x = a.x * M; grupo.position.z = a.y * M; miolo.material.opacity = calmo ? .16 : .13 + .06 * Math.sin(q.tempo * 6);
    },
    descarta() { for (const x of lixo) x.dispose(); },
  };
}
