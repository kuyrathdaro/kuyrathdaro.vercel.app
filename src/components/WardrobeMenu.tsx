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
 * A game-style dressing room over the 3D view, like an outfit screen in a game: every outfit is a
 * picture. Picking one shows it on the character at once, then wear it or go back.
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
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      const numbered = /^[1-9]$/.test(key) ? WARDROBE_OUTFITS[Number(key) - 1] : undefined
      if (['arrowleft', 'arrowup', 'a', 'w'].includes(key)) step(-1)
      else if (['arrowright', 'arrowdown', 'd', 's'].includes(key)) step(1)
      else if (numbered) onTry(numbered.id)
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
      <ul className="hud-outfits">
        {WARDROBE_OUTFITS.map(({ id, name, image }, at) => (
          <li key={id}>
            <button
              type="button"
              className="hud-outfit"
              aria-pressed={id === current.id}
              onClick={(event) => {
                onTry(id)
                // After a mouse click the menu keeps the keys, so Enter wears what was picked.
                if (event.detail > 0) menu.current?.focus({ preventScroll: true })
              }}
            >
              <span className="hud-picture">
                <img src={image} alt="" width={240} height={320} draggable={false} />
                <kbd aria-hidden="true">{at + 1}</kbd>
              </span>
              <span className="hud-name">
                {name}
                {id === worn && <span className="wearing">Wearing</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="hud-note" aria-live="polite">
        <span className="visually-hidden">{current.name}. </span>
        {current.note}
      </p>
      <div className="hud-actions">
        <button type="button" className="hud-wear" onClick={onWear}>
          {current.id === worn ? 'Keep wearing' : 'Wear this'}
        </button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </div>
      <p className="hud-keys" aria-hidden="true">
        <kbd>↑↓</kbd> pick <kbd>Enter</kbd> wear <kbd>Esc</kbd> back
      </p>
    </section>
  )
}
