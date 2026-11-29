# Lower deck (docs/lower-deck-3d-design-spec.md): builds the unified card table + LED wings in the
# open Blender scene, with the moving hierarchy of the spec (tilt -> impact -> sockets/fasteners).
# Run inside Blender:  exec(open(r"<repo>/tools/blender/lower_deck_build.py").read()); ld_build(tex_dir)
# or headless through tools/blender/lower_deck_run.py.
#
# Coordinates: Blender metres-as-units, X right, Y depth (back = +Y, the camera side = -Y), Z up.
# The table numbers come from docs/cabinet-card-table-3d-spec.md, which is written in the game's
# Three.js frame (Y up, Z toward the camera): Blender (x, y, z) = Three (X, -Z, Y). The top of the
# felt is z = 0 in the rest pose, so the game camera below matches the shipped projection.
# Every moving part is its own object whose origin sits on the axis it turns about; no bones, so the
# hierarchy exports to GLB as plain nodes.

import math
import bpy
import bmesh
from mathutils import Matrix, Vector

COLL = "LowerDeck"

# ---- dimensions --------------------------------------------------------------------------------
# Table outline (Three XZ -> Blender XY), counter-clockwise seen from above.
TABLE_OUTLINE = [(-1.0573, -0.1441), (-1.1646, -0.8912), (-1.1041, -0.9199), (1.1041, -0.9199),
                 (1.1646, -0.8912), (1.0573, -0.1441), (0.9755, -0.0844), (-0.9755, -0.0844)]
BAY_X = (-0.7215, 0.0, 0.7215)
BAY_Y = -0.6058                    # Three Z = 0.6058
OPEN_HX, OPEN_HY = 0.2256, 0.2240  # opening 0.4512 x 0.4480
RIM = 0.034                        # fixed frame width around the opening
RIM_CHAMFER = 0.018
WELL_WALL, WELL_FLOOR = 0.009, -0.260
PLATE_HX, PLATE_HY, PLATE_T = 0.2220, 0.2200, 0.014
RIM_T = 0.024                      # brass outer band width
RIM_TOP, RIM_BOTTOM = 0.010, -0.075
FRAME_TOP = 0.009
FRONT_CLIP_Y, BACK_CLIP_Y = -0.854, -0.350
SHAFT_Y, SHAFT_Z, SHAFT_R, SHAFT_HX = -1.039, -0.160, 0.043, 0.821
BEARING_X = 0.625
TILT_LIMIT = 10.0                  # degrees, provisional (spec)

# Right wing outline (left one is the mirror). Inner edge runs parallel to the table side with a
# 0.04 shadow gap; the outer part flares and leaves the game frame at about x = 2.14.
# Larger cut corners on the outer side, as in the approved concept.
WING_OUTLINE = [(1.211, -0.935), (2.18, -0.935), (2.40, -0.74), (2.40, -0.36), (2.22, -0.16), (1.095, -0.125)]
WING_TOP = -0.006

# ---- materials ---------------------------------------------------------------------------------
def hexrgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c] + [1]

def _principled(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")

def material(name, color, metal, rough, **extra):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = _principled(m)
    sets = {"Base Color": hexrgb(color), "Metallic": metal, "Roughness": rough}
    sets.update(extra)
    for key, value in sets.items():
        if key in p.inputs:
            p.inputs[key].default_value = value
    return m

def grain_material(name, dark, light, metal, rough, scale, bump=0.2, sheen=0.0, rough_var=0.0, cells=True):
    """Pebbled leather / fine fabric (Voronoi cells + noise) or brushed metal (stretched noise).
    Coordinates are object space, so the grain stays fixed on a moving part."""
    m = material(name, dark, metal, rough, **({"Sheen Weight": sheen, "Sheen Roughness": 0.4} if sheen else {}))
    nt = m.node_tree
    p = _principled(m)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale * 0.35
    noise.inputs["Detail"].default_value = 6.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hexrgb(dark)
    ramp.color_ramp.elements[1].color = hexrgb(light)
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[1].position = 0.7
    if cells:
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = scale
        nt.links.new(coord.outputs["Object"], vor.inputs["Vector"])
        height = vor.outputs["Distance"]
    else:
        stretch = nt.nodes.new("ShaderNodeMapping")
        stretch.inputs["Scale"].default_value = (1.0, 40.0, 1.0)
        nt.links.new(coord.outputs["Object"], stretch.inputs["Vector"])
        brushed = nt.nodes.new("ShaderNodeTexNoise")
        brushed.inputs["Scale"].default_value = scale
        brushed.inputs["Detail"].default_value = 4.0
        nt.links.new(stretch.outputs["Vector"], brushed.inputs["Vector"])
        height = brushed.outputs["Fac"]
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.0004
    nt.links.new(height, b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    if rough_var:
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = rough - rough_var
        mr.inputs["To Max"].default_value = rough + rough_var
        nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], p.inputs["Roughness"])
    return m

