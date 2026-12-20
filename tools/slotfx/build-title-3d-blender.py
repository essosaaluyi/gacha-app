# 3D title "BREAK THE / WALL BARRIER" in Blender (owner 2026-12-15, 3 proposals to compare).
# Each glyph (outlines from export-title-glyphs.cjs) is built as:
#   FRAME  fattened letter, deep extrusion, round outer rim; on its face a flat rim band,
#          a groove, and a lower ledge (metal, with organic dents and scratches)
#   SHELL  a clear layer (glass / resin) domed over the ledge, scratched and pitted
#   CORE   a smaller letter sealed inside the shell; its material is the proposal
# Styles: liquid (liquid metal / liquid colour inside), enamel (chromatic enamel),
#         core (Claude's pick: frosted cracked crystal with a glowing core).
#   D:/blender/blender.exe -b --factory-startup -P tools/slotfx/build-title-3d-blender.py -- \
#     <glyphs.json> <out.png> <liquid|enamel|core> <white|red> [samples] [save.blend]
import json
import math
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, STYLE, COLOR = argv[:4]
SAMPLES = int(argv[4]) if len(argv) > 4 else 96
SAVE = argv[5] if len(argv) > 5 else None
U = 1 / 1000  # layout px -> metres

# ---------------------------------------------------------------- shape (metres at scale 1)
FAT = 0.020       # letters fattened (owner: thicker)
DEPTH = 0.075     # half extrusion of the frame (owner: more depth)
RIM_ROUND = 0.012  # round outer rim
RIM_BAND = 0.013  # flat rim band on the face
GROOVE_W = 0.008
GROOVE_D = 0.007
LEDGE = 0.0035    # ledge sits this far below the rim band
SHELL_RISE = 0.011  # shell top above the rim band
SHELL_ROUND = 0.012
CORE_INSET = 0.02  # core letter is this much thinner than the shell
CORE_ROUND = 0.003

# ---------------------------------------------------------------- scene
scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene.render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 16
scene.cycles.transmission_bounces = 16
scene.cycles.glossy_bounces = 8
scene.cycles.caustics_refractive = False
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = 2400, 1150
scene.render.resolution_percentage = 100
# hue-preserving tone map: AgX turns bright reds pink
try:
    scene.view_settings.view_transform = "Khronos PBR Neutral"
except TypeError:
    scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = "GPU"
                print("GPU", kind)
                break
        except TypeError:
            continue
except Exception as e:  # CPU is fine, just slower
    print("CPU render", e)

root = bpy.data.objects.new("title", None)
scene.collection.objects.link(root)
root.rotation_euler = (math.radians(90), 0, 0)  # faces (+Z) turn to -Y, toward the camera


# ---------------------------------------------------------------- materials
def mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes["Principled BSDF"]


def set_in(node, **kw):
    for k, v in kw.items():
        node.inputs[k.replace("_", " ")].default_value = v


def organic_normal(nodes, links, scale=1.0, dents=0.25, scratches=0.35):
    """Bump from soft dents (noise) plus fine scratches (stretched, warped voronoi edges)."""
    tc = nodes.new("ShaderNodeTexCoord")
    dent = nodes.new("ShaderNodeTexNoise")
    set_in(dent, Scale=14 * scale, Detail=6.0, Roughness=0.55)
    links.new(tc.outputs["Object"], dent.inputs["Vector"])
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (90 * scale, 7 * scale, 90 * scale)
    mp.inputs["Rotation"].default_value = (0.3, 0.0, 0.5)
    warp = nodes.new("ShaderNodeTexNoise")
    set_in(warp, Scale=3.0, Detail=2.0)
    mix = nodes.new("ShaderNodeVectorMath")
    mix.operation = "MULTIPLY_ADD"
    links.new(tc.outputs["Object"], mix.inputs[0])
    mix.inputs[1].default_value = (1, 1, 1)
    links.new(warp.outputs["Color"], mix.inputs[2])
    links.new(tc.outputs["Object"], warp.inputs["Vector"])
    links.new(mix.outputs[0], mp.inputs["Vector"])
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    links.new(mp.outputs["Vector"], vor.inputs["Vector"])
    ramp = nodes.new("ShaderNodeMapRange")
    set_in(ramp, From_Min=0.0, From_Max=0.025, To_Min=1.0, To_Max=0.0)
    links.new(vor.outputs["Distance"], ramp.inputs["Value"])
    mask = nodes.new("ShaderNodeTexNoise")  # scratches only in patches
    set_in(mask, Scale=4.0 * scale, Detail=1.0)
    links.new(tc.outputs["Object"], mask.inputs["Vector"])
    gate = nodes.new("ShaderNodeMapRange")
    set_in(gate, From_Min=0.5, From_Max=0.62, To_Min=0.0, To_Max=1.0)
    links.new(mask.outputs["Fac"], gate.inputs["Value"])
    sc = nodes.new("ShaderNodeMath")
    sc.operation = "MULTIPLY"
    links.new(ramp.outputs[0], sc.inputs[0])
    links.new(gate.outputs[0], sc.inputs[1])
    b1 = nodes.new("ShaderNodeBump")
    set_in(b1, Strength=dents, Distance=0.002)
    links.new(dent.outputs["Fac"], b1.inputs["Height"])
    b2 = nodes.new("ShaderNodeBump")
    set_in(b2, Strength=scratches, Distance=0.0006)
    b2.invert = True
    links.new(sc.outputs[0], b2.inputs["Height"])
    links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    return b2.outputs["Normal"], sc.outputs[0]


