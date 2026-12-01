"""Render the selected F outline with a machined gold bezel in Blender 5."""

import argparse
import math
import shutil
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon


# F from the After Effects review, in its 640 × 640 design coordinates.
OUTLINE = (
    (116, 225), (320, 118), (389, 158), (375, 194), (357, 415),
    (435, 394), (462, 438), (432, 488), (148, 488), (118, 448),
    (232, 420), (247, 238), (149, 275),
)


# Inward offset, depth, and material of the strip ending at each profile ring.
SIDEWALL_PROFILE = (
    (0.045, -0.56, 0), (0.002, -0.51, 1), (0.0, -0.44, 2),
    (0.0, -0.42, 3), (0.0, -0.34, 2), (0.0, -0.055, 0),
    (0.005, -0.018, 1),
)

FRONT_PROFILES = {
    "v2": (
        (0.034, 0.029, 1), (0.063, 0.044, 2), (0.086, 0.034, 3),
        (0.104, -0.006, 3), (0.137, -0.008, 3), (0.150, 0.009, 2),
        (0.159, 0.004, 3), (0.168, 0.008, 3), (0.183, 0.047, 1),
        (0.199, 0.103, 1), (0.215, 0.129, 2), (0.229, 0.135, 4),
    ),
    "v3": (
        (0.013, 0.013, 1), (0.022, 0.022, 2), (0.030, 0.016, 3),
        (0.038, -0.002, 3), (0.051, -0.004, 3), (0.056, 0.007, 2),
        (0.059, 0.004, 3), (0.063, 0.007, 3), (0.070, 0.024, 1),
        (0.077, 0.046, 1), (0.084, 0.060, 2), (0.091, 0.064, 4),
    ),
}


