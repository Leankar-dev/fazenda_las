#!/usr/bin/env python
"""Elias, Karen e Leandro em 3D (MakeHuman/MPFB: malha, peles, roupas e cabelos CC0).   uso: python tools/3d/pessoas.py [elias karen leandro]
Precisa de: MPFB (extensão gratuita do Blender) em FAZENDA3D_MPFB=<mpfb.zip> e o pacote CC0 `makehuman_system_assets` descompactado em FAZENDA3D_MH=<pasta>.
A roupa é repintada no espaço 3D para bater com docs/imagem_fazendeiro.jpeg, imagem_fazendeira.jpeg e fazendeiro_Leandro.jpeg. Esqueleto com nomes do Mixamo; clipes próprios: idle, walk, run, use, water, ride, fish."""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from comum import *
os.environ.setdefault('BLENDER_USER_RESOURCES', os.path.join(CACHE, 'blenduser'))
MH = os.environ.get('FAZENDA3D_MH', os.path.join(CACHE, 'mh')); MPFB = os.environ.get('FAZENDA3D_MPFB', os.path.join(CACHE, 'mpfb.zip'))

QUEM = {
    'elias': dict(gen=1., idade=.52, musc=.72, peso=.5, alt=.62, pele='young_caucasian_male2', roupa='male_casualsuit03', sapato='shoes01', cabelo='short02', cab_cor='#5b3a20', chapeu=True, barba=('#4a2f1b', .75), camisa=('xadrez', '#4a4668', '#23243c', '#7d6f8f'), colete='#4a3b2a', calca='#3b5675'),
    'karen': dict(gen=0., idade=.5, musc=.55, peso=.48, alt=.55, pele='young_caucasian_female', roupa='female_casualsuit01', sapato='shoes01', cabelo='ponytail01', cab_cor='#5e3319', chapeu=True, barba=None, camisa=('xadrez', '#9c2420', '#3a0f10', '#c4544a'), colete='#4b4230', calca='#38587c'),
    'leandro': dict(gen=1., idade=.68, musc=.55, peso=.58, alt=.55, pele='middleage_caucasian_male', roupa='male_casualsuit05', sapato='shoes05', cabelo='short04', cab_cor='#5f5a56', chapeu=False, barba=('#8d8781', .55), camisa=('jaqueta', '#b9b3ab', '#1b1b1d', None), colete=None, calca='#26416b', oculos=True),
}

def liga_mpfb():
    import bpy, importlib
    try: importlib.import_module('bl_ext.user_default.mpfb'); bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
    except Exception: bpy.ops.extensions.package_install_files(filepath=MPFB, repo='user_default', enable_on_install=True)
    return importlib.import_module('bl_ext.user_default.mpfb.services.humanservice').HumanService, importlib.import_module('bl_ext.user_default.mpfb.services.targetservice').TargetService
def img_arr(cam):
    import bpy
    im = bpy.data.images.load(cam); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def ajusta(a, T):
    from skimage.transform import resize
    return resize(a, (T, T, a.shape[2]), order=1, anti_aliasing=True).astype(np.float32)
def lum(c): return c[..., 0] * .3 + c[..., 1] * .59 + c[..., 2] * .11
def ache(pasta, fim): return next(os.path.join(pasta, f) for f in sorted(os.listdir(pasta)) if f.endswith(fim))

