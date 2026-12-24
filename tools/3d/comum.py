"""Base dos geradores de assets 3D (Blender como módulo Python: `pip install bpy==5.2.6`).
Referencial de trabalho (metros): x = lado, f = FRENTE, z = cima. No Blender vira (x, -f, z); no glTF/Three.js a frente é +Z e o alto é +Y.
Conteúdo: ruído 3D, primitivas SDF com união suave, malha por marching cubes, UV + rasterização UV→posição (é assim que se pinta a textura), mapa normal a partir de altura, esqueleto e exportação GLB."""
import os, sys, math
import numpy as np

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SAIDA = os.environ.get('FAZENDA3D_OUT', os.path.join(RAIZ, 'assets3d'))
CACHE = os.environ.get('FAZENDA3D_CACHE', os.path.join(os.path.expanduser('~'), '.cache', 'fazenda3d'))      # downloads CC0 (fora do repositório)

# ---------------------------------------------------------------- matemática
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t); t = t[..., None] if (np.ndim(a) and np.shape(a)[-1:] == (3,) and t.ndim and t.shape[-1:] != (1,)) else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t
def rgb(h):
    """'#rrggbb' (sRGB) -> vetor sRGB 0..1 (as texturas são pintadas em sRGB)"""
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def linear(c):
    c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def _h(ix, iy, iz, s):
    n = (ix * 374761393 + iy * 668265263 + iz * 1440662683 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1103515245) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff).astype(np.float32) / 16777215.
def ruido(p, freq=1., s=0):
    """ruído de valor 3D suave, 0..1. p: (...,3); freq: número ou (fx, ff, fz) — anisotrópico = fios de pelo"""
    q = np.asarray(p, np.float64) * np.asarray(freq); i = np.floor(q).astype(np.int64); u = (q - i).astype(np.float32); u = u * u * (3 - 2 * u); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
                r = r + w * _h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, s)
    return r
def fbm(p, freq=1., oit=4, s=0):
    r = 0; a = .5; f = np.asarray(freq, float); t = 0
    for k in range(oit): r = r + a * ruido(p, f, s + k * 17); t += a; a *= .5; f = f * 2.03
    return r / t
def celulas(p, freq, s=0):
    """Worley: (distância à 1ª célula, distância à 2ª, id 0..1)"""
    q = np.asarray(p, np.float64) * freq; i = np.floor(q).astype(np.int64); d1 = np.full(q.shape[:-1], 9., np.float32); d2 = d1.copy(); idn = np.zeros_like(d1)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + [a, b, c]; o = np.stack([_h(j[..., 0], j[..., 1], j[..., 2], s + k) for k in (1, 2, 3)], -1)
                d = np.linalg.norm(j + o - q, axis=-1).astype(np.float32); m = d < d1
                d2 = np.where(m, d1, np.minimum(d2, d)); idn = np.where(m, _h(j[..., 0], j[..., 1], j[..., 2], s + 9), idn); d1 = np.where(m, d, d1)
    return d1, d2, idn

# ---------------------------------------------------------------- SDF
def suave(pts, n=5):
    """Catmull-Rom sobre linhas (x, f, z, h, w): `n` trechos por vão"""
    P = np.asarray(pts, float)
    if len(P) < 3: return P
    E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(E) - 2):
        a, b, c, d = E[i - 1:i + 3]
        for k in range(n):
            t = k / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-1]); R = np.array(out); R[:, 3:] = np.maximum(R[:, 3:], np.min(P[:, 3:], 0) * .8); return R

class Tubo:
    """membro/tronco: polilinha com seção elíptica; h = meia-altura (no plano f-z), w = meia-largura (x)"""
    def __init__(s, pts, k=.05, nome='', n=5): s.p = suave(pts, n).astype(np.float32); s.k = k; s.nome = nome
    def caixa(s): r = s.p[:, 3:].max(1)[:, None]; return (s.p[:, :3] - r).min(0), (s.p[:, :3] + r).max(0)
    def d(s, q):
        best = np.full(q.shape[:-1], 9., np.float32)
        for a, b in zip(s.p[:-1], s.p[1:]):
            ab = b[:3] - a[:3]; L = float(ab @ ab) + 1e-12; v = q - a[:3]; t = np.clip(v @ ab / L, 0, 1); r = v - t[..., None] * ab
            h = a[3] + (b[3] - a[3]) * t; w = a[4] + (b[4] - a[4]) * t; lx = r[..., 0]; o = np.sqrt(r[..., 1] ** 2 + r[..., 2] ** 2)
            best = np.minimum(best, (np.sqrt((lx / w) ** 2 + (o / h) ** 2) - 1) * np.minimum(h, w))
        return best
