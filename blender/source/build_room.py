"""Builds the room (Phase 1 and 2) from blender/reference/room_blockout_reference.svg.

Run inside Blender through the MCP server:
    ns = {}
    exec(compile(open(path).read(), path, "exec"), ns)
    ns["build"](with_lamp=True)

The scene is rebuilt from scratch in a new "room" scene, lit with temporary lights,
baked to one atlas per version, then switched to unlit materials. Nothing but the
baked result is exported. Blender axes: +X right, +Y back wall, +Z up, in meters.

Night uses the same atlas, not a second one. The color is the day bake. The alpha says how
strongly the lamp lights each spot at night, and src/scene/night.ts turns that into the glow.
"""

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

# Positions from the layout SVG.
ROOM_X, ROOM_Y, ROOM_Z = 2.0, 1.8, 2.6
WINDOW = (0.75, 1.95, 0.95, 2.05)  # x0, x1, z0, z1
DESK_X = -0.38  # moves the desk and everything that goes with it
DESK = Vector((DESK_X, 1.40, 0.0))
DESK_W, DESK_D, DESK_H = 1.4, 0.7, 0.74
LAPTOP = Vector((DESK_X, 1.40, DESK_H))
LAMP = Vector((DESK_X - 0.52, 1.57, DESK_H))
BED = Vector((1.53, 0.78, 0.0))  # floor center
BED_W, BED_L = 0.90, 1.98
# Tall bookshelf on the floor against the left wall, its front facing +X (into the room).
# It stops in front of the wardrobe, so the left wardrobe door clears it when opened wide.
SHELF_W, SHELF_D, SHELF_H, BOARD = 0.58, 0.28, 1.85, 0.024  # W runs along Y, D along X
SHELF = Vector((-ROOM_X + SHELF_D / 2 + 0.002, 0.22, 0.0))  # floor center, 0.76 m in front of the wardrobe
SHELF_BOARDS = (0.06, 0.42, 0.78, 1.14, 1.50)  # board bottoms; books stand on the 3rd and 4th
# Picture frame on the back wall above the desk, where the wall shelf used to be.
FRAME = Vector((DESK_X, ROOM_Y - 0.012, 1.56))  # center
FRAME_W, FRAME_H = 0.66, 0.48
GUITAR = Vector((0.70, 1.48, 0.0))  # at the wall, halfway between the desk and the bed
CHAIR = Vector((DESK_X, 0.86, 0.0))  # centered on the laptop and square to the desk
WARDROBE = Vector((-1.52, 1.52, 0.0))  # floor center
# The shelf and the wardrobe are modeled at the spots above, then moved. Both stand side by side
# against the left wall, facing into the room (2026-12-25), so the desk can leave the guitar more room.
SHELF_AT, SHELF_ROT = Vector((-1.858, 1.15, 0.0)), 0
WARDROBE_AT, WARDROBE_ROT = Vector((-1.735, 0.10, 0.0)), 90
WARDROBE_W, WARDROBE_D, WARDROBE_H = 0.84, 0.50, 1.95
SKETCHBOOK = Vector((DESK_X + 0.42, 1.30, DESK_H))
CURRENTLY = Vector((SHELF.x + 0.01, 0.05, 1.50 + 0.024))  # lying flat on the 5th board, front end
CHARACTER = Vector((-0.97, 0.50, 0.0))  # exported separately, see character.blend
CAMERA_FOV = 60

# Lights whose name starts with this are used only for the night pass.
NIGHT = "bake_night"
# Alpha = LAMP_FLOOR + (1 - LAMP_FLOOR) * sqrt(lamp light / day light / LAMP_MAX). Keep in step with night.ts.
# The floor keeps the color intact in browsers that premultiply alpha.
LAMP_FLOOR, LAMP_MAX = 0.3, 2.0

PALETTE = {
    "wall": "#a9c2b4",
    "cream": "#f3ead9",
    "floor_a": "#94694a",
    "floor_b": "#8d6346",
    "wood": "#d9a066",
    "wood_dark": "#b87f49",
    "navy": "#2c3547",
    "navy_light": "#465168",
    "screen": "#16202f",
    "mustard": "#eeb33c",
    "red": "#c23a3c",
    "guitar": "#cf7f3a",
    "bulb": "#fff0c4",
    "sky": "#a8d8ef",
    # Clothes in the wardrobe, matching the character outfits.
    "suit": "#23262e",
    "white": "#f6f3ec",
    "denim": "#3f5f8c",
    "teal": "#2e5a63",
    "tan": "#c79a68",
    "leaf": "#6f9a6a",
    # The laptop. The screen colors are those of the desktop in src/index.css.
    "silver": "#a6aab0",
    "trackpad": "#989da4",
    "key_well": "#34373d",
    "keys": "#15171b",
    "glass": "#0b0c0e",
    "os_bar": "#e9f0f2",
    "os_sky": "#a9d4ea",
    "os_sun": "#f6c451",
    "os_far": "#9cc3a0",
    "os_near": "#6f9f7d",
    "os_dock": "#b4cdbb",
    "os_note": "#f4cf6b",
    "os_grey": "#d6dbe0",
    "os_cat": "#e39a4c",
}


def linear(hex_color):
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels] + [1.0]


def paint(name, glow=0.0):
    """A temporary bake material. Every one of these is replaced after the bake."""
    key = f"bake_{name}_{glow}"
    mat = bpy.data.materials.get(key)
    if mat:
        return mat
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = linear(PALETTE[name])
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    bsdf.inputs["Emission Color"].default_value = linear(PALETTE[name])
    bsdf.inputs["Emission Strength"].default_value = glow
    return mat


