# Turnaround renders of the spotlight arm (run after spotlight_arm_build.py in the same Blender).
# sa_render_views(out_dir) renders the six extended views and one folded view as PNGs, matching the
# layout of design-ref/spotlight-arm/spotlight-arm-turnaround.v1.png.

import math
import os
import bpy
from mathutils import Vector

STUDIO = "SA_Studio"

def _studio():
    coll = bpy.data.collections.get(STUDIO)
    if not coll:
        coll = bpy.data.collections.new(STUDIO)
        bpy.context.scene.collection.children.link(coll)
    def light(name, kind, energy, loc, size=0.6):
        ob = bpy.data.objects.get(name)
        if not ob:
            data = bpy.data.lights.new(name, kind)
            ob = bpy.data.objects.new(name, data)
            coll.objects.link(ob)
        ob.data.energy = energy
        if kind == "AREA":
            ob.data.size = size
        ob.location = loc
        ob.rotation_euler = (Vector((0, 0, 0.2)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return ob
    # Large, soft sources: small strong ones put broad white highlights on the black powder coat.
    light("SA_Key", "AREA", 70, (-0.9, -1.1, 1.1), size=2.2)
    light("SA_Fill", "AREA", 25, (1.1, -0.8, 0.5), size=2.2)
    light("SA_Rim", "AREA", 45, (0.4, 1.2, 1.0), size=1.6)
    cam = bpy.data.objects.get("SA_Cam")
    if not cam:
        cam = bpy.data.objects.new("SA_Cam", bpy.data.cameras.new("SA_Cam"))
        coll.objects.link(cam)
    cam.data.lens = 70
    scene = bpy.context.scene
    scene.camera = cam
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.16, 0.16, 0.165, 1)
    bg.inputs[1].default_value = 1.0
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else engines[0]
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.film_transparent = False
    if hasattr(scene, "eevee") and hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    for name in ("Light", "Camera"):
        ob = bpy.data.objects.get(name)
        if ob:
            ob.hide_render = True
    return cam

def _aim(cam, target, azimuth, elevation, dist):
    az, el = math.radians(azimuth), math.radians(elevation)
    direction = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    cam.location = target + direction * dist
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()

def sa_render_views(out_dir, ns):
    os.makedirs(out_dir, exist_ok=True)
    cam = _studio()
    views = [("front", 0, 4), ("back", 180, 4), ("left", -90, 4), ("right", 90, 4),
             ("front34", -40, 24), ("back34", 140, 24)]
    paths = []
    # The box and lids live inside the cabinet frame and are never seen in the game.
    hidden = [bpy.data.objects[n] for n in ("SA_Box", "SA_FlapA", "SA_FlapB")]
    for ob in hidden:
        ob.hide_render = True
    ns["set_pose"](ns["SA_POSES"]["extended"])
    for name, az, el in views:
        _aim(cam, Vector((-0.02, 0, 0.17)), az, el, 1.45)
        path = os.path.join(out_dir, f"{name}.png")
        bpy.context.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths.append(path)
    ns["set_pose"](ns["SA_POSES"]["folded"])
    _aim(cam, Vector((0.0, 0, -0.09)), -35, 40, 0.9)
    path = os.path.join(out_dir, "folded.png")
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    paths.append(path)
    ns["set_pose"](ns["SA_POSES"]["extended"])
    for ob in hidden:
        ob.hide_render = False
    return paths
