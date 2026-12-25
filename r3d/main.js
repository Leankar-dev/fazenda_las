/* r3d/main.js — a porta de entrada do visual 3D. Módulo ES, sem etapa de build: o game.js o carrega com import() só quando o 3D está ligado (http/https + WebGL2).
   O 3D SÓ LÊ: recebe o quadro de montaQuadro() (game.js) e desenha; nada aqui escreve no estado do jogo.
   Prontos: chão, lago, câmera, construções, vegetação, lavoura, os bichos da fazenda e da mata, a pesca, o jogador com as ferramentas, a hora do dia, a chuva e as partículas. O quadrado do alvo ainda é provisório (provisorio.js). */
import * as THREE from './vendor/three.module.js';
import { HDRLoader } from './vendor/HDRLoader.js';
import { M, criaCamera, ligaControles } from './camera.js';
import { criaTerreno } from './terreno.js';
import { criaModelos } from './modelos.js';
import { criaConstrucoes } from './construcoes.js';
import { criaUniformes, criaVegetacao } from './vegetacao.js';
import { criaCapim } from './capim.js';
import { criaLavoura, criaSolo } from './lavoura.js';
import { criaBichos } from './bichos.js';
import { criaMata } from './mata.js';
import { criaPesca } from './pesca3d.js';
import { criaFerramentas } from './ferramentas.js';
import { criaPersonagem } from './personagem.js';
import { criaLuz } from './luz.js';
import { criaClima } from './clima.js';
import { criaEfeitos } from './efeitos.js';
import { criaSuaviza } from './suaviza.js';
import { criaProvisorio } from './provisorio.js';

const NIVEIS = { baixa: { dpr: 1, sombra: 1024 }, media: { dpr: 1.25, sombra: 2048, suave: true }, alta: { dpr: 2, sombra: 4096, suave: true } };