class Elipse:
    """elipsoide girado: c = centro, r = raios (x, f, z), rot = graus em (x, f, z). oco = (deslocamento_f, escala): cava a orelha"""
    def __init__(s, c, r, rot=(0, 0, 0), k=.03, nome='', oco=None):
        s.c = np.array(c, np.float32); s.r = np.array(r, np.float32); s.k = k; s.nome = nome; s.oco = oco; a, b, g = np.radians(rot)
        X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
        Z = np.array([[math.cos(g), -math.sin(g), 0], [math.sin(g), math.cos(g), 0], [0, 0, 1]]); s.R = (Z @ Y @ X).astype(np.float32)
    def caixa(s): m = np.abs(s.R) @ s.r; return s.c - m, s.c + m
    def d(s, q):
        l = (q - s.c) @ s.R; f = lambda l, r: (lambda k0, k1: k0 * (k0 - 1) / (k1 + 1e-6))(np.linalg.norm(l / r, axis=-1), np.linalg.norm(l / (r * r), axis=-1))
        d = f(l, s.r)
        if s.oco: d = np.maximum(d, -f(l - np.array([0, s.oco[0], 0], np.float32), s.r * s.oco[1]))
        return d
def espelha(p):
    import copy; q = copy.deepcopy(p)
    if isinstance(q, Tubo): q.p[:, 0] *= -1
    else: q.c[0] *= -1; M = np.diag([-1, 1, 1]).astype(np.float32); q.R = M @ q.R @ M
    return q
def uniao(d, e, k):
    if k <= 0: return np.minimum(d, e)
    h = np.maximum(k - np.abs(d - e), 0) / k; return np.minimum(d, e) - h * h * k * .25

class Forma:
    def __init__(s): s.p = []; s.relevo = None
    def add(s, *ps, par=False):
        for p in ps:
            s.p.append(p)
            if par: s.p.append(espelha(p))
        return s
    def sdf(s, q, relevo=True):
        d = np.full(q.shape[:-1], 9., np.float32)
        for p in s.p: d = uniao(d, p.d(q), p.k)
        return d + s.relevo(q) if relevo and s.relevo is not None else d
    def parte(s, q, *nomes): return np.min([p.d(q) for p in s.p if p.nome in nomes], 0)
    def malha(s, res=200):
        from skimage.measure import marching_cubes, label
        cx = [p.caixa() for p in s.p]; lo = np.min([c[0] for c in cx], 0) - .06; hi = np.max([c[1] for c in cx], 0) + .06
        v = float((hi - lo).max() / res); n = np.ceil((hi - lo) / v).astype(int) + 1; D = np.full(n, 9., np.float32); ax = [lo[i] + v * np.arange(n[i]) for i in range(3)]
        for p, (a, b) in zip(s.p, cx):      # cada parte só é avaliada na sua caixa + folga da união
            m = p.k + 3 * v; i0 = np.clip(((a - m - lo) / v).astype(int), 0, n - 1); i1 = np.clip(np.ceil((b + m - lo) / v).astype(int) + 1, 1, n)
            sl = tuple(slice(i0[k], i1[k]) for k in range(3)); G = np.stack(np.meshgrid(*[ax[k][sl[k]] for k in range(3)], indexing='ij'), -1).astype(np.float32)
            D[sl] = uniao(D[sl], p.d(G), p.k)
        if s.relevo is not None:
            m = np.abs(D) < .09; idx = np.argwhere(m); D[m] += s.relevo((lo + idx * v).astype(np.float32))
        L = label(D < 0); c = np.bincount(L.ravel()); c[0] = 0; D[(D < 0) & (L != c.argmax())] = .01      # só a peça principal
        V, F, _, _ = marching_cubes(D, 0); return (V * v + lo).astype(np.float32), F[:, ::-1]

# ---------------------------------------------------------------- Blender
def bl(p): p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 1], p[..., 2]], -1)      # (x,f,z) -> Blender (inverso = ela mesma)
def limpa():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
def objeto(nome, V, F):
    import bpy
    me = bpy.data.meshes.new(nome); me.from_pydata([tuple(v) for v in bl(V).tolist()], [], [tuple(int(i) for i in f) for f in F]); me.validate(); me.update()
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o
def ativa(o, *mais):
    import bpy
    bpy.ops.object.select_all(action='DESELECT')
    for x in (o, *mais): x.select_set(True)
    bpy.context.view_layer.objects.active = o
