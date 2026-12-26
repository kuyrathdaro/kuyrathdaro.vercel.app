import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import buildlog from '../../data/buildlog.json'
import { SKETCHES } from './Sketches'

type Entry = (typeof buildlog)[number]

/** Room for two pages side by side. Otherwise one page shows at a time. */
const TWO_PAGES = '(min-width: 40rem) and (min-height: 30rem)'
/** A finger or mouse that moved this far (px) pulls the page over. Less is a tap. */
const SWIPE = 40

function useTwoPages() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(TWO_PAGES)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => window.matchMedia(TWO_PAGES).matches,
  )
}

/** One side of the paper: a drawing and its note, or nothing yet. */
function Page({ entry, side, hidden }: { entry?: Entry; side: 'left' | 'right'; hidden: boolean }) {
  const sketch = entry && SKETCHES[entry.sketch]
  return (
    <div className="sketch-page" data-side={side} aria-hidden={hidden}>
      {entry && sketch && (
        <article className={`sketch sketch-${entry.sketch}`}>
          <svg viewBox={`0 0 ${sketch.width} ${sketch.height}`} aria-hidden="true">
            {/* Drawn over once more, a little off, as pencil lines are. */}
            <g className="sketch-again">{sketch.drawing}</g>
            {sketch.drawing}
          </svg>
          <div className="sketch-note">
            <h3>{entry.title}</h3>
            <p>{entry.text}</p>
            <p className="sketch-date">{entry.date}</p>
          </div>
        </article>
      )}
    </div>
  )
}

/** The sketchbook, open on the desk: pencil drawings of how the room was made, on pages that turn. */
export function Notebook() {
  const box = useRef<HTMLDivElement>(null)
  const pulledFrom = useRef<number | null>(null)
  const two = useTwoPages()
  const [page, setPage] = useState(0)

  useEffect(() => {
    box.current?.focus({ preventScroll: true })
  }, [])

  // Side by side, each sheet has a drawing on both sides. Alone, only on its front.
  const perView = two ? 2 : 1
  const views = Math.ceil(buildlog.length / perView)
  const view = Math.floor(page / perView)
  const sheets = Array.from({ length: views - 1 }, (_, i) =>
    two ? { front: buildlog[2 * i + 1], back: buildlog[2 * i + 2] } : { front: buildlog[i], back: undefined },
  )
  const turn = (by: number) => setPage(Math.min(views - 1, Math.max(0, view + by)) * perView)

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') turn(1)
    else if (event.key === 'ArrowLeft') turn(-1)
    else return
    event.preventDefault()
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const from = pulledFrom.current
    pulledFrom.current = null
    if (from === null) return
    const pulled = event.clientX - from
    if (Math.abs(pulled) > SWIPE) return turn(pulled < 0 ? 1 : -1)
    // A tap turns the page it is on. A page alone turns back only from its inner edge.
    const { left, width } = event.currentTarget.getBoundingClientRect()
    turn((event.clientX - left) / width > (two ? 0.5 : 0.3) ? 1 : -1)
  }

  const shown = buildlog.slice(view * perView, (view + 1) * perView)

  return (
    <div
      ref={box}
      className="sketchbook"
      data-two={two}
      tabIndex={0}
      role="group"
      aria-label="Sketchbook"
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        const onButton = (event.target as Element).closest('button')
        pulledFrom.current = onButton || event.button !== 0 ? null : event.clientX
      }}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (pulledFrom.current = null)}
    >
      <svg className="sketch-tools" aria-hidden="true">
        {/* Makes straight lines a little unsteady, like a hand would. */}
        <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <pattern id="hatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <path d="M0 0v4.5" stroke="#3d3c40" strokeWidth="1.1" opacity="0.55" />
        </pattern>
      </svg>
      {/* A new key when the window changes shape, so the pages do not fly about. */}
      <div key={perView} className="sketch-pages">
        {two && <Page entry={buildlog[0]} side="left" hidden={view !== 0} />}
        <Page entry={buildlog[views * perView - 1]} side="right" hidden={view !== views - 1} />
        {sheets.map(({ front, back }, i) => {
          const turned = i < view
          // The next sheet to turn lies on top of its pile, on either side.
          const lift = turned ? i + 1 : sheets.length - i
          return (
            <div
              key={front.id}
              className="sketch-sheet"
              data-turned={turned}
              style={{ transform: `translateZ(${lift}px) rotateY(${turned ? -180 : 0}deg)` }}
            >
              <Page entry={front} side="right" hidden={i !== view} />
              <Page entry={back} side="left" hidden={!two || i !== view - 1} />
            </div>
          )
        })}
        <div className="sketch-wire" aria-hidden="true" />
      </div>
      <button type="button" className="sketch-turn" aria-label="Page back" aria-disabled={view === 0} onClick={() => turn(-1)}>
        <svg viewBox="0 0 40 24" aria-hidden="true">
          <path d="M37 13C27 9 15 10 4 13M12 5 4 13l9 7" />
        </svg>
      </button>
      <button
        type="button"
        className="sketch-turn"
        data-next
        aria-label="Next page"
        aria-disabled={view === views - 1}
        onClick={() => turn(1)}
      >
        <svg viewBox="0 0 40 24" aria-hidden="true">
          <path d="M3 13C13 9 25 10 36 13M28 5l8 8-9 7" />
        </svg>
      </button>
      <p className="visually-hidden" aria-live="polite">
        {shown.map(({ title }) => title).join(' and ')}
      </p>
    </div>
  )
}
