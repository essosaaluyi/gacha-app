"""Cabinet A (Claude pass): cameras, studio, mechanism animation, clearance audit and renders.

Run (Blender 5.0, background):
  blender.exe -b --factory-startup --python tools/blender/cab_a_rig.py -- variant=A out=<dir> [stills=1] [clip=1]
             [save=1] [res=50] [step=2]
"""

import json
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
px = cab.px

FPS, END = 24, 288
APERTURE = (330, 88, 1580, 706)
# timeline (frames)
TILT_KEYS = [(1, 0), (20, 0), (50, 10), (62, 10), (110, 10), (150, -10), (190, -10), (220, 0), (288, 0)]
FLIPS = {"L": [(62, 0), (86, 180), (162, 180), (190, 360)],
         "C": [(74, 0), (98, 180), (162, 180), (190, 360)],
         "R": [(86, 0), (110, 180), (162, 180), (190, 360)]}
IMPACT = 232
MARKERS = [(20, "tilt up"), (62, "flip L/C/R at +10"), (110, "tilt down"), (162, "flip back at -10"),
           (190, "return"), (IMPACT, "landing impulse"), (262, "rest")]


# ---------------------------------------------------------------- scene / studio
def studio(scene, res_pct, exposure=0.0, look="AgX - Medium High Contrast"):
    """Dark product-shot studio (Codex review 1, section 6): a dim surround, one soft key, a soft fill,
    and long thin reflection strips that the camera never sees directly. Exposure stays fixed so the
    white shell and the battle screen are judged on the same scale."""
    eng = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in eng else "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples = 24
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.resolution_percentage = res_pct
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, END
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = look
    scene.view_settings.exposure = exposure
    world = bpy.data.worlds.new("Studio | dark")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (.035, .042, .055, 1)
    bg.inputs["Strength"].default_value = 1.0
    scene.world = world

    def area(name, loc, target, power, w, h, tint=(1, 1, 1)):
        d = bpy.data.lights.new(name, "AREA")
        d.energy, d.shape, d.size, d.size_y, d.color = power, "RECTANGLE", w, h, tint
        o = bpy.data.objects.new(name, d)
        scene.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return o

    # soft lights shade the forms but stay out of reflections (the strips below own the highlights)
    for o in (area("Key | soft overhead left", (-3.2, -5.0, 5.2), (0, -.3, .2), 700, 4.0, 2.6, (1, .985, .96)),
              area("Fill | soft right", (4.4, -4.6, 1.8), (.3, -.4, .1), 220, 3.0, 2.0, (.92, .96, 1)),
              area("Deck | top sheen", (0, -2.4, 2.6), (0, -.6, -.3), 120, 3.6, .6, (1, 1, 1)),
              area("Under | low front", (0, -3.6, -.9), (0, -.7, -.55), 160, 4.0, .6, (.95, .98, 1))):
        o.visible_glossy = False
    # reflection strips around the game camera: crisp lines on bevels, glass and chrome
    o, ax, up, out = cab.fascia_frame()
    cam = o + out * cab.CAM_DIST
    strips = [("Strip | high", cam + up * 5.2 + out * -1.0, (11.0, .30), 9.0),
              ("Strip | low", cam - up * 4.4 + out * -.6, (11.0, .24), 5.0),
              ("Strip | left", cam - ax * 6.4 + out * -1.2, (.28, 9.0), 7.0),
              ("Strip | right", cam + ax * 6.4 + out * -1.2, (.28, 9.0), 7.0),
              ("Strip | deck", o + out * 2.2 + up * -1.6 + Vector((0, 0, 2.2)), (5.0, .16), 6.0)]
    em = bpy.data.materials.new("Reflection strip | emission")
    em.use_nodes = True
    nt = em.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = 1.0
    outn = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], outn.inputs[0])
    for name, loc, (w, h), st in strips:
        me = bpy.data.meshes.new(name)
        me.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
        m2 = em.copy()
        m2.node_tree.nodes["Emission"].inputs["Strength"].default_value = st
        me.materials.append(m2)
        ob = bpy.data.objects.new(name, me)
        scene.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector((0, -.4, .1)) - Vector(loc)).to_track_quat("Z", "Y").to_euler()
        ob.visible_camera = False
        ob.visible_shadow = False
        ob["studio"] = True


def use_cycles(scene, samples):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    dev = "CPU"
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type != "CPU"]
            if gpus:
                for d in prefs.devices:
                    d.use = d.type != "CPU"
                dev = kind
                break
        except TypeError:
            continue
    scene.cycles.device = "GPU" if dev != "CPU" else "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 10
    scene.cycles.transmission_bounces = 7
    scene.cycles.glossy_bounces = 5
    print("CYCLES DEVICE", dev, flush=True)


