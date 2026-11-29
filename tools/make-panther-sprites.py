"""Gera os sprites da PANTERA-NEGRA (onça-preta, Panthera onca) a partir de docs/pantera_negra_sprites.png.
uso: python tools/make-panther-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é um PNG 1536x1024 RGBA que JÁ TRAZ o recorte no canal alfa (fundo transparente), mas com:
  - molduras e rótulos azuis do painel (opacos), que ficam de fora porque só se lê o INTERIOR de cada painel;
  - uma ELIPSE de sombra pálida sob as patas de cada pose, opaca no alfa (cinza-azulada clara): sai por cor (a pantera é preta; só os olhos amarelos, os dentes e os bigodes são claros, e ficam longe dos pés);
  - poses em ESCALAS diferentes: o "parado" (1 pose por direção) e o "ataque" (1 pose grande por direção, na faixa de baixo) são ampliações; a caminhada e a corrida (4 quadros por direção) estão em escala pequena.
  Painéis (de cima para baixo): parado · andando · correndo, cada um com 4 blocos: ESQUERDA, DIREITA, CIMA (de costas), BAIXO (de frente). Faixa de baixo: ataque esquerda · frente · costas · direita.

Saída em assets/animais/pantera/:
  sheet.png   grade UNIFORME de 4 colunas x 16 linhas (4 ações x 4 direções), células de CELL_W x CELL_H, fundo transparente. Ordem das linhas: para cada ação em [idle, walk, run, attack],
              as direções [right, left, down, up]  (nome = '<ação>_<direção>'). idle e attack têm 1 quadro (a coluna 0); walk e run têm 4. Pés na base da célula e TRONCO no centro dela.
  sheet.json  metadados (célula, linhas, nº de quadros por linha, pegada da sombra) — o jogo usa as mesmas constantes em fauna.js (PANTERA); tests/fauna.test.js confere.
  NÃO há pose deitada nem de morte: a pantera descansa de dia FORA DA VISTA (na toca, na mata fechada).

Método: alfa da fonte (alisado) + tira a sombra (claro e sem cor, na faixa dos pés) + um componente por pose; ESCALA por direção = a largura do CORPO (cabeça e tronco, sem rabo e sem patas) de
cada pose igualada à da caminhada (a referência, em escala 1:1 ~ o tamanho do jogo); o ataque sai um pouco maior (o bote estica o corpo)."""
import json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'pantera_negra_sprites.png')
OUT = os.path.join(ROOT, 'assets', 'animais', 'pantera')
COLS = 4
ACTIONS = ['idle', 'walk', 'run', 'attack']
DIRS = ['right', 'left', 'down', 'up']                                   # ordem das linhas na saída
NFR = {'idle': 1, 'walk': 4, 'run': 4, 'attack': 1}                      # quadros por ação
PX = {'left': (158, 558), 'right': (568, 944), 'up': (955, 1233), 'down': (1244, 1527)}          # x dos 4 painéis de direção (interior)
PY = {'idle': (66, 312), 'walk': (322, 515), 'run': (526, 725)}          # y dos 3 painéis de ação
ATTACK = {'left': (10, 545), 'down': (560, 800), 'up': (860, 1060), 'right': (1070, 1530)}     # x dos 4 poses da faixa de baixo (y 735..1020)
ATTACK_Y = (735, 1020)
SCALE = 1.0                       # escala da caminhada/corrida (a referência): fonte -> jogo
IDLE_H = {'right': .82, 'left': .82, 'down': 1.0, 'up': 1.0}      # o PERFIL parado (corpo comprido) fica com esta fração da ALTURA do corpo da caminhada (vista 3/4, encolhida): perfil e 3/4 não têm o mesmo tamanho sem um "pulo"; de frente/costas não há encolhimento
ATTACK_ZOOM = {'left': 1.35, 'right': 1.35, 'down': 1.45, 'up': 1.3}      # quanto a pose de ataque da fonte está AMPLIADA em relação ao parado (medido pelo tamanho da cabeça)
PAD_B, PAD_X = 2, 3
CORE_ERODE = 9                    # erosão (px) que tira rabo, patas e cabeça e deixa o TRONCO: o centro dele ancora o quadro

im = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
if im is None: raise SystemExit('não achei ' + SRC)
if im.shape != (1024, 1536, 4): raise SystemExit('esperava 1536x1024 RGBA, a imagem tem %s' % (im.shape,))
rgb = im[..., :3][..., ::-1].astype(np.float32)                         # RGB
alpha = im[..., 3].astype(np.float32) / 255
G = rgb.mean(-1); SAT = rgb.max(-1) - rgb.min(-1)
H, W = G.shape


def region(action, d):
    if action == 'attack': (x0, x1), (y0, y1) = ATTACK[d], ATTACK_Y
    else: (x0, x1), (y0, y1) = PX[d], PY[action]
    return x0, x1, y0, y1


def extract(action, d):
    """lista de quadros (rgba float, máscara) da região de (ação, direção), da esquerda para a direita"""
    x0, x1, y0, y1 = region(action, d)
    a = alpha[y0:y1, x0:x1].copy(); g = G[y0:y1, x0:x1]; sat = SAT[y0:y1, x0:x1]
    m = a > 0.5
    ys = np.nonzero(m.any(1))[0]; top, bot = ys.min(), ys.max()
    band = np.zeros_like(m); band[int(top + (bot - top) * (.88 if d == 'down' and action in ('idle', 'attack') else .70)):] = True      # a faixa dos pés: a sombra pálida mora aqui (de frente e agachada a cara chega perto dos pés: faixa mais baixa)
    strict = action in ('walk', 'run') or (action, d) == ('attack', 'down')                                            # (nos quadros pequenos sobra uma franja cinza-clara; nas poses grandes o rabo e o focinho têm brilho parecido: lá só o claro de verdade)
    low = np.zeros_like(m); low[int(top + (bot - top) * .90):] = True                  # os 10% mais baixos: só resíduo da sombra sob as patas (as pernas, mais acima, têm brilho de pelo)
    shadow = m & ((band & (g > 92)) | (strict & low & (g > 64) & (sat < 35))) & ~(sat > 75)                                  # claro na faixa dos pés (o pelo, mesmo com brilho, é bem mais escuro; o olho amarelo tem cor)
    shadow = ndi.binary_dilation(shadow, structure=np.ones((3, 3)), iterations=2) & m & (band & (g > 70) | low) & ~(sat > 75)      # (e a franja suave em volta)
    a[shadow] = 0
    m = ndi.binary_opening(a > 0.5, structure=np.ones((2, 2)))
    lab, n = ndi.label(m)
    if NFR[action] == 1:                                                         # pose única: o que sobrar (ponta do rabo solta, por exemplo) faz parte dela
        keep = [i for i, sl in enumerate(ndi.find_objects(lab), 1) if (lab[sl] == i).sum() >= 150]
        lab = np.where(np.isin(lab, keep), 1, 0)
        comps = [(1, ndi.find_objects(lab)[0])]
    else:
        comps = [(i, sl) for i, sl in enumerate(ndi.find_objects(lab), 1) if (lab[sl] == i).sum() >= 500]
        comps.sort(key=lambda c: c[1][1].start)
    if len(comps) != NFR[action]: raise SystemExit('%s/%s: esperava %d pose(s), achei %d' % (action, d, NFR[action], len(comps)))
    out = []
    for i, sl in comps:
        pad = 3
        ya, yb, xa, xb = max(0, sl[0].start - pad), min(a.shape[0], sl[0].stop + pad), max(0, sl[1].start - pad), min(a.shape[1], sl[1].stop + pad)
        mm = ndi.binary_fill_holes(lab[ya:yb, xa:xb] == i) | (lab[ya:yb, xa:xb] == i)
        aa = np.clip(cv2.GaussianBlur(np.where(mm, a[ya:yb, xa:xb], 0).astype(np.float32), (0, 0), .6), 0, 1)
        aa = np.where(mm, np.maximum(aa, .0), 0)
        col = rgb[y0 + ya:y0 + yb, x0 + xa:x0 + xb]
        rgba = np.dstack([col, aa * 255]).astype(np.float32)
        ys, xs = np.nonzero(aa > 0.02)
        sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        out.append((rgba[sel], (aa > .5)[sel]))
    return out