def pinta_roupa(q, o, T, pasta, marcos):
    pc = pecas(o); zv = bl(np.array([v.co[:] for v in o.data.vertices]))[:, 2]; cima = np.array([zv[pc == k].max() > marcos['ombro'] - .12 for k in range(pc.max() + 1)])[pc]
    P, N, M, Q = raster(o, T, cima.astype(np.float32)); um = cima.all(); barra = marcos['cintura'] if um else float(zv[cima].min()); base = ajusta(img_arr(ache(pasta, '_diffuse.png')), T); ao = ajusta(img_arr(ache(pasta, '_ao.png')), T)[..., 0] if any(f.endswith('_ao.png') for f in os.listdir(pasta)) else np.ones((T, T)); nor = ajusta(img_arr(ache(pasta, '_normal.png')), T)[..., :3]
    p = P[M]; x, f, z = p.T; c = base[..., :3][M]; L = lum(c); cint, omb = marcos['cintura'], marcos['ombro']; rug = np.full(len(p), .9, np.float32); alt = np.zeros(len(p), np.float32)
    baixo = z < cint if um else Q[M] < .5; cinto = cint if um else barra + .028; print('  peças', pc.max() + 1, 'inteiriça' if um else 'barra %.3f' % barra)
    rel = np.clip(L / (np.median(L[baixo]) + 1e-6), .45, 1.7)[..., None]; fino = fbm(p, (900, 900, 160), 2)[..., None]; cor = np.empty_like(c)
    cor[:] = rgb(q['calca']); cor = cor * rel ** .9 * (.82 + .36 * fino); cor = mix(cor, rgb('#9db3c8'), .30 * ss(.12, .03, np.abs(np.abs(x) - .11)) * ss(.0, .05, f) * ss(.25, .5, z) * ss(cint - .08, cint - .25, z))      # jeans com desgaste na coxa
    tipo, c1, c2, c3 = q['camisa']; topo = ~baixo; Lr = (np.clip(L[topo] / (np.median(L[topo]) + 1e-6), .6, 1.4)[..., None] if tipo == 'jaqueta' else 1.)
    if tipo == 'xadrez':
        manga = np.abs(x) > marcos['manga']; a = np.where(manga, np.abs(x) * .55 + z, x); b = np.where(manga, f, z); s = lambda v, t: ss(.38, .5, np.abs(((v / t) % 1) - .5) * 2 * .75)
        lx, lz = s(a, .055), s(b, .055); fx, fz = ss(.80, .9, np.abs(((a / .055 + .5) % 1) - .5) * 2), ss(.80, .9, np.abs(((b / .055 + .5) % 1) - .5) * 2)
        k = mix(mix(rgb(c1) * np.ones_like(c), rgb(c2), (lx + lz) * .42), rgb(c3), np.maximum(fx, fz) * .45); k = k * (.88 + .24 * fbm(p, 700, 2))[..., None]; cor[topo] = k[topo]
        if q['colete']:
            tr = (np.abs(x) < marcos['manga'] * .93) | ((z < cint + .45 * (omb - cint)) & (np.abs(x) < marcos['manga'] * 1.5)); v = np.abs(x) - (.016 + .62 * np.clip(z - (cint + .52 * (omb - cint)), 0, 1)); dv = np.where(f > marcos['meio'], v, .1); m = ss(.0, .004, dv) * tr * ss(omb + .035, omb + .02, z) * np.where(baixo, 0., 1.)
            cl = rgb(q['colete']) * (.75 + .5 * fbm(p, 60, 4))[..., None]; cor = mix(cor, cl, m); rug = mix1(rug, .62, m); bd = m * ss(.016, .010, dv) * (f > marcos['meio']); cor = cor * (1 - .4 * bd)[..., None]; alt += m * 1.2
            for zz in np.linspace(cint + .05, cint + .5 * (omb - cint), 4): bt = ss(.0075, .006, np.hypot(x - .03, z - zz)) * (f > marcos['meio']); cor = mix(cor, rgb('#b08a4a'), bt)
    else:      # jaqueta aberta sobre camiseta preta
        dentro = (f > marcos['meio']) * ss(.075, .068, np.abs(x) - .02 * ss(cint, omb, z)) * topo; k = rgb(c1) * Lr * (.9 + .2 * fbm(p[topo], 500, 2))[..., None]; cor[topo] = k; cor = mix(cor, rgb(c2) * (.8 + .4 * fbm(p, 400, 2))[..., None], dentro); zp = ss(.0045, .003, np.abs(np.abs(x) - .078 - .02 * ss(cint, omb, z))) * (f > marcos['meio']) * topo; cor = mix(cor, rgb('#8f8f92'), zp); rug = mix1(rug, .75, topo * 1.)
    ct = ss(.021, .019, np.abs(z - cinto)) * (np.abs(x) < marcos['manga'] * 1.1) * (tipo == 'xadrez'); cor = mix(cor, rgb('#4a2d18') * (.8 + .4 * fbm(p, 90))[..., None], ct); fv = ct * ss(.026, .024, np.abs(x)) * (f > marcos['meio']); cor = mix(cor, rgb('#b7a273'), fv); rug = mix1(rug, .5, ct)
    A = ao[M]; cor = cor * (.6 + .4 * A)[..., None]
    def tela(v, cn): a = np.zeros((T, T) + v.shape[1:], np.float32); a[:] = cn; a[M] = v; return a
    ci = np.dstack([vaza(tela(np.clip(cor, 0, 1), 0), M), np.ones((T, T))]); return imagem(o.name + '_cor', ci[..., :3]), imagem(o.name + '_n', nor, True), imagem(o.name + '_orm', vaza(tela(np.stack([A, rug, A * 0], -1), 0), M), True)
