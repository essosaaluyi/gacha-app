# PROVISIONAL — renders the challenge title "BREAK THE / WALL BARRIER!!!" used by
# components/battle/DefenseChallengeCut.tsx.
#
# Two stacked lines in Dela Gothic One (OFL, tools/slotfx/fonts). Each line is a
# chrome face (white -> ice blue -> cobalt, top to bottom), a gold bevel, a heavy
# navy keyline and a thin bright outer stroke, leaning forward and rising to the
# right. Rendered with Cycles on a transparent film, one PNG per line so the
# page can slam them in separately.
#
#   blender --background --factory-startup --python-exit-code 1 \
#       --python tools/battle-titles/render_break_title.py -- <out dir> [samples] [--blend file]

import argparse, math, os, sys
import bpy

parser = argparse.ArgumentParser()
parser.add_argument("out_dir")
parser.add_argument("samples", nargs="?", type=int, default=64)
parser.add_argument("--blend")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "..", "slotfx", "fonts", "DelaGothicOne-Regular.ttf")
os.makedirs(args.out_dir, exist_ok=True)

LINES = [
    # name, text, size (Blender units), output width px
    ("line1", "BREAK THE", 1.0, 1400),
    ("line2", "WALL BARRIER!!!", 1.0, 2400),
]
LEAN = 0.16          # italic shear
EXTRUDE = 0.07
BEVEL = 0.0  # overlapping glyph contours turn a bevel into seams inside the letters
KEY_OFFSET = 0.075   # navy keyline fattening
STROKE_OFFSET = 0.085  # bright outer stroke fattening


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "CUDA"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"
    except Exception:
        pass
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    return scene


def world(scene):
    # Studio gradient: bright sky above, dark floor, a hot horizon band — the
    # chrome face reads its colour from this reflection.
    w = bpy.data.worlds.new("Studio")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.40
    cr.elements[0].color = (0.01, 0.015, 0.03, 1)
    cr.elements[1].position = 0.62
    cr.elements[1].color = (1.6, 1.8, 2.2, 1)
    e = cr.elements.new(0.50)
    e.color = (0.05, 0.12, 0.35, 1)
    e = cr.elements.new(0.53)
    e.color = (2.4, 2.2, 1.8, 1)
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.0
    nt.links.new(bg.outputs[0], out.inputs[0])


def principled(name, color, metallic, rough, emit=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = emit_strength
    return m


def face_material():
    # Front faces: chrome with a vertical colour ramp. Sides / bevel: gold.
    m = bpy.data.materials.new("Face")
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    p = nodes["Principled BSDF"]
    out = nodes["Material Output"]

    tc = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    links.new(sep.outputs["Y"], ramp.inputs["Fac"])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.0, 0.03, 0.28, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (1.0, 1.0, 1.0, 1)
    e = cr.elements.new(0.47)
    e.color = (0.05, 0.30, 1.0, 1)
    e = cr.elements.new(0.50)
    e.color = (0.92, 0.98, 1.0, 1)
    e = cr.elements.new(0.75)
    e.color = (0.70, 0.90, 1.0, 1)
    links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Metallic"].default_value = 0.55
    p.inputs["Roughness"].default_value = 0.22
    p.inputs["Emission Color"].default_value = (0.25, 0.55, 1.0, 1)
    links.new(ramp.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.35

    gold = nodes.new("ShaderNodeBsdfPrincipled")
    gold.inputs["Base Color"].default_value = (1.0, 0.72, 0.28, 1)
    gold.inputs["Metallic"].default_value = 1.0
    gold.inputs["Roughness"].default_value = 0.2
    gold.inputs["Emission Color"].default_value = (1.0, 0.6, 0.15, 1)
    gold.inputs["Emission Strength"].default_value = 0.25

    # Front-facing (normal toward camera, +Z in object space) -> face shader.
    geo = nodes.new("ShaderNodeNewGeometry")
    vt = nodes.new("ShaderNodeVectorTransform")
    vt.vector_type = "NORMAL"
    vt.convert_from = "WORLD"
    vt.convert_to = "OBJECT"
    links.new(geo.outputs["Normal"], vt.inputs[0])
    nsep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(vt.outputs[0], nsep.inputs[0])
    gate = nodes.new("ShaderNodeMapRange")
    gate.inputs["From Min"].default_value = 0.93
    gate.inputs["From Max"].default_value = 0.985
    links.new(nsep.outputs["Z"], gate.inputs["Value"])
    mix = nodes.new("ShaderNodeMixShader")
    links.new(gate.outputs[0], mix.inputs[0])
    links.new(gold.outputs[0], mix.inputs[1])
    links.new(p.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def text_obj(name, body, size, offset, extrude, bevel, z, mat):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.shear = LEAN
    cu.offset = offset
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.bevel_resolution = 4
    cu.space_character = 0.96
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    ob.location.z = z
    ob.data.materials.append(mat)
    return ob


def render_line(scene, key, body, size, width_px):
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)

    face = face_material()
    navy = principled("Keyline", (0.003, 0.006, 0.025), 0.0, 0.85)
    stroke = principled("Stroke", (0.7, 0.92, 1.0), 0.0, 0.4, emit=(0.55, 0.85, 1.0), emit_strength=2.2)

    grp = []
    grp.append(text_obj(key + "_face", body, size, 0.0, EXTRUDE, BEVEL, 0.0, face))
    grp.append(text_obj(key + "_key", body, size, KEY_OFFSET, EXTRUDE * 0.6, 0.0, -EXTRUDE - 0.05, navy))
    # The keyline is pushed down-right so it also reads as the letters' depth.
    grp[-1].location.x += 0.035
    grp[-1].location.y -= 0.05
    # The bright outer stroke is drawn by the page (CSS drop shadows): a fattened
    # curve grows miter spikes on sharp corners such as W and !.

    # Rising to the right.
    for ob in grp:
        ob.rotation_euler = (0, 0, math.radians(4.5))

    bpy.context.view_layer.update()
    xs, ys = [], []
    for ob in grp:
        for c in ob.bound_box:
            v = ob.matrix_world @ __import__("mathutils").Vector(c)
            xs.append(v.x)
            ys.append(v.y)
    pad = 0.12
    minx, maxx, miny, maxy = min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad
    w, h = maxx - minx, maxy - miny

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(w, h)
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = ((minx + maxx) / 2, (miny + maxy) / 2, 10)
    scene.camera = cam

    scene.render.resolution_x = width_px
    scene.render.resolution_y = max(2, round(width_px * h / w))
    scene.render.resolution_percentage = 100
    if w < h:
        cam_data.sensor_fit = "VERTICAL"

    # Key light from upper left, rim from the right, both soft.
    for nm, loc, energy, color in [
        ("Key", (-4, 4, 6), 900, (1.0, 0.97, 0.92)),
        ("Rim", (6, -2, 3), 600, (0.55, 0.8, 1.0)),
    ]:
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy = energy
        ld.size = 4
        ld.color = color
        lo = bpy.data.objects.new(nm, ld)
        lo.location = loc
        bpy.context.collection.objects.link(lo)
        d = __import__("mathutils").Vector((0, 0, 0)) - lo.location
        lo.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = os.path.join(args.out_dir, f"break-title-{key}.v1.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", scene.render.filepath, scene.render.resolution_x, scene.render.resolution_y)


scene = reset()
world(scene)
for key, body, size, width in LINES:
    render_line(scene, key, body, size, width)
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=args.blend)
