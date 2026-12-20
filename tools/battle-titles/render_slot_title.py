# PROVISIONAL — pachislot-grade title lettering for the battle cuts
# (first use: "BREAK THE / WALL BARRIER!!!" in components/battle/DefenseChallengeCut).
#
# Smart-slot titles are built in layers: a chrome/lacquer face, a thin dark
# groove, a machined gold chisel bevel, a heavy black keyline and a thin gold
# outer edge. Real bevel geometry on font outlines breaks on overlapping glyph
# contours, so this works like a layer-style stack instead, in Blender:
#
#   1. Workbench renders the line flat (2x supersampled) -> ink mask.
#   2. numpy turns the mask into a signed distance field, and the field into a
#      height profile (the layer stack) -> tangent normal map + zone masks.
#   3. Cycles renders a plane carrying those maps, lit by a painted studio
#      environment: chisel facets pointing up catch the key softbox, right
#      facets the cyan rim, left the warm fill, downward facets go dark.
#
#   blender --background --factory-startup --python-exit-code 1 \
#       --python tools/battle-titles/render_slot_title.py -- <out dir> [samples] [--only line2]

import argparse, math, os, sys
import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("out_dir")
parser.add_argument("samples", nargs="?", type=int, default=128)
parser.add_argument("--only")
parser.add_argument("--version", default="v2")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
OUT = os.path.abspath(args.out_dir)
os.makedirs(OUT, exist_ok=True)

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "..", "slotfx", "fonts", "DelaGothicOne-Regular.ttf")

LINES = [
    # key, text, output width px, face palette
    ("line1", "BREAK THE", 1500, "blue"),
    ("line2", "WALL BARRIER!!!", 2600, "blue"),
    ("break", "BREAK!!", 2200, "fire"),
    ("blocked", "BLOCKED...", 2200, "steel"),
    # v3 (owner 2026-12-15): Codex's Monolith Wall summon; bolder and tighter.
    ("m1", "BREAK THE", 1700, "blue"),
    ("m2", "MONOLITH WALL!!!", 2800, "blue"),
]

# Face colour ramps, bottom (0) to top (1) of the ink. Each has a hard
# "chrome horizon" a little below the middle.
PALETTES = {
    "blue": [
        (0.00, (0.00, 0.02, 0.22)), (0.30, (0.02, 0.18, 0.85)),
        (0.47, (0.20, 0.62, 1.00)), (0.50, (0.90, 0.98, 1.00)),
        (0.53, (0.55, 0.86, 1.00)), (0.80, (0.85, 0.96, 1.00)),
        (1.00, (1.00, 1.00, 1.00)),
    ],
    "fire": [
        (0.00, (0.25, 0.00, 0.00)), (0.30, (0.85, 0.06, 0.00)),
        (0.47, (1.00, 0.38, 0.02)), (0.50, (1.00, 0.95, 0.75)),
        (0.53, (1.00, 0.72, 0.18)), (0.80, (1.00, 0.92, 0.55)),
        (1.00, (1.00, 1.00, 0.92)),
    ],
    "steel": [
        (0.00, (0.02, 0.02, 0.03)), (0.30, (0.16, 0.17, 0.20)),
        (0.47, (0.38, 0.40, 0.45)), (0.50, (0.88, 0.90, 0.95)),
        (0.53, (0.50, 0.52, 0.58)), (0.80, (0.72, 0.74, 0.80)),
        (1.00, (0.92, 0.93, 0.96)),
    ],
}
LEAN = 0.18            # italic shear
ROTATE_DEG = 4.0       # rising to the right
SS = 2                 # supersampling for the field
# Layer stack, as fractions of the cap height (outside -> inside). Dela Gothic
# strokes are ~0.2 cap wide, so the bevel + groove must stay well under 0.1.
OUTER_GOLD = 0.030     # thin gold edge outside the keyline
KEYLINE = 0.075        # black keyline
RIM = 0.062            # machined gold chisel bevel
GROOVE = 0.012         # dark groove between bevel and face
DOME = 0.07            # the face swells toward its middle over this distance
MARGIN = 0.18          # empty border (for the page's glow)
EXTRUDE = 0.10         # depth of the black block under the letters
EXTRUDE_SLANT = 0.35   # px right per px down
# Tracking and extra weight (fraction of cap height, grown round so no spikes).
SPACING = float(os.environ.get("TITLE_SPACING", "0.97"))
BOLD = float(os.environ.get("TITLE_BOLD", "0"))
BLUR = 3               # box radius (supersampled px) that smooths the field's steps


