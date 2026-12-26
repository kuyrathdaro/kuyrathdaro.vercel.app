import { useState } from 'react'

/** Kept while the page is open, so the text is still there after leaving the laptop. Never saved. */
let written = ''

export function Notepad() {
  const [text, setText] = useState(written)

  return (
    <div className="notepad">
      <textarea
        aria-label="Note"
        placeholder="Write something…"
        spellCheck={false}
        value={text}
        onChange={(event) => {
          written = event.target.value
          setText(written)
        }}
      />
      <p>Only you can see this. It is gone when you close the page.</p>
    </div>
  )
}
