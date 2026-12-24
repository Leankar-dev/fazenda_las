/* r3d/pesca3d.js — a pesca: os peixes embaixo da água, a linha da ponta da vara até a boia, os anéis na superfície e o peixe se debatendo ao ser recolhido.
   SÓ LÊ quadro.pesca (Pesca.retrato): fase da linha = 'fly' (voa) → 'wait' → 'bite' (a boia afunda) → 'fight' (recolhe). Quem decide se o peixe veio ou se soltou é a pesca.js. */
import * as THREE from './vendor/three.module.js';
import { clone } from './vendor/SkeletonUtils.js';
import { M } from './camera.js';
import { NIVEL } from './terreno.js';
import { enxuga } from './bichos.js';

export const VOO = [.16, .5], BRIGA = .75, PONTA = new THREE.Vector3(0, 2.2, 0);      // quando a boia sai da vara e quando cai (s, Pesca.FLY_T); quanto dura recolher (Pesca.FIGHT_T); a ponta da vara no modelo
const PEIXES = ['perca', 'crappie', 'bagre', 'achiga'], ESCALA = 1.5, PONTOS = 24, ANEIS = 3, FUNDO = [.16, .3];      // os peixes são 1,5 vez os de verdade, para aparecerem; profundidade, em m
const suave = t => t * t * (3 - 2 * t), giraAte = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, sorte = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };

