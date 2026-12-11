"""Troca a malaquita verde de uma carta pela pedra da pessoa.

Só mudam os pixels de matiz verde fora da pessoa: o fundo, as facetas da
moldura, o símbolo e as letras da placa. Os pixels de peso zero (rosto, cabelo,
roupa, ouro, placa creme) saem idênticos aos da arte de origem.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

from oklab import oklab_to_rgb, rgb_to_oklab

# Malaquita: mediana medida no fundo verde das 20 artes de origem (estágio 29).
LREF, CREF, HREF = 0.31, 0.085, 147.0
# Janela do retrato (x0, y0, x1, y1): dentro dela a pedra também muda a luz;
# fora dela (moldura e placa) só muda a cor, e o nome continua escuro e legível.
WINDOW = (70, 60, 990, 1115)
# As duas cartas do símbolo PoliMatch: mudam de cor e guardam a luz, para o M
# creme continuar legível nas pedras claras.
LOGO_BOX = (118, 88, 292, 212)
# Linha de base da linha "MALAQUITA • POLÍTICOS 2026" nas 20 artes.
SUBTITLE_BASELINE = 1354


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hex_lch(hexcolor):
    rgb = np.array([int(hexcolor[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
    lab = rgb_to_oklab(rgb[None, :])[0]
    return float(lab[0]), float(np.hypot(lab[1], lab[2])), float((np.degrees(np.arctan2(lab[2], lab[1])) + 360) % 360)


def lch(lab):
    C = np.hypot(lab[..., 1], lab[..., 2])
    h = (np.degrees(np.arctan2(lab[..., 2], lab[..., 1])) + 360) % 360
    return lab[..., 0], C, h


def logo_tiles(L, C, h):
    x0, y0, x1, y1 = LOGO_BOX
    green = (h[y0:y1, x0:x1] > 120) & (h[y0:y1, x0:x1] < 200) & (C[y0:y1, x0:x1] > 0.06) & (L[y0:y1, x0:x1] > 0.36)
    tiles = ndimage.binary_dilation(ndimage.binary_fill_holes(ndimage.binary_closing(green, iterations=6)), iterations=2)
    out = np.zeros(L.shape, bool)
    out[y0:y1, x0:x1] = tiles
    return out


def green_weight(rgb, person):
    """Quanto de cada pixel é malaquita a trocar (0 a 1)."""
    L, C, h = lch(rgb_to_oklab(rgb))
    inside = np.zeros(L.shape, bool)
    x0, y0, x1, y1 = WINDOW
    inside[y0:y1, x0:x1] = True
    inside &= ~logo_tiles(L, C, h)
    shield = np.where(inside, person, 0.0)  # a máscara da pessoa só vale dentro da janela
    weight = smooth(96, 114, h) * (1 - smooth(196, 216, h)) * smooth(0.004, 0.03, C)
    weight *= 1 - smooth(0.55, 0.92, shield)
    return weight, inside


def recolor(rgb, person, gem):
    lab = rgb_to_oklab(rgb)
    L, C, h = lch(lab)
    weight, inside = green_weight(rgb, person)
    Lt, Ct, ht = hex_lch(gem["hex"])
    gamma = np.log(Lt) / np.log(LREF)
    L2 = np.where(inside, np.clip(L, 1e-4, 1) ** gamma, L)
    C2 = np.minimum(C * (Ct / CREF), 0.32)
    h2 = np.radians(ht + (h - HREF) * gem.get("spread", 0.4))
    new = np.stack([L2, C2 * np.cos(h2), C2 * np.sin(h2)], -1)
    mixed = np.clip(oklab_to_rgb(lab * (1 - weight[..., None]) + new * weight[..., None]), 0, 1)
    out = np.where(weight[..., None] > 0, mixed, rgb)  # peso zero: pixel de origem, sem ida e volta
    return out, weight


def text_color(rgb, gem, box=(250, 1334, 800, 1355)):
    """A cor das letras da linha de baixo: a luz das letras originais, no tom da pedra."""
    x0, y0, x1, y1 = box
    lab = rgb_to_oklab(rgb[y0:y1, x0:x1])
    L = float(np.median(lab[..., 0][lab[..., 0] < 0.4]))
    _, Ct, ht = hex_lch(gem["hex"])
    C = min(0.06, Ct * 0.6)
    col = oklab_to_rgb(np.array([L, C * np.cos(np.radians(ht)), C * np.sin(np.radians(ht))]))
    return tuple(int(round(float(v) * 255)) for v in col)


def subtitle_box(rgb):
    lab = rgb_to_oklab(rgb[1333:1358, 200:860])
    cols = np.where((lab[..., 0] < 0.5).sum(0) > 0)[0]
    return (int(cols.min()) + 200 - 10, 1326, int(cols.max()) + 200 + 11, 1359)


def replace_subtitle(img, text, color, font, box):
    """Apaga 'MALAQUITA • POLÍTICOS 2026' e escreve a linha nova no mesmo lugar."""
    arr = np.asarray(img).astype(float)
    x0, y0, x1, y1 = box
    k = 41

    def median_row(row):
        padded = np.pad(row, ((k // 2, k // 2), (0, 0)), mode="edge")
        return np.stack([np.median(padded[i:i + k], 0) for i in range(row.shape[0])])

    top, bottom = median_row(arr[y0 - 2, x0:x1]), median_row(arr[y1 + 2, x0:x1])
    for i, y in enumerate(range(y0, y1)):
        t = (i + 1) / (y1 - y0 + 1)
        arr[y, x0:x1] = top * (1 - t) + bottom * t
    img = Image.fromarray(arr.round().astype("uint8"))
    draw = ImageDraw.Draw(img)
    size, tracking, maxw = 25, 6.0, 560
    while True:
        face = ImageFont.truetype(font[0], size, index=font[1])
        widths = [draw.textlength(ch, font=face) for ch in text]
        total = sum(widths) + tracking * (len(text) - 1)
        if total <= maxw or (tracking <= 2.5 and size <= 21):
            break
        if tracking > 2.5:
            tracking -= 0.5
        else:
            size -= 1
    x = (x0 + x1) / 2 - total / 2
    y = SUBTITLE_BASELINE - face.getbbox("H")[3]
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=face, fill=color)
        x += w + tracking
    return img
