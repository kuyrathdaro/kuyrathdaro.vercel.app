import books from '../data/books.json'

/** The book picked from the shelf comes first, so it is visible without scrolling. */
export function BookList({ pickedId }: { pickedId: string | null }) {
  const picked = books.filter((book) => book.id === pickedId)
  const rest = books.filter((book) => book.id !== pickedId)

  return (
    <ul className="books">
      {[...picked, ...rest].map(({ id, title, author, about, link, spine }) => (
        <li
          key={id}
          aria-current={id === pickedId || undefined}
          style={{ borderInlineStartColor: spine }}
        >
          <h3>{title}</h3>
          <p className="kind">{author}</p>
          <p>{about}</p>
          <a href={link} target="_blank" rel="noreferrer">
            See {title} on Amazon
          </a>
        </li>
      ))}
    </ul>
  )
}
