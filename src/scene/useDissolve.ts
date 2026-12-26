import type { RootState } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'

/**
 * Dissolves one scene into the next, so a cut never goes through a dark screen (that looks like the
 * page is loading). `hold` keeps a picture of the room as it is now on top of the 3D. The view can
 * then change under it, and `release` fades the picture away. The fade itself is .dissolve in
 * index.css.
 */
export function useDissolve() {
  const cover = useRef<HTMLCanvasElement>(null)
  const root = useRef<RootState | null>(null)
  const waiting = useRef(0)

  /** The 3D canvas to take the picture of. */
  const watch = useCallback((state: RootState) => {
    root.current = state
  }, [])

  const hold = useCallback(() => {
    const picture = cover.current
    const context = picture?.getContext('2d')
    if (!picture || !context || !root.current) return
    cancelAnimationFrame(waiting.current)
    const { gl, scene, camera } = root.current
    // The 3D canvas can only be copied right after it is drawn.
    gl.render(scene, camera)
    const room = gl.domElement
    let shown = Number(getComputedStyle(picture).opacity)
    if (picture.width !== room.width || picture.height !== room.height) {
      picture.width = room.width
      picture.height = room.height
      shown = 0
    }
    // During an earlier dissolve, keep the mix that is on the screen.
    context.globalAlpha = 1 - shown
    context.drawImage(room, 0, 0)
    picture.dataset.held = 'true'
  }, [])

  const release = useCallback(() => {
    // Two frames on, the new view is drawn under the picture.
    cancelAnimationFrame(waiting.current)
    waiting.current = requestAnimationFrame(() => {
      waiting.current = requestAnimationFrame(() => {
        if (cover.current) cover.current.dataset.held = 'false'
      })
    })
  }, [])

  useEffect(() => () => cancelAnimationFrame(waiting.current), [])

  return { cover, watch, hold, release }
}
