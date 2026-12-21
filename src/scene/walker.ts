import { MathUtils } from 'three'
import { BODY_RADIUS, findPath, isFree, nearestFree, type Point } from './walkArea'

/** Calm walking pace, in meters per second. */
const SPEED = 1
/** Soft start: full speed after about 0.4 seconds. */
const ACCELERATION = 2.5
/** Soft stop: from full speed to still in about a third of a second. */
const DECELERATION = 3
/** Radians per second. A half turn takes about 0.8 seconds, a quarter turn 0.4. */
const TURN_RATE = 4
/** Still mode and reduced motion: one key press moves this far, at once. */
export const STEP = 0.25
/** One full walk cycle (two steps) covers this many meters. */
const STRIDE = 1.1
const ARRIVED = 0.04

export type Direction = { x: number; z: number }

/**
 * Where the character is and where they are going. Plain mutable state, read every frame by the
 * character, so walking never re-renders React.
 */
export class Walker {
  x: number
  z: number
  /** Rotation about the vertical axis. 0 faces the camera. */
  heading: number
  speed = 0
  /** Walk cycle, 0 to 1. */
  phase = 0
  /** Points still to walk through. */
  path: Point[] = []
  /** Heading to turn to on arrival, if any. */
  arriveFacing: number | null = null
  keys: Direction = { x: 0, z: 0 }

  constructor(start: Point, heading: number) {
    this.x = start.x
    this.z = start.z
    this.heading = heading
  }

  /** Standing on one spot: not walking and not about to (turning in place still counts). */
  get standing() {
    return this.speed < 1e-3 && this.path.length === 0 && this.keys.x === 0 && this.keys.z === 0
  }

  get moving() {
    const turning = this.arriveFacing !== null && this.path.length === 0
    return this.speed > 1e-3 || this.path.length > 0 || this.keys.x !== 0 || this.keys.z !== 0 || turning
  }

  stop() {
    this.path = []
    this.arriveFacing = null
  }

  /** The movement keys held now, as a direction (each part -1, 0, or 1). */
  setKeys(keys: Direction) {
    this.keys = keys
  }

  /** Stops and turns to a heading: at once, or at the normal turn rate. */
  face(heading: number, instant: boolean) {
    this.stop()
    this.keys = { x: 0, z: 0 }
    if (instant) this.heading = heading
    else this.arriveFacing = heading
  }

  /** Plans a walk around the furniture. False when there is no way there. */
  walkTo(target: Point, arriveFacing: number | null = null) {
    const goal = nearestFree(target)
    const path = findPath({ x: this.x, z: this.z }, goal)
    this.path = path
    this.arriveFacing = path.length ? arriveFacing : null
    return path.length > 0
  }

  /** Still mode and reduced motion: arrive at once, facing the way the walk would have gone. */
  cutTo(target: Point, arriveFacing: number | null = null) {
    const goal = nearestFree(target)
    const path = findPath({ x: this.x, z: this.z }, goal)
    if (!path.length) return false
    const last = path.length > 1 ? path[path.length - 2] : { x: this.x, z: this.z }
    this.heading = arriveFacing ?? Math.atan2(goal.x - last.x, goal.z - last.z)
    this.x = goal.x
    this.z = goal.z
    this.speed = 0
    this.stop()
    return true
  }

  /** Still mode and reduced motion: one short, instant step for one key press. */
  stepOnce(direction: Direction) {
    this.stop()
    this.heading = Math.atan2(direction.x, direction.z)
    for (let reach = STEP; reach > 0.02; reach -= 0.05) {
      const next = { x: this.x + direction.x * reach, z: this.z + direction.z * reach }
      if (isFree(next)) {
        this.x = next.x
        this.z = next.z
        return
      }
    }
  }

  /** Advances one frame of smooth walking. Returns true while more frames are needed. */
  update(dt: number) {
    const held = this.keys.x !== 0 || this.keys.z !== 0
    if (held) this.stop()

    let want: Direction | null = null
    let remaining = Infinity
    if (held) {
      const length = Math.hypot(this.keys.x, this.keys.z)
      want = { x: this.keys.x / length, z: this.keys.z / length }
    } else {
      while (this.path.length && Math.hypot(this.path[0].x - this.x, this.path[0].z - this.z) < ARRIVED) {
        this.path.shift()
      }
      if (this.path.length) {
        const next = this.path[0]
        const dx = next.x - this.x
        const dz = next.z - this.z
        const length = Math.hypot(dx, dz)
        want = { x: dx / length, z: dz / length }
        remaining = this.path.reduce(
          (sum, point, i) =>
            sum + Math.hypot(point.x - (i ? this.path[i - 1].x : this.x), point.z - (i ? this.path[i - 1].z : this.z)),
          0,
        )
      }
    }

    // Turn toward where the walk goes, never faster than TURN_RATE.
    const goalHeading = want ? Math.atan2(want.x, want.z) : (this.speed < 1e-3 ? this.arriveFacing : null)
    let turnLeft = 0
    if (goalHeading !== null) {
      turnLeft = MathUtils.euclideanModulo(goalHeading - this.heading + Math.PI, Math.PI * 2) - Math.PI
      const turn = MathUtils.clamp(turnLeft, -TURN_RATE * dt, TURN_RATE * dt)
      this.heading += turn
      turnLeft -= turn
      if (!want && Math.abs(turnLeft) < 1e-3) this.arriveFacing = null
    }

    // Speed up softly, slow down softly, and slow before the end of a clicked walk.
    // Facing away from the way to go, the character turns first, then walks.
    const facing = Math.max(0, Math.cos(turnLeft))
    const target = want ? SPEED * facing * Math.min(1, Math.sqrt(2 * DECELERATION * remaining)) : 0
    const rate = target > this.speed ? ACCELERATION : DECELERATION
    this.speed += MathUtils.clamp(target - this.speed, -rate * dt, rate * dt)

    if (this.speed > 0) {
      const travel = this.speed * dt
      const dx = Math.sin(this.heading) * travel
      const dz = Math.cos(this.heading) * travel
      // Slide along furniture instead of stopping dead.
      const moves = [
        { x: this.x + dx, z: this.z + dz },
        { x: this.x + dx, z: this.z },
        { x: this.x, z: this.z + dz },
      ]
      const move = moves.find(isFree)
      if (move) {
        this.phase = (this.phase + Math.hypot(move.x - this.x, move.z - this.z) / STRIDE) % 1
        this.x = move.x
        this.z = move.z
      } else {
        this.speed = 0
        this.path = []
      }
    }
    if (this.speed < 1e-3 && !want) this.speed = 0
    return this.moving
  }
}

export { BODY_RADIUS }
