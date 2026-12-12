"""Cabinet A test-play: what a Chance on the target does to the table (owner 2026-11-29).

The table gives way: the socket drops hard down its lift and the carrier plate under the glass bends into a
crater round it, then springs back (dent). The glass shatters like the owner's reference photos (shatter_glass,
glass_crack_tex.py): bursts at the socket rim's corners and sides, radial cracks joined by concentric chords, each
shard's reflection askew. (Owner 2026-11-29, sixth pass: no neon frame and no rendered
lightning; the page throws its own electricity, SlotCardImpact. The glass itself stays flat: bent, its cracks
stretched into threads.) (No screws or frame coming off since the socket lost its chrome frame, owner
2026-11-29.) Rendered from the fixed game camera with the same look as the still (cab_a_web_still.py), one
sequence per socket, cropped to the table glass (IMPACT_CROP) with that socket's turning carriers left out
(the page draws them live in three.js on top, as it does while a socket turns):

  public/images/cabinet-a/impact-<T>.<ver>/0000.webp ...   T = L, C, R; FRAMES frames at FPS

Also, with lightsoff=1, the whole still with every light in the cabinet off, for the lights failing:

  public/images/cabinet-a/cabinet-a-lightsoff.<ver>.webp

  blender -b --factory-startup --python tools/blender/cab_a_web_impact.py -- ver=v1 samples=64 sockets=LCR lightsoff=1
Look args (must match the live still, v20): leds=none shell=50565c glass=1 lens=1.0
"""
import math
import random
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cab_a_build as cab  # noqa: E402
import cab_a_draw  # noqa: E402
import cab_a_look2  # noqa: E402
import cab_a_rig as rig  # noqa: E402
import cab_a_web_still as still  # noqa: E402

FPS = 24
FRAMES = 30
# materials that are the cabinet's lights (lamps, light guides, displays, backlit prints)
UNLIT_DARKEN = ("LED", "edge light", "Readout", "Readable white", "Under glass", "Reader | player card",
                "backlight", "independent emission", "Preview cyan", "Preview ON dot", "Target ", "legend white",
                "Ink | white print", "Plate | white enamel", "Reader | clear")
WELLS_CROP = still.WELLS_CROP