def mix1(a, b, t): return a * (1 - t) + b * t

def pinta_pele(q, o, T, mhmat, marcos):
    arq = ache(os.path.dirname(mhmat), '_diffuse.png') if any(f.endswith('_diffuse.png') for f in os.listdir(os.path.dirname(mhmat))) else ache(os.path.dirname(mhmat), '.png'); a = ajusta(img_arr(arq), T)[..., :3]; P, N, M = raster(o, T); p = P[M]; x, f, z = p.T; c = a[M].copy()
    c = c * rgb('#f4dcc8') if q['gen'] else c * rgb('#f8e4d4')
    if q['barba']:
        cq, k = q['barba']; bo, no = marcos['boca'], marcos['nariz']; mz = np.maximum(ss(no - .003, no - .016, z) * ss(marcos['queixo'] - .045, marcos['queixo'] - .005, z), ss(no + .03, no - .02, z) * ss(.045, .062, np.abs(x)) * ss(marcos['queixo'] - .02, marcos['queixo'] + .01, z)) * ss(marcos['orelha'] - .015, marcos['orelha'] + .012, f)
        lab = ss(.030, .022, np.abs(x)) * ss(.0085, .0045, np.abs(z - bo)); mz = mz * (1 - lab); g = ruido(p, (1500, 1500, 420), 3); c = mix(c, rgb(cq) * (.6 + .8 * g)[..., None], mz * k * ss(.12, .5, g + .15))
    im = a.copy(); im[M] = c; alt = np.zeros((T, T), np.float32); alt[M] = fbm(p, 900, 2) * .35; return imagem('pele_cor', vaza(im, M)), imagem('pele_n', normal_de(alt, M, 1.2), True)

def chapeu(nome):
    """chapéu de palha: copa + aba ondulada, com trança de palha pintada e fita"""
    prof = [(0, .118), (.03, .119), (.055, .113), (.072, .098), (.082, .092), (.088, .078), (.094, .02)]; S = 48; V = []; F = []; perf = [(.115, .090), (.110, .055), (.103, .020), (.100, .0), (.120, -.006), (.150, -.006), (.185, .002), (.205, .010)]; perf = [(0.0, .098), (.045, .103), (.080, .108)] + perf
    for r, h in perf:
        for j in range(S):
            a = 2 * math.pi * j / S; k = max(0, r - .11) / .095 if h < .02 else 0; dent = -.022 * math.exp(-((r * math.cos(a)) / .03) ** 2) if h > .095 else 0; V.append((r * math.cos(a) * .92, r * math.sin(a) * 1.10, h + dent + k * (.030 * abs(math.cos(a)) ** 2 - .016 * abs(math.sin(a)) + .005 * math.sin(3 * a + 1))))
    for i in range(len(perf) - 1):
        for j in range(S): a, b = i * S + j, i * S + (j + 1) % S; F.append((a, a + S, b + S, b))
    o = objeto(nome, np.array(V), F); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .004; ativa(o)
    import bpy
    bpy.ops.object.modifier_apply(modifier='s'); o.data.shade_smooth(); uv_auto(o); T = 512; P, N, M = raster(o, T); p = P[M]; x, f, z = p.T; r = np.hypot(x / .92, f / 1.1); an = np.arctan2(f, x); u = np.where((r > .112) & (z < .05), r * 170, z * 170 + r * 40); tr = .5 + .5 * np.sin(u * 2 * np.pi) * 1; tr2 = .5 + .5 * np.sin(an * 170 + np.floor(u) * np.pi)
    c = mix(rgb('#a8803f'), rgb('#dcbd7c'), tr * .5 + tr2 * .5) * (.75 + .4 * fbm(p, 60, 3))[..., None]; fi = ss(.006, .009, z) * ss(.030, .027, z) * (r < .118); c = mix(c, rgb('#3c2818'), fi)
    def tela(v): a = np.zeros((T, T) + v.shape[1:], np.float32); a[M] = v; return a
    o.data.materials.append(material(nome, imagem('palha', vaza(tela(np.clip(c, 0, 1)), M)), imagem('palha_n', normal_de(tela((tr * .6 + tr2 * .4).astype(np.float32)), M, 2.), True), rug=.9, dupla=True)); return o
