# Fits the Cabinet A game camera and the resting pose of the card table to the approved v11 image.
# The screen aperture must land exactly on (330,88) 1250x618 in a 1920x1080 frame, so the display
# plane is kept parallel to the sensor (a plane parallel to the sensor projects without keystone,
# perspective or not) and the camera may use lens shift. The table's rest incline, its position in
# front of the display and the camera pitch/distance are solved from v11 landmarks (game pixels,
# read on a 50 px grid; v11 is a generated picture, so the residual says how far it is from a
# physically possible view).
# Run:  "<Blender>/5.0/python/bin/python.exe" tools/blender/cab_a_fit_view.py
import math
import numpy as np

PX_PER_UNIT = 400.0                      # display plane scale (1250 px aperture = 3.125 units)
AP_CX, AP_CY = 330 + 625, 88 + 309       # aperture centre in game px

# Table (deck-local: x right, u = distance from the front edge toward the screen, along the surface)
BAY_X = (-0.75, 0.0, 0.75)
BAY_U = 0.416                            # socket centre from the table's front edge
FRAME_HX, FRAME_HU = 0.295, 0.303        # outer socket frame half sizes
TABLE_HX_FRONT, TABLE_HX_REAR, TABLE_U = 1.176, 1.10, 0.892

# v11 landmarks in game px (v11 scaled to 1920x1080)
LM = []
for bx, cx in zip(BAY_X, (662, 959, 1260)):
    LM += [((bx - FRAME_HX, BAY_U + FRAME_HU), (cx - 120, 740)), ((bx + FRAME_HX, BAY_U + FRAME_HU), (cx + 120, 740)),
           ((bx - FRAME_HX, BAY_U - FRAME_HU), (cx - 131, 930)), ((bx + FRAME_HX, BAY_U - FRAME_HU), (cx + 131, 930))]
LM += [((0.0, TABLE_U), (959, 715)), ((0.0, 0.0), (959, 955))]
P_LOCAL = np.array([p for p, _ in LM], float)
TARGET = np.array([q for _, q in LM], float)


def project(q, pts=P_LOCAL):
    pitch, incline, dist, fy, fz = q          # pitch: view below horizontal; incline: table rises toward screen
    # Display centre S at origin. Display normal (toward the viewer) n = (0, -cos(p), sin(p)) rotated:
    n = np.array([0.0, -math.sin(pitch), math.cos(pitch)])  # display leans back by (90-pitch) deg
    n = np.array([0.0, -math.cos(pitch), math.sin(pitch)])
    cam = n * dist
    fwd = -n
    up = np.array([0.0, math.sin(pitch), math.cos(pitch)])
    right = np.array([1.0, 0.0, 0.0])
    f = PX_PER_UNIT * dist
    # table front edge at (0, fy, fz) relative to the display centre, rising toward +Y by `incline`
    along = np.array([0.0, math.cos(incline), math.sin(incline)])
    world = np.array([[x, 0, 0] for x, _ in pts]) + np.outer(pts[:, 1], along) + np.array([0.0, fy, fz])
    d = world - cam
    z = d @ fwd
    return np.stack([AP_CX + f * (d @ right) / z, AP_CY - f * (d @ up) / z], 1)


def residual(q):
    return (project(q) - TARGET).ravel()


best = None
for pitch in (25, 32, 40, 48):
    for inc in (0, 10, 20, 30):
        for dist in (3.0, 5.0, 8.0, 14.0):
            q = np.array([math.radians(pitch), math.radians(inc), dist, -1.0, -1.0])
            lam = 1e-2
            for _ in range(600):
                r = residual(q)
                J = np.zeros((r.size, q.size))
                for i in range(q.size):
                    dq = np.zeros_like(q)
                    dq[i] = 1e-6 * max(1.0, abs(q[i]))
                    J[:, i] = (residual(q + dq) - r) / dq[i]
                A = J.T @ J
                try:
                    step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
                except np.linalg.LinAlgError:
                    break
                if np.all(np.isfinite(step)) and (residual(q + step) ** 2).sum() < (r ** 2).sum():
                    q, lam = q + step, lam * 0.5
                else:
                    lam *= 4
            e = math.sqrt((residual(q) ** 2).mean())
            ok = 0.5 < q[2] < 40 and 0 <= q[0] < math.radians(80) and -0.2 < q[1] < math.radians(45)
            if ok and (best is None or e < best[0]):
                best = (e, q)
e, q = best
print("rms px %.2f  max %.1f" % (e, np.abs(residual(q)).max()))
print("pitch %.2f deg (display leans %.2f deg from horizontal)  table incline %.2f deg" % (
    math.degrees(q[0]), 90 - math.degrees(q[0]), math.degrees(q[1])))
print("camera distance to display %.3f  focal px %.1f  hfov %.2f deg" % (
    q[2], PX_PER_UNIT * q[2], 2 * math.degrees(math.atan(960 / (PX_PER_UNIT * q[2])))))
print("table front edge rel. display centre: y %.4f z %.4f" % (q[3], q[4]))
print("residuals:", np.round(residual(q).reshape(-1, 2), 1).tolist())

# Same fit with the camera distance fixed (milder perspective), to see the cost of each choice.
for fixed in (4.0, 6.0, 9.0):
    def res2(q3):
        return residual(np.array([q3[0], q3[1], fixed, q3[2], q3[3]]))
    q3 = np.array([q[0], q[1], q[3], q[4]])
    lam = 1e-2
    for _ in range(600):
        r = res2(q3)
        J = np.zeros((r.size, q3.size))
        for i in range(q3.size):
            dq = np.zeros_like(q3)
            dq[i] = 1e-6 * max(1.0, abs(q3[i]))
            J[:, i] = (res2(q3 + dq) - r) / dq[i]
        A = J.T @ J
        step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
        if (res2(q3 + step) ** 2).sum() < (r ** 2).sum():
            q3, lam = q3 + step, lam * 0.5
        else:
            lam *= 4
    print("dist %.1f: rms %.2f  pitch %.2f  incline %.2f  front y %.3f z %.3f" % (
        fixed, math.sqrt((res2(q3) ** 2).mean()), math.degrees(q3[0]), math.degrees(q3[1]), q3[2], q3[3]))

# Display lean fixed to the proxy's 28 deg camera pitch (upper fascia reused), distance 9.
def res3(q2, pitch=math.radians(28), dist=9.0):
    return residual(np.array([pitch, q2[0], dist, q2[1], q2[2]]))
q2 = np.array([math.radians(10), -1.0, -0.95])
lam = 1e-2
for _ in range(600):
    r = res3(q2)
    J = np.zeros((r.size, q2.size))
    for i in range(q2.size):
        dq = np.zeros_like(q2)
        dq[i] = 1e-6
        J[:, i] = (res3(q2 + dq) - r) / dq[i]
    A = J.T @ J
    step = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -(J.T @ r))
    if (res3(q2 + step) ** 2).sum() < (r ** 2).sum():
        q2, lam = q2 + step, lam * 0.5
    else:
        lam *= 4
print("PITCH28 dist 9: rms %.2f  incline %.2f  front y %.4f z %.4f" % (
    math.sqrt((res3(q2) ** 2).mean()), math.degrees(q2[0]), q2[1], q2[2]))
print("PITCH28 residuals:", np.round(res3(q2).reshape(-1, 2), 1).tolist())
