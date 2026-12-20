import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Loader } from './components/Loader'
import { Panel } from './components/Panel'
import { SceneBoundary } from './components/SceneBoundary'
import { SectionContent } from './components/SectionContent'
import site from './data/site.json'
import notes from './data/notes.json'
import { useComfort } from './hooks/useComfort'
import { useDayNight } from './hooks/useDayNight'
import { useRoomLoad } from './hooks/useRoomLoad'
import { hasCloseView, type ObjectId, type ViewName } from './scene/views'

const Scene = lazy(() => import('./scene/Scene'))

const SECTIONS = site.sections as {
  id: ObjectId
  title: string
  summary: string
}[]

export default function App() {
  const { still, setStill, instant } = useComfort()
  const { night, setNight } = useDayNight()
  const { status, progress, models, lowPower, markReady, fail, skip, retry } = useRoomLoad()
  const showScene = status === 'loading' || status === 'ready'
  const [held, setHeld] = useState(false)
  // The panel and the camera are separate: the list opens a panel without moving the camera.
  const [openId, setOpenId] = useState<ObjectId | null>(null)
  const [view, setView] = useState<ViewName>('overview')
  const [bookId, setBookId] = useState<string | null>(null)
  // Turning the lamp to day shows a short tip in place of the About note.
  const [tipAsked, setTipAsked] = useState(false)
  const showTip = openId === 'lamp' && tipAsked && !night
  const returnFocusTo = useRef<ObjectId | null>(null)
  const menu = useRef<HTMLElement>(null)

  const open = useCallback((id: ObjectId, book: string | null = null) => {
    setOpenId(id)
    setBookId(book)
    setTipAsked(false)
  }, [])

  const goBack = useCallback(() => {
    setOpenId(null)
    setBookId(null)
    setView('overview')
  }, [])

  // The first click opens the section and moves closer. Clicking the same thing again goes back.
  const onSelect = useCallback(
    (id: ObjectId, book?: string) => {
      // The lamp is a switch, so a second click turns it back instead of closing the panel.
      if (id === 'lamp') {
        open(id)
        setTipAsked(night)
        setNight(!night)
        return
      }
      const another = book !== undefined && book !== bookId
      const alreadyThere = hasCloseView(id) ? view === id : openId === id
      if (alreadyThere && !another) {
        goBack()
        return
      }
      open(id, book)
      if (hasCloseView(id)) setView(id)
    },
    [view, openId, bookId, night, setNight, open, goBack],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (openId || view !== 'overview')) goBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openId, view, goBack])

  useEffect(() => {
    if (openId || !returnFocusTo.current) return
    const selector = `[data-section="${returnFocusTo.current}"]`
    menu.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
    returnFocusTo.current = null
  }, [openId])

  function leaveRoom() {
    goBack()
    skip()
  }

  const section = SECTIONS.find(({ id }) => id === openId)

  const nightButton = (
    <button type="button" aria-pressed={night} onClick={() => setNight(!night)}>
      Night: {night ? 'on' : 'off'}
    </button>
  )

  return (
    <div className="layout" data-scene={showScene} data-instant={instant}>
      <a className="skip" href="#content" onClick={leaveRoom}>
        Skip 3D
      </a>

      <div className="stage">
        <div className="view">
          {showScene && models && (
            <SceneBoundary onError={fail}>
              <Suspense fallback={null}>
                <Scene
                  models={models}
                  view={view}
                  instant={instant}
                  held={held}
                  night={night}
                  active={openId}
                  lowPower={lowPower}
                  onReady={markReady}
                  onSelect={onSelect}
                />
              </Suspense>
            </SceneBoundary>
          )}
          {showScene ? (
            <Loader
              progress={progress}
              done={status === 'ready'}
              instant={instant}
              onSkip={leaveRoom}
            />
          ) : (
            <img
              className="still-image"
              src={night ? '/room_fallback_night.webp' : '/room_fallback.webp'}
              alt={site.roomDescription}
            />
          )}
        </div>
        {!showScene && (
          <div className="comfort">
            {status === 'failed' && <p role="status">The 3D room did not load.</p>}
            {(status === 'skipped' || status === 'failed') && (
              <button type="button" onClick={retry}>
                {status === 'failed' ? 'Try again' : 'Show the 3D room'}
              </button>
            )}
            {nightButton}
          </div>
        )}
        {showScene && (
          <div className="comfort" role="group" aria-label="Room settings">
            {nightButton}
            <button type="button" aria-pressed={still} onClick={() => setStill(!still)}>
              Still mode: {still ? 'on' : 'off'}
            </button>
            <button type="button" aria-pressed={held} onClick={() => setHeld(!held)}>
              {held ? 'Allow camera moves' : 'Stop the camera'}
            </button>
          </div>
        )}
      </div>

      <main id="content" tabIndex={-1} data-open={Boolean(section)}>
        {section ? (
          <Panel
            key={`${section.id}-${showTip}`}
            title={showTip ? notes.lampTip.title : section.title}
            onBack={goBack}
          >
            {showTip ? (
              <p className="note">{notes.lampTip.text}</p>
            ) : (
              <SectionContent id={section.id} bookId={bookId} />
            )}
          </Panel>
        ) : (
          <>
            <h1>{site.title}</h1>
            <p>{showScene ? site.hint : site.intro}</p>
            {/* Beside the 3D room this list stays out of sight until a keyboard reaches it. */}
            <nav aria-label="Sections" ref={menu}>
              {SECTIONS.map(({ id, title, summary }) => (
                <button
                  key={id}
                  type="button"
                  className="section-link"
                  data-section={id}
                  onClick={() => {
                    returnFocusTo.current = id
                    open(id)
                  }}
                >
                  <strong>{title}</strong>
                  <span>{summary}</span>
                </button>
              ))}
            </nav>
          </>
        )}
      </main>
    </div>
  )
}
