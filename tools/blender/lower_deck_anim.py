# Lower deck preview timeline (run after lower_deck_build.py in the same Blender).
# ld_animate() keys the whole show at 24 fps; ld_audit() checks it for parts passing through each
# other; ld_restore() puts every loosened or dropped part back on its seat, keeping the tilt.
#
# Show (frames at 24 fps):
#   0     rest, both wings lit            30  left wing off      60  right wing off
#   96    left on   108 right on
#   130   left socket 0 -> 90, hold, -> 180     166 centre, 202 right (card rides the centre plate)
#   246   all three back to 0 together (the card comes back on top)
#   270   tilt to +10 (back edge up), 312 -> -10, 360 -> +6 while all three sockets flip (366-376)
#   396   a card drops onto the centre socket -> 404 landing jolt (LD_TableImpact only)
#   406   front-right screw of the centre clip turns out, the clip's right end lifts
#   426   the screw pops out    434 the clip comes off carrying its other screw
#   450   table back to 0 while the parts are still falling     500 restore (skip / retry)
#   530   end

import math
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

FPS = 24
END = 530
GRAVITY = 6.0          # units/s^2; the table is ~2.3 units wide
DETACH = [
    # name, detach frame, velocity, spin axis, spin rad/s
    ("LD_FrontClip_C", 434, Vector((-0.12, -1.05, 0.90)), Vector((0.3, 1.0, 0.4)), 9.0),
    ("LD_Screw_CFb", 426, Vector((0.30, -1.00, 1.05)), Vector((1.0, 0.2, 0.6)), 26.0),
]
RESTORE_FRAME = 500

def _ob(name):
    return bpy.data.objects[name]

def _key(ob, path, frame, value, index=None):
    prop = getattr(ob, path)
    if index is None:
        setattr(ob, path, value)
        ob.keyframe_insert(path, frame=frame)
    else:
        prop[index] = value
        ob.keyframe_insert(path, index=index, frame=frame)

def _emit(mat, value, frame):
    p = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    inp = p.inputs["Emission Strength"]
    inp.default_value = value
    inp.keyframe_insert("default_value", frame=frame)

def _wing(side, frame, on):
    art = bpy.data.materials[f"LD_{side}Artwork"]
    glow = bpy.data.materials[f"LD_{side}Glow"]
    a0, g0 = (0.0, 0.0) if on else (1.1, 14.0)
    a1, g1 = (1.1, 14.0) if on else (0.0, 0.0)
    _emit(art, a0, frame)
    _emit(glow, g0, frame)
    _emit(art, a1, frame + 6)
    _emit(glow, g1, frame + 6)

def _flip(piv, frame, start_deg, end_deg, frames):
    _key(piv, "rotation_euler", frame, math.radians(start_deg), 1)
    _key(piv, "rotation_euler", frame + frames, math.radians(end_deg), 1)

def _linear(ob):
    ad = ob.animation_data
    if ad and ad.action:
        for fc in _fcurves(ad.action):
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"

def _fcurves(action):
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    out = []   # Blender 5 layered actions
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out

def _rest():
    return eval(bpy.context.scene["ld_rest"])

def _bake_detach(ob, f0, f1, vel, axis, rate):
    """Hand the part from its parent to its own flight without a jump: the flight starts from the
    exact world pose at f0 and is written back as local keys under the unchanged parent."""
    sc = bpy.context.scene
    sc.frame_set(f0)
    loc0, rot0, _ = ob.matrix_world.decompose()
    axis = axis.normalized()
    prev = ob.rotation_euler.copy()
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        t = (f - f0) / FPS
        pos = loc0 + vel * t + Vector((0, 0, -0.5 * GRAVITY * t * t))
        rot = Quaternion(axis, rate * t) @ rot0
        parent = ob.parent.matrix_world @ ob.matrix_parent_inverse
        local = parent.inverted() @ Matrix.LocRotScale(pos, rot, Vector((1, 1, 1)))
        l, r, _ = local.decompose()
        e = r.to_euler("XYZ", prev)
        prev = e
        _key(ob, "location", f, l)
        _key(ob, "rotation_euler", f, e)

