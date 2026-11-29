# Lower deck preview renders (run after lower_deck_build.py and lower_deck_anim.py).
# LD_GameCam is the shipped table projection (docs/cabinet-card-table-3d-spec.md) converted to
# Blender axes, widened to the full cabinet width so the wings show as they do in the game.

import math
import os
import bpy
from mathutils import Vector

STUDIO = "LD_Studio"

def _coll():
    coll = bpy.data.collections.get(STUDIO)
    if not coll:
        coll = bpy.data.collections.new(STUDIO)
        bpy.context.scene.collection.children.link(coll)
    return coll

def _light(name, kind, energy, loc, color=(1, 1, 1), size=1.0, target=(0, -0.5, 0)):
    ob = bpy.data.objects.get(name)
    if not ob:
        ob = bpy.data.objects.new(name, bpy.data.lights.new(name, kind))
        _coll().objects.link(ob)
    ob.data.energy = energy
    ob.data.color = color
    if kind == "AREA":
        ob.data.size = size
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob

def _camera(name, lens=50.0):
    cam = bpy.data.objects.get(name)
    if not cam:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        _coll().objects.link(cam)
    cam.data.lens = lens
    cam.data.clip_start, cam.data.clip_end = 0.05, 60
    return cam

def aim(cam, target, azimuth, elevation, dist):
    az, el = math.radians(azimuth), math.radians(elevation)
    d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    cam.location = Vector(target) + d * dist
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()

