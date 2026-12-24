/* r3d/provisorio.js — PROVISÓRIO, da fase 1: caixas no lugar do que ainda não tem modelo, um boneco simples e o quadrado do alvo.
   As caixas ocupam exatamente os tiles que barram o jogador: servem para conferir a escala e a colisão. Saem conforme as fases 2 (construções), 3 (árvores), 5 (personagem) e 9 (alvo) entram. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

const T = 1.1, MAX = 4000, GIRO = [0, Math.PI, -Math.PI / 2, Math.PI / 2];      // P.dir: 0 baixo (+Z) · 1 cima · 2 esquerda · 3 direita
const COR = { arvore: 0x3f6b35, obstaculo: 0x8b8578, cerca: 0x9a7047, estrutura: 0xb08a62, doca: 0x8a6440 };

export function criaProvisorio() {
  const grupo = new THREE.Group(), cubo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), mc = new THREE.MeshStandardMaterial({ roughness: .9 });
  const caixas = new THREE.InstancedMesh(cubo, mc, MAX); caixas.castShadow = caixas.receiveShadow = true; caixas.frustumCulled = false; caixas.count = 0; grupo.add(caixas);
  const m4 = new THREE.Matrix4(), cor = new THREE.Color(); let n = 0, falta = 0;
  const poe = (f, w, h, alt, c) => { if (n >= MAX) return; m4.makeScale(w * T - .04, alt, h * T - .04).setPosition(f.x * M, 0, f.y * M); caixas.setMatrixAt(n, m4); caixas.setColorAt(n++, cor.set(c)); };
  function refaz(q) {
    n = 0;
    for (const a of q.arvores) poe(a, 1, 1, a.estagio < 2 ? .6 : 1.6, COR.arvore);
    for (const o of q.obstaculos) poe(o, 1, 1, .5, COR.obstaculo);
    for (const e of q.estruturas) { if (e.tipo === 'doca') poe(e, e.w, e.h, .1, COR.doca); else if (e.solido) poe(e, e.w, e.h, e.liga !== undefined ? .9 : e.tipo === 'casa' ? 3 : 1.2, e.liga !== undefined ? COR.cerca : COR.estrutura); }
    caixas.count = n; caixas.instanceMatrix.needsUpdate = true; caixas.instanceColor.needsUpdate = true;
  }
  const pele = new THREE.MeshStandardMaterial({ color: 0xc58a5c, roughness: .8 }), chapeu = new THREE.MeshStandardMaterial({ color: 0xd9b15c, roughness: .9 }), roupa = new THREE.MeshStandardMaterial({ color: 0x3f5f86, roughness: .9 });
  const boneco = new THREE.Group(), peca = (g, m, y, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(0, y, z); o.castShadow = true; boneco.add(o); };
  peca(new THREE.CapsuleGeometry(.24, .85, 6, 14), roupa, .68); peca(new THREE.SphereGeometry(.17, 16, 12), pele, 1.48); peca(new THREE.ConeGeometry(.07, .16, 8).rotateX(Math.PI / 2), pele, 1.46, .2); peca(new THREE.CylinderGeometry(.3, .32, .05, 18), chapeu, 1.6); grupo.add(boneco);
  const ma = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), qd = new THREE.Shape(), a = T / 2 - .03, b = a - .07;
  qd.moveTo(-a, -a); qd.lineTo(a, -a); qd.lineTo(a, a); qd.lineTo(-a, a); qd.closePath(); { const f = new THREE.Path(); f.moveTo(-b, -b); f.lineTo(-b, b); f.lineTo(b, b); f.lineTo(b, -b); f.closePath(); qd.holes.push(f); }
  const alvo = new THREE.Mesh(new THREE.ShapeGeometry(qd).rotateX(-Math.PI / 2), ma); alvo.position.y = .02; grupo.add(alvo);
  return {
    grupo,
    atualiza(q, dt, mapa) {
      if ((falta -= dt) <= 0) { falta = .5; refaz(q); }      // duas vezes por segundo basta: são coisas paradas
      const j = q.jogador, d = mapa.doca, naDoca = j.x >= d.x * 64 && j.x < (d.x + d.w) * 64 && j.y >= d.y * 64 && j.y < (d.y + d.h) * 64;
      boneco.position.set(j.x * M, (naDoca ? .1 : 0) + j.alt * M + (j.montado ? .9 : 0), j.y * M); boneco.rotation.y = GIRO[j.dir] || 0;
      alvo.visible = !!q.alvo; if (q.alvo) { alvo.position.x = q.alvo.x * M; alvo.position.z = q.alvo.y * M; ma.color.set(q.alvo.bom ? 0xffe680 : 0xffffff); ma.opacity = q.alvo.bom ? .95 : .4; }
    },
    descarta() { grupo.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); caixas.dispose(); for (const m of [mc, pele, chapeu, roupa, ma]) m.dispose(); },
  };
}
