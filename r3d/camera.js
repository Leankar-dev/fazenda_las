/* r3d/camera.js — a câmera em volta do jogador e as contas entre a TELA e o MUNDO (tileEm, projeta, naTela).
   Só esta conta decide que tile o clique acerta: qualquer coisa que mude a câmera tem de passar por atualiza().
   Escala: 1 tile = 64 px do jogo = 1,1 m. X = x, Z = y do jogo, Y para cima. */
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from './vendor/three.module.js';

export const M = 1.1 / 64;                     // metros por px do jogo
const INCLINA = 40 * Math.PI / 180;            // inclinação padrão
const LIMITES = { inclina: [25 * Math.PI / 180, 75 * Math.PI / 180], dist: [5, 26] };
const OLHAR = 1;                               // altura do ponto olhado, em m (o peito do jogador)
const prende = (v, [a, b]) => Math.max(a, Math.min(b, v));
const suave = (dt, k) => 1 - Math.exp(-dt * k);      // o mesmo amortecimento a 30 ou a 144 fps

export function criaCamera() {
  const cam = new PerspectiveCamera(42, 1, .3, 400), alvo = new Vector3(), quer = new Vector3();
  const raio = new Raycaster(), chao = new Plane(new Vector3(0, 1, 0), 0), ndc = new Vector2(), p = new Vector3();
  let giro = 0, inclina = INCLINA, dist = 13, querDist = 13, larg = 1, alt = 1, pronta = false;

  function atualiza(jogador, dt) {
    quer.set(jogador.x * M, OLHAR, jogador.y * M);
    if (!pronta || alvo.distanceTo(quer) > 8) { alvo.copy(quer); pronta = true; }      // começo, ou o jogador mudou de lugar de repente (dormiu, desmaiou): sem viagem pelo mapa
    else alvo.lerp(quer, suave(dt, 9));
    dist += (querDist - dist) * suave(dt, 10);
    const h = Math.cos(inclina) * dist;
    cam.position.set(alvo.x + Math.sin(giro) * h, alvo.y + Math.sin(inclina) * dist, alvo.z + Math.cos(giro) * h);
    cam.lookAt(alvo); cam.updateMatrixWorld();
  }
  // do mundo (px do jogo, altura em m) para a tela; null se está atrás da câmera
  function projeta(x, y, alturaM = 0) {
    p.set(x * M, alturaM, y * M).applyMatrix4(cam.matrixWorldInverse); if (p.z > -cam.near) return null;
    p.applyMatrix4(cam.projectionMatrix); return { x: (p.x + 1) / 2 * larg, y: (1 - p.y) / 2 * alt };
  }
  return {
    cam, atualiza, projeta, alvo: () => alvo, giro: () => giro,
    raioDe(clientX, clientY) { ndc.set(clientX / larg * 2 - 1, 1 - clientY / alt * 2); raio.setFromCamera(ndc, cam); return raio.ray; },
    // do ponto da tela para o chão (plano Y = 0), em px do jogo; null se o raio não encontra o chão (céu)
    tileEm(clientX, clientY) {
      return this.raioDe(clientX, clientY).intersectPlane(chao, p) ? { x: p.x / M, y: p.z / M } : null;
    },
    naTela(x, y) { const q = projeta(x, y), f = 100; return !!q && q.x > -f && q.x < larg + f && q.y > -f && q.y < alt + f; },
    gira(dGiro, dInclina) { giro = (giro + dGiro) % (Math.PI * 2); inclina = prende(inclina + dInclina, LIMITES.inclina); },
    aproxima(k) { querDist = prende(querDist * k, LIMITES.dist); },
    tamanho(w, h) { larg = Math.max(1, w); alt = Math.max(1, h); cam.aspect = larg / alt; cam.updateProjectionMatrix(); },
  };
}

/* Mouse: arrastar com o botão DIREITO gira, a roda aproxima. Toque: dois dedos giram e a pinça aproxima; um dedo continua sendo o clique do jogo. Devolve a função que desliga tudo. */
export function ligaControles(canvas, camera) {
  const dedos = new Map(), solta = new AbortController(), o = { signal: solta.signal }; let botao = null, pinca = 0;
  const gira = (dx, dy) => camera.gira(-dx * .006, dy * .004);
  const meio = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinca = dedos.size === 2 ? meio().d : 0; }
    else if (e.button === 2) { botao = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
  }, o);
  canvas.addEventListener('pointermove', e => {
    if (dedos.has(e.pointerId)) {
      const antes = dedos.size === 2 && meio(); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!antes) return;
      const m = meio(); gira(m.x - antes.x, m.y - antes.y); if (pinca && m.d) { camera.aproxima(pinca / m.d); pinca = m.d; }
    } else if (botao && e.pointerId === botao.id) {
      if (!(e.buttons & 2)) { botao = null; return; }
      gira(e.clientX - botao.x, e.clientY - botao.y); botao.x = e.clientX; botao.y = e.clientY;
    }
  }, o);
  const fim = e => { dedos.delete(e.pointerId); pinca = 0; if (botao && e.pointerId === botao.id && (e.type !== 'pointerup' || e.button === 2)) botao = null; };
  canvas.addEventListener('pointerup', fim, o); canvas.addEventListener('pointercancel', fim, o);
  canvas.addEventListener('wheel', e => { e.preventDefault(); camera.aproxima(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false, signal: solta.signal });
  return () => solta.abort();
}
