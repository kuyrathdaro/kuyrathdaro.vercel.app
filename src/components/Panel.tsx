import { useEffect, useRef, type ReactNode } from 'react'

type Props = { title: string; onBack: () => void; children: ReactNode }

/** Shared frame for every section: a way back, a focused heading, then the content. */
export function Panel({ title, onBack, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <section aria-labelledby="panel-title">
      <button type="button" className="back" onClick={onBack}>
        Back to the room
      </button>
      <h2 id="panel-title" ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  )
}
