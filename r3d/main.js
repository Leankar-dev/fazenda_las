/* r3d/main.js — a porta de entrada do visual 3D. Módulo ES, sem etapa de build: o game.js o carrega com import() só quando o 3D está ligado (http/https + WebGL2).
   O 3D SÓ LÊ: recebe o quadro de montaQuadro() (game.js) e desenha; nada aqui escreve no estado do jogo.
   Prontos: chão, lago, câmera, construções, vegetação, lavoura, os bichos da fazenda e da mata, a pesca, o jogador com as ferramentas, a hora do dia, a chuva e as partículas. Os avisos em HTML são do rotulos.js.
   Abre em DUAS etapas: primeiro o chão, a casa, a lavoura e o jogador (já dá para jogar), depois a mata e os bichos, com o jogo andando. */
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
import { criaAlvo } from './alvo.js';
import { criaContorno } from './contorno.js';
import { criaRotulos } from './rotulos.js';

const NIVEIS = { baixa: { dpr: 1, sombra: 1024 }, media: { dpr: 1.25, sombra: 2048, suave: true }, alta: { dpr: 2, sombra: 4096, suave: true } };

/* Quantos arquivos cada etapa baixa: a barra é a fração já pronta. Se um dia entrarem mais modelos, ela só espera em 99% até o fim */
export const ARQUIVOS = [39, 39];

/* textos, rotulos = camadas em HTML · quadro = o de montaQuadro(), que é sempre o mesmo objeto atualizado · opcoes = { qualidade, sombras, capim, sens, invX, invY, calmo }
   progresso(fração, etapa 1|2) · falhou(erro) = a segunda etapa quebrou, com o 3D já aberto */
