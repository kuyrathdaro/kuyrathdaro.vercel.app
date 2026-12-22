import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Loader } from './components/Loader'
import { Panel } from './components/Panel'
import { SceneBoundary } from './components/SceneBoundary'
import { GuitarStrings } from './components/scenes/GuitarStrings'
import { LaptopScreen, type LaptopTab } from './components/scenes/LaptopScreen'
import { Notebook } from './components/scenes/Notebook'
import { ObjectScene } from './components/scenes/ObjectScene'
import { ShelfWall } from './components/scenes/ShelfWall'
import { SectionContent } from './components/SectionContent'
import { WardrobeMenu } from './components/WardrobeMenu'
import site from './data/site.json'
import { useComfort } from './hooks/useComfort'
import { useDayNight } from './hooks/useDayNight'
import { useOutfit } from './hooks/useOutfit'
import { useRoomLoad } from './hooks/useRoomLoad'
import type { ObjectId } from './scene/views'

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
  /** What the character uses, or the section open on the plain page. */
  const [openId, setOpenId] = useState<ObjectId | null>(null)
  /** The object whose own scene is on screen, once the camera is there. */
  const [sceneId, setSceneId] = useState<ObjectId | null>(null)
  const [laptopTab, setLaptopTab] = useState<LaptopTab>('experiments')
  // The outfit shown while browsing the wardrobe. It is kept only when the visitor wears it.
  const [trying, setTrying] = useState<string | null>(null)
  // The controls hint is shown until the first move.
  const [moved, setMoved] = useState(false)
  const returnFocusTo = useRef<ObjectId | null>(null)
  const menu = useRef<HTMLElement>(null)

  const goBack = useCallback(() => {
    setOpenId(null)
    setTrying(null)
  }, [])

  // Using an object (E or Use next to it) goes to its scene; using it again on the way turns back.
  const onSelect = useCallback(
    (id: ObjectId) => {
      setMoved(true)
      if (id === 'lamp') {
        setNight(!night)
        return
      }
      if (id === 'laptop') setLaptopTab('experiments')
      setTrying(null)
      setOpenId(openId === id ? null : id)
    },
    [openId, night, setNight],
  )

  const onWalk = useCallback(() => {
    setMoved(true)
    goBack()
  }, [goBack])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && openId) goBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openId, goBack])

  useEffect(() => {
    if (openId || sceneId || !returnFocusTo.current) return
    const selector = `[data-section="${returnFocusTo.current}"]`
    menu.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
    returnFocusTo.current = null
  }, [openId, sceneId])

  // Without the 3D room, a section opens on the page. In the room it is a scene of its own.
  const section = showScene ? undefined : SECTIONS.find(({ id }) => id === openId)
  const inScene = showScene ? sceneId : null

  const nightButton = (
    <button type="button" aria-pressed={night} onClick={() => setNight(!night)}>
      Night: {night ? 'on' : 'off'}
    </button>
  )

  return (
    <div className="layout" data-scene={showScene} data-instant={instant} data-in-scene={inScene !== null}>
      <div className="stage">
        <div className="view">
          {showScene && models && (
            <SceneBoundary onError={fail}>
              <Suspense fallback={null}>
                <Scene
                  models={models}
                  instant={instant}
                  held={held}
                  night={night}
                  active={openId}
                  outfit={trying ?? outfit}
                  lowPower={lowPower}
                  touch={TOUCH}
                  onReady={markReady}
                  onUse={onSelect}
                  onWalk={onWalk}
                  onScene={setSceneId}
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
          {inScene === 'wardrobe' && (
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
          {inScene === 'laptop' && (
            <ObjectScene id="laptop" label="Laptop" onExit={goBack}>
              <LaptopScreen tab={laptopTab} onTab={setLaptopTab} />
            </ObjectScene>
          )}
          {inScene === 'sketchbook' && (
            <ObjectScene id="sketchbook" label="Sketchbook" onExit={goBack}>
              <Notebook />
            </ObjectScene>
          )}
          {(inScene === 'bookshelf' || inScene === 'currently') && (
            <ObjectScene id="bookshelf" label="Bookshelf" onExit={goBack}>
              <ShelfWall />
            </ObjectScene>
          )}
          {inScene === 'guitar' && (
            <ObjectScene id="guitar" label="Guitar" onExit={goBack}>
              <GuitarStrings />
            </ObjectScene>
          )}
          {inScene === 'bed' && (
            <ObjectScene id="bed" label="Asleep in the bed" exitLabel="Wake up" onExit={goBack} />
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

      {showScene && (
        <header className="name-tag">
          <h1>{site.title}</h1>
          <p data-hidden={moved || openId !== null}>{TOUCH ? site.touchHint : site.hint}</p>
        </header>
      )}

      <main id="content" tabIndex={-1} data-open={Boolean(section)}>
        {section ? (
          <Panel
            key={section.id}
            title={section.title}
            onBack={goBack}
          >
            <SectionContent id={section.id} bookId={null} outfit={outfit} onPickOutfit={setOutfit} />
          </Panel>
        ) : (
          <>
            {!showScene && (
              <>
                <h1>{site.title}</h1>
                <p>{site.intro}</p>
              </>
            )}
            {/* Over the 3D room this list stays out of sight until a keyboard reaches it. */}
            <nav aria-label="Sections" ref={menu}>
              {SECTIONS.map(({ id, title, summary }) => (
                <button
                  key={id}
                  type="button"
                  className="section-link"
                  data-section={id}
                  onClick={() => {
                    returnFocusTo.current = id
                    // About lives on the laptop, because the lamp itself is only a switch.
                    setLaptopTab(id === 'lamp' ? 'about' : 'experiments')
                    setOpenId(showScene && id === 'lamp' ? 'laptop' : id)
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
