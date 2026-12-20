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
}

const SETTLED = 1e-4

/** Eases one part to an angle, then stops asking for frames. */
export function useSwing(root: Object3D, { name, axis, degrees, instant }: Swing) {
  const invalidate = useThree((state) => state.invalidate)
  const angle = useRef(0)
  const target = MathUtils.degToRad(degrees)

  useEffect(() => {
    if (instant) angle.current = target
    invalidate()
  }, [target, instant, invalidate])

  useFrame((_, delta) => {
    const part = root.children.find((child) => child.name.startsWith(name))
    if (!part) return
    angle.current = MathUtils.damp(angle.current, target, 10, Math.min(delta, 1 / 20))
    if (Math.abs(angle.current - target) < SETTLED) angle.current = target
    else invalidate()
    part.rotation[axis] = angle.current
  })
}
