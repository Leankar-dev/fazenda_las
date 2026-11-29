"""Gera os sprites do QUEIXADA (Tayassu pecari) a partir de docs/queixada_sprites.png.
uso: python tools/make-peccary-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é um PNG 1536x1024 (RGB, SEM transparência: o xadrez de "transparência" está ASSADO na imagem, cinza ~211 / branco ~254) com um painel de rótulos azul:
  5 linhas de ação (parado, andando, correndo, ataque, morrendo) x 4 blocos de direção (ESQUERDA, DIREITA, CIMA, BAIXO), 4 quadros por bloco.
  Nos blocos de LADO (esquerda/direita) os 4 queixadas se ENCOSTAM (focinho no traseiro do vizinho): saem como uma peça só e são separados por watershed com um marcador por bicho.
  "CIMA" = visto de costas (anda para cima da tela) · "BAIXO" = de frente (anda para baixo).

Saída em assets/animais/queixada/:
  sheet.png   grade UNIFORME de 4 colunas (quadros) x 20 linhas (5 ações x 4 direções), células de CELL_W x CELL_H, fundo transparente. Ordem das linhas: para cada ação em
              [idle, walk, run, attack, die], as direções [right, left, down, up]  (nome da linha = '<ação>_<direção>', ex. 'walk_left').
              cada quadro ancorado: PÉS na base da célula e o TRONCO (centro do corpo, sem cabeça, pernas nem rabo) no centro dela
  sheet.json  metadados (célula, linhas, quadros, ciclos, largura da "pegada" para a sombra) — o jogo usa as mesmas constantes em fauna.js (QUEIXADA); tests/build.test.js confere

Método (o mesmo do cavalo): fundo = claro e sem cor ligado à borda do bloco (erosão fecha frestas de 1 px no contorno), um componente por animal, alfa suave com a COR da borda tirada do
interior (sem o halo claro do xadrez), escala única (SCALE) para todos os quadros — o jogo desenha de 1x a 3x."""
import heapq, json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'queixada_sprites.png')
OUT = os.path.join(ROOT, 'assets', 'animais', 'queixada')
COLS = 4
ACTIONS = ['idle', 'walk', 'run', 'attack', 'die']                       # linhas da fonte, de cima para baixo
SRC_DIRS = ['left', 'right', 'up', 'down']                               # blocos da fonte, da esquerda para a direita
DIRS = ['right', 'left', 'down', 'up']                                   # ordem das linhas na saída (a mesma da vaca e do cavalo)
BX = [(133, 490), (495, 852), (857, 1212), (1217, 1536)]                 # x dos 4 blocos de direção (medidos na fonte)
BY = [(62, 266), (268, 463), (470, 653), (659, 849), (852, 1013)]        # y das 5 linhas de ação
SCALE = 0.62                      # fonte -> jogo: o queixada de lado fica com ~80 px de altura (o jogo o desenha a ~46 px: K.h)
PAD_B = 2                         # px livres abaixo dos pés
PAD_X = 3                         # folga lateral mínima
CORE_ERODE = 12                   # (px da fonte) erosão que tira cabeça, pernas e rabo e deixa o TRONCO: o centro dele ancora o quadro (o corpo não "anda" quando as pernas abrem)

bgr = cv2.imread(SRC)
if bgr is None: raise SystemExit('não achei ' + SRC)
if bgr.shape[:2] != (1024, 1536): raise SystemExit('esperava 1536x1024, a imagem tem %s' % (bgr.shape[:2],))
rgb = bgr[:, :, ::-1].astype(np.float32)
G = rgb.mean(-1); SAT = rgb.max(-1) - rgb.min(-1)
H, W = G.shape

# ---------- 1. fundo ----------
cand = (G >= 190) & (SAT <= 16)                                               # claro e sem cor: xadrez (ou a gola branca do pelo, que só entra se encostar na borda)
border = np.zeros((H, W), bool)
for x0, x1 in BX: border[:, x0:x0 + 3] = True; border[:, x1 - 3:x1] = True
for y0, y1 in BY: border[y0:y0 + 3, :] = True; border[y1 - 3:y1, :] = True
ce = ndi.binary_erosion(cand, structure=np.ones((3, 3)))
lab, _ = ndi.label(ce)
seed = np.unique(lab[border & ce]); seed = seed[seed > 0]
bg = ndi.binary_dilation(np.isin(lab, seed), structure=np.ones((3, 3))) & cand
# bolsões fechados (entre as pernas, sob a barriga): pedaços claros-e-sem-cor que NÃO encostam na borda do bloco mas têm tamanho de xadrez (a gola creme do pelo tem cor, então não entra;
# dentes e brilhos do olho são pequenos demais: a erosão os apaga)
sizes = ndi.sum(ce, lab, range(1, lab.max() + 1))
pocket = [i + 1 for i, a in enumerate(sizes) if a >= 14 and (i + 1) not in set(seed)]
bg |= ndi.binary_dilation(np.isin(lab, pocket), structure=np.ones((3, 3))) & cand
inside = np.zeros((H, W), bool)
for x0, x1 in BX:
    for y0, y1 in BY: inside[y0 + 4:y1 - 4, x0 + 4:x1 - 4] = True
