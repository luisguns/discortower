interface VolumeTarget { setVolume: (volume: number) => void }

// Boosts above 100% only work when the SDK mixes through Web Audio (LiveKit).
// Control Tower writes to HTMLMediaElement.volume, which throws above 1; an
// uncaught throw here unmounts the whole call, so fall back to full volume.
export const applyRemoteVolume = (track: VolumeTarget, volume: number) => {
  try {
    track.setVolume(volume)
  } catch {
    track.setVolume(Math.min(1, Math.max(0, volume)))
  }
}
