# GENERATED OUTPUTS: never edit assets/mascot/poses/*.png, assets/mascot/lumi.png or the
# mascot*.png drawables by hand. Change this script and run it again:
#   python scripts/make-poses.py
# Needs Python 3 with numpy, scipy, opencv-python and Pillow.
#
# Cuts Lumi the red panda out of the team's pose sheet, assets/mascot/source/lumi-poses.webp
# (1024x606, ten poses on a cream gradient with soft ground shadows and printed labels).
#
# How each pose is cut, so fur edges stay soft and no cream is left around them:
# 1. Background model: the sheet's cream gradient is estimated everywhere (normalised blur of
#    the pixels that are clearly background), so a light fur tip is compared with the cream that
#    was really behind it, not with one flat colour.
# 2. Background test: a pixel is background or ground shadow when its colour is the cream scaled
#    by one factor (the same in R, G and B). White fur, grey steam and book pages are not: they are
#    cooler or warmer than the cream, so their per-channel ratios differ. The test floods in from
#    the crop edge, and big closed pockets of plain cream (between legs and arms) are added.
# 3. Trimap: sure background, sure foreground, and a thin unknown band along the edge.
# 4. Alpha matting in the band with the closed-form matting Laplacian (Levin, Lischinski and
#    Weiss 2008), so each wisp of fur gets a partial alpha instead of a hard cut.
# 5. Colour decontamination: the foreground colour is solved from I = aF + (1 - a)B with the local
#    background, so semi-transparent fur carries no cream or shadow into dark app surfaces.
# 6. Trim, pad to a square, resample in premultiplied alpha with Lanczos to 512 px.
#
# The sheet is small (each pose is about 180 px tall), so 512 px files are upscaled about 2.5x.
# For sharper large art, export the sheet at 4x and run this again; only BOX and FACE change.
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy import sparse
from scipy.ndimage import binary_fill_holes, label
from scipy.sparse.linalg import spsolve

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'assets/mascot/source/lumi-poses.webp')
OUT = os.path.join(ROOT, 'assets/mascot/poses')
DRAWABLE = os.path.join(ROOT, 'modules/accessibility-reader/android/src/main/res/drawable-nodpi')
PREVIEW = os.environ.get('POSE_PREVIEW')  # optional folder for a contact sheet

SIZE = 512
NOTIF_SIZE = 256

# Crop box per pose on the sheet [left, top, right, bottom] (exclusive), measured from the sheet.
# Each box holds the pose and its props (confetti, hearts, steam, notes, book) and stops above
# the printed label.
BOX = {
    'happy': (60, 82, 262, 284),       # BASIC / HAPPY, head and shoulders
    'celebrate': (276, 92, 456, 308),  # arms up in confetti (stops before the next pose's tail)
    'love': (456, 136, 616, 308),      # LOVE & JOY, walking with a smile
    'joy': (616, 76, 778, 292),        # LOVE & JOY, jumping in hearts
    'sad': (788, 96, 984, 284),        # SAD / CRYING, head and shoulders
    'bored': (28, 436, 278, 564),      # BORED / UNIMPRESSED, lying down
    'angry': (268, 364, 456, 564),     # arms on hips, steam
    'singing': (452, 360, 622, 564),   # eyes closed, notes
    'dance': (622, 338, 794, 564),     # one arm up
    'study': (806, 372, 1002, 564),    # glasses and a book
}

# Head-and-shoulders close-ups for round avatars, as squares on the sheet. Busts (happy, sad,
# singing) are close-ups already and use the whole cut.
FACE = {
    'celebrate': (302, 104, 432, 234),
    'love': (486, 136, 614, 264),
    'joy': (638, 106, 768, 236),
    'bored': (138, 436, 270, 568),
    'angry': (292, 364, 436, 508),
    'dance': (626, 340, 766, 480),
    'study': (814, 374, 952, 512),
}

# Moods the notifications and the native check-in boxes use (mascot_<mood>.png), and the
# default badge (mascot.png).
DRAWABLES = {
    'mascot': 'happy',
    'mascot_calm': 'happy',
    'mascot_happy': 'happy',
    'mascot_celebrate': 'celebrate-face',
    'mascot_proud': 'dance-face',
    'mascot_sleepy': 'bored-face',
    'mascot_bored': 'bored-face',
}

