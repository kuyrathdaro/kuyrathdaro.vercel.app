import buildlog from '../data/buildlog.json'
import notes from '../data/notes.json'
import site from '../data/site.json'
import { WARDROBE_OUTFITS } from '../hooks/useOutfit'
import type { ObjectId } from '../scene/views'
import { BookList } from './BookList'

type Props = {
  id: ObjectId
  bookId: string | null
  /** The outfit being worn, an id from src/data/outfits.json. */
  outfit: string
  onPickOutfit: (id: string) => void
}

/** The HTML behind each object. It works the same with the 3D off. */
export function SectionContent({ id, bookId, outfit, onPickOutfit }: Props) {
  switch (id) {
    case 'laptop':
      return (
        <p>
          <a href={site.website.url} target="_blank" rel="noreferrer">
            {site.website.name}
          </a>
        </p>
      )
    case 'bookshelf':
      return <BookList pickedId={bookId} />
    case 'sketchbook':
      return (
        <ul className="entries">
          {buildlog.map(({ id: key, date, title, text }) => (
            <li key={key}>
              <h3>{title}</h3>
              <p className="kind">{date}</p>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      )
    case 'wardrobe':
      return (
        // Picking an outfit changes the character's clothes. With the 3D off, the choice is kept
        // for the next time the room is shown.
        <ul className="outfits">
          {WARDROBE_OUTFITS.map(({ id: key, name, note }) => (
            <li key={key}>
              <button
                type="button"
                className="outfit-pick"
                aria-pressed={outfit === key}
                onClick={() => onPickOutfit(key)}
              >
                <strong>
                  {name}
                  {outfit === key && <span className="wearing">Wearing</span>}
                </strong>
                <span>{note}</span>
              </button>
            </li>
          ))}
        </ul>
      )
    case 'lamp':
      return null
    case 'bed':
    case 'guitar':
      return <p className="note">{notes[id]}</p>
  }
}
