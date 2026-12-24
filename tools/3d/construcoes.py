#!/usr/bin/env python
"""Casa, empório, poço, galinheiro, cercas, doca, oficina, cochos e ferramentas em 3D.   uso: python tools/3d/construcoes.py [casa emporio ...]
Tudo é montado por peças com UV em METROS (a textura fotografada fica na escala certa em qualquer peça). Referencial: x = lado, f = frente (sul do mapa), z = alto; origem = centro da base do bloco de tiles."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import *
import random
MATS = {      # nome -> (textura CC0, metros por repetição, tinta sRGB, dados extra)
    'tijolo': ('brick_wall_006', 1.9, '#d9b0a0'), 'telha': ('roof_slates_02', 2.2, '#a8aba6'), 'madeira': ('old_planks_02', 1.6, '#d8b48e'), 'madeira_cinza': ('brown_planks_03', 1.6, '#ddd2c4'), 'tabuado': ('planks_brown_10', 1.7, '#dcb48a'), 'pedra': ('rock_wall_10', 1.5, '#cfcac2'), 'tronco': ('bark_brown_01', 1.0, '#c9ab8c'), 'madeira_verm': ('dark_wooden_planks', 1.5, '#ffffff'), 'telha_verm': ('clay_roof_tiles_02', 1.8, '#d08a74'), 'metal': ('rusty_metal_02', 1.2, '#b9bdbf')}
LISO = {'branco': dict(base='#d9d3c5', rug=.65), 'porta': dict(base='#7d2320', rug=.5), 'vidro': dict(base='#2c3a44', rug=.08, metal=.0), 'janela_luz': dict(base='#33424c', rug=.10), 'ferro': dict(base='#2c2d2f', rug=.45, metal=.9), 'zinco': dict(base='#a9afb3', rug=.38, metal=.95), 'agua': dict(base='#27434d', rug=.04), 'pano_v': dict(base='#a02822', rug=.9), 'pano_b': dict(base='#e4d9c2', rug=.9), 'corda': dict(base='#a98d5e', rug=1.), 'arame': dict(base='#8b8d8e', rug=.4, metal=.9), 'terra': dict(base='#4c3522', rug=1.), 'sal': dict(base='#c98975', rug=.6), 'la': dict(base='#e2d8c3', rug=1.), 'plast_v': dict(base='#a3332c', rug=.4), 'grao': dict(base='#a67c3d', rug=1.), 'alface': dict(base='#6fa03c', rug=.6), 'cenoura': dict(base='#dd6f1e', rug=.6), 'tomate': dict(base='#c02a1c', rug=.35), 'limao': dict(base='#e3bd2a', rug=.45), 'laranja': dict(base='#e07b1c', rug=.5), 'pele': dict(base='#9a5a33', rug=.8), 'cortica': dict(base='#b98a57', rug=.9), 'preto': dict(base='#1d1e20', rug=.35), 'cabo': dict(base='#8a6238', rug=.7), 'aco': dict(base='#777b80', rug=.35, metal=.95), 'couro': dict(base='#7a4e2c', rug=.75), 'papel': dict(base='#b8976a', rug=.95), 'verde': dict(base='#4d7d33', rug=.7), 'roxo': dict(base='#7f7fc4', rug=.6)}

class Obra:
    def __init__(s, nome, sem=1): s.nome = nome; s.p = []; s.r = random.Random(sem)
    def poli(s, mat, V, F, uv=None): s.p.append((mat, np.asarray(V, float), [tuple(f) for f in F], uv)); return s
    def caixa(s, mat, c, t, rot=(0, 0, 0), chanfro=.0, base=True):
        """c = centro da base (x,f,z) (ou o centro se base=False), t = tamanho (x,f,z); rot em graus (inclina f->z, gira x->z, gira no chão)"""
        x, f, z = np.array(t) / 2; V = np.array([(a * x, b * f, d * z) for d in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); F = [(0, 1, 2, 3), (7, 6, 5, 4), (1, 0, 4, 5), (2, 1, 5, 6), (3, 2, 6, 7), (0, 3, 7, 4)]
        uv = []; o = np.array([s.r.random() * 3, s.r.random() * 3])      # cada peça pega um pedaço diferente da textura; o fio da madeira acompanha o lado mais comprido
        long = int(np.argmax(t))
        for fc in F:
            n = np.cross(V[fc[1]] - V[fc[0]], V[fc[2]] - V[fc[0]]); e = int(np.argmax(np.abs(n))); ax = [i for i in range(3) if i != e]; uvv = V[list(fc)][:, ax]
            if (ax[0] == long and mat in ('madeira', 'madeira_cinza', 'tronco')) or (ax[1] == long and mat in ('tabuado', 'madeira_verm')): uvv = uvv[:, ::-1]
            uv.append(uvv + o)
        A = np.radians(rot); R = E_R(A); V = V @ R.T + np.array(c) + (np.array([0, 0, z]) if base else 0); return s.poli(mat, V, F, uv)
    def tubo(s, mat, a, b, r, r2=None, S=10, tampa=True):
        a, b = np.array(a, float), np.array(b, float); r2 = r if r2 is None else r2; d = b - a; L = np.linalg.norm(d); d /= L; u = np.cross(d, [.13, .97, .21] if abs(d[2]) > .8 else [0, 0, 1]); u /= np.linalg.norm(u); w = np.cross(d, u); V = []; uv = []; F = []
        for p, q in ((a, r), (b, r2)): V += [p + q * (math.cos(t) * u + math.sin(t) * w) for t in np.linspace(0, 2 * math.pi, S, False)]
        for j in range(S): k = (j + 1) % S; F.append((j, k, k + S, j + S)); c = 2 * math.pi * r / S; uv.append(np.array([(j * c, 0), ((j + 1) * c, 0), ((j + 1) * c, L), (j * c, L)]))
        if tampa:
            for q, o in ((0, -1), (S, 1)): f = [q + j for j in range(S)][::o]; F.append(tuple(f)); uv.append(np.array([(r * math.cos(2 * math.pi * j / S), r * math.sin(2 * math.pi * j / S)) for j in range(S)][::o]))
        return s.poli(mat, V, F, uv)
    def torno(s, mat, perfil, c=(0, 0, 0), S=20, fecha=False):
        V = []; F = []; uv = []; n = len(perfil); l = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(perfil), axis=0).T))]
        for r, z in perfil: V += [(c[0] + r * math.cos(t), c[1] + r * math.sin(t), c[2] + z) for t in np.linspace(0, 2 * math.pi, S, False)]
        for i in range(n - 1):
            for j in range(S): k = (j + 1) % S; F.append((i * S + j, i * S + k, (i + 1) * S + k, (i + 1) * S + j)); q = 2 * math.pi * max(p[0] for p in perfil) / S; uv.append(np.array([(j * q, l[i]), ((j + 1) * q, l[i]), ((j + 1) * q, l[i + 1]), (j * q, l[i + 1])]))
        return s.poli(mat, V, F, uv)
    def bola(s, mat, c, r, e=(1, 1, 1), S=12):
        V, F = esfera((0, 0, 0), 1, S, max(6, S * 2 // 3)); return s.poli(mat, V * np.array(e) * r + np.array(c), F, [np.zeros((3, 2))] * len(F))
    def agua_telhado(s, mat, a, b, c, d, esp=.07, uvm=None):
        """placa de telhado pelos 4 cantos (beiral esq., beiral dir., cumeeira dir., cumeeira esq.)"""
        P = np.array([a, b, c, d], float); n = np.cross(P[1] - P[0], P[3] - P[0]); n /= np.linalg.norm(n); n = n if n[2] > 0 else -n; V = np.vstack([P, P - n * esp]); u = (P[1] - P[0]) / np.linalg.norm(P[1] - P[0]); v = np.cross(n, u); q = np.stack([(P - P[0]) @ u, (P - P[0]) @ v], 1); v = 1 if q[2, 1] > 0 else -1; q[:, 1] *= v; F = [(0, 1, 2, 3), (7, 6, 5, 4), (1, 0, 4, 5), (2, 1, 5, 6), (3, 2, 6, 7), (0, 3, 7, 4)]; e = np.array([(0, 0), (1, 0), (1, .07), (0, .07)]); return s.poli(mat, V, F, [q, q[::-1]] + [e] * 4)
    def empena(s, mat, x0, x1, f, z0, z1, esp, eixo='x', xm=None):
        """triângulo de parede sob o telhado; eixo = por onde corre a base"""
        m = (x0 + x1) / 2 if xm is None else xm; T = [(x0, z0), (x1, z0), (m, z1)]; mk = (lambda a, z, o: (a, f + o, z)) if eixo == 'x' else (lambda a, z, o: (f + o, a, z)); V = [mk(a, z, o) for o in (-esp / 2, esp / 2) for a, z in T]; uv3 = np.array(T); return s.poli(mat, V, [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], [uv3, uv3[::-1]] + [np.array([(0, 0), (.1, 0), (.1, 1), (0, 1)])] * 3)
    def janela(s, c, larg, alt, lado='f', luz=True):
        """c = centro no plano da parede; lado = 'f' (frente), 't' (trás), 'e'/'d' (x-/x+)"""
        g = {'f': 0, 't': 180, 'd': -90, 'e': 90}[lado]; a = math.radians(g); cz = np.array(c, float); loc = lambda x, f, z: cz + np.array([x * math.cos(a) - f * math.sin(a), x * math.sin(a) + f * math.cos(a), z]); cx = lambda m, x, f, z, t: s.caixa(m, loc(x, f, z), t, (0, 0, g), base=False)
        cx('janela_luz' if luz else 'vidro', 0, .015, 0, (larg, .03, alt)); q = .075
        for sx in (-1, 1): cx('branco', sx * (larg / 2 + q / 2), .035, 0, (q, .09, alt + 2 * q))
        cx('branco', 0, .035, alt / 2 + q / 2, (larg, .09, q)); cx('branco', 0, .06, -alt / 2 - q / 2, (larg + .26, .16, q)); cx('branco', 0, .038, 0, (.045, .05, alt)); cx('branco', 0, .04, 0, (larg, .05, .05))
        for z in (-.25, .25): cx('branco', 0, .036, z * alt, (larg, .035, .022))
        for x in (-.25, .25): cx('branco', x * larg, .036, 0, (.022, .035, alt))
    def grava(s, pasta, T=1024):
        import bpy
        limpa(); obs = []; mats = {}
        for m in dict.fromkeys(p[0] for p in s.p):
            V = []; F = []; U = []; esc = MATS[m][1] if m in MATS else 1
            for _, v, f, uv in (p for p in s.p if p[0] == m): n = len(V); V += list(v); F += [tuple(i + n for i in q) for q in f]; U += uv
            o = objeto(s.nome + '_' + m, np.array(V), F); l = o.data.uv_layers.new(name='UVMap'); k = 0
            for pl, uv in zip(o.data.polygons, U):
                for li, w in zip(pl.loop_indices, uv): l.data[li].uv = (w[0] / esc, w[1] / esc)
            ativa(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
            o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(38)); o.data.materials.append(mat_de(m, T)); obs.append(o)
        ativa(obs[0], *obs[1:]); bpy.ops.object.join(); obs[0].name = s.nome; exporta(os.path.join(SAIDA, pasta, s.nome + '.glb'), [obs[0]])
def E_R(a):
    i, j, g = a; X = np.array([[1, 0, 0], [0, math.cos(i), -math.sin(i)], [0, math.sin(i), math.cos(i)]]); Y = np.array([[math.cos(j), 0, -math.sin(j)], [0, 1, 0], [math.sin(j), 0, math.cos(j)]]); Z = np.array([[math.cos(g), -math.sin(g), 0], [math.sin(g), math.cos(g), 0], [0, 0, 1]]); return Z @ Y @ X
def mat_de(m, T=1024):
    if m == 'feno':      # palha: fios compridos sobrepostos em várias direções
        T = 512; X, Y = np.meshgrid(np.arange(T) / T, np.arange(T) / T); h = np.zeros((T, T)); 
        for k, g in enumerate((-.35, .1, .4, -.1, .22, -.22)): u = X * math.cos(g) - Y * math.sin(g); v = X * math.sin(g) + Y * math.cos(g); h = np.maximum(h, ruido(np.stack([u * 5, v * 95, 0 * u + k * 9.], -1), 1., k) * (.7 + .3 * ruido(np.stack([u * 3, v * 3, 0 * u + k], -1), 1., k + 9)))
        h = (h - h.min()) / np.ptp(h); c = mix(rgb('#5f4a24'), rgb('#dcc27c'), ss(.25, .85, h)); M = np.ones((T, T), bool); return material(m, imagem('feno_cor', c.astype(np.float32)), imagem('feno_n', normal_de(h.astype(np.float32), M, 5.), True), rug=.95)
    if m in LISO: d = LISO[m]; return material(m, base=rgb(d['base']), rug=d['rug'], metal=d.get('metal', 0), dupla=m.startswith('pano') or m == 'alface')
    from skimage.transform import resize
    import bpy
    tex, _, tinta = MATS[m]
    def le(sf):
        im = bpy.data.images.load(os.path.join(CACHE, 'tex', f'{tex}_{sf}.jpg')); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[..., :3]; bpy.data.images.remove(im); return a if a.shape[0] <= T else resize(a, (T, T), order=1, anti_aliasing=True).astype(np.float32)
    c = le('cor'); c = np.clip(c * rgb(tinta) / max(rgb(tinta).max(), .8) * 1.12, 0, 1); arm = le('arm'); 
    if m == 'metal': arm[..., 2] = np.maximum(arm[..., 2], .7)
    return material(m, imagem(m + '_cor', c), imagem(m + '_n', le('normal'), True), imagem(m + '_orm', arm, True), dupla=False)

# ================================================================ projetos (1 tile = 1,1 m)
D = {}
def projeto(pasta='construcoes', T=1024):
    def w(f): D[f.__name__] = (f, pasta, T); return f
    return w
def texto(o, frase, c, alt, mat='preto', esp=.012):
    import bpy
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = frase; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.size = alt; cu.extrude = esp; cu.resolution_u = 2; t = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(t); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t.evaluated_get(dg)); V = np.array([v.co[:] for v in me.vertices]); F = [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(t)
    o.poli(mat, np.stack([V[:, 0] + c[0], V[:, 2] + c[1], V[:, 1] + c[2]], 1), F, [np.zeros((len(f), 2)) for f in F])
def tabua(o, m, a, b, larg, esp, rot=0): pass

@projeto()
def casa(o):
    """bloco de 7 x 5 tiles (7,7 x 5,5 m): corpo de tijolo com cumeeira leste-oeste, mansarda, ala leste com empena para a frente, varanda com porta vermelha e chaminé (docs/casa_fazenda.jpeg)"""
    x0, x1, f0, f1, H, Z = -3.55, 1.35, -2.45, 1.05, 2.75, .32; cum = 5.35; fm = (f0 + f1) / 2; e = .2
    o.caixa('pedra', ((x0 + x1) / 2, fm, 0), (x1 - x0 + .12, f1 - f0 + .12, Z)); o.caixa('tijolo', ((x0 + x1) / 2, fm, Z), (x1 - x0, f1 - f0, H)); top = Z + H
    for x in (x0 + e / 2, x1 - e / 2): o.empena('tijolo', f0, f1, x, top, cum, e, 'f')
    bz = .32; k = (cum - top) / (f1 - fm); bx0, bx1 = x0 - .32, x1 + .25
    o.agua_telhado('telha', (bx0, f1 + bz, top - k * bz + .06), (bx1, f1 + bz, top - k * bz + .06), (bx1, fm, cum + .06), (bx0, fm, cum + .06), .1); o.agua_telhado('telha', (bx1, f0 - bz, top - k * bz + .06), (bx0, f0 - bz, top - k * bz + .06), (bx0, fm, cum + .06), (bx1, fm, cum + .06), .1); o.caixa('telha', ((bx0 + bx1) / 2, fm, cum + .02), (bx1 - bx0, .22, .1))
    an = math.degrees(math.atan2(cum - top, f1 - fm)); Lr = math.hypot(cum - top + k * bz, f1 - fm + bz)      # tabeiras brancas nas empenas
    for x in (bx0 - .01, bx1 + .01):
        for s in (1, -1): o.caixa('branco', (x, fm + s * (f1 - fm + bz) / 2, (cum + top - k * bz) / 2 - .03), (.05, Lr, .17), (-s * an, 0, 0), base=False)
    for s, f in ((1, f1 + bz), (-1, f0 - bz)): o.caixa('branco', ((bx0 + bx1) / 2, f, top - k * bz - .06), (bx1 - bx0, .05, .14), base=False)
    o.caixa('madeira_cinza', (x0 - .015, fm, top - .1), (.05, f1 - f0 + .04, .16)); a = (x1 + 1.6)
    # ala leste (cumeeira para a frente)
    ax0, ax1, af0, af1, ah, ac = 1.2, 3.55, -2.0, 1.75, 2.45, 4.25; am = (ax0 + ax1) / 2; at = Z + ah; o.caixa('pedra', (am, (af0 + af1) / 2, 0), (ax1 - ax0 + .12, af1 - af0 + .12, Z)); o.caixa('tijolo', (am, (af0 + af1) / 2, Z), (ax1 - ax0, af1 - af0, ah))
    for f in (af0 + e / 2, af1 - e / 2): o.empena('tijolo', ax0, ax1, f, at, ac, e, 'x')
    kk = (ac - at) / (ax1 - am); g0, g1 = af0 - .3, af1 + .3; o.agua_telhado('telha', (ax1 + .3, g1, at - kk * .3 + .06), (ax1 + .3, g0, at - kk * .3 + .06), (am, g0, ac + .06), (am, g1, ac + .06), .1); o.agua_telhado('telha', (ax0 - .3, g0, at - kk * .3 + .06), (ax0 - .3, g1, at - kk * .3 + .06), (am, g1, ac + .06), (am, g0, ac + .06), .1); o.caixa('telha', (am, (g0 + g1) / 2, ac + .02), (.22, g1 - g0, .1))
    aa = math.degrees(math.atan2(ac - at, ax1 - am)); al = math.hypot(ac - at + kk * .3, ax1 - am + .3)
    for s in (1, -1): o.caixa('branco', (am + s * (ax1 - am + .3) / 2, g1 + .01, (ac + at - kk * .3) / 2 - .03), (al, .05, .17), (0, -s * aa, 0), base=False)
    o.caixa('branco', (ax1 + .3, (g0 + g1) / 2, at - kk * .3 - .06), (.05, g1 - g0, .14), base=False)
    # chaminé
    cx, cf = 2.95, af1 + .22; o.caixa('tijolo', (cx, cf, 0), (1.05, .62, 2.0)); o.caixa('telha', (cx, cf + .06, 2.0), (1.1, .56, .06), (28, 0, 0)); o.caixa('tijolo', (cx, cf - .04, 1.9), (.70, .54, 3.6)); o.caixa('tijolo', (cx, cf - .04, 5.45), (.84, .68, .16)); o.caixa('preto', (cx, cf - .04, 5.6), (.44, .3, .03))
    # mansarda
    dx, df = -.45, .45; dz = top + (f1 - df) * k; o.caixa('branco', (dx, df - .35, dz - .35), (1.45, 1.35, 1.35)); o.empena('branco', dx - .725, dx + .725, df + .30, dz + 1.0, dz + 1.62, .06, 'x')
    for s in (1, -1): o.agua_telhado('telha', (dx + s * .95, df + .5, dz + .82), (dx + s * .95, df - 1.25, dz + .82), (dx, df - 1.25, dz + 1.66), (dx, df + .5, dz + 1.66), .07); o.caixa('branco', (dx + s * .475, df + .505, dz + 1.22), (1.27, .05, .12), (0, -s * 41.5, 0), base=False)
    o.janela((dx, df + .325, dz + .42), .95, .82)
    # varanda com porta
    vx0, vx1, vf = -1.75, 1.15, 2.62; o.caixa('madeira_cinza', ((vx0 + vx1) / 2, (f1 + vf) / 2, .16), (vx1 - vx0, vf - f1, .16)); o.caixa('pedra', ((vx0 + vx1) / 2, (f1 + vf) / 2 - .05, 0), (vx1 - vx0 - .2, vf - f1 - .2, .16))
    for i in range(11): o.caixa('madeira', ((vx0 + vx1) / 2, f1 + .075 + i * .143, .32), (vx1 - vx0 + .06, .135, .035))
    for x in (vx0 + .1, -.35, vx1 - .1): o.caixa('madeira', (x, vf - .12, .35), (.14, .14, 2.02)); [o.caixa('madeira', (x + s * .19, vf - .12, 2.18), (.09, .08, .5), (0, -s * 45, 0), base=False) for s in (-1, 1) if vx0 < x + s * .3 < vx1]
    o.caixa('madeira', ((vx0 + vx1) / 2, vf - .12, 2.36), (vx1 - vx0 + .1, .14, .16)); o.agua_telhado('telha', (vx0 - .2, vf + .22, 2.42), (vx1 + .15, vf + .22, 2.42), (vx1 + .15, f1 + .02, 3.25), (vx0 - .2, f1 + .02, 3.25), .09); o.caixa('branco', ((vx0 + vx1) / 2, vf + .23, 2.36), (vx1 - vx0 + .38, .05, .13), base=False)
    for i, (f, z) in enumerate(((vf + .30, .0), (vf + .06, .11))): o.caixa('madeira', (.38, f, z), (1.3, .30, .12 + .05 * i))
    px = .38; o.caixa('porta', (px, f1 + .035, .35), (.92, .07, 2.0)); [o.caixa('porta', (px + x, f1 + .075, z), (.34, .03, h)) for x in (-.21, .21) for z, h in ((.5, .62), (1.25, .35))]; o.caixa('janela_luz', (px, f1 + .078, 1.80), (.70, .03, .38)); [o.caixa('branco', (px + s * .52, f1 + .05, .35), (.11, .11, 2.08)) for s in (-1, 1)]; o.caixa('branco', (px, f1 + .05, 2.38), (1.2, .12, .12)); o.bola('ferro', (px + .36, f1 + .1, 1.3), .035); o.caixa('corda', (px, f1 + .55, .355), (.8, .5, .02))
    # janelas
    o.janela((-2.65, f1, 1.75), .85, 1.15); o.janela((-.85, f1, 1.7), .72, 1.05); o.janela((1.85, af1, 1.7), .72, 1.1); o.janela((am, af1, 3.35), .5, .6)
    for f in (-1.7, .3): o.janela((x0, f, 1.7), .75, 1.15, 'e')
    o.janela((x0, fm, 3.95), .95, 1.05, 'e'); o.janela((ax1, -.6, 1.7), .75, 1.15, 'd'); o.janela((ax1, .7, 1.7), .75, 1.15, 'd')
    for x in (-2.4, .2): o.janela((x, f0, 1.7), .8, 1.15, 't')

@projeto()
def emporio(o):
    """3 x 2 tiles (3,3 x 2,2 m)"""
    W, Dp = 3.2, 2.0
    for x in (-W / 2 + .06, W / 2 - .06): o.caixa('madeira', (x, Dp / 2 - .1, 0), (.12, .12, 2.35)); o.caixa('madeira', (x, -Dp / 2 + .1, 0), (.12, .12, 2.75))
    o.caixa('tabuado', (0, -Dp / 2 + .08, 0), (W - .1, .07, 2.6)); [o.caixa('tabuado', (x, -.1, 0), (.06, Dp - .4, 1.0)) for x in (-W / 2 + .06, W / 2 - .06)]; o.caixa('madeira', (0, .5, .92), (W + .1, .62, .06)); o.caixa('tabuado', (0, .74, 0), (W - .15, .05, .92)); o.caixa('madeira', (0, -.6, 1.45), (W - .3, .32, .04))
    n = 9; L = (W + .4) / n
    for i in range(n):
        x = -W / 2 - .2 + (i + .5) * L; m = 'pano_v' if i % 2 == 0 else 'pano_b'; o.agua_telhado(m, (x - L / 2, 1.45, 2.12), (x + L / 2, 1.45, 2.12), (x + L / 2, -1.0, 2.85), (x - L / 2, -1.0, 2.85), .015)
        V = []; F = []; N = 6
        for j in range(N + 1): t = j / N; V += [(x - L / 2 + t * L, 1.455, 2.12), (x - L / 2 + t * L, 1.46, 1.93 - .09 * math.sin(math.pi * t))]
        for j in range(N): F.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2))
        o.poli(m, V, F, [np.zeros((4, 2))] * N)
    r = o.r
    for i, m in enumerate(('cenoura', 'tomate', 'limao')):
        cx = -1.0 + i * 1.0; o.caixa('madeira', (cx, .52, .98), (.86, .5, .03)); [o.caixa('madeira', (cx, .52 + s * .25, .98), (.88, .03, .17)) for s in (-1, 1)]; [o.caixa('madeira', (cx + s * .43, .52, .98), (.03, .5, .17)) for s in (-1, 1)]
        for a in range(6):
            for b in range(4): o.bola(m, (cx - .33 + a * .13 + r.uniform(-.02, .02), .36 + b * .115 + r.uniform(-.02, .02), 1.10 + r.uniform(0, .04)), .062, S=9)
    for i, m in enumerate(('tomate', 'limao', 'alface', 'laranja', 'tomate', 'limao', 'alface')): o.bola(m, (-1.2 + i * .4, -.6, 1.56), .07, S=9)
    o.caixa('madeira', (0, 1.32, 2.5), (1.9, .06, .42)); texto(o, 'EMPÓRIO', (0, 1.36, 2.70), .30); [o.caixa('madeira', (x, 1.25, 2.1), (.05, .05, .5)) for x in (-.7, .7)]
@projeto()
def placa(o):
    for x in (-1.15, 1.15): o.caixa('madeira', (x, 0, 0), (.14, .14, 1.55))
    for i in range(4): o.caixa('madeira', (0, .09, .55 + i * .235), (3.0, .06, .225))
    for z in (.5, 1.49): o.caixa('madeira_verm', (0, .11, z), (3.1, .08, .07))
    for x in (-1.52, 1.52): o.caixa('madeira_verm', (x, .11, .5), (.07, .08, 1.06))
    texto(o, 'FAZENDA LAS', (0, .125, 1.02), .40)
@projeto()
def caixa_vendas(o):
    W, F_, H = 1.9, .85, .72
    for f in (-F_ / 2, F_ / 2): [o.caixa('madeira', (0, f, .05 + i * .165), (W, .04, .158)) for i in range(4)]
    for x in (-W / 2, W / 2): [o.caixa('madeira', (x, 0, .05 + i * .165), (.04, F_, .158)) for i in range(4)]; [o.caixa('zinco', (x * 1.01, f * 1.03, 0), (.09, .06, H)) for f in (-F_ / 2, F_ / 2)]
    o.caixa('madeira', (0, 0, .08), (W - .05, F_ - .05, .03)); o.caixa('madeira', (0, -F_ / 2 - .16, H + .34), (W + .04, F_ + .04, .05), (68, 0, 0), base=False); o.caixa('pano_b', (0, F_ / 2 + .03, .27), (.95, .02, .32)); texto(o, 'VENDAS', (0, F_ / 2 + .045, .43), .22)
    for i in range(9): o.bola(('cenoura', 'tomate', 'limao')[i % 3], (-.7 + i * .17, o.r.uniform(-.2, .2), .60), .08, S=9)
@projeto()
def poco(o):
    R = .82; o.torno('pedra', [(R, 0), (R, .72), (R + .05, .74), (R + .05, .84), (R - .20, .84), (R - .20, .1)], S=28); o.torno('agua', [(R - .19, .42), (0.001, .42)], S=28)
    for x in (-.78, .78): o.caixa('madeira', (x, 0, .1), (.13, .13, 2.15))
    for s in (1, -1): o.agua_telhado('telha_verm', (-1.15, s * .85, 2.0), (1.15, s * .85, 2.0), (1.15, 0, 2.62), (-1.15, 0, 2.62), .07)
    for x in (-.78, .78): o.empena('madeira', -.62, .62, x, 2.1, 2.52, .06, 'f')
    o.tubo('madeira', (-.85, 0, 1.75), (.85, 0, 1.75), .065); o.tubo('ferro', (.85, 0, 1.75), (1.0, 0, 1.75), .015); o.tubo('ferro', (1.0, 0, 1.75), (1.0, 0, 1.5), .015); o.tubo('corda', (0, .05, 1.72), (0, .05, 1.28), .014, S=6); o.torno('madeira', [(.001, 0), (.11, 0), (.14, .24), (.12, .24), (.10, .03)], (0, .05, .98), 14); [o.torno('ferro', [(.118, 0), (.120, .02)], (0, .05, 1.0 + z), 14) for z in (.02, .16)]
@projeto()
def galinheiro(o):
    W, Dp, H = 1.75, 1.45, 1.1; o.caixa('tabuado', (0, 0, .28), (W, Dp, H)); [o.caixa('madeira', (x, f, 0), (.1, .1, .3 + H)) for x in (-W / 2, W / 2) for f in (-Dp / 2, Dp / 2)]
    for f in (-Dp / 2 + .03, Dp / 2 - .03): o.empena('tabuado', -W / 2, W / 2, f, .28 + H, 2.15, .06, 'x')
    for s in (1, -1): o.agua_telhado('telha_verm', (s * 1.18, .95, 1.20), (s * 1.18, -.95, 1.20), (0, -.95, 2.24), (0, .95, 2.24), .06); o.caixa('branco', (s * .59, .955, 1.69), (1.56, .04, .1), (0, -s * 41.4, 0), base=False)
    o.caixa('preto', (0, Dp / 2 + .005, .32), (.42, .02, .5)); o.torno('preto', [(.21, 0), (.001, .001)], (0, 0, 0), 16); o.p.pop(); [o.caixa('branco', (s * .24, Dp / 2 + .02, .30), (.06, .05, .56)) for s in (-1, 1)]; o.caixa('branco', (0, Dp / 2 + .02, .84), (.54, .05, .07)); o.caixa('madeira', (0, Dp / 2 + .42, .16), (.42, .95, .035), (-19, 0, 0), base=False); [o.caixa('madeira', (0, Dp / 2 + .15 + i * .15, .265 - i * .052), (.42, .03, .025)) for i in range(6)]
    o.janela((.55, Dp / 2, .95), .3, .28); 
@projeto()
def cerca_madeira(o):
    """um módulo = 1 tile (1,1 m) ao longo de x, com o mourão na ponta esquerda"""
    o.caixa('madeira', (-.55, 0, 0), (.13, .13, 1.18)); [o.caixa('madeira', (0, .07, z), (1.12, .04, .13), (0, r, 0), base=False) for z, r in ((.38, .7), (.70, -.6), (1.0, .4))]
@projeto()
def cerca_arame(o):
    o.tubo('tronco', (-.55, 0, 0), (-.55, 0, 1.12), .055, .048); [o.tubo('arame', (-.55, .05, z), (.55, .05, z), .0045, S=5, tampa=False) for z in (.3, .55, .8, 1.02)]
    for z in (.3, .55, .8, 1.02): [o.tubo('arame', (x, .035, z - .02), (x + .015, .065, z + .02), .003, S=4) for x in np.arange(-.45, .5, .15)]
@projeto()
def cerca_estacas(o):
    for i in range(6): x = -.46 + i * .183; h = .82 + o.r.uniform(-.03, .03); o.caixa('madeira_cinza', (x, .03, .04), (.115, .028, h)); o.empena('madeira_cinza', x - .0575, x + .0575, .03, .04 + h, .11 + h, .028, 'x')
    [o.caixa('madeira', (0, 0, z), (1.1, .04, .07)) for z in (.24, .66)]; o.caixa('madeira', (-.55, -.01, 0), (.09, .09, .95))
@projeto()
def portao(o):
    """2 tiles ao longo de x; a folha é um nó separável no jogo (gire em torno do mourão esquerdo)"""
    [o.caixa('madeira', (x, 0, 0), (.15, .15, 1.35)) for x in (-1.1, 1.1)]; [o.caixa('madeira_cinza', (0, .05, .22 + i * .2), (2.0, .035, .12)) for i in range(5)]; [o.caixa('madeira_cinza', (x, .08, .2), (.11, .035, .98)) for x in (-.95, 0, .95)]; [o.caixa('madeira_cinza', (s * .475, .085, .68), (1.28, .03, .1), (0, s * 42, 0), base=False) for s in (-1, 1)]
@projeto()
def doca(o):
    """4 x 1 tiles ao longo de x; a ponta oeste (x-) apoia em terra"""
    for i in range(26): o.caixa('madeira_cinza', (-2.12 + i * .17, 0, .22 + o.r.uniform(-.006, .006)), (.158, 1.12 + o.r.uniform(-.03, .03), .045))
    [o.caixa('madeira', (0, f, .08), (4.35, .1, .14)) for f in (-.42, .42)]
    for x in (-.1, 1.05, 2.12):
        for f in (-.56, .56): o.tubo('tronco', (x, f, -1.0), (x, f, .72 if x > 1 else .42), .075, .068, 12); [o.torno('corda', [(.078, z), (.095, z + .015), (.078, z + .03)], (x, f, .42 if x > 1 else .2), 12) for z in (0, .03, .06)]
@projeto()
def ponte_vau(o):
    r = o.r
    for i in range(5): o.poli('pedra', *(lambda V, F: (V * np.array([1, .8, .22]) * r.uniform(.24, .33) + np.array([-.02 + r.uniform(-.1, .1), -.9 + i * .45, .02]), F, [np.zeros((3, 2))] * len(F)))(*esfera((0, 0, 0), 1, 10, 6)))
@projeto()
def oficina(o):
    """3 x 2 tiles: bancada com roca de fiar, pele esticada e novelos"""
    o.caixa('madeira', (0, 0, .82), (2.7, 1.15, .07)); [o.caixa('madeira', (x, f, 0), (.13, .13, .82)) for x in (-1.25, 1.25) for f in (-.48, .48)]; o.caixa('madeira', (0, 0, .25), (2.4, .9, .04)); [o.caixa('madeira', (0, f, .68), (2.4, .05, .12)) for f in (-.48, .48)]
    cx, cz = -.45, 1.28; N = 20      # roca
    for i in range(N): a, b = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N; o.tubo('cabo', (cx + .32 * math.cos(a), 0, cz + .32 * math.sin(a)), (cx + .32 * math.cos(b), 0, cz + .32 * math.sin(b)), .02, S=6, tampa=False)
    for i in range(8): a = math.pi * i / 4; o.tubo('cabo', (cx, 0, cz), (cx + .31 * math.cos(a), 0, cz + .31 * math.sin(a)), .010, S=5)
    o.tubo('cabo', (cx, -.06, cz), (cx, .06, cz), .04); [o.caixa('cabo', (cx, f, .89), (.05, .03, .42)) for f in (-.07, .07)]; o.caixa('cabo', (cx + .15, 0, .89), (.9, .16, .04)); o.caixa('cabo', (cx + .52, 0, .92), (.04, .04, .35))
    [o.bola('la', (.35 + (i % 3) * .19, .15 + (i // 3) * .2, .97), .095) for i in range(5)]; [o.bola('limao', (-.8 + i * .2, .1, .36), .08) for i in range(3)]
    [o.caixa('madeira', (1.75 + x, .35, 0), (.06, .06, 1.35), (-10, 0, 0)) for x in (-.42, .42)]; [o.caixa('madeira', (1.75, .35 + .17 * z, z), (.9, .05, .05)) for z in (.2, 1.2)]
    A = [(math.cos(t) * (.30 + .06 * math.cos(4 * t)), math.sin(t) * (.40 + .07 * math.cos(4 * t))) for t in np.linspace(0, 2 * math.pi, 28, False)]; o.poli('pele', [(1.75 + a, .39 + .17 * (b + .7) + e, .72 + b) for e in (-.006, .006) for a, b in A], [tuple(range(28)), tuple(range(55, 27, -1))] + [(i, (i + 1) % 28, (i + 1) % 28 + 28, i + 28) for i in range(28)], [np.zeros((28, 2))] * 2 + [np.zeros((4, 2))] * 28)
@projeto()
def coelheira(o):
    [o.caixa('madeira', (x, f, 0), (.08, .08, 1.15)) for x in (-.85, .85) for f in (-.38, .38)]; o.caixa('madeira', (0, 0, .42), (1.75, .8, .04)); o.caixa('tabuado', (0, -.38, .45), (1.7, .04, .68)); [o.caixa('tabuado', (x, 0, .45), (.04, .78, .68)) for x in (-.85, .85)]; o.caixa('tabuado', (-.45, .38, .45), (.8, .04, .68)); o.agua_telhado('madeira_cinza', (-1.02, .6, 1.12), (1.02, .6, 1.12), (1.02, -.55, 1.34), (-1.02, -.55, 1.34), .05)
    [o.caixa('madeira', (x, .4, .47), (.06, .04, .66)) for x in (-.02, .82)]; [o.caixa('madeira', (.4, .4, z), (.8, .04, .06)) for z in (.47, 1.07)]; [o.tubo('arame', (.02 + i * .065, .4, .5), (.02 + i * .065, .4, 1.1), .003, S=4, tampa=False) for i in range(12)]; [o.tubo('arame', (.0, .4, .52 + i * .07), (.8, .4, .52 + i * .07), .003, S=4, tampa=False) for i in range(8)]; o.caixa('grao', (0, 0, .46), (1.6, .7, .05))
@projeto('objetos', 512)
def cocho_agua(o): cocho(o, 'zinco', 'agua')
@projeto('objetos', 512)
def cocho_racao(o): cocho(o, 'madeira', 'grao')
def cocho(o, m, c):
    W, F_, H = 1.9, .62, .42; o.caixa(m, (0, 0, .12), (W, F_ - .1, .04)); [o.caixa(m, (0, s * (F_ / 2 - .03), .12), (W, .04, H), (-s * 10, 0, 0)) for s in (-1, 1)]; [o.caixa(m, (x, 0, .12), (.04, F_ - .02, H)) for x in (-W / 2, W / 2)]; o.caixa(c, (0, 0, .15), (W - .06, F_ - .08, H - .16)); [o.caixa('madeira', (x, 0, 0), (.09, F_ + .06, .13)) for x in (-.7, .7)]
@projeto('objetos', 512)
def comedouro_porco(o): o.torno('zinco', [(.001, .02), (.24, .02), (.33, .55), (.35, .56), (.32, .56), (.30, .5)], S=22); o.torno('pele', [(.30, .49), (.15, .52), (.001, .53)], S=22)
@projeto('objetos', 512)
def sal(o): o.caixa('madeira', (0, 0, 0), (.5, .5, .07)); o.caixa('sal', (0, 0, .07), (.30, .30, .26)); o.caixa('sal', (0, 0, .32), (.24, .24, .06))
@projeto('objetos', 512)
def tigela(o): o.torno('zinco', [(.001, .015), (.15, .015), (.17, .0), (.14, .11), (.13, .115), (.12, .06)], S=22); o.torno('grao', [(.125, .075), (.06, .09), (.001, .092)], S=22)
@projeto('objetos', 512)
def bebedouro(o): o.caixa('madeira', (0, 0, 0), (.08, .08, .7)); o.torno('vidro', [(.001, .28), (.055, .28), (.055, .55), (.02, .6), (.001, .6)], (0, .1, 0), 14); o.torno('plast_v', [(.001, .2), (.08, .2), (.10, .25), (.08, .25), (.06, .22)], (0, .1, 0), 16); o.torno('arame', [(.057, .4), (.06, .41), (.057, .42)], (0, .1, 0), 14)
@projeto('objetos', 512)
def tosquia(o): [o.caixa('madeira', (-1.0 + i * .182, 0, .08), (.175, 1.5, .04)) for i in range(12)]; [o.caixa('madeira', (0, f, 0), (2.1, .1, .08)) for f in (-.55, .55)]; o.caixa('zinco', (0, 0, .12), (1.1, .75, .03)); [o.caixa('zinco', (0, s * .37, .12), (1.1, .03, .08)) for s in (-1, 1)]
@projeto('objetos', 512)
def forcado(o): o.tubo('cabo', (0, 0, .30), (0, 0, 1.45), .017, .015); o.tubo('aco', (0, 0, .24), (0, 0, .34), .02); o.tubo('aco', (-.085, 0, .24), (.085, 0, .24), .010); [(o.tubo('aco', (x, 0, .24), (x, .02, .10), .0065, .006, 6), o.tubo('aco', (x, .02, .10), (x, .05, -.02), .006, .001, 6)) for x in (-.085, -.028, .028, .085)]
@projeto('objetos', 512)
def picareta(o):
    o.tubo('cabo', (0, 0, 0), (0, 0, .92), .016, .021); P = [(-.30, .80, .004), (-.18, .86, .016), (0, .885, .024), (.18, .86, .018), (.30, .80, .010)]; [o.tubo('aco', (a[0], 0, a[1]), (b[0], 0, b[1]), a[2], b[2], 8) for a, b in zip(P[:-1], P[1:])]; o.caixa('aco', (0, 0, .84), (.07, .055, .09))
def vara(o, m): L = 2.2; o.tubo('cortica', (0, 0, 0), (0, 0, .34), .014, .012); o.tubo('preto', (0, 0, .34), (0, 0, L), .006, .0015, 7); [o.torno('aco', [(.010, z), (.012, z + .004), (.010, z + .008)], (0, .012, 0), 10) for z in (.75, 1.15, 1.5, 1.8, 2.05, 2.18)]; o.tubo(m, (-.022, .05, .24), (.022, .05, .24), .034, S=16); o.tubo('aco', (0, .012, .24), (0, .05, .24), .008); o.tubo('aco', (.022, .05, .24), (.05, .05, .27), .004); o.bola('preto', (.055, .05, .272), .010, S=8)
@projeto('objetos', 512)
def vara_spinning(o): vara(o, 'aco')
@projeto('objetos', 512)
def vara_fly(o): vara(o, 'verde')
@projeto('objetos', 512)
def boia(o): o.bola('plast_v', (0, 0, .012), .028); o.bola('branco', (0, 0, -.004), .0275); o.tubo('branco', (0, 0, .03), (0, 0, .075), .004)
@projeto('objetos', 512)
def saco_sementes(o):
    V, F = esfera((0, 0, 0), 1, 20, 14); V = np.sign(V) * np.abs(V) ** np.array([.55, .7, .8]) * [.13, .075, .19] + [0, 0, .19]; V[:, 1] *= 1 - .75 * ss(.27, .37, V[:, 2]); V += .006 * (np.stack([ruido(V, 22, k) for k in range(3)], 1) - .5); o.poli('papel', V, F, [np.zeros((3, 2))] * len(F)); o.caixa('branco', (0, .073, .12), (.12, .004, .1))
@projeto('objetos', 512)
def balde_leite(o): o.torno('zinco', [(.001, .01), (.11, .01), (.145, .29), (.152, .295), (.140, .29), (.135, .25)], S=22); o.torno('branco', [(.136, .245), (.001, .245)], S=22); A = [(.148 * math.cos(t), 0, .285 + .15 * math.sin(t)) for t in np.linspace(0, math.pi, 13)]; [o.tubo('aco', a, b, .004, S=5) for a, b in zip(A[:-1], A[1:])]
@projeto('objetos', 512)
def la_bruta(o):
    r = o.r
    for i in range(13): a = i * 2.4; q = .3 * math.sqrt(i / 13); o.bola('la', (q * math.cos(a), q * math.sin(a), .13 + .22 * (1 - q / .3)), r.uniform(.13, .17), S=22)
    for i, (m, V, F, uv) in enumerate(o.p): c = V.mean(0); d = V - c; o.p[i] = (m, c + d * (.70 + .60 * fbm(V, 17, 3)[:, None]), F, uv)
@projeto('objetos', 512)
def canteiro_alface(o):
    o.caixa('terra', (0, 0, 0), (1.9, .85, .12)); [o.caixa('madeira', (0, s * .45, 0), (2.0, .05, .17)) for s in (-1, 1)]; [o.caixa('madeira', (s * .98, 0, 0), (.05, .9, .17)) for s in (-1, 1)]; r = o.r
    for i in range(4):
        c = np.array([-.7 + i * .47, r.uniform(-.06, .06), .13])
        for k in range(16):
            a = k * 2.4; q = .04 + .011 * k; h = .20 - .008 * k; V = []; F = []
            for u in range(5):
                for v in range(5): s_, t_ = u / 4, v / 4 - .5; w = .17 * math.sin(math.pi * (.18 + .75 * s_)); d = q * .3 + s_ * (q + .05); z = s_ * h * (1.2 - .5 * s_) + .02 * math.sin(9 * t_ + k) * s_ + .05 * abs(t_) * s_; V.append(c + [math.cos(a) * d - math.sin(a) * t_ * w, math.sin(a) * d + math.cos(a) * t_ * w, z])
            for u in range(4):
                for v in range(4): n = u * 5 + v; F.append((n, n + 1, n + 6, n + 5))
            o.poli('alface', V, F, [np.zeros((4, 2))] * 16)
@projeto('objetos', 512)
def fardo_feno(o): o.caixa('feno', (0, 0, 0), (1.0, .5, .42)); [o.caixa('corda', (x, 0, -.004), (.018, .512, .428)) for x in (-.25, .25)]; r = o.r; [o.caixa('feno', (r.uniform(-.55, .55), r.uniform(-.3, .3), 0), (.25, .012, .008), (0, 0, r.uniform(0, 180))) for _ in range(14)]
@projeto('objetos', 512)
def rolo_feno(o):
    R, L = .62, 1.1; S = 28; V = [(x, R * math.cos(a), R + R * math.sin(a)) for x in (-L / 2, L / 2) for a in np.linspace(0, 2 * math.pi, S, False)]; F = [(i, (i + 1) % S, (i + 1) % S + S, i + S) for i in range(S)]; q = 2 * math.pi * R / S; o.poli('feno', V, F, [np.array([(i * q, 0), ((i + 1) * q, 0), ((i + 1) * q, L), (i * q, L)]) for i in range(S)])
    for s in (-1, 1):
        for k in range(6): r0, r1 = R * k / 6, R * (k + 1) / 6; e = .012 * (k % 2); A = np.linspace(0, 2 * math.pi, S, False); V = [(s * (L / 2 + e), r * math.cos(a), R + r * math.sin(a)) for r in (r0 + 1e-3, r1) for a in A]; o.poli('feno', V, [(i, (i + 1) % S, (i + 1) % S + S, i + S) for i in range(S)], [np.array([(i * .1, r0), (i * .1 + .1, r0), (i * .1 + .1, r1), (i * .1, r1)]) for i in range(S)])
@projeto('objetos', 512)
def ninho_galinha(o): o.caixa('madeira', (0, 0, 0), (.55, .45, .06)); o.torno('feno', [(.06, .08), (.15, .09), (.21, .17), (.23, .06)], S=16); [o.bola('ovo', (x, f, .13), .032, (1, 1.3, 1)) for x, f in ((-.04, .02), (.05, .03), (.0, -.05))]
@projeto('natureza', 512)
def ninho_jacare(o): o.torno('feno', [(.001, .20), (.16, .21), (.26, .30), (.42, .22), (.58, .0)], S=20); [o.bola('ovo', (.11 * math.cos(a), .11 * math.sin(a), .23), .040, (1, 1.45, 1)) for a in (0, 1.4, 2.7, 4.0, 5.2)]
@projeto('natureza', 512)
def toca_coelho(o):
    V, F = esfera((0, 0, 0), 1, 26, 14); V = V * [.62, .55, .40]; V = V[:, :] * (1 + .5 * (fbm(V, 5, 4) - .5))[:, None]; V[:, 2] = np.maximum(V[:, 2], -.02); o.poli('terra_solta', V, F, [V[list(f)][:, :2] * 1.2 + V[list(f)][:, 2:] * .6 for f in F]); V, F = esfera((0, 0, 0), 1, 18, 10); o.poli('furo', V * [.17, .035, .15] + [0, .535, .13], F, [np.zeros((3, 2))] * len(F)); r = o.r; [o.bola('terra', (r.uniform(-.4, .4), r.uniform(.5, .8), .01), r.uniform(.03, .07), (1, 1, .6)) for _ in range(12)]
MATS['terra_solta'] = ('park_dirt', .9, '#a5876a'); LISO['furo'] = dict(base='#0b0806', rug=1.); LISO['ovo'] = dict(base='#e4d3b8', rug=.5)
if __name__ == '__main__':
    import bpy
    for n in (sys.argv[1:] or list(D)): f, p, T = D[n]; limpa(); o = Obra(n); f(o); o.grava(p, T)
