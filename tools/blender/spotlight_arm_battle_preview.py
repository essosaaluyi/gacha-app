# Battle-screen preview of the spotlight arms (docs/spotlight-arm-3d-spec.md, chapters 5-6).
# Run inside Blender after spotlight_arm_build.py (namespace `sa` in bpy.app.driver_namespace):
#   exec(open(r"<repo>/tools/blender/spotlight_arm_battle_preview.py").read())
#   sap_build(r"<still.png>")       # scene SA_BattlePreview: screen still + four animated fixtures
#   sap_audit()                     # pass-through check over every frame
# The still is a 1920x1080 capture (capture_battle_still.mjs). World units: 1 = 1000 px, the screen
# lies in the XZ plane facing an orthographic camera at -Y. The side panels (left of SEAM_L, right of
# SEAM_R) are drawn again in front of the fixtures, so each arm grows out of the frame from nothing.
# Placement follows the owner reference (mockup v6, measured on a 20 px grid, 2026-11-23): the head
# hangs just inside each corner of the battle viewport, the arm comes out of the frame at the corner
# and runs along the top or bottom frame edge. The lower arm stays hidden inside the frame; only the
# upper arm and the head come out. Beams are flat additive cones, as the game draws them.

import math
import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SCENE = "SA_BattlePreview"
PX = 0.001
IMG_W, IMG_H = 1920, 1080
VIEW = dict(left=337, right=1573, top=95, bottom=698)   # battle viewport inside the frame, px
SCALE = 0.42                                             # head ~38 px wide (reference ~40 px)
SEAM_L, SEAM_R = 318, 1592                               # where the arms come out of the frame, px
HIDE_TOP, HIDE_BOTTOM = 86, 708                          # HUD bars above/below the frame, drawn in front too
FPS, SECONDS, HOLD = 30, 1.5, 0.6
UNIT_TIME = 1.30                                         # one fixture's emerge; staggered below
STAGGER = (0.0, 0.06, 0.12, 0.18)
AIM = {"TL": (640, 300), "TR": (1270, 300), "BL": (640, 493), "BR": (1270, 493)}  # px on the picture
AIM_DEPTH = -0.40                                        # toward the viewer, so the lens face shows (as in the reference)

def px(x, y, depth=0.0):
    return Vector((x * PX, depth, -y * PX))

# ---- scene, camera, picture --------------------------------------------------------------------
def _scene():
    sc = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    sc.render.resolution_x, sc.render.resolution_y = IMG_W, IMG_H
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 1, round((SECONDS + HOLD) * FPS)
    sc.render.engine = "BLENDER_EEVEE"
    sc.view_settings.view_transform = "Standard"
    sc.render.film_transparent = False
    if not sc.world:
        sc.world = bpy.data.worlds.new("SA_PreviewWorld")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.05, 0.05, 0.055, 1)
    bg.inputs[1].default_value = 1.0
    return sc

def _link(sc, ob, coll_name="SA_Preview"):
    coll = bpy.data.collections.get(coll_name)
    if not coll:
        coll = bpy.data.collections.new(coll_name)
        sc.collection.children.link(coll)
    coll.objects.link(ob)
    return ob

def _plane(name, w, h, center, mat):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")       # calc_uvs only fills an existing layer
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5,
                          matrix=Matrix.Translation(center) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Diagonal((w, h, 1, 1)),
                          calc_uvs=True)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return bpy.data.objects.new(name, me)

