// The floor the character may walk on, in three.js meters (x right, z toward the camera).
// Matches blender/reference/room_blockout_reference.svg: Blender (x, y) becomes (x, -y) here.

export type Point = { x: number; z: number }
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number }

/** Room kept to furniture, from the middle of the body. The toes reach 0.17 m ahead. */
const CLEARANCE = 0.3
/** Tighter where the walk to the chair needs it: the feet fit under the desk and the seat. */
const CLOSE = 0.2
/** Wider in front of the wardrobe: it is tall, so a swinging arm must clear the doors too. */
const ARMS = 0.36
/** At the end of the wardrobe, where the way to the bookshelf goes between it and the desk. */
const END = 0.24
/** Beside the guitar, where the character stands to take it: only the feet are near the low stand. */
const BESIDE = 0.15
/** Half the space the two legs take, side to side, shoes included. */
const LEGS = 0.15

/**
 * The back part of the room only. z stays at or behind 0, so the character is always at least
 * 1.55 m from the camera (at z 1.55).
 */
const BOUNDS: Rect = { minX: -1.8, maxX: 1.8, minZ: -1.62, maxZ: 0 }

/** Furniture footprints on the floor. */
const FURNITURE: Record<string, Rect> = {
  wardrobe: { minX: -2.0, maxX: -1.45, minZ: -0.54, maxZ: 0.34 },
  desk: { minX: -1.08, maxX: 0.32, minZ: -1.75, maxZ: -1.05 },
  chair: { minX: -0.67, maxX: -0.09, minZ: -1.15, maxZ: -0.57 },
  guitar: { minX: 0.45, maxX: 0.79, minZ: -0.87, maxZ: -0.51 },
  bed: { minX: 1.08, maxX: 1.98, minZ: -1.77, maxZ: 0.21 },
  bookshelf: { minX: -2.0, maxX: -1.72, minZ: -1.44, maxZ: -0.86 },
}

const BLOCKERS: Rect[] = Object.entries(FURNITURE).map(([name, r]) => {
  const room = name === 'desk' || name === 'chair' ? CLOSE : CLEARANCE
  const front = name === 'wardrobe' ? ARMS : room
  const back = name === 'wardrobe' ? END : room
  const left = name === 'guitar' ? BESIDE : room
  return { minX: r.minX - left, maxX: r.maxX + front, minZ: r.minZ - back, maxZ: r.maxZ + room }
})

const inside = (r: Rect, { x, z }: Point) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ

export function isFree(p: Point) {
  const inBounds = p.x >= BOUNDS.minX && p.x <= BOUNDS.maxX && p.z >= BOUNDS.minZ && p.z <= BOUNDS.maxZ
  return inBounds && !BLOCKERS.some((r) => inside(r, p))
}

/** Meters from the body to the furniture straight ahead of the legs, up to `far`. */
export function roomAhead({ x, z }: Point, heading: number, far: number) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
  for (let ahead = 0; ahead < far; ahead += 0.02) {
    for (const side of [-LEGS, 0, LEGS]) {
      const p = { x: x + sin * ahead + cos * side, z: z + cos * ahead - sin * side }
      if (Object.values(FURNITURE).some((r) => inside(r, p))) return ahead
    }
  }
  return far
}

/** The nearest free spot: kept inside the room, then pushed out of any furniture it is in. */
export function nearestFree(p: Point): Point {
  let { x, z } = p
  for (let round = 0; round < 3; round += 1) {
    x = Math.min(BOUNDS.maxX, Math.max(BOUNDS.minX, x))
    z = Math.min(BOUNDS.maxZ, Math.max(BOUNDS.minZ, z))
    const hit = BLOCKERS.find((r) => inside(r, { x, z }))
    if (!hit) break
    const out = 0.01
    const ways = [
      { d: x - hit.minX, x: hit.minX - out, z },
      { d: hit.maxX - x, x: hit.maxX + out, z },
      { d: z - hit.minZ, x, z: hit.minZ - out },
      { d: hit.maxZ - z, x, z: hit.maxZ + out },
    ].filter((way) => isInRoom(way))
    ways.sort((a, b) => a.d - b.d)
    if (!ways[0]) break
    ;({ x, z } = ways[0])
  }
  return { x, z }
}

const isInRoom = ({ x, z }: Point) =>
  x >= BOUNDS.minX && x <= BOUNDS.maxX && z >= BOUNDS.minZ && z <= BOUNDS.maxZ

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)

/** True when a straight walk from a to b touches no furniture. */
export function clearLine(a: Point, b: Point) {
  const steps = Math.max(1, Math.ceil(distance(a, b) / 0.04))
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps
    if (!isFree({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false
  }
  return true
}

/** Just outside each furniture corner: the few fixed points a walk may turn at. */
const CORNERS: Point[] = BLOCKERS.flatMap((r) => {
  const out = 0.03
  return [
    { x: r.minX - out, z: r.minZ - out },
    { x: r.maxX + out, z: r.minZ - out },
    { x: r.minX - out, z: r.maxZ + out },
    { x: r.maxX + out, z: r.maxZ + out },
  ]
}).filter(isFree)

/**
 * The shortest way from one free spot to another, around the furniture, as the points to walk
 * through (not including the start). Empty when there is no way.
 */
export function findPath(from: Point, to: Point): Point[] {
  if (clearLine(from, to)) return [to]
  const nodes = [from, ...CORNERS, to]
  const goal = nodes.length - 1
  const best = nodes.map(() => Infinity)
  const previous = nodes.map(() => -1)
  const done = nodes.map(() => false)
  best[0] = 0
  for (;;) {
    let current = -1
    for (let i = 0; i < nodes.length; i += 1) {
      if (!done[i] && best[i] < Infinity && (current < 0 || best[i] < best[current])) current = i
    }
    if (current < 0 || current === goal) break
    done[current] = true
    for (let next = 0; next < nodes.length; next += 1) {
      if (done[next] || next === current) continue
      const cost = best[current] + distance(nodes[current], nodes[next])
      if (cost < best[next] && clearLine(nodes[current], nodes[next])) {
        best[next] = cost
        previous[next] = current
      }
    }
  }
  if (best[goal] === Infinity) return []
  const path: Point[] = []
  for (let i = goal; i > 0; i = previous[i]) path.unshift(nodes[i])
  return path
}
