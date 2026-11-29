"""Gera os sprites da CAPIVARA e do JACARÉ (e os adereços do brejo) a partir de docs/onca_jacare_capivara.jpeg.
uso: python tools/make-pantanal-sprites.py        (precisa de numpy, scipy, opencv-python)

A fonte é uma FOLHA DE ASSETS (JPEG 1408x768, sem transparência) com 4 blocos sobre um painel azul-acinzentado translúcido: onça-pintada (não usada aqui), jacaré, capivara e produtos.
NÃO é uma folha animada: cada bicho tem POSES ESTÁTICAS (frente, costas, perfil, ...), então o jogo anima por código (balanço, respirar, espelhar o perfil), como já faz com o porco e o cachorro.
  capivara: frente · costas · perfil (olha p/ a esquerda) · pastando (esquerda) · nadando (2 capivaras na água) · filhote
  jacaré  : frente (na água) · costas (de cima) · perfil (andando, boca aberta) · nadando (na água) · sol (na margem, boca aberta)
  adereços: toca da capivara, capim, aguapé · ovo, ninho, restos de peixe, tronco boiando, taboas

Saída:
  assets/animais/capivara/sheet.png + sheet.json   uma POSE por linha, 1 coluna, células uniformes, fundo transparente, pés (ou a linha d'água) na base e o centro do corpo no meio
  assets/animais/jacare/sheet.png + sheet.json     idem
  assets/brejo/props.png + props.json              os adereços (uma linha cada), ancorados na base-centro
  O json diz para onde cada pose OLHA (`faces`: left | right | front | back) para o jogo espelhar na direção certa, e a largura do corpo (`footprintWidth`) para a sombra.

Método: o fundo é o painel (claro, quase sem cor, cinza-azulado); as poses são o que difere dele. Dentro da caixa de cada sprite: máscara = ~painel, fecha pequenas frestas, preenche buracos, fica a maior peça;
alfa suave e a COR da borda vem do interior (sem o halo claro do painel/JPEG). Os sprites na água (jacaré de frente, jacaré nadando, capivaras nadando) trazem a poça junto: a borda da água sai esfumada."""
import json, os
import numpy as np, cv2
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'docs', 'onca_jacare_capivara.jpeg')
PAD_B, PAD_X = 2, 3
SCALE = 1.0

# (nome, x0, x1, y0, y1, para onde olha, opções)  — caixas medidas na fonte (sem os rótulos de texto). Opções: 'agua' = o bicho vem DENTRO de uma poça pintada: sai só o bicho (a poça sai por matiz) e a água o jogo desenha;
# ('peca', i) = a i-ésima peça da esquerda para a direita (a capivara nadando traz a adulta e o filhote lado a lado)
CAPIVARA = [('frente', 57, 145, 501, 578, 'front', {}), ('costas', 200, 267, 497, 577, 'back', {}), ('perfil', 301, 390, 501, 577, 'left', {}), ('pastando', 420, 522, 492, 577, 'left', {}),
            ('nadando_adulta', 551, 673, 518, 570, 'left', {'agua': 1, 'peca': 0}), ('nadando_filhote', 551, 673, 518, 570, 'left', {'agua': 1, 'peca': 1}), ('filhote', 440, 500, 637, 699, 'front', {})]
JACARE = [('frente', 715, 838, 152, 208, 'front', {'agua': 1}), ('costas', 851, 955, 138, 221, 'back', {}), ('perfil', 977, 1092, 138, 211, 'left', {}), ('nadando', 1113, 1233, 155, 207, 'left', {'agua': 1}),
          ('sol', 1251, 1372, 149, 213, 'right', {})]
PROPS = [('toca', 554, 667, 618, 702, 'front', {}), ('aguape', 305, 398, 634, 703, 'front', {}), ('ovo', 748, 788, 296, 347, 'front', {}), ('ninho', 830, 918, 298, 349, 'front', {}),
         ('taboa', 1263, 1369, 287, 398, 'front', {})]

bgr = cv2.imread(SRC)
if bgr is None: raise SystemExit('não achei ' + SRC)
if bgr.shape[:2] != (768, 1408): raise SystemExit('esperava 1408x768, a imagem tem %s' % (bgr.shape[:2],))
rgb = bgr[:, :, ::-1].astype(np.float32)
V = rgb.mean(-1); S = rgb.max(-1) - rgb.min(-1)
panel = (V > 176) & (V < 224) & (S < 27)                                       # o painel: claro e sem cor (o ovo, mais quente, fica de fora)
hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV); teal = (hsv[..., 0] >= 78) & (hsv[..., 0] <= 122) & (hsv[..., 1] >= 24)      # a água pintada: verde-azulado


