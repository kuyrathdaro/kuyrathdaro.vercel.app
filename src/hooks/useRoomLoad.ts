import { useCallback, useEffect, useState } from 'react'
import { canRenderScene, isLowPowerDevice } from '../scene/device'
import { useTabVisible } from './useTabVisible'

/**
 * loading: downloading, or waiting for the first frame
 * ready: the room is on screen
 * failed: too slow, or something broke
 * unsupported: no usable WebGL
 */
export type RoomStatus = 'loading' | 'ready' | 'failed' | 'unsupported'

/** Object URLs for the files the first view needs. */
export type FirstViewModels = { room: string; character: string }

const TIMEOUT_MS = 15_000
/** A download that took longer than this leaves no time for extra work before the timeout. */
const SLOW_DOWNLOAD_MS = 6000
/** Rough share of the first download: scene code, room, character. */
const WEIGHTS = [0.4, 0.15, 0.45]
/** The last few percent are for decoding and drawing the first frame. */
const DOWNLOAD_SHARE = 0.95

async function download(url: string, signal: AbortSignal, onProgress: (share: number) => void) {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.body) throw new Error(`Could not load ${url}`)
  const total = Number(response.headers.get('content-length'))
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    if (total > 0) onProgress(Math.min(1, received / total))
  }
  onProgress(1)
  return new Blob(chunks)
}

export function useRoomLoad() {
  const [lowPower] = useState(isLowPowerDevice)
  const [status, setStatus] = useState<RoomStatus>(() =>
    canRenderScene() ? 'loading' : 'unsupported',
  )
  const [progress, setProgress] = useState(0)
  const [models, setModels] = useState<FirstViewModels | null>(null)
  /** The big cards are drawn once under the loading screen (WarmCards), or there is no time for it. */
  const [cardsReady, setCardsReady] = useState(false)
  const tabVisible = useTabVisible()
  const loading = status === 'loading'

  useEffect(() => {
    if (!loading) return
    const controller = new AbortController()
    const start = performance.now()
    const shares = WEIGHTS.map(() => 0)
    const report = (index: number) => (share: number) => {
      if (controller.signal.aborted) return
      shares[index] = share
      const sum = shares.reduce((total, value, i) => total + value * WEIGHTS[i], 0)
      setProgress(sum * DOWNLOAD_SHARE)
    }
    const suffix = lowPower ? '_lod1' : ''

    Promise.all([
      download(`/models/room${suffix}.glb`, controller.signal, report(1)),
      download(`/models/character${suffix}.glb`, controller.signal, report(2)),
      import('../scene/Scene').then(() => report(0)(1)),
    ])
      .then(([room, character]) => {
        if (controller.signal.aborted) return
        if (performance.now() - start > SLOW_DOWNLOAD_MS) setCardsReady(true)
        setModels({ room: URL.createObjectURL(room), character: URL.createObjectURL(character) })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error('The room did not load.', error)
        setStatus('failed')
      })

    return () => controller.abort()
  }, [loading, lowPower])

  // Background tabs do not draw, so the clock runs only while the visitor is looking.
  useEffect(() => {
    if (!loading || !tabVisible) return
    const timer = setTimeout(() => setStatus('failed'), TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [loading, tabVisible])

  // Once the room is drawn or given up on, the downloaded copies are no longer needed.
  useEffect(() => {
    if (loading || !models) return
    URL.revokeObjectURL(models.room)
    URL.revokeObjectURL(models.character)
  }, [loading, models])

  const markReady = useCallback(() => {
    setProgress(1)
    setStatus('ready')
  }, [])
  const markCardsReady = useCallback(() => setCardsReady(true), [])
  const fail = useCallback(() => setStatus('failed'), [])
  const retry = useCallback(() => {
    setModels(null)
    setProgress(0)
    setStatus('loading')
  }, [])

  return { status, progress, models, cardsReady, lowPower, markReady, markCardsReady, fail, retry }
}
