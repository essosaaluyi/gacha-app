"""Cabinet A test-play stills (owner 2026-11-28: try the new cabinet as a picture first).

Renders the fixed game camera (1920x1080) without the preview overlay, the player card and the three
table cards, because the live game draws those itself. Writes WebP straight into public/ (versioned):
  cabinet-a-test.<ver>.webp            whole cabinet, DRAW lit, rest pose
  cabinet-a-draw-press.<ver>.webp      DRAW press sprite: PRESS_FRAMES crops side by side, travel 0 -> .025
  cabinet-a-draw-off.<ver>.webp        DRAW crop, LED off (locked / dealing)
With knob=3d the handle is left to three.js instead: the still has the handle invisible to the camera (its
shadow and reflections stay), plus cabinet-a-pocket-off.<ver>.webp, the pocket crop with the LED off.
Every crop is cut from a FULL-frame render with the same seed (owner: only the handle may move; border
renders denoise differently, so the whole pocket appeared to jump). Crop: x 1580-1900, y 200-500.

  blender -b --factory-startup --python tools/blender/cab_a_web_still.py -- ver=v3 samples=128
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
import cab_a_draw  # noqa: E402
import cab_a_look2  # noqa: E402
import cab_a_rig as rig  # noqa: E402

DRAW_CROP = (1580, 200, 1900, 500)
WELLS_CROP = (480, 740, 1450, 1080)        # the three sockets (x0, y0, x1, y1)
PRESS_FRAMES = 6


def crop(png, box):
    """Pixels of a 1920x1080 PNG inside box (x0, y0, x1, y1, top-left origin), bottom-up rows like Blender."""
    im = bpy.data.images.load(str(png))
    a = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)
    bpy.data.images.remove(im)
    x0, y0, x1, y1 = box
    return a[1080 - y1:1080 - y0, x0:x1]


def full_frame(png):
    im = bpy.data.images.load(str(png))
    a = np.array(im.pixels[:], dtype=np.float32).reshape(1080, 1920, 4)
    bpy.data.images.remove(im)
    return a


def save_webp(arr, path, quality):
    h, w = arr.shape[:2]
    im = bpy.data.images.new(path.stem, w, h, alpha=False)
    im.pixels.foreach_set(arr.ravel())
    im.filepath_raw = str(path)
    im.file_format = "WEBP"
    im.save(quality=quality)
    bpy.data.images.remove(im)
    print("Saved:", path)


def seamless(on):
    """Owner 2026-11-30: the table as one uncut sheet of glass at rest (no hairline round the sockets): the uncut
    copy shows, the cut glass and the sockets' own glass do not. Off: the cut glass, for the empty wells."""
    flat = bpy.data.objects.get("Seamless table glass")
    if not flat:
        return
    flat.hide_render = not on
    for o in bpy.data.objects:
        if o.name.startswith("Table glass") or (o.name.startswith("Socket ") and
                                                 (" rigid two-face carrier" in o.name or " carrier core" in o.name)):
            o.hide_render = on


