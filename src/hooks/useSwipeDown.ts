import { useRef, type PointerEvent } from 'react'

const SWIPE_DISTANCE = 48

// On phones the side panels are bottom sheets: dragging the header down closes them.
export const useSwipeDown = (onClose: () => void) => {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onPointerDown: (event: PointerEvent) => {
      start.current = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null
    },
    onPointerUp: (event: PointerEvent) => {
      const from = start.current
      start.current = null
      if (!from || window.innerWidth > 720) return
      const down = event.clientY - from.y
      if (down >= SWIPE_DISTANCE && down > Math.abs(event.clientX - from.x)) onClose()
    },
    onPointerCancel: () => { start.current = null },
  }
}
