import type { ContextMenuPoint, GalleryLayoutMode } from '../../types'
import { ActionMenu } from '../ui/ActionMenu'
import { Icon } from '../ui/Icon'

const options: Array<{
  id: GalleryLayoutMode
  label: string
  detail: string
}> = [
  {
    id: 'expanded',
    label: 'Preencher',
    detail: 'Mais altura, cards até 4:3.',
  },
  {
    id: 'cinema',
    label: 'Priorizar 16:9',
    detail: 'Mantém o enquadramento widescreen.',
  },
]

export const GalleryLayoutMenu = ({
  layout,
  point,
  onChange,
  onClose,
}: {
  layout: GalleryLayoutMode
  point: ContextMenuPoint
  onChange: (layout: GalleryLayoutMode) => void
  onClose: () => void
}) => (
      <ActionMenu
        className="gallery-layout-menu"
        label="Organização das câmeras"
        leading={<span className="action-menu__avatar"><Icon name="layout" /></span>}
        onClose={onClose}
        point={point}
        subtitle="Só muda para você"
        title="Organizar câmeras"
      >
        <div aria-label="Escolher layout" className="gallery-layout-menu__options" role="radiogroup">
          {options.map((option) => (
            <button
              aria-checked={layout === option.id}
              className={layout === option.id ? 'is-active' : ''}
              key={option.id}
              onClick={() => {
                onChange(option.id)
                onClose()
              }}
              role="radio"
              type="button"
            >
              <span className={`gallery-layout-preview gallery-layout-preview--${option.id}`} aria-hidden="true"><i /><i /><i /></span>
              <span><strong>{option.label}</strong><small>{option.detail}</small></span>
              <i className="gallery-layout-menu__check" aria-hidden="true" />
            </button>
          ))}
        </div>
      </ActionMenu>
)