export async function criaPesca(modelos, prepara = async () => { }) {
  const grupo = new THREE.Group(), vivos = new Map(), livres = new Map(), tipos = new Map(), lixo = [], soltos = [], ponta = new THREE.Vector3(), alvo = new THREE.Vector3(), mao = new THREE.Vector3(), meio = new THREE.Vector3(); let volta = 0, fase = '', caiu = 9, fisgado = null;
  // dentro d'água o peixe é uma sombra azulada, pintada POR CIMA da lâmina (que é quase opaca); com os óculos polarizados, as cores aparecem. Fora dela, o material normal
  await Promise.all(PEIXES.map(async n => {
    const m = await modelos.carrega(n), clipes = enxuga(m.clipes, m.cena); let seco = null; m.cena.traverse(o => { if (o.isMesh) { seco = o.material; o.frustumCulled = false; } });
    const molhado = seco.clone(); Object.assign(molhado, { transparent: true, opacity: .5, depthWrite: true }); molhado.color.set(0x5f8fa0); lixo.push(molhado); tipos.set(n, { cena: m.cena, clipes, seco, molhado }); livres.set(n, []);
  }));
  function novo(n) {
    const t = tipos.get(n), raiz = clone(t.cena), mix = new THREE.AnimationMixer(raiz), c = { n, t, raiz, mix, malha: null, acoes: {} }; raiz.traverse(o => { if (o.isMesh) c.malha = o; }); c.malha.castShadow = false;
    for (const k of t.clipes) { const a = mix.clipAction(k); a.play(); a.setEffectiveWeight(0); c.acoes[k.name] = { a, t0: Math.min(...k.tracks.map(x => x.times[0])), dur: k.duration }; } raiz.scale.setScalar(ESCALA); raiz.rotation.order = 'YXZ'; return c;
  }
  const veste = (c, molhado) => { c.malha.material = molhado ? c.t.molhado : c.t.seco; c.malha.renderOrder = molhado ? 1 : 0; };
  const anima = (c, clipe, u) => { for (const k in c.acoes) { const a = c.acoes[k]; a.a.setEffectiveWeight(k === clipe ? 1 : 0); a.a.time = a.t0 + (a.dur - a.t0) * (u % 1) * .9999; } c.mix.update(0); };
  for (const n of PEIXES) { const c = novo(n); veste(c, true); await prepara(c.raiz); veste(c, false); await prepara(c.raiz); livres.get(n).push(c); }

  const boia = await modelos.carrega('boia').then(m => { const o = m.cena.clone(); o.scale.setScalar(1.7); o.visible = false; grupo.add(o); return o; });
  const lg = new THREE.BufferGeometry(), pontos = Array.from({ length: PONTOS }, () => new THREE.Vector3()); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PONTOS * 3).map((_, i) => i % 3 ? 0 : i / 3), 3)); const lm = new THREE.LineBasicMaterial({ color: 0xf4f6f0, transparent: true, opacity: .85 }), linha = new THREE.Line(lg, lm); linha.frustumCulled = false; linha.visible = false; linha.renderOrder = 2; grupo.add(linha); linha.userData.pontos = pontos;
  // position.x = qual ponto; o lugar vai por uniforme. Reenviar um buffer de vértices por quadro derruba o fps (ver enxame() em mata.js)
  lm.onBeforeCompile = s => { s.uniforms.pontos = { value: pontos }; s.vertexShader = `uniform vec3 pontos[${PONTOS}];\n` + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = pontos[int(position.x)];'); };
  lixo.push(lg, lm);
  const ag = new THREE.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2), aneis = Array.from({ length: ANEIS }, () => { const m = new THREE.MeshBasicMaterial({ color: 0xe8f4f4, transparent: true, opacity: 0, depthWrite: false }), o = new THREE.Mesh(ag, m); o.visible = false; o.renderOrder = 2; grupo.add(o); lixo.push(m); return o; }); lixo.push(ag);
  await prepara(grupo);

  return {
    grupo, vivos, livres, boia, linha, aneis, soltos, ponta,
    /* vara = a peça na mão do jogador (ferramentas.js), já posicionada neste quadro, ou null */
    atualiza(q, dt, vara) {
      volta++; const l = q.pesca.linha, j = q.jogador; if (!l) fase = ''; else if (l.fase !== fase) { if (l.fase === 'wait') caiu = 0; fase = l.fase; } caiu += dt;
      mao.set(j.x * M, 1.1, j.y * M); if (vara && vara.children[0]) { vara.updateWorldMatrix(true, true); ponta.copy(PONTA); vara.children[0].children[0].localToWorld(ponta); } else ponta.copy(mao).setY(1.8);
      // a boia: sai da ponta da vara num arco, boia, afunda na mordida e vem com o peixe
      boia.visible = !!l; linha.visible = !!l && !!vara;
      if (l) {
        const cx = l.x * M, cz = l.y * M, afunda = l.fase === 'bite' || l.fase === 'fight' ? l.afunda : 0;
        if (l.fase === 'fly') { const u = Math.max(0, Math.min(1, (l.t - VOO[0]) / (VOO[1] - VOO[0]))); boia.position.lerpVectors(ponta, meio.set(cx, NIVEL, cz), u); boia.position.y += Math.sin(u * Math.PI) * .9 - (1 - u) * .25; }
        else if (l.fase === 'fight') { const u = suave(Math.min(1, l.t / BRIGA)); boia.position.set(cx + (mao.x - cx) * u * .72, NIVEL - .05 + Math.sin(Math.min(1, u * 1.1) * Math.PI * .62) * 1.15, cz + (mao.z - cz) * u * .72); }
        else boia.position.set(cx, NIVEL + Math.sin(q.tempo * 3) * .012 - afunda * .1 + (afunda ? Math.sin(q.tempo * 30) * .02 : 0), cz);
        const d = ponta.distanceTo(boia.position), barriga = l.fase === 'fight' ? .03 : l.fase === 'fly' ? .12 : Math.min(.55, d * .13);      // esticada ao recolher, frouxa ao esperar
        for (let i = 0; i < PONTOS; i++) { const u = i / (PONTOS - 1); pontos[i].set(ponta.x + (boia.position.x - ponta.x) * u, Math.max(ponta.y + (boia.position.y + .1 - ponta.y) * u - Math.sin(u * Math.PI) * barriga, NIVEL + .01), ponta.z + (boia.position.z - ponta.z) * u); }
      }
      // anéis: um só quando a boia cai, em série enquanto o peixe puxa
      const puxa = l && (l.fase === 'bite' || l.fase === 'fight' && l.t < .3); aneis.forEach((a, i) => { const u = puxa ? (q.tempo * 1.5 + i / ANEIS) % 1 : l && l.fase !== 'fly' && caiu < 1.4 ? caiu / 1.4 - i * .16 : -1; a.visible = u > 0 && u < 1; if (!a.visible) return; a.position.set(l.x * M, NIVEL + .012, l.y * M); a.scale.setScalar(.08 + u * .85); a.material.opacity = .65 * (1 - u); });
      for (const f of q.pesca.peixes) {
        let b = vivos.get(f.id); if (!b) { const c = livres.get(f.especie).pop() || novo(f.especie); vivos.set(f.id, b = { c, giro: Math.PI / 2 - f.ang, fundo: FUNDO[0] + (FUNDO[1] - FUNDO[0]) * sorte(f.id), solta: 0, molhado: null, p: new THREE.Vector3(f.x * M, NIVEL - .3, f.y * M) }); grupo.add(c.raiz); } b.volta = volta;
        const c = b.c, preso = f.estado === 'hooked', briga = preso && l && l.fase === 'fight'; b.giro = giraAte(b.giro, Math.PI / 2 - f.ang, 1 - Math.exp(-dt * 7)); alvo.set(f.x * M, NIVEL - (f.estado === 'attract' || preso ? .1 : b.fundo), f.y * M);
        if (briga) { fisgado = f.id; alvo.copy(boia.position); alvo.y -= .3; b.p.lerp(alvo, 1 - Math.exp(-dt * 22)); b.solta = 0; } else if (b.p.distanceTo(alvo) > .4 && b.solta < 1) { b.solta += dt * 2.2; b.p.lerp(alvo, 1 - Math.exp(-dt * 9)); } else { b.p.copy(alvo); b.solta = 0; }      // o que se soltou cai de volta na água
        const agua = b.p.y < NIVEL + .05; if (agua !== b.molhado) { b.molhado = agua; veste(c, agua); }
        c.raiz.position.copy(b.p); c.raiz.rotation.set(briga ? -1.1 : 0, b.giro, 0); anima(c, preso ? 'flop' : 'swim', preso ? q.tempo * 2 : f.t * .16);
      }
      for (const t of tipos.values()) { t.molhado.opacity = q.pesca.nitido ? .92 : .5; t.molhado.color.set(q.pesca.nitido ? 0xffffff : 0x5f8fa0); }
      for (const [id, b] of vivos) if (b.volta !== volta) { vivos.delete(id); if (id === fisgado) { soltos.push({ c: b.c, p: b.p, t: 0 }); fisgado = null; } else { grupo.remove(b.c.raiz); livres.get(b.c.n).push(b.c); } }
      if (!l) fisgado = null;
      for (let i = soltos.length - 1; i >= 0; i--) { const s = soltos[i]; s.t += dt; s.p.lerp(mao, 1 - Math.exp(-dt * 9)); s.c.raiz.position.copy(s.p); anima(s.c, 'flop', q.tempo * 2); s.c.raiz.scale.setScalar(ESCALA * Math.max(.05, 1 - Math.max(0, s.t - .2) / .2)); if (s.t > .4) { soltos.splice(i, 1); grupo.remove(s.c.raiz); s.c.raiz.scale.setScalar(ESCALA); livres.get(s.c.n).push(s.c); } }      // o pescado vai para a mão e some no cesto
    },
    descarta() { const c = [...vivos.values()].map(b => b.c).concat(soltos.map(s => s.c), ...livres.values()); for (const x of c) { x.mix.stopAllAction(); x.mix.uncacheRoot(x.raiz); x.malha.skeleton.dispose(); } vivos.clear(); for (const x of lixo) x.dispose(); },
  };
}