def setup(args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig.studio(sc, 100)
    parts = cab.build_cabinet("A")
    game = rig.cameras(sc)[0]
    rig.eevee_glass()
    cab_a_look2.apply(sc, args)
    if args.get("env") == "casino":
        rig.casino(sc)
    rig.use_cycles(sc, int(args.get("samples", 64)))
    sc.cycles.seed = 7
    sc.camera = game
    col = bpy.data.collections.get("Preview_Overlay")
    if col:
        col.hide_render = True
    for o in sc.objects:
        if o.name == "Player card" or o.name.startswith("Outcome "):
            o.hide_render = True
    # the live still's look (cabinet-a-test.v20: leds=none shell=50565c glass=1 lens=1.0 knob=3d)
    for o in sc.objects:
        if o.name.startswith("Trace"):
            o.hide_render = True
    for m in bpy.data.materials:
        if m.name.startswith("Target_") and m.use_nodes:
            b = m.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = (.018, .022, .026, 1)
            b.inputs["Emission Strength"].default_value = 0.0
    shell_hex = args.get("shell", "50565c")
    for name in ("Shell | porcelain white satin", "Porcelain white | satin enamel"):
        m = bpy.data.materials.get(name)
        if not m:
            continue
        b = m.node_tree.nodes["Principled BSDF"]
        if b.inputs["Base Color"].is_linked:
            for n in m.node_tree.nodes:
                if n.bl_idname == "ShaderNodeMix" and n.data_type == "RGBA":
                    n.inputs[7].default_value = cab.px.color(shell_hex)
        else:
            b.inputs["Base Color"].default_value = cab.px.color(shell_hex)
    still.glass_look(sc, game, {"glass": args.get("glass", "1"), "env": args.get("env", "")})
    # one uncut sheet, as the live still (the impacted socket is drawn live by the page over it)
    still.seamless(True)
    for m in bpy.data.materials:
        if m.name.startswith("Wings | clear hard-coat") and m.use_nodes:
            m.node_tree.nodes["Principled BSDF"].inputs["IOR"].default_value = float(args.get("lens", "1.0"))
    press = bpy.data.objects["DRAW_Press"]
    for o in press.children_recursive:
        o.visible_camera = False
    cab_a_draw.set_led(True)
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    return sc, game, parts


def lights_off(sc, out, ver, q):
    """Every light in the cabinet off: emission to zero (principled and emission shaders), DRAW unlit."""
    cab_a_draw.set_led(False)
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        nt = m.node_tree
        for n in nt.nodes:
            if n.bl_idname == "ShaderNodeBsdfPrincipled":
                sock = n.inputs.get("Emission Strength")
            elif n.bl_idname == "ShaderNodeEmission":
                sock = n.inputs.get("Strength")
            else:
                sock = None
            if sock is None:
                continue
            for link in list(sock.links):      # texture-driven glow (displays, rims): cut it too
                nt.links.remove(link)
            sock.default_value = 0.0
        # lamps, diffusers and backlit prints read lit by their colour too: an unlit one is a dark version of it
        if any(k in m.name for k in UNLIT_DARKEN):
            b = nt.nodes.get("Principled BSDF")
            if b:
                base = b.inputs["Base Color"]
                if base.is_linked:
                    src = base.links[0].from_socket
                    mix = nt.nodes.new("ShaderNodeMix")
                    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
                    mix.inputs[0].default_value = 1.0
                    mix.inputs[7].default_value = (.22, .22, .22, 1)
                    nt.links.new(src, mix.inputs[6])
                    nt.links.new(mix.outputs[2], base)
                else:
                    c = base.default_value
                    base.default_value = (c[0] * .22, c[1] * .22, c[2] * .22, 1)
    for o in sc.objects:
        if o.type == "LIGHT" and o.name.startswith("DRAW "):   # the DRAW pocket's own lamps; the studio stays
            o.data.energy = 0.0
    tmp = cab.ROOT / "outputs/cabinet-a-claude/web-impact"
    sc.render.use_border = False
    sc.render.filepath = str(tmp / "lightsoff.png")
    bpy.ops.render.render(write_still=True)
    still.save_webp(still.full_frame(tmp / "lightsoff.png"), out / ("cabinet-a-lightsoff.%s.webp" % ver), q)


# ---- shared with the page (app/cabinet-a-test/CardDeal3D.tsx SINK.chance and IMPACT): keep them in step.
# (The socket's blink is the page's alone now, IMPACT.blink: the card in it lights and darkens.)
DIP = cab.FLIP_DIP
# owner 2026-11-29 (third pass): the table gives way hard when the card lands. depth: share of the turn's dip
DENT = {"depth": .6, "dropMs": 90, "holdMs": 330, "totalMs": 900}
IMPACT_CROP = (420, 720, 1510, 1080)       # stage px: the whole table glass, so cracks and arcs are not cut off
DENT_REACH = .2                            # the glass round the frame bends down this far out from it (m)


def _clamp01(v):
    return min(1.0, max(0.0, v))


def _smooth(v):
    return v * v * (3 - 2 * v)


def dent_curve(ms):
    """How far down the socket is (1 = DENT depth), `ms` after the card landed: CardDeal3D sinkAt, chance."""
    k = DENT
    if ms < 0 or ms >= k["totalMs"]:
        return 0.0
    fall = _clamp01(ms / k["dropMs"])
    down = fall * fall
    rise = _clamp01((ms - k["dropMs"] - k["holdMs"]) / (k["totalMs"] - k["dropMs"] - k["holdMs"]))
    if rise > 0:
        down = 1 - _smooth(rise) + .12 * math.sin(rise * math.pi) * (1 - rise)
    if fall >= 1 and rise <= 0:
        down -= .06 * math.sin(ms * .09) * math.exp(-(ms - k["dropMs"]) / 500)
    return down


def frame_ms(f):
    return (f - 1) / FPS * 1000


def socket_geom(sc, tag):
    """The glass, and in its own XY: this socket's centre, every socket's hole, the pane's extent."""
    glass = next(o for o in sc.objects if o.name.startswith("Table glass"))
    to_g = glass.matrix_world.inverted() @ bpy.data.objects["Table_Impact"].matrix_world
    c = to_g @ Vector((cab.BAY_X["LCR".index(tag)], cab.BAY_Y, 0))
    holes = []
    for bx in cab.BAY_X:
        h = to_g @ Vector((bx, cab.BAY_Y, 0))
        holes.append((h.x, h.y, cab.RIM_X, cab.RIM_Y))
    xs = [v.co.x for v in glass.data.vertices]
    ys = [v.co.y for v in glass.data.vertices]
    return glass, c.x, c.y, holes, (min(xs), max(xs), min(ys), max(ys))


def dent_falloff(x, y, cx, cy, holes, box):
    """1 at this socket's rim, easing to 0 DENT_REACH out; 0 at the other sockets and the pane's edge."""
    d = math.hypot(max(abs(x - cx) - cab.RIM_X, 0), max(abs(y - cy) - cab.RIM_Y, 0))
    f = 1 - _smooth(_clamp01(d / DENT_REACH))
    for hx, hy, hfx, hfy in holes:
        if abs(hx - cx) > 1e-3:
            dn = math.hypot(max(abs(x - hx) - hfx, 0), max(abs(y - hy) - hfy, 0))
            f *= _smooth(_clamp01(dn / .05))
    de = min(x - box[0], box[1] - x, y - box[2], box[3] - y)
    return f * _smooth(_clamp01(de / .04))


def shatter_glass(sc, tag, glass, cx, cy, holes, box, rng, tmp):
    """Owner 2026-11-29 (third pass, with references): the pane shatters like real glass. The pattern
    (glass_crack_tex.py) goes into the glass's own shader: every break a thin white edge, the crushed glass at
    each burst white, and each shard's reflection knocked askew. It spreads out over frames 2-4."""
    import glass_crack_tex as gct
    hx = cab.RIM_X + .375                     # the same reach as when it was measured from the old frame
    hy = max(cy - box[2], box[3] - cy) + .01
    # the bursts sit at the socket's rim now that there is no frame (owner 2026-11-29)
    tex = gct.generate(rng, cx, cy, cab.RIM_X, cab.RIM_Y, holes, box, hx, hy, tmp / ("glass-%s" % tag))
    ox, oy, wx, wy = tex["box"]
    m = glass.active_material
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    b = N["Principled BSDF"]
    out = next(n for n in N if n.bl_idname == "ShaderNodeOutputMaterial" and n.is_active_output)
    orig = out.inputs["Surface"].links[0].from_socket

    def math_node(op, a, bb=None, clamp=False):
        n = N.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        for i, v in enumerate((a, bb)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                Lk.new(v, n.inputs[i])
        return n.outputs[0]

    tc = N.new("ShaderNodeTexCoord")
    sub = N.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    sub.inputs[1].default_value = (ox, oy, 0)
    div = N.new("ShaderNodeVectorMath")
    div.operation = "DIVIDE"
    div.inputs[1].default_value = (wx, wy, 1)
    Lk.new(tc.outputs["Object"], sub.inputs[0])
    Lk.new(sub.outputs[0], div.inputs[0])

    def img(path, interp):
        n = N.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(path)
        n.image.colorspace_settings.name = "Non-Color"
        n.image.alpha_mode = "CHANNEL_PACKED"
        n.interpolation = interp
        n.extension = "CLIP"
        Lk.new(div.outputs[0], n.inputs["Vector"])
        return n
    ic, it = img(tex["crack"], "Linear"), img(tex["tilt"], "Closest")
    sep = N.new("ShaderNodeSeparateColor")
    Lk.new(ic.outputs["Color"], sep.inputs[0])
    prog = N.new("ShaderNodeValue")
    for f in range(1, FRAMES + 1):
        prog.outputs[0].default_value = {1: 0.0, 2: .38, 3: .72}.get(f, 1.02)
        prog.outputs[0].keyframe_insert("default_value", frame=f)
    reached = math_node("LESS_THAN", sep.outputs["Green"], prog.outputs[0])
    crack = math_node("MULTIPLY", sep.outputs["Red"], reached)
    crushed = math_node("MULTIPLY", sep.outputs["Blue"], reached)
    fac = math_node("MAXIMUM", math_node("MULTIPLY", crack, 1.0), math_node("MULTIPLY", crushed, .75), clamp=True)
    cb = N.new("ShaderNodeBsdfPrincipled")
    cb.inputs["Base Color"].default_value = (.93, .96, 1, 1)
    cb.inputs["Roughness"].default_value = .1
    cb.inputs["Emission Color"].default_value = (.9, .95, 1, 1)
    cb.inputs["Emission Strength"].default_value = .5
    mix = N.new("ShaderNodeMixShader")
    Lk.new(fac, mix.inputs[0])
    Lk.new(orig, mix.inputs[1])
    Lk.new(cb.outputs[0], mix.inputs[2])
    Lk.new(mix.outputs[0], out.inputs["Surface"])
    # each shard's surface turned a few degrees, once the break has reached it
    nm = N.new("ShaderNodeNormalMap")
    nm.space = "OBJECT"
    Lk.new(it.outputs["Color"], nm.inputs["Color"])
    ta = it.outputs["Alpha"]
    thr = math_node("MULTIPLY_ADD", prog.outputs[0], .9)
    thr.node.inputs[2].default_value = .02
    on = math_node("MULTIPLY", math_node("GREATER_THAN", ta, .01), math_node("LESS_THAN", ta, thr))
    geo = N.new("ShaderNodeNewGeometry")
    for name in ("Normal", "Coat Normal"):
        base = b.inputs[name].links[0].from_socket if b.inputs[name].is_linked else geo.outputs["Normal"]
        mixn = N.new("ShaderNodeMix")
        mixn.data_type = "VECTOR"
        Lk.new(on, mixn.inputs[0])
        Lk.new(base, mixn.inputs[4])
        Lk.new(nm.outputs["Normal"], mixn.inputs[5])
        Lk.new(mixn.outputs[1], b.inputs[name])
    return tex


def dent(sc, tag, glass, cx, cy, holes, box):
    """The socket drops hard down its lift and the glass round it bends down into a crater, then it all comes
    back up (dent_curve, same as the page's own sink of the cards in it). The glass is cut into a fine grid
    round the socket first, so it can bend. The graphite carrier plate a centimetre under the glass bends with
    it (alone, the socket sank out of sight under it)."""
    import bmesh
    impact = bpy.data.objects["Table_Impact"]
    depth = DIP * DENT["depth"]
    keys = []
    # the glass stays flat (owner 2026-11-29, sixth pass: bent, its cracks stretched into threads)
    for ob in (next(o for o in sc.objects if o.name.startswith("Table carrier")),):
        me = ob.data
        to_t = impact.matrix_world.inverted() @ ob.matrix_world          # the object's space -> the table's
        from_t = to_t.inverted()
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.transform(to_t)
        step = .012
        r = cab.RIM_X + DENT_REACH + .02
        x = cx - r
        while x <= cx + r:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x, 0, 0), plane_no=(1, 0, 0))
            x += step
        y = box[2] + step / 2
        while y < box[3]:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, y, 0), plane_no=(0, 1, 0))
            y += step
        bm.transform(from_t)
        bm.to_mesh(me)
        bm.free()
        if not me.shape_keys:
            ob.shape_key_add(name="Basis")
        key = ob.shape_key_add(name="Dent %s" % tag)
        key.slider_min, key.slider_max = -.5, 1.5
        for i, v in enumerate(me.vertices):
            t = to_t @ v.co
            t.z -= depth * dent_falloff(t.x, t.y, cx, cy, holes, box)
            key.data[i].co = from_t @ t
        keys.append(key)
        print("DENT %s: %s %d verts, depth %.3f m" % (tag, ob.name, len(me.vertices), depth))
    fixed = bpy.data.objects["Socket_%s_Fixed" % tag]
    z0 = fixed.location.z
    for f in range(1, FRAMES + 1):
        d = dent_curve(frame_ms(f))
        for key in keys:
            key.value = d
            key.keyframe_insert("value", frame=f)
        fixed.location.z = z0 - depth * d
        fixed.keyframe_insert("location", index=2, frame=f)


