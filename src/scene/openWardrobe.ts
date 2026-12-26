import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { gripWith, handTurn, type Curl } from './playGuitar'
import type { Arm } from './reachKeys'
import { WARDROBE_SPOT } from './views'

/**
 * Opening the wardrobe by hand. Like the guitar, everything is a plain function of one number: 0 is
 * standing in front of the closed wardrobe, 1 is stepped back with both doors open and the arms down.
 * So letting go halfway through is the same motion backward. The pose was checked against the real
 * meshes in every outfit: no hand or sleeve goes into the doors or the handles.
 */

/** The doors take 46% of this: 1.2 seconds to open, and 1 to close. */
export const OPEN_SECONDS = 2.6
export const CLOSE_SECONDS = 2.2
/** From here on the doors are open and the character stands as they did before. */
export const OPENED = 0.85

const deg = MathUtils.degToRad
const RIGHT = new Vector3(1, 0, 0)
const ease = MathUtils.smootherstep

/** How far the doors open, in radians. */
const OPEN = deg(75)
/** Where the body stands to take the handles. It steps back with the doors, to where it started. */
const NEAR_X = -1.06
const LEAN = deg(9)

/** The doors turn about these points. The right door is on the character's right (-z). */
const HINGE_X = -1.496
const HINGE_Z = { left: 0.295, right: -0.495 }
/** The handle bar, from the hinge: out from the door, up, and along it (make_wardrobe in build_room.py). */
export const BAR = { out: 0.058, y: 1.02, along: 0.325 }

/**
 * The hand on a handle: the wrist is `along` the hand and `off` the palm from the bar, and the
 * fingers point `inward` (radians) from straight ahead.
 */
export const HANDLE_GRIP = {
  along: 0.094,
  off: 0.048,
  inward: 0.34,
  /** How much of the door's turn the hands follow. */
  follow: 0.88,
  curl: { knuckles: 16, middle: 27, index: 16, thumb: 28 } satisfies Curl as Curl,
}

function stages(p: number) {
  return {
    stepIn: ease(p, 0, 0.26),
    grab: ease(p, 0.06, 0.32),
    open: ease(p, 0.34, 0.8),
    // The hands pull the doors about halfway, then let go and the doors swing on.
    letGo: ease(p, 0.56, 0.8),
  }
}

/** How far the doors are open, in radians. */
export const doorAngleOf = (p: number) => stages(p).open * OPEN

/** The character's place on the floor, and how far the legs are through a short step. */
export function openBody(p: number, from: { x: number; z: number; heading: number }) {
  const { stepIn, open } = stages(p)
  const near = stepIn * (1 - open)
  const inward = MathUtils.clamp(p / 0.26, 0, 1)
  const back = MathUtils.clamp((p - 0.34) / 0.46, 0, 1)
  const step = back > 0 ? 1 - back : inward
  return {
    x: MathUtils.lerp(from.x, NEAR_X, near),
    z: MathUtils.lerp(from.z, WARDROBE_SPOT.z, near),
    heading: from.heading,
    phase: step,
    stride: Math.sin(step * Math.PI) * 0.35,
  }
}

/** How far the back leans to the handles, in radians. */
export function openLean(p: number) {
  const { grab, open } = stages(p)
  return LEAN * grab * (1 - open)
}

/** The sideways axis to lean about, in world space. */
export const leanAxis = (body: Object3D) => RIGHT.clone().applyQuaternion(body.getWorldQuaternion(new Quaternion()))

/** Where a handle is now, in world space. */
function barAt(side: 1 | -1, angle: number) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const x = HINGE_X + BAR.out * cos + BAR.along * sin
  const z = (side > 0 ? HINGE_Z.left : HINGE_Z.right) + side * (BAR.out * sin - BAR.along * cos)
  return new Vector3(x, BAR.y, z)
}

/** Both hands take the handles, bring the doors round, and let go. Needs the body placed first. */
export function pullDoors(arms: Arm[], body: Object3D, p: number) {
  const { grab, letGo } = stages(p)
  const amount = grab * (1 - letGo)
  if (amount <= 0) return
  const angle = doorAngleOf(p)
  const frame = body.getWorldQuaternion(new Quaternion())
  for (const arm of arms) {
    const { side } = arm
    // Reaching ahead with the thumb up. The hand turns in with its door as it comes round.
    const out = -HANDLE_GRIP.inward - HANDLE_GRIP.follow * angle
    const fingers = new Vector3(side * Math.sin(out), 0.1, Math.cos(out)).normalize()
    const palm = new Vector3(-side, 0, 0)
    palm.addScaledVector(fingers, -palm.dot(fingers)).normalize()
    const wrist = barAt(side, angle)
      .addScaledVector(fingers.clone().applyQuaternion(frame), -HANDLE_GRIP.along)
      .addScaledVector(palm.clone().applyQuaternion(frame), -HANDLE_GRIP.off)
    const turn = frame.clone().multiply(handTurn(side, { fingers, palm }))
    const elbow = new Vector3(side * (0.6 + angle), -1, -0.2).applyQuaternion(frame)
    gripWith(arm, { wrist, turn, curl: HANDLE_GRIP.curl, elbow }, amount)
  }
}
