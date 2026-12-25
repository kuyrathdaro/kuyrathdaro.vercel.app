import { MathUtils } from 'three'

// Positions are in meters and match blender/reference/room_blockout_reference.svg.
// Blender (x, y, z) becomes three.js (x, z, -y).

type Vec3 = readonly [number, number, number]

/** Desk, shelf, and everything on them share this center line. */
const DESK_X = -0.38

/** Middle of the wardrobe, along the left wall (WARDROBE_AT in build_room.py). */
const WARDROBE_Z = -0.1
/** Middle of the bookshelf, along the same wall (SHELF_AT in build_room.py). */
const SHELF_Z = -1.15

/** All views share one pitch, so a camera move is a pure slide with no tilt or roll. */
export const CAMERA_PITCH = MathUtils.degToRad(-14)
export const CAMERA_FOV = 60
/** Calm travel: longer ways take longer, always within 0.9 to 1.5 seconds. */
export const moveSeconds = (meters: number) => MathUtils.clamp(0.5 + meters * 0.4, 0.9, 1.5)

export const OVERVIEW: Vec3 = [0, 1.5, 1.55]

export type View = {
  position: Vec3
  /** Radians. Without them the camera only slides. With them it cuts, behind a short fade. */
  pitch?: number
  yaw?: number
}

export type RoomObject = {
  /** Middle and size, for what is in reach. */
  position: Vec3
  size: Vec3
  /** Camera for the object's own scene. The lamp has none: it is only a switch. */
  view?: View
  /** Floor area to stand next to, when it is not the object itself (the chair, for the laptop). */
  floor?: { x: number; z: number; width: number; depth: number }
  /** Start of the mesh names to brighten on hover, and by how much. */
  mesh: string
  brightness: number
}

/** Straight at the bookshelf. */
const SHELF_VIEW: View = { position: [-0.95, 1.4, SHELF_Z - 0.07], yaw: Math.PI / 2 }

/** Things in the room the character can use (walk up and press E, or tap Use). */
export const OBJECTS = {
  // The lid leans back as much as the camera looks down, so the screen fills the view as a
  // straight rectangle, and the page on it (LaptopScreen) fits exactly.
  laptop: {
    position: [DESK_X, 0.88, -1.4],
    size: [0.42, 0.34, 0.36],
    floor: { x: DESK_X, z: -0.87, width: 0.36, depth: 0.44 },
    view: { position: [DESK_X, 0.9345, -1.2915] },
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
    position: [DESK_X + 0.42, 0.77, -1.3],
    size: [0.24, 0.08, 0.28],
    view: { position: [DESK_X + 0.42, 0.9, -0.88] },
    mesh: 'sketchbook',
    brightness: 1.25,
  },
  // Tall shelf against the left wall, behind the wardrobe, facing into the room.
  bookshelf: {
    position: [-1.858, 0.95, SHELF_Z],
    size: [0.28, 1.9, 0.58],
    view: SHELF_VIEW,
    mesh: 'bookshelf',
    brightness: 1.15,
  },
  currently: {
    position: [-1.848, 1.57, SHELF_Z + 0.17],
    size: [0.24, 0.12, 0.18],
    view: SHELF_VIEW,
    mesh: 'currently_stack',
    brightness: 1.3,
  },
  guitar: {
    position: [0.83, 0.6, -1.5],
    size: [0.38, 1.16, 0.24],
    // The floor in front of the stand. The bed is right beside it, so without this the bed always wins.
    floor: { x: 0.8, z: -1.12, width: 0.24, depth: 0.56 },
    // Frames the character playing it.
    view: { position: [0.76, 1.48, 0.77] },
    mesh: 'guitar_body',
    brightness: 1.12,
  },
  // From above the foot of the bed, down at the pillow.
  bed: {
    position: [1.53, 0.39, -0.78],
    size: [0.92, 0.78, 2.0],
    view: { position: [1.36, 1.42, -0.42], pitch: MathUtils.degToRad(-38), yaw: MathUtils.degToRad(-7) },
    mesh: 'bed',
    brightness: 1.15,
  },
  // Against the left wall. Frames the wardrobe with the character beside it, like a game
  // dressing room, so the doors are in full view when they open.
  wardrobe: {
    position: [-1.735, 1.0, WARDROBE_Z],
    size: [0.5, 2.0, 0.84],
    view: { position: [0.62, 1.45, WARDROBE_Z + 0.3], yaw: Math.PI / 2 },
    mesh: 'wardrobe',
    brightness: 1.1,
  },
} as const satisfies Record<string, RoomObject>