def main():
    args = dict(a.split("=", 1) for a in sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else {}
    ver = args.get("ver", "v1")
    q = int(args.get("quality", 82))
    out = cab.ROOT / "public/images/cabinet-a"
    tmp = cab.ROOT / "outputs/cabinet-a-claude/web-impact"
    tmp.mkdir(parents=True, exist_ok=True)

    for tag in args.get("sockets", "LCR"):
        sc, cam, _ = setup(args)
        sc.render.fps = FPS
        sc.frame_start, sc.frame_end = 1, FRAMES
        rng = random.Random("LCR".index(tag) * 101 + 7)
        # this socket's turning carriers are drawn live by the page; leave them out (as the empty-wells crop does)
        for o in bpy.data.objects["Socket_%s_Lift_Z" % tag].children_recursive:
            o.hide_render = True
        glass, cx, cy, holes, box = socket_geom(sc, tag)
        sc.frame_set(1)
        shatter_glass(sc, tag, glass, cx, cy, holes, box, rng, tmp)
        dent(sc, tag, glass, cx, cy, holes, box)
        x0, y0, x1, y1 = IMPACT_CROP
        sc.render.use_border, sc.render.use_crop_to_border = True, True
        sc.render.border_min_x, sc.render.border_max_x = x0 / 1920, x1 / 1920
        sc.render.border_min_y, sc.render.border_max_y = 1 - y1 / 1080, 1 - y0 / 1080
        frames_dir = tmp / ("impact-%s" % tag)
        frames_dir.mkdir(parents=True, exist_ok=True)
        only = args.get("only")
        for f in range(1, FRAMES + 1):
            sc.frame_set(f)
            if only and str(f) not in only.split(","):
                continue
            sc.render.filepath = str(frames_dir / ("%04d.png" % (f - 1)))
            bpy.ops.render.render(write_still=True)
        if not only:
            dest = out / ("impact-%s.%s" % (tag, ver))
            dest.mkdir(parents=True, exist_ok=True)
            subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-y", "-start_number", "0", "-i",
                            str(frames_dir / "%04d.png"), "-c:v", "libwebp", "-quality", str(q), "-start_number", "0",
                            str(dest / "%04d.webp")], check=True)
            print("Saved:", dest)

    if args.get("lightsoff") == "1":
        sc, _cam, _ = setup(args)
        lights_off(sc, out, ver, q)


if __name__ == "__main__":
    main()
