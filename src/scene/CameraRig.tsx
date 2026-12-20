import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Vector3 } from 'three'
import { MOVE_SECONDS, viewPosition, type ViewName } from './views'

type Props = {
  view: ViewName
  /** Cut straight to the view (still mode or reduced motion). */
  instant: boolean
  /** The visitor pressed Stop: leave the camera exactly where it is. */
  held: boolean
  onMovingChange: (moving: boolean) => void
  /** Called when a move averaged under 30 fps, so quality can drop. */
  onSlow: () => void
}

const SLOW_FRAME_SECONDS = 1 / 30

export function CameraRig({ view, instant, held, onMovingChange, onSlow }: Props) {
  const get = useThree((state) => state.get)
  const move = useRef({
    active: false,
    progress: 0,
    frames: 0,
    seconds: 0,
    from: new Vector3(),
    to: new Vector3(),
  })

  // Runs only when the visitor changes the view or a comfort setting.
  useEffect(() => {
    const { camera, invalidate } = get()
    const current = move.current
    const target = viewPosition(view)
    current.active = false

    const arrived = camera.position.distanceTo(current.to.set(...target)) < 1e-4
    if (!held && !arrived) {
      if (instant) {
        camera.position.copy(current.to)
      } else {
        current.from.copy(camera.position)
        current.progress = 0
        current.frames = 0
        current.seconds = 0
        current.active = true
      }
      invalidate()
    }
    onMovingChange(current.active)
  }, [get, view, instant, held, onMovingChange])

  useFrame(({ camera, invalidate }, delta) => {
    const current = move.current
    if (!current.active) return

    // The first delta covers the idle time before the move, so it is not a real frame.
    if (current.frames > 0) current.seconds += delta
    current.progress = Math.min(1, current.progress + Math.min(delta, 1 / 20) / MOVE_SECONDS)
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
    if (current.seconds / Math.max(1, current.frames - 1) > SLOW_FRAME_SECONDS) onSlow()
  })

  return null
}
