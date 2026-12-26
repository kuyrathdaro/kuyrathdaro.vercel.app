import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { Mesh, type MeshBasicMaterial } from 'three'
import { makeContactShadow, makeShadowMaterial } from './contactShadow'
import { disposeModel, DRACO_PATH } from './models'
import { applyNight, roomNight } from './night'
import { useHighlight } from './useHighlight'
import { useSwing } from './useSwing'
import { GUITAR_STAND } from './views'

type Props = {
  url: string
  hovered: string | null
  wardrobeOpen: boolean
  /** The blanket is pulled up over the sleeping character. */
  asleep: boolean
  /** Still mode or reduced motion: doors jump open. */
  instant: boolean
}

/** Wide open, as far as the character pulls them (openWardrobe.ts). This holds them open, and closes them. */
const DOOR_SWING = 75
/** A slow swing: AGENTS.md asks for at least 0.8 seconds. */
const DOOR_SECONDS = 1.1

export function Room({ url, hovered, wardrobeOpen, asleep, instant }: Props) {
  const { scene } = useGLTF(url, DRACO_PATH)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const materials = new Set<MeshBasicMaterial>()
    scene.traverse((object) => {
      if (object instanceof Mesh) materials.add(object.material)
    })
    for (const material of materials) applyNight(material, roomNight(material))
    return () => disposeModel(scene)
  }, [scene])
  useEffect(() => {
    scene.traverse((object) => {
      if (object.name.startsWith('sleep_cover')) object.visible = asleep
    })
    invalidate()
  }, [scene, asleep, invalidate])
  useHighlight(scene, hovered)

  const door = wardrobeOpen ? DOOR_SWING : 0
  const doors = { axis: 'y', instant, seconds: DOOR_SECONDS } as const
  useSwing(scene, { name: 'wardrobe_door_left', degrees: -door, ...doors })
  useSwing(scene, { name: 'wardrobe_door_right', degrees: door, ...doors })

  const shadow = useMemo(() => makeContactShadow(0.3), [])
  const shadowMaterial = useMemo(() => makeShadowMaterial(), [])
  useEffect(() => () => shadow.dispose(), [shadow])
  useEffect(() => () => shadowMaterial.dispose(), [shadowMaterial])

  return (
    <>
      <primitive object={scene} />
      {/* The guitar can be lifted, so its shadow is not baked. useActing hides it while they play. */}
      <mesh
        name="guitar_shadow"
        geometry={shadow}
        material={shadowMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[GUITAR_STAND.x, 0.003, GUITAR_STAND.z + 0.01]}
        scale={[1, 0.6, 1]}
      />
    </>
  )
}
