import { useState, type KeyboardEvent } from 'react'

type Sign = '+' | '−' | '×' | '÷'
type Sum = {
  shown: string
  /** The number before the sign, waiting for the second one. */
  first: number | null
  sign: Sign | null
  /** The next digit starts a new number. */
  fresh: boolean
}

const START: Sum = { shown: '0', first: null, sign: null, fresh: true }
const KEYS = ['C', '←', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '=']
const NAMES: Record<string, string> = { C: 'Clear', '←': 'Delete the last digit', '÷': 'Divide', '×': 'Times', '−': 'Minus', '+': 'Plus', '=': 'Equals', '.': 'Point' }
const TYPED: Record<string, string> = { '/': '÷', '*': '×', x: '×', '-': '−', Enter: '=', Backspace: '←', Delete: 'C', c: 'C', ',': '.' }
const MOST_DIGITS = 12

function work(first: number, sign: Sign, second: number) {
  if (sign === '+') return first + second
  if (sign === '−') return first - second
  if (sign === '×') return first * second
  return first / second
}

/** Rounded, so 0.1 + 0.2 shows 0.3, and short enough for the screen. */
function show(value: number) {
  if (!Number.isFinite(value)) return 'Not possible'
  return String(Number(value.toPrecision(MOST_DIGITS - 2)))
}

function press(sum: Sum, key: string): Sum {
  if (key === 'C') return START
  if (/^[0-9.]$/.test(key)) {
    const shown = sum.fresh ? '0' : sum.shown
    if ((key === '.' && shown.includes('.')) || shown.length >= MOST_DIGITS) return sum
    return { ...sum, shown: shown === '0' && key !== '.' ? key : shown + key, fresh: false }
  }
  if (key === '←') {
    if (sum.fresh) return sum
    return { ...sum, shown: sum.shown.slice(0, -1) || '0' }
  }
  const value = Number(sum.shown)
  if (Number.isNaN(value)) return START
  const waiting = sum.sign !== null && sum.first !== null
  // A second sign in a row only replaces the first one.
  const result = waiting && !(sum.fresh && key !== '=') ? show(work(sum.first!, sum.sign!, value)) : sum.shown
  if (key === '=' || result === 'Not possible') return { ...START, shown: result }
  return { shown: result, first: Number(result), sign: key as Sign, fresh: true }
}

export function Calculator() {
  const [sum, setSum] = useState(START)

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = TYPED[event.key] ?? event.key
    if (!KEYS.includes(key)) return
    event.preventDefault()
    setSum(press(sum, key))
  }

  return (
    <div className="calculator" onKeyDown={onKeyDown}>
      <output aria-live="polite">
        <span>{sum.sign && `${show(sum.first!)} ${sum.sign}`}</span>
        {sum.shown}
      </output>
      {KEYS.map((key) => (
        <button key={key} type="button" data-key={key} aria-label={NAMES[key]} onClick={() => setSum(press(sum, key))}>
          {key}
        </button>
      ))}
    </div>
  )
}