def body_height(mask):
    """altura do CORPO (da cabeça aos pés, sem o rabo fino): a máscara aberta com um núcleo grosso"""
    k = max(5, int(round(min(mask.shape) * .11)))
    op = ndi.binary_opening(np.pad(mask, 2), structure=np.ones((k, k)))[2:-2, 2:-2]
    if op.sum() < 80: op = mask
    ys = np.nonzero(op.any(1))[0]
    return float(ys.max() - ys.min() + 1)


SRCF = {(a, d): extract(a, d) for a in ACTIONS for d in DIRS}

# ---------- escala: o corpo de cada pose iguala o da caminhada daquela direção ----------
def scaled(f, k):
    rgba, _ = f
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:] / 255
    h, w = rgba.shape[:2]; nw, nh = max(1, round(w * k)), max(1, round(h * k))
    s = cv2.resize(pm, (nw, nh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    al = s[..., 3:]; s[..., :3] = np.where(al > 0, s[..., :3] / np.maximum(al / 255, 1e-6), 0)
    out = np.clip(s, 0, 255).astype(np.uint8)
    ys, xs = np.nonzero(out[..., 3] > 6)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return out, out[..., 3] > 127


frames = {}
for d in DIRS:
    ref = float(np.median([body_height(m) for _, m in SRCF[('walk', d)]]))             # altura do corpo na caminhada = a referência (escala SCALE)
    k_idle = SCALE * ref * IDLE_H[d] / body_height(SRCF[('idle', d)][0][1])
    for a in ACTIONS:
        k = {'walk': SCALE, 'run': SCALE, 'idle': k_idle, 'attack': k_idle / ATTACK_ZOOM[d]}[a]
        frames['%s_%s' % (a, d)] = [scaled(f, k) for f in SRCF[(a, d)]]


def anchor_x(rgba, mask):
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, round(CORE_ERODE * SCALE)))[1:-1, 1:-1]
    if er.sum() < 40: er = mask
    return float(np.nonzero(er)[1].mean())


ROWS = ['%s_%s' % (a, d) for a in ACTIONS for d in DIRS]
anch = {n: [anchor_x(*f) for f in frames[n]] for n in ROWS}
need_w = max(2 * max(anch[n][k], f[0].shape[1] - anch[n][k]) for n in ROWS for k, f in enumerate(frames[n]))
CELL_W = int(np.ceil(need_w)) + 2 * PAD_X; CELL_W += CELL_W % 2
CELL_H = max(f[0].shape[0] for n in ROWS for f in frames[n]) + PAD_B + 2
sheet = np.zeros((CELL_H * len(ROWS), CELL_W * COLS, 4), np.uint8)
foot = {}; heights = []
for r, n in enumerate(ROWS):
    ws = []
    for k, (rgba, mask) in enumerate(frames[n]):
        h, w = rgba.shape[:2]
        ox = int(round(CELL_W / 2 - anch[n][k])); oy = CELL_H - PAD_B - h
        assert ox >= 0 and ox + w <= CELL_W, (n, k, ox, w, CELL_W)
        sheet[r * CELL_H + oy:r * CELL_H + oy + h, k * CELL_W + ox:k * CELL_W + ox + w] = rgba
        ws.append(w)
        if n in ('walk_right', 'walk_left'): heights.append(h)
    foot[n] = int(np.median(ws))
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {
    'image': 'sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': ROWS, 'frames': {n: len(frames[n]) for n in ROWS},
    'anchor': 'pés na base da célula (PAD_B px acima da borda inferior) e centro do tronco no meio da célula', 'padBottom': PAD_B,
    'bodyHeight': int(np.median(heights)), 'footprintWidth': foot, 'size': [CELL_W * COLS, CELL_H * len(ROWS)],
    'note': 'linha = <ação>_<direção>; ações idle (1 quadro) / walk (4) / run (4) / attack (1), direções right/left/down(de frente, anda para baixo)/up(de costas, anda para cima). Sem pose deitada: a pantera descansa fora da vista',
}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· bodyHeight', meta['bodyHeight'], '· pegadas', foot)