class Builder:
    """Collects parts into one mesh object."""

    def __init__(self, name, collection):
        self.name, self.collection = name, collection
        self.bm = bmesh.new()
        self.materials = []

    def _slot(self, mat):
        if mat not in self.materials:
            self.materials.append(mat)
        return self.materials.index(mat)

    def _add(self, part, mat, matrix=None, smooth=False):
        if matrix is not None:
            part.transform(matrix)
        slot = self._slot(mat)
        for face in part.faces:
            face.material_index = slot
            face.smooth = smooth
        mesh = bpy.data.meshes.new("part")
        part.to_mesh(mesh)
        part.free()
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)

    def quad(self, points, mat):
        part = bmesh.new()
        part.faces.new([part.verts.new(p) for p in points])
        self._add(part, mat)

    def box(self, center, size, mat, bevel=0.0, segments=2, matrix=None):
        part = bmesh.new()
        bmesh.ops.create_cube(part, size=1.0)
        part.transform(Matrix.Diagonal((*size, 1.0)))
        if bevel > 0 and segments > 0:
            bmesh.ops.bevel(
                part, geom=part.edges[:], offset=bevel, segments=segments, profile=0.5, affect="EDGES"
            )
        placed = Matrix.Translation(center)
        self._add(part, mat, matrix @ placed if matrix else placed)

    def tube(self, start, end, radius_a, radius_b, mat, sides, capped=True):
        start, end = Vector(start), Vector(end)
        axis = end - start
        part = bmesh.new()
        bmesh.ops.create_cone(
            part, cap_ends=capped, segments=sides, radius1=radius_a, radius2=radius_b, depth=axis.length
        )
        turn = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        self._add(part, mat, Matrix.Translation((start + end) / 2) @ turn, smooth=True)

    def ball(self, center, radius, mat, sides):
        part = bmesh.new()
        bmesh.ops.create_uvsphere(part, u_segments=sides, v_segments=max(4, sides // 2), radius=radius)
        self._add(part, mat, Matrix.Translation(center), smooth=True)

    def finish(self, origin=(0, 0, 0)):
        bmesh.ops.translate(self.bm, verts=self.bm.verts[:], vec=-Vector(origin))
        loose = [v for v in self.bm.verts if not v.link_faces]
        bmesh.ops.delete(self.bm, geom=loose, context="VERTS")
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.validate()
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = origin
        self.collection.objects.link(obj)
        return obj


def make_shell(col, suffix, lod):
    b = Builder("room_shell" + suffix, col)
    x, y, z = ROOM_X, ROOM_Y, ROOM_Z
    wall, cream = paint("wall"), paint("cream")
    x0, x1, z0, z1 = WINDOW

    # Floorboards run toward the back wall, in two close wood tones.
    boards = 12 if lod else 24
    width = 2 * x / boards
    for i in range(boards):
        left = -x + i * width
        tone = paint("floor_a" if i % 2 else "floor_b")
        b.quad([(left, -y, 0), (left + width, -y, 0), (left + width, y, 0), (left, y, 0)], tone)

    b.quad([(-x, y, z), (x, y, z), (x, -y, z), (-x, -y, z)], cream)
    b.quad([(-x, -y, 0), (-x, y, 0), (-x, y, z), (-x, -y, z)], wall)
    b.quad([(x, y, 0), (x, -y, 0), (x, -y, z), (x, y, z)], wall)
    b.quad([(x, -y, 0), (-x, -y, 0), (-x, -y, z), (x, -y, z)], wall)
    # Back wall in four pieces around the window opening.
    for ax, bx, az, bz in ((-x, x0, 0, z), (x1, x, 0, z), (x0, x1, 0, z0), (x0, x1, z1, z)):
        b.quad([(ax, y, az), (bx, y, az), (bx, y, bz), (ax, y, bz)], wall)

    # Window recess, frame, cross bars, and sill.
    d = 0.10
    b.quad([(x0, y, z0), (x1, y, z0), (x1, y + d, z0), (x0, y + d, z0)], cream)
    b.quad([(x0, y + d, z1), (x1, y + d, z1), (x1, y, z1), (x0, y, z1)], cream)
    b.quad([(x0, y, z0), (x0, y + d, z0), (x0, y + d, z1), (x0, y, z1)], cream)
    b.quad([(x1, y + d, z0), (x1, y, z0), (x1, y, z1), (x1, y + d, z1)], cream)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    seg = 0 if lod else 1
    f = 0.05
    for px, pz, sx, sz in (
        (x0 - f / 2 + 0.01, cz, f, z1 - z0 + 2 * f),
        (x1 + f / 2 - 0.01, cz, f, z1 - z0 + 2 * f),
        (cx, z1 + f / 2 - 0.01, x1 - x0, f),
    ):
        b.box((px, y - 0.012, pz), (sx, 0.03, sz), cream, 0.006, seg)
    b.box((cx, y + 0.06, cz), (0.035, 0.03, z1 - z0), cream, 0.005, seg)
    b.box((cx, y + 0.062, cz + 0.12), (x1 - x0, 0.022, 0.035), cream, 0.005, seg)
    b.box((cx, y - 0.04, z0 - 0.015), (x1 - x0 + 0.1, 0.12, 0.035), cream, 0.008, seg)

    # Skirting boards.
    h, t = 0.09, 0.018
    b.box((0, y - t / 2, h / 2), (2 * x, t, h), cream, 0.005, seg)
    b.box((-x + t / 2, 0, h / 2), (t, 2 * y, h), cream, 0.005, seg)
    b.box((x - t / 2, 0, h / 2), (t, 2 * y, h), cream, 0.005, seg)
    return b.finish()


def make_sky(col, suffix):
    b = Builder("window_sky" + suffix, col)
    x0, x1, z0, z1 = WINDOW
    y = ROOM_Y + 0.10
    b.quad([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], paint("sky", 1.0))
    return b.finish(((x0 + x1) / 2, y, z0))


def make_desk(col, suffix, lod):
    b = Builder("desk" + suffix, col)
    wood, dark = paint("wood"), paint("wood_dark")
    seg = 1 if lod else 3
    top = 0.04
    under = DESK_H - top
    b.box(DESK + Vector((0, 0, DESK_H - top / 2)), (DESK_W, DESK_D, top), wood, 0.012, seg)

    sides = 8 if lod else 16
    for sx, sy in ((-1, -1), (-1, 1)):
        px, py = sx * (DESK_W / 2 - 0.07), sy * (DESK_D / 2 - 0.07)
        b.tube(DESK + Vector((px * 1.04, py * 1.06, 0)), DESK + Vector((px, py, under)), 0.018, 0.028, dark, sides)

    # Drawer unit on the right doubles as the other pair of legs.
    cw, cd, ch = 0.38, DESK_D - 0.08, under - 0.06
    cx = DESK_W / 2 - cw / 2 - 0.03
    b.box(DESK + Vector((cx, 0, 0.06 + ch / 2)), (cw, cd, ch), dark, 0.008, seg)
    for sy in (-1, 1):
        b.box(DESK + Vector((cx, sy * (cd / 2 - 0.05), 0.03)), (cw - 0.06, 0.04, 0.06), dark, 0.004, 1)
    gap, rows = 0.014, 3
    face_h = (ch - gap * (rows + 1)) / rows
    for row in range(rows):
        z = 0.06 + gap + face_h / 2 + row * (face_h + gap)
        front = -cd / 2 - 0.006
        b.box(DESK + Vector((cx, front, z)), (cw - 0.03, 0.018, face_h), wood, 0.006, seg)
        b.ball(DESK + Vector((cx, front - 0.02, z)), 0.013, paint("red"), 6 if lod else 12)

    # Back rail ties the legs to the drawer unit.
    b.box(DESK + Vector((-0.17, DESK_D / 2 - 0.07, under - 0.09)), (0.94, 0.02, 0.14), dark, 0.004, seg)
    return b.finish(DESK)


def curve(a, b, c, d, steps):
    """Points along a cubic curve, without the last one."""
    for i in range(steps):
        t = i / steps
        yield tuple(
            (1 - t) ** 3 * p + 3 * (1 - t) ** 2 * t * q + 3 * (1 - t) * t * t * r + t ** 3 * s
            for p, q, r, s in zip(a, b, c, d)
        )


def make_laptop(col, suffix, lod):
    """A slim silver laptop. No logo: the look is borrowed, the brand is not."""
    b = Builder("laptop" + suffix, col)
    silver = paint("silver")
    seg = 1 if lod else 3
    w, d, t = 0.36, 0.25, 0.016
    b.box(LAPTOP + Vector((0, -0.02, t / 2 + 0.002)), (w, d, t), silver, 0.005, seg)
    b.box(LAPTOP + Vector((0, 0.015, t + 0.0025)), (w - 0.05, 0.11, 0.002), paint("key_well"))
    b.box(LAPTOP + Vector((0, -0.095, t + 0.0025)), (0.125, 0.07, 0.0015), paint("trackpad"))

    def key(x, y, width):
        z = t + 0.0045
        corners = ((-width / 2, -0.0085), (width / 2, -0.0085), (width / 2, 0.0085), (-width / 2, 0.0085))
        b.quad([LAPTOP + Vector((x + i, y + j, z)) for i, j in corners], paint("keys"))

    if not lod:
        pitch = 0.0232
        for row in range(4):
            for i in range(13):
                key((i - 6) * pitch, 0.057 - row * 0.021, 0.0198)
        for i in (0, 1, 2, 3, 9, 10, 11, 12):
            key((i - 6) * pitch, 0.057 - 4 * 0.021, 0.0198)
        key(0, 0.057 - 4 * 0.021, 5 * pitch - 0.0034)

    # Lid leans back 15 degrees from vertical, hinged at the rear edge of the base.
    hinge = LAPTOP + Vector((0, d / 2 - 0.022, t + 0.002))
    lid = Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(-15), 4, "X")
    h = 0.24
    b.box((0, 0.005, h / 2), (w, 0.011, h), silver, 0.004, seg, lid)
    b.box((0, -0.0025, h / 2), (w - 0.02, 0.002, h - 0.02), paint("glass"), matrix=lid)

    # The desktop of src/components/scenes/LaptopScreen.tsx in flat shapes, drawn on a 160 by 100 grid
    # like its wallpaper.
    left, right, bottom, top = -0.1655, 0.1655, 0.0145, 0.2255

    def shape(points, layer, color):
        y = -0.0035 - 0.0008 * layer
        spots = [(left + u / 160 * (right - left), y, top - v / 100 * (top - bottom)) for u, v in points]
        b.quad([lid @ Vector(s) for s in spots], paint(color))

    def block(u0, v0, u1, v1, layer, color):
        shape([(u0, v1), (u1, v1), (u1, v0), (u0, v0)], layer, color)

    n = 3 if lod else 7
    far = [*curve((0, 66), (24, 50), (44, 52), (68, 64), n), *curve((68, 64), (92, 76), (120, 70), (160, 52), n), (160, 52)]
    near = [*curve((0, 84), (34, 66), (62, 70), (92, 80), n), *curve((92, 80), (122, 90), (138, 86), (160, 76), n), (160, 76)]
    sides = 10 if lod else 20
    turn = 2 * math.pi / sides
    block(0, 0, 160, 100, 1, "os_sky")
    shape([(121 + 9 * math.cos(i * turn), 32 - 9 * math.sin(i * turn)) for i in range(sides)], 2, "os_sun")
    shape([(0, 100), (160, 100), *reversed(far)], 2, "os_far")
    shape([(0, 100), (160, 100), *reversed(near)], 3, "os_near")
    block(0, 0, 160, 6, 2, "os_bar")
    block(53, 83, 107, 97, 4, "os_dock")
    for i, color in enumerate(("os_bar", "os_note", "os_grey", "os_cat")):
        block(56 + i * 12.5, 85, 66.5 + i * 12.5, 95, 5, color)
    return b.finish(LAPTOP)


def make_bed(col, suffix, lod):
    b = Builder("bed" + suffix, col)
    wood, cream, navy, light = paint("wood_dark"), paint("cream"), paint("navy"), paint("navy_light")
    seg = 1 if lod else 3
    w, l = BED_W, BED_L
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(BED + Vector((sx * (w / 2 - 0.05), sy * (l / 2 - 0.06), 0.06)), (0.06, 0.06, 0.12), wood, 0.006, 1)
    b.box(BED + Vector((0, 0, 0.18)), (w, l, 0.13), wood, 0.014, seg)
    b.box(BED + Vector((0, l / 2 - 0.02, 0.45)), (w, 0.045, 0.62), wood, 0.018, seg)
    b.box(BED + Vector((0, -0.02, 0.33)), (w - 0.05, l - 0.08, 0.19), cream, 0.045, seg)
    # Blanket over the lower two thirds, with a lighter folded edge.
    b.box(BED + Vector((0, -0.30, 0.345)), (w - 0.02, 1.366, 0.20), navy, 0.05, seg)
    b.box(BED + Vector((0, 0.33, 0.36)), (w - 0.012, 0.17, 0.19), light, 0.045, seg)

    # Pillow: a ball pushed toward a rounded rectangle.
    part = bmesh.new()
    u, v = (10, 6) if lod else (24, 12)
    bmesh.ops.create_uvsphere(part, u_segments=u, v_segments=v, radius=1.0)
    for vert in part.verts:
        x, y, z = vert.co
        vert.co = (
            math.copysign(abs(x) ** 0.55, x) * 0.30,
            math.copysign(abs(y) ** 0.55, y) * 0.17,
            math.copysign(abs(z) ** 0.9, z) * 0.065,
        )
    turn = Matrix.Translation(BED + Vector((0, 0.72, 0.475))) @ Matrix.Rotation(math.radians(12), 4, "X")
    b._add(part, cream, turn, smooth=True)
    return b.finish(BED)


def make_sleep_cover(col, suffix, lod):
    """The blanket raised over a lying body, from the chest to past the feet. The site hides it
    until the character sleeps."""
    b = Builder("sleep_cover" + suffix, col)
    navy, light = paint("navy"), paint("navy_light")
    nx, ny = (8, 8) if lod else (14, 16)
    half, top, end, low = 0.42, 1.10, -0.12, 0.44
    ridge = ((0.0, 0.23), (0.25, 0.25), (0.45, 0.21), (0.75, 0.16), (0.90, 0.21), (0.96, 0.15), (1.0, 0.0))

    def height(u, v):
        for (v0, h0), (v1, h1) in zip(ridge, ridge[1:]):
            if v <= v1:
                k = (v - v0) / (v1 - v0)
                k = k * k * (3 - 2 * k)
                return (h0 + (h1 - h0) * k) * (1 - abs(u) ** 5)
        return 0.0

    part, rows = bmesh.new(), []
    for j in range(ny + 1):
        v = j / ny
        rows.append([
            part.verts.new((BED.x + u * half, top + (end - top) * v, low + height(u, v)))
            for u in (-1 + 2 * i / nx for i in range(nx + 1))
        ])
    for j in range(ny):
        for i in range(nx):
            part.faces.new((rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]))
    # Close the end at the chest, so nobody looks in under it.
    floor = [part.verts.new((v.co.x, v.co.y, low)) for v in rows[0]]
    for i in range(nx):
        part.faces.new((floor[i], rows[0][i], rows[0][i + 1], floor[i + 1]))
    part.normal_update()
    b._add(part, navy, smooth=True)
    for face in b.bm.faces:
        if face.calc_center_median().y > top - 0.16:
            face.material_index = b._slot(light)
    return b.finish(BED)


