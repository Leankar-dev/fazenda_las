"""Gera os sprites da HARPIA (Harpia harpyja) a partir de docs/harpia_sprites.png.
uso: python tools/make-harpy-sprites.py        (precisa de numpy, scipy, opencv-python, pillow)

A fonte é um PNG 1536x1024 RGBA COM transparência de verdade (fundo alfa ~0), 7 linhas de 8 a 11 quadros, um componente conectado por quadro:
  linha 0  parada (virada de 3/4 para a direita, para a esquerda, de frente, de costas)      linha 1  andando (7 de lado + 4 de costas)
  linha 2  correndo agachada (5 de lado + 1 + 4 de costas)                                      linha 3  voando (5 de lado + 3 de frente/costas, asas abertas)
  linha 4  ataque: mergulho, garras à frente, pouso (9)                                          linha 5  no galho (5, o galho faz parte do desenho), bolinha dormindo, "tonta" (estrelinhas), deitada
  linha 6  no chão: caminhando, COMENDO (cabeça baixa), chamando (bico aberto), asas abertas em ameaça
  Só há a harpia de lado virada para a DIREITA em quase todo o desenho: a esquerda é o espelho (assado no sheet). Não há andando/correndo de frente: usa-se a parada de frente.

Saída em assets/animais/harpia/:
  sheet.png   grade UNIFORME de 7 colunas (quadros) x N linhas, células de CELL_W x CELL_H, fundo transparente. Linhas = ROWS abaixo ('<ação>_<direção>'); cada linha tem de 1 a 7 quadros
              (sheet.json: `frames`; o resto da linha fica vazio). Âncoras por linha (sheet.json: `anchors`): 'foot' = PÉS na base da célula e o tronco no meio (chão, galho) e
              'center' = o centro do CORPO no meio da célula (voo, mergulho: o jogo as desenha na altura `h` acima do chão).
  sheet.json  metadados (célula, linhas, quadros por linha, âncoras, largura da "pegada" para a sombra) — o jogo usa as mesmas constantes em fauna.js (HARPIA); tests/fauna.test.js confere

Método: o alfa da fonte já é bom; um componente por quadro (alfa > 100); as estrelinhas do quadro "tonta" saem cortando o topo; escala única (SCALE) com alfa pré-multiplicado (sem halo escuro);
o jogo desenha de 1x a 3x."""
import json, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'harpia_sprites.png')
OUT = os.path.join(ROOT, 'assets', 'animais', 'harpia')
COLS = 7
SCALE = 0.42                       # fonte -> sheet: a harpia de pé fica com ~73 px (o jogo a desenha a ~58 px: HARPIA.h)
PAD_B = 2                          # px livres abaixo dos pés
PAD_V = 2                          # px livres em cima/embaixo nas linhas 'center'
PAD_X = 3                          # folga lateral mínima
CORE_ERODE = 14                    # (px da fonte) erosão que tira cabeça, asas e pernas e deixa o TRONCO: o centro dele ancora o quadro (o corpo não "anda" quando as asas batem)

SRC_ROWS = [(0, 200), (200, 350), (350, 480), (480, 640), (640, 770), (770, 900), (900, 1024)]
WANT = [10, 11, 10, 8, 9, 9, 11]

