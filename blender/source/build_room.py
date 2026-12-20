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
DESK_X = -0.14  # moves the desk and everything that goes with it
DESK = Vector((DESK_X, 1.40, 0.0))
DESK_W, DESK_D, DESK_H = 1.4, 0.7, 0.74
LAPTOP = Vector((DESK_X, 1.40, DESK_H))
LAMP = Vector((DESK_X - 0.52, 1.57, DESK_H))
BED = Vector((1.53, 0.78, 0.0))  # floor center
BED_W, BED_L = 0.90, 1.98
SHELF = Vector((DESK_X, 1.69, 1.34))  # bottom center of the wall shelf
SHELF_W, SHELF_D, SHELF_GAP, BOARD = 1.10, 0.20, 0.32, 0.024
GUITAR = Vector((0.83, 1.48, 0.0))
CHAIR = Vector((DESK_X - 0.10, 0.86, 0.0))  # back stays below the desktop as seen from the camera
WARDROBE = Vector((-1.52, 1.52, 0.0))  # floor center
WARDROBE_W, WARDROBE_D, WARDROBE_H = 0.84, 0.50, 1.95
SKETCHBOOK = Vector((DESK_X + 0.42, 1.30, DESK_H))
CARD = Vector((DESK_X - 0.30, 1.19, DESK_H))
CURRENTLY = Vector((DESK_X + 0.33, 1.68, 1.34 + 0.024))  # on the lower shelf board
CHARACTER = Vector((-0.91, 0.80, 0.0))  # exported separately, see character.blend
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


def make_laptop(col, suffix, lod):
    b = Builder("laptop" + suffix, col)
    navy, light = paint("navy"), paint("navy_light")
    seg = 1 if lod else 3
    w, d, t = 0.36, 0.25, 0.016
    b.box(LAPTOP + Vector((0, -0.02, t / 2 + 0.002)), (w, d, t), light, 0.005, seg)
    b.box(LAPTOP + Vector((0, 0.015, t + 0.003)), (w - 0.05, 0.11, 0.003), navy)
    b.box(LAPTOP + Vector((0, -0.095, t + 0.0025)), (0.11, 0.065, 0.002), navy)

    # Lid leans back 15 degrees from vertical, hinged at the rear edge of the base.
    hinge = LAPTOP + Vector((0, d / 2 - 0.022, t + 0.002))
    lid = Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(-15), 4, "X")
    h = 0.24
    b.box((0, 0.005, h / 2), (w, 0.011, h), light, 0.004, seg, lid)
    front = -0.0025
    b.box((0, front, h / 2), (w - 0.02, 0.002, h - 0.02), paint("screen", 0.6), matrix=lid)

    # Simple blocks of color on the screen. No real interface or artwork.
    line = front - 0.0025
    rows = [
        (-0.135, 0.085, "mustard", 0.200),
        (-0.135, 0.130, "wall", 0.172),
        (-0.115, 0.095, "cream", 0.149),
        (-0.115, 0.115, "cream", 0.126),
        (-0.135, 0.060, "red", 0.103),
        (-0.115, 0.105, "wall", 0.080),
        (-0.135, 0.075, "cream", 0.057),
    ]
    for left, length, color, z in rows:
        b.box((left + length / 2, line, z), (length, 0.001, 0.010), paint(color, 0.9), matrix=lid)
    b.box((0.085, line, 0.128), (0.115, 0.001, 0.135), paint("wall", 0.9), matrix=lid)
    b.box((0.085, line - 0.0015, 0.118), (0.055, 0.001, 0.055), paint("mustard", 0.9), matrix=lid)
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


def make_bookshelf(col, suffix, lod):
    """Wall shelf with two boards. Books are instanced on the site, so none are baked in."""
    b = Builder("bookshelf" + suffix, col)
    wood, dark = paint("wood"), paint("wood_dark")
    seg = 1 if lod else 2
    for level in (0, 1):
        z = BOARD / 2 + level * (SHELF_GAP + BOARD)
        b.box(SHELF + Vector((0, 0, z)), (SHELF_W, SHELF_D, BOARD), wood, 0.005, seg)
    tall = SHELF_GAP + 2 * BOARD + 0.05
    for side in (-1, 1):
        b.box(SHELF + Vector((side * (SHELF_W / 2 + 0.011), 0, tall / 2 - 0.02)), (0.022, SHELF_D + 0.01, tall), dark, 0.005, seg)
    return b.finish(SHELF)


