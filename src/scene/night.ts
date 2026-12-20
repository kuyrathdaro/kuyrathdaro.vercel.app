import { Color, type MeshBasicMaterial } from 'three'

/**
 * Night is a tint on the day textures, so nothing extra is loaded and there are no lights.
 * The room atlas alpha holds how strongly the lamp lights each spot (see blender/source/build_room.py).
 */

/** One value for the whole scene: 0 is day, 1 is night. */
const amount = { value: 0 }

export const setNightAmount = (value: number) => {
  amount.value = value
}

type NightLook = {
  /** Multiplies the day color at night. */
  tint: Color
  /** Color of the baked lamp light, for textures that carry it in their alpha. */
  lamp?: Color
}

// Keep in step with LAMP_FLOOR and LAMP_MAX in build_room.py.
const GLSL = /* glsl */ `#include <map_fragment>
vec3 nightLight = nightTint;
#ifdef USE_MAP
  float lampLight = max(0.0, (sampledDiffuseColor.a - 0.3) / 0.7);
  nightLight += nightLamp * lampLight * lampLight * 2.0;
#endif
diffuseColor.rgb *= mix(vec3(1.0), nightLight, nightAmount);`

const NO_LAMP = new Color(0, 0, 0)

export function applyNight(material: MeshBasicMaterial, { tint, lamp = NO_LAMP }: NightLook) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nightAmount = amount
    shader.uniforms.nightTint = { value: tint }
    shader.uniforms.nightLamp = { value: lamp }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float nightAmount;\nuniform vec3 nightTint;\nuniform vec3 nightLamp;',
      )
      .replace('#include <map_fragment>', GLSL)
  }
  material.needsUpdate = true
}

/** Material.clone() drops onBeforeCompile, which would leave the copy in daylight. */
export function cloneWithNight(material: MeshBasicMaterial) {
  const copy = material.clone()
  copy.onBeforeCompile = material.onBeforeCompile
  return copy
}

const ROOM_TINT = new Color(0.085, 0.078, 0.088)
const LAMP_COLOR = new Color(1.0, 0.74, 0.42)
const SHADE_TINT = new Color(1.25, 1.1, 0.9)
const SKY = new Color('#1c2a4a')
export const CHARACTER_NIGHT: NightLook = { tint: new Color(0.16, 0.135, 0.13) }
export const SHADOW_NIGHT: NightLook = { tint: new Color(0.05, 0.05, 0.05) }
export const BOOKS_NIGHT: NightLook = { tint: new Color(0.13, 0.11, 0.105) }

/** The look for one of the materials in room.glb, picked by its name. */
export function roomNight({ name, color }: MeshBasicMaterial): NightLook {
  if (name.startsWith('mat_window_sky')) {
    return { tint: new Color(SKY.r / color.r, SKY.g / color.g, SKY.b / color.b) }
  }
  if (name.startsWith('mat_lamp_shade')) return { tint: SHADE_TINT }
  return { tint: ROOM_TINT, lamp: LAMP_COLOR }
}