def cameras(scene):
    """GameCam: perspective, display plane parallel to the sensor, aperture exact by lens shift."""
    o, ax, up, out = cab.fascia_frame()
    game = bpy.data.objects.new("Cam_Game", bpy.data.cameras.new("Cam_Game"))
    scene.collection.objects.link(game)
    plane = o + out * .001
    game.location = plane + out * cab.CAM_DIST
    game.rotation_euler = (-out).to_track_quat("-Z", "Y").to_euler()
    game.data.sensor_fit = "HORIZONTAL"
    game.data.sensor_width = 36
    game.data.lens = px.SCALE * cab.CAM_DIST * 36 / 1920
    game.data.clip_start, game.data.clip_end = .1, 60
    insp = bpy.data.objects.new("Cam_Inspect", bpy.data.cameras.new("Cam_Inspect"))
    scene.collection.objects.link(insp)
    insp.location = (4.6, -6.2, 1.2)
    insp.rotation_euler = (Vector((0, -.45, -.30)) - insp.location).to_track_quat("-Z", "Y").to_euler()
    insp.data.lens = 50
    side = bpy.data.objects.new("Cam_Side", bpy.data.cameras.new("Cam_Side"))
    scene.collection.objects.link(side)
    side.location = (9, -.4, -.05)
    side.rotation_euler = (Vector((0, -.4, -.05)) - side.location).to_track_quat("-Z", "Y").to_euler()
    side.data.type = "ORTHO"
    side.data.ortho_scale = 3.4
    under = bpy.data.objects.new("Cam_Under", bpy.data.cameras.new("Cam_Under"))
    scene.collection.objects.link(under)
    under.location = (-3.3, -3.9, -0.30)
    under.rotation_euler = (Vector((0.25, -0.25, -0.50)) - under.location).to_track_quat("-Z", "Y").to_euler()
    under.data.lens = 38
    return game, insp, side, under


def eevee_glass():
    """EEVEE needs ray-traced refraction for the clear covers, or the art and cards behind go black."""
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        b = m.node_tree.nodes.get("Principled BSDF")
        if b and b.inputs["Transmission Weight"].default_value > .5:
            m.use_raytrace_refraction = True
            m.thickness_mode = "SLAB"
            m.surface_render_method = "DITHERED"
            m.use_thickness_from_shadow = False


def section_hide(on, side=1):
    """Section views cut away everything outside the table edge on one side (wing, cheek, bearing)."""
    for o in bpy.context.scene.objects:
        if o.type not in ("MESH", "CURVE", "FONT"):
            continue
        if on:
            xs = [side * (o.matrix_world @ Vector(c)).x for c in o.bound_box]
            o["_sec"] = min(xs) > 1.15
            o.hide_render = bool(o["_sec"])
        elif o.get("_sec"):
            o.hide_render = False


# ---------------------------------------------------------------- animation
def _keys(obj, path, index, pairs, interp="BEZIER"):
    for f, v in pairs:
        if index is None:
            setattr(obj, path, v)
            obj.keyframe_insert(path, frame=f)
        else:
            getattr(obj, path)[index] = v
            obj.keyframe_insert(path, index=index, frame=f)


def animate(rig):
    tilt = rig["tilt"]
    rest = math.degrees(cab.REST_INCLINE)
    _keys(tilt, "rotation_euler", 0, [(f, math.radians(rest + d)) for f, d in TILT_KEYS])
    for flip in rig["sockets"]:
        tag = flip.name.split("_")[1]
        _keys(flip, "rotation_euler", 1, [(f, math.radians(d)) for f, d in FLIPS[tag]])
    for flip in rig["sockets"]:
        tag = flip.name.split("_")[1]
        lift = flip.parent
        keys = []
        for (f0, d0), (f1, d1) in zip(FLIPS[tag][::2], FLIPS[tag][1::2]):
            keys += [(f0 - 9, 0), (f0, -cab.FLIP_DIP), (f1, -cab.FLIP_DIP), (f1 + 9, 0)]
        _keys(lift, "location", 2, keys)
    imp = rig["impact"]
    base = imp.location.copy()
    dz = [(IMPACT - 1, 0), (IMPACT + 2, -.022), (IMPACT + 6, .010), (IMPACT + 10, -.005), (IMPACT + 15, .002), (IMPACT + 22, 0)]
    _keys(imp, "location", 2, [(f, base.z + d) for f, d in dz])
    rx = [(IMPACT - 1, 0), (IMPACT + 3, math.radians(-.6)), (IMPACT + 8, math.radians(.3)), (IMPACT + 14, 0)]
    _keys(imp, "rotation_euler", 0, rx)
    # cradle pinions turn against the sector
    for tag in "LR":
        p = bpy.data.objects.get("Pinion_" + tag)
        if p:
            ratio = (.46 + .012) / .07
            _keys(p, "rotation_euler", 0, [(f, -math.radians(d) * ratio) for f, d in TILT_KEYS])
    sc = bpy.context.scene
    for f, n in MARKERS:
        sc.timeline_markers.new(n, frame=f)


