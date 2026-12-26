import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  /** Names the scene for screen readers, and its style: scene-laptop, scene-bookshelf, ... */
  id: string
  label: string
  exitLabel?: string
  onExit: () => void
  children?: ReactNode
}

/** One object's own scene, over the zoomed-in room. Exit (or Escape) always leads back. */
export function ObjectScene({ id, label, exitLabel = 'Exit', onExit, children }: Props) {
  const scene = useRef<HTMLElement>(null)

  useEffect(() => {
    // Unless what is inside has already chosen where the keys go.
    if (!scene.current?.contains(document.activeElement)) scene.current?.focus({ preventScroll: true })
  }, [])

  return (
    <section ref={scene} className={`object-scene scene-${id}`} aria-label={label} tabIndex={-1}>
      {children}
      <button type="button" className="exit" onClick={onExit}>
        {exitLabel} <kbd>Esc</kbd>
      </button>
    </section>
  )
}
