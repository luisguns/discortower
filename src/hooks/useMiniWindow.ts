import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

export type MiniCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

const DRAG_DISTANCE = 6

// A small window that can be dragged and always rests in one of the corners,
// so it never ends up half outside the screen or lost after a resize.
export const useMiniWindow = (enabled: boolean) => {
  const [corner, setCorner] = useState<MiniCorner>('bottom-right')
  const dragged = useRef(false)
  const stop = useRef<(() => void) | null>(null)

  useEffect(() => () => stop.current?.(), [enabled])

  const handlers = enabled ? {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      const element = event.currentTarget
      const target = event.target as HTMLElement
      // Menus and dialogs opened from the window are portals: they bubble here too.
      if (event.button !== 0 || !element.contains(target) || target.closest('[role="dialog"], .call-notices')) return
      stop.current?.()
      dragged.current = false
      const { pointerId, clientX, clientY } = event

      // On the window: a quick movement leaves the element before the first event.
      const move = (next: PointerEvent) => {
        if (next.pointerId !== pointerId) return
        const x = next.clientX - clientX
        const y = next.clientY - clientY
        if (!dragged.current) {
          if (Math.hypot(x, y) < DRAG_DISTANCE) return
          dragged.current = true
          element.setPointerCapture(pointerId)
          element.classList.add('is-dragging')
        }
        element.style.transform = `translate(${x}px, ${y}px)`
      }
      const end = (next: PointerEvent) => {
        if (next.pointerId !== pointerId) return
        const rect = element.getBoundingClientRect()
        stop.current?.()
        if (!dragged.current || next.type === 'pointercancel') return
        const vertical = rect.top + rect.height / 2 < window.innerHeight / 2 ? 'top' : 'bottom'
        const horizontal = rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right'
        setCorner(`${vertical}-${horizontal}`)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
      stop.current = () => {
        stop.current = null
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        element.style.transform = ''
        element.classList.remove('is-dragging')
      }
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      // Releasing a drag also clicks; keyboard clicks (detail 0) are always real.
      if (!dragged.current || event.detail === 0) return
      dragged.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  } : {}

  return { corner, handlers }
}
