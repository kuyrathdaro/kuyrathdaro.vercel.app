# Blender Guide: Room and Character for the 3D Portfolio

## Setup
- Blender 5.2 (or newer 5.x)
- Blender MCP add-on enabled (Edit → Preferences → Add-ons, the add-on you chose)
- Claude Code connected to the Blender MCP server (check with /mcp)
- Folder layout at the project root:
  - blender/source/ → .blend working files (keep these, never delete)
  - blender/reference/ → SVG blockouts and reference images
  - blender/previews/ → PNG renders for review
  - public/models/ → exported .glb files used by the website

## Ground rules for every model
- Units: metric, 1 unit = 1 meter.
- Apply all transforms (Ctrl+A → All Transforms) before export.
- Origin at the bottom center of the object, or the object's natural pivot.
- Names are lowercase with underscores: `room_walls`, `desk_lamp`, `character_body`, `guitar_body`, `wardrobe_body`.
- Style: stylized, clean silhouette, limited palette (two or three main colors plus one accent).
- No real-time lights or shadows in the final file. Bake lighting and light pools into textures.
- One material per object where possible. Share materials across similar objects.
- Mesh cleanup before export: remove loose vertices, merge by distance, avoid n-gons on curved surfaces, apply modifiers.

## Day and night materials
- Use one shared palette for the room. The night state changes a tint or value, not a second texture set.
- The lamp shade uses an emissive material for its glow. Do not add a real light for the lamp.
- Bake a soft light pool onto the desk and bed textures so the lamp reads in both states.
- Window: one simple plane with a daylight and night version of a single color or gradient.
- The room atlas alpha is not transparency. It holds how strongly the lamp lights each spot at night. `build_room.py` bakes it, and `src/scene/night.ts` sets the night tint and lamp color. Change the colors there without rebaking.

## Budgets

| Asset | Triangles (desktop) | Triangles (phone LOD) | Textures |
|---|---|---|---|
| Hero character | 20,000 to 25,000 | about 8,000 | 1024 px atlas (512 px on phone) |
| Room shell (walls, floor, ceiling, window) | under 2,000 | under 1,000 | 1024 px shared atlas |
| Desk | under 3,000 | under 1,500 | shared atlas |
| Desk chair | under 800 | under 400 | shared atlas |
| Bed | under 2,000 | under 1,000 | shared atlas |
| Guitar with stand | 2,000 to 4,000 | under 1,500 | shared atlas |
| Bookshelf with shelf | under 2,000 | under 1,000 | shared atlas |
| Wardrobe (body and doors) | under 1,500 | under 800 | shared atlas |
| Single book (instanced) | under 100 | under 50 | shared spine atlas |
| Lamp | under 1,000 | under 500 | shared atlas |
| Whole room (including wardrobe) | under 40,000 | under 15,000 | 1024 px or smaller |

Phone LOD versions are named with a `_lod1` suffix. These numbers are starting points. Check the result on a mid-range phone and adjust.

