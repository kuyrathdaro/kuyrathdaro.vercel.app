import { useRef, useState, type PointerEvent } from 'react'
import { chordAt, type Stick } from './stick'

type Props = {
  names: string[]
  picked: number
  onPick: (index: number) => void
  /** Where the movement keys push the stick, or null. */
  pushed: Stick | null
}

/**
 * A joystick in a ring of chords. Push it toward a chord to play that chord; it stays held. Back
 * through the middle, or a new press, picks the same chord again, which stops or starts it.
 */
export function ChordWheel({ names, picked, onPick, pushed }: Props) {
  const ring = useRef<HTMLDivElement>(null)
  const [dragged, setDragged] = useState<Stick | null>(null)
  /** The chord this push already played. */
  const played = useRef<number | null>(null)

  const follow = (event: PointerEvent) => {
    const box = ring.current?.getBoundingClientRect()
    if (!box) return
    let x = (event.clientX - box.left) / (box.width / 2) - 1
    let y = (event.clientY - box.top) / (box.height / 2) - 1
    const far = Math.max(1, Math.hypot(x, y))
    x /= far
    y /= far
    setDragged({ x, y })
    const chord = chordAt({ x, y }, names.length)
    if (chord !== null && chord !== played.current) onPick(chord)
    played.current = chord
  }

  const stick = dragged ?? pushed ?? { x: 0, y: 0 }

  return (
    <div
      ref={ring}
      className="chord-wheel"
      role="group"
      aria-label="Chords"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        played.current = null
        follow(event)
      }}
      onPointerMove={(event) => {
        if (dragged) follow(event)
      }}
      onPointerUp={() => setDragged(null)}
      onPointerCancel={() => setDragged(null)}
    >
      {names.map((name, index) => {
        const angle = (index / names.length) * Math.PI * 2
        return (
          <button
            key={name}
            type="button"
            aria-pressed={index === picked}
            style={{ left: `${50 + Math.sin(angle) * 36}%`, top: `${50 - Math.cos(angle) * 36}%` }}
            // The pointer is handled by the ring. This is for the Enter key.
            onClick={(event) => {
              if (event.detail === 0) onPick(index)
            }}
          >
            {name}
          </button>
        )
      })}
      <i
        className="stick"
        data-free={!dragged}
        style={{ transform: `translate(-50%, -50%) translate(${stick.x * 1.6}rem, ${stick.y * 1.6}rem)` }}
      />
    </div>
  )
}
