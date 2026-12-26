import { useState } from 'react'
import site from '../../data/site.json'

const { name, url } = site.website
const ADDRESS = new URL(url).host

/**
 * A real website in the laptop's browser: Home, the address, and the site below. It is shown in a
 * sandbox: it can run and open links in a new tab, but never move or read this page.
 */
export function Website() {
  // Home loads the site again from its first page.
  const [visit, setVisit] = useState(0)
  /** The visit that has finished loading. */
  const [loaded, setLoaded] = useState(-1)

  return (
    <div className="website">
      <div className="website-bar">
        <button type="button" aria-label={`Home: ${ADDRESS}`} title="Home" onClick={() => setVisit(visit + 1)}>
          <svg viewBox="0 0 16 16" aria-hidden focusable={false}>
            <path d="M2 8l6-5.5L14 8M3.8 6.6v6.9h8.4V6.6" />
          </svg>
        </button>
        <span>{ADDRESS}</span>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${ADDRESS} in a new tab`}>
          New tab
        </a>
      </div>
      {loaded !== visit && (
        <p className="website-loading" role="status">
          Loading {ADDRESS}
        </p>
      )}
      <iframe
        key={visit}
        onLoad={() => setLoaded(visit)}
        src={url}
        title={`${name}: ${ADDRESS}`}
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      />
    </div>
  )
}
