import { useEffect, useRef, useState, type PointerEvent } from 'react'
import chordSets from '../../data/chords.json'
import { ChordWheel } from './ChordWheel'
import { holdChord, pluck, strum, STRINGS } from './pluck'
import { chordAt, type Stick } from './stick'

/** The movement keys push the stick: two together point between them, like a real one. */
const PUSH: Record<string, Stick> = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
}

/** Straight left and right point between two chords, so on their own they pick nothing. */
function pushOf(keys: Set<string>): Stick | null {
  let x = 0
  let y = 0
  for (const code of keys) {
    x += PUSH[code].x
    y += PUSH[code].y
  }
  x = Math.sign(x)
  y = Math.sign(y)
  if (!x && !y) return null
  // Two keys point at the chord at 60 degrees, not at 45.
  return x && y ? { x: x * 0.87, y: y * 0.5 } : { x, y }
}

/**
 * Playing the guitar like in a game: one side holds a chord with a joystick, the other strums.
 * Swipe across the strings, or use the keys (WASD or arrows, Space, Q and E, 1 to 6).
 */
export function GuitarStrings() {
  const [set, setSet] = useState(0)
  const [picked, setPicked] = useState(0)
  const [pushed, setPushed] = useState<Stick | null>(null)
  const strings = useRef<HTMLDivElement>(null)
  /** The string under the finger while it swipes. */
  const under = useRef<number | null>(null)
  const { name, chords } = chordSets[set]
  const chord = chords[picked]

  useEffect(() => holdChord(chord.frets), [chord])

  useEffect(() => {
    const keys = new Set<string>()
    const turnSet = (by: number) => setSet((now) => (now + by + chordSets.length) % chordSets.length)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (PUSH[event.code]) {
        event.preventDefault()
        if (event.repeat) return
        keys.add(event.code)
        const push = pushOf(keys)
        setPushed(push)
        if (push?.y) setPicked((now) => chordAt(push, chords.length) ?? now)
        return
      }
      if (event.key === ' ') {
        // On Exit and Strum the space bar presses the button, as everywhere.
        if (event.target instanceof Element && event.target.closest('.exit, .strum')) return
        event.preventDefault()
        if (!event.repeat) strum()
        return
      }
      if (event.repeat) return
      const string = Number(event.key) - 1
      if (string >= 0 && string < STRINGS.length) pluck(string)
      else if (event.code === 'KeyQ') turnSet(-1)
      else if (event.code === 'KeyE') turnSet(1)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (keys.delete(event.code)) setPushed(pushOf(keys))
    }
    const release = () => {
      keys.clear()
      setPushed(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [chords.length])

  const stringAt = (event: PointerEvent) => {
    const box = strings.current?.getBoundingClientRect()
    if (!box) return 0
    const at = Math.floor(((event.clientY - box.top) / box.height) * STRINGS.length)
    return Math.min(STRINGS.length - 1, Math.max(0, at))
  }

  /** Plays every string the finger crossed since the last move, so a fast swipe misses none. */
  const swipe = (event: PointerEvent) => {
    if (under.current === null) return
    const now = stringAt(event)
    while (under.current !== now) {
      under.current += Math.sign(now - under.current)
      pluck(under.current)
    }
  }

  const letGo = () => {
    under.current = null
  }

  return (
    <>
      <div className="chords">
        <div className="chord-sets">
          <button type="button" aria-label="Previous chords" onClick={() => setSet((set + chordSets.length - 1) % chordSets.length)}>
            <kbd>Q</kbd> ‹
          </button>
          <span aria-live="polite">{name}</span>
          <button type="button" aria-label="Next chords" onClick={() => setSet((set + 1) % chordSets.length)}>
            › <kbd>E</kbd>
          </button>
        </div>
        <ChordWheel names={chords.map((each) => each.name)} picked={picked} onPick={setPicked} pushed={pushed} />
      </div>

      <div className="strum-pad">
        <button type="button" className="strum" onClick={strum}>
          Strum <strong>{chord.name}</strong> <kbd>Space</kbd>
        </button>
        <div
          ref={strings}
          className="strings"
          role="group"
          aria-label="Guitar strings"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            under.current = stringAt(event)
            pluck(under.current)
          }}
          onPointerMove={swipe}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          {STRINGS.map((each, string) => (
            <button
              key={each}
              type="button"
              data-muted={chord.frets[string] === null}
              aria-label={`String ${each}${chord.frets[string] === null ? ', not in this chord' : ''}`}
              // The pointer is handled by the strings together. This is for the Enter key.
              onClick={(event) => {
                if (event.detail === 0) pluck(string)
              }}
            >
              <span>{chord.frets[string] === null ? '×' : string + 1}</span>
              <i style={{ height: `${3.5 - string * 0.45}px` }} />
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
