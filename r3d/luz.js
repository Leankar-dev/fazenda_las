/* r3d/luz.js — a hora do dia: sol, lua, luz ambiente, névoa e as lâmpadas.
   A HORA é a mesma de lightColor() no game.js: branca das 8h às 17h, laranja às 19h, azul das 21h em diante. A NOITE É AZUL E LEGÍVEL de propósito: uma noite realista é escura demais para jogar.
   Há UMA luz com sombra, que é o sol de dia e a lua à noite. Ela troca de lado às 19h24, quando a força passa por zero: a troca não se vê. */
import * as THREE from './vendor/three.module.js';
import { M } from './camera.js';

export const RAIO = 24, TROCA = 19.4;      // metade do lado da área com sombra, em m; a hora em que o sol vira lua
const LUZES = 3, cor = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
/* hora · cor e força da luz com sombra · ambiente (o céu refletido) · cor e força do céu (hemisfério) · névoa · tom (a cor das partículas e da chuva, que não recebem luz) */
const HORAS = [
  [6, 0xffbd88, 2.2, .42, 0xffd2b0, .25, 0xd8c2b0, 0xffe0c4], [8, 0xfff0d8, 3.1, .55, 0xffffff, 0, 0xb9c8d0, 0xffffff], [17, 0xfff0d8, 3.1, .55, 0xffffff, 0, 0xb9c8d0, 0xffffff],
  [18.3, 0xffa866, 2.5, .42, 0xffc8a0, .22, 0xd9ab8c, 0xffd6b4], [TROCA, 0xff8a5a, 0, .32, 0x9d95d8, 2, 0x7d7696, 0xb9a6bc], [21, 0x8facff, 2, .16, 0x6d8cff, 1.6, 0x2b3a5e, 0x8c98d2], [24, 0x86a4ff, 1.9, .13, 0x6483ff, 1.6, 0x222f52, 0x808cca],
].map(([h, c, f, a, ch, fh, n, t]) => ({ h, v: [...cor(c), f, a, ...cor(ch), fh, ...cor(n), ...cor(t)] }));
const lerp = (a, b, t) => a + (b - a) * t, prende = (v, a, b) => Math.max(a, Math.min(b, v));

/* A luz desta hora (6 a 24). chuva = 0..1. Só contas, sem three: é o que os testes conferem. */
export function luzDe(hora, chuva = 0) {
  const h = prende(hora, 6, 24); let i = 0; while (i < HORAS.length - 2 && HORAS[i + 1].h <= h) i++;
  const a = HORAS[i], b = HORAS[i + 1], t = (h - a.h) / (b.h - a.h), v = a.v.map((x, k) => lerp(x, b.v[k], t)), c = prende(chuva, 0, 1), noite = prende((h - 18) / 3, 0, 1);
  // o caminho no céu: nasce a leste (+x) e se põe a oeste, sempre um pouco para o sul, de onde a câmera olha. Nunca abaixo de ~25°: sombra mais comprida que isso cobriria a tela
  const lua = h >= TROCA, u = lua ? .15 + (h - TROCA) / 11 : (h - 4.5) / (TROCA - 4.5), alto = (lua ? lerp(34, 56, Math.sin(Math.PI * u)) : lerp(24, 58, Math.sin(Math.PI * u))) * Math.PI / 180, x = Math.cos(Math.PI * u), n = Math.hypot(x, .6), dir = [x / n * Math.cos(alto), Math.sin(alto), .6 / n * Math.cos(alto)];
  const cinza = (v[9] + v[10] + v[11]) / 3 * .92, luz = [v[0], v[1], v[2]].map(x => lerp(x, .86, c * .6)), nevoa = [cinza * .93, cinza * .99, cinza * 1.04].map((x, k) => lerp(v[9 + k], x, c * .8));
  return {
    lua, noite, dir, luz, forca: v[3] * lerp(1, lerp(.34, .75, noite), c), ambiente: v[4] * lerp(1, .8, c), ceu: [v[5], v[6], v[7]], forcaCeu: v[8] + .12 * c, nevoa, perto: lerp(lerp(60, 42, noite), 20, c), longe: lerp(lerp(170, 140, noite), 95, c), tom: [v[12] * lerp(1, .82, c), v[13] * lerp(1, .87, c), v[14] * lerp(1, .94, c)],
  };
}

/* Encaixa o alvo da sombra na grade do mapa de sombra, vista DE ONDE A LUZ VEM: andando, a sombra se desloca texel a texel e não "ferve". Escreve em `alvo`. */
const D = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), CIMA = new THREE.Vector3(0, 1, 0);
export function encaixa(alvo, dir, passo) {
  D.copy(dir).normalize(); X.crossVectors(CIMA, D).normalize(); Y.crossVectors(D, X); const x = alvo.dot(X), y = alvo.dot(Y);
  return alvo.addScaledVector(X, Math.round(x / passo) * passo - x).addScaledVector(Y, Math.round(y / passo) * passo - y);
}