def glass_look(sc, cam, args):
    """Owner 2026-11-28: the table and the lower panels should read as glass: sharp, tight reflections with a
    diagonal sheen rising across them. The glass and the panel covers get a near-mirror finish; the steel under
    the table glass is toned down so reflections can read over it; and long thin area lights sit at the mirror
    positions of chosen screen diagonals, so their reflections run as streaks across exactly those surfaces
    (light linking keeps them off everything else)."""
    from mathutils import Matrix, Vector
    k = float(args.get("glass", 1))
    glass = bpy.data.materials.get("Table | smoked glass top")
    if glass:
        b = glass.node_tree.nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value = .002
        b.inputs["Specular IOR Level"].default_value = .75
        b.inputs["Coat Weight"].default_value = .8
        b.inputs["Coat Roughness"].default_value = .0
        # owner 2026-11-30: dark green glass, glossy all over (it read grey and smoky)
        b.inputs["Base Color"].default_value = (*cab.TABLE_GLASS_RGB, 1)
    # (the lower panels' clear covers are left as built: a clear coat on them mirrored the cabinet's insides
    # across the artwork and read as see-through, owner 2026-11-29)
    carrier = bpy.data.materials.get("Table | brushed steel carrier")
    if carrier:
        for n in carrier.node_tree.nodes:
            if n.bl_idname == "ShaderNodeMix" and n.data_type == "RGBA":
                n.inputs[7].default_value = (*cab.TABLE_UNDER_RGB, 1)
    core = bpy.data.materials.get("Socket core | graphite")
    if core:
        core.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*cab.TABLE_UNDER_RGB, 1)

    if args.get("env") == "casino":
        return                              # the casino's own lights give the glass its gloss (no sheen strips)
    dg = bpy.context.evaluated_depsgraph_get()
    eye = cam.matrix_world.translation
    frame = [cam.matrix_world @ v for v in cam.data.view_frame(scene=sc)]      # TR, BR, BL, TL
    tl, tr, bl = frame[3], frame[0], frame[2]

    def hit(px_, py_, names):
        p = tl + (tr - tl) * (px_ / 1920) + (bl - tl) * (py_ / 1080)
        d = (p - eye).normalized()
        o = eye.copy()
        for _ in range(60):
            h, loc, n, _i, ob, _m = sc.ray_cast(dg, o, d)
            if not h:
                return None
            if ob.name.startswith(names):
                return loc, n.normalized(), d
            o = loc + d * 1e-4
        return None

    def streak(tag, a, b, names, width, energy, dist=3.0):
        ha, hb = hit(*a, names), hit(*b, names)
        if not (ha and hb):
            print("GLASS streak %s: no surface under %s / %s" % (tag, a, b))
            return
        ends = []
        rs = []
        for loc, n, d in (ha, hb):
            if n.dot(d) > 0:
                n = -n
            r = (d - 2 * d.dot(n) * n).normalized()
            rs.append(r)
            ends.append(loc + r * dist)
        z = (rs[0] + rs[1]).normalized()
        span_ = ends[1] - ends[0]
        y = (span_ - z * span_.dot(z))
        length = y.length
        y.normalize()
        x = y.cross(z)
        light = bpy.data.lights.new("Glass streak " + tag, "AREA")
        light.shape, light.size, light.size_y = "RECTANGLE", width, length
        light.energy = energy * k
        light.use_shadow = False
        lo = bpy.data.objects.new(light.name, light)
        sc.collection.objects.link(lo)
        lo.matrix_world = Matrix.Translation((ends[0] + ends[1]) / 2) @ Matrix((x, y, z)).transposed().to_4x4()
        lo.visible_camera = False
        coll = bpy.data.collections.new("Glass streak receivers " + tag)
        for o in sc.objects:
            if o.name.startswith(names):
                coll.objects.link(o)
        lo.light_linking.receiver_collection = coll

    # the sockets' glass too (owner 2026-11-30: the sheen broke off at every socket)
    table = ("Table glass", "Seamless table glass") + tuple("Socket %s rigid two-face carrier" % t for t in "LCR")
    # two parallel sheens rising left to right across the glass table: a broad soft one and a thin bright one
    streak("table broad", (560, 1070), (930, 770), table, .16, 1.0)
    streak("table thin", (640, 1075), (1010, 772), table, .035, .7)
    streak("table right", (1160, 1050), (1420, 800), table, .08, .8)


