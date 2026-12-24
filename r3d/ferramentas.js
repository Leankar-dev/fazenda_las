/* r3d/ferramentas.js — as ferramentas na mão do jogador: onde a mão pega em cada uma e por onde ela passa durante a ação.
   Cada ferramenta tem um EIXO que atravessa o punho fechado: `d` (do lado do dedinho para o do polegar) e um FIO `e`, perpendicular (a lâmina, o bico do regador para baixo...).
   As poses são em metros, no corpo do Elias (1,9 m): x para a esquerda dele, y para cima, z para a frente. Quem é mais baixo usa as mesmas, em escala.
   O GOLPE é em u = 0,55 porque é ali que o jogo aplica a ação (game.js, act.dur * .55). Mudou lá, muda aqui: tests/personagem3d.test.js cobra. */
import * as THREE from './vendor/three.module.js';

export const GOLPE = .55;
const V = a => new THREE.Vector3(...a);

// quaternion que leva +Y ao eixo `d` e +Z ao fio `e` (o fio é acertado para ficar perpendicular)
const mx = new THREE.Matrix4(), vx = new THREE.Vector3(), vz = new THREE.Vector3(), vy = new THREE.Vector3();
export function giroDe(d, e, sai = new THREE.Quaternion()) {
  vy.copy(d).normalize(); vz.copy(e).addScaledVector(vy, -e.dot(vy)).normalize(); vx.crossVectors(vy, vz); return sai.setFromRotationMatrix(mx.makeBasis(vx, vy, vz));
}

/* chave: [u, mão direita, d, e, pega direita, pega esquerda | null, facilidade]. As pegas são distâncias ao longo do eixo, a partir da base do cabo; null = mão esquerda solta.
   `leva` é a pose de andar com ela (também o começo e o fim de toda ação). `corpo` = quanto o clipe do tronco pesa. */