def ld_restore(frame=None):
    """Put the dropped / loosened parts back on their seats. With a frame, keys it there."""
    rest = _rest()
    for name in [d[0] for d in DETACH] + ["LD_Screw_CFa", "LD_TableImpact"]:
        ob = _ob(name)
        _, loc, rot, _ = rest[name]
        if frame is None:
            ob.location, ob.rotation_euler = loc, rot
        else:
            _key(ob, "location", frame, Vector(loc))
            _key(ob, "rotation_euler", frame, Vector(rot))

def ld_animate():
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, END
    for ob in bpy.data.collections["LowerDeck"].all_objects:
        ob.animation_data_clear()
    for mat in bpy.data.materials:
        if mat.name.startswith("LD_") and mat.node_tree and mat.node_tree.animation_data:
            mat.node_tree.animation_data_clear()
    # Wings
    for side in ("Left", "Right"):
        _wing(side, 0, True)
    _wing("Left", 30, False)
    _wing("Right", 60, False)
    _wing("Left", 96, True)
    _wing("Right", 108, True)
    # Sockets one at a time, holding at 90 degrees so the well and the plate edge can be read.
    pivs = [_ob(f"LD_SocketPivot_{t}") for t in "LCR"]
    for piv, f in zip(pivs, (130, 166, 202)):
        _key(piv, "rotation_euler", 0, 0.0, 1)
        _flip(piv, f, 0, 90, 6)
        _flip(piv, f + 24, 90, 180, 6)
    for piv in pivs:
        _flip(piv, 246, 180, 360, 10)
        _flip(piv, 366, 360, 540, 10)        # flips while the table is tilting
    # Tilt about the front shaft (local X). + lifts the back edge.
    tilt = _ob("LD_TableTilt")
    for f, deg in ((0, 0), (270, 0), (300, 10), (312, 10), (348, -10), (360, -10), (384, 6), (450, 6), (480, 0)):
        _key(tilt, "rotation_euler", f, math.radians(deg), 0)
    # Cards: the top card rides the centre plate; the second card lands on the face that is up.
    top, land = _ob("LD_DemoCard_Top"), _ob("LD_DemoCard_Bottom")
    _key(land, "hide_render", 0, True)
    _key(land, "hide_viewport", 0, True)
    _key(land, "hide_render", 396, False)
    _key(land, "hide_viewport", 396, False)
    seat = land.location.z
    _key(land, "location", 396, -0.40, 2)
    _key(land, "location", 404, seat, 2)
    _key(land, "hide_render", RESTORE_FRAME, True)
    _key(land, "hide_viewport", RESTORE_FRAME, True)
    # Landing jolt: decaying bounce of LD_TableImpact only (the tilt keys are untouched).
    imp = _ob("LD_TableImpact")
    for f in range(400, 436):
        t = max(0, f - 404)
        k = math.exp(-t / 6.0) if f >= 404 else 0.0
        _key(imp, "location", f, -0.010 * k * math.cos(2 * math.pi * t / 7.0), 2)
        _key(imp, "rotation_euler", f, math.radians(0.35) * k * math.sin(2 * math.pi * t / 7.0 + 0.6), 0)
        _key(imp, "rotation_euler", f, math.radians(0.20) * k * math.sin(2 * math.pi * t / 5.0), 1)
    # Loosening: the screw turns out and rises; the clip's right end lifts about its left end.
    rest = _rest()
    sb = _ob("LD_Screw_CFb")
    sb_loc = Vector(rest["LD_Screw_CFb"][1])
    for f in range(0, 427):
        if f < 406 and f not in (0, 405):
            continue
        u = min(1.0, max(0.0, (f - 406) / 20.0))
        jitter = 0.0006 * math.sin(f * 2.3) if f >= 406 else 0.0
        _key(sb, "location", f, sb_loc + Vector((0, 0, 0.007 * u + jitter)))
        _key(sb, "rotation_euler", f, Vector((0, 0, math.radians(-540 * u))))
    clip = _ob("LD_FrontClip_C")
    c_loc = Vector(rest["LD_FrontClip_C"][1])
    half = 0.0775
    for f in range(0, 435):
        if f < 412 and f not in (0, 411):
            continue
        u = min(1.0, max(0.0, (f - 412) / 14.0))
        th = math.radians(5.0) * u + (math.radians(0.8) * math.sin(f * 1.9) if 412 <= f else 0.0)
        _key(clip, "location", f, c_loc + Vector((half - half * math.cos(th), 0, half * math.sin(th))))
        _key(clip, "rotation_euler", f, Vector((0, -th, 0)))
    # Detach and fly (clip first: the screw's own flight is computed against its parent, the clip).
    for name, f0, vel, axis, rate in DETACH:
        _bake_detach(_ob(name), f0, RESTORE_FRAME - 1, vel, axis, rate)
    ld_restore(RESTORE_FRAME)
    for name in ("LD_FrontClip_C", "LD_Screw_CFb", "LD_TableImpact", "LD_DemoCard_Bottom"):
        _linear(_ob(name))
    sc.frame_set(0)
    return {"frames": END + 1}

