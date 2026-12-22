import buildlog from '../../data/buildlog.json'

/** The sketchbook, open on its pages: the build log. */
export function Notebook() {
  return (
    <div className="notebook" tabIndex={0} role="group" aria-label="Pages">
      {buildlog.map(({ id, date, title, text }) => (
        <article key={id}>
          <p className="kind">{date}</p>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>
      ))}
    </div>
  )
}
