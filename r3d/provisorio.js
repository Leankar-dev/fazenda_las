/* r3d/provisorio.js — PROVISÓRIO: o quadrado do alvo (até a fase 9). */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

const T = 1.1;

export function criaProvisorio() {
  const ma = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), qd = new THREE.Shape(), a = T / 2 - .03, b = a - .07;
  qd.moveTo(-a, -a); qd.lineTo(a, -a); qd.lineTo(a, a); qd.lineTo(-a, a); qd.closePath(); { const f = new THREE.Path(); f.moveTo(-b, -b); f.lineTo(-b, b); f.lineTo(b, b); f.lineTo(b, -b); f.closePath(); qd.holes.push(f); }
  const alvo = new THREE.Mesh(new THREE.ShapeGeometry(qd).rotateX(-Math.PI / 2), ma); alvo.position.y = .02;
  return {
    grupo: alvo,
    atualiza(q) { alvo.visible = !!q.alvo; if (q.alvo) { alvo.position.x = q.alvo.x * M; alvo.position.z = q.alvo.y * M; ma.color.set(q.alvo.bom ? 0xffe680 : 0xffffff); ma.opacity = q.alvo.bom ? .95 : .4; } },
    descarta() { alvo.geometry.dispose(); ma.dispose(); },
  };
}
