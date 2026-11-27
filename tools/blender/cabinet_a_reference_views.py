"""Read-only drawings and material views from the Cabinet A exterior checkpoint."""

import ast
from collections import defaultdict
from html import escape
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector


OUTPUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
SCENE = bpy.context.scene
AXES = {
    "front": ((1, 0, 0), (0, 0, 1), (0, -1, 0)),
    "top": ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
    "right": ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
    "left": ((0, -1, 0), (0, 0, 1), (-1, 0, 0)),
    "rear": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
}


def children(name):
    return [obj for obj in bpy.data.objects[name].children_recursive if obj.type == "MESH"]


def names(prefix, objects=None):
    return [obj for obj in (CAD if objects is None else objects) if obj.name.startswith(prefix)]


def no(objects, prefix):
    return [obj for obj in objects if not obj.name.startswith(prefix)]


SCENE.frame_set(1)
bpy.context.view_layer.update()
preview = set(children("Preview_HUD")+children("Preview_Hand"))
CAD = [obj for obj in children("Cabinet_Root") if obj not in preview]
FASCIA = bpy.data.objects["Display_Fascia"]
TABLE = bpy.data.objects["Table_Impact"]
ROOT = bpy.data.objects["Cabinet_Root"]
FRAME = {obj.name: obj.matrix_world.copy() for obj in (FASCIA, TABLE, ROOT)}
# A mounted module uses the visible display normal as Front and its vertical
# edge as Up. The stored fascia object's axes are X / up / out.
FRAME[FASCIA.name] = FRAME[FASCIA.name] @ Matrix.Rotation(-math.pi/2,4,"X")
socket = "Socket_C_Fixed"
GROUPS = {
    "G1": (CAD, "Cabinet_Root", True),
    "P01": (children("Lower_Chassis"), "Cabinet_Root", False),
    "P02": (names(("Shell", "Bezel", "Screen gasket")) + children("Display_Garage"), "Display_Fascia", False),
    "P02-TOP": (children("Top_Row"), "Display_Fascia", False),
    "P02-SPOT": (children("Corner spotlight"), "Display_Fascia", True),
    "P03": (children("Reader"), "Display_Fascia", True),
    "P04": (children("Upper_Controls"), "Display_Fascia", True),
    "P05-L": (children("Wing_L"), "Cabinet_Root", True),
    "P05-R": (children("Wing_R"), "Cabinet_Root", True),
    "P06": (children("Front_Bearings") + names(("Front cross shaft", "Trunnion")), "Cabinet_Root", False),
    "P07": (children("Underside_A_FrontActuators") + children("Strut_L upper pivot") + children("Strut_R upper pivot"), "Cabinet_Root", False),
    "P08": (names(("Table carrier", "Table edge", "Rear lip", "Table perimeter screw")), "Table_Impact", False),
    "P09": (names(("Table glass",)) + children("Table_Circuit_Light_Layer"), "Table_Impact", True),
    "P10": (no(children(socket), ("Target C", "Socket C rigid", "Socket C upper card",
            "Socket C lower card", "Outcome C")), "Table_Impact", False),
    "P11": (children("Socket_C_Flip_Y"), "Table_Impact", False),
    "P12": (children("Target_C"), "Table_Impact", True),
    "P13": (names(("Removable center front retainer",)) + children("Center front retainer screw"), "Table_Impact", False),
    "P14": (names(("Rear housing", "Rear spine wall")), "Display_Fascia", False),
}

for key,(objs, _, _) in GROUPS.items():
    if not objs:
        raise RuntimeError(f"No checkpoint objects for {key}")