def reduz(o, tris):
    import bpy
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n <= tris: return
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = tris / n; ativa(o); bpy.ops.object.modifier_apply(modifier='dec')
def esfera(c, r, seg=14, an=9):
    V = []; F = []
    for i in range(an + 1):
        t = math.pi * i / an
        for j in range(seg): a = 2 * math.pi * j / seg; V.append((c[0] + r * math.sin(t) * math.cos(a), c[1] + r * math.sin(t) * math.sin(a), c[2] + r * math.cos(t)))
    for i in range(an):
        for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; F += [(a, b + seg, a + seg), (a, b, b + seg)]      # sentido já trocado: bl() espelha f, e sem isto a esfera sairia virada para dentro
    return np.array(V, np.float32), F
def fora(V, F):
    """garante as faces viradas para fora (volume com sinal no referencial do Blender); peça invertida some no jogo, que só desenha a frente"""
    B = bl(np.asarray(V, float)); B = B - B.mean(0); v = sum(float(np.dot(B[f[0]], np.cross(B[f[i]], B[f[i + 1]]))) for f in F for i in range(1, len(f) - 1)); return F if v >= 0 else [tuple(f)[::-1] for f in F]
def junta(*partes):
    V = []; F = []; n = 0; rot = []
    for k, (v, f) in enumerate(partes): f = fora(v, f); V.append(np.asarray(v, np.float32)); F += [tuple(int(i) + n for i in t) for t in f]; rot += [k] * len(v); n += len(v)
    return np.vstack(V), F, np.array(rot)
