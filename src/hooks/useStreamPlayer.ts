import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type WheelEvent } from 'react'

const IDLE_MS = 2600
const DOUBLE_TAP_MS = 300
const WHEEL_STEP = 0.05
const WHEEL_DISTANCE = 60

interface StreamPlayerOptions {
  canAdjustVolume: boolean
  volume: number
  muted: boolean
  onVolumeChange: (volume: number) => void
  onUnmute: () => void
  onFullscreen: () => void
}

const onControl = (target: EventTarget) =>
  target instanceof Element && Boolean(target.closest('button, input, .stream-player__bar'))

// Player gestures: double click/tap for fullscreen, wheel for volume, and
// controls that get out of the way while nobody is using them.
export const useStreamPlayer = ({
  canAdjustVolume,
  volume,
  muted,
  onVolumeChange,
  onUnmute,
  onFullscreen,
}: StreamPlayerOptions) => {
  const [visible, setVisible] = useState(true)
  const [hud, setHud] = useState(false)
  const idleTimer = useRef(0)
  const hudTimer = useRef(0)
  const lastTap = useRef(0)
  const lastPointer = useRef('mouse')
  const wheel = useRef(0)

  const reveal = useCallback(() => {
    setVisible(true)
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => setVisible(false), IDLE_MS)
  }, [])

  useEffect(() => {
    reveal()
    return () => {
      window.clearTimeout(idleTimer.current)
      window.clearTimeout(hudTimer.current)
    }
  }, [reveal])

  return {
    visible,
    hud,
    handlers: {
      onPointerMove: (event: PointerEvent) => {
        if (event.pointerType !== 'touch') reveal()
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === 'touch') return
        window.clearTimeout(idleTimer.current)
        setVisible(false)
      },
      onPointerDown: (event: PointerEvent) => { lastPointer.current = event.pointerType },
      onClick: (event: MouseEvent) => {
        if (lastPointer.current !== 'touch') return
        if (onControl(event.target)) { reveal(); return }
        const now = performance.now()
        if (now - lastTap.current < DOUBLE_TAP_MS) {
          lastTap.current = 0
          onFullscreen()
          return
        }
        lastTap.current = now
        if (visible) setVisible(false)
        else reveal()
      },
      onDoubleClick: (event: MouseEvent) => {
        if (lastPointer.current !== 'touch' && !onControl(event.target)) onFullscreen()
      },
      onWheel: (event: WheelEvent) => {
        if (!canAdjustVolume || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
        // Trackpads send many small deltas; one notch of a mouse is one step.
        wheel.current += event.deltaY
        if (Math.abs(wheel.current) < WHEEL_DISTANCE) return
        const direction = wheel.current < 0 ? 1 : -1
        wheel.current = 0
        // Scrolling never amplifies by accident: above 100% only the slider goes up.
        const next = Math.min(Math.max(1, volume), Math.max(0, volume + direction * WHEEL_STEP))
        onVolumeChange(Math.round(next * 100) / 100)
        if (muted && direction > 0) onUnmute()
        setHud(true)
        window.clearTimeout(hudTimer.current)
        hudTimer.current = window.setTimeout(() => setHud(false), 900)
      },
    },
  }
}
