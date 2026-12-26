import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Vector3 } from 'three'
import { followSpot, isCut, moveSeconds, UPRIGHT, viewOf, type ViewName } from './views'
import type { Point } from './walkArea'

type Props = {
  view: ViewName
  /** Where the character is, read every frame. The room view follows it on an upright phone. */
  subject: Point
  /** Cut straight to the view (still mode or reduced motion). */
  instant: boolean
  /** The visitor pressed Stop: leave the camera exactly where it is. */
  held: boolean
  onMovingChange: (moving: boolean) => void
  /** The view the camera is at, or null while it travels. */
  onArrive: (view: ViewName | null) => void
  /** Called when a move averaged under 30 fps, so quality can drop. */
  onSlow: () => void
}

const SLOW_FRAME_SECONDS = 1 / 30
/** How closely the view keeps up on an upright phone: about a quarter of a second behind. */
const FOLLOW_RATE = 4
const FOLLOWED = 0.002

export function CameraRig({ view, subject, instant, held, onMovingChange, onArrive, onSlow }: Props) {
  const get = useThree((state) => state.get)
  const upright = useThree(({ size }) => size.width / size.height < UPRIGHT)
  const shape = useRef<boolean | null>(null)
  const shown = useRef<ViewName>('overview')
  const following = useRef(false)
  const move = useRef({
    duration: 1,
    active: false,
    progress: 0,
    frames: 0,
    seconds: 0,
    from: new Vector3(),
    to: new Vector3(),
  })

  // Runs only when the visitor changes the view or a comfort setting, or turns the phone.
  useEffect(() => {
    const { camera, invalidate } = get()
    const current = move.current
    const target = viewOf(view)
    const position = !upright ? target.position : view === 'overview' ? followSpot(subject) : (target.upright ?? target.position)
    const reshaped = shape.current !== upright
    const cut = instant || reshaped || isCut(shown.current, view)
    shape.current = upright
    shown.current = view
    current.active = false
    following.current = false

    const arrived = camera.position.distanceTo(current.to.set(...position)) < 1e-4
    if ((!held || reshaped) && !arrived) {
      if (cut) {
        camera.position.copy(current.to)
        camera.rotation.set(target.pitch, target.yaw, 0, 'YXZ')
      } else {
        current.from.copy(camera.position)
        current.duration = moveSeconds(current.from.distanceTo(current.to))
        current.progress = 0
        current.frames = 0
        current.seconds = 0
        current.active = true
      }
      invalidate()
    }
    onMovingChange(current.active)
    onArrive(current.active ? null : view)
  }, [get, view, subject, upright, instant, held, onMovingChange, onArrive])

  useFrame(({ camera, invalidate }, delta) => {
    const current = move.current
    if (!current.active) {
      // Upright phone: slide along with the character while they walk, and come to rest with them.
      if (!upright || held || shown.current !== 'overview') return
      const spot = current.to.set(...followSpot(subject))
      const away = camera.position.distanceTo(spot)
      if (away > 0) {
        if (instant || away < FOLLOWED) camera.position.copy(spot)
        else camera.position.lerp(spot, 1 - Math.exp(-FOLLOW_RATE * Math.min(delta, 1 / 20)))
        invalidate()
      }
      const sliding = !instant && away >= FOLLOWED
      if (sliding !== following.current) {
        following.current = sliding
        onMovingChange(sliding)
      }
      return
    }

    // The first delta covers the idle time before the move, so it is not a real frame.
    if (current.frames > 0) current.seconds += delta
    current.progress = Math.min(1, current.progress + Math.min(delta, 1 / 20) / current.duration)
    current.frames += 1

    // smootherstep eases in and out and cannot overshoot.
    const eased = MathUtils.smootherstep(current.progress, 0, 1)
    camera.position.lerpVectors(current.from, current.to, eased)

    if (current.progress < 1) {
      invalidate()
      return
    }
    current.active = false
    onMovingChange(false)
    onArrive(shown.current)
    if (current.seconds / Math.max(1, current.frames - 1) > SLOW_FRAME_SECONDS) onSlow()
  })

  return null
}
