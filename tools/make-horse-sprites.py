"""Gera os sprites do CAVALO (appaloosa) a partir de docs/cavalo_appaloosa_sprites.jpg.
uso: python tools/make-horse-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é um JPEG 1280x720: grade 4 colunas x 3 linhas de células 320x240 com o xadrez de "transparência" JÁ ASSADO na imagem (cinza ~218 / branco ~254, quadrados de 10 px).
  colunas: 0 = de lado (olha p/ a direita) · 1 = de lado (olha p/ a esquerda) · 2 = de costas (2 cavalos por célula) · 3 = de frente (2 por célula)
  linhas : 0 = parado · 1 = caminhada · 2 = trote/galope   (a célula 1,2 traz um cavalo de FRENTE no lugar de um de costas: a arte usa-o como quadro de frente)

Saída em assets/animais/cavalo/:
  walk_sheet.png   grade UNIFORME de 6 colunas (quadros) x 4 linhas (direções), células de CELL_W x CELL_H, fundo transparente
                   linha 0 = direita · 1 = esquerda · 2 = frente (anda para baixo) · 3 = costas (anda para cima)
                   colunas 0-3 = CICLO DE CAMINHADA [passo B, passo A, REPOUSO (pernas juntas), passo C] · colunas 4-5 = TROTE (o jogo usa montado)
                   cada quadro ancorado: PÉS na base da célula e o TRONCO (centro do corpo, sem cauda, pernas e crina) no centro dela
  walk_sheet.json  metadados (célula, linhas, laços, repouso, largura da "pegada" para a sombra) — o jogo usa as mesmas constantes em animais.js
  icon.png         busto 96x96 (cabeça e pescoço) para a loja

Método:
  1. fundo: o cavalo é todo cinza, então COR não separa nada; o que separa é a geometria. Candidato a fundo = claro e sem cor; semente = o que encosta na borda das células
     (depois de uma erosão que fecha vazamentos pelo contorno fino); bolsões fechados (barriga, entre pernas) = pedaços planos nos dois níveis do xadrez.
  2. um componente por cavalo -> borda suave (alfa) com a COR da borda tirada do interior (sem o halo claro do xadrez).
  3. os quadros que faltam saem ESPELHANDO a arte (o cavalo é simétrico; só a luz muda): a fonte tem 4 poses de lado olhando para a esquerda e 2 olhando para a direita.
  4. escala única (SCALE) para todos os quadros — o jogo desenha de 1x a 3x. """
import json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'cavalo_appaloosa_sprites.jpg')
OUT = os.path.join(ROOT, 'assets', 'animais', 'cavalo')
COLS = 6
ROW_NAMES = ['right', 'left', 'down', 'up']
SRC_CELL_W, SRC_CELL_H = 320, 240
SCALE = 0.72                      # fonte -> jogo: o cavalo de lado fica com ~150 px de altura (o jogo o desenha a 104 px: K.h)
PAD_B = 2                         # px livres abaixo dos pés
PAD_X = 3                         # folga lateral mínima
CORE_ERODE = 14                   # (px da fonte) erosão que tira cauda, crina e pernas e deixa o TRONCO: o centro dele ancora o quadro (o corpo não "anda" quando as pernas abrem)
LOOP = [0, 1, 2, 3]               # colunas do ciclo de caminhada
RIDE = [4, 5]                     # colunas do trote
IDLE = 2                          # coluna do repouso (também faz parte do ciclo)

bgr = cv2.imread(SRC)
if bgr is None: raise SystemExit('não achei ' + SRC)
if bgr.shape[:2] != (720, 1280): raise SystemExit('esperava 1280x720, a imagem tem %s' % (bgr.shape[:2],))
rgb = bgr[:, :, ::-1].astype(np.float32)
G = rgb.mean(-1); SAT = rgb.max(-1) - rgb.min(-1)
H, W = G.shape

