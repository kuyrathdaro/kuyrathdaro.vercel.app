import data from '../../data/books.json'

export type Book = {
  id: string
  title: string
  author: string
  /** One line about the book. */
  about: string
  link: string
  /** The color of the book on the 3D shelf, and behind the drawing on its cover. */
  spine: string
  /** The drawing on the cover: a name from BookCover.tsx, or null for none. */
  art: string | null
  /** Path of a cover image in public/, such as "/books/my-book.webp". It replaces the drawing. */
  cover: string | null
}

export const BOOKS: readonly Book[] = data
