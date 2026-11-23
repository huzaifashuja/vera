# GENERATED OUTPUTS: never edit assets/brand/vera-mark.json, assets/brand/vera-logo.svg, the
# launcher, adaptive, splash and favicon PNGs, or the ic_stat_vera notification icons by hand.
# Change this script and run it again:
#   python scripts/make-brand.py
# Needs Python 3 with numpy, opencv-python and Pillow.
#
# Source: assets/brand/vera-logo-source.png, the team's Vera logo (a forest-green ring of two
# swooshes holding four sage leaves around a coral dot, with the VERA wordmark under it).
#
# 1. Trace. Each brand colour gets a soft coverage map (how far each pixel sits from the paper
#    toward that colour), upsampled 8x, cut at one half and traced. Contours are smoothed along
#    their length, thinned to the points that matter and written as cubic Bezier curves
#    (Catmull-Rom, straight at sharp corners), so the mark is a true vector at any size. The coral dot is fitted as a circle.
#    Fills use the exact brand hex values, not the sampled ones.
# 2. Render. Launcher, adaptive layers, monochrome, splash, favicon and the notification icon
#    (white on transparent, per density) are drawn from those curves with 4x supersampling.
import json
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'assets/brand/vera-logo-source.png')
UP = 8            # trace resolution, times the source
SMOOTH = 0.9      # contour smoothing, source pixels (Gaussian sigma along the outline)
SIMPLIFY = 0.12   # largest distance a dropped point may sit from the outline, source pixels
MIN_AREA = 40     # source px; smaller blobs are anti-aliasing specks