## Room layout (reference)
- Room is a closed box: four walls, a floor, a ceiling, and one window.
- Desk is the focal point, facing the camera, slightly left of center to leave room for the guitar.
- Gaming chair centered in front of the laptop, square to the desk. Its back stops at about 1 m, so the laptop screen stays in view.
- Laptop: a slim silver one with no logo (`make_laptop()`). Its screen shows the desktop of `src/components/scenes/LaptopScreen.tsx` in flat shapes: change the `os_*` colors and shapes when that wallpaper or dock changes. Keep the glass at 0.34 x 0.22 m, because the page is laid exactly over it. 596 triangles, 160 on the phone version.
- Bed along the right wall, low and simple, with the headboard against the back wall under the window.
- Wardrobe against the left wall (X -2.0 to -1.49, Y -0.32 to 0.52), doors facing into the room, with a handle on each door. The handles stand out far enough for the character's fingers; keep them in step with `BAR` in `src/scene/openWardrobe.ts`.
- Guitar on a stand against the back wall, halfway between the desk and the bed (0.70, 1.48). It must not block the way to the bed. The character takes it from the front, so leave standing room there.
- Keep a clear walking path, about 0.5 m wide, from the character to the guitar, chair, wardrobe, and bed. The character passes in front of the chair and stays behind y = 0.
- Tall bookshelf against the left wall, beside the wardrobe (Y 0.86 to 1.44, 1.85 m high), facing into the room, with books as instanced boxes on the third and fourth boards. `build_room.py` still models both at their old spots and `place()` moves them, so change `SHELF_AT` and `WARDROBE_AT`.
- After a change to the room, take new pictures for `public/room_fallback.webp` and `room_fallback_night.webp` (1181 x 1000), which show when the 3D cannot load.
- `sleep_cover` is the blanket raised over a lying body. The site hides it until the character sleeps.
- Picture frame on the back wall above the desk (center -0.38, 1.79, 1.56; 0.66 x 0.48 m), with a placeholder painting built from simple shapes.
- Anything the visitor can click must be inside the fixed camera view. The foot of the bed and the front half of the room are not.
- Lamp on the desk.
- Use the layout in blender/reference/room_blockout_reference.svg if it exists. If not, ask before placing objects.

## Character style guide
- **Primary style:** stylized with baked PBR-style textures. Soft shapes, clean materials, baked ambient occlusion and gentle detail.
- **Palette:** two or three main colors plus one accent. The silhouette must read in a single flat color.
- **Lighting:** bake a soft key light and shadow into the texture. Do not rely on real-time lights.
- **Details:** small eye highlights, a simple material change on shoes or belt, soft clothing edges.
- **Face:** simple eyes and a small expression set (idle and smile). Avoid heavy facial rigs.
- **Rig:** about 20 to 30 bones. Parent meshes with automatic weights, then check shoulders, hips, and knees.
- **Animations (small and slow):**
  - `idle`: slow breathing, under 3 seconds
  - `wave`: right hand raised and waved, about 1.5 seconds
  - `point`: arm extended toward the laptop, about 1 second, then hold
  - Planned clips for character actions are in the next section.

## Character actions (next, not built yet)
The site moves the character around the room. The clips only move the body.

| Clip | What it shows | Length |
|---|---|---|
| `walk` | calm walk on the spot, loops cleanly | about 1 second per loop |
| `chair_sit` | steps to the side of the chair and sits down on it | about 1.5 seconds |
| `type` | hands on the laptop keys, loops cleanly | under 3 seconds per loop |
| `wardrobe_open` | takes both handles and opens the doors wide, to about 75 degrees | about 1.5 seconds (the doors take at least 0.8 seconds) |
| `bed_sit` | turns and sits on the edge of the bed | about 1.5 seconds |
| `bed_sleep` | swings the legs up, lies back on the pillow, and holds still | about 2 seconds |

Clip rules:
- Work in a copy of `character.blend` until the result is approved. Never edit the original directly.
- Pose first: render still pictures of the final pose in the real room, from the site camera (`cam_front`), and get an OK before animating.
- Every clip starts in the rest pose of `idle`, so clips blend without a jump. Loops such as `type` start in the last pose of the clip before them.
- `walk` stays on the spot. Keep the stride matched to about 1 m per second so the feet do not slide.
- The same clip played backward puts the object back and stands the character up.
- Make each clip against the real room, at the real object positions. Hands must meet the guitar neck, wardrobe handle, and laptop keys.
- Keep the same 28 bones. Ask before adding any.

