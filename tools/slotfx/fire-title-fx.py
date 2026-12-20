# Fire / electric aura for the WALL BARRIER title card (owner 2026-12-15, reference: a pachislot
# "challenge" title with flames hugging a layered outline over a fire background).
#
# Adds, behind the flat plate from compose-slot-title-odds.cjs (SLOTFX_PLATE=1):
#   a fire background (soft ellipse, fades to transparent so it sits over the game scene),
#   a dark halo that separates the letters from it, flame tongues rising from the outline,
#   crackling electric filaments inside the flames, a bevelled metal outline band + dark keyline
#   around every letter, and rising embers.
# The canvas grows (PAD_*) so the flames above the title are not cut off.
#
#   D:/blender/blender.exe -b --factory-startup -P tools/slotfx/fire-title-fx.py -- \
#     <plate.png> <title.png> <out.png> <white|red> <fire|electric> [still|title|pad|fx] [frames]
#   still = the whole card in one picture; title = outline + plate (no fire); pad = plate only;
#   fx = looping frames of the fire alone (out.png must contain {i}), for the animated title.
# then finish it as before: finish-slot-title-blender.py <out.png> <final.png> white|red alpha|preview
#
# Runs in Blender only for its bundled numpy; everything here is plain numpy on the pixels.
import os
import sys
import numpy as np
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
plate_p, title_p, out_p, theme, fx = argv[:5]
PART = argv[5] if len(argv) > 5 else "still"   # still | title | pad | fx
FRAMES = int(argv[6]) if len(argv) > 6 else 16
SEED = 7

TX, TY, TW = 80, 20, 1840           # where compose-slot-title-odds.cjs puts the title (2000x660)
PAD_T, PAD_S, PAD_B = 170, 60, 30   # extra canvas for the flames and the background glow

# outline bands, in px at the 2000-wide card (shown at roughly half size in the game)
R_METAL = 14      # bevelled metal band right outside the letters' own black edge
R_SECOND = 25     # second, coloured bevel band (magenta in the reference)
R_KEY = 29        # thin dark keyline outside it; the flames start here
FLAME_FALL = 34   # how far the flames reach sideways
FLAME_UP = 150    # how far they reach upward (they rise)
BG_OPACITY = 0.88

METAL = {  # outline band ramp: shadow, mid, light, highlight
    "red": [(0.30, 0.08, 0.00), (0.86, 0.45, 0.04), (1.00, 0.86, 0.36), (1.00, 0.99, 0.88)],
    "white": [(0.06, 0.10, 0.26), (0.32, 0.58, 0.92), (0.78, 0.93, 1.00), (1.00, 1.00, 1.00)],
}[theme]
SECOND = {  # second band ramp
    "red": [(0.22, 0.00, 0.16), (0.62, 0.06, 0.48), (0.95, 0.42, 0.86), (1.00, 0.86, 0.98)],
    "white": [(0.05, 0.02, 0.22), (0.30, 0.16, 0.78), (0.66, 0.56, 1.00), (0.94, 0.92, 1.00)],
}[theme]
KEY = {"red": (0.10, 0.00, 0.02), "white": (0.01, 0.02, 0.08)}[theme]
FIRE = {  # temperature ramp, 0 = cold/transparent .. 1 = white hot
    "fire": [(0.0, (0.05, 0.00, 0.00)), (0.2, (0.38, 0.02, 0.00)), (0.4, (0.82, 0.13, 0.00)),
             (0.6, (1.00, 0.43, 0.02)), (0.8, (1.00, 0.79, 0.22)), (1.0, (1.00, 0.98, 0.82))],
    "electric": [(0.0, (0.00, 0.00, 0.06)), (0.2, (0.02, 0.05, 0.36)), (0.4, (0.06, 0.26, 0.88)),
                 (0.6, (0.22, 0.62, 1.00)), (0.8, (0.62, 0.91, 1.00)), (1.0, (1.00, 1.00, 1.00))],
}[fx]
ARC = {"fire": (1.0, 0.92, 0.62), "electric": (0.72, 0.95, 1.0)}[fx]
EMBER = {"fire": (1.0, 0.55, 0.08), "electric": (0.55, 0.88, 1.0)}[fx]


# ---------- image io (numpy arrays are top row first, straight alpha, sRGB values) ----------
def load(path, width=None):
    img = bpy.data.images.load(path)
    if width:
        img.scale(width, round(img.size[1] * width / img.size[0]))
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1].copy()


