"""Gera os sprites da PREGUIÇA-COMUM (Bradypus variegatus) a partir de docs/bicho-preguiça_sprites.png.
uso: python tools/make-sloth-sprites.py        (precisa de numpy, scipy, opencv-python, pillow)

A fonte é um PNG 1536x1024 RGBA COM transparência de verdade (fundo alfa ~0) e 6 linhas de 13 quadros (a última tem 11), SÓ virados para a DIREITA (a esquerda é o espelho):
  linha 1  parada ........ 6 de lado (direita) · 4 de costas ("cima") · 3 de frente, cabeça baixa ("baixo")
  linha 2  andando ....... idem
  linha 3  correndo ...... idem
  linha 4  pendurada no galho (o galho com folhas faz parte do desenho) ... 6 de frente · 4 de costas · 3 "bolinha" (encolhida, cabeça escondida: dormindo no galho)
  linha 5  sentada / deitada dormindo (o "ZZZ" azul é tirado: o jogo põe os seus) / em pé acenando e coçando o queixo
  linha 6  dormindo sentada de frente, deitada de bruços, de costas, encolhida

Saída em assets/animais/preguica/:
  sheet.png   grade UNIFORME de 6 colunas (quadros) x N linhas, células de CELL_W x CELL_H, fundo transparente. Linhas = ROWS abaixo (nome '<ação>_<direção>', ex. 'walk_left'); cada linha tem
              de 1 a 6 quadros (sheet.json: `frames`; o resto da linha fica vazio). A esquerda é o espelho da direita, já assado no sheet (o jogo só escolhe a linha, como nos outros bichos).
              Quadros de CHÃO ancorados com os PÉS na base da célula e o TRONCO no centro; os de GALHO ('hang', 'curl') ancorados pelo TOPO do galho (o galho fica sempre na mesma altura da célula:
              é nele que o jogo prende a preguiça na embaúba) e centrados no galho.
  sheet.json  metadados (célula, linhas, quadros por linha, âncora, largura da "pegada" para a sombra) — o jogo usa as mesmas constantes em fauna.js (PREGUICA); tests/fauna.test.js confere

Método: o alfa da fonte já é bom; um componente por quadro (alfa > 100), o resto (ZZZ azul, estrelinhas do quadro "tonta") sai por cor/posição; escala única (SCALE) com alfa pré-multiplicado
(sem halo escuro); o jogo desenha de 1x a 3x."""
import json, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'bicho-preguiça_sprites.png')
OUT = os.path.join(ROOT, 'assets', 'animais', 'preguica')
COLS = 6
SCALE = 0.46                       # fonte -> sheet: a preguiça de pé fica com ~74 px (o jogo a desenha a ~44 px: PREGUICA.h)
PAD_B = 2                          # px livres abaixo dos pés
PAD_T = 2                          # px livres acima do galho
PAD_X = 3                          # folga lateral mínima
CORE_ERODE = 10                    # (px da fonte) erosão que tira cabeça, braços e pernas e deixa o TRONCO: o centro dele ancora o quadro (o corpo não "anda" quando os membros abrem)

# linhas da fonte (y inicial, y final) e, em cada uma, os quadros da esquerda para a direita (componentes 0..12; a linha 5 tem o ZZZ no meio, que sai antes de contar)
SRC_ROWS = [(0, 195), (195, 375), (375, 545), (545, 725), (725, 905), (905, 1024)]