Objects the character uses:
- They stay in `room.glb` as separate meshes, each with its origin where it is held or turns: `guitar_body`, `wardrobe_door_left`, `wardrobe_door_right`. The guitar stand and `chair_base` stay in place; the site swivels `chair_seat` on it.
- The site moves the one guitar mesh into the playing pose, so it is never modeled twice.
- Moving objects must not leave a shadow behind. `bake_pass()` bakes the room and the stand with the guitar hidden, then the guitar on its own into the same atlas. Give the guitar a soft shadow of its own on the site.
- The wardrobe has a finished inside (`make_wardrobe_inside` in `build_room.py`): back panel, shelf with folded clothes, rail with the outfits hanging side-on, and shoes. Plain boxes without bevels, to stay within the wardrobe budget. The phone version drops the hangers and shoes and keeps one folded piece per stack.
- If the chair moves (`CHAIR` in `build_room.py`), change `SEAT` and `CHAIR_SPOT` in `src/scene/views.ts` too.
- Sitting and typing are made in code (`src/scene/useActing.ts` and `reachKeys.ts`), so the `chair_sit` and `type` clips are not needed. Picking up and playing the guitar is made the same way (`playGuitar.ts`), so there are no `guitar_take` and `guitar_play` clips.
- For sleeping, the head lies on the pillow with the face toward the camera. The blanket must be its own mesh with a second shape that covers a lying body. The character needs a closed-eyes shape, because the face has no eye bones.
- The seat and mattress heights must suit the character: about 0.45 m for the chair and 0.43 m for the bed.

## Outfits
- Body and each outfit are separate meshes on the same armature.
- All outfits must be weighted to the same bones, at the same scale and origin.
- Name outfit meshes with the prefix `outfit_`. The outfits are `outfit_work` (the default), `outfit_hoodie`, and `outfit_casual`. Only the default outfit is visible on export.
- Keep outfits on a shared color atlas where possible.
- Only one outfit is visible at a time, so count the body plus the largest outfit against the character budget, not the sum of all outfits.
- Check each outfit in every animation. Sitting bends the hips the most, so check jackets and long tops there first.
- Put all outfit meshes in `character.glb`, not separate files.

### The four outfits
| Outfit | Clothes | Shoes | Character total (triangles) |
|---|---|---|---|
| `outfit_work` (default) | black suit: blazer over a black tee, dark pants (the original look) | black leather, dark brown sole | about 19,600 |
| `outfit_hoodie` | off-white zip hoodie: hood lying down, dark drawstrings, front pocket, ribbed cuffs and hem; dark pants | white sneakers, red sole | about 20,900 |
| `outfit_casual` | white short-sleeve tee with bare forearms; blue jeans with rolled cuffs | tan suede sneakers, cream sole | about 19,500 |

- The base body keeps the head, hair, face, and hands. Each outfit swaps the parts it needs: the top always, and the pants and shoes where they differ. Hidden base parts are listed in `OUTFIT_HIDES` in the build script.
- All tops reuse the blazer's torso and arms, and the pants and shoes reuse the base shapes, so everything fits the body and the 28 bones exactly.
- Shoes keep the same shape in every outfit and only change color, so the feet and the walk cycle stay the same.
- Palette: black suit, white hoodie, white tee with blue jeans. The red soles on the hoodie sneakers are the only strong accent.

### How the outfits are built
- `blender/source/build_outfits.py` builds every outfit from the loose parts in the `character` collection. Change the script and run it again: it deletes and rebuilds the `outfit_*` collections.
- `show_outfit("work" | "hoodie" | "casual" | "final")` shows one outfit in the viewport and in renders. The outfits share one position, so only one can be visible at a time. To call it without rebuilding, paste this into Blender's Python console: `SKIP_BUILD = True; exec(open(r"D:/workspace/personal/kuyrathdaro.vercel.app/blender/source/build_outfits.py").read()); show_outfit("casual")`
- Run it in the working copy, `blender/source/character_outfits_wip.blend`, never in `character.blend`, until the outfits are approved.
- Cuffs, hems, the zip, and the pockets are fitted to the real cloth surface by ray casts, so they follow its shape. The short tee sleeves are cut with a plane halfway down the upper arm, and the bare forearms are the lower sleeves shrunk onto the arm bones.
- Review stills: `blender/previews/outfits_front.png`, `outfits_three_quarter.png`, and `outfits_shoes.png` (a close-up of the feet). Each one shows work, hoodie, and casual from left to right.
- Rigging: `rig_all()` in the build script copies the skin weights of the original rigged body (`character_body_old`) onto every loose part and outfit part (nearest point on the body, at most 4 bones per vertex), then binds it to `character_rig`. Run it again after every rebuild. `blender/previews/outfits_poses.png` shows each outfit in idle, wave, and point.
- Generated parts (cuffs, hems, pockets) are given outward-facing normals, and the zip strip faces forward. Faces pointing inward bake black.

