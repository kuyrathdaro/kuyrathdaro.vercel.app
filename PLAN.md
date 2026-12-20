# PLAN.md: 3D Playful Portfolio

## Goal
A fun, personal 3D site set in a small room. The visitor explores a desk, a bed, a bookshelf, a guitar, a wardrobe, and a character. The room fills the window and is the main experience. There is no sidebar menu: the visitor clicks objects, and the content opens as normal HTML in a small card over the room. The site must stay smooth on mid-range laptops and phones, and it must not cause motion discomfort.

## Scope
- **Phase 1 (build first):** one room with the desk, lamp, character, loading screen, and the Experiments section.
- **Phase 2:** add the bed, guitar, bookshelf, wardrobe, day/night toggle, and character outfits. Last step: character actions, where the character walks to objects and uses them.
- **Phase 3 (optional, only if Phase 1 and 2 feel complete):** a small hub world beyond the room.

## Scene layout (Phase 1 and 2)
The room is a closed box: four walls, a floor, a ceiling, and one window. The camera is fixed inside the room at about eye height, looking at the desk, with a 60 degree field of view and a small downward angle that never changes. Walls and the horizon give the eye a stable frame.

Objects and their roles:
- **Desk:** the focal point. Holds the laptop, desk lamp, sketchbook, and contact card.
- **Desk chair:** low enough to keep the desk in view. Not clickable yet. Later, clicking it makes the character sit down.
- **Laptop:** opens **Experiments** (screen shows a looping preview or still).
- **Desk lamp:** click to toggle day and night. Also opens the **About** note at night, or a short tip during the day.
- **Sketchbook:** opens **Build log** entries.
- **Currently:** opened by the three flat "reading now" books on the lower shelf.
- **Contact card:** opens **Say hi** (a simple message form or a mailto link).
- **Bed:** simple shape along the right wall, with the headboard against the back wall under the window. Click for a short "sleep" note or easter egg.
- **Guitar on stand:** by the window, in the gap between the desk and the bed. Hover tilts it a few degrees. Click plays a short strum (sound off by default).
- **Bookshelf:** wall shelf above the desk with the "Want to read" books. Hover pulls a book out a few millimeters. Click opens title, author, reason, and link.
- **Wardrobe:** in the back-left corner, partly behind the character. Click opens the outfit card. Doors open a few degrees on click. Later, the character opens them.
- **Window:** shows day or night sky, matching the lamp state.
- **Character:** stands left of the desk, in front of the wardrobe. Waves when clicked, points at the laptop for Experiments, and turns their head toward any other open object. Later, they walk around and use objects (see Character actions).

## Sections (HTML content, not 3D)
- **Experiments:** each Blender model, shader, or character test, with a short note on what was tried.
- **Build log:** how the site was made, what broke, and what was learned.
- **About:** short bio and taste (references, colors, artists).
- **Currently:** what you are reading, listening to, or learning this month.
- **Say hi:** contact card or message form.
- **Want to read:** the bookshelf list, also available as a plain list on the page.

## Content data
Keep all editable content in simple data files so it can change without touching the 3D model:
- `src/data/experiments.json`
- `src/data/buildlog.json`
- `src/data/books.json`
- `src/data/currently.json`
- `src/data/outfits.json` (outfit names and notes for the wardrobe)
- `src/data/site.json` (title, intro, loading text, and section names)
- `src/data/notes.json` (bed and guitar notes)
- `src/data/contact.json` (Say hi text and email)

## Performance budget

These are the limits for the whole site. Detailed per-asset budgets are in blender/BLENDER_GUIDE.md. If a change would break a limit, stop and ask me first.

### Triangles
Per-asset triangle budgets (desktop and phone) are in blender/BLENDER_GUIDE.md. The whole room must stay under 40,000 triangles on desktop and 15,000 on phone. Only the outfit being worn counts toward these totals. Check the totals against the guide after each export.

### File sizes (after compression)

| File | Limit |
|---|---|
| `room.glb` | under 3 MB |
| `character.glb` | under 2 MB |
| Props inside the room (individual) | under 300 KB |
| `_lod1` phone files | under 1 MB each |
| Any single texture on desktop | 1024 px or smaller |
| Any single texture on phone | 512 px or smaller |
| Content images (`.webp`) | under 200 KB each |
| Content JSON files | under 50 KB each |
| Sound files (`.mp3` or `.ogg`) | under 500 KB each |