# ---------- 1. fundo ----------
cand = (G >= 196) & (SAT <= 14)                                               # claro e sem cor: xadrez OU pele branca do cavalo
border = np.zeros((H, W), bool)                                                # linhas da grade entre as células
for k in range(5): border[:, max(0, SRC_CELL_W * k - 4):SRC_CELL_W * k + 4] = True
for k in range(4): border[max(0, SRC_CELL_H * k - 4):SRC_CELL_H * k + 4, :] = True
ce = ndi.binary_erosion(cand, structure=np.ones((3, 3)))                       # a erosão fecha frestas de 1 px no contorno (o pelo branco não "vaza" para o fundo)
lab, _ = ndi.label(ce)
seed = np.unique(lab[border & ce]); seed = seed[seed > 0]
bg = ndi.binary_dilation(np.isin(lab, seed), structure=np.ones((3, 3))) & cand
# bolsões fechados (entre a barriga e as pernas...): pedaços PLANOS nos dois níveis do xadrez, depois crescem pela região claro-e-sem-cor em que estão
mu = cv2.blur(G, (5, 5)); sd = np.sqrt(np.maximum(cv2.blur(G * G, (5, 5)) - mu * mu, 0))
level = ((G >= 206) & (G <= 228)) | (G >= 249)
flat = cand & level & (sd < 2.5) & ~bg
lf, nf = ndi.label(flat)
big = [i + 1 for i, a in enumerate(ndi.sum(flat, lf, range(1, nf + 1))) if a >= 8]
l4, _ = ndi.label(ce)
sid = np.unique(l4[np.isin(lf, big) & ce]); sid = sid[sid > 0]
bg |= ndi.binary_dilation(np.isin(l4, sid), structure=np.ones((3, 3))) & cand
fg = ndi.binary_opening(~bg & ~border, structure=np.ones((2, 2)))
lab, n = ndi.label(fg)

comps = []
for i, sl in enumerate(ndi.find_objects(lab), 1):
    area = int((lab[sl] == i).sum())
    if area >= 2000: comps.append((i, sl, area))
if len(comps) != 18: raise SystemExit('esperava 18 cavalos, achei %d — confira a máscara' % len(comps))

# ---------- 2. um RGBA por cavalo ----------
def cut(i, sl):
    """quadro RGBA (alfa suave, cor da borda vinda do interior) e a máscara binária do componente `i`"""
    pad = 6
    y0, y1, x0, x1 = max(0, sl[0].start - pad), sl[0].stop + pad, max(0, sl[1].start - pad), sl[1].stop + pad
    m = (lab[y0:y1, x0:x1] == i)
    holes, nh = ndi.label(ndi.binary_fill_holes(m) & ~m)                       # farelos de fundo fechados dentro do corpo (<= 60 px) viram corpo; vãos de verdade (barriga, pernas) ficam
    for h in range(1, nh + 1):
        if (holes == h).sum() <= 60: m = m | (holes == h)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0) > 0.5               # contorno liso (limiar duro dá degraus de 1 px)
    core = ndi.binary_erosion(m, structure=np.ones((3, 3)))                     # interior seguro (sem mistura com o xadrez)
    img = bgr[y0:y1, x0:x1, ::-1].astype(np.float32)
    band = (core & ~ndi.binary_erosion(core, structure=np.ones((3, 3)), iterations=2)).astype(np.float32)
    num = cv2.GaussianBlur(img * band[..., None], (0, 0), 2.0); den = cv2.GaussianBlur(band, (0, 0), 2.0)[..., None]
    solid = np.where(core[..., None], img, num / np.maximum(den, 1e-4))        # na borda: a cor do contorno escuro logo abaixo (sem halo claro)
    a = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.7) - 0.2) / 0.6, 0, 1)
    ys, xs = np.nonzero(a > 0.02)
    sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    return np.dstack([solid, a * 255])[sel].astype(np.float32), m[sel]


