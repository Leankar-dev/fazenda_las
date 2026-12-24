/* r3d/provisorio.js — PROVISÓRIO, da fase 1: um boneco simples (até a fase 5) e o quadrado do alvo (até a fase 9). */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { pisoEm } from './construcoes.js';

const T = 1.1, GIRO = [0, Math.PI, -Math.PI / 2, Math.PI / 2];      // P.dir: 0 baixo (+Z) · 1 cima · 2 esquerda · 3 direita

export function criaProvisorio() {
  const grupo = new THREE.Group();
  const pele = new THREE.MeshStandardMaterial({ color: 0xc58a5c, roughness: .8 }), chapeu = new THREE.MeshStandardMaterial({ color: 0xd9b15c, roughness: .9 }), roupa = new THREE.MeshStandardMaterial({ color: 0x3f5f86, roughness: .9 });
  const boneco = new THREE.Group(), peca = (g, m, y, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(0, y, z); o.castShadow = true; boneco.add(o); };
  peca(new THREE.CapsuleGeometry(.24, .85, 6, 14), roupa, .68); peca(new THREE.SphereGeometry(.17, 16, 12), pele, 1.48); peca(new THREE.ConeGeometry(.07, .16, 8).rotateX(Math.PI / 2), pele, 1.46, .2); peca(new THREE.CylinderGeometry(.3, .32, .05, 18), chapeu, 1.6); grupo.add(boneco);
  const ma = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), qd = new THREE.Shape(), a = T / 2 - .03, b = a - .07;
  qd.moveTo(-a, -a); qd.lineTo(a, -a); qd.lineTo(a, a); qd.lineTo(-a, a); qd.closePath(); { const f = new THREE.Path(); f.moveTo(-b, -b); f.lineTo(-b, b); f.lineTo(b, b); f.lineTo(b, -b); f.closePath(); qd.holes.push(f); }
  const alvo = new THREE.Mesh(new THREE.ShapeGeometry(qd).rotateX(-Math.PI / 2), ma); alvo.position.y = .02; grupo.add(alvo);
  return {
    grupo,
    atualiza(q) {
      const j = q.jogador;
      boneco.position.set(j.x * M, pisoEm(q.estruturas, j.x, j.y) + j.alt * M + (j.montado ? .9 : 0), j.y * M); boneco.rotation.y = GIRO[j.dir] || 0;
      alvo.visible = !!q.alvo; if (q.alvo) { alvo.position.x = q.alvo.x * M; alvo.position.z = q.alvo.y * M; ma.color.set(q.alvo.bom ? 0xffe680 : 0xffffff); ma.opacity = q.alvo.bom ? .95 : .4; }
    },
    descarta() { grupo.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const m of [pele, chapeu, roupa, ma]) m.dispose(); },
  };
}