def place(objects, old, new, degrees):
    """Turns finished objects about the vertical axis and moves them, keeping clean transforms."""
    turn = Matrix.Rotation(math.radians(degrees), 4, "Z")
    for obj in objects:
        obj.data.transform(turn)
        obj.location = turn @ obj.location if obj.parent else new + turn @ (obj.location - old)


def make_bookshelf(col, suffix, lod):
    """Tall floor bookshelf on the left wall. Books are instanced on the site, so none are baked in.

    The lower boards hold storage boxes and the top holds a small plant, so it never looks empty.
    """
    b = Builder("bookshelf" + suffix, col)
    wood, dark = paint("wood"), paint("wood_dark")
    seg = 1 if lod else 2
    w, d, h, t = SHELF_W, SHELF_D, SHELF_H, 0.022
    front = SHELF.x + d / 2
    # Sides, back, top, and a plinth.
    for side in (-1, 1):
        b.box(SHELF + Vector((0, side * (w / 2 - t / 2), h / 2)), (d, t, h), dark, 0.004, seg)
    b.box(SHELF + Vector((-d / 2 + 0.006, 0, h / 2)), (0.012, w - 2 * t, h), wood)
    b.box(SHELF + Vector((0, 0, h - t / 2)), (d + 0.01, w + 0.01, t), dark, 0.004, seg)
    b.box(SHELF + Vector((0.004, 0, 0.03)), (d - 0.008, w - 2 * t, 0.06), dark)
    for z in SHELF_BOARDS:
        b.box(SHELF + Vector((0, 0, z + BOARD / 2)), (d - 0.012, w - 2 * t, BOARD), wood, 0.003, seg)
    inner = w - 2 * t
    # Storage boxes on the two lowest boards.
    for z, tones in ((SHELF_BOARDS[0] + BOARD, ("navy", "mustard")), (SHELF_BOARDS[1] + BOARD, ("cream", "navy_light"))):
        for i, tone in enumerate(tones):
            y = SHELF.y + (i - 0.5) * inner / 2
            b.box(Vector((front - 0.13, y, z + 0.13)), (0.22, inner / 2 - 0.02, 0.26), paint(tone), 0.006, 1)
            b.box(Vector((front - 0.018, y, z + 0.19)), (0.004, 0.07, 0.018), paint("wood_dark"))  # handle slot
    # A small plant on top.
    top = h + 0.002
    pot = Vector((SHELF.x + 0.02, SHELF.y + 0.12, top))
    b.tube(pot, pot + Vector((0, 0, 0.12)), 0.055, 0.07, paint("red"), 8 if lod else 12)
    for i, (dx, dy, dz, r) in enumerate(((0, 0, 0.17, 0.07), (0.04, 0.04, 0.21, 0.05), (-0.03, -0.04, 0.22, 0.05), (0.0, -0.01, 0.26, 0.045))):
        b.ball(pot + Vector((dx, dy, dz)), r, paint("leaf"), 6 if lod else 10)
    return b.finish(SHELF)


def make_picture_frame(col, suffix, lod):
    """A framed placeholder painting above the desk: sky, a sun, and two soft hills."""
    b = Builder("picture_frame" + suffix, col)
    w, h = FRAME_W, FRAME_H
    face = FRAME.y - 0.012  # front of the mat, toward the camera (-Y)
    frame_t, border = 0.022, 0.035
    for dz in (-1, 1):
        b.box(FRAME + Vector((0, -0.008, dz * (h / 2 - border / 2))), (w, frame_t, border), paint("wood_dark"), 0.004, 1)
    for dx in (-1, 1):
        b.box(FRAME + Vector((dx * (w / 2 - border / 2), -0.008, 0)), (border, frame_t, h - 2 * border), paint("wood_dark"), 0.004, 1)
    b.box(FRAME + Vector((0, 0, 0)), (w - 2 * border, 0.008, h - 2 * border), paint("cream"))  # mat
    pw, ph = w - 2 * border - 0.07, h - 2 * border - 0.07
    b.box(Vector((FRAME.x, face + 0.0035, FRAME.z)), (pw, 0.002, ph), paint("sky"))
    sun = Vector((FRAME.x + pw * 0.22, face + 0.001, FRAME.z + ph * 0.18))
    b.tube(sun + Vector((0, 0.001, 0)), sun - Vector((0, 0.002, 0)), 0.045, 0.045, paint("mustard"), 10 if lod else 20)
    for layer, (cx, cz, rx, rz, tone) in enumerate(((-0.12, -0.13, 0.26, 0.15, "wall"), (0.13, -0.16, 0.24, 0.12, "leaf"))):
        # The nearer hill sits a little in front, so the two never flicker into each other.
        depth = face - 0.002 - layer * 0.0015
        hill = Vector((FRAME.x + cx, depth, FRAME.z + cz))
        part = bmesh.new()
        segs = 8 if lod else 16
        verts = [part.verts.new((0, 0, 0))]
        for i in range(segs + 1):
            a = math.pi * i / segs
            x, z = -math.cos(a) * rx, math.sin(a) * rz
            x = max(-pw / 2 - cx, min(pw / 2 - cx, x))
            verts.append(part.verts.new((x, 0, z)))
        for i in range(1, segs + 1):
            part.faces.new((verts[0], verts[i + 1], verts[i]))
        b._add(part, paint(tone), Matrix.Translation(hill))
        left, right = max(cx - rx, -pw / 2), min(cx + rx, pw / 2)
        b.box(Vector((FRAME.x + (left + right) / 2, depth + 0.0005, FRAME.z - ph / 2 + (cz + ph / 2) / 2)), (right - left, 0.001, cz + ph / 2), paint(tone))
    return b.finish(FRAME)


def make_chair(col, suffix, lod):
    """Gaming chair, facing the desk (+Y). The seat is its own mesh, so the site can swivel it on
    the base. The back is lower than on a real one, so it does not hide the laptop."""
    black, dark, red, cream = paint("suit"), paint("navy"), paint("red"), paint("cream")
    soft = 1 if lod else 2  # bevel steps on the big cushions
    edge = 0 if lod else 1  # and on the small parts
    at = Matrix.Translation(CHAIR)

    base = Builder("chair_base" + suffix, col)
    sides = 6 if lod else 10
    if not lod:
        base.tube(CHAIR + Vector((0, 0, 0.055)), CHAIR + Vector((0, 0, 0.13)), 0.045, 0.036, dark, sides)
    base.tube(CHAIR + Vector((0, 0, 0.12)), CHAIR + Vector((0, 0, 0.385)), 0.024, 0.024, black, sides)
    for i in range(5):
        # One leg points at the desk, so the star is even from the front.
        spoke = at @ Matrix.Rotation(math.radians(90 + 72 * i), 4, "Z")
        base.box((0.14, 0, 0.082), (0.25, 0.042, 0.030), dark, matrix=spoke)
        base.box((0.255, 0, 0.034), (0.052, 0.040, 0.066), black, matrix=spoke)

    b = Builder("chair_seat" + suffix, col)
    b.box((0, 0.01, 0.415), (0.36, 0.42, 0.09), black, 0.022, soft, at)
    for sx in (-1, 1):
        b.box((sx * 0.200, 0.01, 0.428), (0.070, 0.41, 0.100), red, 0.018, edge, at)
        # Armrest: a post from under the seat and a pad.
        b.box((sx * 0.262, -0.03, 0.505), (0.026, 0.055, 0.225), dark, matrix=at)
        b.box((sx * 0.262, 0.0, 0.628), (0.062, 0.235, 0.026), black, 0.009, edge, at)

    # The back leans 7 degrees away from the desk.
    back = at @ Matrix.Translation((0, -0.205, 0.44)) @ Matrix.Rotation(math.radians(7), 4, "X")
    b.box((0, 0, 0.20), (0.31, 0.072, 0.42), black, 0.022, soft, back)
    b.box((0, -0.002, 0.465), (0.28, 0.062, 0.17), black, 0.022, edge or 1, back)
    for sx in (-1, 1):
        wing = back @ Matrix.Translation((sx * 0.178, 0.018, 0.235)) @ Matrix.Rotation(math.radians(sx * 14), 4, "Z")
        b.box((0, 0, 0), (0.074, 0.070, 0.33), red, 0.018, edge, wing)
        # Racing stripes up the back and over the headrest, on the side the camera sees.
        if not lod:
            b.box((sx * 0.055, -0.037, 0.20), (0.014, 0.003, 0.36), cream, matrix=back)
            b.box((sx * 0.055, -0.034, 0.478), (0.014, 0.003, 0.12), cream, matrix=back)
    return b.finish(CHAIR), base.finish(CHAIR)


