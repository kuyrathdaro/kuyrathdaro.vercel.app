import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { placeOf, reachTo, turnBone, type Arm } from './reachKeys'
import type { Frets, Way } from '../components/scenes/pluck'
import { GUITAR_SPOT } from './views'

/**
 * Picking the guitar up and playing it. Everything is a plain function of one number: 0 is the
 * guitar on its stand, 1 is the playing pose. So putting it back is the same motion backward, and
 * it can turn around at any moment without a jump.
 *
 * The playing pose was solved against the real meshes: elbows low and close, wrists nearly
 * straight, fingertips on the strings, the thumb behind the neck, and no arm inside the guitar. Positions are in the character's own
 * frame, in meters: x to their left, y up, z ahead. On the guitar, x goes across the strings (low
 * E is at -x), y runs along the neck, and z is the front.
 */

export const PICK_SECONDS = 3.2
export const PUT_BACK_SECONDS = 2.8

const deg = MathUtils.degToRad
const X = new Vector3(1, 0, 0)
const Z = new Vector3(0, 0, 1)
/** The mesh is modeled leaning back on its stand. This takes the lean out. */
const UNLEAN = new Quaternion().setFromAxisAngle(X, deg(6))
/** GUITAR_SIZE in build_room.py. Points on the guitar below are for a full-size one. */
const SIZE = 0.85
/** The point the guitar is placed by: the middle of its body. */
const GRIP = new Vector3(0, 0.2, 0).multiplyScalar(SIZE)
/** On the stand (GUITAR in build_room.py). */
const REST = new Vector3(0.83, 0.095, -1.48)
/** Where the character steps in to, to reach the neck. */
const NEAR = { x: 0.83, z: -1.11 }

/** Carried upright in front, clear of the bed and the desk, while the character turns round. */
const CARRY = new Vector3(0.02, 0.76, 0.37)
const PLAY = new Vector3(-0.02, 0.793, 0.151)
/** The neck to the character's left and 36 degrees up. */
const PLAY_TURN = new Quaternion().setFromAxisAngle(Z, deg(-54))

const LEAN_IN = deg(17)
const LEAN_PLAY = deg(5)
export const PLAY_LOOK = { turn: deg(14), nod: deg(12) }

/** A hand on the guitar: where the knuckles are, where the fingers point, and what the palm faces. */
type Grasp = { knuckles: Vector3; fingers: Vector3; palm: Vector3 }
const GRAB: Grasp = {
  knuckles: new Vector3(-0.044, 0.7, 0.0),
  fingers: new Vector3(0, 0, -1),
  palm: new Vector3(1, 0, 0),
}
const FRETS: Grasp = {
  knuckles: new Vector3(0.073, 0.744, 0.036),
  fingers: new Vector3(0.191, 0.379, 1.2),
  palm: new Vector3(-0.64, 0.334, -0.4),
}
const STRINGS: Grasp = {
  knuckles: new Vector3(-0.05, 0.276, 0.14),
  fingers: new Vector3(0.921, 0.657, 0.15),
  palm: new Vector3(-0.588, -0.412, -1),
}
const FRET_WRIST = 0.085
const STRUM_WRIST = 0.105

const ease = MathUtils.smootherstep

/** What happens when, each eased from 0 to 1. */
function stages(p: number) {
  return {
    stepIn: ease(p, 0, 0.22),
    grab: ease(p, 0.04, 0.24),
    lift: ease(p, 0.24, 0.46),
    turn: MathUtils.smoothstep(p, 0.4, 0.82),
    stepOut: ease(p, 0.44, 0.84),
    tilt: ease(p, 0.62, 0.94),
    raise: ease(p, 0.46, 0.74),
    strum: ease(p, 0.78, 1),
  }
}

/** The character's place on the floor, their heading, and how far the legs are through a step. */
export function pickUpBody(p: number, from: { x: number; z: number; heading: number }) {
  const { stepIn, stepOut, turn } = stages(p)
  const near = stepIn * (1 - stepOut)
  const inward = MathUtils.clamp(p / 0.22, 0, 1)
  const outward = MathUtils.clamp((p - 0.44) / 0.4, 0, 1)
  const step = outward > 0 ? outward : inward
  return {
    x: MathUtils.lerp(from.x, NEAR.x, near),
    z: MathUtils.lerp(from.z, NEAR.z, near),
    // Round by the bed side, where there is room for the guitar.
    heading: MathUtils.lerp(from.heading, from.heading + turnAway(from.heading), turn),
    phase: step,
    stride: Math.sin(step * Math.PI) * 0.4,
  }
}

