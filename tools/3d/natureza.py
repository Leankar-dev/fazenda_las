#!/usr/bin/env python
"""Árvores, palmeira acuri, embaúba e plantações em 3D.   uso: python tools/3d/natureza.py [arvore_1 maca milho ...]
Árvore = galhos recursivos (tubos com casca fotografada) + cartões de folhagem com textura desenhada aqui (folha por folha). As normais das folhas apontam para fora da copa (luz macia, sem "papel cortado").
Cada árvore sai em 2 níveis: <nome>.glb (perto) e <nome>_lod1.glb (longe, ~10x mais leve). Frutos ficam no nó `frutos` (o jogo liga/desliga). Plantações: um GLB por cultura com os nós estagio_0..estagio_4."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import *
from construcoes import MATS, LISO, mat_de
import random
MATS.update({'casca': ('bark_brown_02', 1.0, '#c4b39c'), 'casca_clara': ('bark_platanus', 1.0, '#e9e4da'), 'casca_pinho': ('pine_bark', 1.0, '#cfa98a'), 'casca_palma': ('palm_bark', .9, '#cdb79a'), 'casca_fruta': ('bark_willow_02', .9, '#b79d86')})

# ---------------------------------------------------------------- folhas desenhadas
def _folha(d, x, y, a, L, W, cor, r, serra=0., nerv=True):
    n = 14; P = []; Q = []
    for i in range(n + 1):
        t = i / n; w = W * math.sin(math.pi * t ** .8) ** .9 * (1 + serra * (i % 2 - .5)); cx = x + math.cos(a) * L * t + math.cos(a + 1.57) * L * .10 * math.sin(math.pi * t); cy = y + math.sin(a) * L * t + math.sin(a + 1.57) * L * .10 * math.sin(math.pi * t); P.append((cx + math.cos(a + 1.57) * w, cy + math.sin(a + 1.57) * w)); Q.append((cx - math.cos(a + 1.57) * w, cy - math.sin(a + 1.57) * w))
    c = tuple(int(max(0, min(255, v * 255))) for v in cor); e = tuple(int(v * .82) for v in c); l = tuple(int(min(255, v * 1.22 + 8)) for v in c); m = [((a_[0] + b[0]) / 2, (a_[1] + b[1]) / 2) for a_, b in zip(P, Q)]; d.polygon(P + Q[::-1], fill=c + (255,)); d.polygon(P + m[::-1], fill=e + (255,))
    if nerv: d.line(m, fill=l + (255,), width=max(1, int(W * .12))); [d.line([m[i], (P[i + 1] if s else Q[i + 1])], fill=l + (150,), width=max(1, int(W * .05))) for i in range(3, n - 2, 2) for s in (0, 1)]
def atlas(tipo, cores, T=1024, sem=3):
    """2 x 2 ramos diferentes; devolve RGBA (linha 0 = base)"""
    from PIL import Image, ImageDraw, ImageFilter
    r = random.Random(sem); S = T; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); H = S // 2; cs = [rgb(c) for c in cores]
    def cor(k=1.): a, b = r.choice(cs), r.choice(cs); t = r.random(); return (a * (1 - t) + b * t) * (r.uniform(.75, 1.15) * k)
    for q in range(4):
        ox, oy = (q % 2) * H, (q // 2) * H; cx = ox + H / 2; by = oy + H - 6; g = (92, 72, 48, 255)
        if tipo in ('larga', 'fruta', 'laranjeira'):
            n = {'larga': 58, 'fruta': 52, 'laranjeira': 60}[tipo]; ramos = [(cx, by, -1.57 + s, H * l) for s, l in ((0, .80), (-.65, .62), (.62, .64), (-.3, .72), (.33, .7))]
            for x, y, a, L in ramos: d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=g, width=5)
            fs = []
            for i in range(n): x, y, a, L = ramos[i % 5]; t = r.uniform(.28, 1); s = r.choice((-1, 1)); fs.append((t, x + math.cos(a) * L * t, y + math.sin(a) * L * t, a + s * r.uniform(.3, 1.25)))
            for t, x, y, a in sorted(fs): lf = H * r.uniform(.15, .22) * (1.0 if tipo != 'larga' else .92); _folha(d, x, y, a, lf, lf * {'larga': .24, 'fruta': .19, 'laranjeira': .22}[tipo], cor(.62 + .5 * t), r, .12 if tipo != 'laranjeira' else 0)
        elif tipo == 'pinho':
            for k in range(9):
                t = k / 8; y0 = by - H * .9 * t; L = H * .46 * (1 - t * .72); 
                for s in (-1, 1):
                    a = -1.57 + s * 1.05; x1, y1 = cx + math.cos(a) * L, y0 + math.sin(a) * L; d.line([(cx, y0), (x1, y1)], fill=g, width=4)
                    for j in range(26): u = j / 25; px, py = cx + (x1 - cx) * u, y0 + (y1 - y0) * u; [d.line([(px, py), (px + math.cos(a + z * .75) * H * .065, py + math.sin(a + z * .75) * H * .065)], fill=tuple(int(255 * max(0, min(1, v))) for v in cor(.7 + .4 * u)) + (255,), width=3) for z in (-1, 1)]
            d.line([(cx, by), (cx, by - H * .9)], fill=g, width=6)
        elif tipo == 'pena':      # cenoura / endro: folhas muito recortadas
            for k in range(5):
                a = -1.57 + (k - 2) * .30 + r.uniform(-.05, .05); L = H * r.uniform(.74, .92); X = lambda u: (cx + math.cos(a + u * (k - 2) * .16) * L * u, by + math.sin(a + u * (k - 2) * .16) * L * u); d.line([X(u / 12) for u in range(13)], fill=tuple(int(v * 255) for v in cor(.8)) + (255,), width=6)
                for j in range(4, 20):
                    u = j / 20; px, py = X(u); l = L * .30 * math.sin(math.pi * u) ** .7
                    for s in (-1, 1): b = a + s * .95; qx, qy = px + math.cos(b) * l, py + math.sin(b) * l; c = tuple(int(255 * max(0, min(1, v))) for v in cor(.7 + .4 * u)) + (255,); d.line([(px, py), (qx, qy)], fill=c, width=4); [d.line([(px + (qx - px) * w, py + (qy - py) * w), (px + (qx - px) * w + math.cos(b + z * .8) * l * .34, py + (qy - py) * w + math.sin(b + z * .8) * l * .34)], fill=c, width=4) for w in (.3, .5, .7, .9) for z in (-1, 1)]
        elif tipo == 'tomate':
            d.line([(cx, by), (cx, by - H * .85)], fill=(86, 120, 56, 255), width=7)
            for t, s in ((.25, 1), (.3, -1), (.5, 1), (.55, -1), (.75, 1), (.78, -1), (.9, 0)): a = -1.57 + s * .95; [_folha(d, cx + math.cos(a) * H * .05, by - H * .85 * t, a + z * .55, H * (.30 - .08 * abs(z)) * (1.1 - .3 * t), H * .062, cor(.75 + .35 * t), r, .55) for z in (-1, 1, 0)]
        elif tipo in ('lobada', 'embauba'):      # folha grande palmada (abóbora) ou digitada (embaúba)
            c0 = (cx, oy + H * .52); nl = 5 if tipo == 'lobada' else 9; k = cor(1.)
            for i in range(nl): a = -1.57 + (i - (nl - 1) / 2) * (1.12 if nl == 5 else .64); L = H * (.46 if nl == 5 else .47) * (1 - .10 * abs(i - (nl - 1) / 2) / nl); _folha(d, *c0, a, L, L * (.42 if nl == 5 else .155), k * r.uniform(.94, 1.06), r, .10)
            if nl == 9: d.ellipse([c0[0] - 14, c0[1] - 14, c0[0] + 14, c0[1] + 14], fill=(190, 178, 120, 255))
    a = np.asarray(im, np.float32) / 255; a = a[::-1].copy(); m = a[..., 3] > .3; n = fbm(np.stack(np.meshgrid(np.arange(S), np.arange(S), [0], indexing='ij'), -1)[:, :, 0].astype(float), .02, 3)[..., None]; a[..., :3] = vaza(a[..., :3] * (.86 + .28 * n), m); return a

class Planta:
    def __init__(s, nome, sem): s.nome = nome; s.r = random.Random(sem); s.m = {}      # material -> [V, F, UV, N]
    def poe(s, mat, V, F, UV, N=None):
        a = s.m.setdefault(mat, [[], [], [], []]); n = len(a[0]); V = np.asarray(V, float); a[0] += list(V); a[1] += [tuple(i + n for i in f) for f in F]; a[2] += list(np.asarray(UV, float)); a[3] += list(np.asarray(N, float)) if N is not None else [None] * len(V)
    def dobra(s, mat='folhas'):
        """duplica as folhas com o verso apontando para o outro lado e a MESMA normal: material de uma face só, sem o verso escurecido que o DoubleSide produz"""
        V, F, U, N = s.m[mat]; n = len(V); s.m[mat] = [V + V, F + [tuple(i + n for i in f[::-1]) for f in F], U + U, N + N]
    def galho(s, mat, P, R, S=7, esc=1.):
        P = np.asarray(P, float); V = []; U = []; F = []; l = 0; t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; u = np.cross(t[0], [.31, .9, .3]); 
        for i in range(len(P)):
            u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); w = np.cross(t[i], u); l += np.linalg.norm(P[i] - P[i - 1]) if i else 0
            for j in range(S + 1): a = 2 * math.pi * j / S; V.append(P[i] + R[i] * (math.cos(a) * u + math.sin(a) * w)); U.append((j / S * max(1, round(2 * math.pi * R[0] / esc * 2)) * .5, l / esc))
        for i in range(len(P) - 1):
            for j in range(S): a = i * (S + 1) + j; F.append((a, a + S + 1, a + S + 2, a + 1))
        s.poe(mat, V, F, U)
    def cartao(s, mat, c, dire, tam, centro=None, larg=1., q=None, curva=.18, cruz=True, lado=None):
        """ramo de folhas: 1 ou 2 quadros cruzados, nascendo em c na direção dire"""
        d = np.asarray(dire, float); d /= np.linalg.norm(d); q = s.r.randrange(4) if q is None else q; u0, v0 = (q % 2) * .5, .5 - (q // 2) * .5; e = np.cross(d, [0, 0, 1.] if abs(d[2]) < .95 else [1., 0, 0]); e /= np.linalg.norm(e); f = np.cross(e, d); g = s.r.uniform(0, math.pi) if lado is None else lado
        for k in range(2 if cruz else 1):
            a = g + k * math.pi / 2; w = math.cos(a) * e + math.sin(a) * f; n = np.cross(w, d); V = []; U = []
            for i in range(3):
                t = i / 2
                for j in (-.5, .5): V.append(c + d * tam * t + w * tam * larg * j - np.array([0, 0, curva * tam * t * t]) + n * .06 * tam * (1 - t)); U.append((u0 + .004 + .492 * (j + .5), v0 + .004 + .492 * t))
            N = [((np.array(x) - centro) / (np.linalg.norm(np.array(x) - centro) + 1e-6) * .8 + np.array([0, 0, .45])) if centro is not None else n for x in V]; N = [x / np.linalg.norm(x) for x in N]; s.poe(mat, V, [(0, 1, 3, 2), (2, 3, 5, 4)], U, N)
    def bola(s, mat, c, r, e=(1, 1, 1), S=8, An=6):
        V, F = esfera((0, 0, 0), 1, S, An); s.poe(mat, V * np.array(e) * r + c, F, [(0, 0)] * len(V))
    def fita(s, mat, P, W, dobra=.25, q=None):
        """folha comprida (milho): fita com nervura em V"""
        P = np.asarray(P, float); V = []; U = []; F = []; t = np.gradient(P, axis=0); n = len(P)
        for i in range(n): d = t[i] / np.linalg.norm(t[i]); e = np.cross(d, [0, 0, 1.]); e /= np.linalg.norm(e) + 1e-9; up = np.cross(e, d); [V.append(P[i] + e * W[i] * j + up * abs(j) * W[i] * dobra) for j in (-1, 0, 1)]; [U.append(((j + 1) / 2, i / (n - 1))) for j in (-1, 0, 1)]
        for i in range(n - 1): a = i * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
        s.poe(mat, V, F, U)
    def objetos(s, mats, sep=()):
        import bpy
        os_ = []
        for m, (V, F, U, N) in s.m.items():
            o = objeto(f'{s.nome}_{m}', np.array(V), F); l = o.data.uv_layers.new(name='UVMap'); idx = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.array(U, np.float32)[idx].ravel()); o.data.shade_smooth()
            if N[0] is not None: o.data.normals_split_custom_set_from_vertices([tuple(bl(x)) for x in N])
            o.data.materials.append(mats[m]); os_.append((m, o))
        jun = [o for m, o in os_ if m not in sep]
        if len(jun) > 1: ativa(jun[0], *jun[1:]); bpy.ops.object.join()
        jun[0].name = s.nome; fr = [o for m, o in os_ if m in sep]; [setattr(o, 'name', 'frutos') for o in fr]; return [jun[0]] + fr
def mat_folha(nome, tipo, cores, T=1024, sem=3, dupla=False): return material(nome, imagem(nome, atlas(tipo, cores, T, sem)), rug=.72, alfa='MASK', dupla=dupla)

ARV = {      # alt = altura, copa = (raio, altura do centro, achatamento), tronco = raio
 'arvore_1': dict(alt=5.4, tr=.19, copa=(1.75, 3.7, .82), casca='casca', folha=('larga', ['#4d6b2a', '#5f7f33', '#3c5823', '#76923f']), n=150, tam=.95), 'arvore_2': dict(alt=4.2, tr=.15, copa=(1.5, 2.8, .82), casca='casca_fruta', folha=('fruta', ['#4a6b2c', '#5d7d36', '#6d8c3e']), n=125, tam=.8, fruto=('#a8231c', .055, 22, 1.)),
 'maca': dict(alt=3.1, tr=.11, copa=(1.15, 2.1, .85), casca='casca_fruta', folha=('fruta', ['#4a6e2b', '#5f8436', '#3e5d25']), n=105, tam=.68, fruto=('#b3261b', .055, 26, .95)), 'laranja': dict(alt=3.0, tr=.10, copa=(1.12, 2.0, .95), casca='casca_fruta', folha=('laranjeira', ['#2f5a24', '#3d6d2b', '#274a1e']), n=115, tam=.64, fruto=('#e2791a', .055, 28, .97)),
 'pessego': dict(alt=2.9, tr=.10, copa=(1.2, 1.95, .75), casca='casca_fruta', folha=('fruta', ['#5c7f3a', '#729447', '#4c6d30']), n=100, tam=.70, fruto=('#e58f62', .052, 24, .97)), 'limao': dict(alt=2.8, tr=.09, copa=(1.05, 1.9, .95), casca='casca_fruta', folha=('laranjeira', ['#3f7029', '#558536', '#2f5a22']), n=108, tam=.60, fruto=('#e2c02c', .042, 28, 1.3)),
 'inga': dict(alt=4.6, tr=.17, copa=(2.0, 3.25, .62), casca='casca_clara', folha=('laranjeira', ['#3f6a2a', '#52803a', '#335822', '#6a9446']), n=150, tam=.92, fruto=('#a9b04a', .030, 34, 4.6)) }      # ingazeiro: copa larga e baixa, vagens compridas
def copa(p, A, k=1., lod=False):
    r = p.r; R, zc, ac = A['copa']; R *= k; zc *= k; alt = A['alt'] * k; tr = A['tr'] * k ** 1.15; c = np.array([0, 0, zc]); pts = [np.array([math.sin(i * 1.3) * .06 * k * (i > 0), math.cos(i * 1.7) * .05 * k * (i > 0), zc * .95 * i / 5]) for i in range(6)]; p.galho(A['casca'], [pts[0] - [0, 0, .1]] + pts, [tr * 1.75, tr * 1.35] + [tr * (1 - .13 * i) for i in range(1, 6)], 5 if lod else 9, 1.); n = 5 if lod else 9; pontas = []
    for i in range(n):
        a = i * 2.4 + r.uniform(-.3, .3); z0 = zc * r.uniform(.42, .9); e = r.uniform(.15, .95); fim = c + np.array([math.cos(a) * R * .72 * math.cos(e * .9), math.sin(a) * R * .72 * math.cos(e * .9), R * ac * .75 * math.sin(e) * r.uniform(.2, 1)]); ini = np.array([0, 0, z0]); m = (ini + fim) / 2 + [0, 0, -.12 * k]; Q = [ini, (ini + m) / 2 + [0, 0, -.02], m, (m + fim) / 2 + [0, 0, .04 * k], fim]; p.galho(A['casca'], Q, [tr * .5, tr * .42, tr * .32, tr * .22, tr * .1], 3 if lod else 6, 1.); pontas.append(fim)
        if not lod:
            for _ in range(2): t = r.uniform(.4, .8); b = ini + (fim - ini) * t; f2 = b + np.array([r.gauss(0, 1), r.gauss(0, 1), r.uniform(.1, 1)]) * R * .24; p.galho(A['casca'], [b, (b + f2) / 2 + [0, 0, .03], f2], [tr * .24, tr * .16, tr * .06], 4, 1.); pontas.append(f2)
    N = int(A['n'] * (k ** .8)); N = max(12, N // 3) if lod else N; tam = A['tam'] * k ** .7 * (1.65 if lod else 1)
    for i in range(N):      # pontos bem distribuídos na casca da copa, com caroços (copa irregular)
        z = 1 - 2 * (i + .5) / N; z = z * .92 + .06; a = i * 2.39996; q = math.sqrt(max(0, 1 - z * z)); d = np.array([math.cos(a) * q, math.sin(a) * q, z]); v = .80 + .36 * float(fbm(d[None] * 1.3 + p.r.random() * .05 + A['tr'] * 30, 1.6, 2)[0]); b = c + d * np.array([R, R, R * ac]) * v * (r.uniform(.42, .74) if i % 3 else r.uniform(.1, .45)); p.cartao('folhas', b, d + np.array([r.gauss(0, .3), r.gauss(0, .3), r.gauss(.1, .25)]), tam * r.uniform(.8, 1.15), c - [0, 0, R * .35], 1.0, cruz=not lod or i % 2 == 0)
    if A.get('fruto') and k > .9 and not lod:
        _, rf, nf, es = A['fruto']; vagem = es > 2      # vagem comprida: mais para dentro da copa, senão as pontas flutuam fora das folhas
        for i in range(nf): z = r.uniform(-.75, .55); a = i * 2.4 + r.uniform(-.2, .2); q = math.sqrt(1 - z * z); p.bola('fruto', c + np.array([math.cos(a) * q * R, math.sin(a) * q * R, z * R * ac]) * (r.uniform(.74, .88) if vagem else r.uniform(.94, 1.05)), rf, (1, 1, es), *((5, 4) if vagem else (8, 6)))
def faz_arvore(nome):
    A = ARV[nome]; vs = [(nome, 1., False), (nome + '_lod1', 1., True)] + ([(nome + '_muda', .30, False), (nome + '_jovem', .62, False)] if nome in ('maca', 'laranja', 'pessego', 'limao') else [])
    for nm, k, lod in vs:
        limpa(); p = Planta(nm, 7 + len(nome)); copa(p, A, k, lod); p.dobra(); M = {'folhas': mat_folha('folhas', *A['folha'], 512 if lod or k < 1 else 1024), A['casca']: mat_de(A['casca'], 256 if lod else 512)}
        if 'fruto' in p.m: M['fruto'] = material('fruto', base=rgb(A['fruto'][0]), rug=.42)
        exporta(os.path.join(SAIDA, 'natureza', nm + '.glb'), p.objetos(M, ('fruto',)))
def pinheiro():
    for lod in (0, 1):
        limpa(); p = Planta('pinheiro' + '_lod1' * lod, 5); r = p.r; H = 6.6; p.galho('casca_pinho', [(0, 0, -.1)] + [(.03 * math.sin(i), .03 * math.cos(i), H * .95 * i / 6) for i in range(7)], [.24] + [.18 * (1 - i / 6.5) + .012 for i in range(7)], 4 if lod else 9)
        for k in range(8 if lod else 15):
            t = (k + .5) / (8 if lod else 15); z = 1.0 + (H - 1.0) * t; L = (1.0 - t) ** .85 * 1.95 + .22; n = (5 if lod else 9) if t < .85 else 5
            for i in range(n): a = i * 2 * math.pi / n + k * .7 + r.uniform(-.12, .12); d = np.array([math.cos(a), math.sin(a), -.16 + .55 * t]); p.cartao('folhas', np.array([0, 0, z]) + d * .06, d, L * r.uniform(.88, 1.1), np.array([0, 0, z - 1.0]), .95 if not lod else 1.3, curva=.13, cruz=not lod, lado=0 if lod else r.uniform(-.25, .25))
        p.cartao('folhas', np.array([0, 0, H * .88]), (0, 0, 1), .95, np.array([0, 0, H * .7]), .8, curva=0); p.dobra(); exporta(os.path.join(SAIDA, 'natureza', p.nome + '.glb'), p.objetos({'folhas': mat_folha('folhas', 'pinho', ['#2e4a2a', '#3b5a31', '#24401f', '#4b6a3a'], 512 if lod else 1024), 'casca_pinho': mat_de('casca_pinho', 256 if lod else 512)}))
def embauba():
    for lod in (0, 1):
        limpa(); p = Planta('embauba' + '_lod1' * lod, 9); r = p.r; H = 7.2; P = [np.array([.10 * math.sin(i * .8), .08 * math.cos(i), H * .80 * i / 9]) for i in range(10)]; P[0] = P[0] * [0, 0, 1] - [0, 0, .1]; p.galho('casca_clara', P, [.15 - .009 * i for i in range(10)], 5 if lod else 10, .8); br = [P[-1]]; topo = [(P[-1], P[-1] + [0, 0, .9])]
        for i in range(6): a = i * 2.2; b = P[5 + i % 4]; e = b + np.array([math.cos(a) * 1.15, math.sin(a) * 1.15, .85 + .2 * r.random()]); m = b + (e - b) * [.62, .62, .3]; topo.append((m, e)); p.galho('casca_clara', [b, m, e], [.055, .045, .035], 4 if lod else 7, .8)
        p.galho('casca_clara', [P[-1], topo[0][1]], [.07, .04], 4 if lod else 7, .8)
        for j, (m, e) in enumerate(topo):      # galho-candelabro: folhas digitadas em guarda-chuva na ponta
            for i in range(5 if lod else 9):
                a = i * 2.4 + j; el = .55 - .11 * i * (1.8 if lod else 1); d = np.array([math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)]); f = e + d * r.uniform(.34, .55); T = r.uniform(.72, .95) * (1.35 if lod else 1)
                if not lod: p.galho('casca_clara', [e, (e + f) / 2 + [0, 0, .05], f], [.012, .010, .008], 3, .8)
                n = np.array([math.cos(a) * .55, math.sin(a) * .55, .85]); n /= np.linalg.norm(n); u = np.cross(n, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(n, u); g = r.uniform(0, 6.28); uu, vv = math.cos(g) * u + math.sin(g) * v, -math.sin(g) * u + math.cos(g) * v; q = r.randrange(4); u0, v0 = (q % 2) * .5, .5 - (q // 2) * .5; V = [f]; U = [(u0 + .25, v0 + .24)]; N = [n]
                for k in range(8): b = k * math.pi / 4; rr = T / 2 * (1 / max(abs(math.cos(b)), abs(math.sin(b)))); w = rr * (math.cos(b) * uu + math.sin(b) * vv); V.append(f + w - n * .16 * rr); U.append((u0 + .25 + .245 * rr / (T / 2) * math.cos(b), v0 + .24 + .235 * rr / (T / 2) * math.sin(b))); N.append((n + w * .6) / np.linalg.norm(n + w * .6))
                p.poe('folhas', V, [(0, k + 1, (k + 1) % 8 + 1) for k in range(8)], U, N)
            if not lod and j % 2: [p.poe('frutos', *(lambda V_, F_: (V_ * [.018, .018, .10] + e + [.05 * math.cos(b), .05 * math.sin(b), -.14], F_, [(0, 0)] * len(V_)))(*esfera((0, 0, 0), 1, 7, 6))) for b in (0, 1.6, 3.1, 4.7)]
        p.dobra(); M = {'folhas': mat_folha('folhas', 'embauba', ['#5e7f42', '#7b9a58', '#4e6f38'], 512 if lod else 1024), 'casca_clara': mat_de('casca_clara', 256 if lod else 512), 'frutos': material('frutos', base=rgb('#8d8a4d'), rug=.8)}; exporta(os.path.join(SAIDA, 'natureza', p.nome + '.glb'), p.objetos(M, ('frutos',)))
def acuri(jeriva=False):
    """acuri (baixa e grossa) ou jerivá (tronco alto, fino e liso, folhas plumosas, cachos de coquinhos laranja)"""
    nome = 'jeriva' if jeriva else 'acuri'
    from PIL import Image, ImageDraw
    r0 = random.Random(2); im = Image.new('RGBA', (512, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(im); cs = [rgb(c) for c in ('#4c6a2c', '#5f7f38', '#6f8d42', '#3e5a26')]
    for i in range(62):
        t = i / 61; y = 1010 - 930 * t; l = 245 * math.sin(math.pi * min(1, .16 + .84 * (1 - t) * .95)) ** .6
        for s in (-1, 1): c = cs[r0.randrange(4)] * r0.uniform(.8, 1.15); a = -.55 - .35 * t + r0.uniform(-.05, .05); x1, y1 = 256 + s * math.cos(a) * l, y + math.sin(a) * l; cc = tuple(int(255 * min(1, v)) for v in c); d.polygon([(256, y - 7), (256 + (x1 - 256) * .5, (y + y1) / 2 - 9), (x1, y1), (256 + (x1 - 256) * .5, (y + y1) / 2 + 7), (256, y + 7)], fill=cc + (255,))
    d.line([(256, 1023), (256, 70)], fill=(150, 150, 84, 255), width=9); tx = np.asarray(im, np.float32)[::-1].copy() / 255; tx[..., :3] = vaza(tx[..., :3], tx[..., 3] > .3)
    for lod in (0, 1):
        limpa(); p = Planta(nome + '_lod1' * lod, 11 if jeriva else 4); r = p.r; H = 4.3 if jeriva else 1.7
        p.galho('casca_palma', [(0, 0, -.1), (0, 0, .2), (.02, 0, H * .47), (.03, .02, H * .76), (.03, .02, H)], [.19, .15, .12, .12, .10] if jeriva else [.24, .21, .19, .21, .17], 6 if lod else 12, .8)
        if not lod and not jeriva: [p.galho('casca_palma', [np.array([math.cos(i * 2.4) * .17, math.sin(i * 2.4) * .17, .75 + i * .045]), np.array([math.cos(i * 2.4) * .33, math.sin(i * 2.4) * .33, .98 + i * .045])], [.05, .025], 4, .8) for i in range(20)]
        n = 9 if lod else 17
        for i in range(n):
            a = i * 2.39996; e = 1.35 - 1.25 * i / n; L = r.uniform(1.9, 2.3) if jeriva else r.uniform(2.3, 2.8); q = np.array([math.cos(a), math.sin(a), 0]); P = []; x = np.array([.03, .02, H]); ang = e; N = 4 if lod else 8
            for j in range(N + 1): P.append(x.copy()); x = x + (q * math.cos(ang) + np.array([0, 0, math.sin(ang)])) * L / N; ang -= (1.75 if jeriva else 1.35 if not lod else 1.3) / N
            p.fita('folhas', P, [.06] + [.50 * math.sin(math.pi * (.15 + .8 * j / N)) ** .5 for j in range(1, N)] + [.18], .30)
        if not lod and not jeriva: [p.bola('frutos', np.array([.30 * math.cos(1 + s * 2.2), .30 * math.sin(1 + s * 2.2), H - .22]) + np.array([r.gauss(0, .055), r.gauss(0, .055), r.gauss(-.12, .11)]), .036, (1, 1, 1.35), 6, 5) for s in range(2) for _ in range(26)]
        if not lod and jeriva:      # três cachos pendurados, cada um numa haste
            for s in range(3):
                a = .7 + s * 2.1; q = np.array([math.cos(a), math.sin(a), 0]); p.galho('casca_palma', [np.array([0, 0, H - .1]), q * .32 + [0, 0, H - .05], q * .46 + [0, 0, H - .75]], [.03, .025, .012], 4, .8)
                for _ in range(46): t = r.random(); p.bola('frutos', q * (.36 + .10 * t) + [0, 0, H - .18 - .62 * t] + np.array([r.gauss(0, .055), r.gauss(0, .055), 0]) * (1.1 - .6 * t), .037, (1, 1, 1.15), 5, 3)
        V, F, U, _ = p.m['folhas']; p.m['folhas'][2] = [(u, v) for u, v in U]; exporta(os.path.join(SAIDA, 'natureza', p.nome + '.glb'), p.objetos({'folhas': material('folhas', imagem(nome, tx if not lod else tx[::2, ::2]), rug=.65, alfa='MASK', dupla=True), 'casca_palma': mat_de('casca_palma', 256 if lod else 512), 'frutos': material('frutos', base=rgb('#e58a1e' if jeriva else '#b0752f'), rug=.6)}, ('frutos',)))
# ---------------------------------------------------------------- plantações
def plantacao(nome):
    import bpy
    limpa(); LV = material('talo', base=rgb('#6f8f42'), rug=.7, dupla=True); TX = {'cenoura': ('pena', ['#4c7a2c', '#639238', '#3f6a26']), 'tomate': ('tomate', ['#44702c', '#578437', '#386024']), 'abobora': ('lobada', ['#4b7730', '#5e8a3b', '#6d9446']), 'milho': None}[nome]
    M = {'talo': LV, 'terra': material('terra', base=rgb('#3d2919'), rug=1.), 'fruto': material('fruto', base=rgb({'cenoura': '#d8661b', 'tomate': '#bd2718', 'abobora': '#d9731b', 'milho': '#e2b43a'}[nome]), rug=.45), 'verde': material('verde', base=rgb('#8aa64a'), rug=.6), 'estaca': mat_de('madeira', 256), 'palha': material('palha', base=rgb('#c9b173'), rug=.9)}
    if TX: M['folhas'] = mat_folha('folhas', *TX, 512, dupla=nome == 'abobora')
    else:
        T = 256; x = np.linspace(-1, 1, 64)[None]; y = np.arange(T)[:, None]; g = rgb('#5c8534') * (.80 + .22 * np.sin(x * 40 + 1)[..., None] ** 2 + .1 * _h(np.broadcast_to((x * 32).astype(int), (T, 64)), y // 9 + 0 * x.astype(int), 0, 3)[..., None]) * (1 + .5 * np.exp(-(x / .07) ** 2))[..., None]; M['folhas'] = material('folhas', imagem('milho', g.astype(np.float32)), rug=.6, dupla=True)
    obs = []
    for st in range(5):
        p = Planta(f'estagio_{st}', 10 * st + 3); r = p.r; k = [.0, .38, .66, .90, 1.][st]
        for i in range(3 if nome != 'abobora' else 1): V, F = esfera((0, 0, 0), 1, 10, 6); a = i * 2.1; c = np.array([math.cos(a) * .2, math.sin(a) * .2, 0]) * (nome != 'abobora'); p.poe('terra', V * [.17, .17, .045] + c, F, [(0, 0)] * len(V))
        def broto(c): [p.fita('folhas' if nome == 'milho' else 'talo', [c, c + [.03 * s, .01, .05], c + [.075 * s, .02, .075]], [.006, .016, .003]) for s in (-1, 1)]
        pes = [np.array([math.cos(a) * .25, math.sin(a) * .25, .03]) for a in (.4, 2.5, 4.6)]
        if st == 0: [broto(c) for c in (pes if nome != 'abobora' else [np.array([0, 0, .03])])]
        elif nome == 'cenoura':
            for c in pes:
                for i in range(6): a = i * 2.4; p.cartao('folhas', c, (math.cos(a) * .55, math.sin(a) * .55, 1), .46 * k * r.uniform(.85, 1.1), c - [0, 0, .35], .75, curva=.25, cruz=False)
                if st == 4: V, F = esfera((0, 0, 0), 1, 10, 6); p.poe('fruto', V * [.034, .034, .05] + c + [0, 0, .015], F, [(0, 0)] * len(V))
        elif nome == 'tomate':
            for c in pes[:2]:
                H = .95 * k; p.galho('estaca', [c - [0, .03, 0], c + [0, -.03, max(.6, H + .1)]], [.012, .011], 5); p.galho('talo', [c, c + [.02, 0, H * .5], c + [0, .02, H]], [.013, .010, .006], 5)
                for i in range(int(6 + 9 * k)): z = H * (.12 + .86 * i / (6 + 9 * k)); a = i * 2.4; p.cartao('folhas', c + [0, 0, z], (math.cos(a), math.sin(a), .25), .36 * k ** .6 * r.uniform(.85, 1.1), c + [0, 0, H * .3], .9, curva=.35, cruz=False)
                if st >= 3: [p.bola('fruto' if st == 4 and i % 5 else 'verde', c + [math.cos(i * 2.4) * .13, math.sin(i * 2.4) * .13, H * (.22 + .6 * i / 9)], .042 if st == 4 else .026, (1, 1, .88)) for i in range(9)]
        elif nome == 'milho':
            for c in pes:
                H = 1.75 * k; p.galho('talo', [c, c + [.01, .01, H * .5], c + [0, .02, H]], [.018, .015, .007], 6); n = int(4 + 6 * k)
                for i in range(n): z = H * (.10 + .80 * i / n); a = i * math.pi + r.uniform(-.35, .35) + c[0] * 5; q = np.array([math.cos(a), math.sin(a), 0]); L = .72 * k ** .7 * r.uniform(.8, 1.1); p.fita('folhas', [c + [0, 0, z], c + q * L * .22 + [0, 0, z + L * .24], c + q * L * .55 + [0, 0, z + L * .30], c + q * L * .85 + [0, 0, z + L * .12], c + q * L + [0, 0, z - L * .12]], [.018, .036, .038, .026, .003])
                if st >= 3: [p.galho('palha', [c + [0, .02, H], c + [math.cos(i) * .05, math.sin(i) * .05 + .02, H + .14], c + [math.cos(i) * .11, math.sin(i) * .11 + .02, H + .2]], [.004, .005, .002], 4) for i in range(6)]
                if st >= 3:
                    for s, z in ((1, .50), (-1, .60)): a = c[0] * 9 + s; q = np.array([math.cos(a), math.sin(a), 0]); b = c + q * .045 + [0, 0, H * z]; tp = b + q * .055 + [0, 0, .20]; p.galho('verde', [b, b + (tp - b) * .4, b + (tp - b) * .8, tp + (0, 0, .01)], [.014, .033, .028, .010 if st == 3 else .021], 8); st == 4 and p.galho('fruto', [b + (tp - b) * .5, b + (tp - b) * .9, tp + q * .01 + [0, 0, .035]], [.024, .023, .006], 8); p.galho('palha', [tp, tp + q * .03 + [0, 0, .05]], [.008, .002], 4)
        else:
            R = .46 * k; nl = int(5 + 9 * k)
            for i in range(nl): a = i * 2.4; q = np.array([math.cos(a), math.sin(a), 0]) * R * math.sqrt((i + 1) / nl); h = .14 + .17 * k * (1 - .5 * i / nl); f = q + [0, 0, h]; p.galho('talo', [q * .5 + [0, 0, .03], q * .85 + [0, 0, h * .6], f], [.008, .007, .006], 4); n = np.array([math.cos(a) * .3, math.sin(a) * .3, 1]); n /= np.linalg.norm(n); u = np.cross(n, [math.cos(a), math.sin(a), 0.]); u /= np.linalg.norm(u); v = np.cross(u, n); T = .36 * k ** .6; qd = i % 4; u0, v0 = (qd % 2) * .5, .5 - (qd // 2) * .5; V = [f + T * .5 * (x * u + y * v) - n * .05 * (x * x + y * y) for y in (-1, 0, 1) for x in (-1, 0, 1)]; p.poe('folhas', V, [(j, j + 1, j + 4, j + 3) for j in (0, 1, 3, 4)], [(u0 + .25 + .245 * x, v0 + .25 + .245 * y) for y in (-1, 0, 1) for x in (-1, 0, 1)], [n] * 9)
            if st >= 3:
                for c, R_ in (((.20, .20, 0), .155 if st == 4 else .07), ((-.24, .10, 0), .12 if st == 4 else .055)): V, F = esfera((0, 0, 0), 1, 30, 12); t = np.arctan2(V[:, 1], V[:, 0]); q = np.hypot(V[:, 0], V[:, 1]); k_ = (1 - .13 * np.abs(np.sin(t * 5)) ** .5 * 0 - .09 * (1 - np.abs(np.cos(t * 5))) ** 2 * q); V = V * k_[:, None] * [1, 1, .74]; V[:, 2] -= .16 * np.exp(-(q / .28) ** 2) * np.sign(V[:, 2]); p.poe('fruto' if st == 4 else 'verde', V * R_ + np.array(c) + [0, 0, R_ * .70], F, [(0, 0)] * len(V)); b = np.array(c) + [0, 0, R_ * 1.25]; p.galho('talo', [b, b + [.01, 0, .035], b + [.03, .01, .055]], [.016, .012, .012], 6)
        if nome in ('cenoura', 'tomate') and 'folhas' in p.m: p.dobra()
        obs += p.objetos(M)
    exporta(os.path.join(SAIDA, 'plantacoes', nome + '.glb'), obs)
def capim():
    """tufos de capim (3 variações) para instanciar aos milhares: lâminas de verdade, 5 vértices cada; cor por vértice não (o jogo tinge)"""
    limpa(); obs = []; M = {'capim': material('capim', base=rgb('#6d8a3a'), rug=.85, dupla=True)}
    for v in range(3):
        p = Planta(f'capim_{v}', v + 1); r = p.r
        for i in range((26, 16, 34)[v]): a = i * 2.4; q = .20 * math.sqrt(i / 30); c = np.array([math.cos(a) * q, math.sin(a) * q, 0]); h = r.uniform(.12, .26) * (1, 1.45, .7)[v]; b = r.uniform(0, 6.28); d = np.array([math.cos(b), math.sin(b), 0]); e = np.array([-d[1], d[0], 0]); w = r.uniform(.006, .010); P = [(c - e * w, 0), (c + e * w, 0), (c + d * h * .18 + [0, 0, h * .55] - e * w * .8, .55), (c + d * h * .18 + [0, 0, h * .55] + e * w * .8, .55), (c + d * h * .55 + [0, 0, h * .95], 1)]; p.poe('capim', [x for x, _ in P], [(0, 1, 3, 2), (2, 3, 4)], [(.5, t) for _, t in P], [np.array([d[0] * .25, d[1] * .25, 1]) / 1.06] * 5)
        obs += p.objetos(M)
    exporta(os.path.join(SAIDA, 'natureza', 'capim.glb'), obs)
def brejo():
    G = rgb('#5d7f3a')
    limpa(); p = Planta('taboa', 3); r = p.r; M = {'folha': material('folha', base=rgb('#67853f'), rug=.7, dupla=True), 'espiga': material('espiga', base=rgb('#5b3418'), rug=1.)}
    for i in range(30): a = i * 2.4; q = .30 * math.sqrt(i / 30); c = np.array([math.cos(a) * q, math.sin(a) * q, -.1]); h = r.uniform(1.1, 1.75); d = np.array([math.cos(a), math.sin(a), 0]) * r.uniform(.1, .42); p.fita('folha', [c, c + d * .15 + [0, 0, h * .4], c + d * .5 + [0, 0, h * .8], c + d * 1.1 + [0, 0, h]], [.011, .013, .010, .001])
    for i in range(6): a = i * 2.4 + 1; c = np.array([math.cos(a) * .18, math.sin(a) * .18, -.1]); h = r.uniform(1.45, 1.85); t = c + [r.uniform(-.08, .08), r.uniform(-.08, .08), h]; p.galho('folha', [c, t], [.007, .005], 5); p.galho('espiga', [t - [0, 0, .01], t, t + [0, 0, .19], t + [0, 0, .20]], [.004, .022, .022, .004], 8); p.galho('folha', [t + [0, 0, .2], t + [0, 0, .31]], [.004, .001], 4)
    exporta(os.path.join(SAIDA, 'natureza', 'taboa.glb'), p.objetos(M))
    limpa(); p = Planta('aguape', 4); r = p.r; M = {'folha': material('folha', base=rgb('#4f8536'), rug=.35, dupla=True), 'boia': material('boia', base=rgb('#7fa04c'), rug=.4), 'flor': material('flor', base=rgb('#9c86cf'), rug=.6, dupla=True)}
    for i in range(15):
        a = i * 2.4; q = .07 + .014 * i; d = np.array([math.cos(a), math.sin(a), 0]); f = d * q * 1.5 + [0, 0, .20 - .009 * i]; p.galho('boia', [d * .03, d * q * .5 + [0, 0, .05], d * q + [0, 0, .11 - .004 * i], f], [.010, .024, .012, .006], 6); n = d * -.35 + [0, 0, 1]; n /= np.linalg.norm(n); u = np.cross(n, d); u /= np.linalg.norm(u); v = np.cross(u, n); R = r.uniform(.060, .085); V = [f] + [f + R * (math.cos(b) * u * .95 + math.sin(b) * v) + n * .016 for b in np.linspace(0, 2 * math.pi, 10, False)]; p.poe('folha', V, [(0, j + 1, (j + 1) % 10 + 1) for j in range(10)], [(0, 0)] * 11)
    p.galho('boia', [(0, 0, 0), (0, 0, .24)], [.008, .006], 6)
    for i in range(11): a = i * 2.4; z = .17 + .010 * i; d = np.array([math.cos(a), math.sin(a), .25]); e = np.array([-math.sin(a), math.cos(a), 0]); c = np.array([0, 0, z]); p.poe('flor', [c, c + d * .028 + e * .017, c + d * .052, c + d * .028 - e * .017], [(0, 1, 2, 3)], [(0, 0)] * 4)
    exporta(os.path.join(SAIDA, 'natureza', 'aguape.glb'), p.objetos(M))
from comum import _h
TUDO = {**{n: (lambda n=n: faz_arvore(n)) for n in ARV}, 'pinheiro': pinheiro, 'embauba': embauba, 'acuri': acuri, 'jeriva': lambda: acuri(True), **{n + '_planta': (lambda n=n: plantacao(n)) for n in ('cenoura', 'tomate', 'milho', 'abobora')}, 'capim': capim, 'brejo': brejo}
if __name__ == '__main__':
    for n in (sys.argv[1:] or list(TUDO)): TUDO[n]()
