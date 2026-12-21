"""Build the export meshes for character.glb and character_lod1.glb, bake the atlas, and export.

Run inside character_outfits_wip.blend after build_outfits.py has built and rigged the outfits:
    SKIP_BUILD = True
    exec(open(r".../blender/source/build_outfits.py").read())
    exec(open(r".../blender/source/build_character_export.py").read())
    build_export_meshes(); unwrap(); bake_all(); finish_materials(); build_lod1(); export_all()

Each step can be run on its own (the bake is slow). Output:
- character_body: head, hair, face (with the `smile` shape key), and hands.
- outfit_work, outfit_hoodie, outfit_casual, outfit_sleep: one joined mesh each, with its own
  pants and shoes. Only one outfit is shown at a time; the site hides the others.
- Everything shares one material and one 1024 px atlas (512 px on the phone version).
"""
import os

import bmesh
import bpy
from mathutils.kdtree import KDTree

ROOT = r"D:/workspace/personal/kuyrathdaro.vercel.app"
SOURCE = ROOT + "/blender/source/"
MODELS = ROOT + "/public/models/"
EXPORT_COL = "character_export"
LOD_COL = "character_export_lod1"
OUTFIT_NAMES = ("work", "hoodie", "casual", "sleep")
SHARED_BOTTOMS = ["character_pants", "character_shoes", "character_soles"]
LOD_RATIO = 0.38
BAKE_SAMPLES = 256


def _col(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def _clear(col_name):
    col = bpy.data.collections.get(col_name)
    if col:
        for ob in list(col.objects):
            bpy.data.objects.remove(ob, do_unlink=True)


def _sources():
    """Which rigged design parts make up each export mesh."""
    loose = [o for o in bpy.data.collections["character"].objects if o.type == "MESH"]
    skip = set(WORK_PARTS) | set(SHARED_BOTTOMS)
    parts = {"character_body": [o for o in loose if o.name not in skip]}
    by_name = {o.name: o for o in loose}
    outfit_cols = {k: list(bpy.data.collections[f"outfit_{k}"].objects) for k in OUTFIT_NAMES}
    parts["outfit_work"] = [by_name[n] for n in WORK_PARTS] + [by_name["character_pants"]] + outfit_cols["work"]
    parts["outfit_hoodie"] = outfit_cols["hoodie"] + [by_name[n] for n in SHARED_BOTTOMS]
    parts["outfit_casual"] = outfit_cols["casual"]
    parts["outfit_sleep"] = outfit_cols["sleep"]
    return parts


def _join_copies(name, sources, col):
    copies = []
    for src in sources:
        ob = src.copy()
        ob.data = src.data.copy()
        ob.hide_render = False
        col.objects.link(ob)
        ob.hide_set(False)
        copies.append(ob)
    target = copies[0]
    with bpy.context.temp_override(active_object=target, selected_editable_objects=copies,
                                   selected_objects=copies):
        bpy.ops.object.join()
    target.name = name
    target.data.name = name
    for uv in list(target.data.uv_layers):
        target.data.uv_layers.remove(uv)
    target.data.uv_layers.new(name="uv_atlas")
    arms = [m for m in target.modifiers if m.type == "ARMATURE"]
    for m in arms[1:]:
        target.modifiers.remove(m)
    return target


def _copy_smile(target):
    """Copy the `smile` shape key from the old character_body by matching rest positions."""
    old = bpy.data.objects.get("character_body_old")
    if not old or not old.data.shape_keys or "smile" not in old.data.shape_keys.key_blocks:
        return 0
    basis = old.data.shape_keys.key_blocks["Basis"]
    smile = old.data.shape_keys.key_blocks["smile"]
    kd = KDTree(len(basis.data))
    for i, p in enumerate(basis.data):
        kd.insert(p.co, i)
    kd.balance()
    target.shape_key_add(name="Basis")
    key = target.shape_key_add(name="smile")
    moved = 0
    for i, v in enumerate(target.data.vertices):
        _, j, d = kd.find(v.co)
        if d < 1e-4:
            off = smile.data[j].co - basis.data[j].co
            if off.length > 1e-7:
                key.data[i].co = v.co + off
                moved += 1
    key.value = 0.0  # neutral face at rest, as in the old export
    return moved


def build_export_meshes():
    old = bpy.data.objects.get("character_body")
    if old and old.users_collection[0].name == "character_final":
        old.name = "character_body_old"
    col = _col(EXPORT_COL)
    _clear(EXPORT_COL)
    out = {}
    for name, sources in _sources().items():
        ob = _join_copies(name, sources, col)
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        out[name] = tris
    out["smile_verts"] = _copy_smile(bpy.data.objects["character_body"])
    for c in ("character", "character_final", "character_lod1") + tuple(f"outfit_{k}" for k in OUTFIT_NAMES):
        bpy.data.collections[c].hide_viewport = True
        bpy.data.collections[c].hide_render = True
    return out


def _view3d():
    for area in bpy.context.window.screen.areas:
        if area.type == "VIEW_3D":
            return area, next(r for r in area.regions if r.type == "WINDOW")
    raise RuntimeError("No 3D viewport open")


FACE_UV_SCALE = 1.8  # skin, eyes, and lips get 1.8x the texel width, so the nose and ears bake smooth
FACE_MATERIALS = ("mat_skin", "mat_skin_shade", "mat_white", "mat_iris", "mat_dark", "mat_mouth", "mat_lip")


def _scale_face_uvs(scale=FACE_UV_SCALE):
    """Scale the UVs of the face and hand islands of character_body before packing. Packing keeps
    relative island sizes, so these parts get a bigger share of the atlas."""
    ob = bpy.data.objects["character_body"]
    me = ob.data
    uv = me.uv_layers["uv_atlas"].data
    for p in me.polygons:
        mat = me.materials[p.material_index]
        if mat and mat.name in FACE_MATERIALS:
            for li in p.loop_indices:
                uv[li].uv = uv[li].uv * scale


def _overlapping_faces():
    """Indices of faces whose UVs overlap another island, per export mesh (edit-mode operator)."""
    area, region = _view3d()
    with bpy.context.temp_override(area=area, region=region):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="DESELECT")
        bpy.ops.uv.select_overlap(extend=False)
        bpy.ops.object.mode_set(mode="OBJECT")
    out = {}
    for ob in bpy.data.collections[EXPORT_COL].objects:
        attr = ob.data.attributes.get(".uv_select_face")
        out[ob.name] = {i for i, d in enumerate(attr.data) if d.value} if attr else set()
    return out