def panel_door(width, height, depth, panels):
    """A door as one skin, centered on the origin and facing -Y. No hidden faces, which would bake black."""
    bm = bmesh.new()
    margin, raise_by, slope = 0.05, 0.012, 0.010
    xs = [-width / 2, -width / 2 + margin, width / 2 - margin, width / 2]
    zs = [-height / 2] + [height * (f - 0.5) for pair in panels for f in pair] + [height / 2]
    y = -depth / 2
    grid = [[bm.verts.new((x, y, z)) for x in xs] for z in zs]
    for row in range(len(zs) - 1):
        for i in range(3):
            a, b, c, d = grid[row][i], grid[row][i + 1], grid[row + 1][i + 1], grid[row + 1][i]
            if i == 1 and row % 2 == 1:
                x0, x1, z0, z1 = xs[1] + slope, xs[2] - slope, zs[row] + slope, zs[row + 1] - slope
                top = [bm.verts.new((x, y - raise_by, z)) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
                edge = [a, b, c, d]
                bm.faces.new(top)
                for k in range(4):
                    bm.faces.new((edge[k], edge[(k + 1) % 4], top[(k + 1) % 4], top[k]))
            else:
                bm.faces.new((a, b, c, d))
    rim = [grid[0][i] for i in range(4)] + [r[3] for r in grid[1:]] + [grid[-1][i] for i in (2, 1, 0)] + [r[0] for r in grid[-2:0:-1]]
    back = [bm.verts.new((v.co.x, depth / 2, v.co.z)) for v in rim]
    for k in range(len(rim)):
        n = (k + 1) % len(rim)
        bm.faces.new((rim[n], rim[k], back[k], back[n]))
    bm.faces.new(list(reversed(back)))
    return bm


def make_wardrobe_inside(b, lod):
    """What the open doors show: a back panel, a shelf of folded clothes, the outfits on a rail, and shoes.

    Plain boxes, no bevels, to stay inside the wardrobe budget. The phone version drops the
    hangers and shoes and keeps one folded piece per stack.
    """
    w, d, h, t = WARDROBE_W, WARDROBE_D, WARDROBE_H, 0.025
    inner = w - 2 * t
    at = lambda x, y, z: WARDROBE + Vector((x, y, z))
    sides = 6 if lod else 8
    b.box(at(0, d / 2 - 0.012, (0.10 + h) / 2), (inner, 0.012, h - 0.10), paint("wood"))

    # Top shelf with three stacks of folded clothes.
    shelf_z = 1.64
    b.box(at(0, 0.01, shelf_z), (inner, d - 0.05, 0.02), paint("cream"), 0.003, 1)
    for x, tones in ((-0.25, ("denim", "white", "suit")), (0.0, ("white", "suit")), (0.24, ("cream", "denim", "white"))):
        z = shelf_z + 0.01
        for i, tone in enumerate(tones[:1] if lod else tones):
            b.box(at(x + (i % 2) * 0.008, 0.02, z + 0.022), (0.21, 0.26, 0.044), paint(tone))
            z += 0.044

    # Rail and hanging clothes. Garments hang side-on, so the front shows a row of colors.
    rail_z = 1.53
    b.tube(at(-inner / 2, 0.03, rail_z), at(inner / 2, 0.03, rail_z), 0.011, 0.011, paint("mustard"), sides)
    hanging = (
        (-0.27, "suit", 0.80, 0.08),  # blazer
        (-0.14, "suit", 0.92, 0.05),  # suit trousers
        (0.00, "white", 0.70, 0.09),  # hoodie
        (0.13, "white", 0.62, 0.05),  # tee
        (0.26, "denim", 0.86, 0.05),  # jeans
    )
    for x, tone, length, thick in hanging:
        top = rail_z - 0.07
        if not lod:
            b.tube(at(x, 0.03, rail_z + 0.012), at(x, 0.03, top), 0.003, 0.003, paint("wood_dark"), 4, capped=False)
            b.box(at(x, 0.03, top - 0.006), (0.012, 0.36, 0.012), paint("wood_dark"))
        b.box(at(x, 0.03, top - 0.012 - length / 2), (thick, 0.34, length), paint(tone))

    # Shoes on the floor: dress shoes, tan sneakers, and white sneakers.
    for x, tone in () if lod else ((-0.27, "suit"), (-0.02, "tan"), (0.23, "white")):
        for dx in (-0.045, 0.045):
            b.box(at(x + dx, -0.02, 0.10 + t + 0.03), (0.075, 0.24, 0.06), paint(tone))


def make_wardrobe(col, suffix, lod):
    """Doors are separate, with origins on their outer edges, so the site can swing them open."""
    cream, wood = paint("cream"), paint("wood_dark")
    seg = 1 if lod else 2
    w, d, h, t = WARDROBE_W, WARDROBE_D, WARDROBE_H, 0.025
    base = 0.10
    front = -d / 2

    b = Builder("wardrobe_body" + suffix, col)
    for side in (-1, 1):
        b.box(WARDROBE + Vector((side * (w / 2 - t / 2), 0, (base + h) / 2)), (t, d, h - base), cream, 0.004, seg)
        for sy in (-1, 1):
            b.box(WARDROBE + Vector((side * (w / 2 - 0.05), sy * (d / 2 - 0.05), base / 2)), (0.05, 0.05, base), wood, 0.005, 1)
    b.box(WARDROBE + Vector((0, 0, base + t / 2)), (w - 2 * t, d, t), cream)
    b.box(WARDROBE + Vector((0, -0.005, h + 0.015)), (w + 0.04, d + 0.05, 0.035), wood, 0.008, seg)
    make_wardrobe_inside(b, lod)
    parts = [b.finish(WARDROBE)]

    gap = 0.004
    door_w, door_h = w / 2 - t - gap, h - base - t - 2 * gap
    z = base + t + gap + door_h / 2
    doors = {}
    for side, name in ((-1, "left"), (1, "right")):
        hinge = WARDROBE + Vector((side * (w / 2 - t), front + 0.011, 0))
        door = Builder(f"wardrobe_door_{name}" + suffix, col)
        center = hinge + Vector((-side * door_w / 2, 0, z))
        skin = panel_door(door_w, door_h, 0.022, ((0.05, 0.39), (0.46, 0.95)))
        door._add(skin, cream, Matrix.Translation(center))
        doors[name] = door.finish(hinge)
        parts.append(doors[name])

    # A pull on each door, parented so it follows the swing. There is room behind the bar for the
    # character's fingers, and between the two bars for both hands. Keep in step with BAR in
    # src/scene/openWardrobe.ts: 0.058 out from the hinge, 0.325 along the door.
    sides = 6 if lod else 10
    for side, name in ((-1, "left"), (1, "right")):
        grip = WARDROBE + Vector((side * (w / 2 - t - 0.325), front + 0.011 - 0.058, 1.02))
        handle = Builder(f"wardrobe_handle_{name}" + suffix, col)
        handle.tube(grip + Vector((0, 0, -0.075)), grip + Vector((0, 0, 0.075)), 0.009, 0.009, paint("mustard"), sides)
        for dz in (-0.055, 0.055):
            handle.tube(grip + Vector((0, 0.045, dz)), grip + Vector((0, 0, dz)), 0.006, 0.006, paint("mustard"), sides)
        pull = handle.finish(grip)
        pull.parent = doors[name]
        pull.location = grip - doors[name].location
        parts.append(pull)
    return parts


def make_desk_items(col, suffix, lod):
    seg = 1 if lod else 2
    # Sketchbook, turned a little, with a page edge, an elastic band, and a pencil on top.
    turn = Matrix.Translation(SKETCHBOOK) @ Matrix.Rotation(math.radians(-14), 4, "Z")
    b = Builder("sketchbook" + suffix, col)
    w, l = 0.17, 0.23
    b.box((0, 0, 0.002), (w, l, 0.004), paint("red"), matrix=turn)
    b.box((-0.002, 0, 0.011), (w - 0.008, l - 0.010, 0.014), paint("cream"), matrix=turn)
    b.box((0, 0, 0.020), (w, l, 0.004), paint("red"), 0.0015, seg, turn)
    b.box((w / 2 - 0.022, 0, 0.0226), (0.008, l + 0.001, 0.0012), paint("navy"), matrix=turn)
    b.box((-0.02, 0.045, 0.0226), (0.075, 0.045, 0.0012), paint("cream"), matrix=turn)
    start, end = turn @ Vector((-0.055, -0.075, 0.026)), turn @ Vector((0.045, -0.035, 0.026))
    tip = end + (end - start).normalized() * 0.014
    b.tube(start, end, 0.0038, 0.0038, paint("mustard"), 6)
    b.tube(end, tip, 0.0038, 0.0006, paint("cream"), 6)
    sketchbook = b.finish(SKETCHBOOK)

    # "Reading now": three books lying flat on the free end of the lower shelf.
    n = Builder("currently_stack" + suffix, col)
    height = 0.0
    for width, depth, thick, tone, angle in (
        (0.205, 0.140, 0.030, "navy", 2), (0.190, 0.135, 0.024, "red", -4), (0.170, 0.125, 0.028, "mustard", 6),
    ):
        m = Matrix.Translation(CURRENTLY + Vector((0, -0.01, height))) @ Matrix.Rotation(math.radians(angle), 4, "Z")
        n.box((0, 0, thick / 2), (width, depth, thick), paint(tone), 0.002, seg, m)
        # Page edge on the short side.
        n.box((width / 2 - 0.001, 0, thick / 2), (0.004, depth - 0.012, thick - 0.008), paint("cream"), matrix=m)
        height += thick
    return [sketchbook, n.finish(CURRENTLY)]


def smooth_outline(points, steps):
    """Closed Catmull-Rom curve through the given 2D points."""
    result, n = [], len(points)
    for i in range(n):
        p0, p1, p2, p3 = (Vector(points[(i + k) % n]) for k in (-1, 0, 1, 2))
        for step in range(steps):
            t = step / steps
            result.append(
                0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3)
            )
    return result


