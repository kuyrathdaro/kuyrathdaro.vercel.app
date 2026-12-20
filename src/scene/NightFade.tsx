import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils } from 'three'
import { setNightAmount } from './night'

const FADE_SECONDS = 0.5

/** Fades the room between day and night, then stops asking for frames. */
export function NightFade({ night, instant }: { night: boolean; instant: boolean }) {
  const invalidate = useThree((state) => state.invalidate)
  const target = night ? 1 : 0
  // Starts at the remembered choice, so the first view never fades.
  const progress = useRef(target)

  useEffect(() => {
    if (instant) progress.current = target
    invalidate()
  }, [target, instant, invalidate])

  useFrame((_, delta) => {
    const step = Math.min(delta, 1 / 20) / FADE_SECONDS
    const left = target - progress.current
    progress.current = Math.abs(left) <= step ? target : progress.current + Math.sign(left) * step
    setNightAmount(MathUtils.smoothstep(progress.current, 0, 1))
    if (progress.current !== target) invalidate()
  })

  return null
}