def oculos(olho, orelha_f):
    Vs = []; r0 = .0014
    def arame(pts, r=r0, S=6):
        pts = np.asarray(pts, float); V = []; F = []; t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; u = np.cross(t, [.13, .21, .97]); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(t, u)
        for i in range(len(pts)):
            for j in range(S): a = 2 * math.pi * j / S; V.append(pts[i] + r * (math.cos(a) * u[i] + math.sin(a) * w[i]))
        for i in range(len(pts) - 1):
            for j in range(S): a, b = i * S + j, i * S + (j + 1) % S; F.append((a, b, b + S, a + S))
        return np.array(V), F
    ox, of, oz = olho; ff = of + .022
    for s in (1, -1):
        a = np.linspace(0, 2 * math.pi, 29); Vs.append(arame(np.stack([s * ox + .0245 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7, ff - .10 * np.abs(.0245 * np.cos(a)), oz - .002 + .017 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .7], -1), .0017)); Vs.append(arame([(s * (ox + .025), ff - .003, oz + .006), (s * (ox + .037), ff - .02, oz + .006), (s * (ox + .041), orelha_f, oz + .004), (s * (ox + .040), orelha_f - .02, oz - .012)]))
    Vs.append(arame([(-ox + .024, ff, oz + .002), (0, ff + .003, oz + .006), (ox - .024, ff, oz + .002)])); V, F, _ = junta(*Vs); o = objeto('oculos', V, F); o.data.shade_smooth(); o.data.materials.append(material('armacao', base=rgb('#18181a'), rug=.35, metal=.3)); return o

