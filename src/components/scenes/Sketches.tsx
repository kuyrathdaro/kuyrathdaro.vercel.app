import type { ReactNode } from 'react'

type Sketch = { width: number; height: number; drawing: ReactNode }

/** Lines that were drawn first, to find the shape. */
const GUIDE = { opacity: 0.4, strokeWidth: 1 }
/** Pencil shading. */
const SHADE = { fill: 'url(#hatch)', stroke: 'none' }

/** Our own pencil drawings, by the `sketch` name in src/data/buildlog.json. */
export const SKETCHES: Record<string, Sketch> = {
  // The real floor, seen from above: 60 units are one meter (see src/scene/walkArea.ts).
  floor: {
    width: 300,
    height: 232,
    drawing: (
      <>
        <path d="M30 22h241M271 21v180M272 201H29M30 202V21" />
        <path d="M196 16h64M196 22h64" />
        <rect x="85" y="26" width="84" height="41" />
        <path d="M118 34h22v14h-22ZM116 52h26" />
        <rect x="111" y="64" width="34" height="32" rx="7" />
        <path d="M112 92h32" />
        <rect x="215" y="25" width="54" height="118" />
        <path d="M222 31h40v18h-40ZM215 60h54" />
        <rect x="215" y="60" width="54" height="83" {...SHADE} />
        <rect x="31" y="98" width="32" height="53" />
        <path d="M63 124H31M63 98l14-8M63 151l14 8" />
        <rect x="31" y="44" width="17" height="35" />
        <path d="M31 53h17M31 62h17M31 71h17" />
        <circle cx="192" cy="40" r="9" />
        <path d="M192 31V18M188 40h8" />
        <circle cx="92" cy="112" r="6" />
        <path d="M100 113c26 6 62 8 78-14 8-11 10-24 12-38M184 68l6-8 6 9" strokeDasharray="7 5" />
        <path d="M30 215h241M30 210v10M271 210v10" {...GUIDE} />
        <g className="sketch-words">
          <text x="150" y="229" textAnchor="middle">4 m</text>
          <text x="242" y="108" textAnchor="middle">bed</text>
          <text x="89" y="42">desk</text>
          <text x="36" y="172">clothes</text>
          <text x="51" y="76">books</text>
          <text x="84" y="133">me</text>
        </g>
      </>
    ),
  },
  character: {
    width: 170,
    height: 260,
    drawing: (
      <>
        <ellipse cx="85" cy="62" rx="46" ry="54" {...GUIDE} />
        <path d="M85 4v250M36 66h98M40 118h90M50 244h72" {...GUIDE} />
        <path d="M44 58c-2 34 16 60 41 60s43-26 41-60" />
        <path d="M43 66C34 24 60 6 87 7c29 1 50 20 41 60-4-9-6-15-8-22-4 8-8 11-11 13-1-7-2-11-4-15-5 9-10 13-14 16 0-7-1-11-3-15-6 9-12 13-17 15 0-6 0-10-1-14-8 7-15 12-19 15-2 2-5 4-8 6Z" />
        <path d="M46 52C52 26 70 16 88 17c20 1 32 12 37 32-20-14-56-16-79 3Z" {...SHADE} />
        <path d="M59 66c5-4 11-4 15-1M96 65c5-3 11-3 15 1M84 76c-2 7-3 10 2 12M76 100c6 3 13 3 18-1" />
        <circle cx="67" cy="74" r="2.6" fill="currentColor" />
        <circle cx="103" cy="74" r="2.6" fill="currentColor" />
        <path d="M75 116v10M96 116v10M75 126c-16 3-27 8-30 20l-8 52M96 126c16 3 27 8 30 20l8 52" />
        <path d="M75 126l11 30 10-30M86 156v34M52 148l3 46c20 5 42 5 62 0l3-46" />
        <path d="M37 198c-3 8 0 14 6 14 5 0 7-6 6-14M134 198c3 8 0 14-6 14-5 0-7-6-6-14" />
        <path d="M58 196l4 48M84 200l-3 44M88 200l3 44M114 196l-5 48" />
        <path d="M62 244c-8 2-12 6-11 10h30v-10M109 244c8 2 12 6 11 10H91v-10" />
        <path d="M55 150l4 42c8 2 16 3 24 3v-34l-10-28Z" {...SHADE} />
      </>
    ),
  },
  guitar: {
    width: 200,
    height: 250,
    drawing: (
      <>
        <path d="M124 6v240M66 150h118" {...GUIDE} />
        <path d="M112 118c-18 0-30 8-29 26 1 14 10 18 6 30-4 11-18 14-18 36 0 22 22 34 53 34s53-12 53-34c0-22-14-25-18-36-4-12 5-16 6-30 1-18-11-26-29-26Z" />
        <path d="M92 236c22 8 52 7 68-1 8-5 14-14 14-26" {...GUIDE} />
        <circle cx="124" cy="164" r="15" />
        <circle cx="124" cy="164" r="18" />
        <circle cx="124" cy="164" r="14" {...SHADE} />
        <path d="M140 172c12 4 14 16 6 24-7-4-13-10-15-16Z" {...SHADE} />
        <path d="M104 208h40l3 6h-46Z" />
        <path d="M117 150V42M131 150V42M117 58h14M117 72h14M117 85h14M117 97h14M117 108h14M117 118h14M117 128h14M117 137h14" />
        <path d="M117 42l-3-32c6-4 14-4 20 0l-3 32Z" />
        <path d="M113 17h-7M113 26h-7M114 35h-7M135 17h7M135 26h7M134 35h7" />
        <path d="M121 40v170M124 40v170M127 40v170" strokeWidth="0.8" />
        <path d="M31 196c-7 0-11 4-10 10 0 5 3 6 2 10-2 4-7 5-7 12 0 8 8 12 19 12s19-4 19-12c0-7-5-8-7-12-1-4 2-5 2-10 1-6-3-10-10-10ZM32 196v-34h6v34M35 212h.1" />
        <path d="M10 168l50 72M60 166 8 242" strokeWidth="2.4" />
        <path d="M70 252h108M70 247v8M178 247v8" {...GUIDE} />
        <g className="sketch-words">
          <text x="-6" y="152">too small</text>
          <text x="154" y="100">OM!</text>
        </g>
      </>
    ),
  },
  hands: {
    width: 260,
    height: 150,
    drawing: (
      <>
        <path d="M22 24 66 112 196 84" {...GUIDE} />
        <path d="M10 30c14 30 24 56 34 82 6 16 22 20 38 15l84-26" />
        <path d="M38 18c12 26 22 48 32 72 26-2 58-8 92-18" />
        <path d="M44 112c6 16 22 20 38 15l60-19-2-20-70 12Z" {...SHADE} />
        <path d="M162 72c-2 9 0 20 4 29M166 72c10-7 22-10 34-8 12 2 24 6 34 13 3 4-1 7-5 6-9-2-16-5-23-6" />
        <path d="M206 77c10 5 18 11 24 18 2 4-2 7-6 5-9-5-16-10-24-14M200 86c7 6 13 13 16 20 1 5-3 6-6 4-7-6-13-12-20-17M190 93c4 6 7 12 8 18 0 4-4 5-7 2-5-6-9-9-14-11-4 0-8 0-11-1" />
        <path d="M182 65c4-8 12-12 21-12 4 1 4 6 0 7-6 1-9 3-11 6" />
        <path d="M56 92a26 26 0 0 0 36 12" strokeWidth="2" />
        <path d="M216 24c8 34 10 74 4 118M224 24c8 34 10 74 4 118M232 24c8 34 10 74 4 118" strokeWidth="0.9" />
        <g className="sketch-words">
          <text x="82" y="64">bend here</text>
        </g>
        <path d="M100 70c-8 4-14 10-18 18M80 80l1 9 8-4" />
      </>
    ),
  },
  laptop: {
    width: 260,
    height: 160,
    drawing: (
      <>
        <path d="M70 10h132c5 0 7 2 7 6l6 84H62l3-84c0-4 2-6 5-6Z" />
        <path d="M74 18h125l5 74H70Z" />
        <path d="M71 74c26-18 48-12 66-4s40 8 65-6l2 28H70Z" {...SHADE} />
        <circle cx="172" cy="38" r="9" />
        <path d="M74 25h125M112 84h50v8h-50Z" />
        <path d="M62 100h153l30 44c1 5-1 7-6 7H38c-5 0-7-2-6-7Z" />
        <path d="M70 106h137l12 19H57ZM66 112h145M62 118h153M80 106l-10 19M98 106l-7 19M116 106l-4 19M134 106v19M152 106l3 19M170 106l6 19M190 106l9 19" />
        <path d="M112 130h50l3 15h-56Z" />
        <path d="M14 52c-5 0-9 5-9 11 0 7 5 11 13 11h20c7 0 11-4 11-10 0-8-7-14-17-14M12 53l-1-9 7 5c3-1 6-1 8 0l7-5-1 10M13 61c2 2 4 2 6 0M23 61c2 2 4 2 6 0" />
        <g className="sketch-words">
          <text x="26" y="36">z z</text>
        </g>
      </>
    ),
  },
}
