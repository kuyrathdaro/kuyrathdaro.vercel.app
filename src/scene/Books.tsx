import { Instance, Instances } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, Color, Float32BufferAttribute, MeshBasicMaterial } from 'three'
import books from '../data/books.json'
import { applyNight, BOOKS_NIGHT } from './night'
import { SHELF } from './views'

const DEPTH = 0.145
const GAP = 0.002

/** Fills the lower board from the back end, then the upper one. Sizes vary in a fixed pattern. */
const lowerCount = Math.min(Math.ceil(books.length * 0.6), SHELF.lower.capacity)

const placed = books.slice(0, lowerCount + SHELF.upper.capacity).reduce<
  { id: string; color: Color; position: [number, number, number]; scale: [number, number, number] }[]
>((list, book, index) => {
  const board = index < lowerCount ? SHELF.lower : SHELF.upper
  const thickness = 0.03 + 0.006 * ((index * 5) % 4)
  const height = 0.205 + 0.014 * ((index * 3) % 5)
  const previous = list.at(-1)
  const startsRow = !previous || index === lowerCount
  const start = startsRow ? board.startZ : previous.position[2] + previous.scale[2] / 2 + GAP
  list.push({
    id: book.id,
    color: new Color(book.spine),
    position: [SHELF.frontX - 0.005 - DEPTH / 2, board.y + height / 2, start + thickness / 2],
    scale: [DEPTH, height, thickness],
  })
  return list
}, [])

/** A unit box with darker sides, standing in for baked light. */
function makeBookGeometry() {
  const geometry = new BoxGeometry(1, 1, 1)
  // Face order in BoxGeometry: +x (spine, facing into the room), -x, +y, -y, +z, -z.
  const shade = [0.94, 0.4, 0.85, 0.4, 0.62, 0.62]
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(shade.flatMap((value) => Array(12).fill(value)), 3),
  )
  return geometry
}

function makeBookMaterial() {
  const material = new MeshBasicMaterial({ vertexColors: true })
  applyNight(material, BOOKS_NIGHT)
  return material
}

/** The books on the shelf. They are used through the shelf (walk up and press E), not one by one. */
export function Books() {
  const geometry = useMemo(() => makeBookGeometry(), [])
  const material = useMemo(() => makeBookMaterial(), [])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  return (
    <Instances
      geometry={geometry}
      material={material}
      limit={placed.length}
      range={placed.length}
      frustumCulled={false}
    >
      {placed.map(({ id, color, position, scale }) => (
        <Instance key={id} color={color} position={position} scale={scale} />
      ))}
    </Instances>
  )
}
