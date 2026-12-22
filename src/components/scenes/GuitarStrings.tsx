import { useEffect } from 'react'
import { pluck, strum, STRINGS } from './pluck'

/** Six strings to pluck, with a click, a tap, or the keys 1 to 6. Space strums. */
export function GuitarStrings() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      const string = Number(event.key) - 1
      if (string >= 0 && string < STRINGS.length) pluck(string)
      else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        strum()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="strings" role="group" aria-label="Guitar strings">
      {STRINGS.map((name, string) => (
        <button key={name} type="button" onClick={() => pluck(string)} aria-label={`String ${name}`}>
          <i style={{ width: `${3.5 - string * 0.45}px` }} />
          <span>{string + 1}</span>
        </button>
      ))}
      <button type="button" className="strum" onClick={strum}>
        Strum
      </button>
    </div>
  )
}
