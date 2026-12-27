import { useGLTF } from '@react-three/drei'
import { useFrame, type RootState } from '@react-three/fiber'
import { useRef } from 'react'
import { Plane, type Object3D } from 'three'
import { prepareGuitar } from '../components/scenes/pluck'
import chordSets from '../data/chords.json'
import type { FirstViewModels } from '../hooks/useRoomLoad'
import { DRACO_PATH } from './models'
import { characterMaterials, setOpacity } from './useOutfitFade'

type Props = {
  models: FirstViewModels
  /** The big cards are drawn too (WarmCards). The loading screen waits for both. */
  cardsReady: boolean
  /** Everything is ready and has been drawn once: the loading screen can go. */
  onDrawn: () => void
}

/** Room left in a frame for more small pieces, in milliseconds. */
const FRAME_MS = 8

/** Draws once with some hidden parts shown, then hides them again. */
function drawWith({ gl, scene, camera }: RootState, hidden: Object3D[]) {
  for (const object of hidden) object.visible = true
  gl.render(scene, camera)
  for (const object of hidden) object.visible = false
}

function hiddenIn(root: Object3D, wanted: (object: Object3D) => boolean) {
  const found: Object3D[] = []
  root.traverse((object) => {
    if (!object.visible && wanted(object)) found.push(object)
  })
  return found
}

/**
 * The slow first times, one piece at a time. The graphics card builds a program the first time
 * something is drawn in a new way, and the picture stands still until it is ready. So each way is
 * drawn once here, under the loading screen.
 */
function* prepare(state: RootState, room: Object3D, character: Object3D) {
  const materials = characterMaterials(character)
  yield

  // See-through, as while changing outfits and in close views.
  setOpacity(materials, 0.5)
  drawWith(state, hiddenIn(character, ({ name }) => name.startsWith('outfit_')))
  setOpacity(materials, 1)
  yield

  // Cut off at the blanket with closed eyes, as while sleeping.
  for (const material of materials) material.clippingPlanes = [new Plane()]
  drawWith(state, [
    ...hiddenIn(character, ({ name }) => !name.startsWith('outfit_')),
    ...hiddenIn(room, ({ name }) => name.startsWith('sleep_cover')),
  ])
  for (const material of materials) material.clippingPlanes = null
  yield

  yield* prepareGuitar(chordSets.flatMap(({ chords }) => chords.map(({ frets }) => frets)))
}

/** Sits beside the first-view models, so it starts once they are all being drawn. */
export function WarmUp({ models, cardsReady, onDrawn }: Props) {
  const room = useGLTF(models.room, DRACO_PATH).scene
  const character = useGLTF(models.character, DRACO_PATH).scene
  const work = useRef<Generator | null>(null)
  const prepared = useRef(false)
  const announced = useRef(false)

  useFrame((state) => {
    if (announced.current) return
    work.current ??= prepare(state, room, character)
    const end = performance.now() + FRAME_MS
    while (!prepared.current && performance.now() < end) prepared.current = Boolean(work.current.next().done)
    if (prepared.current && cardsReady) {
      announced.current = true
      onDrawn()
    } else state.invalidate()
  })
  return null
}