export type ObjectId = keyof typeof OBJECTS
export const OBJECT_IDS = Object.keys(OBJECTS) as ObjectId[]

export type ViewName = 'overview' | ObjectId

export function viewOf(name: ViewName): Required<View> {
  const object: RoomObject | null = name === 'overview' ? null : OBJECTS[name]
  return { pitch: CAMERA_PITCH, yaw: 0, position: OVERVIEW, ...object?.view }
}

/** Moves that would turn the camera are cuts, hidden by a short fade. */
export function isCut(from: ViewName, to: ViewName) {
  const [a, b] = [viewOf(from), viewOf(to)]
  return a.pitch !== b.pitch || a.yaw !== b.yaw
}

/** Scenes seen up close, or through the character's own eyes: the character fades out of the way. */
export const UNSEEN: readonly ViewName[] = ['laptop', 'sketchbook', 'bookshelf', 'currently']

/** Lying in the bed, head on the pillow: where the feet would stand, and the middle of the body. */
export const LYING = { x: 1.53, y: 0.54, z: 0.06 }
/** Just inside the pillow end of the raised blanket (`sleep_cover` in build_room.py). */
export const BLANKET_EDGE = -1.085

export const CHARACTER = {
  position: [-0.97, 0, -0.5] as Vec3,
  /** Turned a little toward the middle of the room, in radians. */
  facing: 0.3,
  /** Center and size of the space the character fills, so clicks do not pass through. */
  blocker: { position: [0, 0.86, 0] as Vec3, size: [0.48, 1.7, 0.16] as Vec3 },
}

/** Where the character walks to use the wardrobe, in front of it. The scene change starts here. */
export const WARDROBE_SPOT = {
  x: -0.88,
  z: WARDROBE_Z,
  /** Facing the wardrobe doors. */
  facing: -Math.PI / 2,
  /** Back in the room afterwards: facing away from it. */
  facingRoom: 0.9,
}

/** In the dressing room: beside the wardrobe, clear of the open door, turned to the camera. */
export const DRESSING_SPOT = { x: -0.85, z: WARDROBE_Z + 0.72, facing: 1.84 }

/**
 * Sitting on the gaming chair at the laptop (CHAIR in build_room.py: seat top 0.46 m, square to
 * the desk). The chair swivels out to the character, they sit down, and it swivels back in.
 */
export const SEAT = {
  x: DESK_X,
  z: -0.86,
  /** Facing the desk. */
  facing: Math.PI,
  /** How far the body drops from standing, in meters (hip joint 0.74 m, seated 0.54 m). */
  drop: 0.2,
}

/** Beside the chair, on the open side: where sitting down starts and getting up ends. */
export const CHAIR_SPOT = { x: DESK_X - 0.52, z: -0.84, facing: -Math.PI / 2 }

/** In front of the guitar stand, between the chair and the bed: where the guitar is played, too. */
export const GUITAR_SPOT = {
  x: 0.66,
  z: -0.83,
  /** Facing the stand. */
  facing: Math.PI,
  /** Playing: facing the visitor. */
  facingRoom: 0,
}

/** Where the wrists rest at the laptop, each `handGap` to the side of the middle. */
export const KEYBOARD = { x: DESK_X, y: 0.805, z: -1.225, handGap: 0.08 }

/** Spots the character walks to before an object is used. */
export type SpotId = 'wardrobe' | 'laptop' | 'guitar'

/**
 * The tall bookshelf on the left wall: its front (books face into the room), and the two boards the
 * books stand on, each with its top surface, where the row starts (the left end, nearest the
 * camera), and how many fit.
 */
export const SHELF = {
  frontX: -1.718,
  lower: { y: 0.804, startZ: SHELF_Z + 0.258, capacity: 12 },
  upper: { y: 1.164, startZ: SHELF_Z + 0.258, capacity: 12 },
} as const
