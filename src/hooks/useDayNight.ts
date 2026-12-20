import { useLayoutEffect, useState } from 'react'

const STORAGE_KEY = 'time-of-day'

/** Night is remembered. index.html sets the first value before anything is painted. */
export function useDayNight() {
  const root = document.documentElement
  const [night, setNightState] = useState(() => root.dataset.time === 'night')

  useLayoutEffect(() => {
    root.dataset.time = night ? 'night' : 'day'
  }, [root, night])

  function setNight(next: boolean) {
    setNightState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'night' : 'day')
    } catch {
      // Storage can be blocked. The choice still holds for this visit.
    }
  }

  return { night, setNight }
}