### Rendering and draw calls

| Measure | Desktop | Phone |
|---|---|---|
| Draw calls, whole room | under 150 | under 80 |
| DPR | up to 1.5 | 1 |
| Textures in use at once | 2 atlases (room, character) | 2 atlases, smaller |
| Real-time lights | none, or one ambient and one directional at most | none |
| Real-time shadows | none | none |

### Frame rate
- Desktop: about 60 fps while idle and while dragging.
- Phone: 30 fps or more.
- Check with DevTools Performance and 4x CPU throttling.

### Load budget (first view)
- The HTML content is readable before the 3D finishes.
- `room.glb` and `character.glb` load before the room appears. Everything else loads after.
- Total data for the first view should stay under about 5 MB on desktop and about 3 MB on phone, including the room and character.

## Loading
- The HTML content is ready first. The name shows at once, and "Skip 3D" opens the full content list before any 3D loads.
- A loading screen shows progress for the room and the character: a progress bar with a percentage and one short line of text, such as "Setting up the room." It uses plain CSS and one small image, with no 3D.
- The loader fades out when the room is ready. Under reduced motion, it switches instantly.
- A "Skip 3D" link is always available, on the loader and at the top of the page. It goes straight to the HTML content.
- If the room has not loaded after 15 seconds, the static fallback image and HTML content are shown instead.
- All furniture, including the bed, guitar, bookshelf, and wardrobe, is inside `room.glb`. All outfits are inside `character.glb`. Each file loads once.
- Sound files are the only assets loaded later, and only after a visitor action.
- Phone: load the `_lod1` files only.

## Day and night
- One state value controls the room: `day` or `night`.
- Night: colors darken and warm slightly, the lamp uses an emissive glow, the window shows a dark sky.
- Day: original bright palette, window shows daylight.
- Use one palette with a tint or value change, not two full texture sets.
- No real-time lights. Light pools are baked into the desk and bed textures.
- Fade over about 0.5 seconds. Reduced motion or still mode: instant switch.
- Remember the visitor's choice in the browser. Optional: start in night mode if the system is set to dark.

## Wardrobe (Phase 2)
- Clicking the wardrobe opens a small card over the scene with outfit thumbnails and a short note for each (for example: "work," "rainy day," "going out").
- Picking an outfit fades the character to the new outfit over about 0.5 seconds, then plays the idle pose.
- The wardrobe doors rotate a few degrees on click, with no camera movement. Under reduced motion, the doors appear open instantly.
- Outfits are meshes inside `character.glb`. Switching outfits does not download a new file.
- The inside is hidden behind the closed doors for now. It needs a rail and simple hanging clothes before the character can open the doors wide.
- Start with three to five outfits.
- The wardrobe is the main place to change clothes. Decide later whether a small button on the page should also work.

## Character
- Style: stylized, low-poly, baked PBR-style textures, limited palette (two or three main colors plus one accent), clean silhouette.
- Rig: about 20 to 30 bones, automatic weights, checked at shoulders, hips, and knees.
- Animations (small and slow):
  - `idle`: breathing, under 3 seconds
  - `wave`: about 1.5 seconds, plays when the visitor clicks the character
  - `point`: about 1 second, points toward the laptop when Experiments is active
- Outfits: body and outfit pieces are separate meshes on the same armature. Only one outfit is visible at a time. Switching toggles visibility, with no animation change.

## Character actions (planned, not built yet)
Clicking an object makes the character walk to it and use it. Build this after the outfits, one action at a time, in this order: laptop, guitar, wardrobe, bed. The bed is last because it is the hardest. Approve still pictures of each pose before animating it.

| Click | The character | Card |
|---|---|---|
| Guitar | walks over, takes it off the stand, plays for a few seconds, then holds it | The guitar |
| Chair or laptop | walks over, sits down, and types for a few seconds | Experiments |
| Wardrobe | opens the doors, and changes when an outfit is picked | Wardrobe |
| Bed | walks over, sits on the edge, lies down, and sleeps under the blanket with eyes closed | The bed |

Sitting at the laptop:
- The chair is turned about 35 to 40 degrees, so the visitor sees the side of the face, the hands on the keys, and part of the screen, not just a back.
- The chair stays where it is. The character sits down on it without moving it.
- Clicking the character while they sit makes them look over their shoulder at the visitor.
- The camera stays on the whole room, which replaces the close view of the laptop.

