import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Mesh, type Material, type Object3D } from 'three'

/** Whole change: fade out, swap, fade in. */
const FADE_SECONDS = 0.5
const OUTFIT_NAME = /^outfit_([a-z]+)/

/** Shows the outfit meshes of one outfit (outfit_work, outfit_work_lod1, ...) and hides the rest. */
export function showOutfit(root: Object3D, id: string) {
  root.traverse((object) => {
    const match = object instanceof Mesh ? OUTFIT_NAME.exec(object.name) : null
    if (match) object.visible = match[1] === id
  })
}

export function characterMaterials(root: Object3D) {
  const materials = new Set<Material>()
  root.traverse((object) => {
    if (object instanceof Mesh) for (const material of [object.material].flat()) materials.add(material)
  })
  return [...materials]
}

/** Body and outfits share one material, so the whole character fades, not one mesh. */
export function setOpacity(materials: Material[], opacity: number) {
  const fading = opacity < 1
  for (const material of materials) {
    material.opacity = opacity
    material.visible = opacity > 0
    if (material.transparent !== fading) {
      material.transparent = fading
      material.needsUpdate = true
    }
  }
}

/**
 * Changes the outfit after a visitor picks one: the character fades out, the outfit swaps, and
 * it fades back in, about 0.5 seconds in all. Still mode or reduced motion swaps at once.
 * No frames are asked for once the change is done.
 */
export function useOutfitFade(root: Object3D, outfit: string, instant: boolean) {
  const invalidate = useThree((state) => state.invalidate)
  // time runs 0 to 1 over a change; 1 means settled. The first view never fades.
  const fade = useRef({ shown: outfit, time: 1 })
  const target = useRef(outfit)

  useEffect(() => {
    showOutfit(root, fade.current.shown)
    invalidate()
  }, [root, invalidate])

  useEffect(() => {
    target.current = outfit
    const current = fade.current
    if (instant) {
      current.shown = outfit
      current.time = 1
      showOutfit(root, outfit)
      setOpacity(characterMaterials(root), 1)
    } else if (current.time >= 1) {
      if (current.shown !== outfit) current.time = 0
    } else if (current.time >= 0.5 && current.shown !== outfit) {
      // Picked another while fading in: fade back out from the same opacity.
      current.time = 1 - current.time
    } else if (current.time < 0.5 && current.shown === outfit) {
      // Picked the worn outfit again while fading out: fade back in from the same opacity.
      current.time = 1 - current.time
    }
    invalidate()
  }, [root, outfit, instant, invalidate])

  useFrame((_, delta) => {
    const current = fade.current
    if (current.time >= 1) return
    current.time = Math.min(1, current.time + Math.min(delta, 1 / 20) / FADE_SECONDS)
    if (current.time >= 0.5 && current.shown !== target.current) {
      current.shown = target.current
      showOutfit(root, current.shown)
    }
    const half = current.time < 0.5 ? 1 - current.time * 2 : current.time * 2 - 1
    setOpacity(characterMaterials(root), MathUtils.smoothstep(half, 0, 1))
    if (current.time < 1) invalidate()
  })
}