# (nome da linha, linha da fonte, quadros = índices dos componentes, âncora, espelhar): a ordem é a das linhas do sheet
# 'foot' = âncora nos pés (chão) · 'branch' = âncora no topo do galho (pendurada)
ROWS = [
    # em pé / andando / correndo (o jogo usa a direção do movimento)
    ('idle_right', 0, [0, 1, 2, 3, 4, 5], 'foot', False), ('idle_left', 0, [0, 1, 2, 3, 4, 5], 'foot', True), ('idle_down', 0, [10, 11, 12], 'foot', False), ('idle_up', 0, [6, 7, 8, 9], 'foot', False),
    ('walk_right', 1, [0, 1, 2, 3, 4, 5], 'foot', False), ('walk_left', 1, [0, 1, 2, 3, 4, 5], 'foot', True), ('walk_down', 1, [10, 11, 12], 'foot', False), ('walk_up', 1, [6, 7, 8, 9], 'foot', False),
    ('run_right', 2, [0, 1, 2, 3, 4, 5], 'foot', False), ('run_left', 2, [0, 1, 2, 3, 4, 5], 'foot', True), ('run_down', 2, [10, 11, 12], 'foot', False), ('run_up', 2, [6, 7, 8, 9], 'foot', False),
    # pendurada no galho da embaúba: de frente (come, olha), de costas (vira) e encolhida em bolinha (dorme)
    ('hang_down', 3, [0, 1, 2, 3, 4, 5], 'branch', False), ('hang_up', 3, [6, 7, 8, 9], 'branch', False), ('curl_down', 3, [10, 11, 12], 'branch', False),
    # no chão: sentada (descansa e mastiga), dormindo, acenando
    ('sit_right', 4, [5, 6, 4], 'foot', False), ('sit_left', 4, [5, 6, 4], 'foot', True), ('sit_down', 4, [0, 1, 2], 'foot', False),
    ('sleep_right', 4, [3, 4], 'foot', False), ('sleep_left', 4, [3, 4], 'foot', True), ('sleep_down', 5, [0, 1, 2], 'foot', False), ('sleep_up', 5, [7, 8], 'foot', False),
    ('wave_right', 4, [9, 10, 8], 'foot', False), ('wave_left', 4, [9, 10, 8], 'foot', True), ('wave_down', 4, [7, 8], 'foot', False),
    # cai e fica deitada (a Harpia vai pegá-la: o último quadro é a preguiça deitada, quieta)
    ('die_right', 4, [5, 6], 'foot', False), ('die_left', 4, [5, 6], 'foot', True),
]
# 'die' usa quadros deitados: monta-se a partir de linhas diferentes da fonte (ver DIE abaixo), por isso ('die_*') é refeito mais adiante
DIE = [(4, 5), (5, 5), (5, 6), (5, 10)]                                           # (linha, quadro): sentada → tomba → de bruços → deitada

img = np.array(Image.open(SRC).convert('RGBA'))
if img.shape[:2] != (1024, 1536): raise SystemExit('esperava 1536x1024, a imagem tem %s' % (img.shape[:2],))
H, W = img.shape[:2]
alpha = img[..., 3]
R, G, B = [img[..., i].astype(int) for i in range(3)]

# ---------- 1. um componente por quadro ----------
lab, n = ndi.label(alpha > 100)
comp = {}
for i, sl in enumerate(ndi.find_objects(lab), 1):
    area = int((lab[sl] == i).sum())
    if area < 200: continue
    cy = (sl[0].start + sl[0].stop) // 2
    row = [k for k, (p, q) in enumerate(SRC_ROWS) if p <= cy < q][0]
    comp.setdefault(row, []).append((sl[1].start, i, sl))
for row in comp: comp[row].sort(key=lambda t: t[0])
# linha 5 (índice 4): o "ZZZ" azul é um componente solto no meio da fila (tira-o: o jogo põe os seus 'z')
comp[4] = [c for c in comp[4] if not (((lab[c[2]] == c[1]) & (B[c[2]] > R[c[2]] + 40)).sum() > .5 * (lab[c[2]] == c[1]).sum())]
for r, want in enumerate([13, 13, 13, 13, 11, 11]):
    if len(comp.get(r, [])) != want: raise SystemExit('linha %d da fonte: esperava %d quadros, achei %d' % (r, want, len(comp.get(r, []))))


