"""Profile Genius — hero sculpture, built procedurally in Blender.
Run: blender --background --python blender/build_hero.py
Outputs: models/hero-pg.glb, models/hero-pg-poster.png/.webp, blender/profilegenius-hero.blend
"""
import bpy
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(ROOT, "models"), exist_ok=True)

# ---------- reset scene ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def set_input(node, names, value):
    for n in names:
        if n in node.inputs:
            node.inputs[n].default_value = value
            return True
    return False


def material(name, color, metallic=0.0, roughness=0.25, coat=0.0, coat_rough=0.08, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_input(bsdf, ["Base Color"], (*color, 1.0))
    set_input(bsdf, ["Metallic"], metallic)
    set_input(bsdf, ["Roughness"], roughness)
    set_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
    set_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_rough)
    if emission:
        set_input(bsdf, ["Emission Color", "Emission"], (*emission, 1.0))
        set_input(bsdf, ["Emission Strength"], emission_strength)
    return mat


INK = material("PG Ink Gloss", (0.012, 0.012, 0.010), metallic=0.92, roughness=0.16, coat=0.8)
LIME = material("PG Lime", (0.0, 0.644, 0.144), metallic=0.05, roughness=0.16, coat=1.0, emission=(0.0, 0.644, 0.144), emission_strength=0.06)
LIME_SOFT = material("PG Lime Soft", (0.0, 0.60, 0.13), metallic=0.05, roughness=0.28, coat=0.8)
ORANGE = material("PG Orange", (1.0, 0.102, 0.014), metallic=0.08, roughness=0.18, coat=1.0)
CREAM = material("PG Cream", (0.839, 0.814, 0.759), metallic=0.03, roughness=0.32, coat=0.5)
LINE_INK = material("PG Line Ink", (0.03, 0.03, 0.028), metallic=0.4, roughness=0.35)
LINE_LIME = material("PG Line Lime", (0.0, 0.55, 0.24), metallic=0.2, roughness=0.3)


def shade(obj, angle=35):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    try:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(angle))
    except Exception:
        try:
            bpy.ops.object.shade_smooth()
        except Exception:
            pass
    obj.select_set(False)


