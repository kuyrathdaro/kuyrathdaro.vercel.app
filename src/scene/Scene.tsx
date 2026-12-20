import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import site from '../data/site.json'
import type { FirstViewModels } from '../hooks/useRoomLoad'
import { Books } from './Books'
import { CameraRig } from './CameraRig'
import { Character } from './Character'
import { Hotspot } from './Hotspot'
import { NightFade } from './NightFade'
import { Room } from './Room'
import { useOnScreen } from './useOnScreen'
import { CAMERA_FOV, CAMERA_PITCH, OBJECT_IDS, OVERVIEW, type ObjectId, type ViewName } from './views'

type Props = {
  models: FirstViewModels
  view: ViewName
  /** Still mode or reduced motion: camera cuts, and nothing moves on hover. */
  instant: boolean
  held: boolean
  night: boolean
  /** The open section, or null. */
  active: ObjectId | null
  lowPower: boolean
  onReady: () => void
  onSelect: (id: ObjectId, bookId?: string) => void
}

/** What a click would do, shown while the pointer is over something. */
function hoverLabel(hovered: string | null) {
  if (!hovered) return null
  if (hovered === 'character') return site.greet
  const id = hovered.startsWith('book:') ? 'bookshelf' : hovered
  return site.sections.find((section) => section.id === id)?.action ?? null
}

/** Sits beside the first-view models, so its first frame means they are all being drawn. */
function FirstFrame({ onDrawn }: { onDrawn: () => void }) {
  const announced = useRef(false)
  useFrame(() => {
    if (announced.current) return
    announced.current = true
    onDrawn()
  })
  return null
}

export default function Scene({
  models,
  view,
  instant,
  held,
  night,
  active,
  lowPower,
  onReady,
  onSelect,
}: Props) {
  const wrapper = useRef<HTMLDivElement>(null)
  const onScreen = useOnScreen(wrapper)
  const [moving, setMoving] = useState(false)
  const [slow, setSlow] = useState(false)
  const [roomReady, setRoomReady] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)

  const handleReady = useCallback(() => {
    setRoomReady(true)
    onReady()
  }, [onReady])

  // A late "out" from the object behind must not clear the one now under the pointer.
  const handleHover = useCallback((id: string, over: boolean) => {
    setHovered((current) => (over ? id : current === id ? null : current))
  }, [])

  useEffect(() => {
    if (!hovered) return
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered])

  const label = hoverLabel(hovered)

  return (
    <div ref={wrapper} className="scene" data-moving={moving}>
      <Canvas
        flat
        shadows={false}
        frameloop={onScreen || !roomReady ? 'demand' : 'never'}
        dpr={lowPower || slow ? 1 : [1, 1.5]}
        camera={{
          position: [...OVERVIEW],
          rotation: [CAMERA_PITCH, 0, 0],
          fov: CAMERA_FOV,
          near: 0.05,
          far: 10,
        }}
      >
        <CameraRig
          view={view}
          instant={instant}
          held={held}
          onMovingChange={setMoving}
          onSlow={() => setSlow(true)}
        />
        <NightFade night={night} instant={instant} />
        <Suspense fallback={null}>
          <Room
            url={models.room}
            hovered={hovered}
            wardrobeOpen={active === 'wardrobe'}
            instant={instant}
          />
          <Character
            url={models.character}
            active={active}
            instant={instant}
            onHover={handleHover}
          />
          <Books
            hovered={hovered}
            still={instant}
            onSelect={(bookId) => onSelect('bookshelf', bookId)}
            onHover={handleHover}
          />
          {OBJECT_IDS.map((id) => (
            <Hotspot key={id} id={id} onSelect={onSelect} onHover={handleHover} />
          ))}
          <FirstFrame onDrawn={handleReady} />
        </Suspense>
      </Canvas>
      {label && (
        <p className="hover-label" aria-hidden="true">
          {label}
        </p>
      )}
    </div>
  )
}
