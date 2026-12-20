import { Mesh, Texture, type Material, type Object3D } from 'three'

/** Served from this site, so no visitor request goes to a third-party CDN. */
export const DRACO_PATH = '/draco/'

export function disposeMaterial(material: Material) {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) value.dispose()
  }
  material.dispose()
}

/** Frees the GPU memory of every mesh under a loaded model. */
export function disposeModel(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of [object.material].flat()) disposeMaterial(material)
  })
}