# Background test (step 2).
SPREAD = 0.045     # most a background pixel's R, G and B ratios to the cream may differ
MIN_SCALE = 0.55   # darkest ground shadow, as a share of the cream
SHADOW_SPREAD = 0.09  # looser ratio test for ground shadow...
SHADOW_MAX = 0.9      # ...only below this share of the cream (white fur is lighter)
FLOOR_SPREAD = 0.085  # floor glow test, in the bottom FLOOR_SHARE of each crop
FLOOR_SHARE = 0.3
FLOOR_POCKET_SPREAD = 0.14
# Poses with a white face or cream book pages low in the crop look for floor shadow in a thinner strip.
FLOOR_SHARE_POSE = {'bored': 0.12, 'study': 0.08, 'happy': 0.0, 'sad': 0.0, 'singing': 0.0}
EDGE_GAMMA = 1.25     # faint alpha is thinned a little, so fur tips leave no pale rim
CLOSE = 0.075      # sum of |R|, |G|, |B| differences (0 to 1 each) still taken as the cream itself
POCKET_SCALE = 0.93  # an enclosed pocket must be plain cream, not shadow
MIN_POCKET = 25    # pixels; smaller cream islands are kept (eye highlights, teeth)
BAND = 2           # half width of the unknown band, pixels
EPS = 1e-7         # matting regulariser


def background_model(img):
    """The cream behind every pixel: a normalised blur of the clearly-background pixels."""
    mx = img.max(2)
    mn = img.min(2)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    # Cream and the near-white glow in the middle of the sheet are both background. White fur is
    # warmer (more saturated) than either, and small highlights are removed by the erosion.
    seed = ((mx > 0.93) & (sat < 0.13)).astype(np.float32)
    seed = cv2.erode(seed, np.ones((5, 5), np.uint8))
    out = np.zeros_like(img)
    w = cv2.GaussianBlur(seed, (0, 0), 18)
    for c in range(3):
        out[..., c] = cv2.GaussianBlur(img[..., c] * seed, (0, 0), 18) / np.maximum(w, 1e-6)
    # Where no background is near (inside large poses) fall back to a wider blur.
    w2 = cv2.GaussianBlur(seed, (0, 0), 60)
    for c in range(3):
        wide = cv2.GaussianBlur(img[..., c] * seed, (0, 0), 60) / np.maximum(w2, 1e-6)
        out[..., c] = np.where(w > 0.05, out[..., c], wide)
    return np.clip(out, 0.5, 1.0)


def background_mask(I, B, floor_share):
    """Background or ground shadow, flooded in from the crop edge, plus closed cream pockets."""
    ratio = I / np.maximum(B, 1e-6)
    m = ratio.mean(2)
    spread = ratio.max(2) - ratio.min(2)
    # Near-white cream clips at 255 and carries WebP block noise, which breaks the ratio test, so a
    # pixel very close to the cream behind it counts as background too.
    close = np.abs(I - B).sum(2) < CLOSE
    strict = (spread < SPREAD) & (m > MIN_SCALE) & (m < 1.06)
    # Ground shadow is a little cooler than the cream. It is darker than any white fur, so a looser
    # ratio test is safe there; it is only reached by the flood from the edge, never as a pocket.
    shadow = (spread < SHADOW_SPREAD) & (m > MIN_SCALE) & (m < SHADOW_MAX)
    # The pale floor glow right under the feet: nearly cream, a little cooler. Only looked for in
    # the bottom of the crop, where there are feet and floor but no white ear tufts.
    floor = np.zeros_like(m, bool)
    floor[int(m.shape[0] * (1 - floor_share)):] = True
    shadow |= floor & (spread < FLOOR_SPREAD) & (m > MIN_SCALE) & (m < 0.995)
    like = strict | close | shadow
    lab, n = label(like)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, edge[edge > 0])
    # Closed pockets of plain cream between limbs.
    # Only the strict test here: a white muzzle can be close to the cream but is enclosed by fur.
    # Near the floor, shadow between the legs also counts: mid-grey with a little fur colour
    # bounced into it, darker than any white fur (which stays above POCKET_SCALE).
    pocket = strict & ~bg & (m > POCKET_SCALE)
    pocket |= ~bg & floor & (spread < FLOOR_POCKET_SPREAD) & (m > MIN_SCALE) & (m < 0.9)
    plab, pn = label(pocket)
    if pn:
        sizes = np.bincount(plab.ravel())
        keep = np.where(sizes >= MIN_POCKET)[0]
        keep = keep[keep > 0]
        bg |= np.isin(plab, keep)
    # Specks of non-background inside the background (JPEG-like noise) become background.
    fg = ~bg
    flab, fn = label(fg)
    if fn:
        sizes = np.bincount(flab.ravel())
        small = np.where(sizes < 12)[0]
        small = small[small > 0]
        bg |= np.isin(flab, small)
    return bg


