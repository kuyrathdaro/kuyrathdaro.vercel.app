import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, type Object3D } from 'three'

type Swing = {
  /** Start of the mesh name. Phone versions end in _lod1. */
  name: string
  axis: 'y' | 'z'
  /** Target angle in degrees. */
  degrees: number
  /** Still mode or reduced motion: jump straight to the target. */
  instant: boolean
  /** Time for a full swing, with ease-in and ease-out and no overshoot. */
  seconds: number
}

/** Eases one part to an angle, then stops asking for frames. */
export function useSwing(root: Object3D, { name, axis, degrees, instant, seconds }: Swing) {
  const invalidate = useThree((state) => state.invalidate)
  const angle = useRef(0)
  // A swing runs from where the part is now, so a reversal mid-swing has no jump.
  const swing = useRef({ from: 0, progress: 1 })
  const target = MathUtils.degToRad(degrees)

  useEffect(() => {
    if (instant) angle.current = target
    swing.current = { from: angle.current, progress: instant ? 1 : 0 }
    invalidate()
  }, [target, instant, invalidate])

  useFrame((_, delta) => {
    const part = root.children.find((child) => child.name.startsWith(name))
    if (!part) return
    const now = swing.current
    now.progress = Math.min(1, now.progress + Math.min(delta, 1 / 20) / seconds)
    angle.current = MathUtils.lerp(now.from, target, MathUtils.smootherstep(now.progress, 0, 1))
    if (now.progress < 1) invalidate()
    part.rotation[axis] = angle.current
  })
}
