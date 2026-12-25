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
import { criaDiscos } from './discos.js';
import { SOMBRA_LOTE } from './junta.js';
import { NIVEIS, criaAuto, criaCronometro } from './qualidade.js';
import { criaPerf, quer as querPerf } from './perf.js';

/* Quantos arquivos cada etapa baixa: a barra é a fração já pronta. Se um dia entrarem mais modelos, ela só espera em 99% até o fim */
export const ARQUIVOS = [39, 39];

/* textos, rotulos = camadas em HTML · quadro = o de montaQuadro(), que é sempre o mesmo objeto atualizado · opcoes = { qualidade ('auto' ou um nível), inicio (o nível em que o Auto começa), sombras, capim, sens, invX, invY, calmo }
   progresso(fração, etapa 1|2) · falhou(erro) = a segunda etapa quebrou, com o 3D já aberto · mudouNivel(nivel) = o Auto trocou de nível · julgou('sim' | 'nao') = o Auto já sabe se este aparelho dá conta (uma vez) */
export async function cria({ canvas, textos, rotulos, manifesto, versoes = null, opcoes, mapa, quadro, progresso = () => { }, falhou = () => { }, mudouNivel = () => { }, julgou = () => { } }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, powerPreference: 'high-performance' });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .72; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.debug.checkShaderErrors = /[?&]debug\b/.test(location.search) && !querPerf();      // conferir o shader obriga a esperar a placa terminar de compilar
  const lixo = [() => r.dispose(), () => SOMBRA_LOTE.dispose()];      // o SOMBRA_LOTE é do módulo, e vive mais que este renderizador: sem isso ele o seguraria na memória
  let fim = false; const limpa = () => { fim = true; carga.onProgress = undefined; while (lixo.length) lixo.pop()(); };      // solta na ordem inversa da criação
  // o que chega depois de o 3D fechar é solto na hora
  const guarda = o => { if (fim) { o.descarta(); throw new Error('3D fechado'); } lixo.push(() => o.descarta()); return o; };
  const carga = THREE.DefaultLoadingManager, vistos = new Set(); let etapa = 1, antes = 0, feito = 0;
  const anda = f => { if (f > feito && !fim) progresso(feito = f, etapa); };
  carga.onProgress = url => { if (url.startsWith('blob:') || url.startsWith('data:')) return; vistos.add(url); anda(Math.min(.99, (vistos.size - antes) / ARQUIVOS[etapa - 1])); };
  try {
    progresso(0, 1); const pasta = new URL('.', new URL(manifesto, document.baseURI)).href;
    if (versoes) carga.setURLModifier(u => { const a = u.startsWith(pasta) && versoes[u.slice(pasta.length)]; return a ? u + '?v=' + a[0] : u; });      // site publicado: cada asset é pedido pelo hash dele (é a chave do cache offline)
    const camera = criaCamera(), cena = new THREE.Scene();
    const uni = criaUniformes(), solo = guarda(criaSolo(mapa.largura, mapa.base)), modelos = guarda(await criaModelos(pasta));
    const [ceu, terreno, obras, lavoura, ferramentas] = await Promise.all([new HDRLoader().loadAsync(pasta + 'terreno/ceu.hdr'), criaTerreno(mapa, pasta, Math.min(4, r.capabilities.getMaxAnisotropy()), solo.textura).then(guarda), criaConstrucoes(modelos).then(guarda), criaLavoura(modelos, uni.uT, uni.uVento).then(guarda), criaFerramentas(modelos).then(guarda)]);
    guarda({ descarta: () => ceu.dispose() }); ceu.mapping = THREE.EquirectangularReflectionMapping; cena.environment = cena.background = ceu; cena.backgroundBlurriness = .12;
    const luz = guarda(criaLuz(cena, uni)), suaviza = guarda(criaSuaviza(r)), contorno = guarda(criaContorno(r)), alvo = guarda(criaAlvo()), discos = guarda(criaDiscos()), gl = r.getContext(), crono = guarda(criaCronometro(gl)), perf = querPerf() ? guarda(criaPerf(gl)) : null; let auto = null, n = NIVEIS.media, op = { sombras: true, capim: true, calmo: false };
    cena.add(terreno.grupo, obras.grupo, lavoura.grupo, alvo.grupo, discos.grupo); lixo.push(ligaControles(canvas, camera));

    // compila os shaders e sobe as texturas ANTES de aparecer (com o jogo rodando, uma textura por quadro): nada disso pode travar um quadro
    const respira = () => new Promise(z => setTimeout(z, 24)), prepara = async (o, aosPoucos) => { const vis = [], tex = new Set(); o.traverse(x => { if (x.visible === false) { vis.push(x); x.visible = true; } if (x.isMesh) for (const m of [].concat(x.material)) for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); }); for (const t of tex) { if (fim) return; r.initTexture(t); if (aosPoucos) await respira(); } try { if (!fim) await r.compileAsync(o, camera.cam, cena); } finally { for (const x of vis) x.visible = false; } };
    const redimensiona = () => { const w = window.innerWidth, h = window.innerHeight; r.setSize(w, h, false); camera.tamanho(w, h); etiquetas.tamanho(w, h); };      // false: o tamanho em CSS é do style.css
    let mata = null, capim = null, vida = null, bichos = null, pesca = null, clima = null, efeitos = null, completo = false;      // a segunda etapa
    const altura = id => bichos && bichos.alturaDe(id) || obras.alturaDe(id) || mata && mata.alturaDe(id) || 0, etiquetas = guarda(criaRotulos(rotulos, camera.projeta, altura));
    const nivel = () => auto ? auto.nivel() : NIVEIS[op.qualidade] ? op.qualidade : 'media', comCapim = () => op.capim !== false && n.capim > 0;
    const ajusta = novas => {
      op = { ...op, ...novas }; if (op.qualidade !== 'auto') auto = null; else if (!auto) auto = criaAuto(op.inicio || 'media');
      n = NIVEIS[nivel()]; const sombra = op.sombras !== false && n.sombra > 0; r.setPixelRatio(Math.min(window.devicePixelRatio || 1, n.dpr)); luz.qualidade(n.sombra); luz.sol.castShadow = sombra; discos.grupo.visible = !sombra; r.shadowMap.needsUpdate = true;
      uni.uCorte.value = n.corte; if (n.capim) uni.uCapim.value = n.capim; camera.cam.far = n.alcance; if (mata) mata.ajusta(sombra); if (capim) { capim.grupo.visible = comCapim(); capim.ajusta(); } uni.uVento.value = op.calmo ? 0 : 1; const o = camera.opcoes; o.sens = op.sens || 1; o.invX = !!op.invX; o.invY = !!op.invY; o.calmo = !!op.calmo; redimensiona();
    };
    r.shadowMap.autoUpdate = false; ajusta(opcoes);
    /* O Auto troca de nível com o jogo andando. Ligar ou desligar a sombra muda o shader de TODOS os materiais: isso é preparado antes, aos poucos, e só então se troca.
       Compilar não basta: o driver só termina o shader no primeiro DESENHO, e todos juntos davam um quadro de 1,1 s. Por isso cada material é desenhado uma vez num pixel só, um por quadro; o quadro de verdade vem logo depois e o cobre. */
    let trocando = false, aquece = null; const sol = luz.sol;
    // roda `faz` como se a sombra já estivesse ligada (ou desligada), só com este objeto
    const soCom = (o, sombra, faz) => { const era = sol.castShadow, filhos = o.children; o.children = []; sol.castShadow = sombra; try { faz(); } finally { sol.castShadow = era; o.children = filhos; } };
    function esquenta(o, sombra) {
      const todos = cena.children, { visible, frustumCulled, count } = o; cena.children = [sol.parent, o]; o.visible = true; o.frustumCulled = false; if (count === 0) o.count = 1; r.shadowMap.needsUpdate = true; r.setScissor(0, 0, 1, 1); r.setScissorTest(true);
      try { soCom(o, sombra, () => r.render(cena, camera.cam)); } finally { r.setScissorTest(false); cena.children = todos; o.visible = visible; o.frustumCulled = frustumCulled; if (count === 0) o.count = 0; r.shadowMap.needsUpdate = true; }
    }
    async function trocaNivel() {
      trocando = true; const vai = op.sombras !== false && NIVEIS[auto.nivel()].sombra > 0;
      try {
        if (vai !== sol.castShadow) {
          const l = new Map(); cena.traverse(o => { if (o.isMesh) { const k = o.material.uuid + !!o.isSkinnedMesh + !!o.isInstancedMesh; if (!l.has(k)) l.set(k, o); } }); let t = performance.now();
          for (const o of l.values()) { if (fim) return; soCom(o, vai, () => r.compile(o, camera.cam, cena)); if (performance.now() - t > 5) { await respira(); t = performance.now(); } }
          for (let i = 0; i < 100 && !fim && r.info.programs.some(p => !p.isReady()); i++) await respira();
          if (!fim) await new Promise(z => { aquece = { l: [...l.values()], vai, z }; });
        }
        if (fim || !auto) return; ajusta({}); mudouNivel(nivel());
      } finally { trocando = false; }
    }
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
      const v = guarda(await criaVegetacao(modelos, uni)); v.atualiza(quadro, 0, cam, camera.alvo(), luz.dir); await prepara(v.grupo, true); mata = entra(v); mata.ajusta(luz.sol.castShadow);
      const c = guarda(await criaCapim(modelos, uni, terreno, mapa)); c.atualiza(quadro, 0, cam); await prepara(c.grupo, true); capim = entra(c); capim.grupo.visible = comCapim();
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

    let jog = { x: 0, y: 0 }, antesDe = 0, uso = 0, volta = 0, julgado = false;
    return {
      desenha(quadro, dt) {
        const agora = performance.now(), hora = document.timeline.currentTime, ms = hora - antesDe; antesDe = hora;      // o horário do QUADRO: o do relógio treme com o que rodou antes, e acusa atraso que ninguém vê
        if (auto || perf) crono.comeca();
        const cam = camera.cam; camera.atualiza(quadro.jogador, dt); const chuva = clima ? clima.atualiza(quadro, dt, camera.alvo()) : 0, l = luz.atualiza(quadro, chuva, camera.alvo(), cam); if (clima) clima.tom(l.tom); terreno.atualiza(op.calmo ? 0 : quadro.tempo, chuva); obras.atualiza(quadro, dt, cam.position); jog = quadro.jogador;
        ajustaFolhagem(quadro); if (mata) mata.atualiza(quadro, dt, cam, camera.alvo(), luz.dir); if (capim && capim.grupo.visible) capim.atualiza(quadro, dt, cam); solo.atualiza(quadro.solo, quadro.tempo); lavoura.atualiza(quadro, dt, cam); if (bichos) bichos.atualiza(quadro, dt, cam); jogador.atualiza(quadro, dt, bichos && bichos.sela); if (bichos) bichos.puxaRedeas(jogador.punhos()); if (vida) vida.atualiza(quadro, dt); if (pesca) pesca.atualiza(quadro, dt, quadro.pesca.linha ? jogador.ferramenta() : null); if (efeitos) efeitos.atualiza(quadro, l.tom);
        if (discos.grupo.visible) discos.atualiza(quadro, dt, l, bichos, mata);
        if (aquece) { const o = aquece.l.pop(); if (o) esquenta(o, aquece.vai); else { const { z } = aquece; aquece = null; z(); } }
        if (++volta % n.cada === 0) r.shadowMap.needsUpdate = true; alvo.atualiza(quadro, op.calmo); r.render(cena, cam); if (n.suave) suaviza.passa(); contorna(quadro); etiquetas.atualiza(quadro, op.calmo);
        if (auto || perf) { crono.termina(); const cpu = performance.now() - agora, gpu = crono.ms(); uso += (cpu - uso) * .05; if (perf) perf.quadro(ms, cpu, gpu, this.medidas(), 'qualidade ' + nivel() + (auto ? ' (auto)' : '')); if (auto && completo && !trocando && auto.quadro(ms, gpu === null ? null : Math.max(gpu, uso))) trocaNivel().catch(e => console.error(e)); }
        const v = !julgado && auto && auto.veredito(); if (v) { julgado = true; setTimeout(() => { if (!fim) julgou(v); }); }      // depois do quadro: quem ouve pode fechar o 3D
        if (!comecou) { comecou = true; resto().catch(e => { if (!fim) falhou(e); }); }      // depois do primeiro quadro: o jogo já apareceu
      },
      tileEm(x, y) { const ray = camera.raioDe(x, y); let r = null; for (const a of [obras.acerta(ray), mata && mata.acerta(ray, jog), lavoura.acerta(ray, jog), bichos && bichos.acerta(ray)]) if (a && (!r || a.d < r.d)) r = a; return r || camera.tileEm(x, y); },      // (clientX, clientY) → { x, y } em px do mundo (a construção, o tronco, a planta alta ou o bicho que está na frente, ou o chão), ou null (céu)
      naTela: camera.naTela,            // (x, y) → o ponto do mundo está à vista?
      projeta: camera.projeta,          // (x, y, alturaM) → { x, y } em px da tela, ou null atrás da câmera
      giro: camera.giro,                // ângulo da câmera, para o WASD (0 = o norte do mapa para cima)
      gira: (a, b) => camera.gira(a, b), atras: d => camera.atras(d), distancia: () => camera.proxima(), aproxima: k => camera.aproxima(k),      // os comandos do teclado e dos botões
      redimensiona, ajusta, nivel, qualidade: q => ajusta({ qualidade: q }), descarta: limpa, get auto() { return auto; },
      get completo() { return completo; }, get mata() { return mata; }, get capim() { return capim; }, get bichos() { return bichos; }, get vida() { return vida; }, get pesca() { return pesca; }, get clima() { return clima; }, get efeitos() { return efeitos; },
      pecas: obras.pecas, terreno, solo, lavoura, jogador, luz, alvo, discos, perf, contorno, etiquetas, camera, arquivos: () => [antes, vistos.size - antes],      // para conferir nos testes o que está em cena
      medidas: () => ({ triangulos: r.info.render.triangles, draws: r.info.render.calls, geometrias: r.info.memory.geometries, texturas: r.info.memory.textures }),
    };
  } catch (e) { limpa(); throw e; }
}
