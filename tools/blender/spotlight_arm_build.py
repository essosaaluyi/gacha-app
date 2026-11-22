# Spotlight arm (docs/spotlight-arm-3d-spec.md): builds the fixture in the open Blender scene.
# Run inside Blender:  exec(open(r"<repo>/tools/blender/spotlight_arm_build.py").read())
# Every moving part is one mesh object whose origin sits on the joint it turns about, parented in
# chain order, so the hierarchy exports to GLB as plain nodes (no skinning). Metres, Z up; the
# light looks along -Y in the extended pose. SA_POSES holds the folded and extended joint values;
# sa_audit() samples the emerge sequence and reports any parts that pass through each other.

import math
import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils import geometry as mgeo

COLL = "SpotlightArm"

# ---- dimensions (spec chapter 2) -------------------------------------------------------------
L_LO, L_UP = 0.260, 0.235          # shoulder->elbow, elbow->wrist
BAR_W, BAR_T = 0.011, 0.004        # flat bar: in-plane width, thickness
Y_LO, Y_UP = 0.018, 0.010          # bar pairs sit at +-y (lower outside, upper inside: they fold past)
BOX_L, BOX_W, BOX_D, WALL = 0.390, 0.128, 0.210, 0.004
X_T = -BOX_L / 2 + 0.006 + 0.102   # turret axis: leaves room for the folded head on the -X side
SHOULDER_Z = 0.062                 # shoulder axis above the turret origin (flange bottom)
YOKE_Z = 0.016                     # yoke swivel plane above the wrist axis
HEAD_Z = 0.069                     # head tilt axis above the swivel plane
RISE = (0.030 - SHOULDER_Z) - (-BOX_D + WALL)  # turret lift between folded and extended

SA_POSES = {
    "folded": dict(flapA=0, flapB=0, rise=0, turret=0, shoulder=90, elbow=-161, wrist=-19, yoke=90, head=0),
    "extended": dict(flapA=-150, flapB=150, rise=RISE, turret=0, shoulder=35.5, elbow=-111.7, wrist=76.2, yoke=0, head=0),
}

# ---- materials (spec chapter 8) --------------------------------------------------------------
def hexrgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c] + [1]

def material(name, color, metal, rough, **extra):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    sets = {"Base Color": hexrgb(color), "Metallic": metal, "Roughness": rough}
    sets.update(extra)
    for key, value in sets.items():
        if key in p.inputs:
            p.inputs[key].default_value = value
    return m

def materials():
    glass_render = {"surface_render_method": "DITHERED", "use_raytrace_refraction": True}
    out = {
        "black": material("SA_PowderBlack", "#141518", 0.2, 0.55),
        "gun": material("SA_Gunmetal", "#2a2e34", 0.7, 0.38),
        "alu": material("SA_Aluminium", "#b8bcc2", 1.0, 0.30, **{"Anisotropic": 0.5}),
        "chrome": material("SA_Chrome", "#e6e8ec", 1.0, 0.12),
        "glass": material("SA_Glass", "#ffffff", 0.0, 0.0, **{"Transmission Weight": 1.0, "IOR": 1.5}),
        "led": material("SA_LED", "#ffffff", 0.0, 0.5, **{"Emission Color": (1, 1, 1, 1), "Emission Strength": 25.0}),
        "inner": material("SA_BoxInner", "#07080a", 0.0, 0.9),
        "gold": material("SA_FlapGold", "#b58a3c", 0.9, 0.35),
        "rubber": material("SA_Cable", "#0b0b0c", 0.0, 0.6),
    }
    for key, value in glass_render.items():  # EEVEE: let the LED and reflector show through
        if hasattr(out["glass"], key):
            setattr(out["glass"], key, value)
    return out

