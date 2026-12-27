/** Standard tuning, low to high, in hertz. */
const TUNING = [82.41, 110, 146.83, 196, 246.94, 329.63]
const SECONDS = 1.8
const VOLUME = 0.22
/** A string played again stops what it was sounding, over this many seconds, so it never clicks. */
const DAMP_SECONDS = 0.03
/** The chord before rings on under a new one, and fades away over this many seconds. */
const BLEND_SECONDS = 0.6

/** Between two strings of one strum. */
const RAKE_SECONDS = { down: 0.022, up: 0.014 }
/** Going past a chord on the way to another one makes no sound: the stick must stay this long. */
const LEAD_MS = 60
/** Half a beat, at a calm 96 beats per minute. */
const STEP_MS = 312
/** One bar: down, down up, up, down up. It goes round until the visitor stops it. */
const PATTERN: { step: number; way: Way; volume: number }[] = [
  { step: 0, way: 'down', volume: 1 },
  { step: 2, way: 'down', volume: 0.8 },
  { step: 3, way: 'up', volume: 0.55 },
  { step: 5, way: 'up', volume: 0.6 },
  { step: 6, way: 'down', volume: 0.85 },
  { step: 7, way: 'up', volume: 0.55 },
]
const BAR_MS = 8 * STEP_MS
/** An up strum only catches the high strings. */
const UP_STRINGS = 4

/** Down goes from the low strings to the high ones. */
export type Way = 'down' | 'up'

/** The fret held on each string, low to high. 0 is open, null is not played. */
export type Frets = readonly (number | null)[]

let context: AudioContext | null = null
/** Every string goes through this, so six loud ones together do not crackle. */
let output: AudioNode | null = null
const sounds = new Map<number, AudioBuffer>()
type Voice = { source: AudioBufferSourceNode; volume: GainNode }
/** What each string sounds, low to high. */
let ringing: (Voice | undefined)[] = []
/** The chord before, on its way out. */
let leaving: (Voice | undefined)[] = []
/** A new chord is held, but not strummed yet. */
let changed = false
let held: Frets = [0, 0, 0, 0, 0, 0]
/** The strums of this bar still to come, and the start of the next one. */
let coming: ReturnType<typeof setTimeout>[] = []
let strumming = false

/** A plucked string: a burst of noise that goes round and round a short delay, losing brightness. */
function makeString(audio: AudioContext, frequency: number) {
  const rate = audio.sampleRate
  const buffer = audio.createBuffer(1, rate * SECONDS, rate)
  const out = buffer.getChannelData(0)
  const period = Math.round(rate / frequency)
  for (let i = 0; i < out.length; i += 1) {
    out[i] = i < period ? Math.random() * 2 - 1 : 0.498 * (out[i - period] + out[Math.max(0, i - period - 1)])
  }
  // Fade the very end, so it never clicks.
  const tail = rate * 0.2
  for (let i = 0; i < tail; i += 1) out[out.length - 1 - i] *= i / tail
  return buffer
}

/** Opens the sound output, once. It is slow the first time, and makes no sound by itself. */
function openSound() {
  if (context) return context
  context = new AudioContext()
  output = context.createDynamicsCompressor()
  output.connect(context.destination)
  return context
}

function soundOf(audio: AudioContext, string: number, fret: number) {
  const frequency = TUNING[string] * 2 ** (fret / 12)
  let buffer = sounds.get(frequency)
  if (!buffer) {
    buffer = makeString(audio, frequency)
    sounds.set(frequency, buffer)
  }
  return { frequency, buffer }
}

/**
 * Gets the guitar ready during the loading screen, in small pieces, so the first chord does not
 * freeze the picture. The sound output stays paused until `playChord`.
 */
