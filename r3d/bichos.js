/* r3d/bichos.js — os bichos da fazenda: um corpo animado por bicho, reaproveitado (o que sai de cena volta ao conjunto do seu modelo). SÓ LÊ quadro.bichos; quem decide o que cada um faz é a IA do 2D.
   Três níveis de malha no MESMO índice: [inteira | media | sombra]. Assim 30 bichos com sombra custam menos que 8 inteiros, e nenhum arquivo novo é preciso. */
import * as THREE from './vendor/three.module.js';
import { clone } from './vendor/SkeletonUtils.js';
import { MeshoptSimplifier } from './vendor/meshopt_simplifier.module.js';
import { M } from './camera.js';
import { cilindro } from './vegetacao.js';

/* Por espécie. `escala`: a conta do manifesto (altura_jogo_px) encolhe a vaca para 1,2 m, porque o 2D exagera as proporções; aqui vale o tamanho de verdade, conferido na tela ao lado do jogador.
   `clipes`: estado da IA (animOf em animais.js) → clipe do GLB; o que não está na tabela vira `idle`. Andar ou correr é decidido pela velocidade, para o passo casar com o chão. */
const PADRAO = { idle: 'idle', eat: 'eat', sleep: 'sleep', walk: 'walk', run: 'walk' };
export const ESPECIES = {
  vaca: { escala: .92, raio: .5 }, porco: { escala: .9, raio: .4 }, cavalo: { escala: .95, raio: .5 }, cachorro: { escala: .95, raio: .3 }, collie: { escala: 1.05, raio: .32 },
  ovelha: { escala: 1, raio: .38, tosquiada: 'ovelha_tosquiada' }, coelho: { escala: 1.15, raio: .24 },
  galinha: { escala: 1.1, raio: .24, clipes: { ...PADRAO, run: 'walk', voa: 'fly' } },
};
export const modeloDe = (f, E = ESPECIES[f.especie]) => f.estado === 'tosquiada' && E.tosquiada || E.modelo || f.especie;
const GIRO = [0, Math.PI, -Math.PI / 2, Math.PI / 2], FADE = .2, LONGE = 25, HZ = 10, PERTO = 7.5, CICLOS = 3.2;      // CICLOS: teto de passadas por segundo (o cavalo a galope com botas daria 5)
const giraAte = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, sorte = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };

/* [inteira | media | sombra] num índice só; devolve as faixas. O simplificador só escolhe vértices que já existem: pesos dos ossos e textura continuam valendo. */
export function niveis(geo, metas = [.36, .13]) {
  const n = geo.index.count, P = geo.attributes.position, pos = new Float32Array(P.count * 3), I = new Uint32Array(geo.index.array), partes = [I]; for (let i = 0; i < P.count; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  for (const m of metas) partes.push(MeshoptSimplifier.simplify(I, pos, 3, Math.floor(n * m / 3) * 3, .03)[0]);
  const tudo = new (P.count > 65535 ? Uint32Array : Uint16Array)(partes.reduce((s, p) => s + p.length, 0)), faixas = []; let i = 0; for (const p of partes) { tudo.set(p, i); faixas.push([i, p.length]); i += p.length; }
  geo.setIndex(new THREE.BufferAttribute(tudo, 1)); return faixas;
}
// tira dos clipes as trilhas que não mudam nada (posição e escala da maioria dos ossos): cada quadro de animação custa um terço
export function enxuga(clipes, cena) {
  return clipes.map(c => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter(t => { const [no, prop] = t.name.split('.'), o = cena.getObjectByName(no); if (!o || !o[prop]) return true; const r = o[prop].toArray(), k = r.length; return t.values.some((v, i) => Math.abs(v - r[i % k]) > 1e-4); })));
}

