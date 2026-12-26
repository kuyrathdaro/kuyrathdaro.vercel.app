"""Build the outfit design meshes (WIP stage: unrigged, rest pose, flat colors).

Run inside character_outfits_wip.blend (never the original character.blend):
    exec(open(r".../blender/source/build_outfits.py").read())

Outfits: work (the existing black suit, made of the loose parts in `character`), hoodie
(white zip hoodie), casual (white tee, bare forearms, blue jeans).
It reuses the blazer torso and arms so every top lines up with the body and rig.
Re-running deletes and rebuilds the outfit_hoodie and outfit_casual collections.
show_outfit("hoodie") etc. switches which outfit is visible in the viewport and in renders.
Rigging, atlas bake, and export come in a later stage, after the designs are approved.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# Parts of the current (work) outfit. Everything else in `character` is the base body.
WORK_PARTS = [
    "character_blazer", "character_tee", "character_tee_collar", "character_lapels",
    "character_collar", "character_pockets", "character_front_seam", "character_buttons",
]

# Measured from character_blazer and the rig (rest pose, metres).
HEM_Z = 0.695
HEM_RX, HEM_RY = 0.181, 0.130
NECK_Z = 1.165
NECK_RX, NECK_RY, NECK_Y = 0.061, 0.059, 0.008  # the neck where it leaves a T-shirt
WRIST = {"L": Vector((0.316, -0.022, 0.741)), "R": Vector((-0.316, -0.022, 0.741))}
FOREARM_DIR = {
    "L": (Vector((0.337, -0.037, 0.748)) - Vector((0.266, -0.002, 0.933))).normalized(),
    "R": (Vector((-0.337, -0.037, 0.748)) - Vector((-0.266, -0.002, 0.933))).normalized(),
}

# Arm bone chain (upper_arm head -> forearm head -> forearm tail), left side; right is mirrored.
ARM_CHAIN_L = [Vector((0.169, 0.0, 1.103)), Vector((0.266, -0.002, 0.933)), Vector((0.337, -0.037, 0.748))]
SLEEVE_CUT_T = 0.5  # short sleeve ends halfway down the upper arm

# Palette: black suit, white hoodie, white tee with blue jeans.
# Shoes per outfit: suit = black leather / brown sole, hoodie = white sneakers / red sole
# (the base shoes, and the only accent), casual = tan suede / cream sole.
COLORS = {
    "mat_hoodie": (0.780, 0.770, 0.735, 1),      # warm off-white
    "mat_hoodie_rib": (0.700, 0.690, 0.655, 1),
    "mat_zip": (0.300, 0.300, 0.315, 1),
    "mat_string": (0.030, 0.032, 0.045, 1),      # dark navy, reads on white
    "mat_tee_white": (0.880, 0.875, 0.860, 1),
    "mat_tee_white_rib": (0.840, 0.835, 0.820, 1),
    "mat_denim": (0.045, 0.095, 0.220, 1),       # mid blue jeans
    "mat_denim_light": (0.110, 0.190, 0.360, 1), # rolled cuff (inside of the denim)
    "mat_skin": None,                            # reuse the body's skin color as is
    "mat_suede_tan": (0.330, 0.190, 0.090, 1),   # casual: tan suede sneakers
    "mat_sole_cream": (0.800, 0.770, 0.700, 1),
    "mat_dress_shoe": (0.012, 0.012, 0.014, 1),  # black leather for the suit
    "mat_dress_sole": (0.045, 0.025, 0.015, 1),  # dark brown sole
}

# Base-body parts an outfit replaces (hidden while that outfit is shown).
OUTFIT_HIDES = {
    "work": ["character_shoes", "character_soles"],
    "casual": ["character_pants", "character_shoes", "character_soles"],
}


def material(name):
    mat = bpy.data.materials.get(name)
    if COLORS.get(name) is None:
        return mat
    if mat is None:
        mat = bpy.data.materials["mat_blazer"].copy()
        mat.name = name
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = COLORS[name]
    mat.diffuse_color = COLORS[name]
    return mat


def fresh_collection(name):
    old = bpy.data.collections.get(name)
    if old:
        for ob in list(old.objects):
            if ob.name.startswith(("outfit_", "wip_")):
                bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(old)
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def copy_part(src_name, new_name, col, mat):
    src = bpy.data.objects[src_name]
    ob = bpy.data.objects.new(new_name, src.data.copy())
    ob.matrix_world = src.matrix_world.copy()
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    col.objects.link(ob)
    return ob


def mesh_object(name, bm, col, mat, face_dir=None):
    # Generated parts must face outward, or the atlas bake lights them from the inside (dark).
    # Open single-sided parts (strips) have no inside, so they take an explicit facing instead.
    if face_dir is None:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        bm.normal_update()
        flip = [f for f in bm.faces if f.normal.dot(Vector(face_dir)) < 0]
        if flip:
            bmesh.ops.reverse_faces(bm, faces=flip)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def ring(name, col, mat, center, axis, rx, ry, minor, major_seg=32, minor_seg=8, flat=1.0):
    """Elliptical torus band (cuffs, hems). `flat` < 1 squashes the tube along the axis."""
    bm = bmesh.new()
    verts = []
    for i in range(major_seg):
        a = 2 * math.pi * i / major_seg
        ca, sa = math.cos(a), math.sin(a)
        row = []
        for j in range(minor_seg):
            b = 2 * math.pi * j / minor_seg
            r = 1 + (minor / max(rx, ry)) * math.cos(b)
            x, y = rx * ca * r, ry * sa * r
            z = minor * math.sin(b) * (1 / flat)
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for i in range(major_seg):
        for j in range(minor_seg):
            a, b = verts[i][j], verts[(i + 1) % major_seg][j]
            c, d = verts[(i + 1) % major_seg][(j + 1) % minor_seg], verts[i][(j + 1) % minor_seg]
            bm.faces.new((a, b, c, d))
    rot = Vector((0, 0, 1)).rotation_difference(axis).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ rot, verts=bm.verts)
    return mesh_object(name, bm, col, mat)


def tube(name, col, mat, a, b, radius, seg=8):
    bm = bmesh.new()
    d = b - a
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius, radius2=radius, depth=d.length)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ rot, verts=bm.verts)
    return mesh_object(name, bm, col, mat)


def hood(name, col, mat):
    """Hood lying down: a neck ring that piles up and drops toward the back."""
    major, minor, seg_u, seg_v = 0.125, 0.034, 40, 10
    bm = bmesh.new()
    rows = []
    for i in range(seg_u):
        a = 2 * math.pi * i / seg_u
        back = max(0.0, math.sin(a))          # 0 at the sides and front, 1 at the centre back
        front = max(0.0, -math.sin(a))
        thick = minor * (1 + 1.1 * back ** 1.5) * (1 - 0.45 * front)
        cx, cy = major * 1.08 * math.cos(a), major * math.sin(a) * (1 + 0.25 * back)
        cz = NECK_Z - 0.075 * back ** 1.3
        row = []
        for j in range(seg_v):
            b = 2 * math.pi * j / seg_v
            nx, ny = math.cos(a), math.sin(a)
            r = thick * math.cos(b)
            row.append(bm.verts.new((cx + nx * r, cy + ny * r, cz + thick * 0.8 * math.sin(b))))
        rows.append(row)
    for i in range(seg_u):
        for j in range(seg_v):
            a, b = rows[i][j], rows[(i + 1) % seg_u][j]
            c, d = rows[(i + 1) % seg_u][(j + 1) % seg_v], rows[i][(j + 1) % seg_v]
            bm.faces.new((a, b, c, d))
    return mesh_object(name, bm, col, mat)


def front_y(x, z, names=("character_blazer", "character_tee", "character_tee_collar")):
    """Y of the clothing front surface at (x, z), found by a ray from the front."""
    best = None
    for n in names:
        if n not in _BVH:
            ob = bpy.data.objects[n]
            me = ob.data
            verts = [ob.matrix_world @ v.co for v in me.vertices]
            _BVH[n] = BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in me.polygons])
        loc, _, _, _ = _BVH[n].ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
        if loc is not None:
            best = loc.y if best is None else min(best, loc.y)
    return best


_BVH = {}


def surface_strip(name, col, mat, x, z_top, z_bottom, width, lift=0.0015, steps=24):
    """Thin flat strip that follows the front surface (zip line)."""
    bm = bmesh.new()
    rows = []
    for i in range(steps + 1):
        z = z_top + (z_bottom - z_top) * i / steps
        y = front_y(x, z) - lift
        rows.append((bm.verts.new((x - width / 2, y, z)), bm.verts.new((x + width / 2, y, z))))
    for (a, b), (c, d) in zip(rows, rows[1:]):
        bm.faces.new((a, b, d, c))
    return mesh_object(name, bm, col, mat, face_dir=(0, -1, 0))


def surface_patch(name, col, mat, cx, cz, w, h, lift=0.004, nx=8, nz=6, taper_top=1.0):
    """Pocket patch that follows the front surface, with a little thickness."""
    bm = bmesh.new()
    grid = []
    for j in range(nz + 1):
        t = j / nz
        z = cz - h / 2 + h * t
        half = w / 2 * (1 + (taper_top - 1) * t)
        row = []
        for i in range(nx + 1):
            x = cx - half + 2 * half * i / nx
            row.append(bm.verts.new((x, front_y(x, z) - lift, z)))
        grid.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=lift * 0.8)
    return mesh_object(name, bm, col, mat)


def _bvh(n):
    if n not in _BVH:
        ob = bpy.data.objects[n]
        verts = [ob.matrix_world @ v.co for v in ob.data.vertices]
        _BVH[n] = BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in ob.data.polygons])
    return _BVH[n]


def fitted_band(name, col, mat, center, axis, t_bottom, t_top, bulge, reach=0.12, seg=40,
                surface="character_blazer"):
    """Ribbed band hugging the real surface: rays from outside toward the axis find the skin
    at each angle, and the band is built a few millimetres proud of it, rounded outward."""
    axis = axis.normalized()
    side = axis.orthogonal().normalized()
    tree = _bvh(surface)
    # Cross-section: (position along axis 0..1, outward offset).
    profile = [(0.0, -0.003), (0.0, bulge * 0.55), (0.5, bulge), (1.0, bulge * 0.55), (1.0, -0.003)]
    bm = bmesh.new()
    rows = []
    last = [None] * len(profile)  # last good distance from the axis, per profile row
    for i in range(seg):
        a = 2 * math.pi * i / seg
        out = (Matrix.Rotation(a, 3, axis) @ side).normalized()
        row = []
        for k, (t, off) in enumerate(profile):
            p_axis = center + axis * (t_bottom + (t_top - t_bottom) * t)
            loc = None
            for nudge in (0.0, 0.006, -0.006, 0.012):  # slipped past a cut edge: try nearby
                loc, _, _, _ = tree.ray_cast(p_axis + axis * nudge + out * reach, -out, reach)
                if loc is not None:
                    loc = loc - axis * nudge
                    break
            if loc is not None:
                last[k] = (loc - p_axis).length
            dist = last[k] if last[k] is not None else 0.04
            row.append(bm.verts.new(p_axis + out * (dist + off)))
        rows.append(row)
    n = len(profile)
    for i in range(seg):
        r0, r1 = rows[i], rows[(i + 1) % seg]
        for j in range(n - 1):
            bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
        bm.faces.new((r0[n - 1], r1[n - 1], r1[0], r0[0]))
    return mesh_object(name, bm, col, mat)


def round_neck(name, col, mat, surface, seg=36):
    """Round T-shirt collar: a soft rib around the neck, lying on the shoulders of `surface`."""
    tree = _bvh(surface)
    # Cross-section: (outward from the neck, height over the cloth).
    profile = [(-0.004, -0.006), (0.000, 0.006), (0.005, 0.0085), (0.012, 0.0085), (0.018, 0.006), (0.021, -0.003)]
    bm = bmesh.new()
    rows = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []
        for out, up in profile:
            x, y = (NECK_RX + out) * math.sin(a), NECK_Y - (NECK_RY + out) * math.cos(a)
            loc, _, _, _ = tree.ray_cast(Vector((x, y, 1.4)), Vector((0, 0, -1)))
            row.append(bm.verts.new((x, y, loc.z + up)))
        rows.append(row)
    for i in range(seg):
        r0, r1 = rows[i], rows[(i + 1) % seg]
        for j in range(len(profile) - 1):
            bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
    bm.normal_update()
    if sum(f.normal.z for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    return mesh_object(name, bm, col, mat, face_dir=(0, 0, 0))


def sleeve_hem(name, col, mat, tee, co, no, side, seg=28):
    """Rounds off the cut edge of a short sleeve and puts a soft rolled hem on it. The cut runs
    ragged into the armpit, where the sleeve meets the chest, so the edge is evened out first."""
    s = 1 if side == "L" else -1
    bm = bmesh.new()
    bm.from_mesh(tee.data)
    edge = {v for e in bm.edges if e.is_boundary for v in e.verts if v.co.x * s > 0}
    centre = sum((v.co for v in edge), Vector()) / len(edge)
    up = Vector((0, 1, 0)).cross(no).normalized()
    across = no.cross(up).normalized()
    polar = sorted((math.atan2((v.co - centre).dot(across), (v.co - centre).dot(up)), (v.co - centre).length) for v in edge)
    middle = sorted(r for _, r in polar)[len(polar) // 2]

    def raw(a):
        near = sorted(polar, key=lambda p: abs(math.remainder(p[0] - a, 2 * math.pi)))[:2]
        return min(sum(r for _, r in near) / 2, middle * 1.12)

    radii = [raw(2 * math.pi * i / seg) for i in range(seg)]
    for _ in range(3):
        radii = [(radii[i - 1] + 2 * radii[i] + radii[(i + 1) % seg]) / 4 for i in range(seg)]

    def spot(a, out=0.0, along=0.0):
        k = (a / (2 * math.pi) * seg) % seg
        r = radii[int(k) % seg] * (1 - k % 1) + radii[(int(k) + 1) % seg] * (k % 1)
        return centre + (up * math.cos(a) + across * math.sin(a)) * (r + out) + no * along

    for v in edge:
        v.co = spot(math.atan2((v.co - centre).dot(across), (v.co - centre).dot(up)))
    bm.to_mesh(tee.data)
    bm.free()
    profile = [(-0.004, -0.012), (0.006, -0.011), (0.008, -0.006), (0.0065, 0.001), (0.0, 0.004), (-0.008, 0.002)]
    bm = bmesh.new()
    rows = [[bm.verts.new(spot(2 * math.pi * i / seg, *p)) for p in profile] for i in range(seg)]
    for i in range(seg):
        r0, r1 = rows[i], rows[(i + 1) % seg]
        for j in range(len(profile)):
            k = (j + 1) % len(profile)
            bm.faces.new((r0[j], r1[j], r1[k], r0[k]))
    return mesh_object(name, bm, col, mat)


def clean_arm_top(ob, co, no, side, below=0.05, inside=0.03):
    """The arm is cut from the jacket sleeve, so its inner side has a notch where that sleeve met the
    chest. Cut it off below the notch and run a plain tube from there up into the short sleeve."""
    s = 1 if side == "L" else -1
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    geom = [g for seq in (bm.verts, bm.edges, bm.faces) for g in seq
            if all(v.co.x * s > 0 for v in ([g] if isinstance(g, bmesh.types.BMVert) else g.verts))]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co + no * below, plane_no=no, clear_inner=True)
    top = [e for e in bm.edges if e.is_boundary and all(abs((v.co - co).dot(no) - below) < 1e-4 and v.co.x * s > 0 for v in e.verts)]
    for t in (0.4, 0.7, 1.0):
        res = bmesh.ops.extrude_edge_only(bm, edges=top)
        verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
        top = [g for g in res["geom"] if isinstance(g, bmesh.types.BMEdge)]
        axis = arm_chain(side)[0] - arm_chain(side)[1]
        step = axis.normalized() * (below + inside) * (0.4 if t == 0.4 else 0.3)
        for v in verts:
            v.co += step
        c = sum((v.co for v in verts), Vector()) / len(verts)
        for v in verts:
            v.co = c + (v.co - c) * 1.03
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(ob.data)
    bm.free()


def hem(prefix, col, mat, height=0.035, bulge=0.006):
    fitted_band(f"{prefix}_hem", col, mat, Vector((0, 0, 0)), Vector((0, 0, 1)),
                HEM_Z + 0.002, HEM_Z + height, bulge, reach=0.22, seg=56)  # 0.22: stop short of the sleeves


def cuffs(prefix, col, mat, length=0.03, bulge=0.005):
    for s in ("L", "R"):
        fitted_band(f"{prefix}_cuff_{s}", col, mat, WRIST[s], FOREARM_DIR[s],
                    0.004, -length, bulge, reach=0.09, seg=24)


def build_hoodie():
    col = fresh_collection("outfit_hoodie")
    body = material("mat_hoodie")
    rib = material("mat_hoodie_rib")
    # Only the jacket shape. The suit's shirt front and turtleneck, used here before, baked a dark V
    # and a square outline on the white cloth (owner's report, 2026-12-26).
    copy_part("character_blazer", "outfit_hoodie_blazer", col, body)
    _BVH.pop("outfit_hoodie_blazer", None)
    round_neck("outfit_hoodie_neck", col, body, "outfit_hoodie_blazer")
    surface_strip("outfit_hoodie_zip", col, material("mat_zip"), 0.0, 1.13, HEM_Z + 0.03, 0.006, lift=0.004)
    hood("outfit_hoodie_hood", col, body)
    hem("outfit_hoodie", col, rib)
    cuffs("outfit_hoodie", col, rib)
    # Kangaroo pocket, split by the zip into two halves.
    for side, x in (("L", 0.062), ("R", -0.062)):
        surface_patch(f"outfit_hoodie_pocket_{side}", col, rib, x, 0.79, 0.105, 0.1, taper_top=0.7)
    string = material("mat_string")
    for side, x in (("L", 0.035), ("R", -0.035)):
        a = Vector((x, -0.118, 1.135))
        b = Vector((x * 1.25, -0.138, 1.02))
        tube(f"outfit_hoodie_string_{side}", col, string, a, b, 0.0045)
        tube(f"outfit_hoodie_tip_{side}", col, material("mat_zip"), b, b + (b - a).normalized() * 0.02, 0.006)
    return col


def arm_chain(side):
    s = 1 if side == "L" else -1
    return [Vector((p.x * s, p.y, p.z)) for p in ARM_CHAIN_L]


def closest_on_chain(p, chain):
    best = None
    for a, b in zip(chain, chain[1:]):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        c = a + ab * t
        if best is None or (p - c).length < (p - best).length:
            best = c
    return best


def sleeve_cut(side):
    """Point and direction of the short-sleeve cut plane (normal points down the arm)."""
    a, b = arm_chain(side)[:2]
    return a + (b - a) * SLEEVE_CUT_T, (b - a).normalized()


def arm_geom(bm, side, reach=0.075):
    """Faces of the blazer that belong to one arm (near the bone chain, outside the torso)."""
    chain = arm_chain(side)
    s = 1 if side == "L" else -1

    def is_arm(v):
        return v.co.x * s > 0.195 and (v.co - closest_on_chain(v.co, chain)).length < reach

    faces = [f for f in bm.faces if all(is_arm(v) for v in f.verts)]
    edges = list({e for f in faces for e in f.edges})
    verts = list({v for f in faces for v in f.verts})
    return verts + edges + faces


def build_casual():
    """White short-sleeve tee, bare forearms, and blue jeans with rolled cuffs."""
    col = fresh_collection("outfit_casual")
    white = material("mat_tee_white")

    # Tee: the blazer body with the sleeves cut halfway down the upper arm.
    tee = copy_part("character_blazer", "outfit_casual_tee", col, white)
    bm = bmesh.new()
    bm.from_mesh(tee.data)
    for side in ("L", "R"):
        co, no = sleeve_cut(side)
        bmesh.ops.bisect_plane(bm, geom=arm_geom(bm, side), plane_co=co, plane_no=no, clear_outer=True)
    bm.to_mesh(tee.data)
    bm.free()
    # No front panel: the blazer front is already smooth, and a panel laid over it baked a dark
    # line along its edge (owner's report, 2026-12-21).
    _BVH.pop("outfit_casual_tee", None)
    # Its own round collar. The suit's turtleneck, used before, stuck out at the front like a bib
    # and baked a dark outline (owner's report, 2026-12-26).
    round_neck("outfit_casual_tee_collar", col, material("mat_tee_white_rib"), "outfit_casual_tee")
    for side in ("L", "R"):
        co, no = sleeve_cut(side)
        sleeve_hem(f"outfit_casual_sleeve_hem_{side}", col, white, tee, co, no, side)

    # Forearms: the lower sleeves, starting just inside the short sleeve, shrunk onto the bones.
    arms = copy_part("character_blazer", "outfit_casual_arms", col, material("mat_skin"))
    bm = bmesh.new()
    bm.from_mesh(arms.data)
    keep = set()
    for side in ("L", "R"):
        co, no = sleeve_cut(side)
        geom = arm_geom(bm, side)
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co - no * 0.025, plane_no=no, clear_inner=True)
        keep |= {f for f in bm.faces if all(v.co.x * (1 if side == "L" else -1) > 0.195 for v in f.verts)
                 and (sum((v.co for v in f.verts), Vector()) / len(f.verts) - co).dot(no) > -0.03}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES")
    for v in bm.verts:
        side = "L" if v.co.x > 0 else "R"
        c = closest_on_chain(v.co, arm_chain(side))
        v.co = c + (v.co - c) * 0.72  # sleeves are wider than the arm inside them
    bm.to_mesh(arms.data)
    bm.free()
    for side in ("L", "R"):
        clean_arm_top(arms, *sleeve_cut(side), side)

    # Jeans: the same pants in denim, with a rolled cuff at each ankle.
    pants = copy_part("character_pants", "outfit_casual_jeans", col, material("mat_denim"))
    low = [pants.matrix_world @ v.co for v in pants.data.vertices if v.co.z < 0.1]
    for side, s in (("L", 1), ("R", -1)):
        leg = [p for p in low if p.x * s > 0]
        centre = sum(leg, Vector()) / len(leg)
        bottom = min(p.z for p in leg)
        fitted_band(f"outfit_casual_cuff_{side}", col, material("mat_denim_light"),
                    Vector((centre.x, centre.y, 0)), Vector((0, 0, 1)), bottom + 0.004, bottom + 0.04,
                    0.006, reach=0.12, seg=28, surface="character_pants")
    copy_part("character_shoes", "outfit_casual_shoes", col, material("mat_suede_tan"))
    copy_part("character_soles", "outfit_casual_soles", col, material("mat_sole_cream"))
    return col


def build_work_extras():
    """The suit keeps the loose blazer parts; it only adds black dress shoes."""
    col = fresh_collection("outfit_work")
    copy_part("character_shoes", "outfit_work_shoes", col, material("mat_dress_shoe"))
    copy_part("character_soles", "outfit_work_soles", col, material("mat_dress_sole"))
    return col


def _body_weights():
    """Per-vertex bone weights of the original rigged body (rest positions). After the export
    step runs, that body is renamed character_body_old, and character_body is the new head-only
    export mesh, which must never be the source."""
    body = bpy.data.objects.get("character_body_old") or bpy.data.objects["character_body"]
    names = {g.index: g.name for g in body.vertex_groups}
    weights = [{names[g.group]: g.weight for g in v.groups if g.weight > 0} for v in body.data.vertices]
    verts = [body.matrix_world @ v.co for v in body.data.vertices]
    polys = [tuple(p.vertices) for p in body.data.polygons]
    return BVHTree.FromPolygons(verts, polys), verts, polys, weights


def rig_part(ob, src, max_influences=4):
    """Copy skin weights from the body to `ob`, then bind it to character_rig."""
    tree, verts, polys, weights = src
    rig = bpy.data.objects["character_rig"]
    ob.vertex_groups.clear()
    for md in [m for m in ob.modifiers if m.type == "ARMATURE"]:
        ob.modifiers.remove(md)
    groups = {}
    for v in ob.data.vertices:
        co = ob.matrix_world @ v.co
        _, _, face, _ = tree.find_nearest(co)
        acc = {}
        if face is not None:
            idx = polys[face]
            inv = [1.0 / max((verts[i] - co).length, 1e-6) for i in idx]
            total = sum(inv)
            for i, w_i in zip(idx, inv):
                for bone, w in weights[i].items():
                    acc[bone] = acc.get(bone, 0.0) + w * w_i / total
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:max_influences]
        s = sum(w for _, w in top) or 1.0
        for bone, w in top:
            if w / s < 0.01:
                continue
            if bone not in groups:
                groups[bone] = ob.vertex_groups.new(name=bone)
            groups[bone].add([v.index], w / s, "REPLACE")
    world = ob.matrix_world.copy()
    ob.parent = rig
    ob.matrix_world = world
    md = ob.modifiers.new("armature", "ARMATURE")
    md.object = rig


def rig_all():
    """Rig the loose base parts and every outfit part to character_rig."""
    src = _body_weights()
    cols = ["character"] + [c.name for c in bpy.data.collections if c.name.startswith("outfit_")]
    count = 0
    for name in cols:
        for ob in bpy.data.collections[name].objects:
            if ob.type == "MESH":
                rig_part(ob, src)
                count += 1
    return count


def show_outfit(which):
    """View one outfit on the loose base body, in the viewport and in renders.

    which: "work", "hoodie", "casual", or "final" (back to the exported, baked character).
    The outfits share one position, so only one can be shown at a time.
    """
    final = which == "final"
    fin = bpy.data.collections["character_final"]
    fin.hide_viewport = fin.hide_render = not final
    lod = bpy.data.collections["character_lod1"]
    lod.hide_viewport = True  # the phone mesh overlaps the body in the viewport
    lod.hide_render = not final
    base = bpy.data.collections["character"]
    base.hide_viewport = final
    base.hide_render = final
    for ob in base.objects:
        hide = (ob.name in WORK_PARTS and which != "work") or ob.name in OUTFIT_HIDES.get(which, [])
        ob.hide_set(hide)
        ob.hide_render = hide
    for key in ("work", "hoodie", "casual"):
        col = bpy.data.collections.get(f"outfit_{key}")
        if col:
            col.hide_viewport = col.hide_render = which != key


def remove_collection(name):
    old = bpy.data.collections.get(name)
    if old:
        for ob in list(old.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(old)


# Set SKIP_BUILD = True before exec() to load show_outfit() without rebuilding.
if not globals().get("SKIP_BUILD"):
    remove_collection("outfit_home")  # replaced by outfit_casual
    build_work_extras()
    build_hoodie()
    build_casual()
