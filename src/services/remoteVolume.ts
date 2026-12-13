interface BoostableTrack {
  mediaStreamTrack: MediaStreamTrack
  setVolume: (volume: number) => void
}

export interface AudioBoost {
  isPlaying: () => boolean
  setGain: (gain: number) => void
  setSinkId: (sinkId: string) => Promise<void>
  dispose: () => void
}

// DynamicsCompressorNode adds a fixed makeup gain defined by the Web Audio spec:
// (1 / gain at 0 dBFS) ^ 0.6. Undo it so 50% still sounds like 50%.
const LIMITER_THRESHOLD_DB = -3
const LIMITER_RATIO = 20
const fullRangeDb = LIMITER_THRESHOLD_DB - LIMITER_THRESHOLD_DB / LIMITER_RATIO
const LIMITER_MAKEUP_TRIM = 10 ** ((fullRangeDb * 0.6) / 20)

type CreateBoost = (
  track: MediaStreamTrack,
  gain: number,
  sinkId: string,
  onStateChange: () => void,
) => AudioBoost | null

export const createAudioBoost: CreateBoost = (track, initialGain, sinkId, onStateChange) => {
  if (typeof AudioContext === 'undefined') return null
  const context = new AudioContext()
  const source = context.createMediaStreamSource(new MediaStream([track]))
  const gain = context.createGain()
  // Keeps loud passages from clipping when quiet voices are raised up to 4x.
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = LIMITER_THRESHOLD_DB
  limiter.knee.value = 0
  limiter.ratio.value = LIMITER_RATIO
  limiter.attack.value = 0.003
  limiter.release.value = 0.1
  const trim = context.createGain()
  trim.gain.value = LIMITER_MAKEUP_TRIM
  const destination = context.createMediaStreamDestination()
  const audio = new Audio()
  let playing = false

  gain.gain.value = initialGain
  source.connect(gain).connect(limiter).connect(trim).connect(destination)
  audio.srcObject = destination.stream

  const setSinkId = async (id: string) => {
    if (typeof audio.setSinkId === 'function') await audio.setSinkId(id)
  }
  const start = async () => {
    // A saved output can disappear; keep the default output in that case.
    if (sinkId) await setSinkId(sinkId).catch(() => undefined)
    await context.resume()
    await audio.play()
    playing = true
    onStateChange()
  }
  context.onstatechange = onStateChange
  audio.onpause = () => { playing = false; onStateChange() }
  void start().catch(onStateChange)

  return {
    isPlaying: () => playing && context.state === 'running',
    setGain: (value) => gain.gain.setTargetAtTime(value, context.currentTime, 0.015),
    setSinkId,
    dispose: () => {
      context.onstatechange = null
      audio.onpause = null
      playing = false
      audio.pause()
      audio.srcObject = null
      source.disconnect()
      gain.disconnect()
      limiter.disconnect()
      trim.disconnect()
      destination.disconnect()
      void context.close().catch(() => undefined)
    },
  }
}

// HTMLMediaElement.volume throws above 1, and Control Tower writes to it directly.
// Volumes above 100% therefore play through a Web Audio gain, while the original
// element stays attached and silent (Chromium needs it to keep the remote track
// flowing). Until the boost is really audible, the element plays at full volume.
export const createRemoteVolume = (track: BoostableTrack, createBoost: CreateBoost = createAudioBoost) => {
  let boost: AudioBoost | null = null
  let level = 1
  let sinkId = ''
  let disposed = false

  const syncElement = () => {
    if (!disposed) track.setVolume(boost?.isPlaying() ? 0 : Math.min(1, level))
  }

  return {
    setVolume: (volume: number) => {
      level = Math.max(0, volume)
      if (boost) {
        boost.setGain(level)
        syncElement()
        return
      }
      try {
        // LiveKit already mixes through Web Audio and accepts the boost itself.
        track.setVolume(level)
      } catch {
        try { boost = createBoost(track.mediaStreamTrack, level, sinkId, syncElement) } catch { boost = null }
        syncElement()
      }
    },
    setSinkId: async (id: string) => {
      sinkId = id
      await boost?.setSinkId(id)
    },
    dispose: () => {
      disposed = true
      boost?.dispose()
      boost = null
    },
  }
}
