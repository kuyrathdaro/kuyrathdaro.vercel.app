/** Standard tuning, low to high, in hertz. */
const TUNING = [82.41, 110, 146.83, 196, 246.94, 329.63]
const SECONDS = 1.8
const VOLUME = 0.22
/** A string played again stops what it was sounding, over this many seconds, so it never clicks. */
const DAMP_SECONDS = 0.03

export const STRINGS = ['E', 'A', 'D', 'G', 'B', 'e']

/** The fret held on each string, low to high. 0 is open, null is not played. */
export type Frets = readonly (number | null)[]

let context: AudioContext | null = null
const sounds = new Map<number, AudioBuffer>()
const ringing: ({ source: AudioBufferSourceNode; volume: GainNode } | undefined)[] = []
let held: Frets = [0, 0, 0, 0, 0, 0]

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

/** What the 3D character's hands follow. */
type Listener = {
  /** One string (0 is low E), or null for a strum. */
  onPlay: (string: number | null) => void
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

/** Holds a chord. It makes no sound until a string is played. */
export function holdChord(frets: Frets) {
  held = frets
  for (const listener of listeners) listener.onChord(frets)
}

function sound(string: number, delay: number) {
  const fret = held[string]
  if (fret === null) return
  context ??= new AudioContext()
  void context.resume()
  const frequency = TUNING[string] * 2 ** (fret / 12)
  let buffer = sounds.get(frequency)
  if (!buffer) {
    buffer = makeString(context, frequency)
    sounds.set(frequency, buffer)
  }
  const start = context.currentTime + delay
  const before = ringing[string]
  if (before) {
    before.volume.gain.setTargetAtTime(0, start, DAMP_SECONDS / 3)
    before.source.stop(start + DAMP_SECONDS * 2)
  }
  const source = context.createBufferSource()
  const volume = context.createGain()
  volume.gain.value = VOLUME
  source.buffer = buffer
  source.connect(volume).connect(context.destination)
  source.start(start)
  ringing[string] = { source, volume }
}

/** Plays one string. Only ever called from a click, tap, or key, so sound never starts alone. */
export function pluck(string: number) {
  sound(string, 0)
  for (const listener of listeners) listener.onPlay(string)
}

/** All the strings of the chord, low to high. */
export function strum() {
  STRINGS.forEach((_, string) => sound(string, string * 0.035))
  for (const listener of listeners) listener.onPlay(null)
}