# ---- audit -------------------------------------------------------------------------------------
def _world_tree(ob, dg):
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ob.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys, epsilon=0.0)

def _meshes(names_or_prefix):
    coll = bpy.data.collections["LowerDeck"].all_objects
    return [o for o in coll if o.type == "MESH" and not o.hide_render and any(o.name.startswith(p) for p in names_or_prefix)]

TABLE_PARTS = ("LD_Felt", "LD_OuterRim", "LD_TableCarrierAndWells", "LD_SocketRims", "LD_MountFaces",
               "LD_FrontClip", "LD_BackClip", "LD_CornerCover", "LD_Screw", "LD_SocketPlate", "LD_DemoCard")
FIXED_PARTS = ("LD_Chassis", "LD_FrontBearings", "LD_LeftTray", "LD_RightTray", "LD_LeftCoverAndTrim",
               "LD_RightCoverAndTrim", "LD_LeftArtwork", "LD_RightArtwork")
FLYING = ("LD_FrontClip_C", "LD_Screw_CFa", "LD_Screw_CFb")

def ld_audit(step=2):
    """Per sampled frame: table parts vs the fixed base, plates vs their wells and frames, and the
    flying parts vs everything they could pass through. Returns the list of problems."""
    sc = bpy.context.scene
    problems = []
    for f in range(0, END + 1, step):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        table = {o.name: _world_tree(o, dg) for o in _meshes(TABLE_PARTS)}
        fixed = {o.name: _world_tree(o, dg) for o in _meshes(FIXED_PARTS)}
        for a, ta in table.items():
            for b, tb in fixed.items():
                if ta.overlap(tb):
                    problems.append((f, a, b))
        for i in "LCR":
            plate = table.get(f"LD_SocketPlate_{i}")
            for b in ("LD_SocketRims", "LD_TableCarrierAndWells", "LD_Felt", "LD_MountFaces"):
                if plate and plate.overlap(table[b]):
                    problems.append((f, f"LD_SocketPlate_{i}", b))
        # A seated screw's shank is meant to be inside its hole, so flying parts are only checked
        # from two frames after they leave until they are put back.
        flight = {"LD_Screw_CFb": 426, "LD_FrontClip_C": 434, "LD_Screw_CFa": 434}
        if True:
            for a in FLYING:
                if a not in table or not (flight[a] + 2 <= f < RESTORE_FRAME):
                    continue
                for b in list(fixed) + ["LD_Felt", "LD_OuterRim", "LD_SocketRims", "LD_FrontShaft"]:
                    tb = fixed.get(b) or table.get(b)
                    if b == "LD_FrontShaft":
                        tb = _world_tree(_ob(b), dg)
                    if tb and table[a].overlap(tb):
                        problems.append((f, a, b))
    sc.frame_set(0)
    return problems

def ld_restore_check():
    """After ld_restore() every part is back on its rest pose (the tilt is not touched)."""
    rest = _rest()
    bad = []
    for name in [d[0] for d in DETACH] + ["LD_Screw_CFa"]:
        ob = _ob(name)
        _, loc, rot, _ = rest[name]
        if (ob.location - Vector(loc)).length > 1e-6 or (Vector(ob.rotation_euler) - Vector(rot)).length > 1e-6:
            bad.append(name)
    return bad
