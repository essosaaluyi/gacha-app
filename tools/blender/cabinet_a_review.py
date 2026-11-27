"""Build, check, and render the approved cabinet in a separate Blender scene."""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cabinet_a_build as cabinet


FPS = 30
END = 168
BEAUTY_FRAME = 28


def keys(obj, channel, axis, pairs):
    for frame, value in pairs:
        setattr(obj, channel, tuple(value if k == axis else v
                                    for k,v in enumerate(getattr(obj, channel))))
        obj.keyframe_insert(data_path=channel,index=axis,frame=frame)


def angle_keys(obj, axis, pairs):
    keys(obj,"rotation_euler",axis,[(f,math.radians(a)) for f,a in pairs])


def strength_keys(material, pairs):
    signal = cabinet.surface(material)["Emission Strength"]
    for frame, value in pairs:
        signal.default_value = value
        signal.keyframe_insert(data_path="default_value",frame=frame)


def along_polyline(route, fraction):
    lengths = [(b-a).length for a,b in zip(route,route[1:])]
    distance = fraction*sum(lengths)
    for a,b,length in zip(route,route[1:],lengths):
        if distance <= length:
            return a.lerp(b,distance/length), b-a
        distance -= length
    return route[-1], route[-1]-route[-2]


def aim_cylinder(obj, start, end):
    vector = end-start
    obj.location = (start + end)/2
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = vector.to_track_quat("Z","Y")
    obj.scale.z = vector.length


def strut_transforms(rig):
    for bottom,top,sleeve,rod in rig["struts"]:
        tip = top.matrix_world.translation
        axis = (tip-bottom).normalized()
        join = bottom+axis*.36
        aim_cylinder(sleeve,bottom,join)
        aim_cylinder(rod,join-axis*.077,tip)


def animate(scene, rig):
    scene.frame_end = END
    angle_keys(rig["tilt"],0,[(1,0),(28,0),(52,10),(65,10),(96,-10),(108,-10),(126,0),(END,0)])
    for socket, pairs in zip(rig["sockets"],[
        [(1,0),(42,0),(57,-180),(68,-180),(84,0),(END,0)],
        [(1,0),(12,0),(28,-52),(32,-90),(49,-180),(64,-180),(85,0),(END,0)],
        [(1,0),(77,0),(96,-180),(110,-180),(129,0),(END,0)],
    ]):
        angle_keys(socket,1,pairs)
    keys(rig["draw"],"location",2,[(1,.032),(8,.032),(11,.020),(16,.032),(END,.032)])

    # A brief independent movement after the simulated card landing.
    impact = rig["impact"]
    rest_z = -cabinet.PIVOT.z-cabinet.TABLE_DROP
    keys(impact,"location",2,[(1,rest_z),(118,rest_z),
         (121,rest_z-.012),(124,rest_z+.006),(128,rest_z-.003),(133,rest_z),(END,rest_z)])
    angle_keys(impact,0,[(1,0),(117,0),(121,-.6),(125,.28),(131,0),(END,0)])

    for part, kick, spin in (
        (rig["cap"],(.055,-.014,.084),(-.38,.30,-.18)),
        (rig["screw"],(-.026,-.043,.113),(.83,-.42,1.06)),
    ):
        position, rotation = part.location.copy(),part.rotation_euler.copy()
        for frame, ratio in ((1,0),(119,0),(124,1),(132,.24),(137,0),(END,0)):
            part.location = position+Vector(kick)*ratio
            part.rotation_euler = Euler(tuple(a+b*ratio for a,b in zip(rotation,spin)))
            part.keyframe_insert(data_path="location",frame=frame)
            part.keyframe_insert(data_path="rotation_euler",frame=frame)

    mat = rig["materials"]
    for side, start, end in (("L",48,75),("R",78,104)):
        for key,on in (("panel_",.78),("edge_",4.8)):
            strength_keys(mat[key+side],[(1,on),(start-6,on),(start,0),(end,0),(end+6,on),(END,on)])
    for side, ranges in (("L",[(49,62)]),("C",[(1,40),(115,END)]),("R",[(83,103)])):
        transitions = {1:0,END:0}
        for start,end in ranges:
            transitions.update({max(1,start-2):0,start:4,end:4,min(END,end+2):0})
            transitions[start] = transitions[end] = 4
        strength_keys(mat["target_"+side],sorted(transitions.items()))

    for frame in range(1,END+1):
        scene.frame_set(frame)
        strut_transforms(rig)
        for _,_,sleeve,rod in rig["struts"]:
            for stage in (sleeve,rod):
                for channel in ("location","rotation_quaternion","scale"):
                    stage.keyframe_insert(data_path=channel,frame=frame)
        for i,(pulse,route) in enumerate(rig["pulses"]):
            point,vector = along_polyline(route, ((frame+i*4)%48)/48)
            pulse.location = point
            pulse.rotation_mode = "QUATERNION"
            pulse.rotation_quaternion = vector.to_track_quat("Z","Y")
            pulse.keyframe_insert(data_path="location",frame=frame)
            pulse.keyframe_insert(data_path="rotation_quaternion",frame=frame)

    for name, frame in (
        ("Initial",1),("DRAW",11),("Center pivot",BEAUTY_FRAME),("Left off / high tilt",61),
        ("Right off / low tilt",99),("Impact",121),("Detachment",124),("Restored",END),
    ):
        scene.timeline_markers.new(name,frame=frame)


