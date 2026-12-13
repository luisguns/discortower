import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useSwipeDown } from '../../hooks/useSwipeDown'
import type { ContextMenuPoint } from '../../types'
import { VolumeControl } from '../AudioControls/VolumeControl'
import { Icon, type IconName } from './Icon'

const EDGE = 8

// A fullscreen element hides everything outside it, so the menu has to live there.
const menuRoot = () => {
  const element = document.fullscreenElement
  return element && element !== document.documentElement ? element : document.body
}

interface ActionMenuProps {
  label: string
  point: ContextMenuPoint
  title?: ReactNode
  subtitle?: ReactNode
  leading?: ReactNode
  className?: string
  /** Opens upwards and centered on the point, for buttons at the bottom of the screen. */
  above?: boolean
  onClose: () => void
  children: ReactNode
}

export const ActionMenu = ({ label, point, title, subtitle, leading, className = '', above = false, onClose, children }: ActionMenuProps) => {
  const menuRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const swipe = useSwipeDown(onClose)

  // Measured on every render because the content of a menu can change while open.
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    // Changing page removes the focused button; keep the keyboard in the menu.
    if (document.activeElement === document.body) menu.focus({ preventScroll: true })
    const left = above ? point.x - menu.offsetWidth / 2 : point.x
    const top = above ? point.y - menu.offsetHeight : point.y
    menu.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - menu.offsetWidth - EDGE))}px`
    menu.style.top = `${Math.max(EDGE, Math.min(top, window.innerHeight - menu.offsetHeight - EDGE))}px`
  })

  useEffect(() => {
    const opener = document.activeElement
    const menu = menuRef.current
    if (menu && !menu.contains(document.activeElement)) menu.focus({ preventScroll: true })
    const close = () => closeRef.current()
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', close)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  const moveFocus = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    if (event.target instanceof HTMLInputElement) return
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])]
    if (!items.length) return
    event.preventDefault()
    const current = items.indexOf(document.activeElement as HTMLElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    items[current < 0 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length].focus()
  }

  return createPortal(
    <>
      <button
        aria-label={`Fechar ${label}`}
        className="action-menu-backdrop"
        onClick={onClose}
        onContextMenu={(event) => { event.preventDefault(); onClose() }}
        tabIndex={-1}
        type="button"
      />
      <section
        aria-label={label}
        className={`action-menu ${className}`}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={moveFocus}
        ref={menuRef}
        role="dialog"
        tabIndex={-1}
      >
        {title && (
          <header {...swipe}>
            {leading}
            <span><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</span>
          </header>
        )}
        {children}
      </section>
    </>,
    menuRoot(),
  )
}

export const ActionMenuItem = ({
  icon,
  label,
  detail,
  hint,
  active,
  danger,
  disabled,
  onClick,
}: {
  icon: IconName
  label: string
  detail?: string
  hint?: string
  active?: boolean
  danger?: boolean
  disabled?: boolean
  onClick: () => void
}) => (
  <button
    aria-pressed={active}
    className={`action-menu__item ${danger ? 'action-menu__item--danger' : ''}`}
    disabled={disabled}
    onClick={onClick}
    type="button"
  >
    <Icon name={icon} />
    <span>{label}{detail && <small>{detail}</small>}</span>
    {hint && <kbd>{hint}</kbd>}
  </button>
)

const PRESETS = [0.5, 1, 1.5, 2]

export const ActionMenuVolume = ({
  label,
  value,
  muted,
  onChange,
  onMuteToggle,
}: {
  label: string
  value: number
  muted: boolean
  onChange: (value: number) => void
  onMuteToggle: () => void
}) => (
  <div className="action-menu__volume">
    <p>Volume <small>só muda para você</small></p>
    <VolumeControl label={label} muted={muted} onChange={onChange} onMuteToggle={onMuteToggle} value={value} />
    <div aria-label="Volumes prontos" role="group">
      {PRESETS.map((preset) => (
        <button aria-pressed={!muted && Math.abs(value - preset) < 0.005} key={preset} onClick={() => onChange(preset)} type="button">
          {preset * 100}%
        </button>
      ))}
    </div>
  </div>
)
