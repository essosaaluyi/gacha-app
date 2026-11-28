"""Cabinet A pass 3: the existing spotlight arm (tools/blender/spotlight_arm_build.py) at the four screen corners.

Owner (2026-11-27): reuse the spotlight that was already made. The fixture is built by its own script, copied
four times and laid out with the battle preview's solver (spotlight_arm_battle_preview._layout / _aim), so the
heads sit where the owner's mockup v6 put them and each arm comes out of the recess wall at the corner.

Frames: the preview works in a world where 1 unit = 1000 px, X right, Z up, -Y toward the viewer, model scale
0.42 (420 px per metre). The cabinet fascia is x right, y up, z toward the viewer, 400 px per unit, so the same
fixture is scaled 1.05 and the preview's (X, Y, Z) axes map to the fascia's (x, -z, y).
"""
import math

import bpy
from mathutils import Matrix, Vector

import cab_a_shell as shell
import spotlight_arm_build as sab
import spotlight_arm_battle_preview as sap

SCALE = sap.SCALE * 1000 / 400          # 1.05 cabinet units per metre: the same px size as the preview
SEAMS = (308, 1602)                     # recess wall (bevel outline) at the screen's left / right, game px
PREVIEW_TO_FASCIA = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))    # (X, Y, Z) -> (x, y, z) = (X, Z, -Y)


def _root_local(side, top_, root_px, depth):
    z = Vector((side, 0, 0))
    x = Vector((0, 0, top_))
    y = z.cross(x)
    rot = PREVIEW_TO_FASCIA @ Matrix((x, y, z)).transposed()
    px, py = shell.P(*root_px)
    return Matrix.Translation((px, py, depth)) @ rot.to_4x4() @ Matrix.Scale(SCALE, 4)


def build_spot_arms(fascia, depth):
    """Four fixtures in their deployed, aimed pose. Box, lids, turret and lower arm stay inside the wall
    (spec chapter 5: only the upper arm and the head come out of the frame)."""
    sc = bpy.context.scene
    sab.sa_build()
    ns = vars(sab)
    sap.SEAM_L, sap.SEAM_R = SEAMS
    report = {}
    for prefix, (side, top, head_px) in sap.CORNERS.items():
        coll, objs = sap._copy_fixture(sc, prefix)
        coll.name = "Spot_%s" % prefix
        root_px, arm, checks = sap._layout(ns, side, -top, head_px)
        root = objs["SA_Root"]
        root.parent = fascia
        root.matrix_parent_inverse = Matrix.Identity(4)
        root.matrix_basis = _root_local(side, -top, root_px, depth)
        deployed = dict(ns["SA_POSES"]["extended"], **arm)
        sap._apply(ns, objs, deployed)
        bpy.context.view_layer.update()
        ax, ay = shell.P(*sap.AIM[prefix])
        target = fascia.matrix_world @ Vector((ax, ay, -sap.AIM_DEPTH * 1000 / 400))
        yoke, head, err = sap._aim(ns, objs, deployed, target)
        deployed.update(yoke=yoke, head=head)
        sap._apply(ns, objs, deployed)
        for n in ("SA_Box", "SA_FlapA", "SA_FlapB", "SA_Turret", "SA_LowerArm"):   # inside the wall
            objs[n].hide_render = True
            objs[n].hide_viewport = True
        for o in objs.values():
            o["spot_arm"] = prefix
        report[prefix] = {"aim_err_deg": round(err, 1), "root_px": [round(v, 1) for v in root_px], **checks}
    src = bpy.data.collections["SpotlightArm"]
    for o in list(src.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(src)
    bpy.context.view_layer.update()
    print("SPOT ARMS", report)
    return report
