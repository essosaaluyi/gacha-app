# Fits a pinhole camera (position, yaw/pitch/roll, focal length) to the approved concept image
# design-ref/lower-deck/lower-deck-unified-concept.v1.png (1536x1024) from hand-read pixel points.
# Run with Blender's bundled Python (numpy):  python.exe tools/blender/lower_deck_fit_camera.py
# The concept is a generated picture, so its bays are not exactly the spec's proportions; the fit
# gives the closest real camera, and the residual tells how far apart the two are.
import math
import numpy as np

W, H = 1536, 1024
BAY_X, BAY_Y, HX, HY, Z = (-0.7215, 0.0, 0.7215), -0.6058, 0.2596, 0.258, 0.009

# Outer corner of each socket frame: (3D point, pixel in the concept), read on a 50px grid.
POINTS = []
pix = {
    -0.7215: [(510, 355), (663, 353), (500, 561), (680, 559)],
    0.0: [(705, 353), (850, 350), (729, 553), (898, 551)],
    0.7215: [(893, 350), (1043, 349), (950, 550), (1110, 547)],
}
for bx in BAY_X:
    corners3 = [(bx - HX, BAY_Y + HY), (bx + HX, BAY_Y + HY), (bx - HX, BAY_Y - HY), (bx + HX, BAY_Y - HY)]
    for (x, y), p in zip(corners3, pix[bx]):
        POINTS.append(((x, y, Z), p))
P3 = np.array([p for p, _ in POINTS], float)
P2 = np.array([q for _, q in POINTS], float)

def rot(yaw, pitch, roll):
    """World->camera rotation for a camera looking along +Y tilted down by pitch (Blender axes)."""
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Rz = np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    Ry = np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]])
    return Rz @ Rx @ Ry  # camera axes in world: x right, y forward, z up

def project(params):
    x, y, z, yaw, pitch, roll, f = params
    R = rot(yaw, pitch, roll)
    d = (P3 - np.array([x, y, z])) @ R          # coordinates in camera axes
    u = W / 2 + f * d[:, 0] / d[:, 1]
    v = H / 2 - f * d[:, 2] / d[:, 1]
    return np.stack([u, v], 1)

def residual(params):
    return (project(params) - P2).ravel()

def fit(p0):
    p = np.array(p0, float)
    lam = 1e-2
    for _ in range(400):
        r = residual(p)
        J = np.zeros((r.size, p.size))
        for i in range(p.size):
            dp = np.zeros_like(p)
            dp[i] = 1e-6 * max(1.0, abs(p[i]))
            J[:, i] = (residual(p + dp) - r) / dp[i]
        A = J.T @ J
        g = J.T @ r
        step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -g)
        if (residual(p + step) ** 2).sum() < (r ** 2).sum():
            p, lam = p + step, lam * 0.5
        else:
            lam *= 4
    return p

best = None
for dist in (2.5, 4.0, 6.0):
    for f in (900, 1500, 2500):
        pitch = -math.radians(50)
        p0 = [0, BAY_Y - dist * math.cos(-pitch), dist * math.sin(-pitch), 0, pitch, 0, f]
        p = fit(p0)
        err = math.sqrt((residual(p) ** 2).mean())
        if best is None or err < best[0]:
            best = (err, p)
err, p = best
x, y, z, yaw, pitch, roll, f = p
fov_y = 2 * math.degrees(math.atan(H / 2 / f))
lens36 = f * 36 / W  # Blender lens with a 36mm horizontal sensor
print("rms px %.1f" % err)
print("location %.4f %.4f %.4f" % (x, y, z))
print("yaw %.2f pitch %.2f roll %.2f deg" % tuple(math.degrees(a) for a in (yaw, pitch, roll)))
print("focal px %.1f  vertical fov %.2f deg  lens(36mm sensor) %.1f mm" % (f, fov_y, lens36))
print("residuals:", np.round(residual(p).reshape(-1, 2), 1).tolist())

# The concept is a straight-on, left/right-symmetric view: fix x = yaw = roll = 0 and fit the rest.
def residual_sym(q):
    y, z, pitch, f = q
    return residual([0.0, y, z, 0.0, pitch, 0.0, f])

def fit_sym(q0):
    q = np.array(q0, float)
    lam = 1e-2
    for _ in range(600):
        r = residual_sym(q)
        J = np.zeros((r.size, q.size))
        for i in range(q.size):
            dq = np.zeros_like(q)
            dq[i] = 1e-6 * max(1.0, abs(q[i]))
            J[:, i] = (residual_sym(q + dq) - r) / dq[i]
        A = J.T @ J
        step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
        if (residual_sym(q + step) ** 2).sum() < (r ** 2).sum():
            q, lam = q + step, lam * 0.5
        else:
            lam *= 4
    return q

best = None
for dist in (2.0, 3.0, 4.5, 7.0):
    for el in (40, 55, 70):
        for f in (800, 1300, 2200):
            pitch = -math.radians(el)
            q = fit_sym([BAY_Y - dist * math.cos(-pitch), dist * math.sin(-pitch), pitch, f])
            e = math.sqrt((residual_sym(q) ** 2).mean())
            if q[3] > 0 and q[1] > 0 and (best is None or e < best[0]):
                best = (e, q)