const chave = ([u, p, d, e, pd, pe = null, bate = false]) => ({ u, p: V(p), q: giroDe(V(d), V(e)), pd, pe, bate });
const BAIXO = [0, -1, 0];
export const FERRAMENTAS = {
  forcado: {
    modelo: 'forcado', base: [0, 1.45, 0], eixo: [0, -1, 0], fio: [0, 0, 1], clipe: 'use', corpo: 1,      // o eixo desce do alto do cabo para os dentes
    leva: [[-.31, .94, .05], [0, -.1, 1], [0, 1, 0], .8],
    usa: [[.3, [-.2, 1.14, .45], [-.1, -.85, .5], [0, .5, .85], .62, .16], [GOLPE, [-.18, .8, .5], [-.05, -.93, .36], [0, .36, .93], .56, .16, true], [.78, [-.18, .85, .48], [-.1, -.72, .69], [0, .69, .72], .62, .16]],
  },
  machado: {
    modelo: 'machado', base: [0, 0, -.062], eixo: [0, 1, 0], fio: [0, 0, 1], clipe: 'use', corpo: .6,
    leva: [[-.31, .92, .05], [0, -.12, 1], BAIXO, .62],
    usa: [[.3, [-.2, 1.6, .16], [-.3, .55, -.78], [.2, .82, .53], .5, .17], [GOLPE, [-.12, 1, .55], [.2, -.28, .94], [.1, -.95, -.3], .42, .15, true], [.72, [-.12, 1.02, .53], [.2, -.16, .95], [.1, -.95, -.2], .42, .15]],
  },
  picareta: {
    modelo: 'picareta', base: [0, 0, 0], eixo: [0, 1, 0], fio: [1, 0, 0], clipe: 'use', corpo: 1,
    leva: [[-.31, .92, .05], [0, -.12, 1], BAIXO, .62],
    usa: [[.3, [-.14, 1.64, .16], [-.1, .6, -.79], [0, .79, .6], .5, .12], [GOLPE, [-.12, .9, .52], [.08, -.55, .83], [0, -.83, -.55], .42, .12, true], [.72, [-.12, .93, .5], [.08, -.46, .88], [0, -.88, -.46], .42, .12]],
  },
  regador: {
    modelo: 'regador', base: [0, .415, -.1], eixo: [0, 0, 1], fio: BAIXO, clipe: 'water', corpo: 1,
    leva: [[-.33, .9, .04], [0, 0, 1], BAIXO, 0],
    usa: [[.3, [-.2, 1.08, .5], [.05, -.42, .9], [0, -.9, -.42], 0], [GOLPE, [-.18, 1.08, .52], [.05, -.55, .83], [0, -.83, -.55], 0], [.75, [-.18, 1.08, .52], [.05, -.55, .83], [0, -.83, -.55], 0]],
    enche: [[.35, [-.22, .7, .55], [0, -.25, .97], [0, -.97, -.25], 0], [GOLPE, [-.22, .52, .6], [0, -.4, .92], [0, -.92, -.4], 0], [.75, [-.22, .72, .5], [0, 0, 1], BAIXO, 0]],
  },
  sementes: {
    modelo: 'saco_sementes', base: [0, .345, 0], eixo: [1, 0, 0], fio: BAIXO, clipe: 'pick', corpo: .8,
    leva: [[-.33, .92, .04], [0, 0, 1], BAIXO, 0],
    usa: [[.35, [-.2, .78, .5], [.5, 0, .87], BAIXO, 0], [GOLPE, [-.16, .56, .6], [.8, 0, .6], [-.35, .85, .45], 0], [.68, [-.16, .56, .6], [.8, 0, .6], [-.35, .85, .45], 0]],
  },
  luvas: { modelo: null, clipe: 'pick', corpo: 1 },
  vara: {
    modelo: 'vara_spinning', base: [0, 0, 0], eixo: [0, 1, 0], fio: [0, 0, 1], clipe: 'fish', corpo: 1,
    leva: [[-.3, .98, .1], [-.08, .55, .83], [0, -.83, .55], .17],
  },
};
for (const f of Object.values(FERRAMENTAS)) if (f.leva) {
  const [p, d, e, pd] = f.leva; f.leva = chave([0, p, d, e, pd]); const fim = { ...f.leva, u: 1 };
  for (const k of ['usa', 'enche']) if (f[k]) f[k] = [f.leva, ...f[k].map(chave), fim];
  f.gira = giroDe(V(f.eixo), V(f.fio)).invert(); f.base = V(f.base);      // do espaço do modelo para o da pega (+Y = eixo, +Z = fio)
}
const PESCA = { solta: chave([0, [-.08, 1.08, .3], [.02, .55, .83], [0, -.83, .55], .17, .38]), atras: chave([0, [-.2, 1.42, .16], [-.1, .72, -.68], [0, .68, .72], .17, .38]), frente: chave([0, [-.06, 1.1, .32], [.02, .3, .95], [0, -.95, .3], .17, .38]), briga: chave([0, [-.1, 1.14, .28], [.02, .85, .52], [0, -.52, .85], .17, .38]) };

