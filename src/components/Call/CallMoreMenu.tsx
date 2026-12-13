import type { ContextMenuPoint } from '../../types'
import { ActionMenu, ActionMenuItem } from '../ui/ActionMenu'

export const CallMoreMenu = ({
  point,
  onExportDiagnostics,
  onLogout,
  onClose,
}: {
  point: ContextMenuPoint
  onExportDiagnostics: () => void
  onLogout: () => void
  onClose: () => void
}) => (
  <ActionMenu above label="Mais opções" onClose={onClose} point={point}>
    <ActionMenuItem
      detail="Salva um diagnóstico neste aparelho, sem gravar voz"
      icon="headphones"
      label="O áudio cortou agora"
      onClick={() => { onClose(); onExportDiagnostics() }}
    />
    <ActionMenuItem
      danger
      detail="Encerra a call e desconecta do splotys"
      icon="logout"
      label="Sair da conta"
      onClick={() => { onClose(); onLogout() }}
    />
  </ActionMenu>
)
