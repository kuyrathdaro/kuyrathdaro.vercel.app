import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import {
  AnimationMixer,
  Euler,
  MathUtils,
  Plane,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three'
import { onPlayed } from '../components/scenes/pluck'
import { makeEyelids } from './eyelids'
import { objectInReach, spotAt } from './interact'
import {
  FretHand,
  holdWithArms,
  leanOf,
  LET_GO_SECONDS,
  placeGuitar,
  PLAY_LOOK,
  restGuitar,
  StrumHand,
  TAKE_SECONDS,
  takeNeck,
} from './playGuitar'
import { CLOSE_SECONDS, doorAngleOf, leanAxis, OPEN_SECONDS, openBody, OPENED, openLean, pullDoors } from './openWardrobe'
import { findArm, reachKeys, turnBone, type Arm } from './reachKeys'
import { characterMaterials, setOpacity } from './useOutfitFade'
import { BLANKET_EDGE, CHAIR_SPOT, LYING, OBJECTS, SEAT, type ObjectId, type SpotId } from './views'
import type { Walker } from './walker'

type Acting = {
  /** The open section, or null. The character looks at the object they are using. */
  active: ObjectId | null
  /** Goes up by one each time the character should wave. */
  waves: number
  /** Still mode or reduced motion: poses change at once, and there is no walk cycle. */
  instant: boolean
  /** Where the character stands and walks. Read and advanced every frame. */
  walker: Walker
  /** The group that carries the character across the floor. */
  body: RefObject<Object3D | null>
  /** Called when the object in reach changes. */
  onReach: (id: ObjectId | null) => void
  /** Called when the character arrives at, or leaves, the spot an object is used from. */
  onSpot: (id: SpotId | null) => void
  /** Sitting on the desk chair at the laptop. */
  seated: boolean
  /** Reaches for the guitar on its stand. */
  taking: boolean
  /** Plays the guitar. This starts and ends behind the fade of a scene change. */
  playing: boolean
  /** Opens the wardrobe by hand. When this ends before the doors are open, they close again. */
  opening: boolean
  /** The doors stand open, and Room holds them there. */
  opened: boolean
  onSettled: (at: SpotId | null) => void
  asleep: boolean
  unseen: boolean
}

const BLEND_SECONDS = 0.25
const RAISED_HAND = 0.85
const STILL_WAVE_MS = 1500
const HEAD_HEIGHT = 1.5
const MAX_TURN = MathUtils.degToRad(28)
const MAX_NOD = MathUtils.degToRad(10)
/** Seated, the head looks down at the laptop screen (the torso already leans to it). */
const SEATED_LOOK = { turn: 0, nod: MathUtils.degToRad(4) }
/** Asleep, the pillow tips the head up. */
const PILLOW_LOOK = { turn: 0, nod: MathUtils.degToRad(26) }
/** The character fades out of a close view, and back in. */
const FADE_SECONDS = 0.45
/** Sitting down: the chair swivels out, the body lowers, both swivel in, then hands to the keys. */
const SIT_SECONDS = 2.8
const STAND_SECONDS = 2.2
/** Typing stops after this long, and the hands rest on the keys. */
const TYPE_SECONDS = 6
const UP = new Vector3(0, 1, 0)
const RIGHT = new Vector3(1, 0, 0)
const FORWARD = new Vector3(0, 0, 1)
const SETTLED = 1e-3
/** Keeps what is on the pillow side of the raised blanket's edge. */
const BLANKET = new Plane(new Vector3(0, 0, -1), BLANKET_EDGE)

/** Walk cycle swing at full speed, in radians: calm steps, no running. */
const THIGH_SWING = MathUtils.degToRad(22)
const KNEE_BEND = MathUtils.degToRad(30)
const ARM_SWING = MathUtils.degToRad(14)
/** Small steps to a spot nearby: from the hip to the floor, and how far the knee bends to lift a foot. */
const LEG = 0.74
const SMALL_LIFT = MathUtils.degToRad(16)
/** Bones the walk cycle and the poses turn, parents before children. */
const POSE_BONES = [
  'spine',
  'thigh.L',
  'thigh.R',
  'shin.L',
  'shin.R',
  'upper_arm.L',
  'upper_arm.R',
  'forearm.L',
  'forearm.R',
  'hand.L',
  'hand.R',
  'fingers_01.L',
  'fingers_01.R',
  'fingers_02.L',
  'fingers_02.R',
  'index.L',
  'index.R',
  'thumb.L',
  'thumb.R',
] as const

const deg = MathUtils.degToRad
/**
 * Sitting at the laptop, as turns in the character's own frame (x to their left, y up, z ahead),
 * applied from the parent down. Thighs level on the seat, shins down to the floor, and the
 * hands forward. SIT_TORSO leans to the laptop, and reachKeys puts the hands on the keys.
 */
const SIT_POSE: Record<string, Quaternion> = {
  thighL: new Quaternion().setFromAxisAngle(RIGHT, deg(-82)),
  thighR: new Quaternion().setFromAxisAngle(RIGHT, deg(-82)),
  shinL: new Quaternion().setFromAxisAngle(RIGHT, deg(78)),
  shinR: new Quaternion().setFromAxisAngle(RIGHT, deg(78)),
  upper_armL: new Quaternion().setFromEuler(new Euler(deg(-38), 0, deg(-14))),
  upper_armR: new Quaternion().setFromEuler(new Euler(deg(-38), 0, deg(14))),
  forearmL: new Quaternion().setFromEuler(new Euler(deg(-48), 0, deg(-10))),
  forearmR: new Quaternion().setFromEuler(new Euler(deg(-48), 0, deg(10))),
}
const SIT_TORSO = new Quaternion().setFromEuler(new Euler(deg(14), 0, 0))

/** The short way round from one heading to another. */
const lerpHeading = (from: number, to: number, t: number) =>
  from + (MathUtils.euclideanModulo(to - from + Math.PI, 2 * Math.PI) - Math.PI) * t

/** How far the head turns and dips to face an object, from where the character stands. */
function lookAngles(id: ObjectId | null, walker: Walker) {
  if (!id) return { turn: 0, nod: 0 }
  const [x, y, z] = OBJECTS[id].position
  const dx = x - walker.x
  const dz = z - walker.z
  const turn = MathUtils.euclideanModulo(Math.atan2(dx, dz) - walker.heading + Math.PI, 2 * Math.PI)
  return {
    turn: MathUtils.clamp(turn - Math.PI, -MAX_TURN, MAX_TURN),
    nod: MathUtils.clamp(Math.atan2(HEAD_HEIGHT - y, Math.hypot(dx, dz)), -MAX_NOD, MAX_NOD),
  }
}

type Rig = {
  mixer: AnimationMixer
  point: AnimationAction
  wave: AnimationAction
  head: Object3D
  /** The head as the clips left it, before the extra turn. */
  headPose: Quaternion
  /** Leg and arm bones, with their pose as the clips left it, before the walk swing. */
  limbs: { bone: Object3D; pose: Quaternion }[]
  arms: Arm[]
  lids: Object3D
}

const axisAngle = (angle: number) => new Quaternion().setFromAxisAngle(RIGHT, angle)

/**
 * Moves the character across the floor and plays the clips that come with it. Every clip starts
 * from the rest pose, so the point clip at zero is also how the character stands. The walk cycle
 * is a gentle leg and arm swing on top. Frames are drawn only while something moves.
 */
export function useActing(
  root: Object3D,
  clips: AnimationClip[],
  { active, waves, instant, walker, body, onReach, onSpot, seated, taking, playing, opening, opened, onSettled, asleep, unseen }: Acting,
) {
  const invalidate = useThree((state) => state.invalidate)
  const scene = useThree((state) => state.scene)
  const chair = useRef<Object3D | null>(null)
  const guitar = useRef<Object3D | null>(null)
  const guitarShadow = useRef<Object3D | null>(null)
  const doors = useRef<{ left?: Object3D; right?: Object3D }>({})
  const strumHand = useRef(new StrumHand())
  const fretHand = useRef(new FretHand())
  const rig = useRef<Rig | null>(null)
  const now = useRef({ sit: 0, take: 0, open: 0, settled: null as SpotId | null, seen: 1, typed: 0, waving: false, waveTime: 0, turn: 0, nod: 0, reach: null as ObjectId | null, spot: null as SpotId | null })

  useEffect(() => {
    const pointClip = clips.find(({ name }) => name === 'point')
    const waveClip = clips.find(({ name }) => name === 'wave')
    const head = root.getObjectByName('head')
    if (!pointClip || !waveClip || !head) return

    const mixer = new AnimationMixer(root)
    const [point, wave] = [pointClip, waveClip].map((clip) => {
      const action = mixer.clipAction(clip).play()
      action.paused = true
      return action
    })
    // Bounds are measured at rest, so leave room for a raised arm or it would be culled.
    root.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) return
      object.computeBoundingSphere()
      if (object.boundingSphere) object.boundingSphere.radius *= 1.5
    })
    const limbs = POSE_BONES.flatMap((name) => {
      const bone = root.getObjectByName(name.replace('.', ''))
      return bone ? [{ bone, pose: bone.quaternion.clone() }] : []
    })
    const arms = (['L', 'R'] as const).flatMap((side) => findArm(root, side) ?? [])
    const eyelids = makeEyelids(root, head)
    rig.current = { mixer, point, wave, head, headPose: head.quaternion.clone(), limbs, arms, lids: eyelids.lids }
    invalidate()

    return () => {
      rig.current = null
      eyelids.dispose()
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
    }
  }, [root, clips, invalidate])

  useEffect(() => invalidate(), [active, instant, seated, taking, playing, opening, opened, asleep, unseen, invalidate])

  // The hands follow what the visitor plays. In still mode the left hand is at its chord at once,
  // and the right hand rests: only the sound plays.
  useEffect(() => {
    if (!playing) return
    const [right, left] = [strumHand.current, fretHand.current]
    const forget = onPlayed({
      onStrum: (way) => {
        if (instant) return
        right.play(way)
        invalidate()
      },
      onChord: (frets) => {
        left.hold(frets)
        if (instant) left.settle()
        invalidate()
      },
    })
    return () => {
      forget()
      right.stop()
    }
  }, [playing, instant, invalidate])

  // Asleep, nothing of the character is drawn under the blanket, so no hood string or button can
  // poke through it, whatever they wear.
  useEffect(() => {
    if (!asleep) return
    const materials = characterMaterials(root)
    for (const material of materials) material.clippingPlanes = [BLANKET]
    return () => {
      for (const material of materials) material.clippingPlanes = null
    }
  }, [root, asleep])

  useEffect(() => {
    if (waves === 0) return
    const current = now.current
    current.waving = true
    current.waveTime = instant ? RAISED_HAND : 0
    invalidate()
    if (!instant) return
    const lower = () => {
      current.waving = false
      invalidate()
    }
    const timer = setTimeout(lower, STILL_WAVE_MS)
    return () => {
      clearTimeout(timer)
      lower()
    }
  }, [waves, instant, invalidate])

  useFrame((_, delta) => {
    const step = Math.min(delta, 1 / 20)
    const current = now.current
    // Getting up comes first: a walk asked for from the chair starts once they stand.
    if (instant) current.sit = Number(seated)
    // The same goes for the guitar and the wardrobe: the hands let go before a walk starts.
    const walking = current.sit > 0 || current.take > 0 || current.open > 0 ? walker.moving : walker.update(step)
    if (playing) current.take = 0
    else if (instant) current.take = Number(taking)
    else if (taking) current.take = Math.min(1, current.take + step / TAKE_SECONDS)
    else current.take = Math.max(0, current.take - step / LET_GO_SECONDS)
    if (seated) current.sit = Math.min(1, current.sit + step / SIT_SECONDS)
    else current.sit = Math.max(0, current.sit - step / STAND_SECONDS)
    if (instant) current.sit = Number(seated)
    // Once the doors are open the character stands as before, so this can start over unseen.
    const { open: doorsBefore } = current
    if (opened) current.open = 0
    else if (instant) current.open = Number(opening)
    else if (opening) current.open = Math.min(1, current.open + step / OPEN_SECONDS)
    else current.open = Math.max(0, current.open - step / CLOSE_SECONDS)
    const { sit, take, open } = current
    const pulling = open > 0 ? openBody(open, walker) : null
    // Doors still swinging shut are left alone until the hands pull them.
    if (!opened && (doorAngleOf(open) > 0 || doorAngleOf(doorsBefore) > 0)) {
      doors.current.left ??= scene.getObjectByName('wardrobe_door_left') ?? scene.getObjectByName('wardrobe_door_left_lod1')
      doors.current.right ??= scene.getObjectByName('wardrobe_door_right') ?? scene.getObjectByName('wardrobe_door_right_lod1')
      const { left, right } = doors.current
      if (left) left.rotation.y = -doorAngleOf(open)
      if (right) right.rotation.y = doorAngleOf(open)
    }
    // Both hands advance, so no short cut with || between the two calls.
    const handsMoving = [strumHand.current.update(step), fretHand.current.update(step)].includes(true)
    const lower = MathUtils.smootherstep(sit, 0.2, 0.6)
    const swivel = MathUtils.smootherstep(sit, 0.55, 0.93)
    if (sit < 1) current.typed = 0
    else if (!instant) current.typed = Math.min(TYPE_SECONDS, current.typed + step)
    if (body.current) {
      const onSeat = lerpHeading(CHAIR_SPOT.facing, SEAT.facing, swivel)
      body.current.position.set(
        MathUtils.lerp(walker.x, SEAT.x, lower),
        -SEAT.drop * lower,
        MathUtils.lerp(walker.z, SEAT.z, lower),
      )
      body.current.rotation.set(0, lerpHeading(walker.heading, onSeat, lower), 0)
      if (pulling) {
        body.current.position.set(pulling.x, 0, pulling.z)
        body.current.rotation.set(0, pulling.heading, 0)
      }
      if (asleep) {
        body.current.position.set(LYING.x, LYING.y, LYING.z)
        body.current.rotation.set(-Math.PI / 2, 0, 0)
      }
    }

    // The one guitar mesh in the room moves; there is no copy of it.
    guitar.current ??= scene.getObjectByName('guitar_body') ?? scene.getObjectByName('guitar_body_lod1') ?? null
    guitarShadow.current ??= scene.getObjectByName('guitar_shadow') ?? null
    if (guitar.current && body.current) {
      if (playing) placeGuitar(guitar.current, body.current)
      else if (guitar.current.userData.taken) restGuitar(guitar.current)
      guitar.current.userData.taken = playing
    }
    if (guitarShadow.current) guitarShadow.current.visible = !playing

    const settledIn = sit >= 0.93 ? 'laptop' : playing || (taking && take >= 1) ? 'guitar' : opened || (opening && open >= OPENED) ? 'wardrobe' : null
    if (settledIn !== current.settled) {
      current.settled = settledIn
      onSettled(settledIn)
    }

    // At rest the chair faces the desk. It turns out to the side to meet the character.
    chair.current ??= scene.getObjectByName('chair_seat') ?? scene.getObjectByName('chair_seat_lod1') ?? null
    if (chair.current) {
      const out = MathUtils.smootherstep(sit, 0, 0.28) * (1 - swivel)
      chair.current.rotation.y = lerpHeading(SEAT.facing, CHAIR_SPOT.facing, out) - SEAT.facing
    }

    // On the chair, E is for getting up, not for what else is near. The same goes for the guitar.
    const reach = sit > 0 ? 'laptop' : playing || take > 0 ? 'guitar' : open > 0 ? 'wardrobe' : objectInReach(walker)
    if (reach !== current.reach) {
      current.reach = reach
      onReach(reach)
    }
    let spot = walker.standing ? spotAt(walker.x, walker.z) : null
    // Turn the back to the chair before sitting down, and face the guitar or the wardrobe first.
    if (walker.moving) spot = null
    if (spot !== current.spot) {
      current.spot = spot
      onSpot(spot)
    }

    if (!rig.current) {
      if (walking) invalidate()
      return
    }
    const { mixer, point, wave, head, headPose, limbs, arms, lids } = rig.current
    lids.visible = asleep
    const seen = Number(!unseen)
    if (current.seen !== seen) {
      const change = step / FADE_SECONDS
      current.seen = instant ? seen : MathUtils.clamp(seen, current.seen - change, current.seen + change)
      setOpacity(characterMaterials(root), current.seen)
    }
    const waveLength = wave.getClip().duration

    if (current.waving && !instant) {
      current.waveTime += step
      if (current.waveTime >= waveLength) current.waving = false
    }
    // Someone who waves looks at the visitor; someone walking looks where they go.
    const look = asleep
      ? PILLOW_LOOK
      : seated
      ? SEATED_LOOK
      : playing
      ? PLAY_LOOK
      : lookAngles(current.waving || walking || sit > 0 ? null : active, walker)
    if (instant || asleep) {
      current.turn = look.turn
      current.nod = look.nod
    } else {
      current.turn = MathUtils.damp(current.turn, look.turn, 6, step)
      current.nod = MathUtils.damp(current.nod, look.nod, 6, step)
    }
    const settled =
      !walking &&
      current.seen === seen &&
      current.sit === Number(seated) &&
      current.take === Number(taking && !playing) &&
      current.open === Number(opening && !opened) &&
      !handsMoving &&
      (!seated || instant || current.typed >= TYPE_SECONDS) &&
      !(current.waving && !instant) &&
      Math.abs(current.turn - look.turn) + Math.abs(current.nod - look.nod) < SETTLED

    let waveWeight = 0
    if (current.waving) {
      const edge = Math.min(current.waveTime, waveLength - current.waveTime) / BLEND_SECONDS
      waveWeight = instant ? 1 : MathUtils.smoothstep(edge, 0, 1)
    }
    wave.time = current.waveTime
    wave.setEffectiveWeight(waveWeight)
    point.time = 0
    point.setEffectiveWeight(1 - waveWeight)

    // The mixer skips bones that did not change, so undo last frame's extra turns before it runs.
    head.quaternion.copy(headPose)
    for (const limb of limbs) limb.bone.quaternion.copy(limb.pose)
    mixer.update(0)
    headPose.copy(head.quaternion)
    for (const limb of limbs) limb.pose.copy(limb.bone.quaternion)

    // Walk cycle: legs swing opposite each other, each knee folds back while its leg
    // passes forward under the body (so the foot clears the floor and never kicks up), arms swing
    // against the legs. It fades in and out with the walking speed. Not in still mode.
    // Opening the wardrobe uses it too, for the short steps.
    const amount = instant ? 0 : pulling ? pulling.stride : Math.min(1, walker.speed) * walker.stride
    if (amount > 0) {
      const angle = (pulling ? pulling.phase : walker.phase) * Math.PI * 2
      const swing = Math.sin(angle) * amount
      const bend = (side: number) => Math.max(0, -side * Math.cos(angle)) * KNEE_BEND * amount
      const offsets: Record<string, number> = {
        thighL: swing * THIGH_SWING,
        thighR: -swing * THIGH_SWING,
        shinL: bend(1),
        shinR: bend(-1),
        upper_armL: -swing * ARM_SWING,
        upper_armR: swing * ARM_SWING,
      }
      for (const { bone } of limbs) {
        const offset = offsets[bone.name]
        if (offset) bone.quaternion.multiply(axisAngle(offset))
      }
    }

    // Small steps to a spot nearby: the feet go apart and come together again, one after the other.
    if (walker.smallStep && !instant && body.current) {
      const { left, ahead, apart, lead, liftLead, liftOther } = walker.smallStep
      const frame = body.current.getWorldQuaternion(new Quaternion())
      const [sideways, forward] = [RIGHT.clone().applyQuaternion(frame), FORWARD.clone().applyQuaternion(frame)]
      for (const { bone } of limbs) {
        const side = bone.name.endsWith('L') ? 1 : -1
        const lift = (side === lead ? liftLead : liftOther) * SMALL_LIFT
        if (bone.name.startsWith('thigh')) {
          const out = side * Math.atan(Math.abs(left) / 2 / LEG) * apart
          const on = (side === lead ? 1 : -1) * Math.atan(ahead / 2 / LEG) * apart
          turnBone(bone, new Quaternion().setFromAxisAngle(sideways, -on - lift / 2))
          turnBone(bone, new Quaternion().setFromAxisAngle(forward, out))
        } else if (bone.name.startsWith('shin')) {
          turnBone(bone, new Quaternion().setFromAxisAngle(sideways, lift))
        }
      }
    }

    // Pose: turns in the character's own frame, from the parent down, so each child follows.
    if (sit > 0 && body.current) {
      const frame = body.current.getWorldQuaternion(new Quaternion())
      const unframe = frame.clone().invert()
      for (const { bone } of limbs) {
        const target = bone.name === 'spine' ? SIT_TORSO : SIT_POSE[bone.name]
        if (!target || !bone.parent) continue
        // The arms come forward with the legs, clear of the armrests.
        const turn = new Quaternion().slerp(target, lower).premultiply(frame).multiply(unframe)
        const parent = bone.parent.getWorldQuaternion(new Quaternion())
        bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
      }
      const hands = MathUtils.smootherstep(sit, 0.8, 1)
      // Typing starts and ends softly, then the hands rest.
      const tap = instant ? 0 : MathUtils.smoothstep(Math.min(current.typed, TYPE_SECONDS - current.typed), 0, 0.5)
      if (hands > 0) for (const arm of arms) reachKeys(arm, hands, current.typed, tap)
    }

    if ((playing || take > 0) && body.current && guitar.current) {
      const spine = limbs.find(({ bone }) => bone.name === 'spine')
      const sideways = RIGHT.clone().applyQuaternion(body.current.getWorldQuaternion(new Quaternion()))
      if (spine) turnBone(spine.bone, new Quaternion().setFromAxisAngle(sideways, leanOf(take, playing)))
      if (playing) holdWithArms(arms, guitar.current, body.current, strumHand.current, fretHand.current)
      else takeNeck(arms, guitar.current, body.current, take)
    }

    if (pulling && body.current) {
      const spine = limbs.find(({ bone }) => bone.name === 'spine')
      if (spine) turnBone(spine.bone, new Quaternion().setFromAxisAngle(leanAxis(body.current), openLean(open)))
      pullDoors(arms, body.current, open)
    }

    if (head.parent) {
      const parent = head.parent.getWorldQuaternion(new Quaternion())
      // In the character's own frame, so it also works lying down.
      const frame = body.current?.quaternion.clone() ?? new Quaternion()
      const turned = frame
        .clone()
        .multiply(new Quaternion().setFromAxisAngle(UP, current.turn))
        .multiply(new Quaternion().setFromAxisAngle(RIGHT, current.nod))
        .multiply(frame.invert())
      head.quaternion.premultiply(parent).premultiply(turned).premultiply(parent.invert())
    }

    if (!settled) invalidate()
  })
}