def box_blur(a, r, axis):
    """Box filter along one axis via cumulative sums (edge-extended)."""
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def soften(a, r, passes=3):
    for _ in range(passes):
        a = box_blur(box_blur(a, r, 0), r, 1)
    return a


# ---------------------------------------------------------------- field maths

def row_distance(mask):
    """Distance along each row from a True pixel to the nearest False pixel."""
    h, w = mask.shape
    idx = np.arange(w, dtype=np.float32)[None, :].repeat(h, 0)
    big = np.float32(1e6)
    left = np.where(~mask, idx, -big)
    left = np.maximum.accumulate(left, axis=1)
    right = np.where(~mask, idx, big)
    right = np.minimum.accumulate(right[:, ::-1], axis=1)[:, ::-1]
    return np.minimum(idx - left, right - idx)


def edt(mask, cap):
    """Euclidean distance (capped) from True pixels to the nearest False one."""
    g = np.minimum(row_distance(mask), cap + 1).astype(np.float32)
    h = g.shape[0]
    pad = np.full((cap, g.shape[1]), cap + 1, np.float32)
    gp = np.concatenate([pad, g, pad], 0) ** 2
    d2 = g ** 2
    for s in range(1, cap + 1):
        s2 = np.float32(s * s)
        d2 = np.minimum(d2, gp[cap - s:cap - s + h] + s2)
        d2 = np.minimum(d2, gp[cap + s:cap + s + h] + s2)
    return np.sqrt(d2)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def downsample(a, f):
    h, w = a.shape[0] // f, a.shape[1] // f
    a = a[: h * f, : w * f]
    return a.reshape(h, f, w, f, *a.shape[2:]).mean(axis=(1, 3))


# ---------------------------------------------------------------- scene bits

def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


def make_text(body):
    cu = bpy.data.curves.new("title", "FONT")
    cu.body = body
    cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    cu.size = 1.0
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.shear = LEAN
    cu.space_character = SPACING
    # Tight tracking welds thin glyphs together; give each '!' its own room.
    bang_kern = int(os.environ.get("TITLE_BANG_KERN", "0"))
    for i, ch in enumerate(body):
        if ch == "!" and i > 0:
            cu.body_format[i].kerning = bang_kern
    ob = bpy.data.objects.new("title", cu)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler.z = math.radians(ROTATE_DEG)
    bpy.context.view_layer.update()
    return ob


def ortho_camera(cx, cy, width, height):
    cd = bpy.data.cameras.new("cam")
    cd.type = "ORTHO"
    cd.ortho_scale = max(width, height)
    cd.sensor_fit = "HORIZONTAL" if width >= height else "VERTICAL"
    cam = bpy.data.objects.new("cam", cd)
    bpy.context.collection.objects.link(cam)
    cam.location = (cx, cy, 10)
    bpy.context.scene.camera = cam
    return cam


def render_mask(key, body, width_px):
    scene = bpy.context.scene
    clear_scene()
    ob = make_text(body)
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    minx, maxx = min(p.x for p in pts), max(p.x for p in pts)
    miny, maxy = min(p.y for p in pts), max(p.y for p in pts)
    # Cap height in the text's own (unrotated) frame; the tilt would inflate it.
    cap_h = ob.dimensions.y
    m = cap_h * (MARGIN + OUTER_GOLD + KEYLINE + BOLD)
    minx, maxx, miny, maxy = minx - m, maxx + m, miny - m, maxy + m
    w, h = maxx - minx, maxy - miny
    ortho_camera((minx + maxx) / 2, (miny + maxy) / 2, w, h)

    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "FLAT"
    scene.display.shading.color_type = "SINGLE"
    scene.display.shading.single_color = (1, 1, 1)
    scene.display.render_aa = "32"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = width_px * SS
    scene.render.resolution_y = round(width_px * SS * h / w)
    scene.render.resolution_percentage = 100
    path = os.path.join(OUT, f"_mask-{key}.png")
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(path, check_existing=False)
    W, H = img.size
    alpha = np.array(img.pixels[:], np.float32).reshape(H, W, 4)[..., 3]
    bpy.data.images.remove(img)
    ink_px = cap_h * H / h  # cap height in supersampled pixels
    if BOLD > 0:
        b = BOLD * ink_px
        d_out = edt(alpha <= 0.5, int(math.ceil(b)) + 2)
        alpha = np.where(alpha > 0.5, alpha, np.clip(b + 1.0 - d_out, 0, 1)).astype(np.float32)
    return alpha, ink_px, (w, h)