/** From facing the stand to facing the room (GUITAR_SPOT.facingRoom), always through the bed side. */
const turnAway = (heading: number) =>
  -MathUtils.euclideanModulo(heading - GUITAR_SPOT.facingRoom, Math.PI * 2)

/** Puts the guitar where it belongs at this moment. Needs the character's body placed first. */
export function placeGuitar(guitar: Object3D, body: Object3D, p: number) {
  const { lift, tilt } = stages(p)
  body.updateWorldMatrix(true, false)
  const lean = UNLEAN.clone().invert()
  const onStand = GRIP.clone().applyQuaternion(lean).add(REST)
  const grip = onStand
    .lerp(CARRY.clone().applyMatrix4(body.matrixWorld), lift)
    .lerp(PLAY.clone().applyMatrix4(body.matrixWorld), tilt)
  // The front of the guitar faces the room the whole time: the character turns round behind it.
  const facing = new Quaternion().setFromEuler(new Euler(0, GUITAR_SPOT.facingRoom, 0))
  const turned = lean.slerp(new Quaternion(), lift).slerp(facing.multiply(PLAY_TURN), tilt)
  guitar.position.copy(grip).sub(GRIP.clone().applyQuaternion(turned))
  guitar.quaternion.copy(turned).multiply(UNLEAN)
  guitar.updateWorldMatrix(true, false)
}

/** Back on the stand, exactly as it was. */
export function restGuitar(guitar: Object3D) {
  guitar.position.copy(REST)
  guitar.quaternion.identity()
}

export const liftOf = (p: number) => stages(p).lift

/** How far the back leans over the guitar, in radians. */
export function leanOf(p: number) {
  const { grab, lift, tilt } = stages(p)
  return LEAN_IN * grab * (1 - lift) + LEAN_PLAY * tilt
}

/** The turn that brings one way of holding a hand (fingers, palm) to another. */
export function handTurn(side: 1 | -1, { fingers, palm }: Pick<Grasp, 'fingers' | 'palm'>) {
  const d = fingers.clone().normalize()
  const n = palm.clone().addScaledVector(d, -palm.dot(d)).normalize()
  const t = side > 0 ? n.clone().cross(d) : d.clone().cross(n)
  const out = side > 0 ? n : n.clone().negate()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(d, t, out))
}

/** At rest the arms hang: fingers down, palms toward the body. */
const hanging = (side: 1 | -1) =>
  handTurn(side, { fingers: new Vector3(side * 0.016, -0.078, 0.015), palm: new Vector3(-side, 0, 0) })

/** How far the fingers bend, in degrees: at the knuckles, at the middle joint, the index, the thumb. */
export type Curl = { knuckles: number; middle: number; index: number; thumb: number }

type Hold = {
  /** On the guitar, in real meters. */
  wrist: Vector3
  turn: Quaternion
  curl: Curl
}

/** Where a hand goes, all in world space. */
type Grip = {
  wrist: Vector3
  /** From handTurn, brought into world space. */
  turn: Quaternion
  curl: Curl
  /** Which way the elbow points. */
  elbow: Vector3
}

/** Moves one arm so its hand holds something. `amount` blends from the pose it had (0) to that (1). */
export function gripWith(arm: Arm, { wrist, turn, curl, elbow }: Grip, amount: number) {
  if (amount <= 0) return
  reachTo(arm, wrist, elbow, amount)

  const goal = turn.clone().multiply(hanging(arm.side).invert()).multiply(arm.handRest)
  const now = arm.hand.getWorldQuaternion(new Quaternion())
  const next = now.clone().slerp(goal, amount)
  turnBone(arm.hand, next.multiply(now.invert()))

  // Curl the fingers toward the palm.
  const fingers = X.clone().applyQuaternion(turn)
  const palm = Z.clone().applyQuaternion(turn).multiplyScalar(arm.side)
  const axis = fingers.cross(palm).normalize()
  const bend = (degrees: number) => new Quaternion().setFromAxisAngle(axis, deg(degrees) * amount)
  turnBone(arm.fingers, bend(curl.knuckles))
  turnBone(arm.index, bend(curl.index))
  if (arm.fingerTips) turnBone(arm.fingerTips, bend(curl.middle))
  if (arm.thumb) turnBone(arm.thumb, bend(curl.thumb))
}