fg = ndi.binary_opening(~bg & inside, structure=np.ones((2, 2)))
lab, n = ndi.label(fg)
comps = []
for i, sl in enumerate(ndi.find_objects(lab), 1):
    area = int((lab[sl] == i).sum())
    if area >= 1500: comps.append((i, sl, area))


def cell_comps(r, c):
    """componentes de uma célula (ação r, bloco c), da esquerda para a direita"""
    (x0, x1), (y0, y1) = BX[c], BY[r]
    return sorted([k for k in comps if x0 <= (k[1][1].start + k[1][1].stop) // 2 < x1 and y0 <= (k[1][0].start + k[1][0].stop) // 2 < y1], key=lambda k: k[1][1].start)


def split(mask, k, x0, x1):
    """separa uma peça com `k` queixadas encostados: marcadores = os k núcleos (erosão crescente até aparecerem k; senão, k pontos igualmente espaçados) + watershed na distância"""
    if k == 1: return [mask]
    dist = ndi.distance_transform_edt(mask)
    markers = np.zeros(mask.shape, np.int32); xs = np.nonzero(mask)[1]; lo, hi = xs.min(), xs.max()
    for q in range(k):                                                          # um marcador por bicho, no meio do tronco (altura mediana da coluna), igualmente espaçados do focinho ao traseiro
        cx = int(lo + (q + .5) * (hi - lo) / k); col = np.nonzero(mask[:, max(0, cx - 3):cx + 4].any(1))[0]
        cy = int(np.median(col)) if len(col) else mask.shape[0] // 2
        cv2.circle(markers, (cx, cy), 7, q + 1, -1)
    markers[~mask] = 0
    # watershed de Meyer na elevação -distância (o tronco é o "vale" fundo; o pescoço fino onde um focinho encosta no traseiro do vizinho é a "crista" onde as águas se encontram)
    lab_ws = markers.copy(); elev = -dist; heap = []
    for y, x in zip(*np.nonzero(markers)): heapq.heappush(heap, (elev[y, x], y, x))
    hh, ww = mask.shape
    while heap:
        _, y, x = heapq.heappop(heap); q = lab_ws[y, x]
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < hh and 0 <= nx < ww and mask[ny, nx] and lab_ws[ny, nx] == 0:
                lab_ws[ny, nx] = q; heapq.heappush(heap, (elev[ny, nx], ny, nx))
    out = [lab_ws == q for q in range(1, k + 1)]
    return out


def strip_leak(pm, crop, d):
    """o focinho rosa do VIZINHO fica grudado no traseiro do bicho da frente (eles se encostam): tira a mancha rosa do lado do traseiro (o focinho do próprio bicho está no outro lado)"""
    R, Gc, B = crop[..., 2].astype(int), crop[..., 1].astype(int), crop[..., 0].astype(int)
    pink = pm & (R > 190) & (R - Gc > 45) & (Gc > 100) & (B > 85)
    lp, np_ = ndi.label(ndi.binary_dilation(pink, structure=np.ones((3, 3))))
    xs = np.nonzero(pm)[1]; lo, hi = xs.min(), xs.max(); out = pm.copy()
    for j in range(1, np_ + 1):
        cx = np.nonzero(lp == j)[1].mean(); far = (hi - cx) if d == 'left' else (cx - lo)             # distância ao lado do traseiro
        if far < 22 and (lp == j).sum() < 400: out &= ~ndi.binary_dilation(lp == j, structure=np.ones((3, 3)), iterations=3)
    return out


# ---------- 2. um RGBA por queixada ----------
def cut(m_full, box, strict=True):
    """quadro RGBA (alfa suave, cor da borda vinda do interior) a partir da máscara `m_full` (do tamanho da imagem) dentro de `box` = (y0, y1, x0, x1)"""
    pad = 6
    y0, y1, x0, x1 = max(0, box[0] - pad), box[1] + pad, max(0, box[2] - pad), box[3] + pad
    m = m_full[y0:y1, x0:x1]
    holes, nh = ndi.label(ndi.binary_fill_holes(m) & ~m)                       # farelos de fundo fechados dentro do corpo (<= 60 px) viram corpo; vãos de verdade (entre as pernas) ficam
    for h in range(1, nh + 1):
        hm = holes == h
        if hm.sum() <= 60 and not (cand[y0:y1, x0:x1] & hm).mean() > .5: m = m | hm      # (só se NÃO for xadrez: o vão entre as pernas é fundo de verdade)
    # restos de xadrez entre as patas (pequenos demais para o passo dos "bolsões"): nos 38% de baixo do bicho (onde não há dentes nem gola) claro-e-sem-cor é fundo
    ys0 = np.nonzero(m.any(1))[0]; foot_from = int(ys0.min() + (ys0.max() - ys0.min()) * .62)
    white = (G[y0:y1, x0:x1] >= 200) & (SAT[y0:y1, x0:x1] <= 20); white[:foot_from] = False
    m = m & ~ndi.binary_dilation(white, structure=np.ones((3, 3)))
    if strict:                                                                  # sobras claras e sem cor NO CONTORNO (xadrez, ponta da orelha do vizinho): fora (menos no ataque: os dentes ficam na boca, que é contorno)
        edge = m & ~ndi.binary_erosion(m, structure=np.ones((3, 3)), iterations=3)
        m = m & ~ndi.binary_dilation(edge & (G[y0:y1, x0:x1] >= 185) & (SAT[y0:y1, x0:x1] <= 22), structure=np.ones((3, 3)))
    lm, nm = ndi.label(m)
    if nm > 1: m = lm == (1 + int(np.argmax(ndi.sum(m, lm, range(1, nm + 1)))))                  # o que sobrar solto some
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0) > 0.5
    core = ndi.binary_erosion(m, structure=np.ones((3, 3)))
    img = bgr[y0:y1, x0:x1, ::-1].astype(np.float32)
    band = (core & ~ndi.binary_erosion(core, structure=np.ones((3, 3)), iterations=2)).astype(np.float32)
    num = cv2.GaussianBlur(img * band[..., None], (0, 0), 2.0); den = cv2.GaussianBlur(band, (0, 0), 2.0)[..., None]
    solid = np.where(core[..., None], img, num / np.maximum(den, 1e-4))
    a = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.7) - 0.2) / 0.6, 0, 1)
    ys, xs = np.nonzero(a > 0.02)
    sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    return np.dstack([solid, a * 255])[sel].astype(np.float32), m[sel]