# ---------------------------------------------------------------- clipes (ângulos em graus; + = para a frente/cima)
G = math.pi / 180
def clipes(arm, passo):
    n = lambda s: next(b.name for b in arm.pose.bones if b.name.split(':')[-1] == s); H = n('Hips')
    def P(d, raiz=(0, 0, 0)):
        o = {}
        for k, v in d.items():
            v = v if isinstance(v, tuple) else (v, 0, 0); o[n(k)] = Quaternion(eixo[k[:-7]], v[0] * G) if k.endswith('ForeArm') else tuple(a * G for a in v)
        return o, raiz
    from mathutils import Quaternion, Vector
    vec = lambda s: (arm.data.bones[n(s)].tail_local - arm.data.bones[n(s)].head_local).normalized(); vb = vec('LeftArm'); bx = math.degrees(math.acos(max(-1, min(1, -vb.z)))) - 9      # quanto falta para o braço pender ao lado do corpo
    eixo = {s: vec(s + 'ForeArm').cross(Vector((0, -1, 0))).normalized() for s in ('Left', 'Right')}
    braco = lambda pe, pd, ce, cd, ab=0: {'LeftArm': (pe, 0, bx - ab), 'RightArm': (pd, 0, -(bx - ab)), 'LeftForeArm': ce, 'RightForeArm': cd}
    lj = arm.data.bones[n('LeftUpLeg')]; lk = arm.data.bones[n('LeftLeg')]; lf = arm.data.bones[n('LeftFoot')]; cx = (lj.head_local - lk.head_local).length; cn = (lk.head_local - lf.head_local).length; pe = lf.head_local.z; tot = lj.head_local.z
    def alt_perna(c, j, p): return cx * math.cos(c * G) + cn * math.cos((c + j) * G) + pe * math.cos(max(-40, min(40, c + j + p)) * G) + .16 * max(0, -math.sin((c + j + p) * G)) * 1.0
    def andar(dur, amp, joe, bra, cot, incl, N=24):
        q = []
        for i in range(N + 1):
            u = i / N; d = {}; hs = []
            for lado, fa in (('Left', 0), ('Right', .5)):
                v = (u + fa) % 1; a = 2 * math.pi * v; c = amp * math.cos(a) + amp * .18; sw = ss(.5, .72, v) * ss(1.0, .80, v); st = ss(.0, .12, v) * ss(.32, .14, v); j = -(4 + joe * float(sw) + joe * .22 * float(st)); p = -(c + j) * .82 - 24 * float(ss(.42, .56, v) * ss(.74, .58, v)) + 10 * float(ss(.86, .97, v) + ss(.10, .0, v)) * .6
                d[lado + 'UpLeg'] = c; d[lado + 'Leg'] = j; d[lado + 'Foot'] = p; hs.append(alt_perna(c, j, p))
            a = 2 * math.pi * u; d.update(braco(-bra * math.cos(a), bra * math.cos(a), cot + 8 * math.sin(a), cot - 8 * math.sin(a))); d['Hips'] = (0, 3.5 * math.sin(a), 0); d['Spine'] = (-incl * .5, -3 * math.sin(a), 0); d['Spine1'] = (-incl * .5, -4 * math.sin(a), 0); d['Head'] = (incl * .7, 3 * math.sin(a), 0)
            q.append((u * dur, *P(d, (0, 0, max(hs) - tot + (0 if incl < 6 else .03 * abs(math.sin(a)))))))
        return q
    C = {}
    C['walk'] = andar(1.05, 25, 52, 24, 14, 2); C['run'] = andar(.68, 40, 88, 42, 75, 12)
    q = []
    for i in range(17): u = i / 16; a = 2 * math.pi * u; s = math.sin(a); d = braco(-10 + s, -10 - s, 5, 5); d.update({'Spine1': 1.0 * s, 'Head': (-1.2 * s, 5 * math.sin(a), 0), 'Hips': (0, 0, 0)}); q.append((u * 4, *P(d)))
    C['idle'] = q
    def chave(dur, ks, N=20):      # interpola poses-chave: [(u, dicionário, joelho)]
        q = []
        for i in range(N + 1):
            u = i / N; k = max(j for j in range(len(ks)) if ks[j][0] <= u + 1e-9); k = min(k, len(ks) - 2); t = float(ss(0, 1, (u - ks[k][0]) / (ks[k + 1][0] - ks[k][0]))); A, B_ = ks[k][1], ks[k + 1][1]; tp = lambda v: np.array(v if isinstance(v, tuple) else (v, 0, 0), float); d = {n_: tuple(tp(A.get(n_, 0)) * (1 - t) + tp(B_.get(n_, 0)) * t) for n_ in set(A) | set(B_)}; j = ks[k][2] * (1 - t) + ks[k + 1][2] * t
            for l, s in (('Left', 1), ('Right', .55)): d[l + 'UpLeg'] = j * s + 4 * (1 if l == 'Left' else -1.5) * min(1, j / 10); d[l + 'Leg'] = -2 * j * s; d[l + 'Foot'] = j * s - 4 * (1 if l == 'Left' else -1.5) * min(1, j / 10)
            q.append((u * dur, *P(d, (0, 0, alt_perna(j, -2 * j, j) - tot))))
        return q
    r0 = braco(-10, -10, 5, 5); up = {**braco(125, 140, 55, 60, 18), 'Spine': 8, 'Spine1': 10, 'Head': 6}; dn = {**braco(38, 46, 18, 12, 14), 'Spine': -24, 'Spine1': -20, 'Head': 14}
    C['use'] = chave(.6, [(0, r0, 0), (.38, up, 4), (.58, dn, 26), (.75, dn, 24), (1, r0, 0)]); rg = {**braco(20, 52, 40, 30, 8), 'Spine': -12, 'Spine1': -8, 'RightHand': -25, 'Head': 4}; C['water'] = chave(.7, [(0, r0, 0), (.3, rg, 12), (.75, rg, 12), (1, r0, 0)]); ag = {**braco(48, 55, 35, 30, 10), 'Spine': -34, 'Spine1': -28, 'Head': 24}; C['pick'] = chave(.6, [(0, r0, 0), (.45, ag, 52), (.65, ag, 52), (1, r0, 0)])
    pv = {**braco(28, 38, 62, 58, 6), 'Spine1': 2}; C['fish'] = chave(2.4, [(0, pv, 3), (.5, {**pv, 'Spine1': 0, 'RightForeArm': (62, 0, 0)}, 4), (1, pv, 3)])
    q = []
    for i in range(13): a = 2 * math.pi * i / 12; s = math.sin(a); d = braco(26 + 3 * s, 26 + 3 * s, 48, 48, 0); d.update({'LeftUpLeg': (72, 0, 26), 'RightUpLeg': (72, 0, -26), 'LeftLeg': -78, 'RightLeg': -78, 'LeftFoot': 8, 'RightFoot': 8, 'Spine': 2 * s, 'Head': -2 * s}); q.append((i / 12 * .55, *P(d, (0, 0, .02 * s))))
    C['ride'] = q
    for k, v in C.items(): grava_clipe(arm, k, v, 24)
    return {k: round(v[-1][0], 2) for k, v in C.items()}

