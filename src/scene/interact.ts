import { MathUtils } from 'three'
import { CHAIR_SPOT, GUITAR_SPOT, OBJECT_IDS, OBJECTS, WARDROBE_SPOT, type ObjectId, type RoomObject, type SpotId } from './views'

/** How close (in meters, on the floor) the character must be to an object to use it. */
const REACH = 0.6

type Standing = { x: number; z: number; heading: number }

/** The nearest point of an object's floor footprint to (x, z). */
function nearestPoint(id: ObjectId, x: number, z: number) {
  const { position, size, floor }: RoomObject = OBJECTS[id]
  const area = floor ?? { x: position[0], z: position[2], width: size[0], depth: size[2] }
  return {
    x: MathUtils.clamp(x, area.x - area.width / 2, area.x + area.width / 2),
    z: MathUtils.clamp(z, area.z - area.depth / 2, area.z + area.depth / 2),
  }
}

const AT_SPOT = 0.06

/** The use spot the character stands on, if any. */
export function spotAt(x: number, z: number): SpotId | null {
  const near = (spot: { x: number; z: number }) => Math.hypot(x - spot.x, z - spot.z) < AT_SPOT
  if (near(WARDROBE_SPOT)) return 'wardrobe'
  if (near(GUITAR_SPOT)) return 'guitar'
  return near(CHAIR_SPOT) ? 'laptop' : null
}

/**
 * The object the character can use from where they stand: within reach and not behind them.
 * When several are in reach, the closest one in front wins.
 */
export function objectInReach({ x, z, heading }: Standing): ObjectId | null {
  let best: ObjectId | null = null
  let bestScore = Infinity
  for (const id of OBJECT_IDS) {
    const point = nearestPoint(id, x, z)
    const dx = point.x - x
    const dz = point.z - z
    const distance = Math.hypot(dx, dz)
    if (distance > REACH) continue
    // 1 straight ahead, 0 to the side, -1 behind.
    const ahead = distance < 1e-3 ? 1 : (Math.sin(heading) * dx + Math.cos(heading) * dz) / distance
    if (ahead < -0.2) continue
    const score = distance + 0.3 * (1 - ahead)
    if (score < bestScore) {
      bestScore = score
      best = id
    }
  }
  return best
}

/** The heading that faces an object from (x, z). 0 faces the camera. */
export function headingToward(id: ObjectId, x: number, z: number) {
  const point = nearestPoint(id, x, z)
  const [px, , pz] = OBJECTS[id].position
  // Standing inside the footprint's line (beside a long bed), face its middle instead.
  const tx = Math.hypot(point.x - x, point.z - z) < 1e-3 ? px : point.x
  const tz = Math.hypot(point.x - x, point.z - z) < 1e-3 ? pz : point.z
  return Math.atan2(tx - x, tz - z)
}