def ld_studio(background=(0.035, 0.045, 0.055)):
    sc = bpy.context.scene
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    sc.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else "BLENDER_EEVEE_NEXT"
    if hasattr(sc, "eevee"):
        sc.eevee.taa_render_samples = 32
        if hasattr(sc.eevee, "use_raytracing"):
            sc.eevee.use_raytracing = True
    vt = [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items]
    # Khronos PBR Neutral keeps product colours (deep green felt, saturated artwork, black plates)
    # where AgX greyed them out; compared side by side with the concept on 2026-11-24.
    for name in ("Khronos PBR Neutral", "AgX", "Filmic"):
        try:
            sc.view_settings.view_transform = name
            break
        except TypeError:
            continue
    sc.view_settings.look = "None"
    _glare(sc)
    world = sc.world or bpy.data.worlds.new("World")
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs[0].default_value = (*background, 1)
    bg.inputs[1].default_value = 1.0
    # The camera sees the backdrop colour; reflections see a dark studio, so polished brass keeps
    # the deep-to-bright contrast of the reference instead of mirroring a flat grey.
    if not nt.nodes.get("LD_ReflectDark"):
        dark = nt.nodes.new("ShaderNodeBackground")
        dark.name = "LD_ReflectDark"
        dark.inputs[0].default_value = (0.012, 0.013, 0.015, 1)
        path = nt.nodes.new("ShaderNodeLightPath")
        mix = nt.nodes.new("ShaderNodeMixShader")
        out = next(n for n in nt.nodes if n.type == "OUTPUT_WORLD")
        nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
        nt.links.new(dark.outputs["Background"], mix.inputs[1])
        nt.links.new(bg.outputs["Background"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    # Spec lighting converted to Blender axes: warm key front-left-high, cool fill right, plus a
    # soft overhead card for the brass to reflect and a rim from behind.
    _light("LD_Key", "AREA", 240, (-1.6, -2.6, 3.0), (1.0, 0.95, 0.86), size=2.5)
    _light("LD_Fill", "AREA", 70, (2.4, -1.2, 1.4), (0.44, 0.72, 0.85), size=2.0)
    _light("LD_Top", "AREA", 70, (0.0, -0.6, 2.6), (1, 1, 1), size=3.5, target=(0, -0.6, 0))
    _light("LD_Rim", "AREA", 120, (0.0, 2.0, 1.5), (0.8, 0.85, 1.0), size=3.0)
    for name in ("Light", "Camera", "Cube"):
        ob = bpy.data.objects.get(name)
        if ob:
            ob.hide_render = True
            ob.hide_viewport = True
    _softboxes()
    # What the player actually sees: the game draws the table projection stretched 1.786x
    # vertically (.bcab-table-space). No plain camera can do that; this lens-shifted camera lands
    # the table top within 3.8 px RMS of the on-screen positions (tools/blender/lower_deck_fit_gameview.py).
    game = _camera("LD_GameCam")
    game.location = (0.0, -4.7687, 5.3892)
    game.rotation_euler = (math.radians(89.897), 0, 0)
    game.data.sensor_fit = "HORIZONTAL"
    game.data.sensor_width = 36.0
    game.data.lens = 1718.8 * 36.0 / 1920.0
    game.data.shift_x, game.data.shift_y = 0.0, -2307.2 / 1920.0
    # The approved concept image's framing: same view direction, table at the concept's size and place.
    concept = _camera("LD_ConceptCam")
    concept.location, concept.rotation_euler = game.location.copy(), game.rotation_euler.copy()
    # The concept was drawn from the stretched in-game look (its table and sockets are ~1.8x deeper
    # than the real table), so a plain camera cannot reproduce it. Use the game camera's lens-shifted
    # view, zoomed out so the table is the concept's ~830 px of 1536 and placed where the concept has it.
    concept.data.sensor_fit = "HORIZONTAL"
    concept.data.sensor_width = 36.0
    f_px = 1718.8 * 830.0 / 1120.0
    concept.data.lens = f_px * 36.0 / 1536.0
    concept.data.shift_x, concept.data.shift_y = 0.0, _shift_to(concept, f_px, (0, -0.5, 0), 455, 1536, 1024)
    hero = _camera("LD_HeroCam", 45)
    aim(hero, (0, -0.55, -0.10), -26, 30, 4.4)
    side = _camera("LD_SideCam", 60)
    aim(side, (0, -0.55, -0.15), 90, 6, 5.6)
    close = _camera("LD_CloseCam", 60)
    aim(close, (0.0, -0.86, 0.02), -18, 38, 0.75)
    under = _camera("LD_UnderCam", 45)
    aim(under, (0, -0.45, -0.25), 165, -18, 4.6)
    return {"game": game, "concept": concept, "hero": hero, "side": side, "close": close, "under": under}

def _shift_to(cam, f_px, point, v_target, w, h):
    """Blender shift_y that puts a world point at pixel row v_target (rows counted from the top)."""
    bpy.context.view_layer.update()
    local = cam.matrix_world.inverted() @ Vector(point)
    v0 = h / 2 - f_px * local.y / -local.z
    return (v_target - v0) / max(w, h)

def _glare(sc):
    """Soft bloom on the LED line and the lit artwork (the reference glows; EEVEE has no bloom)."""
    sc.use_nodes = True
    tree = sc.compositing_node_group if hasattr(sc, "compositing_node_group") and sc.compositing_node_group else getattr(sc, "node_tree", None)
    if tree is None:
        tree = bpy.data.node_groups.new("LD_Comp", "CompositorNodeTree")
        sc.compositing_node_group = tree
    if tree.nodes.get("LD_Glare"):
        return
    rl = next((n for n in tree.nodes if n.type == "R_LAYERS"), None) or tree.nodes.new("CompositorNodeRLayers")
    glare = tree.nodes.new("CompositorNodeGlare")
    glare.name = "LD_Glare"
    for attr, val in (("glare_type", "FOG_GLOW"), ("quality", "HIGH"), ("threshold", 1.2), ("size", 7), ("mix", -0.6)):
        if hasattr(glare, attr):
            try:
                setattr(glare, attr, val)
            except (TypeError, ValueError):
                pass
    for key, val in (("Threshold", 2.0), ("Strength", 0.15), ("Size", 0.3)):
        if key in glare.inputs:
            glare.inputs[key].default_value = val
    out = next((n for n in tree.nodes if n.type in ("COMPOSITE", "GROUP_OUTPUT")), None)
    if out is None:
        out = tree.nodes.new("NodeGroupOutput") if hasattr(tree, "interface") else tree.nodes.new("CompositorNodeComposite")
        if hasattr(tree, "interface") and not tree.interface.items_tree:
            tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    tree.links.new(rl.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], out.inputs[0])

def _softboxes():
    """Large emissive cards that only show in reflections: they give the polished brass and the
    acrylic cover the broad white highlights of the reference."""
    coll = _coll()
    for name, loc, size, rot, strength in (("LD_SoftboxTop", (0, -0.9, 3.2), (4.5, 1.2), (0, 0, 0), 1.2),
                                           ("LD_SoftboxFront", (0, -4.0, 1.1), (5.0, 0.22), (math.radians(80), 0, 0), 3.0),
                                           ("LD_SoftboxBack", (0, 2.6, 2.0), (5.0, 1.0), (math.radians(-60), 0, 0), 1.0)):
        ob = bpy.data.objects.get(name)
        if not ob:
            import bmesh
            me = bpy.data.meshes.new(name)
            bm = bmesh.new()
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new(name, me)
            coll.objects.link(ob)
            mat = bpy.data.materials.new(name)
            mat.use_nodes = True
            pr = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            pr.inputs["Base Color"].default_value = (0, 0, 0, 1)
            pr.inputs["Emission Color"].default_value = (1, 1, 1, 1)
            pr.inputs["Emission Strength"].default_value = strength
            me.materials.append(mat)
        ob.location = loc
        ob.scale = (size[0], size[1], 1)
        ob.rotation_euler = rot
        ob.visible_camera = False
        ob.visible_shadow = False

GAME_RES = (1920, 760)     # deck px, from 230 px above the table box to below the shaft
CONCEPT_RES = (1536, 1024)
OTHER_RES = (1280, 720)

def _use(cam):
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = {"LD_GameCam": GAME_RES, "LD_ConceptCam": CONCEPT_RES}.get(cam.name, OTHER_RES)
    sc.render.resolution_percentage = 100

STILLS = [
    ("01-rest-game", 12, "game"), ("02-rest-hero", 12, "hero"), ("03-left-off-game", 50, "game"),
    ("04-both-off-game", 84, "game"), ("05-left-socket-90-hero", 146, "hero"),
    ("06-centre-socket-90-game", 182, "game"), ("07-all-180-hero", 236, "hero"),
    ("08-tilt-plus10-side", 306, "side"), ("09-tilt-minus10-side", 354, "side"),
    ("10-tilt-plus10-game", 306, "game"), ("11-tilt-while-flipping-hero", 371, "hero"),
    ("12-intact-close", 400, "close"), ("13-loose-close", 424, "close"), ("14-screw-out-close", 431, "close"),
    ("15-clip-off-close", 440, "close"), ("16-clip-off-game", 440, "game"), ("17-holes-left-close", 470, "close"),
    ("18-restored-close", 505, "close"), ("19-underside", 306, "under"),
    ("20-concept-view", 12, "concept"),
]

def ld_render_stills(out_dir, only=None):
    cams = ld_studio()
    os.makedirs(out_dir, exist_ok=True)
    sc = bpy.context.scene
    paths = []
    for name, frame, cam in STILLS:
        if only and name not in only:
            continue
        sc.frame_set(frame)
        _use(cams[cam])
        # The side view looks past the right wing, which would hide the table's side profile.
        hidden = [o for o in bpy.data.objects if cam == "side" and o.name.startswith("LD_Right")]
        for o in hidden:
            o.hide_render = True
        # The concept image sits on a mid-grey studio floor; match it for the side-by-side check.
        bg = sc.world.node_tree.nodes["Background"].inputs[0]
        keep = tuple(bg.default_value)
        if cam == "concept":
            bg.default_value = (0.20, 0.20, 0.21, 1)
        sc.render.filepath = os.path.join(out_dir, name + ".png")
        bpy.ops.render.render(write_still=True)
        bg.default_value = keep
        for o in hidden:
            o.hide_render = False
        paths.append(sc.render.filepath)
    return paths

def ld_render_frames(out_dir, cam_key, start=None, end=None):
    cams = ld_studio()
    sc = bpy.context.scene
    _use(cams[cam_key])
    os.makedirs(out_dir, exist_ok=True)
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = os.path.join(out_dir, "f")
    if start is not None:
        sc.frame_start = start
    if end is not None:
        sc.frame_end = end
    bpy.ops.render.render(animation=True)
    return out_dir
