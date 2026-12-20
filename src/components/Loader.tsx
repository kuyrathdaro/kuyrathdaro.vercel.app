import { useState } from 'react'
import site from '../data/site.json'

type Props = {
  /** 0 to 1 */
  progress: number
  done: boolean
  /** Still mode or reduced motion: disappear at once instead of fading. */
  instant: boolean
  onSkip: () => void
}

export function Loader({ progress, done, instant, onSkip }: Props) {
  const [faded, setFaded] = useState(false)
  if (done && (instant || faded)) return null
  const percent = Math.round(progress * 100)

  return (
    <div className="loader" data-done={done} inert={done} onTransitionEnd={() => setFaded(done)}>
      <img src="/loader_lamp.svg" alt="" width="72" height="72" />
      <label htmlFor="room-progress">{site.loading}</label>
      <div className="loader-bar">
        <progress id="room-progress" max={100} value={percent} />
        <span aria-hidden="true">{percent}%</span>
      </div>
      <a href="#content" onClick={onSkip}>
        Skip 3D
      </a>
    </div>
  )
}
