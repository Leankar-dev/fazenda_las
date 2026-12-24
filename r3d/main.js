/* r3d/main.js — a porta de entrada do visual 3D. Módulo ES, sem etapa de build: o game.js o carrega com import() só quando o 3D está ligado (http/https + WebGL2).
   O 3D SÓ LÊ: recebe o quadro de montaQuadro() (game.js) e desenha; nada aqui escreve no estado do jogo.
   Fase 0: só o contrato e uma tela vazia da cor do céu. A cena (Three.js, chão, câmera) entra na fase 1. */

const CEU = [0.62, 0.79, 0.91];

export async function cria({ canvas }) {
  const gl = canvas.getContext('webgl2', { alpha: false });
  if (!gl) throw new Error('WebGL2 indisponível');
  return {
    desenha() { gl.clearColor(...CEU, 1); gl.clear(gl.COLOR_BUFFER_BIT); },      // (quadro, dt)
    tileEm() { return null; },          // (clientX, clientY) → { x, y } em px do mundo, ou null fora do chão
    naTela() { return true; },          // (x, y) → o ponto do mundo está à vista?
    projeta() { return null; },         // (x, y, alturaM) → { x, y } em px da tela, ou null atrás da câmera
    giro() { return 0; },               // ângulo da câmera, para o WASD
    redimensiona() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr); canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    qualidade() { },                    // (nivel) 'baixa' | 'media' | 'alta'
    descarta() { },                     // libera o que foi criado; não há nada ainda (o contexto fica: o mesmo canvas é reusado se o 3D voltar)
  };
}
