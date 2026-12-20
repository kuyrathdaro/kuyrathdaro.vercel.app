import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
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
import { CHARACTER, OBJECTS, type ObjectId } from './views'

type Acting = {
  /** The open section, or null. The character points at the laptop and looks at anything else. */
  active: ObjectId | null
  /** Goes up by one each time the visitor clicks the character. */
  waves: number
  /** Still mode or reduced motion: poses change at once, with nothing in between. */
  instant: boolean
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

/** How far the head turns and dips to face an object, from the rest pose. */
function lookAngles(id: ObjectId | null) {
  // The point clip already turns the head to the laptop.
  if (!id || id === 'laptop') return { turn: 0, nod: 0 }
  const [x, y, z] = OBJECTS[id].position
  const dx = x - CHARACTER.position[0]
  const dz = z - CHARACTER.position[2]
  const turn = MathUtils.euclideanModulo(Math.atan2(dx, dz) - CHARACTER.facing + Math.PI, 2 * Math.PI)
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
}

/**
 * Plays the clips that come with the character. Every clip starts from the rest pose, so the
 * point clip at zero is also how the character stands. Frames are drawn only during a gesture.
 */
export function useActing(root: Object3D, clips: AnimationClip[], { active, waves, instant }: Acting) {
  const invalidate = useThree((state) => state.invalidate)
  const rig = useRef<Rig | null>(null)
  const now = useRef({ point: 0, waving: false, waveTime: 0, turn: 0, nod: 0 })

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
    rig.current = { mixer, point, wave, head, headPose: head.quaternion.clone() }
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
    if (!rig.current) return
    const { mixer, point, wave, head, headPose } = rig.current
    const current = now.current
    const step = Math.min(delta, 1 / 20)
    const pointLength = point.getClip().duration
    const waveLength = wave.getClip().duration

    if (current.waving && !instant) {
      current.waveTime += step
      if (current.waveTime >= waveLength) current.waving = false
    }
    const pointTarget = active === 'laptop' ? 1 : 0
    // Someone who waves looks at the visitor.
    const look = lookAngles(current.waving ? null : active)
    if (instant) {
      current.point = pointTarget
      current.turn = look.turn
      current.nod = look.nod
    } else {
      const reach = step / pointLength
      current.point += MathUtils.clamp(pointTarget - current.point, -reach, reach)
      current.turn = MathUtils.damp(current.turn, look.turn, 6, step)
      current.nod = MathUtils.damp(current.nod, look.nod, 6, step)
    }
    const settled =
      !(current.waving && !instant) &&
      current.point === pointTarget &&
      Math.abs(current.turn - look.turn) + Math.abs(current.nod - look.nod) < SETTLED

    let waveWeight = 0
    if (current.waving) {
      const edge = Math.min(current.waveTime, waveLength - current.waveTime) / BLEND_SECONDS
      waveWeight = instant ? 1 : MathUtils.smoothstep(edge, 0, 1)
    }
    wave.time = current.waveTime
    wave.setEffectiveWeight(waveWeight)
    point.time = current.point * pointLength
    point.setEffectiveWeight(1 - waveWeight)

    // The mixer skips bones that did not change, so undo last frame's turn before it runs.
    head.quaternion.copy(headPose)
    mixer.update(0)
    headPose.copy(head.quaternion)
    if (head.parent) {
      const parent = head.parent.getWorldQuaternion(new Quaternion())
      const turned = new Quaternion()
        .setFromAxisAngle(UP, CHARACTER.facing + current.turn)
        .multiply(new Quaternion().setFromAxisAngle(RIGHT, current.nod))
        .multiply(new Quaternion().setFromAxisAngle(UP, -CHARACTER.facing))
      head.quaternion.premultiply(parent).premultiply(turned).premultiply(parent.invert())
    }

    if (!settled) invalidate()
  })
}