# ---- bmesh helpers ---------------------------------------------------------------------------
class Part:
    """One rigid group being built: a bmesh plus its material slot list."""
    def __init__(self, mats):
        self.bm = bmesh.new()
        self.mats = mats
        self.slots = []

    def slot(self, key):
        if key not in self.slots:
            self.slots.append(key)
        return self.slots.index(key)

    def _tag(self):
        for f in self.bm.faces:
            f.tag = True

    def _paint(self, key):
        idx = self.slot(key)
        for f in self.bm.faces:
            if not f.tag:
                f.material_index = idx
                f.tag = True

    def box(self, lo, hi, key, bevel=0.0, segs=3):
        self._tag()
        lo, hi = Vector(lo), Vector(hi)
        size, mid = hi - lo, (hi + lo) / 2
        mat = Matrix.Translation(mid) @ Matrix.Diagonal((size.x, size.y, size.z, 1))
        geo = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        if bevel > 0:
            vs = set(geo["verts"])
            edges = [e for e in self.bm.edges if e.verts[0] in vs and e.verts[1] in vs]
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
        self._paint(key)

    def oriented_box(self, center, size, rot, key):
        self._tag()
        mat = Matrix.Translation(center) @ rot.to_4x4() @ Matrix.Diagonal((*size, 1))
        bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        self._paint(key)

    def cyl(self, center, axis, r, length, key, segs=16, r2=None, caps=True):
        self._tag()
        rot = {"X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X"), "Z": Matrix.Identity(4)}[axis]
        mat = Matrix.Translation(center) @ rot
        bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r,
                              radius2=r if r2 is None else r2, depth=length, matrix=mat)
        self._paint(key)

    def tube(self, center, axis, r_out, r_in, length, key, segs=24):
        """Open ring (annulus extruded along the axis)."""
        self._tag()
        rot = {"X": Matrix.Rotation(math.pi / 2, 3, "Y"), "Y": Matrix.Rotation(-math.pi / 2, 3, "X"), "Z": Matrix.Identity(3)}[axis]
        c = Vector(center)
        rings = []
        for z, r in ((-length / 2, r_out), (length / 2, r_out), (length / 2, r_in), (-length / 2, r_in)):
            rings.append([self.bm.verts.new(c + rot @ Vector((r * math.cos(a), r * math.sin(a), z)))
                          for a in (2 * math.pi * i / segs for i in range(segs))])
        for k in range(4):
            a, b = rings[k], rings[(k + 1) % 4]
            for i in range(segs):
                j = (i + 1) % segs
                self.bm.faces.new((a[i], a[j], b[j], b[i]))
        self._paint(key)

    def bar(self, p0, p1, y, key, w=BAR_W, t=BAR_T, boss=0.0):
        """Flat bar between two (x, z) points at depth y, with rounded ends (or end bosses)."""
        p0, p1 = Vector((p0[0], y, p0[1])), Vector((p1[0], y, p1[1]))
        d = p1 - p0
        ang = math.atan2(d.x, d.z)
        self.oriented_box((p0 + p1) / 2, (w, t, d.length), Matrix.Rotation(ang, 3, "Y"), key)
        for p in (p0, p1):
            self.cyl(p, "Y", boss or w / 2, t, key, segs=12)

    def helix(self, z0, z1, x, y, r, wire, turns, key, seg_turn=8, sides=4):
        self._tag()
        n = int(turns * seg_turn)
        rings = []
        for i in range(n + 1):
            a = 2 * math.pi * i / seg_turn
            z = z0 + (z1 - z0) * i / n
            c = Vector((x + r * math.cos(a), y + r * math.sin(a), z))
            tangent = Vector((-r * math.sin(a) * 2 * math.pi / seg_turn, r * math.cos(a) * 2 * math.pi / seg_turn, (z1 - z0) / n)).normalized()
            radial = Vector((math.cos(a), math.sin(a), 0))
            side = tangent.cross(radial).normalized()
            rings.append([self.bm.verts.new(c + wire * (radial * math.cos(b) + side * math.sin(b)))
                          for b in (2 * math.pi * k / sides for k in range(sides))])
        for i in range(n):
            for k in range(sides):
                m = (k + 1) % sides
                self.bm.faces.new((rings[i][k], rings[i][m], rings[i + 1][m], rings[i + 1][k]))
        self._paint(key)

    def to_object(self, name, coll, parent=None, location=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for key in self.slots:
            me.materials.append(self.mats[key])
        # Smooth, with edges sharper than 35 degrees kept hard (exports as split normals to GLB).
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(35))
        ob = bpy.data.objects.new(name, me)
        coll.objects.link(ob)
        ob.parent = parent
        ob.location = location
        ob.rotation_mode = "XYZ"
        return ob