def unwrap(margin=0.012):
    """Smart-project every export mesh together, so the islands share one atlas."""
    obs = list(bpy.data.collections[EXPORT_COL].objects)
    vl = bpy.context.view_layer
    if bpy.context.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for ob in vl.objects:
        ob.select_set(False)
    for ob in obs:
        ob.hide_set(False)
        ob.select_set(True)
    vl.objects.active = obs[0]
    area, region = _view3d()
    with bpy.context.temp_override(area=area, region=region):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=margin, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        _scale_face_uvs()
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(margin=margin, rotate=True)
        bpy.ops.object.mode_set(mode="OBJECT")
    # A wider projection angle for the skin gave fewer islands, but they folded over themselves
    # in the creases (wrong colors), so the skin keeps the normal angle. Report overlaps.
    return {name: len(faces) for name, faces in _overlapping_faces().items()}


def _atlas(name, size):
    old = bpy.data.images.get(name)
    if old and not old.get("export_v2"):
        old.name = name + "_old"
        old = None
    img = old or bpy.data.images.new(name, size, size, alpha=False)
    img["export_v2"] = True
    return img


def _set_bake_target(obs, img):
    mats = {m for ob in obs for m in ob.data.materials if m}
    for mat in mats:
        nodes = mat.node_tree.nodes
        node = nodes.get("bake_target") or nodes.new("ShaderNodeTexImage")
        node.name = "bake_target"
        node.image = img
        nodes.active = node


def bake_one(name, img, clear=False, passes=("DIRECT", "INDIRECT", "COLOR")):
    """Bake soft preview lighting and color for one export mesh, with only the base body and that
    mesh's outfit visible, so outfits sharing the same space do not shadow each other."""
    sc = bpy.context.scene
    export = bpy.data.collections[EXPORT_COL].objects
    showing = {"character_body", name if name != "character_body" else "outfit_work"}
    for ob in export:
        ob.hide_render = ob.name not in showing
        ob.hide_set(ob.name not in showing)
    target = bpy.data.objects[name]
    _set_bake_target([target], img)
    sc.render.engine = "CYCLES"
    sc.cycles.samples = BAKE_SAMPLES
    sc.render.bake.margin = 6
    sc.render.bake.use_clear = clear
    for n in ("preview_sun", "preview_rim"):
        bpy.data.objects[n].hide_render = False
    rig = bpy.data.objects["character_rig"]
    rig.data.pose_position = "REST"
    with bpy.context.temp_override(active_object=target, selected_objects=[target],
                                   selected_editable_objects=[target]):
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=set(passes),
                            use_clear=clear, margin=6)
    rig.data.pose_position = "POSE"