# (nome da linha, linha da fonte, quadros = índices dos componentes, âncora, espelhar). A ordem é a das linhas do sheet.
ROWS = [
    ('idle_right', 0, [0, 1], 'foot', False), ('idle_left', 0, [0, 1], 'foot', True), ('idle_down', 0, [2], 'foot', False), ('idle_up', 0, [3, 8, 9], 'foot', False),
    ('walk_right', 1, [0, 1, 2, 3, 4, 5, 6], 'foot', False), ('walk_left', 1, [0, 1, 2, 3, 4, 5, 6], 'foot', True), ('walk_down', 0, [2], 'foot', False), ('walk_up', 1, [7, 8, 9, 10], 'foot', False),
    ('run_right', 2, [0, 1, 2, 3, 4], 'foot', False), ('run_left', 2, [0, 1, 2, 3, 4], 'foot', True), ('run_down', 0, [2], 'foot', False), ('run_up', 2, [6, 7, 8, 9], 'foot', False),
    # voo: o centro do corpo na célula
    ('fly_right', 3, [0, 1, 2, 3, 4], 'center', False), ('fly_left', 3, [0, 1, 2, 3, 4], 'center', True), ('fly_down', 3, [5, 6], 'center', False), ('fly_up', 3, [7], 'center', False),
    # ataque: 0..6 = asas erguidas → mergulho (5: asas para trás) → garras à frente, bico aberto (6)
    ('strike_right', 4, [0, 1, 2, 3, 4, 5, 6], 'center', False), ('strike_left', 4, [0, 1, 2, 3, 4, 5, 6], 'center', True),
    # pouso e decolagem: asas erguidas, garras para baixo (os pés na base)
    ('land_right', 4, [7, 8], 'foot', False), ('land_left', 4, [7, 8], 'foot', True),
    # no galho (o galho faz parte do desenho) e dormindo em bolinha
    ('perch_right', 5, [0, 1], 'foot', False), ('perch_left', 5, [0, 1], 'foot', True), ('perch_up', 5, [2, 3], 'foot', False),
    ('sleep_right', 5, [5], 'foot', False), ('sleep_left', 5, [5], 'foot', True),
    # no chão: comendo (cabeça baixa), chamando (bico aberto), asas abertas em ameaça (protegendo a presa)
    ('eat_right', 6, [2, 3, 4], 'foot', False), ('eat_left', 6, [2, 3, 4], 'foot', True),
    ('call_right', 6, [6, 7], 'foot', False), ('call_left', 6, [6, 7], 'foot', True),
    ('mantle_right', 6, [8, 9], 'foot', False), ('mantle_left', 6, [8, 9], 'foot', True),
    # tonta, de bruços e deitada (o último quadro é a harpia deitada, quieta)
    ('die_right', 5, [6, 7, 8], 'foot', False), ('die_left', 5, [6, 7, 8], 'foot', True),
]

img = np.array(Image.open(SRC).convert('RGBA'))
if img.shape[:2] != (1024, 1536): raise SystemExit('esperava 1536x1024, a imagem tem %s' % (img.shape[:2],))
alpha = img[..., 3]

# ---------- 1. um componente por quadro ----------
lab, n = ndi.label(alpha > 100)
comp = {}
for i, sl in enumerate(ndi.find_objects(lab), 1):
    if int((lab[sl] == i).sum()) < 150: continue
    cy = (sl[0].start + sl[0].stop) // 2
    row = [k for k, (p, q) in enumerate(SRC_ROWS) if p <= cy < q][0]
    comp.setdefault(row, []).append((sl[1].start, i, sl))
for row in comp: comp[row].sort(key=lambda t: t[0])
for r, want in enumerate(WANT):
    if len(comp.get(r, [])) != want: raise SystemExit('linha %d da fonte: esperava %d quadros, achei %d' % (r, want, len(comp.get(r, []))))


def cut(row, k):
    """quadro RGBA (float32) do componente k da linha `row` da fonte"""
    _, i, sl = comp[row][k]
    pad = 4
    y0, y1, x0, x1 = max(0, sl[0].start - pad), sl[0].stop + pad, max(0, sl[1].start - pad), sl[1].stop + pad
    m = lab[y0:y1, x0:x1] == i
    a = alpha[y0:y1, x0:x1].astype(np.float32) / 255.0
    if (row, k) == (5, 6):                                                        # "tonta": a coroa de estrelinhas fica acima da cabeça (os 36% de cima)
        cutoff = int((sl[0].stop - sl[0].start) * .36) + pad
        a[:cutoff] = 0; m[:cutoff] = False
    a = a * ndi.binary_dilation(m, structure=np.ones((3, 3)), iterations=1)
    rgb = img[y0:y1, x0:x1, :3].astype(np.float32)
    out = np.dstack([rgb, a * 255])
    ys, xs = np.nonzero(out[..., 3] > 6)
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def scaled(rgba):
    """redimensiona com alfa pré-multiplicado (sem halo escuro); devolve (rgba uint8, máscara)"""
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:] / 255
    h, w = rgba.shape[:2]; nw, nh = max(1, round(w * SCALE)), max(1, round(h * SCALE))
    s = cv2.resize(pm, (nw, nh), interpolation=cv2.INTER_AREA)
    al = s[..., 3:]; s[..., :3] = np.where(al > 0, s[..., :3] / np.maximum(al / 255, 1e-6), 0)
    out = np.clip(s, 0, 255).astype(np.uint8)
    ys, xs = np.nonzero(out[..., 3] > 6)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out, out[..., 3] > 127


