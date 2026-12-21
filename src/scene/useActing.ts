import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import {
  AnimationMixer,
  MathUtils,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three'
import { objectInReach } from './interact'
import { OBJECTS, type ObjectId } from './views'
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
}

const BLEND_SECONDS = 0.25
const RAISED_HAND = 0.85
const STILL_WAVE_MS = 1500
const HEAD_HEIGHT = 1.5
const MAX_TURN = MathUtils.degToRad(28)
const MAX_NOD = MathUtils.degToRad(10)
const UP = new Vector3(0, 1, 0)
const RIGHT = new Vector3(1, 0, 0)
const SETTLED = 1e-3

/** Walk cycle swing at full speed, in radians: calm steps, no running. */
const THIGH_SWING = MathUtils.degToRad(22)
const KNEE_BEND = MathUtils.degToRad(30)
const ARM_SWING = MathUtils.degToRad(14)
const WALK_BONES = ['thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'upper_arm.L', 'upper_arm.R'] as const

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
  { active, waves, instant, walker, body, onReach }: Acting,
) {
  const invalidate = useThree((state) => state.invalidate)
  const rig = useRef<Rig | null>(null)
  const now = useRef({ waving: false, waveTime: 0, turn: 0, nod: 0, reach: null as ObjectId | null })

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
    const limbs = WALK_BONES.flatMap((name) => {
      const bone = root.getObjectByName(name.replace('.', ''))
      return bone ? [{ bone, pose: bone.quaternion.clone() }] : []
    })
    rig.current = { mixer, point, wave, head, headPose: head.quaternion.clone(), limbs }
    invalidate()

    return () => {
      rig.current = null
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
    }
  }, [root, clips, invalidate])

  useEffect(() => invalidate(), [active, instant, invalidate])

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
    const walking = walker.update(step)
    if (body.current) {
      body.current.position.set(walker.x, 0, walker.z)
      body.current.rotation.set(0, walker.heading, 0)
    }

    const current = now.current
    const reach = objectInReach(walker)
    if (reach !== current.reach) {
      current.reach = reach
      onReach(reach)
    }

    if (!rig.current) {
      if (walking) invalidate()
      return
    }
    const { mixer, point, wave, head, headPose, limbs } = rig.current
    const waveLength = wave.getClip().duration

    if (current.waving && !instant) {
      current.waveTime += step
      if (current.waveTime >= waveLength) current.waving = false
    }
    // Someone who waves looks at the visitor; someone walking looks where they go.
    const look = lookAngles(current.waving || walking ? null : active, walker)
    if (instant) {
      current.turn = look.turn
      current.nod = look.nod
    } else {
      current.turn = MathUtils.damp(current.turn, look.turn, 6, step)
      current.nod = MathUtils.damp(current.nod, look.nod, 6, step)
    }
    const settled =
      !walking &&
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

    // Walk cycle: legs swing opposite each other, knees bend on the back swing, arms swing
    // against the legs. It fades in and out with the walking speed. Not in still mode.
    const amount = instant ? 0 : Math.min(1, walker.speed)
    if (amount > 0) {
      const angle = walker.phase * Math.PI * 2
      const swing = Math.sin(angle) * amount
      const bend = (side: number) => Math.max(0, -side * Math.sin(angle)) * KNEE_BEND * amount
      const offsets: Record<string, number> = {
        thighL: swing * THIGH_SWING,
        thighR: -swing * THIGH_SWING,
        shinL: -bend(1),
        shinR: -bend(-1),
        upper_armL: -swing * ARM_SWING,
        upper_armR: swing * ARM_SWING,
      }
      for (const { bone } of limbs) {
        const offset = offsets[bone.name]
        if (offset) bone.quaternion.multiply(axisAngle(offset))
      }
    }

    if (head.parent) {
      const parent = head.parent.getWorldQuaternion(new Quaternion())
      const turned = new Quaternion()
        .setFromAxisAngle(UP, walker.heading + current.turn)
        .multiply(new Quaternion().setFromAxisAngle(RIGHT, current.nod))
        .multiply(new Quaternion().setFromAxisAngle(UP, -walker.heading))
      head.quaternion.premultiply(parent).premultiply(turned).premultiply(parent.invert())
    }

    if (!settled) invalidate()
  })
}