def smooth_all(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def make_tile(name, size, depth, mat, bevel=0.24):
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name
    obj.scale = (size, size, depth)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = min(bevel, depth * 0.45, size * 0.2)
    mod.segments = 10
    mod.limit_method = "NONE"
    mod.harden_normals = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    smooth_all(obj)
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    obj.data.materials.append(mat)
    return obj


def make_text(name, body, mat, font_path, size=1.0, extrude=0.07, bevel=0.018, spacing=1.0):
    font = bpy.data.fonts.load(font_path) if font_path and os.path.exists(font_path) else None
    curve = bpy.data.curves.new(name + "Curve", type="FONT")
    curve.body = body
    if font:
        curve.font = font
    curve.size = size
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 4
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.space_character = spacing
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    smooth_all(obj)
    obj.data.materials.append(mat)
    obj.select_set(False)
    return obj


def add_sphere(name, radius, mat, loc=(0, 0, 0), segments=48, rings=28):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=segments, ring_count=rings, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def add_ring(name, major, minor, mat, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=160, minor_segments=10, location=loc, rotation=rot)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


# Root empty
root = bpy.data.objects.new("HeroSculpture", None)
bpy.context.collection.objects.link(root)

FONT_BLACK = r"C:\Windows\Fonts\ariblk.ttf"
FONT_SEMI = r"C:\Windows\Fonts\seguisb.ttf"

# --- Back tiles ---
tile_back = make_tile("TileBackInk", 2.05, 0.2, LINE_INK, bevel=0.22)
tile_back.location = (0.95, 1.15, -1.05)
tile_back.rotation_euler = (math.radians(12), math.radians(22), math.radians(14))
root_child = [tile_back]

tile_lime = make_tile("TileLime", 2.15, 0.22, LIME_SOFT, bevel=0.24)
tile_lime.location = (-1.35, 1.05, -0.62)
tile_lime.rotation_euler = (math.radians(8), math.radians(20), math.radians(24))
root_child.append(tile_lime)

tile_cream = make_tile("TileCream", 2.2, 0.2, CREAM, bevel=0.24)
tile_cream.location = (1.35, -1.02, -0.72)
tile_cream.rotation_euler = (math.radians(-6), math.radians(-18), math.radians(-17))
root_child.append(tile_cream)

# --- Main tile + monogram ---
main_rig = bpy.data.objects.new("TileMainRig", None)
bpy.context.collection.objects.link(main_rig)
main_rig.location = (-0.05, 0.02, 0.18)
main_rig.rotation_euler = (math.radians(9), math.radians(-19), math.radians(-5))

tile_main = make_tile("TileMain", 2.7, 0.38, INK, bevel=0.34)
tile_main.parent = main_rig
tile_main.location = (0, 0, 0)
root_child.append(main_rig)

# Slight inner face plate for extra sheen ring
face_plate = make_tile("TileMainFace", 2.42, 0.07, INK, bevel=0.26)
face_plate.parent = main_rig
face_plate.location = (0, 0, 0.19)

text_pg = make_text("TextPG", "PG", LIME, FONT_BLACK, size=1.44, extrude=0.075, bevel=0.022, spacing=0.94)
text_pg.parent = main_rig
text_pg.location = (0.01, 0.02, 0.245)

text_sub = make_text("TextSub", "STUDIO", CREAM, FONT_SEMI, size=0.22, extrude=0.025, bevel=0.006, spacing=1.3)
text_sub.parent = main_rig
text_sub.location = (0.02, -0.84, 0.235)

# --- Orbiting spheres ---
orb_lime = add_sphere("OrbLime", 0.46, LIME, (1.92, 0.72, 1.05))
orb_orange = add_sphere("OrbOrange", 0.22, ORANGE, (-1.72, -1.25, 1.18))
orb_cream = add_sphere("OrbCream", 0.15, CREAM, (0.75, 1.86, 0.72))
root_child += [orb_lime, orb_orange, orb_cream]

# Small orange bead on the tile corner for asymmetry (part of tile)
bead = add_sphere("BeadOrange", 0.11, ORANGE, (1.12, -1.18, 0.52))
root_child.append(bead)

# --- Orbital rings ---
ring_a = add_ring("RingA", 2.3, 0.012, LINE_INK, loc=(-0.05, 0.05, -0.7), rot=(math.radians(68), math.radians(12), math.radians(20)))
ring_b = add_ring("RingB", 2.62, 0.010, LINE_LIME, loc=(-0.05, 0.05, -0.85), rot=(math.radians(102), math.radians(-18), math.radians(-28)))
root_child += [ring_a, ring_b]

for ob in root_child:
    ob.parent = root

# ---------- Camera ----------
cam_data = bpy.data.cameras.new("Camera")
cam_data.lens = 62
cam = bpy.data.objects.new("Camera", cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (0.45, -0.35, 10.6)
scene.camera = cam

# Track camera to origin
target = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(target)
target.location = (0.0, 0.05, 0.0)
con = cam.constraints.new("TRACK_TO")
con.target = target
con.track_axis = "TRACK_NEGATIVE_Z"
con.up_axis = "UP_Y"


def area_light(name, loc, energy, color, size, size_y=None, target_obj=None):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.color = color
    if size_y:
        data.shape = "RECTANGLE"
        data.size = size
        data.size_y = size_y
    else:
        data.size = size
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    c = ob.constraints.new("TRACK_TO")
    c.target = target_obj or target
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    return ob


area_light("KeyLight", (4.2, 4.6, 7.0), 700, (1.0, 0.97, 0.92), 6.0)
area_light("FillLight", (-5.0, 1.0, 5.0), 200, (0.9, 0.95, 1.0), 6.0)
area_light("TopStrip", (0.0, 5.5, 3.0), 300, (1.0, 1.0, 1.0), 7.0, 1.2)
area_light("RimLime", (4.5, -2.5, 2.0), 240, (0.05, 0.95, 0.45), 4.0)
area_light("RimOrange", (-4.5, -3.0, 2.2), 170, (1.0, 0.32, 0.1), 3.5)

# World
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.9, 0.88, 0.84, 1.0)
bg.inputs[1].default_value = 0.45

# ---------- Render settings ----------
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 72
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = 2048
scene.render.resolution_y = 2048
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"
scene.render.image_settings.compression = 60
try:
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
except Exception:
    pass

# Keep glossy blacks readable
scene.view_settings.exposure = 0.0

# ---------- Export GLB ----------
bpy.ops.object.select_all(action="DESELECT")
glb_path = os.path.join(ROOT, "models", "hero-pg.glb")
try:
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    print("GLB exported:", glb_path, os.path.getsize(glb_path), "bytes")
except Exception as e:
    print("GLB export failed:", e)
    sys.exit(2)

# ---------- Save .blend ----------
blend_path = os.path.join(ROOT, "blender", "profilegenius-hero.blend")
try:
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("Saved blend:", blend_path)
except Exception as e:
    print("Blend save failed:", e)

# ---------- Render poster ----------
png_path = os.path.join(ROOT, "models", "hero-pg-poster.png")
scene.render.filepath = png_path
bpy.ops.render.render(write_still=True)
print("Rendered:", png_path, os.path.getsize(png_path), "bytes")

# ---------- Convert to WebP (lighter poster) ----------
try:
    webp_path = os.path.join(ROOT, "models", "hero-pg-poster.webp")
    img = bpy.data.images.load(png_path)
    img.filepath_raw = webp_path
    img.file_format = "WEBP"
    img.save()
    print("WebP:", webp_path, os.path.getsize(webp_path) if os.path.exists(webp_path) else "missing")
except Exception as e:
    print("WebP convert failed:", e)
print("DONE")
