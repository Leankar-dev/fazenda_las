/* r3d/capim.js — tufos de capim em volta do jogador e samambaias no chão das matas.
   Cada quadradinho do mundo tem sempre o mesmo tufo: andar não os faz pular. Só existem perto do jogador, e crescem do chão na beira do raio. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { Lote, folhagem, sorte } from './vegetacao.js';

const T = 1.1, TIPOS = [{ modelo: 'capim', chao: 'grama', passo: .46, escala: [.75, .75], vento: .4 }, { modelo: 'samambaia', chao: 'mata', passo: 1.9, escala: [.6, .5], vento: .05 }];

// os tiles onde não nasce nada: construções, terra arada, plantações
export function ocupados(q, largura) {
  const s = new Set(); for (const e of q.estruturas) if (e.solido && e.liga === undefined) for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) s.add(Math.round(e.x / 64 - e.w / 2 + i) + ',' + Math.round(e.y / 64 - e.h / 2 + j));
  if (q.solo) for (let i = 0; i < q.solo.length; i++) if (q.solo[i]) s.add(i % largura + ',' + Math.floor(i / largura));
  for (const c of q.cultivos) s.add(c.tx + ',' + c.ty); return s;
}

export async function criaCapim(modelos, uni, terreno, mapa) {
  const grupo = new THREE.Group(), mats = [], fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), esf = new THREE.Sphere(new THREE.Vector3(), .8); let falta = 0, sujo = 0, cheio = null;
  const tipos = await Promise.all(TIPOS.map(async t => {
    const { malhas } = await modelos.carrega(t.modelo), porNo = t.modelo === 'capim' ? malhas.map(p => [p]) : [malhas];      // o GLB do capim traz 3 tufos diferentes, um por nó
    return { ...t, lotes: porNo.map(l => new Lote(l, l.map(p => { const m = folhagem(p.mat, uni, { vento: t.vento, raio: true }); if (t.modelo === 'capim') m.color.set(0x8fae4a); mats.push(m); return m; }), grupo)) };
  }));
  const cabe = R => { for (const t of tipos) for (const l of t.lotes) l.garante(Math.ceil(Math.PI * R * R / (t.passo * t.passo) / t.lotes.length * 1.1)); }; cabe(uni.uCapim.value);
  return {
    grupo, tipos, ajusta() { falta = 0; },
    atualiza(q, dt, cam) {
      if ((falta -= dt) > 0) return; falta = 1 / 8; const RAIO = uni.uCapim.value; cabe(RAIO); if (sujo-- <= 0) { sujo = 4; cheio = ocupados(q, mapa.largura); }
      fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const cx = q.jogador.x * M, cz = q.jogador.y * M;
      for (const t of tipos) {
        for (const l of t.lotes) l.n = 0; const p = t.passo;
        for (let j = Math.floor((cz - RAIO) / p); j <= (cz + RAIO) / p; j++) for (let i = Math.floor((cx - RAIO) / p); i <= (cx + RAIO) / p; i++) {
          const x = (i + sorte(i, j, 5)) * p, z = (j + sorte(i, j, 6)) * p; if ((x - cx) ** 2 + (z - cz) ** 2 > RAIO * RAIO) continue;
          esf.center.set(x, .2, z); if (!fr.intersectsSphere(esf) || terreno.chaoEm(x / T, z / T) !== t.chao || cheio.has(Math.floor(x / T) + ',' + Math.floor(z / T))) continue;
          const l = t.lotes[Math.floor(sorte(i, j, 8) * t.lotes.length)]; if (l.n >= l.cabe) continue; const e = t.escala[0] + t.escala[1] * sorte(i, j, 7);
          l.poe(m4.compose(pos.set(x, 0, z), q4.setFromAxisAngle(Y, i * 2.4 + j), esc.set(e, e, e)), x, z, sorte(i, j, 9));
        }
        for (const l of t.lotes) l.fecha();
      }
    },
    descarta() { for (const t of tipos) for (const l of t.lotes) l.solta(); for (const m of mats) m.dispose(); },
  };
}