# ---------------------------------------------------------------- audit
def _descends(obj, root):
    p = obj.parent
    while p:
        if p == root:
            return True
        p = p.parent
    return False


def _link_name(name):
    for pre in ("Strut_L", "Strut_R", "Spine", "Guide_L", "Guide_R"):
        if name.startswith(pre):
            return pre
    return None


def _skip(a, b):
    na, nb = a.name, b.name
    if "clevis" in na or "clevis" in nb:
        return True
    la, lb = _link_name(na), _link_name(nb)
    if la and la == lb:
        return True
    pair = {na.split(".")[0], nb.split(".")[0]}
    if any(n.startswith(("Pinion tooth", "Pinion body")) for n in pair) and any(n.startswith("Sector") for n in pair):
        return True
    # pass 3 (Codex review 3): the bar now runs in real bores, so shaft vs bearing is checked like any pair
    return False


def _tris(objs, dg):
    verts, polys, owner = [], [], []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = ev.matrix_world
        base = len(verts)
        verts += [mw @ v.co for v in me.vertices]
        me.calc_loop_triangles()
        for t in me.loop_triangles:
            polys.append([base + i for i in t.vertices])
            owner.append(o)
        ev.to_mesh_clear()
    return (BVHTree.FromPolygons(verts, polys, epsilon=0.0) if polys else None), owner, verts


def audit(rig, game, step=2):
    sc = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    tilt = rig["tilt"]
    meshes = [o for o in sc.objects if o.type == "MESH" and not o.hide_render and not o.get("studio")
              and "Preview_Overlay" not in [c.name for c in o.users_collection]]
    moving = [o for o in meshes if _descends(o, tilt)]
    fixed = [o for o in meshes if o not in moving]
    carriers = [o for o in moving if any(_descends(o, f) for f in rig["sockets"])]
    wells = [o for o in moving if o not in carriers and (o.parent and o.parent.name.startswith("Socket_") or
             o.name.startswith(("Table glass", "Table carrier frame"))) and "coaxial axle" not in o.name]
    problems, min_screen = {}, 1e9
    o, ax, up, out = cab.fascia_frame()
    cam_axis = -(out)
    screen_depth = (o + out * .001 - game.matrix_world.translation).dot(cam_axis)
    for f in range(1, END + 1, step):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        bm, om, vm = _tris(moving, dg)
        bf, of_, _ = _tris(fixed, dg)
        for i, j in bm.overlap(bf):
            a, b = om[i], of_[j]
            if not _skip(a, b):
                problems.setdefault("%s | %s" % (a.name, b.name), set()).add(f)
        bc, oc, _ = _tris(carriers, dg)
        bw, ow, _ = _tris(wells, dg)
        for i, j in bc.overlap(bw):
            problems.setdefault("FLIP %s | %s" % (oc[i].name, ow[j].name), set()).add(f)
        # screen: moving vertices in front of the display plane and inside the aperture
        cam_pos = game.matrix_world.translation
        for v in vm[::3]:
            depth = (v - cam_pos).dot(cam_axis)
            if depth >= screen_depth - .002:
                continue
            p = world_to_camera_view(sc, game, v)
            x, y = p.x * 1920, (1 - p.y) * 1080
            if APERTURE[0] <= x <= APERTURE[2]:
                min_screen = min(min_screen, y - APERTURE[3])
    sc.frame_set(1)
    out_ = {k: [min(v), max(v), len(v)] for k, v in problems.items()}
    return {"frames_checked": len(range(1, END + 1, step)), "problems": out_,
            "min_px_below_aperture_for_parts_in_front_of_display": round(min_screen, 1)}