def matting_laplacian(I, consts, r=1, eps=EPS):
    """Levin et al. closed-form matting Laplacian over windows that touch an unknown pixel."""
    h, w, _ = I.shape
    win = (2 * r + 1) ** 2
    idx = np.arange(h * w).reshape(h, w)
    unknown_near = cv2.dilate((~consts).astype(np.uint8), np.ones((2 * r + 1, 2 * r + 1), np.uint8)).astype(bool)
    ys, xs = np.nonzero(unknown_near[r:h - r, r:w - r])
    ys += r
    xs += r
    n = len(ys)
    offs = [(dy, dx) for dy in range(-r, r + 1) for dx in range(-r, r + 1)]
    win_idx = np.stack([idx[ys + dy, xs + dx] for dy, dx in offs], 1)  # n x 9
    flat = I.reshape(-1, 3)
    win_I = flat[win_idx]  # n x 9 x 3
    mu = win_I.mean(1, keepdims=True)
    d = win_I - mu
    cov = np.einsum('nki,nkj->nij', d, d) / win
    inv = np.linalg.inv(cov + (eps / win) * np.eye(3)[None])
    vals = (1 + np.einsum('nki,nij,nlj->nkl', d, inv, d)) / win
    vals = np.eye(win)[None] - vals
    rows = np.repeat(win_idx, win, 1).ravel()
    cols = np.tile(win_idx, (1, win)).ravel()
    return sparse.csr_matrix((vals.ravel(), (rows, cols)), shape=(h * w, h * w))


def solve_alpha(I, trimap):
    """trimap: 0 background, 1 foreground, 0.5 unknown."""
    consts = trimap != 0.5
    L = matting_laplacian(I, consts)
    a = trimap.ravel().astype(np.float64)
    u = np.where(~consts.ravel())[0]
    k = np.where(consts.ravel())[0]
    if len(u) == 0:
        return trimap.copy()
    Luu = L[u][:, u]
    Luk = L[u][:, k]
    rhs = -Luk @ a[k]
    Luu = Luu + sparse.identity(len(u)) * 1e-9
    a[u] = spsolve(Luu.tocsc(), rhs)
    return np.clip(a.reshape(trimap.shape), 0, 1)


def local_background(I, bg_sure, B):
    """Background colour near the edge, from the sure-background pixels (so ground shadow counts)."""
    m = bg_sure.astype(np.float32)
    w = cv2.GaussianBlur(m, (0, 0), 3)
    out = np.empty_like(I)
    for c in range(3):
        out[..., c] = cv2.GaussianBlur(I[..., c] * m, (0, 0), 3) / np.maximum(w, 1e-6)
    return np.where((w > 0.02)[..., None], out, B)


def foreground_colour(I, alpha, Bl):
    """Solve I = aF + (1 - a)B for F, and borrow the nearest solid colour where a is small."""
    a = alpha[..., None]
    F = (I - (1 - a) * Bl) / np.maximum(a, 1e-3)
    F = np.clip(F, 0, 1)
    solid = (alpha > 0.85).astype(np.uint8)
    # Nearest solid pixel's colour, for the faint tips where the division is noisy.
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid)
    lut = np.zeros((lab.max() + 1, 3), np.float32)
    lut[lab[ys, xs]] = I[ys, xs]
    near = lut[lab]
    w = np.clip((alpha - 0.15) / 0.5, 0, 1)[..., None]
    return np.where(alpha[..., None] > 0.85, I, w * F + (1 - w) * near)


