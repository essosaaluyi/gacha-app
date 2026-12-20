# Blender compositor finish for the slot title card (owner 2026-12-15): bloom, lens flare
# (anamorphic streak + ghosts), star sparkles, chromatic aberration, colour grade.
#
# Input is the flat "plate" from compose-slot-title-odds.cjs with SLOTFX_PLATE=1 (no 2D glow).
#   D:/blender/blender.exe -b --factory-startup -P tools/slotfx/finish-slot-title-blender.py -- \
#     <plate.png> <out.png> <white|red> <alpha|preview>
# alpha   = transparent PNG for the game (glow kept in the alpha, for an additive-looking overlay)
# preview = the same over a dark cinematic background with a vignette, for review
import sys
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
src, out, theme, mode = argv[0], argv[1], argv[2], argv[3]

LOOK = {
    # bloom tint, streak tint, grade gain (warm/cool highlights), grade gamma, saturation
    "white": dict(bloom=(0.62, 0.82, 1.0), streak=(0.75, 0.9, 1.0), gain=(1.02, 1.03, 1.08),
                  gamma=(0.98, 0.99, 1.02), sat=1.06, bg=(0.002, 0.003, 0.009)),
    "red": dict(bloom=(1.0, 0.16, 0.06), streak=(1.0, 0.62, 0.45), gain=(1.08, 1.0, 0.96),
                gamma=(1.0, 0.97, 0.97), sat=1.12, bg=(0.007, 0.001, 0.002)),
}[theme]

img = bpy.data.images.load(src)
W, H = img.size
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.engine = "BLENDER_WORKBENCH"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
if not scene.camera:
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam

tree = bpy.data.node_groups.new("slot_title_finish", "CompositorNodeTree")
tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
scene.compositing_node_group = tree
N, L = tree.nodes, tree.links


def node(kind, **inputs):
    n = N.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def add(a, b):
    m = N.new("ShaderNodeMix")
    m.data_type, m.blend_type = "RGBA", "ADD"
    m.inputs[0].default_value = 1.0
    L.new(a, m.inputs[6])
    L.new(b, m.inputs[7])
    return m.outputs[2]


def glare(source, kind, **inputs):
    g = node("CompositorNodeGlare", Type=kind, Quality="High", **inputs)
    L.new(source, g.inputs["Image"])
    return g.outputs["Glare"]


src_node = N.new("CompositorNodeImage")
src_node.image = img

# Glares read a pushed copy so only the real highlights (metal faces, glints, lit cards) cross
# the thresholds; the base image itself is not brightened.
hot = node("CompositorNodeExposure", Exposure=0.7)
L.new(src_node.outputs["Image"], hot.inputs["Image"])
H_ = hot.outputs["Image"]

tint = lambda c: (*c, 1.0)
glows = [
    # tight bloom: the premium "glow" on letters and the lit cards
    glare(H_, "Bloom", Threshold=1.0, Smoothness=0.5, Strength=0.7, Size=0.5,
          Tint=tint(LOOK["bloom"]), Saturation=1.0),
    # wide soft haze around the whole title
    glare(H_, "Fog Glow", Threshold=1.35, Smoothness=0.6, Strength=0.14, Size=0.9,
          Tint=tint(LOOK["bloom"])),
    # anamorphic lens streak (horizontal) from the hottest points
    glare(H_, "Streaks", Threshold=1.55, Strength=0.45, Streaks=2, **{"Streaks Angle": 0.0},
          Fade=0.985, Iterations=5, **{"Color Modulation": 0.15}, Tint=tint(LOOK["streak"])),
    # star sparkles (4-point cross, tilted) on the glints and sharp highlights
    glare(H_, "Streaks", Threshold=1.6, Strength=0.5, Streaks=4, **{"Streaks Angle": 0.7854},
          Fade=0.93, Iterations=4, **{"Color Modulation": 0.3}),
    # lens-flare ghosts mirrored through the frame centre
    glare(H_, "Ghosts", Threshold=1.5, Strength=0.32, Iterations=4,
          **{"Color Modulation": 0.6}, Tint=tint(LOOK["streak"])),
]
glow = glows[0]
for g in glows[1:]:
    glow = add(glow, g)

# Grade the base: highlight gain + gamma for colour, an S-curve for contrast, a little saturation.
cb = N.new("CompositorNodeColorBalance")
L.new(src_node.outputs["Image"], cb.inputs[0])
cb.inputs[6].default_value = tint(LOOK["gamma"])
cb.inputs[8].default_value = tint(LOOK["gain"])
curve = N.new("CompositorNodeCurveRGB")
c = curve.mapping.curves[3]
c.points[0].location = (0.0, 0.0)
c.points[1].location = (1.0, 1.0)
c.points.new(0.25, 0.15)   # deeper shadows: crisper letter edges against the dark
c.points.new(0.72, 0.84)   # brighter upper mids: more "chrome"
curve.mapping.update()
L.new(cb.outputs[0], curve.inputs["Image"])
sat = node("CompositorNodeHueSat", Saturation=LOOK["sat"])
L.new(curve.outputs[0], sat.inputs["Image"])

lit = add(sat.outputs[0], glow)

# a touch of chromatic aberration at the frame edges (cinematic lens)
lens = node("CompositorNodeLensdist", Distortion=0.0, Dispersion=0.012, Fit=False)
L.new(lit, lens.inputs["Image"])
final = lens.outputs[0]

# Alpha: keep the glow visible on a transparent background (alpha = max(alpha, brightest channel)).
sep = N.new("CompositorNodeSeparateColor")
L.new(final, sep.inputs[0])


def mx(a, b, op="MAXIMUM"):
    m = N.new("ShaderNodeMath")
    m.operation = op
    L.new(a, m.inputs[0])
    if isinstance(b, float):
        m.inputs[1].default_value = b
    else:
        L.new(b, m.inputs[1])
    return m.outputs[0]


alpha = mx(mx(mx(sep.outputs["Red"], sep.outputs["Green"]), sep.outputs["Blue"]), sep.outputs["Alpha"])
alpha = mx(alpha, 1.0, "MINIMUM")
comb = N.new("CompositorNodeCombineColor")
for ch in ("Red", "Green", "Blue"):
    L.new(sep.outputs[ch], comb.inputs[ch])
L.new(alpha, comb.inputs["Alpha"])
result = comb.outputs[0]

if mode == "preview":
    scene.render.film_transparent = False
    bg = N.new("CompositorNodeRGB")
    bg.outputs[0].default_value = (*LOOK["bg"], 1.0)
    over = N.new("CompositorNodeAlphaOver")
    L.new(bg.outputs[0], over.inputs["Background"])
    L.new(result, over.inputs["Foreground"])
    # vignette: soft ellipse multiplied in
    ell = node("CompositorNodeEllipseMask", Size=(0.95, 1.15))
    blur = node("CompositorNodeBlur", Size=(260.0, 260.0))
    L.new(ell.outputs[0], blur.inputs["Image"])
    vig = N.new("ShaderNodeMix")
    vig.data_type, vig.blend_type = "RGBA", "MULTIPLY"
    vig.inputs[0].default_value = 0.8
    L.new(over.outputs[0], vig.inputs[6])
    L.new(blur.outputs[0], vig.inputs[7])
    result = vig.outputs[2]

out_node = N.new("NodeGroupOutput")
L.new(result, out_node.inputs[0])

scene.render.filepath = out
bpy.ops.render.render(write_still=True)
print("WROTE", out)