def flip_envelope(rig, game, dips=(0.12,)):
    """Worst case: all three carriers at 90 deg (and 60/120) with the dip, swept over the tilt range.
    Returns, per tilt, the parts they touch and the screen margin. Leaves the timeline untouched."""
    sc = bpy.context.scene
    tilt = rig["tilt"]
    rest = cab.REST_INCLINE
    meshes = [o for o in sc.objects if o.type == "MESH" and not o.hide_render and not o.get("studio")
              and "Preview_Overlay" not in [c.name for c in o.users_collection]]
    carriers = [o for o in meshes if any(_descends(o, f) for f in rig["sockets"])]
    fixed = [o for o in meshes if not _descends(o, tilt)]
    o_, ax, up, out = cab.fascia_frame()
    cam_axis = -out
    screen_depth = (o_ + out * .001 - game.matrix_world.translation).dot(cam_axis)
    saved = [(tilt.animation_data, )]
    ad_t = tilt.animation_data.action
    tilt.animation_data.action = None
    acts = []
    for f in rig["sockets"]:
        acts.append((f, f.animation_data.action, f.parent, f.parent.animation_data.action))
        f.animation_data.action = None
        f.parent.animation_data.action = None
    res = {}
    for dip in dips:
        for tau in range(-10, 11):
            tilt.rotation_euler[0] = rest + math.radians(tau)
            hits, margin = set(), 1e9
            for ang in (60, 90, 120):
                for f in rig["sockets"]:
                    f.rotation_euler[1] = math.radians(ang)
                    f.parent.location.z = -dip
                bpy.context.view_layer.update()
                dg = bpy.context.evaluated_depsgraph_get()
                bc, oc, vc = _tris(carriers, dg)
                bf, of_, _ = _tris(fixed, dg)
                for i, j in bc.overlap(bf):
                    hits.add(of_[j].name.split(".")[0])
                cam = game.matrix_world.translation
                for v in vc:
                    if (v - cam).dot(cam_axis) >= screen_depth - .002:
                        continue
                    p = world_to_camera_view(sc, game, v)
                    if APERTURE[0] <= p.x * 1920 <= APERTURE[2]:
                        margin = min(margin, (1 - p.y) * 1080 - APERTURE[3])
            res["dip %.2f tilt %+d" % (dip, tau)] = {"hits": sorted(hits), "screen_margin_px": round(margin, 1)}
    tilt.animation_data.action = ad_t
    for f, a, l, la in acts:
        f.animation_data.action = a
        l.animation_data.action = la
    for f in rig["sockets"]:
        f.rotation_euler[1] = 0
        f.parent.location.z = 0
    sc.frame_set(1)
    return res


def aperture_check(game):
    sc = bpy.context.scene
    scr = bpy.data.objects["Battle aperture | 330,88 1250x618 / 1920x1080"]
    pts = [world_to_camera_view(sc, game, scr.matrix_world @ v.co) for v in scr.data.vertices]
    return [(round(p.x * 1920, 2), round((1 - p.y) * 1080, 2)) for p in pts]


# ---------------------------------------------------------------- renders
def pose_render(rig, cam, path, tilt=0.0, flips=(0, 52, 0), dips=(0, 0, 0), overlay=True):
    """Render a still at an explicit pose (animation muted), e.g. the v11 comparison pose."""
    sc = bpy.context.scene
    objs = [rig["tilt"], rig["impact"]] + list(rig["sockets"]) + [f.parent for f in rig["sockets"]]
    saved = [(o, o.animation_data.action if o.animation_data else None) for o in objs]
    for o, a in saved:
        if a:
            o.animation_data.action = None
    rig["tilt"].rotation_euler[0] = cab.REST_INCLINE + math.radians(tilt)
    for f, ang, d in zip(rig["sockets"], flips, dips):
        f.rotation_euler[1] = math.radians(ang)
        f.parent.location.z = -d
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = not overlay
    sc.camera = cam
    sc.render.filepath = str(path)
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    for o, a in saved:
        if a:
            o.animation_data.action = a
    for f in rig["sockets"]:
        f.rotation_euler[1] = 0
        f.parent.location.z = 0
    rig["tilt"].rotation_euler[0] = cab.REST_INCLINE
    if col:
        col.hide_render = False


def tilt_flip_clip(rig, cam, folder):
    """Codex review 1 'short clip': tilt and the centre flip at the same time (72 frames, 3 s)."""
    sc = bpy.context.scene
    folder.mkdir(parents=True, exist_ok=True)
    objs = [rig["tilt"]] + list(rig["sockets"]) + [f.parent for f in rig["sockets"]]
    for o in objs:
        if o.animation_data:
            o.animation_data_clear()
    rest = cab.REST_INCLINE
    _keys(rig["tilt"], "rotation_euler", 0, [(1, rest), (36, rest + math.radians(10)), (72, rest)])
    c = rig["sockets"][1]
    _keys(c.parent, "location", 2, [(6, 0), (16, -cab.FLIP_DIP), (54, -cab.FLIP_DIP), (64, 0)])
    _keys(c, "rotation_euler", 1, [(16, 0), (54, math.pi)])
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = False
    sc.camera = cam
    for f in range(1, 73):
        sc.frame_set(f)
        sc.render.filepath = str(folder / ("%04d.png" % f))
        bpy.ops.render.render(write_still=True)