### Export (build_character_export.py)
`blender/source/build_character_export.py` turns the rigged design parts into the files the site loads. Run these steps in order, after `build_outfits.py` has run (with `SKIP_BUILD = True` if nothing changed) and `rig_all()` is done:

1. `build_export_meshes()`: joins the parts into four meshes. `character_body` is the head, hair, face, and hands, with the `smile` shape key copied from the old body and set to 0. `outfit_work`, `outfit_hoodie`, and `outfit_casual` are one mesh each, with their own pants and shoes.
2. `unwrap()`: smart-projects all five meshes onto one shared UV layout (`uv_atlas`), with a 0.012 island margin so white clothes show no dark bleed.
3. `bake_all()` (it ends with `_borrow_colors()`, which gives faces too small for the atlas the color of a healthy neighbor, so they do not show as specks), or `bake_one(...)` for each mesh: a Cycles diffuse bake with the preview lights, 256 samples, and a 6 px margin, into `character_atlas` (1024 px, saved as `blender/source/character_atlas.png`). Each outfit is baked with only the body and that outfit visible, so outfits do not shadow each other.
4. `finish_materials()`: gives every mesh the single `mat_character` material with the atlas.
5. `build_lod1()`: decimated copies at 38% for the phone, sharing the same UVs, with a 512 px copy of the atlas (`character_atlas_512.png`). The phone version has no smile shape key, as before.
6. `export_all()`: writes `public/models/character.glb` and `character_lod1.glb` (rig, body, four outfits, the idle, wave, and point clips, Draco, and WebP). It sets the real selection, because the glTF exporter ignores a context override.

`show_export("casual", lod=False)` shows one outfit of the export meshes for checking.

Results (2026-12-26, with the second version of the hands):

| File | Size | Budget | Body + largest outfit (triangles) |
|---|---|---|---|
| `character.glb` | 520 KB | under 2 MB | 13,216 + 8,104 (hoodie, the largest) = about 21,300 |
| `character_lod1.glb` | 257 KB | under 1 MB | 5,022 + 3,178 (hoodie) = about 8,200 (slightly over the 8,000 target) |

- Previews of the exported, baked look: `blender/previews/outfits_export.png` and `outfits_export_lod1.png`.
- The site shows `outfit_work` and hides the other outfits on load (`src/scene/Character.tsx`). Outfits are switched in the site's dressing room menu (see PLAN.md, Wardrobe).
- New hands, ears, and nose are built by `build_character_fix.py` (see PLAN.md, "Character look"): simple shapes fused by a voxel remesh, smoothed, and decimated, so fingers and ear rims grow out of their base with no seam. `show_fix(True)` shows them in place of the old parts, in the rest pose. `apply_fix(rig_fn)` swaps them into `character_head` and `character_hands` (the old meshes are kept as `*_before_fix`, the old inner ears move to `character_old_parts`); then run the export steps. Applied on 2026-12-21. Old problem, for reference: the hands are a square palm with tube fingers stuck on, the ears are plain rings, and the nose is a long flat wedge. Check renders: `blender/previews/character_check_*.png`.
- Hands, second version (2026-12-26): run `apply_hands()` from `build_character_fix.py` after `apply_fix()` and `build_outfits.py`, then the export steps. It also slims the bare forearms once. The index finger and `fingers_01` must curl by about the same angle, because the end of the index follows `fingers_02`.
- White tops (2026-12-26): the tee and the hoodie have no parts of the suit's shirt front or turtleneck, because those baked dark lines (a V and a square bib). Each has its own round neck (`round_neck`), and the tee has its own sleeve edges (`sleeve_hem`). New parts must be attached with `rig_part`, or they stay still while the character moves. `LIGHT_FLOOR` (0.93) keeps folds in white cloth light.
- The working copy `character_outfits_wip.blend` is now the real source. Once the result is approved in the site, replace `character.blend` with it.