def build_maps(alpha, ink_px):
    """Layer stack -> normal map, zone masks, face gradient, alpha (all 1x)."""
    inside = alpha > 0.5
    px = lambda f: f * ink_px
    k, og, rim, gr, dome = px(KEYLINE), px(OUTER_GOLD), px(RIM), px(GROOVE), px(DOME)
    cap = int(math.ceil(max(k + og, rim + gr + dome))) + 4

    d_in = edt(inside, cap)
    d_out = edt(~inside, cap)
    # Sub-pixel edge from the antialiased mask.
    sd = np.where(inside, d_in - 0.5, -(d_out - 0.5)) + (alpha - 0.5) * 0.9
    # The capped integer field has steps that read as striping on the bevel.
    sd = soften(sd, BLUR)

    # Drop extrusion: sweep the ink down (and a little right) so the keyline
    # and outer gold wrap a thick block under the letters. Rows run bottom-up.
    ext = inside.copy()
    depth = int(round(px(EXTRUDE)))
    H0, W0 = inside.shape
    for t in range(1, depth + 1):
        dx = int(round(EXTRUDE_SLANT * t))
        src = inside[t:, : W0 - dx] if dx else inside[t:, :]
        ext[: H0 - t, dx:] |= src
    e_in = edt(ext, cap)
    e_out = edt(~ext, cap)
    sdk = soften(np.where(ext, e_in - 0.5, -(e_out - 0.5)), BLUR)
    # Outside the letters the outer layers follow the extruded silhouette.
    sdo = np.where(sd > 0, sd, np.maximum(sd, sdk))

    # Height in pixels (outside -> inside).
    hgt = np.zeros_like(sd)
    # thin gold outer edge: a peaked chisel ridge
    t = np.clip((sdo + k + og) / og, 0, 1)
    outer = 0.55 * og * (1 - np.abs(2 * t - 1))
    hgt = np.where((sdo > -(k + og)) & (sdo <= -k), outer, hgt)
    # keyline + extrusion block: low, with the block leaning down so its
    # bottom face catches a little floor bounce
    hgt = np.where((sdo > -k) & (sd <= 0), 0.15 * rim, hgt)
    # machined gold bevel: rises steeply from the keyline to a sharp crest
    tr = np.clip(sd / rim, 0, 1)
    bevel = 0.15 * rim + 0.95 * rim * (1 - (1 - tr) ** 1.6)
    hgt = np.where((sd > 0) & (sd <= rim), bevel, hgt)
    # groove: a step down
    hgt = np.where((sd > rim) & (sd <= rim + gr), 0.55 * rim, hgt)
    # face: swells gently toward the middle of each stroke
    face = 0.62 * rim + 0.22 * rim * smoothstep(0, dome, sd - rim - gr)
    hgt = np.where(sd > rim + gr, face, hgt)

    # Normals from the height field (array rows go up: Blender images are
    # bottom-up, so +row is +V like the tangent space wants).
    # A light pass keeps the chisel crest crisp but removes single-pixel
    # steps and the medial-axis dots where strokes meet.
    hgt = soften(hgt, 1, passes=2)
    gy, gx = np.gradient(hgt)
    n = np.dstack([-gx, -gy, np.ones_like(hgt)])

    zone_gold = ((sdo > -(k + og)) & (sdo <= -k)) | ((sd > 0) & (sd <= rim))
    zone_dark = ((sdo > -k) & (sd <= 0)) | ((sd > rim) & (sd <= rim + gr))
    zone_face = sd > rim + gr
    a_out = np.clip(sdo + k + og + 0.5, 0, 1)

    # Face gradient: top of the ink (in the line's own tilted frame) -> 1.
    H, W = sd.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ang = math.radians(ROTATE_DEG)
    v = yy * math.cos(ang) - (xx - W / 2) * math.sin(ang)
    ink_v = v[inside]
    grad = np.clip((v - ink_v.min()) / (ink_v.max() - ink_v.min()), 0, 1)

    f = SS
    n = downsample(n / np.linalg.norm(n, axis=2, keepdims=True), f)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    zones = downsample(np.dstack([zone_gold, zone_dark, zone_face]).astype(np.float32), f)
    return n, zones, downsample(grad, f), downsample(a_out, f)


