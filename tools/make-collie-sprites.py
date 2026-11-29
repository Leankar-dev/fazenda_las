"""Gera os sprites do BORDER COLLIE a partir de docs/border_collie_sprites.jpg.
uso: python tools/make-collie-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é um JPEG 1280x720 (pixel art) com o xadrez de "transparência" JÁ ASSADO e uma grade de linhas finas; as poses NÃO caem na grade: a "caminhada" e a "corrida" de lado têm UMA pose por
lado (a da direita invade a coluna de rótulos), e de frente/costas há 1 ou 2 poses por ação. Então o jogo anima com POSES + código (balanço, alternar poses), como já faz com o outro cachorro:
  parado: direita · esquerda · costas (2) · frente (2)
  andando: direita · esquerda · costas 3/4 · costas · frente 3/4 · frente (2)
  correndo: direita · esquerda · costas 3/4 (2) · frente (2)

Saída em assets/animais/collie/:
  sheet.png   uma POSE por linha, 1 coluna, células uniformes, fundo transparente, PATAS na base e o centro do corpo no meio
  sheet.json  metadados (célula, linhas, `faces`: para onde cada pose OLHA, largura do corpo para a sombra) — o jogo usa as mesmas constantes em animais.js (COLLIE); tests/build.test.js confere

Método: 1) as linhas da grade (e as divisórias das colunas) são APAGADAS por inpaint (cruzam os cachorros); 2) fundo = claro e sem cor ligado à borda (a erosão fecha frestas finas no contorno: o
peito e as patas BRANCAS do collie não vazam); 3) a sombra no chão (cinza suave, grudada nas patas) sai por cor na faixa dos pés; 4) um componente por pose, alfa suave com a cor da borda tirada do
interior (sem o halo claro do xadrez)."""
import json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'border_collie_sprites.jpg')
OUT = os.path.join(ROOT, 'assets', 'animais', 'collie')
PAD_B, PAD_X = 2, 3

# (nome, x0, x1, y0, y1, para onde olha) — caixas medidas na fonte
POSES = [
    ('idle_right', 194, 416, 87, 245, 'right'), ('idle_left', 451, 671, 88, 245, 'left'), ('idle_back1', 723, 786, 80, 248, 'back'), ('idle_back2', 848, 911, 80, 248, 'back'),
    ('idle_front1', 998, 1070, 76, 249, 'front'), ('idle_front2', 1143, 1215, 77, 249, 'front'),
    ('walk_right', 20, 270, 300, 458, 'right'), ('walk_left', 294, 522, 304, 453, 'left'), ('walk_back34', 554, 640, 298, 459, 'back'), ('walk_back', 714, 782, 298, 459, 'back'),
    ('walk_front34', 843, 913, 297, 465, 'front'), ('walk_front1', 996, 1068, 288, 464, 'front'), ('walk_front2', 1140, 1213, 290, 464, 'front'),
    ('run_right', 20, 270, 524, 664, 'right'), ('run_left', 297, 532, 533, 667, 'left'), ('run_back34a', 558, 741, 525, 661, 'back'), ('run_back34b', 789, 913, 525, 670, 'back'),
    ('run_front1', 994, 1072, 531, 676, 'front'), ('run_front2', 1137, 1219, 528, 675, 'front'),
]
TEXT_BOXES = [(14, 168, 284, 344), (14, 168, 498, 562)]       # rótulos "WALKING CYCLE 4 FRAMES" e "RUNNING CYCLE 4 FRAMES" (x0, x1, y0, y1): a cauda do cachorro da direita passa por baixo deles

bgr0 = cv2.imread(SRC)
if bgr0 is None: raise SystemExit('não achei ' + SRC)
if bgr0.shape[:2] != (720, 1280): raise SystemExit('esperava 1280x720, a imagem tem %s' % (bgr0.shape[:2],))
H, W = bgr0.shape[:2]

# 1) apaga as linhas da grade (inpaint): cruzam as patas e as caudas
lm = np.zeros((H, W), np.uint8)
for x in (176, 440, 700, 959): lm[:, x - 2:x + 3] = 255
for y in (271, 484): lm[y - 2:y + 3, :] = 255
lm[:66, :] = 0
bgr = cv2.inpaint(bgr0, lm, 3, cv2.INPAINT_TELEA)
rgb = bgr[:, :, ::-1].astype(np.float32)
G = rgb.mean(-1); SAT = rgb.max(-1) - rgb.min(-1)

# 2) fundo
cand = (G >= 186) & (SAT <= 16)
ce = ndi.binary_erosion(cand, structure=np.ones((3, 3)))
border = np.zeros((H, W), bool); border[:, 12:16] = True; border[:, -4:] = True; border[66:70] = True; border[-4:] = True
for x in (440, 700, 959): border[:, x - 6:x - 3] = True
for y in (271, 484): border[y - 6:y - 3, :] = True
lab, _ = ndi.label(ce); seed = np.unique(lab[border & ce]); seed = seed[seed > 0]
bg = ndi.binary_dilation(np.isin(lab, seed), structure=np.ones((3, 3))) & cand
fg_all = ~bg; fg_all[:66] = False; fg_all[:, :16] = False
for (x0, x1, y0, y1) in TEXT_BOXES: fg_all[y0:y1, x0:x1] = False
fg_all = ndi.binary_opening(fg_all, structure=np.ones((2, 2)))


