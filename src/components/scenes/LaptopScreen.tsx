import notes from '../../data/notes.json'
import { Experiments } from '../Experiments'

export type LaptopTab = 'experiments' | 'about'

const TABS: { id: LaptopTab; name: string }[] = [
  { id: 'experiments', name: 'Experiments' },
  { id: 'about', name: 'About' },
]

/** What is on the laptop: laid exactly over the screen of the 3D laptop. */
export function LaptopScreen({ tab, onTab }: { tab: LaptopTab; onTab: (tab: LaptopTab) => void }) {
  return (
    <div className="laptop-screen">
      <div className="laptop-tabs" role="tablist" aria-label="Laptop">
        {TABS.map(({ id, name }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
            {name}
          </button>
        ))}
      </div>
      <div className="laptop-page" role="tabpanel" tabIndex={0} aria-label={tab}>
        {tab === 'experiments' ? (
          <Experiments />
        ) : (
          <dl className="currently">
            {notes.about.map(({ label, text }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  )
}
