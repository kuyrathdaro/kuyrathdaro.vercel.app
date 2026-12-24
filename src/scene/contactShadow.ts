import { CircleGeometry, Float32BufferAttribute, MeshBasicMaterial } from 'three'
import { applyNight, SHADOW_NIGHT } from './night'

/** A soft dark disc on the floor, dense in the middle and clear at the rim. */
export function makeContactShadow(radius: number) {
  const geometry = new CircleGeometry(radius, 24)
  const colors: number[] = []
  for (let i = 0; i < geometry.attributes.position.count; i += 1) {
    colors.push(0.1, 0.06, 0.04, i === 0 ? 0.85 : 0)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  return geometry
}

export function makeShadowMaterial() {
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  applyNight(material, SHADOW_NIGHT)
  return material
}