def _fill_unbaked(pixels, known, steps=400):
    """Grow baked texels into unbaked ones, one ring per step. Faces thinner than a texel at an
    island edge sample unbaked texels and showed as black triangles (nose, fingers, ears)."""
    import numpy as np

    pixels = pixels.copy()
    known = known.copy()
    for _ in range(steps):
        total = np.zeros_like(pixels)
        count = np.zeros(known.shape, dtype=np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), axis=(0, 1))
            total += np.roll(pixels, (dy, dx), axis=(0, 1)) * k[..., None]
            count += k
        grow = ~known & (count > 0)
        if not grow.any():
            break
        pixels[grow] = total[grow] / count[grow][:, None]
        known |= grow
    return pixels


SHADOW_FLOOR = 0.45  # no texel bakes darker than 45% of its flat color
SKIN_FLOOR = 0.8  # skin keeps at least 80%


def _skin_texel_color(base):
    """The flat-baked skin color, read at the UV center of a skin face of character_body."""
    import numpy as np

    ob = bpy.data.objects["character_body"]
    me = ob.data
    uv = me.uv_layers["uv_atlas"].data
    h, w = base.shape[:2]
    samples = []
    for p in me.polygons:
        mat = me.materials[p.material_index]
        if mat and mat.name == "mat_skin" and p.area > 2e-5:
            c = sum((uv[i].uv for i in p.loop_indices), uv[p.loop_indices[0]].uv * 0) / p.loop_total
            samples.append(base[min(h - 1, int(c.y * h)), min(w - 1, int(c.x * w)), :3])
            if len(samples) >= 40:
                break
    return np.median(np.array(samples), axis=0) if samples else None


def bake_all(floor=SHADOW_FLOOR):
    """Bake the lit atlas, then a flat-color atlas, and keep each texel at least `floor` times
    its flat color. Deep creases (between the fingers, the nostrils, where two clothing parts
    meet) get almost no light and baked black; the floor keeps them a soft shade instead."""
    import numpy as np

    img = _atlas("character_atlas", 1024)
    img.generated_color = (0, 0, 0, 1)
    old = bpy.data.images.get("character_atlas_flat")
    if old:
        bpy.data.images.remove(old)
    # The flat pass starts magenta and is never cleared, so texels no face baked stay magenta.
    flat = bpy.data.images.new("character_atlas_flat", 1024, 1024, alpha=False)
    flat.generated_color = (1, 0, 1, 1)
    names = ["character_body"] + [f"outfit_{k}" for k in OUTFIT_NAMES]
    for i, n in enumerate(names):
        bake_one(n, img, clear=(i == 0))
    for n in names:
        bake_one(n, flat, clear=False, passes=("COLOR",))
    _set_bake_target([o for o in bpy.data.collections[EXPORT_COL].objects], img)
    lit = np.empty(1024 * 1024 * 4, dtype=np.float32)
    base = np.empty_like(lit)
    img.pixels.foreach_get(lit)
    flat.pixels.foreach_get(base)
    lit = lit.reshape(1024, 1024, 4)
    base = base.reshape(1024, 1024, 4)
    # No material is magenta; texels at island edges come out part-magenta, so test loosely.
    known = ~((base[..., 0] > 0.5) & (base[..., 1] < 0.25) & (base[..., 2] > 0.5))
    # Skin gets a higher floor: dark creases at the nostrils and between the fingers read as
    # dirt on skin (a brown smudge on the nose on the site), while on cloth they read as folds.
    skin = _skin_texel_color(base)
    near_skin = np.linalg.norm(base[..., :3] - skin, axis=-1) < 0.06 if skin is not None else np.zeros(known.shape, bool)
    per_texel = np.where(near_skin, SKIN_FLOOR, floor)[..., None]
    lit[known] = np.maximum(lit[known], (base * per_texel)[known])
    lit = _fill_unbaked(lit, known)
    img.pixels.foreach_set(lit.ravel())
    img.update()
    img.filepath_raw = SOURCE + "character_atlas.png"
    img.file_format = "PNG"
    img.save()
    return names


