import { isStreamQualityAllowed, streamQualityPresets } from '../../services/livekit'
import type { ContextMenuPoint, StreamQualityId } from '../../types'
import { ActionMenu, ActionMenuItem } from '../ui/ActionMenu'
import { Icon } from '../ui/Icon'

const details: Record<StreamQualityId, string> = {
  '1080p60': 'Mais fluida, para jogos',
  '1080p30': 'Nítida e mais leve',
  '720p30': 'Internet mais lenta',
}
const order: StreamQualityId[] = ['1080p60', '1080p30', '720p30']

const uploadLabel = (quality: StreamQualityId) =>
  `${(streamQualityPresets[quality].preset.encoding.maxBitrate / 1_000_000).toLocaleString('pt-BR')} Mbps`

/** Picks the resolution right before sharing; the window picker comes next. */
export const ScreenShareMenu = ({
  quality,
  maxQuality,
  point,
  above,
  onStart,
  onClose,
}: {
  quality: StreamQualityId
  maxQuality: StreamQualityId
  point: ContextMenuPoint
  above?: boolean
  onStart: (quality: StreamQualityId) => void
  onClose: () => void
}) => {
  const allowed = order.filter((id) => isStreamQualityAllowed(id, maxQuality))
  return (
    <ActionMenu
      above={above}
      label="Escolher resolução da transmissão"
      leading={<span className="action-menu__avatar"><Icon name="screen" /></span>}
      onClose={onClose}
      point={point}
      subtitle="Escolha a resolução para começar"
      title="Transmitir tela"
    >
      {allowed.map((id) => (
        <ActionMenuItem
          active={id === quality}
          detail={`${details[id]} · ${uploadLabel(id)}`}
          hint={id === quality ? 'Última' : undefined}
          icon="screen"
          key={id}
          label={streamQualityPresets[id].label}
          onClick={() => { onClose(); onStart(id) }}
        />
      ))}
      {allowed.length < order.length && (
        <p className="action-menu__note">Sua conta transmite em até {streamQualityPresets[maxQuality].label}.</p>
      )}
    </ActionMenu>
  )
}