def thin_film(nodes, links, lo, hi, scale):
    """Thin-film thickness (nm) drifting over the surface: rainbow bands like oil on metal."""
    tc = nodes.new("ShaderNodeTexCoord")
    nz = nodes.new("ShaderNodeTexNoise")
    set_in(nz, Scale=scale, Detail=2.0, Distortion=1.5)
    links.new(tc.outputs["Object"], nz.inputs["Vector"])
    mr = nodes.new("ShaderNodeMapRange")
    set_in(mr, To_Min=lo, To_Max=hi)
    links.new(nz.outputs["Fac"], mr.inputs["Value"])
    return mr.outputs[0]


def iridescent(nodes, links, stops, noise_scale=2.5):
    """Chromatic shift: the colour slides through a hue ramp with viewing angle and a slow
    noise drift (holographic / pearl enamel). Works under any lighting, unlike thin film."""
    tc = nodes.new("ShaderNodeTexCoord")
    lw = nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.45
    nz = nodes.new("ShaderNodeTexNoise")
    set_in(nz, Scale=noise_scale, Detail=2.0, Distortion=1.0)
    links.new(tc.outputs["Object"], nz.inputs["Vector"])
    add = nodes.new("ShaderNodeMath")
    add.operation = "MULTIPLY_ADD"
    links.new(nz.outputs["Fac"], add.inputs[0])
    add.inputs[1].default_value = 0.9
    links.new(lw.outputs["Facing"], add.inputs[2])
    fr = nodes.new("ShaderNodeMath")
    fr.operation = "FRACT"
    links.new(add.outputs[0], fr.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1)
    els[1].position, els[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = (*col, 1)
    links.new(fr.outputs[0], ramp.inputs["Fac"])
    return ramp.outputs["Color"]


IRIS = {
    "white": [(0.0, (0.82, 0.55, 1.0)), (0.2, (0.5, 0.75, 1.0)), (0.4, (0.5, 1.0, 0.82)),
              (0.6, (1.0, 0.95, 0.5)), (0.8, (1.0, 0.6, 0.72)), (1.0, (0.82, 0.55, 1.0))],
    "red": [(0.0, (0.75, 0.02, 0.06)), (0.25, (0.95, 0.12, 0.05)), (0.5, (1.0, 0.35, 0.12)),
            (0.75, (0.7, 0.03, 0.25)), (1.0, (0.75, 0.02, 0.06))],
}


PAL = {
    "white": dict(frame=(0.78, 0.80, 0.84), frame_rough=0.2, core=(0.9, 0.92, 0.95),
                  tint=(0.92, 0.96, 1.0), glow=(0.12, 0.42, 1.0), groove=(0.02, 0.025, 0.035)),
    "red": dict(frame=(0.42, 0.36, 0.36), frame_rough=0.24, core=(0.55, 0.02, 0.03),
                tint=(1.0, 0.86, 0.84), glow=(1.0, 0.06, 0.02), groove=(0.03, 0.005, 0.006)),
}[COLOR]


def frame_materials():
    m, n, l, p = mat("frame")
    nrm, sc = organic_normal(n, l, 1.0, dents=0.5, scratches=0.8)
    l.new(nrm, p.inputs["Normal"])
    rough = n.new("ShaderNodeMapRange")
    set_in(rough, To_Min=PAL["frame_rough"], To_Max=PAL["frame_rough"] + 0.35)
    l.new(sc, rough.inputs["Value"])
    l.new(rough.outputs[0], p.inputs["Roughness"])
    set_in(p, Base_Color=(*PAL["frame"], 1), Metallic=1.0)
    if STYLE == "enamel":  # chromatic: hue-shifting chrome
        mixc = n.new("ShaderNodeMix")
        mixc.data_type = "RGBA"
        mixc.inputs[0].default_value = 0.55
        mixc.inputs[6].default_value = (*PAL["frame"], 1)
        l.new(iridescent(n, l, IRIS[COLOR], 4.0), mixc.inputs[7])
        l.new(mixc.outputs[2], p.inputs["Base Color"])
    if STYLE == "enamel":  # plus an oil-slick thin film whose thickness drifts
        l.new(thin_film(n, l, 250.0, 950.0, 3.0), p.inputs["Thin Film Thickness"])
        set_in(p, Thin_Film_IOR=1.45)
    g, gn, gl, gp = mat("groove")
    set_in(gp, Base_Color=(*PAL["groove"], 1), Metallic=1.0, Roughness=0.45)
    return m, g


def shell_material():
    m, n, l, p = mat("shell")
    if STYLE == "core":  # frosted, cracked crystal
        nrm, sc = organic_normal(n, l, 1.4, dents=0.6, scratches=0.7)
        tc = n.new("ShaderNodeTexCoord")
        cr = n.new("ShaderNodeTexVoronoi")
        cr.feature = "DISTANCE_TO_EDGE"
        set_in(cr, Scale=14.0)
        l.new(tc.outputs["Object"], cr.inputs["Vector"])
        crk = n.new("ShaderNodeMapRange")  # frosted between the cracks, clear along them
        set_in(crk, From_Min=0.0, From_Max=0.015, To_Min=0.05, To_Max=0.55)
        l.new(cr.outputs["Distance"], crk.inputs["Value"])
        l.new(crk.outputs[0], p.inputs["Roughness"])
        cb = n.new("ShaderNodeBump")  # the cracks are cut into the surface
        set_in(cb, Strength=0.8, Distance=0.0015)
        l.new(cr.outputs["Distance"], cb.inputs["Height"])
        l.new(nrm, cb.inputs["Normal"])
        l.new(cb.outputs["Normal"], p.inputs["Normal"])
        set_in(p, Base_Color=(*PAL["tint"], 1), Transmission_Weight=1.0, IOR=1.31)
    else:  # clear glass / resin with soft pits and fine scratches
        nrm, sc = organic_normal(n, l, 1.2, dents=0.3 if STYLE == "enamel" else 0.6, scratches=0.6)
        rough = n.new("ShaderNodeMapRange")
        set_in(rough, To_Min=0.01, To_Max=0.08)
        l.new(sc, rough.inputs["Value"])
        l.new(rough.outputs[0], p.inputs["Roughness"])
        l.new(nrm, p.inputs["Normal"])
        set_in(p, Base_Color=(*PAL["tint"], 1), Transmission_Weight=1.0, IOR=1.45)
        if STYLE == "enamel":
            l.new(thin_film(n, l, 300.0, 650.0, 2.0), p.inputs["Thin Film Thickness"])
            set_in(p, Thin_Film_IOR=1.5)
    return m


def core_material():
    m, n, l, p = mat("core")
    tc = n.new("ShaderNodeTexCoord")
    if STYLE == "liquid":
        # flowing liquid: warped waves as bump, a slow swirl in the colour
        wave = n.new("ShaderNodeTexWave")
        set_in(wave, Scale=2.2, Distortion=2.5, Detail=2.0)
        wave.wave_profile = "SIN"
        l.new(tc.outputs["Object"], wave.inputs["Vector"])
        bump = n.new("ShaderNodeBump")
        set_in(bump, Strength=0.12, Distance=0.002)
        l.new(wave.outputs["Fac"], bump.inputs["Height"])
        l.new(bump.outputs["Normal"], p.inputs["Normal"])
        if COLOR == "white":  # liquid silver: bright with cool blue currents
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].color = (0.22, 0.42, 0.85, 1)
            ramp.color_ramp.elements[1].color = (0.95, 0.97, 1.0, 1)
            l.new(wave.outputs["Fac"], ramp.inputs["Fac"])
            l.new(ramp.outputs["Color"], p.inputs["Base Color"])
            set_in(p, Metallic=0.75, Roughness=0.05)
        else:  # liquid red: deep, glossy, a little translucent
            ramp = n.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].color = (0.18, 0.0, 0.01, 1)
            ramp.color_ramp.elements[1].color = (0.75, 0.03, 0.04, 1)
            l.new(wave.outputs["Fac"], ramp.inputs["Fac"])
            l.new(ramp.outputs["Color"], p.inputs["Base Color"])
            set_in(p, Roughness=0.04, Coat_Weight=1.0, Coat_Roughness=0.02, Subsurface_Weight=0.4)
    elif STYLE == "enamel":
        # glossy enamel with a hairline cloisonne crackle
        vor = n.new("ShaderNodeTexVoronoi")
        vor.feature = "DISTANCE_TO_EDGE"
        set_in(vor, Scale=40.0)
        l.new(tc.outputs["Object"], vor.inputs["Vector"])
        bump = n.new("ShaderNodeBump")
        set_in(bump, Strength=0.15, Distance=0.0008)
        l.new(vor.outputs["Distance"], bump.inputs["Height"])
        l.new(bump.outputs["Normal"], p.inputs["Normal"])
        l.new(iridescent(n, l, IRIS[COLOR]), p.inputs["Base Color"])
        set_in(p, Roughness=0.15, Coat_Weight=1.0, Coat_Roughness=0.02)
        l.new(thin_film(n, l, 250.0, 950.0, 2.5), p.inputs["Thin Film Thickness"])
        set_in(p, Thin_Film_IOR=1.6)
    else:  # glowing core, softly varying
        nz = n.new("ShaderNodeTexNoise")
        set_in(nz, Scale=8.0, Detail=3.0)
        l.new(tc.outputs["Object"], nz.inputs["Vector"])
        mr = n.new("ShaderNodeMapRange")
        set_in(mr, To_Min=1.0 if COLOR == "white" else 0.45, To_Max=2.6 if COLOR == "white" else 1.2)
        l.new(nz.outputs["Fac"], mr.inputs["Value"])
        l.new(mr.outputs[0], p.inputs["Emission Strength"])
        set_in(p, Base_Color=(*PAL["core"], 1), Emission_Color=(*PAL["glow"], 1), Roughness=0.3)
    return m


