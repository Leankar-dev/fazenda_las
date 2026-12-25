/* r3d/modelos.js — carrega os GLB de assets3d/ (uma vez cada) e entrega clones ou as malhas soltas para InstancedMesh.
   Os GLB são comprimidos com quantização: a escala está no NÓ. Por isso cada malha vem com a sua matriz `m4` (nó → modelo), que quem instancia tem de multiplicar. */
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { DefaultLoadingManager, Vector3 } from './vendor/three.module.js';

/* O "corpo": a caixa do que o jogador toca, só entre `baixo` e `alto` metros do chão (beiral de telhado não conta). Corta as arestas nessas alturas: uma parede é um triângulo grande, sem vértice no meio. */
export function corpoDe(malhas, baixo = .05, alto = 1.3) {
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, altura: 0 }, v = [new Vector3(), new Vector3(), new Vector3()], p = new Vector3();
  const soma = q => { b.x0 = Math.min(b.x0, q.x); b.x1 = Math.max(b.x1, q.x); b.z0 = Math.min(b.z0, q.z); b.z1 = Math.max(b.z1, q.z); };
  for (const { geo, m4 } of malhas) {
    const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      for (let j = 0; j < 3; j++) { v[j].fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(m4); b.altura = Math.max(b.altura, v[j].y); if (v[j].y >= baixo && v[j].y <= alto) soma(v[j]); }
      for (let j = 0; j < 3; j++) { const a = v[j], c = v[(j + 1) % 3]; for (const y of [baixo, alto]) if ((a.y - y) * (c.y - y) < 0) soma(p.lerpVectors(a, c, (y - a.y) / (c.y - a.y))); }
    }
  }
  return b;
}
export const malhasDe = cena => { const l = []; cena.updateMatrixWorld(true); cena.traverse(o => { if (o.isMesh) { let no = o; while (no.parent && no.parent !== cena) no = no.parent; l.push({ geo: o.geometry, mat: o.material, m4: o.matrixWorld.clone(), no: no.name }); } }); return l; };      // no = o nó do GLB (`frutos`, `estagio_2`...)

export async function criaModelos(pasta) {
  const r = await fetch(DefaultLoadingManager.resolveURL(pasta + 'manifesto.json')); if (!r.ok) throw new Error('assets3d/manifesto.json: ' + r.status);
  const lista = (await r.json()).modelos, gltf = new GLTFLoader(), cache = new Map(); gltf.setMeshoptDecoder(MeshoptDecoder); let fim = false;
  const solta = cena => { const vistos = new Set(); cena.traverse(o => { if (!o.isMesh) return; vistos.add(o.geometry); for (const m of [].concat(o.material)) { vistos.add(m); for (const k in m) if (m[k] && m[k].isTexture) vistos.add(m[k]); } }); for (const x of vistos) x.dispose(); };
  async function abre(nome) {
    if (!lista[nome]) throw new Error('modelo fora do manifesto: ' + nome);
    const { scene, animations } = await gltf.loadAsync(pasta + lista[nome].arquivo); if (fim) { solta(scene); throw new Error('3D fechado'); }
    scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.forceSinglePass = true; } });      // sem isso, transparente de dois lados é desenhado duas vezes, e o three refaz o material a cada vez
    const malhas = malhasDe(scene); let corpo = null; return { nome, cena: scene, malhas, get corpo() { return corpo ||= corpoDe(malhas); }, clipes: animations, ficha: lista[nome] };
  }
  return {
    // promessa de { nome, cena, malhas: [{ geo, mat, m4 }], corpo, clipes, ficha (a do manifesto) }. Os clones de `cena` dividem geometria e MATERIAL: clone o material antes de mudar cor, brilho ou opacidade de um só
    carrega(nome) { if (!cache.has(nome)) cache.set(nome, abre(nome)); return cache.get(nome); },
    descarta() { fim = true; for (const p of cache.values()) p.then(m => solta(m.cena), () => { }); cache.clear(); },
  };
}
