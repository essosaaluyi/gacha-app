"""Cabinet A, P04 DRAW button rebuilt from Codex's draw-detail-v1 (parts D01-D11).

Source of every radius / height: design-ref/cabinet-upgrade/production-v2/P04/draw-detail-v1/spec.json
(head-local axial section: Z=0 at the resting silver crown, +Z toward the player, CG units).
The moving head hangs off the existing DRAW_Press (stroke .025 along local -Z); the D09 guide and dust
shroud hang off the fixed DRAW seat. The crown sits .386 above the seat. The fascia parent's .98222 scale
is inherited once through the parent chain (never applied again here).
"""
import json
import math
from pathlib import Path

import bmesh
import bpy

SPEC_PATH = (Path(__file__).resolve().parents[2] / "design-ref" / "cabinet-upgrade" / "production-v2" / "P04"
             / "draw-detail-v1" / "spec.json")


def load_spec():
    return json.loads(SPEC_PATH.read_text(encoding="utf-8"))


def rgba(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb], 1)


def _mat(name, color, metal, rough, trans=0.0, ior=1.5, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    for k, v in (("Base Color", rgba(color)), ("Metallic", metal), ("Roughness", rough),
                 ("Transmission Weight", trans), ("IOR", ior), ("Emission Color", rgba(color)),
                 ("Emission Strength", emit)):
        p.inputs[k].default_value = v
    return m


LABELS = {"glass": "D01 glass lens", "silver": "D02 turned silver", "letters": "D03 white resin legend",
          "dial": "D04 blue-black dial", "guide": "D05 PMMA light guide", "pcb": "D06 LED board",
          "grip": "D07 black grip", "skirt": "D08 black skirt", "plunger": "D09 plunger metal",
          "pocket": "D10 dark metal facet", "seal": "D11 elastomer"}


def materials(sp):
    M = {k: _mat("DRAW | " + LABELS.get(k, k), *v) for k, v in sp["materials"].items()}
    il = sp["illumination"]
    M["exit"] = _mat("DRAW | D05 cyan exit (LED)", il["color"], 0, .22, 0, 1.49, il["onStrength"])
    M["chip"] = _mat("DRAW | D06 LED package", "#13414B", 0, .27)
    # ext7 (owner reference): the four corner facets read as bright polished silver streaks
    M["facet"] = _mat("DRAW | D10 corner facet", "#C3CAD1", 1.0, .12)
    M["floor"] = _mat("DRAW | D10 graphite floor", "#151B20", .25, .39)
    # Codex review 4: the outer ledge back to dark gunmetal (the brightest parts are the lower corner facets)
    M["ledge"] = _mat("DRAW | D10 outer ledge", "#505A64", .85, .25)
    M["groove"] = _mat("DRAW | D04 dial machining", "#4F6870", .70, .32)   # review 4: rings read a little more
    # Codex review 4: black moulded resin; a raking light picks out only the diamond tips
    M["knurl"] = _mat("DRAW | D07 knurl facets", "#303438", 0, .30)
    M["crown_groove"] = _mat("DRAW | D02 crown groove (dark)", "#3A4048", 1.0, .32)
    # review 4: the skirt keeps a soft reflection of the log, not readable letters
    M["skirt"].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .38
    return M


def _finish(ob, sharp_deg=24):
    """Consistent outward normals (glass refracts correctly) and flat machined breaks."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for e in bm.edges:
        if e.is_manifold and e.calc_face_angle(0) > math.radians(sharp_deg):
            e.smooth = False
    bm.to_mesh(ob.data)
    bm.free()
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def lathe(build, name, profile, mat, parent, seg=144, seg_mats=None):
    """Revolve a closed (r, z) section about local Z (Codex reference lathe)."""
    rings, verts = [], []
    for r, z in profile:
        s = len(verts)
        if r == 0:
            verts.append((0, 0, z))
            rings.append([s] * seg)
        else:
            verts += [(r * math.cos(i * math.tau / seg), r * math.sin(i * math.tau / seg), z) for i in range(seg)]
            rings.append(list(range(s, s + seg)))
    faces = []
    follow = rings[1:] + rings[:1] if len(rings) > 2 else rings[1:]
    for a, b in zip(rings, follow):
        for i in range(seg):
            j = (i + 1) % seg
            idx = tuple(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(idx) > 2:
                faces.append(idx)
    ob = build.mesh(name, verts, faces, mat, parent)
    if seg_mats:      # {profile segment index: material}, segment k joins profile points k and k+1
        slots = {}
        for k, m in seg_mats.items():
            if m.name not in slots:
                ob.data.materials.append(m)
                slots[m.name] = len(ob.data.materials) - 1
        for f in ob.data.polygons:
            m = seg_mats.get(f.index // seg)
            if m:
                f.material_index = slots[m.name]
    return _finish(ob)


def legend(build, p, mat, parent):
    cu = bpy.data.curves.new("DRAW D03 legend", "FONT")
    cu.body = "DRAW"
    for fn in ("seguisb.ttf", "segoeuib.ttf"):
        f = Path("C:/Windows/Fonts") / fn
        if f.is_file():
            cu.font = bpy.data.fonts.load(str(f), check_existing=True)
            break
    cu.align_x = cu.align_y = "CENTER"
    cu.size = .14
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = .00115, .00035, 3
    cu.materials.append(mat)
    ob = build.place(bpy.data.objects.new("DRAW D03 legend", cu), parent, (0, 0, sum(p["z"]) / 2))
    bpy.context.view_layer.update()
    ob.scale.x = p["width"] / ob.dimensions.x
    ob.scale.y = p["height"] / ob.dimensions.y
    return build.convert_mesh(ob)


def knurl(build, p, mat, parent):
    """128 x 10 raised diamonds on the D07 band (real relief .00115, Codex reference geometry)."""
    verts, faces = [], []
    count, rows = p["knurlCount"], p["knurlRows"]
    step = math.tau / count
    lo, hi = p["knurlZ"]
    dz = (hi - lo) / rows
    for j in range(rows):
        z = lo + (j + .5) * dz
        for i in range(count):
            a = (i + .5 * (j % 2)) * step
            s = len(verts)
            pts = [(a - step * .4, z, .2119), (a, z - dz * .43, .2119), (a + step * .4, z, .2119),
                   (a, z + dz * .43, .2119), (a, z, .212 + p["knurlRelief"])]
            verts += [(r * math.cos(t), r * math.sin(t), h) for t, h, r in pts]
            faces += [(s + k, s + (k + 1) % 4, s + 4) for k in range(4)]
    return build.mesh("DRAW D07 diamond knurl", verts, faces, mat, parent)


def led_chips(build, p, mat, parent):
    verts, faces = [], []
    w, d, h = (v / 2 for v in p["ledSize"])
    for i in range(p["ledCount"]):
        a = i * math.tau / p["ledCount"]
        s = len(verts)
        for z in (-h, h):
            verts += [(math.cos(a) * (p["ledRadius"] + x) - math.sin(a) * y,
                       math.sin(a) * (p["ledRadius"] + x) + math.cos(a) * y, -.051 + z)
                      for x, y in ((-d, -w), (d, -w), (d, w), (-d, w))]
        faces += [tuple(s + k for k in f) for f in
                  ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
    return build.mesh("DRAW D06 side LED packages", verts, faces, mat, parent)


def build_pocket(build, g, outer, inner, seat_xy, M, lean_deg, yaw_deg, ring_fn):
    """D10: eight fixed facets lofted from the fascia outline to the inner floor; the four corner facets
    take a brighter metal so they read as the reference's light streaks. Graphite floor with a round
    opening around the guide; dark-metal outer ledge."""
    sp = load_spec()["mount"]
    depth = sp["pocketOuter"][2]
    verts = [(x, y, 0.0) for x, y in outer] + [(x, y, -depth) for x, y in inner]
    faces = [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)]
    f = build.mesh("DRAW pocket | D10 chamfer facets", verts, faces, M["pocket"], g)
    f.data.materials.append(M["facet"])
    for p in f.data.polygons:
        p.material_index = p.index % 2
    build.bevel(f, .004)          # ext7: wider than spec .0018 so each fold catches a highlight
    # floor: opening centred where the press axis (lean up, then yaw) crosses the floor plane
    sx, sy, sz = seat_xy
    la, ya = math.radians(lean_deg), math.radians(yaw_deg)
    t = (-depth - sz) / (math.cos(la) * math.cos(ya))
    sx, cy = sx + t * math.cos(la) * math.sin(ya), sy + t * math.sin(la)
    r = .145
    # round opening (spec): 64 even angles plus the 8 octagon corners, so the outer edge still meets
    # the facets exactly; each outer point is where a ray from the hole centre crosses the octagon
    def ray_hit(a):
        dx, dy = math.cos(a), math.sin(a)
        best = None
        for i in range(8):
            (x1, y1), (x2, y2) = inner[i], inner[(i + 1) % 8]
            ex, ey = x2 - x1, y2 - y1
            den = dx * ey - dy * ex
            if abs(den) < 1e-12:
                continue
            t = ((x1 - sx) * ey - (y1 - cy) * ex) / den
            u = ((x1 - sx) * dy - (y1 - cy) * dx) / den
            if t > 0 and -1e-9 <= u <= 1 + 1e-9 and (best is None or t < best):
                best = t
        return sx + best * dx, cy + best * dy
    corners = [round(math.atan2(y - cy, x - sx) % math.tau, 9) for x, y in inner]
    angs = sorted(set([round(i * math.tau / 64, 9) for i in range(64)] + corners))
    outer_ring = [(x, y, -depth) for x, y in
                  ((inner[corners.index(a)] if a in corners else ray_hit(a)) for a in angs)]
    n = len(angs)
    hole = [(sx + r * math.cos(a), cy + r * math.sin(a), -depth) for a in angs]
    ffaces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    fl = build.mesh("DRAW pocket | D10 floor", outer_ring + hole, ffaces, M["floor"], g)
    build.bevel(fl, .001)
    # a closed graphite cup behind the opening (without it the white rear housing shows through the hole)
    cup = build.empty("DRAW pocket | D10 rear cup mount", g, (sx, cy, 0))
    lathe(build, "DRAW pocket | D10 rear cup", [(0, -.24), (r + .008, -.24), (r + .008, -depth - .0005),
                                                (r, -depth - .0005), (r, -.232), (0, -.232)], M["floor"], cup, 96)
    ring_fn("DRAW pocket | D10 outer ledge", M["ledge"])


def build_knob(build, seat, press, M, scale=1.0):
    sp = load_spec()
    crown = sp["mount"]["crownFromSeat"]
    head = build.empty("DRAW head (crown Z=0)", press, (0, 0, crown))
    guide = build.empty("DRAW guide mount (fixed)", seat, (0, 0, crown))
    head.scale = guide.scale = (scale, scale, scale)    # uniform; the stroke stays .025 on DRAW_Press
    parts = {p["id"]: p for p in sp["parts"]}
    for pid, p in parts.items():
        if "profile" in p:
            name = "DRAW %s %s" % (pid, p["name"])
            prof = p["profile"]
            # D02: the cut groove (profile points 6-9, floor Z -.004 at R .205-.208) stays dark
            sm = {k: M["crown_groove"] for k in (6, 7, 8)} if pid == "D02" else None
            lathe(build, name, prof, M[p["material"]], head, seg_mats=sm)
    legend(build, parts["D03"], M["letters"], head)
    d4 = parts["D04"]
    for i, r in enumerate(d4["radii"]):
        lathe(build, "DRAW D04 dial machining %d" % (i + 1), [(r, -.0349), (r - d4["grooveWidth"], -.0349)],
              M["groove"], head, 96)
    r1, r2, z = parts["D05"]["emittingBand"]
    lathe(build, "DRAW D05 cyan exit band", [(r2, z), (r1, z)], M["exit"], head)
    led_chips(build, parts["D06"], M["chip"], head)
    knurl(build, parts["D07"], M["knurl"], head)
    # moving support (the spec's "支持プレート" between the head and the plunger; hidden from the game camera)
    lathe(build, "DRAW D09 support plate", [(0, -.075), (.190, -.075), (.190, -.068), (0, -.068)], M["plunger"], head)
    lathe(build, "DRAW D09 stem", [(0, -.206), (.05, -.206), (.05, -.074), (0, -.074)], M["plunger"], head)
    d9 = parts["D09"]
    lo, hi = d9["housingZ"]
    lathe(build, "DRAW D09 fixed guide", [(d9["boreR"], lo), (d9["housingR"], lo), (d9["housingR"], hi),
                                          (d9["boreR"], hi)], M["plunger"], guide)
    lathe(build, "DRAW D09 fixed dust shroud", d9["dustShroud"], M["skirt"], guide)
    return head


def set_led(on):
    m = bpy.data.materials.get("DRAW | D05 cyan exit (LED)")
    if not m:
        return
    il = load_spec()["illumination"]
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Emission Strength"].default_value = il["onStrength"] if on else il["offStrength"]
    p.inputs["Base Color"].default_value = rgba(il["color"] if on else "#13414B")


def corner_lights(scene, strength=1.0):
    """Codex review 4: the reference's brightest pocket parts are white streaks down the lower-left and
    lower-right corner facets. A narrow strip light sits on each facet's mirror direction from the game
    camera, so its reflection runs down the facet toward the floor; light linking keeps it on the facets."""
    from mathutils import Matrix, Vector
    cam = bpy.data.objects.get("Cam_Game")
    f = bpy.data.objects.get("DRAW pocket | D10 chamfer facets")
    if not (cam and f):
        return
    coll = bpy.data.collections.new("DRAW corner light receivers")
    coll.objects.link(f)
    mw = f.matrix_world
    vs = [mw @ v.co for v in f.data.vertices]
    for idx, tag in ((7, "L"), (1, "R")):          # chamf order: face 1 = lower-right, face 7 = lower-left
        poly = f.data.polygons[idx]
        c = mw @ poly.center
        n = (mw.to_3x3() @ poly.normal).normalized()
        v = (cam.matrix_world.translation - c).normalized()
        if n.dot(v) < 0:
            n = -n
        r = (2 * n.dot(v) * n - v).normalized()
        a, b = poly.vertices[0], poly.vertices[1]            # outer edge of the facet
        outer_mid = (vs[a] + vs[b]) / 2
        slope = (c - outer_mid).normalized()                 # down the facet toward the floor
        z = r
        y = (slope - z * slope.dot(z)).normalized()
        x = y.cross(z)
        d = bpy.data.lights.new("DRAW corner streak %s" % tag, "AREA")
        d.shape, d.size, d.size_y, d.energy = "RECTANGLE", .012, .22, 3.0 * strength
        d.use_shadow = False          # the knob would otherwise block the mirror path
        lo = bpy.data.objects.new(d.name, d)
        scene.collection.objects.link(lo)
        lo.matrix_world = Matrix.Translation(c + r * 1.0) @ Matrix((x, y, z)).transposed().to_4x4()
        lo.visible_camera = False
        lo.light_linking.receiver_collection = coll
        lo["studio"] = True