def cell_of(c):  # componentes de uma célula (linha, coluna da grade 3 x 4) ordenados da esquerda para a direita
    return sorted([k for k in comps if (k[1][0].start + k[1][0].stop) // 2 // SRC_CELL_H == c[0] and (k[1][1].start + k[1][1].stop) // 2 // SRC_CELL_W == c[1]], key=lambda k: k[1][1].start)


SRCF = {}                                                                     # (linha, coluna, índice na célula) -> (rgba, máscara)
for r in range(3):
    for c in range(4):
        cs = cell_of((r, c)); want = 1 if c < 2 else 2
        if len(cs) != want: raise SystemExit('célula %d,%d: esperava %d cavalo(s), achei %d' % (r, c, want, len(cs)))
        for j, (i, sl, area) in enumerate(cs): SRCF[(r, c, j)] = cut(i, sl)


def mirror(f): return (np.ascontiguousarray(f[0][:, ::-1]), np.ascontiguousarray(f[1][:, ::-1]))


def scaled(f):
    """redimensiona com alfa pré-multiplicado (sem halo escuro) e devolve (rgba uint8, máscara)"""
    rgba, _ = f
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:] / 255
    h, w = rgba.shape[:2]; nw, nh = max(1, round(w * SCALE)), max(1, round(h * SCALE))
    s = cv2.resize(pm, (nw, nh), interpolation=cv2.INTER_AREA)
    al = s[..., 3:]; s[..., :3] = np.where(al > 0, s[..., :3] / np.maximum(al / 255, 1e-6), 0)
    out = np.clip(s, 0, 255).astype(np.uint8)
    ys, xs = np.nonzero(out[..., 3] > 6)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out, out[..., 3] > 127


# ---------- 3. as 4 direções x 6 quadros: [passo B, passo A, repouso, passo C, trote 1, trote 2] ----------
S = lambda r, c, j=0: SRCF[(r, c, j)]
POSES = {
    # de lado: a fonte tem a caminhada olhando p/ a direita (1,0) e p/ a esquerda (1,1); o trote só olha para a esquerda (2,0), (2,1) -> espelha na linha da direita
    'right': [mirror(S(0, 1)), S(1, 0), S(0, 0), mirror(S(1, 1)), mirror(S(2, 0)), mirror(S(2, 1))],
    'left':  [mirror(S(0, 0)), S(1, 1), S(0, 1), mirror(S(1, 0)), S(2, 0), S(2, 1)],
    # de frente: duas paradas, duas caminhadas e dois trotes na fonte (a 2ª parada e as caminhadas alternam a pata erguida)
    'down':  [S(0, 3, 1), S(1, 3, 0), S(0, 3, 0), S(1, 3, 1), S(2, 3, 0), S(2, 3, 1)],
    # de costas: só uma caminhada (a pata de trás erguida é a de um lado) -> o espelho dela é a do outro lado
    'up':    [S(0, 2, 1), S(1, 2, 0), S(0, 2, 0), mirror(S(1, 2, 0)), S(2, 2, 0), S(2, 2, 1)],
}
frames = {d: [scaled(f) for f in POSES[d]] for d in ROW_NAMES}


def anchor_x(rgba, mask):
    """x do centro do TRONCO: a máscara erodida só guarda o corpo grosso (cauda, crina, orelhas e pernas somem), então o centro não oscila com a pose"""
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
        if k in LOOP: widths[d].append(w)
        if r < 2 and k in LOOP: heights.append(h)
foot = {d: int(np.median(widths[d])) for d in ROW_NAMES}                       # largura típica do corpo: a sombra usa isto, não a da célula
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'walk_sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

# ---------- 4. ícone da loja (aparece a 44 px): BUSTO quadrado (cabeça, pescoço e peito); o cavalo inteiro ficaria minúsculo ----------
ICON, BUST, FADE = 96, 118, 20
fr = sheet[0:CELL_H, IDLE * CELL_W:(IDLE + 1) * CELL_W]                       # linha "right", repouso (olha para a direita)
ys, xs = np.nonzero(fr[..., 3] > 8)
x1, y0 = xs.max() + 1 + 4, max(0, ys.min() - 3)                                 # um respiro entre o focinho/orelha e a borda do ícone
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
    'image': 'walk_sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': ROW_NAMES, 'frames': COLS,
    'anchor': 'pés na base da célula (PAD_B px acima da borda inferior) e centro do tronco no meio da célula', 'padBottom': PAD_B,
    'bodyHeight': int(np.median(heights)), 'footprintWidth': foot, 'idleFrame': {d: IDLE for d in ROW_NAMES},
    'loop': {d: LOOP for d in ROW_NAMES}, 'ride': {d: RIDE for d in ROW_NAMES}, 'size': [CELL_W * COLS, CELL_H * 4],
    'note': 'colunas 0-3 = ciclo de caminhada (a 2 é o repouso, pernas juntas) · colunas 4-5 = trote (montado). Direções do jogo: 0 baixo(front) · 1 cima(back) · 2 esquerda · 3 direita',
}
with open(os.path.join(OUT, 'walk_sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('walk_sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· icon.png', icon.shape[1], 'x', icon.shape[0],
      '· bodyHeight', meta['bodyHeight'], '· pegadas', foot)