def felt_material():
    # Reference: deep emerald-teal, a fine pebbled leather-like grain with a soft sheen.
    return grain_material("LD_Felt", "#01140f", "#062a23", 0.0, 0.70, 2600.0, bump=0.2, sheen=0.3, rough_var=0.06)

def artwork_material(name, image_path):
    """Printed artwork: the same texture feeds the colour and the backlight emission."""
    m = material(name, "#ffffff", 0.0, 0.5)
    nt = m.node_tree
    p = _principled(m)
    tex = nt.nodes.new("ShaderNodeTexImage")
    try:
        tex.image = bpy.data.images.load(image_path, check_existing=True)
    except RuntimeError:
        tex.image = None
    # Unlit, the print sits behind a dark tray and a cover: keep its own colour dim so switching
    # the backlight off reads clearly; the emission carries the bright lit look.
    dim = nt.nodes.new("ShaderNodeMix")
    dim.data_type = "RGBA"
    dim.blend_type = "MULTIPLY"
    dim.inputs["Factor"].default_value = 1.0
    dim.inputs["B"].default_value = (0.10, 0.10, 0.11, 1)
    nt.links.new(tex.outputs["Color"], dim.inputs["A"])
    nt.links.new(dim.outputs["Result"], p.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 1.1
    return m

def materials(tex_dir):
    # Clear acrylic cover: almost no body colour, a mirror-smooth clear coat for the sharp white
    # reflections of the reference, and a faint cool tint at grazing angles.
    glass = {"Alpha": 0.02, "Coat Weight": 0.3, "Coat Roughness": 0.0, "Coat IOR": 1.5, "IOR": 1.5, "Specular IOR Level": 0.35}
    led = {"Emission Color": (0.92, 0.96, 1.0, 1), "Emission Strength": 14.0}
    out = {
        "felt": felt_material(),
        # Polished, slightly brushed brass with bright highlights (reference rim and clips).
        "brass": grain_material("LD_Brass", "#b9852f", "#d6a64c", 1.0, 0.20, 60.0, bump=0.02, rough_var=0.05, cells=False),
        "brass_dark": grain_material("LD_BrassFront", "#a8762a", "#c99a45", 1.0, 0.24, 60.0, bump=0.02, rough_var=0.05, cells=False),
        "gold_line": material("LD_GoldLine", "#d4a650", 1.0, 0.25),
        # Socket frames: a raised step in the same emerald grain, edged in brass.
        "teal": grain_material("LD_FrameFelt", "#04201c", "#0a332d", 0.0, 0.66, 2600.0, bump=0.18, sheen=0.25),
        # Plates: matte black pebbled leather.
        "plate": grain_material("LD_Plate", "#020303", "#080a0b", 0.0, 0.80, 2400.0, bump=0.3, sheen=0.1, **{}),
        "well": material("LD_Well", "#020304", 0.0, 1.0),
        # Base: glossy dark gunmetal.
        "chassis": grain_material("LD_Chassis", "#14181d", "#1a1f25", 0.85, 0.30, 60.0, bump=0.01, rough_var=0.03, cells=False),
        "shaft": material("LD_Shaft", "#0c0d0f", 1.0, 0.10),
        "black": grain_material("LD_BlackCap", "#0b0d0f", "#1a1e22", 0.4, 0.4, 2400.0, bump=0.2),
        "screw": material("LD_Screw", "#d8b56a", 1.0, 0.16),
        "hole": material("LD_Hole", "#010203", 0.0, 1.0),
        "mount": material("LD_MountFace", "#24292e", 0.8, 0.42),
        "silver": material("LD_Silver", "#e4e8ec", 1.0, 0.10),
        "cover": material("LD_Cover", "#ffffff", 0.0, 0.0, **glass),
        "card": material("LD_CardBack", "#1c2a5c", 0.1, 0.5, **{"Emission Color": hexrgb("#1c2a5c"), "Emission Strength": 0.4}),
        "art_l": artwork_material("LD_LeftArtwork", tex_dir + "/wing-left.png"),
        "art_r": artwork_material("LD_RightArtwork", tex_dir + "/wing-right.png"),
        "glow_l": material("LD_LeftGlow", "#3a3f45", 0.0, 0.3, **led),
        "glow_r": material("LD_RightGlow", "#3a3f45", 0.0, 0.3, **led),
    }
    out["cover"].surface_render_method = "BLENDED"
    out["cover"].use_backface_culling = True
    return out

# ---- polygon helpers ---------------------------------------------------------------------------
def offset_poly(poly, d):
    """Offset a convex counter-clockwise polygon outward by d (negative = inset)."""
    out, n = [], len(poly)
    for i in range(n):
        p0, p1, p2 = Vector(poly[i - 1]), Vector(poly[i]), Vector(poly[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((e1.y, -e1.x)), Vector((e2.y, -e2.x))
        m = (n1 + n2).normalized()
        q = p1 + m * (d / m.dot(n1))
        out.append((q.x, q.y))
    return out

def rect(cx, cy, hx, hy, chamfer=0.0):
    if chamfer <= 0:
        return [(cx - hx, cy - hy), (cx + hx, cy - hy), (cx + hx, cy + hy), (cx - hx, cy + hy)]
    c = chamfer
    return [(cx - hx + c, cy - hy), (cx + hx - c, cy - hy), (cx + hx, cy - hy + c), (cx + hx, cy + hy - c),
            (cx + hx - c, cy + hy), (cx - hx + c, cy + hy), (cx - hx, cy + hy - c), (cx - hx, cy - hy + c)]

def mirror_x(poly):
    return [(-x, y) for x, y in reversed(poly)]

# ---- bmesh part builder ------------------------------------------------------------------------
class Part:
    def __init__(self, mats, origin=(0, 0, 0)):
        """origin: world point that becomes the object's local (0, 0, 0); give coordinates in world."""
        self.bm = bmesh.new()
        self.mats = mats
        self.slots = []
        self.o = Vector(origin)

    def slot(self, key):
        if key not in self.slots:
            self.slots.append(key)
        return self.slots.index(key)

    def _face(self, verts, key):
        f = self.bm.faces.new(verts)
        f.material_index = self.slot(key)
        return f

    def _v(self, x, y, z):
        return self.bm.verts.new((x - self.o.x, y - self.o.y, z - self.o.z))

    def prism(self, poly, z0, z1, top, side=None, bottom=None):
        lo = [self._v(x, y, z0) for x, y in poly]
        hi = [self._v(x, y, z1) for x, y in poly]
        n = len(poly)
        self._face(hi, top)
        self._face(list(reversed(lo)), bottom or side or top)
        for i in range(n):
            j = (i + 1) % n
            self._face((lo[i], lo[j], hi[j], hi[i]), side or top)

    def chamfer_prism(self, poly, z0, zmid, z1, inset, key):
        """Slab whose top edge is chamfered: full outline up to zmid, then in by `inset` at z1."""
        lo = [self._v(x, y, z0) for x, y in poly]
        mid = [self._v(x, y, zmid) for x, y in poly]
        hi = [self._v(x, y, z1) for x, y in offset_poly(poly, -inset)]
        n = len(poly)
        self._face(hi, key)
        self._face(list(reversed(lo)), key)
        for i in range(n):
            j = (i + 1) % n
            self._face((lo[i], lo[j], mid[j], mid[i]), key)
            self._face((mid[i], mid[j], hi[j], hi[i]), key)

    def ring(self, outer, inner, z0, z1, key, inner_key=None):
        """Band between two polygons with matching vertex counts (both counter-clockwise)."""
        n = len(outer)
        V = lambda pts, z: [self._v(x, y, z) for x, y in pts]
        ol, oh, il, ih = V(outer, z0), V(outer, z1), V(inner, z0), V(inner, z1)
        for i in range(n):
            j = (i + 1) % n
            self._face((oh[i], oh[j], ih[j], ih[i]), key)
            self._face((ol[j], ol[i], il[i], il[j]), key)
            self._face((ol[i], ol[j], oh[j], oh[i]), key)
            self._face((il[j], il[i], ih[i], ih[j]), inner_key or key)

    def box(self, center, size, key):
        mat = Matrix.Translation(Vector(center) - self.o) @ Matrix.Diagonal((*size, 1))
        geo = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        idx = self.slot(key)
        for f in {f for v in geo["verts"] for f in v.link_faces}:
            f.material_index = idx

    def cyl(self, center, axis, r, length, key, segs=16, r2=None):
        rot = {"X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "Z": Matrix.Identity(4)}[axis]
        geo = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r,
                                    radius2=r if r2 is None else r2, depth=length,
                                    matrix=Matrix.Translation(Vector(center) - self.o) @ rot)
        idx = self.slot(key)
        for f in {f for v in geo["verts"] for f in v.link_faces}:
            f.material_index = idx

    def to_object(self, name, coll, parent=None, location=(0, 0, 0), smooth=35):
        me = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for key in self.slots:
            me.materials.append(self.mats[key])
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
        ob = bpy.data.objects.new(name, me)
        coll.objects.link(ob)
        ob.parent = parent
        ob.location = location
        ob.rotation_mode = "XYZ"
        return ob

def empty(name, coll, parent=None, location=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.05
    coll.objects.link(ob)
    ob.parent = parent
    ob.location = location
    ob.rotation_mode = "XYZ"
    return ob

def apply_cutter(ob, cutter_polys, z0, z1):
    """Cut vertical holes through ob (exact boolean), then bake the result into its mesh."""
    bm = bmesh.new()
    for poly in cutter_polys:
        lo = [bm.verts.new((x, y, z0)) for x, y in poly]
        hi = [bm.verts.new((x, y, z1)) for x, y in poly]
        bm.faces.new(hi)
        bm.faces.new(list(reversed(lo)))
        for i in range(len(poly)):
            j = (i + 1) % len(poly)
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    me = bpy.data.meshes.new(ob.name + "_cut")
    bm.to_mesh(me)
    bm.free()
    cutter = bpy.data.objects.new(ob.name + "_cutter", me)
    ob.users_collection[0].objects.link(cutter)
    cutter.matrix_world = ob.matrix_world.copy()
    mod = ob.modifiers.new("holes", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    baked = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.remove(mod)
    ob.data = baked
    bpy.data.meshes.remove(old)
    bpy.data.objects.remove(cutter)
    bpy.data.meshes.remove(me)

# ---- parts --------------------------------------------------------------------------------------
def build_chassis(m, coll, root):
    p = Part(m)
    # Tub under the table: floor, back wall, side walls outside the table's widest point.
    p.box((0, -0.55, -0.53), (2.42, 1.00, 0.06), "chassis")
    p.box((0, -0.035, -0.31), (2.42, 0.05, 0.44), "chassis")
    for s in (-1, 1):
        p.box((s * 1.185, -0.55, -0.32), (0.025, 1.00, 0.42), "chassis")
    # Front apron below the shaft and the bearing plinth (spec: X +-0.8295, Z -0.26..-0.234).
    p.box((0, -1.10, -0.41), (2.42, 0.05, 0.30), "chassis")
    p.box((0, -1.047, -0.247), (1.659, 0.264, 0.026), "chassis")
    ob = p.to_object("LD_Chassis", coll, root)
    add_bevel(ob, 0.008)
    return ob

def build_bearings(m, coll, root):
    p = Part(m)
    for s in (-1, 1):
        x = s * BEARING_X
        p.box((x, SHAFT_Y, -0.1545), (0.156, 0.182, 0.159), "brass")
        p.box((x, SHAFT_Y - 0.092, -0.12), (0.12, 0.004, 0.06), "black")
        for dx in (-0.0895, 0.0895):
            p.cyl((x + dx, SHAFT_Y, SHAFT_Z), "X", 0.053, 0.023, "brass", segs=24)
    ob = p.to_object("LD_FrontBearings", coll, root)
    add_bevel(ob, 0.005)
    return ob

def build_wing(m, coll, root, side):
    """side = +1 right, -1 left. Layers: tray, light guide band, artwork, cover and trim."""
    tag = "Right" if side > 0 else "Left"
    poly = WING_OUTLINE if side > 0 else mirror_x(WING_OUTLINE)
    wing = empty(f"LD_{tag}Wing", coll, root)
    # Reference layering, bottom to top: gunmetal tray, brass band, printed artwork, a thick clear
    # acrylic cover with a chamfered top edge, and a white LED line running just inside that edge.
    top = WING_TOP
    t = Part(m)
    t.prism(offset_poly(poly, -0.004), -0.30, top - 0.070, "chassis")
    t.ring(poly, offset_poly(poly, -0.010), top - 0.072, top - 0.040, "brass")
    tray = t.to_object(f"LD_{tag}Tray", coll, wing)
    add_bevel(tray, 0.006)
    g = Part(m)
    g.ring(offset_poly(poly, -0.019), offset_poly(poly, -0.024), top + 0.0004, top + 0.0010, "glow_l" if side < 0 else "glow_r")
    guide = g.to_object(f"LD_{tag}LightGuide", coll, wing)
    a = Part(m)
    art_poly = offset_poly(poly, -0.012)
    a.prism(art_poly, top - 0.052, top - 0.044, "art_l" if side < 0 else "art_r", side="black")
    art = a.to_object(f"LD_{tag}Artwork", coll, wing)
    # Planar UVs over the artwork's bounding box (image not mirrored on the left).
    xs = [v[0] for v in art_poly]
    ys = [v[1] for v in art_poly]
    uv = art.data.uv_layers.new(name="UVMap")
    for loop in art.data.loops:
        co = art.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = ((co.x - min(xs)) / (max(xs) - min(xs)), (co.y - min(ys)) / (max(ys) - min(ys)))
    c = Part(m)
    c.chamfer_prism(offset_poly(poly, -0.006), top - 0.042, top - 0.012, top, 0.016, "cover")
    for x, y in poly:
        c.box((x, y, top - 0.050), (0.055, 0.055, 0.046), "brass")
    cover = c.to_object(f"LD_{tag}CoverAndTrim", coll, wing, smooth=50)
    add_bevel(cover, 0.003)
    return wing

def add_bevel(ob, width, segments=3):
    """Rounded edges like the reference's machined metal (kept as a modifier; exported applied)."""
    mod = ob.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(40)
    mod.harden_normals = True
    mod.miter_outer = "MITER_ARC"
    return mod

def screw(m, coll, name, parent, location):
    """Screw head (dome-ish, slotted) with a short shank; origin at the head's seat."""
    p = Part(m)
    p.cyl((0, 0, 0.0022), "Z", 0.0078, 0.0044, "screw", segs=20, r2=0.0064)
    p.box((0, 0, 0.0046), (0.0118, 0.0018, 0.0012), "hole")
    p.box((0, 0, 0.0046), (0.0018, 0.0118, 0.0012), "hole")
    p.cyl((0, 0, -0.011), "Z", 0.0030, 0.022, "screw", segs=10)
    return p.to_object(name, coll, parent, location)

def build_table(m, coll, root):
    tilt = empty("LD_TableTilt", coll, root, (0, SHAFT_Y, SHAFT_Z))
    o = Vector((0, SHAFT_Y, SHAFT_Z))   # tilt-local origin, subtract from world-space rest positions
    shaft = Part(m)
    shaft.cyl((0, 0, 0), "X", SHAFT_R, SHAFT_HX * 2, "shaft", segs=24)
    for s in (-1, 1):
        shaft.cyl((s * 0.40, 0, 0), "X", SHAFT_R + 0.006, 0.03, "brass", segs=24)
    shaft.to_object("LD_FrontShaft", coll, tilt)
    impact = empty("LD_TableImpact", coll, tilt)   # same origin as the tilt axis: shakes stack on top
    local = lambda x, y, z: (x - o.x, y - o.y, z - o.z)

    openings = [rect(x, BAY_Y, OPEN_HX, OPEN_HY) for x in BAY_X]

    # Felt slab (doubles as the carrier plate) with the three openings cut through it.
    group = empty("LD_FeltAndOuterRim", coll, impact)
    f = Part(m, o)
    f.prism(offset_poly(TABLE_OUTLINE, -0.020), RIM_BOTTOM, 0.0, "felt", side="black", bottom="black")
    felt = f.to_object("LD_Felt", coll, group)
    bpy.context.view_layer.update()
    apply_cutter(felt, [[(x - o.x, y - o.y) for x, y in op] for op in openings], -0.5, 0.5)
    r = Part(m, o)
    r.ring(TABLE_OUTLINE, offset_poly(TABLE_OUTLINE, -RIM_T), RIM_BOTTOM, RIM_TOP, "brass")
    for inset in (RIM_T + 0.009, RIM_T + 0.009 + 0.0058):
        r.ring(offset_poly(TABLE_OUTLINE, -inset), offset_poly(TABLE_OUTLINE, -inset - 0.0018), 0.0, 0.0008, "gold_line")
    r.box((0, -0.0950, 0.012), (0.155, 0.021, 0.006), "brass")
    add_bevel(r.to_object("LD_OuterRim", coll, group), 0.005)

    # Carrier and wells (fixed to the table): four walls and a floor per bay.
    w = Part(m, o)
    for x, op in zip(BAY_X, openings):
        w.ring(offset_poly(op, WELL_WALL), op, WELL_FLOOR, -0.006, "well")
        w.box((x, BAY_Y, WELL_FLOOR - 0.006), (2 * OPEN_HX + 2 * WELL_WALL, 2 * OPEN_HY + 2 * WELL_WALL, 0.012), "well")
    # Rear support anchors under the table back (the struts attach here).
    for s in (-1, 1):
        w.box((s * 0.45, -0.25, RIM_BOTTOM - 0.012), (0.08, 0.08, 0.024), "chassis")
    w.to_object("LD_TableCarrierAndWells", coll, impact)

    # Fixed socket frames with their gold double line.
    rims = Part(m, o)
    for x in BAY_X:
        outer = rect(x, BAY_Y, OPEN_HX + RIM, OPEN_HY + RIM, RIM_CHAMFER)
        inner = rect(x, BAY_Y, OPEN_HX, OPEN_HY, 0.004)
        rims.ring(outer, inner, -0.006, FRAME_TOP, "teal")
        # brass lip on the frame's outer edge and small brass corner brackets inside (reference)
        rims.ring(outer, offset_poly(outer, -0.0035), FRAME_TOP, FRAME_TOP + 0.0012, "brass")
        for sx in (-1, 1):
            for sy in (-1, 1):
                cx, cy = x + sx * (OPEN_HX - 0.022), BAY_Y + sy * (OPEN_HY - 0.022)
                rims.box((cx, cy, FRAME_TOP + 0.0005), (0.016, 0.0016, 0.001), "gold_line")
                rims.box((cx, cy, FRAME_TOP + 0.0005), (0.0016, 0.016, 0.001), "gold_line")
        for d in (0.006, 0.011):
            line = rect(x, BAY_Y, OPEN_HX + d, OPEN_HY + d, 0.004)
            rims.ring(offset_poly(line, 0.0016), line, FRAME_TOP, FRAME_TOP + 0.0006, "gold_line")
    rims.to_object("LD_SocketRims", coll, impact)

    # Detachable trim: per bay a back clip and a front clip, each on its own mount face (the mount
    # face and its screw holes are what stays visible once a clip comes off).
    trim = empty("LD_DetachableTrim", coll, impact)
    fasteners = empty("LD_Fasteners", coll, impact)
    mounts = Part(m, o)
    clips, screws = [], []
    for i, x in enumerate(BAY_X):
        tag = "LCR"[i]
        # front clip: 0.155 x 0.038, two screws at the ends of the black centre cap
        mounts.box((x, FRONT_CLIP_Y, FRAME_TOP + 0.0015), (0.150, 0.034, 0.003), "mount")
        for dx in (-0.066, 0.066):
            mounts.cyl((x + dx, FRONT_CLIP_Y, FRAME_TOP + 0.0032), "Z", 0.0042, 0.0006, "hole", segs=12)
        c = Part(m)
        c.box((0, 0, 0.006), (0.155, 0.038, 0.012), "brass")
        for ex in (-0.0775, 0.0775):   # hinge barrels at the ends (reference front clips)
            c.cyl((ex, 0.004, 0.009), "X", 0.009, 0.014, "brass", segs=16)
        c.box((0, 0, 0.0128), (0.107, 0.025, 0.0016), "black")
        for dx in (-0.066, 0.066):
            c.cyl((dx, 0, 0.0122), "Z", 0.0042, 0.0006, "hole", segs=12)
        clip = c.to_object(f"LD_FrontClip_{tag}", coll, trim, local(x, FRONT_CLIP_Y, FRAME_TOP + 0.003))
        add_bevel(clip, 0.0015, 2)
        clips.append(clip)
        for k, dx in enumerate((-0.066, 0.066)):
            # A screw that is still held by its clip rides with the clip (it cannot stay behind).
            # The front screws are children of their clip, so a loosened clip carries its screws
            # (LD_Fasteners keeps the back and corner screws).
            screws.append(screw(m, coll, f"LD_Screw_{tag}F{'ab'[k]}", clip, (dx, 0, 0.012)))
        # back clip: 0.096 x 0.018, one screw in the middle
        mounts.box((x, BACK_CLIP_Y, FRAME_TOP + 0.0015), (0.092, 0.016, 0.003), "mount")
        b = Part(m)
        b.box((0, 0, 0.004), (0.096, 0.018, 0.008), "brass")
        b.cyl((0, 0, 0.009), "X", 0.0085, 0.080, "brass", segs=16)   # rounded barrel (reference)
        for ex in (-0.044, 0.044):
            b.cyl((ex, 0, 0.009), "X", 0.0095, 0.008, "brass", segs=16)
        bclip = b.to_object(f"LD_BackClip_{tag}", coll, trim, local(x, BACK_CLIP_Y, FRAME_TOP + 0.003))
        add_bevel(bclip, 0.0012, 2)
        clips.append(bclip)
        screws.append(screw(m, coll, f"LD_Screw_{tag}B", fasteners, local(x, BACK_CLIP_Y, FRAME_TOP + 0.003 + 0.0175)))
    # Front corner covers of the outer rim (static in this prototype, still separate objects).
    for s, (cx, cy) in ((-1, (-1.122, -0.900)), (1, (1.122, -0.900))):
        cc = Part(m)
        cc.box((0, 0, 0.004), (0.07, 0.05, 0.008), "brass")
        cover = cc.to_object(f"LD_CornerCover_{'L' if s < 0 else 'R'}", coll, trim, local(cx, cy, RIM_TOP))
        screws.append(screw(m, coll, f"LD_Screw_Corner{'L' if s < 0 else 'R'}", fasteners, local(cx, cy, RIM_TOP + 0.008)))
    mounts.to_object("LD_MountFaces", coll, impact)

    dmg = empty("LD_DamageSurface", coll, impact)
    dmg.hide_render = True

    # Socket pivots (local Y rotation) with double-sided plates.
    pivots = []
    for i, x in enumerate(BAY_X):
        tag = "LCR"[i]
        piv = empty(f"LD_SocketPivot_{tag}", coll, impact, local(x, BAY_Y, 0.0))
        pl = Part(m)
        pl.box((0, 0, 0), (2 * PLATE_HX, 2 * PLATE_HY, PLATE_T), "plate")
        for zf in (PLATE_T / 2, -PLATE_T / 2 - 0.0006):
            ln = rect(0, 0, PLATE_HX - 0.02, PLATE_HY - 0.02, 0.01)
            pl.ring(offset_poly(ln, 0.0014), ln, zf, zf + 0.0006, "gold_line")
        pl.to_object(f"LD_SocketPlate_{tag}", coll, piv)
        pivots.append(piv)
    return tilt, impact, pivots, clips, screws

def build_cards(m, coll, pivots):
    """Demo cards on the centre plate: one on each face so a flip never makes a card reappear."""
    cards = []
    for face, zsign in (("Top", 1), ("Bottom", -1)):
        p = Part(m)
        p.box((0, 0, 0), (0.300, 0.420, 0.003), "card")
        ln = rect(0, 0, 0.135, 0.195, 0.012)
        p.ring(offset_poly(ln, 0.004), ln, 0.0015, 0.0021, "gold_line")
        ob = p.to_object(f"LD_DemoCard_{face}", coll, pivots[1], (0, 0, zsign * (PLATE_T / 2 + 0.0016)))
        if zsign < 0:
            ob.rotation_euler = (0, math.pi, 0)
        cards.append(ob)
    return cards

def build_struts(m, coll, root, impact):
    """Telescoping rear supports: sleeve on the chassis floor, rod on the table; each aims at the other."""
    for s in (-1, 1):
        x = s * 0.45
        base = empty(f"LD_StrutBase_{'L' if s < 0 else 'R'}", coll, root, (x, -0.25, -0.56))
        top = empty(f"LD_StrutTop_{'L' if s < 0 else 'R'}", coll, impact)
        top.matrix_parent_inverse.identity()
        top.location = (x, -0.25 - SHAFT_Y, RIM_BOTTOM - 0.024 - SHAFT_Z)
        sl = Part(m)
        sl.cyl((0, 0, 0.155), "Z", 0.026, 0.31, "chassis", segs=20)
        sleeve = sl.to_object(f"LD_StrutSleeve_{'L' if s < 0 else 'R'}", coll, base)
        rd = Part(m)
        rd.cyl((0, 0, -0.155), "Z", 0.017, 0.31, "silver", segs=16)
        rod = rd.to_object(f"LD_StrutRod_{'L' if s < 0 else 'R'}", coll, top)
        for ob, target, axis in ((sleeve, top, "TRACK_Z"), (rod, base, "TRACK_NEGATIVE_Z")):
            con = ob.constraints.new("DAMPED_TRACK")
            con.target = target
            con.track_axis = axis

def ld_build(tex_dir):
    old = bpy.data.collections.get(COLL)
    if old:
        for ob in list(old.all_objects):
            bpy.data.objects.remove(ob)
        bpy.data.collections.remove(old)
    coll = bpy.data.collections.new(COLL)
    bpy.context.scene.collection.children.link(coll)
    m = materials(tex_dir)
    root = empty("LD_Root", coll)
    build_chassis(m, coll, root)
    build_wing(m, coll, root, -1)
    build_wing(m, coll, root, 1)
    build_bearings(m, coll, root)
    debris = empty("LD_Debris", coll, root)
    tilt, impact, pivots, clips, screws = build_table(m, coll, root)
    cards = build_cards(m, coll, pivots)
    build_struts(m, coll, root, impact)
    bpy.context.view_layer.update()
    # Rest state of every part that can move, for ld_restore().
    rest = {}
    for ob in coll.all_objects:
        rest[ob.name] = (ob.parent.name if ob.parent else None, tuple(ob.location), tuple(ob.rotation_euler), ob.hide_render)
    bpy.context.scene["ld_rest"] = repr(rest)
    tris = sum(len(p.vertices) - 2 for ob in coll.all_objects if ob.type == "MESH" for p in ob.data.polygons)
    return {"objects": len(coll.all_objects), "triangles": tris, "screws": len(screws), "clips": len(clips)}