const suave = t => t * t * (3 - 2 * t);
export const novaPose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), pd: 0, pe: 0, esq: 0 });      // esq = 0..1, quanto a mão esquerda está no cabo
export const copia = (s, k) => { s.p.copy(k.p); s.q.copy(k.q); s.pd = k.pd; s.esq = k.esq !== undefined ? k.esq : k.pe === null ? 0 : 1; if (k.pe !== null) s.pe = k.pe; return s; };
export function mistura(s, a, b, t) {
  const ea = a.esq !== undefined ? a.esq : a.pe === null ? 0 : 1, eb = b.esq !== undefined ? b.esq : b.pe === null ? 0 : 1, pa = ea ? a.pe : b.pe, pb = eb ? b.pe : a.pe;
  s.p.lerpVectors(a.p, b.p, t); s.q.slerpQuaternions(a.q, b.q, t); s.pd = a.pd + (b.pd - a.pd) * t; s.esq = ea + (eb - ea) * t; s.pe = (pa || 0) + ((pb || 0) - (pa || 0)) * t; return s;
}
function trilha(s, ks, u) {      // o golpe acelera até bater; o resto vai e vem com suavidade
  let i = 0; while (i < ks.length - 2 && ks[i + 1].u <= u) i++;
  const a = ks[i], b = ks[i + 1], t = Math.max(0, Math.min(1, (u - a.u) / (b.u - a.u))); return mistura(s, a, b, b.bate ? t * t : suave(t));
}
/* A pose da ferramenta neste quadro. `linha` = a da pesca (fase e tempo), só quando está pescando. */
export function poseDe(s, nome, acao, u, detalhe, linha, tempo) {
  const f = FERRAMENTAS[nome]; if (!f || !f.leva) return null;
  if (acao === 'pesca' && nome === 'vara') {
    const l = linha || { fase: 'wait', t: 1 };
    if (l.fase === 'fly') return l.t < .14 ? mistura(s, f.leva, PESCA.atras, suave(l.t / .14)) : mistura(s, PESCA.atras, PESCA.frente, suave(Math.min(1, (l.t - .14) / .2)));
    if (l.fase === 'fight') { mistura(s, PESCA.frente, PESCA.briga, suave(Math.min(1, l.t / .2))); s.p.y += Math.sin(tempo * 40) * .012; return s; }
    if (l.fase === 'bite') { mistura(s, PESCA.solta, PESCA.frente, .5 + .5 * Math.sin(tempo * 22)); return s; }
    return mistura(s, PESCA.frente, PESCA.solta, suave(Math.min(1, l.t / .5)));
  }
  if (acao === nome) return f.usa ? trilha(s, detalhe === 'refill' && f.enche ? f.enche : f.usa, u) : copia(s, f.leva);
  return copia(s, f.leva);
}
/* Mãos sem ferramenta (luvas): [direita, esquerda] ou null, quando o clipe já serve. */
const MD = new THREE.Vector3(), ME = new THREE.Vector3(), MAOS = [MD, ME];
export function maosDe(detalhe, u, tempo) {
  if (detalhe === 'pickTree') { const s = Math.sin(u * Math.PI); MD.set(-.16, 1.72 + .2 * s, .4); ME.set(.16, 1.6 + .2 * s, .36); return MAOS; }      // sobe à copa
  if (detalhe === 'milk' || detalhe === 'meat') { const s = Math.sin(tempo * 14) * .06; MD.set(-.12, .72 + s, .58); ME.set(.12, .72 - s, .58); return MAOS; }      // ordenha: uma mão de cada vez
  return null;
}

/* Carrega as ferramentas uma vez. grupo.children: uma por vez visível; `mostra(nome)` troca. */
export async function criaFerramentas(modelos) {
  const nomes = Object.keys(FERRAMENTAS).filter(n => FERRAMENTAS[n].modelo), cenas = await Promise.all([...nomes.map(n => modelos.carrega(FERRAMENTAS[n].modelo)), modelos.carrega('vara_fly')]), lixo = [], itens = {};
  const veste = (nome, cena) => {      // `peca` fica com a pega em (0, 0, 0), +Y = eixo, +Z = fio
    const f = FERRAMENTAS[nome], peca = new THREE.Group(), dentro = new THREE.Group(); dentro.quaternion.copy(f.gira); dentro.position.copy(f.base).negate().applyQuaternion(f.gira); dentro.add(cena.clone()); peca.add(dentro); peca.name = nome; return peca;
  };
  nomes.forEach((n, i) => { itens[n] = veste(n, cenas[i].cena); }); itens.vara_fly = veste('vara', cenas.at(-1).cena);
  {      // o modelo do regador perdeu a alça de cima ao ser simplificado: um arco de metal, do tamanho da mão
    const arco = new THREE.CatmullRomCurve3([[0, .26, -.23], [0, .37, -.2], [0, .415, -.14], [0, .415, -.06], [0, .37, 0], [0, .27, .03]].map(V)), geo = new THREE.TubeGeometry(arco, 20, .011, 8), mat = new THREE.MeshStandardMaterial({ color: 0x74777a, roughness: .5, metalness: .6 }), alca = new THREE.Mesh(geo, mat);
    alca.castShadow = alca.receiveShadow = true; itens.regador.children[0].add(alca); lixo.push(geo, mat);
  }
  const FLY = { peca: null };
  return { itens, peca(nome, linha) { if (nome !== 'vara') return itens[nome] || null; if (linha) FLY.peca = linha.vara === 'vara_fly' ? itens.vara_fly : itens.vara; return FLY.peca || itens.vara; }, descarta() { for (const x of lixo) x.dispose(); } };
}
