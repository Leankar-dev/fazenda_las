/* r3d/personagem.js — Elias, Karen e Leandro: o corpo vem dos clipes do GLB; os PÉS e as MÃOS são resolvidos por cima (IK de dois ossos).
   Por que não só os clipes: neles a velocidade do pé no apoio varia de 0,5 a 2,1 m por ciclo, e o jogo anda a 3 m/s ou mais; nenhum ritmo de clipe evita que patine.
   Aqui o pé que apoia fica PRESO no ponto do mundo em que tocou, até levantar. O ritmo é o P.passo do jogo, o mesmo que toca o som. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';
import { pisoEm } from './construcoes.js';
import { FERRAMENTAS, copia, maosDe, mistura, novaPose, poseDe } from './ferramentas.js';

const GIRO = [0, Math.PI, -Math.PI / 2, Math.PI / 2];      // P.dir: 0 baixo (+Z) · 1 cima · 2 esquerda · 3 direita
const PASSO = 8 / (2 * Math.PI), FADE = .18, FADE_ACAO = .09;      // ciclos por unidade de P.passo (WALK_FREQ do game.js); transições, em s
export const MODELOS = { fazendeiro: 'elias', fazendeira: 'karen', leandro: 'leandro' };      // CHARACTERS do game.js → manifesto
const MONTADO = { pesca: null, jogador: { montado: true, acao: 'parado', ferramenta: '', detalhe: '', t: 0 } };      // na sela: sem ferramenta nem luvas
const REF = 1.897, CIMA = new THREE.Vector3(0, 1, 0), LADOS = ['Left', 'Right'];
const prende = (v, a, b) => Math.max(a, Math.min(b, v)), faixa = (a, b, v) => { const t = prende((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, frac = v => v - Math.floor(v);
const giraAte = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3(), ve = new THREE.Vector3(), vf = new THREE.Vector3(), m1 = new THREE.Matrix4();
const poeMundo = (osso, q) => { osso.quaternion.copy(osso.parent.getWorldQuaternion(q3).invert()).multiply(q); osso.updateMatrixWorld(true); };      // giro do osso em coordenadas do mundo

/* Dois ossos (a → b → c) até o alvo; o joelho ou cotovelo dobra para o lado do `polo`. Fora do alcance, estica até onde dá. */
export function alcanca(a, b, c, alvo, polo) {
  a.getWorldPosition(va); b.getWorldPosition(vb); c.getWorldPosition(vc); const l1 = va.distanceTo(vb), l2 = vb.distanceTo(vc);
  vd.subVectors(alvo, va); const d = prende(vd.length(), Math.abs(l1 - l2) + .01, (l1 + l2) * .999); vd.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); ve.copy(polo).addScaledVector(vd, -polo.dot(vd)).normalize();
  ve.multiplyScalar(h).addScaledVector(vd, x).normalize();      // de a para o novo joelho
  a.getWorldQuaternion(q2); poeMundo(a, q1.setFromUnitVectors(vb.sub(va).normalize(), ve).multiply(q2));
  b.getWorldPosition(vb); c.getWorldPosition(vc); vf.copy(va).addScaledVector(vd, d).sub(vb).normalize(); b.getWorldQuaternion(q2); poeMundo(b, q1.setFromUnitVectors(vc.sub(vb).normalize(), vf).multiply(q2));
}

