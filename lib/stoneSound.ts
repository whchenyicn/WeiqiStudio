import { useCallback, useLayoutEffect, useRef } from 'react'

const preferenceKey = 'weiqi-studio:stone-sound'
const captureDelayMs = 65
const subscribers = new Set<() => void>()
const pendingCaptures = new Set<() => void>()
let inMemoryEnabled = true
let storageAvailable = true
let context: AudioContext | undefined
let placementBuffer: AudioBuffer | undefined
let captureBuffer: AudioBuffer | undefined

export function getStoneSoundEnabled() {
  if (typeof window === 'undefined') return true
  if (storageAvailable) {
    try {
      inMemoryEnabled = window.localStorage.getItem(preferenceKey) !== 'muted'
    } catch {
      storageAvailable = false
    }
  }
  return inMemoryEnabled
}

function notifySubscribers() {
  if (!getStoneSoundEnabled()) pendingCaptures.forEach(cancel => cancel())
  subscribers.forEach(notify => notify())
}

function handleStorage(event: StorageEvent) {
  if (event.key === preferenceKey || event.key === null) notifySubscribers()
}

export function subscribeToStoneSound(notify: () => void) {
  if (subscribers.size === 0) window.addEventListener('storage', handleStorage)
  subscribers.add(notify)
  return () => {
    subscribers.delete(notify)
    if (subscribers.size === 0) window.removeEventListener('storage', handleStorage)
  }
}

export function setStoneSoundEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return
  inMemoryEnabled = enabled
  try {
    window.localStorage.setItem(preferenceKey, enabled ? 'enabled' : 'muted')
    storageAvailable = true
  } catch {
    storageAvailable = false
  }
  notifySubscribers()
}

function addImpact(
  samples: Float32Array,
  rate: number,
  offset: number,
  strength: number,
  brightness: number,
  bodyDecay: number,
) {
  const start = Math.round(offset * rate)
  const highSpeed = 1 - Math.exp(-2 * Math.PI * brightness / rate)
  const midSpeed = 1 - Math.exp(-2 * Math.PI * 1250 / rate)
  const bodySpeed = 1 - Math.exp(-2 * Math.PI * 530 / rate)
  const bassSpeed = 1 - Math.exp(-2 * Math.PI * 135 / rate)
  let high = 0, mid = 0, body = 0, bass = 0

  for (let i = start; i < samples.length; i++) {
    const t = (i - start) / rate
    const noise = Math.random() * 2 - 1
    high += highSpeed * (noise - high)
    mid += midSpeed * (noise - mid)
    body += bodySpeed * (noise - body)
    bass += bassSpeed * (noise - bass)
    const snap = (high - mid) * Math.exp(-t / 0.0022)
    const grain = 0.5 * (mid - body) * Math.exp(-t / 0.006)
    const wood = 0.64 * (body - bass) * Math.exp(-t / bodyDecay)
    const envelope = Math.min(1, t / 0.00022, (samples.length - 1 - i) / (rate * 0.008))
    samples[i] += (snap + grain + wood) * envelope * strength
  }
}

function normalizePeak(samples: Float32Array, target: number) {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  const gain = peak > 0 ? target / peak : 0
  for (let i = 0; i < samples.length; i++) samples[i] *= gain
}

function createPlacementBuffer(audio: AudioContext) {
  const rate = audio.sampleRate
  const buffer = audio.createBuffer(1, Math.round(rate * 0.11), rate)
  const samples = buffer.getChannelData(0)
  addImpact(samples, rate, 0, 1, 6100, 0.015)
  addImpact(samples, rate, 0.007, 0.15, 3250, 0.012)
  normalizePeak(samples, 0.31)
  return buffer
}

const captureContacts = [
  { time: 0, pitch: 1.26, strength: 1, cutoff: 5400 },
  { time: 0.09, pitch: 1.11, strength: 0.93, cutoff: 4700 },
  { time: 0.19, pitch: 1.31, strength: 0.76, cutoff: 5600 },
]

function createCaptureBuffer(audio: AudioContext, placement: AudioBuffer) {
  const rate = audio.sampleRate
  const contactDuration = 0.056
  const duration = 0.255
  const buffer = audio.createBuffer(1, Math.round(rate * duration), rate)
  const samples = buffer.getChannelData(0)
  const clack = placement.getChannelData(0)
  const contactLength = Math.round(rate * contactDuration)
  const fadeLength = rate * 0.008

  // Keep each clack's natural decay, then fade to silence before the next impact.
  for (const { time, pitch, strength, cutoff } of captureContacts) {
    const start = Math.round(time * rate)
    const smoothing = 1 - Math.exp(-2 * Math.PI * cutoff / rate)
    let softened = 0
    for (let i = 0; i < contactLength && start + i < samples.length; i++) {
      const sourceIndex = i * pitch
      const index = Math.floor(sourceIndex)
      const sample = clack[index] + (clack[index + 1] - clack[index]) * (sourceIndex - index)
      softened += smoothing * (sample - softened)
      const taper = Math.min(1, (contactLength - 1 - i) / fadeLength)
      samples[start + i] = softened * taper * strength
    }
  }

  normalizePeak(samples, 0.19)
  return buffer
}

function playImpact(audio: AudioContext, capture: boolean) {
  if (audio !== context || audio.state !== 'running' || !getStoneSoundEnabled()) return false
  try {
    const placement = (placementBuffer ??= createPlacementBuffer(audio))
    const buffer = capture
      ? (captureBuffer ??= createCaptureBuffer(audio, placement))
      : placement
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.onended = () => source.disconnect()
    source.start()
    return true
  } catch {
    return false
  }
}

export function playStonePlacement(hasCapture = false, signal?: AbortSignal) {
  if (typeof window === 'undefined' || !getStoneSoundEnabled() || !window.AudioContext) return

  try {
    if (!context || context.state === 'closed') {
      context = new window.AudioContext()
      placementBuffer = undefined
      captureBuffer = undefined
    }
    const audio = context
    const requestedAt = window.performance.now()
    const play = () => {
      // A slow autoplay unlock should never play stale placement sounds.
      if (signal?.aborted || window.performance.now() - requestedAt > 100) return
      if (!playImpact(audio, false) || !hasCapture) return
      const timer = window.setTimeout(() => {
        cancel()
        playImpact(audio, true)
      }, captureDelayMs)
      function cancel() {
        window.clearTimeout(timer)
        pendingCaptures.delete(cancel)
        signal?.removeEventListener('abort', cancel)
      }
      pendingCaptures.add(cancel)
      signal?.addEventListener('abort', cancel, { once: true })
    }
    if (audio.state === 'running') play()
    else void audio.resume().then(play).catch(() => {})
  } catch {
    // Some browsers or devices do not allow an audio context in this session.
  }
}

export function usePuzzleStoneSound(scope: unknown) {
  const playback = useRef<AbortController | null>(null)
  const cancel = useCallback(() => {
    playback.current?.abort()
    playback.current = null
  }, [])
  useLayoutEffect(() => cancel, [scope, cancel])

  function play(hasCapture: boolean) {
    playback.current ??= new AbortController()
    playStonePlacement(hasCapture, playback.current.signal)
  }

  return { play, cancel }
}
