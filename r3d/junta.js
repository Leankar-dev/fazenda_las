/* r3d/junta.js — junta malhas PARADAS numa só. Cada malha é um pedido de desenho à placa de vídeo, e quem prepara o pedido é o processador: juntar poupa os dois. */
import * as THREE from './vendor/three.module.js';

// a profundidade dos lotes instanciados na passada de sombra. Dividir o material padrão com malhas comuns faz o three trocar de programa a cada troca de uma para a outra
export const SOMBRA_LOTE = new THREE.MeshDepthMaterial();

/* partes = [{ geo, m4 }] → uma geometria, já na posição de cada m4. so = ['position'] para a sombra, que não precisa do resto. Só junta o atributo que TODAS têm. */
export function junta(partes, so = null) {
  const nomes = Object.keys(partes[0].geo.attributes).filter(k => (!so || so.includes(k)) && partes.every(p => p.geo.attributes[k])), g = new THREE.BufferGeometry(), v = new THREE.Vector3(), n3 = new THREE.Matrix3();
  const nv = partes.reduce((s, p) => s + p.geo.attributes.position.count, 0), ni = partes.reduce((s, p) => s + (p.geo.index || p.geo.attributes.position).count, 0);
  for (const k of nomes) {
    const t = partes[0].geo.attributes[k].itemSize, out = new Float32Array(nv * t); let o = 0;
    for (const { geo, m4 } of partes) {
      const a = geo.attributes[k]; n3.getNormalMatrix(m4);
      for (let i = 0; i < a.count; i++, o += t) {
        if (k === 'position' || k === 'normal') { v.fromBufferAttribute(a, i); if (k === 'normal') v.applyNormalMatrix(n3); else v.applyMatrix4(m4); v.toArray(out, o); }
        else for (let j = 0; j < t; j++) out[o + j] = a.getComponent(i, j);
      }
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, t));
  }
  const ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, base = 0;
  for (const { geo } of partes) { const I = geo.index, c = geo.attributes.position.count; for (let i = 0, n = I ? I.count : c; i < n; i++) ix[o++] = base + (I ? I.getX(i) : i); base += c; }
  g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}

/* malhas = [{ geo, mat, m4 }] → [{ geo, mat }], uma por material */
export function juntaPorMaterial(malhas) {
  const l = new Map(); for (const p of malhas) (l.get(p.mat) || l.set(p.mat, []).get(p.mat)).push(p); return [...l].map(([mat, ps]) => ({ mat, geo: junta(ps) }));
}
