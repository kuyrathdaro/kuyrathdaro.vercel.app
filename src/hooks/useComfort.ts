import { useState, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'still-mode'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function readChoice(): boolean | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === null ? null : stored === 'on'
  } catch {
    return null
  }
}

/** Still mode is remembered. Until the visitor picks, it follows the system setting. */
export function useComfort() {
  const reducedMotion = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED_MOTION).matches,
  )
  const [choice, setChoice] = useState(readChoice)
  const still = choice ?? reducedMotion

  function setStill(next: boolean) {
    setChoice(next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
    } catch {
      // Storage can be blocked. The choice still holds for this visit.
    }
  }

  return { still, setStill, instant: still || reducedMotion }
}
