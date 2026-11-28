"""Cabinet A, exterior pass 2: look development on top of the built scene.

Uses Codex production-v2 inputs that are new information (not measured from our own model):
  M3 studio HDRI  -> reflections / refraction only (camera and diffuse rays stay in the dark studio)
  M2 PBR maps     -> brushed steel on the table carrier, knurl normal on the DRAW body, satin normal on the shell
Run from cab_a_rig.py with pass2=1. Values are tuned against the v11 crops in production-v2/P*/v11-detail.png.
"""
import math

import bpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PV2 = ROOT / "design-ref/cabinet-upgrade/production-v2"


def hdri_reflections(scene, strength=0.8, rot_z=0.0):
    """The HDRI is seen only by glossy and transmission rays, so chrome, glass and the bezel get real
    studio reflections while the shading (diffuse) and the visible background stay as before."""
    w = scene.world
    nt = w.node_tree
    out = next(n for n in nt.nodes if n.type == "OUTPUT_WORLD")
    dark = nt.nodes["Background"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value[2] = rot_z
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(PV2 / "M3/studio_small_09_2k.hdr"), check_existing=True)
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
    bright = nt.nodes.new("ShaderNodeBackground")
    bright.inputs["Strength"].default_value = strength
    nt.links.new(env.outputs["Color"], bright.inputs["Color"])
    lp = nt.nodes.new("ShaderNodeLightPath")
    mx = nt.nodes.new("ShaderNodeMath")
    mx.operation = "MAXIMUM"
    nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0])
    nt.links.new(lp.outputs["Is Diffuse Ray"], mx.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(mx.outputs[0], mix.inputs["Fac"])
    nt.links.new(bright.outputs[0], mix.inputs[1])   # fac 0: glossy / transmission
    nt.links.new(dark.outputs[0], mix.inputs[2])     # fac 1: camera / diffuse
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return bright


def _img(path, non_color):
    im = bpy.data.images.load(str(path), check_existing=True)
    if non_color:
        im.colorspace_settings.name = "Non-Color"
    return im


def _box_tex(nt, path, scale, non_color, blend=.2, coord="Object"):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = _img(path, non_color)
    tx.projection = "BOX" if coord == "Object" else "FLAT"
    tx.projection_blend = blend
    nt.links.new(tc.outputs[coord], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tx.inputs["Vector"])
    return tx


def pbr(mat, folder, scale, tint=None, rough_mul=1.0, normal=.5, base=True, coord="Object"):
    """Box-projected M2 maps (no UV dependency). tint multiplies the base colour."""
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    d = PV2 / "M2" / folder
    if base:
        bc = _box_tex(nt, d / "BaseColor.png", scale, False, coord=coord)
        if tint:
            mul = nt.nodes.new("ShaderNodeMix")
            mul.data_type = "RGBA"
            mul.blend_type = "MULTIPLY"
            mul.inputs["Factor"].default_value = 1.0
            mul.inputs[7].default_value = tint
            nt.links.new(bc.outputs["Color"], mul.inputs[6])
            nt.links.new(mul.outputs[2], b.inputs["Base Color"])
        else:
            nt.links.new(bc.outputs["Color"], b.inputs["Base Color"])
    rg = _box_tex(nt, d / "Roughness.png", scale, True, coord=coord)
    m = nt.nodes.new("ShaderNodeMath")
    m.operation = "MULTIPLY"
    m.inputs[1].default_value = rough_mul
    nt.links.new(rg.outputs["Color"], m.inputs[0])
    nt.links.new(m.outputs[0], b.inputs["Roughness"])
    nm = _box_tex(nt, d / "NormalGL.png", scale, True, coord=coord)
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal
    nt.links.new(nm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], b.inputs["Normal"])


def setv(mat_name, **kw):
    m = bpy.data.materials.get(mat_name)
    if not m:
        print("LOOK2 missing material", mat_name)
        return None
    b = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        key = k.replace("_", " ")
        if isinstance(v, str):
            v = tuple(int(v[i:i + 2], 16) / 255 for i in (0, 2, 4))
            v = tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v) + (1,)
        b.inputs[key].default_value = v
    return m


