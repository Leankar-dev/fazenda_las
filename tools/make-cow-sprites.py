"""Gera os sprites da VACA (holandesa preto e branco) a partir de docs/vaca_sprites.jpg.
uso: python tools/make-cow-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é um JPEG 1280x720 com títulos, rótulos e uma grade de 6 colunas x 3 linhas; o xadrez de "transparência" e uma SOMBRA no chão estão assados em cada célula.
  linhas : 0 = parada · 1 = caminhada · 2 = corrida (o jogo não usa: as vacas só andam devagar)
  colunas: 0 = de lado p/ a direita · 1 = de lado p/ a esquerda · 2 = de costas · 3 = de costas (2 vacas na linha 0; a 2ª encosta na grade e vem cortada: fica de fora; na linha 1 é uma
           vaca de lado p/ a esquerda) · 4 = de frente · 5 = de frente (na linha 0 e na 1 de lado, 3/4, p/ a esquerda; os rótulos da fonte estão trocados, vale o que se VÊ).

Saída em assets/animais/vaca/:
  sheet.png   grade UNIFORME de 4 colunas (quadros) x 4 linhas (direções), células CELL_W x CELL_H, fundo transparente
              linha 0 = direita · 1 = esquerda · 2 = frente (anda para baixo) · 3 = costas (anda para cima)
              colunas = CICLO DE CAMINHADA [parada B, passo A, REPOUSO (a vaca em pé), passo B]; pés na base da célula e o TRONCO no centro dela
  sheet.json  metadados (célula, linhas, laço, repouso, largura da "pegada" para a sombra) — o jogo usa as mesmas constantes em animais.js (COW)
  icon.png    busto 96x96 (cabeça e pescoço, 3/4) para a loja

Método (o mesmo do cavalo, tools/make-horse-sprites.py, mais a sombra):
  1. fundo: claro e sem cor + encostado na borda da célula (erosão fecha frestas no contorno); bolsões fechados (entre barriga e pernas) = quadrados planos do xadrez perto dele;
     a SOMBRA (cinza neutro, mais escura que o xadrez, colada no chão) sai junto — o jogo desenha a própria sombra.
  2. um componente por vaca -> borda suave (alfa) com a COR da borda tirada do interior (sem o halo claro do xadrez).
  3. os quadros que faltam saem ESPELHANDO a arte (a vaca é quase simétrica, só a luz muda).
  4. escala única (SCALE) para todos os quadros — o jogo desenha de 1x a 3x. """
import json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'vaca_sprites.jpg')
OUT = os.path.join(ROOT, 'assets', 'animais', 'vaca')
COLS = 4
ROW_NAMES = ['right', 'left', 'down', 'up']
GX = [129, 344, 565, 735, 905, 1072, 1280]       # linhas verticais da grade (6 colunas)
GY = [36, 236, 271, 462, 497, 697]               # linhas horizontais (3 linhas: topo/base de cada uma)
LABEL = 30                                       # px do topo de cada célula ocupados pelo rótulo ("RIGHT-FACING"...)
SCALE = 0.8                                      # fonte -> jogo: a vaca de lado fica com ~110 px de altura (o jogo a desenha a 72 px: K.h)
PAD_B, PAD_X = 2, 3
CORE_ERODE = 12                                  # (px da fonte) erosão que deixa só o TRONCO (sem pernas, cauda, chifres): o centro dele ancora o quadro
LOOP = [0, 1, 2, 3]
IDLE = 2

bgr = cv2.imread(SRC)
if bgr is None: raise SystemExit('não achei ' + SRC)
if bgr.shape[:2] != (720, 1280): raise SystemExit('esperava 1280x720, a imagem tem %s' % (bgr.shape[:2],))
rgb = bgr[:, :, ::-1].astype(np.float32)
G = rgb.mean(-1); SAT = rgb.max(-1) - rgb.min(-1)
H, W = G.shape