def cut(sheet, B, box, floor_share=FLOOR_SHARE):
    l, t, r, b = box
    I = sheet[t:b, l:r]
    Bc = B[t:b, l:r]
    bg = background_mask(I, Bc, floor_share)
    fg = ~bg
    k = np.ones((2 * BAND + 1, 2 * BAND + 1), np.uint8)
    fg_sure = cv2.erode(fg.astype(np.uint8), k).astype(bool)
    bg_sure = cv2.erode(bg.astype(np.uint8), k).astype(bool)
    tri = np.full(fg.shape, 0.5)
    tri[fg_sure] = 1
    tri[bg_sure] = 0
    # The crop edge is background unless the pose is cut by it (busts end flat at the bottom).
    alpha = solve_alpha(I.astype(np.float64), tri)
    alpha[bg_sure] = 0
    alpha[fg_sure] = 1
    alpha = alpha ** EDGE_GAMMA
    alpha[alpha < 0.04] = 0
    alpha[alpha > 0.97] = 1
    # Drop floating specks the matting may leave in the background.
    lab, n = label(alpha > 0)
    if n > 1:
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        drop = np.where(sizes < 10)[0]
        alpha[np.isin(lab, drop[drop > 0])] = 0
    Bl = local_background(I, bg_sure, Bc)
    F = foreground_colour(I, alpha, Bl)
    return np.dstack([F, alpha]).astype(np.float32)


def to_square(rgba, pad=0.05):
    a = rgba[..., 3]
    ys, xs = np.nonzero(a > 0.03)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = rgba[y0:y1, x0:x1]
    h, w = crop.shape[:2]
    side = int(np.ceil(max(h, w) * (1 + pad)))
    out = np.zeros((side, side, 4), np.float32)
    oy = (side - h) // 2
    ox = (side - w) // 2
    out[oy:oy + h, ox:ox + w] = crop
    return out


def resample(rgba, size):
    """Lanczos in premultiplied alpha, so edges never pick up dark or light fringes."""
    pm = rgba.copy()
    pm[..., :3] *= pm[..., 3:4]
    chans = []
    for c in range(4):
        im = Image.fromarray(pm[..., c].astype(np.float32), mode='F')
        chans.append(np.asarray(im.resize((size, size), Image.LANCZOS)))
    out = np.clip(np.dstack(chans), 0, 1)
    a = out[..., 3:4]
    rgb = np.where(a > 1e-4, out[..., :3] / np.maximum(a, 1e-4), 0)
    return np.dstack([np.clip(rgb, 0, 1), a])


def save(rgba, path):
    arr = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    arr[arr[..., 3] == 0, :3] = 0
    Image.fromarray(arr, 'RGBA').save(path, optimize=True)


def main():
    sheet = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32) / 255
    B = background_model(sheet)
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.png'):
            os.remove(os.path.join(OUT, f))
    os.makedirs(DRAWABLE, exist_ok=True)

    cuts = {}
    full_sheet = np.zeros(sheet.shape[:2] + (4,), np.float32)
    for name, box in BOX.items():
        rgba = cut(sheet, B, box, FLOOR_SHARE_POSE.get(name, FLOOR_SHARE))
        l, t, r, b = box
        cuts[name] = (box, rgba)
        full_sheet[t:b, l:r] = np.where(rgba[..., 3:4] > full_sheet[t:b, l:r, 3:4], rgba, full_sheet[t:b, l:r])
        sq = to_square(rgba)
        save(resample(sq, SIZE), os.path.join(OUT, f'{name}.png'))
        print(f'poses/{name}.png  ({sq.shape[0]} source px square)')

    for name, (box, rgba) in cuts.items():
        if name in FACE:
            fl, ft, fr, fb = FACE[name]
            sub = full_sheet[ft:fb, fl:fr].copy()
            # Only this pose's own pixels (a neighbour's prop may reach into the square).
            mask = np.zeros(sheet.shape[:2], bool)
            l, t, r, b = box
            mask[t:b, l:r] = True
            sub[~mask[ft:fb, fl:fr]] = 0
            side = max(sub.shape[:2])
            sq = np.zeros((side, side, 4), np.float32)
            sq[:sub.shape[0], :sub.shape[1]] = sub
            save(resample(sq, SIZE), os.path.join(OUT, f'{name}-face.png'))
        else:
            save(resample(to_square(rgba), SIZE), os.path.join(OUT, f'{name}-face.png'))
        print(f'poses/{name}-face.png')

    happy = np.asarray(Image.open(os.path.join(OUT, 'happy.png'))).astype(np.float32) / 255
    save(happy, os.path.join(ROOT, 'assets/mascot/lumi.png'))
    for drawable, pose in DRAWABLES.items():
        src = np.asarray(Image.open(os.path.join(OUT, f'{pose}.png'))).astype(np.float32) / 255
        save(resample(src, NOTIF_SIZE), os.path.join(DRAWABLE, f'{drawable}.png'))
        print(f'drawable-nodpi/{drawable}.png')

    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        save(full_sheet, os.path.join(PREVIEW, 'sheet-cut.png'))


if __name__ == '__main__':
    sys.exit(main())