def studio(scene):
    camera = bpy.data.objects.new("Game view | 1920 x 1080",bpy.data.cameras.new("Game view"))
    scene.collection.objects.link(camera)
    camera.location = cabinet.CAMERA_TARGET + cabinet.CAMERA_OUT * 7.0
    camera.rotation_euler = (cabinet.CAMERA_TARGET-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1920/cabinet.SCALE
    scene.camera = camera
    overview = bpy.data.objects.new("Inspection view | depth and lower deck",bpy.data.cameras.new("Inspection"))
    scene.collection.objects.link(overview)
    overview.location = (4.8,-7.4,3.7)
    overview.rotation_euler = (Vector((0,-.4,.37))-overview.location).to_track_quat("-Z","Y").to_euler()
    overview.data.type = "ORTHO"
    overview.data.ortho_scale = 6.64

    world = bpy.data.worlds.new("Studio surround")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (.18,.21,.27,1)
    background.inputs["Strength"].default_value = .20
    scene.world = world

    def area(name, location, target, power, width, height, tint):
        data = bpy.data.lights.new(name,"AREA")
        data.energy,data.shape,data.size,data.size_y,data.color = power,"RECTANGLE",width,height,tint
        obj = bpy.data.objects.new(name,data)
        scene.collection.objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

    area("Soft side key",(-4.2,-2.1,4.1),(-.7,0,.3),455,3.2,2.15,(.97,.98,1))
    area("Narrow reflection / left",(-2.80,-1.68,3.85),(-1.7,-.60,0),118,1.65,.16,(.91,.96,1))
    area("Narrow reflection / right",(2.45,-1.91,3.88),(1.7,-.55,0),121,1.78,.17,(.88,.94,1))
    area("Edge light / right",(4.2,-.25,2.3),(1.08,-.6,.5),210,2.3,1.2,(.96,.98,1))
    area("Low oblique fill",(1.2,-3.10,-.43),(0,-.72,-.13),63,2.8,.75,(.83,.91,1))
    area("Support reflection",(-.5,-2.3,-.25),(0,-.64,-.32),95,1.6,.31,(.94,.98,1))
    return camera,overview


def point_to_box(point, limits):
    return math.sqrt(sum(max(lo-v, 0, v-hi)**2 for v,(lo,hi) in zip(point,limits)))


def screen_clearance():
    # Orthographic camera: every x shares this depth/height projection. The
    # radius covers every possible angle of the plate, including 90° while tilted.
    roll_radius = math.hypot(cabinet.PLATE_X,.0105)
    screen_min_y = cabinet.SCREEN[1]+cabinet.SCREEN[3]
    moving_points = (
        (cabinet.TABLE_REAR,.030),
        (cabinet.BAY_Y+.359,.055),
        (cabinet.BAY_Y+cabinet.PLATE_Y,cabinet.PLATE_Z+roll_radius),
    )
    minimum = math.inf
    for tilt in range(-10,11):
        angle = math.radians(tilt)
        for depth,z in moving_points:
            local_y = depth-cabinet.PIVOT.y
            local_z = z-cabinet.PIVOT.z-cabinet.TABLE_DROP
            world = Vector((0,
                cabinet.PIVOT.y+local_y*math.cos(angle)-local_z*math.sin(angle),
                cabinet.PIVOT.z+local_y*math.sin(angle)+local_z*math.cos(angle),
            ))
            px_y = 540 - cabinet.SCALE*((world-cabinet.CAMERA_TARGET).dot(cabinet.CAMERA_UP))
            minimum = min(minimum,px_y-screen_min_y)
    assert minimum > 0, ("The moving deck enters the battle aperture",minimum)
    return minimum


def audit(scene, rig, camera):
    scene.frame_set(1)
    bpy.context.view_layer.update()
    projected = [world_to_camera_view(scene,camera,rig["screen"].matrix_world@v.co)
                 for v in rig["screen"].data.vertices]
    x = [v.x*1920 for v in projected]
    y = [(1-v.y)*1080 for v in projected]
    aperture = (min(x),min(y),max(x)-min(x),max(y)-min(y))
    assert max(abs(a-b) for a,b in zip(aperture,cabinet.SCREEN)) < .02, aperture

    # The sweep is measured from the actual moving meshes in the socket's local frame.
    # Bounding-box corners are conservative for bevelled edges.
    width, depth, floor = math.inf,math.inf,math.inf
    for socket in rig["sockets"]:
        assert socket.parent.parent == rig["impact"]
        for step in range(361):
            angle = math.radians(step*.5)
            c,s = math.cos(angle), math.sin(angle)
            for child in socket.children:
                for corner in child.bound_box:
                    vx,vy,vz = child.matrix_basis @ Vector(corner)
                    side = c*vx+s*vz
                    up = -s*vx+c*vz
                    width = min(width,cabinet.OPEN_X-abs(side))
                    depth = min(depth,cabinet.OPEN_Y-abs(vy))
                    floor = min(floor,cabinet.PLATE_Z+up-cabinet.WELL_BOTTOM)
    assert min(width, depth, floor) > 0, (width,depth,floor)

    # Fixed wings, base and telescoping shafts under every authored movement frame.
    wing = math.inf
    base = math.inf
    strut_gap = math.inf
    fixed_rest = [obj.matrix_world.copy() for obj in rig["wings"]]
    trim_rest = [obj.matrix_basis.copy() for obj in (rig["cap"],rig["screw"])]
    for frame in range(1,END+1):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        tf = rig["impact"].matrix_world
        inverse = tf.inverted()
        for x in (-cabinet.TABLE_HALF-.013,cabinet.TABLE_HALF+.013):
            for y in (cabinet.TABLE_FRONT,cabinet.TABLE_REAR):
                for z in (-.065,.065):
                    wing = min(wing,cabinet.WING_INNER-abs((tf@Vector((x,y,z))).x))
        for x in cabinet.BAY_X:
            well_limits = ((x-.247,x+.247),(cabinet.BAY_Y-.244,cabinet.BAY_Y+.244),
                           (cabinet.WELL_BOTTOM-.018,.038))
            for vx in well_limits[0]:
                for vy in well_limits[1]:
                    vz = well_limits[2][0]
                    base = min(base,(tf@Vector((vx,vy,vz))).z-cabinet.BASE_TOP)
            for bottom,top,_,_ in rig["struts"]:
                end = top.matrix_world.translation
                for step in range(41):
                    point = inverse @ bottom.lerp(end,step/40)
                    strut_gap = min(strut_gap,point_to_box(point,well_limits)-.039)
        for wing_root,matrix in zip(rig["wings"],fixed_rest):
            assert wing_root.matrix_world == matrix, "A fixed wing moved"
    assert min(wing,base,strut_gap) > 0, (wing,base,strut_gap)
    for part, originally in zip((rig["cap"],rig["screw"]),trim_rest):
        assert max(abs(a-b) for row,col in zip(part.matrix_basis,originally)
                   for a,b in zip(row,col)) < 1e-6, "Trim did not return to rest"

    led = {}
    target = {}
    for frame in (1,61,99,END):
        scene.frame_set(frame)
        led[frame] = [round(cabinet.surface(rig["materials"]["edge_"+s])["Emission Strength"].default_value,3)
                      for s in "LR"]
        target[frame] = [round(cabinet.surface(rig["materials"]["target_"+s])["Emission Strength"].default_value,3)
                         for s in "LCR"]
    assert led[1] == led[END] == [4.8,4.8] and led[61] == [0,4.8] and led[99] == [4.8,0], led
    assert target == {1:[0,4,0],61:[4,0,0],99:[0,0,4],END:[0,4,0]}, target
    return {
        "aperture_px": [round(v,3) for v in aperture], "clip_frames": END,
        "socket_rotation_samples_per_slot": 361,
        "screen_clearance_px_all_tilt_and_roll": round(screen_clearance(),3),
        "minimum_clearances_model_units": {
            "side_of_socket": width, "ends_of_socket": depth, "well_floor": floor,
            "fixed_wings": wing, "chassis_below_wells": base, "struts_to_well": strut_gap,
        },
        "wing_led_at_review_frames": led,
        "target_at_review_frames": target,
        "rim_trim_restored": True,
    }


def save_and_export(scene, rig, output, camera):
    scene.frame_set(BEAUTY_FRAME)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
    bpy.ops.wm.save_as_mainfile(filepath=str(output/"destiny-wars-cabinet-a-v1.blend"))
    scene.frame_set(1)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in rig["collection"].objects:
        obj.select_set(True)
    camera.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(output/"destiny-wars-cabinet-a-v1.glb"), export_format="GLB",
        use_selection=True, export_apply=True, export_extras=True, export_cameras=True,
        export_animations=True, export_animation_mode="SCENE",
    )


