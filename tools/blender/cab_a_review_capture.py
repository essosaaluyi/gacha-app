"""Cabinet A: review captures + measurement / material sheets for Codex (pass 3 model).

Run on the saved scene:
  D:/blender/blender.exe -b outputs/cabinet-a-claude/ext3/variant-A/cabinet-a-claude-A.blend \
      --python tools/blender/cab_a_review_capture.py -- out=outputs/cabinet-a-claude/ext3/review res=100 samples=48
Writes captures/NN-*.png (1600x900), measurements.json/.md (sizes in CG units, 400 px = 1 unit on the display
plane; game px for parts that face the game camera) and materials.md (the shader values of every part listed).
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as w2c

ARGS = dict(a.split("=", 1) for a in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []))
OUT = Path(ARGS.get("out", "outputs/cabinet-a-claude/ext3/review")).resolve()
(OUT / "captures").mkdir(parents=True, exist_ok=True)
sc = bpy.context.scene
GAME = bpy.data.objects["Cam_Game"]

PARTS = [  # (group, label, object name prefix)
    ("Overall", "Battle aperture (screen)", "Battle aperture"),
    ("Overall", "White face (forward shell)", "Shell | porcelain front"),
    ("Overall", "Recess bevel", "Recess bevel"),
    ("Overall", "Screen bezel shoulder", "Bezel shoulder"),
    ("Table", "Table carrier", "Table carrier"),
    ("Table", "Table glass", "Table glass"),
    ("Table", "Table border", "Table border"),
    ("Table", "Front cross shaft", "Front cross shaft"),
    ("Sockets", "Socket C chrome frame", "Socket C chrome frame"),
    ("Sockets", "Socket C dark inner return", "Socket C dark inner return"),
    ("Sockets", "Outcome C card face", "Outcome C card"),
    ("Sockets", "Outcome C chrome edge", "Outcome C chrome edge"),
    ("Sockets", "Outcome C label band", "Outcome C label band"),
    ("Sockets", "Target C rim", "Target C rim"),
    ("Sockets", "Target C diffuser", "Target C diffuser"),
    ("Reader", "Card window frame (chrome)", "Card window frame | silver"),
    ("Reader", "Player card", "Player card"),
    ("Reader", "PLAYER CARD plate", "PLAYER CARD plate"),
    ("Reader", "CARD OUTLET plate", "CARD OUTLET plate"),
    ("Reader", "CARD OUTLET print", "CARD OUTLET print"),
    ("Reader", "Card outlet slot", "Card outlet slot"),
    ("DRAW", "D02 silver crown", "DRAW D02 Turned silver crown"),
    ("DRAW", "D05 cyan exit band", "DRAW D05 cyan exit band"),
    ("DRAW", "D01 glass lens", "DRAW D01 Glass lens"),
    ("DRAW", "D04 dial", "DRAW D04 Concentric dial and baffle"),
    ("DRAW", "D03 legend", "DRAW D03 legend"),
    ("DRAW", "D07 grip band", "DRAW D07 Finger grip band"),
    ("DRAW", "D08 skirt", "DRAW D08 Smooth lower skirt"),
    ("DRAW", "D10 pocket facets", "DRAW pocket | D10 chamfer facets"),
    ("DRAW", "Control frame", "Control frame | polished silver"),
    ("Under table", "Drum bearing can", "Drum bearing can"),
    ("Under table", "Pillow block L", "Pillow-block L | white"),
    ("Under table", "Centre plate", "Pillow-block centre plate | white"),
    ("Under table", "Damper L black body", "Strut_L black body"),
    ("Under table", "Damper L chrome rod", "Strut_L chrome rod"),
    ("Under table", "Wing block (channel wall)", "Wing block | porcelain"),
    ("Under table", "Under-deck back panel", "Under-deck back panel"),
    ("Wings", "Wing L shell", "Wing shell | porcelain L"),
    ("Wings", "Wing L artwork", "Wing artwork L"),
    ("Top row", "Pill QUIT", "Pill QUIT | black gloss"),
    ("Top row", "Pill R1", "Pill R1 | black gloss"),
    ("Top row", "DATA COUNTER plate", "DATA COUNTER plate"),
    ("Spotlights", "Spot TL head", "TL_SA_Head"),
    ("Spotlights", "Spot TL upper arm", "TL_SA_UpperArm"),
]


def find(prefix):
    for o in bpy.data.objects:
        if o.name.split(".")[0] == prefix or o.name == prefix:
            return o
    for o in bpy.data.objects:
        if o.name.startswith(prefix):
            return o
    return None


def mesh_points(o):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [v.co.copy() for v in me.vertices]
    ev.to_mesh_clear()
    return pts


def measure(o):
    pts = mesh_points(o)
    if not pts:
        return None
    s = o.matrix_world.to_scale()
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    size = [round((hi[i] - lo[i]) * s[i], 4) for i in range(3)]
    mw = o.matrix_world
    wpts = [mw @ p for p in pts]
    c = sum(wpts, Vector()) / len(wpts)
    px = [w2c(sc, GAME, p) for p in wpts]
    rect = None
    if all(v.z > 0 for v in px):
        xs, ys = [v.x * 1920 for v in px], [(1 - v.y) * 1080 for v in px]
        rect = [round(min(xs)), round(min(ys)), round(max(xs) - min(xs)), round(max(ys) - min(ys))]
    return {"object": o.name, "local_size_xyz": size, "world_centre": [round(v, 4) for v in c],
            "game_px_rect_xywh": rect, "material": o.active_material.name if o.active_material else None}


def hexs(rgba):
    c = [max(0.0, min(1.0, x)) for x in rgba[:3]]
    c = [12.92 * x if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055 for x in c]
    return "#%02x%02x%02x" % tuple(round(x * 255) for x in c)


def material_row(m):
    if not m or not m.node_tree:
        return None
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        return {"material": m.name, "note": "non-principled (unlit/emission shader)"}
    def val(k):
        i = b.inputs.get(k)
        return None if i is None else i.default_value
    tex = sorted({n.image.name for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image})
    linked = [i.name for i in b.inputs if i.is_linked]
    return {"material": m.name, "base": hexs(val("Base Color")), "metallic": round(val("Metallic"), 3),
            "roughness": round(val("Roughness"), 3), "coat": round(val("Coat Weight") or 0, 3),
            "transmission": round(val("Transmission Weight") or 0, 3), "ior": round(val("IOR"), 3),
            "emission": hexs(val("Emission Color")), "emission_strength": round(val("Emission Strength"), 3),
            "textures": tex, "driven_inputs": linked}


def set_overlay(on):
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = not on


def cam(name, loc, target, lens=35.0, ortho=None):
    c = bpy.data.objects.get(name) or bpy.data.objects.new(name, bpy.data.cameras.new(name))
    if c.name not in sc.collection.objects:
        sc.collection.objects.link(c)
    c.location = loc
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        c.data.type = "ORTHO"
        c.data.ortho_scale = ortho
    else:
        c.data.lens = lens
    c.data.clip_start, c.data.clip_end = .02, 80
    return c


def wpos(prefix):
    """Centre of the part as built (mesh bounds; many parts have their origin on the group origin)."""
    o = find(prefix)
    if not o:
        return Vector()
    if o.type == "MESH":
        return Vector(measure(o)["world_centre"])
    return o.matrix_world.translation.copy()


def shoot(n, name, camera, frame=1, overlay=False, res=(1600, 900)):
    sc.camera = camera
    sc.frame_set(frame)
    set_overlay(overlay)
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = int(ARGS.get("res", 100))
    sc.render.use_border = False
    sc.render.filepath = str(OUT / "captures" / ("%02d-%s.png" % (n, name)))
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)


def main():
    if sc.render.engine == "CYCLES":
        sc.cycles.samples = int(ARGS.get("samples", 48))
    rows = {}
    for group, label, prefix in PARTS:
        o = find(prefix)
        rows.setdefault(group, []).append({"label": label, **(measure(o) or {"object": prefix, "missing": True})} if o else
                                          {"label": label, "object": prefix, "missing": True})
    mats = {}
    for grp in rows.values():
        for r in grp:
            if r.get("material"):
                mats[r["material"]] = material_row(bpy.data.materials.get(r["material"]))
    tilt = bpy.data.objects["Table_Tilt_X"]
    face = bpy.data.objects.get("Face_Forward")
    seat = bpy.data.objects.get("DRAW seat")
    meta = {"units": "CG units; 400 px = 1 unit on the display plane (1920x1080 game frame)",
            "axes": "World X right, Y toward the screen (rear +), Z up. local_size_xyz is in each part's own axes.",
            "table_rest_incline_deg": round(math.degrees(tilt.rotation_euler[0]), 2),
            "table_tilt_range_deg": list(tilt.get("range_deg", [])),
            "hinge_world": [round(v, 4) for v in tilt.matrix_world.translation],
            "screen_recess_depth": face.get("recess_depth") if face else None,
            "draw_axis_lean_deg": round(-math.degrees(seat.rotation_euler[0]), 1) if seat else None,
            "blender": bpy.app.version_string, "file": bpy.data.filepath}
    (OUT / "measurements.json").write_text(json.dumps({"meta": meta, "parts": rows, "materials": mats}, indent=1), encoding="utf-8")
    md = ["# Cabinet A pass 3: measured sizes (Blender %s)" % bpy.app.version_string, "",
          "- " + meta["units"], "- " + meta["axes"],
          "- Table rest incline %s deg, tilt range %s deg, hinge %s, screen recess %s, DRAW axis lean %s deg" % (
              meta["table_rest_incline_deg"], meta["table_tilt_range_deg"], meta["hinge_world"], meta["screen_recess_depth"],
              meta["draw_axis_lean_deg"]), ""]
    for group, grp in rows.items():
        md += ["## " + group, "", "| Part | Object | Size X / Y / Z | World centre | Game px x,y,w,h | Material |", "|---|---|---|---|---|---|"]
        for r in grp:
            if r.get("missing"):
                md.append("| %s | %s | missing | | | |" % (r["label"], r["object"]))
                continue
            md.append("| %s | `%s` | %s | %s | %s | %s |" % (r["label"], r["object"], " / ".join("%.4f" % v for v in r["local_size_xyz"]),
                                                          ", ".join("%.3f" % v for v in r["world_centre"]),
                                                          r["game_px_rect_xywh"] or "-", r["material"]))
        md.append("")
    (OUT / "measurements.md").write_text("\n".join(md), encoding="utf-8")
    mm = ["# Cabinet A pass 3: materials of the measured parts", "",
          "Base and emission colours are sRGB hex. driven_inputs = inputs fed by textures or nodes (pass-2 PBR maps, graded prints).", "",
          "| Material | Base | Metal | Rough | Coat | Transm. | IOR | Emission | Strength | Textures / driven |", "|---|---|---|---|---|---|---|---|---|---|"]
    for name, r in mats.items():
        if not r:
            continue
        if "note" in r:
            mm.append("| %s | %s |||||||||" % (name, r["note"]))
            continue
        mm.append("| %s | %s | %s | %s | %s | %s | %s | %s | %s | %s |" % (
            name, r["base"], r["metallic"], r["roughness"], r["coat"], r["transmission"], r["ior"], r["emission"],
            r["emission_strength"], ", ".join(r["textures"] + r["driven_inputs"]) or "-"))
    (OUT / "materials.md").write_text("\n".join(mm), encoding="utf-8")
    print("REVIEW SHEETS written")

    if ARGS.get("shots", "1") != "1":
        return
    c0 = Vector((0, -.25, .25))
    draw, reader, outlet = wpos("DRAW D02 Turned silver crown"), wpos("Card window frame | silver"), wpos("CARD OUTLET plate")
    out = Vector((0, -.883, .469))      # display normal (toward the player)
    sock = wpos("Socket_C_Fixed")
    drum = wpos("Drum bearing L")
    spot = wpos("TL_SA_Head")
    shots = [
        ("game-view-with-hud", GAME, 1, True),
        ("game-view-model-only", GAME, 1, False),
        ("front-left-34", cam("RC_FL", (-5.2, -6.6, 2.6), c0, 40), 1, False),
        ("front-right-34", cam("RC_FR", (5.2, -6.6, 2.6), c0, 40), 1, False),
        ("side-left-ortho", cam("RC_SL", (-9, -.1, .42), (0, -.1, .42), ortho=4.9), 1, False),
        ("top-ortho", cam("RC_TOP", (0, -.15, 9), (0, -.149, 0), ortho=5.4), 1, False),
        ("front-ortho", cam("RC_FO", (0, -9, .35), (0, 0, .35), ortho=5.4), 1, False),
        ("rear-left-34", cam("RC_RL", (-4.6, 5.2, 2.4), c0, 40), 1, False),
        ("low-front-under-table", cam("RC_LOW", (0, -4.2, -.55), (0, -.45, -.5), 32), 1, False),
        ("table-sockets-top", cam("RC_TAB", wpos("Table glass") + Vector((0, -.55, 3.0)), wpos("Table glass"), 45), 1, False),
        ("socket-centre-flip-close", cam("RC_SOC", sock + Vector((.55, -1.3, 1.0)), sock, 55), 80, False),
        ("draw-close-34", cam("RC_DRAW", draw + Vector((-.9, -1.6, .55)), draw, 55), 1, False),
        ("draw-straight-on", cam("RC_DRS", draw + out * 1.5 + Vector((.05, 0, 0)), draw, 50), 1, False),
        ("reader-outlet-close", cam("RC_RD", reader + out * 2.6 + Vector((.55, 0, -.2)), reader + Vector((0, 0, -.12)), 45), 1, False),
        ("card-outlet-close", cam("RC_OUT", outlet + out * 1.1 + Vector((.35, 0, .1)), outlet, 55), 1, False),
        ("drum-damper-close", cam("RC_DRUM", drum + Vector((.95, -1.35, .25)), drum + Vector((.45, 0, .05)), 40), 1, False),
        ("spot-arm-close", cam("RC_SPOT", spot + Vector((.45, -1.1, .35)), spot, 60), 1, False),
        ("recess-corner-close", cam("RC_REC", wpos("Shell | porcelain front") + Vector((-2.3, -2.6, -.2)),
                                    Vector((-1.55, -.25, .05)), 45), 1, False),
    ]
    for i, (name, c, f, ov) in enumerate(shots, 1):
        shoot(i, name, c, f, ov, (1920, 1080) if c is GAME else (1600, 900))
    set_overlay(True)
    sc.camera = GAME
    sc.frame_set(1)
    print("REVIEW SHOTS", len(shots))


main()