/* A mão: o eixo que atravessa o punho (dedinho → polegar), a palma e onde fica o cabo, medidos nos ossos dos dedos. */
function mao(osso, lado) {
  const o = k => osso(lado + k), h = o('Hand'), loc = k => h.worldToLocal(o(k).getWorldPosition(new THREE.Vector3())), y = new THREE.Vector3(0, 1, 0), i = loc('HandIndex1'), m = loc('HandMiddle1'), eixo = i.clone().sub(loc('HandPinky1')).setY(0).normalize();
  const palma = new THREE.Vector3().crossVectors(eixo, y), dobra = loc('HandMiddle3').sub(m).setY(0), sinal = Math.sign(palma.dot(dobra)) || 1; palma.multiplyScalar(sinal);
  const esc = m.y / .12, centro = palma.clone().multiplyScalar(.036 * esc).addScaledVector(y, .088 * esc).addScaledVector(eixo, .004);
  const dedos = []; for (const d of ['Index', 'Middle', 'Ring', 'Pinky']) [1.05, 1.35, .8].forEach((g, k) => dedos.push([o('Hand' + d + (k + 1)), g, false])); dedos.push([o('HandThumb1'), .25, true], [o('HandThumb2'), .5, true], [o('HandThumb3'), .6, true]);
  return { braco: o('Arm'), ante: o('ForeArm'), mao: h, eixo, palma, sinal, centro, dedos, baseInv: new THREE.Quaternion().setFromRotationMatrix(m1.makeBasis(eixo, y, new THREE.Vector3().crossVectors(eixo, y))).invert(), solta: h.quaternion.clone(), dirMao: h.position.clone().normalize() };
}
const fecha = (m, k) => {      // dobra os dedos em volta do cabo; o polegar vem por cima, pelo outro lado
  if (k < .01) return; m.mao.getWorldQuaternion(q2); vd.copy(CIMA).cross(m.palma).applyQuaternion(q2).normalize(); ve.copy(m.eixo).cross(m.palma).applyQuaternion(q2).normalize();
  for (const [d, g, polegar] of m.dedos) { d.getWorldQuaternion(q2); poeMundo(d, q1.setFromAxisAngle(polegar ? ve : vd, g * k).multiply(q2)); }
};
/* Leva a mão a segurar em `ponto` um cabo de direção `eixo` (dedinho → polegar). A mão gira em volta do cabo até ficar na linha do antebraço, e metade da torção que sobra vai para o antebraço: sem isso o punho parece um papel de bala. */
const pulso = new THREE.Vector3(), dir = new THREE.Vector3(), lado3 = new THREE.Vector3(), qm = new THREE.Quaternion();
function segura(m, ponto, eixo, polo) {
  pulso.copy(ponto);
  for (let i = 0; i < 3; i++) {
    alcanca(m.braco, m.ante, m.mao, pulso, polo); m.mao.getWorldPosition(va); m.ante.getWorldPosition(vb); dir.subVectors(va, vb).normalize(); const c = dir.dot(eixo); dir.addScaledVector(eixo, -c);
    if (dir.lengthSq() < .02) dir.copy(m.palma).applyQuaternion(m.mao.getWorldQuaternion(q2)).addScaledVector(eixo, -dir.dot(eixo)); dir.normalize();
    qm.setFromRotationMatrix(m1.makeBasis(eixo, dir, lado3.crossVectors(eixo, dir))).multiply(m.baseInv); pulso.copy(m.centro).applyQuaternion(qm).negate().add(ponto);
  }
  alcanca(m.braco, m.ante, m.mao, pulso, polo);
  // torção em volta do antebraço
  m.ante.getWorldQuaternion(q1); q2.copy(q1).invert().multiply(qm).multiply(q3.copy(m.solta).invert()); const s = q2.x * m.dirMao.x + q2.y * m.dirMao.y + q2.z * m.dirMao.z; let g = 2 * Math.atan2(s, q2.w); g = Math.atan2(Math.sin(g), Math.cos(g));
  m.ante.quaternion.multiply(q1.setFromAxisAngle(m.dirMao, g * .5)); m.ante.updateMatrixWorld(true); poeMundo(m.mao, qm);
}