# ---------- 1. fundo e sombra ----------
border = np.ones((H, W), bool)                   # tudo que NÃO é a área útil de uma célula (títulos, rótulos, linhas da grade) conta como fundo
cellid = -np.ones((H, W), int)
for r in range(3):
    for c in range(6):
        y0, y1, x0, x1 = GY[2 * r] + 4 + LABEL, GY[2 * r + 1] - 3, GX[c] + 4, GX[c + 1] - 3
        border[y0:y1, x0:x1] = False; cellid[y0:y1, x0:x1] = r * 6 + c
cand = (G >= 196) & (SAT <= 14)                  # claro e sem cor: xadrez OU pelagem branca
ce = ndi.binary_erosion(cand, structure=np.ones((3, 3)))
lab, _ = ndi.label(ce)
seed = np.unique(lab[border & ce]); seed = seed[seed > 0]
bg = ndi.binary_dilation(np.isin(lab, seed), structure=np.ones((3, 3))) & cand
# bolsões fechados: quadrados PLANOS do xadrez (cinza ~231 / branco ~253) de pelo menos 6x6 px, e a região clara em que estão
mu = cv2.blur(G, (5, 5)); sd = np.sqrt(np.maximum(cv2.blur(G * G, (5, 5)) - mu * mu, 0))
flat = ndi.binary_erosion(cand & (G >= 224) & (G <= 240) & (SAT <= 3) & (sd < 1.8) & ~bg & ~border, structure=np.ones((6, 6)))
white = ndi.binary_erosion(cand & (G >= 248) & (SAT <= 3) & (sd < 1.8) & ~bg & ~border, structure=np.ones((6, 6))) & ndi.binary_dilation(flat, structure=np.ones((3, 3)), iterations=14)
sid = np.unique(lab[(flat | white) & ce]); sid = sid[sid > 0]
bg |= ndi.binary_dilation(np.isin(lab, sid), structure=np.ones((3, 3))) & cand
# sombra: cinza neutro (nem branco nem preto) colado no fundo
sh = (SAT <= 7) & (G >= 105) & (G < 200) & ~bg & ~border
shl, _ = ndi.label(sh, structure=np.ones((3, 3)))
near = ndi.binary_dilation(bg | border, structure=np.ones((3, 3)), iterations=2)
keep = np.unique(shl[near & sh]); keep = keep[keep > 0]
shadow = np.isin(shl, keep)
# bolsões que só se ligavam ao fundo pela sombra (entre as patas)
s2 = np.unique(lab[ndi.binary_dilation(shadow, structure=np.ones((3, 3)), iterations=2) & ce]); s2 = s2[s2 > 0]
bg |= ndi.binary_dilation(np.isin(lab, s2), structure=np.ones((3, 3))) & cand
fg = ~bg & ~border
fg &= ~ndi.binary_dilation(shadow, structure=np.ones((3, 3))) | ~sh
fg = ndi.binary_opening(fg, structure=np.ones((2, 2)))
lab, n = ndi.label(fg)

comps = []
for i, sl in enumerate(ndi.find_objects(lab), 1):
    if int((lab[sl] == i).sum()) >= 1500: comps.append((i, sl))