def cut(x0, x1, y0, y1):
    """RGBA float (alfa suave, cor da borda do interior), a máscara binária e o canto do recorte"""
    pad = 4
    ya, yb, xa, xb = max(0, y0 - pad), min(H, y1 + pad), max(0, x0 - pad), min(W, x1 + pad)
    m0 = fg_all[ya:yb, xa:xb]
    m0 = ndi.binary_closing(m0, structure=np.ones((3, 3)), iterations=1)
    lab, n = ndi.label(m0)
    if n == 0: raise SystemExit('caixa vazia ' + str((x0, y0)))
    keep = int(np.argmax(ndi.sum(m0, lab, range(1, n + 1)))) + 1
    m = ndi.binary_fill_holes(lab == keep)
    # bolsões de xadrez (entre as patas e sob a barriga: fechados, o fundo não os alcança): claros, sem cor e com os DOIS tons alternados do xadrez (~222 e ~255). O pelo branco do peito não tem esse
    # padrão (é um tom só, com sombreado), então fica. Só na metade de baixo do cachorro.
    gl = G[ya:yb, xa:xb]; sl_ = SAT[ya:yb, xa:xb]; ys0 = np.nonzero(m.any(1))[0]; low0 = np.zeros_like(m); low0[int(ys0.min() + (ys0.max() - ys0.min()) * .45):] = True
    like = m & (gl >= 205) & (sl_ <= 16) & low0
    ll, nl = ndi.label(like)
    for j in range(1, nl + 1):
        comp = ll == j
        if comp.sum() >= 30 and (comp & (gl >= 214) & (gl <= 232)).sum() >= 8 and (comp & (gl >= 248)).sum() >= 8: m = m & ~ndi.binary_dilation(comp, structure=np.ones((3, 3)), iterations=1)
    lm_, nm_ = ndi.label(m)
    if nm_ > 1: m = lm_ == (1 + int(np.argmax(ndi.sum(m, lm_, range(1, nm_ + 1)))))
    # sombra no chão: cinza suave e sem cor na faixa dos pés (mais escuro que o xadrez, mais claro que o pelo escuro): sai; as patas brancas têm contorno escuro e ficam
    ys = np.nonzero(m.any(1))[0]; top, bot = ys.min(), ys.max()
    g = G[ya:yb, xa:xb]; sat = SAT[ya:yb, xa:xb]
    band = np.zeros_like(m); band[int(top + (bot - top) * .80):] = True
    shadow = m & band & (g > 120) & (g < 214) & (sat < 22)
    shadow = ndi.binary_opening(shadow, structure=np.ones((2, 2)))
    m2 = m & ~ndi.binary_dilation(shadow, structure=np.ones((3, 3)), iterations=1)
    lab2, n2 = ndi.label(m2)
    if n2 > 1: m2 = lab2 == (1 + int(np.argmax(ndi.sum(m2, lab2, range(1, n2 + 1)))))
    m = cv2.GaussianBlur(m2.astype(np.float32), (0, 0), 0.8) > 0.5
    core = ndi.binary_erosion(m, structure=np.ones((3, 3)))
    img = rgb[ya:yb, xa:xb]
    band2 = (core & ~ndi.binary_erosion(core, structure=np.ones((3, 3)), iterations=2)).astype(np.float32)
    num = cv2.GaussianBlur(img * band2[..., None], (0, 0), 1.6); den = cv2.GaussianBlur(band2, (0, 0), 1.6)[..., None]
    solid = np.where(core[..., None], img, num / np.maximum(den, 1e-4))
    a = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.6) - 0.2) / 0.6, 0, 1)
    ys, xs = np.nonzero(a > 0.02)
    sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    return np.dstack([solid, a * 255])[sel].astype(np.uint8), m[sel]


def anchor_x(mask):
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, min(mask.shape) // 8))[1:-1, 1:-1]
    if er.sum() < 30: er = mask
    return float(np.nonzero(er)[1].mean())


frames = [(n, *cut(x0, x1, y0, y1), face) for n, x0, x1, y0, y1, face in POSES]
anch = [anchor_x(f[2]) for f in frames]
need_w = max(2 * max(a, f[1].shape[1] - a) for a, f in zip(anch, frames))
CW = int(np.ceil(need_w)) + 2 * PAD_X; CW += CW % 2
CH = max(f[1].shape[0] for f in frames) + PAD_B + 2
sheet = np.zeros((CH * len(frames), CW, 4), np.uint8); foot = {}
for r, ((name, rgba, mask, face), a) in enumerate(zip(frames, anch)):
    h, w = rgba.shape[:2]; ox = int(round(CW / 2 - a)); oy = CH - PAD_B - h
    assert ox >= 0 and ox + w <= CW, (name, ox, w, CW)
    sheet[r * CH + oy:r * CH + oy + h, ox:ox + w] = rgba; foot[name] = int(w)
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {'image': 'sheet.png', 'cell': [CW, CH], 'columns': 1, 'rows': [f[0] for f in frames], 'frames': 1, 'faces': {f[0]: f[3] for f in frames},
        'anchor': 'patas na base da célula (PAD_B px acima da borda inferior) e centro do corpo no meio', 'padBottom': PAD_B, 'footprintWidth': foot, 'bodyHeight': int([f for f in frames if f[0] == 'idle_right'][0][1].shape[0]), 'size': [CW, CH * len(frames)],
        'note': 'uma POSE por linha (pixel art). direita/esquerda olham para o lado do nome; costas e frente são o cachorro de costas/de frente. A caminhada e a corrida de lado têm 1 pose por lado: o jogo alterna a pose de passo com a de parado e balança o corpo.'}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', CW, 'x', CH, '·', len(frames), 'poses ·', os.path.getsize(png), 'bytes · pegadas', foot)
