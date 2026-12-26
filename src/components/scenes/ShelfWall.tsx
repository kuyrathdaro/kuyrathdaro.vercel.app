import { useCallback, useEffect, useRef, useState } from 'react'
import { BookCover } from './BookCover'
import { BOOKS } from './books'
import { OpenBook } from './OpenBook'

/** The way the arrow keys go along the shelf. Up and down go to the book above or below. */
const STEPS: Record<string, 'next' | 'previous' | 'above' | 'below'> = {
  ArrowRight: 'next',
  ArrowLeft: 'previous',
  ArrowUp: 'above',
  ArrowDown: 'below',
}

/** The whole bookshelf, front on, like choosing an item in a game. A picked book comes off the shelf and opens. */
export function ShelfWall({ instant }: { instant: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const shelf = useRef<HTMLUListElement>(null)
  const last = useRef(0)

  const putBack = useCallback(() => setOpenIndex(null), [])

  const buttons = () => [...(shelf.current?.querySelectorAll('button') ?? [])]

  // The first book is chosen when the shelf opens, and the one put back is chosen again.
  useEffect(() => {
    if (openIndex === null) buttons()[last.current]?.focus({ preventScroll: last.current === 0 })
    else last.current = openIndex
  }, [openIndex])

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = STEPS[event.key]
    const all = buttons()
    const now = all.indexOf(event.target as HTMLButtonElement)
    if (!step || now < 0) return
    event.preventDefault()
    const row = all.filter((button) => button.offsetTop === all[0].offsetTop).length
    const to = now + { next: 1, previous: -1, above: -row, below: row }[step]
    all[to]?.focus()
  }

  return (
    <>
      <div className="shelf-wall" inert={openIndex !== null}>
        <header>
          <h2>Pick a book</h2>
          <p className="shelf-keys">
            <kbd>← →</kbd> choose <kbd>Enter</kbd> open
          </p>
        </header>
        <ul className="shelf-books" ref={shelf} onKeyDown={onKeyDown}>
          {BOOKS.map((book, index) => (
            <li key={book.id} data-out={index === openIndex}>
              <button
                type="button"
                className="cover"
                aria-label={`${book.title}, ${book.author}`}
                onClick={() => setOpenIndex(index)}
              >
                <BookCover book={book} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      {openIndex !== null && (
        <OpenBook
          key={BOOKS[openIndex].id}
          book={BOOKS[openIndex]}
          instant={instant}
          onClose={putBack}
        />
      )}
    </>
  )
}
