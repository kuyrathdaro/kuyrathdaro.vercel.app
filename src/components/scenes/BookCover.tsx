import type { ReactNode } from 'react'
import type { Book } from './books'

/** Our own drawings, not the publishers' covers, which are copyrighted. Each fills 200 by 300. */
const ART: Record<string, ReactNode> = {
  steps: (
    <>
      <circle cx="146" cy="112" r="26" fill="#f0b43c" />
      <path d="M0 300v-34h40v-28h40v-34h40v-42h40v-52h40v190Z" fill="#7fb3a3" />
      <path d="M0 300v-14h40v-28h40v-34h40v-42h40v-52h40v170Z" fill="#4f8b84" />
    </>
  ),
  desert: (
    <>
      <circle cx="136" cy="132" r="34" fill="#ffe2a0" />
      <path d="M34 222 84 142l50 80Z" fill="#a4531c" />
      <path d="M84 142l50 80H96Z" fill="#7c3a14" />
      <path d="M0 216c50-24 92 14 200-14v98H0Z" fill="#f2b45c" />
      <path d="M0 256c70-34 120 16 200-18v62H0Z" fill="#c96f24" />
    </>
  ),
  campfire: (
    <>
      <path d="M0 236 50 170l36 40 44-62 70 88v64H0Z" fill="#251a30" />
      <path d="M0 252h200v48H0Z" fill="#5b3b3a" />
      <circle cx="100" cy="240" r="46" fill="#f0913c" opacity="0.28" />
      <path d="M100 186c22 22 28 36 28 48a28 28 0 0 1-56 0c0-14 14-20 14-34 8 4 12 8 14 14 4-8 4-18 0-28Z" fill="#f0913c" />
      <path d="M100 224c10 10 14 16 14 22a14 14 0 0 1-28 0c0-8 8-12 14-22Z" fill="#ffe2a0" />
      <path d="M66 268l68-12M66 256l68 12" stroke="#2a1a18" strokeWidth="8" strokeLinecap="round" />
      <path d="M30 118h.1M64 134h.1M150 122h.1M176 142h.1M108 118h.1" stroke="#f5f1e6" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  planet: (
    <>
      <path d="M28 124h.1M60 158h.1M168 130h.1M150 176h.1M30 206h.1M178 214h.1" stroke="#ffe2a0" strokeWidth="5" strokeLinecap="round" />
      <circle cx="100" cy="312" r="82" fill="#e8c98d" />
      <ellipse cx="70" cy="272" rx="15" ry="7" fill="#cfa765" />
      <ellipse cx="128" cy="286" rx="19" ry="8" fill="#cfa765" />
      <path d="M100 232v-56" stroke="#7fb06a" strokeWidth="5" />
      <path d="M100 212c14-2 20-10 20-18-12 0-20 6-20 18ZM100 220c-14-2-20-10-20-18 12 0 20 6 20 18Z" fill="#7fb06a" />
      <circle cx="100" cy="162" r="18" fill="#d8453e" />
      <path d="M100 172a10 10 0 1 1 9-14 6 6 0 1 1-10 5" fill="none" stroke="#8f1f24" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  depths: (
    <>
      <path d="M0 132c34-14 66 14 100 0s66-14 100 0v168H0Z" fill="#0d4350" />
      <path d="M0 178c34-14 66 14 100 0s66-14 100 0v122H0Z" fill="#0a323d" />
      <path d="M0 226c34-14 66 14 100 0s66-14 100 0v74H0Z" fill="#06212a" />
      <path d="M100 100v144" stroke="#f5f1e6" strokeWidth="2" />
      <circle cx="100" cy="256" r="32" fill="#f0b43c" opacity="0.3" />
      <circle cx="100" cy="256" r="13" fill="#ffe2a0" />
    </>
  ),
  eye: (
    <>
      <path d="M0 130h200M0 158h200M0 186h200M0 214h200M0 242h200M0 270h200" stroke="#7d161c" strokeWidth="9" />
      <path d="M18 198c44-60 120-60 164 0-44 60-120 60-164 0Z" fill="#f5f1e6" />
      <circle cx="100" cy="198" r="34" fill="#1d2433" />
      <circle cx="100" cy="198" r="13" fill="#d8453e" />
      <circle cx="112" cy="186" r="6" fill="#f5f1e6" />
    </>
  ),
  door: (
    <>
      <circle cx="160" cy="112" r="17" fill="#ffe2a0" />
      <path d="M0 210c30-92 170-92 200 0v90H0Z" fill="#6fa05a" />
      <circle cx="100" cy="222" r="49" fill="#5a3a20" />
      <circle cx="100" cy="222" r="41" fill="#e0a53a" />
      <path d="M100 181v82M80 186v72M120 186v72" stroke="#a87424" strokeWidth="3" />
      <circle cx="106" cy="222" r="5" fill="#5a3a20" />
      <path d="M72 300l12-30h32l12 30Z" fill="#d9c49a" />
    </>
  ),
  braces: (
    <>
      <path d="M78 140c-22 0-22 10-22 24v14c0 12-6 18-16 20 10 2 16 8 16 20v14c0 14 0 24 22 24M122 140c22 0 22 10 22 24v14c0 12 6 18 16 20-10 2-16 8-16 20v14c0 14 0 24-22 24" fill="none" stroke="#7fb3a3" strokeWidth="10" strokeLinecap="round" />
      <path d="M100 176v58" stroke="#d9a066" strokeWidth="11" strokeLinecap="round" />
      <path d="M78 166h36l10 10-10 10H78Z" fill="#f5f1e6" />
    </>
  ),
  circles: (
    <>
      <circle cx="100" cy="164" r="40" fill="#d8453e" opacity="0.75" />
      <circle cx="72" cy="194" r="40" fill="#f0b43c" opacity="0.75" />
      <circle cx="128" cy="194" r="40" fill="#5f8f86" opacity="0.75" />
      <circle cx="100" cy="224" r="40" fill="#2f4f8f" opacity="0.7" />
      <circle cx="100" cy="194" r="11" fill="#fffdf6" />
    </>
  ),
  light: (
    <>
      <path d="M100 176 20 96M100 176 60 84M100 176V80M100 176l40-92M100 176l80-80" stroke="#e0b65a" strokeWidth="3" />
      <circle cx="100" cy="176" r="32" fill="#59c98a" opacity="0.35" />
      <circle cx="100" cy="176" r="13" fill="#8df0b4" />
      <path d="M0 206h200v94H0Z" fill="#10242f" />
      <path d="M84 222h32M74 238h52M88 254h24M66 270h68" stroke="#59c98a" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
}

/** Dark lettering on light covers, light on dark ones. */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? '#1d2433' : '#f5f1e6'
}

/** The front of a book: its cover image, or our own drawing with the title and the author. */
export function BookCover({ book }: { book: Book }) {
  if (book.cover) return <img className="book-front" src={book.cover} alt="" loading="lazy" />
  return (
    <span className="book-front" style={{ backgroundColor: book.spine, color: inkOn(book.spine) }}>
      {book.art && (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          {ART[book.art]}
        </svg>
      )}
      <strong>{book.title}</strong>
      <span>{book.author}</span>
    </span>
  )
}
