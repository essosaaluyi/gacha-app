"""Cabinet A test play: the three table sockets' turn-over as live three.js parts (owner 2026-11-28: when the
hand is cleared the slot itself turns over sideways and takes the card under the table, as it was built to,
rather than the card fading out).

Writes into public/images/cabinet-a/ (versioned, immutable-cache safe):
  cabinet-a-sockets.<ver>.glb    per socket, the parts that dip and turn (Socket_<T>_Lift_Z and below, no outcome
                                 card), named "sock<T>|...", plus depth-only occluders named "occ|..." (the glass
                                 top, the socket frames and inner returns, the table border) so a turning card
                                 is hidden wherever the real table would hide it. Baked to world space at rest,
                                 glTF Y-up.
  cabinet-a-sockets.<ver>.json   per socket, the lift and flip pivots (glTF world matrices at rest), the dip
                                 (lift local -Z) and the turn axis (flip local Y, the card's long axis)
The still's matching crop with the carriers removed (the empty wells) is cab_a_web_still.py wells=1.

  blender -b --factory-startup --python tools/blender/cab_a_web_sockets.py -- ver=v1
"""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
import cab_a_look2  # noqa: E402
import cab_a_rig as rig  # noqa: E402

TO_GLTF = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))   # Blender Z-up -> glTF Y-up
OCCLUDERS = ("Table glass", "Table border")


def rows(m):
    return [[round(v, 7) for v in r] for r in m]


def moving(tag):
    lift = bpy.data.objects["Socket_%s_Lift_Z" % tag]
    return [o for o in lift.children_recursive if o.type in {"MESH", "FONT", "CURVE"} and not o.hide_render
            and not o.name.startswith("Outcome ")]


def occluders():
    out = []
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or o.hide_render:
            continue
        if o.name.startswith(OCCLUDERS) or (" chrome frame" in o.name or " dark inner return" in o.name) and o.name.startswith("Socket "):
            out.append(o)
    return out


def export_glb(path, groups):
    dg = bpy.context.evaluated_depsgraph_get()
    col = bpy.data.collections.new("WEB socket export")
    bpy.context.scene.collection.children.link(col)
    baked = []
    for prefix, objs in groups:
        for o in objs:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            me.transform(o.matrix_world)
            nb = bpy.data.objects.new("%s|%s" % (prefix, o.name), me)
            col.objects.link(nb)
            baked.append(nb)
    bpy.ops.object.select_all(action="DESELECT")
    for b in baked:
        b.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False)
    print("Saved:", path, len(baked), "parts")


def main():
    args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else {}
    ver = args.get("ver", "v1")
    out = cab.ROOT / "public/images/cabinet-a"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 100)
    cab.build_cabinet("A")
    rig.cameras(sc)
    cab_a_look2.apply(sc, args)
    bpy.context.view_layer.update()
    groups = [("sock" + t, moving(t)) for t in "LCR"] + [("occ", occluders())]
    export_glb(out / ("cabinet-a-sockets.%s.glb" % ver), groups)
    data = {"dip": cab.FLIP_DIP, "sockets": []}
    for t in "LCR":
        lift = bpy.data.objects["Socket_%s_Lift_Z" % t]
        flip = bpy.data.objects["Socket_%s_Flip_Y" % t]
        data["sockets"].append({"tag": t, "liftWorld": rows(TO_GLTF @ lift.matrix_world),
                                "flipWorld": rows(TO_GLTF @ flip.matrix_world),
                                "parts": len(moving(t))})
    data["occluders"] = [o.name for o in occluders()]
    (out / ("cabinet-a-sockets.%s.json" % ver)).write_text(json.dumps(data, indent=1), encoding="utf-8")
    print("Saved:", out / ("cabinet-a-sockets.%s.json" % ver))


main()
