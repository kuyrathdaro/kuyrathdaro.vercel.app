import { useCallback, useEffect, useRef, useState } from 'react'
import chordSets from '../../data/chords.json'
import { ChordWheel } from './ChordWheel'
import { holdChord, isStrumming, playChord, quiet, rest } from './pluck'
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

const chordOf = ({ set, picked }: { set: number; picked: number }) => chordSets[set].chords[picked]

/**
 * Playing the guitar like in a game, with only a wheel of chords: push the stick to a chord and
 * the character keeps strumming it. Push to the same chord again to stop. Keys: WASD or arrows, and Q and E.
 */
export function GuitarStrings() {
  const [at, setAt] = useState({ set: 0, picked: 0 })
  const [pushed, setPushed] = useState<Stick | null>(null)
  /** The same as `at`, for the key handler, which stays put while the chord changes. */
  const latest = useRef(at)
  const { name, chords } = chordSets[at.set]

  const go = useCallback((change: Partial<typeof at>) => {
    const before = latest.current
    const next = { ...before, ...change }
    if (isStrumming() && next.set === before.set && next.picked === before.picked) {
      rest()
      return
    }
    latest.current = next
    setAt(next)
    playChord(chordOf(next).frets)
  }, [])
  const turnSet = useCallback(
    (by: number) => go({ set: (latest.current.set + by + chordSets.length) % chordSets.length }),
    [go],
  )

  // The first chord is held in silence. Nothing sounds until the visitor picks one.
  useEffect(() => {
    holdChord(chordOf(latest.current).frets)
    const onHidden = () => {
      if (document.hidden) quiet()
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      quiet()
    }
  }, [])

  useEffect(() => {
    const keys = new Set<string>()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (PUSH[event.code]) {
        event.preventDefault()
        if (event.repeat) return
        keys.add(event.code)
        const push = pushOf(keys)
        setPushed(push)
        const chord = push?.y ? chordAt(push, chordSets[latest.current.set].chords.length) : null
        if (chord !== null) go({ picked: chord })
        return
      }
      if (event.repeat) return
      if (event.code === 'KeyQ') turnSet(-1)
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
  }, [go, turnSet])

  return (
    <div className="chords">
      <div className="chord-sets">
        <button type="button" aria-label="Previous chords" onClick={() => turnSet(-1)}>
          <kbd>Q</kbd> ‹
        </button>
        <span aria-live="polite">{name}</span>
        <button type="button" aria-label="Next chords" onClick={() => turnSet(1)}>
          › <kbd>E</kbd>
        </button>
      </div>
      <ChordWheel
        names={chords.map((each) => each.name)}
        picked={at.picked}
        onPick={(picked) => go({ picked })}
        pushed={pushed}
      />
    </div>
  )
}
