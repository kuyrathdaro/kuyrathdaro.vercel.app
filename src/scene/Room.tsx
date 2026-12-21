import { useGLTF } from '@react-three/drei'
import { useEffect } from 'react'
import { Mesh, type MeshBasicMaterial } from 'three'
import { disposeModel, DRACO_PATH } from './models'
import { applyNight, roomNight } from './night'
import { useHighlight } from './useHighlight'
import { useSwing } from './useSwing'

type Props = {
  url: string
  hovered: string | null
  wardrobeOpen: boolean
  /** Still mode or reduced motion: no hover tilt, and doors jump open. */
  instant: boolean
}

const GUITAR_TILT = -2.5
/** Wide open. The character stands between the door tips (see WARDROBE_SPOT). */
const DOOR_SWING = 75
/** A slow swing: CLAUDE.md asks for at least 0.8 seconds. */
export const DOOR_SECONDS = 1.1

export function Room({ url, hovered, wardrobeOpen, instant }: Props) {
  const { scene } = useGLTF(url, DRACO_PATH)

  useEffect(() => {
    const materials = new Set<MeshBasicMaterial>()
    scene.traverse((object) => {
      if (object instanceof Mesh) materials.add(object.material)
    })
    for (const material of materials) applyNight(material, roomNight(material))
    return () => disposeModel(scene)
  }, [scene])
  useHighlight(scene, hovered)

  const tilt = hovered === 'guitar' && !instant ? GUITAR_TILT : 0
  const door = wardrobeOpen ? DOOR_SWING : 0
  useSwing(scene, { name: 'guitar_body', axis: 'z', degrees: tilt, instant })
  const doors = { axis: 'y', instant, seconds: DOOR_SECONDS } as const
  useSwing(scene, { name: 'wardrobe_door_left', degrees: -door, ...doors })
  useSwing(scene, { name: 'wardrobe_door_right', degrees: door, ...doors })

  return <primitive object={scene} />
}
