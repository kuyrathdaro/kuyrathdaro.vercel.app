import { MathUtils } from 'three'

// Positions are in meters and match blender/reference/room_blockout_reference.svg.
// Blender (x, y, z) becomes three.js (x, z, -y).

type Vec3 = readonly [number, number, number]

/** Desk, shelf, and everything on them share this center line. */
const DESK_X = -0.14

/** All views share one pitch, so a camera move is a pure slide with no tilt or roll. */
export const CAMERA_PITCH = MathUtils.degToRad(-14)
export const CAMERA_FOV = 60
export const MOVE_SECONDS = 0.9

export const OVERVIEW: Vec3 = [0, 1.5, 1.55]

type RoomObject = {
  /** Invisible click target. */
  position: Vec3
  size: Vec3
  /** Close camera position. Without one, the camera stays where it is. */
  view?: Vec3
  /** Start of the mesh names to brighten on hover, and by how much. */
  mesh: string
  brightness: number
}

/**
 * Things in the room the character can use (walk up and press E, or tap Use). Only the wardrobe
 * moves the camera, to frame the dressing room; the rest open over the fixed room view, like a
 * diorama, so the camera never zooms to where the character stands.
 */
export const OBJECTS = {
  laptop: {
    position: [DESK_X, 0.88, -1.4],
    size: [0.42, 0.34, 0.36],
    mesh: 'laptop',
    brightness: 1.45,
  },
  // A switch for day and night. The camera stays put so the whole room can be seen changing.
  lamp: {
    position: [DESK_X - 0.38, 0.97, -1.5],
    size: [0.42, 0.46, 0.2],
    mesh: 'desk_lamp',
    brightness: 1.25,
  },
  sketchbook: {
    position: [0.28, 0.77, -1.3],
    size: [0.24, 0.08, 0.28],
    mesh: 'sketchbook',
    brightness: 1.25,
  },
  // Tall shelf on the left wall. The hit box sits behind the books, so a book is always hit first.
  // No close view: the camera only slides, and from the front the shelf is seen side-on.
  bookshelf: {
    position: [-1.935, 0.95, -0.22],
    size: [0.13, 1.9, 0.58],
    mesh: 'bookshelf',
    brightness: 1.15,
  },
  currently: {
    position: [-1.848, 1.57, -0.05],
    size: [0.24, 0.12, 0.18],
    mesh: 'currently_stack',
    brightness: 1.3,
  },
  guitar: {
    position: [0.83, 0.6, -1.5],
    size: [0.38, 1.16, 0.24],
    mesh: 'guitar_body',
    brightness: 1.12,
  },
  bed: {
    position: [1.53, 0.39, -0.78],
    size: [0.92, 0.78, 2.0],
    mesh: 'bed',
    brightness: 1.15,
  },
  // Frames the character head to toe in front of the open wardrobe (WARDROBE_SPOT), 1.7 m away,
  // like a game dressing room.
  wardrobe: {
    position: [-1.52, 1.0, -1.52],
    size: [0.9, 2.0, 0.6],
    view: [-1.45, 1.45, 0.9],
    mesh: 'wardrobe',
    brightness: 1.1,
  },
} as const satisfies Record<string, RoomObject>

export type ObjectId = keyof typeof OBJECTS
export const OBJECT_IDS = Object.keys(OBJECTS) as ObjectId[]

export type ViewName = 'overview' | ObjectId

export function viewPosition(name: ViewName): Vec3 {
  if (name === 'overview') return OVERVIEW
  const object: RoomObject = OBJECTS[name]
  return object.view ?? OVERVIEW
}

export const hasCloseView = (id: ObjectId) => 'view' in OBJECTS[id]

export const CHARACTER = {
  position: [-0.91, 0, -0.8] as Vec3,
  /** Turned a little toward the middle of the room, in radians. */
  facing: 0.3,
  /** Center and size of the space the character fills, so clicks do not pass through. */
  blocker: { position: [0, 0.86, 0] as Vec3, size: [0.48, 1.7, 0.16] as Vec3 },
}

/**
 * Where the character stands to use the wardrobe: centered in front of it, between the open
 * doors (each door tip stops about 0.3 m to the side). The character walks here facing the
 * wardrobe, the doors open, then the character turns to the camera to show the outfit.
 */
export const WARDROBE_SPOT = {
  x: -1.5,
  z: -0.8,
  /** Facing the wardrobe doors. */
  facingWardrobe: Math.PI,
  /** Facing the dressing room camera. */
  facingCamera: 0,
}

/**
 * Sitting on the desk chair at the laptop (chair from build_room.py: center x -0.24, z -0.86,
 * seat top 0.47 m, turned 16 degrees). The hips sit a little behind the seat center, facing the
 * desk, and the whole body drops so the thighs rest on the seat.
 */
export const SEAT = {
  x: -0.248,
  z: -0.831,
  facing: Math.PI - MathUtils.degToRad(16),
  /** How far the body drops from standing, in meters (hip joint 0.74 m, seated 0.54 m). */
  drop: 0.2,
}

/**
 * The tall bookshelf on the left wall: its front (books face +x, into the room), and the two boards
 * the books stand on, each with its top surface, where the row starts (the back end, by the
 * wardrobe), and how many fit. Rows run toward the camera (+z).
 */
export const SHELF = {
  frontX: -1.718,
  lower: { y: 0.804, startZ: -0.478, capacity: 12 },
  upper: { y: 1.164, startZ: -0.478, capacity: 12 },
} as const