def make_chair(col, suffix, lod):
    """Plain wooden desk chair, facing the desk and turned a little."""
    b = Builder("chair" + suffix, col)
    wood, dark, navy = paint("wood"), paint("wood_dark"), paint("navy_light")
    seg, sides = (1, 6) if lod else (2, 10)
    place = Matrix.Translation(CHAIR) @ Matrix.Rotation(math.radians(-16), 4, "Z")
    w, d, seat = 0.41, 0.40, 0.44
    b.box((0, 0, seat - 0.015), (w, d, 0.03), wood, 0.010, seg, place)
    b.box((0, 0.005, seat + 0.014), (w - 0.05, d - 0.06, 0.028), navy, 0.011, seg, place)
    for sx in (-1, 1):
        for sy in (-1, 1):
            top, foot = Vector((sx * 0.165, sy * 0.160, seat - 0.03)), Vector((sx * 0.190, sy * 0.190, 0.0))
            b.tube(place @ foot, place @ top, 0.012, 0.018, dark, sides)
        post_low, post_high = Vector((sx * 0.175, -0.180, seat)), Vector((sx * 0.165, -0.224, 0.785))
        b.tube(place @ post_low, place @ post_high, 0.014, 0.012, dark, sides)
    b.box((0, -0.072, 0.745), (0.39, 0.034, 0.095), wood, 0.008, seg, place @ Matrix.Translation((0, -0.147, 0)))
    b.box((0, -0.060, 0.615), (0.36, 0.032, 0.045), wood, 0.006, seg, place @ Matrix.Translation((0, -0.143, 0)))
    return b.finish(CHAIR)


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


def make_wardrobe(col, suffix, lod):
    """Doors are separate, with origins on their outer edges, so the site can swing them open."""
    cream, wood, dark = paint("cream"), paint("wood_dark"), paint("navy")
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
    # Dark panel just behind the doors. The inside is never seen, so it stays empty.
    b.box(WARDROBE + Vector((0, front + 0.06, (base + h) / 2)), (w - 2 * t, 0.01, h - base), dark)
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

    # One pull on the right door, parented so it follows the swing.
    grip = WARDROBE + Vector((0.032, front - 0.016, 1.02))
    handle = Builder("wardrobe_handle" + suffix, col)
    sides = 6 if lod else 10
    handle.tube(grip + Vector((0, 0, -0.07)), grip + Vector((0, 0, 0.07)), 0.009, 0.009, paint("mustard"), sides)
    for dz in (-0.05, 0.05):
        handle.tube(grip + Vector((0, 0.018, dz)), grip + Vector((0, 0, dz)), 0.006, 0.006, paint("mustard"), sides)
    pull = handle.finish(grip)
    pull.parent = doors["right"]
    pull.location = grip - doors["right"].location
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

    # Contact card: a folded tent card with a plain envelope mark.
    c = Builder("contact_card" + suffix, col)
    stand = Matrix.Translation(CARD) @ Matrix.Rotation(math.radians(10), 4, "Z")
    front = stand @ Matrix.Translation((0, -0.030, 0)) @ Matrix.Rotation(math.radians(-17), 4, "X")
    back = stand @ Matrix.Translation((0, 0.030, 0)) @ Matrix.Rotation(math.radians(17), 4, "X")
    cw, ch = 0.135, 0.100
    c.box((0, 0, ch / 2), (cw, 0.002, ch), paint("cream"), matrix=front)
    c.box((0, 0, ch / 2), (cw, 0.002, ch), paint("cream"), matrix=back)
    c.box((0, -0.0018, 0.056), (0.074, 0.0012, 0.048), paint("red"), matrix=front)
    y = -0.0030
    part = bmesh.new()
    part.faces.new([part.verts.new(v) for v in ((-0.034, y, 0.077), (0.0, y, 0.053), (0.034, y, 0.077))])
    c._add(part, paint("cream"), front)
    card = c.finish(CARD)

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
    return [sketchbook, card, n.finish(CURRENTLY)]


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