FRAME, GROOVE = frame_materials()
SHELL = shell_material()
CORE = core_material()
BUBBLE, _bn, _bl, _bp = mat("bubble")
set_in(_bp, Transmission_Weight=1.0, IOR=0.75, Roughness=0.0)  # air inside liquid


# ---------------------------------------------------------------- geometry
def area2(c):
    return sum(c[i][0] * c[(i + 1) % len(c)][1] - c[(i + 1) % len(c)][0] * c[i][1] for i in range(len(c))) / 2


def offset_contours(contours, d):
    """Grows (d > 0) or shrinks the filled letter by d metres. Sharp corners get a bevel
    join instead of a long miter (Blender's own curve offset spikes on the W's V notch).
    Contour 0 is the outline, the rest are holes; points are metres, y up."""
    out = []
    for ci, c in enumerate(contours):
        sign = 1 if area2(c) > 0 else -1          # +1: counter-clockwise
        dd = d if ci == 0 else -d                 # holes move the other way
        n = len(c)
        pts = []
        for i in range(n):
            p0, p1, p2 = Vector(c[i - 1]), Vector(c[i]), Vector(c[(i + 1) % n])
            e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
            n1 = Vector((e1.y, -e1.x)) * sign      # outward normal of each edge
            n2 = Vector((e2.y, -e2.x)) * sign
            bis = n1 + n2
            cos_half = max(bis.length / 2, 1e-6)
            miter = 1 / cos_half
            if miter > 2.0:
                pts += [tuple(p1 + n1 * dd), tuple(p1 + n2 * dd)]
            else:
                pts.append(tuple(p1 + bis.normalized() * dd * miter))
        out.append(pts)
    return out


