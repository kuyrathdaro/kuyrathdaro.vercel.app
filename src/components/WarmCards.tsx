import { useEffect, useState } from 'react'
import { LaptopScreen } from './scenes/LaptopScreen'
import { Notebook } from './scenes/Notebook'
import { ObjectScene } from './scenes/ObjectScene'
import { ShelfWall } from './scenes/ShelfWall'

const nothing = () => {}

/** The cards with a lot to draw. */
const CARDS = [
  <ObjectScene key="laptop" id="laptop" label="Laptop" onExit={nothing}>
    <LaptopScreen onExit={nothing} />
  </ObjectScene>,
  <ObjectScene key="sketchbook" id="sketchbook" label="Sketchbook" onExit={nothing}>
    <Notebook />
  </ObjectScene>,
  <ObjectScene key="bookshelf" id="bookshelf" label="Bookshelf" onExit={nothing}>
    <ShelfWall instant />
  </ObjectScene>,
]

/** Frames each card stays, so the browser really draws it before the next one. */
const FRAMES = 4
/** A slow device stops here and draws the rest when it is opened, so the room is not held up. */
const LIMIT_MS = 3000

/**
 * Draws the big cards once, one after another, out of sight under the loading screen. The browser
 * gets the graphics card ready the first time it draws their text, gradients, and pencil lines, and
 * without this the picture stands still when a card first opens.
 */
export function WarmCards({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const start = performance.now()
    let frames = 0
    let waiting = requestAnimationFrame(function next() {
      frames += 1
      const card = Math.floor(frames / FRAMES)
      if (card >= CARDS.length || performance.now() - start > LIMIT_MS) {
        onDone()
        return
      }
      setIndex(card)
      waiting = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(waiting)
  }, [onDone])

  // inert: nothing in here can take the focus, a click, or a screen reader.
  return (
    <div className="warm-cards" inert>
      {CARDS[index]}
    </div>
  )
}
