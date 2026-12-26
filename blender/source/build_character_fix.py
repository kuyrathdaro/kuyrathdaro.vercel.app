"""New hands, ears, and nose for the character (design stage, stills first).

Run inside Blender, in blender/source/character_outfits_wip.blend, through the MCP server:
    ns = {"__name__": "build_character_fix"}
    exec(compile(open(path).read(), path, "exec"), ns)
    ns["build_all"]()          # makes the new parts in the "character_fix_wip" collection
    ns["show_fix"](True)       # shows the new parts in place of the old ones, for review

Each part is a set of simple shapes (spheres, capsules, an ellipsoid palm) fused by a voxel
remesh, smoothed so the joins blend, then reduced to its triangle budget. So the fingers grow
out of the palm and the ear rim out of the ear, with no cut where they meet.

Nothing here touches the old parts. character_head keeps its old nose and ears until the
stills are approved; the fix then swaps them in, re-skins, rebakes, and re-exports.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

FIX_COL = "character_fix_wip"
SKIN = "mat_skin"

# Budgets, in triangles, for each new part.
HAND_TRIS = 760  # per hand; the old pair was 1,552
EAR_TRIS = 260  # per ear
NOSE_TRIS = 760  # 300 left it faceted, with slivers that baked as specks

# Landmarks measured on the current model (Blender axes: +X is the character's left, -Y front, +Z up).
EYE_Z = 1.431  # middle of the irises
LIP_TOP_Z = 1.325
EAR_CENTER = Vector((0.150, 0.016, 1.414))  # left ear; the right one is mirrored

# The first hands were too small for the arm (owner, 2026-12-21): palm 6.6 cm wide and 2 cm
# thick. Grow them 1.3x from the wrist; the palm shapes are also thicker (X radii below).
# Scaling the whole hand in X instead pushed the fingertips sideways, like claws.
WRIST_L = Vector((0.337, -0.037, 0.748))
HAND_SCALE = (1.3, 1.3, 1.3)
HAND_GROW = Matrix.Translation(WRIST_L) @ Matrix.Diagonal((*HAND_SCALE, 1)) @ Matrix.Translation(-WRIST_L)


# ---------------------------------------------------------------- shapes


def add_sphere(bm, center, radius, scale=(1, 1, 1), matrix=None):
    m = Matrix.Translation(center) @ Matrix.Diagonal((*scale, 1))
    if matrix is not None:
        m = matrix @ m
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=radius, matrix=m)


def add_capsule(bm, start, end, r_start, r_end, matrix=None):
    """A tapered tube with round ends."""
    start, end = Vector(start), Vector(end)
    if matrix is not None:
        start, end = matrix @ start, matrix @ end
    axis = end - start
    turn = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
    mid = Matrix.Translation((start + end) / 2) @ turn
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=16, radius1=r_start, radius2=r_end, depth=axis.length, matrix=mid
    )
    add_sphere(bm, start, r_start)
    add_sphere(bm, end, r_end)


def fuse(name, bm, voxel, smooth, smooth_iterations, tris, col):
    """Voxel-remesh the overlapping shapes into one surface, soften the joins, then decimate."""
    mesh = bpy.data.meshes.new(name + "_src")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    col.objects.link(ob)
    remesh = ob.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.adaptivity = "VOXEL", voxel, 0.0
    soft = ob.modifiers.new("soften", "SMOOTH")
    soft.factor, soft.iterations = smooth, smooth_iterations
    deps = bpy.context.evaluated_depsgraph_get()
    fused = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
    ob.modifiers.clear()
    ob.data = fused
    bpy.data.meshes.remove(mesh)
    fused.name = name

    count = sum(len(p.vertices) - 2 for p in fused.polygons)
    if count > tris:
        dec = ob.modifiers.new("reduce", "DECIMATE")
        dec.ratio = tris / count
        deps = bpy.context.evaluated_depsgraph_get()
        reduced = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
        ob.modifiers.clear()
        old = ob.data
        ob.data = reduced
        bpy.data.meshes.remove(old)
        reduced.name = name
    for poly in ob.data.polygons:
        poly.use_smooth = True
    skin = bpy.data.materials.get(SKIN)
    if skin:
        ob.data.materials.append(skin)
    return ob


def fix_collection():
    col = bpy.data.collections.get(FIX_COL)
    if col is None:
        col = bpy.data.collections.new(FIX_COL)
        bpy.context.scene.collection.children.link(col)
    col.hide_viewport = col.hide_render = False  # hidden objects skip the remesh and decimate
    for ob in list(col.objects):
        bpy.data.objects.remove(ob)
    return col


# ---------------------------------------------------------------- parts


def build_hand(side, col):
    """side: 1 for the left hand (+X), -1 for the right. Built in the rest pose, hanging by the thigh.

    Bones (left hand): wrist (0.337, -0.037, 0.748), knuckles at z 0.670, index at y -0.080,
    thumb from (0.341, -0.058, 0.722). The palm faces the thigh (-X for the left hand), so the
    fingers curl toward -X.
    """
    bm = bmesh.new()
    mirror = Matrix.Diagonal((side, 1, 1, 1)) @ HAND_GROW
    curl = 1  # a positive turn about Y swings the tips toward -X, the thigh side of the left hand

    # Palm: a flattened ellipsoid from the wrist to the knuckles, wider at the knuckles.
    add_sphere(bm, (0.345, -0.049, 0.708), 1.0, (0.0128, 0.033, 0.036), mirror)
    add_sphere(bm, (0.347, -0.049, 0.680), 1.0, (0.0120, 0.036, 0.014), mirror)
    # Wrist, so the palm joins the forearm cuff smoothly.
    add_capsule(bm, (0.337, -0.040, 0.765), (0.341, -0.045, 0.738), 0.0150, 0.0145, mirror)
    # Heel of the thumb.
    add_sphere(bm, (0.342, -0.066, 0.714), 1.0, (0.0105, 0.013, 0.019), mirror)

    # Fingers: index, middle, ring, little. Three bones each, curled a little more at each joint.
    fingers = (
        (-0.0745, 0.025, 0.0080, 0.5),
        (-0.0565, 0.028, 0.0083, 0.0),
        (-0.0385, 0.026, 0.0079, -0.5),
        (-0.0215, 0.020, 0.0070, -1.5),
    )
    for y, first, radius, splay in fingers:
        point = Vector((0.349, y, 0.670))
        direction = Vector((0.0, math.sin(math.radians(splay)), -1.0)).normalized()
        lengths = (first, first * 0.68, first * 0.55)
        r = radius
        for i, length in enumerate(lengths):
            bend = math.radians(5 + 4 * i)  # relaxed; 14/23/32 degrees read as claws from the front
            direction = (Matrix.Rotation(curl * bend, 3, "Y") @ direction).normalized()
            end = point + direction * length
            add_capsule(bm, point, end, r, r * 0.92, mirror)
            point, r = end, r * 0.9

    # Thumb: two bones, forward and down, resting against the index finger.
    t0 = Vector((0.341, -0.066, 0.714))
    t1 = Vector((0.336, -0.091, 0.676))
    t2 = Vector((0.333, -0.099, 0.651))
    add_capsule(bm, t0, t1, 0.0112, 0.0098, mirror)
    add_capsule(bm, t1, t2, 0.0098, 0.0084, mirror)

    name = "fix_hand_" + ("L" if side > 0 else "R")
    return fuse(name, bm, voxel=0.0014, smooth=0.6, smooth_iterations=5, tris=HAND_TRIS, col=col)


def build_ear(side, col):
    """A curled rim (helix), an inner ridge, a lobe, and a small front flap around a hollow bowl.

    Local axes: u backward (+Y), v up (+Z), w outward from the head. The ear leans back a little.
    """
    bm = bmesh.new()
    lean = Matrix.Rotation(math.radians(-12), 4, "X")  # top leans back
    flare = Matrix.Rotation(math.radians(-side * 14), 4, "Z")  # outer face turns a little forward
    place = Matrix.Translation(Vector((side * EAR_CENTER.x, EAR_CENTER.y, EAR_CENTER.z)))
    to_head = Matrix(((0, 0, side, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # (u, v, w) to (x, y, z)
    frame = place @ flare @ lean @ to_head

    # Root: sinks into the side of the head so the ear grows out of it.
    add_sphere(bm, (0.004, -0.002, -0.010), 1.0, (0.017, 0.030, 0.010), frame)
    # Bowl: a thin plate, so the rims stand proud of it.
    add_sphere(bm, (0.004, 0.002, 0.004), 1.0, (0.020, 0.034, 0.0045), frame)

    # Helix: from the front of the bowl, over the top, down the back to the lobe.
    rim = [(-0.010, 0.012), (-0.008, 0.030), (0.004, 0.041), (0.018, 0.035), (0.025, 0.018), (0.024, -0.002), (0.017, -0.020), (0.008, -0.030)]
    for (u0, v0), (u1, v1) in zip(rim, rim[1:]):
        add_capsule(bm, (u0, v0, 0.008), (u1, v1, 0.008), 0.0042, 0.0042, frame)
    # Antihelix: the inner ridge, a little thinner.
    inner = [(0.012, 0.026), (0.014, 0.010), (0.009, -0.006), (0.002, -0.014)]
    for (u0, v0), (u1, v1) in zip(inner, inner[1:]):
        add_capsule(bm, (u0, v0, 0.0075), (u1, v1, 0.0075), 0.0028, 0.0026, frame)
    # Lobe and the small flap in front of the ear hole.
    add_sphere(bm, (0.005, -0.034, 0.005), 1.0, (0.0095, 0.0085, 0.0055), frame)
    add_sphere(bm, (-0.014, -0.008, 0.007), 1.0, (0.0040, 0.0055, 0.0038), frame)

    name = "fix_ear_" + ("L" if side > 0 else "R")
    return fuse(name, bm, voxel=0.0011, smooth=0.5, smooth_iterations=3, tris=EAR_TRIS, col=col)


def face_y(x, z, face_bvh):
    """Where the face surface is, straight in front of (x, z)."""
    hit = face_bvh.ray_cast(Vector((x, -0.5, z)), Vector((0, 1, 0)))
    return hit[0].y if hit[0] is not None else -0.16


def build_nose(col, face_bvh):
    """Starts just below the eyes, with a rounded tip and small nostril wings. Sunk into the face."""
    bm = bmesh.new()
    root_z, tip_z, base_z = EYE_Z - 0.006, 1.371, 1.360
    root_y = face_y(0, root_z, face_bvh)
    tip_face = face_y(0, tip_z, face_bvh)

    # Bridge: narrow at the root, wider toward the tip, standing a few millimeters off the face.
    add_capsule(bm, (0, root_y + 0.003, root_z), (0, tip_face - 0.013, tip_z + 0.008), 0.0066, 0.0098)
    # Tip, a soft ball, a little wider than deep.
    add_sphere(bm, (0, tip_face - 0.016, tip_z), 1.0, (0.0118, 0.0105, 0.0098))
    # Nostril wings, set back and a little lower.
    for sx in (-1, 1):
        wing_face = face_y(sx * 0.013, base_z + 0.004, face_bvh)
        add_sphere(bm, (sx * 0.0128, wing_face - 0.007, base_z + 0.005), 1.0, (0.0074, 0.0095, 0.0068))
    # Columella: the bit between the nostrils, under the tip.
    add_capsule(bm, (0, tip_face - 0.012, base_z - 0.001), (0, tip_face - 0.002, base_z + 0.001), 0.0042, 0.0042)
    # Anchor: sunk into the face so the nose grows out of it.
    add_sphere(bm, (0, tip_face + 0.004, (root_z + base_z) / 2), 1.0, (0.017, 0.008, 0.040))

    return fuse("fix_nose", bm, voxel=0.0010, smooth=0.7, smooth_iterations=16, tris=NOSE_TRIS, col=col)


# ---------------------------------------------------------------- head without the old nose and ears


def loose_parts(bm):
    seen, parts = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen:
                    seen.add(b.index)
                    stack.append(b)
        parts.append(comp)
    return parts


def build_head_without(col):
    """A copy of character_head with the old nose and ear pieces removed (face and neck stay)."""
    src = bpy.data.objects["character_head"]
    # After apply_fix, character_head holds the new parts; the original is kept as *_before_fix.
    source_mesh = bpy.data.meshes.get("character_head_before_fix") or src.data
    bm = bmesh.new()
    bm.from_mesh(source_mesh)
    bm.transform(src.matrix_world)
    bm.verts.ensure_lookup_table()
    drop = []
    for comp in loose_parts(bm):
        xs = [v.co.x for v in comp]
        ys = [v.co.y for v in comp]
        is_ear = min(abs(x) for x in xs) > 0.12
        is_nose = max(abs(x) for x in xs) < 0.03 and min(ys) < -0.17
        if is_ear or is_nose:
            drop.extend(comp)
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    face = BVHTree.FromBMesh(bm)
    mesh = bpy.data.meshes.new("fix_head")
    bm.to_mesh(mesh)
    bm.free()
    for mat in source_mesh.materials:
        mesh.materials.append(mat)
    ob = bpy.data.objects.new("fix_head", mesh)
    col.objects.link(ob)
    return ob, face


# ---------------------------------------------------------------- build and review


def build_all():
    col = fix_collection()
    head, face = build_head_without(col)
    parts = [head, build_nose(col, face)]
    for side in (1, -1):
        parts += [build_ear(side, col), build_hand(side, col)]
    return {ob.name: sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in parts}


OLD_PARTS = ("character_head", "character_inner_ears", "character_hands")
OLD_COL = "character_old_parts"


def fuse_into_head(head, parts):
    """Boolean-union the nose and ears into the head, so there is one closed skin surface.
    Overlapping parts left faces buried in the head; those bake black and showed as a dark
    line along the join (the owner's report of a gray line on the nose).
    The boolean reads inside and outside from the face normals, so they are made to point
    outward first (the original neck shell faces inward, and came out black after a union)."""
    for ob in [head] + list(parts):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
    for part in parts:
        mod = head.modifiers.new("union_" + part.name, "BOOLEAN")
        mod.operation, mod.solver, mod.object = "UNION", "EXACT", part
        mod.use_self = True  # the head is several overlapping shells (face, neck, eye sockets)
    deps = bpy.context.evaluated_depsgraph_get()
    fused = bpy.data.meshes.new_from_object(head.evaluated_get(deps))
    head.modifiers.clear()
    old = head.data
    head.data = fused
    bpy.data.meshes.remove(old)
    fused.name = "fix_head"
    return sum(len(p.vertices) - 2 for p in fused.polygons)


def _joined_mesh(name, parts, target):
    """One mesh from `parts` (world space), in the local space of `target`."""
    bm = bmesh.new()
    to_local = target.matrix_world.inverted()
    for ob in parts:
        part = bmesh.new()
        part.from_mesh(ob.data)
        part.transform(to_local @ ob.matrix_world)
        tmp = bpy.data.meshes.new("tmp")
        part.to_mesh(tmp)
        part.free()
        bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
        p.material_index = 0
    me.materials.append(bpy.data.materials[SKIN])
    return me


def _smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def weight_hands(ob):
    """Bind the new hands bone by bone. Weights copied from the old blocky hands put parts of the
    new fingers on the wrong bones, and the hands looked twisted on the site.
    Rig (left; right is mirrored in X): hand.L wrist to knuckles (z 0.748 to 0.670), index.L the
    index finger, fingers_01.L and fingers_02.L the other three (joint at z 0.639), thumb.L."""
    rig = bpy.data.objects["character_rig"]
    ob.vertex_groups.clear()
    for md in [m for m in ob.modifiers if m.type == "ARMATURE"]:
        ob.modifiers.remove(md)
    groups = {}

    def add(bone, index, w):
        if w <= 0.001:
            return
        if bone not in groups:
            groups[bone] = ob.vertex_groups.new(name=bone)
        groups[bone].add([index], w, "ADD")

    thumb_a, thumb_b = Vector((0.341, -0.066, 0.714)), Vector((0.333, -0.099, 0.651))
    for v in ob.data.vertices:
        co = ob.matrix_world @ v.co
        s = "L" if co.x > 0 else "R"
        p = Vector((abs(co.x), co.y, co.z))
        # Back to the unscaled design, where the thresholds below were measured.
        p = WRIST_L + Vector(((p - WRIST_L)[i] / HAND_SCALE[i] for i in range(3)))
        # Thumb: close to the thumb line and in front of the palm.
        ab = thumb_b - thumb_a
        t = max(0.0, min(1.0, (p - thumb_a).dot(ab) / ab.length_squared))
        thumb_d = (p - (thumb_a + ab * t)).length
        if thumb_d < 0.013 and p.y < -0.072 and t > 0.15:
            add(f"thumb.{s}", v.index, 1.0)
            continue
        if p.z > 0.735:  # wrist: blend into the forearm
            f = _smooth((p.z - 0.735) / 0.02)
            add(f"forearm.{s}", v.index, f)
            add(f"hand.{s}", v.index, 1 - f)
            continue
        finger = _smooth((0.676 - p.z) / 0.012)  # 0 on the palm, 1 past the knuckles
        add(f"hand.{s}", v.index, 1 - finger)
        if finger <= 0:
            continue
        if p.y < -0.066:
            add(f"index.{s}", v.index, finger)
        else:
            tip = _smooth((0.645 - p.z) / 0.012)
            add(f"fingers_01.{s}", v.index, finger * (1 - tip))
            add(f"fingers_02.{s}", v.index, finger * tip)
    world = ob.matrix_world.copy()
    ob.parent = rig
    ob.matrix_world = world
    md = ob.modifiers.new("armature", "ARMATURE")
    md.object = rig
    return {g.name: 0 for g in ob.vertex_groups}


def _fcurves(action):
    if getattr(action, "layers", None):
        return [c for layer in action.layers for strip in layer.strips for bag in strip.channelbags for c in bag.fcurves]
    return list(action.fcurves)


def straighten_finger_keys():
    """The idle, point, and wave clips turn fingers_01 and fingers_02 10-14 degrees. Made for the
    old tube fingers, that turn bends the new fingers sideways toward the legs (claws on the
    site). Hold those bones at rest in every clip; the new hands are already relaxed."""
    changed = 0
    for action in bpy.data.actions:
        for c in _fcurves(action):
            if "fingers_0" in c.data_path and c.data_path.endswith("rotation_quaternion"):
                rest = 1.0 if c.array_index == 0 else 0.0
                for k in c.keyframe_points:
                    k.co[1] = rest
                    k.handle_left[1] = k.handle_right[1] = rest
                c.update()
                changed += 1
    return changed


def apply_fix(rig_fn):
    """Swap the approved parts into the base body: the head gets the new nose and ears, the
    hands are replaced, the old inner ears move out of `character`. Old meshes are kept with a
    fake user. rig_fn: build_outfits.rig_part with its weight source bound, e.g.
    lambda ob: rig_part(ob, _body_weights())."""
    fix_col = bpy.data.collections[FIX_COL]
    fix_col.hide_viewport = fix_col.hide_render = False  # the boolean needs them in the depsgraph
    # Only the nose is fused: a boolean with the thin ear rims left jagged slivers. The ears sit
    # on the side of the head like the old ones, and the hair covers most of the join.
    head_tris = fuse_into_head(bpy.data.objects["fix_head"], [bpy.data.objects["fix_nose"]])
    swaps = {
        "character_head": ("fix_head", "fix_ear_L", "fix_ear_R"),
        "character_hands": ("fix_hand_L", "fix_hand_R"),
    }
    out = {"fused_head": head_tris, "finger_curves_straightened": straighten_finger_keys()}
    for target_name, parts in swaps.items():
        target = bpy.data.objects[target_name]
        old = target.data
        target.data = _joined_mesh(target_name + "_new", [bpy.data.objects[p] for p in parts], target)
        if bpy.data.meshes.get(target_name + "_before_fix"):
            bpy.data.meshes.remove(old)  # a re-run: the original is already kept
        else:
            old.name = target_name + "_before_fix"
            old.use_fake_user = True
        target.data.name = target_name
        if target_name == "character_hands":
            weight_hands(target)
        else:
            rig_fn(target)
        out[target_name] = sum(len(p.vertices) - 2 for p in target.data.polygons)
    old_col = bpy.data.collections.get(OLD_COL) or bpy.data.collections.new(OLD_COL)
    if old_col.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(old_col)
    ears = bpy.data.objects["character_inner_ears"]
    for col in list(ears.users_collection):
        col.objects.unlink(ears)
    old_col.objects.link(ears)
    old_col.hide_viewport = old_col.hide_render = True
    bpy.data.collections[FIX_COL].hide_viewport = bpy.data.collections[FIX_COL].hide_render = True
    return out


def show_fix(on=True):
    """Shows the design parts in the rest pose, with the new head parts and hands in place of the old."""
    scene = bpy.context.scene
    rig = bpy.data.objects["character_rig"]
    rig.data.pose_position = "REST" if on else "POSE"
    for name in ("character_export", "character_export_lod1", "character_final", "character_lod1"):
        col = bpy.data.collections.get(name)
        if col:
            col.hide_viewport = col.hide_render = on if name != "character_final" else col.hide_viewport
            if name == "character_final":
                for ob in col.objects:
                    if ob.type == "MESH":
                        ob.hide_render = ob.hide_viewport = on
    base = bpy.data.collections["character"]
    base.hide_viewport = base.hide_render = not on
    for name in OLD_PARTS:
        ob = bpy.data.objects[name]
        ob.hide_viewport = ob.hide_render = on
    fix = bpy.data.collections[FIX_COL]
    fix.hide_viewport = fix.hide_render = not on
    for name in ("preview_sun", "preview_rim"):
        light = bpy.data.objects.get(name)
        if light:
            light.hide_render = False
    scene.frame_set(0)


# ---------------------------------------------------------------------------------------------
# Hands, second version (2026-12-26): slimmer palm, knuckles, fingers of different lengths, and a wrist
# that runs into the arm. Built on the joints of the rig. Run apply_hands() after apply_fix() and
# build_outfits.py, then the export steps. It changes only the hands and the bare forearms.
# ---------------------------------------------------------------------------------------------

HAND2_TRIS = 1250
WRIST = Vector((0.3368, -0.0373, 0.7482))
UP_ARM = (Vector((0.2662, -0.0015, 0.9327)) - WRIST).normalized()
# Per finger: knuckle, bone lengths, radius at the base, sideways lean, extra curl (degrees).
FINGERS = {
    "index": ((0.3525, -0.0800, 0.6690), (0.034, 0.021, 0.016), 0.0087, 2.0, 0),
    "middle": ((0.3545, -0.0600, 0.6660), (0.037, 0.024, 0.017), 0.0089, 0.5, 1),
    "ring": ((0.3535, -0.0403, 0.6690), (0.034, 0.022, 0.016), 0.0084, -1.2, 3),
    "little": ((0.3505, -0.0222, 0.6750), (0.027, 0.017, 0.014), 0.0074, -3.5, 5),
}
CURL = (7, 12, 9)
THUMB = [Vector(p) for p in ((0.3400, -0.0560, 0.7240), (0.3350, -0.0815, 0.6960), (0.3315, -0.0965, 0.6690), (0.3290, -0.1030, 0.6500))]
THUMB_R = (0.0125, 0.0103, 0.0091, 0.0076)


def finger_points(name):
    start, lengths, _, lean, extra = FINGERS[name]
    point = Vector(start)
    direction = Vector((0.0, -math.sin(math.radians(lean)), -1.0)).normalized()
    points = [point]
    for length, bend in zip(lengths, CURL):
        direction = (Matrix.Rotation(math.radians(bend + extra), 3, "Y") @ direction).normalized()
        point = point + direction * length
        points.append(point)
    return points


def build_hand2(side, col):
    bm = bmesh.new()
    m = Matrix.Diagonal((side, 1, 1, 1))
    # Wrist: an oval, wider than thick, running up into the forearm.
    for dy in (-0.0080, 0.0, 0.0080):
        add_capsule(bm, WRIST + UP_ARM * 0.040 + Vector((0, dy * 0.3, 0)), WRIST + Vector((0.001, dy, 0)), 0.0165, 0.0158, m)
    # Back of the hand: one bone to each knuckle, spreading out of the wrist.
    for (name, (start, _, r, _, _)), dy in zip(FINGERS.items(), (-0.0125, -0.0045, 0.0045, 0.0120)):
        k = Vector(start)
        add_capsule(bm, WRIST + Vector((0.003, dy - 0.001, -0.004)), k + Vector((-0.0015, 0, 0.004)), 0.0140, 0.0112, m)
        add_sphere(bm, k + Vector((0.0022, 0, 0.001)), r * 1.03, matrix=m)  # knuckle
    add_sphere(bm, (0.3465, -0.0500, 0.6980), 1.0, (0.0125, 0.0330, 0.0300), m)
    # The two soft pads of the palm.
    add_sphere(bm, (0.3375, -0.0660, 0.7030), 1.0, (0.0125, 0.0150, 0.0250), m)
    add_sphere(bm, (0.3405, -0.0230, 0.7020), 1.0, (0.0115, 0.0105, 0.0270), m)
    for name, (_, _, r, _, _) in FINGERS.items():
        points = finger_points(name)
        radii = (r, r * 0.95, r * 0.86, r * 0.76)
        for a, b, ra, rb in zip(points, points[1:], radii, radii[1:]):
            add_capsule(bm, a, b, ra, rb, m)
        add_sphere(bm, points[1], r * 0.99, matrix=m)  # middle joint
    for a, b, ra, rb in zip(THUMB, THUMB[1:], THUMB_R, THUMB_R[1:]):
        add_capsule(bm, a, b, ra, rb, m)
    add_sphere(bm, THUMB[2], THUMB_R[2] * 1.05, matrix=m)
    return fuse("fix_hand_" + ("L" if side > 0 else "R"), bm, voxel=0.0010, smooth=0.6, smooth_iterations=8, tris=HAND2_TRIS, col=col)


def _near(p, points):
    best = (9.0, 0.0)
    for i, (a, b) in enumerate(zip(points, points[1:])):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        best = min(best, ((p - (a + ab * t)).length, i + t))
    return best


def hand_weights(p):
    """Bone weights of a point on the left hand. All four fingers bend at both joints: the end of the
    index finger follows fingers_02, whose joint is at the same height, so index and fingers_01
    must curl by about the same angle."""
    arm = _smooth(((p - WRIST).dot(UP_ARM) + 0.010) / 0.026)
    if arm > 0:
        return {"forearm": arm, "hand": 1 - arm}
    lines = {n: finger_points(n) for n in FINGERS}
    name, (gap, _) = min(((n, _near(p, pts)) for n, pts in lines.items()), key=lambda i: i[1][0])
    thumb_gap, along = _near(p, THUMB)
    if thumb_gap < gap and p.y < -0.060:
        w = _smooth((along - 0.35) / 0.75) * _smooth((0.0200 - thumb_gap) / 0.006)
        return {"thumb": w, "hand": 1 - w}
    knuckle = FINGERS[name][0][2]
    bend = _smooth((knuckle + 0.004 - p.z) / 0.015)
    tip = _smooth((0.6440 - p.z) / 0.014)
    base = "index" if name == "index" else "fingers_01"
    return {"hand": 1 - bend, base: bend * (1 - tip), "fingers_02": bend * tip}


def weight_hands2(ob):
    rig = bpy.data.objects["character_rig"]
    ob.vertex_groups.clear()
    for md in [m for m in ob.modifiers if m.type == "ARMATURE"]:
        ob.modifiers.remove(md)
    for v in ob.data.vertices:
        co = ob.matrix_world @ v.co
        s = "L" if co.x > 0 else "R"
        for bone, w in hand_weights(Vector((abs(co.x), co.y, co.z))).items():
            if w > 0.001:
                g = ob.vertex_groups.get(f"{bone}.{s}") or ob.vertex_groups.new(name=f"{bone}.{s}")
                g.add([v.index], w, "REPLACE")
    world = ob.matrix_world.copy()
    ob.parent = rig
    ob.matrix_world = world
    ob.modifiers.new("armature", "ARMATURE").object = rig


ARM_LENGTH = 0.2009
TAPER = 0.58


def taper_arms():
    """Center the bare forearms on the arm bones and slim them toward the wrist, so they run into the
    hand. They are cut from the jacket sleeves, which hang off to one side of the bones: that left
    the wrist beside the arm, with the open end of the arm showing."""
    ob = bpy.data.objects["outfit_casual_arms"]
    if ob.get("tapered"):
        return
    elbow = WRIST + UP_ARM * ARM_LENGTH
    down = -UP_ARM
    rows = []
    for v in ob.data.vertices:
        s = 1 if v.co.x > 0 else -1
        p = Vector((v.co.x * s, v.co.y, v.co.z))
        rows.append((v, s, p, (p - elbow).dot(down) / ARM_LENGTH))

    def middle(t):
        near = [p - (elbow + down * u * ARM_LENGTH) for _, s, p, u in rows if s > 0 and abs(u - t) < 0.12]
        if len(near) < 6:
            return None
        axis = [sorted(q[i] for q in near) for i in range(3)]
        off = Vector([(a[0] + a[-1]) / 2 for a in axis])
        return off - down * off.dot(down)

    steps = [(t / 10, middle(t / 10)) for t in range(0, 11)]
    steps = [(t, m) for t, m in steps if m is not None]
    for v, s, p, t in rows:
        if t <= 0:
            continue
        u = min(t, 1.0)
        lo = max((x for x in steps if x[0] <= u), default=steps[0], key=lambda x: x[0])
        hi = min((x for x in steps if x[0] >= u), default=steps[-1], key=lambda x: x[0])
        mix = 0 if hi[0] == lo[0] else (u - lo[0]) / (hi[0] - lo[0])
        off = lo[1].lerp(hi[1], mix)
        base = elbow + down * t * ARM_LENGTH
        q = p - base - off
        q = base + off * (1 - _smooth(u / 0.7)) + q * (1 - TAPER * u * u)
        v.co = Vector((q.x * s, q.y, q.z))
    ob["tapered"] = True


def apply_hands():
    """Swap only the hands. The head is left as it is."""
    col = fix_collection()
    parts = [build_hand2(s, col) for s in (1, -1)]
    target = bpy.data.objects["character_hands"]
    old = target.data
    target.data = _joined_mesh("character_hands_new", parts, target)
    old.name, old.use_fake_user = "character_hands_v1", True
    target.data.name = "character_hands"
    weight_hands2(target)
    taper_arms()
    col.hide_viewport = col.hide_render = True
    return sum(len(p.vertices) - 2 for p in target.data.polygons)