# ---------- 2. as linhas ----------
rows = []                                                                         # (nome, âncora, [(rgba, máscara)])
for name, srow, idx, anchor, flip in ROWS:
    fr = []
    for k in idx:
        rgba, mask = scaled(cut(srow, k))
        if flip: rgba, mask = rgba[:, ::-1].copy(), mask[:, ::-1].copy()
        fr.append((rgba, mask))
    rows.append((name, anchor, fr))
NAMES = [r[0] for r in rows]


def anchor_xy(mask):
    """centro do TRONCO (a máscara erodida só guarda o corpo grosso: o centro não oscila com a pose das asas)"""
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, round(CORE_ERODE * SCALE)))[1:-1, 1:-1]
    if er.sum() < 40: er = mask
    ys, xs = np.nonzero(er)
    return float(xs.mean()), float(ys.mean())


anch = {nm: [anchor_xy(f[1]) for f in fr] for nm, a, fr in rows}
need_w = max(2 * max(anch[nm][k][0], f[0].shape[1] - anch[nm][k][0]) for nm, a, fr in rows for k, f in enumerate(fr))
need_h = max(2 * max(anch[nm][k][1], f[0].shape[0] - anch[nm][k][1]) + 2 * PAD_V for nm, a, fr in rows if a == 'center' for k, f in enumerate(fr))
CELL_W = int(np.ceil(need_w)) + 2 * PAD_X; CELL_W += CELL_W % 2
CELL_H = int(np.ceil(max(max(f[0].shape[0] for nm, a, fr in rows if a == 'foot' for f in fr) + PAD_B + 2, need_h))); CELL_H += CELL_H % 2
sheet = np.zeros((CELL_H * len(rows), CELL_W * COLS, 4), np.uint8)
foot = {}; frames = {}; heights = []
for r, (nm, anchor, fr) in enumerate(rows):
    ws = []
    for k, (rgba, mask) in enumerate(fr):
        h, w = rgba.shape[:2]; ax, ay = anch[nm][k]
        ox = int(round(CELL_W / 2 - ax)); oy = CELL_H - PAD_B - h if anchor == 'foot' else int(round(CELL_H / 2 - ay))
        assert ox >= 0 and ox + w <= CELL_W and oy >= 0 and oy + h <= CELL_H, (nm, k, ox, oy, w, h, CELL_W, CELL_H)
        sheet[r * CELL_H + oy:r * CELL_H + oy + h, k * CELL_W + ox:k * CELL_W + ox + w] = rgba
        ws.append(w)
        if nm == 'idle_right': heights.append(h)
    foot[nm] = int(np.median(ws)); frames[nm] = len(fr)                          # largura típica do corpo: a sombra usa isto, não a da célula
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {
    'image': 'sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': NAMES, 'frames': frames,
    'anchors': {nm: a for nm, a, fr in rows},
    'anchor': {'foot': 'pés (ou o galho) na base da célula (padBottom px acima da borda inferior) e centro do tronco no meio dela',
               'center': 'centro do corpo no meio da célula (voo e mergulho)'},
    'padBottom': PAD_B, 'bodyHeight': int(np.median(heights)), 'footprintWidth': foot,
    'size': [CELL_W * COLS, CELL_H * len(rows)],
    'note': 'linha = <ação>_<direção>; direções right/left (a esquerda é o espelho, assado)/down (de frente)/up (de costas); die toca UMA vez (o último quadro é a harpia deitada)',
}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· bodyHeight', meta['bodyHeight'], '· linhas', len(rows))
