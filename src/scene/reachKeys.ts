import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { KEYBOARD } from './views'

/** The arm bones, from the shoulder to the first finger joint. */
export type Arm = { side: 1 | -1; upper: Object3D; fore: Object3D; hand: Object3D; fingers: Object3D; index: Object3D }

/** The forearm takes part of the turn that brings the palm down, and the wrist does the rest. */
const PALM_TURN = MathUtils.degToRad(40)
/** Each hand moves this far up and down while typing, in meters. */
const TAP_HEIGHT = 0.012
const TAPS_PER_SECOND = 1.6
const DOWN = new Vector3(0, -1, 0)

export function findArm(root: Object3D, side: 'L' | 'R'): Arm | null {
  const [upper, fore, hand, fingers, index] = ['upper_arm', 'forearm', 'hand', 'fingers_01', 'index'].map((name) =>
    root.getObjectByName(name + side),
  )
  if (!upper || !fore || !hand || !fingers || !index) return null
  return { side: side === 'L' ? 1 : -1, upper, fore, hand, fingers, index }
}

const place = (object: Object3D) => object.getWorldPosition(new Vector3())

/** Turns a bone by a rotation given in world space. */
function turnBone(bone: Object3D, turn: Quaternion) {
  if (!bone.parent) return
  const parent = bone.parent.getWorldQuaternion(new Quaternion())
  bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
}

/** Turns a bone so the line from `from` to `to` points along `aim` instead. */
function aimBone(bone: Object3D, from: Vector3, to: Vector3, aim: Vector3, amount = 1) {
  const full = new Quaternion().setFromUnitVectors(to.clone().sub(from).normalize(), aim.clone().normalize())
  turnBone(bone, new Quaternion().slerp(full, amount))
}

/**
 * Puts one hand on the laptop keys: a plain two-bone reach, with the elbow low and outward.
 * `amount` blends from the seated pose (0) to the keys (1). `typing` is the time in seconds,
 * scaled by `tap` (0 holds the hands still).
 */
export function reachKeys({ side, upper, fore, hand, fingers, index }: Arm, amount: number, typing: number, tap: number) {
  // The character's left hand goes to the left half of the keyboard as they see it.
  const goal = new Vector3(KEYBOARD.x - side * KEYBOARD.handGap, KEYBOARD.y, KEYBOARD.z)
  const beat = Math.sin((typing * TAPS_PER_SECOND + (side > 0 ? 0 : 0.5)) * Math.PI * 2)
  goal.y += Math.max(0, beat) * TAP_HEIGHT * tap

  const shoulder = place(upper)
  const elbow = place(fore)
  const wrist = place(hand)
  const target = wrist.clone().lerp(goal, amount)
  const a = shoulder.distanceTo(elbow)
  const b = elbow.distanceTo(wrist)
  const along = target.clone().sub(shoulder)
  const reach = MathUtils.clamp(along.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995)
  along.normalize()
  const cos = MathUtils.clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1)
  const out = DOWN.clone().add(new Vector3(-side * 0.5, 0, 0.3))
  out.addScaledVector(along, -out.dot(along)).normalize()
  const bent = along.clone().multiplyScalar(cos).addScaledVector(out, Math.sqrt(1 - cos * cos))

  aimBone(upper, shoulder, elbow, bent, amount)
  aimBone(fore, place(fore), place(hand), target.clone().sub(place(fore)), amount)

  const palm = side * PALM_TURN * amount
  turnBone(fore, new Quaternion().setFromAxisAngle(place(hand).sub(place(fore)).normalize(), palm))
  const ahead = new Vector3(side * 0.12, -0.08, -1).normalize()
  aimBone(hand, place(hand), place(fingers), ahead, amount)
  // Level the palm: the index finger sits beside the others, on the inner side, not above them.
  const across = place(index).sub(place(fingers)).projectOnPlane(ahead).normalize()
  const inward = new Vector3(side, 0, 0).projectOnPlane(ahead).normalize()
  const roll = Math.atan2(across.clone().cross(inward).dot(ahead), across.dot(inward))
  turnBone(hand, new Quaternion().setFromAxisAngle(ahead, roll * amount))
}