def faz(nome):
    import bpy
    q = QUEM[nome]; limpa(); HS, TS = liga_mpfb(); mac = TS.get_default_macro_info_dict(); mac.update(gender=q['gen'], age=q['idade'], muscle=q['musc'], weight=q['peso'], height=q['alt'], proportions=.6); mac['race'].update(african=0., asian=0., caucasian=1.)
    h = HS.create_human(macro_detail_dict=mac, feet_on_ground=True); arm = HS.add_builtin_rig(h, 'mixamo'); add = lambda tipo, sub, arq: HS.add_mhclo_asset(arq, h, asset_type=tipo, subdiv_levels=0, material_type='MAKESKIN'); pt = lambda *a: os.path.join(MH, *a); mh = lambda *a: ache(pt(*a), '.mhclo')
    roupa = add('Clothes', 0, mh('clothes', q['roupa'])); sap = add('Clothes', 0, mh('clothes', q['sapato'])); cab = add('Hair', 0, mh('hair', q['cabelo'])); olhos = add('Eyes', 0, mh('eyes', 'low-poly')); sob = add('Eyebrows', 0, mh('eyebrows', 'eyebrow001' if q['gen'] else 'eyebrow007')); cil = add('Eyelashes', 0, mh('eyelashes', 'eyelashes01'))
    # aplica tudo o que não é armadura (alvos e máscaras) antes de pintar
    pec = [o for o in (h, roupa, sap, cab, olhos, sob, cil) if o]
    for o in pec:
        ativa(o)
        if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(o.modifiers):
            if m.type == 'ARMATURE': continue
            if m.type == 'SUBSURF': o.modifiers.remove(m)
            else: bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.update()
    B_ = {b.name.split(':')[-1]: bl(np.array(b.head_local)) for b in arm.data.bones}; vo = bl(np.array([(olhos.matrix_world @ v.co)[:] for v in olhos.data.vertices])); lado = vo[vo[:, 0] > 0]; olho = (lado.min(0) + lado.max(0)) / 2; olho[1] = lado[:, 1].max()
    vb = bl(np.array([(h.matrix_world @ v.co)[:] for v in h.data.vertices])); topo = vb[:, 2].max(); cb = vb; cb = cb[(cb[:, 2] > B_['Neck'][2] + .02) & (np.abs(cb[:, 0]) < .012) & (cb[:, 1] > B_['Head'][1])]; nz = cb[cb[:, 1].argmax()]
    marcos = dict(cintura=B_['Hips'][2] + (.055 if q['gen'] else .05), ombro=B_['LeftArm'][2], manga=B_['LeftArm'][0] * .98, meio=B_['Spine1'][1], nariz=nz[2], boca=nz[2] - .034, queixo=nz[2] - .078, orelha=B_['Head'][1] + .005); print(nome, {k: round(float(v), 3) for k, v in marcos.items()}, 'olho', olho.round(3), 'altura', round(float(topo), 3))
    import bmesh
    bm = bmesh.new(); bm.from_mesh(sap.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if (sap.matrix_world @ v.co).z > B_['LeftFoot'][2] + .015], context='VERTS'); bm.to_mesh(sap.data); bm.free()      # o cano da meia furava o jeans
    for o, t in ((h, 5200), (roupa, 6500), (sap, 1400), (cab, 3000), (olhos, 400)): reduz(o, t)
    for o in pec: o.data.shade_smooth(); o.data.materials.clear()
    ci, ni = pinta_pele(q, h, 1024, ache(pt('skins', q['pele']), '.mhmat'), marcos); h.data.materials.append(material('pele', ci, ni, rug=.55)); a, b, c = pinta_roupa(q, roupa, 1024, pt('clothes', q['roupa']), marcos); roupa.data.materials.append(material('roupa', a, b, c, dupla=True))
    def tex(pasta, T, tom=None, al=None, rug=.7, nm=''):
        im = ajusta(img_arr(ache(pasta, '_diffuse.png') if any(f.endswith('_diffuse.png') for f in os.listdir(pasta)) else ache(pasta, '.png')), T)
        if tom is not None: L = lum(im); md = np.median(L[im[..., 3] > .5]) + 1e-3; im[..., :3] = np.clip(rgb(tom) * np.clip(L / md, .35, 2.0)[..., None], 0, 1)
        if al: r, _ = im[..., 3], 0; im[..., :3] = vaza(im[..., :3], r > .3)
        return material(nm, imagem(nm, im if al else im[..., :3]), rug=rug, alfa=al, dupla=bool(al))
    sap.data.materials.append(tex(pt('clothes', q['sapato']), 512, None, None, .6, 'sapato')); cab.data.materials.append(tex(pt('hair', q['cabelo']), 512, q['cab_cor'], 'MASK', .55, 'cabelo')); sob.data.materials.append(tex(os.path.dirname(mh('eyebrows', 'eyebrow001' if q['gen'] else 'eyebrow007')), 128, q['cab_cor'], 'MASK', .8, 'sobrancelha')); cil.data.materials.append(tex(pt('eyelashes', 'eyelashes01'), 128, '#1a120c', 'MASK', .8, 'cilios'))
    ep = pt('eyes', 'materials'); ef = next((os.path.join(r, f) for r, _, fs in os.walk(pt('eyes')) for f in sorted(fs) if f.endswith('.png') and 'brown' in f.lower()), None); olhos.data.materials.append(material('olho', imagem('olho', ajusta(img_arr(ef), 256)[..., :3]), rug=.08))
    cbn = next(b.name for b in arm.data.bones if b.name.split(':')[-1] == 'Head'); ex = []
    if q['chapeu']: c = chapeu('chapeu'); base = topo - .062; c.location = tuple(bl(np.array([0, B_['Head'][1] + .022, base]))); c.rotation_euler = (math.radians(-4), 0, 0); ex.append(c)
    if q.get('oculos'): ex.append(oculos(olho, B_['Head'][1] + .005))
    for o in ex: ativa(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); g = o.vertex_groups.new(name=cbn); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm; o.parent = arm
    if q['chapeu']:      # o cabelo por dentro da copa não pode furar a palha
        for o in (cab,):
            for v in o.data.vertices:
                w = o.matrix_world @ v.co
                if w.z > base + .012: r = math.hypot(w.x, w.y - c.matrix_world.translation.y) ; k = min(1, .080 / max(r, 1e-4)); w.x *= k; w.z = min(w.z, base + .06); v.co = o.matrix_world.inverted() @ w
    cl = clipes(arm, 1); arq = os.path.join(SAIDA, 'pessoas', nome + '.glb'); exporta(arq, [arm] + pec + ex, True); mao = lambda s: next(b.name for b in arm.data.bones if b.name.split(':')[-1] == s)
    json.dump(dict(arquivo=f'pessoas/{nome}.glb', altura_m=round(float(topo), 3), altura_jogo_px=104, clipes=cl, vel_mps={'walk': 1.35, 'run': 3.2}, mao_direita=mao('RightHand'), mao_esquerda=mao('LeftHand')), open(os.path.join(SAIDA, 'pessoas', nome + '.json'), 'w'), ensure_ascii=False)
if __name__ == '__main__':
    for n in ([a for a in sys.argv[1:] if not a.startswith('--')] or list(QUEM)): faz(n)
