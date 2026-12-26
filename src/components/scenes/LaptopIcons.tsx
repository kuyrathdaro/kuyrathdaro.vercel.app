/** Icons of the laptop's desktop, drawn for this site. They only decorate: the name is next to them. */
const COMMON = { viewBox: '0 0 48 48', 'aria-hidden': true, focusable: false } as const

export function BrowserIcon() {
  return (
    <svg {...COMMON}>
      <circle cx="24" cy="24" r="20" fill="#3f8fd2" />
      <path d="M8 15c5-7 13-9 18-7-1 5-5 5-6 9s-5 4-7 8c-3 0-6-3-5-10Z" fill="#7cc48d" />
      <path d="M27 24c5-3 11-2 15 1-1 8-6 14-12 16-3-4 0-7-2-10-2-2-3-5-1-7Z" fill="#7cc48d" />
      <g fill="none" stroke="#f5f1e6" strokeWidth="1.6" opacity="0.75">
        <ellipse cx="24" cy="24" rx="9" ry="20" />
        <path d="M4 24h40M7 14h34M7 34h34" />
      </g>
    </svg>
  )
}

export function CalculatorIcon() {
  return (
    <svg {...COMMON}>
      <rect x="9" y="4" width="30" height="40" rx="4" fill="#4b5364" />
      <rect x="14" y="9" width="20" height="9" rx="1.5" fill="#cfe3d2" />
      <g fill="#f5f1e6">
        <circle cx="17" cy="25" r="2.4" />
        <circle cx="24" cy="25" r="2.4" />
        <circle cx="17" cy="32" r="2.4" />
        <circle cx="24" cy="32" r="2.4" />
        <circle cx="17" cy="39" r="2.4" />
        <circle cx="24" cy="39" r="2.4" />
      </g>
      <rect x="28.6" y="22.6" width="4.8" height="18.8" rx="2.4" fill="#f0b23c" />
    </svg>
  )
}

export function NoteIcon() {
  return (
    <svg {...COMMON}>
      <path d="M10 7a3 3 0 0 1 3-3h17l9 9v28a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3Z" fill="#f8f4e8" />
      <path d="M30 4l9 9h-7a2 2 0 0 1-2-2Z" fill="#c9c3b2" />
      <path d="M16 18h11" stroke="#c23a3c" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 25h17M16 31h17M16 37h11" stroke="#4b5364" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function CatIcon() {
  return (
    <svg {...COMMON}>
      <path d="M8 24L9 7l10 7h10L39 7l1 17c0 11-7 17-16 17S8 35 8 24Z" fill="#e39a4c" />
      <path d="M12 13l5 3-4 4ZM36 13l-5 3 4 4Z" fill="#f6cfa6" />
      <g fill="none" stroke="#3a2a1c" strokeWidth="2" strokeLinecap="round">
        <path d="M14 26c1.5 2 4.5 2 6 0M28 26c1.5 2 4.5 2 6 0M21 33c1 1.5 2 1.5 3 0 1 1.5 2 1.5 3 0" />
      </g>
      <path d="M22 30h4l-2 2.5Z" fill="#a3242b" />
    </svg>
  )
}

/** The desk lamp of the room, in the corner of the menu bar. */
export function StartIcon() {
  return (
    <svg {...COMMON}>
      <path d="M12 41h18M21 40L13 24 27 14" fill="none" stroke="#1d2433" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 13L32 5l11 15-17 3Z" fill="#e0931f" />
    </svg>
  )
}

/** The wallpaper: hills and a sun, like the painting over the desk. A moon and stars at night. */
export function Wallpaper() {
  return (
    <svg className="wallpaper" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden focusable={false}>
      <rect className="wallpaper-sky" width="160" height="100" />
      <g className="wallpaper-stars">
        <circle cx="38" cy="16" r="0.5" />
        <circle cx="64" cy="28" r="0.4" />
        <circle cx="83" cy="12" r="0.5" />
        <circle cx="102" cy="30" r="0.4" />
        <circle cx="146" cy="14" r="0.5" />
        <circle cx="140" cy="42" r="0.4" />
      </g>
      <circle className="wallpaper-sun" cx="121" cy="28" r="9" />
      <path className="wallpaper-far" d="M0 66c24-16 44-14 68-2s52 6 92-12v48H0Z" />
      <path className="wallpaper-near" d="M0 84c34-18 62-14 92-4s46 6 68-4v24H0Z" />
    </svg>
  )
}