def _picture_material(name, image, mask_viewport):
    """The still, unlit. With mask_viewport the battle viewport is cut out (alpha 0) so the copy in
    front hides only the frame and panels."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Closest"
    emit = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
    if not mask_viewport:
        nt.links.new(emit.outputs[0], out.inputs["Surface"])
        return m
    uv = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs[0])
    def inside(axis_out, lo, hi):
        a = nt.nodes.new("ShaderNodeMath"); a.operation = "GREATER_THAN"; a.inputs[1].default_value = lo
        b = nt.nodes.new("ShaderNodeMath"); b.operation = "LESS_THAN"; b.inputs[1].default_value = hi
        nt.links.new(axis_out, a.inputs[0]); nt.links.new(axis_out, b.inputs[0])
        c = nt.nodes.new("ShaderNodeMath"); c.operation = "MULTIPLY"
        nt.links.new(a.outputs[0], c.inputs[0]); nt.links.new(b.outputs[0], c.inputs[1])
        return c.outputs[0]
    both = nt.nodes.new("ShaderNodeMath"); both.operation = "MULTIPLY"
    nt.links.new(inside(sep.outputs["X"], SEAM_L / IMG_W, SEAM_R / IMG_W), both.inputs[0])
    nt.links.new(inside(sep.outputs["Y"], 1 - HIDE_BOTTOM / IMG_H, 1 - HIDE_TOP / IMG_H), both.inputs[1])
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(both.outputs[0], mix.inputs[0])
    nt.links.new(emit.outputs[0], mix.inputs[1])
    nt.links.new(trans.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    m.surface_render_method = "DITHERED"
    return m

def _glow_material(name, kind):
    """Additive white glow driven by the node 'Strength' (keyframed). kind 'beam': fades along -Y of
    the cone; 'pool': radial falloff on a disc."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    strength = nt.nodes.new("ShaderNodeValue"); strength.name = "Strength"; strength.outputs[0].default_value = 0
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    if kind == "beam":
        nt.links.new(coord.outputs["Generated"], sep.inputs[0])
        fall = nt.nodes.new("ShaderNodeMath"); fall.operation = "POWER"; fall.inputs[1].default_value = 2.2
        nt.links.new(sep.outputs["Y"], fall.inputs[0])                     # generated Y: 1 at the lens
        face = nt.nodes.new("ShaderNodeLayerWeight"); face.inputs[0].default_value = 0.35
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1
        nt.links.new(face.outputs["Facing"], inv.inputs[1])
        shape = nt.nodes.new("ShaderNodeMath"); shape.operation = "MULTIPLY"
        nt.links.new(fall.outputs[0], shape.inputs[0]); nt.links.new(inv.outputs[0], shape.inputs[1])
    else:
        nt.links.new(coord.outputs["Object"], sep.inputs[0])
        vec = nt.nodes.new("ShaderNodeVectorMath"); vec.operation = "LENGTH"
        nt.links.new(coord.outputs["Object"], vec.inputs[0])
        dbl = nt.nodes.new("ShaderNodeMath"); dbl.operation = "MULTIPLY"; dbl.inputs[1].default_value = 2.0
        nt.links.new(vec.outputs["Value"], dbl.inputs[0])                   # 0 at the centre, 1 at the rim
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1
        nt.links.new(dbl.outputs[0], inv.inputs[1])
        shape = nt.nodes.new("ShaderNodeMath"); shape.operation = "POWER"; shape.inputs[1].default_value = 1.8
        clamp = nt.nodes.new("ShaderNodeClamp")
        nt.links.new(inv.outputs[0], clamp.inputs[0]); nt.links.new(clamp.outputs[0], shape.inputs[0])
    amount = nt.nodes.new("ShaderNodeMath"); amount.operation = "MULTIPLY"
    nt.links.new(shape.outputs[0], amount.inputs[0]); nt.links.new(strength.outputs[0], amount.inputs[1])
    emit = nt.nodes.new("ShaderNodeEmission"); emit.inputs["Color"].default_value = (1, 0.97, 0.9, 1)
    nt.links.new(amount.outputs[0], emit.inputs["Strength"])
    add = nt.nodes.new("ShaderNodeAddShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(trans.outputs[0], add.inputs[0]); nt.links.new(emit.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    m.surface_render_method = "BLENDED"
    m.use_transparency_overlap = True
    return m

# ---- fixtures ------------------------------------------------------------------------------------
CORNERS = {  # name: side (+1 left frame, grows +X; -1 right), top (+1) / bottom (-1), head centre px
    "TL": (+1, +1, (395, 140)),
    "BL": (+1, -1, (395, 653)),
    "TR": (-1, +1, (1515, 140)),
    "BR": (-1, -1, (1515, 653)),
}
# Deployed arm in the arm plane, angles from local +Z (inward) toward local +X. The fixture is turned
# so local +X points toward the middle of the screen: the upper arm's parallel link (on its -X side)
# then lies on the frame side, clear of the yoke. The upper arm leaves the frame level along the frame
# edge, the yoke hangs the head toward the screen, the lower arm stays inside the frame.
LAYOUT = dict(upper=0.0, yoke_up=90.0, lower=80.0)

def _layout(ns, side, top, head_px):
    """Root position and arm angles that put the head centre on head_px (spec chapter 5)."""
    s = SCALE
    def d(a):
        return Vector((math.sin(math.radians(a)), math.cos(math.radians(a))))  # (local x, local z)
    head_off = ns["YOKE_Z"] + ns["HEAD_Z"]
    # Everything relative to the head centre, in model units of the root frame.
    W = -head_off * d(LAYOUT["yoke_up"])
    E = W - ns["L_UP"] * d(LAYOUT["upper"])
    S = E - ns["L_LO"] * d(LAYOUT["lower"])
    seam = SEAM_L if side > 0 else SEAM_R
    head_lz = side * (head_px[0] - seam) * PX / s          # head depth from the seam, local z
    rise = (head_lz + S.y) - (-ns["BOX_D"] + ns["WALL"] + ns["SHOULDER_Z"])
    head_lx = ns["X_T"] - S.x                               # head local x when the shoulder sits on the turret
    root_y = head_px[1] + top * head_lx * s / PX
    elbow_lz = head_lz + E.y
    angles = dict(rise=rise, shoulder=LAYOUT["lower"], elbow=LAYOUT["upper"] - LAYOUT["lower"],
                  wrist=LAYOUT["yoke_up"] - LAYOUT["upper"])
    return (seam, root_y), angles, {"rise_ok": 0 <= rise <= ns["RISE"], "elbow_hidden_px": round(-elbow_lz * s / PX, 1)}

def _root_matrix(side, top, root_px):
    """Local Z (growth) -> world +-X; local X (the arm's bending direction) -> world up for the top
    units, down for the bottom ones, so the elbow bulges toward the nearest corner."""
    z = Vector((side, 0, 0))
    x = Vector((0, 0, top))
    y = z.cross(x)
    rot = Matrix((x, y, z)).transposed()
    return Matrix.Translation(px(*root_px, -0.12)) @ rot.to_4x4() @ Matrix.Scale(SCALE, 4)

def _copy_fixture(sc, prefix):
    src = bpy.data.collections["SpotlightArm"]
    coll = bpy.data.collections.new(f"SA_{prefix}")
    sc.collection.children.link(coll)
    mapping = {}
    for ob in src.objects:
        new = ob.copy()
        new.name = f"{prefix}_{ob.name}"
        coll.objects.link(new)
        mapping[ob] = new
    for ob, new in mapping.items():
        if ob.parent:
            new.parent = mapping[ob.parent]
            new.matrix_parent_inverse = ob.matrix_parent_inverse.copy()
        new.animation_data_clear()
    return coll, {ob.name: new for ob, new in mapping.items()}

def _ik(ns, wrist_rel_shoulder, yoke_up_deg):
    """Planar two-link IK (elbow bulging toward local +X). Angles as SA_POSES uses them."""
    dx, dz = wrist_rel_shoulder
    l1, l2 = ns["L_LO"], ns["L_UP"]
    d = math.hypot(dx, dz)
    a = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    t1 = math.atan2(dx, dz) + a
    ex, ez = l1 * math.sin(t1), l1 * math.cos(t1)
    t12 = math.atan2(dx - ex, dz - ez)
    return dict(shoulder=math.degrees(t1), elbow=math.degrees(t12 - t1), wrist=yoke_up_deg - math.degrees(t12))

def _apply(ns, objs, pose):
    for key, value in pose.items():
        name, channel = ns["JOINTS"][key]
        ob = objs[name]
        if channel == "locZ":
            ob.location.z = -ns["BOX_D"] + ns["WALL"] + value
        else:
            ob.rotation_euler["XYZ".index(channel[-1])] = math.radians(value)

HEAD_LIMIT = 40   # past ~50 deg the head housing meets the yoke plate; keep room for the overshoot

def _aim(ns, objs, pose, target):
    """Yoke swivel and head tilt that point the lens (head -Y) at the target; the head stays where
    the layout put it (the wrist is not touched), preferring a small head tilt."""
    def err(yoke, head):
        _apply(ns, objs, dict(pose, yoke=yoke, head=head))
        bpy.context.view_layer.update()
        h = objs["SA_Head"].matrix_world
        lens = (h.to_3x3() @ Vector((0, -1, 0))).normalized()
        return lens.angle((target - h.translation).normalized()) + 0.002 * abs(head)
    def clear(yoke, head):
        """No overlap between the parts that can meet at the tip (with a little margin for the
        overshoot: the neighbouring angles must be clear too)."""
        for dy, dh in ((0, 0), (8, 0), (-8, 0), (0, 6), (0, -6)):
            _apply(ns, objs, dict(pose, yoke=yoke + dy, head=max(-50, min(50, head + dh))))
            bpy.context.view_layer.update()
            trees = {}
            for n in ("SA_UpperArm", "SA_Yoke", "SA_Head", "SA_Wrist"):
                ob = objs[n]
                ob.data.calc_loop_triangles()
                mw = ob.matrix_world
                trees[n] = BVHTree.FromPolygons([mw @ v.co for v in ob.data.vertices],
                                                [tuple(t.vertices) for t in ob.data.loop_triangles], epsilon=0.0)
            for a, b in (("SA_UpperArm", "SA_Yoke"), ("SA_UpperArm", "SA_Head"), ("SA_Wrist", "SA_Head")):
                if trees[a].overlap(trees[b]):
                    return False
        return True
    coarse = sorted((err(y, h), y, h) for y in range(-180, 181, 6) for h in range(-HEAD_LIMIT, HEAD_LIMIT + 1, 4))
    for _, y0, h0 in coarse[:400]:
        if not clear(y0, h0):
            continue
        fine = sorted((err(y, h), y, h) for y in range(y0 - 6, y0 + 7)
                      for h in range(max(-HEAD_LIMIT, h0 - 4), min(HEAD_LIMIT, h0 + 4) + 1))
        for best in fine:
            if clear(best[1], best[2]):
                return best[1], best[2], math.degrees(best[0])
    raise RuntimeError("no collision-free aim found")

KEYS = {  # channel: list of (time in the unit, pose-name or ('mid', fraction), interpolation)
    # The lower arm and the rise stay inside the frame; what shows is the upper arm swinging out of
    # the seam (elbow), so it starts at once: out to half, a click, then all the way.
    "rise": [(0.00, "folded", "BACK"), (0.15, "deployed", None)],
    "shoulder": [(0.00, "folded", "BACK"), (0.40, "deployed", None)],
    "elbow": [(0.00, "folded", "SINE"), (0.36, ("mid", 0.75), "CONSTANT"), (0.42, ("mid", 0.75), "BACK"), (0.64, "deployed", None)],
    "wrist": [(0.05, "folded", "SINE"), (0.64, "deployed", None)],
    "yoke": [(0.52, "folded", "BACK"), (0.95, "deployed", None)],
    "head": [(0.57, "folded", "BACK"), (1.00, "deployed", None)],
}
FLICKER = [(0.00, 0), (0.98, 0), (1.00, 1), (1.03, 0.1), (1.07, 1), (1.10, 0.25), (1.14, 1)]

def _animate(ns, sc, objs, deployed, start):
    folded = ns["SA_POSES"]["folded"]
    for channel, keys in KEYS.items():
        name, kind = ns["JOINTS"][channel]
        ob = objs[name]
        path, index = ("location", 2) if kind == "locZ" else ("rotation_euler", "XYZ".index(kind[-1]))
        for t, which, interp in keys:
            if which == "folded":
                v = folded[channel]
            elif which == "deployed":
                v = deployed[channel]
            else:
                v = folded[channel] + (deployed[channel] - folded[channel]) * which[1]
            _apply(ns, objs, {channel: v})
            frame = 1 + (start + t) * FPS
            ob.keyframe_insert(path, index=index, frame=frame)
        _set_interp(ob, path, index, [k[2] for k in keys])

def _fcurve(ob, path, index):
    act = ob.animation_data.action
    if hasattr(act, "fcurves"):
        return act.fcurves.find(path, index=index)
    for layer in act.layers:                      # layered actions (Blender 4.4+)
        for strip in layer.strips:
            for bag in strip.channelbags:
                fc = bag.fcurves.find(path, index=index)
                if fc:
                    return fc
    return None

def _set_interp(ob, path, index, interps):
    fc = _fcurve(ob, path, index)
    for kp, interp in zip(fc.keyframe_points, interps):
        if interp is None:
            continue
        kp.interpolation = interp
        if interp in ("BACK", "CUBIC", "SINE"):
            kp.easing = "EASE_OUT" if interp != "SINE" else "EASE_IN_OUT"
        if interp == "BACK":
            kp.back = 1.4

def _glow(objs, prefix, sc, start, beam_len_world):
    head = objs["SA_Head"]
    # LED: give this copy its own LED material so it can flicker on its own.
    led_slot = next(i for i, m in enumerate(head.data.materials) if m.name.startswith("SA_LED"))
    head.material_slots[led_slot].link = "OBJECT"
    led = bpy.data.materials["SA_LED"].copy()
    led.name = f"{prefix}_LED"
    head.material_slots[led_slot].material = led
    p = next(n for n in led.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    # Beam: cone from the lens along head -Y, in head-local units.
    L = beam_len_world / SCALE
    me = bpy.data.meshes.new(f"{prefix}_Beam")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, cap_tris=False, segments=24, radius1=0.014, radius2=0.06 / SCALE,
                          depth=L, matrix=Matrix.Translation((0, -0.058 - L / 2, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X"),
                          calc_uvs=False)
    bm.to_mesh(me); bm.free()
    beam_mat = _glow_material(f"{prefix}_BeamMat", "beam")
    me.materials.append(beam_mat)
    beam = bpy.data.objects.new(f"{prefix}_Beam", me)
    _link(sc, beam)
    beam.parent = head
    # No floor pool: the reference shows short soft beams only.
    nodes = [(p.inputs["Emission Strength"], 25.0), (beam_mat.node_tree.nodes["Strength"].outputs[0], 0.8)]
    for t, k in FLICKER:
        frame = 1 + (start + t) * FPS
        for socket, full in nodes:
            socket.default_value = full * k
            socket.keyframe_insert("default_value", frame=frame)
    for mat in (led, beam_mat):
        for fc in _all_fcurves(mat.node_tree):
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"
    return beam

def _all_fcurves(idblock):
    ad = idblock.animation_data
    if not ad or not ad.action:
        return []
    act = ad.action
    if hasattr(act, "fcurves"):
        return list(act.fcurves)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out

def sap_build(still_path):
    ns = bpy.app.driver_namespace["sa"]
    sc = _scene()
    bpy.context.window.scene = sc          # view_layer.update() below must evaluate this scene
    for coll in [c for c in bpy.data.collections if c.name.startswith("SA_") and c.name not in ("SA_Studio",)]:
        if coll.name == "SpotlightArm":
            continue
        for ob in list(coll.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(coll)
    image = bpy.data.images.load(still_path, check_existing=True)
    pic = _plane("SA_Picture", IMG_W * PX, IMG_H * PX, px(IMG_W / 2, IMG_H / 2, 0.0), _picture_material("SA_PictureMat", image, False))
    _link(sc, pic)
    front = _plane("SA_FrameFront", IMG_W * PX, IMG_H * PX, px(IMG_W / 2, IMG_H / 2, -0.4), _picture_material("SA_FrameFrontMat", image, True))
    _link(sc, front)
    cam = bpy.data.objects.get("SA_PreviewCam") or bpy.data.objects.new("SA_PreviewCam", bpy.data.cameras.new("SA_PreviewCam"))
    if cam.name not in sc.collection.all_objects:
        _link(sc, cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = IMG_W * PX
    cam.data.clip_end = 20
    cam.location = px(IMG_W / 2, IMG_H / 2, -5)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.camera = cam
    key = bpy.data.objects.get("SA_PreviewKey") or bpy.data.objects.new("SA_PreviewKey", bpy.data.lights.new("SA_PreviewKey", "AREA"))
    if key.name not in sc.collection.all_objects:
        _link(sc, key)
    key.data.energy, key.data.size = 160, 2.5
    key.location = px(IMG_W / 2, -300, -1.6)
    key.rotation_euler = (px(IMG_W / 2, IMG_H / 2, 0) - key.location).to_track_quat("-Z", "Y").to_euler()

    report = {}
    for i, (prefix, (side, top, head_px)) in enumerate(CORNERS.items()):
        aim_target = px(*AIM[prefix], AIM_DEPTH)
        coll, objs = _copy_fixture(sc, prefix)
        root_px, arm, checks = _layout(ns, side, -top, head_px)
        root = objs["SA_Root"]
        root.matrix_world = _root_matrix(side, -top, root_px)
        root.matrix_parent_inverse = Matrix.Identity(4)
        deployed = dict(ns["SA_POSES"]["extended"], **arm)
        _apply(ns, objs, deployed)
        bpy.context.view_layer.update()
        head_world = objs["SA_Head"].matrix_world.translation
        yoke, head, err = _aim(ns, objs, deployed, aim_target)
        deployed.update(yoke=yoke, head=head)
        start = STAGGER[i]
        _animate(ns, sc, objs, deployed, start)
        _apply(ns, objs, deployed)
        bpy.context.view_layer.update()
        _glow(objs, prefix, sc, start, 0.30)
        report[prefix] = {"deployed": {k: round(v, 1) for k, v in deployed.items()}, "aim_err_deg": round(err, 1),
                          "root_px": [round(v, 1) for v in root_px], **checks,
                          "head_px": [round(head_world.x / PX, 1), round(-head_world.z / PX, 1)]}
    sc.frame_set(sc.frame_end)
    bpy.context.window.scene = sc
    return report

# ---- audit over the animation ------------------------------------------------------------------
def sap_audit(step=1):
    ns = bpy.app.driver_namespace["sa"]
    sc = bpy.data.scenes[SCENE]
    problems = []
    for prefix in CORNERS:
        names = {n: f"{prefix}_{n}" for n in ns["PARTS"]}
        for frame in range(sc.frame_start, sc.frame_end + 1, step):
            sc.frame_set(frame)
            geo, trees = {}, {}
            for n, real in names.items():
                ob = bpy.data.objects[real]
                me = ob.data
                me.calc_loop_triangles()
                mw = ob.matrix_world
                verts = [mw @ v.co for v in me.vertices]
                tris = [tuple(t.vertices) for t in me.loop_triangles]
                geo[n] = (verts, tris)
                trees[n] = BVHTree.FromPolygons(verts, tris, epsilon=0.0)
            parts = ns["PARTS"]
            for i, a in enumerate(parts):
                for b in parts[i + 1:]:
                    pairs = trees[a].overlap(trees[b])
                    if not pairs:
                        continue
                    cap = ns["ADJACENT"].get((a, b))
                    if cap:
                        owner = bpy.data.objects[names[cap[0]]].matrix_world
                        p, q = owner @ Vector(cap[1]), owner @ Vector(cap[2])
                        r = cap[3] * SCALE
                    bad = 0
                    for ia, ib in pairs:
                        ta = [geo[a][0][k] for k in geo[a][1][ia]]
                        tb = [geo[b][0][k] for k in geo[b][1][ib]]
                        pts = ns["contact_points"](ta, tb) or [sum(ta, Vector()) / 3]
                        if cap and all(ns["in_capsule"](pt, p, q, r) for pt in pts):
                            continue
                        bad += 1
                    if bad:
                        problems.append({"unit": prefix, "frame": frame, "a": a, "b": b, "tris": bad})
    return problems
