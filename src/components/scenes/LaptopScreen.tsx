import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Calculator } from './Calculator'
import { BrowserIcon, CalculatorIcon, CatIcon, NoteIcon, Wallpaper } from './LaptopIcons'
import { Notepad } from './Notepad'
import { SleepyCats } from './SleepyCats'
import { StartMenu } from './StartMenu'
import { Website } from './Website'

type AppId = 'browser' | 'notes' | 'calculator' | 'cats'

const APPS: { id: AppId; name: string; icon: ReactNode; page: ReactNode }[] = [
  { id: 'browser', name: 'Browser', icon: <BrowserIcon />, page: <Website /> },
  { id: 'notes', name: 'Notes', icon: <NoteIcon />, page: <Notepad /> },
  { id: 'calculator', name: 'Calculator', icon: <CalculatorIcon />, page: <Calculator /> },
  { id: 'cats', name: 'Sleepy Cats', icon: <CatIcon />, page: <SleepyCats /> },
]
const BROWSER = APPS[0]

/**
 * The laptop's desktop, laid exactly over the screen of the 3D laptop: a menu bar on top, one window
 * at a time, and a dock with every app.
 */
export function LaptopScreen({ onExit }: { onExit: () => void }) {
  const [app, setApp] = useState<AppId | null>(null)
  /** Put away in the dock: still open, but out of sight. */
  const [away, setAway] = useState(false)
  const [full, setFull] = useState(false)
  const dock = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const open = APPS.find(({ id }) => id === app)
  const shown = open && !away ? open : null

  useEffect(() => {
    if (!app || away) return
    // Notes and the calculator are ready to type in.
    const field = frame.current?.querySelector<HTMLElement>('textarea, [data-key="="]')
    ;(field ?? frame.current)?.focus({ preventScroll: true })
  }, [app, away])

  function show(id: AppId) {
    setApp(id)
    setAway(false)
  }

  /** Closes the window or puts it away. The keyboard goes to its app in the dock. */
  function leave(putAway: boolean) {
    dock.current?.querySelector<HTMLElement>(`[data-app="${app}"]`)?.focus({ preventScroll: true })
    setFull(false)
    if (putAway) setAway(true)
    else setApp(null)
  }

  return (
    <div className="laptop-screen">
      <div className="menu-bar">
        <StartMenu apps={APPS} onApp={show} onExit={onExit} />
        <strong>{shown?.name ?? 'Desktop'}</strong>
        <Clock />
      </div>
      <div className="desktop">
        <Wallpaper />
        <button type="button" className="desktop-icon" onClick={() => show('browser')}>
          <span className="app-icon" data-app="browser">
            {BROWSER.icon}
          </span>
          <span className="desktop-name">{BROWSER.name}</span>
        </button>
        <div className="dock" ref={dock} role="group" aria-label="Dock">
          {APPS.map(({ id, name, icon }) => (
            <button
              key={id}
              type="button"
              className="app-icon"
              data-app={id}
              data-open={app === id}
              title={name}
              aria-label={app === id ? `${name}, open` : name}
              onClick={() => show(id)}
            >
              {icon}
            </button>
          ))}
        </div>
        {open && (
          <section
            ref={frame}
            className="window"
            data-app={open.id}
            data-full={full}
            hidden={away}
            aria-label={open.name}
            tabIndex={-1}
          >
            <header className="window-bar">
              <div className="window-lights">
                <button type="button" data-light="close" aria-label={`Close ${open.name}`} onClick={() => leave(false)}>
                  <Light path="M5 5l6 6M11 5l-6 6" />
                </button>
                <button type="button" data-light="away" aria-label={`Put ${open.name} in the dock`} onClick={() => leave(true)}>
                  <Light path="M4.5 8h7" />
                </button>
                <button
                  type="button"
                  data-light="full"
                  aria-label={full ? 'Make the window smaller' : 'Make the window bigger'}
                  onClick={() => setFull(!full)}
                >
                  <Light path={full ? 'M4.5 8h7' : 'M8 4.5v7M4.5 8h7'} />
                </button>
              </div>
              <h2>{open.name}</h2>
            </header>
            <div className="window-page">{open.page}</div>
          </section>
        )}
      </div>
    </div>
  )
}

/** A round window button. Its sign shows when the pointer or the keyboard is on the buttons. */
function Light({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden focusable={false}>
      <circle cx="8" cy="8" r="7" />
      <path d={path} />
    </svg>
  )
}

/** The visitor's own time. It wakes up once a minute, when the minute changes. */
function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), 60_000 - (Date.now() % 60_000) + 50)
    return () => clearTimeout(timer)
  }, [now])

  return (
    <time className="clock" dateTime={now.toISOString()}>
      <span>{now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      <span>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
    </time>
  )
}
