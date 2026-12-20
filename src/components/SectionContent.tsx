import buildlog from '../data/buildlog.json'
import contact from '../data/contact.json'
import currently from '../data/currently.json'
import notes from '../data/notes.json'
import outfits from '../data/outfits.json'
import type { ObjectId } from '../scene/views'
import { BookList } from './BookList'
import { Experiments } from './Experiments'

/** The HTML behind each object. It works the same with the 3D off. */
export function SectionContent({ id, bookId }: { id: ObjectId; bookId: string | null }) {
  switch (id) {
    case 'laptop':
      return <Experiments />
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
    case 'currently':
      return (
        <dl className="currently">
          {currently.map(({ label, text }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )
    case 'wardrobe':
      return (
        <ul className="entries">
          {outfits.map(({ id: key, name, note }) => (
            <li key={key}>
              <h3>{name}</h3>
              <p>{note}</p>
            </li>
          ))}
        </ul>
      )
    case 'contact':
      return (
        <div className="note">
          <p>{contact.text}</p>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
        </div>
      )
    case 'lamp':
      return (
        <dl className="currently">
          {notes.about.map(({ label, text }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )
    case 'bed':
    case 'guitar':
      return <p className="note">{notes[id]}</p>
  }
}