/* Luvas de couro: os triângulos da pele que seguem os ossos da mão, um pouco estufados. Não há modelo de luva nos assets, e assim ela veste as três pessoas sem furar. */
function criaLuvas(cena, mat) {
  let pele = null; cena.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'pele') pele = o; }); if (!pele) return null;
  const { skinIndex: I, skinWeight: W } = pele.geometry.attributes, ix = pele.geometry.index, eMao = pele.skeleton.bones.map(b => /Hand/.test(b.name)), dentro = i => { let s = 0; for (let k = 0; k < 4; k++) if (eMao[I.getComponent(i, k)]) s += W.getComponent(i, k); return s > .3; }, lista = [];
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(dentro)) lista.push(...t); }
  const geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, pele.geometry.attributes[k]); geo.setIndex(lista);
  const luva = new THREE.SkinnedMesh(geo, mat); luva.name = 'luvas'; luva.frustumCulled = false; luva.receiveShadow = true; luva.visible = false; pele.parent.add(luva); luva.position.copy(pele.position); luva.quaternion.copy(pele.quaternion); luva.scale.copy(pele.scale); luva.bind(pele.skeleton, pele.bindMatrix); return luva;
}

/* O mesmo formato de vértice em todas as malhas: a placa compila um shader por formato, no PRIMEIRO desenho. O cabelo e os óculos do Leandro vêm diferentes, e trocar para ele travava o jogo por mais de 100 ms. */
function igualaUv(geo) {
  const u = geo.attributes.uv, n = geo.attributes.position.count; if (u && u.array instanceof Float32Array && !u.isInterleavedBufferAttribute) return;
  const a = new Float32Array(n * 2); if (u) for (let i = 0; i < n; i++) { a[i * 2] = u.getX(i); a[i * 2 + 1] = u.getY(i); } geo.setAttribute('uv', new THREE.BufferAttribute(a, 2));
}

/* Uma pessoa carregada: esqueleto, clipes e medidas. O GLB é usado direto, sem clonar: só há um jogador (clonar exigiria SkeletonUtils.clone). */
function pessoa(m, matLuva, branco, sombra) {
  const cena = m.cena, osso = n => cena.getObjectByName('mixamorig' + n) || cena.getObjectByName('mixamorig:' + n), mix = new THREE.AnimationMixer(cena), acoes = {}, malhas = [];
  cena.position.set(0, 0, 0); cena.quaternion.identity(); cena.updateMatrixWorld(true); cena.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = !/^(cilios|sobrancelha|olho|armacao)$/.test(o.material.name); o.customDepthMaterial = sombra; o.material.shadowSide = THREE.DoubleSide; igualaUv(o.geometry); if (!o.material.map) { o.material.map = branco; o.material.needsUpdate = true; } malhas.push(o); } });      // sem textura (a armação dos óculos), seria um shader só dela, compilado no meio do jogo
  for (const c of m.clipes) { const a = mix.clipAction(c); a.play(); a.setEffectiveWeight(0); acoes[c.name] = { a, t0: Math.min(...c.tracks.map(t => t.times[0])), fim: c.duration, peso: 0 }; }      // os clipes começam um quadro depois do zero
  const p = o => o.getWorldPosition(new THREE.Vector3()), pernas = LADOS.map(l => {
    const [coxa, joelho, pe, dedo] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(k => osso(l + k)), a = p(pe), t = p(dedo);
    return { coxa, joelho, pe, dedo, quadril: p(coxa), alt: a.y, tz: t.z - a.z, ty: t.y, z0: a.z, qPe: pe.getWorldQuaternion(new THREE.Quaternion()), qDedo: dedo.getWorldQuaternion(new THREE.Quaternion()), compr: p(coxa).distanceTo(p(joelho)) + p(joelho).distanceTo(a), x: (l === 'Left' ? 1 : -1) * .1 * m.ficha.altura_m / REF };
  });
  return { cena, osso, mix, acoes, malhas, pernas, quadris: osso('Hips'), quadrilY: p(osso('Hips')).y, peito: osso('Spine2'), peito0: p(osso('Spine2')), esq: mao(osso, 'Left'), dir: mao(osso, 'Right'), esc: m.ficha.altura_m / REF, vel: m.ficha.vel_mps, luva: criaLuvas(cena, matLuva) };
}