SRCF = {}                                                                     # (ação, direção) -> 4 quadros (rgba, máscara)
for r, act in enumerate(ACTIONS):
    for c, d in enumerate(SRC_DIRS):
        cs = cell_comps(r, c); slot = (BX[c][1] - BX[c][0]) / 4
        ks = [max(1, int(round((k[1][1].stop - k[1][1].start) / slot))) for k in cs]
        if sum(ks) != 4: raise SystemExit('bloco %s/%s: esperava 4 queixadas, achei %s peças (%s) — confira a máscara' % (act, d, len(cs), ks))
        frames = []
        for (i, sl, area), k in zip(cs, ks):
            part = lab[sl] == i
            for pm in split(part, k, sl[1].start, sl[1].stop):
                if k > 1: pm = strip_leak(pm, bgr[sl], d)
                full = np.zeros((H, W), bool); full[sl][pm] = True
                ys, xs = np.nonzero(pm)
                frames.append((xs.min() + sl[1].start, cut(full, (ys.min() + sl[0].start, ys.max() + 1 + sl[0].start, xs.min() + sl[1].start, xs.max() + 1 + sl[1].start), act != 'attack')))
        frames.sort(key=lambda f: f[0])
        SRCF[(act, d)] = [f[1] for f in frames]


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


# ---------- 3. as 20 linhas x 4 quadros ----------
ROWS = ['%s_%s' % (a, d) for a in ACTIONS for d in DIRS]
frames = {'%s_%s' % (a, d): [scaled(f) for f in SRCF[(a, d)]] for a in ACTIONS for d in DIRS}


def anchor_x(rgba, mask):
    """x do centro do TRONCO: a máscara erodida só guarda o corpo grosso (cabeça, rabo e pernas somem), então o centro não oscila com a pose"""
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, round(CORE_ERODE * SCALE)))[1:-1, 1:-1]
    if er.sum() < 40: er = mask
    return float(np.nonzero(er)[1].mean())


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
        if n in ('idle_right', 'idle_left', 'walk_right', 'walk_left'): heights.append(h)
    foot[n] = int(np.median(ws))                                              # largura típica do corpo: a sombra usa isto, não a da célula
os.makedirs(OUT, exist_ok=True)
png = os.path.join(OUT, 'sheet.png')
cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])

meta = {
    'image': 'sheet.png', 'cell': [CELL_W, CELL_H], 'columns': COLS, 'rows': ROWS, 'frames': COLS,
    'anchor': 'pés na base da célula (PAD_B px acima da borda inferior) e centro do tronco no meio da célula', 'padBottom': PAD_B,
    'bodyHeight': int(np.median(heights)), 'footprintWidth': foot,
    'loop': {'idle': [0, 1, 2, 3], 'walk': [0, 1, 2, 3], 'run': [0, 1, 2, 3], 'attack': [0, 1, 2, 3], 'die': [0, 1, 2, 3]},
    'size': [CELL_W * COLS, CELL_H * len(ROWS)],
    'note': 'linha = <ação>_<direção>; ações idle/walk/run/attack/die, direções right/left/down(de frente, anda para baixo)/up(de costas, anda para cima) · die toca UMA vez (o último quadro é o bicho deitado)',
}
with open(os.path.join(OUT, 'sheet.json'), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
print('sheet.png', sheet.shape[1], 'x', sheet.shape[0], os.path.getsize(png), 'bytes · cell', CELL_W, 'x', CELL_H, '· bodyHeight', meta['bodyHeight'], '· pegadas', foot)