## What is in character.blend
Only the `character_export` collection (or `character_export_lod1` for the phone file), plus `character_rig`, is exported. Everything else is a working part or a helper, and none of it reaches the site.

| Collection | Contents | Exported |
|---|---|---|
| `character_export` | `character_body` (head, hair, face, hands) and `outfit_work`, `outfit_hoodie`, `outfit_casual`, baked into the atlas | yes, to `character.glb` |
| `character_export_lod1` | the same four meshes with the `_lod1` suffix | yes, to `character_lod1.glb` |
| `character_final` | `character_rig` (28 bones, exported with both files) and `character_body_old`, the original joined body, which is the source of the skin weights | rig only |
| `character_lod1` | `character_body_lod1_old`, the original phone body | no |
| `character` | the loose source parts (head, hair, eyes, blazer, pants, shoes) | no |
| `outfit_work`, `outfit_hoodie`, `outfit_casual` | rigged outfit design parts (`outfit_work` holds only the dress shoes) | no, joined into the export meshes |
| `preview_only` | preview cameras (`cam_front`, `cam_three_quarter`, `cam_head`, `cam_scale`, `wip_cam_back`), `preview_sun`, `preview_rim`, and `preview_disc` | no |
| `scale_reference` | `ref_desk_74cm` and `ref_mug_9cm` | no |

- The desk and mug are scale references only, for the scale check and `character_scale.png`. Keep them for the pose work: the 74 cm desk is a quick check of hand and knee height for sitting and typing, before testing in the real room.
- The preview lights are turned off for rendering by default. Turn on `preview_sun` and `preview_rim` when rendering the loose parts for review, or they render as flat color.
- Before each export, check that only the rig, the body, and the outfit meshes are in the file, by listing the names in the `.glb`.

## Wardrobe model
- Parts: `wardrobe_body`, `wardrobe_door_left`, `wardrobe_door_right`, `wardrobe_handle`.
- Origin at the bottom center of the body. Doors pivot on their outer edges, so they open correctly. On click the site turns them to about 75 degrees.
- Use the shared room atlas. No separate texture for the wardrobe.
- The inside is built: see "Objects the character uses". The doors and handle bake closed but are hidden from light rays during the bake (`visible_diffuse`, `visible_shadow`, and so on), so the inside is lit. Baking them open tinted the left door green from the wall.
- Triangles: with the plain inside, about 1,280 on desktop and 760 on the phone version (body, doors, and handle). An earlier version with bevelled clothes was about 1,980 and 1,730, over budget.
- Export the wardrobe with the room (`room.glb`), not as a separate file.

## Props
- **Guitar:** a realistic acoustic, built by `make_guitar` in `build_room.py` with real proportions: frets at their true spacing, neck joining the body at the 14th fret. It has the size and shape of an OM since 2026-12-26 (about 1 m long, 0.645 m string length, body 0.381 m wide and 0.10 m deep). `GUITAR_SIZE` (1.0) scales the whole guitar; change `SIZE` in `src/scene/playGuitar.ts` with it. No brand names or logos.
  - Triangles, with the stand: 3,919 on desktop and 1,414 on the phone version. That is right at the budget, so remove something before adding detail.
  - The wood grain and pickguard are procedural materials (`grain`) baked into the shared atlas. The top is plain spruce now. `grain` can still make a sunburst (`burst`), which uses an "edge" attribute (distance to the rim), removed after the bake.
  - Strings, frets, and the cream edging are thinner than a pixel. `pad_thin_parts()` gives each of their faces a small patch of its own in the atlas, and `widen_slivers()` makes sure the bake hits it. Without this they bake black or smeared.
  - The playing pose is made on the site (`src/scene/playGuitar.ts`), not in Blender. Still: `blender/previews/guitar_om_play.png`.
