import { OBJECTS, type ObjectId } from './views'

type Props = {
  id: ObjectId
  onSelect: (id: ObjectId) => void
  onHover: (id: string, over: boolean) => void
}

/** Never drawn. Gives each object a target that is easy to hit on a phone. */
export function Hotspot({ id, onSelect, onHover }: Props) {
  const { position, size } = OBJECTS[id]
  return (
    <mesh
      visible={false}
      position={[...position]}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(id)
      }}
      onPointerOver={(event) => {
        event.stopPropagation()
        onHover(id, true)
      }}
      onPointerOut={() => onHover(id, false)}
    >
      <boxGeometry args={[...size]} />
    </mesh>
  )
}
