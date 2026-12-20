/** Phones and weak machines get the lighter models and a pixel ratio of 1. */
export function isLowPowerDevice(): boolean {
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4
  const touch = window.matchMedia('(pointer: coarse)').matches
  const small = Math.min(window.innerWidth, window.innerHeight) <= 600
  return fewCores || (touch && small)
}

/** False when WebGL is missing or would run in software, where the still image is the better choice. */
export function canRenderScene(): boolean {
  try {
    const gl = document
      .createElement('canvas')
      .getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