def _final_material(name, img):
    mat = bpy.data.materials.get(name)
    if mat and not mat.get("export_v2"):
        mat.name = name + "_old"
        mat = None
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        bsdf = nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = 1.0
        tex = nodes.new("ShaderNodeTexImage")
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        mat["export_v2"] = True
    tex = next(n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE")
    tex.image = img
    return mat


def _assign(ob, mat):
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.material_index = 0


def finish_materials():
    img = bpy.data.images["character_atlas"]
    mat = _final_material("mat_character", img)
    for ob in bpy.data.collections[EXPORT_COL].objects:
        _assign(ob, mat)
        ob.hide_render = False
    bpy.context.scene.render.engine = "BLENDER_EEVEE"
    for n in ("preview_sun", "preview_rim"):
        bpy.data.objects[n].hide_render = True


def build_lod1(ratio=LOD_RATIO):
    old = bpy.data.objects.get("character_body_lod1")
    if old and old.users_collection[0].name == "character_lod1":
        old.name = "character_body_lod1_old"
    col = _col(LOD_COL)
    _clear(LOD_COL)
    small = _atlas("character_atlas_512", 512)
    big = bpy.data.images["character_atlas"]
    tmp = big.copy()
    tmp.scale(512, 512)
    small.scale(512, 512)
    small.pixels[:] = tmp.pixels[:]
    bpy.data.images.remove(tmp)
    small.filepath_raw = SOURCE + "character_atlas_512.png"
    small.file_format = "PNG"
    small.save()
    mat = _final_material("mat_character_lod1", small)
    out = {}
    for src in bpy.data.collections[EXPORT_COL].objects:
        ob = src.copy()
        ob.data = src.data.copy()
        ob.name = src.name + "_lod1"
        ob.data.name = ob.name
        col.objects.link(ob)
        if ob.data.shape_keys:
            ob.shape_key_clear()  # the phone version has no smile, as before
        dec = ob.modifiers.new("decimate", "DECIMATE")
        dec.ratio = ratio
        dec.use_collapse_triangulate = True
        bpy.context.view_layer.update()
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_move_to_index(modifier="decimate", index=0)
            bpy.ops.object.modifier_apply(modifier="decimate")
        _assign(ob, mat)
        out[ob.name] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return out


def show_export(which="work", lod=False):
    """Show the base body and one outfit of the export meshes (viewport and render)."""
    suffix = "_lod1" if lod else ""
    for col_name, active in ((EXPORT_COL, not lod), (LOD_COL, lod)):
        col = bpy.data.collections.get(col_name)
        if not col:
            continue
        col.hide_viewport = col.hide_render = not active
        for ob in col.objects:
            vis = ob.name in (f"character_body{suffix}", f"outfit_{which}{suffix}")
            ob.hide_set(not vis)
            ob.hide_render = not vis


def _export(path, objects):
    """Export the rig and `objects`. The glTF exporter reads the real selection (a context
    override is ignored), so the selection is set on the view layer."""
    rig = bpy.data.objects["character_rig"]
    vl = bpy.context.view_layer
    sel = objects + [rig]
    for ob in sel:
        for col in ob.users_collection:
            col.hide_viewport = False
        ob.hide_viewport = False
        ob.hide_set(False)
    for ob in vl.objects:
        ob.select_set(False)
    for ob in sel:
        ob.select_set(True)
    vl.objects.active = rig
    picked = sorted(o.name for o in vl.objects if o.select_get())
    if picked != sorted(o.name for o in sel):
        raise RuntimeError(f"selection mismatch: {picked}")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True,
        export_animations=True, export_animation_mode="ACTIONS", export_skins=True,
        export_morph=True, export_yup=True, export_image_format="WEBP",
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    )
    return os.path.getsize(path)


def export_all():
    full = [bpy.data.objects["character_body"]] + [bpy.data.objects[f"outfit_{k}"] for k in OUTFIT_NAMES]
    lod = [bpy.data.objects[o.name + "_lod1"] for o in full]
    return {
        "character.glb": _export(MODELS + "character.glb", full),
        "character_lod1.glb": _export(MODELS + "character_lod1.glb", lod),
    }