# ---- the parts -------------------------------------------------------------------------------
def build_box(m, coll):
    p = Part(m)
    hl, hw = BOX_L / 2, BOX_W / 2
    p.box((-hl, -hw, -BOX_D), (hl, hw, -BOX_D + WALL), "inner")                # floor
    p.box((-hl, -hw, -BOX_D), (-hl + WALL, hw, 0), "inner")                    # ends
    p.box((hl - WALL, -hw, -BOX_D), (hl, hw, 0), "inner")
    p.box((-hl + WALL, -hw, -BOX_D), (hl - WALL, -hw + WALL, 0), "inner")      # sides
    p.box((-hl + WALL, hw - WALL, -BOX_D), (hl - WALL, hw, 0), "inner")
    p.tube((X_T, 0, -BOX_D - 0.12), "Z", 0.016, 0.0125, 0.24, "black")        # lift sleeve under the floor
    return p.to_object("SA_Box", coll)

def build_flap(m, coll, root, sign):
    """sign -1: hinge on the -X end, lid extends +X (SA_FlapA); +1 mirrored (SA_FlapB)."""
    p = Part(m)
    length = BOX_L / 2 - 0.001
    x0, x1 = (0.0, length) if sign < 0 else (-length, 0.0)
    p.box((x0, -BOX_W / 2, 0.0005), (x1, BOX_W / 2, 0.002), "inner")
    p.box((x0, -BOX_W / 2, 0.002), (x1, BOX_W / 2, 0.004), "gold")
    for yy in (-0.04, 0.0, 0.04):
        p.cyl((0, yy, 0.002), "Y", 0.003, 0.03, "alu", segs=10)
    return p.to_object("SA_FlapA" if sign < 0 else "SA_FlapB", coll, root, (sign * BOX_L / 2, 0, 0))

def build_turret(m, coll, root):
    p = Part(m)
    p.cyl((0, 0, -0.12), "Z", 0.011, 0.24, "chrome")                          # lift piston
    p.cyl((0, 0, 0.003), "Z", 0.038, 0.006, "black", segs=24)                  # flange
    for i in range(6):
        a = 2 * math.pi * i / 6
        p.cyl((0.031 * math.cos(a), 0.031 * math.sin(a), 0.0065), "Z", 0.0028, 0.002, "alu", segs=8)
    p.cyl((0, 0, 0.023), "Z", 0.0275, 0.034, "black", segs=24)                 # column
    p.cyl((0, 0, 0.022), "Z", 0.0282, 0.004, "alu", segs=24)
    for s in (-1, 1):                                                          # clevis
        y0, y1 = sorted((s * 0.021, s * 0.025))
        p.box((-0.012, y0, 0.038), (0.012, y1, SHOULDER_Z), "black")
        p.cyl((0, s * 0.023, SHOULDER_Z), "Y", 0.012, 0.004, "black", segs=16)
        p.cyl((0, s * 0.027, SHOULDER_Z), "Y", 0.014, 0.004, "alu", segs=20)   # cap
    p.cyl((0, 0, SHOULDER_Z), "Y", 0.004, 0.050, "alu", segs=10)              # axle
    return p.to_object("SA_Turret", coll, root, (X_T, 0, -BOX_D + WALL))