class Geometry:
    def __init__(self, obj):
        deps = bpy.context.evaluated_depsgraph_get()
        current = obj.evaluated_get(deps)
        mesh = current.to_mesh()
        mesh.calc_loop_triangles()
        coords = np.array([tuple(current.matrix_world @ v.co) for v in mesh.vertices], dtype=float)
        self.xyz = coords
        self.edge = np.array([tuple(e.vertices) for e in mesh.edges], dtype=int)
        self.triangles = np.array([tuple(t.vertices) for t in mesh.loop_triangles], dtype=int)
        self.faces = [tuple(f.vertices) for f in mesh.polygons]
        self.normals = np.array([tuple((current.matrix_world.to_3x3().inverted().transposed() @ f.normal).normalized())
                                 for f in mesh.polygons], dtype=float)
        neighbors = defaultdict(list)
        for index, poly in enumerate(mesh.polygons):
            for edge in poly.edge_keys:
                neighbors[tuple(sorted(edge))].append(index)
        adj = [neighbors.get(tuple(sorted(e)), ()) for e in self.edge]
        self.left = np.array([a[0] if a else -1 for a in adj], dtype=int)
        self.right = np.array([a[1] if len(a) > 1 else -1 for a in adj], dtype=int)
        self.crease = ((self.left < 0) | (self.right < 0)) if not len(self.normals) else (
            (self.left < 0) | (self.right < 0) |
            (np.sum(self.normals[self.left]*self.normals[self.right], axis=1)<.87)
        )
        self.materials = [mat.name for mat in mesh.materials if mat]
        current.to_mesh_clear()

    def edges_for(self, facing):
        side = (self.normals @ facing) >= 0
        return self.edge[self.crease | (side[self.left] != side[self.right])]


GEOM = {obj.name: Geometry(obj) for obj in CAD}
GEOM.update({o.name: Geometry(o) for objs,_,_ in GROUPS.values() for o in objs if o.name not in GEOM})


def frame_arrays(frame_name):
    frame = FRAME[frame_name]
    return np.array(frame.to_translation()), np.array(frame.to_quaternion().to_matrix())


def local(obj, origin, axes):
    return (GEOM[obj.name].xyz-origin) @ axes


def bound(objs, origin, axes):
    points = np.concatenate([local(obj,origin,axes) for obj in objs],axis=0)
    return points.min(axis=0), points.max(axis=0)


def format_point(values):
    return ", ".join(f"{float(v):.4f}" for v in values)


def svg_head(title, extra, width, height):
    return [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
            '<style>text{font:15px Arial,sans-serif;fill:#173146}.title{font:bold 24px Arial,sans-serif}.small{font:12px Arial,sans-serif}.dim{fill:#008caa;font:bold 13px Arial,sans-serif}.view{font:bold 17px Arial,sans-serif}.edge{fill:none;stroke:#123550;stroke-width:.54;stroke-linecap:round;stroke-linejoin:round}.section{fill:none;stroke:#a73027;stroke-width:1.35}.member{fill:none;stroke:#6483a0;stroke-width:1;stroke-dasharray:6 4}.dimline{stroke:#008caa;fill:none;stroke-width:.8}</style>',
            '<rect width="100%" height="100%" fill="#f8fbfe"/>',
            f'<text class="title" x="24" y="36">{escape(title)}</text>',
            f'<text class="small" x="24" y="60">{escape(extra)}</text>']


def project(points, axes, centre, pixels, xy):
    right, up, _ = axes
    a = (points-centre) @ np.asarray(right)
    b = (points-centre) @ np.asarray(up)
    return np.column_stack((xy[0]+a*pixels, xy[1]-b*pixels))


def line_segments(points):
    return "".join(f"M{a[0]:.2f},{a[1]:.2f}L{b[0]:.2f},{b[1]:.2f}" for a,b in points
                   if np.linalg.norm(a-b)>.18)


def section_segments(points, triangles, cut):
    tri = points[triangles]
    signs = tri[:,:,0] - cut
    hits = tri[(signs.min(axis=1)<-1e-7)&(signs.max(axis=1)>1e-7)]
    lines = []
    for vertices in hits:
        cross = []
        for a,b in zip(vertices, np.roll(vertices,-1,axis=0)):
            if (a[0]-cut)*(b[0]-cut)<0:
                cross.append(a+(b-a)*((cut-a[0])/(b[0]-a[0])))
            elif abs(a[0]-cut)<1e-7:
                cross.append(a)
        if len(cross)==2:
            lines.append(cross)
    return np.array(lines)


