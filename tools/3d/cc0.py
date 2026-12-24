#!/usr/bin/env python
"""Baixa do Poly Haven (tudo CC0) o que os geradores usam, para FAZENDA3D_CACHE, e converte os modelos fotogramétricos para o jogo.
uso: python tools/3d/cc0.py baixar | python tools/3d/cc0.py modelos | python tools/3d/cc0.py terreno"""
import sys, os, json, urllib.request, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comum import *
TEX = ['brick_wall_006', 'roof_slates_02', 'old_planks_02', 'brown_planks_03', 'planks_brown_10', 'rock_wall_10', 'bark_brown_02', 'bark_willow_02', 'pine_bark', 'palm_bark', 'bark_platanus', 'rusty_metal_02', 'leafy_grass', 'aerial_grass_rock', 'park_dirt', 'farm_furrows', 'brown_mud_leaves_01', 'brown_mud_03', 'gray_rocks', 'clay_roof_tiles_02', 'dark_wooden_planks', 'bark_brown_01']
# modelo do Poly Haven -> [(nome no jogo, filtro do objeto, triângulos, altura em m ou None, categoria)]
MOD = {'rock_moss_set_01': [('pedra_1', 0, 900, .55), ('pedra_2', 2, 900, .5), ('pedra_3', 4, 900, .42)], 'tree_stump_01': [('toco', 0, 2200, .5)], 'shrub_04': [('mato_1', 3, 2600, .85), ('mato_4', 1, 2000, .6)], 'weed_plant_02': [('mato_2', 0, 1600, .5)], 'nettle_plant': [('mato_3', 0, 2600, .8)], 'fern_02': [('samambaia', 0, 1700, .5)], 'periwinkle_plant': [('flor', 4, 1500, .42)],
       'shrub_sorrel_01': [('trevo', 1, 700, .25)], 'watering_can_metal_01': [('regador', None, 2600, .36)], 'wooden_axe_03': [('machado', None, 1800, .85)], 'wicker_basket_01': [('cesto', None, 3000, .24)], 'wooden_bucket_01': [('balde', None, 2600, .42)], 'wine_barrel_01': [('barril', None, 2400, .85)], 'food_apple_01': [('fruta_maca', None, 700, .08)], 'lemon': [('fruta_limao', None, 700, .075)], 'dandelion_01': [('dente_de_leao', 0, 1500, .3)]}
UA = {'User-Agent': 'asset-fetch/1.0'}
def pega(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest): return
    os.makedirs(os.path.dirname(dest), exist_ok=True); d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read(); open(dest, 'wb').write(d)
def api(k): return json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + k, headers=UA), timeout=60))
def baixar():
    def tex(k):
        j = api(k)
        for mapa, nm in (('Diffuse', 'cor'), ('nor_gl', 'normal'), ('arm', 'arm')):
            if mapa in j: pega(j[mapa]['1k']['jpg']['url'], os.path.join(CACHE, 'tex', f'{k}_{nm}.jpg'))
        return k + ('' if 'arm' in j else ' (sem arm)')
    def mod(k):
        g = api(k)['gltf']['1k']['gltf']; b = os.path.join(CACHE, 'mod', k); pega(g['url'], os.path.join(b, k + '.gltf'))
        for r, v in g['include'].items(): pega(v['url'], os.path.join(b, r))
        return k
    with cf.ThreadPoolExecutor(8) as ex:
        fs = {ex.submit(tex, k): k for k in TEX} | {ex.submit(mod, k): k for k in MOD}
        for f in cf.as_completed(fs):
            try: print('ok', f.result())
            except Exception as e: print('FALHOU', fs[f], e)
def terreno():
    """copia as texturas do chão e o céu para a saída (o otimiza.mjs as converte para WebP)"""
    import shutil
    d = os.path.join(SAIDA, 'terreno'); os.makedirs(d, exist_ok=True)
    for n, k in dict(grama='leafy_grass', caminho='park_dirt', terra='farm_furrows', mata='brown_mud_leaves_01', lama='brown_mud_03').items(): [shutil.copy(os.path.join(CACHE, 'tex', f'{k}_{m}.jpg'), os.path.join(d, f'{n}_{m}.jpg')) for m in ('cor', 'normal')]
    pega('https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/farm_field_puresky_1k.hdr', os.path.join(d, 'ceu.hdr'))
def modelos(so=None):
    import bpy
    from mathutils import Matrix, Vector
    for k, saidas in MOD.items():
        for nome, qual, tris, alt in saidas:
            if so and nome not in so: continue
            limpa(); bpy.ops.import_scene.gltf(filepath=os.path.join(CACHE, 'mod', k, k + '.gltf')); ms = sorted([o for o in bpy.context.scene.objects if o.type == 'MESH' and 'LOD' not in o.name.upper().replace('LOD0', '')], key=lambda o: o.name)
            if qual is not None: ms = [ms[qual % len(ms)]]
            for o in ms: o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
            if len(ms) > 1: ativa(ms[0], *ms[1:]); bpy.ops.object.join()
            o = ms[0]; o.name = nome; reduz(o, tris); c = np.array([v.co[:] for v in o.data.vertices]); lo, hi = c.min(0), c.max(0); s = alt / (hi[2] - lo[2]) if alt else 1; o.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))); exporta(os.path.join(SAIDA, 'objetos' if nome in ('regador', 'machado', 'cesto', 'balde', 'barril') or nome.startswith('fruta') else 'natureza', nome + '.glb'), [o])
if __name__ == '__main__': {'baixar': baixar, 'terreno': terreno}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: modelos(sys.argv[2:]))()