def cable_with_clips(p, z0, z1, x, y_span):
    p.cyl((x, 0, (z0 + z1) / 2), "Z", 0.002, z1 - z0, "rubber", segs=8)
    for k in range(3):
        z = z0 + (z1 - z0) * (k + 0.5) / 3
        p.box((x - 0.0015, -y_span, z - 0.002), (x + 0.0035, y_span, z + 0.002), "black")

def build_lower(m, coll, turret):
    p = Part(m)
    p.cyl((0, 0, 0), "Y", 0.009, 2 * (Y_LO - BAR_T / 2), "black", segs=16)     # shoulder hub
    for s in (-1, 1):
        y = s * Y_LO
        p.bar((0, 0), (0, L_LO), y, "black", boss=0.007)                       # main bars
        p.bar((-0.020, 0.02), (-0.020, L_LO - 0.02), y, "black", boss=0.006)   # parallel link
        p.helix(0.035, 0.205, -0.010, y, 0.0035, 0.0007, 22, "chrome")         # tension springs
        for z in (0.031, 0.209):
            p.cyl((-0.007, y, z), "X", 0.0012, 0.008, "chrome", segs=6)        # spring anchors
            p.cyl((-0.010, y, z), "Z", 0.0035, 0.008, "chrome", segs=8)
        p.cyl((0, s * (Y_LO + BAR_T / 2 + 0.002), L_LO), "Y", 0.016, 0.004, "alu", segs=24)  # elbow caps
    p.cyl((0, 0, L_LO), "Y", 0.004, 2 * (Y_LO + BAR_T / 2), "alu", segs=10)   # elbow axle
    cable_with_clips(p, 0.03, L_LO - 0.03, 0.009, Y_LO - BAR_T / 2)
    return p.to_object("SA_LowerArm", coll, turret, (0, 0, SHOULDER_Z))

def build_upper(m, coll, lower):
    p = Part(m)
    p.cyl((0, 0, 0), "Y", 0.010, 2 * (Y_UP - BAR_T / 2), "black", segs=16)     # elbow hub
    for s in (-1, 1):
        y = s * Y_UP
        p.bar((0, 0), (0, L_UP), y, "black", boss=0.0065)
        p.bar((-0.018, 0.02), (-0.018, L_UP - 0.02), y, "black", boss=0.006)
    p.cyl((0, 0, L_UP), "Y", 0.003, 2 * (Y_UP + BAR_T / 2), "alu", segs=10)   # wrist axle
    cable_with_clips(p, 0.03, L_UP - 0.03, 0.008, Y_UP - BAR_T / 2)
    return p.to_object("SA_UpperArm", coll, lower, (0, 0, L_LO))

def build_wrist(m, coll, upper):
    p = Part(m)
    p.cyl((0, 0, 0), "Y", 0.007, 2 * (Y_UP - BAR_T / 2) - 0.0004, "black", segs=14)
    p.box((-0.007, -0.0075, 0.0), (0.007, 0.0075, 0.011), "black")
    p.cyl((0, 0, 0.013), "Z", 0.011, 0.006, "alu", segs=20)                    # swivel base
    return p.to_object("SA_Wrist", coll, upper, (0, 0, L_UP))

def build_yoke(m, coll, wrist):
    p = Part(m)
    p.cyl((0, 0, 0.0025), "Z", 0.011, 0.005, "black", segs=20)
    p.box((-0.053, -0.008, 0.005), (0.053, 0.008, 0.009), "black")            # bottom plate
    for s in (-1, 1):
        x0, x1 = sorted((s * 0.049, s * 0.053))
        p.box((x0, -0.008, 0.005), (x1, 0.008, HEAD_Z), "black")              # arms
        p.cyl((s * 0.051, 0, HEAD_Z), "X", 0.008, 0.004, "black", segs=16)
        p.cyl((s * 0.055, 0, HEAD_Z), "X", 0.010, 0.004, "alu", segs=20)       # caps
        p.cyl((s * 0.0465, 0, HEAD_Z), "X", 0.003, 0.005, "alu", segs=8)       # pivot pins
    return p.to_object("SA_Yoke", coll, wrist, (0, 0, YOKE_Z))

