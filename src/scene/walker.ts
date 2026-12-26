import { MathUtils } from 'three'
import { clearLine, findPath, isFree, nearestFree, roomAhead, type Point } from './walkArea'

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
/** The toes and heels are this far from the body, and a full step swings a foot this much further. */
const TOES = 0.18
const HEELS = 0.1
const STEP_REACH = 0.28
/** Steps shorten this much early, so they are short in time after a turn or on a slow frame. */
const EARLY = 0.06
/** Looking this far ahead for furniture to walk along instead of into. */
const PROBE = 0.05

export type Direction = { x: number; z: number }

/**
 * A use spot closer than this is reached with small steps to the side, forward, or back, while
 * turning only as far as needed, when walking there would mean turning away from the object and
 * back again: more than EXTRA_TURN beyond what is needed.
 */
const NEARBY = 1.1
const EXTRA_TURN = MathUtils.degToRad(60)
/** A longer walk ends the same way, from this far, when the object is not straight ahead. */
const LAST_BIT = 0.6
const STRAIGHT_AHEAD = MathUtils.degToRad(40)
/** The longest of those small steps, in meters, and how fast they go on average. */
const SMALL_STEP = 0.25
const SMALL_SPEED = 0.5
/** Average turning speed on the way, in radians per second. At its fastest it is 1.5 times this. */
const SMALL_TURN = 2.6
const SMALL_SECONDS = 0.35

type Sidestep = {
  points: Point[]
  facing: number
  /** Set when it starts, once the character has stopped walking. */
  from?: Point & { heading: number }
  seconds: number
  time: number
}

const lengthOf = (points: Point[]) =>
  points.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0)

/** The turn from one heading to another, the short way round. */
const turnFrom = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI

/** How much a walk along these points turns the body beyond what the end needs, in radians. */
function extraTurn(points: Point[], heading: number, facing: number) {
  let total = 0
  let now = heading
  for (let i = 1; i < points.length; i += 1) {
    const next = Math.atan2(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
    total += Math.abs(turnFrom(now, next))
    now = next
  }
  return total + Math.abs(turnFrom(now, facing)) - Math.abs(turnFrom(heading, facing))
}

/** Where the legs are in a small step, in the character's own frame. */
export type SmallStep = {
  /** The way they go, in meters per step: to their left, and ahead. */
  left: number
  ahead: number
  /** 0 with the feet together, 1 with them apart. */
  apart: number
  /** The leg that goes first (1 is the left one), and how far each one is off the floor. */
  lead: 1 | -1
  liftLead: number
  liftOther: number
}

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
  /** How long the steps are, 0 to 1: short ones near furniture, so no foot goes into it. */
  stride = 1
  /** Walk cycle, 0 to 1. */
  phase = 0
  /** Points still to walk through. */
  path: Point[] = []
  /** Heading to turn to on arrival, if any. */
  arriveFacing: number | null = null
  keys: Direction = { x: 0, z: 0 }
  /** The small steps to a spot nearby, if any, and the legs during them. */
  private sidestep: Sidestep | null = null
  smallStep: SmallStep | null = null
  private smallPart = 0

  constructor(start: Point, heading: number) {
    this.x = start.x
    this.z = start.z
    this.heading = heading
  }

  /** Standing on one spot: not walking and not about to (turning in place still counts). */
  get standing() {
    return this.speed < 1e-3 && !this.sidestep && this.path.length === 0 && this.keys.x === 0 && this.keys.z === 0
  }

  get moving() {
    const turning = this.arriveFacing !== null && this.path.length === 0
    const walking = this.speed > 1e-3 || this.path.length > 0 || this.sidestep !== null
    return walking || this.keys.x !== 0 || this.keys.z !== 0 || turning
  }

  stop() {
    this.path = []
    this.arriveFacing = null
    this.sidestep = null
    this.smallStep = null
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
    this.stop()
    const near = arriveFacing !== null && path.length > 0 && lengthOf([this, ...path]) < NEARBY
    if (near && extraTurn([this, ...path], this.heading, arriveFacing) > EXTRA_TURN) {
      this.sidestep = { points: path, facing: arriveFacing, seconds: 0, time: 0 }
      return true
    }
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

  /** Puts the character somewhere at once, unseen (under the dissolve of a scene change). */
  place({ x, z }: Point, heading: number) {
    this.stop()
    this.x = x
    this.z = z
    this.heading = heading
    this.speed = 0
  }

  /** The way to go along furniture that is in the way, or null when there is none. */
  private along(want: Direction): Direction | null {
    const free = (x: number, z: number) => isFree({ x: this.x + x * PROBE, z: this.z + z * PROBE })
    if (free(want.x, want.z)) return want
    if (Math.abs(want.x) > 0.1 && free(Math.sign(want.x), 0)) return { x: Math.sign(want.x), z: 0 }
    if (Math.abs(want.z) > 0.1 && free(0, Math.sign(want.z))) return { x: 0, z: Math.sign(want.z) }
    return null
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

  /** One frame of the small steps to a spot nearby. */
  private stepAside(dt: number, step: Sidestep) {
    const from = (step.from ??= { x: this.x, z: this.z, heading: this.heading })
    const points = [from, ...step.points]
    const length = lengthOf(points)
    const turn = turnFrom(from.heading, step.facing)
    step.seconds ||= Math.max(SMALL_SECONDS, length / SMALL_SPEED, Math.abs(turn) / SMALL_TURN)
    step.time += dt
    const done = MathUtils.smoothstep(step.time / step.seconds, 0, 1)
    // The point this far along the way, and which way it goes there.
    let at = 1
    let gone = length * done
    while (at < points.length - 1 && gone > lengthOf(points.slice(at - 1, at + 1))) {
      gone -= lengthOf(points.slice(at - 1, at + 1))
      at += 1
    }
    const [a, b] = [points[at - 1], points[at]]
    const stretch = lengthOf([a, b]) || 1
    const way = { x: (b.x - a.x) / stretch, z: (b.z - a.z) / stretch }
    this.x = a.x + way.x * gone
    this.z = a.z + way.z * gone
    this.heading = from.heading + turn * done
    if (done >= 1) {
      this.stop()
      return
    }

    const steps = Math.max(1, Math.ceil(length / SMALL_STEP))
    const part = (done * steps) % 1
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)]
    const left = ((way.x * cos - way.z * sin) * length) / steps
    const ahead = ((way.x * sin + way.z * cos) * length) / steps
    // The leg on the side they go to leads. Straight ahead or back, the legs take turns.
    const even = Math.floor(done * steps) % 2 === 0
    const fresh = !this.smallStep || part < this.smallPart
    const lead = !fresh && this.smallStep ? this.smallStep.lead : Math.abs(left) > 0.3 * Math.abs(ahead) ? (left > 0 ? 1 : -1) : even ? 1 : -1
    this.smallPart = part
    this.smallStep = {
      left,
      ahead,
      apart: Math.sin(part * Math.PI) ** 2,
      lead,
      liftLead: part < 0.5 ? Math.sin(part * 2 * Math.PI) : 0,
      liftOther: part > 0.5 ? -Math.sin(part * 2 * Math.PI) : 0,
    }
  }

  /** Advances one frame of smooth walking. Returns true while more frames are needed. */
  update(dt: number) {
    const held = this.keys.x !== 0 || this.keys.z !== 0
    if (held) this.stop()
    if (this.sidestep && this.speed < 1e-3) {
      this.stepAside(dt, this.sidestep)
      return this.moving
    }

    let want: Direction | null = null
    /** Furniture is in the way of the keys: face it, but stay put. */
    let blocked: Direction | null = null
    let remaining = Infinity
    if (held) {
      const length = Math.hypot(this.keys.x, this.keys.z)
      const wish = { x: this.keys.x / length, z: this.keys.z / length }
      want = this.along(wish)
      if (!want) blocked = wish
    } else {
      while (this.path.length && Math.hypot(this.path[0].x - this.x, this.path[0].z - this.z) < ARRIVED) {
        this.path.shift()
      }
      // Cut the corner as soon as the way past it is clear, instead of swinging round the point.
      while (this.path.length > 1 && clearLine(this, this.path[1])) this.path.shift()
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
        const facing = this.arriveFacing
        if (facing !== null && this.path.length === 1 && remaining < LAST_BIT) {
          if (Math.abs(turnFrom(Math.atan2(want.x, want.z), facing)) > STRAIGHT_AHEAD) {
            const points = this.path
            this.stop()
            this.sidestep = { points, facing, seconds: 0, time: 0 }
            want = null
          }
        }
      }
    }

    // Turn toward where the walk goes, never faster than TURN_RATE.
    const toward = want ?? blocked
    const goalHeading = toward ? Math.atan2(toward.x, toward.z) : this.speed < 1e-3 ? this.arriveFacing : null
    let turnLeft = 0
    if (goalHeading !== null) {
      turnLeft = turnFrom(this.heading, goalHeading)
      const turn = MathUtils.clamp(turnLeft, -TURN_RATE * dt, TURN_RATE * dt)
      this.heading += turn
      turnLeft -= turn
      if (!toward && Math.abs(turnLeft) < 1e-3) this.arriveFacing = null
    }

    // Speed up softly, slow down softly, and slow before the end of a clicked walk.
    // Facing away from the way to go, the character turns first, then walks.
    const facing = Math.max(0, Math.cos(turnLeft))
    const ahead = roomAhead(this, this.heading, TOES + STEP_REACH + EARLY)
    const behind = roomAhead(this, this.heading + Math.PI, HEELS + STEP_REACH + EARLY)
    const stride = MathUtils.clamp((Math.min(ahead - TOES, behind - HEELS) - EARLY) / STEP_REACH, 0, 1)
    this.stride += MathUtils.clamp(stride - this.stride, -8 * dt, 3 * dt)
    const pace = 0.4 + 0.6 * this.stride
    const target = want ? SPEED * pace * facing * Math.min(1, Math.sqrt(2 * DECELERATION * remaining)) : 0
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
