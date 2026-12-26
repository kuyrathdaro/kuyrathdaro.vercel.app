import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BookCover } from './BookCover'
import type { Book } from './books'

/** The cover closes in 0.6 seconds (index.css). A slow device may start late, but never holds the book longer than this. */
const CLOSE_MS = 1000

type Props = {
  book: Book
  /** Still mode or reduced motion: the book is open or gone at once. */
  instant: boolean
  onClose: () => void
}

/** One book in the hands: its cover opens, the page tells about it, and it goes back on the shelf. */
export function OpenBook({ book, instant, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)
  const close = () => (instant ? onClose() : setClosing(true))

  useEffect(() => {
    box.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(onClose, CLOSE_MS)
    return () => clearTimeout(timer)
  }, [closing, onClose])

  return (
    <div
      ref={box}
      className="open-book"
      data-closing={closing}
      role="dialog"
      aria-label={book.title}
      tabIndex={-1}
      // Beside the book: put it back.
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <div className="book" style={{ '--board': book.spine } as CSSProperties}>
        <div className="book-board" />
        <div className="book-edges" />
        <div className="book-side">
          <div className="book-page">
            <h3>{book.title}</h3>
            <p className="kind">{book.author}</p>
            <p className="book-about">{book.about}</p>
            <div className="book-plate" aria-hidden="true">
              <BookCover book={book} />
            </div>
            <div className="book-actions">
              <a className="book-link" href={book.link} target="_blank" rel="noreferrer">
                See it on Amazon
              </a>
              <button type="button" className="book-back" onClick={close}>
                Put it back
              </button>
            </div>
          </div>
        </div>
        <div
          className="book-lid"
          aria-hidden="true"
          // Not the end of the opening, which can come late on a slow device.
          onAnimationEnd={(event) => event.animationName === 'book-close' && onClose()}
        >
          <BookCover book={book} />
          <div className="book-inside">
            <div className="book-side" data-side="left">
              <BookCover book={book} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