def curve_obj(name, contours, offsets, z_lo, z_hi, bevel):
    """A filled 2D curve made of the letter offset by each value in offsets (several offsets
    in one curve fill even-odd, so two make a ring), solid from z_lo to z_hi with a round
    bevel. The bevel widens the outline by its depth, so the offsets are reduced by it."""
    base = [[(x * U, -y * U) for x, y in c] for c in contours]
    if not isinstance(offsets, (list, tuple)):
        offsets = [offsets]
    half = (z_hi - z_lo) / 2
    bevel = min(bevel, half * 0.95)
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = max(half - bevel, 0.0001)
    cu.bevel_depth = bevel
    cu.bevel_resolution = 5
    for j, off in enumerate(offsets):
        # the outer ring edge shrinks by the bevel, an inner (ring hole) edge grows by it
        for c in offset_contours(base, off - bevel if j == 0 else off + bevel):
            sp = cu.splines.new("POLY")
            sp.points.add(len(c) - 1)
            for i, (x, y) in enumerate(c):
                sp.points[i].co = (x, y, 0, 1)
            sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(ob)
    ob.location.z = (z_lo + z_hi) / 2
    return to_mesh(ob)


def to_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    mo = bpy.data.objects.new(ob.name, me)
    scene.collection.objects.link(mo)
    mo.location = ob.location
    bpy.data.objects.remove(ob)
    return mo