# Brand colours (palette sheet): the logo is drawn in these exactly.
COLORS = {
    'forest': '#1B4332',  # Deep Forest Green: ring and swooshes
    'sage': '#52796F',    # Nordic Sage: leaves
    'coral': '#D97A53',   # Terracotta Coral: the dot
    'paper': '#F9FBF9',   # Pure Linen: icon background
}
# Measured from the source, used only to classify pixels.
SAMPLE = {'forest': None, 'sage': None, 'coral': None}


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def coverage(img, paper):
    """Soft coverage per colour: projection of (pixel - paper) on (colour - paper).

    A half-covered sage pixel looks much like a light forest tint, so edge pixels are not judged
    by colour alone: each pixel belongs to the ink of the nearest solid pixel (one that is clearly
    that ink), and only its coverage comes from the colour.
    """
    names = list(SAMPLE)
    h, w = img.shape[:2]
    flat = img.reshape(-1, 3)
    d = flat - paper
    ts, resid = [], []
    for n in names:
        v = SAMPLE[n] - paper
        t = np.clip((d @ v) / (v @ v), 0, 1)
        ts.append(t)
        resid.append(np.linalg.norm(d - t[:, None] * v, axis=1))
    ts = np.stack(ts, 1)
    resid = np.stack(resid, 1)
    owner_px = resid.argmin(1)
    solid = np.zeros((h, w), np.int32)  # 0 none, k + 1 ink k
    for k in range(len(names)):
        ok = (owner_px == k) & (ts[:, k] > 0.85) & (resid[:, k] < 0.08)
        solid.reshape(-1)[ok] = k + 1
    # Nearest solid pixel's ink, everywhere.
    _, lab = cv2.distanceTransformWithLabels((solid == 0).astype(np.uint8), cv2.DIST_L2, 5,
                                             labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    lut = np.zeros(lab.max() + 1, np.int32)
    lut[lab[ys, xs]] = solid[ys, xs]
    owner = lut[lab].reshape(-1) - 1
    out = {}
    for k, n in enumerate(names):
        out[n] = (ts[:, k] * (owner == k)).reshape(h, w)
    return out


def sample_colours(img, paper):
    """Typical colour of each ink, from strongly coloured pixels."""
    flat = img.reshape(-1, 3)
    far = np.linalg.norm(flat - paper, axis=1) > 0.35
    px = flat[far]
    hsv = cv2.cvtColor((px[None] * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)[0].astype(np.float32)
    coral = (hsv[:, 0] < 25) & (hsv[:, 1] > 80)
    green = ~coral
    lum = px.mean(1)
    SAMPLE['coral'] = np.median(px[coral], 0)
    SAMPLE['forest'] = np.median(px[green & (lum < 0.25)], 0)
    SAMPLE['sage'] = np.median(px[green & (lum > 0.33) & (lum < 0.55)], 0)


def smooth_closed(pts, sigma):
    n = len(pts)
    if n < 8:
        return pts
    r = int(np.ceil(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    ext = np.concatenate([pts[-r:], pts, pts[:r]])
    xs = np.convolve(ext[:, 0], k, 'valid')
    ys = np.convolve(ext[:, 1], k, 'valid')
    return np.stack([xs, ys], 1)


CORNER_DEG = 115  # interior angle below which a point is a sharp corner (no curve handles)


def handles(pts):
    """Catmull-Rom tangents (divided by 6), zero at sharp corners so the curve never overshoots
    them (a spline through a serif corner would draw a small spike)."""
    prev = np.roll(pts, 1, 0)
    nxt = np.roll(pts, -1, 0)
    a = prev - pts
    b = nxt - pts
    cos = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-9)
    angle = np.degrees(np.arccos(np.clip(cos, -1, 1)))
    tan = (nxt - prev) / 6
    tan[angle < CORNER_DEG] = 0
    return tan


def segments(pts):
    """(p1, c1, c2, p2) cubic segments of the closed spline through pts."""
    tan = handles(pts)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        yield pts[i], pts[i] + tan[i], pts[j] - tan[j], pts[j]


def catmull_rom_path(pts):
    """Closed spline through pts as SVG cubic Beziers."""
    f = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')
    d = [f'M{f(pts[0][0])} {f(pts[0][1])}']
    for p1, c1, c2, p2 in segments(pts):
        d.append(f'C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}')
    return ''.join(d) + 'Z'


def bezier_points(pts, steps=8):
    """Dense polyline of the same spline, for rendering."""
    out = []
    ts = np.linspace(0, 1, steps, endpoint=False)
    for p1, c1, c2, p2 in segments(pts):
        for t in ts:
            u = 1 - t
            out.append(u ** 3 * p1 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t ** 3 * p2)
    return np.array(out)


def trace(mask_soft, smooth=SMOOTH):
    """Contours (outer and holes) of a soft mask, in source pixels, as point arrays."""
    h, w = mask_soft.shape
    big = cv2.resize(mask_soft.astype(np.float32), (w * UP, h * UP), interpolation=cv2.INTER_CUBIC)
    binary = (big >= 0.5).astype(np.uint8)
    contours, hier = cv2.findContours(binary, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in contours:
        area = cv2.contourArea(c) / (UP * UP)
        if area < MIN_AREA:
            continue
        pts = (c[:, 0, :].astype(np.float64) + 0.5) / UP - 0.5
        pts = smooth_closed(pts, smooth * UP)  # points are 1/UP source px apart
        approx = cv2.approxPolyDP(pts.astype(np.float32)[:, None, :], SIMPLIFY, True)[:, 0, :].astype(np.float64)
        if len(approx) >= 4:
            out.append(approx)
    return out


def bbox(polys):
    allp = np.concatenate(polys)
    return allp[:, 0].min(), allp[:, 1].min(), allp[:, 0].max(), allp[:, 1].max()


def build():
    rgba = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32) / 255
    paper = np.median(np.concatenate([rgba[:10].reshape(-1, 3), rgba[-10:].reshape(-1, 3)]), 0)
    sample_colours(rgba, paper)
    cov = coverage(rgba, paper)

    # The mark sits above the wordmark: split at the widest empty row band between them.
    ink = sum(cov.values()) > 0.3
    rows = np.where(ink.any(1))[0]
    gaps = np.where(np.diff(rows) > 10)[0]
    split = (rows[gaps[-1]] + rows[gaps[-1] + 1]) // 2
    mark_rows = slice(0, split)

    shapes = []
    for tone in ('forest', 'sage'):
        m = cov[tone].copy()
        m[split:] = 0
        for poly in trace(m):
            shapes.append({'tone': tone, 'pts': poly})

    # Coral dot: a circle of the same area, centred on the coverage's centroid.
    c = cov['coral'].copy()
    c[split:] = 0
    total = c.sum()
    ys, xs = np.mgrid[0:c.shape[0], 0:c.shape[1]]
    dot = {'cx': float((c * xs).sum() / total), 'cy': float((c * ys).sum() / total), 'r': float(np.sqrt(total / np.pi))}

    # Wordmark below the split. Its letters are a darker ink than the forest green, so its coverage
    # comes from lightness against its own darkest ink, and it keeps sharp corners (less smoothing).
    lum = rgba.mean(2)
    below = lum[split:]
    ink_l = np.percentile(below, 0.5)
    wm = np.zeros_like(lum)
    wm[split:] = np.clip((paper.mean() - below) / (paper.mean() - ink_l), 0, 1)
    word = [{'pts': p} for p in trace(wm, smooth=0.35)]

    # Holes: findContours with RETR_CCOMP gives holes as separate contours; with even-odd fill
    # every contour simply toggles, so outer and hole outlines can share one path per shape group.
    mx0, my0, mx1, my1 = bbox([s['pts'] for s in shapes] + [np.array([[dot['cx'] - dot['r'], dot['cy'] - dot['r']], [dot['cx'] + dot['r'], dot['cy'] + dot['r']]])])
    side = max(mx1 - mx0, my1 - my0)
    cx, cy = (mx0 + mx1) / 2, (my0 + my1) / 2
    bounds = {'x': round(cx - side / 2, 2), 'y': round(cy - side / 2, 2), 'w': round(side, 2), 'h': round(side, 2)}
    wx0, wy0, wx1, wy1 = bbox([w['pts'] for w in word])

    def group_path(polys):
        return ''.join(catmull_rom_path(p) for p in polys)

    mark = {
        '_note': 'The Vera mark: a forest ring of two swooshes holding four sage leaves around a coral dot. '
                 'Generated from assets/brand/vera-logo-source.png by scripts/make-brand.py. Paths use the '
                 'even-odd fill rule. Do not edit by hand.',
        'bounds': bounds,
        'colors': COLORS,
        'shapes': [
            {'tone': 'forest', 'd': group_path([s['pts'] for s in shapes if s['tone'] == 'forest'])},
            {'tone': 'sage', 'd': group_path([s['pts'] for s in shapes if s['tone'] == 'sage'])},
        ],
        'dot': {k: round(v, 2) for k, v in dot.items()},
        'word': {
            'bounds': {'x': round(wx0, 2), 'y': round(wy0, 2), 'w': round(wx1 - wx0, 2), 'h': round(wy1 - wy0, 2)},
            'd': group_path([w['pts'] for w in word]),
        },
    }
    return mark, shapes, dot, word


def write_svg(mark, path):
    B = mark['bounds']
    W = mark['word']['bounds']
    pad = B['w'] * 0.08
    x0 = min(B['x'], W['x']) - pad
    y0 = B['y'] - pad
    x1 = max(B['x'] + B['w'], W['x'] + W['w']) + pad
    y1 = W['y'] + W['h'] + pad
    C = mark['colors']
    body = ''.join(f'<path fill-rule="evenodd" fill="{C[s["tone"]]}" d="{s["d"]}"/>' for s in mark['shapes'])
    d = mark['dot']
    body += f'<circle cx="{d["cx"]}" cy="{d["cy"]}" r="{d["r"]}" fill="{C["coral"]}"/>'
    body += f'<path fill-rule="evenodd" fill="{C["forest"]}" d="{mark["word"]["d"]}"/>'
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.2f} {y0:.2f} {x1 - x0:.2f} {y1 - y0:.2f}">'
           f'{body}</svg>\n')
    open(path, 'w', encoding='utf8').write(svg)


def render(shapes, dot, bounds, size, fill, bg=None, mono=None, ss=4):
    """The mark centred, `fill` percent of the canvas wide, drawn from the Bezier outlines."""
    S = size * ss
    scale = S * fill / 100 / bounds['w']
    ox = S / 2 - (bounds['x'] + bounds['w'] / 2) * scale
    oy = S / 2 - (bounds['y'] + bounds['h'] / 2) * scale
    canvas = np.zeros((S, S, 4), np.float32)
    if bg is not None:
        canvas[...] = np.append(hex_rgb(bg), 1)

    def layer(polys, colour):
        # Even-odd: XOR every outline into one mask.
        mask = Image.new('1', (S, S), 0)
        for p in polys:
            q = bezier_points(p) * scale + [ox, oy]
            tmp = Image.new('1', (S, S), 0)
            ImageDraw.Draw(tmp).polygon([tuple(v) for v in q], fill=1)
            mask = Image.fromarray(np.logical_xor(np.asarray(mask), np.asarray(tmp)))
        a = np.asarray(mask, np.float32)[..., None]
        col = np.append(hex_rgb(colour), 1)
        canvas[...] = canvas * (1 - a) + col * a

    for tone in ('forest', 'sage'):
        layer([s['pts'] for s in shapes if s['tone'] == tone], mono or COLORS[tone])
    m = Image.new('1', (S, S), 0)
    r = dot['r'] * scale
    cx, cy = dot['cx'] * scale + ox, dot['cy'] * scale + oy
    ImageDraw.Draw(m).ellipse([cx - r, cy - r, cx + r, cy + r], fill=1)
    a = np.asarray(m, np.float32)[..., None]
    canvas[...] = canvas * (1 - a) + np.append(hex_rgb(mono or COLORS['coral']), 1) * a

    # Downsample in premultiplied alpha.
    pm = canvas.copy()
    pm[..., :3] *= pm[..., 3:4]
    small = cv2.resize(pm, (size, size), interpolation=cv2.INTER_AREA)
    a = small[..., 3:4]
    rgb = np.where(a > 1e-4, small[..., :3] / np.maximum(a, 1e-4), 0)
    out = (np.clip(np.dstack([rgb, a]), 0, 1) * 255 + 0.5).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def render_lockup(shapes, dot, word, width, ss=4):
    """Mark and VERA wordmark on transparent, `width` px wide, cropped to the ink with a margin."""
    allp = np.concatenate([s['pts'] for s in shapes] + [w['pts'] for w in word])
    x0, y0 = allp.min(0)
    x1, y1 = allp.max(0)
    m = (x1 - x0) * 0.08
    x0, y0, x1, y1 = x0 - m, y0 - m, x1 + m, y1 + m
    scale = width * ss / (x1 - x0)
    S = (int(round((x1 - x0) * scale)), int(round((y1 - y0) * scale)))
    canvas = np.zeros((S[1], S[0], 4), np.float32)

    def paint(mask, colour):
        a = np.asarray(mask, np.float32)[..., None]
        canvas[...] = canvas * (1 - a) + np.append(hex_rgb(colour), 1) * a

    def polys_mask(polys):
        acc = np.zeros((S[1], S[0]), bool)
        for p in polys:
            q = (bezier_points(p) - [x0, y0]) * scale
            t = Image.new('1', S, 0)
            ImageDraw.Draw(t).polygon([tuple(v) for v in q], fill=1)
            acc ^= np.asarray(t)
        return acc

    paint(polys_mask([s['pts'] for s in shapes if s['tone'] == 'forest']), COLORS['forest'])
    paint(polys_mask([s['pts'] for s in shapes if s['tone'] == 'sage']), COLORS['sage'])
    paint(polys_mask([w['pts'] for w in word]), COLORS['forest'])
    dm = Image.new('1', S, 0)
    r = dot['r'] * scale
    cx, cy = (dot['cx'] - x0) * scale, (dot['cy'] - y0) * scale
    ImageDraw.Draw(dm).ellipse([cx - r, cy - r, cx + r, cy + r], fill=1)
    paint(dm, COLORS['coral'])
    pm = canvas.copy()
    pm[..., :3] *= pm[..., 3:4]
    small = cv2.resize(pm, (S[0] // ss, S[1] // ss), interpolation=cv2.INTER_AREA)
    a = small[..., 3:4]
    rgb = np.where(a > 1e-4, small[..., :3] / np.maximum(a, 1e-4), 0)
    return Image.fromarray((np.clip(np.dstack([rgb, a]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def save(img, rel):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    print('wrote', rel)


def main():
    mark, shapes, dot, word = build()
    for s in mark['shapes']:
        print(s['tone'], 'outlines:', s['d'].count('M'))
    print('word outlines:', mark['word']['d'].count('M'), 'dot r:', mark['dot']['r'])
    json.dump(mark, open(os.path.join(ROOT, 'assets/brand/vera-mark.json'), 'w', encoding='utf8'), indent=2)
    open(os.path.join(ROOT, 'assets/brand/vera-mark.json'), 'a').write('\n')
    write_svg(mark, os.path.join(ROOT, 'assets/brand/vera-logo.svg'))
    B = mark['bounds']
    paper = COLORS['paper']
    # Transparent exports for decks, the store listing and the website.
    save(render_lockup(shapes, dot, word, 2048), 'assets/brand/vera-logo.png')
    save(render(shapes, dot, B, 2048, 100), 'assets/brand/vera-mark.png')
    save(render(shapes, dot, B, 1024, 80, bg=paper), 'assets/icon.png')
    # Adaptive icon: Android shows the middle 66 of 108 units and often crops to a circle, so the
    # round mark sits at about 60 percent.
    save(render(shapes, dot, B, 1024, 60), 'assets/android-icon-foreground.png')
    save(Image.new('RGBA', (1024, 1024), tuple(int(paper[i:i + 2], 16) for i in (1, 3, 5)) + (255,)),
         'assets/android-icon-background.png')
    save(render(shapes, dot, B, 1024, 60, mono='#FFFFFF'), 'assets/android-icon-monochrome.png')
    # Splash: Android 12+ crops the splash icon to a circle about 82 percent wide.
    save(render(shapes, dot, B, 1024, 74), 'assets/splash-icon.png')
    save(render(shapes, dot, B, 48, 90, bg=paper, ss=16), 'assets/favicon.png')
    res = 'modules/accessibility-reader/android/src/main/res'
    for dpi, px in (('mdpi', 24), ('hdpi', 36), ('xhdpi', 48), ('xxhdpi', 72), ('xxxhdpi', 96)):
        save(render(shapes, dot, B, px, 96, mono='#FFFFFF', ss=16), f'{res}/drawable-{dpi}/ic_stat_vera.png')


if __name__ == '__main__':
    main()