def build_head(m, coll, yoke):
    p = Part(m)
    p.box((-0.045, -0.040, -0.044), (0.045, 0.050, 0.044), "gun", bevel=0.016, segs=3)
    for i in range(9):
        x = -0.032 + i * 0.008
        p.box((x - 0.001, 0.044, -0.030), (x + 0.001, 0.056, 0.030), "gun")    # cooling fins
    p.tube((0, -0.049, 0), "Y", 0.029, 0.0235, 0.022, "black", segs=32)        # bezel
    p.cyl((0, -0.0498, 0), "Y", 0.023, 0.0175, "chrome", segs=32, r2=0.007, caps=False)  # reflector
    p.cyl((0, -0.0405, 0), "Y", 0.0075, 0.001, "led", segs=20)                 # LED disc
    p.cyl((0, -0.058, 0), "Y", 0.0235, 0.001, "glass", segs=32)                # front glass
    return p.to_object("SA_Head", coll, yoke, (0, 0, HEAD_Z))

# ---- poses -----------------------------------------------------------------------------------
JOINTS = {
    "flapA": ("SA_FlapA", "rotY"), "flapB": ("SA_FlapB", "rotY"),
    "rise": ("SA_Turret", "locZ"), "turret": ("SA_Turret", "rotZ"),
    "shoulder": ("SA_LowerArm", "rotY"), "elbow": ("SA_UpperArm", "rotY"),
    "wrist": ("SA_Wrist", "rotY"), "yoke": ("SA_Yoke", "rotZ"), "head": ("SA_Head", "rotX"),
}

def set_pose(values):
    for key, value in values.items():
        name, channel = JOINTS[key]
        ob = bpy.data.objects[name]
        if channel == "locZ":
            ob.location.z = -BOX_D + WALL + value
        else:
            ob.rotation_euler["XYZ".index(channel[-1])] = math.radians(value)
    bpy.context.view_layer.update()

def lerp_pose(a, b, t):
    return {k: a[k] + (b[k] - a[k]) * t for k in a}

def emerge_pose(t):
    """The emerge order (spec chapter 6): flaps, turret lift, arm unfold, aim."""
    f, e = SA_POSES["folded"], SA_POSES["extended"]
    def seg(t0, t1):
        return min(1.0, max(0.0, (t - t0) / (t1 - t0)))
    pose = dict(f)
    for keys, t0, t1 in ((("flapA", "flapB"), 0.00, 0.15), (("rise",), 0.12, 0.35),
                         (("shoulder", "elbow", "wrist"), 0.33, 0.75), (("yoke", "head", "turret"), 0.55, 0.90)):
        s = seg(t0, t1)
        for k in keys:
            pose[k] = f[k] + (e[k] - f[k]) * s
    return pose

# ---- collision audit -------------------------------------------------------------------------
ADJACENT = {  # pairs joined by a joint: contacts allowed inside the joint capsule (parent-local)
    ("SA_Box", "SA_FlapA"): ("SA_FlapA", (0, -0.1, 0), (0, 0.1, 0), 0.012),
    ("SA_Box", "SA_FlapB"): ("SA_FlapB", (0, -0.1, 0), (0, 0.1, 0), 0.012),
    ("SA_Box", "SA_Turret"): ("SA_Turret", (0, 0, -0.3), (0, 0, 0.0065), 0.045),
    ("SA_Turret", "SA_LowerArm"): ("SA_LowerArm", (0, -0.04, 0), (0, 0.04, 0), 0.02),
    ("SA_LowerArm", "SA_UpperArm"): ("SA_UpperArm", (0, -0.04, 0), (0, 0.04, 0), 0.021),
    ("SA_UpperArm", "SA_Wrist"): ("SA_Wrist", (0, -0.03, 0), (0, 0.03, 0), 0.012),
    ("SA_Wrist", "SA_Yoke"): ("SA_Yoke", (0, 0, -0.008), (0, 0, 0.006), 0.016),
    ("SA_Yoke", "SA_Head"): ("SA_Head", (-0.06, 0, 0), (0.06, 0, 0), 0.012),
}
PARTS = ["SA_Box", "SA_FlapA", "SA_FlapB", "SA_Turret", "SA_LowerArm", "SA_UpperArm", "SA_Wrist", "SA_Yoke", "SA_Head"]

