"""Cabinet A test play: where the live game's parts must sit on the rendered cabinet (game px, 1920x1080).

Projects through Cam_Game at the rest pose: the three socket card faces (TL, TR, BR, BL), the player card
window, the DRAW crown, the table's LED traces (polylines, colour, the socket they serve) and the target lamps,
plus the top-row pills (already defined in game px in cab_a_shell.build_top_row).
Writes JSON for app/cabinet-a-test (or prints it with out=-).

  blender -b --factory-startup --python tools/blender/cab_a_web_layout.py -- incline=13 out=-
"""
import json
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
import cab_a_rig as rig  # noqa: E402


def px(sc, cam, p):
    v = world_to_camera_view(sc, cam, p)
    return [round(v.x * 1920, 1), round((1 - v.y) * 1080, 1)]


def quad(sc, cam, ob):
    """Plane corners on screen in TL, TR, BR, BL order."""
    pts = [px(sc, cam, ob.matrix_world @ v.co) for v in ob.data.vertices]
    pts.sort(key=lambda p: p[1])
    top, bot = sorted(pts[:2]), sorted(pts[2:])
    return top[0] + top[1] + bot[1] + bot[0]


def main():
    args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else {}
    if "incline" in args:
        cab.REST_INCLINE = math.radians(float(args["incline"]))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 100)
    cab.build_cabinet("A")
    cam = rig.cameras(sc)[0]
    bpy.context.view_layer.update()
    socks = [quad(sc, cam, bpy.data.objects["Outcome %s card" % t]) for t in "LCR"]
    impact = bpy.data.objects["Table_Impact"].matrix_world
    lane_of = {"cyan": 0, "violet": 0, "amber": 1, "green": 2}
    colours = {"cyan": "#35d8ff", "violet": "#b07bff", "amber": "#ffc354", "green": "#5fff91"}
    dg = bpy.context.evaluated_depsgraph_get()
    eye = cam.matrix_world.translation

    def ignored(ob):
        name = ob.name
        return (ob.hide_render or "glass" in name.lower() or name.startswith(("Outcome ", "Player card"))
                or any(c.name == "Preview_Overlay" for c in ob.users_collection))

    def seen(p):
        """Whether the camera sees table point p: nothing opaque in front of it (the smoked glass is seen through)."""
        d = (p - eye)
        far = d.length
        d.normalize()
        o = eye.copy()
        for _ in range(8):
            hit, loc, _n, _i, ob, _m = sc.ray_cast(dg, o, d, distance=far - (o - eye).length + 1)
            if not hit or (loc - eye).length > far - .004:
                return True
            if ob.name.startswith("Trace") or ignored(ob):
                o = loc + d * 1e-4
                continue
            return False
        return True

    def runs(route):
        """The route resampled every 5 mm, split into the runs the camera actually sees (game px)."""
        out, cur = [], []
        pts = [impact @ Vector((x, y, .002)) for x, y in route]
        for a, b in zip(pts, pts[1:]):
            n = max(1, int((b - a).length / .005))
            for k in range(n + (1 if b is pts[-1] else 0)):
                p = a.lerp(b, k / n)
                if seen(p):
                    cur.append(px(sc, cam, p))
                elif len(cur) > 1:
                    out.append(cur); cur = []
                else:
                    cur = []
        if len(cur) > 1:
            out.append(cur)
        # thin each run to its corners and ends
        def thin(r):
            keep = [r[0]]
            for i in range(1, len(r) - 1):
                ax, ay = r[i][0] - keep[-1][0], r[i][1] - keep[-1][1]
                bx, by = r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]
                if abs(ax * by - ay * bx) > 0.6 * (abs(ax) + abs(ay) + abs(bx) + abs(by)):
                    keep.append(r[i])
            keep.append(r[-1])
            return keep
        return [thin(r) for r in out]

    traces = [{
        "colour": colours[col], "socket": lane_of[col], "endNode": node,
        "points": [px(sc, cam, impact @ Vector((x, y, .002))) for x, y in route],
        "runs": runs(route),
    } for col, route, node in cab.TRACES]
    # the glass table as a plane for effects drawn on it: table (x, y) on the trace level -> game px, the
    # glass inside the border, the socket frames, and which parts of it the camera sees (5 cm grid)
    import numpy as np
    src = [(-1.1, -.95), (1.1, -.95), (1.1, -.05), (-1.1, -.05), (0, -.5)]
    dst = [px(sc, cam, impact @ Vector((x, y, .002))) for x, y in src]
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y, -u])
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y, -v])
    h = np.linalg.svd(np.array(A))[2][-1]
    h = (h / h[-1]).reshape(3, 3)
    H, F, R, d = cab.TABLE_HALF, cab.TABLE_FRONT, cab.TABLE_REAR, .052
    inner = [(-H + d + .05, F + d), (H - d - .05, F + d), (H - d, F + d + .05), (H - d, R - d - .08),
             (H - d - .08, R - d), (-H + d + .08, R - d), (-H + d, R - d - .08), (-H + d, F + d + .05)]
    step = .05
    xs = [round(-H + d + step / 2 + i * step, 3) for i in range(int((2 * (H - d)) / step))]
    ys = [round(F + d + step / 2 + j * step, 3) for j in range(round((R - F - 2 * d) / step))]
    seen_grid = ["".join("1" if seen(impact @ Vector((x, y, .002))) else "0" for x in xs) for y in ys]
    table = {
        "H": [[round(float(v), 6) for v in row] for row in h],
        "inner": [[round(x, 3), round(y, 3)] for x, y in inner],
        "sockets": [[x - cab.FRAME_X, cab.BAY_Y - cab.FRAME_Y, x + cab.FRAME_X, cab.BAY_Y + cab.FRAME_Y] for x in cab.BAY_X],
        "grid": {"x0": xs[0] - step / 2, "y0": ys[0] - step / 2, "step": step, "rows": seen_grid},
    }
    # the table's frame (polished gunmetal border): its outer and inner top edges, as the runs the camera sees,
    # for the cabinet's always-on running light (owner 2026-11-28: around the table frame and the screen edge)
    def loop_runs(outline, z):
        pts = [impact @ Vector((x, y, z)) for x, y in outline] + [impact @ Vector((outline[0][0], outline[0][1], z))]
        out, cur = [], []
        for a2, b2 in zip(pts, pts[1:]):
            n = max(1, int((b2 - a2).length / .005))
            for k in range(n):
                q = a2.lerp(b2, k / n)
                v = px(sc, cam, q)
                if seen(q + Vector((0, 0, .004))) and -2 < v[0] < 1922 and -2 < v[1] < 1082:
                    cur.append(v)
                elif len(cur) > 1:
                    out.append(cur); cur = []
                else:
                    cur = []
        if len(cur) > 1:
            out.append(cur)
        return [r[::3] + ([r[-1]] if (len(r) - 1) % 3 else []) for r in out]      # every third sample is plenty
    frame = {
        "tableOuter": loop_runs(cab.TABLE_OUTLINE, .040),
        "tableInner": loop_runs(inner, .040),
    }
    targets = []
    for t in "LCR":
        bar = bpy.data.objects["Target_%s" % t].matrix_world
        targets.append([px(sc, cam, bar @ Vector((x, y, .036))) for x, y in ((-.080, .0065), (.080, .0065), (.080, -.0065), (-.080, -.0065))])
    out = {
        "incline_deg": round(math.degrees(cab.REST_INCLINE), 2),
        "sockets": socks,
        "socket_aspect_h_over_w": [round((q[7] - q[1]) / ((q[2] - q[0] + q[4] - q[6]) / 2), 3) for q in socks],
        "traces": traces,
        "table": table,
        "frame": frame,
        "targets": targets,
        "player_card": quad(sc, cam, bpy.data.objects["Player card"]),
        "draw_crown": px(sc, cam, bpy.data.objects["DRAW D02 Turned silver crown"].matrix_world.translation),
        "pills": {n: [x, y, w, h] for n, x, y, w, h in (
            ("QUIT", 191, 42, 172, 44), ("TOTAL", 406, 43, 198, 52), ("R1", 705, 47, 74, 36), ("R2", 840, 46, 80, 38),
            ("R3", 975, 46, 80, 38), ("R4", 1110, 46, 80, 38), ("R5", 1243, 46, 80, 38), ("EXTRA", 1377, 46, 82, 38),
            ("COUNTER", 1592, 43, 151, 50))},
    }
    text = json.dumps(out, indent=1)
    if args.get("out", "-") == "-":
        print("LAYOUT " + json.dumps(out))
    else:
        Path(args["out"]).write_text(text, encoding="utf-8")
        print("LAYOUT written", args["out"])


main()
