# Makes the white characters in web/public/blobs/ (shown by components/Blob.js).
#   pip install bpy scikit-image      (bpy is Blender as a Python package, free)
#   python web/art/blobs.py
# Every body is one mathematical shape, so there are no seams or lumps.
# To add a character: add its shape to SHAPES and its shoulder to SHOULDERS.
import math, sys
from pathlib import Path
import bpy, numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from skimage.measure import marching_cubes

OUT = Path(__file__).resolve().parent.parent / "public" / "blobs"
SIZE, SAMPLES = 400, 96

# ---- shapes: distance formulas, joined softly ------------------------------
def ball(p, c, r):  # an ellipsoid
    c, r = np.array(c), np.array(r); q = p - c
    k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def cone(p, a, b, ra, rb):  # a stick that gets thinner, with round ends
    a, b = np.array(a), np.array(b); ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def box(p, c, half, r):  # a box with very round edges
    q = np.abs(p - np.array(c)) - (np.array(half) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - r
def join(a, b, k):  # soft union: k is how soft
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)
def feet(p, d, w=0.19):
    for s in (-1, 1): d = join(d, ball(p, (s * w, -0.06, 0.09), (0.145, 0.17, 0.085)), 0.1)
    return d

SHAPES = {
    # Gemini means twins: two small ears that match
    "gemini": lambda p: feet(p, join(join(ball(p, (0, 0, 0.58), (0.46, 0.4, 0.5)), ball(p, (0, 0, 0.8), (0.39, 0.35, 0.4)), 0.2), join(ball(p, (-0.27, 0, 1.13), (0.12, 0.1, 0.13)), ball(p, (0.27, 0, 1.13), (0.12, 0.1, 0.13)), 0.01), 0.09)),
    # GPT: a round head on a round body
    "gpt": lambda p: feet(p, join(ball(p, (0, 0, 0.47), (0.43, 0.38, 0.4)), ball(p, (0, 0, 1.06), (0.36, 0.34, 0.34)), 0.09)),
    # Claude: low and wide, calm
    "claude": lambda p: feet(p, join(ball(p, (0, 0, 0.56), (0.56, 0.45, 0.46)), ball(p, (0, 0, 0.76), (0.47, 0.4, 0.42)), 0.2), 0.23),
    # Groq: a drop, leaning into its own speed
    "groq": lambda p: feet(p, join(ball(p, (0, 0, 0.54), (0.45, 0.4, 0.45)), cone(p, (0.02, 0, 0.72), (0.17, 0, 1.31), 0.35, 0.07), 0.34)),
    # Any other model: the plain one
    "other": lambda p: feet(p, box(p, (0, 0, 0.72), (0.41, 0.36, 0.61), 0.3)),
}
EYES = {"gemini": 0.84, "gpt": 1.08, "claude": 0.82, "groq": 0.8, "other": 0.95}
SHOULDERS = {"gemini": (0.36, 0.7), "gpt": (0.33, 0.66), "claude": (0.45, 0.7), "groq": (0.35, 0.68), "other": (0.33, 0.74)}

def solid(f, mat, lo=(-0.8, -0.65, -0.06), hi=(0.8, 0.6, 1.6), step=0.0125):
    axes = [np.arange(a, b, step) for a, b in zip(lo, hi)]
    d = f(np.stack(np.meshgrid(*axes, indexing="ij"), -1))
    v, faces, _, _ = marching_cubes(d, 0, spacing=(step,) * 3)
    m = bpy.data.meshes.new("m"); m.from_pydata((v + np.array(lo)).tolist(), [], faces[:, ::-1].tolist()); m.update()
    m.polygons.foreach_set("use_smooth", [True] * len(m.polygons)); m.materials.append(mat)
    o = bpy.data.objects.new("o", m); bpy.context.collection.objects.link(o)
    s = o.modifiers.new("s", "SMOOTH"); s.factor = 0.5; s.iterations = 6
    return o

