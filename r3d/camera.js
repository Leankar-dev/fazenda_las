/* r3d/camera.js — a câmera em volta do jogador e as contas entre a TELA e o MUNDO (tileEm, projeta, naTela).
   Só esta conta decide que tile o clique acerta: qualquer coisa que mude a câmera tem de passar por atualiza().
   Escala: 1 tile = 64 px do jogo = 1,1 m. X = x, Z = y do jogo, Y para cima. */
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from './vendor/three.module.js';

export const M = 1.1 / 64;                     // metros por px do jogo
const INCLINA = 40 * Math.PI / 180;            // inclinação padrão
const LIMITES = { inclina: [25 * Math.PI / 180, 75 * Math.PI / 180], dist: [5, 26] };
export const DISTANCIAS = [7, 13, 21], EM_PE = [9.5, 13, 21];      // perto · média · longe; com a tela em pé (estreita), o "perto" fica um pouco mais longe
const SOBE = .11;                              // com a tela em pé, os botões de toque ocupam a parte de baixo: a cena sobe 11%, e o tile da frente fica à vista
export const ATRAS = [Math.PI, 0, Math.PI / 2, -Math.PI / 2];      // o giro que põe a câmera nas costas de quem olha para baixo · cima · esquerda · direita
const OLHAR = 1;                               // altura do ponto olhado, em m (o peito do jogador)
const prende = (v, [a, b]) => Math.max(a, Math.min(b, v));
const suave = (dt, k) => 1 - Math.exp(-dt * k);      // o mesmo amortecimento a 30 ou a 144 fps

export function criaCamera() {
  const cam = new PerspectiveCamera(42, 1, .3, 400), alvo = new Vector3(), quer = new Vector3();
  const raio = new Raycaster(), chao = new Plane(new Vector3(0, 1, 0), 0), ndc = new Vector2(), p = new Vector3();
  let giro = 0, inclina = INCLINA, dist = 13, querDist = 13, larg = 1, alt = 1, pronta = false, meta = null; const op = { sens: 1, invX: false, invY: false, calmo: false };

  function atualiza(jogador, dt) {
    quer.set(jogador.x * M, OLHAR, jogador.y * M);
    if (!pronta || alvo.distanceTo(quer) > 8) { alvo.copy(quer); pronta = true; }      // começo, ou o jogador mudou de lugar de repente (dormiu, desmaiou): sem viagem pelo mapa
    else alvo.lerp(quer, suave(dt, 9));
    dist += (querDist - dist) * (op.calmo ? 1 : suave(dt, 10));
    if (meta) { const f = Math.atan2(Math.sin(meta.g - giro), Math.cos(meta.g - giro)), k = op.calmo || Math.abs(f) < .004 && Math.abs(meta.i - inclina) < .004 ? 1 : suave(dt, 9); giro += f * k; inclina += (meta.i - inclina) * k; if (k === 1) meta = null; }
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
    cam, atualiza, projeta, opcoes: op, alvo: () => alvo, giro: () => giro, distancia: () => querDist,
    raioDe(clientX, clientY) { ndc.set(clientX / larg * 2 - 1, 1 - clientY / alt * 2); raio.setFromCamera(ndc, cam); return raio.ray; },
    // do ponto da tela para o chão (plano Y = 0), em px do jogo; null se o raio não encontra o chão (céu)
    tileEm(clientX, clientY) {
      return this.raioDe(clientX, clientY).intersectPlane(chao, p) ? { x: p.x / M, y: p.z / M } : null;
    },
    naTela(x, y) { const q = projeta(x, y), f = 100; return !!q && q.x > -f && q.x < larg + f && q.y > -f && q.y < alt + f; },
    gira(dGiro, dInclina) { meta = null; giro = (giro + dGiro) % (Math.PI * 2); inclina = prende(inclina + dInclina, LIMITES.inclina); },
    // o arrasto do mouse e do dedo, em px: é aqui que valem a sensibilidade e a inversão
    arrasta(dx, dy) { this.gira(-dx * .006 * op.sens * (op.invX ? -1 : 1), dy * .004 * op.sens * (op.invY ? -1 : 1)); },
    // volta para trás do jogador; se já está lá, põe o norte do mapa para cima. Devolve o que fez
    atras(dir) { const g = meta ? meta.g : giro, perto = Math.abs(Math.atan2(Math.sin(ATRAS[dir] - g), Math.cos(ATRAS[dir] - g))) < .05, v = perto && dir !== 1 ? 'norte' : 'atras'; meta = { g: v === 'norte' ? 0 : ATRAS[dir], i: INCLINA }; return v; },
    // a próxima das três distâncias prontas (perto → média → longe → perto). Devolve qual: 0, 1 ou 2
    proxima() { const l = alt > larg ? EM_PE : DISTANCIAS; let i = l.findIndex(d => d > querDist + .1); if (i < 0) i = 0; querDist = l[i]; return i; },
    aproxima(k) { querDist = prende(querDist * k, LIMITES.dist); },
    tamanho(w, h) { larg = Math.max(1, w); alt = Math.max(1, h); cam.aspect = larg / alt; if (alt > larg) cam.setViewOffset(larg, alt, 0, alt * SOBE, larg, alt); else cam.clearViewOffset(); cam.updateProjectionMatrix(); },
  };
}

/* Mouse: arrastar com o botão DIREITO gira, a roda aproxima. Toque: um dedo que ARRASTA gira, dois aproximam; o toque curto continua sendo o clique do jogo. Sem capturar o ponteiro (pointer lock): isso quebraria o clique no tile e o HUD. Devolve a função que desliga tudo. */
const FOLGA = 12;      // px que o dedo anda antes de girar a câmera
export function ligaControles(canvas, camera) {
  const dedos = new Map(), solta = new AbortController(), o = { signal: solta.signal }; let botao = null, pinca = 0, arrasta = null;      // arrasta = o dedo que está girando: { id, x, y (onde começou), foi (já passou da FOLGA) }
  const abertura = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinca = dedos.size === 2 ? abertura() : 0; arrasta = dedos.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, foi: false } : null; }
    else if (e.button === 2) { botao = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
  }, o);
  canvas.addEventListener('pointermove', e => {
    if (dedos.has(e.pointerId)) {
      const antes = dedos.get(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) { const d = abertura(); if (pinca && d) camera.aproxima(pinca / d); pinca = d; return; }
      if (!arrasta || arrasta.id !== e.pointerId) return; if (!arrasta.foi) { arrasta.foi = Math.hypot(e.clientX - arrasta.x, e.clientY - arrasta.y) > FOLGA; return; }      // dedo que só treme é toque, não arrasto
      camera.arrasta(e.clientX - antes.x, e.clientY - antes.y);
    } else if (botao && e.pointerId === botao.id) {
      if (!(e.buttons & 2)) { botao = null; return; }
      camera.arrasta(e.clientX - botao.x, e.clientY - botao.y); botao.x = e.clientX; botao.y = e.clientY;
    }
  }, o);
  const fim = e => { dedos.delete(e.pointerId); pinca = 0; arrasta = null; if (botao && e.pointerId === botao.id && (e.type !== 'pointerup' || e.button === 2)) botao = null; };
  canvas.addEventListener('pointerup', fim, o); canvas.addEventListener('pointercancel', fim, o);
  canvas.addEventListener('wheel', e => { e.preventDefault(); camera.aproxima(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false, signal: solta.signal });
  return () => solta.abort();
}