/* A sela: os triângulos do lombo, estufados. Segue os ossos do cavalo e serve sem furar. aRep = a posição do vértice em repouso, em metros. */
function criaSela(malha, topo) {
  const v = new THREE.Vector3(), P = malha.geometry.attributes.position, rep = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { malha.getVertexPosition(i, v).applyMatrix4(malha.matrixWorld); rep.set([v.x, v.y, v.z], i * 3); }
  const ix = malha.geometry.index, lista = [], dentro = i => rep[i * 3 + 1] > topo - .62 && Math.abs(rep[i * 3 + 2] - .02) < .48; for (let i = 0; i < malha.userData.faixas[0][1]; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(dentro)) lista.push(...t); }
  const geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(k, malha.geometry.attributes[k]); geo.setAttribute('aRep', new THREE.BufferAttribute(rep, 3)); geo.setIndex(lista);
  const n = x => x.toFixed(3), mat = (cor, rug, estufa, corta, pinta = '') => { const m = new THREE.MeshStandardMaterial({ color: cor, roughness: rug }); m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRep; varying vec3 vRep;').replace('#include <skinning_vertex>', `#include <skinning_vertex>\nvRep = aRep; transformed += normalize( objectNormal ) * ( ${estufa} );`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRep;').replace('#include <color_fragment>', `#include <color_fragment>\n${corta}${pinta}`); }; m.customProgramCacheKey = () => estufa + corta + pinta; return m; };
  const mats = [mat(0x7c2a1e, .95, '.014', `if ( abs( vRep.z - .02 ) > .36 || vRep.y < ${n(topo - .46)} ) discard;`, `if ( abs( abs( vRep.z - .02 ) - .31 ) < .018 || abs( vRep.y - ${n(topo - .41)} ) < .018 ) diffuseColor.rgb = vec3( .72, .6, .38 );`),
    mat(0x4a2a17, .5, '.03 + .075 * smoothstep( .1, .25, abs( aRep.z - .02 ) ) * smoothstep( .16, .03, abs( aRep.x ) )', `if ( abs( vRep.z - .02 ) > .27 - .5 * max( 0., ${n(topo - .16)} - vRep.y ) || vRep.y < ${n(topo - .4)} ) discard;`)];
  return { geo, mats };
}

// osso não se desenha: escondido, o three deixa de percorrê-lo atrás de malhas (duas vezes por quadro), e continua a movê-lo. Osso que carrega uma malha (os olhos) fica
export function semOssos(raiz) { const tem = o => { let m = !!o.isMesh; for (const f of o.children) if (tem(f)) m = true; if (o.isBone) o.visible = m; return m; }; tem(raiz); }

