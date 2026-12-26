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

/** Narrower than this (width / height) is an upright phone: the view is closer and follows. */
export const UPRIGHT = 0.9

/**
 * Upright phone: the room fills the screen, so only part of it fits. The camera slides along with
 * the character, level and never turning. It stays inside the side walls, and moves in by less
 * than the character walks away, so it is always 2 m or more from them.
 */
export function followSpot({ x, z }: { x: number; z: number }): Vec3 {
  return [MathUtils.clamp(x, -1.15, 1.15), OVERVIEW[1], 2 + 0.45 * Math.min(0, z)]
}

export type View = {
  position: Vec3
  /** On an upright phone, further back, so it all fits in the narrow picture. */
  upright?: Vec3
  /** Radians. Without them the camera only slides. With them it cuts, behind a short fade. */
  pitch?: number
  yaw?: number
  /** Always a cut, because something changes behind the fade. */
  cut?: boolean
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

/** The guitar on its stand, at the wall halfway between the desk and the bed (GUITAR in build_room.py). */
export const GUITAR_STAND = { x: 0.7, z: -1.48 }
/** Where it is taken, facing it. A little to the right, so the neck is ahead of the left hand. */
export const GUITAR_SPOT = { x: GUITAR_STAND.x + 0.06, z: GUITAR_STAND.z + 0.32, facing: Math.PI }
/** Where it is played, facing the visitor. The scene change puts the character here. */
export const PLAY_SPOT = { x: GUITAR_STAND.x - 0.06, z: -0.8, facing: 0 }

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
  guitar: {
    position: [GUITAR_STAND.x, 0.64, GUITAR_STAND.z],
    size: [0.42, 1.08, 0.38],
    // The floor in front of the stand. The bed is near it, so without this the bed often wins.
    floor: { x: GUITAR_STAND.x, z: -1.15, width: 0.3, depth: 0.56 },
    // Frames the character playing it.
    view: {
      position: [PLAY_SPOT.x + 0.1, 1.48, PLAY_SPOT.z + 1.6],
      upright: [PLAY_SPOT.x + 0.1, 1.48, PLAY_SPOT.z + 2.2],
      cut: true,
    },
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
    // Far enough back to see the shoes, and a little to the right, because the menu is on the right.
    view: { position: [1.0, 1.45, WARDROBE_Z + 0.1], upright: [1.85, 1.45, WARDROBE_Z + 0.33], yaw: Math.PI / 2 },
    mesh: 'wardrobe',
    brightness: 1.1,
  },
} as const satisfies Record<string, RoomObject>

export type ObjectId = keyof typeof OBJECTS
export const OBJECT_IDS = Object.keys(OBJECTS) as ObjectId[]

export type ViewName = 'overview' | ObjectId

export function viewOf(name: ViewName) {
  const object: RoomObject | null = name === 'overview' ? null : OBJECTS[name]
  return { pitch: CAMERA_PITCH, yaw: 0, cut: false, position: OVERVIEW, ...object?.view }
}

/** Moves that would turn the camera, or that hide a change, are cuts behind a short fade. */
export function isCut(from: ViewName, to: ViewName) {
  const [a, b] = [viewOf(from), viewOf(to)]
  return a.cut || b.cut || a.pitch !== b.pitch || a.yaw !== b.yaw
}

/** Scenes seen up close, or through the character's own eyes: the character fades out of the way. */
export const UNSEEN: readonly ViewName[] = ['laptop', 'sketchbook', 'bookshelf']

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

/** Where the wrists rest at the laptop, each `handGap` to the side of the middle. */
export const KEYBOARD = { x: DESK_X, y: 0.819, z: -1.225, handGap: 0.08 }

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

/** Touch: a tap on an object walks to the nearest of these, where it is in reach. */
export const TAP_SPOTS: Record<ObjectId, { x: number; z: number }[]> = {
  // Either side of the chair.
  laptop: [CHAIR_SPOT, { x: 0.14, z: -0.84 }],
  lamp: [{ x: -1.0, z: -0.84 }],
  sketchbook: [{ x: 0.14, z: -0.84 }],
  bookshelf: [{ x: -1.4, z: SHELF_Z }],
  guitar: [GUITAR_SPOT],
  bed: [{ x: 0.77, z: -0.3 }],
  wardrobe: [{ x: -1.02, z: WARDROBE_Z }],
}