def save(arr, path):
    h, w, _ = arr.shape
    img = bpy.data.images.new("out", w, h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(np.clip(arr, 0, 1)[::-1], dtype=np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()


# ---------- helpers ----------
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def box(a, r, axis):
    n = a.shape[axis]
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(a, sigma):
    r = max(1, int(round((np.sqrt(4 * sigma * sigma + 1) - 1) / 2)))
    for _ in range(3):
        a = box(box(a, r, 0), r, 1)
    return a


def vnoise(X, Y, seed, size=256):
    g = np.random.default_rng(seed).random((size, size), dtype=np.float32)
    X = X + 1000.0
    Y = Y + 1000.0
    xi = np.floor(X).astype(np.int64)
    yi = np.floor(Y).astype(np.int64)
    fx_, fy_ = X - xi, Y - yi
    sx, sy = fx_ * fx_ * (3 - 2 * fx_), fy_ * fy_ * (3 - 2 * fy_)
    x0, x1, y0, y1 = xi % size, (xi + 1) % size, yi % size, (yi + 1) % size
    a, b, c, d = g[y0, x0], g[y0, x1], g[y1, x0], g[y1, x1]
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy


def fbm(X, Y, seed, octaves=5):
    total, amp, norm = 0.0, 1.0, 0.0
    for i in range(octaves):
        total = total + amp * vnoise(X * 2 ** i, Y * 2 ** i, seed * 31 + i)
        norm += amp
        amp *= 0.5
    return total / norm


def ramp(t, stops):
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        k = np.clip((t - t0) / (t1 - t0), 0, 1)[..., None]
        sel = ((t >= t0) & (t <= t1))[..., None]
        out = np.where(sel, np.array(c0) * (1 - k) + np.array(c1) * k, out)
    return out


def over(dst, rgb, a):
    """Straight-alpha 'over': paint (rgb, a) on top of dst (h, w, 4)."""
    a = np.clip(a, 0, 1)[..., None]
    da = dst[..., 3:4]
    oa = a + da * (1 - a)
    orgb = (rgb * a + dst[..., :3] * da * (1 - a)) / np.maximum(oa, 1e-6)
    return np.concatenate([orgb, oa], axis=-1)


def screen_add(dst, rgb, strength):
    """Light-like add (glow): brightens and also raises alpha so it shows over the game scene."""
    s = np.clip(strength, 0, 1)[..., None]
    da = dst[..., 3:4]
    oa = np.maximum(da, s)
    orgb = dst[..., :3] * da / np.maximum(oa, 1e-6) + rgb * s / np.maximum(oa, 1e-6) * (1 - da * 0.35)
    return np.concatenate([np.clip(orgb, 0, 1), oa], axis=-1)


# ---------- inputs ----------
plate = load(plate_p)
# PLATE_H: keep only the top rows of the 2000x660 plate (a one-line title such as
# "ANCIENT SPEAR!!" with no ODDS row leaves the rest empty); the canvas shrinks with it.
if os.environ.get("PLATE_H"):
    plate = plate[:int(os.environ["PLATE_H"])]
ph, pw, _ = plate.shape
title = load(title_p, TW)
th = title.shape[0]
H, W = ph + PAD_T + PAD_B, pw + 2 * PAD_S
canvas_plate = np.zeros((H, W, 4), np.float32)
canvas_plate[PAD_T:PAD_T + ph, PAD_S:PAD_S + pw] = plate

alpha = np.zeros((H, W), np.float32)
oy, ox = PAD_T + TY, PAD_S + TX
alpha[oy:oy + th, ox:ox + TW] = title[..., 3]
inside = alpha > 0.5

# outside distance to the letters (8-neighbour chamfer, enough reach for the bands and flames)
K = 90
d = np.where(inside, 0.0, 1e4).astype(np.float32)
for _ in range(K):
    p = np.pad(d, 1, constant_values=1e4)
    d = np.minimum.reduce([
        d, p[:-2, 1:-1] + 1, p[2:, 1:-1] + 1, p[1:-1, :-2] + 1, p[1:-1, 2:] + 1,
        p[:-2, :-2] + 1.4142, p[:-2, 2:] + 1.4142, p[2:, :-2] + 1.4142, p[2:, 2:] + 1.4142])
d = np.minimum(d, K)
d = np.maximum(d - (alpha - 0.5) * (d < 1.5), 0)  # sub-pixel edge from the title's own antialiasing
d = blur(d, 0.7)

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
cy = oy + th * 0.5
cx = W * 0.5

LOOP_T = 1.0                          # seconds in one loop of the animated fire (part=fx)
EMBERS = []                           # (x, y, radius, stretch, brightness, phase, rise)
rng = np.random.default_rng(SEED + 11)
ell = np.sqrt(((xx - cx) / (W * 0.56)) ** 2 + ((yy - cy - 40) / (H * 0.62)) ** 2)
bg_mask = smooth(1.0, 0.45, ell)
for _ in range(170):
    ex, ey = rng.uniform(PAD_S * 0.5, W - PAD_S * 0.5), rng.uniform(0, H * 0.9)
    if rng.random() > bg_mask[int(ey), int(ex)] * 1.3:
        continue
    EMBERS.append((ex, ey, rng.uniform(1.2, 3.4), rng.uniform(2, 7), rng.uniform(0.5, 1),
                   rng.random(), rng.uniform(60, 160)))

# static: the flame source (distance falloff smeared upward), the dark halo, the canvas edge fade
base = np.exp(-np.maximum(d - R_KEY, 0) / FLAME_FALL)
up = base.copy()
decay = np.exp(-1.0 / FLAME_UP)
for y in range(H - 2, -1, -1):          # smear the glow upward, row by row (flames rise)
    up[y] = np.maximum(up[y], up[y + 1] * decay)
halo = smooth(R_KEY + 46, R_KEY + 4, d)
edge = (smooth(0, 90, yy) * smooth(0, 70, xx) * smooth(0, 70, W - 1 - xx) * smooth(0, 20, H - 1 - yy))


def fire_layer(tau):
    """Background fire + halo + flames at time tau (s). Noise scrolls upward: the fire rises."""
    wx = (fbm(xx / 260, yy / 260 + tau * 0.25, SEED + 1, 3) - 0.5) * 120
    bgn = fbm((xx + wx) / 120, (yy + wx * 0.5) / 300 + 4.0 + tau * 0.55, SEED + 2, 5)
    bgn2 = fbm(xx / 40, yy / 90 + tau * 1.6, SEED + 3, 3)
    bg_t = 0.18 + 0.55 * bgn ** 1.4 + 0.12 * bgn2
    bg_t = bg_t + 0.18 * smooth(0.2, 0.9, (yy - PAD_T) / ph) * bgn   # hotter low down
    layer = np.zeros((H, W, 4), np.float32)
    layer = over(layer, ramp(bg_t, FIRE), bg_mask * BG_OPACITY * (0.55 + 0.45 * bgn))
    layer = over(layer, np.array(KEY, np.float32) * 0.6, halo * 0.75)

    hmod = 0.35 + 1.0 * fbm(xx / 230, yy / 400 + tau * 0.35, SEED + 12, 3)   # uneven flame heights
    src = np.maximum(base, up * 0.95 * hmod)
    dx = (fbm(xx / 70, yy / 110 + tau * 1.1, SEED + 4, 4) - 0.5) * 70
    dy = (fbm(xx / 70 + 9, yy / 110 + tau * 1.1, SEED + 5, 4) - 0.5) * 30 + 10
    sy = np.clip(yy + dy, 0, H - 1).astype(np.int64)
    sx = np.clip(xx + dx, 0, W - 1).astype(np.int64)
    src_w = src[sy, sx]
    tongue = fbm(xx / 26, yy / 95 + 3.0 + tau * 1.7, SEED + 6, 5)          # tall flame tongues
    fire_t = smooth(0.26, 1.0, src_w * (0.2 + 1.6 * tongue ** 1.2))
    fire_t = np.maximum(fire_t, smooth(R_KEY + 14, R_KEY + 1, d) * 0.95)   # hot edge on the outline
    fire_t = fire_t * (d > R_KEY - 2)
    layer = over(layer, ramp(fire_t, FIRE), smooth(0.04, 0.42, fire_t))
    layer = screen_add(layer, ramp(np.clip(fire_t + 0.15, 0, 1), FIRE), blur(fire_t, 10) * 0.45)
    return layer, src_w


def add_arcs(layer, src_w, salt=0, gain=1.0):
    """Electric filaments crackling through the flames (a fresh pattern per salt: they flicker)."""
    jx = (fbm(xx / 18, yy / 18, SEED + 7 + salt, 3) - 0.5) * 16              # jagged, not smooth curves
    arcs = np.zeros((H, W), np.float32)
    for i, (scale, thr) in enumerate([(90, 0.94), (55, 0.952)]):
        n = fbm((xx + jx) / scale, (yy - jx) / scale, SEED + 8 + i + salt, 4)
        ridge = 1 - np.abs(2 * n - 1)
        arcs = np.maximum(arcs, smooth(thr, 0.995, ridge))
    arcs = arcs * smooth(0.3, 0.65, src_w) * (d > R_KEY + 4) * smooth(0.45, 0.65, fbm(xx / 160, yy / 160, SEED + 10 + salt, 2))
    arcs = np.clip(arcs * gain, 0, 1)
    layer = screen_add(layer, np.ones((H, W, 3), np.float32) * np.array(ARC, np.float32), blur(arcs, 4) * 0.9)
    return screen_add(layer, np.ones((H, W, 3), np.float32), arcs)


def add_embers(layer, phase=None):
    """Rising embers. phase in 0..1 moves each one up its path and fades it in and out (loops)."""
    emb = np.zeros((H, W), np.float32)
    for ex, ey, r, ln, b, ph0, rise in EMBERS:
        if phase is not None:
            p = (phase + ph0) % 1.0
            ey = ey + rise * 0.5 - rise * p
            ex = ex + 8 * np.sin((p + ph0) * 6.283)
            b = b * np.sin(p * np.pi)
        if not (0 <= ey < H):
            continue
        x0, x1 = int(max(ex - 12, 0)), int(min(ex + 12, W))
        y0, y1 = int(max(ey - 30, 0)), int(min(ey + 30, H))
        gx, gy = xx[y0:y1, x0:x1] - ex, (yy[y0:y1, x0:x1] - ey) / ln
        emb[y0:y1, x0:x1] = np.maximum(emb[y0:y1, x0:x1], np.exp(-(gx * gx + gy * gy) / (r * r)) * b)
    layer = screen_add(layer, np.ones((H, W, 3), np.float32) * np.array(EMBER, np.float32), blur(emb, 3) * 0.6)
    return over(layer, ramp(0.55 + emb * 0.45, FIRE), smooth(0.05, 0.5, emb))   # solid hot dots


# ---------- outline: bevelled metal band + coloured band + dark keyline ----------
band = smooth(R_KEY + 1.2, R_KEY - 0.2, d)                              # outline footprint
L = np.array([-0.35, -0.75, 0.56]); L = L / np.linalg.norm(L)
vert = 1 - (yy - oy) / th * 0.25                                         # a little brighter up top


def bevel(d0, d1, stops):
    hgt = np.sin(np.clip((d - d0) / (d1 - d0), 0, 1) * np.pi)            # rounded profile across the band
    gy_, gx_ = np.gradient(blur(hgt, 1.0))
    k = 6.0
    nz = 1.0 / np.sqrt(1 + (gx_ * k) ** 2 + (gy_ * k) ** 2)
    nx_, ny_ = -gx_ * k * nz, -gy_ * k * nz
    diff = np.clip(nx_ * L[0] + ny_ * L[1] + nz * L[2], 0, 1)
    spec = np.clip(2 * diff * nz - L[2], 0, 1) ** 24
    shade = np.clip(0.22 + diff * 0.85 * vert + spec * 0.8, 0, 1)
    return ramp(shade, [(0.0, stops[0]), (0.45, stops[1]), (0.8, stops[2]), (1.0, stops[3])])


def add_outline(layer):
    in_metal = smooth(R_METAL + 0.8, R_METAL - 0.6, d)[..., None]
    in_second = smooth(R_SECOND + 0.8, R_SECOND - 0.6, d)[..., None] * (1 - in_metal)
    in_key = 1 - in_metal - in_second
    rgb = (bevel(0, R_METAL, METAL) * in_metal + bevel(R_METAL, R_SECOND, SECOND) * in_second
           + np.array(KEY, np.float32) * in_key)
    return over(layer, rgb, band)


def fade_edges(layer):
    layer = layer.copy()
    layer[..., 3] *= edge
    return layer


def premul(a):
    return np.concatenate([a[..., :3] * a[..., 3:4], a[..., 3:4]], axis=-1)


def unpremul(a):
    return np.concatenate([a[..., :3] / np.maximum(a[..., 3:4], 1e-6), a[..., 3:4]], axis=-1)


if PART == "still":         # the approved still: fire + outline + plate in one picture
    layer, src_w = fire_layer(0.0)
    layer = add_embers(add_arcs(layer, src_w))
    out = over(fade_edges(add_outline(layer)), canvas_plate[..., :3], canvas_plate[..., 3])
    save(out, out_p)
elif PART == "title":       # outline + plate only (the game stacks it over the animated fire)
    out = over(add_outline(np.zeros((H, W, 4), np.float32)), canvas_plate[..., :3], canvas_plate[..., 3])
    save(out, out_p)
elif PART == "pad":         # the plate on the padded canvas, nothing added (the ODDS row parts)
    save(canvas_plate, out_p)
elif PART == "fx":          # FRAMES looping frames of the fire, out_p holds {i}
    # Seamless loop: frame k blends the fire at k*dt with the fire one loop earlier,
    # weighted by k/FRAMES, so the last frame flows into the first.
    for k in range(FRAMES):
        tau = LOOP_T * k / FRAMES
        a, src_w = fire_layer(tau)
        b, _ = fire_layer(tau - LOOP_T)
        w = k / FRAMES
        layer = unpremul(premul(a) * (1 - w) + premul(b) * w)
        flick = 0.55 + 0.75 * ((k * 7919) % 13) / 12                     # arcs flicker frame to frame
        layer = add_arcs(layer, src_w, salt=(k // 2) * 17, gain=flick)
        layer = add_embers(layer, phase=k / FRAMES)
        save(fade_edges(layer), out_p.replace("{i}", f"{k:02d}"))
        print("frame", k)
print("fire-title-fx:", PART, out_p, W, H)