# The acoustic guitar, in its own frame: X across, Z along the neck, the front faces -Y, the origin
# at the bottom of the body. The size and shape of an OM (the owner's choice, 2026-12-26): a body 0.381 m
# wide below, 0.286 m above, 0.241 m at the waist, 0.492 m long and 0.105 m deep, 0.645 m string length,
# and the neck joining at the 14th fret. No brand name or logo.
GUITAR_SIZE = 1.0  # SIZE in src/scene/playGuitar.ts
GUITAR_LEAN = -6  # degrees, back against the stand
GUITAR_DEPTH = 0.050  # half the body
GUITAR_HOLE = Vector((0.0, 0.352))
GUITAR_SADDLE, GUITAR_NUT = 0.203, 0.848
# Right half of the outline, bottom to top: (x, z).
GUITAR_HALF = [
    (0.0, 0.0), (0.082, 0.006), (0.148, 0.036), (0.185, 0.092), (0.1905, 0.146), (0.1705, 0.208), (0.1375, 0.258),
    (0.1205, 0.303), (0.1265, 0.350), (0.1425, 0.402), (0.137, 0.446), (0.103, 0.479), (0.050, 0.491), (0.0, 0.492),
]


def grain(name, light, dark, across=70.0, along=3.0, burst=None):
    """Wood for the guitar: streaks along the neck. `burst` darkens the rim, from the "edge" attribute."""
    mat = bpy.data.materials.get("bake_" + name)
    if mat:
        return mat
    PALETTE.setdefault(name, light)
    mat = paint(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    where = nodes.new("ShaderNodeTexCoord")
    turn = nodes.new("ShaderNodeMapping")
    turn.inputs["Rotation"].default_value = (math.radians(-GUITAR_LEAN), 0, 0)
    stretch = nodes.new("ShaderNodeMapping")
    stretch.inputs["Scale"].default_value = (across, across, along)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.0
    noise.inputs["Detail"].default_value = 3.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.32, linear(dark)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.62, linear(light)
    links.new(where.outputs["Object"], turn.inputs["Vector"])
    links.new(turn.outputs["Vector"], stretch.inputs["Vector"])
    links.new(stretch.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs[0], ramp.inputs["Fac"])
    color = ramp.outputs["Color"]
    if burst:
        edge = nodes.new("ShaderNodeAttribute")
        edge.attribute_name = "edge"
        fade = nodes.new("ShaderNodeMapRange")
        fade.interpolation_type = "SMOOTHSTEP"
        fade.inputs["From Min"].default_value, fade.inputs["From Max"].default_value = 0.0, 0.062
        fade.inputs["To Min"].default_value, fade.inputs["To Max"].default_value = 0.9, 0.0
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        rgba = [s for s in mix.inputs if s.type == "RGBA"]
        links.new(edge.outputs["Fac"], fade.inputs["Value"])
        links.new(fade.outputs["Result"], mix.inputs[0])
        links.new(color, rgba[0])
        rgba[1].default_value = linear(burst)
        color = next(s for s in mix.outputs if s.type == "RGBA")
    links.new(color, bsdf.inputs["Base Color"])
    return mat


def make_guitar_stand(col, suffix, lod):
    navy = paint("navy")
    sides = 6 if lod else 10
    st = Builder("guitar_stand" + suffix, col)
    joint = GUITAR + Vector((0, 0.10, 0.40))
    for side in (-1, 1):
        st.tube(GUITAR + Vector((side * 0.16, 0.065, 0.0)), joint, 0.009, 0.009, navy, sides)
        st.tube(GUITAR + Vector((side * 0.085, 0.07, 0.085)), GUITAR + Vector((side * 0.085, -0.075, 0.085)), 0.009, 0.009, navy, sides)
        st.ball(GUITAR + Vector((side * 0.085, -0.078, 0.09)), 0.015, paint("red"), sides)
    st.tube(GUITAR + Vector((-0.145, 0.07, 0.085)), GUITAR + Vector((0.145, 0.07, 0.085)), 0.008, 0.008, navy, sides)
    st.tube(GUITAR + Vector((0, 0.27, 0.0)), joint, 0.009, 0.009, navy, sides)
    return st.finish(GUITAR)


def make_guitar(col, suffix, lod):
    """Returns the stand and the guitar apart: the character lifts the guitar off its stand."""
    stand = make_guitar_stand(col, suffix, lod)
    top = grain("guitar_top", "#e6bd80", "#d6a562", 95, 2.5)  # plain spruce, no sunburst
    side_wood = grain("guitar_side", "#7a3d22", "#5b2a17", 45, 3)
    neck_wood = grain("guitar_neck", "#8a5030", "#6f3d24", 60, 3)
    ebony = grain("guitar_ebony", "#3a2a24", "#291d1a", 80, 4)
    guard = grain("guitar_guard", "#5e2417", "#2b1210", 45, 38)
    for name, color in (("guitar_inside", "#3b2214"), ("guitar_steel", "#d5d2c8"), ("guitar_bronze", "#c79a5e"), ("guitar_bone", "#f1e6cf")):
        PALETTE.setdefault(name, color)
    inside, steel, bronze, bone = (paint("guitar_" + n) for n in ("inside", "steel", "bronze", "bone"))

    pivot = GUITAR + Vector((0, 0, 0.095))
    frame = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(GUITAR_LEAN), 4, "X")
    g = Builder("guitar_body" + suffix, col)
    d = GUITAR_DEPTH

    def loft(rings, mats, matrix=frame, smooth=False, caps=(True, True), closed=True):
        """Skins a list of rings. `mats` is one material, or one per band."""
        part = bmesh.new()
        rows = [[part.verts.new(p) for p in ring] for ring in rings]
        bands = []
        for i in range(len(rows) - 1):
            a, b, n = rows[i], rows[i + 1], len(rows[i])
            for k in range(n if closed else n - 1):
                bands.append((part.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])), i))
        last = len(rows) - 2
        if caps[0]:
            bands.append((part.faces.new(rows[0][::-1]), 0))
        if caps[1]:
            bands.append((part.faces.new(rows[-1]), last))
        bmesh.ops.recalc_face_normals(part, faces=part.faces[:])
        part.transform(matrix)
        many = mats if isinstance(mats, list) else [mats] * (last + 1)
        slots = [g._slot(m) for m in many]
        for face, band in bands:
            face.material_index, face.smooth = slots[band], smooth
        mesh = bpy.data.meshes.new("part")
        part.to_mesh(mesh)
        part.free()
        g.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)

    # Body: one closed skin, from inside the sound hole, over the top, around the sides, to the back.
    outline = smooth_outline(GUITAR_HALF + [(-x, z) for x, z in GUITAR_HALF[-2:0:-1]], 1 if lod else 2)
    count = len(outline)

    def rim(inset, y):
        points = []
        for i, p in enumerate(outline):
            along = (outline[(i + 1) % count] - outline[i - 1]).normalized()
            q = p + Vector((-along.y, along.x)) * inset  # the outline runs counterclockwise
            points.append((q.x, y, q.y))
        return points

    def circle(radius, y):
        points = []
        for p in outline:
            q = GUITAR_HOLE + (p - GUITAR_HOLE).normalized() * radius
            points.append((q.x, y, q.y))
        return points

    def between(t):
        return [tuple(Vector(a).lerp(Vector(b), t)) for a, b in zip(circle(0.0605, -d), rim(0.005, -d))]

    if lod:
        body = [
            (circle(0.066, 0.02), inside), (circle(0.047, -d), ebony), (circle(0.052, -d), bone), (circle(0.058, -d), top),
            (between(0.75), top), (rim(0.005, -d), bone), (rim(0.0, -d + 0.004), side_wood), (rim(0.0, d - 0.004), bone),
            (rim(0.006, d), side_wood), (rim(0.05, d + 0.004), side_wood),
        ]
    else:
        body = [
            (circle(0.070, 0.026), inside), (circle(0.050, -d + 0.003), top), (circle(0.048, -d), top),
            (circle(0.0505, -d), ebony), (circle(0.0525, -d), bone), (circle(0.0545, -d), ebony), (circle(0.0585, -d), bone),
            (circle(0.0605, -d), top), (between(0.55), top), (between(0.85), top), (rim(0.005, -d), bone),
            (rim(0.0015, -d), bone), (rim(0.0, -d + 0.0015), bone), (rim(0.0, -d + 0.006), side_wood),
            (rim(0.0, d - 0.006), bone), (rim(0.0, d - 0.0015), bone), (rim(0.005, d), side_wood), (rim(0.055, d + 0.005), side_wood),
        ]
    loft([ring for ring, _ in body], [mat for _, mat in body[:-1]])

    # Pickguard, on the treble side of the hole.
    arc = [math.radians(a) for a in ((28, -20, -72) if lod else (30, 8, -14, -36, -58, -78))]
    shape = [(GUITAR_HOLE.x + 0.0625 * math.cos(a), GUITAR_HOLE.y + 0.0625 * math.sin(a)) for a in arc]
    shape += [(0.034, 0.274), (0.058, 0.259), (0.080, 0.256), (0.095, 0.266), (0.101, 0.285), (0.099, 0.310), (0.091, 0.338), (0.078, 0.364)]
    loft([[(x, -d - 0.0014, z) for x, z in shape], [(x, -d, z) for x, z in shape]], guard, caps=(True, False))

    # Neck with a heel, half round behind and flat under the fingerboard.
    def width(z):
        return 0.0435 + (0.0575 - 0.0435) * (GUITAR_NUT - z) / (GUITAR_NUT - 0.406)

    steps = 5 if lod else 9
    sections = [(0.480, 0.086, 0.8), (0.502, 0.080, 0.8), (0.522, 0.048, 0.92), (0.550, 0.026, 1.0), (0.600, 0.0225, 1.0), (GUITAR_NUT, 0.0200, 1.0)]
    rings = []
    for z, deep, narrow in sections[:: 1]:
        turns = [math.pi * k / (steps - 1) for k in range(steps)]
        half = width(z) / 2
        rings.append([(half * math.cos(a) * (1 - (1 - narrow) * math.sin(a)), -d + deep * math.sin(a) ** 0.85, z) for a in turns])
    loft(rings, neck_wood, smooth=True)

    def plate(z0, z1, y0, y1, mat, trim=0.0):
        """A strip across the neck, following its taper. The hidden underside is left out."""
        a, b = width(z0) / 2 - trim, width(z1) / 2 - trim
        front = [(-a, y1, z0), (a, y1, z0), (b, y1, z1), (-b, y1, z1)]
        back = [(-a, y0, z0), (a, y0, z0), (b, y0, z1), (-b, y0, z1)]
        loft([front, back], mat, caps=(True, False))

    board = -d - 0.006
    plate(0.406, GUITAR_NUT - 0.003, -d, board, ebony)
    plate(GUITAR_NUT - 0.003, GUITAR_NUT + 0.002, -d, board - 0.003, bone)
    scale = GUITAR_NUT - GUITAR_SADDLE

    def fret(number):
        return GUITAR_NUT - scale * (1 - 2 ** (-number / 12))

    for number in (1, 3, 5, 7, 9, 12, 14) if lod else range(1, 20):
        z = fret(number)
        plate(z - 0.0009, z + 0.0009, board, board - 0.0012, steel, 0.0006)
    dots = [(3, 0), (5, 0), (7, 0), (9, 0), (12, -0.011), (12, 0.011), (15, 0)]
    for number, x in dots:
        z, r, n = (fret(number) + fret(number - 1)) / 2, 0.0032, 4 if lod else 8
        disc = [(x + r * math.cos(2 * math.pi * k / n), board - 0.0004, z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        loft([disc, [(px, board, pz) for px, _, pz in disc]], bone, caps=(True, False))

    # Headstock, leaning back: plain, with a square top and a dark face, and three tuners a side.
    head = frame @ Matrix.Translation((0, -d - 0.001, GUITAR_NUT)) @ Matrix.Rotation(math.radians(-13), 4, "X")
    crown = [(0.0215, 0.0), (0.0305, 0.024), (0.0365, 0.160)]
    crown = crown + [(-x, z) for x, z in crown[::-1]]
    middle = Vector((0.0, 0.085))
    smaller = [middle + (Vector(p) - middle) * 0.94 for p in crown]
    loft(
        [[(p.x, -0.0010, p.y) for p in smaller], [(x, 0.0008, z) for x, z in crown], [(x, 0.0145, z) for x, z in crown]],
        [ebony, neck_wood], head,
    )
    posts = {}
    for side in (-1, 1):
        for i, z in enumerate((0.046, 0.083, 0.120)):
            x = side * 0.0205
            posts[side, i] = head @ Vector((x, -0.0085, z))
            g.tube(head @ Vector((x, 0.0, z)), head @ Vector((x, -0.0115, z)), 0.0032, 0.0028, steel, 5 if lod else 7)
            if not lod:
                g.tube(head @ Vector((x, 0.0, z)), head @ Vector((x, -0.0026, z)), 0.0060, 0.0056, steel, 8)
            g.tube(head @ Vector((side * 0.030, 0.0085, z)), head @ Vector((side * 0.050, 0.0085, z)), 0.0022, 0.0022, steel, 4 if lod else 5)
            key = bmesh.new()
            bmesh.ops.create_uvsphere(key, u_segments=4 if lod else 8, v_segments=3 if lod else 5, radius=1.0)
            g._add(key, steel, head @ Matrix.Translation((side * 0.0555, 0.0085, z)) @ Matrix.Diagonal((0.0085, 0.0040, 0.0105, 1.0)), smooth=True)

    # Bridge with a saddle and string pins.
    belly = [(-0.076, 0.186), (-0.040, 0.183), (0.0, 0.172), (0.040, 0.183), (0.076, 0.186), (0.078, 0.200), (0.052, 0.211), (-0.052, 0.211), (-0.078, 0.200)]
    heart = Vector((0.0, 0.194))
    lifted = [heart + (Vector(p) - heart) * 0.95 for p in belly]
    loft([[(p.x, -d - 0.0075, p.y) for p in lifted], [(x, -d - 0.0055, z) for x, z in belly], [(x, -d, z) for x, z in belly]], ebony, caps=(True, False))
    g.box((0, -d - 0.0090, GUITAR_SADDLE), (0.074, 0.0050, 0.0030), bone, matrix=frame)

    # Strings, low E on the left as seen from the front, from the pins to the tuning posts.
    for i in range(6):
        spread = i / 5 - 0.5
        thick = 0.00105 - 0.00009 * i
        mat = bronze if i < 4 else steel
        pin = frame @ Vector((spread * 0.054, -d - 0.0070, 0.189))
        saddle = frame @ Vector((spread * 0.054, -d - 0.0120, GUITAR_SADDLE))
        nut = frame @ Vector((spread * 0.0350, board - 0.0036, GUITAR_NUT))
        post = posts[(-1, i) if i < 3 else (1, 5 - i)]
        for start, end in ((pin, saddle), (saddle, nut), (nut, post)):
            g.tube(start, end, thick, thick, mat, 3, capped=False)
        if not lod:
            g.ball(pin, 0.0030, bone, 5)

    g.bm.transform(Matrix.Translation(pivot) @ Matrix.Scale(GUITAR_SIZE, 4) @ Matrix.Translation(-pivot))
    body_mesh = g.finish(pivot)
    # How far each point of the top is from the rim, in meters, for the sunburst.
    back = frame.inverted() @ Matrix.Translation(pivot) @ Matrix.Scale(1 / GUITAR_SIZE, 4)
    edge = body_mesh.data.attributes.new("edge", "FLOAT", "POINT")
    for vertex in body_mesh.data.vertices:
        p = back @ vertex.co
        flat, best = Vector((p.x, p.z)), 1.0
        for i in range(count):
            a, b = outline[i - 1], outline[i]
            t = min(1.0, max(0.0, (flat - a).dot(b - a) / max((b - a).length_squared, 1e-12)))
            best = min(best, (flat - a - (b - a) * t).length)
        edge.data[vertex.index].value = best
    return [stand, body_mesh]


SHADE_TOP = LAMP + Vector((0.20, -0.10, 0.40))
SHADE_DIR = Vector((0.35, -0.30, -1.0)).normalized()


def make_lamp(col, suffix, lod):
    b = Builder("desk_lamp" + suffix, col)
    navy, red = paint("navy"), paint("red")
    sides = 10 if lod else 20
    b.tube(LAMP, LAMP + Vector((0, 0, 0.022)), 0.078, 0.070, navy, sides)
    elbow = LAMP + Vector((-0.06, 0.03, 0.27))
    b.tube(LAMP + Vector((0, 0, 0.02)), elbow, 0.008, 0.008, navy, 6 if lod else 10)
    b.ball(elbow, 0.016, red, 6 if lod else 12)
    b.tube(elbow, SHADE_TOP, 0.008, 0.008, navy, 6 if lod else 10)
    b.tube(SHADE_TOP - SHADE_DIR * 0.02, SHADE_TOP + SHADE_DIR * 0.03, 0.024, 0.030, navy, sides)
    lamp = b.finish(LAMP)

    # The shade is its own mesh so a later phase can tint its glow on its own.
    s = Builder("desk_lamp_shade" + suffix, col)
    rim = SHADE_TOP + SHADE_DIR * 0.15
    s.tube(SHADE_TOP + SHADE_DIR * 0.02, rim, 0.034, 0.100, paint("mustard", 0.12), sides, capped=False)
    # Inner wall, slightly smaller and facing inward.
    s.tube(rim, SHADE_TOP + SHADE_DIR * 0.024, 0.097, 0.031, paint("bulb", 0.9), sides, capped=False)
    s.bm.faces.ensure_lookup_table()
    bulb_slot = s.materials.index(paint("bulb", 0.9))
    bmesh.ops.reverse_faces(s.bm, faces=[f for f in s.bm.faces if f.material_index == bulb_slot])
    s.ball(SHADE_TOP + SHADE_DIR * 0.085, 0.032, paint("bulb", 1.0), 8 if lod else 14)
    shade = s.finish(LAMP)
    return [lamp, shade]


def add_light(scene, name, kind, location, energy, color, target=None, **settings):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    for key, value in settings.items():
        setattr(data, key, value)
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    if target is not None:
        obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.children["bake_only"].objects.link(obj)


def pack(size):
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=3.0 / size)
    bpy.ops.object.mode_set(mode="OBJECT")


def widen_slivers(objects, size, pixels=2.5):
    """Faces thinner than a pixel or two are missed by the bake and show as black lines, mostly on
    the small phone atlas. Stretches each one, across its length, to a width the bake can hit."""
    least, count = pixels / size, 0
    for obj in objects:
        uv = obj.data.uv_layers["UVMap"].data
        for poly in obj.data.polygons:
            # The guitar's top is one flat piece. Widening its long faces would cut it into wedges.
            if "guitar_top" in obj.data.materials[poly.material_index].name:
                continue
            loops = list(poly.loop_indices)
            points = [uv[i].uv.copy() for i in loops]
            edges = [points[i] - points[i - 1] for i in range(len(points))]
            along = max(edges, key=lambda e: e.length)
            along = along.normalized() if along.length > 1e-9 else Vector((1.0, 0.0))
            center = sum(points, Vector((0.0, 0.0))) / len(points)
            moved = False
            for axis in (along, Vector((-along.y, along.x))):
                spread = [(q - center).dot(axis) for q in points]
                width = max(spread) - min(spread)
                if 1e-9 < width < least * 0.98:
                    grow = least / width - 1
                    points = [q + axis * (d * grow) for q, d in zip(points, spread)]
                    moved = True
            if moved:
                count += 1
                for i, q in zip(loops, points):
                    uv[i].uv = q
    print("SLIVERS widened", count)
    return count


def count_black(objects, image):
    """Faces whose middle is black in the finished atlas, which means the bake missed them."""
    size = image.size[0]
    pixels = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    light = pixels.reshape(size, size, 4)[:, :, :3].max(axis=2)
    found = {}
    for obj in objects:
        uv = obj.data.uv_layers["UVMap"].data
        for poly in obj.data.polygons:
            middle = sum((uv[i].uv for i in poly.loop_indices), Vector((0.0, 0.0))) / len(poly.loop_indices)
            x, y = (min(size - 1, max(0, int(c * size))) for c in middle)
            if light[y, x] < 0.02:
                found[obj.name] = found.get(obj.name, 0) + 1
    print("BLACK faces", image.name, found)
    return found


def pad_thin_parts(obj):
    """Guitar strings, frets, and the inlaid edging are thinner than a pixel or two, so in place they bake
    smeared. Each is one plain color, so each face gets a small patch of its own instead."""
    uv = obj.data.uv_layers["UVMap"].data
    thin = [m.name.endswith(("steel", "bronze", "bone", "ebony")) for m in obj.data.materials]
    flat = whole = 0.0
    for poly in obj.data.polygons:
        points = [uv[i].uv for i in poly.loop_indices]
        flat += abs(sum(points[i - 1].cross(points[i]) for i in range(len(points)))) / 2
        whole += poly.area
    meter = math.sqrt(flat / whole)  # UV length of one meter
    for poly in obj.data.polygons:
        if not thin[poly.material_index] or len(poly.loop_indices) != 4:
            continue
        a, b, c = (obj.data.vertices[i].co for i in poly.vertices[:3])
        sides = [(a - b).length, (b - c).length]
        if min(sides) > 0.0065:
            continue
        w, h = (min(0.010, max(0.006, side)) * meter for side in sides)
        x = 50.0 + poly.index  # apart from the rest, so packing sees an island of its own
        for i, (u, v) in zip(poly.loop_indices, ((0, 0), (w, 0), (w, h), (0, h))):
            uv[i].uv = (x + u, v)


def unwrap(objects, size):
    """One shared atlas. Detail near the camera gets more pixels than unseen walls."""
    weight = {
        "laptop": 3.6, "desk_lamp": 2.6, "desk": 1.9, "bookshelf": 1.9, "bed": 1.3, "room_shell": 1.0,
        "guitar_body": 3.0, "guitar_stand": 1.3, "wardrobe_handle": 3.6, "wardrobe": 1.2, "chair": 1.7,
        "sleep_cover": 0.9, "sketchbook": 3.2, "currently_stack": 2.4, "picture_frame": 2.8,
    }
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.data.uv_layers.new(name="UVMap")
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objects:
        if obj.name.startswith("guitar_body"):
            pad_thin_parts(obj)
        factor = next(v for k, v in weight.items() if obj.name.startswith(k))
        uv = obj.data.uv_layers["UVMap"].data
        for poly in obj.data.polygons:
            scale = factor
            center = obj.matrix_world @ poly.center
            # The wall behind the camera and the ceiling are never on screen.
            if obj.name.startswith("room_shell") and (center.y < -1.79 or center.z > 2.59):
                scale = 0.25
            # The guitar has a close view of its own, so the grain of its top needs more pixels.
            if "guitar_top" in obj.data.materials[poly.material_index].name:
                scale = 4.6
            for loop in poly.loop_indices:
                uv[loop].uv *= scale
            # The narrow bevels around the door panels unwrap thinner than a pixel, so the bake
            # misses them and they show as black lines. Widen any such sliver to 8% of its length.
            if obj.name.startswith("wardrobe_door"):
                loops = list(poly.loop_indices)
                us = [uv[i].uv.x for i in loops]
                vs = [uv[i].uv.y for i in loops]
                width, height = max(us) - min(us), max(vs) - min(vs)
                cx, cy = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
                if 0 < width < 0.08 * height:
                    for i in loops:
                        uv[i].uv.x = cx + (uv[i].uv.x - cx) * (0.08 * height / width)
                elif 0 < height < 0.08 * width:
                    for i in loops:
                        uv[i].uv.y = cy + (uv[i].uv.y - cy) * (0.08 * width / height)
    pack(size)
    # Everything on the small phone atlas needs this. On the 1024 px one it costs sharpness for nothing,
    # except on the guitar, with its strings, frets, and inlaid edging, and on the small wardrobe handle.
    # Widening makes the atlas a little fuller and so everything a little smaller, hence twice.
    fine = objects if size <= 512 else [o for o in objects if o.name.startswith(("guitar_body", "wardrobe_handle"))]
    for _ in range(2):
        if widen_slivers(fine, size, 2.5 if size <= 512 else 3.5):
            pack(size)


def bake(scene, objects, image, samples, clear=True):
    materials = {m for o in objects for m in o.data.materials}
    for mat in materials:
        nodes = mat.node_tree.nodes
        node = nodes.get("bake_target") or nodes.new("ShaderNodeTexImage")
        node.name, node.image = "bake_target", image
        nodes.active = node
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 5
    scene.render.bake.margin = 3
    scene.render.bake.use_clear = clear
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.bake(type="COMBINED")


def denoise(image, path):
    """Clears bake grain with Blender's built-in denoiser, so samples can stay low."""
    group = bpy.data.node_groups.new("denoise_bake", "CompositorNodeTree")
    group.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source = group.nodes.new("CompositorNodeImage")
    source.image = image
    clean = group.nodes.new("CompositorNodeDenoise")
    out = group.nodes.new("NodeGroupOutput")
    group.links.new(source.outputs["Image"], clean.inputs["Image"])
    group.links.new(clean.outputs["Image"], out.inputs[0])

    temp = bpy.data.scenes.new("denoise_temp")
    camera = bpy.data.objects.new("denoise_camera", bpy.data.cameras.new("denoise_camera"))
    temp.collection.objects.link(camera)
    temp.camera = camera
    temp.compositing_node_group = group
    temp.render.engine = "BLENDER_WORKBENCH"
    temp.render.resolution_x, temp.render.resolution_y = image.size
    temp.render.resolution_percentage = 100
    temp.render.dither_intensity = 0.0
    temp.view_settings.view_transform = "Standard"
    temp.render.image_settings.file_format = "PNG"
    temp.render.image_settings.color_mode = "RGB"
    temp.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=temp.name)

    data = camera.data
    bpy.data.objects.remove(camera)
    bpy.data.cameras.remove(data)
    bpy.data.scenes.remove(temp)
    bpy.data.node_groups.remove(group)
    return bpy.data.images.load(path)


