"""Editable v11 cabinet. Blender coordinates: X right, Y rear, Z up."""

import math
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
BAY_X = (-0.750, 0.0, 0.750)
BAY_Y = -0.691
OPEN_X, OPEN_Y = 0.2256, 0.2240
PLATE_X, PLATE_Y, PLATE_THICKNESS = 0.222, 0.220, 0.014
PLATE_Z, WELL_BOTTOM = 0.025, -0.235
TABLE_HALF, TABLE_FRONT, TABLE_REAR = 1.176, -1.107, -0.215
TABLE_DROP = 0.076
WING_INNER = 1.230
BASE_TOP = -0.489
PIVOT = Vector((0, -1.127, -0.190))
ELEVATION = math.radians(28)
SCREEN = (330, 88, 1250, 618)
SCALE = 400
CAMERA_TARGET = Vector((0, 0, 0.470))
CAMERA_UP = Vector((0, math.sin(ELEVATION), math.cos(ELEVATION)))
CAMERA_OUT = Vector((0, -math.cos(ELEVATION), math.sin(ELEVATION)))


def color(value):
    values = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[v / 12.92 if v <= 0.04045 else ((v + .055) / 1.055) ** 2.4 for v in values], 1)


def material(name, tint, metal=0, roughness=.3, **inputs):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color(tint)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    for key, value in {
        "Base Color": color(tint), "Roughness": roughness, "Metallic": metal, **inputs,
    }.items():
        node.inputs[key].default_value = value
    return mat


def surface(mat):
    return mat.node_tree.nodes.get("Principled BSDF").inputs


def lit(name, tint, strength):
    return material(name, tint, roughness=.24, **{
        "Emission Color": color(tint), "Emission Strength": strength,
    })


def target_lamp(socket, strength):
    return material("Target "+socket, "19232b", roughness=.28, **{
        "Emission Color": color("ffae35"), "Emission Strength": strength,
    })


def image_material(name, path, emission=0, alpha=False):
    mat = material(name, "ffffff", roughness=.37)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(path), check_existing=True)
    tex.extension = "EXTEND"
    tree.links.new(tex.outputs["Color"], surface(mat)["Base Color"])
    if emission:
        tree.links.new(tex.outputs["Color"], surface(mat)["Emission Color"])
        surface(mat)["Emission Strength"].default_value = emission
    if alpha:
        tree.links.new(tex.outputs["Alpha"], surface(mat)["Alpha"])
    return mat


def screen_material(path):
    mat = image_material("Battle aperture | replaceable review image",path,1.12)
    state = surface(mat)
    mat.node_tree.links.remove(state["Base Color"].links[0])
    state["Base Color"].default_value = (0,0,0,1)
    state["Specular IOR Level"].default_value = 0
    return mat


def model_materials(output):
    glass = {"Transmission Weight": 1.0, "IOR": 1.46, "Specular IOR Level": .24}
    symbols = ROOT / "public/images/battle-symbols/production-rounded"
    cards = ROOT / "public/images/cards/player"
    return {
        "white": material("Porcelain white | satin enamel", "eeeef0", roughness=.255,
                          **{"Coat Weight": .33, "Coat Roughness": .24}),
        "steel": material("Satin stainless steel", "acb9c7", .83, .22),
        "chrome": material("Machined silver", "e8f0f7", .93, .13),
        "black": material("Black powder coating", "131923", .24, .31),
        "seam": material("Light seal | graphite rubber", "07101a", 0, .59),
        "well": material("Socket inner walls", "202630", .52, .34),
        "screw": material("Removable fasteners", "d8d9dd", .88, .18),
        "card_metal": material("Card carrier | pale silver gold", "c8ac74", .71, .23),
        "deck_glass": material("Table | smoke glass", "bcc7d2", roughness=.105, **glass),
        "reader_glass": material("Reader | clear glass", "f1fbff", roughness=.085, **glass),
        "draw_glass": material("DRAW | neutral smoke glass", "c4cbd2", roughness=.075, **glass),
        "lens": material("Wings | clear hard-coat optical plastic", "f8fcff", roughness=.044,
                         **{"Transmission Weight": 1.0, "IOR": 1.57, "Specular IOR Level": .26}),
        "panel_L": image_material("Left lower artwork | independent emission", output / "textures/wing-left.jpg", .78),
        "panel_R": image_material("Right lower artwork | independent emission", output / "textures/wing-right.jpg", .78),
        "edge_L": lit("Left lower LED", "27c2ff", 4.8),
        "edge_R": lit("Right lower LED", "27c2ff", 4.8),
        "blue": lit("Readout cyan", "55daff", 1.8),
        "white_ink": lit("Readable white", "ecf7ff", .48),
        "dim_ink": material("Neutral legend", "a2aebd", roughness=.43),
        "black_ink": material("Black label ink", "071322", roughness=.55),
        "orange": lit("Readout amber", "ffb239", 1.75),
        "target_L": target_lamp("L", 0),
        "target_C": target_lamp("C", 4),
        "target_R": target_lamp("R", 0),
        "trace": [lit("Under glass / " + name, tint, 1.65) for name, tint in
                  (("cyan", "06cbff"), ("violet", "b77bff"), ("amber", "ffc354"), ("green", "5fff91"))],
        "screen": screen_material(output / "textures/battle-review.jpg"),
        "player": image_material("Reader | player card", cards / "R1/card.v2.webp", .10),
        "hand": [image_material("HUD | hand " + name, cards / name / filename, .36)
                 for name, filename in (("R2", "card.v2.webp"), ("R3", "card.webp"), ("R4", "card.webp"))],
        "result": [image_material("Outcome | " + name, symbols / (name.lower() + ".webp"), .35, alpha=True)
                   for name in ("Attack", "Chance", "Reply")],
        "card_back": image_material("Card back", cards / "card-back.webp", .09),
    }


