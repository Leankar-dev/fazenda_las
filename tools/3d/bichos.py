#!/usr/bin/env python
"""Bichos quadrúpedes em 3D (GLB com esqueleto e clipes).   uso: python tools/3d/bichos.py [vaca porco ...] [--rascunho]
Cada espécie é uma TABELA de anatomia (metros; f = frente, z = alto): estações do corpo, pescoço, cabeça e articulações das pernas. O mesmo código faz a malha (SDF -> marching cubes -> decimação),
pinta a textura no espaço 3D (sem costura), calcula oclusão pelo próprio SDF, monta o esqueleto, resolve as pernas por IK e grava os clipes: idle, walk, run, eat, sleep (+ hang na preguiça, swim no jacaré e na capivara, sit no esquilo e no macaco, crack no macaco)."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from comum import *

T_ = Tubo; E_ = Elipse
def orelha(x, f, z, r, rot, oco=(.35, .85), nome='orelha', k=.02): return E_((x, f, z), r, rot, k, nome, (r[1] * oco[0] * 2, oco[1]))

# ================================================================ pintura
class Tinta:
    """contexto de pintura: p (posições), n (normais), partes do SDF como máscaras e fios de pelo"""
    def __init__(s, F, p, n): s.F = F; s.p = p; s.n = n; s.x, s.f, s.z = p[..., 0], p[..., 1], p[..., 2]
    def perto(s, nome, a, b): return 1 - ss(a, b, s.F.parte(s.p, *nome.split()))      # 1 dentro da parte, 0 a mais de b metros dela
    def fio(s, fino=260, comp=22, seed=0):
        """fios: ruído fino de lado e comprido no sentido do pelo (corpo: para trás; onde a normal olha para a frente/trás: para baixo)"""
        q = s.p + (fbm(s.p, 9, 2, 5)[..., None] - .5) * .05
        a = fbm(q, (fino, comp, fino), 3, seed); b = fbm(q, (fino, fino, comp), 3, seed + 40); return mix1(a, b, ss(.45, .8, np.abs(s.n[..., 1])))
def mix1(a, b, t): return a * (1 - t) + b * t
def pelo(c, t, forca=.35): return c * (1 + (t.fio() - .5) * 2 * forca)[..., None]

def c_vaca(t):
    m = ss(.505, .525, fbm(t.p + [4.3, 1.7, .4], (2.9, 2.5, 2.3), 3, 21) + .10 * (t.z - 1.02) + (fbm(t.p, 40, 2) - .5) * .02)
    m = m * (1 - t.perto('perna', .0, .05) * ss(.75, .55, t.z)); cab = t.perto('cabeca', .0, .04); lista = ss(.045, .025, np.abs(t.x) + (fbm(t.p, 20, 2) - .5) * .03); m = mix1(m, 1 - lista, cab)
    c = mix(rgb('#ece5d8'), rgb('#1b1817'), m); c = pelo(c, t, .3); c = mix(c, rgb('#a48c6a'), .35 * ss(.5, .05, t.z) * fbm(t.p, 12))
    c = mix(c, rgb('#d79a8e'), t.perto('focinho', -.02, .012)); c = mix(c, rgb('#e0a79c') * (.9 + .2 * fbm(t.p, 40))[..., None], t.perto('ubere', .0, .03)); c = mix(c, rgb('#cdb88f'), t.perto('chifre', .0, .006)); c = mix(c, rgb('#2a2320'), ss(.07, .055, t.z))
    return c, .78 - .3 * t.perto('focinho', -.02, .01)
def c_porco(t):
    c = mix(rgb('#e3a596'), rgb('#eebcae'), fbm(t.p, 7)); c = c * (.93 + .14 * t.fio(300, 30))[..., None]; c = mix(c, rgb('#d5887f'), .7 * t.perto('orelha', -.02, .02)); c = mix(c, rgb('#d98479'), t.perto('focinho', -.02, .01))
    c = mix(c, rgb('#8a6a4c'), .55 * ss(.35, .0, t.z) * ss(.35, .7, fbm(t.p, 9, 3, 4))); return mix(c, rgb('#4b3a31'), ss(.05, .04, t.z)), .62
def c_cavalo(t):
    c = mix(rgb('#d9d4cb'), rgb('#bdb6ac'), fbm(t.p, 5)); a, b, i = celulas(t.p + (fbm(t.p, 12, 2, 3)[..., None] - .5) * .05, 11, 5); m = ss(.36, .27, a + .18 * (i < .35)) * ss(.45, .62, t.z)
    c = mix(c, rgb('#26211f'), m); per = ss(.75, .3, t.z); c = mix(c, rgb('#6b635c'), .8 * per * (.6 + .4 * fbm(t.p, 14))); c = pelo(c, t, .2); c = mix(c, rgb('#5a5049'), t.perto('focinho', -.02, .05))
    cr = t.perto('crina', -.004, .006); c = mix(c, rgb('#2d2927') * (.55 + 1.1 * t.fio(150, 9, 3))[..., None], cr); return mix(c, rgb('#3b332c'), ss(.09, .07, t.z)), .7
def c_cao(t):
    c = mix(rgb('#b8702f'), rgb('#c98645'), fbm(t.p, 14)); c = mix(c, rgb('#4d3a28'), .85 * ss(.47, .56, t.z + .05 * (fbm(t.p, 16) - .5)) * ss(.36, .1, np.abs(t.f + .05)))
    b = np.maximum(ss(.0, -.7, t.n[..., 2]) * ss(.5, .38, t.z) * .9, ss(.10, .04, t.z)); b = np.maximum(b, ss(.05, .02, np.abs(t.x)) * ss(.2, .27, t.f) * ss(.62, .5, t.z)); b = np.maximum(b, ss(.035, .015, np.abs(t.x)) * t.perto('cabeca', 0, .02) * ss(.40, .46, t.f))
    c = mix(c, rgb('#efe6d8'), b); c = pelo(c, t, .4); return mix(c, rgb('#17120f'), t.perto('nariz', -.004, .004)), .82
def c_collie(t):
    b = np.maximum(ss(.30, .20, t.z), ss(.17, .25, t.f + .16 * (fbm(t.p, 9) - .5)) * ss(.60, .50, t.z) * (1 - t.perto('cabeca', -.03, .0))); b = np.maximum(b, ss(.024, .01, np.abs(t.x)) * t.perto('cabeca', 0, .02)); b = np.maximum(b, t.perto('focinho', .0, .015)); b = np.maximum(b, ss(-.58, -.66, t.f))
    c = mix(rgb('#1a1818'), rgb('#ebe6dd'), b); c = pelo(c, t, .5); return mix(c, rgb('#0d0b0b'), t.perto('nariz', -.004, .004)), .8
def c_ovelha(t):
    la = t.perto('la', .0, .03); a, _, _ = celulas(t.p, 42, 3); w = mix(rgb('#c9bda4'), rgb('#efe7d6'), ss(.55, .1, a)); w = w * (.85 + .3 * fbm(t.p, 70, 2))[..., None]; w = mix(w, rgb('#a8946e'), .5 * ss(.55, .3, t.z) * fbm(t.p, 10))
    c = mix(pelo(rgb('#4a4541') * np.ones_like(t.p), t, .3), w, la); return mix(c, rgb('#1d1917'), ss(.045, .035, t.z)), .93
def c_tosquiada(t):
    c, r = c_ovelha(t); la = t.perto('la', .0, .03); w = rgb('#e6d9c6') * (.93 + .045 * np.sin(t.f * 75 + 9 * fbm(t.p, 6)) + .1 * fbm(t.p, 60))[..., None]; return mix(c, w, la), .9
def c_coelho(t):
    c = mix(rgb('#8c7660'), rgb('#b09a80'), fbm(t.p, 30)); c = c * (.62 + .76 * t.fio(700, 90))[..., None]; b = np.maximum(ss(-.1, -.7, t.n[..., 2]), t.perto('rabo', .0, .01)); c = mix(c, rgb('#e8dfd0'), .9 * b); dentro = t.perto('orelha', -.02, .004) * ss(.2, .7, t.n[..., 1])
    return mix(c, rgb('#d9a294'), .8 * dentro), .9
def c_queixada(t):
    c = mix(rgb('#1d1917'), rgb('#3a322c'), fbm(t.p, 20)); c = c * (.5 + 1.0 * t.fio(210, 16))[..., None]; b = ss(.05, .015, np.abs(t.f - .47 + .55 * (t.z - .36))) * ss(.47, .38, t.z) * ss(.2, .29, t.z) * .85; c = mix(c, rgb('#d8cbb4') * (.75 + .5 * t.fio())[..., None], b); return mix(c, rgb('#b4776a'), t.perto('focinho', -.012, .006)), .86
def c_capivara(t):
    c = mix(rgb('#6f4d2f'), rgb('#96703f'), fbm(t.p, 9)); c = c * (.55 + .9 * t.fio(190, 15))[..., None]; c = mix(c, rgb('#b08c58'), .5 * ss(0, -.8, t.n[..., 2])); c = mix(c, rgb('#33251b'), .75 * t.perto('focinho', -.02, .03)); return mix(c, rgb('#2a2019'), .8 * ss(.12, .03, t.z)), .88
def c_pantera(t):
    a, b, _ = celulas(t.p + (fbm(t.p, 14, 2)[..., None] - .5) * .04, 13, 2); ros = ss(.42, .3, np.abs(a - .33) * 3) * .5; c = mix(rgb('#17161a'), rgb('#08080a'), ros); c = c * (.75 + .5 * t.fio(420, 40))[..., None]; return mix(c, rgb('#050506'), t.perto('nariz', -.004, .004)), .42
def c_jacare(t):
    d1, d2, i = celulas(t.p * [1, .8, 1], 22, 4); e = ss(.02, .16, d2 - d1); topo = ss(-.35, .25, t.n[..., 2]); c = mix(rgb('#b9b083'), mix(rgb('#3d4a30'), rgb('#59643f'), i), topo); c = c * (.6 + .45 * e)[..., None]
    c = mix(c, rgb('#23291c'), .55 * topo * ss(.52, .66, fbm(t.p * [.3, 1, .3], 7, 2, 6))); return c, .55
def c_preguica(t):
    c = mix(rgb('#6e5238'), rgb('#94765a'), fbm(t.p, 12)); c = c * (.5 + 1.0 * t.fio(170, 14))[..., None]; c = mix(c, rgb('#6d7446'), .3 * ss(.5, .7, fbm(t.p, 5, 3, 7)) * ss(0, .8, t.n[..., 2])); cara = t.perto('cara', -.004, .010); c = mix(c, rgb('#dcc7a2'), cara); c = mix(c, rgb('#38281c'), t.perto('mascara', -.004, .008) * cara)
    c = mix(c, rgb('#1c1512'), t.perto('nariz', -.003, .004)); return mix(c, rgb('#cbb68b'), t.perto('garra', .0, .003)), .9

def c_esquilo(t):
    c = mix(rgb('#5a4128'), rgb('#7d5c34'), fbm(t.p, 34)); c = c * (.55 + .9 * t.fio(800, 90))[..., None]; b = ss(-.05, -.65, t.n[..., 2]) * (1 - t.perto('cauda', -.004, .008)) * ss(-.12, -.06, t.f); c = mix(c, rgb('#d58a45'), .9 * b)
    c = mix(c, rgb('#b9763a') * (.5 + 1.0 * t.fio(600, 60, 7))[..., None], .75 * t.perto('cauda', -.004, .008)); return mix(mix(c, rgb('#e2c08c'), .75 * t.perto('palpebra', .0, .003)), rgb('#1d1310'), t.perto('nariz', -.002, .002)), .9
def c_macaco(t):
    c = mix(rgb('#5d3f25'), rgb('#84592f'), fbm(t.p, 16)); c = c * (.55 + .9 * t.fio(420, 40))[..., None]; ombro = ss(.02, .09, t.f) * ss(.27, .33, t.z) * (1 - t.perto('cabeca', -.01, .01)); c = mix(c, rgb('#c39a5e') * (.7 + .6 * t.fio(420, 40))[..., None], .8 * ombro)
    esc = np.maximum(ss(.24, .13, t.z), t.perto('cauda', -.004, .01) * ss(-.22, -.34, t.f)); c = mix(c, rgb('#1f1713') * (.7 + .6 * t.fio(420, 40))[..., None], .92 * esc)
    cab = t.perto('cabeca', -.002, .012); c = mix(c, rgb('#b98f62') * (.75 + .5 * t.fio(500, 50))[..., None], .8 * cab); cara = t.perto('cara', -.002, .006); c = mix(c, rgb('#d3a184'), cara); topo = np.maximum(ss(.440, .452, t.z), ss(.268, .250, t.f) * ss(.395, .415, t.z)) * cab
    c = mix(c, rgb('#17110e') * (.7 + .6 * t.fio(500, 50))[..., None], topo); costeleta = ss(.036, .046, np.abs(t.x)) * ss(.44, .42, t.z) * ss(.25, .275, t.f) * cab; c = mix(c, rgb('#1c1411'), .85 * costeleta); return mix(c, rgb('#4b3027'), t.perto('nariz', -.002, .003)), .85

# ================================================================ altura do pelo / da pele para o mapa normal
def h_pelo(k=1.): return lambda t: t.fio() * k
def h_la(t): a, _, _ = celulas(t.p, 42, 3); la = t.perto('la', .0, .03); return mix1(t.fio() * .8, 2.6 * (1 - a) + fbm(t.p, 90, 2), la)
def h_escama(t): a, b, _ = celulas(t.p * [1, .8, 1], 22, 4); return 3.2 * ss(0, .3, b - a)
def h_pele(t): return .7 * fbm(t.p, 60, 3) + .5 * t.fio(300, 30)

# ================================================================ anatomia
def x_vaca(F):
    F.add(E_((0, -.42, .60), (.15, .19, .15), k=.09, nome='ubere')); F.add(*[T_([(.055, f, .50, .022, .022), (.06, f, .42, .013, .013)], .02, 'ubere') for f in (-.34, -.48)], par=True)
    F.add(orelha(.21, 1.03, 1.40, (.13, .03, .062), (0, 12, -14)), T_([(.075, 1.06, 1.50, .034, .034), (.15, 1.08, 1.555, .026, .026), (.175, 1.13, 1.63, .010, .010)], .012, 'chifre'), par=True)
    F.add(E_((0, 1.375, 1.115), (.098, .062, .082), k=.05, nome='focinho'), T_([(0, .58, 1.0, .10, .035), (0, .82, 1.10, .11, .02)], .08), E_((.17, -.62, 1.30), (.05, .09, .05), k=.07), E_((-.17, -.62, 1.30), (.05, .09, .05), k=.07))
def x_porco(F): F.add(orelha(.135, .66, .775, (.085, .022, .115), (-42, 22, -14)), par=True); F.add(E_((0, .885, .478), (.078, .024, .066), k=.014, nome='focinho'), T_([(.0, -.60, .62, .014, .014), (.03, -.66, .66, .013, .013), (.0, -.69, .61, .012, .012), (-.025, -.65, .57, .010, .010), (.0, -.68, .53, .007, .007)], .01, 'cauda'))
def x_cavalo(F):
    F.add(orelha(.055, 1.18, 2.02, (.028, .024, .085), (8, 10, -20)), par=True); F.add(E_((0, 1.58, 1.52), (.058, .06, .07), k=.05, nome='focinho'), E_((.055, 1.30, 1.74), (.03, .09, .09), k=.05), E_((-.055, 1.30, 1.74), (.03, .09, .09), k=.05))
    F.add(T_([(0, 1.20, 1.98, .05, .022), (.02, 1.02, 1.90, .085, .035), (.035, .84, 1.74, .10, .04), (.03, .64, 1.58, .07, .03)], .01, 'crina'), T_([(0, 1.24, 1.98, .03, .03), (0, 1.34, 1.86, .02, .025)], .01, 'crina'))
    F.add(T_([(0, -.84, 1.40, .05, .05), (0, -.98, 1.25, .085, .075), (0, -1.04, .90, .10, .085), (0, -1.02, .55, .05, .045), (0, -1.0, .42, .015, .015)], .02, 'crina cauda'.split()[0]))
def x_cao(F): F.add(orelha(.064, .405, .752, (.040, .014, .056), (-32, 26, -24)), par=True); F.add(E_((0, .606, .632), (.019, .015, .014), k=.004, nome='nariz'))
def x_collie(F): F.add(orelha(.064, .405, .712, (.038, .014, .054), (-22, 24, -24)), par=True); F.add(E_((0, .616, .590), (.018, .014, .013), k=.004, nome='nariz'), E_((0, .25, .44), (.135, .12, .17), k=.08), T_([(0, .53, .575, .036, .034), (0, .58, .565, .030, .028)], .02, 'focinho'))
def x_ovelha(F): F.add(orelha(.13, .56, .80, (.07, .018, .032), (0, 20, -10)), par=True); F.add(E_((0, .47, .89), (.09, .07, .055), k=.05, nome='la'), T_([(0, -.52, .66, .05, .05), (0, -.57, .50, .035, .035)], .03, 'la'))
def x_coelho(F): F.add(orelha(.026, .115, .335, (.021, .012, .075), (18, 8, -12)), par=True); F.add(E_((0, -.165, .105), (.03, .03, .03), k=.01, nome='rabo'), E_((0, .215, .205), (.013, .012, .012), k=.02))
def x_queixada(F): F.add(orelha(.075, .43, .60, (.034, .016, .045), (-10, 22, -20)), par=True); F.add(E_((0, .708, .352), (.046, .018, .040), k=.01, nome='focinho'))
def x_capivara(F): F.add(orelha(.082, .50, .728, (.026, .014, .032), (-20, 20, -30)), par=True); F.add(E_((0, .80, .565), (.080, .055, .098), k=.05, nome='focinho'))
def x_pantera(F): F.add(orelha(.076, .645, .848, (.040, .017, .040), (-12, 26, -24)), par=True); F.add(E_((0, .862, .732), (.024, .014, .016), k=.006, nome='nariz'), E_((.030, .825, .695), (.038, .042, .036), k=.022), E_((-.030, .825, .695), (.038, .042, .036), k=.022), E_((0, .80, .655), (.045, .045, .028), k=.03))
def x_jacare(F):
    F.add(E_((.055, .62, .285), (.035, .05, .035), k=.03), E_((-.055, .62, .285), (.035, .05, .035), k=.03), E_((0, 1.06, .185), (.045, .04, .03), k=.03))
    for i, f in enumerate(np.linspace(.36, -1.55, 26)):      # osteodermos: duas fileiras de cristas no dorso, uma na cauda
        z = np.interp(f, [-1.6, -1.2, -.6, -.1, .4], [.17, .20, .29, .335, .30]); h = .03 if f > -.7 else .045
        for x in ((.05, -.05, .11, -.11) if f > -.55 else (.028, -.028) if f > -1.0 else (0,)): F.add(E_((x, f, z - (.012 if abs(x) > .1 else 0)), (.014, .034, h), k=.012))
def x_preguica(F):
    F.add(E_((0, .372, .395), (.074, .048, .068), k=.02, nome='cara'), E_((.043, .392, .400), (.034, .022, .014), (0, 28, 0), k=.004, nome='mascara'), E_((-.043, .392, .400), (.034, .022, .014), (0, -28, 0), k=.004, nome='mascara'), E_((0, .420, .380), (.017, .013, .012), k=.006, nome='nariz'))
    for x, f in ((.15, .28), (.13, -.27)): F.add(*[T_([(x + o, f, .03, .011, .008), (x + o, f + .05, .02, .009, .007), (x + o, f + .085, .004, .004, .004)], .004, 'garra') for o in (-.022, 0, .022)], par=True)

def x_esquilo(F): F.add(orelha(.019, .090, .200, (.012, .008, .019), (8, 10, -16), k=.006), par=True); F.add(E_((0, .166, .149), (.006, .005, .005), k=.002, nome='nariz'), E_((0, .145, .150), (.016, .018, .014), k=.012))
def x_macaco(F):
    F.add(orelha(.062, .272, .415, (.012, .009, .019), (0, 0, -24), k=.006), par=True); F.add(E_((0, .322, .410), (.040, .022, .038), k=.012, nome='cara'), E_((0, .352, .388), (.024, .016, .017), k=.014, nome='cara'), E_((0, .366, .398), (.010, .007, .007), k=.005, nome='nariz'), E_((0, .325, .434), (.036, .016, .008), k=.010))

def musculo(*l): return l
B = {}      # espécie -> anatomia. perna: [raiz, joelho/cotovelo, canela, boleto, ponta] = (x, f, z, h, w)
B['vaca'] = dict(h_jogo=72, cor=c_vaca, alt=h_pelo(.8), tex=1024, tris=11000, ex=x_vaca, olho=(.103, 1.165, 1.345, .027), iris='#1c120c',
    corpo=[(-.82, 1.16, .16, .13), (-.70, 1.10, .28, .25), (-.42, 1.02, .37, .31), (-.08, .97, .41, .36), (.25, .98, .40, .32), (.50, 1.02, .37, .25), (.68, 1.05, .27, .18)],
    pesc=[(.50, 1.14, .27, .15), (.80, 1.26, .20, .11), (1.02, 1.38, .15, .095)], cab=[(1.02, 1.41, .125, .10), (1.15, 1.31, .135, .108), (1.28, 1.19, .105, .088), (1.37, 1.11, .088, .088)],
    dia=[(.17, .50, 1.00, .17, .09), (.17, .41, .72, .10, .07), (.165, .45, .42, .058, .052), (.165, .45, .14, .042, .04), (.165, .49, .035, .062, .055)],
    tra=[(.15, -.56, 1.06, .25, .12), (.19, -.40, .78, .15, .085), (.17, -.68, .50, .062, .045), (.165, -.62, .15, .045, .042), (.165, -.58, .035, .062, .055)],
    cauda=[(-.84, 1.30, .035, .035), (-.93, 1.15, .025, .025), (-.95, .75, .02, .02), (-.95, .55, .05, .045), (-.95, .40, .012, .012)], pisa=.05, passo=(.55, 1.5), corre=(1.1, .75), marcha='trote')
B['porco'] = dict(h_jogo=44, cor=c_porco, alt=h_pele, tex=1024, tris=8000, ex=x_porco, olho=(.108, .735, .645, .014), iris='#2a1a12',
    corpo=[(-.56, .56, .15, .13), (-.44, .54, .23, .20), (-.12, .50, .265, .235), (.20, .51, .255, .22), (.42, .54, .23, .18)], pesc=[(.36, .56, .23, .17), (.52, .60, .20, .15), (.62, .62, .17, .135)],
    cab=[(.60, .62, .185, .15), (.70, .585, .155, .13), (.79, .525, .105, .095), (.865, .485, .072, .074)], dia=[(.12, .36, .50, .12, .07), (.125, .31, .34, .075, .055), (.125, .34, .20, .042, .038), (.125, .335, .08, .032, .03), (.125, .36, .022, .04, .036)],
    tra=[(.12, -.38, .50, .18, .09), (.14, -.30, .34, .11, .065), (.13, -.45, .21, .045, .036), (.13, -.40, .08, .032, .03), (.13, -.375, .022, .04, .036)], cauda=None, pisa=.03, passo=(.34, 1.0), corre=(.65, .5), marcha='trote')
B['cavalo'] = dict(h_jogo=104, cor=c_cavalo, alt=h_pelo(.55), tex=1024, tris=12000, ex=x_cavalo, olho=(.092, 1.285, 1.80, .024), iris='#1a100b',
    corpo=[(-.80, 1.24, .20, .15), (-.66, 1.24, .29, .24), (-.35, 1.20, .31, .27), (0, 1.15, .335, .29), (.32, 1.16, .35, .25), (.55, 1.20, .31, .20), (.68, 1.18, .20, .14)], pesc=[(.50, 1.32, .27, .12), (.76, 1.52, .20, .085), (1.0, 1.72, .15, .072), (1.17, 1.87, .115, .068)],
    cab=[(1.17, 1.90, .095, .068), (1.30, 1.78, .125, .07), (1.44, 1.64, .08, .052), (1.575, 1.51, .06, .05)], dia=[(.15, .50, 1.12, .19, .085), (.155, .42, .88, .105, .065), (.15, .46, .50, .056, .05), (.15, .455, .20, .04, .037), (.15, .52, .045, .062, .055)],
    tra=[(.13, -.52, 1.20, .27, .12), (.17, -.40, .92, .165, .085), (.15, -.70, .58, .062, .045), (.15, -.65, .21, .042, .04), (.15, -.58, .045, .062, .055)], cauda=None, bcauda=[(-.84, 1.40), (-1.02, 1.05), (-1.0, .42)], pisa=.05, passo=(.80, 1.15), corre=(2.2, .55), marcha='galope')
B['cachorro'] = dict(h_jogo=46, cor=c_cao, alt=h_pelo(1.), tex=1024, tris=8000, ex=x_cao, olho=(.041, .498, .692, .0115), iris='#2b1809',
    corpo=[(-.31, .49, .07, .065), (-.24, .475, .105, .085), (-.05, .455, .11, .09), (.12, .435, .135, .10), (.24, .45, .115, .08)], pesc=[(.18, .50, .11, .075), (.30, .59, .085, .062), (.39, .66, .07, .057)], cab=[(.39, .685, .080, .074), (.455, .670, .072, .067), (.515, .632, .047, .043), (.575, .615, .037, .034)],
    dia=[(.065, .20, .45, .075, .04), (.07, .155, .32, .043, .03), (.07, .185, .16, .023, .021), (.07, .185, .06, .019, .019), (.07, .215, .018, .022, .027)], tra=[(.06, -.22, .47, .10, .05), (.075, -.15, .33, .06, .035), (.07, -.29, .175, .022, .019), (.07, -.265, .055, .019, .019), (.07, -.235, .018, .022, .027)],
    cauda=[(-.33, .54, .028, .028), (-.42, .61, .03, .03), (-.46, .72, .03, .03), (-.41, .79, .022, .022), (-.36, .79, .008, .008)], pisa=.02, passo=(.36, .62), corre=(.95, .36), marcha='galope')
B['collie'] = dict(h_jogo=54, cor=c_collie, alt=h_pelo(1.5), tex=1024, tris=8500, ex=x_collie, olho=(.041, .500, .650, .0115), iris='#5a3312', relevo=lambda q: -.012 * fbm(q, (34, 9, 20), 2, 3) * ss(.12, .28, q[..., 2]) * ss(.44, .36, q[..., 1]),
    corpo=[(-.31, .455, .09, .085), (-.24, .435, .125, .105), (-.05, .41, .135, .11), (.12, .40, .15, .12), (.24, .42, .13, .10)], pesc=[(.18, .47, .13, .095), (.30, .55, .105, .08), (.39, .615, .078, .064)], cab=[(.39, .645, .080, .076), (.455, .630, .071, .068), (.52, .592, .046, .042), (.585, .575, .035, .032)],
    dia=[(.068, .20, .41, .085, .045), (.07, .155, .29, .05, .034), (.07, .185, .15, .027, .024), (.07, .185, .055, .021, .021), (.07, .215, .018, .023, .028)], tra=[(.06, -.22, .43, .115, .06), (.075, -.15, .30, .072, .042), (.07, -.29, .165, .028, .022), (.07, -.265, .055, .021, .021), (.07, -.235, .018, .023, .028)],
    cauda=[(-.33, .50, .035, .035), (-.46, .46, .055, .045), (-.60, .44, .062, .05), (-.72, .50, .035, .03), (-.77, .54, .01, .01)], pisa=.02, passo=(.34, .60), corre=(.95, .35), marcha='galope')
B['ovelha'] = dict(h_jogo=54, cor=c_ovelha, alt=h_la, tex=1024, tris=9000, ex=x_ovelha, olho=(.062, .575, .825, .0125), iris='#c79a3a', relevo=lambda q: -.030 * (fbm(q, 17, 2, 3) - .35) * ss(.36, .46, q[..., 2]) * ss(.56, .48, q[..., 1]), nc='la',
    corpo=[(-.50, .66, .15, .14), (-.40, .64, .22, .20), (-.10, .61, .255, .235), (.18, .62, .245, .22), (.36, .66, .19, .165)], pesc=[(.28, .70, .18, .15), (.42, .78, .14, .115), (.49, .82, .11, .09)], cab=[(.49, .845, .088, .074), (.57, .805, .080, .068), (.65, .750, .058, .052), (.70, .720, .047, .045)],
    dia=[(.10, .26, .60, .10, .06), (.105, .22, .42, .05, .04), (.105, .245, .25, .028, .026), (.105, .245, .09, .022, .021), (.105, .265, .022, .03, .028)], tra=[(.10, -.34, .60, .14, .07), (.12, -.26, .44, .075, .05), (.11, -.39, .28, .028, .024), (.11, -.355, .09, .022, .021), (.11, -.335, .022, .03, .028)], cauda=None, pisa=.025, passo=(.34, .95), corre=(.7, .5), marcha='trote')
B['ovelha_tosquiada'] = dict(B['ovelha'], cor=c_tosquiada, alt=h_pele, relevo=None, corpo=[(f, z, h * .80, w * .74) for f, z, h, w in B['ovelha']['corpo']], pesc=[(f, z, h * .72, w * .70) for f, z, h, w in B['ovelha']['pesc']])
B['coelho'] = dict(h_jogo=30, cor=c_coelho, alt=h_pelo(1.1), tex=512, tris=5000, ex=x_coelho, olho=(.031, .165, .235, .0095), iris='#1b0f0a',
    corpo=[(-.13, .105, .055, .05), (-.075, .115, .082, .066), (-.01, .115, .078, .060), (.055, .115, .062, .046)], pesc=[(.05, .14, .05, .038), (.085, .18, .042, .035), (.105, .205, .04, .035)], cab=[(.105, .225, .044, .038), (.145, .226, .042, .036), (.185, .212, .030, .026), (.21, .20, .02, .02)],
    dia=[(.032, .055, .105, .035, .02), (.034, .04, .072, .018, .014), (.034, .062, .045, .012, .011), (.034, .062, .018, .010, .010), (.034, .085, .010, .010, .011)], tra=[(.045, -.075, .10, .055, .026), (.055, -.01, .068, .032, .02), (.052, -.115, .032, .014, .012), (.052, -.07, .014, .012, .012), (.052, .0, .011, .011, .013)], cauda=None, pisa=.012, passo=(.22, .45), corre=(.5, .32), marcha='pulo')
B['queixada'] = dict(h_jogo=50, cor=c_queixada, alt=h_pelo(1.7), tex=1024, tris=7500, ex=x_queixada, olho=(.068, .530, .487, .011), iris='#120b08', relevo=lambda q: -.018 * fbm(q, (40, 8, 22), 2, 3) * ss(.35, .5, q[..., 2]),
    corpo=[(-.42, .40, .09, .085), (-.33, .40, .145, .12), (-.08, .385, .165, .135), (.14, .39, .175, .135), (.28, .41, .16, .115)], pesc=[(.24, .44, .165, .11), (.36, .47, .145, .10), (.44, .485, .125, .09)], cab=[(.44, .48, .125, .098), (.53, .445, .102, .080), (.62, .385, .063, .055), (.695, .355, .043, .044)],
    dia=[(.075, .22, .36, .08, .045), (.08, .185, .24, .042, .032), (.08, .205, .135, .022, .02), (.08, .20, .055, .017, .017), (.08, .22, .016, .023, .02)], tra=[(.075, -.28, .37, .115, .055), (.085, -.21, .24, .06, .04), (.08, -.32, .145, .022, .018), (.08, -.285, .055, .017, .017), (.08, -.265, .016, .023, .02)], cauda=None, pisa=.02, passo=(.28, .7), corre=(.75, .38), marcha='galope')
B['capivara'] = dict(h_jogo=56, cor=c_capivara, alt=h_pelo(1.6), tex=1024, tris=7000, ex=x_capivara, olho=(.083, .625, .668, .0135), iris='#140c08', nada=True,
    corpo=[(-.48, .39, .15, .13), (-.38, .405, .225, .18), (-.10, .395, .235, .195), (.16, .405, .22, .175), (.32, .44, .185, .145)], pesc=[(.30, .46, .165, .125), (.44, .53, .14, .108), (.53, .575, .125, .095)], cab=[(.50, .60, .130, .100), (.61, .592, .122, .092), (.71, .572, .110, .083), (.775, .560, .098, .076)],
    dia=[(.09, .28, .36, .09, .05), (.10, .24, .22, .048, .036), (.10, .26, .13, .028, .025), (.10, .26, .05, .022, .023), (.10, .30, .018, .02, .032)], tra=[(.09, -.34, .36, .15, .075), (.11, -.25, .23, .08, .05), (.10, -.38, .13, .030, .026), (.10, -.34, .045, .023, .025), (.10, -.29, .018, .02, .034)], cauda=None, pisa=.02, passo=(.30, .85), corre=(.75, .42), marcha='galope')
B['pantera'] = dict(h_jogo=66, cor=c_pantera, alt=h_pelo(.5), tex=1024, tris=9500, ex=x_pantera, olho=(.052, .765, .772, .0145), iris='#d9a514', brilha=True,
    corpo=[(-.52, .56, .09, .08), (-.42, .55, .135, .105), (-.12, .52, .135, .105), (.16, .505, .165, .12), (.36, .53, .145, .105), (.44, .54, .10, .08)], pesc=[(.34, .60, .145, .105), (.49, .68, .122, .096), (.60, .74, .104, .092)], cab=[(.62, .755, .102, .098), (.70, .752, .096, .093), (.765, .722, .068, .066), (.81, .705, .054, .055)],
    dia=[(.09, .32, .54, .115, .055), (.095, .27, .37, .062, .043), (.095, .30, .19, .036, .032), (.095, .30, .07, .028, .029), (.095, .345, .023, .027, .039)], tra=[(.085, -.38, .55, .145, .065), (.10, -.27, .38, .085, .048), (.095, -.46, .21, .032, .027), (.095, -.42, .065, .027, .028), (.095, -.375, .023, .027, .038)],
    cauda=[(-.54, .60, .034, .034), (-.70, .50, .028, .028), (-.90, .30, .026, .026), (-1.10, .26, .026, .026), (-1.25, .36, .022, .022), (-1.29, .43, .01, .01)], pisa=.025, passo=(.62, 1.05), corre=(1.9, .5), marcha='galope')
B['jacare'] = dict(h_jogo=34, cor=c_jacare, alt=h_escama, tex=1024, tris=11000, ex=x_jacare, olho=(.074, .635, .305, .015), iris='#b8a13a', brilha=True, nada=True, deitado=True,
    corpo=[(-.62, .20, .095, .105), (-.45, .205, .115, .15), (-.10, .21, .125, .19), (.22, .21, .11, .165), (.40, .21, .09, .12)], pesc=[(.36, .21, .09, .115), (.48, .22, .08, .105), (.56, .225, .078, .11)], cab=[(.56, .225, .078, .115), (.70, .205, .066, .105), (.86, .175, .045, .078), (1.09, .16, .036, .062)],
    dia=[(.12, .26, .19, .055, .05), (.23, .20, .15, .04, .04), (.27, .27, .08, .028, .028), (.27, .30, .03, .022, .028), (.27, .36, .014, .014, .042)], tra=[(.12, -.42, .19, .075, .06), (.25, -.34, .16, .055, .05), (.28, -.46, .08, .034, .032), (.28, -.42, .03, .024, .03), (.28, -.34, .014, .014, .045)],
    cauda=[(-.58, .20, .095, .10), (-.90, .16, .085, .065), (-1.25, .12, .075, .04), (-1.60, .10, .055, .02), (-1.82, .10, .02, .01)], pisa=.012, passo=(.30, 1.3), corre=(.45, .6), marcha='trote')
B['preguica'] = dict(h_jogo=44, cor=c_preguica, alt=h_pelo(2.2), tex=1024, tris=8000, ex=x_preguica, olho=(.033, .404, .405, .0085), iris='#0c0705', relevo=lambda q: -.016 * fbm(q, (44, 10, 26), 2, 3) * ss(.32, .26, q[..., 1]) * ss(.05, .1, q[..., 2]), pendura=True,
    corpo=[(-.24, .27, .08, .08), (-.16, .28, .115, .105), (.0, .285, .115, .105), (.13, .30, .10, .09)], pesc=[(.10, .33, .085, .075), (.20, .37, .068, .062), (.26, .39, .066, .066)], cab=[(.27, .405, .088, .090), (.315, .402, .086, .088), (.35, .392, .066, .068)],
    dia=[(.09, .13, .30, .058, .045), (.14, .13, .19, .042, .036), (.15, .20, .09, .034, .03), (.15, .24, .04, .028, .027), (.15, .28, .022, .02, .026)], tra=[(.08, -.16, .27, .065, .05), (.13, -.13, .17, .045, .038), (.13, -.23, .09, .035, .03), (.13, -.28, .04, .028, .027), (.13, -.25, .022, .02, .026)], cauda=None, pisa=.01, passo=(.18, 2.2), corre=(.22, 1.1), marcha='passo')
B['esquilo'] = dict(h_jogo=30, cor=c_esquilo, alt=h_pelo(1.3), tex=512, tris=5000, ex=x_esquilo, olho=(.0235, .122, .173, .0075), iris='#120a07', senta=1.05, relevo=lambda q: -.008 * fbm(q, (60, 60, 26), 2, 3) * ss(-.12, -.16, q[..., 1]),
    corpo=[(-.105, .084, .042, .037), (-.062, .092, .060, .049), (-.005, .090, .056, .043), (.045, .092, .046, .035)], pesc=[(.040, .108, .040, .030), (.066, .135, .033, .028), (.082, .152, .031, .028)], cab=[(.082, .166, .034, .030), (.112, .167, .032, .028), (.140, .156, .021, .019), (.158, .149, .013, .013)],
    dia=[(.025, .044, .085, .026, .016), (.027, .032, .058, .014, .012), (.027, .050, .036, .009, .009), (.027, .050, .014, .008, .008), (.027, .068, .008, .007, .009)], tra=[(.034, -.060, .080, .042, .021), (.042, -.010, .054, .024, .016), (.040, -.088, .028, .011, .010), (.040, -.056, .012, .009, .010), (.040, -.004, .009, .008, .010)],
    cauda=[(-.112, .098, .015, .015), (-.150, .112, .030, .026), (-.182, .165, .041, .035), (-.182, .235, .043, .037), (-.158, .292, .036, .031), (-.150, .332, .012, .012)], pisa=.01, passo=(.18, .40), corre=(.5, .30), marcha='pulo')
B['macaco'] = dict(h_jogo=44, cor=c_macaco, alt=h_pelo(1.2), tex=1024, tris=8000, ex=x_macaco, olho=(.0190, .3375, .4215, .0082), iris='#3a1c0c', mira=(.22, .97, .05), senta=1.12, quebra=True,
    corpo=[(-.200, .300, .055, .052), (-.140, .300, .083, .070), (-.020, .290, .084, .070), (.100, .302, .094, .080), (.165, .315, .078, .064)], pesc=[(.130, .335, .070, .056), (.190, .372, .056, .049), (.232, .400, .051, .049)], cab=[(.232, .413, .064, .060), (.272, .420, .066, .061), (.310, .408, .048, .047), (.342, .394, .030, .031)],
    dia=[(.060, .130, .310, .045, .032), (.068, .100, .200, .026, .022), (.066, .130, .100, .018, .017), (.066, .135, .032, .014, .015), (.066, .165, .013, .011, .017)], tra=[(.055, -.140, .310, .062, .038), (.066, -.080, .200, .036, .027), (.062, -.165, .100, .019, .018), (.062, -.150, .032, .015, .016), (.062, -.105, .013, .011, .018)],
    cauda=[(-.210, .325, .023, .023), (-.300, .350, .020, .020), (-.400, .440, .019, .019), (-.465, .560, .018, .018), (-.450, .670, .016, .016), (-.395, .705, .014, .014), (-.360, .660, .010, .010)], pisa=.015, passo=(.32, .70), corre=(.90, .42), marcha='galope')

# ================================================================ movimento
def giro(v, a): c, s = math.cos(a), math.sin(a); return np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c])
class Anda:
    def __init__(s, d):
        s.d = d; sag = lambda l: [np.array(p[1:3], float) for p in l]; s.J = {'D': sag(d['dia']), 'T': sag(d['tra'])}; s.piv = {'D': np.array(d['corpo'][len(d['corpo']) // 2][:2], float)}; s.piv['T'] = np.array([d['tra'][0][1], d['corpo'][1][1]], float)
        s.nk = [np.array(d['pesc'][0][:2], float), np.array(d['pesc'][len(d['pesc']) // 2][:2], float), np.array(d['cab'][0][:2], float), np.array(d['cab'][-1][:2], float)]
    def perna(s, w, alvo, pe, base, raiz, flex=0., x0=None):
        """IK numérica no plano sagital: ângulos dos 4 segmentos para o BOLETO/ponta alcançar `alvo`; `pe` = giro global do casco; `base` = (giro, posição do quadril)"""
        from scipy.optimize import least_squares
        J = s.J[w]; seg = [J[i + 1] - J[i] for i in range(4)]; L = sum(np.linalg.norm(v) for v in seg); f = flex * np.array([.35, -1.0, 1.0, .5] if w == 'D' else [.6, -1.0, .9, -.4]) * (1 if w == 'D' else 1); reg = np.array([.06, .06, .09, .03])
        def res(a):
            g = base[0]; p = np.array(base[1], float)
            for i in range(4): g += a[i]; p = p + giro(seg[i], g)
            return np.concatenate([(p - alvo) / L * 12, reg * (a - f) * 3, [(g - pe) * .35]])
        return least_squares(res, x0 if x0 is not None else f * .5, max_nfev=25).x
    def pose(s, pes, raiz=(0, 0), pr=0., pp=0., pescoco=(0, 0, 0), cauda=(0, 0, 0), yaw=None, flex=None, x0=None):
        """pes: {'DE': (alvo f, z, giro do casco)}; pr/pp = inclinação da pelve/peito -> dicionário de rotações"""
        R = {'raiz': (pr, 0, 0), 'peito': (pp, 0, 0), 'pesc1': (pescoco[0], 0, 0), 'pesc2': (pescoco[1], 0, 0), 'cabeca': (pescoco[2], 0, 0)}
        for i in range(3): R[f'cauda{i + 1}'] = (cauda[i], 0, 0)
        o = np.array(raiz, float); piT = s.piv['T'] + o; piD = piT + giro(s.piv['D'] - s.piv['T'], pr)
        for k, (af, az, g) in pes.items():
            w = k[0]; ang = pr if w == 'T' else pr + pp; q = piT + giro(s.J['T'][0] - s.piv['T'], pr) if w == 'T' else piD + giro(s.J['D'][0] - s.piv['D'], pr + pp)
            a = s.perna(w, np.array([af, az]), g, (ang, q), None, (flex or {}).get(k, 0), (x0 or {}).get(k)); 
            if x0 is not None: x0[k] = a
            for i, n in enumerate(('sup', 'inf', 'can', 'pe')): R[f'{k}_{n}'] = (float(a[i]), 0, 0)
        if yaw:
            for n, y in yaw.items(): R[n] = (R.get(n, (0, 0, 0))[0], y, 0)
        return R
    def ciclo(s, n, dur, passada, fases, apoio, alto, sobe, incl=0., pp=0., cab=0., cauda=(0, 0, 0), rebola=0., onda=0., N=20):
        q = []; x0 = {}; 
        for i in range(N + 1):
            u = i / N; pes = {}; fx = {}
            for k, fa in fases.items():
                w = k[0]; J = s.J[w][4]; v = (u + fa) % 1
                if v < apoio: e = v / apoio; f = passada * apoio * (.5 - e); z = 0; g = -.25 * ss(.7, 1, e); fl = 0
                else: e = (v - apoio) / (1 - apoio); f = passada * apoio * (-.5 + ss(0, 1, e)); z = alto * math.sin(math.pi * e) ** 1.0; g = -.9 * math.sin(math.pi * min(1, e * 1.25)) if e < .8 else .1; fl = math.sin(math.pi * e)
                pes[k] = (J[0] + f, J[1] + z, g); fx[k] = fl * .8
            a = 2 * math.pi * u; yaw = {'peito': rebola * math.sin(a), 'raiz': -rebola * math.sin(a) * .6}
            for j in range(3): yaw[f'cauda{j + 1}'] = onda * math.sin(a - 1.1 * (j + 1))
            q.append((u * dur, s.pose(pes, (0, sobe * math.cos(2 * a if len(set(fases.values())) == 4 and s.d['marcha'] != 'x' and abs(incl) < .01 else a)), incl * math.sin(a), pp * math.sin(a + 1.2), (cab * math.sin(2 * a) - pp * math.sin(a + 1.2) * .5, 0, -cab * .5 * math.sin(2 * a)), cauda, yaw, fx, x0), (0, 0, 0)))
            q[-1] = (q[-1][0], q[-1][1], (0, 0, sobe * math.cos(2 * a if abs(incl) < .01 else a)))
        return q
    def clipes(s):
        d = s.d; C = {}; J = s.J; parado = {k: (*J[k[0]][4], 0.) for k in ('DE', 'DD', 'TE', 'TD')}; hz = d['corpo'][len(d['corpo']) // 2][1]; tam = J['D'][0][1]; low = d.get('deitado')
        q = []
        for i in range(17):
            u = i / 16; a = 2 * math.pi * u; b = .006 * tam * math.sin(2 * a); yaw = {'cabeca': .10 * math.sin(a), 'pesc1': .10 * math.sin(a), 'cauda1': .12 * math.sin(a * 2), 'cauda2': .18 * math.sin(a * 2 - .7), 'cauda3': .2 * math.sin(a * 2 - 1.4)}
            q.append((u * 4, s.pose(parado, (0, b), 0, 0, (.03 * math.sin(a), 0, -.02 * math.sin(a)), (0, 0, 0), yaw), (0, 0, b)))
        C['idle'] = q
        L4 = {'TE': 0, 'DE': .75, 'TD': .5, 'DD': .25}; TR = {'TE': 0, 'DD': 0, 'TD': .5, 'DE': .5}; GA = {'TE': 0, 'TD': .9, 'DE': .52, 'DD': .42}; PU = {'TE': 0, 'TD': 0, 'DE': .45, 'DD': .40}
        ps, du = d['passo']; m = d['marcha']; s.vel = {'walk': ps / du}
        if m == 'pulo': C['walk'] = s.ciclo('walk', du, ps, PU, .55, .035, .018, .16, .12, 0, N=16)
        else: C['walk'] = s.ciclo('walk', du, ps, L4, .64, tam * (.05 if low else .10), tam * .010, 0, 0, .035, rebola=.10 if low else .025, onda=.22 if low else .06)
        ps, du = d['corre']; s.vel['run'] = ps / du
        C['run'] = s.ciclo('run', du, ps, {'trote': TR, 'galope': GA, 'pulo': PU, 'passo': L4}[m], .42 if m != 'passo' else .6, tam * (.08 if low else .2), tam * .035, {'galope': .10, 'pulo': .22}.get(m, 0), {'galope': .14, 'pulo': .16}.get(m, 0), .03, (.25, .1, 0) if m == 'galope' else (0, 0, 0), .10 if low else .02, .25 if low else .05, N=16)
        # comer: o focinho desce até o chão (IK do pescoço)
        from scipy.optimize import least_squares
        P = s.nk; L = [P[i + 1] - P[i] for i in range(3)]; pp = -.10 if not low else 0
        def desce(alvo_z, frente=0.):
            def r(a):
                p = giro(P[0] - s.piv['D'], pp) + s.piv['D']; g = pp
                for i in range(3): g += a[i]; p = p + giro(L[i], g)
                return [(p[1] - alvo_z) * 14 / tam, (p[0] - (P[3][0] + frente) + .25 * tam) * 1.2 / tam, .5 * a[0], .6 * a[1], 1.0 * (a[2] - .15)]
            return least_squares(r, [-.5, -.4, .1], bounds=(-1.5, 1.2)).x
        fim = desce(max(.035, d['cab'][-1][2] * .9)); q = []
        for i in range(17):
            u = i / 16; a = 2 * math.pi * u; k = fim + np.array([.03 * math.sin(a), 0, .10 * abs(math.sin(2 * a))]); q.append((u * 3, s.pose(parado, (0, 0), 0, pp, k, (0, 0, 0), {'cabeca': .10 * math.sin(a), 'cauda1': .1 * math.sin(2 * a), 'cauda2': .15 * math.sin(2 * a - .8)}), (0, 0, 0)))
        C['eat'] = q
        # deitar: a barriga encosta no chão e as pernas dobram para baixo do corpo
        bar = min(z - h for _, z, h, _ in d['corpo']); desc = -(bar - .01) if not low else -(bar - .005); q = []; tA = tam - 0
        dob = {k: ((J[k[0]][0][0] + (.10 if k[0] == 'D' else .16) * tam, .05 * tam + .01, (-1.3 if k[0] == 'D' else -.1))) for k in parado}; nk = desce(max(.05, d['cab'][-1][2]) - desc + .02 * tam) if not d.get('marcha') == 'pulo' else np.array([-.2, -.1, .1])
        lying = s.pose(dob if not low else parado, (0, desc), 0, 0, nk, (-.2, -.1, 0), {'cauda2': .5}, {k: 1.6 for k in dob})
        for i in range(9):
            a = 2 * math.pi * i / 8; r = dict(lying); r['peito'] = (.012 * math.sin(a), 0, 0); q.append((i / 8 * 4, r, (0, 0, desc)))
        C['sleep'] = q
        if d.get('nada'):
            q = []
            for i in range(17):
                u = i / 16; a = 2 * math.pi * u; pes = {k: (J[k[0]][4][0] + (-.25 * tam if low else 0) + .22 * tam * math.sin(a + f), J[k[0]][4][1] + .18 * tam, -.6) for k, f in (('DE', 0), ('DD', math.pi), ('TE', math.pi), ('TD', 0))}
                y = {'peito': .06 * math.sin(a), 'cauda1': .30 * math.sin(a - .8), 'cauda2': .42 * math.sin(a - 1.7), 'cauda3': .5 * math.sin(a - 2.6), 'cabeca': -.05 * math.sin(a)}; q.append((u * (1.8 if low else 1.1), s.pose(pes, (0, 0), 0, 0, (.05, .05, 0) if not low else (0, 0, 0), (0, 0, 0), y), (0, 0, 0)))
            C['swim'] = q
        if d.get('pendura'):      # de barriga para cima, agarrada no galho: a raiz gira 180° e as garras ficam no alto (origem do modelo = o galho)
            q = []; hz2 = s.piv['T'][1]
            for i in range(17):
                u = i / 16; a = 2 * math.pi * u; pes = {k: (J[k[0]][4][0] - (.05 if k[0] == 'D' else -.03), J[k[0]][4][1] - .03, .3) for k in parado}; r = s.pose(pes, (0, 0), 0, 0, (.35 + .05 * math.sin(a), .25, .2), (0, 0, 0), {'cabeca': .15 * math.sin(a)}); r['raiz'] = (.02 * math.sin(a), 0, math.pi); q.append((u * 5, r, (0, 0, -2 * hz2)))
            C['hang'] = q
        if d.get('senta'):      # sentado no traseiro, tronco em pé: come segurando com as mãos (sit); o macaco também bate a pedra no coco (crack)
            pr = d['senta']; piT = s.piv['T']; bar = d['corpo'][1][2]; desc = -(piT[1] - bar * .92); nk = np.array([-pr * .42, -pr * .38, -pr * .16])
            def boca(k):
                p = piT + np.array([0, desc]) + giro(s.nk[0] - piT, pr); g = pr
                for i in range(3): g += k[i]; p = p + giro(s.nk[i + 1] - s.nk[i], g)
                return p
            pe = {k: (J['T'][4][0] + .30 * tam, J['T'][4][1], 0.) for k in ('TE', 'TD')}; cd = (-pr, 0, 0)
            def senta(n, dur, mao, cab):
                q = []; x0 = {}
                for i in range(n + 1):
                    u = i / n; k = nk + np.array([0, 0, cab(u)]); b = boca(nk); m = mao(u, b); r = s.pose({**pe, 'DE': (*m, .9), 'DD': (*m, .9)}, (0, desc), pr, 0, k, cd, {'cauda2': .10 * math.sin(2 * math.pi * u), 'cauda3': .16 * math.sin(2 * math.pi * u - .8)}, {'DE': 1.2, 'DD': 1.2, 'TE': 1.4, 'TD': 1.4}, x0)
                    for l, sx in (('DE', 1), ('DD', -1)): a = r[l + '_inf']; r[l + '_inf'] = (a[0], -sx * .30, 0)
                    q.append((u * dur, r, (0, 0, desc)))
                return q
            C['sit'] = senta(16, 2.4, lambda u, b: (b[0] + .02 * tam, b[1] - (.10 + .10 * max(0, math.sin(2 * math.pi * u))) * tam), lambda u: .07 * math.sin(8 * math.pi * u))
            if d.get('quebra'): C['crack'] = senta(16, .9, lambda u, b: (b[0] + .30 * tam, (b[1] + .30 * tam) * (1 - (z := ss(.45, .62, u) * (1 - ss(.70, .98, u)))) + .30 * tam * z), lambda u: -.12)
        return C

# ================================================================ montagem
def forma(d):
    F = Forma(); st = lambda l: [(0, *s) for s in l]
    F.add(T_(st(d['corpo']), .05, d.get('nc', 'corpo'))); ez = d['corpo'][0][1]; k = .06 * min(1, d['dia'][0][2] / .5 + .2)
    F.add(T_(st(d['pesc']), k, d.get('nc', 'pescoco')), T_(st(d['cab']), k * .5, 'cabeca')); F.add(T_(d['dia'], k * .6, 'perna'), T_(d['tra'], k * .6, 'perna'), par=True)
    if d.get('cauda'): F.add(T_(st(d['cauda']), k * .35, 'cauda'))
    d['ex'](F); ox, of, oz, r = d['olho']; F.add(E_((ox - r * .55, of - r * .25, oz), (r * 1.35, r * 1.6, r * 1.45), k=r * .9, nome='palpebra'), par=True); F.relevo = d.get('relevo'); return F
def ossos_de(d):
    c = d['corpo']; v = lambda t, x=0: (x, t[0], t[1]); m = c[len(c) // 2]; O = {'raiz': (None, (0, d['tra'][0][1], c[1][1]), v(m)), 'peito': ('raiz', v(m), v(d['pesc'][0]))}
    pm = d['pesc'][len(d['pesc']) // 2]; O['pesc1'] = ('peito', v(d['pesc'][0]), v(pm)); O['pesc2'] = ('pesc1', v(pm), v(d['cab'][0])); O['cabeca'] = ('pesc2', v(d['cab'][0]), v(d['cab'][-1]))
    cd = d.get('bcauda') or ([t[:2] for t in d['cauda']] if d.get('cauda') else None)
    if cd:
        P = np.array(cd, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; g = [np.array([np.interp(t * s[-1], s, P[:, i]) for i in (0, 1)]) for t in (0, .33, .66, 1)]
        for i in range(3): O[f'cauda{i + 1}'] = ('raiz' if i == 0 else f'cauda{i}', v(g[i]), v(g[i + 1]))
    for w, l in (('D', d['dia']), ('T', d['tra'])):
        for sd, sx in (('E', 1), ('D', -1)):
            for i, n in enumerate(('sup', 'inf', 'can', 'pe')): O[f'{w}{sd}_{n}'] = (('peito' if w == 'D' else 'raiz') if i == 0 else f'{w}{sd}_' + ('sup', 'inf', 'can')[i - 1], (sx * l[i][0], *l[i][1:3]), (sx * l[i + 1][0], *l[i + 1][1:3]))
    return O
def pesos(V, F, O, d, fixos):
    N = list(O); W = np.zeros((len(V), len(N)), np.float32); cab = np.array([0, *d['cab'][0][:2]]); esc = d['corpo'][len(d['corpo']) // 2][2]
    raio = {'raiz': d['corpo'][1][2], 'peito': d['corpo'][-3][2], 'pesc1': d['pesc'][0][2], 'pesc2': d['pesc'][1][2], 'cabeca': d['cab'][1][2]}
    for i, n in enumerate(N):
        _, a, b = O[n]; a, b = np.array(a, float), np.array(b, float); ab = b - a; t = np.clip((V - a) @ ab / (ab @ ab), 0, 1); dd = np.linalg.norm(V - a - t[:, None] * ab, axis=1)
        if n[2:3] == '_':
            j = ('sup', 'inf', 'can', 'pe').index(n[3:]); l = d['dia'] if n[0] == 'D' else d['tra']; r = (l[j][3] + l[j + 1][3]) / 2 * (.8 if j == 0 else 1.0); sx = 1 if n[1] == 'E' else -1
            w = 1 / ((dd / r) ** 4 + .02) * (ss(-.01, .03, sx * V[:, 0]) if d['dia'][0][0] > .05 else (sx * V[:, 0] > 0))
            if j: w = w * ss(l[1][2] + (l[0][2] - l[1][2]) * .75, l[1][2] * .9 + .1 * l[0][2], V[:, 2] if not d.get('deitado') else -np.abs(V[:, 0]) + l[1][2] + l[1][0] * .7)
        else: r = raio.get(n) or max(.03, esc * .12); w = 1 / ((dd / r) ** 4 + .02)
        W[:, i] = w
    W /= W.sum(1, keepdims=True); W = suaviza_pesos(W, F, 5)
    W[fixos] = 0; W[fixos, N.index('cabeca')] = 1; return N, W

def faz(nome, rascunho=False):
    import bpy
    d = B[nome]; limpa(); F = forma(d); V, Fc = F.malha(130 if rascunho else 230); o = objeto(nome, V, Fc); reduz(o, d['tris'])
    Vb = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); Fb = [tuple(p.vertices) for p in o.data.polygons]; ox, of, oz, r = d['olho']
    e1 = esfera((ox, of, oz), r * 1.12); e2 = esfera((-ox, of, oz), r * 1.12); bpy.data.objects.remove(o); Vt, Ft, q = junta((Vb, Fb), e1, e2); o = objeto(nome, Vt, Ft); o.data.shade_smooth(); uv_auto(o)
    T = 256 if rascunho else d['tex']; P, N, M = raster(o, T); p, n = P[M], N[M]; t = Tinta(F, p, n); cor, rug = d['cor'](t); alt = d['alt'](t); rug = np.broadcast_to(np.asarray(rug, np.float32), p.shape[:1]).copy()
    esc = d['corpo'][len(d['corpo']) // 2][2]; ao = np.ones(len(p), np.float32)
    for k in (.10, .25, .5): h = k * esc; ao *= .55 + .45 * np.clip(F.sdf(p + n * h, False) / h, 0, 1)
    ao = np.clip(ao * 1.05, 0, 1); cor = cor * (.55 + .45 * ao)[..., None]; olho = np.minimum(np.linalg.norm(p - [ox, of, oz], axis=1), np.linalg.norm(p - [-ox, of, oz], axis=1)) < r * 1.17      # os olhos têm ilhas próprias: a pupila olha para fora/frente
    if olho.any():
        eixo = np.array(d.get('mira', (.80, .58, .08))); eixo /= np.linalg.norm(eixo); q2 = (p[olho] - np.where(p[olho][:, :1] > 0, 1, -1) * [ox, 0, 0] - [0, of, oz]) / r * [[1, 1, 1]]; ca = (q2 * np.where(p[olho][:, :1] > 0, 1, -1) ** np.array([1, 0, 0]) * 1) @ eixo; ca = ca / (np.linalg.norm(q2, axis=1) + 1e-9)
        ci = mix(mix(rgb('#0b0706'), rgb(d['iris']), ss(.60, .72, ca)), rgb('#050404'), ss(.90, .93, ca)); cor[olho] = ci; rug[olho] = .06; alt[olho] = 0; ao[olho] = 1
    def tela(v, z=0.): a = np.full((T, T) + v.shape[1:], z, np.float32); a[M] = v; return a
    ic = imagem(nome + '_cor', vaza(tela(np.clip(cor, 0, 1)), M)); dens = T / 1024; ino = imagem(nome + '_normal', normal_de(tela(alt.astype(np.float32)), M, 1.5 * dens), True)
    iorm = imagem(nome + '_orm', vaza(tela(np.stack([ao, rug, np.zeros_like(ao)], -1)), M), True); o.data.materials.append(material(nome, ic, ino, iorm, dupla=False))
    O = ossos_de(d); arm = esqueleto(O, nome); Vv = bl(np.array([v.co[:] for v in o.data.vertices], np.float32)); No, W = pesos(Vv, [tuple(p.vertices) for p in o.data.polygons], O, d, np.arange(len(Vv)) >= len(Vb)); prende(o, arm, No, W)
    an = Anda(d); C = an.clipes()
    for k, q in C.items(): grava_clipe(arm, k, q)
    arq = os.path.join(SAIDA, 'bichos', nome + '.glb'); exporta(arq, [arm, o], True); alto = float(Vv[:, 2].max())
    return dict(arquivo=f'bichos/{nome}.glb', altura_m=round(alto, 3), altura_jogo_px=d['h_jogo'], clipes={k: round(q[-1][0], 2) for k, q in C.items()}, vel_mps={k: round(v, 2) for k, v in an.vel.items()}, brilho_olhos=bool(d.get('brilha')), olho=list(d['olho'][:3]))

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or list(B)
    for n in a:
        r = faz(n, '--rascunho' in sys.argv); f = os.path.join(SAIDA, 'bichos', n + '.json'); json.dump(r, open(f, 'w', encoding='utf8'), ensure_ascii=False)
