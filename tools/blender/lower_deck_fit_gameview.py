# The game shows the table art through `.bcab-table-space { transform: matrix(1,0,0,1.78632,0,-82.56) }`
# (measured in the live page), i.e. the 1120x420 projection is stretched 1.786x vertically about the
# box centre (y = 175). This finds the real camera whose plain projection lands the table where the
# player actually sees it, so a Blender render can be compared with the game without a 2D stretch.
# Run:  <Blender>/5.0/python/bin/python.exe tools/blender/lower_deck_fit_gameview.py
import math
import numpy as np

SY, TY = 1.78632, -82.5637            # CSS matrix d and f
BOX_CY = 175.0                         # transform origin (350px box centre)
FRAME_W, FRAME_H, FRAME_TOP = 1920, 760, -230.0  # output frame in deck px; top relative to the box top

# Spec camera (Three) converted to Blender: location (0, -2.3988, 1.8549), looks down 48.849 deg.
def spec_project(P):
    pitch = math.radians(-48.849)
    fwd = np.array([0, math.cos(pitch), math.sin(pitch)])
    up = np.array([0, -math.sin(pitch), math.cos(pitch)])
    right = np.array([1, 0, 0])
    f = 210 / math.tan(math.radians(22.3608 / 2))
    d = P - np.array([0, -2.3988, 1.8549])
    z = d @ fwd
    return np.stack([560 + f * (d @ right) / z, 210 - f * (d @ up) / z], 1)

# Points on the table top: outline and the three bay frames.
OUT = [(-1.0573, -0.1441), (-1.1646, -0.8912), (-1.1041, -0.9199), (1.1041, -0.9199),
       (1.1646, -0.8912), (1.0573, -0.1441), (0.9755, -0.0844), (-0.9755, -0.0844)]
pts = [(x, y, 0.010) for x, y in OUT]
for bx in (-0.7215, 0, 0.7215):
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts.append((bx + sx * 0.2596, -0.6058 + sy * 0.258, 0.009))
# Lower parts (shaft line, bearing tops) so the fit keeps the front drop plausible too.
for x in (-0.821, 0.821):
    pts.append((x, -1.039, -0.160))
P = np.array(pts, float)
art = spec_project(P)
target = np.stack([art[:, 0] + 400, BOX_CY + SY * (art[:, 1] - BOX_CY) + TY - FRAME_TOP], 1)

def project(q, P=P):
    y, z, pitch, f, shift = q
    fwd = np.array([0, math.cos(pitch), math.sin(pitch)])
    up = np.array([0, -math.sin(pitch), math.cos(pitch)])
    d = P - np.array([0, y, z])
    zz = d @ fwd
    return np.stack([FRAME_W / 2 + f * d[:, 0] / zz, FRAME_H / 2 - f * (d @ up) / zz - shift], 1)

def res(q):
    return (project(q) - target).ravel()

best = None
for dist in (1.2, 1.6, 2.2, 3.0, 4.0):
    for el in (55, 65, 75, 85):
        for f in (600, 900, 1400):
            pitch = -math.radians(el)
            q = np.array([-0.55 - dist * math.cos(-pitch), dist * math.sin(-pitch), pitch, f, 0.0])
            lam = 1e-2
            for _ in range(500):
                r = res(q)
                J = np.zeros((r.size, q.size))
                for i in range(q.size):
                    dq = np.zeros_like(q)
                    dq[i] = 1e-6 * max(1.0, abs(q[i]))
                    J[:, i] = (res(q + dq) - r) / dq[i]
                A = J.T @ J
                try:
                    step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
                except np.linalg.LinAlgError:
                    break
                if np.all(np.isfinite(step)) and (res(q + step) ** 2).sum() < (r ** 2).sum():
                    q, lam = q + step, lam * 0.5
                else:
                    lam *= 4
            e = math.sqrt((res(q) ** 2).mean())
            if q[3] > 100 and q[1] > 0.2 and (best is None or e < best[0]):
                best = (e, q)
e, q = best
y, z, pitch, f, shift = q
print("GV rms px %.2f  max %.1f" % (e, np.abs(res(q)).max()))
print("GV location (0, %.4f, %.4f)  rot X %.3f deg  pitch %.2f" % (y, z, 90 + math.degrees(pitch), math.degrees(pitch)))
print("GV focal px %.1f  vertical fov %.3f deg  shift_y px %.1f (Blender shift_y %.4f of width)" % (
    f, 2 * math.degrees(math.atan(FRAME_H / 2 / f)), shift, shift / FRAME_W))
print("GV target y range %.0f..%.0f" % (target[:, 1].min(), target[:, 1].max()))
print("GV worst points:", np.round(np.abs(res(q)).reshape(-1, 2).max(1), 1).tolist())

# Without lens shift (a plain camera aimed at the table): how close can it get?
def res0(q3):
    return res([*q3, 0.0])
best0 = None
for dist in (1.0, 1.4, 2.0, 3.0, 4.5):
    for el in (60, 70, 80, 88):
        for f0 in (500, 800, 1200, 1800):
            pitch = -math.radians(el)
            q = np.array([-0.55 - dist * math.cos(-pitch), dist * math.sin(-pitch), pitch, f0])
            lam = 1e-2
            for _ in range(500):
                r = res0(q)
                J = np.zeros((r.size, q.size))
                for i in range(q.size):
                    dq = np.zeros_like(q)
                    dq[i] = 1e-6 * max(1.0, abs(q[i]))
                    J[:, i] = (res0(q + dq) - r) / dq[i]
                A = J.T @ J
                try:
                    step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
                except np.linalg.LinAlgError:
                    break
                if np.all(np.isfinite(step)) and (res0(q + step) ** 2).sum() < (r ** 2).sum():
                    q, lam = q + step, lam * 0.5
                else:
                    lam *= 4
            e = math.sqrt((res0(q) ** 2).mean())
            if q[3] > 100 and q[1] > 0.2 and (best0 is None or e < best0[0]):
                best0 = (e, q)
e, q = best0
print("NS rms px %.2f  max %.1f" % (e, np.abs(res0(q)).max()))
print("NS location (0, %.4f, %.4f)  rot X %.3f deg  focal px %.1f  vfov %.3f" % (q[0], q[1], 90 + math.degrees(q[2]), q[3], 2 * math.degrees(math.atan(FRAME_H / 2 / q[3]))))
print("NS worst points:", np.round(np.abs(res0(q)).reshape(-1, 2).max(1), 1).tolist())
