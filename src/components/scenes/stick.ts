/** The joystick, from the middle: x to the right, y down, 1 at the rim. */
export type Stick = { x: number; y: number }

/** Closer to the middle than this, the stick picks nothing. */
const DEAD_ZONE = 0.3

/** The chord a push of the stick points at: the first is straight up, the rest go clockwise. */
export function chordAt({ x, y }: Stick, count: number) {
  if (Math.hypot(x, y) < DEAD_ZONE) return null
  const turn = Math.atan2(x, -y) / (Math.PI * 2)
  return Math.round((turn + 1) * count) % count
}