def metal(name, color, roughness, relief=0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = 1.0
    shader.inputs["Roughness"].default_value = roughness
    if relief:
        coordinates = tree.nodes.new("ShaderNodeTexCoord")
        broad = tree.nodes.new("ShaderNodeTexNoise")
        broad.label = "Planished reflection"
        broad.inputs["Scale"].default_value = 2.8
        broad.inputs["Detail"].default_value = 2.2
        broad.inputs["Roughness"].default_value = 0.54
        tree.links.new(coordinates.outputs["Object"], broad.inputs["Vector"])
        variation = tree.nodes.new("ShaderNodeMapRange")
        variation.inputs["To Min"].default_value = roughness - 0.05
        variation.inputs["To Max"].default_value = roughness + 0.07
        tree.links.new(broad.outputs["Fac"], variation.inputs["Value"])
        tree.links.new(variation.outputs["Result"], shader.inputs["Roughness"])
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.43
        bump.inputs["Distance"].default_value = relief
        tree.links.new(broad.outputs["Fac"], bump.inputs["Height"])
        tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


def inset_points(outline, distance):
    """Intersect adjacent offset edges of a counterclockwise polygon."""
    result = []
    for index, point in enumerate(outline):
        before = (point - outline[index - 1]).normalized()
        after = (outline[(index + 1) % len(outline)] - point).normalized()
        normal_before = Vector((-before.y, before.x))
        normal_after = Vector((-after.y, after.x))
        miter = (normal_before + normal_after).normalized()
        result.append(point + miter * (distance / miter.dot(normal_before)))
    return result


def build_glyph(version):
    profile = SIDEWALL_PROFILE + FRONT_PROFILES[version]
    materials = (
        metal("01 · Cast gold sidewall", (0.78, 0.27, 0.030), 0.22, 0.026),
        metal("02 · Cut gold chamfer", (1.0, 0.49, 0.075), 0.16, 0.012),
        metal("03 · Polished gold fillet", (1.0, 0.66, 0.19), 0.115),
        metal("04 · Burnished dark groove", (0.058, 0.016, 0.006), 0.34),
        metal("05 · Planished gold face", (0.99, 0.49, 0.065), 0.22, 0.026),
    )
    outline = [Vector(((x - 300) / 100, (315 - y) / 100)) for x, y in reversed(OUTLINE)]
    count = len(outline)
    vertices = []
    faces = []
    material_indices = []
    for ring, (inset, depth, material) in enumerate(profile):
        shear = max(0, -depth) / 0.56
        points = inset_points(outline, inset)
        vertices.extend((p.x + 0.23 * shear, p.y - 0.27 * shear, depth) for p in points)
        if ring:
            lower = (ring - 1) * count
            upper = ring * count
            for i in range(count):
                j = (i + 1) % count
                faces.append((lower + i, lower + j, upper + j, upper + i))
                material_indices.append(material)

    for start, reverse, material in ((0, True, 0), (len(vertices) - count, False, 4)):
        cap = [Vector(vertex) for vertex in vertices[start:start + count]]
        for triangle in tessellate_polygon([cap]):
            indices = tuple(start + index for index in triangle)
            faces.append(indices[::-1] if reverse else indices)
            material_indices.append(material)

    mesh = bpy.data.meshes.new("F outline · gold profile")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if mesh.validate():
        raise ValueError("The bezel mesh contains an invalid face")
    topology = bmesh.new()
    topology.from_mesh(mesh)
    consistent = all(edge.is_manifold and edge.is_contiguous for edge in topology.edges)
    topology.free()
    if not consistent:
        raise ValueError("The cap crosses an inset edge. Reduce the width of the bezel.")
    glyph = bpy.data.objects.new("Gold 1 · F", mesh)
    bpy.context.collection.objects.link(glyph)
    for material in materials:
        mesh.materials.append(material)
    for polygon, material in zip(mesh.polygons, material_indices):
        polygon.material_index = material
    return glyph


def aim_at(obj, focus):
    backward = (obj.location - Vector(focus)).normalized()
    right = Vector((0, 1, 0)).cross(backward).normalized()
    up = backward.cross(right)
    obj.rotation_euler = Matrix((right, up, backward)).transposed().to_euler()


def softbox(name, position, focus, dimensions, energy, color, roll=0.0):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = dimensions
    data.energy = energy
    data.color = color
    light = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(light)
    light.location = position
    aim_at(light, focus)
    light.rotation_euler.rotate_axis("Z", math.radians(roll))
    return light


def setup_scene(samples, size, version):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    # Keep the same edge coverage when the mirrored light changes between frames.
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_animated_seed = False
    scene.cycles.max_bounces = 5
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for device_type in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = device_type
            prefs.refresh_devices()
        except (TypeError, RuntimeError):
            continue
        if any(device.type == device_type for device in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == device_type
            scene.cycles.device = "GPU"
            break

    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = 24
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.exposure = -0.43

    world = bpy.data.worlds.new("Dark studio")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.19, 0.13, 0.075, 1)
    background.inputs["Strength"].default_value = 0.48
    scene.world = world

    camera_data = bpy.data.cameras.new("Review framing")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 5.75
    camera = bpy.data.objects.new("Review framing", camera_data)
    bpy.context.collection.objects.link(camera)
    aim = Vector((0.015, -0.12, -0.10))
    camera.location = aim + Vector((1.4, -1.65, 12))
    aim_at(camera, aim)
    scene.camera = camera

    softbox("Warm key · upper shoulder", (-1.22, 1.28, 1.85), (-0.50, 1.1, 0),
            (2.05, 1.22), 118, (1.0, 0.90, 0.72), 27)
    softbox("Champagne strip · face and base", (-0.48, -0.66, 1.7), (0, -1.0, 0),
            (2.92, 0.47), 75, (1.0, 0.95, 0.81), 33)
    softbox("Amber fill · lower face", (0.57, -1.96, 1.86), (0, -1.5, 0),
            (2.75, 0.88), 84, (1.0, 0.60, 0.22), 13)
    softbox("Amber kicker · extrusion", (1.3, -3.6, -0.7), (0.55, -1.0, -0.28),
            (3.6, 0.55), 295, (1.0, 0.57, 0.24), -14)
    softbox("Pale rim · right edge", (3.36, 0.52, 0.6), (0.7, -0.2, -0.15),
            (0.51, 3.95), 410, (1.0, 0.88, 0.64), -15)
    softbox("Rim fill · left edge", (-3.67, -0.2, 0.26), (-0.6, 0.1, -0.27),
            (0.82, 3.1), 155, (1.0, 0.67, 0.38), 18)
    softbox("Top edge · gold bounce", (0.30, 3.66, -0.43), (0.1, 0.8, -0.28),
            (3.00, 0.87), 260, (1.0, 0.73, 0.40), -8)
    softbox("Rim highlight · shoulder and spine", (-1.96, 2.52, 1.24), (0.0, 0.9, 0),
            (2.45, 0.32), 82, (1.0, 0.83, 0.51), -7)

    sweep = softbox("Moving reflection", (-3.6, 0.52, 1.18), (0, 0, 0),
                    (0.40, 4.8), 0, (1.0, 0.96, 0.84), -26)
    for frame, x, power in ((1, -3.6, 0), (4, -3.6, 0), (7, -1.65, 62),
                            (13, 0.12, 94), (19, 2.70, 60), (22, 3.85, 0), (24, 3.85, 0)):
        sweep.location.x = x
        sweep.data.energy = power
        sweep.keyframe_insert(data_path="location", frame=frame)
        sweep.data.keyframe_insert(data_path="energy", frame=frame)

    glyph = build_glyph(version)
    bpy.context.view_layer.objects.active = glyph
    glyph.select_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
    scene.frame_set(1)
    return scene


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--version", default="v3", choices=FRONT_PROFILES)
    parser.add_argument("--size", type=int, default=960)
    parser.add_argument("--samples", type=int, default=96)
    parser.add_argument("--motion", action="store_true")
    parser.add_argument("--blend", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    scene = setup_scene(args.samples, args.size, args.version)
    scene.render.filepath = str(output / f"slot-digit-1-f.{args.version}.png")
    if args.blend:
        blend = args.blend.resolve()
        blend.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    bpy.ops.render.render(write_still=True)
    if args.motion:
        motion = output / "render"
        motion.mkdir(exist_ok=True)
        scene.render.filepath = str(motion) + "/"
        scene.render.resolution_percentage = 75
        bpy.ops.render.render(animation=True)
        # All of these frames have zero sweep energy. Reuse the neutral render
        # so GPU denoising cannot introduce a pixel change at the loop seam.
        for frame in (2, 3, 4, 22, 23, 24):
            shutil.copyfile(motion / "0001.png", motion / f"{frame:04d}.png")


if __name__ == "__main__":
    main()
