import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Mesh, MeshBasicMaterial, type Object3D } from 'three'
import { cloneWithNight } from './night'
import { OBJECT_IDS, OBJECTS } from './views'

/**
 * Brightens the hovered object. Only color changes, so it is safe in still mode.
 * Room objects share materials, so the highlighted meshes borrow copies.
 */
export function useHighlight(root: Object3D, hovered: string | null) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const id = OBJECT_IDS.find((name) => name === hovered)
    if (!id) return
    const { mesh: prefix, brightness } = OBJECTS[id]
    const meshes = root.children.filter(
      (child): child is Mesh => child instanceof Mesh && child.name.startsWith(prefix),
    )
    if (meshes.length === 0) return
    const copies = new Map<MeshBasicMaterial, MeshBasicMaterial>()
    const restore = meshes.map((mesh) => {
      const shared = mesh.material as MeshBasicMaterial
      const bright = copies.get(shared) ?? cloneWithNight(shared)
      if (!copies.has(shared)) bright.color.multiplyScalar(brightness)
      copies.set(shared, bright)
      mesh.material = bright
      return () => {
        mesh.material = shared
      }
    })
    invalidate()
    return () => {
      for (const undo of restore) undo()
      for (const bright of copies.values()) bright.dispose()
      invalidate()
    }
  }, [root, hovered, invalidate])
}
