import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import site from '../data/site.json'
import type { FirstViewModels } from '../hooks/useRoomLoad'
import { Books } from './Books'
import { CameraRig } from './CameraRig'
import { Character } from './Character'
import { headingToward } from './interact'
import { NightFade } from './NightFade'
import { DOOR_SECONDS, Room } from './Room'
import { useOnScreen } from './useOnScreen'
import { CAMERA_FOV, CAMERA_PITCH, CHARACTER, OVERVIEW, WARDROBE_SPOT, type ObjectId, type ViewName } from './views'
import { Walker, type Direction } from './walker'

type Props = {
  models: FirstViewModels
  view: ViewName
  /** Still mode or reduced motion: camera cuts, no walk cycle, and steps instead of walking. */
  instant: boolean
  held: boolean
  night: boolean
  /** The open section, or null. */
  active: ObjectId | null
  /** The outfit the character wears, an id from src/data/outfits.json. */
  outfit: string
  lowPower: boolean
  /** False while a menu over the room (the dressing room) takes the keys. */
  canWalk: boolean
  /** Touch screen: tap the floor to walk, and a Use button in place of the E key. */
  touch: boolean
  onReady: () => void
  /** The character uses an object (E or Use next to it). */
  onUse: (id: ObjectId) => void
  /** The character starts walking: an open card closes. */
  onWalk: () => void
}

/** Movement keys and the way they walk: x to the right, z toward the camera. */
const KEYS: Record<string, Direction> = {
  ArrowUp: { x: 0, z: -1 },
  KeyW: { x: 0, z: -1 },
  ArrowDown: { x: 0, z: 1 },
  KeyS: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 },
  KeyA: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
  KeyD: { x: 1, z: 0 },
}

/** Keys belong to a text field or an open menu while one has focus. */
function typing(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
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
  outfit,
  lowPower,
  canWalk,
  touch,
  onReady,
  onUse,
  onWalk,
}: Props) {
  const wrapper = useRef<HTMLDivElement>(null)
  const onScreen = useOnScreen(wrapper)
  const [moving, setMoving] = useState(false)
  const [slow, setSlow] = useState(false)
  const [roomReady, setRoomReady] = useState(false)
  const [reach, setReach] = useState<ObjectId | null>(null)
  const [waves, setWaves] = useState(0)
  const [walker] = useState(() => new Walker({ x: CHARACTER.position[0], z: CHARACTER.position[2] }, CHARACTER.facing))
  const invalidateRef = useRef<() => void>(() => {})
  const pointerType = useRef('mouse')

  const handleReady = useCallback(() => {
    setRoomReady(true)
    onReady()
  }, [onReady])

  // Using an object: turn to face it, then open what it does. The card opens at once.
  const use = useCallback(
    (id: ObjectId | null) => {
      if (!id) {
        setWaves((count) => count + 1)
        return
      }
      const facing = headingToward(id, walker.x, walker.z)
      walker.face(facing, instant)
      invalidateRef.current()
      onUse(id)
    },
    [walker, instant, onUse],
  )

  // The wardrobe, like a game: the character walks to the middle of it facing the doors, the
  // doors open once they are there, then the character turns to the camera to show the outfit.
  const [atWardrobe, setAtWardrobe] = useState(false)
  const doorsOpen = active === 'wardrobe' && atWardrobe
  useEffect(() => {
    if (active !== 'wardrobe') return
    const spot = { x: WARDROBE_SPOT.x, z: WARDROBE_SPOT.z }
    if (instant) walker.cutTo(spot, WARDROBE_SPOT.facingWardrobe)
    else walker.walkTo(spot, WARDROBE_SPOT.facingWardrobe)
    invalidateRef.current()
  }, [active, instant, walker])
  useEffect(() => {
    if (!doorsOpen) return
    const turn = () => {
      walker.face(WARDROBE_SPOT.facingCamera, instant)
      invalidateRef.current()
    }
    if (instant) {
      turn()
      return
    }
    const timer = setTimeout(turn, DOOR_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [doorsOpen, instant, walker])

  // The key handler reads these, so it stays put (and keeps held keys) while they change.
  const latest = useRef({ use, reach, onWalk, instant })
  useEffect(() => {
    latest.current = { use, reach, onWalk, instant }
  })

  // Keys: WASD or arrows walk, E uses what is in reach. Never while a text field or a menu
  // over the room has the keys, and never scrolling the page.
  useEffect(() => {
    walker.setKeys({ x: 0, z: 0 })
    if (!canWalk) return
    const held = new Set<string>()
    const updateKeys = () => {
      let x = 0
      let z = 0
      for (const code of held) {
        x += KEYS[code].x
        z += KEYS[code].z
      }
      walker.setKeys({ x: Math.sign(x), z: Math.sign(z) })
      invalidateRef.current()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (typing(event.target) || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.code === 'KeyE') {
        event.preventDefault()
        if (!event.repeat) latest.current.use(latest.current.reach)
        return
      }
      const direction = KEYS[event.code]
      if (!direction) return
      event.preventDefault()
      if (event.repeat) return
      latest.current.onWalk()
      if (latest.current.instant) {
        walker.stepOnce(direction)
        invalidateRef.current()
        return
      }
      held.add(event.code)
      updateKeys()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (!held.delete(event.code)) return
      updateKeys()
    }
    const release = () => {
      held.clear()
      updateKeys()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
      walker.setKeys({ x: 0, z: 0 })
    }
  }, [canWalk, walker])

  // Touch: a tap on the floor walks there, around the furniture. A mouse click does nothing.
  const onFloorTap = (event: ThreeEvent<MouseEvent>) => {
    if (!canWalk || pointerType.current === 'mouse') return
    event.stopPropagation()
    const target = { x: event.point.x, z: event.point.z }
    onWalk()
    if (instant) walker.cutTo(target)
    else walker.walkTo(target)
    invalidateRef.current()
  }

  const action = reach ? site.sections.find((section) => section.id === reach)?.action : null
  const showPrompt = canWalk && Boolean(action) && active !== reach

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
        onCreated={({ invalidate }) => {
          invalidateRef.current = invalidate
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
          <Room url={models.room} hovered={reach} wardrobeOpen={doorsOpen} instant={instant} />
          <Character
            url={models.character}
            active={active}
            outfit={outfit}
            instant={instant}
            waves={waves}
            walker={walker}
            onReach={setReach}
            onWardrobeSpot={setAtWardrobe}
          />
          <Books />
          {/* Never drawn. The floor, for taps on a touch screen. */}
          <mesh
            visible={false}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0, -0.6]}
            onPointerDown={(event) => {
              pointerType.current = event.pointerType
            }}
            onClick={onFloorTap}
          >
            <planeGeometry args={[4, 2.6]} />
          </mesh>
          <FirstFrame onDrawn={handleReady} />
        </Suspense>
      </Canvas>
      {showPrompt &&
        (touch ? (
          <button type="button" className="use-prompt" onClick={() => use(reach)}>
            Use: {action}
          </button>
        ) : (
          <p className="use-prompt" aria-live="polite">
            <kbd>E</kbd> {action}
          </p>
        ))}
    </div>
  )
}