def deepen_print(mat, gamma, sat, emit):
    """v11's wing art reads as deep saturated blue; the 4K print is lighter. Grade it before it
    feeds both the dim print (base colour) and the backlight (emission)."""
    if not mat:
        return
    nt = mat.node_tree
    tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE")
    g = nt.nodes.new("ShaderNodeGamma")
    g.inputs["Gamma"].default_value = gamma
    hs = nt.nodes.new("ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = sat
    targets = [l.to_socket for l in list(nt.links) if l.from_node == tex]
    for l in [l for l in nt.links if l.from_node == tex]:
        nt.links.remove(l)
    nt.links.new(tex.outputs["Color"], g.inputs["Color"])
    nt.links.new(g.outputs[0], hs.inputs["Color"])
    for t in targets:
        nt.links.new(hs.outputs[0], t)
    nt.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = emit


def diamond_knurl(mat, n):
    """Pyramid knurl: h = |sin(pi*n*(u+v))| * |sin(pi*n*(u-v))| on UV (U once round, V in circumferences)."""
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs[0])

    def math_node(op, a, b_=None, val=None):
        m = nt.nodes.new("ShaderNodeMath")
        m.operation = op
        nt.links.new(a, m.inputs[0])
        if b_ is not None:
            nt.links.new(b_, m.inputs[1])
        elif val is not None:
            m.inputs[1].default_value = val
        return m.outputs[0]

    def wave(sign):
        s = math_node("ADD" if sign > 0 else "SUBTRACT", sep.outputs["X"], sep.outputs["Y"])
        s = math_node("MULTIPLY", s, val=math.pi * n)
        return math_node("ABSOLUTE", math_node("SINE", s))
    h = math_node("MULTIPLY", wave(1), wave(-1))
    h = math_node("POWER", h, val=.6)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = .004
    nt.links.new(h, bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (.012, .013, .015, 1)
    mix.inputs["B"].default_value = b.inputs["Base Color"].default_value[:]
    nt.links.new(h, mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])


def draw_ring_lights(scene, strength=1.0):
    """Pass 5 (owner: the DRAW knob must look like v11). v11's chrome bezel shows bright continuous arcs:
    the reflection of a ring light. Two emissive tori sit coaxial with the knob in front of it; they are not
    seen by the camera or shadows, and light linking keeps them on the knob and its pocket only."""
    press = bpy.data.objects.get("DRAW_Press")
    if not press:
        return
    recv = bpy.data.collections.new("DRAW ring-light receivers")
    parts = [press] + list(press.children_recursive)
    for n in ("DRAW pocket | D10 chamfer facets", "DRAW pocket | D10 floor"):   # review 4: the ledge stays dark
        o = bpy.data.objects.get(n)
        if o:
            parts.append(o)
    for o in parts:
        # the glass and the dark face keep the room's reflections (a ring light in them reads as a stray arc)
        if o.type == "MESH" and not o.name.startswith(("DRAW D01", "DRAW D04", "DRAW D05 cyan")):
            recv.objects.link(o)
    em = bpy.data.materials.new("DRAW ring light rig | emission")
    em.use_nodes = True
    nt = em.node_tree
    nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (1, .99, .97, 1)
    outn = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], outn.inputs[0])
    seat = press.parent
    # Codex review 4: fewer, broader reflections on the silver shoulder (several thin white lines read busy);
    # the last torus rakes the knurl tips
    for i, (r, d, st, w) in enumerate(((.62, .55, 5.0, .07), (.95, .35, 2.5, .06), (.55, -.05, 12.0, .02))):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=w, major_segments=96, minor_segments=8)
        t = bpy.context.object
        t.name = "DRAW ring light rig %d" % i
        m = em.copy()
        m.node_tree.nodes["Emission"].inputs["Strength"].default_value = st * strength
        t.data.materials.append(m)
        for c in list(t.users_collection):
            c.objects.unlink(t)
        scene.collection.objects.link(t)
        t.parent = seat
        t.location = (0, 0, .33 + d)
        t.visible_camera = False
        t.visible_shadow = False
        t.visible_transmission = False
        t["studio"] = True
        t.light_linking.receiver_collection = recv
    # a soft light on the pocket only: v11's funnel facets read as grey satin metal, not black
    pocket = bpy.data.collections.new("DRAW pocket light receivers")
    for n in ("DRAW pocket | D10 chamfer facets", "DRAW pocket | D10 floor"):
        o = bpy.data.objects.get(n)
        if o:
            pocket.objects.link(o)
    f = bpy.data.objects.get("DRAW pocket | D10 chamfer facets")
    if f:
        from mathutils import Vector
        c = sum((f.matrix_world @ v.co for v in f.data.vertices), Vector()) / len(f.data.vertices)
        out_, up_ = Vector((0, -.883, .469)), Vector((0, .469, .883))
        d = bpy.data.lights.new("DRAW pocket light", "AREA")
        d.energy, d.size = 40.0 * strength, .9
        lo = bpy.data.objects.new("DRAW pocket light", d)
        scene.collection.objects.link(lo)
        lo.location = c + out_ * 1.1 + up_ * .45
        lo.rotation_euler = (c - lo.location).to_track_quat("-Z", "Y").to_euler()
        lo.light_linking.receiver_collection = pocket
        lo["studio"] = True