if len(comps) != 19: raise SystemExit('esperava 19 vacas, achei %d — confira a máscara: %s' % (len(comps), [(int(cellid[(s[0].start+s[0].stop)//2, (s[1].start+s[1].stop)//2]), int((lab[s]==i).sum())) for i, s in comps]))


# ---------- 2. um RGBA por vaca ----------
def cut(i, sl):
    """quadro RGBA (alfa suave, cor da borda vinda do interior) e a máscara binária do componente `i`"""
    pad = 6
    y0, y1, x0, x1 = max(0, sl[0].start - pad), sl[0].stop + pad, max(0, sl[1].start - pad), sl[1].stop + pad
    m = (lab[y0:y1, x0:x1] == i)
    holes, nh = ndi.label(ndi.binary_fill_holes(m) & ~m)                       # farelos de fundo fechados dentro do corpo (<= 60 px) viram corpo; vãos de verdade ficam
    for h in range(1, nh + 1):
        if (holes == h).sum() <= 60: m = m | (holes == h)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0) > 0.5
    core = ndi.binary_erosion(m, structure=np.ones((3, 3)))
    img = bgr[y0:y1, x0:x1, ::-1].astype(np.float32)
    band = (core & ~ndi.binary_erosion(core, structure=np.ones((3, 3)), iterations=2)).astype(np.float32)
    num = cv2.GaussianBlur(img * band[..., None], (0, 0), 2.0); den = cv2.GaussianBlur(band, (0, 0), 2.0)[..., None]
    solid = np.where(core[..., None], img, num / np.maximum(den, 1e-4))        # na borda: a cor do contorno logo abaixo (sem halo claro do xadrez)
    a = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.7) - 0.2) / 0.6, 0, 1)
    ys, xs = np.nonzero(a > 0.02)
    sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    return np.dstack([solid, a * 255])[sel].astype(np.float32), m[sel]


SRCF = {}                                                                     # (linha, coluna, índice na célula) -> (rgba, máscara)
bycell = {}
for i, sl in comps:
    cy, cx = (sl[0].start + sl[0].stop) // 2, (sl[1].start + sl[1].stop) // 2
    bycell.setdefault(int(cellid[cy, cx]), []).append((i, sl))
for cid, cs in bycell.items():
    for j, (i, sl) in enumerate(sorted(cs, key=lambda k: k[1][1].start)): SRCF[(cid // 6, cid % 6, j)] = cut(i, sl)
need = [(0, 0), (0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (1, 0), (1, 1), (1, 2), (1, 3), (1, 4), (1, 5)]
miss = [k for k in need if (k[0], k[1], 0) not in SRCF]
if miss: raise SystemExit('faltam vacas nas células %s' % miss)


def mirror(f): return (np.ascontiguousarray(f[0][:, ::-1]), np.ascontiguousarray(f[1][:, ::-1]))


def scaled(f):
    """redimensiona com alfa pré-multiplicado (sem halo escuro) e devolve (rgba uint8, máscara)"""
    rgba, _ = f
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:] / 255
    h, w = rgba.shape[:2]
    s = cv2.resize(pm, (max(1, round(w * SCALE)), max(1, round(h * SCALE))), interpolation=cv2.INTER_AREA)
    al = s[..., 3:]; s[..., :3] = np.where(al > 0, s[..., :3] / np.maximum(al / 255, 1e-6), 0)
    out = np.clip(s, 0, 255).astype(np.uint8)
    ys, xs = np.nonzero(out[..., 3] > 6)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out, out[..., 3] > 127


# ---------- 3. as 4 direções x 4 quadros: [parada B, passo A, repouso, passo B] ----------
S = lambda r, c, j=0: SRCF[(r, c, j)]
POSES = {
    # de lado: a fonte tem a parada/caminhada olhando p/ a direita (c0) e p/ a esquerda (c1, mais a variante 3/4 em 0,5 e 1,3) -> a linha da direita espelha o que falta
    'right': [mirror(S(0, 5)), S(1, 0), S(0, 0), mirror(S(1, 3))],
    'left':  [S(0, 5), S(1, 1), S(0, 1), S(1, 3)],
    # de frente: uma parada e duas caminhadas (a pata da frente muda de lado); a outra parada é o espelho
    'down':  [mirror(S(0, 4)), S(1, 4), S(0, 4), S(1, 5)],
    # de costas: duas paradas (0,2 e 0,3) e uma caminhada; o espelho dela é o passo do outro lado
    'up':    [S(0, 3), S(1, 2), S(0, 2), mirror(S(1, 2))],
}
frames = {d: [scaled(f) for f in POSES[d]] for d in ROW_NAMES}


def anchor_x(rgba, mask):
    """x do centro do TRONCO: a máscara erodida só guarda o corpo grosso (pernas, cauda, chifres e orelhas somem), então o centro não oscila com a pose"""
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, round(CORE_ERODE * SCALE)))[1:-1, 1:-1]
    if er.sum() < 50: er = mask
    return float(np.nonzero(er)[1].mean())


anch = {d: [anchor_x(*f) for f in frames[d]] for d in ROW_NAMES}
need_w = max(2 * max(anch[d][k], f[0].shape[1] - anch[d][k]) for d in ROW_NAMES for k, f in enumerate(frames[d]))
CELL_W = int(np.ceil(need_w)) + 2 * PAD_X; CELL_W += CELL_W % 2
CELL_H = max(f[0].shape[0] for d in ROW_NAMES for f in frames[d]) + PAD_B + 2
sheet = np.zeros((CELL_H * 4, CELL_W * COLS, 4), np.uint8)
widths = {d: [] for d in ROW_NAMES}; heights = []
for r, d in enumerate(ROW_NAMES):
    for k, (rgba, mask) in enumerate(frames[d]):
        h, w = rgba.shape[:2]
        ox = int(round(CELL_W / 2 - anch[d][k])); oy = CELL_H - PAD_B - h
        assert ox >= 0 and ox + w <= CELL_W, (d, k, ox, w, CELL_W)
        sheet[r * CELL_H + oy:r * CELL_H + oy + h, k * CELL_W + ox:k * CELL_W + ox + w] = rgba
        widths[d].append(w)
        if r < 2: heights.append(h)
foot = {d: int(np.median(widths[d])) for d in ROW_NAMES}                       # largura típica do corpo: a sombra usa isto, não a da célula
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

# ---------- 4. ícone da loja (aparece a 44 px): BUSTO (cabeça e pescoço, 3/4, olhando para a direita) ----------
ICON, BUST, FADE = 96, 104, 18
fr = sheet[0:CELL_H, 0:CELL_W]                                                # linha "right", coluna 0 = a variante 3/4 espelhada
ys, xs = np.nonzero(fr[..., 3] > 8)
x1, y0 = xs.max() + 1 + 4, max(0, ys.min() - 3)
crop = fr[y0:y0 + BUST, max(0, x1 - BUST):x1]
pad = np.zeros((BUST, BUST, 4), np.uint8); pad[:crop.shape[0], BUST - crop.shape[1]:] = crop
ramp = np.clip(np.arange(BUST) / FADE, 0, 1)                                    # o corte do corpo (esquerda e embaixo) esmaece em vez de terminar em linha reta
pad[..., 3] = (pad[..., 3] * np.minimum(ramp[None, :], np.clip((BUST - 1 - np.arange(BUST)) / FADE, 0, 1)[:, None])).astype(np.uint8)
pm = pad.astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
small = cv2.resize(pm, (ICON, ICON), interpolation=cv2.INTER_AREA)
al = small[..., 3:]; small[..., :3] = np.where(al > 0, small[..., :3] / np.maximum(al / 255, 1e-6), 0)
icon = np.clip(small, 0, 255).astype(np.uint8)
cv2.imwrite(os.path.join(OUT, 'icon.png'), cv2.cvtColor(icon, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {
    'source': 'docs/vaca_sprites.jpg', 'image': 'sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': ROW_NAMES, 'frames': COLS,
    'anchor': 'pés na base da célula (PAD_B px acima da borda inferior) e centro do tronco no meio da célula', 'padBottom': PAD_B,
    'bodyHeight': int(np.median(heights)), 'footprintWidth': foot, 'idleFrame': {d: IDLE for d in ROW_NAMES},
    'loop': {d: LOOP for d in ROW_NAMES}, 'size': [CELL_W * COLS, CELL_H * 4],
    'note': 'colunas 0-3 = ciclo de caminhada (a 2 é o repouso: a vaca em pé). Direções do jogo: 0 baixo(front) · 1 cima(back) · 2 esquerda · 3 direita',
}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· icon.png', icon.shape[1], 'x', icon.shape[0],
      '· bodyHeight', meta['bodyHeight'], '· pegadas', foot)
