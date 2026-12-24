#!/usr/bin/env python
"""Aves (galinha, harpia e os pássaros da mata), peixes e insetos em 3D.   uso: python tools/3d/aves.py [harpia galinha perca ...]
Ave = corpo SDF pintado + asa FECHADA (nó `asa_fechada`) + asa ABERTA feita de penas soltas (nó `asa_aberta`). O jogo mostra uma OU outra, conforme `asas_abertas` do JSON (lista de clipes em que a aberta aparece)."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import *
T_ = Tubo; E_ = Elipse
def fita(P, W, lado, cima, S=2):
    """pena: tira com nervura em V, ponta redonda; UV: u = largura, v = comprimento"""
    P = np.asarray(P, float); n = len(P); V = []; U = []; F = []
    for i in range(n):
        for j in (-1, 0, 1): V.append(P[i] + lado * W[i] * j - cima * W[i] * .12 * abs(j)); U.append(((j + 1) / 2, i / (n - 1)))
    for i in range(n - 1): a = i * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    return V, F, U
class Penas:
    def __init__(s): s.V = []; s.F = []; s.U = []; s.o = []
    def poe(s, vfu, osso, tom=0):
        """tom 0..3 = coluna do atlas de penas"""
        V, F, U = vfu; n = len(s.V); s.V += list(V); s.F += [tuple(i + n for i in f) for f in F]; s.U += [((tom + .06 + .88 * u) / 4, .01 + .98 * v) for u, v in U]; s.o += [osso] * len(V)
def atlas_penas(cs, T=512):
    """4 penas lado a lado (rêmige, secundária, cobertura, cauda), com raque clara, barbas e ponta/barras"""
    x = (np.arange(T) + .5) / T; X, Y = np.meshgrid(x, x); im = np.zeros((T, T, 3), np.float32)
    for k in range(4):
        m = (X * 4).astype(int) == k; u = (X * 4 - k)[m] * 2 - 1; v = Y[m]; c0, c1, barra = cs[k]; q = np.stack([(v - np.abs(u) * .25) * 60, u * 2, np.full_like(u, k * 7.)], -1); b = ruido(q, 1.) ; c = mix(rgb(c0), rgb(c1), ss(.72, .92, v)) * (.80 + .35 * b)[..., None]
        if barra: c = mix(c, rgb(barra), .75 * ss(.55, .75, np.sin(v * 26)))
        c *= (1 - .35 * ss(.75, 1., np.abs(u)))[..., None]; c = mix(c, c * 1.5 + .05, .6 * np.exp(-(u / .07) ** 2)); im[m] = c
    return im
# forma: unidade = altura até o topo da cabeça ~1 (perna incluída); depois escala por `alt`
A = {
 'harpia': dict(alt=.95, tilt=.95, cab=(.24, .905, .098), corpo=1.10, perna=.030, bico=(.10, .052, 1), cauda=(.42, .055, 7), asa=(1.02, .40), dorso='#2b3038', ventre='#e6e2d8', cabeca='#a9acad', garganta='#c4c5c2', asac='#262b34', asa2='#5b616b', barra='#747a83', caudac='#2a2f38', bicoc='#2b2b2e', pata='#d9a21c', iris='#c98f22', colar='#22262d', crista=1, tris=4200),
 'galinha': dict(alt=.42, tilt=.25, cab=(.36, .90, .088), corpo=1.42, perna=.022, bico=(.075, .034, 0), cauda=(.30, .055, 9), asa=(.52, .30), dorso='#e6ddca', ventre='#efe8da', cabeca='#e9e0ce', garganta='#e9e0ce', asac='#ddd2bc', asa2='#efe6d6', caudac='#d5c8ae', bicoc='#d79a32', pata='#d9982f', iris='#b3541c', galo=1, tris=3400),
 'tucano': dict(alt=.42, tilt=.75, cab=(.26, .885, .118), corpo=1.0, perna=.020, bico=(.46, .115, 2), cauda=(.36, .05, 6), asa=(.62, .30), dorso='#17171a', ventre='#17171a', cabeca='#17171a', garganta='#f5f0e4', asac='#141417', asa2='#1d1d22', caudac='#141417', bicoc='#e8791a', ponta='#17120f', pata='#5d7f9b', iris='#2b2320', anel='#e2762b', tris=3000),
 'arara_azul': dict(alt=.50, tilt=.95, cab=(.21, .885, .125), corpo=.95, perna=.024, bico=(.13, .15, 1), cauda=(.95, .042, 7), asa=(.86, .30), dorso='#1f38a8', ventre='#2643bb', cabeca='#2643bb', garganta='#2643bb', asac='#1b2f95', asa2='#2a48c0', caudac='#1b2f95', bicoc='#222226', pata='#4a4448', iris='#1c1512', anel='#e9bd1c', face='#e9bd1c', tris=3000),
 'arara_vermelha': dict(alt=.50, tilt=.95, cab=(.21, .885, .125), corpo=.95, perna=.024, bico=(.13, .15, 1), cauda=(.95, .042, 7), asa=(.86, .30), dorso='#b81e14', ventre='#c4261a', cabeca='#c4261a', garganta='#c4261a', asac='#2466b8', asa2='#3f8a3a', caudac='#b52015', caudap='#2466b8', bicoc='#e6dcc2', ponta='#2a2428', pata='#6a5a58', iris='#e6dfa0', anel='#efe8dc', face='#efe8dc', tris=3000)}
_p = dict(tilt=.70, cab=(.24, .875, .128), corpo=.98, perna=.012, cauda=(.42, .042, 7), asa=(.62, .28), iris='#1a100c', tris=2200)
A.update({
 'bem_te_vi': dict(_p, alt=.21, bico=(.15, .046, 0), dorso='#6f5133', ventre='#e6bf22', cabeca='#151313', garganta='#f4f2ea', asac='#5b412a', asa2='#8a6a45', caudac='#5b412a', bicoc='#1b1818', pata='#2a2626', sobr='#f6f4ee'),
 'sabia': dict(_p, alt=.23, bico=(.12, .040, 0), dorso='#6f5743', ventre='#c4692a', cabeca='#655040', garganta='#d8cdbd', asac='#5f4a3b', asa2='#7a614e', caudac='#5a4637', bicoc='#d9a22a', pata='#a08050', anel='#d9a22a'),
 'sanhaco': dict(_p, alt=.17, bico=(.095, .044, 0), dorso='#7f96ad', ventre='#a5b3c0', cabeca='#8ea2b6', garganta='#a5b3c0', asac='#4e7aa3', asa2='#6d95b8', caudac='#4e7aa3', bicoc='#3b3e45', pata='#33363c'),
 'tie': dict(_p, alt=.18, bico=(.10, .046, 0), dorso='#b01420', ventre='#c01a26', cabeca='#b81622', garganta='#c01a26', asac='#241013', asa2='#3a161b', caudac='#241013', bicoc='#d5d2c8', pata='#3a3030'),
 'martim_pescador': dict(_p, alt=.34, cab=(.24, .865, .142), bico=(.30, .062, 0), dorso='#4a7088', ventre='#b3602a', cabeca='#4a7088', garganta='#f1eee4', asac='#3b5f78', asa2='#5d859e', barra='#dfe4e4', caudac='#3b5f78', bicoc='#1f1f23', pata='#3a3030', colarb='#f1eee4', crista=.5)})
def rot(p, a, c=(0, -.02, .56)):
    """gira no plano f-z (a > 0 levanta a frente) em torno do centro do corpo"""
    p = np.asarray(p, float) - c; return np.stack([p[..., 0], p[..., 1] * math.cos(a) - p[..., 2] * math.sin(a), p[..., 1] * math.sin(a) + p[..., 2] * math.cos(a)], -1) + c
def ave(nome):
    import bpy
    from mathutils import Quaternion
    d = A[nome]; limpa(); a = d['tilt']; k = d['corpo']; C = np.array([0, -.02, .56]); hf, hz, hr = d['cab']; lb, hb, gancho = d['bico']; olho = np.array([hr * .80, hf + hr * .40, hz + hr * .18]); ro = hr * (.20 if lb < .4 else .17)
    F = Forma(); eixo = [(-.34, .02, .055), (-.22, .01, .115), (-.05, 0, .155), (.10, 0, .150), (.22, .02, .105)]; P = rot([(0, C[1] + f, C[2] + z) for f, z, _ in eixo], a); F.add(T_([(0, p[1], p[2], r * k, r * k * .92) for p, (_, _, r) in zip(P, eixo)], .05, 'corpo'))
    F.add(T_([(0, *P[3][1:], .125 * k ** .5, .12 * k ** .5), (0, (P[3][1] + hf) / 2, (P[3][2] + hz) / 2, hr * 1.05, hr * 1.0), (0, hf, hz, hr * .92, hr * .90)], .09, 'pescoco'), E_((0, hf, hz), (hr * .96, hr * 1.10, hr), k=.03, nome='cabeca'))
    qx, qf = .075 * k, .02
    F.add(E_((qx, qf - .02, .40), (.058 * k, .085 * k, .13), (12, 0, 0), .06, 'coxa'), par=True)
    if d.get('galo'): [F.add(E_((0, hf - hr * .35 + i * hr * .42, hz + hr * (1.10 - .10 * abs(i - 1.4))), (.012, .028, .045), k=.012, nome='crista')) for i in range(4)]; F.add(E_((.022, hf + hr * .72, hz - hr * .85), (.014, .024, .048), k=.008, nome='crista'), par=True)
    dv = (olho - [0, hf, hz]) / np.linalg.norm(olho - [0, hf, hz]); g = np.linspace(.4, 1.8, 400) * hr; g = g[np.argmax(F.sdf(np.array([0, hf, hz]) + g[:, None] * dv) > -ro * .28)]; olho = np.array([0, hf, hz]) + dv * g      # olho encaixado na superfície (1/3 para fora)
    V, Fc = F.malha(150); o = objeto('corpo', V, Fc); reduz(o, d['tris']); Vb = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); Fb = [tuple(p.vertices) for p in o.data.polygons]; bpy.data.objects.remove(o); partes = [(Vb, Fb)]; rotulo = ['corpo']
    def tubo(p, S=8):
        p = suave(p, 4); Vv = []; Ff = []; t = np.gradient(p[:, :3], axis=0)
        for i, q in enumerate(p): e = np.array([1., 0, 0]); w = np.cross(t[i], e); w /= np.linalg.norm(w) + 1e-9; [Vv.append(q[:3] + e * q[4] * math.cos(g) + w * q[3] * math.sin(g)) for g in np.linspace(0, 2 * math.pi, S, False)]
        for i in range(len(p) - 1): Ff += [(i * S + j, i * S + (j + 1) % S, (i + 1) * S + (j + 1) % S, (i + 1) * S + j) for j in range(S)]
        n = len(Vv); return np.array(Vv), Ff + [tuple(range(S))[::-1], tuple(range(n - S, n))]
    b0 = np.array([0, hf + hr * .80, hz - hr * .05]); L = lb
    if gancho == 1: sup = [(0, *b0[1:], hb * .55, hb * .42), (0, b0[1] + L * .45, b0[2] + hb * .12, hb * .46, hb * .34), (0, b0[1] + L * .85, b0[2] - hb * .20, hb * .26, hb * .20), (0, b0[1] + L * .92, b0[2] - hb * .85, .006, .006)]; inf = [(0, b0[1], b0[2] - hb * .45, hb * .28, hb * .32), (0, b0[1] + L * .5, b0[2] - hb * .55, hb * .14, hb * .18)]
    elif gancho == 2: sup = [(0, *b0[1:], hb * .50, hb * .36), (0, b0[1] + L * .4, b0[2] + hb * .10, hb * .50, hb * .30), (0, b0[1] + L * .8, b0[2] - hb * .02, hb * .36, hb * .20), (0, b0[1] + L, b0[2] - hb * .50, .010, .010)]; inf = [(0, b0[1], b0[2] - hb * .42, hb * .26, hb * .30), (0, b0[1] + L * .85, b0[2] - hb * .42, hb * .10, hb * .10)]
    else: sup = [(0, *b0[1:], hb * .5, hb * .5), (0, b0[1] + L * .55, b0[2] + hb * .02, hb * .32, hb * .30), (0, b0[1] + L, b0[2] - hb * .22, .003, .003)]; inf = [(0, b0[1], b0[2] - hb * .30, hb * .3, hb * .42), (0, b0[1] + L * .88, b0[2] - hb * .28, .003, .003)]
    for p in (sup, inf): partes.append(tubo(p, 10)); rotulo.append('bico')
    r = d['perna']; pe = np.array([qx, .05, 0])
    for s in (1, -1):
        partes.append(tubo([(s * qx, -.02, .34, r * 1.35, r * 1.35), (s * qx, -.035, .24, r * 1.1, r * 1.1), (s * qx, .015, .03, r, r)])); rotulo.append('pata')
        for g, l in ((-.45, .13), (0, .155), (.45, .13), (math.pi, .10)): l *= .75 + r * 14; e = np.array([math.sin(g) * s, math.cos(g)]); partes.append(tubo([(s * qx, .015, r * 1.0, r * .9, r * .9), (s * qx + e[0] * l * .55, .015 + e[1] * l * .55, r * 1.25, r * .72, r * .72), (s * qx + e[0] * l, .015 + e[1] * l, r * .6, r * .5, r * .5)], 6)); rotulo.append('pata'); partes.append(tubo([(s * qx + e[0] * l * .95, .015 + e[1] * l * .95, r * .8, r * .42, r * .42), (s * qx + e[0] * l * 1.25, .015 + e[1] * l * 1.25, .002, .002, .002)], 5)); rotulo.append('unha')
    for s in (1, -1): partes.append(esfera(olho * [s, 1, 1], ro, 12, 8)); rotulo.append('olho')
    n_corpo = len(partes); Vt, Ft, q = junta(*partes); o = objeto('corpo', Vt, Ft); o.data.shade_smooth(); uv_auto(o); T = 1024 if nome in ('harpia', 'galinha') else 512
    P_, N_, M, Q = raster(o, T, q.astype(np.float32)); p, n = P_[M], N_[M]; lb_ = np.array(rotulo)[Q[M].astype(int)]
    y = rot(p, -a); fr = p[:, 1]; lado = np.abs(p[:, 0]); ven = ss(.0, .045, (C[2] - y[:, 2]) - .03 + .5 * np.clip(y[:, 1], -.3, .3)); cab = 1 - ss(hr * .98, hr * 1.35, np.linalg.norm(p - [0, hf, hz], axis=1)); w = (fbm(p, 18, 3) - .5) * .05
    c = mix(rgb(d['dorso']), rgb(d['ventre']), ven); c = mix(c, rgb(d['cabeca']), cab); g = ss(-.01, .03, (hf + hr * .15 - .55 * (p[:, 2] - hz)) * 0 + (p[:, 1] - hf) * .8 - (p[:, 2] - hz) - hr * .28 + w * .3) * (1 - ss(hr * 1.5, hr * 2.0, np.linalg.norm(p - [0, hf, hz], axis=1))); c = mix(c, rgb(d['garganta']), g)
    if d.get('colar'): z = np.linalg.norm(p - [0, hf - .02, hz], axis=1); c = mix(c, rgb(d['colar']), ss(hr * 1.45, hr * 1.6, z + w) * (1 - ss(hr * 2.2, hr * 2.5, z + w))); cx = F.parte(p, 'coxa'); br = ss(.56, .66, np.sin(p[:, 2] * 150 + fbm(p, 30, 2) * 6) * .5 + .5); c = mix(c, rgb(d['colar']), .75 * br * (1 - ss(0, .02, cx)))
    if d.get('colarb'): z = p[:, 2] + .3 * (p[:, 1] - hf); c = mix(c, rgb(d['colarb']), ss(hz - hr * 1.5, hz - hr * 1.35, z + w * .2) * (1 - ss(hz - hr * .95, hz - hr * .8, z + w * .2)))
    if d.get('sobr'): e = (p[:, 2] - olho[2]) + .10 * (p[:, 1] - hf); c = mix(c, rgb(d['sobr']), ss(ro * .9, ro * 1.4, e) * (1 - ss(ro * 2.2, ro * 2.8, e)) * ss(hr * .3, hr * .5, lado) * cab)
    if d.get('galo'): c = mix(c, rgb('#a81d18'), np.maximum(1 - ss(.002, .008, F.parte(p, 'crista')), 1 - ss(ro * 1.9, ro * 2.4, np.linalg.norm(np.abs(p) * [1, 1, 1] - olho, axis=1))))
    a1, a2, _ = celulas(np.stack([p[:, 0], y[:, 1] * .55, y[:, 2]], -1), 30 if nome == 'harpia' else 24, 3); esc = ss(0, .35, a2 - a1); fio = fbm(np.stack([y[:, 0], y[:, 1] * .15, y[:, 2]], -1), 120, 2); c = c * (.80 + .09 * esc + .24 * fio)[:, None]; rug = np.full(len(p), .82, np.float32); alt = (.28 * esc + 1.1 * fio).astype(np.float32)
    od = np.linalg.norm(np.stack([lado, p[:, 1], p[:, 2]], -1) - olho, axis=1)
    if d.get('face'): c = mix(c, rgb(d['face']), 1 - ss(.0, .02, np.abs(p[:, 1] - (hf + hr * .72)) - (.012 if nome == 'arara_azul' else .03)) * 1.) if nome == 'arara_vermelha' else mix(c, rgb(d['face']), (1 - ss(hr * .12, hr * .2, np.linalg.norm(p - [0, b0[1], b0[2] - hb * .6], axis=1) - hb * .55)))
    if d.get('anel'): c = mix(c, rgb(d['anel']), 1 - ss(ro * 1.45, ro * 1.7, od))
    ao = np.ones(len(p), np.float32)
    for h in (.02, .05, .1): ao *= .6 + .4 * np.clip(F.sdf(p + n * h) / h, 0, 1)
    m = lb_ == 'bico'; t = (p[:, 1] - b0[1]) / L; bc = mix(rgb(d['bicoc']), rgb(d.get('ponta', d['bicoc'])), ss(.80, .86, t)) if gancho != 1 else mix(rgb(d['bicoc']), rgb(d.get('ponta', d['bicoc'])), ss(.0, .02, b0[2] - hb * .42 - p[:, 2])); 
    if nome == 'harpia': bc = mix(rgb('#8d8f8c'), bc, ss(.1, .4, t))
    if gancho == 2: bc = mix(rgb('#171214'), bc, ss(.0, .035, t)); bc = mix(bc, rgb('#e9b02a'), .8 * (1 - ss(.0, .5, np.abs(p[:, 2] - b0[2] - hb * .3) / hb)) * (t < .8))
    c[m] = (bc * (.88 + .2 * fbm(p, 40, 2))[:, None])[m]; rug[m] = .38; alt[m] = 0; m = lb_ == 'pata'; c[m] = (rgb(d['pata']) * (.7 + .4 * ss(-.2, .4, np.sin(p[:, 2] * 260)))[:, None])[m]; rug[m] = .6; alt[m] = 0; m = lb_ == 'unha'; c[m] = rgb('#1f1c1a'); rug[m] = .35
    m = lb_ == 'olho'; v = (np.stack([lado, p[:, 1], p[:, 2]], -1) - olho) / ro; ca = v @ (np.array([.88, .45, .1]) / np.linalg.norm([.88, .45, .1])); c[m] = mix(mix(rgb('#120d0a'), rgb(d['iris']), ss(.45, .55, ca)), rgb('#030303'), ss(.80, .84, ca))[m]; rug[m] = .05; alt[m] = 0; ao[m] = 1; c *= (.55 + .45 * ao)[:, None]
    def pinta(o, nm, c, alt, rug, ao, M, T, forca=1.):
        tl = lambda v: (lambda z: (z.__setitem__(M, v), z)[1])(np.zeros((T, T) + v.shape[1:], np.float32)); o.data.materials.append(material(nm, imagem(nm + '_cor', vaza(tl(np.clip(c, 0, 1).astype(np.float32)), M)), imagem(nm + '_normal', normal_de(tl(alt), M, forca * T / 1024), True), imagem(nm + '_orm', vaza(tl(np.stack([ao, rug, 0 * ao], -1).astype(np.float32)), M), True)))
    pinta(o, 'corpo', c, alt, rug, ao, M, T)
    # olhos: ilhas de UV menores que 1 texel sumiriam no atlas; por isso têm material próprio, com a íris projetada ao longo do olhar
    X, Y = np.meshgrid(np.linspace(-1, 1, 64), np.linspace(-1, 1, 64)); z = np.hypot(X, Y); co = mix(mix(rgb('#040404'), rgb(d['iris']) * (.75 + .5 * ruido(np.stack([np.arctan2(Y, X) * 6, z * 2, 0 * z], -1), 1.))[..., None], ss(.40, .46, z)), rgb('#100b08'), ss(.74, .82, z)); o.data.materials.append(material('olho', imagem('olho', co.astype(np.float32)), rug=.06)); ul = o.data.uv_layers.active.data; rv = np.array(rotulo)[q]
    for pl in o.data.polygons:
        if rv[pl.vertices[0]] != 'olho': continue
        pl.material_index = 1
        for li, vi in zip(pl.loop_indices, pl.vertices):
            w_ = Vt[vi]; sx = 1 if w_[0] > 0 else -1; e = (w_ - olho * [sx, 1, 1]) / ro; ol = np.array([sx * .90, .42, .10]); ol /= np.linalg.norm(ol); u_ = np.cross(ol, [0, 0, 1.]); u_ /= np.linalg.norm(u_); ul[li].uv = (.5 + .49 * float(e @ u_), .5 + .49 * float(e @ np.cross(u_, ol)))
    # ------------------------------------------------ esqueleto (repouso = empoleirada; `ax` = eixo do corpo, para bater asas)
    om = rot([.10 * k, C[1] + .15, C[2] + .06], a); Lp, La = d['asa']; J = [om] + [rot([.10 * k + Lp * t, C[1] + .15 + df, C[2] + .06], a) for t, df in ((.36, .05), (.66, .02), (1., -.10))]
    O = {'raiz': (None, tuple(P[1]), tuple(P[3])), 'pescoco': ('raiz', tuple(P[3]), (0, hf - hr * .4, hz - hr * .5)), 'cabeca': ('pescoco', (0, hf - hr * .4, hz - hr * .5), (0, hf + hr, hz)), 'cauda': ('raiz', tuple(P[1]), tuple(rot([0, C[1] - .6, C[2]], a)))}
    for s, l in ((1, 'E'), (-1, 'D')):
        for i in range(3): O[f'asa{i + 1}{l}'] = (f'asa{i}{l}' if i else 'raiz', tuple(J[i] * [s, 1, 1]), tuple(J[i + 1] * [s, 1, 1]))
        O[f'coxa{l}'] = ('raiz', (s * qx, qf - .02, .46), (s * qx, -.03, .30)); O[f'pe{l}'] = (f'coxa{l}', (s * qx, -.03, .30), (s * qx, .02, .02))
    arm = esqueleto(O, nome); Ns = list(O); Vv = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); W = np.zeros((len(Vv), len(Ns))); ix = Ns.index; rb = np.array(rotulo)[q]
    dc = np.linalg.norm(Vv - [0, hf, hz], axis=1); wc = 1 - ss(hr * 1.0, hr * 1.5, dc); wp = (1 - ss(hr * 1.4, hr * 2.6, dc)) * (1 - wc); co = (1 - ss(.0, .05, F.parte(Vv, 'coxa'))) * ss(.50, .40, Vv[:, 2]) if False else (1 - ss(.0, .05, F.parte(Vv, 'coxa'))) * (1 - ss(.38, .48, Vv[:, 2]))
    W[:, ix('cabeca')] = wc; W[:, ix('pescoco')] = wp; W[:, ix('raiz')] = np.maximum(0, 1 - wc - wp) + 1e-4
    for s, l in ((1, 'E'), (-1, 'D')): m = s * Vv[:, 0] > 0; W[m, ix('coxa' + l)] = (co * 3)[m]; m2 = m & np.isin(rb, ('pata', 'unha')); W[m2] = 0; W[m2, ix('pe' + l)] = 1
    m = np.isin(rb, ('bico', 'olho')); W[m] = 0; W[m, ix('cabeca')] = 1; W /= W.sum(1, keepdims=True); prende(o, arm, Ns, W)
    # ------------------------------------------------ cauda e penacho (sempre visíveis) + asa aberta, pena por pena
    tx = atlas_penas([(d['asac'], d['asac'], d.get('barra')), (d['asa2'], d['asac'], d.get('barra')), (d['dorso'] if nome != 'arara_vermelha' else '#b81e14', d['asa2'], None), (d['caudac'], d.get('caudap', d['caudac']), d.get('barra'))]); mp = material('penas', imagem('penas', tx), rug=.75, dupla=True)
    fixa = Penas(); lc, wcx, nc = d['cauda']; base = C + [0, -.27, .015]
    for i in range(nc):
        u = (i - (nc - 1) / 2) / ((nc - 1) / 2); 
        if d.get('galo'): di = np.array([u * .35, -math.cos(.95 - .35 * abs(u)), math.sin(.95 - .35 * abs(u))]); l = lc * (1 - .15 * abs(u))
        else: di = np.array([u * (.16 if lc > .8 else .24), -1, -.05 * abs(u)]); l = lc * (1 - (.55 if lc > .8 else .12) * abs(u))
        di /= np.linalg.norm(di); s0 = base + [u * .035, 0, -.012 * abs(u) + .002 * i]; pts = [rot(s0 + di * l * t - np.array([0, 0, .05 * l * t * t]), a) for t in (0, .3, .6, .85, .96, 1)]; fixa.poe(fita(pts, [wcx * z for z in (.5, .85, 1, .95, .6, .12)], np.array([1., 0, 0]), rot([0, 0, 1.], a, (0, 0, 0))), 'cauda', 3)
    if d.get('crista'):
        z = d['crista']; r_ = np.random.RandomState(3)
        for i in range(16): x = r_.uniform(-.75, .75); e = r_.uniform(.3, 1.); b = np.array([x * hr * .72, hf - hr * (.15 + .7 * (1 - e)), hz + hr * (.86 * math.sqrt(max(.1, 1 - x * x * .6)) * (.55 + .45 * e))]); di = np.array([x * .4, -.75, .30 + .65 * e]); di /= np.linalg.norm(di); l = hr * 1.75 * z * r_.uniform(.8, 1.15); fixa.poe(fita([b, b + di * l * .5, b + di * l * .85 + [0, 0, -.01], b + di * l + [0, 0, -.02]], [hr * .16, hr * .24, hr * .18, .003], np.array([1., 0, 0]), np.array([0, .4, 1.])), 'cabeca', 0)
    ab = Penas(); J0 = [rot(j, -a) for j in J]
    for s, l in ((1, 'E'), (-1, 'D')):
        def pt(t):      # ponto do braço (0 = ombro, 1 = ponta da mão) no plano da asa
            i = min(2, int(t * 3)); f = t * 3 - i; return J0[i] + (J0[i + 1] - J0[i]) * f, f'asa{i + 1}{l}'
        nr = 22
        for cam, (n_, comp, larg, tom, dz) in enumerate(((nr, 1., .034, 0, 0.), (18, .62, .036, 1, .008), (15, .36, .038, 2, .014))):
            for i in range(n_):
                t = (i + .5) / n_; b, os_ = pt(t); an = -math.pi / 2 + max(0, t - .45) / .55 * 1.35 * (1 if cam == 0 else .8); di = np.array([math.cos(an), math.sin(an), 0]); lg = La * comp * (.86 + (.40 * ss(.5, .85, t) if cam == 0 else 0)) * (1 - .25 * (1 - ss(0, .12, t))); lg_ = np.array([-di[1], di[0], 0]); w_ = larg * (Lp / .8) ** .8 * (1.2 if t < .5 else .95); b = b + [0, 0, dz + .0015 * i * (1 if cam else -1)]; pts = [b + di * lg * u - [0, 0, .06 * lg * u * u] for u in (0, .35, .7, .9, 1)]; V, F_, U = fita(pts, [w_ * z for z in (.7, 1, 1, .72, .10)], lg_, np.array([0, 0, 1.])); V = rot(np.array(V), a) * [s, 1, 1]; ab.poe((V, F_, U), os_, 0 if cam == 0 and t > .5 else (1 if cam == 0 else tom))
        for i in range(6): t0, t1 = i / 6, (i + 1) / 6; (b0_, o1), (b1_, _) = pt(t0 + 1e-4), pt(min(t1, .9999)); r0, r1 = .030 * (1 - .8 * t0) + .005, .030 * (1 - .8 * t1) + .005; Vz = [rot(q_ + [0, r_ * math.cos(g), r_ * .7 * math.sin(g)], a) * [s, 1, 1] for q_, r_ in ((b0_, r0), (b1_, r1)) for g in np.linspace(0, 2 * math.pi, 7)]; ab.poe((Vz, [(j, j + 1, j + 8, j + 7) for j in range(6)], [(j / 6, .5 + .2 * (i % 2)) for i in range(2) for j in range(7)]), o1, 2)
    def penas(pn, nm):
        w = objeto(nm, np.array(pn.V), pn.F); u = w.data.uv_layers.new(name='UVMap'); li = np.empty(len(w.data.loops), np.int32); w.data.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', np.array(pn.U, np.float32)[li].ravel()); w.data.shade_smooth(); w.data.materials.append(mp); W = np.zeros((len(pn.V), len(Ns)))
        for i, x in enumerate(pn.o): W[i, ix(x)] = 1
        prende(w, arm, Ns, W); return w
    op, oa = penas(fixa, 'penas'), penas(ab, 'asa_aberta')
    # ------------------------------------------------ asa fechada
    FA = Forma(); ce = rot([.125 * k, C[1] - .06, C[2] + .03], a); FA.add(E_(ce, (.040, .27, .112 * k ** .5), (math.degrees(a), 0, 0), .02, 'asa'), E_(rot([.075 * k, C[1] - .30, C[2] + .02], a), (.022, .19, .048), (math.degrees(a), 0, 6), .04, 'asa')); Va, Fa = FA.malha(90); of = objeto('t', Va, Fa); reduz(of, 420); Va = bl(np.array([v.co[:] for v in of.data.vertices], np.float32)); Fa = [tuple(p.vertices) for p in of.data.polygons]; bpy.data.objects.remove(of)
    Vd = Va * [-1, 1, 1]; Vw, Fw, _ = junta((Va, Fa), (Vd, [f[::-1] for f in Fa])); of = objeto('asa_fechada', Vw, Fw); of.data.shade_smooth(); uv_auto(of); Pw, Nw, Mw = raster(of, 512); p = rot(Pw[Mw], -a) - C; u = (.20 - p[:, 1]) / .68; v = (p[:, 2] + .09) / .24; fl = 6 + 10 * u; ln = np.floor(u * 7 + .35 * np.sin(v * 20)); fr = u * 7 + .35 * np.sin(v * 20) - ln; nv = v * 15 + .5 * (ln % 2); fv = np.abs(nv - np.round(nv)) * 2; esc = 1 - ss(.70, 1., fr + .45 * fv ** 2)
    longa = ss(.45, .52, u); fx = np.abs(np.sin(v * 38 + u * 2)); c = mix(rgb(d['asa2'] if nome != 'arara_vermelha' else '#b81e14'), rgb(d['asac']), ss(.18, .5, u + (fbm(p, 14, 2) - .5) * .1)); 
    if d.get('barra'): c = mix(c, rgb(d['barra']), .55 * longa * ss(.6, .8, np.sin(u * 42)))
    rel = mix1(esc, ss(0, .35, fx), longa); c = c * (.62 + .42 * rel)[:, None]; pinta(of, 'asa', c, (rel * 1.4).astype(np.float32), np.full(len(p), .72, np.float32), np.ones(len(p), np.float32), Mw, 512); W = np.zeros((len(Vw), len(Ns))); W[:, ix('raiz')] = 1; prende(of, arm, Ns, W)
    # ------------------------------------------------ clipes
    ax = np.array([0, math.cos(a), math.sin(a)]); qa = lambda g, s: Quaternion(tuple(bl(ax)), s * g)      # g > 0 levanta a asa
    def bate(f, amp=.75, dob=.45): z = {}; g1 = amp * math.sin(f) + .18; g2 = dob * math.sin(f - .7); g3 = dob * .9 * math.sin(f - 1.3); [z.update({f'asa1{l}': qa(g1, s), f'asa2{l}': qa(g2 - .05, s), f'asa3{l}': qa(g3, s)}) for s, l in ((1, 'E'), (-1, 'D'))]; return z
    voo = {'raiz': (-a * .95, 0, 0), 'pescoco': (a * .42, 0, 0), 'cabeca': (a * .45, 0, 0), 'coxaE': (-.9, 0, 0), 'coxaD': (-.9, 0, 0), 'peE': (-.5, 0, 0), 'peD': (-.5, 0, 0)}; C_ = {}; pi2 = 2 * math.pi
    C_['idle'] = [(t, {'pescoco': (.05 * math.sin(pi2 * t / 4), y, 0), 'cabeca': (.03 * math.sin(pi2 * t / 2), y * 1.2, 0)}, (0, 0, .004 * math.sin(pi2 * t / 2))) for t, y in ((0, 0), (.7, 0), (.85, .45), (1.8, .45), (2., -.35), (3., -.35), (3.2, 0), (4., 0))]
    C_['walk'] = [(i / 8 * .7, {'coxaE': (.42 * math.sin(pi2 * i / 8), 0, 0), 'coxaD': (-.42 * math.sin(pi2 * i / 8), 0, 0), 'peE': (-.35 * max(0, math.cos(pi2 * i / 8)), 0, 0), 'peD': (-.35 * max(0, -math.cos(pi2 * i / 8)), 0, 0), 'pescoco': (.10 * math.sin(2 * pi2 * i / 8), 0, 0), 'cabeca': (-.10 * math.sin(2 * pi2 * i / 8), 0, 0)}, (0, 0, .012 * abs(math.sin(pi2 * i / 8)))) for i in range(9)]
    C_['eat'] = [(t, {'raiz': (-z * (.75 + a * .3), 0, 0), 'pescoco': (-z * .9, 0, 0), 'cabeca': (-z * .5, 0, 0), 'coxaE': (z * (.75 + a * .3), 0, 0), 'coxaD': (z * (.75 + a * .3), 0, 0)}, (0, 0, 0)) for t, z in ((0, .15), (.35, 1), (.45, .85), (.55, 1), (.65, .85), (.75, 1), (1.1, .15), (1.6, .15))]
    C_['fly'] = [(i / 12 * (.55 if d['alt'] < .3 else .8 if d['alt'] < .8 else 1.), {**voo, **bate(pi2 * i / 12)}, (0, 0, -.03 * math.sin(pi2 * i / 12))) for i in range(13)]; C_['glide'] = [(i / 4 * 2, {**voo, **bate(.35 + .12 * math.sin(pi2 * i / 4), .5, .10)}, (0, 0, 0)) for i in range(5)]
    C_['sleep'] = [(i * 1., {'pescoco': (-.25 - .03 * (i % 2), .9, 0), 'cabeca': (-.35, 1.1, 0)}, (0, 0, -.02 - .006 * (i % 2))) for i in range(5)]
    if nome == 'harpia': C_['strike'] = [(i / 8 * .8, {**bate(1.2 + .5 * math.sin(pi2 * i / 8), .95, .35), 'raiz': (-.15, 0, 0), 'pescoco': (-.35, 0, 0), 'cabeca': (.1, 0, 0), 'coxaE': (1.0, 0, 0), 'coxaD': (1.0, 0, 0), 'peE': (.25, 0, 0), 'peD': (.25, 0, 0)}, (0, 0, 0)) for i in range(9)]
    for nm, qd in C_.items(): grava_clipe(arm, nm, qd)
    arm.scale = (d['alt'],) * 3; exporta(os.path.join(SAIDA, 'aves', nome + '.glb'), [arm, o, op, oa, of], True)
    json.dump(dict(arquivo=f'aves/{nome}.glb', altura_m=d['alt'], clipes={k_: round(v[-1][0], 2) for k_, v in C_.items()}, asas_abertas=['fly', 'glide', 'strike']), open(os.path.join(SAIDA, 'aves', nome + '.json'), 'w', encoding='utf8'))
def mix1(a, b, t): return a * (1 - t) + b * t
# ---------------------------------------------------------------- peixes (comprimento 1, nada para +f)
PX = {'perca': dict(L=.20, h=.25, w=.085, dorso='#4d6a4a', flanco='#a99a4c', ventre='#dd8a2c', nad='#6d6a3a', bar=.35, dorsal=(.20, -.24, .13)), 'crappie': dict(L=.26, h=.215, w=.07, dorso='#3f4a45', flanco='#aeb6ae', ventre='#dfe2da', nad='#59605a', pinta=1., dorsal=(.05, -.26, .15)), 'bagre': dict(L=.45, h=.135, w=.12, dorso='#3b3a36', flanco='#6b665b', ventre='#c9c1ae', nad='#3f3b36', bigode=1, dorsal=(.16, .02, .13)), 'achiga': dict(L=.42, h=.165, w=.10, dorso='#3c4f2b', flanco='#7f8d4c', ventre='#dedcc0', nad='#56603a', faixa=1, dorsal=(.14, -.26, .11))}
def peixe(nome):
    import bpy
    d = PX[nome]; limpa(); h, w = d['h'], d['w']; e = [(.47, .20, .25), (.40, .46, .55), (.27, .82, .95), (.10, 1., 1.), (-.08, .90, .82), (-.24, .56, .45), (-.34, .34, .22), (-.38, .34, .12)]; F = Forma(); F.add(T_([(0, f, 0, a * h, b * w) for f, a, b in e], .02, 'corpo')); V, Fc = F.malha(150); o = objeto('t', V, Fc); reduz(o, 1500); Vb = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); Fb = [tuple(p.vertices) for p in o.data.polygons]; bpy.data.objects.remove(o); ol = np.array([w * .70, .345, h * .20]); ro = .026; P = [(Vb, Fb), esfera(ol, ro, 12, 8), esfera(ol * [-1, 1, 1], ro, 12, 8)]
    def placa(bd, x=0., abre=0.):      # nadadeira: base e ponta por pontos (f, z), com espessura mínima
        V = []; n = len(bd)
        for sx in (-1, 1): [V.extend([(x + sx * .0025, f0, z0), (x + abre + sx * .0008, f1, z1)]) for (f0, z0), (f1, z1) in bd]
        m = 2 * n; F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)[::-1] for i in range(n - 1)] + [(m + 2 * i, m + 2 * i + 1, m + 2 * i + 3, m + 2 * i + 2) for i in range(n - 1)] + [(2 * i + 1, m + 2 * i + 1, m + 2 * i + 3, 2 * i + 3) for i in range(n - 1)]; return np.array(V), F
    f0, f1, hd = d['dorsal']; N = 9; ht = lambda f: h * float(np.interp(f, [x[0] for x in e][::-1], [x[1] for x in e][::-1])); fs = np.linspace(f0, f1, N); P.append(placa([((f, ht(f) * .92), (f - .05, ht(f) + hd * (.55 + .45 * math.sin(math.pi * (.25 + .75 * i / (N - 1)))) * (1 if i % 2 else .93))) for i, f in enumerate(fs)])); P.append(placa([((f, -ht(f) * .92), (f - .06, -ht(f) - .10 * math.sin(math.pi * (.3 + .6 * i / 5)))) for i, f in enumerate(np.linspace(-.12, -.30, 6))]))
    P.append(placa([((-.37, z), (-.56 + .055 * (1 - (z / .045) ** 2), z * 3.6)) for z in np.linspace(-.045, .045, 9)])); np_ = len(P)
    for s in (1, -1): P.append(placa([((.20, -h * .30 + z), (.08, -h * .30 + z * 2.4 - .03)) for z in np.linspace(-.02, .02, 5)], s * w * .85, s * .07)); P.append(placa([((.14 - .02 * i, -h * .85), (.06 - .025 * i, -h * .85 - .10 + .015 * i)) for i in range(4)], s * w * .3, s * .03))
    if d.get('bigode'):
        for s in (1, -1):
            for x, z, l in ((.045, -.02, .19), (.03, -.045, .10), (.03, .03, .08)): p = np.array([(s * x, .45, z), (s * (x + l * .5), .43, z - l * .25), (s * (x + l * .8), .36, z - l * .5)]); V = [q + np.array([0, a, b]) * r for q, r in zip(p, (.006, .004, .001)) for a, b in ((1, 0), (-.5, .87), (-.5, -.87))]; P.append((np.array(V), [(i * 3 + j, i * 3 + (j + 1) % 3, i * 3 + 3 + (j + 1) % 3, i * 3 + 3 + j) for i in range(2) for j in range(3)]))
    Vt, Ft, q = junta(*P); o = objeto(nome, Vt, Ft); o.data.shade_smooth(); uv_auto(o); T = 512; Pp, Nn, M, Q = raster(o, T, q.astype(np.float32)); p, n = Pp[M], Nn[M]; q = Q[M].astype(int); z = p[:, 2] / np.interp(p[:, 1], [x[0] for x in e][::-1], [x[1] * h for x in e][::-1]); r = fbm(p, 14, 3) - .5
    c = mix(rgb(d['dorso']), rgb(d['flanco']), ss(.75, .15, z) if False else 1 - ss(.10, .75, z + r * .3)); c = mix(c, rgb(d['ventre']), 1 - ss(-.65, -.10, z + r * .25))
    if d.get('bar'): c = mix(c, rgb('#33502f'), d['bar'] * ss(.45, .7, np.sin(p[:, 1] * 48 + r * 3)) * ss(-.4, .3, z)); c = mix(c, rgb('#2f6f9c'), .8 * ss(.60, .68, fbm(p, 34, 2)) * ss(.27, .33, p[:, 1])); c = mix(c, rgb('#15181a'), 1 - ss(.022, .030, np.hypot(p[:, 1] - .235, p[:, 2] - .03)))
    if d.get('pinta'): c = mix(c, rgb('#262d2a'), .85 * ss(.54, .60, fbm(p, 26, 3)) * ss(-.6, .1, z))
    if d.get('faixa'): c = mix(c, rgb('#232b19'), .85 * (1 - ss(.05, .20, np.abs(z - .08 + r * .5))))
    a1, a2, _ = celulas(p * [.4, 1, 1], 46, 2); es = ss(0, .3, a2 - a1) if not d.get('bigode') else np.ones(len(p)); es = np.where(p[:, 1] > .27, 1, es); c = c * (.78 + .24 * es)[:, None]; bo = np.abs(p[:, 2] + h * .10 + (.47 - p[:, 1]) * .35) < .005; c[bo & (p[:, 1] > .38) & (q == 0)] *= .35; gu = np.abs(np.hypot(p[:, 1] - .36, p[:, 2] * .8) - .115) < .004; c[gu & (p[:, 1] < .33) & (q == 0)] *= .55; rug = np.full(len(p), .28, np.float32); alt = (es * .8).astype(np.float32); m = q >= 3; ra = .72 + .4 * ss(.2, .6, np.abs(np.sin((p[:, 1] * .9 + p[:, 2] * .25) * 160))); ra = np.where(q == 5, .72 + .4 * ss(.2, .6, np.abs(np.sin(np.arctan2(p[:, 2], -.30 - p[:, 1]) * 26))), ra); c[m] = (rgb(d['nad']) * ra[:, None])[m]; alt[m] = 0; m = (q == 1) | (q == 2); v = (np.abs(p) - ol) / ro; c[m] = mix(rgb('#c9a43c'), rgb('#050505'), ss(.72, .80, v[:, 0] * .98 + v[:, 1] * .15))[m]; rug[m] = .05
    tl = lambda v: (lambda z: (z.__setitem__(M, v), z)[1])(np.zeros((T, T) + v.shape[1:], np.float32)); o.data.materials.append(material(nome, imagem(nome + '_cor', vaza(tl(np.clip(c, 0, 1).astype(np.float32)), M)), imagem(nome + '_n', normal_de(tl(alt), M, .6), True), rug=.3))
    fz = [.47, .12, -.08, -.24, -.38, -.56]; O = {f'v{i}': (f'v{i - 1}' if i else None, (0, fz[i], 0), (0, fz[i + 1], 0)) for i in range(5)}; arm = esqueleto(O, nome); Vv = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); W = np.zeros((len(Vv), 5)); ce = [(fz[i] + fz[i + 1]) / 2 for i in range(5)]
    for i in range(5): W[:, i] = np.interp(Vv[:, 1], ce[::-1], np.eye(5)[i][::-1])
    prende(o, arm, list(O), W)
    for cl, amp, dur in (('swim', .16, .9), ('flop', .38, .5)): grava_clipe(arm, cl, [(i / 8 * dur, {f'v{k}': (0, amp * (.25, .5, .8, 1.1, 1.5)[k] * math.sin(2 * math.pi * i / 8 - k * .8), 0) for k in range(5)}, (0, 0, 0)) for i in range(9)])
    arm.scale = (d['L'],) * 3; exporta(os.path.join(SAIDA, 'peixes', nome + '.glb'), [arm, o], True); json.dump(dict(arquivo=f'peixes/{nome}.glb', comprimento_m=d['L'], clipes=dict(swim=.9, flop=.5)), open(os.path.join(SAIDA, 'peixes', nome + '.json'), 'w'))
# ---------------------------------------------------------------- insetos (tamanho 1 = comprimento; o jogo escala)
def insetos():
    from construcoes import Obra, LISO
    LISO.update({'casco_preto': dict(base='#17161a', rug=.25), 'casco_verde': dict(base='#1f7a3a', rug=.18, metal=.6), 'casco_marrom': dict(base='#2f1d12', rug=.25), 'casco_verm': dict(base='#b3201a', rug=.2), 'bolota': dict(base='#4b3421', rug=1.), 'asa_azul': dict(base='#2a6fc4', rug=.35, metal=.3), 'asa_laranja': dict(base='#d9761f', rug=.7), 'asa_amarela': dict(base='#e3c23c', rug=.7)})
    for nm, m in (('rola_bosta', 'casco_preto'), ('rinoceronte', 'casco_marrom'), ('esmeralda', 'casco_verde'), ('joaninha', 'casco_verm')):
        o = Obra(nm); j = nm == 'joaninha'; o.bola(m, (0, -.12, .20), 1, (.27 if not j else .33, .36, .20 if not j else .26), 16); o.bola(m if not j else 'casco_preto', (0, .22, .18), 1, (.22, .15, .15), 12); o.bola('casco_preto', (0, .38, .15), 1, (.12, .10, .08), 10)
        for s in (-1, 1):
            for f, g in ((.2, .5), (0, 0.), (-.2, -.5)): a, b, c = (s * .18, f, .14), (s * .40, f + g * .25, .20), (s * .52, f + g * .5, 0); o.tubo('casco_preto', a, b, .022, .016, 5); o.tubo('casco_preto', b, c, .016, .008, 5)
        if nm == 'rinoceronte': o.tubo(m, (0, .42, .18), (0, .62, .30), .04, .025, 7); o.tubo(m, (0, .62, .30), (0, .68, .46), .025, .006, 7)
        if nm == 'rola_bosta': o.bola('bolota', (0, .78, .30), .30, S=16)
        if j: [o.bola('casco_preto', (s * x, f, .20 + .26 * math.sqrt(max(0, 1 - (x / .33) ** 2 - ((f + .12) / .36) ** 2)) - .01), .05, (1, 1, .5), 8) for s in (-1, 1) for x, f in ((.10, .05), (.17, -.12), (.10, -.28))]
        o.grava('insetos', 256)
    from comum import objeto
    import bpy
    for nm, m in (('borboleta_azul', 'asa_azul'), ('borboleta_laranja', 'asa_laranja'), ('borboleta_amarela', 'asa_amarela')):
        from construcoes import mat_de
        limpa(); obs = []; T = 256
        for s, l in ((1, 'e'), (-1, 'd')):      # nós asa_e / asa_d com pivô no corpo: o jogo só gira em torno de f
            cont = [(0, .06), (.18, .42), (.46, .56), (.62, .46), (.56, .22), (.40, .02), (.50, -.16), (.42, -.38), (.22, -.44), (.06, -.22)]; V = [(0, 0, 0)] + [(s * x, f, 0) for x, f in cont]; w = objeto('asa_' + l, np.array(V), [(0, i, i + 1)[::s] for i in range(1, 10)]); u = w.data.uv_layers.new(name='UVMap'); li = np.empty(len(w.data.loops), np.int32); w.data.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', np.array([(abs(x) / .66, (f + .47) / 1.06) for x, f, _ in V], np.float32)[li].ravel()); obs.append(w)
        X, Y = np.meshgrid((np.arange(T) + .5) / T * .66, (np.arange(T) + .5) / T * 1.06 - .47); P = np.array(cont); dd = np.min([np.hypot(X - (a[0] + (b[0] - a[0]) * t), Y - (a[1] + (b[1] - a[1]) * t)) for a, b in zip(P[:-1], P[1:]) for t in (0, .25, .5, .75)], 0); c = rgb(LISO[m]['base']) * (.75 + .5 * fbm(np.stack([X, Y, 0 * X], -1), 8, 2))[..., None]; ner = ss(.90, .97, np.abs(np.cos(np.arctan2(Y, X) * 9))); c = mix(c, rgb('#14100e'), np.maximum(1 - ss(.045, .085, dd), .6 * ner)); c = mix(c, rgb('#efe6d2'), (1 - ss(.010, .016, np.hypot((X * 16 % 1 - .5) / 16, (Y * 16 % 1 - .5) / 16))) * (dd < .04)); mt = material('asa', imagem('asa', c.astype(np.float32)), rug=.5, dupla=True); [w.data.materials.append(mt) for w in obs]
        V, F = esfera((0, 0, 0), 1, 8, 6); b = objeto('corpo', V * [.035, .30, .04], F); b.data.materials.append(material('corpo', base=rgb('#1a1512'), rug=.9)); obs.append(b); exporta(os.path.join(SAIDA, 'insetos', nm + '.glb'), obs)
if __name__ == '__main__':
    for n in (sys.argv[1:] or [*A, *PX, 'insetos']): ave(n) if n in A else peixe(n) if n in PX else insetos()