/** Moves one arm so its hand holds the guitar. */
function holdGuitar(arm: Arm, guitar: Object3D, body: Object3D, hold: Hold, elbow: Vector3, amount: number) {
  // The guitar's own frame, without the lean the mesh was modeled with.
  const frame = guitar.getWorldQuaternion(new Quaternion()).multiply(UNLEAN.clone().invert())
  const wrist = hold.wrist.clone().applyQuaternion(frame).add(placeOf(guitar))
  const elbowAim = elbow.clone().applyQuaternion(body.getWorldQuaternion(new Quaternion()))
  gripWith(arm, { wrist, turn: frame.multiply(hold.turn), curl: hold.curl, elbow: elbowAim }, amount)
}

/** A point in the character's frame, as seen from the guitar (without the lean of the mesh). */
function onGuitar(point: Vector3, guitar: Object3D, body: Object3D) {
  const frame = guitar.getWorldQuaternion(new Quaternion()).multiply(UNLEAN.clone().invert())
  return point.clone().applyMatrix4(body.matrixWorld).sub(placeOf(guitar)).applyQuaternion(frame.invert())
}

/** The hand does not shrink with the guitar, so its length is in real meters. */
const wristOf = ({ knuckles, fingers }: Grasp, length: number) =>
  knuckles.clone().multiplyScalar(SIZE).addScaledVector(fingers.clone().normalize(), -length)

const GRAB_CURL: Curl = { knuckles: 50, middle: 65, index: 50, thumb: 25 }
const FRETS_CURL: Curl = { knuckles: 0, middle: 63, index: 47, thumb: 37 }
const STRINGS_CURL: Curl = { knuckles: 21.6, middle: 1, index: 21.6, thumb: 15 }
/** Both elbows hang low and close to the body, the way a player holds them. */
const LEFT_ELBOW = new Vector3(0.306, -0.829, -0.318)
const RIGHT_ELBOW = new Vector3(-1.2, -0.6, 1)
/**
 * The right arm lifts out of the way first, the guitar settles under it, and then the hand comes
 * down on the strings. This is where the raised wrist waits, in the character's own frame.
 */
const RAISED = new Vector3(-0.3, 1.03, 0.3)

/** The middle of the neck, seen along it. */
const NECK = new Vector3(0, 0, 0.04).multiplyScalar(SIZE)
const Y = new Vector3(0, 1, 0)
const HALF_TURN = new Quaternion().setFromAxisAngle(Y, Math.PI)
/** FRETS as it would be from the front of the guitar, where the left hand first takes the neck. */
const FRETS_WRIST = wristOf(FRETS, FRET_WRIST).sub(NECK).applyQuaternion(HALF_TURN)
const FRETS_TURN = HALF_TURN.clone().multiply(handTurn(1, FRETS))

/** Both arms: the left takes the neck and slides to the frets, the right comes over the strings. */
export function holdWithArms(arms: Arm[], guitar: Object3D, body: Object3D, p: number, right: StrumHand, left: FretHand) {
  const { grab, turn: round, tilt, raise, strum } = stages(p)
  for (const arm of arms) {
    if (arm.side > 0) {
      // The guitar keeps facing the room while the character turns round behind it, so the neck
      // turns inside the hand: the hand goes round the neck and never through it.
      const about = new Quaternion().setFromAxisAngle(Y, -Math.PI * round)
      const wrist = wristOf(GRAB, FRET_WRIST).sub(NECK).lerp(FRETS_WRIST, tilt).applyQuaternion(about).add(NECK)
      wrist.x += left.across * SIZE * tilt
      wrist.y += left.along * SIZE * tilt
      const turn = about.multiply(handTurn(1, GRAB).slerp(FRETS_TURN, tilt))
      const open = 1 - left.loose * 0.35
      const curl: Curl = {
        knuckles: MathUtils.lerp(GRAB_CURL.knuckles, FRETS_CURL.knuckles, tilt) * open,
        middle: MathUtils.lerp(GRAB_CURL.middle, FRETS_CURL.middle, tilt) * open,
        index: MathUtils.lerp(GRAB_CURL.index, FRETS_CURL.index, tilt) * open,
        thumb: MathUtils.lerp(GRAB_CURL.thumb, FRETS_CURL.thumb, tilt),
      }
      holdGuitar(arm, guitar, body, { wrist, turn, curl }, LEFT_ELBOW, grab)
    } else {
      const wrist = wristOf(STRINGS, STRUM_WRIST)
      wrist.x += right.across
      // The far strings are nearer the edge the sleeve lies on, so the hand lifts a little there.
      wrist.z += Math.max(0, right.across) * 0.6
      if (strum < 1) wrist.lerp(onGuitar(RAISED, guitar, body), 1 - strum)
      holdGuitar(arm, guitar, body, { wrist, turn: handTurn(-1, STRINGS), curl: STRINGS_CURL }, RIGHT_ELBOW, raise)
    }
  }
}

