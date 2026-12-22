/** Standard tuning, low to high, in hertz. */
const TUNING = [82.41, 110, 146.83, 196, 246.94, 329.63]
const SECONDS = 1.8

let context: AudioContext | null = null
const sounds = new Map<number, AudioBuffer>()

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

/** Plays one string. Only ever called from a click, tap, or key, so sound never starts alone. */
export function pluck(string: number, delay = 0) {
  context ??= new AudioContext()
  void context.resume()
  let sound = sounds.get(string)
  if (!sound) {
    sound = makeString(context, TUNING[string])
    sounds.set(string, sound)
  }
  const source = context.createBufferSource()
  const volume = context.createGain()
  volume.gain.value = 0.22
  source.buffer = sound
  source.connect(volume).connect(context.destination)
  source.start(context.currentTime + delay)
}

export const STRINGS = ['E', 'A', 'D', 'G', 'B', 'e']

export function strum() {
  STRINGS.forEach((_, string) => pluck(string, string * 0.035))
}