def panel(parts, objs, origins, view_name, mins, maxes, pixels, xy, section=False, g2=False):
    origin, axes = origins
    key = "right" if section else view_name
    view = AXES[key]
    centre=(maxes+mins)/2
    points = {obj.name: local(obj,origin,axes) for obj in objs}
    for obj in objs:
        geom=GEOM[obj.name]
        coords=points[obj.name]
        if section:
            is_side_member = g2 and obj.name.startswith(("Strut_", "Actuator foot"))
            cut = float(centre[0]) + .00002
            lines = (coords[geom.edges_for(axes @ view[2])] if is_side_member else
                     section_segments(coords,geom.triangles,cut))
            style="member" if is_side_member else "section"
        else:
            lines = coords[geom.edges_for(axes @ view[2])]
            style="edge"
        if not lines.size:
            continue
        projected=project(lines.reshape(-1,3),view,centre,pixels,xy).reshape(-1,2,2)
        updated=line_segments(projected)
        if updated:
            parts.append(f'<path class="{style}" d="{updated}"/>')
    dims = maxes-mins
    horizontal = abs(np.asarray(view[0])) @ dims
    vertical = abs(np.asarray(view[1])) @ dims
    hx,hy=xy
    lx,rx=hx-horizontal*pixels/2,hx+horizontal*pixels/2
    ty,by=hy-vertical*pixels/2,hy+vertical*pixels/2
    dy=by+14
    dx=rx+16
    parts.extend([
        f'<path class="dimline" d="M{lx},{dy}H{rx}M{lx},{dy-4}v8M{rx},{dy-4}v8M{dx},{ty}V{by}M{dx-4},{ty}h8M{dx-4},{by}h8"/>',
        f'<text class="dim" x="{hx}" y="{dy+15}" text-anchor="middle">{horizontal:.3f}</text>',
        f'<text class="dim" x="{dx+6}" y="{hy+4}">{vertical:.3f}</text>',
    ])


def write_sheet(identifier, objects, frame_name):
    frame = frame_arrays(frame_name)
    lo,hi=bound(objects,*frame)
    x,y,z=hi-lo
    width,height=1460,872
    views=("front","top","right","rear","left","section")
    pixels= min(382/max(x,y,z), 255/max(y,z))
    page=svg_head(f"CABINET A / {identifier} / ORTHOGRAPHIC DRAWING",
                  "Claude exterior checkpoint A / rest pose / CG units / shared scale within this sheet / crisp edges and silhouettes shown",width,height)
    for i,label in enumerate(views):
        col,row=i%3,i//3
        pos=(20+col*480,84+row*374)
        page.extend([f'<rect x="{pos[0]}" y="{pos[1]}" width="462" height="346" rx="8" fill="none" stroke="#acc7d8"/>',
                     f'<text class="view" x="{pos[0]+12}" y="{pos[1]+25}">{label.upper()}</text>'])
        panel(page,objects,frame,label,lo,hi,pixels,(pos[0]+214,pos[1]+168),section=label=="section")
    ruler=10**math.floor(math.log10(100/pixels))
    page.extend([f'<path class="dimline" d="M36 836H{36+pixels*ruler}m0 -8v16M36 828v16"/>',
                 f'<text class="dim" x="{47+pixels*ruler}" y="841">{ruler:g} CG unit</text>',
                 f'<text class="small" x="480" y="841">Bounds X / Y / Z: {format_point(hi-lo)} CG units   •   1 CG unit = 400 px at display plane</text>',
                 '</svg>'])
    folder=OUTPUT/identifier
    folder.mkdir(parents=True,exist_ok=True)
    (folder/"drawing.svg").write_text("".join(page),encoding="utf-8")
    part = []
    for obj in objects:
        xyz=local(obj,*frame)
        part.append({"name":obj.name,"min":xyz.min(axis=0).round(5).tolist(),
                     "max":xyz.max(axis=0).round(5).tolist(),"materials":GEOM[obj.name].materials})
    return {"group":identifier,"coordinates":frame_name,"width_x":round(x,5),"depth_y":round(y,5),
            "height_z":round(z,5),"bounds_min":lo.round(5).tolist(),"bounds_max":hi.round(5).tolist(),
            "svg_pixels_per_unit":pixels,"mesh_parts":part}


