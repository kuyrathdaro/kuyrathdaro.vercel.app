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

/** Things in the room that open a section. */
export const OBJECTS = {
  laptop: {
    position: [DESK_X, 0.88, -1.4],
    size: [0.42, 0.34, 0.36],
    view: [DESK_X, 1.4, -0.4],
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
    view: [0.28, 1.4, -0.3],
    mesh: 'sketchbook',
    brightness: 1.25,
  },
  contact: {
    position: [-0.44, 0.8, -1.19],
    size: [0.18, 0.14, 0.13],
    view: [-0.16, 1.4, -0.2],
    mesh: 'contact_card',
    brightness: 1.15,
  },
  // Sits behind the books, so a book is always hit first.
  bookshelf: {
    position: [DESK_X, 1.66, -1.76],
    size: [1.16, 0.68, 0.06],
    view: [DESK_X, 1.6, -0.1],
    mesh: 'bookshelf',
    brightness: 1.15,
  },
  currently: {
    position: [0.19, 1.41, -1.68],
    size: [0.26, 0.13, 0.2],
    view: [0.19, 1.45, -0.5],
    mesh: 'currently_stack',
    brightness: 1.3,
  },
  guitar: {
    position: [0.83, 0.6, -1.5],
    size: [0.38, 1.16, 0.24],
    view: [0.75, 1.4, 0.1],
    mesh: 'guitar_body',
    brightness: 1.12,
  },
  bed: {
    position: [1.53, 0.39, -0.78],
    size: [0.92, 0.78, 2.0],
    view: [1.15, 1.5, 0.4],
    mesh: 'bed',
    brightness: 1.15,
  },
  wardrobe: {
    position: [-1.52, 1.0, -1.52],
    size: [0.9, 2.0, 0.6],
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

/** Shelf boards: top surface, where the upright books start, and how many fit. */
export const SHELF = {
  frontZ: -1.6,
  lower: { y: 1.364, startX: DESK_X - 0.53, capacity: 16 },
  upper: { y: 1.708, startX: DESK_X + 0.05, capacity: 10 },
} as const