def render_to(cam, path, frame):
    sc = bpy.context.scene
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = cam.name != "Cam_Game"
    section_hide(cam.name in ("Cam_Side", "Cam_Under"), 1 if cam.name == "Cam_Side" else -1)
    sc.camera = cam
    sc.frame_set(frame)
    sc.render.filepath = str(path)
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    section_hide(False)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    args = dict(a.split("=", 1) for a in argv)
    variant = args.get("variant", "A")
    out = Path(args.get("out", str(cab.ROOT / "outputs/cabinet-a-claude/checkpoint-1"))).resolve() / ("variant-" + variant)
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    studio(sc, int(args.get("res", 50)), float(args.get("exposure", -0.35)), args.get("look", "AgX - Medium High Contrast"))
    rig = cab.build_cabinet(variant)
    game, insp, side, under = cameras(sc)
    eevee_glass()
    if args.get("pass2") == "1":
        import cab_a_look2
        cab_a_look2.apply(sc, args)
    if args.get("engine", "cycles") == "cycles":
        use_cycles(sc, int(args.get("samples", 24)))
    animate(rig)
    sc.frame_set(1)
    bpy.context.view_layer.update()
    report = {"variant": variant, "name": cab.VARIANTS[variant], "aperture_px": aperture_check(game)}
    for t in "LCR":
        ob = bpy.data.objects.get("Target_" + t)
        if ob:
            p = world_to_camera_view(sc, game, ob.matrix_world.translation)
            report["target_%s_px" % t] = (round(p.x * 1920, 1), round((1 - p.y) * 1080, 1))
    if args.get("envelope") == "1":
        dips = tuple(float(d) for d in args.get("dips", "0.12").split(","))
        report["flip_envelope"] = flip_envelope(rig, game, dips)
    if args.get("audit", "1") == "1":
        report.update(audit(rig, game, int(args.get("step", 2))))
    (out / "audit.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    print("CAB AUDIT", json.dumps(report)[:3000], flush=True)
    if args.get("save") == "1":
        bpy.ops.wm.save_as_mainfile(filepath=str(out / ("cabinet-a-claude-%s.blend" % variant)), compress=True)
    if args.get("compare") == "1":
        pose_render(rig, game, out / "compare-v11-pose.png")
        pose_render(rig, game, out / "compare-v11-pose-no-overlay.png", overlay=False)
        # left wing switched off: artwork backlight and LED edge to zero (the print stays visible)
        art = bpy.data.materials["Wing L | v11 print + backlight"].node_tree.nodes["Principled BSDF"]
        led = rig["materials"]["edge_L"].node_tree.nodes["Principled BSDF"]
        keep = (art.inputs["Emission Strength"].default_value, led.inputs["Emission Strength"].default_value)
        art.inputs["Emission Strength"].default_value = 0.0
        led.inputs["Emission Strength"].default_value = 0.0
        pose_render(rig, game, out / "compare-wingL-off.png")
        art.inputs["Emission Strength"].default_value, led.inputs["Emission Strength"].default_value = keep
    if args.get("tiltflip") == "1":
        tilt_flip_clip(rig, game, out / "clip-tilt-flip")
    if args.get("stills") == "1":
        render_to(game, out / "game-rest.png", 1)
        render_to(game, out / "game-tilt-up-flip.png", 80)
        render_to(insp, out / "inspect-rest.png", 1)
        render_to(insp, out / "inspect-tilt-up-flip.png", 80)
        render_to(insp, out / "inspect-tilt-down-flip.png", 176)
        render_to(side, out / "side-tilt-up.png", 56)
        render_to(side, out / "side-tilt-down.png", 156)
        render_to(side, out / "side-rest.png", 1)
        render_to(under, out / "under-rest.png", 1)
        render_to(under, out / "under-tilt-up-flip.png", 80)
    if args.get("clip"):
        cams = {"game": game, "inspect": insp, "side": side, "under": under}
        for key in args["clip"].split(","):
            fr = out / ("clip-" + key)
            fr.mkdir(exist_ok=True)
            for f in range(1, END + 1, int(args.get("every", 2))):
                render_to(cams[key], fr / ("%04d.png" % f), f)


if __name__ == "__main__":
    main()
