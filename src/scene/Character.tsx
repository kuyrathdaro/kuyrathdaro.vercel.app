import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import {
  CircleGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three'
import { disposeModel, DRACO_PATH } from './models'
import { applyNight, CHARACTER_NIGHT, SHADOW_NIGHT } from './night'
import { useActing } from './useActing'
import { CHARACTER, type ObjectId } from './views'

type Props = {
  url: string
  active: ObjectId | null
  /** Still mode or reduced motion: poses change at once. */
  instant: boolean
  onHover: (id: string, over: boolean) => void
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

/** Stands still until the visitor does something: waves when clicked, and reacts to the open section. */
export function Character({ url, active, instant, onHover }: Props) {
  const { scene, animations } = useGLTF(url, DRACO_PATH)
  const invalidate = useThree((state) => state.invalidate)
  const [waves, setWaves] = useState(0)
  useActing(scene, animations, { active, waves, instant })
  const shadow = useMemo(() => makeContactShadow(), [])
  const shadowMaterial = useMemo(() => makeShadowMaterial(), [])

  useEffect(() => {
    // Lighting is baked into the atlas, so swap the exported PBR material for an unlit one.
    scene.traverse((object) => {
      if (!(object instanceof Mesh) || object.material instanceof MeshBasicMaterial) return
      const lit = object.material as MeshStandardMaterial
      const unlit = new MeshBasicMaterial({ name: lit.name, map: lit.map, side: lit.side })
      applyNight(unlit, CHARACTER_NIGHT)
      object.material = unlit
      lit.dispose()
    })

    invalidate()
    return () => disposeModel(scene)
  }, [scene, invalidate])

  useEffect(() => () => shadow.dispose(), [shadow])
  useEffect(() => () => shadowMaterial.dispose(), [shadowMaterial])

  return (
    <group position={[...CHARACTER.position]}>
      <primitive object={scene} rotation={[0, CHARACTER.facing, 0]} />
      <mesh
        geometry={shadow}
        material={shadowMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
      />
      {/* Never drawn. Takes clicks on the character, so they do not reach the wardrobe behind. */}
      <mesh
        visible={false}
        position={[...CHARACTER.blocker.position]}
        onClick={(event) => {
          event.stopPropagation()
          setWaves((count) => count + 1)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover('character', true)
        }}
        onPointerOut={() => onHover('character', false)}
      >
        <boxGeometry args={[...CHARACTER.blocker.size]} />
      </mesh>
    </group>
  )
}
