import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Loader } from './components/Loader'
import { Panel } from './components/Panel'
import { SceneBoundary } from './components/SceneBoundary'
import { SectionContent } from './components/SectionContent'
import { WardrobeMenu } from './components/WardrobeMenu'
import site from './data/site.json'
import notes from './data/notes.json'
import { useComfort } from './hooks/useComfort'
import { useDayNight } from './hooks/useDayNight'
import { useOutfit } from './hooks/useOutfit'
import { useRoomLoad } from './hooks/useRoomLoad'
import { hasCloseView, type ObjectId, type ViewName } from './scene/views'

const Scene = lazy(() => import('./scene/Scene'))

/** A touch screen: tap to walk and a Use button, in place of the keys. */
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

const SECTIONS = site.sections as {
  id: ObjectId
  title: string
  summary: string
}[]

export default function App() {
  const { still, setStill, instant } = useComfort()
  const { night, setNight } = useDayNight()
  const { outfit, setOutfit } = useOutfit()
  const { status, progress, models, lowPower, markReady, fail, retry } = useRoomLoad()
  const showScene = status === 'loading' || status === 'ready'
  const [held, setHeld] = useState(false)
  // The panel and the camera are separate: the list opens a panel without moving the camera.
  const [openId, setOpenId] = useState<ObjectId | null>(null)
  const [view, setView] = useState<ViewName>('overview')
  const [bookId, setBookId] = useState<string | null>(null)
  // The outfit shown while browsing the wardrobe. It is kept only when the visitor wears it.
  const [trying, setTrying] = useState<string | null>(null)
  // Turning the lamp to day shows a short tip in place of the About note.
  const [tipAsked, setTipAsked] = useState(false)
  const showTip = openId === 'lamp' && tipAsked && !night
  const returnFocusTo = useRef<ObjectId | null>(null)
  const menu = useRef<HTMLElement>(null)

  const open = useCallback((id: ObjectId, book: string | null = null) => {
    setOpenId(id)
    setBookId(book)
    setTrying(null)
    setTipAsked(false)
  }, [])

  const goBack = useCallback(() => {
    setOpenId(null)
    setBookId(null)
    setTrying(null)
    setView('overview')
  }, [])

  // Using an object (E or Use next to it) opens its section; using it again closes it.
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

  // Walking away from an open card closes it, like leaving a menu in a game.
  const onWalk = useCallback(() => {
    if (openId) goBack()
  }, [openId, goBack])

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

  // In the 3D room the wardrobe is a game-style dressing room over the view, not a card.
  const dressing = showScene && openId === 'wardrobe'
  const section = dressing ? undefined : SECTIONS.find(({ id }) => id === openId)

  const nightButton = (
    <button type="button" aria-pressed={night} onClick={() => setNight(!night)}>
      Night: {night ? 'on' : 'off'}
    </button>
  )

  return (
    <div className="layout" data-scene={showScene} data-instant={instant} data-hud={dressing}>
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
                  outfit={trying ?? outfit}
                  lowPower={lowPower}
                  canWalk={!dressing}
                  touch={TOUCH}
                  onReady={markReady}
                  onUse={onSelect}
                  onWalk={onWalk}
                />
              </Suspense>
            </SceneBoundary>
          )}
          {showScene ? (
            <Loader
              progress={progress}
              done={status === 'ready'}
              instant={instant}
            />
          ) : (
            <img
              className="still-image"
              src={night ? '/room_fallback_night.webp' : '/room_fallback.webp'}
              alt={site.roomDescription}
            />
          )}
          {dressing && (
            <WardrobeMenu
              worn={outfit}
              trying={trying ?? outfit}
              onTry={setTrying}
              onWear={() => {
                if (trying) setOutfit(trying)
                goBack()
              }}
              onBack={goBack}
            />
          )}
        </div>
        {!showScene && (
          <div className="comfort">
            {status === 'failed' && <p role="status">The 3D room did not load.</p>}
            {status === 'failed' && (
              <button type="button" onClick={retry}>
                Try again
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
              <SectionContent
                id={section.id}
                bookId={bookId}
                outfit={outfit}
                onPickOutfit={setOutfit}
              />
            )}
          </Panel>
        ) : (
          <>
            <h1>{site.title}</h1>
            <p>{showScene ? (TOUCH ? site.touchHint : site.hint) : site.intro}</p>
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
