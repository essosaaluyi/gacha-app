"""Cabinet A test play: the DRAW handle as a live three.js part (owner 2026-11-28: only the protruding
handle may move, like a real handle; it is 3D, so move it in 3D rather than swapping pictures).

Writes into public/images/cabinet-a/ (versioned, immutable-cache safe):
  cabinet-a-draw-knob.<ver>.glb       the moving handle (DRAW_Press descendants), baked to world space, glTF Y-up
  cabinet-a-draw-env.<ver>.hdr        equirect environment seen from the crown, handle hidden, the ring-light tori
                                      made visible so the chrome picks up the same arcs as in Cycles
  cabinet-a-draw-rig.<ver>.json       Cam_Game projection + world matrix, the seat (press axis = seat -Z, tilt pivot
                                      at the seat origin), the DRAW crop rect, the outlet slit and the three socket
                                      card faces (for the 3D deal), all in glTF/three.js world space
The still that goes with it is cab_a_web_still.py knob=camera-off (handle invisible to the camera, its shadow kept).

  blender -b --factory-startup --python tools/blender/cab_a_web_draw3d.py -- ver=v6
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
import cab_a_draw  # noqa: E402
import cab_a_look2  # noqa: E402
import cab_a_rig as rig  # noqa: E402
import cab_a_shell as shell  # noqa: E402

CROP = (1580, 200, 1900, 500)
TO_GLTF = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))   # Blender Z-up -> glTF Y-up
HIDDEN_INSIDE = ("DRAW D09 support plate", "DRAW D09 stem")


def rows(m):
    return [[round(v, 7) for v in r] for r in m]


def knob_objects():
    press = bpy.data.objects["DRAW_Press"]
    return [o for o in press.children_recursive if o.type in {"MESH", "FONT", "CURVE"} and not o.hide_render
            and not o.name.startswith(HIDDEN_INSIDE)]


def export_glb(path):
    """Bake every handle part to a world-space mesh (parents dropped) and export only those."""
    dg = bpy.context.evaluated_depsgraph_get()
    col = bpy.data.collections.new("WEB knob export")
    bpy.context.scene.collection.children.link(col)
    baked = []
    for o in knob_objects():
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        nb = bpy.data.objects.new(o.name, me)
        col.objects.link(nb)
        baked.append(nb)
    bpy.ops.object.select_all(action="DESELECT")
    for b in baked:
        b.select_set(True)
    bpy.context.view_layer.objects.active = baked[0]
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False)
    bpy.data.collections.remove(col)
    for b in baked:
        bpy.data.objects.remove(b)
    print("Saved:", path)
    return len(baked)


def export_env(sc, path, crown):
    """Equirect from the crown in three.js orientation (centre = +X, up = +Y, u .75 = +Z in glTF space)."""
    knob = knob_objects()
    for o in knob:
        o.hide_render = True
    tori = [o for o in sc.objects if o.name.startswith("DRAW ring light rig")]
    for t in tori:
        t.visible_camera = True
    cd = bpy.data.cameras.new("WEB env")
    cd.type = "PANO"
    try:
        cd.panorama_type = "EQUIRECTANGULAR"
    except (AttributeError, TypeError):
        cd.cycles.panorama_type = "EQUIRECTANGULAR"
    cam = bpy.data.objects.new("WEB env", cd)
    sc.collection.objects.link(cam)
    # camera axes in Blender world: X_c = -Y, Y_c = +Z, Z_c = -X  (found with a three-sphere test render)
    cam.matrix_world = Matrix(((0, 0, -1, crown.x), (-1, 0, 0, crown.y), (0, 1, 0, crown.z), (0, 0, 0, 1)))
    old = (sc.camera, sc.render.resolution_x, sc.render.resolution_y, sc.render.image_settings.file_format,
           sc.render.image_settings.color_depth if hasattr(sc.render.image_settings, "color_depth") else None)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1024, 512
    sc.render.image_settings.file_format = "HDR"
    sc.render.filepath = str(path)
    vt = sc.view_settings.view_transform
    sc.view_settings.view_transform = "Standard"           # HDR is written scene-linear anyway
    bpy.ops.render.render(write_still=True)
    sc.view_settings.view_transform = vt
    sc.camera, sc.render.resolution_x, sc.render.resolution_y = old[0], old[1], old[2]
    sc.render.image_settings.file_format = old[3]
    for o in knob:
        o.hide_render = False
    for t in tori:
        t.visible_camera = False
    bpy.data.objects.remove(cam)
    print("Saved:", path)


def main():
    args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else {}
    ver = args.get("ver", "v6")
    out = cab.ROOT / "public/images/cabinet-a"
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 100)
    cab.build_cabinet("A")
    game = rig.cameras(sc)[0]
    rig.eevee_glass()
    cab_a_look2.apply(sc, args)
    if args.get("env") == "casino":
        rig.casino(sc, seen=True)            # the room shows in the environment map (owner 2026-11-30)
    cab_a_draw.set_led(True)
    rig.use_cycles(sc, int(args.get("samples", 96)))
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = True
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    seat = bpy.data.objects["DRAW seat"]
    reader = bpy.data.objects["Reader"]
    crown = bpy.data.objects["DRAW D02 Turned silver crown"].matrix_world.translation.copy()
    if args.get("envonly") == "1":
        # only the environment map (the handle and the rig unchanged)
        export_env(sc, out / ("cabinet-a-draw-env.%s.hdr" % ver), crown)
        return
    n = export_glb(out / ("cabinet-a-draw-knob.%s.glb" % ver))
    proj = game.calc_matrix_camera(dg, x=1920, y=1080, scale_x=1, scale_y=1)
    il = cab_a_draw.load_spec()["illumination"]
    rigd = {
        "frame": [1920, 1080], "crop": list(CROP),
        "projection": rows(proj),
        "cameraWorld": rows(TO_GLTF @ game.matrix_world),
        "seatWorld": rows(TO_GLTF @ seat.matrix_world),
        "stroke": .025, "tiltMaxDeg": 6.0,
        "crownWorld": [round(v, 6) for v in (TO_GLTF @ crown.to_4d()).to_3d()],
        "ledName": "DRAW | D05 cyan exit (LED)", "ledOnStrength": il["onStrength"], "ledOffStrength": il["offStrength"],
        "ledOffColor": "#13414B", "ledOnColor": il["color"],
        "view": "Khronos PBR Neutral", "parts": n,
        # card deal (test play): the outlet slit on the reader face and the three socket card faces, at rest
        "readerWorld": rows(TO_GLTF @ reader.matrix_world),
        "slot": {"center": [round(v, 6) for v in (*shell.P(179, 628), .012)], "w": round(shell.L(176), 6),
                 "h": round(shell.L(12), 6), "depth": .17},
        "sockets": [rows(TO_GLTF @ bpy.data.objects["Outcome %s card" % t].matrix_world) for t in "LCR"],
        "card": [cab.CARD_W, cab.CARD_H],
    }
    (out / ("cabinet-a-draw-rig.%s.json" % ver)).write_text(json.dumps(rigd, indent=1), encoding="utf-8")
    print("Saved:", out / ("cabinet-a-draw-rig.%s.json" % ver))
    export_env(sc, out / ("cabinet-a-draw-env.%s.hdr" % ver), crown)


main()