def make_guitar(col, suffix, lod):
    """Returns the stand and the guitar apart, so only the guitar tilts on hover."""
    navy, wood, dark, cream = paint("navy"), paint("guitar"), paint("wood_dark"), paint("cream")
    tube_sides = 6 if lod else 10

    st = Builder("guitar_stand" + suffix, col)
    joint = GUITAR + Vector((0, 0.10, 0.40))
    for side in (-1, 1):
        st.tube(GUITAR + Vector((side * 0.16, 0.065, 0.0)), joint, 0.009, 0.009, navy, tube_sides)
        st.tube(GUITAR + Vector((side * 0.085, 0.07, 0.085)), GUITAR + Vector((side * 0.085, -0.075, 0.085)), 0.009, 0.009, navy, tube_sides)
        st.ball(GUITAR + Vector((side * 0.085, -0.078, 0.09)), 0.015, paint("red"), tube_sides)
    st.tube(GUITAR + Vector((-0.145, 0.07, 0.085)), GUITAR + Vector((0.145, 0.07, 0.085)), 0.008, 0.008, navy, tube_sides)
    st.tube(GUITAR + Vector((0, 0.27, 0.0)), joint, 0.009, 0.009, navy, tube_sides)
    stand = st.finish(GUITAR)

    # Local frame: X across, Z along the neck, front faces -Y. Leans back 6 degrees.
    pivot = GUITAR + Vector((0, 0, 0.095))
    frame = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-6), 4, "X")
    g = Builder("guitar_body" + suffix, col)
    half = [(0.075, 0.004), (0.145, 0.045), (0.174, 0.125), (0.155, 0.215), (0.112, 0.285), (0.116, 0.345), (0.128, 0.395), (0.105, 0.448), (0.045, 0.470)]
    ring = smooth_outline(half + [(-x, z) for x, z in reversed(half)], 2 if lod else 5)

    depth = 0.046
    def body_layer(scale, y_front, y_back, mat, rim):
        part = bmesh.new()
        center = Vector((0, 0.235))
        pts = [center + (p - center) * scale for p in ring]
        front = [part.verts.new((p.x, y_front, p.y)) for p in pts]
        back = [part.verts.new((p.x, y_back, p.y)) for p in pts]
        n = len(pts)
        part.faces.new(front)
        part.faces.new(list(reversed(back)))
        for i in range(n):
            part.faces.new((front[(i + 1) % n], front[i], back[i], back[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(part, faces=part.faces[:])
        if rim and not lod:
            edges = [e for e in part.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6 and len(e.link_faces) == 2]
            bmesh.ops.bevel(part, geom=edges, offset=rim, segments=2, profile=0.5, affect="EDGES")
        g._add(part, mat, frame)

    body_layer(1.0, -depth, depth, dark, 0.006)
    body_layer(0.95, -depth - 0.0015, -depth + 0.004, wood, 0)

    def disc(radius, z, y, mat, sides):
        g.tube(frame @ Vector((0, y + 0.002, z)), frame @ Vector((0, y, z)), radius, radius, mat, sides)

    sides = 14 if lod else 28
    disc(0.052, 0.305, -depth - 0.003, cream, sides)
    disc(0.045, 0.305, -depth - 0.0045, navy, sides)
    g.box((0, -depth - 0.006, 0.135), (0.125, 0.012, 0.022), dark, 0.003, 0 if lod else 2, frame)
    g.box((0, -depth - 0.013, 0.138), (0.075, 0.004, 0.005), cream, matrix=frame)

    # Neck, fingerboard, frets, headstock, and tuning pegs.
    g.box((0, -depth + 0.012, 0.64), (0.046, 0.026, 0.40), dark, 0.007, 0 if lod else 2, frame)
    g.box((0, -depth - 0.004, 0.60), (0.048, 0.008, 0.48), navy, 0.001, 0 if lod else 1, frame)
    for i in range(6 if lod else 12):
        z = 0.825 - 0.445 * (1 - 2 ** (-(i + 1) * (2 if lod else 1) / 12)) / (1 - 2 ** (-13 / 12))
        g.box((0, -depth - 0.0088, z), (0.046, 0.0016, 0.003), cream, matrix=frame)
    g.box((0, -depth - 0.006, 0.838), (0.046, 0.014, 0.006), cream, matrix=frame)
    g.box((0, -depth + 0.008, 0.905), (0.066, 0.018, 0.135), dark, 0.006, 0 if lod else 2, frame)
    for side in (-1, 1):
        for i in range(3):
            z = 0.865 + i * 0.038
            start, end = Vector((side * 0.030, -depth + 0.008, z)), Vector((side * 0.052, -depth + 0.008, z))
            g.tube(frame @ start, frame @ end, 0.0035, 0.007, cream, 5 if lod else 8)
    for i in range(6):
        x = -0.0175 + i * 0.007
        g.box((x, -depth - 0.0125, 0.489), (0.0013, 0.0013, 0.70), cream, matrix=frame)
    return [stand, g.finish(pivot)]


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


def unwrap(objects, size):
    """One shared atlas. Detail near the camera gets more pixels than unseen walls."""
    weight = {
        "laptop": 3.6, "desk_lamp": 2.6, "desk": 1.9, "bookshelf": 1.9, "bed": 1.3, "room_shell": 1.0,
        "guitar_body": 2.3, "guitar_stand": 1.3, "wardrobe": 1.2, "chair": 1.7,
        "sketchbook": 3.2, "contact_card": 3.6, "currently_stack": 2.4,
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
        factor = next(v for k, v in weight.items() if obj.name.startswith(k))
        uv = obj.data.uv_layers["UVMap"].data
        for poly in obj.data.polygons:
            scale = factor
            center = obj.matrix_world @ poly.center
            # The wall behind the camera and the ceiling are never on screen.
            if obj.name.startswith("room_shell") and (center.y < -1.79 or center.z > 2.59):
                scale = 0.25
            # Frets and tuning pegs are too thin to survive at the normal size.
            if obj.name.startswith("guitar_body") and poly.area < 4e-4:
                if obj.data.materials[poly.material_index].name.startswith("bake_cream"):
                    scale *= 3.0
            for loop in poly.loop_indices:
                uv[loop].uv *= scale
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=3.0 / size)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(scene, objects, image, samples):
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
    scene.render.bake.use_clear = True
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
    bake(scene, objects, raw, samples)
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
    return image


def assign(obj, mat):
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
        make_bed(col, suffix, lod), make_bookshelf(col, suffix, lod),
        *make_guitar(col, suffix, lod), *make_wardrobe(col, suffix, lod), make_chair(col, suffix, lod), *make_desk_items(col, suffix, lod),
    ]
    if with_lamp:
        solid += make_lamp(col, suffix, lod)
    bpy.context.view_layer.update()
    counts = {o.name: triangles(o) for o in [sky, *solid]}
    if not samples:
        return counts

    room_image = bake_set(scene, solid, "room_atlas" + suffix, 512 if lod else 1024, atlas_dir, samples)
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
    camera("cam_wardrobe", (-0.2, -0.6, 1.5), target=(-1.35, 1.3, 0.95))
    camera("cam_three_quarter", (1.45, -0.75, 1.55), target=(-0.15, 1.35, 0.75))

    camera("cam_bed_corner", (-0.6, -0.9, 1.5), target=(1.15, 1.15, 0.55))

    # Stand-in books. The site draws its own from src/data/books.json.
    tones = ["red", "cream", "navy", "mustard", "navy_light", "wood_dark", "wall", "red", "navy", "cream"]
    for level, (start, count) in enumerate(((-0.53, 6), (0.05, 4))):
        x = SHELF.x + start
        for i in range(count):
            thick, tall = 0.028 + 0.006 * ((i * 5) % 4), 0.205 + 0.014 * ((i * 3 + level) % 5)
            b = Builder("ref_book", col)
            base = SHELF.z + BOARD + level * (SHELF_GAP + BOARD)
            b.box((x + thick / 2, SHELF.y - 0.01, base + tall / 2), (thick, 0.145, tall), paint("cream"))
            book = b.finish()
            assign(book, unlit("mat_ref_book", color=PALETTE[tones[(i + level * 3) % len(tones)]]))
            x += thick + 0.002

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