- **Bookshelf:** a tall floor shelf with plain boards, storage boxes, and a small plant, all baked. Books are separate instanced boxes with spine colors, drawn by the site. Use shared spine textures, not cover art.
- **Picture frame:** `picture_frame` in `room.glb`, part of the shared atlas. The painting is a placeholder made from simple shapes; swap it only for art the owner confirms.
- Thin bevels: a face that unwraps thinner than about a pixel bakes black. `unwrap()` widens such slivers on the wardrobe doors; the phone atlas is so small that `widen_slivers()` does this for every object there (not on desktop, where it blurs the rest). The build prints how many faces baked black; most of those are hidden undersides. On the character, `bake_all()` bakes a second flat-color pass on a magenta background, fills every texel no face baked from its neighbors, and keeps each texel at least 45% of its flat color (`SHADOW_FLOOR`). Overlapping parts (a panel laid over cloth, a nose pushed into the face) bake a dark crease: fuse them with a boolean or leave one out.
- **Bed:** a base, a mattress, and a pillow. Flat or toon colors.

## Workflow for Claude Code
1. Describe the target and the reference, including the reference file path.
2. Build a rough blockout at correct scale. Review the preview PNG.
3. Refine shapes, then materials, then cleanup.
4. Render a front view and a 3/4 view to blender/previews/. Confirm scale against a reference object (a pen is about 14 cm long).
5. Rig and animate the character only after the blockout is approved.
6. Export only after the previews and animation checks are approved.

## Export to GLB
Use these settings, or ask Claude Code to write an equivalent script. Confirm each option against the export dialog in Blender 5.2, since menu labels can change between versions.
- Format: glTF Binary (.glb)
- Include: selected objects, or the whole collection for the room
- Include animations for the character
- Transform: +Y up
- Apply modifiers: on
- Compression: Draco on
- Textures: JPEG or WebP where possible, max 1024 px
- Output paths:
  - public/models/room.glb (room, desk, chair, bed, lamp, guitar, bookshelf, wardrobe)
  - public/models/character.glb (with idle, wave, point, outfit meshes, and later the action clips)
  - phone versions with the `_lod1` suffix

Optimize after export if needed. Run `npx @gltf-transform/cli` (check its help for the optimize command) on a copy, never on the original.

## Checks before a model goes into the site
- [ ] Scale matches the reference object
- [ ] All transforms applied, origin in the correct place
- [ ] Triangle count within budget (Blender's statistics overlay)
- [ ] Textures load, no missing or pink materials in a glTF viewer (gltf-viewer.donmccurdy.com)
- [ ] Night state works without real lights (emissive lamp, baked light pool)
- [ ] Character: no bad deformation in any clip, especially hips and knees when sitting
- [ ] Outfit meshes line up with the body in every animation and use the `outfit_` prefix
- [ ] Wardrobe doors pivot correctly at every angle they are allowed to reach, without hitting the character or the wall
- [ ] Wardrobe is inside room.glb, not a separate file
- [ ] File size: room under 3 MB after compression, character under 2 MB, props under 300 KB, phone LOD under 1 MB
- [ ] Phone LOD exported and tested on a mid-range device
- [ ] Clip names match: idle, wave, point, and any action clips from the table
- [ ] Action clips: hands meet the object, feet do not slide, and loops have no visible jump
- [ ] Objects the character moves leave no baked shadow behind

## Notes for Claude Code
- Build the room with blender/source/build_room.py. Positions and colors are at the top of the file. Use `samples=0` for a quick blockout and `samples=128` for the final bake (about 5 minutes; at 40 the inside of the wardrobe doors can come out blotchy).
- After moving anything, update room_blockout_reference.svg and src/scene/views.ts to match.
- Save the .blend file after each stage so work can be reverted.
- Do not overwrite a file in public/models/ without asking first.
- If a Blender command fails, report the error and wait for direction rather than trying random fixes.
- Ask before adding add-ons or changing Blender preferences.
- Ask before using real cover art or project images.