class Builder:
    def __init__(self, collection):
        self.collection = collection
        font = Path("C:/Windows/Fonts/seguisb.ttf")
        self.font = bpy.data.fonts.load(str(font),check_existing=True) if font.is_file() else None

    def place(self, obj, parent, location):
        if self.collection.objects.get(obj.name) is None:
            self.collection.objects.link(obj)
        for collection in list(obj.users_collection):
            if collection != self.collection:
                collection.objects.unlink(obj)
        obj.parent = parent
        obj.location = location
        return obj

    def empty(self, name, parent=None, location=(0, 0, 0)):
        obj = bpy.data.objects.new(name, None)
        obj.empty_display_size = .045
        return self.place(obj, parent, location)

    def mesh(self, name, points, faces, mat, parent=None, location=(0, 0, 0), uv=None):
        data = bpy.data.meshes.new(name)
        data.from_pydata(points, [], faces)
        data.update()
        if uv:
            layer = data.uv_layers.new()
            for loop in data.loops:
                layer.data[loop.index].uv = uv[loop.vertex_index]
        if mat:
            data.materials.append(mat)
        return self.place(bpy.data.objects.new(name, data), parent, location)

    def bevel(self, obj, radius, segments=3):
        if radius:
            modifier = obj.modifiers.new("Machined edge radius", "BEVEL")
            modifier.width = radius
            modifier.segments = segments
            modifier.harden_normals = True
            normal = obj.modifiers.new("Face-weighted normals", "WEIGHTED_NORMAL")
            normal.keep_sharp = True
        return obj

    def box(self, name, location, size, mat, parent=None, radius=.014):
        x, y, z = [n / 2 for n in size]
        points = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),
                  (-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
        faces = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
        return self.bevel(self.mesh(name, points, faces, mat, parent, location), radius)

    def plane(self, name, location, width, height, mat, parent=None, reverse=False):
        points = [(-width/2,-height/2,0),(width/2,-height/2,0),
                  (width/2,height/2,0),(-width/2,height/2,0)]
        uv = [(0,0),(1,0),(1,1),(0,1)]
        if reverse:
            uv = [(1-u,v) for u,v in uv]
        return self.mesh(name, points, [(3,2,1,0) if reverse else (0,1,2,3)],
                         mat, parent, location, uv)

    def cylinder(self, name, location, radius, depth, mat, parent=None, radius_edge=.006, axis="Z"):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=depth)
        obj = bpy.context.object
        obj.name = name
        obj.data.materials.append(mat)
        self.place(obj, parent, location)
        if axis in ("X", "Y"):
            obj.rotation_euler[1 if axis == "X" else 0] = math.pi / 2
        for face in obj.data.polygons:
            face.use_smooth = len(face.vertices) == 4
        return self.bevel(obj, radius_edge)

    def tube(self, name, coordinates, radius, mat, parent):
        curve = bpy.data.curves.new(name, "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 1
        curve.bevel_depth = radius
        curve.bevel_resolution = 2
        curve.use_fill_caps = True
        spline = curve.splines.new("POLY")
        spline.points.add(len(coordinates) - 1)
        for point, co in zip(spline.points, coordinates):
            point.co = (*co, 1)
        curve.materials.append(mat)
        obj = self.place(bpy.data.objects.new(name, curve), parent, (0,0,0))
        return self.convert_mesh(obj)

    def convert_mesh(self, obj):
        data = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        name, parent = obj.name, obj.parent
        matrix_basis = obj.matrix_basis.copy()
        source = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if source.users == 0:
            bpy.data.curves.remove(source)
        mesh = self.place(bpy.data.objects.new(name, data), parent, (0,0,0))
        mesh.matrix_basis = matrix_basis
        return mesh

    def text(self, name, text, location, size, mat, parent, align="CENTER"):
        font = bpy.data.curves.new(name, "FONT")
        font.body, font.size = text, size
        if self.font:
            font.font = self.font
        font.align_x, font.align_y = align, "CENTER"
        font.materials.append(mat)
        obj = self.place(bpy.data.objects.new(name, font), parent, location)
        return self.convert_mesh(obj)


def perforated_slab(build, name, bounds, openings, z_bottom, z_top, mat, parent, radius=.008):
    """One connected slab, with through openings and shared vertices between cells."""
    left, right, front, rear = bounds
    xs = sorted({left, right, *(x for o in openings for x in o[:2])})
    ys = sorted({front, rear, *(y for o in openings for y in o[2:])})
    vertices, faces, index = [], [], {}

    def at(i, j, top):
        key = (i, j, top)
        if key not in index:
            index[key] = len(vertices)
            vertices.append((xs[i], ys[j], z_top if top else z_bottom))
        return index[key]

    def solid(i, j):
        if not (0 <= i < len(xs)-1 and 0 <= j < len(ys)-1):
            return False
        x, y = (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2
        return not any(l < x < r and f < y < b for l,r,f,b in openings)

    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            if not solid(i, j):
                continue
            corners = [(i,j), (i+1,j), (i+1,j+1), (i,j+1)]
            faces.append([at(*p, True) for p in corners])
            faces.append([at(*p, False) for p in reversed(corners)])
            for k, neighbor in enumerate(((i,j-1),(i+1,j),(i,j+1),(i-1,j))):
                if not solid(*neighbor):
                    a, b = corners[k], corners[(k+1)%4]
                    faces.append([at(*a, False), at(*b, False), at(*b, True), at(*a, True)])
    return build.bevel(build.mesh(name, vertices, faces, mat, parent), radius)


def screen_xy(px, py):
    return (px-960)/SCALE, (540-py)/SCALE


def add_spot(build, root, mat, px, py, side):
    x, y = screen_xy(px, py)
    mount = build.empty("Screen corner spotlight", root, (x,y,.047))
    build.box("Spotlight fixed plate", (0,0,0), (.124,.074,.037), mat["black"], mount, .017)
    neck = build.cylinder("Spotlight joint", (.023*side,0,.036), .025, .078, mat["steel"], mount, axis="Y")
    head = build.empty("Spotlight swivel", mount, (.055*side,0,.085))
    head.rotation_euler[1] = side * .42
    build.cylinder("Spotlight head", (0,0,0), .041, .063, mat["black"], head)
    build.cylinder("Spotlight lens", (0,0,.035), .029, .012, mat["white_ink"], head)
    return neck


def draw_module(build, fascia, mat):
    def panel(name, px, py, w, h, deep, material_name, radius=.013):
        x, y = screen_xy(px, py)
        return build.box(name, (x,y,deep), (w,h,.038), mat[material_name], fascia, radius)

    # Recess cut from a tapered solid frame. The button pocket has visible sidewalls.
    x, y = screen_xy(1734, 366)
    pocket = build.empty("DRAW housing | fixed", fascia, (x,y,.077))
    outer_x, outer_y = .329, .313
    near_x, near_y, far_x, far_y = .288, .270, .237, .229
    rings = [
        (outer_x,outer_y,.067), (near_x,near_y,.067), (far_x,far_y,-.019),
    ]
    verts = [(sx*hx,sy*hy,z) for hx,hy,z in rings for sx,sy in ((-1,-1),(1,-1),(1,1),(-1,1))]
    faces = [(k,(k+1)%4,4+(k+1)%4,4+k) for k in range(4)]
    faces += [(4+k,4+(k+1)%4,8+(k+1)%4,8+k) for k in range(4)]
    surround = build.mesh("DRAW | rolled metal around the recessed finger pocket", verts, faces, mat["steel"], pocket)
    surround.data.materials.append(mat["well"])
    for face in list(surround.data.polygons)[4:]:
        face.material_index = 1
    build.bevel(surround, .007)
    build.box("Recess bottom", (0,0,-.024), (.484,.470,.030), mat["seam"], pocket, .015)
    act = build.empty("DRAW_Press", pocket, (0,0,.032))
    build.cylinder("Knurled black button wall", (0,0,.028), .207, .113, mat["black"], act)
    for i in range(48):
        angle = i*math.tau/48
        rib = build.box("Grip rib", (.207*math.cos(angle),.207*math.sin(angle),.024),
                        (.008,.010,.074), mat["well"], act, .002)
        rib.rotation_euler[2] = angle
    build.cylinder("DRAW chrome surround", (0,0,.089), .199, .024, mat["chrome"], act)
    build.cylinder("Button insert beneath glass", (0,0,.106), .175, .016, mat["black"], act)
    for i, radius in enumerate((.051,.075,.097,.119,.146,.174)):
        points = [(radius*math.cos(k*math.tau/80),radius*math.sin(k*math.tau/80),.115) for k in range(81)]
        build.tube("Under glass concentric machining "+str(i), points, .0022,
                   mat["blue"] if i == 5 else mat["well"], act)
    build.text("DRAW legend below the cap", "DRAW", (0,0,.117), .102, mat["white_ink"], act)
    build.cylinder("Transmissive smoked glass DISC", (0,0,.132), .179, .022,
                   mat["draw_glass"], act, .008)
    for name, px, py, w, h, key in (
        ("DATA COUNTER",1734,135,.593,.110,"white"), ("AUTO     OFF       ON",1734,198,.595,.073,"black"),
    ):
        panel(name+" control",px,py,w,h,.131,key)
        u,v = screen_xy(px,py)
        build.text(name,name,(u,v,.153),.045 if key=="white" else .038,
                   mat["black_ink"] if key=="white" else mat["white_ink"],fascia)
    u,v = screen_xy(1734,575)
    panel("Event display raised frame",1734,575,.620,.268,.131,"steel")
    panel("Event display black liner",1734,575,.561,.217,.149,"black",.008)
    for i, (label,key) in enumerate((("›  Battle initialized","orange"),
                                     ("›  Draw cost   3P","blue"),
                                     ("›  Target socket   2","blue"))):
        build.text("Demo log "+str(i),label,(u-.245,v+.065-i*.064,.172),.037,mat[key],fascia,"LEFT")
    return act


def build_fascia(build, static, mat):
    fascia = build.empty("Fixed display fascia", static, CAMERA_TARGET + CAMERA_OUT * -.040)
    fascia.rotation_euler[0] = math.pi/2-ELEVATION
    build.box("Main porcelain monitor rear enclosure",(0,.407,-.245),
              (4.799,1.829,.242),mat["white"],fascia,.079)
    build.box("Rear inset metal access door",(0,.308,-.370),
              (3.405,1.199,.044),mat["well"],fascia,.053)
    for group in (-1,1):
        for i in range(9):
            build.box("Rear vent slot",(group*.888,.550-i*.059,-.395),
                      (.511,.018,.012),mat["seam"],fascia,.005)
        for height in (-.188,.826):
            build.cylinder("Rear service cover fastener",(group*1.579,height,-.402),
                           .017,.014,mat["screw"],fascia,.003)
    sx0, sy1 = screen_xy(*SCREEN[:2])
    sx1, sy0 = screen_xy(SCREEN[0]+SCREEN[2], SCREEN[1]+SCREEN[3])
    aperture = (sx0,sx1,sy0,sy1)
    perforated_slab(build,"Porcelain fascia with exact screen cut-out",
                    (-2.42,2.42,-.505,1.375),[aperture],-.132,-.015,mat["white"],fascia,.018)
    bevel = .030
    perforated_slab(build,"Black screen gasket",
                    (sx0-bevel,sx1+bevel,sy0-bevel,sy1+bevel),[aperture],
                    -.017,.032,mat["black"],fascia,.011)
    screen = build.plane("Battle aperture | 330,88 1250x618 / 1920x1080",
                         ((sx0+sx1)/2,(sy0+sy1)/2,.001),sx1-sx0,sy1-sy0,mat["screen"],fascia)
    screen["viewport_px"] = list(SCREEN)
    for px, side in ((352,1),(1558,-1)):
        for py in (113,678):
            add_spot(build,fascia,mat,px,py,side)
    for direction in (-1,1):
        rail = [(direction*x,y,.002) for x,y in
                ((2.095,1.347),(2.205,1.306),(2.286,1.156),(2.332,.891),
                 (2.346,.640),(2.346,-.223),(2.299,-.395),(2.225,-.473))]
        build.tube("Outer porcelain shoulder with brushed steel seam",rail,.009,mat["steel"],fascia)
    for px, name, w in ((182,"Character reader",.696),(1734,"Upper control panel",.695)):
        x, y = screen_xy(px,380)
        if px == 1734:
            _, pocket_y = screen_xy(px,366)
            opening = (x-.283,x+.283,pocket_y-.266,pocket_y+.266)
            for label, width, tall, a, b, m in (
                ("body",w,1.538,-.051,.088,"black"),
                ("rim",w-.020,1.502,.020,.097,"steel"),
                ("face",w-.060,1.449,.078,.122,"black"),
            ):
                perforated_slab(build,name+" "+label,
                                (x-width/2,x+width/2,y-tall/2,y+tall/2),[opening],
                                a,b,mat[m],fascia,.008)
        else:
            build.box(name+" body", (x,y,.019), (w,1.538,.139),mat["black"],fascia,.052)
            build.box(name+" rim", (x,y,.058), (w-.020,1.502,.077),mat["steel"],fascia,.046)
            build.box(name+" face", (x,y,.100), (w-.060,1.449,.044),mat["black"],fascia,.034)
        for py in (82,672):
            for side in (-1,1):
                _,v = screen_xy(px,py)
                build.cylinder("Fascia fastener",(x+side*.302,v,.103),.012,.012,mat["screw"],fascia,.003)
    x, y = screen_xy(182,339)
    build.box("Card reading well", (x,y,.139),(.592,.917,.073),mat["steel"],fascia,.022)
    build.box("Reader dark optical backing",(x,y,.175),(.536,.863,.034),mat["seam"],fascia,.014)
    build.plane("Player card beneath glass",(x,y,.195),.490,.784,mat["player"],fascia)
    border = [(x-.251,y-.413,.200),(x+.251,y-.413,.200),(x+.251,y+.414,.200),
              (x-.251,y+.414,.200),(x-.251,y-.413,.200)]
    build.tube("Reader internal scan perimeter",border,.0033,mat["blue"],fascia)
    build.box("Reader transmissive cover",(x,y,.215),(.555,.876,.025),mat["reader_glass"],fascia,.012)
    for cy, label in ((125,"PLAYER CARD"),(590,"CARD OUTLET")):
        _, v = screen_xy(182,cy)
        build.box(label+" plate",(x,v,.148),(.557,.093,.046),mat["seam"],fascia,.016)
        build.text(label,label,(x,v,.173),.053,mat["white_ink"],fascia)
    x, v = screen_xy(182,643)
    build.box("Card outlet silver lip",(x,v,.144),(.428,.078,.037),mat["steel"],fascia,.015)
    build.box("Card outlet slot",(x,v,.172),(.375,.038,.027),mat["seam"],fascia,.010)
    draw = draw_module(build,fascia,mat)

    for px, label, w, tint in (
        (186,"×  QUIT GAME",.376,"orange"),(355,"TOTAL    97 P",.390,"white_ink"),
        (700,"1",.252,"blue"),(812,"2",.239,"white_ink"),(924,"3",.239,"white_ink"),
        (1036,"4",.239,"white_ink"),(1148,"5",.239,"white_ink"),(1269,"EXTRA 1",.259,"orange"),
        (1618,"001    G",.412,"blue"),
    ):
        x, y = screen_xy(px,43)
        if tint=="blue":
            build.box("HUD active outline",(x,y,.023),(w+.016,.087,.022),mat["steel"],fascia,.018)
        build.box("Top HUD housing "+label,(x,y,.043),(w,.079,.026),mat["black"],fascia,.015)
        build.text("Top HUD "+label,label,(x,y,.061),.042,mat[tint],fascia)
    return screen, draw


def wing_profile():
    # Each entry: depth, height, section normal, and symmetric transverse taper.
    profile = [
        (.014,.067,0,1,.046), (-.008,.066,0,1,.018), (-.049,.064,-.04,1,0),
        (-.860,.027,-.04,1,0), (-1.050,.019,0,1,0),
    ]
    for index in range(1,25):
        angle = math.pi/2 * index/24
        sine, cosine = math.sin(angle), math.cos(angle)
        profile.append((-1.050-.153*sine, .019-.153*(1-cosine), -sine, cosine, 0))
    profile.extend(((-1.203,-.248,-1,0,0),(-1.203,-.272,-1,0,.022),
                    (-1.203,-.285,-1,0,.052)))
    return profile


def wing_geometry(profile, center, half_width, outset=0, depth=0):
    # A single UV strip is mapped along the surface, including the curved nose
    # and the nearly vertical player-facing area. UV v is proportional to arc length.
    lengths = [0.0]
    for rear, front in zip(profile, profile[1:]):
        lengths.append(lengths[-1] + math.hypot(front[0]-rear[0], front[1]-rear[1]))
    points, coords = [], []
    for i,(y,z,ny,nz,taper) in enumerate(profile):
        for side,(x,u) in enumerate(((center-half_width+taper,0),(center+half_width-taper,1))):
            points.append((x,y+ny*outset,z+nz*outset))
            coords.append((u,1-lengths[i]/lengths[-1]))
    n = len(points)
    quads = [(2*i,2*i+2,2*i+3,2*i+1) for i in range(len(profile)-1)]
    if depth:
        points += [
            (points[2*i+j][0], y+ny*(outset-depth), z+nz*(outset-depth))
            for i,(y,z,ny,nz,_) in enumerate(profile) for j in (0,1)
        ]
        coords *= 2
        quads += [tuple(n+a for a in reversed(q)) for q in quads]
        perimeter = [0] + list(range(2,n,2)) + list(range(n-1,0,-2))
        quads += [(b,a,a+n,b+n) for a,b in zip(perimeter,perimeter[1:]+perimeter[:1])]
    return points, quads, coords


def add_wing(build, static, mat, side):
    sign = -1 if side == "L" else 1
    center = sign * 1.826
    profile = wing_profile()
    wing = build.empty("Fixed wing "+side, static)
    wing["independent_light"] = "Left lower LED" if side=="L" else "Right lower LED"
    for name, width, offset, thickness, material_name in (
        ("Fixed porcelain lightbox shell", .589, -.034, .13, "white"),
        ("Graphite lightbox sealing rim", .563, -.023, .036, "seam"),
        ("Silver rim insert", .553, -.013, .012, "steel"),
        ("Artwork | from top around rounded edge to front", .531, -.009, 0, "panel_"+side),
        ("Clear solid polycarbonate cover", .535, .009, .012, "lens"),
    ):
        points, faces, uv = wing_geometry(profile,center,width,offset,thickness)
        obj = build.mesh(name+" "+side,points,faces,mat[material_name],wing,uv=uv)
        rows, span = len(profile)-1, 2*len(profile)
        normals = []
        for face in obj.data.polygons:
            face.use_smooth = face.index < rows or (thickness and face.index < 2*rows)
            for loop in face.loop_indices:
                vertex = obj.data.loops[loop].vertex_index
                i = (vertex%span)//2
                ny,nz = profile[i][2:4]
                sign_normal = 1 if face.index < rows else -1
                normal = Vector((0,ny*sign_normal,nz*sign_normal)).normalized()
                normals.append(normal if face.use_smooth else face.normal)
        obj.data.normals_split_custom_set(normals)
    p, _, _ = wing_geometry(profile,center,.541,.000)
    edge = p[::2]+p[1::2][::-1]+[p[0]]
    build.tube("Light pipe "+side,edge,.004,mat["edge_"+side],wing)
    for sx in (-1,1):
        x = center+sx*.515
        fastener(build, "Wing lens screw "+side, (x,-.057,.069), wing, mat)

    # Sculpted white bridge from the display fascia into the independent wing module.
    elbow = [( .205,.442,-1,0,.105),(.171,.286,-.94,.34,.068),
             (.130,.196,-.86,.51,.044),(.085,.127,-.63,.78,.032),
             (.026,.087,-.35,.94,.013),(-.075,.074,-.043,1,0)]
    points, faces, _ = wing_geometry(elbow,center,.577,.001,.10)
    obj = build.mesh("Porcelain return from upper panel "+side,points,faces,mat["white"],wing)
    for face in list(obj.data.polygons)[:5]:
        face.use_smooth = True
    return wing


def fastener(build, name, location, parent, mat):
    root = build.empty(name,parent,location)
    build.cylinder(name+" seat",(0,0,-.006),.019,.012,mat["seam"],root,.002)
    screw = build.empty(name+" removable assembly",root)
    build.cylinder(name+" shaft",(0,0,-.010),.0059,.015,mat["steel"],screw,.001)
    build.cylinder(name+" head",(0,0,.001),.014,.010,mat["screw"],screw,.003)
    slot = build.box(name+" driver",(0,0,.0063),(.019,.0027,.001),mat["seam"],screw,.0004)
    slot.rotation_euler[2] = .52
    return screw


def circuit_traces(build, impact, mat):
    # These are under the transmissive slab. Their material can be driven separately.
    layer = build.empty("Table_Circuit_Light_Layer",impact)
    pulses = []
    for index, x in enumerate(BAY_X):
        for strand in range(4):
            sx = x - .338 + strand*.010
            z = .004 + strand*.0004
            start = TABLE_FRONT + .050 + strand*.009
            outside = x+.326-strand*.009
            route = [(sx,-.295,z),(sx,-.837,z),(sx-.032,-.882,z),
                     (sx-.032,-1.006,z),(sx+.004,start,z),(outside-.019,start,z),
                     (outside,start+.026,z),(outside,-.902,z)]
            m = mat["trace"][(strand+index)%4]
            build.tube("Under-glass circuit L"+str(index)+"/"+str(strand),route,.0019,m,layer)
            end = route[-1]
            build.cylinder("Trace circuit node",end,.005,.003,m,layer,.0006)
            pulse = build.cylinder("Traveling scan pulse",route[0],.0032,.018,m,layer,.0008)
            pulses.append((pulse,[Vector(point) for point in route]))
    return pulses


def build_socket(build, impact, mat, index, x):
    tag = "LCR"[index]
    fixed = build.empty("Socket_"+tag+"_FixedFrame",impact,(x,BAY_Y,0))
    perforated_slab(build,"Socket "+tag+" chrome surround",
                    (-.295,.295,-.303,.303),[(-OPEN_X,OPEN_X,-OPEN_Y,OPEN_Y)],
                    .015,.046,mat["steel"],fixed,.009)
    perforated_slab(build,"Socket "+tag+" inside edge",
                    (-.245,.245,-.246,.246),[(-OPEN_X,OPEN_X,-OPEN_Y,OPEN_Y)],
                    -.015,.030,mat["seam"],fixed,.004)
    floor_top = WELL_BOTTOM
    floor_thickness = .015
    build.box("Socket "+tag+" deep floor",(0,0,floor_top-floor_thickness/2),
              (.478,.477,floor_thickness),mat["black"],fixed,.004)
    z_mid, depth = (WELL_BOTTOM+.025)/2, .025-WELL_BOTTOM
    for sign in (-1,1):
        build.box("Socket "+tag+" well wall X",(sign*(OPEN_X+.007),0,z_mid),
                  (.014,.476,depth),mat["well"],fixed,.003)
        build.box("Socket "+tag+" well wall Y",(0,sign*(OPEN_Y+.009),z_mid),
                  (.451,.018,depth),mat["well"],fixed,.003)
        build.cylinder("Socket "+tag+" fixed bearing",(0,sign*.246,PLATE_Z),
                       .019,.034,mat["chrome"],fixed,.004,"Y")
        build.cylinder("Socket "+tag+" coaxial axle",(0,sign*.231,PLATE_Z),
                       .010,.022,mat["steel"],fixed,.002,"Y")
    for xx in (-.271,.271):
        for yy in (-.279,.279):
            fastener(build,"Socket "+tag+" removable screw",(xx,yy,.047),fixed,mat)
    build.box("Target "+tag+" holder",(0,.335,.023),(.176,.046,.031),mat["chrome"],fixed,.012)
    target = build.box("Target_"+tag,(0,.335,.041),(.148,.028,.017),mat["target_"+tag],fixed,.009)
    target["runtime_input"] = "existing target slot (zero-based)"

    socket = build.empty("Socket_"+tag+"_Flip",fixed,(0,0,PLATE_Z))
    socket["local_axis"] = "Y, front to rear"
    socket["range_degrees"] = [0,180]
    build.box("Socket "+tag+" rigid two-face carrier",(0,0,0),
              (PLATE_X*2,PLATE_Y*2,PLATE_THICKNESS),mat["card_metal"],socket,.006)
    build.box("Socket "+tag+" upper card tray",(0,0,.0085),(.422,.418,.003),mat["seam"],socket,.005)
    build.box("Socket "+tag+" lower card tray",(0,0,-.0085),(.422,.418,.003),mat["seam"],socket,.005)
    build.plane("Outcome "+tag+" card",(0,0,.0105),.412,.416,mat["result"][index],socket)
    back = build.plane("Outcome "+tag+" reverse",(0,0,-.0105),.388,.414,mat["card_back"],socket,True)
    back.rotation_euler[2] = math.pi
    return socket


def build_deck(build, static, root, mat):
    build.box("Fixed lower chassis",(0,-.505,BASE_TOP-.080),(4.844,1.73,.16),mat["white"],static,.049)
    for sign in (-1,1):
        build.box("Fixed side chassis load-bearing cheek",(sign*2.22,-.180,-.335),
                  (.320,1.31,.608),mat["white"],static,.064)
    build.box("Dark recess under floating deck",(0,-.583,BASE_TOP-.037),
              (2.460,1.39,.079),mat["seam"],static,.023)
    for x in (-1.199,1.199):
        build.box("Fixed bearing pedestal",(x,-1.121,-.335),(.083,.243,.31),mat["white"],static,.026)
        build.cylinder("Fixed front shaft bearing",(x,PIVOT.y,PIVOT.z),.075,.160,mat["steel"],static,.014,"X")
    tilt = build.empty("Table_Tilt_X",root,PIVOT)
    tilt["local_axis"] = "X, left to right"
    tilt["range_degrees"] = [-10,10]
    build.cylinder("Front transverse steel shaft",(0,0,0),.036,2.485,mat["chrome"],tilt,.006,"X")
    impact = build.empty("Table_Impact",tilt,-PIVOT - Vector((0,0,TABLE_DROP)))
    openings = [(x-OPEN_X,x+OPEN_X,BAY_Y-OPEN_Y,BAY_Y+OPEN_Y) for x in BAY_X]
    bounds = (-TABLE_HALF,TABLE_HALF,TABLE_FRONT,TABLE_REAR)
    perforated_slab(build,"Graphite deck carrier frame",bounds,openings,-.057,-.010,mat["black"],impact,.011)
    perforated_slab(build,"One smoked optical glass top with three OPEN sockets",bounds,
                    openings,.011,.029,mat["deck_glass"],impact,.006)
    # The glass and backer have air between them. Side edging makes the separation visible.
    perimeter = [(-TABLE_HALF,TABLE_FRONT,.008),(TABLE_HALF,TABLE_FRONT,.008),
                 (TABLE_HALF,TABLE_REAR,.008),(-TABLE_HALF,TABLE_REAR,.008),
                 (-TABLE_HALF,TABLE_FRONT,.008)]
    build.tube("Thin satin deck skirt",perimeter,.010,mat["steel"],impact)
    pulses = circuit_traces(build,impact,mat)
    for x in (-1.097,1.097):
        for y in (-1.024,-.269):
            fastener(build,"Table perimeter fastener",(x,y,.032),impact,mat)
    for x in (-1.058,1.058):
        build.box("Moving trunnion that couples glass deck to cross shaft",(x,-1.095,-.075),
                  (.074,.118,.106),mat["steel"],impact,.013)
    sockets = [build_socket(build,impact,mat,i,x) for i,x in enumerate(BAY_X)]
    demo_cap = build.box("Removable center front retainer",(0,-1.042,.041),
                         (.118,.049,.026),mat["steel"],impact,.009)
    demo_cap["effect"] = "Detached trim; axis and glass stay in place"
    demo_screw = fastener(build,"Center front retainer screw",(0,-1.043,.061),impact,mat)
    endpoints = []
    for sign in (-1,1):
        x = sign*.352
        # An offset rod axis leaves a clear gap from the closest socket well.
        bottom = Vector((sign*.458,-.913,-.425))
        top = build.empty("Upper strut joint "+str(sign),impact,(x,-.273,-.050))
        build.box("Fixed strut shoe",(bottom.x,bottom.y,bottom.z-.042),(.139,.124,.048),mat["white"],static,.016)
        build.cylinder("Lower strut clevis", bottom,.038,.083,mat["black"],static,.008,"X")
        build.cylinder("Upper strut clevis",(0,0,0),.034,.078,mat["steel"],top,.006,"X")
        sleeve = build.cylinder("Strut outer cylinder",(0,0,0),.027,1,mat["steel"],static,.007)
        rod = build.cylinder("Strut sliding piston",(0,0,0),.016,1,mat["chrome"],static,.006)
        endpoints.append((bottom,top,sleeve,rod))
    return tilt,impact,sockets,demo_cap,demo_screw,endpoints,pulses


def build_review_hand(build, mat):
    hand = build.empty("Review overlays | three hand cards",location=CAMERA_TARGET + CAMERA_OUT * .92)
    hand.rotation_euler[0] = math.pi/2-ELEVATION
    for i, (px,py,rotation) in enumerate(((1680,1041,-14),(1770,1034,-5),(1850,1053,9))):
        x,y = screen_xy(px,py)
        pos = build.empty("HUD hand card "+str(i+1),hand,(x,y,i*.012))
        pos.rotation_euler[2] = math.radians(rotation)
        build.box("Card edge",(0,0,0),(.315,.481,.006),mat["card_metal"],pos,.004)
        build.plane("Printed hand card",(0,0,.004),.305,.471,mat["hand"][i],pos)
    for obj in [hand,*hand.children_recursive]:
        obj["review_overlay"] = True
    return hand


def build_cabinet(output):
    scene = bpy.context.scene
    collection = bpy.data.collections.new("Cabinet A | mechanisms and enclosure")
    scene.collection.children.link(collection)
    review = bpy.data.collections.new("Review graphics")
    scene.collection.children.link(review)
    build = Builder(collection)
    mat = model_materials(output)
    root = build.empty("Destiny_Wars_Cabinet_A")
    root["concept"] = "Approved A, v11"
    root["engine_units"] = "Blender X=right, Y=depth, Z=up; names and origins are the control interface"
    static = build.empty("Fixed_Chassis",root)
    screen, draw = build_fascia(build, static, mat)
    wings = [add_wing(build,static,mat,side) for side in "LR"]
    tilt,impact,sockets,cap,screw,struts,pulses = build_deck(build,static,root,mat)
    build_review_hand(Builder(review),mat)
    for font in list(bpy.data.fonts):
        if font.users == 0 and font.filepath != "<builtin>":
            bpy.data.fonts.remove(font)
    return {"root": root, "screen": screen, "wings": wings, "tilt": tilt, "impact": impact,
            "sockets": sockets, "cap": cap, "screw": screw, "struts": struts, "draw": draw,
            "materials": mat, "collection": collection, "pulses": pulses}