def unlit(name, image=None, color=None):
    """Background shader exports as KHR_materials_unlit, which three.js loads as MeshBasicMaterial."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    tree = mat.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBackground")
    tree.links.new(shader.outputs[0], out.inputs["Surface"])
    if image:
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tree.links.new(tex.outputs["Color"], shader.inputs["Color"])
    else:
        shader.inputs["Color"].default_value = linear(color)
    return mat


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def bake_pass(scene, objects, name, size, atlas_dir, samples, night):
    """Bakes with the day lights or the night lights and returns the cleaned pixels, sRGB, 0 to 1."""
    for light in bpy.data.collections["bake_only"].objects:
        light.hide_render = light.name.startswith(NIGHT) != night
    raw = bpy.data.images.new("bake_raw_" + name, size, size, alpha=False, float_buffer=True)
    # The guitar can be lifted off its stand, so the room is baked without it and keeps no shadow of it.
    lifted = [o for o in objects if o.name.startswith("guitar_body")]
    for obj in lifted:
        obj.hide_render = True
    bake(scene, [o for o in objects if o not in lifted], raw, samples)
    for obj in lifted:
        obj.hide_render = False
    if lifted:
        bake(scene, lifted, raw, samples, clear=False)
    clean = denoise(raw, f"{atlas_dir}/{name}.png")
    pixels = np.empty(size * size * 4, dtype=np.float32)
    clean.pixels.foreach_get(pixels)
    bpy.data.images.remove(clean)
    return pixels.reshape(-1, 4)


def brightness(pixels):
    c = pixels[:, :3]
    light = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return light @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def bake_set(scene, objects, atlas_name, size, atlas_dir, samples):
    unwrap(objects, size)
    day = bake_pass(scene, objects, atlas_name, size, atlas_dir, samples, night=False)
    lamp_name = atlas_name + "_lamp_pass"
    lamp = bake_pass(scene, objects, lamp_name, size, atlas_dir, samples, night=True)
    os.remove(f"{atlas_dir}/{lamp_name}.png")

    share = brightness(lamp) / np.maximum(brightness(day), 0.004)
    day[:, 3] = LAMP_FLOOR + (1 - LAMP_FLOOR) * np.sqrt(np.clip(share / LAMP_MAX, 0, 1))
    image = bpy.data.images.new(atlas_name, size, size, alpha=True)
    image.alpha_mode = "CHANNEL_PACKED"
    image.pixels.foreach_set(day.ravel())
    image.filepath_raw, image.file_format = f"{atlas_dir}/{atlas_name}.png", "PNG"
    image.save()
    image.pack()
    count_black(objects, image)
    return image


def assign(obj, mat):
    if "edge" in obj.data.attributes:  # only the guitar's bake needs it
        obj.data.attributes.remove(obj.data.attributes["edge"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0


def build_version(scene, with_lamp, lod, atlas_dir, samples):
    suffix = "_lod1" if lod else ""
    col = bpy.data.collections.new("room" + suffix)
    scene.collection.children.link(col)
    sky = make_sky(col, suffix)
    solid = [
        make_shell(col, suffix, lod), make_desk(col, suffix, lod), make_laptop(col, suffix, lod),
        make_bed(col, suffix, lod), make_bookshelf(col, suffix, lod), make_picture_frame(col, suffix, lod),
        *make_guitar(col, suffix, lod), *make_wardrobe(col, suffix, lod), *make_chair(col, suffix, lod), *make_desk_items(col, suffix, lod),
    ]
    if with_lamp:
        solid += make_lamp(col, suffix, lod)
    cover = make_sleep_cover(col, suffix, lod)
    solid.append(cover)
    place([o for o in solid if o.name.startswith(("bookshelf", "currently"))], SHELF, SHELF_AT, SHELF_ROT)
    place([o for o in solid if o.name.startswith("wardrobe")], WARDROBE, WARDROBE_AT, WARDROBE_ROT)
    bpy.context.view_layer.update()
    counts = {o.name: triangles(o) for o in [sky, *solid]}
    if not samples:
        return counts

    # The doors bake closed, but light passes through them, so the inside is lit when the site
    # swings them open. Baking them open tinted the doors green from the wall beside them.
    # The raised blanket must not shade the made bed under it either.
    doors = [o for o in solid if o.name.startswith(("wardrobe_door", "wardrobe_handle", "sleep_cover"))]
    for door in doors:
        door.visible_shadow = door.visible_diffuse = door.visible_glossy = door.visible_transmission = False
    room_image = bake_set(scene, solid, "room_atlas" + suffix, 512 if lod else 1024, atlas_dir, samples)
    for door in doors:
        door.visible_shadow = door.visible_diffuse = door.visible_glossy = door.visible_transmission = True
    room = unlit("mat_room" + suffix, room_image)
    shade = unlit("mat_lamp_shade" + suffix, room_image)
    for obj in solid:
        assign(obj, shade if "shade" in obj.name else room)
    assign(sky, unlit("mat_window_sky" + suffix, color=PALETTE["sky"]))
    return counts


def add_preview_rig(scene):
    col = bpy.data.collections.new("preview_only")
    scene.collection.children.link(col)

    def camera(name, location, target=None, pitch=None):
        data = bpy.data.cameras.new(name)
        data.sensor_fit, data.angle_y = "VERTICAL", math.radians(CAMERA_FOV)
        data.clip_start = 0.05
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        if target:
            obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        else:
            obj.rotation_euler = (math.radians(90 + pitch), 0, 0)
        col.objects.link(obj)
        return obj

    camera("cam_front", (0, -1.55, 1.5), pitch=-14)
    camera("cam_laptop", (DESK_X, 0.40, 1.4), pitch=-14)
    bpy.data.objects["sleep_cover"].hide_render = True
    camera("cam_wardrobe", (-0.2, -0.6, 1.5), target=(-1.5, 0.10, 0.95))
    camera("cam_three_quarter", (1.45, -0.75, 1.55), target=(-0.15, 1.35, 0.75))

    camera("cam_bed_corner", (-0.6, -0.9, 1.5), target=(1.15, 1.15, 0.55))
    camera("cam_bookshelf", (-0.35, -0.9, 1.5), target=(-1.8, 1.15, 1.0))

    # Stand-in books. The site draws its own from src/data/books.json.
    tones = ["red", "cream", "navy", "mustard", "navy_light", "wood_dark", "wall", "red", "navy", "cream"]
    # Same layout as src/scene/Books.tsx: spines face +X, rows start at the back end (+Y).
    front = SHELF.x + SHELF_D / 2
    for level, (board, count) in enumerate(((SHELF_BOARDS[2], 6), (SHELF_BOARDS[3], 4))):
        y = SHELF.y + SHELF_W / 2 - 0.022 - 0.01
        for i in range(count):
            thick, tall = 0.03 + 0.006 * ((i * 5) % 4), 0.205 + 0.014 * ((i * 3 + level) % 5)
            b = Builder("ref_book", col)
            b.box((front - 0.005 - 0.0725, y - thick / 2, board + BOARD + tall / 2), (0.145, thick, tall), paint("cream"))
            book = b.finish()
            assign(book, unlit("mat_ref_book", color=PALETTE[tones[(i + level * 3) % len(tones)]]))
            place([book], SHELF, SHELF_AT, SHELF_ROT)
            y -= thick + 0.002

    # A 14 cm pen checks the scale. It is never exported.
    b = Builder("ref_pen_14cm", col)
    b.tube((DESK_X + 0.13, 1.10, DESK_H + 0.005), (DESK_X + 0.27, 1.10, DESK_H + 0.005), 0.005, 0.005, paint("navy"), 10)
    assign(b.finish(), unlit("mat_ref_pen", color=PALETTE["navy"]))


def build(atlas_dir, with_lamp=True, samples=24):
    """Pass samples=0 for a quick blockout that keeps the lights and skips the bake."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for group in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for block in list(group):
            group.remove(block)
    scene = bpy.context.scene
    scene.name = "room"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    lights = bpy.data.collections.new("bake_only")
    scene.collection.children.link(lights)
    world = scene.world or bpy.data.worlds.new("room_world")
    scene.world = world
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Strength"].default_value = 0.0

    # Temporary lights, used only for the bake: ceiling fill, window light, and lamp pool.
    add_light(scene, "bake_fill", "AREA", (0, -0.3, 2.5), 78, (1.0, 0.985, 0.96), (0, -0.3, 0), shape="RECTANGLE", size=3.4, size_y=2.8)
    add_light(scene, "bake_front", "AREA", (0, -1.7, 1.5), 32, (1.0, 0.98, 0.95), (0, 1.5, 0.9), shape="RECTANGLE", size=3.2, size_y=2.0)
    add_light(scene, "bake_window", "AREA", (1.35, 1.72, 1.5), 10, (0.86, 0.95, 1.0), (0.2, -0.6, 0.2), shape="RECTANGLE", size=1.1, size_y=1.0)
    add_light(
        scene, "bake_lamp", "SPOT", SHADE_TOP + SHADE_DIR * 0.13, 4.5, (1.0, 0.84, 0.6),
        SHADE_TOP + SHADE_DIR, spot_size=math.radians(100), spot_blend=0.7, shadow_soft_size=0.05,
    )

    # Soft daylight pool on the bed.
    add_light(
        scene, "bake_bed", "SPOT", (1.45, 1.35, 2.45), 9.0, (0.95, 0.98, 1.0),
        (1.5, 0.80, 0.4), spot_size=math.radians(48), spot_blend=1.0, shadow_soft_size=0.25,
    )

    # Night only: a stronger pool under the shade, and the glow the shade throws on the wall and shelf.
    add_light(
        scene, NIGHT + "_pool", "SPOT", SHADE_TOP + SHADE_DIR * 0.13, 11.0, (1.0, 1.0, 1.0),
        SHADE_TOP + SHADE_DIR, spot_size=math.radians(125), spot_blend=0.9, shadow_soft_size=0.05,
    )
    add_light(scene, NIGHT + "_glow", "POINT", SHADE_TOP + Vector((0.02, -0.05, 0.07)), 2.2, (1.0, 1.0, 1.0), shadow_soft_size=0.07)

    counts = {}
    for lod in (False, True):
        counts.update(build_version(scene, with_lamp, lod, atlas_dir, samples))
        done = bpy.data.collections["room_lod1" if lod else "room"]
        done.hide_render = done.hide_viewport = True
    shown = bpy.data.collections["room"]
    shown.hide_render = shown.hide_viewport = False
    if not samples:
        add_preview_rig(scene)
        return counts

    for obj in list(lights.objects):
        bpy.data.objects.remove(obj)
    bpy.data.collections.remove(lights)
    add_preview_rig(scene)
    for mat in [m for m in bpy.data.materials if m.name.startswith("bake_")]:
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for raw in [i for i in bpy.data.images if i.name.startswith("bake_raw")]:
        if raw.users == 0:
            bpy.data.images.remove(raw)
    return counts


def preview(path, camera, width=1100, height=900):
    scene = bpy.context.scene
    scene.camera = bpy.data.objects[camera]
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def export(path, collection="room", replace=False):
    """Writes one collection. Refuses to replace an existing file unless told to."""
    if os.path.exists(path) and not replace:
        raise FileExistsError(f"{path} exists. Get an OK before replacing it.")
    col = bpy.data.collections[collection]
    was_hidden = col.hide_viewport
    col.hide_viewport = False
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    col.hide_viewport = was_hidden
