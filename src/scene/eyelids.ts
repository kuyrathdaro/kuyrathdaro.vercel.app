import { CatmullRomCurve3, Group, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, TubeGeometry, Vector3, type Object3D } from 'three'
import { applyNight, CHARACTER_NIGHT } from './night'

/** Middle of each eye on the standing character, in meters: to the side, up, and forward. */
const EYE = { x: 0.058, y: 1.431, z: 0.152 }

/** Closed eyes: the model has no eyelids, so two skin-colored lids with lashes go over its eyes. */
export function makeEyelids(root: Object3D, head: Object3D) {
  const skin = new MeshBasicMaterial({ color: '#efbd98' })
  const dark = new MeshBasicMaterial({ color: '#1c1a22' })
  applyNight(skin, CHARACTER_NIGHT)
  applyNight(dark, CHARACTER_NIGHT)
  const lid = new SphereGeometry(1, 16, 10)
  const lash = new TubeGeometry(
    new CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((t) => new Vector3(t * 0.022, -0.0035 - 0.005 * (1 - t * t), 0.0096 - 0.0028 * t * t))),
    12,
    0.0014,
    5,
  )
  const lids = new Group()
  for (const side of [-1, 1]) {
    const cover = new Mesh(lid, skin)
    cover.position.set(side * EYE.x, EYE.y + 0.002, EYE.z)
    cover.scale.set(0.0355, 0.0175, 0.0105) // tall enough to hide the open lashes
    cover.rotation.y = side * 0.35
    const line = new Mesh(lash, dark)
    line.position.set(side * EYE.x, EYE.y, EYE.z)
    line.rotation.y = side * 0.35
    lids.add(cover, line)
  }
  // Placed on the standing model, then carried by the head bone.
  root.updateWorldMatrix(true, true)
  lids.matrix.copy(new Matrix4().copy(head.matrixWorld).invert().multiply(root.matrixWorld))
  lids.matrixAutoUpdate = false
  lids.visible = false
  head.add(lids)
  return {
    lids,
    dispose() {
      head.remove(lids)
      for (const item of [skin, dark, lid, lash]) item.dispose()
    },
  }
}