def write_section():
    frame=frame_arrays("Cabinet_Root")
    lo,hi=bound(CAD,*frame)
    lo[0],hi[0]=-(hi-lo)[0]/2,(hi-lo)[0]/2
    pixels=min(510/(hi[1]-lo[1]),535/(hi[2]-lo[2]))
    page=svg_head("CABINET A / G2 / CENTER SECTION","True cut through X = 0. Off-axis actuator profiles overlaid as dashed reference.",1350,790)
    xy=(522,390)
    panel(page,CAD,frame,"right",lo,hi,pixels,xy,section=True,g2=True)
    def centre(name, prefix=False):
        if prefix:
            vertices=GEOM[names((name,))[0].name].xyz
            return (vertices.min(axis=0)+vertices.max(axis=0))/2
        return np.array(bpy.data.objects[name].matrix_world.translation)

    labels=[
        ("Display and active plane",centre("Battle aperture",True)),
        ("Rear housing / access envelope",centre("Rear housing",True)),
        ("Lower bezel into pocket",centre("Garage ceiling",True)),
        ("P09 plate with cut-outs",centre("Table glass",True)),
        ("P10 well floor",centre("Socket C deep floor",True)),
        ("P07 upper clevis, off-axis",centre("Strut_R upper pivot")),
        ("P06 front cross-shaft X",centre("Table_Tilt_X")),
        ("P01 fixed floor and front tray",centre("Floor plate",True)),
    ]
    for i,(label, point) in enumerate(labels):
        px,py=project(np.array([(point-frame[0])@frame[1]]),AXES["right"],(lo+hi)/2,pixels,xy)[0]
        text_y=142+i*52
        page.extend([f'<path class="dimline" d="M{px},{py}H790L842,{text_y-5}H867"/>',
                     f'<circle cx="{px}" cy="{py}" r="4" fill="#008caa"/>',
                     f'<text class="dim" x="878" y="{text_y}">{label}</text>'])
    page.extend([f'<path class="dimline" d="M40 736H{40+pixels*.5}m0 -8v16M40 728v16"/>',
                 f'<text class="dim" x="{54+pixels*.5}" y="741">0.5 CG unit</text>',
                 '<text x="875" y="590">Red = cut geometry; dashed = supports</text>',
                 '<text x="875" y="620">PLAYER at left, REAR at right</text>',
                 '<text x="875" y="650">Rest deck 13°, test 3° / 13° / 23°</text>',
                 '<text x="875" y="680">See section-notes.md for datums and clearance.</text></svg>'])
    folder=OUTPUT/"G2"
    folder.mkdir(exist_ok=True)
    (folder/"section.svg").write_text("".join(page),encoding="utf-8")


def render_setup():
    cam=bpy.data.objects.new("Reference isolated camera",bpy.data.cameras.new("Reference isolated camera"))
    SCENE.collection.objects.link(cam)
    cam.data.type="ORTHO"
    SCENE.camera=cam
    SCENE.render.engine="CYCLES"
    SCENE.cycles.samples=7
    SCENE.cycles.use_denoising=True
    SCENE.cycles.max_bounces=6
    SCENE.cycles.transmission_bounces=5
    SCENE.render.resolution_x=688
    SCENE.render.resolution_y=688
    SCENE.render.resolution_percentage=100
    SCENE.render.image_settings.file_format="PNG"
    world=bpy.data.worlds.new("Reference dark studio")
    world.use_nodes=True
    world.node_tree.nodes["Background"].inputs[0].default_value=(.12,.17,.23,1)
    world.node_tree.nodes["Background"].inputs[1].default_value=.24
    SCENE.world=world
    for light in (o for o in SCENE.objects if o.type=="LIGHT"):
        light.hide_render=True
    return cam


def add_lights():
    panels=[]
    for i,(offset,power,size,aspect) in enumerate((
        ((-.9,-1.3,1.2),162,1.5,.38),((1,-.15,1.2),100,1.15,.18),
        ((.25,1.1,1),105,1.25,.28),((-.65,.4,-.65),38,1.6,.43),
    )):
        light=bpy.data.lights.new(f"Reference strip {i}","AREA")
        light.shape="RECTANGLE"
        obj=bpy.data.objects.new(light.name,light)
        SCENE.collection.objects.link(obj)
        panels.append((obj,Vector(offset),power,size,aspect))
    return panels


def aim(camera, pos, target, scale):
    camera.location=pos
    camera.rotation_euler=(target-pos).to_track_quat("-Z","Y").to_euler()
    camera.data.ortho_scale=scale


