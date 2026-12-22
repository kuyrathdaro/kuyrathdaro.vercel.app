import { useState } from 'react'
import books from '../../data/books.json'
import currently from '../../data/currently.json'

type Book = {
  id: string
  title: string
  author: string
  reason: string
  link: string
  spine: string
  /** Path of a cover image in public/, such as "/books/my-book.webp". Null shows a plain cover. */
  cover: string | null
}

/** Dark lettering on light covers, light on dark ones. */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#1d2433' : '#f5f1e6'
}

/** The whole bookshelf, front on: every book shows its cover. Picking one tells about it. */
export function ShelfWall() {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = (books as Book[]).find(({ id }) => id === pickedId)

  return (
    <div className="shelf-wall">
      <ul className="shelf-notes">
        {currently.map(({ label, text }) => (
          <li key={label}>
            <strong>{label}</strong> {text}
          </li>
        ))}
      </ul>
      <ul className="shelf-books">
        {(books as Book[]).map(({ id, title, author, spine, cover }) => (
          <li key={id}>
            <button
              type="button"
              className="cover"
              aria-pressed={id === pickedId}
              aria-label={`${title}, ${author}`}
              style={{ backgroundColor: spine, color: inkOn(spine) }}
              onClick={() => setPickedId(id === pickedId ? null : id)}
            >
              {cover ? <img src={cover} alt="" loading="lazy" /> : <span>{title}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div className="shelf-about" aria-live="polite">
        {picked && (
          <>
            <h3>{picked.title}</h3>
            <p className="kind">{picked.author}</p>
            <p>{picked.reason}</p>
            <a href={picked.link} target="_blank" rel="noreferrer">
              More about {picked.title}
            </a>
          </>
        )}
      </div>
    </div>
  )
}