const CHANGE_SECONDS = 0.32
/** Meters from the nut to a fret (the string length is 0.645 m). */
const fretAt = (fret: number) => 0.645 * (1 - 2 ** (-fret / 12))
/** Where a finger presses for a fret: behind it, nearer to it than to the one before. */
const pressAt = (fret: number) => MathUtils.lerp(fretAt(fret - 1), fretAt(fret), 0.6)
/** Where the index finger lands with the hand at its usual place, in meters from the nut. */
const INDEX_AT = 0.012

/** The left hand changing chords: the fingers open, it slides to the new frets, and they close. */
export class FretHand {
  /** Meters along the neck from the usual place, toward the nut. */
  along = 0
  /** Meters across the neck, toward the strings the chord presses. */
  across = 0
  /** How open the fingers are, 0 to 1. */
  loose = 0
  private goal = { along: 0, across: 0 }
  private time = Infinity

  hold(frets: Frets) {
    const pressed = frets.flatMap((fret, string) => (fret ? [{ fret, string }] : []))
    if (!pressed.length) return
    // The index finger goes to the lowest fret, and the others fall on the frets after it.
    const lowest = Math.min(...pressed.map(({ fret }) => fret))
    const string = pressed.reduce((sum, press) => sum + press.string, 0) / pressed.length
    this.goal = { along: INDEX_AT - pressAt(lowest), across: (string / 2.5 - 1) * 0.007 }
    this.time = 0
  }

  /** Advances one frame. Returns true while the hand still moves. */
  update(dt: number) {
    if (this.time === Infinity) return false
    this.time += dt
    this.along = MathUtils.damp(this.along, this.goal.along, 12, dt)
    this.across = MathUtils.damp(this.across, this.goal.across, 12, dt)
    this.loose = Math.sin(MathUtils.clamp(this.time / CHANGE_SECONDS, 0, 1) * Math.PI)
    const left = Math.abs(this.along - this.goal.along) + Math.abs(this.across - this.goal.across)
    if (this.time > CHANGE_SECONDS && left < 2e-4) this.settle()
    return this.time !== Infinity
  }

  /** At the new chord at once. */
  settle() {
    this.along = this.goal.along
    this.across = this.goal.across
    this.loose = 0
    this.time = Infinity
  }
}

/** How far the hand goes past the middle of the strings, each way. */
const STRUM_REACH = 0.04
const STRUM_SECONDS = 0.36

/** The right hand going across the strings, down or up, and back to the middle. */
export class StrumHand {
  /** Meters across the strings, from the middle. */
  across = 0
  private time = Infinity
  private way: Way = 'down'

  play(way: Way) {
    this.way = way
    this.time = 0
  }

  stop() {
    this.time = Infinity
    this.across = 0
  }

  private get goal() {
    const end = this.way === 'down' ? STRUM_REACH : -STRUM_REACH
    if (this.time < 0.08) return -end
    return this.time < STRUM_SECONDS ? end : 0
  }

  /** Advances one frame. Returns true while the hand still moves. */
  update(dt: number) {
    if (this.time === Infinity) return false
    this.time += dt
    this.across = MathUtils.damp(this.across, this.goal, 14, dt)
    if (this.time > STRUM_SECONDS && Math.abs(this.across) < 2e-4) this.stop()
    return this.time !== Infinity
  }
}

