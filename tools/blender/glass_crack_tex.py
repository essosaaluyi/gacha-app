"""Shattered-glass pattern round one socket, for the Chance-on-target impact (cab_a_web_impact.py).

Owner 2026-11-29 references: a real shattered pane. The blow leaves a crushed white zone; long jagged radial
cracks run out from it, branching; staggered concentric chords join neighbouring cracks, close together near the
blow and sparser further out; every break catches the light as a thin white edge, and each shard sits a few
degrees askew, so it mirrors the room differently from its neighbours.

The pattern is generated (numpy, inside Blender) in the glass's own XY round the socket and saved as textures
the glass shader reads:

  crack.png  R: how bright the break is here; G: when the crack reaches here (0..1 of the spread); B: crushed glass
  tilt.png   RGB: the shard's normal (object space); A: when it tilts (.02 + .9 t), 1 where nothing tilts

`generate` also returns the crack paths, for lightning that runs along them.

Owner 2026-11-30 (it still looked made): fewer bursts, so it stops reading as a stamped pattern; cracks curve a
little and fork more naturally; the web's chords are irregular, kinked and gappy rather than neat rings; the lines
are finer; and a break is bright only where it faces the light (GLARE), so some cracks flash white and others
all but vanish, as a real shattered pane does.
"""
import math