def configure_render(scene, mode):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = {"draft":10,"motion":8}.get(mode, 30)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 10
    scene.cycles.transmission_bounces = 7
    scene.cycles.glossy_bounces = 5
    scene.render.resolution_percentage = {"draft":58,"motion":34}.get(mode, 85)
    scene.render.image_settings.file_format = "PNG"


def render(scene, output, mode, overview):
    if mode == "motion":
        folder = output/"motion-frames"
        folder.mkdir(exist_ok=True)
        for index,frame in enumerate(range(1,END+1,3)):
            scene.frame_set(frame)
            scene.render.filepath = str(folder/("frame-%04d.png"%index))
            bpy.ops.render.render(write_still=True)
        return
    poses = [("draft",BEAUTY_FRAME)] if mode=="draft" else [
        ("game-view",BEAUTY_FRAME),("left-off-high-tilt",61),("right-off-low-tilt",99),
    ]
    for name,frame in poses:
        scene.frame_set(frame)
        scene.render.filepath = str(output/(name+".png"))
        bpy.ops.render.render(write_still=True)
    if mode=="deliver":
        scene.camera = overview
        bpy.data.collections["Review graphics"].hide_render = True
        scene.frame_set(28)
        scene.render.filepath = str(output/"inspection-view.png")
        bpy.ops.render.render(write_still=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path,default=cabinet.ROOT/"outputs/cabinet-upgrade/a-v1")
    parser.add_argument("--mode",choices=("draft","deliver","export","motion"),default="deliver")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    output = args.output.resolve()
    output.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.resolution_x,scene.render.resolution_y = 1920,1080
    scene.render.fps = FPS
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.24
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    configure_render(scene,args.mode)
    rig = cabinet.build_cabinet(output)
    camera,overview = studio(scene)
    animate(scene,rig)
    report = audit(scene,rig,camera)
    if args.mode != "motion":
        (output/"mechanism-check.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print("CAD AUDIT",json.dumps(report),flush=True)
    if args.mode in ("deliver","export"):
        save_and_export(scene,rig,output,camera)
    if args.mode != "export":
        render(scene,output,args.mode,overview)


if __name__ == "__main__":
    main()
