import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { placeOf, reachTo, turnBone, type Arm } from './reachKeys'
import type { Frets, Way } from '../components/scenes/pluck'
import { GUITAR_STAND } from './views'

/**
 * Taking the guitar and playing it. The character walks up to the stand and takes the neck, a short
 * fade follows, and then they play it facing the visitor. So nobody has to turn round with it.
 *
 * The playing pose was solved against the real meshes: the strumming hand loose over the strings,
 * the left thumb behind the neck, and no arm inside the guitar.
 * Positions are in the character's own frame, in meters: x to their left, y up, z ahead. On the
 * guitar, x goes across the strings (low E is at -x), y runs along the neck, and z is the front.
 */

/** Reaching for the neck, and letting go again when the visitor changes their mind. */
export const TAKE_SECONDS = 0.9
export const LET_GO_SECONDS = 0.7

const deg = MathUtils.degToRad
const X = new Vector3(1, 0, 0)
const Z = new Vector3(0, 0, 1)
/** The mesh is modeled leaning back on its stand. This takes the lean out. */
const UNLEAN = new Quaternion().setFromAxisAngle(X, deg(6))
/** GUITAR_SIZE in build_room.py. Points on the guitar below are for a full-size one. */
const SIZE = 1
/** The point the guitar is placed by: the middle of its body. */
const GRIP = new Vector3(0, 0.2, 0).multiplyScalar(SIZE)
/** On the stand (GUITAR in build_room.py). */
const REST = new Vector3(GUITAR_STAND.x, 0.095, GUITAR_STAND.z)

/** Low and to the right, so the strumming hand reaches the sound hole with the elbow hanging down. */
const PLAY = new Vector3(-0.13, 0.715, 0.16)
/** The neck to the character's left and 38 degrees up. */
const PLAY_TURN = new Quaternion().setFromAxisAngle(Z, deg(-52))

/** Leaning in to the stand. */
const LEAN_IN = deg(17)
const LEAN_PLAY = deg(5)
export const PLAY_LOOK = { turn: deg(14), nod: deg(12) }

/** A hand on the guitar: where the knuckles are, where the fingers point, and what the palm faces. */
type Grasp = { knuckles: Vector3; fingers: Vector3; palm: Vector3 }
/** The neck on its stand, taken from the side: the fingers wrap behind it and the thumb goes over the strings. */
const GRAB: Grasp = {
  knuckles: new Vector3(-0.0458, 0.7377, 0.0201),
  fingers: new Vector3(0.1631, 0.2843, -0.9),
  palm: new Vector3(1, 0.54, -0.3961),
}
const FRETS: Grasp = {
  knuckles: new Vector3(0.0509, 0.7681, 0.064),
  fingers: new Vector3(-0.2236, 0.3098, 1.2),
  palm: new Vector3(-0.6393, 0.174, -0.7739),
}
/** A loose hand in front of the sound hole, with the fingertips just over the strings. */
const STRINGS: Grasp = {
  knuckles: new Vector3(-0.0308, 0.3256, 0.142),
  fingers: new Vector3(1, 0.039, 0.331),
  palm: new Vector3(-0.252, -0.0135, -1),
}
const FRET_WRIST = 0.085
const STRUM_WRIST = 0.105

const ease = MathUtils.smootherstep

/** Puts the guitar in the playing pose. Needs the character's body placed first. */
export function placeGuitar(guitar: Object3D, body: Object3D) {
  body.updateWorldMatrix(true, false)
  const turned = body.getWorldQuaternion(new Quaternion()).multiply(PLAY_TURN)
  guitar.position.copy(PLAY).applyMatrix4(body.matrixWorld).sub(GRIP.clone().applyQuaternion(turned))
  guitar.quaternion.copy(turned).multiply(UNLEAN)
  guitar.updateWorldMatrix(true, false)
}

/** Back on the stand, exactly as it was. */
export function restGuitar(guitar: Object3D) {
  guitar.position.copy(REST)
  guitar.quaternion.identity()
}

/** How far the back leans, in radians: to the stand while taking the guitar, and over it while playing. */
export const leanOf = (take: number, playing: boolean) => (playing ? LEAN_PLAY : LEAN_IN * ease(take, 0, 1))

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

/** The hand does not shrink with the guitar, so its length is in real meters. */
const wristOf = ({ knuckles, fingers }: Grasp, length: number) =>
  knuckles.clone().multiplyScalar(SIZE).addScaledVector(fingers.clone().normalize(), -length)

const GRAB_CURL: Curl = { knuckles: 5, middle: 50, index: 5, thumb: 45 }
const FRETS_CURL: Curl = { knuckles: -5, middle: 65, index: -5, thumb: 45 }
const STRINGS_CURL: Curl = { knuckles: 37, middle: 20, index: 36, thumb: 30 }
/** The left elbow hangs low and close to the body. The right one is out to the side and low, so the forearm lies over the edge. */
const LEFT_ELBOW = new Vector3(0.306, -0.829, -0.318)
const RIGHT_ELBOW = new Vector3(-1, -0.45, 1)

/** The left hand goes to the neck of the guitar on its stand. `take` runs from 0 (arms down) to 1 (held). */
export function takeNeck(arms: Arm[], guitar: Object3D, body: Object3D, take: number) {
  const hold = { wrist: wristOf(GRAB, FRET_WRIST), turn: handTurn(1, GRAB), curl: GRAB_CURL }
  for (const arm of arms) if (arm.side > 0) holdGuitar(arm, guitar, body, hold, LEFT_ELBOW, ease(take, 0, 1))
}

/** Both arms while playing: the left hand on the frets, the right over the strings. */
export function holdWithArms(arms: Arm[], guitar: Object3D, body: Object3D, right: StrumHand, left: FretHand) {
  for (const arm of arms) {
    if (arm.side > 0) {
      const wrist = wristOf(FRETS, FRET_WRIST)
      wrist.x += left.across * SIZE
      wrist.y += left.along * SIZE
      const open = 1 - left.loose * 0.35
      const curl: Curl = {
        knuckles: FRETS_CURL.knuckles * open,
        middle: FRETS_CURL.middle * open,
        index: FRETS_CURL.index * open,
        thumb: FRETS_CURL.thumb,
      }
      holdGuitar(arm, guitar, body, { wrist, turn: handTurn(1, FRETS), curl }, LEFT_ELBOW, 1)
    } else {
      const wrist = wristOf(STRINGS, STRUM_WRIST)
      wrist.x += right.across
      // A strum is a small arc: the fingers are nearest the strings in the middle and swing out at both ends.
      const fingers = STRINGS.fingers.clone()
      fingers.z += STRUM_SWING * (right.across / STRUM_REACH) ** 2
      const turn = handTurn(-1, { fingers, palm: STRINGS.palm })
      holdGuitar(arm, guitar, body, { wrist, turn, curl: STRINGS_CURL }, RIGHT_ELBOW, 1)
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
/** How far the fingers swing out at the ends of a strum (0.12 is about 7 degrees). */
const STRUM_SWING = 0.12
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