def uv_auto(o, ang=66, margem=.004):
    import bpy
    ativa(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(ang), island_margin=margem, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')

def raster(o, T, attr=None):
    """UV -> espaço: para cada texel, a posição (x,f,z), a normal e se há malha. Pintar = avaliar uma função nessas posições (sem emenda nas costuras)."""
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles)
    li = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', li); vi = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', vi)
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[li].reshape(n, 3, 2) * T - .5
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = bl(co.reshape(-1, 3)); no = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', no); no = bl(no.reshape(-1, 3))
    P = np.zeros((T, T, 3), np.float32); N = np.zeros((T, T, 3), np.float32); M = np.zeros((T, T), bool); vi = vi.reshape(n, 3); A = np.zeros((T, T), np.float32)
    for t in range(n):
        a, b, c = uv[t]; lo = np.maximum(np.floor(uv[t].min(0)).astype(int), 0); hi = np.minimum(np.ceil(uv[t].max(0)).astype(int), T - 1); den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w2 = 1 - w0 - w1
        m = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
        if not m.any(): continue
        W = np.stack([w0[m], w1[m], w2[m]], -1); yy, xx = Y[m], X[m]; P[yy, xx] = W @ co[vi[t]]; N[yy, xx] = W @ no[vi[t]]; M[yy, xx] = True
        if attr is not None: A[yy, xx] = attr[vi[t, 0]]
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9; return (P, N, M) if attr is None else (P, N, M, A)      # linha 0 = v 0 (base da imagem)
def pecas(o):
    """rótulo da peça conexa de cada vértice (camisa, calça, botões... são malhas soltas dentro do mesmo objeto)"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = len(o.data.vertices); e = np.empty(len(o.data.edges) * 2, np.int32); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1]
def vaza(img, M):
    """espalha a cor para fora das ilhas (senão o mipmap mostra a costura)"""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(~M, return_distances=False, return_indices=True); return img[tuple(i)]
def normal_de(alt, M, forca):
    a = vaza(alt, M); dy, dx = np.gradient(a); n = np.stack([-dx * forca, -dy * forca, np.ones_like(a)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
def imagem(nome, arr, dados=False):
    import bpy
    T = arr.shape[0]; im = bpy.data.images.new(nome, arr.shape[1], T, alpha=arr.shape[-1] == 4); im.colorspace_settings.name = 'Non-Color' if dados else 'sRGB'
    a = np.ones((T, arr.shape[1], 4), np.float32); a[..., :arr.shape[-1]] = np.clip(arr, 0, 1); im.pixels.foreach_set(a.ravel()); im.pack(); return im
def material(nome, cor=None, normal=None, orm=None, base=(1, 1, 1), rug=.8, metal=0., alfa=None, dupla=False, emissao=None, forca_n=1.):
    """PBR metal/rugosidade. orm: imagem com R = oclusão, G = rugosidade, B = metal. alfa='MASK' recorta folhas."""
    import bpy
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); L = nt.links.new
    b.inputs['Base Color'].default_value = (*linear(base), 1); b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = metal; m.use_backface_culling = not dupla
    def tex(im): t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; return t
    if cor is not None:
        t = tex(cor); L(t.outputs['Color'], b.inputs['Base Color'])
        if alfa == 'MASK':
            c = nt.nodes.new('ShaderNodeMath'); c.operation = 'GREATER_THAN'; c.inputs[1].default_value = .45; L(t.outputs['Alpha'], c.inputs[0]); L(c.outputs[0], b.inputs['Alpha'])
    if normal is not None: t = tex(normal); n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = forca_n; L(t.outputs['Color'], n.inputs['Color']); L(n.outputs['Normal'], b.inputs['Normal'])
    if orm is not None: t = tex(orm); s = nt.nodes.new('ShaderNodeSeparateColor'); L(t.outputs['Color'], s.inputs['Color']); L(s.outputs['Green'], b.inputs['Roughness']); L(s.outputs['Blue'], b.inputs['Metallic'])
    if emissao is not None: b.inputs['Emission Color'].default_value = (*linear(emissao), 1); b.inputs['Emission Strength'].default_value = 1
    return m
def exporta(caminho, objs=None, anim=False):
    import bpy
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    if objs: ativa(objs[0], *objs[1:])
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=bool(objs), export_apply=not anim, export_animations=anim, export_animation_mode='NLA_TRACKS', export_yup=True, export_tangents=False,
        export_image_format='WEBP', export_image_quality=86, export_skins=True, export_optimize_animation_size=True, export_force_sampling=True)
    print('->', os.path.relpath(caminho, SAIDA), round(os.path.getsize(caminho) / 1024), 'KB')

# ---------------------------------------------------------------- esqueleto
def esqueleto(ossos, nome='esqueleto'):
    """ossos: {nome: (pai|None, cabeça(x,f,z), cauda(x,f,z))}"""
    import bpy
    a = bpy.data.armatures.new(nome); o = bpy.data.objects.new(nome, a); bpy.context.scene.collection.objects.link(o); ativa(o); bpy.ops.object.mode_set(mode='EDIT')
    for n, (p, h, t) in ossos.items():
        b = a.edit_bones.new(n); b.head = tuple(bl(h)); b.tail = tuple(bl(t)); b.parent = a.edit_bones[p] if p else None
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in o.pose.bones: b.rotation_mode = 'QUATERNION'
    return o
def prende(o, arm, nomes, W):
    """W: (vértices, ossos) -> grupos + modificador (até 4 influências)"""
    k = np.argsort(-W, 1)[:, :4]
    g = [o.vertex_groups.new(name=n) for n in nomes]; S = np.take_along_axis(W, k, 1); S = S / S.sum(1, keepdims=True)
    for v in range(len(W)):
        for j in range(4):
            if S[v, j] > .01: g[k[v, j]].add([v], float(S[v, j]), 'REPLACE')
    m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm; o.parent = arm
def suaviza_pesos(W, F, n=4):
    from scipy.sparse import coo_matrix, diags
    E = np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]); A = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(W), len(W))).tocsr(); A = ((A + A.T) > 0).astype(float); D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1))
    for _ in range(n): W = .4 * W + .6 * (D @ (A @ W))
    return W
def grava_clipe(arm, nome, quadros, fps=24):
    """quadros: lista de (tempo_s, {osso: (pitch, yaw, roll) em radianos em eixos do CORPO}, desloc_raiz (x,f,z)). pitch + = cabeça/perna para CIMA/FRENTE (gira de f para z)."""
    import bpy
    from mathutils import Quaternion, Vector
    arm.animation_data_create(); ac = bpy.data.actions.new(nome); arm.animation_data.action = ac; bpy.context.scene.render.fps = fps
    raiz = next(b.name for b in arm.pose.bones if b.parent is None); ult = {}
    for b in arm.pose.bones: b.rotation_mode = 'QUATERNION'
    for t, R, d in quadros:
        q = t * fps + 1
        for b in arm.pose.bones:
            v = R.get(b.name, (0, 0, 0)); m = b.bone.matrix_local.to_quaternion()      # v pode ser um Quaternion pronto (eixo qualquer no espaço do corpo)
            A = v if isinstance(v, Quaternion) else Quaternion((0, 0, 1), v[1]) @ Quaternion((1, 0, 0), -v[0]) @ Quaternion((0, 1, 0), v[2]); l = m.inverted() @ A @ m
            if b.name in ult and ult[b.name].dot(l) < 0: l.negate()
            ult[b.name] = l; b.rotation_quaternion = l; b.keyframe_insert('rotation_quaternion', frame=q)
            if b.name == raiz: b.location = m.inverted() @ Vector(tuple(bl(d))); b.keyframe_insert('location', frame=q)
    tr = arm.animation_data.nla_tracks.new(); tr.name = nome; s = tr.strips.new(nome, 1, ac); s.name = nome; arm.animation_data.action = None
    for b in arm.pose.bones: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)
