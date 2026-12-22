import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  CircleGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type Group,
  type MeshStandardMaterial,
} from 'three'
import { disposeModel, DRACO_PATH } from './models'
import { applyNight, CHARACTER_NIGHT, SHADOW_NIGHT } from './night'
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
  /** Called when they are settled at the laptop, and again when they get up. */
  onSettled: (settled: boolean) => void
  /** Lying in the bed with closed eyes. */
  asleep: boolean
  /** Faded out of the way of a close view. */
  unseen: boolean
}

/** A soft dark disc under the feet, dense in the middle and clear at the rim. */
function makeContactShadow() {
  const geometry = new CircleGeometry(0.38, 24)
  const colors: number[] = []
  for (let i = 0; i < geometry.attributes.position.count; i += 1) {
    colors.push(0.1, 0.06, 0.04, i === 0 ? 0.85 : 0)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  return geometry
}

function makeShadowMaterial() {
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  applyNight(material, SHADOW_NIGHT)
  return material
}

/**
 * Stands still until the visitor does something: walks with the keys or a tap, looks at what
 * it uses, waves, and changes outfit in the wardrobe.
 */
export function Character({ url, active, outfit, instant, waves, walker, onReach, onSpot, seated, onSettled, asleep, unseen }: Props) {
  const { scene, animations } = useGLTF(url, DRACO_PATH)
  const invalidate = useThree((state) => state.invalidate)
  const body = useRef<Group>(null)
  useActing(scene, animations, { active, waves, instant, walker, body, onReach, onSpot, seated, onSettled, asleep, unseen })
  useOutfitFade(scene, outfit, instant)
  const shadow = useMemo(() => makeContactShadow(), [])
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
