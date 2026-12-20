import experiments from '../data/experiments.json'

type Experiment = {
  id: string
  title: string
  kind: string
  note: string
  image: { src: string; alt: string } | null
}

export function Experiments() {
  return (
    <ul className="entries">
      {(experiments as Experiment[]).map(({ id, title, kind, note, image }) => (
        <li key={id}>
          {image ? (
            <img src={image.src} alt={image.alt} loading="lazy" />
          ) : (
            <div className="image-placeholder">Placeholder image</div>
          )}
          <h3>{title}</h3>
          <p className="kind">{kind}</p>
          <p>{note}</p>
        </li>
      ))}
    </ul>
  )
}
