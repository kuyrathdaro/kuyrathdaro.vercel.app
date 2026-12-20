import { Instance, Instances } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, Color, Float32BufferAttribute, MeshBasicMaterial } from 'three'
import books from '../data/books.json'
import { applyNight, BOOKS_NIGHT } from './night'
import { SHELF } from './views'

type Props = {
  hovered: string | null
  still: boolean
  onSelect: (bookId: string) => void
  onHover: (id: string, over: boolean) => void
}

const HOVER_PULL = 0.004
const DEPTH = 0.145
const GAP = 0.002

const bookHoverId = (id: string) => `book:${id}`

/** Fills the lower board from the left, then the upper one. Sizes vary in a fixed pattern. */
const lowerCount = Math.min(Math.ceil(books.length * 0.6), SHELF.lower.capacity)

const placed = books.slice(0, lowerCount + SHELF.upper.capacity).reduce<
  { id: string; color: Color; position: [number, number, number]; scale: [number, number, number] }[]
>((list, book, index) => {
  const board = index < lowerCount ? SHELF.lower : SHELF.upper
  const thickness = 0.03 + 0.006 * ((index * 5) % 4)
  const height = 0.205 + 0.014 * ((index * 3) % 5)
  const previous = list.at(-1)
  const startsRow = !previous || index === lowerCount
  const left = startsRow ? board.startX : previous.position[0] + previous.scale[0] / 2 + GAP
  list.push({
    id: book.id,
    color: new Color(book.spine),
    position: [left + thickness / 2, board.y + height / 2, SHELF.frontZ - DEPTH / 2],
    scale: [thickness, height, DEPTH],
  })
  return list
}, [])

/** A unit box with darker sides, standing in for baked light. */
function makeBookGeometry() {
  const geometry = new BoxGeometry(1, 1, 1)
  // Face order in BoxGeometry: +x, -x, +y, -y, +z (spine), -z.
  const shade = [0.62, 0.62, 0.85, 0.4, 0.94, 0.4]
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

export function Books({ hovered, still, onSelect, onHover }: Props) {
  const geometry = useMemo(() => makeBookGeometry(), [])
  const material = useMemo(() => makeBookMaterial(), [])
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => invalidate(), [hovered, still, invalidate])

  return (
    <Instances
      geometry={geometry}
      material={material}
      limit={placed.length}
      range={placed.length}
      frustumCulled={false}
    >
      {placed.map(({ id, color, position: [x, y, z], scale }) => {
        const active = hovered === bookHoverId(id)
        return (
          <Instance
            key={id}
            color={active ? color.clone().lerp(new Color('white'), 0.25) : color}
            position={[x, y, active && !still ? z + HOVER_PULL : z]}
            scale={scale}
            onClick={(event) => {
              event.stopPropagation()
              onSelect(id)
            }}
            onPointerOver={(event) => {
              event.stopPropagation()
              onHover(bookHoverId(id), true)
            }}
            onPointerOut={() => onHover(bookHoverId(id), false)}
          />
        )
      })}
    </Instances>
  )
}