def float_image(name, rgba):
    H, W = rgba.shape[:2]
    img = bpy.data.images.new(name, W, H, alpha=True, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


def studio_world(scene):
    """Equirect studio painted in numpy: key softbox above-front, cyan rim
    right, warm fill left, a horizon strip, dark floor."""
    W, H = 1024, 512
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H
    lon = (u - 0.5) * 2 * math.pi
    lat = (v - 0.5) * math.pi
    LON, LAT = np.meshgrid(lon, lat)
    d = np.dstack([-np.cos(LON) * np.cos(LAT), np.sin(LON) * np.cos(LAT), np.sin(LAT)])
    # Screen axes: the camera looks down -Z, so the plane reflects into +Z;
    # screen up is +Y, screen right is +X.
    col = np.zeros((H, W, 3), np.float32) + np.array([0.012, 0.018, 0.04])

    def blob(center, radius_deg, color, power):
        c = np.array(center, np.float32)
        c /= np.linalg.norm(c)
        cosang = np.clip((d * c).sum(-1), -1, 1)
        ang = np.degrees(np.arccos(cosang))
        k = smoothstep(radius_deg, radius_deg * 0.55, ang)
        return k[..., None] * np.array(color, np.float32) * power

    col += blob((-0.25, 0.75, 0.62), 32, (1.0, 0.96, 0.88), 5.0)   # key
    col += blob((0.85, 0.15, 0.50), 24, (0.45, 0.82, 1.0), 3.2)    # cyan rim
    col += blob((-0.85, -0.05, 0.50), 24, (1.0, 0.55, 0.22), 2.4)  # warm fill
    col += blob((0.0, 0.0, 1.0), 20, (0.75, 0.82, 1.0), 0.9)       # front
    strip = smoothstep(0.10, 0.02, np.abs(d[..., 1] + 0.12)) * (d[..., 2] > 0)
    col += strip[..., None] * np.array([1.0, 1.0, 1.0]) * 2.2       # horizon strip
    floor = smoothstep(-0.2, -0.6, d[..., 1])
    col *= (1 - 0.85 * floor)[..., None]

    rgba = np.dstack([col, np.ones((H, W), np.float32)])
    img = bpy.data.images.new("studio", W, H, alpha=True, float_buffer=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()

    w = bpy.data.worlds.new("Studio")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = img
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(env.outputs[0], bg.inputs[0])
    nt.links.new(bg.outputs[0], out.inputs[0])


def title_material(nmap, zones, grad, alpha, palette="blue"):
    m = bpy.data.materials.new("Title")
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    uv = N.new("ShaderNodeTexCoord")

    def tex(img, interp="Linear"):
        t = N.new("ShaderNodeTexImage")
        t.image = img
        t.interpolation = interp
        t.extension = "EXTEND"
        L.new(uv.outputs["UV"], t.inputs["Vector"])
        return t

    tn, tz, tg, ta = tex(nmap), tex(zones), tex(grad), tex(alpha)
    nm = N.new("ShaderNodeNormalMap")
    nm.space = "TANGENT"
    L.new(tn.outputs["Color"], nm.inputs["Color"])
    sz = N.new("ShaderNodeSeparateColor")
    L.new(tz.outputs["Color"], sz.inputs[0])

    def bsdf(color, metallic, rough, coat=0.0):
        b = N.new("ShaderNodeBsdfPrincipled")
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Metallic"].default_value = metallic
        b.inputs["Roughness"].default_value = rough
        b.inputs["Coat Weight"].default_value = coat
        L.new(nm.outputs[0], b.inputs["Normal"])
        return b

    gold = bsdf((1.0, 0.70, 0.26), 1.0, 0.13)
    dark = bsdf((0.002, 0.003, 0.01), 0.0, 0.22)
    dark.inputs["Specular IOR Level"].default_value = 0.12

    # Face: lacquered chrome-blue, colour from the tilted vertical gradient.
    ramp = N.new("ShaderNodeValToRGB")
    L.new(tg.outputs["Color"], ramp.inputs["Fac"])
    cr = ramp.color_ramp
    cr.interpolation = "LINEAR"
    stops = PALETTES[palette]
    cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
    cr.elements[1].position, cr.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, c in stops[1:-1]:
        e = cr.elements.new(pos)
        e.color = (*c, 1)
    face = bsdf((0.5, 0.7, 1.0), 0.35, 0.10, coat=1.0)
    L.new(ramp.outputs["Color"], face.inputs["Base Color"])
    L.new(ramp.outputs["Color"], face.inputs["Emission Color"])
    face.inputs["Emission Strength"].default_value = 0.55

    mix1 = N.new("ShaderNodeMixShader")
    L.new(sz.outputs[0], mix1.inputs[0])      # gold mask
    L.new(dark.outputs[0], mix1.inputs[1])
    L.new(gold.outputs[0], mix1.inputs[2])
    mix2 = N.new("ShaderNodeMixShader")
    L.new(sz.outputs[2], mix2.inputs[0])      # face mask
    L.new(mix1.outputs[0], mix2.inputs[1])
    L.new(face.outputs[0], mix2.inputs[2])
    tr = N.new("ShaderNodeBsdfTransparent")
    sa = N.new("ShaderNodeSeparateColor")
    L.new(ta.outputs["Color"], sa.inputs[0])
    mix3 = N.new("ShaderNodeMixShader")
    L.new(sa.outputs[0], mix3.inputs[0])
    L.new(tr.outputs[0], mix3.inputs[1])
    L.new(mix2.outputs[0], mix3.inputs[2])
    L.new(mix3.outputs[0], out.inputs["Surface"])
    return m


def render_title(key, body, width_px, palette="blue"):
    alpha, ink_px, (w, h) = render_mask(key, body, width_px)
    n, zones, grad, a = build_maps(alpha, ink_px)
    H, W = a.shape
    one = np.ones((H, W, 1), np.float32)
    nimg = float_image(f"{key}_n", np.dstack([(n + 1) / 2, one]))
    zimg = float_image(f"{key}_z", np.dstack([zones, one]))
    gimg = float_image(f"{key}_g", np.dstack([grad, grad, grad, one[..., 0]]))
    aimg = float_image(f"{key}_a", np.dstack([a, a, a, one[..., 0]]))

    scene = bpy.context.scene
    clear_scene()
    bpy.ops.mesh.primitive_plane_add(size=1)
    plane = bpy.context.active_object
    plane.scale = (W / H, 1, 1)
    plane.data.materials.append(title_material(nimg, zimg, gimg, aimg, palette))
    ortho_camera(0, 0, W / H, 1)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "CUDA"
        prefs.get_devices()
        for dv in prefs.devices:
            dv.use = True
        scene.cycles.device = "GPU"
    except Exception:
        pass
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.film_transparent = True
    scene.render.resolution_x = W
    scene.render.resolution_y = H
    scene.render.filepath = os.path.join(OUT, f"slot-title-{key}.{args.version}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", scene.render.filepath, W, H, "ink", ink_px / SS)


bpy.ops.wm.read_factory_settings(use_empty=True)
studio_world(bpy.context.scene)
for key, body, width, palette in LINES:
    if args.only and key not in args.only.split(","):
        continue
    render_title(key, body, width, palette)