e, q = best
y, z, pitch, f = q
print("SYM rms px %.1f" % e)
print("SYM location 0 %.4f %.4f  pitch %.2f deg (Blender rot X %.2f)" % (y, z, math.degrees(pitch), 90 + math.degrees(pitch)))
print("SYM focal px %.1f  vertical fov %.2f deg  lens(36mm sensor, %dpx wide) %.1f mm" % (f, 2 * math.degrees(math.atan(H / 2 / f)), W, f * 36 / W))
print("SYM residuals:", np.round(residual_sym(q).reshape(-1, 2), 1).tolist())

# The generated concept also draws the bays closer together and deeper than the spec. Let the bay
# spacing and depth float (width fixed to the spec) so they do not bend the camera.
def points_for(spacing, hy):
    pts = []
    for k, bx_spec in enumerate(BAY_X):
        bx = (k - 1) * spacing
        for x, y in ((bx - HX, BAY_Y + hy), (bx + HX, BAY_Y + hy), (bx - HX, BAY_Y - hy), (bx + HX, BAY_Y - hy)):
            pts.append((x, y, Z))
    return np.array(pts, float)

def residual_geo(q):
    global P3
    y, z, pitch, f, cx, spacing, hy = q
    P3 = points_for(spacing, hy)
    return residual([cx, y, z, 0.0, pitch, 0.0, f])

def fit_geo(q0):
    q = np.array(q0, float)
    lam = 1e-2
    for _ in range(800):
        r = residual_geo(q)
        J = np.zeros((r.size, q.size))
        for i in range(q.size):
            dq = np.zeros_like(q)
            dq[i] = 1e-6 * max(1.0, abs(q[i]))
            J[:, i] = (residual_geo(q + dq) - r) / dq[i]
        A = J.T @ J
        step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
        if (residual_geo(q + step) ** 2).sum() < (r ** 2).sum():
            q, lam = q + step, lam * 0.5
        else:
            lam *= 4
    return q

best = None
for dist in (2.0, 3.0, 4.5, 7.0, 10.0):
    for el in (35, 50, 65):
        for f in (900, 1500, 2500, 4000):
            pitch = -math.radians(el)
            q = fit_geo([BAY_Y - dist * math.cos(-pitch), dist * math.sin(-pitch), pitch, f, 0.0, 0.7215, 0.258])
            e = math.sqrt((residual_geo(q) ** 2).mean())
            if q[3] > 300 and q[1] > 0.3 and 0.4 < q[5] < 1.0 and 0.1 < q[6] < 0.5 and (best is None or e < best[0]):
                best = (e, q)
e, q = best
y, z, pitch, f, cx, spacing, hy = q
print("GEO rms px %.2f" % e)
print("GEO camera x %.4f y %.4f z %.4f  pitch %.2f deg (Blender rot X %.2f)" % (cx, y, z, math.degrees(pitch), 90 + math.degrees(pitch)))
print("GEO focal px %.1f  vertical fov %.2f deg  lens(36mm sensor) %.1f mm" % (f, 2 * math.degrees(math.atan(H / 2 / f)), f * 36 / W))
print("GEO concept bay spacing %.4f (spec 0.7215)  bay half depth %.4f (spec 0.258)" % (spacing, hy))
print("GEO residuals:", np.round(residual_geo(q).reshape(-1, 2), 1).tolist())

# With lens shift (Blender shift_x / shift_y), the spec geometry can reach the concept's deep look.
P3 = points_for(0.7215, 0.258)
def project_shift(q):
    x, y, z, pitch, f, sx, sy = q
    fwd = np.array([0, math.cos(pitch), math.sin(pitch)])
    up = np.array([0, -math.sin(pitch), math.cos(pitch)])
    d = P3 - np.array([x, y, z])
    zz = d @ fwd
    return np.stack([W / 2 + f * d[:, 0] / zz - sx, H / 2 - f * (d @ up) / zz - sy], 1)
def res_shift(q):
    return (project_shift(q) - P2).ravel()
best = None
for dist in (1.5, 2.5, 4.0, 6.0):
    for el in (20, 45, 70, 89):
        for f0 in (800, 1500, 2500):
            pitch = -math.radians(el)
            q = np.array([0.0, -0.6 - dist * math.cos(-pitch), dist * math.sin(-pitch), pitch, f0, 0.0, 0.0])
            lam = 1e-2
            for _ in range(600):
                r = res_shift(q)
                J = np.zeros((r.size, q.size))
                for i in range(q.size):
                    dq = np.zeros_like(q)
                    dq[i] = 1e-6 * max(1.0, abs(q[i]))
                    J[:, i] = (res_shift(q + dq) - r) / dq[i]
                A = J.T @ J
                try:
                    step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
                except np.linalg.LinAlgError:
                    break
                if np.all(np.isfinite(step)) and (res_shift(q + step) ** 2).sum() < (r ** 2).sum():
                    q, lam = q + step, lam * 0.5
                else:
                    lam *= 4
            e = math.sqrt((res_shift(q) ** 2).mean())
            if q[4] > 200 and q[2] > 0.3 and (best is None or e < best[0]):
                best = (e, q)
e, q = best
x, y, z, pitch, f, sx, sy = q
print("SH rms px %.2f" % e)
print("SH location (%.4f, %.4f, %.4f) rot X %.3f  focal px %.1f  shift_x %.4f shift_y %.4f (of width)" % (x, y, z, 90 + math.degrees(pitch), f, sx / W, sy / W))
