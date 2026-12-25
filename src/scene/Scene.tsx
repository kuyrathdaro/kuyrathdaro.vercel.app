import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import site from '../data/site.json'
import type { FirstViewModels } from '../hooks/useRoomLoad'
import { Books } from './Books'
import { CameraRig } from './CameraRig'
import { Character } from './Character'
import { headingToward } from './interact'
import { NightFade } from './NightFade'
import { Room } from './Room'
import { useOnScreen } from './useOnScreen'
import { CAMERA_FOV, CAMERA_PITCH, CHAIR_SPOT, CHARACTER, DRESSING_SPOT, GUITAR_SPOT, isCut, OBJECTS, OVERVIEW, UNSEEN, WARDROBE_SPOT, type ObjectId, type SpotId, type ViewName } from './views'
import { Walker, type Direction } from './walker'

type Props = {
  models: FirstViewModels
  /** Still mode or reduced motion: camera cuts, no walk cycle, and steps instead of walking. */
  instant: boolean
  held: boolean
  night: boolean
  /** The open section, or null. */
  active: ObjectId | null
  /** The outfit the character wears, an id from src/data/outfits.json. */
  outfit: string
  lowPower: boolean
  /** Touch screen: tap the floor to walk, and a Use button in place of the E key. */
  touch: boolean
  onReady: () => void
  /** The character uses an object (E or Use next to it). */
  onUse: (id: ObjectId) => void
  /** The character starts walking: what they were about to use is left. */
  onWalk: () => void
  /** The object whose own scene is on screen, once the camera is there. Null in the room. */
  onScene: (id: ObjectId | null) => void
}

/** In the dressing room, a look at the open wardrobe before the character turns to the visitor. */
const GLANCE_MS = 500
/** Half of the fade that hides a cut. Matches .curtain in index.css. */
const CURTAIN_MS = 400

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
  instant,
  held,
  night,
  active,
  outfit,
  lowPower,
  touch,
  onReady,
  onUse,
  onWalk,
  onScene,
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

  // The wardrobe, like a game: the character walks up to it and opens both doors by hand, then the
  // scene changes to the dressing room (see below).
  const [spot, setSpot] = useState<SpotId | null>(null)
  useEffect(() => {
    if (active !== 'wardrobe') return
    if (instant) walker.cutTo(WARDROBE_SPOT, WARDROBE_SPOT.facing)
    else walker.walkTo(WARDROBE_SPOT, WARDROBE_SPOT.facing)
    invalidateRef.current()
  }, [active, instant, walker])

  // The laptop: the character walks to the side of the chair, the chair swivels out, they
  // sit down, and it swivels back to the desk. Closing the card or walking away stands them up again beside it.
  const seated = active === 'laptop' && spot === 'laptop'
  useEffect(() => {
    if (active !== 'laptop') return
    if (instant) walker.cutTo(CHAIR_SPOT, CHAIR_SPOT.facing)
    else walker.walkTo(CHAIR_SPOT, CHAIR_SPOT.facing)
    invalidateRef.current()
  }, [active, instant, walker])

  // The guitar: the character walks to the stand, takes it, and turns round with it to play.
  // Exit or walking away puts it back first.
  const playing = active === 'guitar' && spot === 'guitar'
  useEffect(() => {
    if (active !== 'guitar') return
    if (instant) walker.cutTo(GUITAR_SPOT, GUITAR_SPOT.facing)
    else walker.walkTo(GUITAR_SPOT, GUITAR_SPOT.facing)
    invalidateRef.current()
  }, [active, instant, walker])

  // Every object has its own scene. The camera goes there once the character is in place: at the
  // laptop when they sit, at the guitar when they hold it, at the wardrobe when they have
  // opened it, else at once.
  const [settled, setSettled] = useState<SpotId | null>(null)
  const [shown, setShown] = useState<ViewName>('overview')
  const [at, setAt] = useState<ViewName | null>('overview')
  const ready = active === 'laptop' || active === 'guitar' || active === 'wardrobe' ? settled === active : true
  const goal: ViewName = active && ready && 'view' in OBJECTS[active] ? active : 'overview'
  // A move that would turn the camera is a cut behind a short fade to dark.
  const curtain = goal !== shown && isCut(shown, goal) && !instant
  useEffect(() => {
    if (goal === shown) return
    const timer = setTimeout(() => setShown(goal), curtain ? CURTAIN_MS : 0)
    return () => clearTimeout(timer)
  }, [goal, shown, curtain])
  const asleep = shown === 'bed'

  // The dressing room: behind the curtain the character steps beside the open wardrobe. Once the
  // view is clear they turn from it to the visitor. Leaving closes the doors.
  useEffect(() => {
    if (shown !== 'wardrobe') return
    walker.place(DRESSING_SPOT, DRESSING_SPOT.facing)
    invalidateRef.current()
    return () => {
      walker.place(WARDROBE_SPOT, WARDROBE_SPOT.facingRoom)
      invalidateRef.current()
    }
  }, [shown, walker])
  const dressing = active === 'wardrobe' && shown === 'wardrobe'
  const doorsOpen = active === 'wardrobe' && settled === 'wardrobe'
  const opening = active === 'wardrobe' && spot === 'wardrobe'
  const [posing, setPosing] = useState(false)
  useEffect(() => {
    if (!dressing) return
    const pose = setTimeout(() => setPosing(true), instant ? 0 : CURTAIN_MS + GLANCE_MS)
    return () => {
      clearTimeout(pose)
      setPosing(false)
    }
  }, [dressing, instant])
  const inScene = active !== null && shown === active && at === active ? active : null
  useEffect(() => onScene(inScene), [inScene, onScene])
  const canWalk = !inScene && !curtain && !asleep && shown !== 'wardrobe'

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
    <div
      ref={wrapper}
      className="scene"
      data-moving={moving}
          >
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
        onCreated={({ gl, invalidate }) => {
          // Only the sleeping character uses it, to stay under the blanket.
          gl.localClippingEnabled = true
          invalidateRef.current = invalidate
        }}
      >
        <CameraRig
          view={shown}
          instant={instant}
          held={held}
          onMovingChange={setMoving}
          onArrive={setAt}
          onSlow={() => setSlow(true)}
        />
        <NightFade night={night} instant={instant} />
        <Suspense fallback={null}>
          <Room url={models.room} hovered={active === 'guitar' || active === 'wardrobe' ? null : reach} wardrobeOpen={doorsOpen} asleep={asleep} instant={instant} />
          <Character
            url={models.character}
            active={posing ? null : active}
            outfit={outfit}
            instant={instant}
            waves={waves}
            walker={walker}
            onReach={setReach}
            onSpot={setSpot}
            seated={seated}
            playing={playing}
            opening={opening}
            opened={doorsOpen}
            onSettled={setSettled}
            asleep={asleep}
            unseen={UNSEEN.includes(shown)}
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
      <div className="curtain" data-closed={curtain} />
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
