import { useRef, useState, type KeyboardEvent } from 'react'
import { CatIcon } from './LaptopIcons'

const SIZE = 9
const CATS = 10
const TILES = SIZE * SIZE

type Game = {
  /** Tiles with a cat. Chosen after the first tile is opened, so the first one is always free. */
  cats: ReadonlySet<number>
  open: ReadonlySet<number>
  marked: ReadonlySet<number>
  /** The tile whose cat woke up. */
  woken: number | null
}

const NEW_GAME: Game = { cats: new Set(), open: new Set(), marked: new Set(), woken: null }

function around(tile: number) {
  const row = Math.floor(tile / SIZE)
  const column = tile % SIZE
  const tiles: number[] = []
  for (let r = Math.max(0, row - 1); r <= Math.min(SIZE - 1, row + 1); r++) {
    for (let c = Math.max(0, column - 1); c <= Math.min(SIZE - 1, column + 1); c++) {
      if (r !== row || c !== column) tiles.push(r * SIZE + c)
    }
  }
  return tiles
}

function hideCats(first: number) {
  const kept = new Set([first, ...around(first)])
  const free = Array.from({ length: TILES }, (_, tile) => tile).filter((tile) => !kept.has(tile))
  const cats = new Set<number>()
  while (cats.size < CATS) cats.add(free[Math.floor(Math.random() * free.length)])
  return cats
}

const catsNextTo = (cats: ReadonlySet<number>, tile: number) => around(tile).filter((next) => cats.has(next)).length

/** Opens a tile, and everything around it while there are no cats next to it. */
function openTile(game: Game, tile: number): Game {
  if (game.open.has(tile) || game.marked.has(tile)) return game
  const cats = game.cats.size ? game.cats : hideCats(tile)
  if (cats.has(tile)) return { ...game, cats, woken: tile }
  const open = new Set(game.open)
  const todo = [tile]
  while (todo.length) {
    const next = todo.pop()!
    if (open.has(next) || game.marked.has(next)) continue
    open.add(next)
    if (catsNextTo(cats, next) === 0) todo.push(...around(next))
  }
  return { ...game, cats, open }
}

function markTile(game: Game, tile: number): Game {
  if (game.open.has(tile)) return game
  const marked = new Set(game.marked)
  if (!marked.delete(tile)) marked.add(tile)
  return { ...game, marked }
}

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/** The laptop's small game. Nothing moves or flashes, and it waits for the visitor. */
export function SleepyCats() {
  const [game, setGame] = useState(NEW_GAME)
  /** Touch has no right click, so a button changes what a tap does. */
  const [marking, setMarking] = useState(false)
  const [at, setAt] = useState(0)
  const board = useRef<HTMLDivElement>(null)
  const won = game.open.size === TILES - CATS
  const over = won || game.woken !== null

  function play(tile: number, mark: boolean) {
    setAt(tile)
    if (!over) setGame(mark ? markTile(game, tile) : openTile(game, tile))
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key.toLowerCase() === 'f') play(at, true)
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    const row = Math.min(SIZE - 1, Math.max(0, Math.floor(at / SIZE) + step[0]))
    const column = Math.min(SIZE - 1, Math.max(0, (at % SIZE) + step[1]))
    const next = row * SIZE + column
    setAt(next)
    board.current?.querySelector<HTMLElement>(`[data-tile="${next}"]`)?.focus()
  }

  return (
    <div className="cats">
      <div className="cats-bar">
        <p role="status">
          {won ? 'You win. Every cat is still asleep.' : over ? 'Oh no, a cat woke up.' : `Cats left to find: ${CATS - game.marked.size}`}
        </p>
        <button type="button" aria-pressed={marking} onClick={() => setMarking(!marking)}>
          Mark cats: {marking ? 'on' : 'off'}
        </button>
        <button type="button" onClick={() => setGame(NEW_GAME)}>
          New game
        </button>
      </div>
      <div ref={board} className="cats-board" role="group" aria-label={`Board, ${SIZE} by ${SIZE}`} onKeyDown={onKeyDown}>
        {Array.from({ length: TILES }, (_, tile) => {
          const open = game.open.has(tile)
          const cat = over && game.cats.has(tile)
          const marked = game.marked.has(tile)
          const count = open ? catsNextTo(game.cats, tile) : 0
          const state = cat ? 'cat' : open ? (count ? `${count} next to it` : 'empty') : marked ? 'marked' : 'closed'
          return (
            <button
              key={tile}
              type="button"
              data-tile={tile}
              data-open={open || cat}
              data-count={count}
              data-woken={game.woken === tile}
              tabIndex={tile === at ? 0 : -1}
              aria-label={`Row ${Math.floor(tile / SIZE) + 1}, column ${(tile % SIZE) + 1}: ${state}`}
              onClick={() => play(tile, marking)}
              onContextMenu={(event) => {
                event.preventDefault()
                play(tile, true)
              }}
            >
              {cat ? <CatIcon /> : marked ? <span className="cats-mark" /> : count || null}
            </button>
          )
        })}
      </div>
      <p className="cats-help">
        {CATS} cats sleep under the tiles. A number says how many are next to it. Open every tile without a cat. To
        mark one, right click, press F, or turn on Mark cats.
      </p>
    </div>
  )
}
