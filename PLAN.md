# PLAN.md: 3D Playful Portfolio

## Goal
A fun, personal 3D site set in a small room that plays like a small 3D game. The visitor walks the character freely around the room and interacts with the desk, bed, bookshelf, guitar, and wardrobe. The room fills the whole window and is the main experience. There is no sidebar, no side column, and no menu beside the room: content opens as normal HTML in a small card over the room, and closing it returns to the full room. The site must stay smooth on mid-range laptops and phones, and it must not cause motion discomfort.

## Layout: the room fills the window
- Status (2026-12-22): done. The side column is gone on every screen size. The name and hint sit in the top left corner, and a section opens as a small dark card in the bottom right (at most 22rem wide and about half the window high, scrolling inside). The hint goes away after the first move or use. Still to come: game-style interactions in place of more of the cards, through the character actions.
- The canvas covers the whole window on every screen. On an upright phone only part of the room fits at that height, so the camera is close to the character and slides along with them (owner's request, 2026-12-26: "move around and zoom in, something like full screen"). See `followSpot` in `src/scene/views.ts` and `src/scene/CameraRig.tsx`.
- The name and a one-line hint sit small over a corner of the room, not in a column.
- Cards (section content) open over the room, in a corner or centered, and close with Back, Escape, or a click on the room. The room stays visible around the card.
- The full section list is not shown beside the room. There is no "Skip 3D" link (removed 2026-12-21 at the owner's request). The list stays reachable with the Tab key, and it shows as a normal page when the 3D fails, times out, or cannot run.
- The comfort buttons (Night, Still mode, Stop the camera) are hidden, at the owner's request (2026-12-22). They appear in the bottom left corner when the Tab key reaches them. Night is also switched with the desk lamp, and the system's reduced motion setting still turns on still mode.

## Every object has its own scene (2026-12-23, replaces the cards)
The owner's direction: no information cards over the room. Using an object zooms in to a scene of its own, with an Exit button (or Escape) back to the room. Where older sections of this plan mention a card or a camera that stays on the whole room, this section wins.

| Object | Its scene |
|---|---|
| Laptop | the character walks over and sits down, then the camera moves to the screen. The page is laid exactly over the 3D screen and looks like a small desktop (owner's request, 2026-12-26): a wallpaper of hills that turns to night with the room, an icon for the browser only, and one window at a time. It looks like a MacBook, without Apple's logo or artwork (owner's request, 2026-12-26): a menu bar with a clock, a start menu under the lamp, round red, yellow, and green window buttons, and a dock. The 3D laptop matches: a silver body with dark keys and a trackpad, and from the room its screen shows the same hills, sun, and dock (built 2026-12-26). The menu and the dock open every app; add one to `APPS` in `src/components/scenes/LaptopScreen.tsx`. Browser shows the owner's real site (`website` in `src/data/site.json`) in a sandboxed frame (`src/components/scenes/Website.tsx`), loaded only when it is opened. Sleepy Cats is a small calm game (`src/components/scenes/SleepyCats.tsx`): open every tile without waking a cat. Notes and Calculator work like small real ones; a note is kept only until the page closes. Experiments and About were removed on 2026-12-26 (owner's request). E opens the bare desktop. Icons are drawn in `src/components/scenes/LaptopIcons.tsx`. While the keys are inside that site, Escape does not reach the room, so the Exit button is the way out |
| Sketchbook | zooms in to an open sketchbook: paper pages on a wire, one of our own pencil drawings on each, of how the room was made (floor plan, character, guitar, strumming arm, laptop), with a short handwritten note and date. Pages turn around the wire (0.8 seconds) by a click or tap on a page, a swipe, the pencil arrows, or the left and right keys, and never by themselves. No scrolling. A phone shows one page at a time. In still mode and reduced motion the page changes at once |
| Bookshelf | zooms in to a full-screen shelf, like choosing an item in a game (owner's request, 2026-12-26): arrow keys choose a book, and Enter, a click, or a tap takes it off the shelf. It is a thick book with visible page edges (owner's request, 2026-12-26: it should feel like a real book). Its cover opens once (0.9 seconds), and the page tells about it, with a link to Amazon. "Put it back" closes the cover (0.6 seconds) and returns it. One book at a time: no page turning and no arrows to the next book (owner's request). In still mode and reduced motion it is open or gone at once. See `src/components/scenes/OpenBook.tsx`. Only books: the "Currently" notes and their section were removed at the owner's request |
| Guitar | the character walks to the stand and takes the neck, then a short fade shows them playing it, facing the visitor. The visitor plays it like in a game with only a chord wheel: pushing the joystick to a chord starts the strumming, which keeps going until the same chord is picked again or the visitor leaves. The sound is made in code, with no file, and only after a click, tap, or key |
| Bed | the character sleeps in what they are wearing: eyes closed, under the raised blanket. No text. "Wake up" leaves |
| Wardrobe | the character walks up to it, takes both handles, and pulls the doors open. Then the room dissolves into the dressing room, where they look from the open wardrobe to the visitor. The menu picks the outfit |
| Lamp | only switches day and night. No scene |

- Camera: slides to a scene in 0.9 to 1.5 seconds with no overshoot. The bed and the wardrobe need the camera to turn, so those are cuts, and so is the guitar (`isCut` in `src/scene/views.ts`). The old picture dissolves into the new one in 0.5 seconds (`src/scene/useDissolve.ts`), never through a dark screen, because that felt like the page reloading (owner's request, 2026-12-26). Still mode and reduced motion always cut. Views are in `OBJECTS` in `src/scene/views.ts`.
- Walking keeps 0.3 m from furniture (0.2 m at the desk and chair), takes shorter steps close to it, and turns to walk along it, so no foot goes into the wardrobe or the bed (`walkArea.ts`, `walker.ts`).
- The character fades out of the way in close views (`UNSEEN` in `views.ts`).
- Scenes are in `src/components/scenes/`. Without the 3D, the same content still opens as a plain page.
- Book covers: put an image in `public/books/` (WebP, 2:3 upright, under 200 KB) and set `"cover": "/books/my-book.webp"` for that book in `src/data/books.json`. `null` shows our own drawing (`art`, drawn in `src/components/scenes/BookCover.tsx`) with the title and the author. The publishers' covers are copyrighted, so they are not used unless the owner adds a picture they may use.
- Asleep, nothing of the character is drawn under the raised blanket (`BLANKET_EDGE` in `views.ts`), so hood strings and collars never poke through it, in any outfit.

## Moving the character (game-style)
The visitor controls the character directly, like a small game. The camera does not move with them (see Camera).

Controls:
- Keyboard (built 2026-12-22): arrow keys or WASD walk the character. Releasing the keys stops them with a soft stop. E uses the object the character stands next to and faces (within 0.6 m); a prompt at the bottom shows "E" and what it does. E with nothing in reach makes the character wave. Escape closes the card. Walking away closes an open card.
- Mouse: clicks on the room do nothing, at the owner's request ("no more click on item, move near it and interact with it"). The one exception: while a card is open, a click on the room closes it.
- Touch (built 2026-12-22): tapping the floor walks the character there, around the furniture. Next to an object a Use button replaces E.
- The camera stays on the whole room. Only the wardrobe moves it, to frame the dressing room; the character first walks to the spot in front of the wardrobe. The close camera views for the laptop, sketchbook, guitar, and bed were removed, because the character now stands at those objects.
- Touch: tapping the floor walks there, and tapping an object walks to it and uses it. No on-screen joystick.
- A short hint shows the controls once, for example "Arrow keys or click to walk. Click things to use them." It fades after the first move.
- Keys work only while the room has focus and no card text field is in use. They never scroll the page or move the camera.

Camera:
- Fixed on the whole room, like a diorama. It never follows, turns with, or zooms to the character while they walk or act. Only on an upright phone it slides along with them: level, never turning, 2 m or more away, and at rest when they are. Still mode and reduced motion cut instead. Sideways, a phone shows the whole room.
- Clicking an object that has no character action (sketchbook) may still move to its close view, as now. The bookshelf has no close view since it moved to the left wall. Objects with an action keep the whole-room view so the character stays in sight.

Walking:
- Calm speed, about 1 m per second, with a soft start and stop. Turns take at least 0.3 seconds. No running, jumping, or sprint key.
- The `walk` clip plays only while the character moves, and the idle pose returns when they stop.
- Walkable area: the open floor in the back part of the room, at least 1.5 m from the camera. Furniture (desk, chair, bed, wardrobe, guitar stand) and walls are blocked with simple 2D shapes on the floor, so the character slides along them instead of passing through.
- Click-to-walk finds a way around furniture with a few fixed corner points around the desk, chair, and bed. No physics or pathfinding library.
- Each object has a "use spot" in front of it, where the character stands or sits to use it. Pressing E near it, or clicking the object, walks to that spot first. When the spot is only a step or two away, the character goes there in small steps to the side, forward, or back while facing the object, and a longer walk ends the same way, so they never turn in a circle first (owner's request, 2026-12-25; `NEARBY` and `LAST_BIT` in `src/scene/walker.ts`).
- Still mode and reduced motion: no walking animation. A click or tap fades or cuts the character to the destination. Keys move the character in short, instant steps (about 0.25 m per press).
- On phones and low-power devices, walking works the same, with the phone `_lod1` character.

Interacting:
- Walking up to an object does nothing on its own. The visitor uses it with a click, a tap, or E. Nothing happens on a timer.
- Using an object starts its action (see Character actions) and opens its card at once.
- Walking away (any movement key, or a click on the floor) ends the action: the character puts the object back, the card closes, and the character walks where the visitor asked.
- Clicking the character still makes them wave.

## Scope
- **Phase 1 (build first):** one room with the desk, lamp, character, loading screen, and the Experiments section.
- **Phase 2:** add the bed, guitar, bookshelf, wardrobe, day/night toggle, and character outfits. Last step: character actions, where the character walks to objects and uses them.
- **Phase 3 (optional, only if Phase 1 and 2 feel complete):** a small hub world beyond the room.

## Scene layout (Phase 1 and 2)
The room is a closed box: four walls, a floor, a ceiling, and one window. The camera is fixed inside the room at about eye height, looking at the desk, with a 60 degree field of view and a small downward angle that never changes. Walls and the horizon give the eye a stable frame.

Objects and their roles:
- **Desk:** the focal point. Holds the laptop, desk lamp, and sketchbook. (The contact card was removed on 2026-12-21, along with the Say hi section.)
- **Desk chair:** a black and red gaming chair, centered in front of the laptop and square to the desk (owner's request, 2026-12-22). Its back is lower than on a real one, so the laptop screen stays in view. E next to it makes the character sit down.
- **Laptop:** opens a small desktop with the owner's website, notes, a calculator, and a game.
- **Desk lamp:** click to toggle day and night.
- **Sketchbook:** opens the **Build log** as pencil drawings with notes. The notes are in `src/data/buildlog.json`; `sketch` names a drawing in `src/components/scenes/Sketches.tsx`.
- **Bed:** simple shape along the right wall, with the headboard against the back wall under the window. Click for a short "sleep" note or easter egg.
- **Guitar on stand:** against the wall, halfway between the desk and the bed and clear of both (since 2026-12-25; `GUITAR` in `build_room.py`, `GUITAR_STAND` in `views.ts`). A realistic full-size acoustic, the size and shape of an OM (owner's choice, 2026-12-26; it was a 3/4 size sunburst one before): plain light spruce top with wood grain, dark back and sides, open sound hole, cream edging, pickguard, bridge with pins, 19 frets, six strings, and a plain square headstock with six tuners. No brand name or logo. It stays still when the character is next to it (the tilt was removed at the owner's request, 2026-12-25). E uses it.
- **Bookshelf:** a tall floor bookshelf against the left wall, beside the wardrobe, facing into the room (turned there on 2026-12-25, so the desk could move left and leave room to walk up to the guitar). 1.85 m high, with storage boxes on the two lowest boards, the "Want to read" books on the third and fourth, the "Currently" stack on the fifth, and a small plant on top.
- **Picture frame:** on the back wall above the desk, where the wall shelf was. A placeholder painting made in Blender (sky, sun, two hills in the room colors), no outside art. Decorative for now, not clickable.
- **Wardrobe:** against the left wall, nearer the camera than the bookshelf, its doors opening into the room. E walks the character to it, swings both doors open (about 75 degrees, over 1.1 seconds), and opens the dressing room (see Wardrobe).
- **Window:** shows day or night sky, matching the lamp state.
- **Character:** stands left of the desk, in front of the wardrobe. Waves when clicked, points at the laptop for Experiments, and turns their head toward any other open object. Next, they walk around the room and use objects: play the guitar, sit at the laptop, open the wardrobe wide, and sleep in the bed (see Character actions).

## Sections (HTML content, not 3D)
- **Build log:** how the site was made, what broke, and what was learned.
- **Want to read:** the bookshelf list, also available as a plain list on the page.

## Content data
Keep all editable content in simple data files so it can change without touching the 3D model:
- `src/data/buildlog.json`
- `src/data/books.json`
- `src/data/outfits.json` (outfit names and notes for the wardrobe)
- `src/data/site.json` (title, intro, loading text, and section names)
- `src/data/notes.json` (bed and guitar notes)
- `src/data/chords.json` (guitar chords)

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
- The HTML content is ready first. The name shows at once.
- A loading screen shows progress for the room and the character: a progress bar with a percentage and one short line of text, such as "Setting up the room." It uses plain CSS and one small image, with no 3D.
- The loader fades out when the room is ready. Under reduced motion, it switches instantly.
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
- Clicking the wardrobe opens a game-style dressing room, like a clothes shop in a game, instead of a card:
  - The camera moves in (after the click, 0.9 seconds, no overshoot) to frame the character head to toe beside the open wardrobe, about 1.85 m away.
  - The menu is a column at the right side, so the character and the open wardrobe stay in view (new design 2026-12-26, at the owner's request; it was one outfit at a time with arrows and dots, over the wardrobe). Every outfit is a picture card with its name; the one being tried has a gold frame, and the one being worn says "Wearing". Below are its note, "Wear this", and "Back". On an upright phone it sits under the room with the pictures side by side.
  - Browsing shows each outfit on the character at once (the 0.5 second fade). Nothing is kept until "Wear this". "Back", Escape, or a click on the wardrobe again returns to the outfit worn before.
  - Keys: arrows (or WASD) browse, 1 to 9 pick an outfit directly, Enter wears, Escape goes back.
  - The menu has fixed colors, light text on a dark see-through panel, so it reads the same by day and night. 
  - Built in `src/components/WardrobeMenu.tsx`. Without the 3D, the wardrobe still opens as the plain list of outfit buttons.
- Picking an outfit fades the character to the new outfit over about 0.5 seconds, then plays the idle pose.
- The wardrobe doors swing open wide on click, over 1.1 seconds. Under reduced motion, the doors appear open instantly and the camera cuts.
- Outfits are meshes inside `character.glb`. Switching outfits does not download a new file.
- The inside is built (2026-12-21): a wood back panel, a shelf with folded clothes, a rail with the outfits hanging side-on (suit jacket and trousers, hoodie, tee, jeans), and three pairs of shoes. The doors bake closed but let light through, so the inside is lit when they open.
- Start with three to five outfits.
- The wardrobe is the main place to change clothes. Decide later whether a small button on the page should also work.
- Built (2026-12-21): three wardrobe outfits (work, hoodie, casual). The pyjamas were removed at the owner's request (2026-12-23). In the 3D room, outfits are picked in the dressing room menu. Without the 3D, each wardrobe outfit is a button in the wardrobe card (`src/components/SectionContent.tsx`). The one being worn is marked in both. The choice is remembered in the browser (`src/hooks/useOutfit.ts`, key `outfit`), and the default is the first outfit in `outfits.json`. The fade is in `src/scene/useOutfitFade.ts`: the character fades out, the outfit swaps, and it fades back in, 0.5 seconds in all. Body and outfits share one material, so the whole character fades. Still mode and reduced motion swap at once. Frames are asked for only during the fade. With the 3D off, the buttons still work and the choice applies next time the room is shown.
- Outfit pictures: `public/outfits/<id>.webp` (240 x 320, about 7 KB each, see-through background), made from the clothes in `character.glb` and named by `image` in `outfits.json`. They load when the wardrobe opens. Take them again when the clothes change.

## Character
- Style: stylized, low-poly, baked PBR-style textures, limited palette (two or three main colors plus one accent), clean silhouette.
- Rig: about 20 to 30 bones, automatic weights, checked at shoulders, hips, and knees.
- Animations (small and slow):
  - `idle`: breathing, under 3 seconds
  - `wave`: about 1.5 seconds, plays when the visitor clicks the character
  - `point`: about 1 second, points toward the laptop when Experiments is active
- Outfits: body and outfit pieces are separate meshes on the same armature. Only one outfit is visible at a time. Switching toggles visibility, with no animation change.

## Character look: fixed (checked and applied 2026-12-21)
Close-up renders: `blender/previews/character_check_hand.png`, `character_check_ear_nose.png`, `character_check_face.png`.
- Hands: the palm is a square block, and the fingers and thumb are separate faceted tubes stuck onto its edge, with a visible cut. They should grow out of a rounded palm, with soft knuckles.
- Ears: a plain ring with a flat disc inside. They need a curled rim, a lobe, and a small front flap.
- Nose: a long thin wedge from between the eyes, nearly flat in profile, with no nostrils. It needs a shorter bridge, a rounded tip, and small nostril wings.
- Fixing these changes the head and hand meshes, so the skin weights, the atlas bake, and the `character.glb` export are redone. Still pictures are approved first.
- Status (2026-12-21): done and exported, on the owner's OK. Before that: design stills made, waiting for approval. `blender/source/build_character_fix.py` builds new parts in the `character_fix_wip` collection of `character_outfits_wip.blend`: hands with a rounded palm and fingers that grow out of it (760 triangles each, the old pair was 1,552), ears with a curled rim, inner ridge, lobe, and front flap (260 each), and a nose with a soft bridge, rounded tip, and nostril wings (300). Stills: `blender/previews/character_fix_*.png`. Now in `character.glb` and `character_lod1.glb`: `apply_fix()` fuses the nose into the head (one closed skin, no buried faces), sets the ears on the head, replaces the hands, copies skin weights from the body, and the export rebakes the atlas. Hands are 1,520 triangles for the pair, the head 3,888 with nose and ears. Small leftovers: a thin dark slit inside the top of each ear (mostly under the hair) and a few specks on the shoulders. Second pass the same day, after the owner saw the site: the hands were too small for the arm and looked like claws. They are now 1.3x bigger with a thicker palm, bound bone by bone (`weight_hands`), and the idle, point, and wave clips no longer turn fingers_01/02 (that turn, made for the old tube fingers, bent the new ones sideways). Skin creases bake at least 80% of the skin color (`SKIN_FLOOR`), which removed a brown smudge on the nose. The point clip now points with an open hand.
- Hands, second version (2026-12-26, on the owner's OK): slimmer palm, knuckles, fingers of different lengths, and a wrist that runs into the arm. 1,250 triangles each. Built by `apply_hands()` in `build_character_fix.py`. The hands and bare wrists are baked without the sleeve's shadow. Stills: `blender/previews/character_hand_before_after.png`, `guitar_relaxed_elbow.png`.

## Character actions (next, not built yet)
The goal: the character really lives in the room. They walk around it and use the objects: they pick up the guitar and play it, sit on the chair at the laptop, open the wardrobe wide to change clothes, and lie down in the bed to sleep. Clicking an object makes the character walk to it and use it.

Status (2026-12-22): the room fills the window and free walking works, so this stage has started. Build one action at a time, in this order: laptop (chair), guitar, wardrobe, bed. The bed is last because it is the hardest. Approve still pictures of each pose before animating it.

Laptop, built (2026-12-22): E next to the chair or laptop walks the character to the left side of the chair (`CHAIR_SPOT` in `src/scene/views.ts`), with their back to it. The chair swivels out to them, they sit down between the armrests, and it swivels back in to the desk (2.8 seconds in all). They put both hands on the laptop, type for 6 seconds, and hold still. Experiments opens at once. E again, Back, Escape, a click on the room, or a movement key stands them up (2.2 seconds) and then they walk. Still mode and reduced motion cut to the seated pose, with no typing. No clip was needed: the pose is in `src/scene/useActing.ts` and the hands are placed by `src/scene/reachKeys.ts`. From the room camera the character is seen from behind, so the typing is hardly seen. Not built: looking over the shoulder when clicked, because mouse clicks on the room do nothing.

| Click | The character | Card |
|---|---|---|
| Chair or laptop | walks over, sits down on the chair, and types for a few seconds, then holds still with hands on the keys | the laptop's desktop |
| Guitar | walks over and takes the neck of the guitar, then after a short fade holds it ready, facing the visitor. Plays when the visitor picks a chord. Exit or Escape puts it back on the stand | none: the chord wheel |
| Wardrobe | walks over, takes the handles, and opens both doors wide (about 75 degrees). Stands in front of the open wardrobe while the card lists the outfits; picking one changes the clothes. Back closes the doors, and the character returns | Wardrobe |
| Bed | walks over, lies down under the blanket and sleeps with eyes closed, in the outfit being worn | The bed |

Before each action can be built:
- Walk: a `walk` clip and the fixed path points (below).
- Laptop: done.
- Guitar: the model is ready. `guitar_body` is a separate mesh with its origin at the bottom of the body, and the room is baked without it, so it leaves no shadow behind when it is off the stand.
- Wardrobe: the finished inside is built (back, shelf, rail, hanging clothes, shoes). Doors pivot on their outer edges and clear the character and the wall at 75 degrees.
- Bed: a separate blanket mesh with a second shape that covers a lying body, and a closed-eyes shape on the character.

Playing the guitar (built 2026-12-25):
- E next to the guitar: the character walks to `GUITAR_SPOT` (`src/scene/views.ts`), in front of the stand, leans in, and takes the neck with the left hand (0.9 seconds). Then the view fades, and they are playing it at `PLAY_SPOT`, facing the visitor. Nobody is seen lifting it, carrying it, or turning with it (owner's request, 2026-12-25: two earlier versions, turning round with the guitar and lifting it from behind out on the floor, looked awkward, and the second one blocked the bed). Leaving fades back with the guitar on its stand. Escape or a movement key while reaching lets go again (0.7 seconds).
- All of it is in `src/scene/playGuitar.ts`, the reach as a function of one number from 0 (arms down) to 1 (holding the neck), so `character.glb` did not change. The one `guitar_body` mesh moves; there is no copy.
- The pose is how a player really holds it: both elbows low and close to the body, wrists nearly straight, the right fingers on the strings over the sound hole, the left thumb behind the neck, and the left fingertips on the strings. For each chord the index finger goes to the lowest fret pressed, at the true fret spacing.
- The guitar is full size (an OM, 0.381 m across the lower body) since 2026-12-26, at the owner's request. The character's short arms still reach every chord and the whole strum, but only because of where the guitar is held: a little low and to their right (`PLAY`). Farther away, the strumming arm goes straight; higher up, the elbow is pushed out and up. Both looked awkward to the owner (2026-12-26). The size is in two places that must match: `GUITAR_SIZE` in `build_room.py` and `SIZE` in `playGuitar.ts`.
- The strumming elbow is bent and hangs down, with the forearm sloping over the edge of the guitar and the hand in front of the sound hole. At the far end of a strum a jacket or hoodie sleeve can press up to 7 mm into the guitar's edge. The hand is loose, with the fingers gently curled onto the strings. A strum is a small arc: nearest the strings in the middle, swinging out about 10 degrees at both ends. Before 2026-12-26 it was flat with straight fingers, which looked awkward.
- The pose was solved against the real meshes, in every outfit, strum, and chord position. If the guitar, the sleeves, or the pose change, check this again.
- Controls, after the guitar in The Last of Us Part II, with only the wheel (owner's request, 2026-12-25; the strings board, the Strum button, Space, and the keys 1 to 6 were removed):
  - Chord: push the joystick to it, or WASD or the arrow keys (two together for the slanted ones). The character strums it at once and keeps strumming on their own (owner's request, 2026-12-25), one bar after another: down, down up, up, down up, about 2.5 seconds each. Another chord takes over at once. Pushing to the same chord again stops, and once more starts. The chord stays held.
  - More chords: Q and E, or the arrows above the wheel. Three sets of six, in `src/data/chords.json` (frets from low E to high e, `null` for a string that is not played).
  - Opening the guitar is silent until the first chord is picked. Leaving, or hiding the tab, stops the sound.
  - On a chord change, the old chord fades out over about 0.6 seconds under the new one (owner's request, 2026-12-26). Only one old chord at a time, so fast changes stay clear.
  - The strumming pattern is `PATTERN` in `src/components/scenes/pluck.ts`.
- The left hand slides to the frets of the chord and the right hand follows each strum, down or up. When the strumming stops, both rest and the render loop stops. This is the one exception to the 6 second limit on strumming in AGENTS.md.
- Still mode and reduced motion: cut to the playing pose and back. The hands do not move; only the sound plays.
- The guitar has a soft shadow of its own on the floor (`guitar_shadow` in `Room.tsx`), which is hidden while they play.

Opening the wardrobe:
- Since 2026-12-21, clicking the wardrobe opens the doors wide (75 degrees over 1.1 seconds), with the character still in place. The open right door clears the character by about 7 cm. The wardrobe action will add the character walking up and opening them.
- Since 2026-12-25, E at the wardrobe follows this order: the character walks to the middle of the wardrobe (`WARDROBE_SPOT` in `src/scene/views.ts`), steps in, takes both handles, and steps back with the doors. About halfway they let go and the doors swing on to 75 degrees (1.2 seconds in all). Then the view fades to the dressing room. The camera stays on the whole room until the fade. Escape or a movement key on the way plays it backward and closes the doors (1 second). Under reduced motion or still mode, it cuts to the open doors. It is all in `src/scene/openWardrobe.ts`, as a function of one number, like the guitar. The handles in `build_room.py` must match `BAR` there.
- Once built, the character opens both doors to about 75 degrees, over at least 0.8 seconds. Under reduced motion or still mode, the doors appear open at once.
- The doors stay open while the dressing room is open, and close on Wear, Back, or Escape (later, also when the character steps away).

Sitting at the laptop:
- The chair is square to the desk, at the owner's request (2026-12-22). This replaced the earlier plan to turn it 35 to 40 degrees.
- The base of the chair stays where it is. Only the seat swivels while the character sits down or gets up.
- Clicking the character while they sit makes them look over their shoulder at the visitor.
- The camera stays on the whole room, which replaces the close view of the laptop.

Sleeping in the bed:
- The head is on the pillow under the window, so the face is in view. The blanket covers the body and the eyes are closed.
- They lie still. Breathing stays off, because idle motion is off by default.
- It works by day and by night. The bed does not switch the lights, because the lamp does that.
- Clicking the bed again, Back, or Escape wakes them up, and they return to their usual spot.

Possible later: reaching for the lamp, or taking a book off the shelf.

How every action works:
- It starts only from visitor input: a click, a tap, or E near the object. The character never walks on their own.
- The card opens at once. Content never waits for the animation.
- The camera stays on the whole room during an action, so the character is in view. Objects without an action keep their close view.
- Sequence: walk to the object's use spot, use the object, hold a still pose. Back, Escape, a second click, or a movement key puts the object back. After Back or Escape the character stays where they are, free to walk again, instead of going back to a fixed spot.
- Clicking something else at any time is fine. The character puts down what they hold and goes to the new object, with no queue of old clicks.
- Walking follows the rules in "Moving the character": calm speed, soft start and stop, around furniture, at least 1.5 m from the camera.
- Still mode and reduced motion: no walking animation. The character fades out and appears at the object in the final pose.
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
- Hover effects are small: a book pulls out a few millimeters.
- Dragging rotates the desk up to about 30 degrees each way, with spring-back.
- Clicking an object without a character action eases the camera to a close view in 0.6 to 0.9 seconds, with no overshoot.
- Still mode toggle disables all hover motion and camera moves except clicks.
- `prefers-reduced-motion` is respected: transitions become fades or instant changes, and idle motion stops.
- Idle motion is off by default or very subtle.
- The full rules are in AGENTS.md.

## Sound
- Off by default.
- Optional guitar strum and soft ambient room tone, with a visible toggle.
- Sound starts only after the visitor clicks or taps something.

## Mobile
- The scene uses the phone version of each model.
- Tap replaces hover. Tapping the floor walks there. Tapping an object walks up to it (`TAP_SPOTS` in `src/scene/views.ts`), and then the Use button uses it.
- Upright, the room fills the screen and the view follows the character. The camera does not move on its own.
- Keep a static fallback image if WebGL fails or the device is very weak.

## Accessibility and fallback
- All 3D content has a plain HTML equivalent: a section list that opens the same content without the scene. It shows when the 3D cannot run or does not load, and when someone reaches it with the Tab key.
- Keyboard navigation works for all sections.
- Text contrast meets readable levels in both day and night modes.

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
2. Character with idle, wave, and point.
3. Day and night toggle and the lamp behavior.
4. Bed, guitar, bookshelf, and wardrobe with hover and click.
5. Outfit switching from the wardrobe. (Done: work, hoodie, casual.) Since 2026-12-21: the doors open wide, the inside is built, and outfits are picked in a game-style dressing room instead of a card.
5b. Character look (done 2026-12-21): new hands, ears, and nose, skinned, baked, and exported into `character.glb`; the tee and nose lines are gone.
6. Sound option, phone version, and comfort settings.
7. Room fills the window (done 2026-12-22): no side column, the name, hint, and comfort buttons over the room corners, and cards over the room.
8. Free walking (done 2026-12-22): keys and E on a computer, tap and Use on a phone, the walkable floor with furniture blockers, and a gentle procedural walk cycle (legs, knees, and arms in `src/scene/useActing.ts`), so no `walk` clip was needed.
9. Character actions, approved one at a time: laptop (built 2026-12-22), then guitar (built 2026-12-25), wardrobe (walks over and the doors open, done; hands on the handles not yet), and bed (sleep).
10. Hub world only if the room feels complete and you still want more.

## What to check next (2026-12-25)
Tick an item off or delete it when it is done.

Owner to decide:
- [ ] Guitar pose: does it look natural while playing, in all three outfits? Still: `blender/previews/guitar_om_play.png`.

To try by hand:
- [ ] Guitar sound: play all 18 chords with speakers on. Loudness, notes, and tuning were measured (2026-12-25), but nobody has judged the strumming by ear.
- [ ] Guitar on a real phone: push the wheel to a few chords. So far only tested in a phone-size browser window.
- [ ] Sleep in all three outfits: no hoodie strings or clothes through the blanket.
- [ ] Walk close to the bed and the wardrobe: the legs stay out of both.
- [ ] Two minutes of use with several clicks: no dizziness or eye strain.
- [ ] The full-screen view on a real phone, held upright: walk to every object, and check that following feels calm.

To measure:
- [ ] Frame rate with the new guitar: above 30 fps in DevTools with 4x CPU throttling, and on a real mid-range phone. Not measured since the guitar changed.

Known small problems:
- [ ] The left hand moves to the right fret, but the fingers move as a group and do not form each chord shape. Doing that needs more finger bones in the character (ask first).
- [ ] The sketchbook has a smaller area where E works than before, because of the guitar's space on the floor. Check that it is still easy to reach.
- [ ] Some older parts of this file are out of date, such as the "next, not built yet" title of Character actions.

Next to build (ask first):
- [ ] Nothing left in Phase 2 step 9. Next would be the sound option and phone polish (build order 6).

## Changes on 2026-12-21
- Removed the "Skip 3D" link from the top of the page and the loader. The section list stays reachable with the Tab key, and the fallback page still appears when the 3D fails, times out, or cannot run.
- Removed the contact card (the "letter") from the desk, with the Say hi section and `src/data/contact.json`. The room and its phone version were rebuilt and re-exported.
- Wardrobe doors open wide on click: 75 degrees over 1.1 seconds, eased, no overshoot. Instant under reduced motion or still mode (`src/scene/useSwing.ts` has a timed swing for this).
- Wardrobe inside built in `build_room.py` (`make_wardrobe_inside`): back panel, shelf with folded clothes, a rail with the outfits, and shoes. The doors bake closed but let light through, so the inside is lit. Kept within the wardrobe budget (about 1,280 triangles on desktop, 760 on the phone version). `room.glb` is about 413 KB and `room_lod1.glb` about 180 KB.
- Game-style dressing room for the wardrobe (`src/components/WardrobeMenu.tsx`): the camera moves in on the character, a small menu over the room previews each outfit, and "Wear this" keeps it. Arrow keys or A and D browse, Enter wears, Escape goes back.
- The dressing room menu has fixed colors, so it stays readable at night. The Night, Still mode, and Stop buttons stay visible while it is open.
- Character look check: the hands, ears, and nose were not human-like. New parts are built by `blender/source/build_character_fix.py`, with stills in `blender/previews/character_fix_*.png`. They are in `character.glb` since the owner's OK the same day.
- Direction from the owner: the site plays like a small 3D game (free walking, keys and clicks, fixed camera). Interactions should happen directly in the room, like the dressing room, not in information cards. The character stays the same person; only the hands, ears, and nose change.
- Moved the bookshelf: the wall shelf above the desk became a tall floor bookshelf on the empty left wall, with storage boxes, the books, the Currently stack, and a plant. A placeholder picture frame hangs where the wall shelf was. Room rebuilt and re-exported (`room.glb` about 438 KB, `room_lod1.glb` about 190 KB, about 12,000 and 4,900 triangles).
- Fixed a black line on the left wardrobe door: a narrow panel bevel unwrapped thinner than a pixel, so the bake missed it. `unwrap()` in `build_room.py` now widens such slivers on the wardrobe doors.
- Owner notes, to act on:
  - "No more click on item, move near it and interact with it." The owner wants to use objects by walking the character up to them, like a 3D game, rather than clicking them from across the room. Confirmed on 2026-12-22: walk up and press E on a computer; tap to walk and tap Use on a phone. Built.
  - The white tee shows a black V line, and the nose a grey line. Both come from overlapping parts that bake a dark crease: the tee panel laid over the blazer's V front, and the old wedge nose pushed into the face. Fixed in the same rebake: the casual tee no longer has the separate front panel (the blazer front is already smooth), the nose is fused into the face, and the bake now fills every unbaked atlas pixel from its neighbors and keeps creases at least 45% of their flat color, so thin faces in creases no longer show black.
  - The character must stay the same person. Only the hands, ears, and nose change. A free CC0 reference (Blender's Human Base Meshes) may be used as a guide only with the owner's OK.
  - Free walking (keys, click or tap the floor) is built: `src/scene/walkArea.ts` (floor, furniture, paths), `src/scene/walker.ts` (movement), `src/scene/interact.ts` (what is in reach), and the keys and floor taps in `src/scene/Scene.tsx`.
