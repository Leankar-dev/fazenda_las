/* r3d/discos.js — a sombra de quem está sem sombra (qualidade baixa, ou sombras desligadas): um disco escuro de borda macia no chão, sob cada coisa em pé.
   Sem ele o personagem e os bichos parecem flutuar. São dois desenhos: os parados e os que andam. Num só, a lista inteira subia para a placa a cada quadro, e isso custava mais do que a sombra de verdade. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

const T = 1.1, CABE = [900, 90], ALCANCE = 26, FORCA = .72;
export function criaDiscos() {
  const n = 64, px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 31.5, a = Math.max(0, 1 - r); px[i * 4 + 3] = 255 * Math.min(1, 1.35 * a * a * (3 - 2 * a)); }
  const tex = new THREE.DataTexture(px, n, n); tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ims = CABE.map(n => new THREE.InstancedMesh(geo, mat, n)), grupo = new THREE.Group(), m = new THREE.Matrix4();
  for (const im of ims) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; grupo.add(im); } grupo.visible = false; let c = 0, falta = 0;
  const poe = (i, x, z, rx, rz = rx) => { if (c < CABE[i]) ims[i].setMatrixAt(c++, m.makeScale(rx, 1, rz).setPosition(x, .015, z)); }, manda = i => { const a = ims[i].instanceMatrix; ims[i].count = c; a.clearUpdateRanges(); a.addUpdateRange(0, c * 16); a.needsUpdate = true; };
  return {
    grupo, quantos: () => ims.map(im => im.count),
    /* luz = a de luzDe() · bichos, mata = as partes do 3D (ou null, enquanto carregam) */
    atualiza(q, dt, luz, bichos, mata) {
      const jx = q.jogador.x * M, jz = q.jogador.y * M; mat.opacity = FORCA * Math.min(1, .35 + luz.forca / 3.1 * .65);
      if ((falta -= dt) <= 0) {      // o que não anda: 5 vezes por segundo
        falta = .2; c = 0; for (const e of q.estruturas) if (e.solido && e.liga === undefined && e.tipo !== 'doca') poe(0, e.x * M, e.y * M, e.w * T / 2 * 1.3, e.h * T / 2 * 1.35);
        if (mata) for (const t of mata.itens.values()) for (const p of t.partes) if (p.e.lotes && Math.abs(p.x - jx) < ALCANCE && Math.abs(p.z - jz) < ALCANCE) { const h = p.e.altura * p.escala; poe(0, p.x, p.z, t.arvore ? Math.min(.75, .25 + h * .09) : Math.min(.6, .2 + h * .4)); }
        manda(0);
      }
      c = 0; const alt = q.jogador.montado ? 0 : .52; if (alt) poe(1, jx, jz, alt);
      if (bichos) for (const b of bichos.vivos.values()) if (b.corpo && b.corpo.raiz.visible) { const h = b.corpo.tipo.ficha.altura_m * b.escala, y = b.corpo.raiz.position.y; if (y < 1) poe(1, b.x, b.z, .2 + h * .52); }      // quem voa alto não tem disco
      manda(1);
    },
    descarta() { for (const im of ims) im.dispose(); geo.dispose(); mat.dispose(); tex.dispose(); },
  };
}