export async function criaPersonagem(modelos, ferramentas, quem, prepara = async () => { }) {
  const corpo = new THREE.Group(); corpo.name = 'jogador';
  const matLuva = new THREE.MeshStandardMaterial({ color: 0xb8854a, roughness: .85 }); matLuva.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += normalize( objectNormal ) * .0035;'); };
  const branco = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); branco.colorSpace = THREE.SRGBColorSpace; branco.needsUpdate = true;
  const sombra = new THREE.MeshDepthMaterial();      // um só para todas as malhas e pessoas: um shader de sombra por material seria compilado na hora da troca
  const prontas = new Map(); let fim = false, eu = null, querendo = '';
  const carrega = n => { if (!prontas.has(n)) prontas.set(n, modelos.carrega(MODELOS[n] || MODELOS.fazendeiro).then(async m => { const p = pessoa(m, matLuva, branco, sombra); if (!fim) await prepara(p.cena, !!eu); return p; })); return prontas.get(n); };
  let naMao = null, leva = null;      // a ferramenta presa à mão e o nome dela
  const veste = p => { if (eu) corpo.remove(eu.cena); eu = p; corpo.add(p.cena); naMao = null; for (const f of p2) f.modo = 'novo'; };
  // troca de pessoa: a antiga fica em cena até a nova estar baixada, com texturas e shaders prontos
  const troca = n => { if (querendo === n) return; querendo = n; carrega(n).then(p => { if (!fim && querendo === n) veste(p); }, e => console.error(e)); };

  const pos = new THREE.Vector3(), antes = new THREE.Vector3(), vel = new THREE.Vector3(), desl = new THREE.Vector3(), alvo = new THREE.Vector3(), polo = new THREE.Vector3(), eixo = new THREE.Vector3(), qc = new THREE.Quaternion(), joe = new THREE.Vector3();
  const p2 = LADOS.map(() => ({ modo: 'novo', p: new THREE.Vector3(), de: new THREE.Vector3(), para: new THREE.Vector3(), giro: 0, giroDe: 0, s0: 0, t: 0, incl: 0 }));      // os dois pés, em coordenadas do MUNDO
  const pose = novaPose(), velha = novaPose(), agora = novaPose(); let fonte = '', tFonte = 1, giro = 0, dirAnt = -1, passoAnt = null, loco = 0, sobe = 0, chaoY = 0;
  for (const p of [pose, velha, agora]) copia(p, FERRAMENTAS.forcado.leva);
  if (quem) { querendo = quem; veste(await carrega(quem)); }

  function anima(q, j, dt, rapidez) {
    const usa = j.acao in FERRAMENTAS ? FERRAMENTAS[j.acao] : null, w = {}, andando = rapidez > .25 && !usa;
    if (j.montado) w.ride = 1; else if (usa) { const c = j.detalhe === 'pickTree' ? 0 : usa.corpo; w[usa.clipe] = c; w.idle = 1 - c; } else if (j.acao === 'pesca') w.fish = 1;
    else if (andando) { const c = prende((rapidez - eu.vel.walk) / (eu.vel.run * 1.15 - eu.vel.walk), 0, 1); w.run = c; w.walk = 1 - c; } else w.idle = 1;      // anda e corre se misturam pela velocidade (vel_mps do manifesto)
    const k = dt / (usa ? FADE_ACAO : FADE); let soma = 0;
    for (const n in eu.acoes) { const a = eu.acoes[n], d = (w[n] || 0) - a.peso; a.peso += prende(d, -k, k); soma += a.peso; }
    const ciclo = frac(j.passo * PASSO - .25), golpe = u => u < .55 ? u / .55 * .58 : .58 + (u - .55) / .45 * .42;      // no clipe `use` a batida é em 0,58; no jogo, em 0,55
    for (const n in eu.acoes) {
      const a = eu.acoes[n]; a.a.setEffectiveWeight(soma > 0 ? a.peso / soma : +(n === 'idle'));
      if (n === 'walk' || n === 'run') a.u = ciclo; else if (usa && n === usa.clipe) a.u = n === 'use' ? golpe(j.t) : j.t; else if (n === 'use' || n === 'water' || n === 'pick') a.u = Math.min(1, (a.u || 0) + dt / .4); else a.u = frac(q.tempo / (a.fim - a.t0));      // saindo de uma ação: o clipe termina, não congela
      a.a.time = a.t0 + a.u * (a.fim - a.t0) * .9999;
    }
    eu.mix.update(0); loco = eu.acoes.walk.peso + eu.acoes.run.peso;
    return ciclo;
  }

  /* Pés: no apoio, parado no mundo; no ar, do ponto de onde saiu ao ponto em que vai tocar (previsto pela velocidade). */
  function pes(q, dt, ciclo, ritmo, rapidez) {
    const corre = prende((rapidez - 1.5) / 1.8, 0, 1), T = ritmo > 0 ? 1 / ritmo : 0, andando = ritmo > 0, apoio = andando ? Math.min(.62 - .26 * corre, .74 * eu.esc / Math.max(.1, rapidez * T)) : 1;
    p2.forEach((f, i) => {
      const L = eu.pernas[i], outro = p2[1 - i], v = frac(ciclo + i * .5); alvo.set(L.x * (1 - .45 * corre * +andando), 0, L.z0).applyAxisAngle(CIMA, giro).add(pos);
      if (f.modo === 'novo') { f.p.copy(alvo); f.p.y = pisoEm(q.estruturas, alvo.x / M, alvo.z / M); f.giro = giro; f.modo = 'chao'; f.incl = 0; }
      const longe = Math.hypot(f.p.x - alvo.x, f.p.z - alvo.z);
      if (f.modo === 'chao') {
        if (andando ? v >= apoio && v < .97 : !outro.passo && (longe > .07 || Math.abs(Math.atan2(Math.sin(f.giro - giro), Math.cos(f.giro - giro))) > .5) || longe > .75 * eu.esc) { f.modo = 'ar'; f.de.copy(f.p); f.giroDe = f.giro; f.t = 0; f.s0 = v; f.incl0 = f.incl; f.passo = !andando; }
        else { const s = andando ? v / apoio : 0; f.incl = andando && v < apoio ? -.2 * (1 - faixa(0, .16, s)) * (1 - corre) + (.55 + .3 * corre) * faixa(.55, 1, s) * Math.min(1, rapidez) : f.incl * Math.exp(-dt * 14); }
      }
      if (f.modo === 'ar') {
        let dur; if (andando) { const falta = v >= apoio ? (1 - v) * T : 0; f.para.copy(alvo).addScaledVector(vel, falta + apoio * T * .5); f.t = v >= apoio ? Math.max(f.t, (v - f.s0) / Math.max(.05, 1 - f.s0)) : Math.min(1, f.t + dt / .06); dur = 1; } else { f.para.copy(alvo); f.t += dt / .2; }
        const s = Math.min(1, f.t), e = faixa(0, 1, s), alto = andando ? .07 + .16 * corre : .07; f.para.y = pisoEm(q.estruturas, f.para.x / M, f.para.z / M);
        f.p.lerpVectors(f.de, f.para, e); f.p.y += alto * eu.esc * Math.sin(Math.PI * Math.pow(s, .8)); f.giro = giraAte(f.giroDe, giro, e); f.incl = andando ? (f.incl0 + .35 * corre * Math.sin(Math.PI * Math.min(1, s * 1.6))) * (1 - faixa(.25, .85, s)) - .2 * (1 - corre) * faixa(.7, 1, s) : .35 * Math.sin(Math.PI * s);
        if (s >= 1) { f.p.copy(f.para); f.modo = 'chao'; f.passo = false; }
      }
    });
    // quadril: baixa um pouco ao andar, sobe e desce duas vezes por ciclo, e nunca fica alto a ponto de arrancar do chão um pé que apoia
    const meio = Math.cos(4 * Math.PI * (ciclo - apoio / 2)), y = eu.quadris.getWorldPosition(va).y - corpo.position.y, livre = (eu.quadrilY - (.015 + .025 * corre) * eu.esc + meio * (corre > .5 ? -.028 : .014) * eu.esc);
    let dy = (livre - y) * Math.min(1, loco); quadril(dy); dy = 0;
    p2.forEach((f, i) => { const L = eu.pernas[i]; if (f.modo !== 'chao') return; tornozelo(f, L, alvo); L.coxa.getWorldPosition(va); const h2 = (va.x - alvo.x) ** 2 + (va.z - alvo.z) ** 2, r = L.compr * .995; dy = Math.min(dy, alvo.y + Math.sqrt(Math.max(.04, r * r - h2)) - va.y); });
    sobe += (dy - sobe) * (dy < sobe ? 1 : Math.min(1, dt * 14)); quadril(sobe);
    p2.forEach((f, i) => { const L = eu.pernas[i]; tornozelo(f, L, alvo); joe.set(Math.sin(corpo.rotation.y) + L.x * Math.cos(corpo.rotation.y), 0, Math.cos(corpo.rotation.y) - L.x * Math.sin(corpo.rotation.y)); alcanca(L.coxa, L.joelho, L.pe, alvo, joe);
      qm.setFromAxisAngle(CIMA, f.giro).multiply(q1.setFromAxisAngle(vd.set(1, 0, 0), f.incl)); poeMundo(L.pe, qc.copy(qm).multiply(L.qPe)); qm.setFromAxisAngle(CIMA, f.giro).multiply(q1.setFromAxisAngle(vd.set(1, 0, 0), f.modo === 'chao' ? Math.min(0, f.incl) : f.incl * .6)); poeMundo(L.dedo, qc.copy(qm).multiply(L.qDedo)); });
  }
  const quadril = dy => { const h = eu.quadris; h.getWorldPosition(va).y += dy; h.position.copy(h.parent.worldToLocal(va)); h.updateMatrixWorld(true); };
  // o tornozelo, com o pé inclinado: apoiado na ponta (calcanhar sobe) ou no calcanhar
  const tornozelo = (f, L, s) => { const c = Math.cos(f.incl), n = Math.sin(f.incl), ay = L.alt - L.ty; let y, z; if (f.incl > 0) { z = L.tz + ay * n - L.tz * c; y = L.ty + ay * c + L.tz * n; } else { z = 0; y = L.alt; } return s.set(0, y, z).applyAxisAngle(CIMA, f.giro).add(f.p); };

  function maos(q, j, dt, ciclo) {
    const acao = j.acao, nome = acao in FERRAMENTAS ? acao : acao === 'pesca' ? 'vara' : j.ferramenta, linha = q.pesca && q.pesca.linha, peca = j.montado ? null : ferramentas.peca(nome, acao === 'pesca' ? linha : null);
    if (eu.luva) eu.luva.visible = nome === 'luvas' && !j.montado;
    if (peca !== naMao || leva !== nome) { if (naMao) naMao.removeFromParent(); naMao = peca; leva = nome; if (peca) eu.dir.mao.add(peca); }
    const agindo = acao === nome || acao === 'pesca', f = nome + (agindo ? '!' : ''); if (f !== fonte) { copia(velha, agora); tFonte = 0; if (fonte.replace('!', '') !== nome) tFonte = 1; fonte = f; } tFonte = Math.min(1, tFonte + dt / (agindo && acao !== 'pesca' ? FADE_ACAO : FADE));
    const e = eu.esc, y = corpo.rotation.y, ponto = (p, s) => s.copy(p).multiplyScalar(e).applyAxisAngle(CIMA, y).add(corpo.position);
    if (peca && poseDe(pose, nome, acao, j.t, j.detalhe, linha, q.tempo)) {
      if (!agindo) {      // levando: a mão acompanha o peito e balança com o passo
        eu.peito.getWorldPosition(vc).sub(corpo.position).applyAxisAngle(CIMA, -y).sub(eu.peito0); const b = Math.sin(2 * Math.PI * ciclo) * loco, corre = eu.acoes.run.peso;
        pose.p.addScaledVector(vc, 1 / e); pose.p.z += b * .07 + corre * .07; pose.p.y += corre * .06 + Math.abs(b) * .015;
      }
      mistura(agora, velha, pose, faixa(0, 1, tFonte));
      eixo.set(0, 1, 0).applyQuaternion(agora.q).applyAxisAngle(CIMA, y); polo.set(-.55, -.5, -.7).applyAxisAngle(CIMA, y); ponto(agora.p, desl); segura(eu.dir, desl, eixo, polo); fecha(eu.dir, 1);
      // a ferramenta é filha do osso da mão: vai aonde a mão foi parar de verdade, mesmo se o braço não alcançou a pose
      eu.dir.mao.updateMatrixWorld(); q1.setFromAxisAngle(CIMA, y).multiply(agora.q); peca.quaternion.copy(eu.dir.mao.getWorldQuaternion(q2).invert()).multiply(q1); peca.position.copy(eu.dir.centro).addScaledVector(vc.set(0, 1, 0).applyQuaternion(peca.quaternion), -agora.pd); peca.updateMatrixWorld(true);
      if (agora.esq > .01) { desl.set(0, agora.pe, 0).applyMatrix4(peca.matrixWorld); vf.copy(eu.esq.centro).applyMatrix4(eu.esq.mao.matrixWorld); desl.lerpVectors(vf.clone(), desl, agora.esq); polo.set(.55, -.5, -.7).applyAxisAngle(CIMA, y); segura(eu.esq, desl, eixo, polo); fecha(eu.esq, agora.esq); }
      return;
    }
    const m = acao === 'luvas' && maosDe(j.detalhe, j.t, q.tempo); if (!m) { fecha(eu.dir, .25); fecha(eu.esq, .25); return; }
    const peso = faixa(0, .25, j.t) * (1 - faixa(.8, 1, j.t)); [[eu.dir, m[0], -1], [eu.esq, m[1], 1]].forEach(([k, p, s]) => { k.mao.getWorldPosition(vc); ponto(p, desl); desl.lerpVectors(vc.clone(), desl, peso); polo.set(.6 * s, -.6, -.4).applyAxisAngle(CIMA, y); alcanca(k.braco, k.ante, k.mao, desl, polo); fecha(k, .6); });
  }

  /* Na sela: o quadril senta no lombo, os pés vão aos estribos e as mãos às rédeas, tudo medido a partir do assento. O tronco é do clipe `ride`. */
  const punho = [new THREE.Vector3(), new THREE.Vector3()]; let comRedeas = false;
  function cavalga(sela) {
    maos(MONTADO, MONTADO.jogador, 0, 0); eu.quadris.getWorldPosition(va); quadril(sela.p.y + .1 * eu.esc - va.y);
    const y = sela.giro, e = eu.esc, S = sela.escala, no = (x, h, z, s) => s.set(x, h, z).applyAxisAngle(CIMA, y).add(sela.p);
    eu.pernas.forEach((L, i) => { const s = i ? -1 : 1; no(.36 * S * s, -.74 * e, .1 * e, alvo); polo.set(.55 * s, .15, 1).applyAxisAngle(CIMA, y); alcanca(L.coxa, L.joelho, L.pe, alvo, polo); qm.setFromAxisAngle(CIMA, y).multiply(q1.setFromAxisAngle(vd.set(1, 0, 0), -.12)); poeMundo(L.pe, qc.copy(qm).multiply(L.qPe)); poeMundo(L.dedo, qc.copy(qm).multiply(L.qDedo)); });
    [eu.esq, eu.dir].forEach((m, i) => { const s = i ? -1 : 1; no(.09 * s, .3 * e, .4 * e, desl); eixo.set(.25 * s, .95, .1).applyAxisAngle(CIMA, y).normalize(); polo.set(.5 * s, -.8, -.4).applyAxisAngle(CIMA, y); segura(m, desl, eixo, polo); fecha(m, 1); punho[i].copy(m.centro).applyMatrix4(m.mao.matrixWorld); });
    comRedeas = true;
  }

  return {
    punhos: () => comRedeas ? punho : null,      // [esquerda, direita] segurando as rédeas neste quadro
    grupo: corpo, atual: () => querendo, get pessoa() { return eu; }, pes: p2, ferramenta: () => naMao, prontas,
    /* sela = { p, giro, escala } do cavalo montado (bichos.js), ou null */
    atualiza(q, dt, sela = null) {
      const j = q.jogador; comRedeas = false; if (j.quem) troca(j.quem); if (!eu) return;
      pos.set(j.x * M, 0, j.y * M); desl.subVectors(pos, antes); antes.copy(pos); const pulou = passoAnt === null || desl.length() > 1;      // dormiu, desmaiou, começou: sem passo gigante
      const dp = pulou ? 0 : j.passo - passoAnt; passoAnt = j.passo; if (pulou) { vel.set(0, 0, 0); for (const f of p2) f.modo = 'novo'; }
      const ritmo = dt > 0 && dp > 0 && !j.montado ? dp * PASSO / dt : 0; if (dt > 0 && !pulou) { desl.divideScalar(dt); if (ritmo > 0 || j.montado) vel.lerp(desl, Math.min(1, dt * 20)); else vel.set(0, 0, 0); }
      const rapidez = vel.length(), agindo = j.acao in FERRAMENTAS || j.acao === 'pesca';
      // o corpo olha para onde anda; nas ações, e quando o jogo vira o jogador parado, manda o P.dir
      if (pulou) { giro = GIRO[j.dir] || 0; corpo.rotation.y = giro; } else if (rapidez > .3 && !agindo) giro = Math.atan2(vel.x, vel.z); else if (agindo || j.dir !== dirAnt) giro = GIRO[j.dir] || 0; dirAnt = j.dir;
      corpo.rotation.y = giraAte(corpo.rotation.y, giro, 1 - Math.exp(-dt * (agindo ? 22 : 13)));
      const piso = pisoEm(q.estruturas, j.x, j.y); chaoY = pulou ? piso : chaoY + (piso - chaoY) * (1 - Math.exp(-dt * 14)); const ar = j.alt * M, monta = j.montado && sela; corpo.position.set(pos.x, chaoY + ar, pos.z); if (monta) { corpo.rotation.y = giro = sela.giro; corpo.position.copy(sela.p); corpo.position.y -= eu.quadrilY - .1 * eu.esc; } corpo.updateMatrixWorld(true);
      const ciclo = anima(q, j, dt, rapidez); eu.cena.updateMatrixWorld(true);
      if (j.montado || ar > .02) { for (const f of p2) f.modo = 'novo'; sobe = 0; } else pes(q, dt, ciclo, ritmo, rapidez);      // no pulo e na sela, as pernas são as do clipe
      if (monta) cavalga(sela); else maos(q, j, dt, ciclo);
    },
    descarta() { fim = true; if (naMao) naMao.removeFromParent(); for (const p of prontas.values()) p.then(x => { x.mix.stopAllAction(); x.mix.uncacheRoot(x.cena); if (x.luva) x.luva.geometry.dispose(); x.cena.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }, () => { }); matLuva.dispose(); branco.dispose(); sombra.dispose(); },
  };
}
