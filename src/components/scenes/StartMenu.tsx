import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StartIcon } from './LaptopIcons'

type Props<Id extends string> = {
  apps: { id: Id; name: string; icon: ReactNode }[]
  onApp: (id: Id) => void
  onExit: () => void
}

/** The lamp in the corner of the menu bar, and the start menu that drops down from it. */
export function StartMenu<Id extends string>({ apps, onApp, onExit }: Props<Id>) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    list.current?.querySelector('button')?.focus({ preventScroll: true })
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return (
    <div
      ref={menu}
      className="start"
      // A click inside the website is not seen by this page, but it takes the focus away.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        // Escape closes only the menu. The next one leaves the laptop.
        event.stopPropagation()
        setOpen(false)
        button.current?.focus({ preventScroll: true })
      }}
    >
      <button ref={button} type="button" aria-label="Start menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <StartIcon />
      </button>
      {open && (
        <div className="start-menu">
          <ul ref={list}>
            {apps.map(({ id, name, icon }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onApp(id)
                  }}
                >
                  {icon}
                  {name}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="start-exit" onClick={onExit}>
            Leave the laptop
          </button>
        </div>
      )}
    </div>
  )
}