def material(rgb, rough, soft=0.0):
    m = bpy.data.materials.new("m"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Subsurface Weight"].default_value = soft; b.inputs["Subsurface Radius"].default_value = (0.06, 0.055, 0.05)
    return m

def eyes(body, z, asleep, mat):
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg)
    hit = lambda x, zz: ev.ray_cast(Vector((x, -3, zz)), Vector((0, 1, 0)))[1:3]
    out = []
    for s in (-1, 1):
        x = s * 0.115; loc, nor = hit(x, z)
        if asleep:
            c = bpy.data.curves.new("e", "CURVE"); c.dimensions = "3D"; c.bevel_depth = 0.0125; c.bevel_resolution = 6; c.use_fill_caps = True
            sp = c.splines.new("POLY"); n = 20; sp.points.add(n)
            for i in range(n + 1):
                t = -1 + 2 * i / n; q = hit(x + t * 0.05, z - 0.03 * math.sqrt(max(0, 1 - t * t)))[0]; sp.points[i].co = (q.x, q.y - 0.002, q.z, 1)
            o = bpy.data.objects.new("e", c); c.materials.append(mat); bpy.context.collection.objects.link(o)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, location=loc); o = bpy.context.object
            o.scale = (0.036, 0.014, 0.05); o.rotation_euler = nor.to_track_quat("-Y", "Z").to_euler(); bpy.ops.object.shade_smooth(); o.data.materials.append(mat)
        out.append(o)
    return out

def light(loc, size, power, shiny=False):
    l = bpy.data.lights.new("l", "AREA"); l.size = size; l.energy = power
    o = bpy.data.objects.new("l", l); o.location = loc; o.rotation_euler = (Vector((0, 0, 0.7)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.visible_glossy = shiny; bpy.context.collection.objects.link(o)

def draw(name, part):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.samples = SAMPLES; s.cycles.use_denoising = True; s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.93, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.3
    white, black = material((0.86, 0.86, 0.855), 0.42, 0.25), material((0.006, 0.006, 0.007), 0.16)
    body = solid(SHAPES[name], white); bpy.context.view_layer.update()
    parts = {"body": [body] + eyes(body, EYES[name], part == "off", black)}
    sx, sz = SHOULDERS[name]
    for side, key in ((-1, "left"), (1, "right")):  # the arms sit behind the body, so no joint shows
        a = math.radians(24); end = (side * (sx + 0.34 * math.sin(a)), 0.1, sz - 0.34 * math.cos(a))
        parts[key] = [solid(lambda p: cone(p, (side * sx, 0.12, sz), end, 0.085, 0.118), white)]
    root = bpy.data.objects.new("r", None); bpy.context.collection.objects.link(root)
    for group in parts.values():
        for o in group: o.parent = root
    root.rotation_euler.z = math.radians(-4)
    show = {"ok": "body", "off": "body"}.get(part, part)
    for key, group in parts.items():
        for o in group:
            o.hide_render = key != show
    light((-2.2, -2.4, 3.6), 2.8, 168, True); light((2.6, -2.4, 0.6), 3.2, 24); light((0.8, 2.6, 3.0), 2.0, 40)
    c = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", c); bpy.context.collection.objects.link(cam); cam.location = (0, -11, 1.5)
    cam.rotation_euler = (Vector((0, 0, 0.72)) - cam.location).to_track_quat("-Z", "Y").to_euler(); c.lens = 100; c.sensor_width = 1.78 / 11.03 * 100; s.camera = cam
    r = s.render; r.resolution_x = r.resolution_y = SIZE; r.film_transparent = True; r.image_settings.file_format = "WEBP"; r.image_settings.color_mode = "RGBA"; r.image_settings.quality = 90
    r.filepath = str(OUT / f"{name}-{part}.webp"); bpy.context.view_layer.update(); bpy.ops.render.render(write_still=True)
    spot = lambda v: [round(k * 100, 1) for k in (lambda q: (q.x, 1 - q.y))(world_to_camera_view(s, cam, root.matrix_world @ Vector(v)))]
    return spot((-sx, 0.12, sz)) + spot((sx, 0.12, sz)) + spot((0, 0, 0))

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name in SHAPES:
        spots = [draw(name, part) for part in ("ok", "off", "left", "right")][0]
        print(name, "shoulders", spots[:4], "feet", spots[4:])
