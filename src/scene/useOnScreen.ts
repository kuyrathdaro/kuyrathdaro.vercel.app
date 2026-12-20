import { useEffect, useState, type RefObject } from 'react'
import { useTabVisible } from '../hooks/useTabVisible'

/** True while the element is in the viewport and the tab is visible. */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true)
  const tabVisible = useTabVisible()

  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])

  return inView && tabVisible
}