export async function criaBichos(modelos, prepara = async () => { }, primeiras = [], mata = null) {      // mata = criaMata(): as espécies de lá e a pose delas
  await MeshoptSimplifier.ready; const TODAS = { ...ESPECIES, ...(mata ? mata.especies : {}) };
  const grupo = new THREE.Group(), tipos = new Map(), vivos = new Map(), livres = new Map(), sombra = new THREE.MeshDepthMaterial(), lixo = [sombra]; let fim = false, aberto = false, quadro = 0;
  // quem está fora da tela não refaz a posição dos ossos (são ~80 por bicho); volta a refazer no quadro em que reaparece
  grupo.updateMatrixWorld = function (forca) { for (const o of this.children) if (o.visible) o.updateMatrixWorld(forca); };
  const luz = new THREE.Vector3(), esfera = new THREE.Sphere(), tronco = new THREE.Frustum(), mx = new THREE.Matrix4(), p = new THREE.Vector3(), q1 = new THREE.Quaternion();

  function tipo(nome) {      // o modelo de uma vez só: níveis, clipes enxutos, sela
    if (!tipos.has(nome)) tipos.set(nome, modelos.carrega(nome).then(async m => {
      if (fim) return null; const ave = mata && mata.especies[nome] && mata.especies[nome].ave, t = { nome, some: !!(mata && mata.especies[nome]), olhos: mata && mata.especies[nome] && mata.especies[nome].olhos, cena: m.cena, ficha: m.ficha, clipes: enxuga(m.clipes, m.cena) }; if (ave) mata.baixaPatas(t.clipes); m.cena.updateMatrixWorld(true);
      m.cena.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.userData.faixas = niveis(o.geometry); o.customDepthMaterial = sombra; o.material.shadowSide = THREE.DoubleSide; o.castShadow = !/^(olho|penas)$/.test(o.material.name) && o.name !== 'asa_aberta' && !(ave && o.name === 'asa_fechada'); if (o.name === 'asa_aberta') o.visible = false; });
      if (nome === 'cavalo') { let malha; m.cena.traverse(o => { if (o.isSkinnedMesh) malha = o; }); t.topo = 0; const v = new THREE.Vector3(); for (let i = 0; i < malha.geometry.attributes.position.count; i++) { malha.getVertexPosition(i, v).applyMatrix4(malha.matrixWorld); if (Math.abs(v.x) < .06 && Math.abs(v.z - .02) < .1) t.topo = Math.max(t.topo, v.y); } t.sela = criaSela(malha, t.topo); lixo.push(t.sela.geo, ...t.sela.mats); }
      const um = novo(t); if (t.some) for (const o of um.malhas) o.material = some(o); await prepara(um.raiz, aberto); if (t.some) { for (const o of um.malhas) o.material = o.userData.cheio; await prepara(um.raiz, aberto); } (livres.get(nome) || livres.set(nome, []).get(nome)).push(um); t.pronto = true; return t;
    }));
    return tipos.get(nome);
  }
  // quem some aos poucos (a noite chega, a carcaça acaba) usa uma cópia pontilhada do material, só enquanto some: transparência de verdade erraria a ordem das partes
  const some = o => { const u = o.userData; if (!u.some) { u.cheio = o.material; u.some = o.material.clone(); u.some.alphaHash = true; u.some.shadowSide = o.material.shadowSide; lixo.push(u.some); } return u.some; };
  function novo(t) {
    const raiz = clone(t.cena), mix = new THREE.AnimationMixer(raiz), acoes = {}, malhas = [], asas = {}, c = { raiz, mix, acoes, malhas, asas, tipo: t, lod: 1, ossos: new Set() };
    raiz.traverse(o => { if (o.isMesh) { malhas.push(o); c.ossos.add(o.skeleton); } if (/^asa_(aberta|fechada)$/.test(o.name)) asas[o.name] = o; });
    for (const o of malhas) {      // a geometria é dividida: cada um escolhe a sua faixa do índice na hora de desenhar
      const f = t.cena.getObjectByName(o.name).userData.faixas; o.userData = { faixas: f }; o.onBeforeRender = () => o.geometry.setDrawRange(...f[c.lod]); o.onBeforeShadow = () => o.geometry.setDrawRange(...f[2]);
    }
    for (const k of t.clipes) { const a = mix.clipAction(k); a.play(); a.setEffectiveWeight(0); acoes[k.name] = { a, t0: Math.min(...k.tracks.map(x => x.times[0])), dur: 0, peso: 0, u: 0 }; acoes[k.name].dur = k.duration - acoes[k.name].t0; }
    if (t.olhos) { raiz.updateMatrixWorld(true); mata.poeOlhos(raiz, t.ficha, t.olhos); }
    semOssos(raiz);
    if (t.sela) {
      const o = malhas[0]; c.arreio = t.sela.mats.map(m => { const s = new THREE.SkinnedMesh(t.sela.geo, m); s.frustumCulled = false; s.receiveShadow = true; s.visible = false; o.parent.add(s); s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); s.bind(o.skeleton, o.bindMatrix); return s; });
      raiz.updateMatrixWorld(true); const osso = n => raiz.getObjectByName(n), preso = (n, x, y, z) => { const b = osso(n); return { b, l: b.worldToLocal(new THREE.Vector3(x, y, z)) }; }; c.assento = preso('peito', 0, t.topo + .035, .0); c.boca = [preso('cabeca', .075, 1.66, 1.42), preso('cabeca', -.075, 1.66, 1.42)]; c.pescoco = [preso('pesc1', .2, 1.56, .72), preso('pesc1', -.2, 1.56, .72)];
    }
    return c;
  }
  const pega = (nome, t) => { const l = livres.get(nome); return l && l.length ? l.pop() : novo(t); };
  const larga = b => { if (!b.corpo) return; grupo.remove(b.corpo.raiz); if (b.corpo.arreio) for (const s of b.corpo.arreio) s.visible = false; for (const n in b.corpo.acoes) { const a = b.corpo.acoes[n]; a.peso = 0; a.a.setEffectiveWeight(0); } livres.get(b.corpo.tipo.nome).push(b.corpo); b.corpo = null; };      // parado e fora de cena, até outro precisar

  function anima(b, f, dt, rapidez, andou, E) {
    const c = b.corpo, A = c.acoes, v = c.tipo.ficha.vel_mps, e = b.escala; let alvo;
    const fixo = E.clipe && E.clipe(f); if (fixo) alvo = A[fixo] ? fixo : 'idle'; else if (rapidez > .04 && (f.anim === 'walk' || f.anim === 'run')) {
      const corte = v ? Math.sqrt(v.walk * v.run) * e * (b.corre ? 1.05 : 1.4) : Infinity; b.corre = !!A.run && rapidez > corte; alvo = b.corre ? 'run' : 'walk';
      const passo = v ? v[alvo] * e * A[alvo].dur : .2 * e; b.fase = (b.fase + Math.min(andou / passo, CICLOS * dt)) % 1; A[alvo].u = b.fase;      // a fase anda com a DISTÂNCIA: parou, a pata para
    } else { const cl = E.clipes || PADRAO; alvo = cl[f.anim] || (A[f.anim] ? f.anim : 'idle'); if (alvo === 'walk' || !A[alvo]) alvo = 'idle'; b.corre = false; }
    if (f.especie === 'galinha' && f.alt > .5) alvo = 'fly';
    b.golpe = alvo === 'strike' ? (b.golpe || 0) + dt : 0; b.clipe = alvo; let soma = 0; for (const n in A) { const a = A[n], d = (n === alvo ? 1 : 0) - a.peso; a.peso = b.estreia ? +(n === alvo) : a.peso + Math.max(-dt / FADE, Math.min(dt / FADE, d)); soma += a.peso; } b.estreia = false;
    for (const n in A) { const a = A[n]; a.a.setEffectiveWeight(a.peso / soma); if (n !== 'walk' && n !== 'run') a.u = n === 'strike' ? Math.min(.99, b.golpe / 1.3) : (b.relogio / a.dur) % 1; a.a.time = a.t0 + a.u * a.dur * .9999; }
    c.mix.update(0); if (c.asas.asa_aberta) { const abre = alvo === 'fly' || alvo === 'glide' || alvo === 'strike'; c.asas.asa_aberta.visible = abre; c.asas.asa_fechada.visible = !abre; }
  }

  const sela = { p: new THREE.Vector3(), giro: 0, boca: [new THREE.Vector3(), new THREE.Vector3()], pescoco: [new THREE.Vector3(), new THREE.Vector3()] }; let montado = null;
  const couro = new THREE.MeshStandardMaterial({ color: 0x2c1a10, roughness: .7 }), fio = new THREE.CylinderGeometry(.007, .007, 1, 5).translate(0, .5, 0).rotateX(Math.PI / 2), redeas = [0, 1, 2, 3].map(() => { const r = new THREE.Mesh(fio, couro); r.visible = false; r.castShadow = true; grupo.add(r); return r; }); lixo.push(couro, fio);
  const balde = await modelos.carrega('balde_leite').then(m => { const o = m.cena.clone(); o.scale.setScalar(.8); o.visible = false; grupo.add(o); return o; }); lixo.push({ dispose() { balde.removeFromParent(); } });
  await Promise.all([...new Set(primeiras)].filter(e => ESPECIES[e]).map(tipo)); await prepara(balde); aberto = true;
  if (mata) (async () => { for (const e of new Set(Object.keys(mata.especies).map(k => mata.especies[k].modelo || k))) { if (fim) return; await tipo(e).catch(err => { if (!fim) console.warn('3D: ' + e + ' não carregou', err); }); } })();      // os da mata vêm depois de abrir, um de cada vez: a fazenda não espera por eles

  return {
    grupo, vivos, livres, balde, get sela() { return montado; },
    atualiza(q, dt, cam) {
      quadro++; tronco.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); montado = null;
      for (const f of q.bichos) {
        const E = TODAS[f.especie]; if (!E) continue; const x = f.x * M, z = f.y * M, daMata = !!E.alcance, dj = daMata ? Math.hypot(f.x - q.jogador.x, f.y - q.jogador.y) * M : 0;
        let b = vivos.get(f.id); if (!b) vivos.set(f.id, b = { f, corpo: null, nome: '', x, z, px: x, pz: z, dx: 0, dz: 0, giro: GIRO[f.dir] || 0, alvo: GIRO[f.dir] || 0, dir: f.dir, rapidez: 0, relogio: sorte(f.id) * 20, fase: sorte(f.id), resto: 0, andou: 0, escala: E.escala * (.95 + .1 * sorte(f.id + 'e')), estreia: true, corre: false });      // cada um com um tamanho e um ritmo levemente seus
        b.visto = quadro; b.f = f; const nome = daMata && (dj > E.alcance + 14 || !b.nome && dj > E.alcance + 10) ? '' : modeloDe(f, E); if (!nome && b.nome) { b.nome = ''; larga(b); }      // longe demais: o corpo volta ao conjunto
        if (nome && b.nome !== nome) { b.nome = nome; const quer = nome; tipo(nome).then(t => { if (fim || !t || b.nome !== quer || vivos.get(f.id) !== b) return; larga(b); b.corpo = pega(nome, t); b.estreia = true; b.resto = 1; b.corpo.raiz.scale.setScalar(b.escala); grupo.add(b.corpo.raiz); }, e => { if (!fim) console.error(e); }); }      // tosquiada: a de lã fica até a nova estar pronta
        const ax = x - b.px, az = z - b.pz; b.px = x; b.pz = z; const d = Math.hypot(ax, az), pulou = d > .35;      // pulou: montar traz o cavalo até o jogador, desmontar o devolve; a imagem desliza em vez de saltar
        if (pulou && d < 4) { b.dx -= ax; b.dz -= az; } else if (pulou) b.dx = b.dz = 0; const k = Math.exp(-dt * 9); b.dx *= k; b.dz *= k; b.x = x + b.dx; b.z = z + b.dz;
        const real = pulou || dt <= 0 ? 0 : d / dt; b.rapidez += (real - b.rapidez) * Math.min(1, dt * 12); if (!pulou) b.andou += d; b.relogio += dt; b.resto += dt;
        if (real > .04) b.alvo = Math.atan2(ax, az); else if (f.dir !== b.dir) b.alvo = GIRO[f.dir] || 0; b.dir = f.dir; b.giro = giraAte(b.giro, b.alvo, 1 - Math.exp(-dt * (f.estado === 'montado' ? 9 : 6)));
        const c = b.corpo; if (!c) continue; if (daMata) mata.poe(b, f, dt, c.raiz, E); else { c.raiz.position.set(b.x, f.alt * M, b.z); c.raiz.rotation.y = b.giro; }
        const longe = cam.position.distanceTo(c.raiz.position), monta = f.estado === 'montado'; esfera.center.copy(c.raiz.position); esfera.center.y += .6; esfera.radius = 3.5; const ve = tronco.intersectsSphere(esfera) && !(longe > E.alcance); c.raiz.visible = ve || monta;      // 3,5 m de folga: a sombra de quem está logo fora da tela não some
        c.lod = longe < (E.ave ? PERTO * .7 : PERTO) ? 0 : E.ave && longe > 11 ? 2 : 1; if (daMata) for (const o of c.malhas) { if (o.material.name === 'olho') o.visible = longe < 16; const quer = f.alfa < .98 ? some(o) : o.userData.cheio || o.material; if (o.material !== quer) o.material = quer; if (f.alfa < .98) quer.opacity = f.alfa; } if (c.arreio) for (const s of c.arreio) s.visible = monta;
        if (monta || ve && (longe < LONGE || b.resto >= 1 / HZ)) { anima(b, f, b.resto, b.rapidez, b.andou, E); b.resto = 0; b.andou = 0; }
        if (monta) { c.raiz.updateMatrixWorld(true); montado = sela; sela.p.copy(c.assento.l).applyMatrix4(c.assento.b.matrixWorld); sela.giro = b.giro; sela.escala = b.escala; for (const k of ['boca', 'pescoco']) c[k].forEach((o, i) => sela[k][i].copy(o.l).applyMatrix4(o.b.matrixWorld)); }
      }
      for (const [id, b] of vivos) if (b.visto !== quadro) { larga(b); vivos.delete(id); }      // vendido ou morto
      for (const r of redeas) r.visible = false;
      balde.visible = false; if (q.jogador.detalhe === 'milk') { let v = null, m = 2.6; for (const b of vivos.values()) if (b.f.especie === 'vaca') { const d = Math.hypot(b.x - q.jogador.x * M, b.z - q.jogador.y * M); if (d < m) { m = d; v = b; } } if (v) { balde.visible = true; balde.position.set(v.x - Math.sin(v.giro) * .33, 0, v.z - Math.cos(v.giro) * .33); } }      // embaixo do úbere
    },
    // as rédeas vão da boca do cavalo, pelo lado do pescoço, às mãos do jogador (depois que as mãos foram posicionadas neste quadro)
    puxaRedeas(maos) { if (montado && maos) redeas.forEach((r, i) => { const l = i & 1, a = i < 2 ? sela.boca[l] : sela.pescoco[l], b = i < 2 ? sela.pescoco[l] : maos[l]; r.visible = true; r.position.copy(a); r.lookAt(b); r.scale.set(1, 1, a.distanceTo(b)); }); },
    alturaDe(id) { const b = vivos.get(id); return b && b.corpo ? b.corpo.tipo.ficha.altura_m * b.escala : 0; },
    acerta(ray) { let r = null; for (const b of vivos.values()) { if (!b.corpo || !b.corpo.raiz.visible || b.f.estado === 'montado' || !ESPECIES[b.f.especie]) continue; const h = b.corpo.tipo.ficha.altura_m * b.escala, d = cilindro(ray, b.x, b.z, ESPECIES[b.f.especie].raio, h); if (d !== null && (!r || d < r.d)) r = { x: b.f.x, y: b.f.y, d }; } return r; },
    descarta() { fim = true; const solta = c => { c.mix.stopAllAction(); c.mix.uncacheRoot(c.raiz); for (const s of c.ossos) s.dispose(); }; for (const b of vivos.values()) if (b.corpo) solta(b.corpo); for (const l of livres.values()) l.forEach(solta); vivos.clear(); livres.clear(); for (const x of lixo) x.dispose(); },
  };
}