export async function cria({ canvas, textos, manifesto, qualidade, mapa, quem, especies }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .72; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const lixo = [() => r.dispose()], limpa = () => { while (lixo.length) lixo.pop()(); };      // solta na ordem inversa da criação
  try {
    const pasta = new URL('.', new URL(manifesto, document.baseURI)).href, camera = criaCamera(), cena = new THREE.Scene();
    const uni = criaUniformes(), solo = criaSolo(mapa.largura, mapa.base); lixo.push(() => solo.descarta()); const modelos = await criaModelos(pasta); lixo.push(() => modelos.descarta());
    const [ceu, terreno, obras, mata, lavoura] = await Promise.all([new HDRLoader().loadAsync(pasta + 'terreno/ceu.hdr'), criaTerreno(mapa, pasta, Math.min(4, r.capabilities.getMaxAnisotropy()), solo.textura), criaConstrucoes(modelos), criaVegetacao(modelos, uni), criaLavoura(modelos, uni.uT)]);
    lixo.push(() => ceu.dispose(), () => terreno.descarta(), () => obras.descarta(), () => mata.descarta(), () => lavoura.descarta());
    const capim = await criaCapim(modelos, uni, terreno, mapa); lixo.push(() => capim.descarta());
    ceu.mapping = THREE.EquirectangularReflectionMapping; cena.environment = cena.background = ceu; cena.backgroundBlurriness = .12;
    const luz = criaLuz(cena, uni), clima = criaClima(), efeitos = criaEfeitos(textos, camera.projeta); lixo.push(() => luz.descarta(), () => clima.descarta(), () => efeitos.descarta()); cena.add(clima.grupo, efeitos.grupo);
    const suaviza = criaSuaviza(r); lixo.push(() => suaviza.descarta()); let suave = true;
    const prov = criaProvisorio(); cena.add(terreno.grupo, obras.grupo, mata.grupo, capim.grupo, lavoura.grupo, prov.grupo); lixo.push(() => prov.descarta(), ligaControles(canvas, camera));

    // compila os shaders e sobe as texturas ANTES de aparecer (com o jogo rodando, uma textura por quadro): trocar de pessoa ou de ferramenta não trava o quadro
    const respira = () => new Promise(z => setTimeout(z, 24)), prepara = async (o, aosPoucos) => { const vis = [], tex = new Set(); o.traverse(x => { if (x.visible === false) { vis.push(x); x.visible = true; } if (x.isMesh) for (const m of [].concat(x.material)) for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); }); for (const t of tex) { r.initTexture(t); if (aosPoucos) await respira(); } try { await r.compileAsync(o, camera.cam, cena); } finally { for (const x of vis) x.visible = false; } };
    const ferramentas = await criaFerramentas(modelos); lixo.push(() => ferramentas.descarta()); await Promise.all(Object.values(ferramentas.itens).map(o => prepara(o)));
    await prepara(clima.grupo); await prepara(efeitos.grupo);
    const vida = criaMata(modelos, mata, mapa.poleiros); cena.add(vida.grupo); lixo.push(() => vida.descarta());
    const bichos = await criaBichos(modelos, prepara, especies, vida), pesca = await criaPesca(modelos, prepara); cena.add(pesca.grupo); lixo.push(() => pesca.descarta()); cena.add(bichos.grupo); lixo.push(() => bichos.descarta());
    const jogador = await criaPersonagem(modelos, ferramentas, quem, prepara); cena.add(jogador.grupo); lixo.push(() => jogador.descarta());

    const redimensiona = () => { const w = window.innerWidth, h = window.innerHeight; r.setSize(w, h, false); camera.tamanho(w, h); };      // false: o tamanho em CSS é do style.css
    const nivel = nome => { const n = NIVEIS[nome] || NIVEIS.media; suave = !!n.suave; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, n.dpr)); luz.qualidade(n.sombra); redimensiona(); };
    nivel(qualidade);
    // o furo nas copas: um círculo de ~3 m em volta do peito do jogador, em px da tela de verdade (com o pixelRatio)
    const peito = new THREE.Vector3(), FURO = 3, tela = new THREE.Vector2(), ajustaFolhagem = q => {
      const c = camera.cam; uni.uT.value = q.tempo; uni.uCam.value.copy(c.position); uni.uJog.value.set(q.jogador.x * M, 0, q.jogador.y * M); r.getDrawingBufferSize(tela);
      peito.set(q.jogador.x * M, 1, q.jogador.y * M).applyMatrix4(c.matrixWorldInverse); const d = -peito.z; peito.applyMatrix4(c.projectionMatrix);
      uni.uFuro.value.set((peito.x + 1) / 2 * tela.x, (peito.y + 1) / 2 * tela.y, FURO / d * c.projectionMatrix.elements[5] * tela.y / 2, d);
    };
    let jog = { x: 0, y: 0 };
    return {
      desenha(quadro, dt) {
        camera.atualiza(quadro.jogador, dt); const chuva = clima.atualiza(quadro, dt, camera.alvo()), l = luz.atualiza(quadro, chuva, camera.alvo(), camera.cam); clima.tom(l.tom); terreno.atualiza(quadro.tempo, chuva); obras.atualiza(quadro, dt, camera.cam.position); jog = quadro.jogador;
        ajustaFolhagem(quadro); mata.atualiza(quadro, dt, camera.cam, camera.alvo(), luz.dir); capim.atualiza(quadro, dt, camera.cam); solo.atualiza(quadro.solo, quadro.tempo); lavoura.atualiza(quadro, dt, camera.cam); bichos.atualiza(quadro, dt, camera.cam); jogador.atualiza(quadro, dt, bichos.sela); bichos.puxaRedeas(jogador.punhos()); vida.atualiza(quadro, dt); pesca.atualiza(quadro, dt, quadro.pesca.linha ? jogador.ferramenta() : null); efeitos.atualiza(quadro, l.tom); prov.atualiza(quadro);
        r.render(cena, camera.cam); if (suave) suaviza.passa();
      },
      tileEm(x, y) { const ray = camera.raioDe(x, y); let r = null; for (const a of [obras.acerta(ray), mata.acerta(ray, jog), lavoura.acerta(ray, jog), bichos.acerta(ray)]) if (a && (!r || a.d < r.d)) r = a; return r || camera.tileEm(x, y); },      // (clientX, clientY) → { x, y } em px do mundo (a construção, o tronco, a planta alta ou o bicho que está na frente, ou o chão), ou null (céu)
      naTela: camera.naTela,            // (x, y) → o ponto do mundo está à vista?
      projeta: camera.projeta,          // (x, y, alturaM) → { x, y } em px da tela, ou null atrás da câmera
      giro: camera.giro,                // ângulo da câmera, para o WASD (0 = o norte do mapa para cima)
      redimensiona, qualidade: nivel, descarta: limpa,
      pecas: obras.pecas, mata, capim, terreno, solo, lavoura, bichos, vida, pesca, jogador, luz, clima, efeitos,     // para conferir nos testes o que está em cena
      medidas: () => ({ triangulos: r.info.render.triangles, draws: r.info.render.calls, geometrias: r.info.memory.geometries, texturas: r.info.memory.textures }),
    };
  } catch (e) { limpa(); throw e; }
}