export function* prepareGuitar(chords: Frets[]) {
  let audio: AudioContext
  try {
    audio = openSound()
    audio.suspend().catch(() => {})
  } catch {
    // No sound here. The room still opens.
    return
  }
  yield
  for (const frets of chords) {
    for (const [string, fret] of frets.entries()) {
      if (fret === null) continue
      soundOf(audio, string, fret)
      yield
    }
  }
}

/** What the 3D character's hands follow. */
type Listener = {
  onStrum: (way: Way) => void
  onChord: (frets: Frets) => void
}
const listeners = new Set<Listener>()

/** Tells the listener what is played from now on, starting with the chord held already. */
export function onPlayed(listener: Listener) {
  listeners.add(listener)
  listener.onChord(held)
  return () => {
    listeners.delete(listener)
  }
}

/** Holds a chord, with no sound. */
export function holdChord(frets: Frets) {
  held = frets
  for (const listener of listeners) listener.onChord(frets)
}

function damp(voice: Voice | undefined, start: number, seconds: number) {
  if (!voice) return
  voice.volume.gain.setTargetAtTime(0, start, seconds / 3)
  voice.source.stop(start + seconds * 2)
}

/** Lets the chord before fade out under the new one. Only one at a time, so fast changes stay clear. */
function blend(audio: AudioContext) {
  for (const voice of leaving) damp(voice, audio.currentTime, DAMP_SECONDS)
  for (const voice of ringing) damp(voice, audio.currentTime, BLEND_SECONDS)
  leaving = ringing
  ringing = []
}

function sound(string: number, delay: number, loudness: number) {
  const fret = held[string]
  if (fret === null) return
  if (!context || !output) return
  const { frequency, buffer } = soundOf(context, string, fret)
  const start = context.currentTime + delay
  damp(ringing[string], start, DAMP_SECONDS)
  const source = context.createBufferSource()
  const volume = context.createGain()
  volume.gain.value = VOLUME * loudness
  source.buffer = buffer
  // The delay is a whole number of samples, so the string comes out slightly flat. This tunes it.
  source.playbackRate.value = (frequency * (Math.round(context.sampleRate / frequency) + 0.5)) / context.sampleRate
  source.connect(volume).connect(output)
  source.start(start)
  ringing[string] = { source, volume }
}

function strum(way: Way, volume: number) {
  if (changed && context) blend(context)
  changed = false
  const played = held.flatMap((fret, string) => (fret === null ? [] : [string]))
  const strings = way === 'down' ? played : played.reverse().slice(0, UP_STRINGS)
  strings.forEach((string, i) => sound(string, i * RAKE_SECONDS[way], volume))
  for (const listener of listeners) listener.onStrum(way)
}

const cancel = () => {
  for (const timer of coming) clearTimeout(timer)
  coming = []
  strumming = false
}

/** Sets off one bar, and the next one after it. `start` is on the performance clock, so the beat never drifts. */
function playBar(start: number) {
  const wait = (at: number) => Math.max(0, start + at - performance.now())
  coming = PATTERN.map(({ step, way, volume }) => setTimeout(() => strum(way, volume), wait(step * STEP_MS)))
  coming.push(setTimeout(() => playBar(start + BAR_MS), wait(BAR_MS - STEP_MS / 2)))
}

export const isStrumming = () => strumming

/**
 * Goes to a chord and keeps strumming it, in place of the chord before, until `rest` or `quiet`.
 * Only ever called from a click, tap, or key, so sound never starts alone.
 */
export function playChord(frets: Frets) {
  cancel()
  void openSound().resume()
  holdChord(frets)
  changed = true
  strumming = true
  playBar(performance.now() + LEAD_MS)
}

/** Stops the strumming. Going past the chord on the way to another one does not cut the sound. */
export function rest() {
  cancel()
  coming = [setTimeout(quiet, LEAD_MS)]
}

/** No more strums, and the strings go quiet at once. */
export function quiet() {
  cancel()
  if (!context) return
  for (const voice of [...leaving, ...ringing]) damp(voice, context.currentTime, 0.25)
  leaving = []
  ringing = []
}