def cut(x0, x1, y0, y1, opt=None):
    """RGBA float do sprite da caixa (alfa suave, cor da borda vinda do interior) e a máscara binária"""
    pad = 4
    ya, yb, xa, xb = y0 - pad, y1 + pad, x0 - pad, x1 + pad
    opt = opt or {}
    fg = ~panel[ya:yb, xa:xb]
    if opt.get('agua'): fg = fg & ~teal[ya:yb, xa:xb]
    fg = ndi.binary_opening(fg, structure=np.ones((2, 2)))
    fg = ndi.binary_closing(fg, structure=np.ones((3, 3)), iterations=2)
    lab, n = ndi.label(fg)
    if n == 0: raise SystemExit('caixa vazia %s' % ((x0, y0),))
    sizes = ndi.sum(fg, lab, range(1, n + 1))
    if 'peca' in opt:                                                           # a i-ésima peça grande, da esquerda para a direita
        big = [i + 1 for i, a in enumerate(sizes) if a >= 150]
        big.sort(key=lambda j: np.nonzero(lab == j)[1].min())
        if len(big) >= 2: keep = big[opt['peca']]
        else:                                                                    # as duas encostam: corta no vale de colunas (o pescoço entre as duas cabeças)
            m1 = lab == big[0]; cols = m1.sum(0); xs = np.nonzero(cols)[0]; lo, hi = xs.min(), xs.max(); a0, a1 = int(lo + (hi - lo) * .35), int(lo + (hi - lo) * .75)
            cut_x = a0 + int(np.argmin(cols[a0:a1])); half = np.zeros_like(m1); half[:, :cut_x] = opt['peca'] == 0; half[:, cut_x:] = opt['peca'] == 1
            lab = np.where(m1 & half, 1, 0); keep = 1
    else: keep = int(np.argmax(sizes)) + 1
    m = ndi.binary_fill_holes(lab == keep)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0) > 0.5
    core = ndi.binary_erosion(m, structure=np.ones((3, 3)))
    img = rgb[ya:yb, xa:xb]
    band = (core & ~ndi.binary_erosion(core, structure=np.ones((3, 3)), iterations=2)).astype(np.float32)
    num = cv2.GaussianBlur(img * band[..., None], (0, 0), 2.0); den = cv2.GaussianBlur(band, (0, 0), 2.0)[..., None]
    solid = np.where(core[..., None], img, num / np.maximum(den, 1e-4))
    a = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.7) - 0.2) / 0.6, 0, 1)
    ys, xs = np.nonzero(a > 0.02)
    sel = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    return np.dstack([solid, a * 255])[sel].astype(np.float32), m[sel]


def anchor_x(mask):
    """x do centro do CORPO: a máscara erodida (sem patas finas, rabo, focinho) — o centro dela não oscila com a pose"""
    er = ndi.binary_erosion(np.pad(mask, 1), structure=np.ones((3, 3)), iterations=max(2, min(mask.shape) // 8))[1:-1, 1:-1]
    if er.sum() < 30: er = mask
    return float(np.nonzero(er)[1].mean())


def pack(items, out_dir, out_name, json_name, extra):
    frames = []
    for name, x0, x1, y0, y1, face, opt in items:
        rgba, mask = cut(x0, x1, y0, y1, opt)
        if SCALE != 1:
            pm = rgba.copy(); pm[..., :3] *= pm[..., 3:] / 255
            nw, nh = max(1, round(rgba.shape[1] * SCALE)), max(1, round(rgba.shape[0] * SCALE)); pm = cv2.resize(pm, (nw, nh), interpolation=cv2.INTER_AREA)
            al = pm[..., 3:]; pm[..., :3] = np.where(al > 0, pm[..., :3] / np.maximum(al / 255, 1e-6), 0); rgba = pm; mask = rgba[..., 3] > 127
        frames.append((name, np.clip(rgba, 0, 255).astype(np.uint8), mask, face))
    anch = [anchor_x(f[2]) for f in frames]
    need_w = max(2 * max(a, f[1].shape[1] - a) for a, f in zip(anch, frames))
    cw = int(np.ceil(need_w)) + 2 * PAD_X; cw += cw % 2
    ch = max(f[1].shape[0] for f in frames) + PAD_B + 2
    sheet = np.zeros((ch * len(frames), cw, 4), np.uint8); foot = {}
    for r, ((name, rgba, mask, face), a) in enumerate(zip(frames, anch)):
        h, w = rgba.shape[:2]; ox = int(round(cw / 2 - a)); oy = ch - PAD_B - h
        assert ox >= 0 and ox + w <= cw, (name, ox, w, cw)
        sheet[r * ch + oy:r * ch + oy + h, ox:ox + w] = rgba; foot[name] = int(w)
    os.makedirs(out_dir, exist_ok=True)
    png = os.path.join(out_dir, out_name)
    cv2.imwrite(png, cv2.cvtColor(sheet, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    meta = {'image': out_name, 'cell': [cw, ch], 'columns': 1, 'rows': [f[0] for f in frames], 'frames': 1, 'faces': {f[0]: f[3] for f in frames},
            'anchor': 'pés (ou a linha d\'água) na base da célula (PAD_B px acima da borda inferior) e centro do corpo no meio', 'padBottom': PAD_B,
            'footprintWidth': foot, 'size': [cw, ch * len(frames)]}
    meta.update(extra)
    with open(os.path.join(out_dir, json_name), 'w', encoding='utf-8') as fh: json.dump(meta, fh, ensure_ascii=False, indent=2); fh.write('\n')
    print(os.path.relpath(png, ROOT), cw, 'x', ch, '·', len(frames), 'poses ·', os.path.getsize(png), 'bytes')


pack(CAPIVARA, os.path.join(ROOT, 'assets', 'animais', 'capivara'), 'sheet.png', 'sheet.json',
     {'note': 'uma POSE por linha (perfil e pastando olham para a ESQUERDA; frente e costas são 3/4; o jogo espelha). nadando_adulta e nadando_filhote = só a cabeça e o dorso (a água o jogo desenha). Pose estática: o jogo anima por código.'})
pack(JACARE, os.path.join(ROOT, 'assets', 'animais', 'jacare'), 'sheet.png', 'sheet.json',
     {'note': 'uma POSE por linha: frente e nadando (só o jacaré: a água o jogo desenha), costas (de cima), perfil (andando; olha para a esquerda), sol (na margem, com a lama; olha para a DIREITA). Pose estática: o jogo anima por código.'})
pack(PROPS, os.path.join(ROOT, 'assets', 'brejo'), 'props.png', 'props.json', {'note': 'adereços do brejo: toca da capivara, aguapé, ovo e ninho do jacaré e taboas; ancorados na base-centro'})