def main():
    args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else {}
    ver = args.get("ver", "v3")
    q = int(args.get("quality", 88))
    out = cab.ROOT / "public/images/cabinet-a"
    tmp = cab.ROOT / "outputs/cabinet-a-claude/web-test"
    out.mkdir(parents=True, exist_ok=True)
    tmp.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 100)
    cab.build_cabinet("A")
    game = rig.cameras(sc)[0]
    rig.eevee_glass()
    cab_a_look2.apply(sc, args)
    if args.get("env") == "casino":
        rig.casino(sc)                      # owner 2026-11-30: indoors, in a casino
    rig.use_cycles(sc, int(args.get("samples", 128)))
    sc.cycles.seed = 7
    sc.camera = game
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = True
    for o in sc.objects:
        if o.name == "Player card" or o.name.startswith("Outcome "):
            o.hide_render = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    press = bpy.data.objects["DRAW_Press"]

    def shot(name, travel, led):
        cab_a_draw.set_led(led)
        press.location.z = -travel
        bpy.context.view_layer.update()
        sc.render.filepath = str(tmp / name)
        bpy.ops.render.render(write_still=True)
        return tmp / name

    if args.get("leds") == "none":
        # owner 2026-11-28: the table's painted LED traces go; the page draws its light on the glass itself
        for o in sc.objects:
            if o.name.startswith("Trace"):
                o.hide_render = True
        for m in bpy.data.materials:
            if m.name.startswith("Target_") and m.use_nodes:
                b = m.node_tree.nodes["Principled BSDF"]
                b.inputs["Base Color"].default_value = (.018, .022, .026, 1)
                b.inputs["Emission Strength"].default_value = 0.0
    if args.get("shell"):
        # owner 2026-11-28: the body grey rather than white; 2026-11-29: the lower panel's porcelain too
        for name in ("Shell | porcelain white satin", "Porcelain white | satin enamel"):
            m = bpy.data.materials.get(name)
            if not m:
                continue
            b = m.node_tree.nodes["Principled BSDF"]
            if b.inputs["Base Color"].is_linked:          # a textured base: tint it through its multiply
                for n in m.node_tree.nodes:
                    if n.bl_idname == "ShaderNodeMix" and n.data_type == "RGBA":
                        n.inputs[7].default_value = cab.px.color(args["shell"])
            else:
                b.inputs["Base Color"].default_value = cab.px.color(args["shell"])
    if args.get("glass"):
        glass_look(sc, game, args)
    if args.get("lens"):
        # the lower panels' clear covers bend the view at their curved top onto the grey side towers, a pale block
        # over the artwork's inner top corner (owner 2026-11-29: reads as see-through). A thin sheet barely
        # refracts: give it the IOR in `lens` (1.0 = no bending)
        for m in bpy.data.materials:
            if m.name.startswith("Wings | clear hard-coat") and m.use_nodes:
                m.node_tree.nodes["Principled BSDF"].inputs["IOR"].default_value = float(args["lens"])
    if args.get("leds") == "off":
        # the table's LED traces and target lamps are lit live by the page (TableLights), so the still has
        # them unlit: a dark tinted channel that the page's light runs along
        for m in bpy.data.materials:
            if m.name.startswith(("Trace | ", "Trace pulse | ", "Target_")) and m.use_nodes:
                b = m.node_tree.nodes.get("Principled BSDF")
                if not b:
                    continue
                c = b.inputs["Emission Color"].default_value
                # an unlit target lamp is a dark frosted diffuser; an unlit trace keeps a hint of its colour
                b.inputs["Base Color"].default_value = ((c[0] * .16, c[1] * .16, c[2] * .16, 1) if m.name.startswith("Trace")
                                                        else (.018, .022, .026, 1))
                b.inputs["Emission Strength"].default_value = .10 if m.name.startswith("Trace") else 0.0
        for o in sc.objects:
            if o.name.startswith("Trace pulse "):
                o.hide_render = True

    if args.get("knob") == "3d":
        # the handle is drawn live by three.js (cab_a_web_draw3d.py): keep it out of the camera but let it
        # still cast its shadow and show in the pocket's reflections
        for o in press.children_recursive:
            o.visible_camera = False
        seamless(True)
        a = full_frame(shot("knob3d-on.png", 0.0, True))
        save_webp(a, out / ("cabinet-a-test.%s.webp" % ver), q)
        save_webp(crop(shot("knob3d-off.png", 0.0, False), DRAW_CROP), out / ("cabinet-a-pocket-off.%s.webp" % ver), q)
        if args.get("wells") == "1":
            # the sockets with their turning carriers gone (the empty wells), shown under a carrier while the page
            # turns it over live (cab_a_web_sockets.py); here the glass is cut, so the wells show
            seamless(False)
            for t in "LCR":
                for o in bpy.data.objects["Socket_%s_Lift_Z" % t].children_recursive:
                    o.hide_render = True
            save_webp(crop(shot("wells.png", 0.0, True), WELLS_CROP), out / ("cabinet-a-socket-wells.%s.webp" % ver), q)
        return

    frames = []
    for k in range(PRESS_FRAMES):
        png = shot("press-%d.png" % k, .025 * k / (PRESS_FRAMES - 1), True)
        if k == 0:
            full = bpy.data.images.load(str(png))
            a = np.array(full.pixels[:], dtype=np.float32).reshape(1080, 1920, 4)
            bpy.data.images.remove(full)
            save_webp(a, out / ("cabinet-a-test.%s.webp" % ver), q)
        frames.append(crop(png, DRAW_CROP))
    save_webp(np.concatenate(frames, axis=1), out / ("cabinet-a-draw-press.%s.webp" % ver), q)
    save_webp(crop(shot("off.png", 0.0, False), DRAW_CROP), out / ("cabinet-a-draw-off.%s.webp" % ver), q)


if __name__ == "__main__":   # cab_a_web_impact.py imports this for its look
    main()