def cut(row, k):
    """quadro RGBA (float32) do componente k da linha `row` da fonte, sem o que não é bicho (ZZZ, estrelinhas)"""
    _, i, sl = comp[row][k]
    pad = 4
    y0, y1, x0, x1 = max(0, sl[0].start - pad), sl[0].stop + pad, max(0, sl[1].start - pad), sl[1].stop + pad
    m = lab[y0:y1, x0:x1] == i
    a = alpha[y0:y1, x0:x1].astype(np.float32) / 255.0
    # as estrelinhas da cabeça (quadro "tonta"): rosa/laranja translúcido, acima da testa — fora tudo que for alfa fraco e colorido de laranja-rosa no topo
    if (row, k) == (5, 4):
        top = np.zeros_like(m); top[:int(m.shape[0] * .22)] = True
        star = top & (alpha[y0:y1, x0:x1] < 235) | (top & (R[y0:y1, x0:x1] > 170) & (G[y0:y1, x0:x1] < 150))
        m = m & ~ndi.binary_dilation(star, structure=np.ones((3, 3)), iterations=2)
        lm, nm = ndi.label(m)
        if nm > 1: m = lm == (1 + int(np.argmax(ndi.sum(m, lm, range(1, nm + 1)))))
    a = a * ndi.binary_dilation(m, structure=np.ones((3, 3)), iterations=1)
    rgb = img[y0:y1, x0:x1, :3].astype(np.float32)
    out = np.dstack([rgb, a * 255])
    ys, xs = np.nonzero(out[..., 3] > 6)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out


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
    if name.startswith('die_'): idx = None
    pairs = [(srow, k) for k in idx] if idx is not None else DIE
    fr = []
    for sr, k in pairs:
        rgba, mask = scaled(cut(sr, k))
        if flip: rgba, mask = rgba[:, ::-1].copy(), mask[:, ::-1].copy()
        fr.append((rgba, mask))
    rows.append((name, anchor, fr))
NAMES = [r[0] for r in rows]


def anchor_x(rgba, mask, anchor):
    """x do centro do TRONCO (a máscara erodida só guarda o corpo grosso: o centro não oscila com a pose). Pendurada: o centro do GALHO (a largura do quadro, que é o galho)"""
    if anchor == 'branch': return rgba.shape[1] / 2
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, round(CORE_ERODE * SCALE)))[1:-1, 1:-1]
    if er.sum() < 40: er = mask
    return float(np.nonzero(er)[1].mean())


anch = {nm: [anchor_x(f[0], f[1], a) for f in fr] for nm, a, fr in rows}
need_w = max(2 * max(anch[nm][k], f[0].shape[1] - anch[nm][k]) for nm, a, fr in rows for k, f in enumerate(fr))
CELL_W = int(np.ceil(need_w)) + 2 * PAD_X; CELL_W += CELL_W % 2
CELL_H = max(f[0].shape[0] for nm, a, fr in rows for f in fr) + PAD_B + PAD_T
sheet = np.zeros((CELL_H * len(rows), CELL_W * COLS, 4), np.uint8)
foot = {}; frames = {}; heights = []; branch_top = None
for r, (nm, anchor, fr) in enumerate(rows):
    ws = []
    for k, (rgba, mask) in enumerate(fr):
        h, w = rgba.shape[:2]
        ox = int(round(CELL_W / 2 - anch[nm][k])); oy = CELL_H - PAD_B - h if anchor == 'foot' else PAD_T
        assert ox >= 0 and ox + w <= CELL_W, (nm, k, ox, w, CELL_W)
        sheet[r * CELL_H + oy:r * CELL_H + oy + h, k * CELL_W + ox:k * CELL_W + ox + w] = rgba
        ws.append(w)
        if nm in ('idle_right', 'walk_right'): heights.append(h)
    foot[nm] = int(np.median(ws)); frames[nm] = len(fr)                          # largura típica do corpo: a sombra usa isto, não a da célula
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {
    'image': 'sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': NAMES, 'frames': frames,
    'anchor': {'foot': 'pés na base da célula (padBottom px acima da borda inferior) e centro do tronco no meio dela',
               'branch': 'topo do galho a padTop px do topo da célula, galho centrado (linhas hang_* e curl_*)'},
    'branchRows': [nm for nm, a, fr in rows if a == 'branch'], 'padBottom': PAD_B, 'padTop': PAD_T,
    'bodyHeight': int(np.median(heights)), 'footprintWidth': foot,
    'size': [CELL_W * COLS, CELL_H * len(rows)],
    'note': 'linha = <ação>_<direção>; direções right/left (a esquerda é o espelho, assado)/down (de frente, anda para baixo)/up (de costas, anda para cima); die toca UMA vez (o último quadro é a preguiça deitada)',
}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· bodyHeight', meta['bodyHeight'], '· linhas', len(rows))
