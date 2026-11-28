"""Render the P04 design reference in a temporary scene, without saving a model."""

import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector


folder = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
spec = json.loads((folder / "spec.json").read_text(encoding="utf-8"))
mount = spec["mount"]
parts = spec["parts"]
out = folder / "renders"
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def rgba(hex_color):
    rgb = [int(hex_color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return (*[v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb], 1)


def material(name, color, metal, roughness, transmission=0, ior=1.5, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    for key, val in (
        ("Base Color", rgba(color)), ("Metallic", metal), ("Roughness", roughness),
        ("Transmission Weight", transmission), ("IOR", ior),
        ("Emission Color", rgba(color)), ("Emission Strength", emission),
    ):
        p.inputs[key].default_value = val
    return mat


mats = {name: material(name, *values) for name, values in spec["materials"].items()}
mats["emit"] = material("cyan light line", "#6FE6FF", 0, .22, 0, 1.49, 2.3)
mats["dark"] = material("unlit exit surface", "#13414B", 0, .27)
mats["cut"] = material("pocket creases", "#7B858D", .9, .25)
mats["back"] = material("graphite pocket floor", "#151B20", .25, .39)
mats["dot"] = material("knurl facets", "#303438", 0, .34)
mats["groove"] = material("fine dial machining", "#33484E", .68, .36)
mats["ledge"] = material("outer rim", "#424952", .85, .28)


def mesh(name, verts, faces, mat, smooth=False, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    data.materials.append(mat)
    for f in data.polygons:
        f.use_smooth = smooth
    if bevel:
        mod = ob.modifiers.new("Edge roll", "BEVEL")
        mod.width, mod.segments = bevel, 3
        ob.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return ob


def lathe(name, profile, mat, seg=144):
    rings = []
    verts = []
    for rad, z in profile:
        start = len(verts)
        if rad == 0:
            verts.append((0, 0, z))
            rings.append([start]*seg)
        else:
            verts.extend((rad*math.cos(i*math.tau/seg),rad*math.sin(i*math.tau/seg),z) for i in range(seg))
            rings.append(list(range(start, start+seg)))
    faces = []
    followers = rings[1:]+rings[:1] if len(rings)>2 else rings[1:]
    for a,b in zip(rings, followers):
        for i in range(seg):
            j = (i+1) % seg
            indices = tuple(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(indices) > 2:
                faces.append(indices)
    ob = mesh(name, verts, faces, mats[mat], True)
    # Polished faces remain flat across machined profile breaks.
    if mat in ("glass", "silver", "dial"):
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for edge in bm.edges:
            if edge.is_manifold and edge.calc_face_angle(0) > math.radians(24):
                edge.smooth = False
        bm.to_mesh(ob.data)
        bm.free()
    return ob


def rectangular_loft():
    def corners(width, height, chop, y, z):
        x, h = width/2, height/2
        return [(-x+chop,y-h,z),(x-chop,y-h,z),(x,y-h+chop,z),(x,y+h-chop,z),
                (x-chop,y+h,z),(-x+chop,y+h,z),(-x,y+h-chop,z),(-x,y-h+chop,z)]
    w, h, depth = mount["pocketOuter"]
    a = corners(w,h,mount["pocketOuterCornerCut"],0,0)
    b = corners(*mount["pocketInner"],mount["pocketInnerCornerCut"],mount["pocketInnerCenterOffsetY"],-depth)
    c = corners(w+.016,h+.016,mount["pocketOuterCornerCut"]+.003,0,.0018)
    faces = [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
    s = mesh("D10 Eight fixed chamfer facets", a+b, faces, mats["pocket"], False, mount["pocketEdgeRadius"])
    s.data.materials.append(mats["cut"])
    for f in s.data.polygons:
        f.material_index = 1 if f.index % 2 else 0
    trim = mesh("D10 outer ledge", c+a, faces, mats["ledge"], False, .0012)
    # The rear well floor is open around the guide, not capped by a dark plane.
    hole = [(.145*math.cos(math.atan2(v[1]+.05,v[0])),
             -.05+.145*math.sin(math.atan2(v[1]+.05,v[0])),-depth) for v in b]
    floor = mesh("D10 floor with collar opening", b+hole, faces, mats["back"], False, .001)
    return [s,trim,floor]


def letter(p):
    cu = bpy.data.curves.new("DRAW lettering", "FONT")
    cu.body = "DRAW"
    for font_name in ("seguisb.ttf", "segoeuib.ttf"):
        font = Path("C:/Windows/Fonts") / font_name
        if font.is_file():
            cu.font = bpy.data.fonts.load(str(font))
            break
    cu.align_x = cu.align_y = "CENTER"
    cu.size = .14
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = .00115, .00035, 3
    ob = bpy.data.objects.new("D03 DRAW", cu)
    scene.collection.objects.link(ob)
    cu.materials.append(mats["letters"])
    bpy.context.view_layer.update()
    ob.scale.x = p["width"]/ob.dimensions.x
    ob.scale.y = p["height"]/ob.dimensions.y
    ob.location.z = sum(p["z"])/2
    return ob


def knurl(p):
    verts, faces = [], []
    count, rows = p["knurlCount"], p["knurlRows"]
    step = math.tau/count
    low, high = p["knurlZ"]
    dz = (high-low)/rows
    for j in range(rows):
        z = low+(j+.5)*dz
        for i in range(count):
            a = (i+.5*(j%2))*step
            idx = len(verts)
            coords = [(a-step*.4,z,.2119),(a,z-dz*.43,.2119),(a+step*.4,z,.2119),
                      (a,z+dz*.43,.2119),(a,z,.212+p["knurlRelief"])]
            verts.extend((r*math.cos(t),r*math.sin(t),h) for t,h,r in coords)
            faces.extend((idx+k,idx+(k+1)%4,idx+4) for k in range(4))
    return mesh("D07 diamond grip relief", verts, faces, mats["dot"])


def led_chips(p):
    verts, faces = [], []
    for i in range(p["ledCount"]):
        a = i*math.tau/p["ledCount"]
        w,d,h = (v/2 for v in p["ledSize"])
        root = len(verts)
        for z in (-h,h):
            verts.extend((math.cos(a)*(p["ledRadius"]+x)-math.sin(a)*y,
                          math.sin(a)*(p["ledRadius"]+x)+math.cos(a)*y,-.051+z)
                         for x,y in [(-d,-w),(d,-w),(d,w),(-d,w)])
        faces.extend(tuple(root+k for k in f) for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    return mesh("D06 side LED packages", verts, faces, mats["emit"])


groups = {}
for p in parts:
    key = p["id"]
    group = []
    if "profile" in p:
        group.append(lathe(key+" "+p["name"],p["profile"],p["material"]))
    if key == "D03":
        group.append(letter(p))
    if key == "D04":
        for idx,r in enumerate(p["radii"]):
            group.append(lathe(f"D04 dial machining {idx+1}",[(r,-.0349),(r-p["grooveWidth"],-.0349)],"groove",96))
    if key == "D05":
        r1,r2,z = p["emittingBand"]
        band = lathe("D05 concealed cyan exit",[(r2,z),(r1,z)],"emit")
        group.append(band)
    elif key == "D06":
        chips = led_chips(p)
        group.append(chips)
    elif key == "D07":
        group.append(knurl(p))
    elif key == "D09":
        lo,hi = p["housingZ"]
        group.append(lathe("D09 fixed guide",[(p["boreR"],lo),(p["housingR"],lo),
                                              (p["housingR"],hi),(p["boreR"],hi)],"plunger"))
        group.append(lathe("D09 fixed dust shroud",p["dustShroud"],"skirt"))
    elif key == "D10":
        group.extend(rectangular_loft())
    groups[key] = group

bpy.context.view_layer.update()
base = {ob:ob.matrix_world.copy() for group in groups.values() for ob in group}
scene.render.engine = "CYCLES"
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 10
scene.cycles.transmission_bounces = 7
scene.view_settings.view_transform = "AgX"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
world = bpy.data.worlds.new("Studio charcoal")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (.17,.19,.215,1)
world.node_tree.nodes["Background"].inputs[1].default_value = .32
scene.world = world
camera = bpy.data.objects.new("Reference camera",bpy.data.cameras.new("Reference camera"))
scene.collection.objects.link(camera)
camera.data.type = "ORTHO"
scene.camera = camera


def aim(ob, location, target):
    ob.location = location
    ob.rotation_euler = (Vector(target)-Vector(location)).to_track_quat("-Z","Y").to_euler()


def light(name, loc, target, power, width, height):
    d = bpy.data.lights.new(name,"AREA")
    d.shape,d.size,d.size_y,d.energy = "RECTANGLE",width,height,power
    ob = bpy.data.objects.new(name,d)
    scene.collection.objects.link(ob)
    aim(ob,loc,target)


light("white broad strip",(-.55,.70,.9),(0,0,0),19,.55,.75)
light("small right strip",(.61,.08,.45),(0,0,.04),16,.11,.95)
light("bottom edge",(-.28,-.60,.5),(0,0,0),12,.80,.17)
light("rear lift",(.15,.42,-.85),(0,0,-.12),11,.75,.32)
light("corner facet strip",(.47,-.57,.27),(0,-.23,-.02),5,.12,.37)


def render(name, target, angle, scale, size=(680,680), samples=20):
    target = Vector(target)
    aim(camera,target+Vector(angle)*2.7,target)
    camera.data.ortho_scale = scale
    scene.render.resolution_x,scene.render.resolution_y = size
    scene.cycles.samples = samples
    scene.render.filepath = str(out/(name+".png"))
    bpy.ops.render.render(write_still=True)


def active(asset,on):
    slot = asset.data.materials
    slot[0] = mats["emit"] if on else mats["dark"]


def assemble(on=True, travel=0):
    angle = Matrix.Rotation(math.radians(-mount["leanDeg"]),4,"X")
    crown = Matrix.Translation((0,-.060,-.120)) @ angle @ Matrix.Translation((0,0,mount["crownFromSeat"]))
    shift = Matrix.Translation((0,0,-travel))
    for key,objects in groups.items():
        for ob in objects:
            ob.hide_render = False
            fixed=ob.name.startswith("D09 fixed")
            ob.matrix_world = base[ob] if key=="D10" else crown @ (Matrix.Identity(4) if fixed else shift) @ base[ob]
    active(band,on)
    active(chips,False)


if "--audit-only" in sys.argv:
    from mathutils.bvhtree import BVHTree
    fixed = [ob for key,obs in groups.items() for ob in obs
             if key=="D10" or ob.name.startswith("D09 fixed")]
    moving = [ob for key,obs in groups.items() for ob in obs if ob not in fixed and ob.type=="MESH"]
    def bvh(ob):
        verts = [ob.matrix_world @ vertex.co for vertex in ob.data.vertices]
        return BVHTree.FromPolygons(verts,[tuple(face.vertices) for face in ob.data.polygons])
    for travel in (0,mount["travel"]/2,mount["travel"],mount["travel"]+mount["mechanicalReserve"]):
        assemble(travel=travel)
        bpy.context.view_layer.update()
        stationary = [(ob.name,bvh(ob)) for ob in fixed]
        checks = []
        for ob in moving:
            tree = bvh(ob)
            for name,other in stationary:
                hits = len(tree.overlap(other))
                if hits:
                    checks.append([ob.name,name,hits])
        print("DRAW_CLEARANCE",travel,json.dumps(checks),flush=True)
    sys.exit()


only_components = "--components-only" in sys.argv
if "--pressed-only" in sys.argv:
    assemble(travel=mount["travel"])
    render("06-pressed",(0,.01,.05),(.77,-.27,1),.815)
    sys.exit()
if not only_components:
    assemble()
    render("01-front-on",(0,0,.05),(0,0,1),.745,(900,900),34)
    assemble(False)
    render("02-front-off",(0,0,.05),(0,0,1),.745,(900,900),30)
    assemble()
    render("03-oblique-on",(0,.01,.050),(.77,-.27,1),.815)
    render("04-side",(0,0,.02),(1,0,.01),.82)
    render("05-rear",(0,0,.008),(.46,.29,-1),.84)
    assemble(travel=mount["travel"])
    render("06-pressed",(0,.01,.05),(.77,-.27,1),.815)


def thumbnail_part(key,objects,col,row):
    dg = bpy.context.evaluated_depsgraph_get()
    vertices = []
    for ob in objects:
        ev = ob.evaluated_get(dg)
        vertices.extend(base[ob] @ Vector(p) for p in ev.bound_box)
    centre = Vector([(max(v[i] for v in vertices)+min(v[i] for v in vertices))/2 for i in range(3)])
    extent = max(max(v[i] for v in vertices)-min(v[i] for v in vertices) for i in range(3))
    step = (-.215,0,.215)[col]
    rotate = (Matrix.Identity(4),Matrix.Rotation(.60,4,"Y") @ Matrix.Rotation(.52,4,"X"),
              Matrix.Rotation(math.pi,4,"Y") @ Matrix.Rotation(-.27,4,"X"))[col]
    pos = Vector((step,.26-.26*row,0))
    for ob in objects:
        duplicate=bpy.data.objects.new(ob.name+" thumbnail",ob.data)
        scene.collection.objects.link(duplicate)
        duplicate.matrix_world = Matrix.Translation(pos) @ rotate @ Matrix.Scale(.165/extent,4) @ Matrix.Translation(-centre) @ base[ob]
        yield duplicate


for ob in base:
    ob.hide_render=True
    ob.matrix_world=base[ob]
bpy.context.view_layer.update()
active(chips,True)
for board in range(4):
    subset=parts[board*3:board*3+3]
    objects=[o for j,p in enumerate(subset) for i in range(3) for o in thumbnail_part(p["id"],groups[p["id"]],i,j)]
    render(f"parts-{board+1}",(0,0,0),(0,0,1),.82,(1080,1245),22)
    for ob in objects:
        bpy.data.objects.remove(ob,do_unlink=True)

if only_components:
    sys.exit()
for key,objects in groups.items():
    for ob in objects:
        ob.hide_render=False
        if key=="D10":
            ob.matrix_world=Matrix.Translation((0,0,-.60))
            continue
        dz={"D01":.53,"D02":.42,"D03":.32,"D04":.22,"D05":.10,"D06":0,
            "D07":-.08,"D08":-.19,"D09":-.30,"D11":.18}[key]
        ob.matrix_world=Matrix.Translation((.28 if key in {"D02","D05","D07","D11"} else 0,0,dz)) @ base[ob]
render("07-exploded",(.10,0,-.04),(.60,-1,.75),1.42,(1000,1120),26)