def inside(pt, polys):
    x, y = pt
    hit = False
    for poly in polys:
        for j in range(len(poly)):
            (x1, y1), (x2, y2) = poly[j - 1], poly[j]
            if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
                hit = not hit
    return hit


def bubbles(i, contours, k, off, z_lo, z_hi):
    """Liquid style: a few air bubbles caught between the liquid and the clear shell."""
    import random
    rnd = random.Random(i * 7919)
    base = [[(x * U, -y * U) for x, y in c] for c in contours]
    obs = []
    for n in range(40):
        if len(obs) >= 9:
            break
        r = k(rnd.uniform(0.004, 0.009))
        foot = offset_contours(base, off - r * 1.4)
        xs = [p[0] for p in foot[0]]
        ys = [p[1] for p in foot[0]]
        pt = (rnd.uniform(min(xs), max(xs)), rnd.uniform(min(ys), max(ys)))
        if not inside(pt, foot) or z_hi - z_lo < 2.2 * r:
            continue
        me = bpy.data.meshes.new(f"bub{i}_{n}")
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(me.name, me)
        scene.collection.objects.link(ob)
        ob.location = (pt[0], pt[1], rnd.uniform(z_lo + r, z_hi - r * 1.2))
        ob.scale.z = 0.75
        me.materials.append(BUBBLE)
        ob.visible_shadow = False
        obs.append(ob)
    return obs


def build_glyph(i, g):
    """Profile, outside in: round outer rim (body) -> raised rim band with its own curved
    edge -> groove (the body's dark top) -> ledge -> clear shell domed over it -> core."""
    s = g["scale"]
    k = lambda v: v * s
    c = g["contours"]
    zf = k(DEPTH)                     # groove floor = top of the body
    ztop = zf + k(GROOVE_D)           # rim band top
    body = curve_obj(f"body{i}", c, k(FAT) + k(RIM_ROUND), -k(DEPTH), zf, k(RIM_ROUND))
    body.data.materials.append(FRAME)
    body.data.materials.append(GROOVE)
    for p in body.data.polygons:      # the top cap is the groove floor
        if p.normal.z > 0.99 and p.center.z > zf - k(RIM_ROUND) * 0.5 - (zf + k(DEPTH)) / 2:
            p.material_index = 1
    rim = curve_obj(f"rim{i}", c, [k(FAT), k(FAT) - k(RIM_BAND)], zf - k(0.002), ztop, k(0.004))
    rim.data.materials.append(FRAME)
    inner = k(FAT) - k(RIM_BAND) - k(GROOVE_W)
    ledge_top = ztop - k(LEDGE)
    ledge = curve_obj(f"ledge{i}", c, inner, zf - k(0.002), ledge_top, k(0.002))
    ledge.data.materials.append(GROOVE)
    shell = curve_obj(f"shell{i}", c, inner - k(0.001), ledge_top - k(0.0005), ztop + k(SHELL_RISE),
                      k(SHELL_ROUND))
    shell.data.materials.append(SHELL)
    # glass would block the lights from the core (refractive caustics are off): let light through
    shell.visible_shadow = False
    core = curve_obj(f"core{i}", c, inner - k(0.001) - k(CORE_INSET), ledge_top + k(0.001),
                     ztop + k(SHELL_RISE) * 0.35, k(CORE_ROUND))
    core.data.materials.append(CORE)
    parts = [body, rim, ledge, shell, core]
    if STYLE == "liquid":
        parts += bubbles(i, c, k, inner - k(0.001) - k(SHELL_ROUND), ztop + k(SHELL_RISE) * 0.35,
                         ztop + k(SHELL_RISE))
    for ob in parts:
        for p in ob.data.polygons:
            p.use_smooth = True
        ob.parent = root