Sleeping in the bed:
- The head is on the pillow under the window, so the face is in view. The blanket covers the body and the eyes are closed.
- They lie still. Breathing stays off, because idle motion is off by default.
- It works by day and by night. The bed does not switch the lights, because the lamp does that.
- Clicking the bed again, Back, or Escape wakes them up, and they return to their usual spot.

Possible later: reaching for the lamp, or taking a book off the shelf.

How every action works:
- It starts only from a visitor's click or tap. The character never walks on their own.
- The card opens at once. Content never waits for the animation.
- The camera stays on the whole room during an action, so the character is in view. Objects without an action keep their close view.
- Sequence: walk there, use the object, hold a still pose. Back, Escape, or a second click puts the object back and returns the character to their usual spot.
- Clicking something else at any time is fine. The character puts down what they hold and goes to the new object, with no queue of old clicks.
- A walk takes up to about 2.5 seconds at a calm pace, with a soft start and stop.
- Paths are a few fixed points around the chair, desk, and bed. No physics or pathfinding library.
- The character stays in the back half of the room, at least 1.5 m from the camera.
- Still mode and reduced motion: no walking. The character fades out and appears at the object in the final pose.
- Guitar sound plays only if the visitor has turned sound on.
- Without the 3D, every card still opens from the list.

## Rendering performance rules
- Canvas uses `frameloop="demand"`. Render only when something changes.
- DPR capped at `[1, 1.5]`.
- No real-time shadows. No post-processing (bloom, SSAO, depth of field).
- Toon or flat materials with baked lighting.
- Instance repeated objects (books, props) with `<Instances>`.
- Stop the render loop when the tab is hidden or the scene is off-screen.
- Unmount and dispose geometry, materials, and textures when a section is not needed.
- Phone version: lower-poly models, simpler materials, no particles, DPR 1.

## Motion and comfort rules
- The camera never moves without visitor input.
- Scrolling never moves the camera.
- No camera roll, tilt, shake, or head-bob. The horizon stays level.
- Hover effects are small: the guitar tilts a few degrees, a book pulls out a few millimeters.
- Dragging rotates the desk up to about 30 degrees each way, with spring-back.
- Clicking an object without a character action eases the camera to a close view in 0.6 to 0.9 seconds, with no overshoot.
- Still mode toggle disables all hover motion and camera moves except clicks.
- `prefers-reduced-motion` is respected: transitions become fades or instant changes, and idle motion stops.
- Idle motion is off by default or very subtle.
- The full rules are in CLAUDE.md.

## Sound
- Off by default.
- Optional guitar strum and soft ambient room tone, with a visible toggle.
- Sound starts only after the visitor clicks or taps something.

## Mobile
- The scene uses the phone version of each model.
- Tap replaces hover. Tapping an object opens its card below the room.
- The character and room stay visible; the camera does not move on its own.
- Keep a static fallback image if WebGL fails or the device is very weak.

## Accessibility and fallback
- All 3D content has a plain HTML equivalent: a section list that opens the same content without the scene. It shows after "Skip 3D", when the 3D cannot run, and when someone reaches it with the Tab key.
- Keyboard navigation works for all sections.
- Text contrast meets readable levels in both day and night modes.
- A "Skip 3D" link is at the top and on the loader.

## Acceptance criteria
- Desktop: about 60 fps while idle and while dragging.
- Mid-range phone: 30 fps or more.
- Every budget in the performance budget section is met.
- No camera movement without visitor input.
- Reduced motion and still mode both work.
- Day and night toggle works, and the choice is remembered.
- Every object opens its matching HTML section.
- Character actions (once built) can be interrupted at any time, and always end with the character and the object back in place.
- The HTML content works with no 3D at all.
- The loader shows progress and the fallback appears after 15 seconds if the room fails.
- Wardrobe outfit changes need no new file download.
- A two-minute session with several interactions causes no dizziness or eye strain.

## Build order
1. Project setup, fixed camera, loader, and HTML content. Room shell, desk, and lamp. Click the laptop to open Experiments.
2. Character with idle, wave, and point. Add Say hi.
3. Day and night toggle and the lamp behavior.
4. Bed, guitar, bookshelf, and wardrobe with hover and click.
5. Outfit switching from the wardrobe.
6. Sound option, phone version, and comfort settings.
7. Character actions: walk, then laptop, guitar, wardrobe, and bed, approved one at a time.
8. Hub world only if the room feels complete and you still want more.