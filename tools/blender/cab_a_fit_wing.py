"""Fit the wing light-box to the v11 outline in the game camera (pass 2).

v11 landmarks (1920x1080 game frame, measured from the approved v11 scaled 1669->1920) for the LEFT wing:
  rear top edge (outer, inner), nose line (outer, inner), front face bottom (outer, inner).
Parameters: outer x, inner x, top-face depth, nose y/z offset, front-face bottom z.
Prints the fitted parameters and the residual in px. Run:
  blender -b --factory-startup --python tools/blender/cab_a_fit_wing.py
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_rig as rig  # noqa: E402

TARGET = {  # px in the 1920x1080 game frame
    "rear_out": (80, 727), "rear_in": (460, 733),
    "nose_out": (27, 927), "nose_in": (440, 927),
    "foot_out": (40, 1040), "foot_in": (427, 1040),
}


def points(p):
    x_out, x_in, y_rear, y_nose, z_top, z_foot = p
    return {
        "rear_out": (x_out, y_rear, z_top), "rear_in": (x_in, y_rear, z_top),
        "nose_out": (x_out, y_nose, z_top - .07), "nose_in": (x_in, y_nose, z_top - .07),
        "foot_out": (x_out, y_nose - .04, z_foot), "foot_in": (x_in, y_nose - .04, z_foot),
    }


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 25)
    game = rig.cameras(sc)[0]
    bpy.context.view_layer.update()

    def proj(p):
        out = []
        for k, w in points(p).items():
            v = world_to_camera_view(sc, game, Vector(w))
            out += [v.x * 1920 - TARGET[k][0], (1 - v.y) * 1080 - TARGET[k][1]]
        return np.array(out)

    # current proxy wing (left): outer -2.415, inner -1.237, rear .014, nose -1.203, top .066, foot -.285
    p = np.array([-2.415, -1.237, .014, -1.203, .066, -.285])
    print("WINGFIT current residual px", np.round(proj(p), 1).tolist())
    for it in range(30):
        r = proj(p)
        J = np.zeros((len(r), len(p)))
        for j in range(len(p)):
            d = np.zeros(len(p))
            d[j] = 1e-4
            J[:, j] = (proj(p + d) - r) / 1e-4
        # damped step; keep the rear edge where the proxy has it (fixed housing), solve the rest
        J[:, 2] = 0
        step = np.linalg.lstsq(J.T @ J + 1e-3 * np.eye(len(p)), -J.T @ r, rcond=None)[0]
        p = p + step
    r = proj(p)
    print("WINGFIT params", np.round(p, 4).tolist())
    print("WINGFIT residual px", np.round(r, 1).tolist(), "rms", round(float(np.sqrt((r ** 2).mean())), 2))


main()