/* Lâmpadas: [tipo da estrutura, x, altura, z (m, a partir do centro dela), força, alcance]. A terceira é a lanterna do jogador. São sempre 3, acesas ou não: mudar a QUANTIDADE de luzes obriga a placa a recompilar todos os materiais, e o jogo engasgaria ao anoitecer. */
export const LAMPADAS = [['casa', .38, 2.35, 2.55, 13, 10], ['emporio', 0, 2.25, 2.3, 8, 10]], LANTERNA = [5.5, 8];

export function criaLuz(cena, uni) {
  const sol = new THREE.DirectionalLight(0xffffff, 3), ceu = new THREE.HemisphereLight(0xffffff, 0x444444, 0), pontos = Array.from({ length: LUZES }, () => new THREE.PointLight(0xffb562, 0, 10, 1.6)), dir = new THREE.Vector3(0, 1, 0), alvo = new THREE.Vector3(), base = { ceu: uni.uCeu.value.clone(), solo: uni.uSolo.value.clone() };
  sol.castShadow = true; sol.shadow.normalBias = .05; sol.shadow.bias = -.0004; Object.assign(sol.shadow.camera, { left: -RAIO, right: RAIO, top: RAIO, bottom: -RAIO, near: 1, far: 120 }); cena.fog = new THREE.Fog(0xb9c8d0, 60, 170);
  // o halo diz de onde vem a luz: um brilho redondo no lugar de cada lâmpada
  const n = 48, px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n - 23.5, Math.floor(i / n) - 23.5) / 23.5, a = Math.max(0, 1 - r); px.set([255, 205, 130, 255 * Math.min(1, a * a * .55 + (r < .13 ? 1 : 0))], i * 4); }
  const tex = new THREE.DataTexture(px, n, n); tex.needsUpdate = true; tex.magFilter = THREE.LinearFilter; const mh = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0, fog: false }), halos = LAMPADAS.map(() => { const s = new THREE.Sprite(mh); s.scale.setScalar(1.1); s.visible = false; return s; });
  const grupo = new THREE.Group(); grupo.add(sol, sol.target, ceu, ...pontos, ...halos); cena.add(grupo); let agora = null;
  return {
    sol, ceu, pontos, halos, dir, luz: () => agora,
    qualidade(lado) { if (!lado || sol.shadow.mapSize.x === lado) return; sol.shadow.mapSize.set(lado, lado); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } },
    /* centro = o ponto que a câmera olha; cam = a câmera */
    atualiza(q, chuva, centro, cam) {
      const l = agora = luzDe(q.hora, chuva); dir.fromArray(l.dir); sol.color.setRGB(...l.luz, THREE.SRGBColorSpace); sol.intensity = l.forca;
      encaixa(alvo.copy(centro).setY(0), dir, 2 * RAIO / sol.shadow.mapSize.x); sol.target.position.copy(alvo); sol.position.copy(alvo).addScaledVector(dir, 50);
      ceu.color.setRGB(...l.ceu, THREE.SRGBColorSpace); ceu.groundColor.copy(ceu.color).multiplyScalar(.45); ceu.intensity = l.forcaCeu;
      cena.environmentIntensity = l.ambiente; cena.backgroundIntensity = l.ambiente / .55; cena.fog.color.setRGB(...l.nevoa, THREE.SRGBColorSpace); cena.fog.far = Math.min(l.longe, cam.far * .95); cena.fog.near = Math.min(l.perto, cena.fog.far * .5);      // a névoa fecha antes do fim da visão: nada some de repente
      const k = l.ambiente / .55; const t = l.tom.map(x => k * (1 + (x - 1) * l.noite)), pinta = (u, b) => u.value.setRGB(b.r * t[0], b.g * t[1], b.b * t[2]); pinta(uni.uCeu, base.ceu); pinta(uni.uSolo, base.solo);      // a folhagem não lê o céu da cena: recebe a mesma conta por aqui
      // a chama treme como no 2D
      const chama = l.noite * (1 + .07 * Math.sin(q.tempo * 13) + .05 * Math.sin(q.tempo * 29.7));
      LAMPADAS.forEach(([tipo, x, y, z, f, r], i) => { const e = q.estruturas.find(e => e.tipo === tipo), p = pontos[i]; p.intensity = e ? f * chama : 0; p.distance = r; if (e) p.position.set(e.x * M + x, y, e.y * M + z); halos[i].visible = !!e && l.noite > .02; halos[i].position.copy(p.position); });
      // a lanterna fica acima do ombro, do lado de quem olha: ilumina o chão em volta e o próprio jogador
      const p = pontos[LUZES - 1], jx = q.jogador.x * M, jz = q.jogador.y * M, dx = cam.position.x - jx, dz = cam.position.z - jz, d = Math.hypot(dx, dz) || 1; p.position.set(jx + dx / d * .9, 2.1, jz + dz / d * .9); p.intensity = LANTERNA[0] * chama; p.distance = LANTERNA[1]; mh.opacity = Math.min(1, chama);
      return l;
    },
    descarta() { sol.dispose(); ceu.dispose(); for (const p of pontos) p.dispose(); tex.dispose(); mh.dispose(); cena.remove(grupo); },
  };
}
