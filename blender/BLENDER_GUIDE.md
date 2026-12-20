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
- Chair at the desk, turned a little. Its back stays low enough that it does not hide anything on the desk.
- Bed along the right wall, low and simple, with the headboard against the back wall under the window.
- Wardrobe in the back-left corner, doors facing the camera. The character stands partly in front of it.
- Guitar on a stand by the window, in the gap between the desk and the bed. The desk must not hide it from the camera. Leave standing room in front of it.
- Keep a clear walking path, about 0.5 m wide, from the character to the guitar, chair, wardrobe, and bed. The character passes in front of the chair and stays behind y = 0.
- Bookshelf on the back wall above the desk, with books as instanced boxes.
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

## Character actions (planned, not built yet)
The site moves the character around the room. The clips only move the body.

| Clip | What it shows | Length |
|---|---|---|
| `walk` | calm walk on the spot, loops cleanly | about 1 second per loop |
| `guitar_take` | reaches out and lifts the guitar off the stand | about 1.5 seconds |
| `guitar_play` | holds the guitar and strums, loops cleanly | under 3 seconds per loop |
| `chair_sit` | steps to the side of the chair and sits down on it | about 1.5 seconds |
| `type` | hands on the laptop keys, loops cleanly | under 3 seconds per loop |
| `wardrobe_open` | takes the handle and opens the doors | about 1.5 seconds |
| `bed_sit` | turns and sits on the edge of the bed | about 1.5 seconds |
| `bed_sleep` | swings the legs up, lies back on the pillow, and holds still | about 2 seconds |

Clip rules:
- Work in a copy of `character.blend` until the result is approved. Never edit the original directly.
- Pose first: render still pictures of the final pose in the real room, from the site camera (`cam_front`), and get an OK before animating.
- Every clip starts in the rest pose of `idle`, so clips blend without a jump. Loops such as `guitar_play` and `type` start in the last pose of the clip before them.
- `walk` stays on the spot. Keep the stride matched to about 1 m per second so the feet do not slide.
- The same clip played backward puts the object back and stands the character up.
- Make each clip against the real room, at the real object positions. Hands must meet the guitar neck, wardrobe handle, and laptop keys.
- Keep the same 28 bones. Ask before adding any.

Objects the character uses:
- They stay in `room.glb` as separate meshes, each with its origin where it is held or turns: `guitar_body`, `wardrobe_door_left`, `wardrobe_door_right`. The guitar stand and the chair stay in place.
- The site attaches the guitar to the hand bone while it is held, so it is never modeled twice.
- Moving objects must not leave a shadow behind. Bake the room shell and the stand without the guitar, and give the guitar a soft shadow of its own.
- The wardrobe needs a finished inside: back, sides, a rail, and a few simple hanging clothes. Stay within the wardrobe budget.
- Turn the chair about 35 to 40 degrees (16 degrees now) in `build_room.py` and rebuild the room, so the seated character is seen from the side. Check that the knees fit under the desk, and that part of the screen stays in view.
- For sleeping, the head lies on the pillow with the face toward the camera. The blanket must be its own mesh with a second shape that covers a lying body. The character needs a closed-eyes shape, because the face has no eye bones.
- The seat and mattress heights must suit the character: about 0.45 m for the chair and 0.43 m for the bed.

## Outfits
- Body and each outfit are separate meshes on the same armature.
- All outfits must be weighted to the same bones, at the same scale and origin.
- Name outfit meshes with the prefix `outfit_`, for example `outfit_work`, `outfit_rainy`, `outfit_going_out`. Only the default outfit is visible on export.
- Keep outfits on a shared color atlas where possible.
- Only one outfit is visible at a time, so count the body plus the largest outfit against the character budget, not the sum of all outfits.
- Check each outfit in every animation. Sitting bends the hips the most, so check jackets and long tops there first.
- Put all outfit meshes in `character.glb`, not separate files.

## Wardrobe model
- Parts: `wardrobe_body`, `wardrobe_door_left`, `wardrobe_door_right`, `wardrobe_handle`.
- Origin at the bottom center of the body. Doors pivot on their outer edges, so they open correctly. They turn a few degrees now, and up to about 75 degrees once the character opens them.
- Use the shared room atlas. No separate texture for the wardrobe.
- The inside is empty for now and hidden behind the closed doors. It needs a rail and simple clothes before the doors can open wide.
- Export the wardrobe with the room (`room.glb`), not as a separate file.

## Props
- **Guitar:** a simple body, neck, and a few strings. Keep the stand separate or simple.
- **Bookshelf:** plain shelf boards. Books are separate instanced boxes with spine colors. Use shared spine textures, not cover art.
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
- Build the room with blender/source/build_room.py. Positions and colors are at the top of the file. Use `samples=0` for a quick blockout and `samples=40` for the final bake.
- After moving anything, update room_blockout_reference.svg and src/scene/views.ts to match.
- Save the .blend file after each stage so work can be reverted.
- Do not overwrite a file in public/models/ without asking first.
- If a Blender command fails, report the error and wait for direction rather than trying random fixes.
- Ask before adding add-ons or changing Blender preferences.
- Ask before using real cover art or project images.