def glow_control(objects):
    found={}
    for obj in objects:
        for slot in obj.material_slots:
            material=slot.material
            if material is None or not material.node_tree:
                continue
            for node in material.node_tree.nodes:
                key="Emission Strength" if node.type=="BSDF_PRINCIPLED" else "Strength"
                socket=node.inputs.get(key) if node.type in ("BSDF_PRINCIPLED","EMISSION") else None
                if socket is not None and not socket.is_linked and socket.default_value>0:
                    found[(material.name,node.name,key)]=(socket,socket.default_value)
    return list(found.values())


def render_part(identifier, objects, frame, has_light, camera, panels):
    region=set(objects)
    for obj in SCENE.objects:
        if obj.type=="MESH":
            obj.hide_render=obj not in region
    origin,axes=frame_arrays(frame)
    lo,hi=bound(objects,origin,axes)
    centre=Vector(origin+axes@((lo+hi)/2))
    extent=max(hi-lo)
    rotation=Matrix(axes.tolist())
    for light,offset,power,size,aspect in panels:
        light.location=centre+rotation@offset*extent
        light.rotation_euler=(centre-light.location).to_track_quat("-Z","Y").to_euler()
        light.data.energy=power*extent**2
        light.data.size=extent*size
        light.data.size_y=extent*aspect
    states=[("on",False),("off",True)] if has_light else [("finish",False)]
    materials=glow_control(objects)
    (OUTPUT/identifier/"finish").mkdir(parents=True,exist_ok=True)
    for label,disable in states:
        for socket,value in materials:
            socket.default_value=0 if disable else value
        for direction,v in (("front",(0,-1,0)),("oblique-45",(1,-1,.43)),
                            ("right",(1,0,0)),("rear",(0,1,0))):
            direction_local=Vector(v).normalized()
            position=centre+rotation@direction_local*max(extent*4,.4)
            aim(camera,position,centre,extent*1.40)
            SCENE.render.filepath=str(OUTPUT/identifier/"finish"/f"{direction}-{label}.png")
            bpy.ops.render.render(write_still=True)
    for socket,value in materials:
        socket.default_value=value


def explode(camera,panels):
    # The saved model is never changed. Shift each independent group only in memory.
    part_offsets={
        "P02":(0,.57,.42),"P02-TOP":(0,.57,.86),"P02-SPOT":(-.37,.47,.56),
        "P03":(-.53,-.12,.45),"P04":(.59,-.19,.45),"P05-L":(-.53,-.04,.07),
        "P05-R":(.55,-.05,.07),"P06":(0,-.38,0),"P07":(0,-.17,.11),
        "P08":(0,-.10,.33),"P09":(0,-.10,.56),"P10":(0,-.10,.78),
        "P11":(0,-.10,1.07),"P12":(0,.14,.96),"P13":(0,-.48,.61),
        "P14":(0,1.06,.36),"P01":(0,0,-.19),
    }
    objects_by_part={k:list(o) for k,(o,_,_) in GROUPS.items() if k!="G1"}
    objects_by_part["P10"] += no(children("Socket_L_Fixed")+children("Socket_R_Fixed"),
                                   ("Outcome","Target","Socket L rigid","Socket R rigid","Socket L upper card",
                                    "Socket R upper card","Socket L lower card","Socket R lower card"))
    objects_by_part["P11"] += children("Socket_L_Flip_Y")+children("Socket_R_Flip_Y")
    objects_by_part["P12"] += children("Target_L")+children("Target_R")
    objects_by_part["P02-SPOT"] += sum((children(f"Corner spotlight.{i:03}") for i in range(1,4)),[])
    all_objects=set(CAD)
    for obj in SCENE.objects:
        if obj.type=="MESH":
            obj.hide_render=obj not in all_objects
    done=set()
    for part,objs in objects_by_part.items():
        offset=Vector(part_offsets[part])
        for obj in objs:
            if obj not in done:
                mat=obj.matrix_world.copy()
                mat.translation+=offset
                obj.matrix_world=mat
                done.add(obj)
    # Display surface shares the fascia offset.
    for obj in names(("Battle aperture",)):
        matrix=obj.matrix_world.copy()
        matrix.translation+=Vector(part_offsets["P02"])
        obj.matrix_world=matrix
    centre=Vector((0,-.09,.95))
    extent=6.3
    for light,offset,power,size,aspect in panels:
        light.location=centre+offset*extent
        light.rotation_euler=(centre-light.location).to_track_quat("-Z","Y").to_euler()
        light.data.energy=power*extent**2/2.8
        light.data.size,light.data.size_y=extent*size,extent*aspect
    aim(camera,centre+Vector((5,-9,5)),centre,7.75)
    SCENE.render.resolution_x,SCENE.render.resolution_y=1450,1080
    SCENE.cycles.samples=15
    folder=OUTPUT/"G4"
    folder.mkdir(exist_ok=True)
    SCENE.render.filepath=str(folder/"exploded-3q.png")
    bpy.ops.render.render(write_still=True)
    from bpy_extras.object_utils import world_to_camera_view
    labels={}
    bpy.context.view_layer.update()
    for key,objs in objects_by_part.items():
        p=sum((obj.matrix_world.translation for obj in objs),Vector())/len(objs)
        pos=world_to_camera_view(SCENE,camera,p)
        labels[key]=[float(pos.x*1450),float((1-pos.y)*1080)]
    (folder/"anchors.json").write_text(json.dumps(labels,indent=2),encoding="utf-8")