import numpy as np


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def generate(rng, cx, cy, fx, fy, holes, glass_box, hx, hy, out_dir, res=2048, save=True):
    """rng: random.Random. (cx, cy): the socket centre; (fx, fy): its frame's half size; holes: [(x, y, fx, fy)]
    every socket (no glass there); glass_box: (x0, x1, y0, y1) the pane; (hx, hy): the patch's half size."""
    W = res
    px = 2 * hx / W
    H = int(round(2 * hy / px)) // 2 * 2
    ox, oy = cx - hx, cy - hy                              # patch origin (pixel row 0 is the bottom, y min)
    R = np.zeros((H, W), np.float32)
    G = np.ones((H, W), np.float32)
    B = np.zeros((H, W), np.float32)

    def dout(x, y):
        """distance outside this socket's frame"""
        return math.hypot(max(abs(x - cx) - fx, 0.0), max(abs(y - cy) - fy, 0.0))

    gx0, gx1, gy0, gy1 = glass_box

    def blocked(x, y):
        if not (gx0 + .004 < x < gx1 - .004 and gy0 + .004 < y < gy1 - .004):
            return True
        return any(abs(x - hx_) < hfx + .002 and abs(y - hy_) < hfy + .002 for hx_, hy_, hfx, hfy in holes)

    def seg(a, b, w, bright, ta, tb, crushed=0.0):
        """Rasterise one break: a bright core w px wide, a faint glint either side (the fracture face)."""
        ax, ay = (a[0] - ox) / px, (a[1] - oy) / px
        bx, by = (b[0] - ox) / px, (b[1] - oy) / px
        pad = int(w * 3 + 3)
        j0, j1 = max(0, int(min(ax, bx)) - pad), min(W, int(max(ax, bx)) + pad + 1)
        i0, i1 = max(0, int(min(ay, by)) - pad), min(H, int(max(ay, by)) + pad + 1)
        if j0 >= j1 or i0 >= i1:
            return
        J, I = np.meshgrid(np.arange(j0, j1) + .5, np.arange(i0, i1) + .5)
        dx, dy = bx - ax, by - ay
        ll = dx * dx + dy * dy or 1e-9
        u = np.clip(((J - ax) * dx + (I - ay) * dy) / ll, 0, 1)
        d = np.hypot(J - (ax + u * dx), I - (ay + u * dy))
        core = np.clip(w / 2 - d + .5, 0, 1)
        glint = .1 * np.clip(1 - (d - w / 2) / (1.2 * w), 0, 1)
        v = bright * np.maximum(core, glint)
        sl = (slice(i0, i1), slice(j0, j1))
        R[sl] = np.maximum(R[sl], v)
        t = ta + (tb - ta) * u
        hit = v > .08
        G[sl] = np.where(hit, np.minimum(G[sl], t), G[sl])
        if crushed:
            B[sl] = np.maximum(B[sl], crushed * core)

    light = rng.uniform(0, math.pi)                              # the direction the breaks catch the light from

    def glare(a, b):
        """A fracture face flashes when it faces the light, and is only a faint line when it does not."""
        th = math.atan2(b[1] - a[1], b[0] - a[0])
        return .22 + .78 * abs(math.cos(th - light)) ** 4

    def polyline(pts, times, w0, w1, bright):
        n = len(pts)
        for k in range(n - 1):
            f = k / max(1, n - 2)
            w = w0 + (w1 - w0) * f
            flick = 1.0 if rng.random() < .12 else rng.uniform(.55, .9)
            seg(pts[k], pts[k + 1], w, bright * flick * glare(pts[k], pts[k + 1]), times[k], times[k + 1])

    # ---- impact stars: the frame was driven into the pane, so it burst from the frame's corners (where the
    # stress gathers) and from a few points along its sides; each burst is a star like the references
    reach = .36                                                  # time 1 = this far along a crack
    paths = []                                                   # (points, times, depth)
    chords = []
    crush = []                                                   # (centre, radius, delay)

    def march(c, p, ang, length, t0, depth, out):
        pts, times = [p], [t0]
        L = 0.0
        bend = rng.gauss(0, 1.6)                                 # a crack drifts round in a long, gentle curve
        while L < length:
            st = rng.uniform(.006, .012)
            rad = math.atan2(p[1] - c[1], p[0] - c[0])
            da = (rad - ang + math.pi) % (2 * math.pi) - math.pi
            ang += .02 * da + bend * st + rng.gauss(0, .014) + (rng.choice((-1, 1)) * rng.uniform(.08, .25) if rng.random() < .08 else 0)
            q = (p[0] + st * math.cos(ang), p[1] + st * math.sin(ang))
            if blocked(*q):
                break
            L += st
            pts.append(q)
            times.append(t0 + L / reach)
            if depth < 2 and L > .03 and rng.random() < (.035 if depth == 0 else .02):
                march(c, q, ang + rng.choice((-1, 1)) * rng.uniform(.25, .7), (length - L) * rng.uniform(.25, .7),
                      times[-1], depth + 1, None)
            p = q
        if len(pts) > 1:
            paths.append((pts, times, depth))
        if out is not None:
            out.append((pts, times))

    def star(c, n, scale, t0):
        rays = []
        a0 = rng.uniform(0, 2 * math.pi)
        for k in range(n):
            ang = a0 + (k + rng.uniform(-.3, .3)) / n * 2 * math.pi
            p = (c[0] + .002 * math.cos(ang), c[1] + .002 * math.sin(ang))
            q = (c[0] + .008 * math.cos(ang), c[1] + .008 * math.sin(ang))
            if blocked(*q):
                continue
            length = min(.45, max(.025, rng.lognormvariate(math.log(.2 * scale), .45)))
            before = len(rays)
            march(c, p, ang, length, t0, 0, rays)
            if len(rays) > before:
                rays[-1] = (rays[-1][0], rays[-1][1], ang)
        rays.sort(key=lambda r: r[2])
        # concentric chords between neighbouring rays: close together near the centre, sparser further out
        for k in range(9):
            lv = .013 * 1.48 ** k * rng.uniform(.9, 1.1)
            prob = .62 * math.exp(-k * .09)
            for a in range(len(rays)):
                ra, rb = rays[a], rays[(a + 1) % len(rays)]
                gap = (rb[2] - ra[2]) % (2 * math.pi)
                if gap > 1.9 or rng.random() > prob:
                    continue

                def at(ray, r):
                    for i, q in enumerate(ray[0]):
                        if math.dist(q, c) >= r:
                            return q, ray[1][i]
                    return None
                ha, hb = at(ra, lv * rng.uniform(.75, 1.25)), at(rb, lv * rng.uniform(.75, 1.25))
                if not (ha and hb):
                    continue
                (qa, ta), (qb, tb) = ha, hb
                ln = math.dist(qa, qb)
                if ln < .003:
                    continue
                n_ = max(2, int(ln / .009))
                nx, ny = -(qb[1] - qa[1]) / ln, (qb[0] - qa[0]) / ln
                pts, drift = [qa], 0.0
                for i in range(1, n_):
                    f = i / n_
                    drift += rng.gauss(0, .0016) + (rng.uniform(-.004, .004) if rng.random() < .15 else 0)
                    pts.append((qa[0] + (qb[0] - qa[0]) * f + nx * drift, qa[1] + (qb[1] - qa[1]) * f + ny * drift))
                pts.append(qb)
                if any(blocked(*q) for q in pts[1:-1]):
                    continue
                t = max(ta, tb)
                chords.append((pts, [t + .02 * i / n_ for i in range(n_ + 1)], k))
        crush.append((c, .014 * scale, t0))
        return rays

    rays = []
    corners = [(-1, 1), (1, 1), (1, -1), (-1, -1)]
    rng.shuffle(corners)
    for (sx_, sy_) in corners[:3]:                                    # three of the corners: the big bursts
        c = (cx + sx_ * (fx + rng.uniform(0, .006)), cy + sy_ * (fy + rng.uniform(0, .006)))
        rays += star(c, rng.randint(8, 11), 1.3, rng.uniform(0, .04))
    for side in rng.sample(range(5), 2):                              # two smaller ones along the sides
        if side < 2:
            c = (cx + (fx + .003) * (1 if side else -1), cy + rng.uniform(-.6, .6) * fy)
        elif side < 4:
            c = (cx + (fx + .003) * (1 if side == 3 else -1), cy + rng.uniform(-.6, .6) * fy)
        else:
            c = (cx + rng.uniform(-.6, .6) * fx, cy + (fy + .003) * rng.choice((-1, 1)))
        rays += star(c, rng.randint(7, 10), .9, rng.uniform(.05, .14))
    rays = [(p, t) for p, t, _a in rays]

    # ---- rasterise: crushed glass first (under), then chords, then the cracks over them
    for (c, rad_, t0) in crush:
        for _ in range(45):                                       # micro-cracks in the crushed zone
            r = abs(rng.gauss(0, rad_))
            a = rng.uniform(0, 2 * math.pi)
            a0 = (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
            if blocked(*a0):
                continue
            ang = a + rng.gauss(0, .9)
            ln = rng.uniform(.002, .009)
            b0 = (a0[0] + ln * math.cos(ang), a0[1] + ln * math.sin(ang))
            t = t0 + r / reach
            seg(a0, b0, rng.uniform(1.0, 2.2), rng.uniform(.5, 1.0), t, t, crushed=1.0)
        for _ in range(40):                                       # chips: tiny flakes of white crushed glass
            r = abs(rng.gauss(0, rad_ * .7))
            a = rng.uniform(0, 2 * math.pi)
            cc = (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
            if blocked(*cc):
                continue
            rr = rng.uniform(.001, .003)
            b = rng.uniform(0, 2 * math.pi)
            tri = [(cc[0] + rr * math.cos(b + k * 2.1 + rng.uniform(-.4, .4)), cc[1] + rr * math.sin(b + k * 2.1 + rng.uniform(-.4, .4))) for k in range(3)]
            t = t0 + r / reach
            br = rng.uniform(.55, 1.0)
            for k in range(3):
                seg(tri[k], tri[(k + 1) % 3], 1.2, br, t, t, crushed=1.0)
            seg(tri[0], ((tri[1][0] + tri[2][0]) / 2, (tri[1][1] + tri[2][1]) / 2), rr / px * 1.2, br * .8, t, t, crushed=1.0)
    for pts, times, k in chords:
        polyline(pts, times, 1.3, 1.1, .9)
    for pts, times, depth in paths:
        w0 = (2.0, 1.5, 1.2)[depth]
        polyline(pts, times, w0, max(1.0, w0 * .35), (1.0, .85, .7)[depth])

    tmax = max(max(t) for _p, t, _d in paths)
    G = np.clip(G / tmax, 0, 1)

    # ---- shards: the islands the breaks cut the pane into (half resolution), each knocked askew
    crack = R > .3
    h2, w2 = H // 2, W // 2
    cr2 = crack.reshape(h2, 2, w2, 2).any(axis=(1, 3))
    yy, xx = np.mgrid[0:h2, 0:w2]
    wx, wy = ox + (xx + .5) * 2 * px, oy + (yy + .5) * 2 * px
    no_glass = np.zeros((h2, w2), bool)
    for hx_, hy_, hfx, hfy in holes:
        no_glass |= (np.abs(wx - hx_) < hfx) & (np.abs(wy - hy_) < hfy)
    no_glass |= (wx < gx0) | (wx > gx1) | (wy < gy0) | (wy > gy1)
    free = ~(cr2 | no_glass)
    lab = np.arange(h2 * w2, dtype=np.int64).reshape(h2, w2)
    big = h2 * w2
    lab[~free] = big
    for _ in range(5000):
        old = lab
        lab = lab.copy()
        for sl_a, sl_b in (((slice(1, None), slice(None)), (slice(None, -1), slice(None))),
                           ((slice(None, -1), slice(None)), (slice(1, None), slice(None))),
                           ((slice(None), slice(1, None)), (slice(None), slice(None, -1))),
                           ((slice(None), slice(None, -1)), (slice(None), slice(1, None)))):
            both = free[sl_a] & free[sl_b]
            lab[sl_a] = np.where(both, np.minimum(lab[sl_a], lab[sl_b]), lab[sl_a])
        flat = np.append(lab.ravel(), big)
        lab = np.where(free, flat[np.minimum(lab, big)], big)
        if np.array_equal(lab, old):
            break
    ids, inv, counts = np.unique(lab.ravel(), return_inverse=True, return_counts=True)
    inv = inv.reshape(h2, w2)
    sx = np.bincount(inv.ravel(), weights=wx.ravel())
    sy = np.bincount(inv.ravel(), weights=wy.ravel())
    edge = np.zeros(len(ids), bool)                               # islands reaching the patch's border: whole pane
    for border in (inv[0], inv[-1], inv[:, 0], inv[:, -1]):
        edge[np.unique(border)] = True
    area = counts * (2 * px) ** 2
    nx = np.zeros(len(ids), np.float32)
    ny = np.zeros(len(ids), np.float32)
    nz = np.ones(len(ids), np.float32)
    ta = np.ones(len(ids), np.float32)
    shards = 0
    for k, idv in enumerate(ids):
        if idv == big or edge[k] or area[k] > .03:
            continue
        mx, my = sx[k] / counts[k], sy[k] / counts[k]
        d = dout(mx, my)
        near = 1 - min(1.0, d / .2)
        th = math.radians(rng.uniform(1.2, 3.2) * (.45 + 1.1 * near))
        ph = rng.uniform(0, 2 * math.pi)
        nx[k], ny[k], nz[k] = math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)
        ta[k] = .02 + .9 * min(1.0, d / reach / tmax)
        shards += 1
    up = lambda a: np.repeat(np.repeat(a[inv], 2, axis=0), 2, axis=1)  # noqa: E731
    TN = np.stack([up(nx) * .5 + .5, up(ny) * .5 + .5, up(nz) * .5 + .5, up(ta)], axis=-1).astype(np.float32)

    res_ = {"paths": paths, "rays": rays, "chords": chords, "tmax": tmax, "shards": shards,
            "box": (ox, oy, 2 * hx, 2 * hy), "size": (W, H)}
    if save:
        import bpy
        from pathlib import Path
        out_dir = Path(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        for name, arr in (("crack", np.stack([R, G, B, np.ones_like(R)], axis=-1)), ("tilt", TN)):
            img = bpy.data.images.new("glass_%s" % name, W, H, alpha=True)
            img.pixels.foreach_set(np.clip(arr, 0, 1).ravel())
            img.filepath_raw = str(out_dir / ("%s.png" % name))
            img.file_format = "PNG"
            img.save()
            res_[name] = img.filepath_raw
    print("CRACKS: %d paths, %d chords, %d shards, tmax %.2f" % (len(paths), len(chords), shards, tmax))
    return res_
