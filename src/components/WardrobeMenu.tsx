import { useEffect, useRef } from 'react'
import { WARDROBE_OUTFITS } from '../hooks/useOutfit'

type Props = {
  /** The outfit the character wears now. */
  worn: string
  /** The outfit shown on the character while browsing. */
  trying: string
  onTry: (id: string) => void
  /** Keeps the outfit being tried. */
  onWear: () => void
  /** Leaves without changing: the character goes back to what they wore. */
  onBack: () => void
}

/**
 * A game-style dressing room over the 3D view, like a clothes shop in a game: browse and each
 * outfit shows on the character at once, then wear it or go back.
 */
export function WardrobeMenu({ worn, trying, onTry, onWear, onBack }: Props) {
  // The menu itself takes focus, so Enter wears and the arrows browse until a button is tabbed to.
  const menu = useRef<HTMLElement>(null)
  const index = Math.max(
    0,
    WARDROBE_OUTFITS.findIndex(({ id }) => id === trying),
  )
  const current = WARDROBE_OUTFITS[index]
  const count = WARDROBE_OUTFITS.length

  useEffect(() => {
    menu.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const step = (by: number) => onTry(WARDROBE_OUTFITS[(index + by + count) % count].id)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      if (key === 'arrowleft' || key === 'a') step(-1)
      else if (key === 'arrowright' || key === 'd') step(1)
      // Enter on a focused button already clicks it.
      else if (key === 'enter' && !(event.target instanceof HTMLButtonElement)) onWear()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [index, count, onTry, onWear])

  return (
    <section ref={menu} className="hud" aria-label="Wardrobe" tabIndex={-1}>
      <p className="hud-title">Wardrobe</p>
      <div className="hud-pick">
        <button
          type="button"
          aria-label="Previous outfit"
          onClick={() => onTry(WARDROBE_OUTFITS[(index - 1 + count) % count].id)}
        >
          ‹
        </button>
        <div aria-live="polite">
          <strong>
            {current.name}
            {current.id === worn && <span className="wearing">Wearing</span>}
          </strong>
          <span className="hud-note">{current.note}</span>
        </div>
        <button
          type="button"
          aria-label="Next outfit"
          onClick={() => onTry(WARDROBE_OUTFITS[(index + 1) % count].id)}
        >
          ›
        </button>
      </div>
      <ol className="hud-dots" aria-hidden="true">
        {WARDROBE_OUTFITS.map(({ id }) => (
          <li key={id} data-on={id === current.id} />
        ))}
      </ol>
      <div className="hud-actions">
        <button type="button" className="hud-wear" onClick={onWear}>
          {current.id === worn ? 'Keep wearing' : 'Wear this'}
        </button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </div>
      <p className="hud-keys" aria-hidden="true">
        ← → browse · Enter wear · Esc back
      </p>
    </section>
  )
}