def export_reference_data():
    def color(values):
        def srgb(value):
            return 12.92*value if value<=.0031308 else 1.055*value**(1/2.4)-.055
        return "#"+"".join(f"{max(0,min(255,round(srgb(v)*255))):02X}" for v in values[:3])

    materials={}
    for material in bpy.data.materials:
        if not material.node_tree:
            continue
        node=next((n for n in material.node_tree.nodes if n.type=="BSDF_PRINCIPLED"),None)
        if node is None:
            continue
        q=node.inputs
        materials[material.name]={
            "base":color(q["Base Color"].default_value),
            "base_linked":q["Base Color"].is_linked,
            "roughness":round(q["Roughness"].default_value,4),
            "metallic":round(q["Metallic"].default_value,4),
            "transmission":round(q["Transmission Weight"].default_value,4),
            "ior":round(q["IOR"].default_value,4),
            "emission_hex":color(q["Emission Color"].default_value),
            "emission_linked":q["Emission Color"].is_linked,
            "emission_strength":round(q["Emission Strength"].default_value,4),
        }
    build=Path(__file__).with_name("cab_a_build.py")
    parsed=ast.parse(build.read_text(encoding="utf-8"))
    routes=next(ast.literal_eval(node.value) for node in parsed.body
                if isinstance(node,ast.Assign)
                and any(isinstance(target,ast.Name) and target.id=="TRACES" for target in node.targets))
    return {"fps":SCENE.render.fps,"material_nodes":materials,"traces":routes}


def main():
    OUTPUT.mkdir(parents=True,exist_ok=True)
    requested=sys.argv[sys.argv.index("--")+2:]
    selected={value for value in requested if value in GROUPS}
    if not requested or "draw" in requested or "data" in requested:
        (OUTPUT/"material-data.json").write_text(json.dumps(export_reference_data(),indent=2),encoding="utf-8")
    if not requested or "draw" in requested:
        data=[write_sheet(k,objects,frame) for k,(objects,frame,_) in GROUPS.items()]
        write_section()
        pivots={obj.name:list(obj.matrix_world.translation) for obj in SCENE.objects if obj.type=="EMPTY"
                and obj.name.startswith(("Display_Fascia","Table_Tilt","Socket_C","DRAW","Strut_","Wing_","Display_Garage"))}
        (OUTPUT/"measured.json").write_text(json.dumps({"rest_deg":13,"ranges_deg":[3,23],
            "reference_frame":SCENE.frame_current,"pivots_world":pivots,"parts":data},indent=2),encoding="utf-8")
    if not requested or "render" in requested or "explode" in requested:
        camera=render_setup()
        panels=add_lights()
        if not requested or "render" in requested:
            for key,(objs,frame,has_light) in GROUPS.items():
                if selected and key not in selected:
                    continue
                render_part(key,objs,frame,has_light,camera,panels)
        if not requested or "explode" in requested:
            explode(camera,panels)


if __name__=="__main__":
    main()