data = json.load(open(SRC))
for i, g in enumerate(data["glyphs"]):
    build_glyph(i, g)

# ---------------------------------------------------------------- lights and camera
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
grad = world.node_tree.nodes.new("ShaderNodeTexGradient")
tc = world.node_tree.nodes.new("ShaderNodeTexCoord")
ramp = world.node_tree.nodes.new("ShaderNodeValToRGB")
world.node_tree.links.new(tc.outputs["Generated"], grad.inputs["Vector"])
mp = world.node_tree.nodes.new("ShaderNodeMapping")
mp.inputs["Rotation"].default_value = (0, math.radians(-90), 0)
world.node_tree.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
world.node_tree.links.new(mp.outputs["Vector"], grad.inputs["Vector"])
world.node_tree.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
ramp.color_ramp.elements[0].color = (0.004, 0.005, 0.008, 1)
ramp.color_ramp.elements[1].color = (0.09, 0.1, 0.13, 1)
world.node_tree.links.new(ramp.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.0


def area(name, loc, rot, size, energy, color=(1, 1, 1), shape="RECTANGLE", sy=None):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = energy
    ld.color = color
    ld.shape = shape
    ld.size = size
    if sy:
        ld.size_y = sy
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    scene.collection.objects.link(ob)
    return ob


# soft strips so the faces read as clean bands, not hard glare (owner: reflections too strong)
area("key_top", (0, -3.0, 4.0), (35, 0, 0), 9.0, 1000, sy=1.2)
area("fill_low", (0, -6.0, -2.4), (-62, 0, 0), 10.0, 380, color=(0.85, 0.9, 1.0), sy=1.5)
area("rim_left", (-6, 1.5, 1.0), (90, 0, -110), 3.0, 900, color=(1.0, 0.9, 0.8), sy=1.0)
area("rim_right", (6, 1.5, 0.6), (90, 0, 110), 3.0, 900, color=(0.8, 0.9, 1.0), sy=1.0)

def panel(name, loc, rot, sx, sy, strength, color=(1, 1, 1)):
    """Emissive card seen only in reflections: gives chrome and glass something to mirror."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, 1)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    ob.data.materials.append(m)
    ob.visible_camera = False
    ob.visible_shadow = False
    ob.visible_diffuse = False  # mirrored only, it does not light the letters
    return ob


# behind and above the camera: a wide soft ceiling and a horizon band the faces mirror
panel("ref_ceiling", (0, -12, 7), (-60, 0, 0), 30, 7, 1.1)
panel("ref_band", (0, -16, 0.8), (-90, 0, 0), 34, 1.4, 3.0, (0.95, 0.97, 1.0))
panel("ref_floor", (0, -10, -6), (-120, 0, 0), 30, 6, 0.6, (0.6, 0.7, 0.9))
if STYLE == "core":
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6

target = bpy.data.objects.new("aim", None)
scene.collection.objects.link(target)
target.location = (0, 0, -0.05)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.location = (0, -9.5, -3.6)  # low, looking up (owner: the letters feel huge)
cam.data.lens = 56
tr = cam.constraints.new("TRACK_TO")
tr.target = target
tr.track_axis = "TRACK_NEGATIVE_Z"
tr.up_axis = "UP_Y"
scene.camera = cam

if SAVE:
    bpy.ops.wm.save_as_mainfile(filepath=SAVE)
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("WROTE", OUT)
