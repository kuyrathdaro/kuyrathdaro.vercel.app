import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Mesh, MeshBasicMaterial, type Group, type MeshStandardMaterial } from 'three'
import { makeContactShadow, makeShadowMaterial } from './contactShadow'
import { disposeModel, DRACO_PATH } from './models'
import { applyNight, CHARACTER_NIGHT } from './night'
import { useActing } from './useActing'
import { useOutfitFade } from './useOutfitFade'
import type { ObjectId, SpotId } from './views'
import type { Walker } from './walker'

type Props = {
  url: string
  active: ObjectId | null
  /** Id from src/data/outfits.json. Every outfit is already in the file, so nothing downloads. */
  outfit: string
  /** Still mode or reduced motion: poses change at once. */
  instant: boolean
  /** Goes up by one each time the character should wave (E with nothing in reach). */
  waves: number
  /** Where the character stands and walks. */
  walker: Walker
  onReach: (id: ObjectId | null) => void
  onSpot: (id: SpotId | null) => void
  /** Sitting on the desk chair at the laptop. */
  seated: boolean
  /** Reaching for the guitar, and then playing it. */
  taking: boolean
  playing: boolean
  /** Opening the wardrobe by hand, and the doors standing open afterwards. */
  opening: boolean
  opened: boolean
  /** Called when they are settled at the laptop, with the guitar, or at the open wardrobe, and with null when they leave it. */
  onSettled: (at: SpotId | null) => void
  /** Lying in the bed with closed eyes. */
  asleep: boolean
  /** Faded out of the way of a close view. */
  unseen: boolean
}

/**
 * Stands still until the visitor does something: walks with the keys or a tap, looks at what
 * it uses, waves, and changes outfit in the wardrobe.
 */
export function Character({ url, active, outfit, instant, waves, walker, onReach, onSpot, seated, taking, playing, opening, opened, onSettled, asleep, unseen }: Props) {
  const { scene, animations } = useGLTF(url, DRACO_PATH)
  const invalidate = useThree((state) => state.invalidate)
  const body = useRef<Group>(null)
  useActing(scene, animations, { active, waves, instant, walker, body, onReach, onSpot, seated, taking, playing, opening, opened, onSettled, asleep, unseen })
  useOutfitFade(scene, outfit, instant)
  const shadow = useMemo(() => makeContactShadow(0.38), [])
  const shadowMaterial = useMemo(() => makeShadowMaterial(), [])

  useEffect(() => {
    // Lighting is baked into the atlas, so swap the exported PBR material for an unlit one.
    // Every mesh shares the same atlas material, so make one unlit copy and reuse it.
    const unlitByName = new Map<string, MeshBasicMaterial>()
    scene.traverse((object) => {
      if (!(object instanceof Mesh) || object.material instanceof MeshBasicMaterial) return
      const lit = object.material as MeshStandardMaterial
      let unlit = unlitByName.get(lit.name)
      if (!unlit) {
        unlit = new MeshBasicMaterial({ name: lit.name, map: lit.map, side: lit.side })
        applyNight(unlit, CHARACTER_NIGHT)
        unlitByName.set(lit.name, unlit)
      }
      object.material = unlit
      lit.dispose()
    })

    invalidate()
    return () => disposeModel(scene)
  }, [scene, invalidate])

  useEffect(() => () => shadow.dispose(), [shadow])
  useEffect(() => () => shadowMaterial.dispose(), [shadowMaterial])

  return (
    <group ref={body} position={[walker.x, 0, walker.z]} rotation={[0, walker.heading, 0]}>
      <primitive object={scene} />
      <mesh
        visible={!asleep && !unseen}
        geometry={shadow}
        material={shadowMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
      />
    </group>
  )
}