def apply(scene, args):
    # Khronos PBR Neutral keeps print / screen colours as authored (AgX desaturated them); exposure 0
    scene.view_settings.view_transform = args.get("view", "Khronos PBR Neutral")
    scene.view_settings.look = "None"
    scene.view_settings.exposure = float(args.get("exposure", 0.0))
    hdri_reflections(scene, float(args.get("hdri", .8)), float(args.get("hdri_rot", 0.0)))
    # table: v11 reads as bright satin steel under a light smoke, not a dark plate
    carrier = setv("Table | brushed steel carrier", Metallic=.92)
    if carrier:
        pbr(carrier, "brushed-silver", 1.6, tint=(.78, .82, .87, 1), rough_mul=float(args.get("deck_rough", .9)), normal=.25)
    setv("Table | smoked glass top", Base_Color="aeb8c4", Roughness=.03)
    knurl = bpy.data.materials.get("DRAW | knurled black")
    if knurl:
        # Codex review 3 / owner: a visible diamond knurl on the circumferential UV (the M2 normal map was
        # too fine to read at game size): crossed helical grooves as a bump, darker in the grooves
        diamond_knurl(knurl, int(args.get("knurl_n", 56)))
    for side in "LR":
        deepen_print(bpy.data.materials.get("Wing %s | v11 print + backlight" % side),
                     float(args.get("wing_gamma", 1.6)), float(args.get("wing_sat", 1.2)),
                     float(args.get("wing_emit", 1.2)))
    # reader: v11 shows the card crisp, the cover only as an edge glint
    setv("Reader | clear cover", Specular_IOR_Level=.35, IOR=1.05, Roughness=0.0)   # thin sheet: crisp, edge glints
    cov = bpy.data.objects.get("Reader clear cover")
    if cov and args.get("reader_cover", "1") == "0":   # Codex review 3: the cover is shown again
        cov.hide_render = True        # v11 shows no haze over the card; reader_cover=1 brings it back
    card = setv("Reader | player card", Emission_Strength=1.0)
    if card:   # a backlit display: colour comes from emission only, so room light cannot wash it out
        bsdf = card.node_tree.nodes["Principled BSDF"]
        for l in [l for l in card.node_tree.links if l.to_socket == bsdf.inputs["Base Color"]]:
            card.node_tree.links.remove(l)
        bsdf.inputs["Base Color"].default_value = (.01, .01, .012, 1)
    # DRAW: chrome ring carries the look, the cyan is a thin accent; legend reads white under the cap
    setv("DRAW | ring light", Emission_Strength=1.0)
    setv("DRAW | smoked glass cap", Base_Color="c8d0d8")
    leg = bpy.data.objects.get("DRAW legend")
    if leg and leg.active_material.name == "Ink | white print":      # pass 3 legend has its own raised white
        m = leg.active_material.copy()
        m.name = "Ink | DRAW legend"
        m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.5
        leg.active_material = m
    draw_ring_lights(scene, float(args.get("draw_rig", 1.0)))
    import cab_a_draw          # P04 D05: draw_led=0 drops only the cyan exit line (legend and dial stay)
    cab_a_draw.set_led(args.get("draw_led", "1") != "0")
    cab_a_draw.corner_lights(scene, float(args.get("draw_corner", 1.0)))
    shell = bpy.data.materials.get("Shell | porcelain white satin")
    if shell:
        pbr(shell, "white-satin", 1.2, base=False, rough_mul=1.0, normal=.15)