def world_tris(name):
    ob = bpy.data.objects[name]
    me = ob.data
    me.calc_loop_triangles()
    mw = ob.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    return verts, tris

def seg_tri_points(a, b, tri):
    out = []
    d = b - a
    if d.length < 1e-9:
        return out
    hit = mgeo.intersect_ray_tri(tri[0], tri[1], tri[2], d.normalized(), a, True)
    if hit is not None and (hit - a).length <= d.length + 1e-9:
        out.append(hit)
    return out

def contact_points(ta, tb):
    pts = []
    for tri_a, tri_b in ((ta, tb), (tb, ta)):
        for i in range(3):
            pts += seg_tri_points(tri_a[i], tri_a[(i + 1) % 3], tri_b)
    return pts

def in_capsule(pt, p, q, r):
    pq = q - p
    t = max(0.0, min(1.0, (pt - p).dot(pq) / pq.length_squared))
    return (pt - (p + pq * t)).length <= r

def sa_audit(samples=60, poses=None):
    poses = poses or [emerge_pose(i / samples) for i in range(samples + 1)]
    problems = []
    for idx, pose in enumerate(poses):
        set_pose(pose)
        geo = {n: world_tris(n) for n in PARTS}
        trees = {n: BVHTree.FromPolygons(v, t, epsilon=0.0) for n, (v, t) in geo.items()}
        for i, a in enumerate(PARTS):
            for b in PARTS[i + 1:]:
                pairs = trees[a].overlap(trees[b])
                if not pairs:
                    continue
                cap = ADJACENT.get((a, b))
                if cap:
                    owner = bpy.data.objects[cap[0]].matrix_world
                    p, q, r = owner @ Vector(cap[1]), owner @ Vector(cap[2]), cap[3]
                bad = 0
                where = None
                va, ta_list = geo[a]
                vb, tb_list = geo[b]
                for ia, ib in pairs:
                    ta = [va[k] for k in ta_list[ia]]
                    tb = [vb[k] for k in tb_list[ib]]
                    pts = contact_points(ta, tb) or [sum(ta, Vector()) / 3]
                    if cap and all(in_capsule(pt, p, q, r) for pt in pts):
                        continue
                    bad += 1
                    where = where or tuple(round(c, 4) for c in pts[0])
                if bad:
                    problems.append({"sample": idx, "a": a, "b": b, "tris": bad, "at": where})
    return problems

# ---- build -----------------------------------------------------------------------------------
def sa_build():
    old = bpy.data.collections.get(COLL)
    if old:
        for ob in list(old.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
    coll = old or bpy.data.collections.new(COLL)
    if not old:
        bpy.context.scene.collection.children.link(coll)
    m = materials()
    root = bpy.data.objects.new("SA_Root", None)
    root.empty_display_type = "ARROWS"
    root.empty_display_size = 0.05
    coll.objects.link(root)
    box = build_box(m, coll)
    box.parent = root
    build_flap(m, coll, root, -1)
    build_flap(m, coll, root, 1)
    turret = build_turret(m, coll, root)
    lower = build_lower(m, coll, turret)
    upper = build_upper(m, coll, lower)
    wrist = build_wrist(m, coll, upper)
    yoke = build_yoke(m, coll, wrist)
    build_head(m, coll, yoke)
    set_pose(SA_POSES["extended"])
    tris = {n: (bpy.data.objects[n].data.calc_loop_triangles() or len(bpy.data.objects[n].data.loop_triangles)) for n in PARTS}
    return {"tris": tris, "total": sum(tris.values())}
