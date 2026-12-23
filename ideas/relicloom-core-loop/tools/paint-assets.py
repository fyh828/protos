"""Paints the backdrop layers in assets/ (sky, far islets, near islets and clouds).

Each layer is first composed as a softly lit picture (clouds and foliage are lit spheres, islets
are noise-carved cliffs), then repainted from large to small with thousands of brush dabs, which
is what gives it the same gouache look as the 3D models. Everything is generated: no source art.

    python tools/paint-assets.py [sky|far|near ...]        (needs numpy and Pillow)
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2048, 1152
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
LIGHT = np.array([-0.46, -0.66, 0.60])


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def ramp(t, stops):
    """Colour ramp: stops = [(t, '#hex'), ...]."""
    xs = [s[0] for s in stops]
    cs = np.array([hexc(s[1]) for s in stops])
    t = np.clip(t, xs[0], xs[-1])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)


def noise(shape, cell, rng, octaves=3):
    """Smooth value noise in 0..1. cell = (cy, cx) size of the largest features in pixels."""
    h, w = shape
    out, amp, tot = np.zeros(shape), 1.0, 0.0
    cy, cx = cell
    for _ in range(octaves):
        gh, gw = max(2, int(h / cy) + 3), max(2, int(w / cx) + 3)
        g = Image.fromarray((rng.random((gh, gw)) * 255).astype(np.uint8))
        big = g.resize((int(gw * cx) + 1, int(gh * cy) + 1), Image.BICUBIC)
        out += amp * np.asarray(big, float)[:h, :w] / 255
        tot += amp
        amp *= 0.5
        cy, cx = max(2, cy / 2), max(2, cx / 2)
    return out / tot


class Layer:
    def __init__(self):
        self.rgb = np.zeros((H, W, 3))
        self.a = np.zeros((H, W))

    def put(self, y0, x0, rgb, a):
        h, w = a.shape
        ya, yb, xa, xb = max(0, y0), min(H, y0 + h), max(0, x0), min(W, x0 + w)
        if ya >= yb or xa >= xb:
            return
        s = (slice(ya - y0, yb - y0), slice(xa - x0, xb - x0))
        d = (slice(ya, yb), slice(xa, xb))
        al = a[s][..., None]
        self.rgb[d] = self.rgb[d] * (1 - al) + rgb[s] * al
        self.a[d] = np.maximum(self.a[d], a[s])


def spheres(layer, balls, stops, rng, base=None, soft=1.2, squash=1.0, grain=0.10, lift=0.0):
    """Union of lit balls (x, y, r, z): clouds and foliage. base = y where the shape is cut flat."""
    x0 = int(min(b[0] - b[2] for b in balls)) - 3
    x1 = int(max(b[0] + b[2] for b in balls)) + 3
    y0 = int(min(b[1] - b[2] * squash for b in balls)) - 3
    y1 = int(max(b[1] + b[2] * squash for b in balls)) + 3
    h, w = y1 - y0, x1 - x0
    top = np.full((h, w), -1e9)
    tone = np.zeros((h, w))
    a = np.zeros((h, w))
    ymin, ymax = min(b[1] - b[2] for b in balls), max(b[1] + b[2] for b in balls)
    for (bx, by, r, bz) in balls:
        xa, xb = max(0, int(bx - r - x0) - 1), min(w, int(bx + r - x0) + 2)
        ya, yb = max(0, int(by - r * squash - y0) - 1), min(h, int(by + r * squash - y0) + 2)
        yy, xx = np.mgrid[ya:yb, xa:xb]
        dx, dy = (xx + x0 - bx) / r, (yy + y0 - by) / (r * squash)
        d2 = dx * dx + dy * dy
        nz = np.sqrt(np.clip(1 - d2, 0, 1))
        z = bz + nz * r
        t = 0.5 + 0.5 * (dx * LIGHT[0] + dy * LIGHT[1] + nz * LIGHT[2])
        s = (slice(ya, yb), slice(xa, xb))
        win = (d2 < 1) & (z > top[s])
        top[s] = np.where(win, z, top[s])
        tone[s] = np.where(win, t, tone[s])
        a[s] = np.maximum(a[s], np.clip((1 - np.sqrt(d2)) * r / soft, 0, 1))
    yy = np.mgrid[y0:y1, x0:x1][0]
    fall = np.clip((yy - ymin) / max(1, ymax - ymin), 0, 1)
    t = np.clip(tone * (1 - 0.42 * fall) + 0.10 * (1 - fall) + lift + grain * (noise((h, w), (26, 34), rng) - 0.5) * 2, 0, 1)
    if base is not None:
        edge = base + (noise((1, w), (1, 60), rng)[0] - 0.5) * 16
        a = a * np.clip((edge[None, :] - yy) / 6 + 0.5, 0, 1)
    layer.put(y0, x0, ramp(t, stops), a)


CLOUD = [(0.0, '#8fa6cf'), (0.28, '#b3c3e0'), (0.5, '#d9dfee'), (0.68, '#f4eeec'), (0.85, '#fff8ee'), (1, '#fffdf6')]
CLOUD_FAR = [(0.0, '#a9c3dc'), (0.35, '#c4d6e6'), (0.6, '#e0e6e8'), (0.85, '#f6eee3'), (1, '#fdf6ea')]
GREEN = [(0.0, '#2f5f6c'), (0.3, '#46847d'), (0.52, '#6fa574'), (0.72, '#a9c777'), (0.9, '#dde391'), (1, '#f0efb0')]
GREEN_FAR = [(0.0, '#5f8fa3'), (0.35, '#7daaa6'), (0.6, '#a0c1a0'), (0.85, '#ccd9a5'), (1, '#e2e6bb')]


def cumulus(cx, base, w, h, rng, n=46):
    """Balls for one cumulus: big in the middle, small at the ends, flat foot."""
    out = []
    for _ in range(n):
        u = np.clip(rng.normal(0, 0.42), -1, 1)
        env = (1 - abs(u) ** 1.7)
        r = h * (0.13 + 0.25 * rng.random() * (0.45 + env))
        y = base - r * 0.55 - rng.random() * h * env * 0.78
        out.append((cx + u * w / 2, y, r, rng.random() * h * 0.45 + (base - y) * -0.15))
    return out


def cliff(layer, cx, top, w, depth, rng, far=False):
    """Floating islet body: a cone of vertical facets under a slightly dished top."""
    x0, x1 = int(cx - w / 2) - 4, int(cx + w / 2) + 4
    hh, ww = int(depth) + 60, x1 - x0
    xs = np.arange(ww) + x0
    u = np.clip((xs - cx) / (w / 2), -1, 1)
    jag = noise((1, ww), (1, w / 9), rng, 4)[0]
    spike = noise((1, ww), (1, w / 26), rng, 2)[0]
    bottom = top + depth * np.clip((1 - np.abs(u) ** 1.25), 0, 1) * (0.50 + 0.72 * jag) + 14 * spike
    yy, xx = np.mgrid[0:hh, 0:ww]
    yy = yy + top - 6
    # facets: tall, narrow noise; its horizontal slope decides lit or shaded
    f = noise((hh, ww), (depth * 0.42, w / 6.5), rng, 4)
    ledge = noise((hh, ww), (depth * 0.16, w / 3), rng, 2)
    f = 0.72 * f + 0.28 * ledge
    gy, gx = np.gradient(np.asarray(Image.fromarray((f * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 110)), float) / 255)
    lit = np.clip(0.54 + np.tanh((gx * 1.0 + gy * 0.55) * w * 0.22) * 0.34 - 0.26 * u[None, :] + 0.16 * (f - 0.5), 0, 1)
    down = np.clip((yy - top) / (depth * 1.05), 0, 1)
    lit = lit * (1 - 0.35 * down)
    if far:
        stone = [(0.0, '#7f9fc6'), (0.35, '#9db6d3'), (0.6, '#c3cbdc'), (0.85, '#e8dcd8'), (1, '#f6e9dc')]
        mist = hexc('#b8cfe2')
    else:
        stone = [(0.0, '#6478a8'), (0.3, '#8593bd'), (0.55, '#b7b0c8'), (0.8, '#e6d4cb'), (1, '#f9e8d6')]
        mist = hexc('#a5bedb')
    rgb = ramp(lit, stone)
    k = (np.clip(down, 0, 1) ** 1.6 * (0.8 if far else 0.68))[..., None]
    rgb = rgb * (1 - k) + mist * k
    a = np.clip((bottom[None, :] - yy) / 1.6, 0, 1) * np.clip((yy - top + 6 * (1 - u[None, :] ** 2)) / 2, 0, 1) * (np.abs(xx + x0 - cx) < w / 2)
    layer.put(int(top) - 6, x0, rgb, a)


def islet(layer, cx, top, w, depth, rng, far=False, trees=2, ruin=None):
    g = GREEN_FAR if far else GREEN
    cliff(layer, cx, top, w, depth, rng, far)
    if ruin == 'dome':
        dome(layer, cx - w * 0.04, top + 5, w * 0.215, rng, far)
    if ruin == 'arch':
        arches(layer, cx - w * 0.30, top + 3, w * 0.40, w * 0.16, 3, rng, far)
    # rolling turf
    balls = []
    for i in range(64):
        u = (i + rng.random()) / 64 * 2 - 1
        r = w * (0.026 + 0.024 * rng.random())
        balls.append((cx + u * w * 0.475, top + 3 - (1 - u * u) * w * 0.012 + rng.random() * w * 0.012, r, rng.random() * 10))
    spheres(layer, balls, g, rng, squash=0.62, lift=0.10)
    # turf spilling over the edge
    drip = [(cx + (rng.random() * 2 - 1) * w * 0.46, top + w * (0.02 + 0.045 * rng.random()), w * (0.012 + 0.018 * rng.random()), 2) for _ in range(26)]
    spheres(layer, drip, g, rng, squash=1.3, lift=-0.05)
    for i in range(trees):
        tx = cx + (rng.random() * 1.5 - 0.75) * w * 0.44
        s = w * (0.075 + 0.055 * rng.random())
        tree(layer, tx, top + 2, s, rng, g, far)


def tree(layer, x, y, s, rng, g, far):
    trunk = hexc('#8a9ab0' if far else '#7a6a78')
    h, w = int(s * 1.0), max(3, int(s * 0.16))
    yy, xx = np.mgrid[0:h, 0:w]
    layer.put(int(y - h), int(x - w / 2), np.ones((h, w, 3)) * trunk * (1.12 - 0.35 * xx[..., None] / w), np.ones((h, w)))
    balls = []
    for _ in range(26):
        a, r = rng.random() * math.tau, math.sqrt(rng.random()) * s * 0.62
        balls.append((x + r * math.cos(a), y - s * 1.35 + r * math.sin(a) * 0.72, s * (0.20 + 0.17 * rng.random()), rng.random() * s * 0.5))
    spheres(layer, balls, g, rng, lift=0.02, grain=0.16)


STONE_N = [(0.0, '#6c7bab'), (0.3, '#8f97c0'), (0.55, '#c0b5ca'), (0.78, '#ecd7ca'), (1, '#fdeeda')]
STONE_F = [(0.0, '#8ba6cb'), (0.35, '#a9bdd6'), (0.6, '#cdd0de'), (0.85, '#efe2da'), (1, '#faeee0')]


def draw_mask(w, h, fn):
    im = Image.new('L', (w * 3, h * 3), 0)
    fn(ImageDraw.Draw(im), 3)
    return np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255


def dome(layer, cx, base, r, rng, far):
    w, h = int(r * 2.5), int(r * 2.15)
    x0, y0 = int(cx - w / 2), int(base - h)
    cxl, wall = w / 2, r * 0.82

    def body(d, k):
        d.pieslice([(cxl - r) * k, (h - wall - r) * k, (cxl + r) * k, (h - wall + r) * k], 180, 360, fill=255)
        d.rectangle([(cxl - r * 0.96) * k, (h - wall) * k, (cxl + r * 0.96) * k, h * k], fill=255)
        d.rectangle([(cxl - r * 1.1) * k, (h - wall - r * 0.06) * k, (cxl + r * 1.1) * k, (h - wall + r * 0.12) * k], fill=255)

    def holes(d, k):
        for (hx, hy, hr) in [(-0.5, 0.42, 0.15), (0.02, 0.62, 0.17), (0.5, 0.40, 0.14), (-0.12, 0.22, 0.09), (0.30, 0.80, 0.07)]:
            d.ellipse([(cxl + (hx - hr) * r) * k, (h - wall - (hy + hr) * r) * k, (cxl + (hx + hr) * r) * k, (h - wall - (hy - hr) * r) * k], fill=255)
        d.rectangle([(cxl - r * 0.2) * k, (h - r * 0.42) * k, (cxl + r * 0.2) * k, h * k], fill=255)
        d.ellipse([(cxl - r * 0.2) * k, (h - r * 0.62) * k, (cxl + r * 0.2) * k, (h - r * 0.22) * k], fill=255)

    a, hole = draw_mask(w, h, body), draw_mask(w, h, holes)
    yy, xx = np.mgrid[0:h, 0:w]
    u = (xx - cxl) / r
    v = np.clip((h - wall - yy) / r, 0, 1)
    nx, ny = u, np.where(yy < h - wall, -v, 0)
    nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
    t = 0.46 + 0.5 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) + 0.16 * (noise((h, w), (r * 0.16, r * 0.3), rng) - 0.5)
    t = np.where((yy > h - wall - r * 0.06) & (yy < h - wall + r * 0.05), t + 0.22, t)
    t = np.where((yy >= h - wall + r * 0.12) & (yy < h - wall + r * 0.24), t - 0.2, t)
    rgb = ramp(np.clip(t, 0, 1), STONE_F if far else STONE_N)
    dark = hexc('#7f97c0' if far else '#56659a')
    rgb = rgb * (1 - hole[..., None]) + dark * hole[..., None]
    layer.put(y0, x0, rgb, a)


def arches(layer, x, base, w, h, n, rng, far):
    w, h = int(w), int(h)
    bay = w / n

    def body(d, k):
        d.rectangle([0, 0, w * k, h * k], fill=255)

    def gaps(d, k):
        for i in range(n):
            c, r = (i + 0.5) * bay, bay * 0.33
            d.ellipse([(c - r) * k, (h * 0.26) * k, (c + r) * k, (h * 0.26 + 2 * r) * k], fill=255)
            d.rectangle([(c - r) * k, (h * 0.26 + r) * k, (c + r) * k, h * k], fill=255)

    a = draw_mask(w, h, body) * (1 - draw_mask(w, h, gaps))
    yy, xx = np.mgrid[0:h, 0:w]
    broken = h * 0.10 * noise((1, w), (1, bay * 0.7), rng)[0] + (np.arange(w) > w * 0.88) * h * 0.3
    a = a * np.clip(yy - broken[None, :], 0, 1)
    t = 0.60 - 0.18 * (xx / w) + 0.26 * (noise((h, w), (h * 0.12, bay * 0.22), rng) - 0.5) + np.where(yy < h * 0.12, 0.2, 0) - np.where((yy > h * 0.12) & (yy < h * 0.17), 0.22, 0)
    layer.put(int(base - h), int(x), ramp(np.clip(t, 0, 1), STONE_F if far else STONE_N), a)


# ---------------------------------------------------------------- repainting with dabs
def paint(target, alpha, rng, scales, angle=-0.62, spread=0.42, jitter=0.03, detail=0.035):
    """Repaint `target` with brush dabs, big to small. alpha=None paints an opaque picture."""
    S = 2

    def blur(radius):
        # coverage-weighted, so a shape's edge never picks up the empty colour around it
        f = ImageFilter.GaussianBlur(radius)
        if alpha is None:
            return np.asarray(Image.fromarray((np.clip(target, 0, 1) * 255).astype(np.uint8)).filter(f), float) / 255
        cov = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(f), float) / 255
        pre = np.asarray(Image.fromarray((np.clip(target, 0, 1) * alpha[..., None] * 255).astype(np.uint8)).filter(f), float) / 255
        return np.where(cov[..., None] > 0.004, pre / np.maximum(cov, 0.004)[..., None], 0.8)

    canvas = Image.fromarray((np.clip(blur(26), 0, 1) * 255).astype(np.uint8)).resize((W * S, H * S))
    cover = Image.new('L', (W * S, H * S), 0 if alpha is not None else 255)
    dc, da = ImageDraw.Draw(canvas), ImageDraw.Draw(cover)
    for (length, width, count, only_detail) in scales:
        soft = blur(width * 0.45)
        cur = np.asarray(canvas.resize((W, H), Image.BILINEAR), float) / 255 if only_detail else None
        n = 0
        xs, ys = rng.random(count) * W, rng.random(count) * H
        ang = angle + rng.normal(0, spread, count)
        kl, kw = 0.7 + 0.6 * rng.random(count), 0.75 + 0.5 * rng.random(count)
        shade = rng.normal(0, jitter, (count, 1)) + rng.normal(0, jitter * 0.45, (count, 3))
        wob = 0.8 + 0.4 * rng.random((count, 10))
        for i in range(count):
            xi, yi = int(xs[i]), int(ys[i])
            if alpha is not None and alpha[yi, xi] < 0.55:
                continue
            c = soft[yi, xi]
            if only_detail and np.abs(cur[yi, xi] - c).sum() < detail:
                continue
            L, Wd = length * kl[i], width * kw[i]
            if alpha is not None:  # shrink near the silhouette so edges stay crisp
                m = max(4, int(L * 0.5))
                box = alpha[max(0, yi - m):yi + m + 1, max(0, xi - m):xi + m + 1]
                f = box.mean()
                if f < 0.97:
                    L *= 0.35 + 0.5 * f
                    Wd *= 0.45 + 0.45 * f
            ca, sa = math.cos(ang[i]), math.sin(ang[i])
            pts = []
            for k in range(10):
                t = k / 4 if k < 5 else 1 - (k - 5) / 4
                side = -1 if k < 5 else 1
                hw = Wd * 0.5 * (0.72 + 0.28 * math.sin(math.pi * min(1, t * 1.1))) * wob[i, k]
                uu = (t - 0.5) * L
                pts.append(((xs[i] + uu * ca - side * hw * sa) * S, (ys[i] + uu * sa + side * hw * ca) * S))
            col = tuple(int(v) for v in np.clip((c + shade[i]) * 255, 0, 255))
            dc.polygon(pts, fill=col)
            if alpha is not None:
                da.polygon(pts, fill=255)
            n += 1
        print('  dabs', length, n)
    return canvas.resize((W, H), Image.LANCZOS), cover.resize((W, H), Image.LANCZOS)


def save(name, rgb, a=None, q=82, size=None):
    im = rgb if a is None else Image.merge('RGBA', (*rgb.split(), a))
    if size:
        im = im.resize(size, Image.LANCZOS)
    path = os.path.join(OUT, name)
    im.save(path, 'WEBP', quality=q, method=6, alpha_quality=80)
    print(name, im.size, os.path.getsize(path) // 1024, 'KB')


# ---------------------------------------------------------------- the three layers
def make_sky():
    rng = np.random.default_rng(11)
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W]).reshape(2, 1, 1)
    t = yy + 0.05 * (noise((H, W), (260, 700), rng) - 0.5)
    rgb = ramp(t, [(0, '#5fa0c4'), (0.16, '#7fb9cf'), (0.32, '#aed3d6'), (0.46, '#e3e4d2'), (0.54, '#f6dfc9'), (0.62, '#efdcd8'), (0.78, '#c6d3e6'), (1, '#9db6d8')])
    glow = np.exp(-(((xx - 0.24) / 0.30) ** 2 + ((yy - 0.30) / 0.30) ** 2))[..., None]
    rgb = rgb * (1 - 0.36 * glow) + hexc('#fff3d8') * 0.36 * glow
    la = Layer()
    la.rgb[:], la.a[:] = rgb, 1
    # thin high streaks
    for _ in range(9):
        x, y, w = rng.random() * W, H * (0.05 + 0.30 * rng.random()), 260 + 420 * rng.random()
        balls = [(x + (i / 26 - 0.5) * w, y + 10 * math.sin(i * 0.5) + rng.normal(0, 4), 7 + 12 * rng.random(), 0) for i in range(27)]
        spheres(la, balls, CLOUD_FAR, rng, squash=0.45, soft=8, lift=0.16)
    # distant banks along the horizon, then the cloud sea
    for row, (y, s, k) in enumerate([(0.50, 0.5, 14), (0.56, 0.75, 12), (0.66, 1.1, 10), (0.80, 1.5, 9), (0.97, 1.9, 8)]):
        for i in range(k):
            x = (i + rng.random()) / k * W * 1.1 - W * 0.05
            spheres(la, cumulus(x, H * y + rng.normal(0, 10), (300 + 260 * rng.random()) * s, (70 + 60 * rng.random()) * s, rng, 34), CLOUD_FAR if row < 3 else CLOUD, rng, lift=0.05 if row < 2 else -0.02)
    rgb, _ = paint(la.rgb, None, rng, [(120, 46, 5000, False), (64, 24, 15000, False), (34, 13, 26000, True), (18, 7, 26000, True)], jitter=0.016, detail=0.05)
    save('sky.webp', rgb, q=80)


def make_far():
    rng = np.random.default_rng(23)
    la = Layer()
    islet(la, W * 0.205, H * 0.33, 250, 190, rng, True, 3)
    islet(la, W * 0.335, H * 0.215, 120, 92, rng, True, 1)
    islet(la, W * 0.80, H * 0.265, 300, 215, rng, True, 2, 'arch')
    islet(la, W * 0.665, H * 0.385, 150, 110, rng, True, 2)
    islet(la, W * 0.945, H * 0.43, 170, 130, rng, True, 2)
    islet(la, W * 0.045, H * 0.45, 190, 140, rng, True, 2)
    for x, y, w, h in [(0.12, 0.475, 420, 90), (0.29, 0.50, 330, 74), (0.71, 0.50, 420, 92), (0.88, 0.545, 460, 100), (0.5, 0.53, 420, 84)]:
        spheres(la, cumulus(W * x, H * y, w, h, rng, 44), CLOUD_FAR, rng, lift=0.03)
    rgb, a = paint(la.rgb, la.a, rng, [(40, 16, 26000, False), (22, 9, 42000, False), (12, 5, 60000, True), (7, 3, 80000, True)], jitter=0.018, detail=0.05)
    save('far.webp', rgb, a, q=82)


def make_near():
    rng = np.random.default_rng(37)
    la = Layer()
    islet(la, W * 0.868, H * 0.405, 560, 360, rng, False, 4, 'dome')
    islet(la, W * 0.105, H * 0.475, 460, 300, rng, False, 4)
    for x, y, w, h in [(0.02, 0.73, 620, 150), (0.27, 0.75, 520, 110), (0.985, 0.70, 520, 130), (0.76, 0.755, 600, 120), (0.52, 0.78, 640, 110)]:
        spheres(la, cumulus(W * x, H * y, w, h, rng, 54), CLOUD, rng)
    rgb, a = paint(la.rgb, la.a, rng, [(56, 22, 22000, False), (30, 12, 42000, False), (16, 7, 60000, True), (9, 4, 90000, True)], jitter=0.024, detail=0.05)
    save('near.webp', rgb, a, q=82)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = {'sky': make_sky, 'far': make_far, 'near': make_near}
    for name in sys.argv[1:] or jobs:
        jobs[name]()