export async function cria({ canvas, textos, rotulos, manifesto, opcoes, mapa, quadro, progresso = () => { }, falhou = () => { } }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .72; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const lixo = [() => r.dispose()]; let fim = false; const limpa = () => { fim = true; carga.onProgress = undefined; while (lixo.length) lixo.pop()(); };      // solta na ordem inversa da criação
  // o que chega depois de o 3D fechar é solto na hora
  const guarda = o => { if (fim) { o.descarta(); throw new Error('3D fechado'); } lixo.push(() => o.descarta()); return o; };
  const carga = THREE.DefaultLoadingManager, vistos = new Set(); let etapa = 1, antes = 0, feito = 0;
  const anda = f => { if (f > feito && !fim) progresso(feito = f, etapa); };
  carga.onProgress = url => { if (url.startsWith('blob:') || url.startsWith('data:')) return; vistos.add(url); anda(Math.min(.99, (vistos.size - antes) / ARQUIVOS[etapa - 1])); };
  try {
    progresso(0, 1); const pasta = new URL('.', new URL(manifesto, document.baseURI)).href, camera = criaCamera(), cena = new THREE.Scene();
    const uni = criaUniformes(), solo = guarda(criaSolo(mapa.largura, mapa.base)), modelos = guarda(await criaModelos(pasta));
    const [ceu, terreno, obras, lavoura, ferramentas] = await Promise.all([new HDRLoader().loadAsync(pasta + 'terreno/ceu.hdr'), criaTerreno(mapa, pasta, Math.min(4, r.capabilities.getMaxAnisotropy()), solo.textura).then(guarda), criaConstrucoes(modelos).then(guarda), criaLavoura(modelos, uni.uT, uni.uVento).then(guarda), criaFerramentas(modelos).then(guarda)]);
    guarda({ descarta: () => ceu.dispose() }); ceu.mapping = THREE.EquirectangularReflectionMapping; cena.environment = cena.background = ceu; cena.backgroundBlurriness = .12;
    const luz = guarda(criaLuz(cena, uni)), suaviza = guarda(criaSuaviza(r)), contorno = guarda(criaContorno(r)), alvo = guarda(criaAlvo()); let suave = true, op = { sombras: true, capim: true, calmo: false };
    cena.add(terreno.grupo, obras.grupo, lavoura.grupo, alvo.grupo); lixo.push(ligaControles(canvas, camera));

    // compila os shaders e sobe as texturas ANTES de aparecer (com o jogo rodando, uma textura por quadro): nada disso pode travar um quadro
    const respira = () => new Promise(z => setTimeout(z, 24)), prepara = async (o, aosPoucos) => { const vis = [], tex = new Set(); o.traverse(x => { if (x.visible === false) { vis.push(x); x.visible = true; } if (x.isMesh) for (const m of [].concat(x.material)) for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); }); for (const t of tex) { if (fim) return; r.initTexture(t); if (aosPoucos) await respira(); } try { if (!fim) await r.compileAsync(o, camera.cam, cena); } finally { for (const x of vis) x.visible = false; } };
    const redimensiona = () => { const w = window.innerWidth, h = window.innerHeight; r.setSize(w, h, false); camera.tamanho(w, h); etiquetas.tamanho(w, h); };      // false: o tamanho em CSS é do style.css
    let mata = null, capim = null, vida = null, bichos = null, pesca = null, clima = null, efeitos = null, completo = false;      // a segunda etapa
    const altura = id => bichos && bichos.alturaDe(id) || obras.alturaDe(id) || mata && mata.alturaDe(id) || 0, etiquetas = guarda(criaRotulos(rotulos, camera.projeta, altura));
    const ajusta = novas => {
      op = { ...op, ...novas }; const n = NIVEIS[op.qualidade] || NIVEIS.media; suave = !!n.suave; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, n.dpr)); luz.qualidade(n.sombra); luz.sol.castShadow = op.sombras !== false;
      if (capim) capim.grupo.visible = op.capim !== false; uni.uVento.value = op.calmo ? 0 : 1; const o = camera.opcoes; o.sens = op.sens || 1; o.invX = !!op.invX; o.invY = !!op.invY; o.calmo = !!op.calmo; redimensiona();
    };
    ajusta(opcoes);
    const jogador = guarda(await criaPersonagem(modelos, ferramentas, quadro.jogador.quem, prepara)); cena.add(jogador.grupo);
    // um quadro de ensaio monta as listas e as peças; só então se compila
    camera.atualiza(quadro.jogador, 1); luz.atualiza(quadro, 0, camera.alvo(), camera.cam); obras.atualiza(quadro, 0, camera.cam.position); lavoura.atualiza(quadro, 0, camera.cam); await obras.espera(quadro); await prepara(cena); await Promise.all(Object.values(ferramentas.itens).map(o => prepara(o))); if (fim) throw new Error('3D fechado');

    // o furo nas copas: um círculo de ~3 m em volta do peito do jogador, em px da tela de verdade (com o pixelRatio)
    const peito = new THREE.Vector3(), FURO = 3, tela = new THREE.Vector2(), ajustaFolhagem = q => {
      const c = camera.cam; uni.uT.value = q.tempo; uni.uCam.value.copy(c.position); uni.uJog.value.set(q.jogador.x * M, 0, q.jogador.y * M); r.getDrawingBufferSize(tela);
      peito.set(q.jogador.x * M, 1, q.jogador.y * M).applyMatrix4(c.matrixWorldInverse); const d = -peito.z; peito.applyMatrix4(c.projectionMatrix);
      uni.uFuro.value.set((peito.x + 1) / 2 * tela.x, (peito.y + 1) / 2 * tela.y, FURO / d * c.projectionMatrix.elements[5] * tela.y / 2, d);
    };

    /* A segunda etapa: cada parte entra em cena só depois de compilada. O que já está pronto não espera o resto */
    async function resto() {
      etapa = 2; antes = vistos.size; feito = 0; progresso(0, 2); const cam = camera.cam, entra = o => { if (fim) throw new Error('3D fechado'); cena.add(o.grupo); return o; };
      const cl = guarda(criaClima()), ef = guarda(criaEfeitos(textos, camera.projeta)); await prepara(cl.grupo); await prepara(ef.grupo); clima = entra(cl); efeitos = entra(ef);
      const v = guarda(await criaVegetacao(modelos, uni)); v.atualiza(quadro, 0, cam, camera.alvo(), luz.dir); await prepara(v.grupo, true); mata = entra(v);
      const c = guarda(await criaCapim(modelos, uni, terreno, mapa)); c.atualiza(quadro, 0, cam); await prepara(c.grupo, true); capim = entra(c); capim.grupo.visible = op.capim !== false;
      const vi = guarda(criaMata(modelos, mata, mapa.poleiros)), b = guarda(await criaBichos(modelos, prepara, quadro.bichos.map(b => b.especie), vi)), p = guarda(await criaPesca(modelos, prepara));
      entra(vi); bichos = entra(b); vida = vi; pesca = entra(p); completo = true; carga.onProgress = undefined; feito = 0; anda(1);
    }
    let comecou = false;

    // quem recebe o contorno: o bicho, a construção ou a planta de quadro.alvo.id
    const solto = new THREE.Group(), recorte = new Map(); let soltoDe = null; guarda({ descarta() { for (const m of recorte.values()) m.dispose(); } });
    const chapado = m => { let c = recorte.get(m); if (!c) recorte.set(m, c = new THREE.MeshBasicMaterial({ map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest, side: THREE.DoubleSide, toneMapped: false, fog: false })); return c; };
    function contorna(q) {
      const id = q.alvo && q.alvo.bom && q.alvo.id; if (!id) { contorno.passa(null); return; }
      const b = bichos && bichos.vivos.get(id), p = obras.pecas.get(id); if (b && b.corpo) { contorno.passa(b.corpo.raiz, camera.cam); return; } if (p && p.grupo) { contorno.passa(p.grupo, camera.cam); return; }
      const l = mata && mata.soltas(id); if (!l) { contorno.passa(null); return; }
      if (soltoDe !== id || solto.children.length !== l.length) { soltoDe = id; solto.clear(); for (const { geo, mat } of l) { const o = new THREE.Mesh(geo, chapado(mat)); o.frustumCulled = false; solto.add(o); } }
      l.forEach((x, i) => solto.children[i].matrixWorld.copy(x.m4)); contorno.passa(solto, camera.cam, true);
    }

    let jog = { x: 0, y: 0 };
    return {
      desenha(quadro, dt) {
        const cam = camera.cam; camera.atualiza(quadro.jogador, dt); const chuva = clima ? clima.atualiza(quadro, dt, camera.alvo()) : 0, l = luz.atualiza(quadro, chuva, camera.alvo(), cam); if (clima) clima.tom(l.tom); terreno.atualiza(op.calmo ? 0 : quadro.tempo, chuva); obras.atualiza(quadro, dt, cam.position); jog = quadro.jogador;
        ajustaFolhagem(quadro); if (mata) mata.atualiza(quadro, dt, cam, camera.alvo(), luz.dir); if (capim && capim.grupo.visible) capim.atualiza(quadro, dt, cam); solo.atualiza(quadro.solo, quadro.tempo); lavoura.atualiza(quadro, dt, cam); if (bichos) bichos.atualiza(quadro, dt, cam); jogador.atualiza(quadro, dt, bichos && bichos.sela); if (bichos) bichos.puxaRedeas(jogador.punhos()); if (vida) vida.atualiza(quadro, dt); if (pesca) pesca.atualiza(quadro, dt, quadro.pesca.linha ? jogador.ferramenta() : null); if (efeitos) efeitos.atualiza(quadro, l.tom);
        alvo.atualiza(quadro, op.calmo); r.render(cena, cam); if (suave) suaviza.passa(); contorna(quadro); etiquetas.atualiza(quadro, op.calmo);
        if (!comecou) { comecou = true; resto().catch(e => { if (!fim) falhou(e); }); }      // depois do primeiro quadro: o jogo já apareceu
      },
      tileEm(x, y) { const ray = camera.raioDe(x, y); let r = null; for (const a of [obras.acerta(ray), mata && mata.acerta(ray, jog), lavoura.acerta(ray, jog), bichos && bichos.acerta(ray)]) if (a && (!r || a.d < r.d)) r = a; return r || camera.tileEm(x, y); },      // (clientX, clientY) → { x, y } em px do mundo (a construção, o tronco, a planta alta ou o bicho que está na frente, ou o chão), ou null (céu)
      naTela: camera.naTela,            // (x, y) → o ponto do mundo está à vista?
      projeta: camera.projeta,          // (x, y, alturaM) → { x, y } em px da tela, ou null atrás da câmera
      giro: camera.giro,                // ângulo da câmera, para o WASD (0 = o norte do mapa para cima)
      gira: (a, b) => camera.gira(a, b), atras: d => camera.atras(d), distancia: () => camera.proxima(), aproxima: k => camera.aproxima(k),      // os comandos do teclado e dos botões
      redimensiona, ajusta, qualidade: q => ajusta({ qualidade: q }), descarta: limpa,
      get completo() { return completo; }, get mata() { return mata; }, get capim() { return capim; }, get bichos() { return bichos; }, get vida() { return vida; }, get pesca() { return pesca; }, get clima() { return clima; }, get efeitos() { return efeitos; },
      pecas: obras.pecas, terreno, solo, lavoura, jogador, luz, alvo, contorno, etiquetas, camera, arquivos: () => [antes, vistos.size - antes],      // para conferir nos testes o que está em cena
      medidas: () => ({ triangulos: r.info.render.triangles, draws: r.info.render.calls, geometrias: r.info.memory.geometries, texturas: r.info.memory.textures }),
    };
  } catch (e) { limpa(); throw e; }
}
