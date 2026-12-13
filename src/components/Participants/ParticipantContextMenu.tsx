import { useRef } from 'react'
import { useParticipantVolume } from '../../hooks/useParticipantVolume'
import type { ContextMenuPoint, ParticipantMedia, RemoteVoice } from '../../types'
import { ActionMenu, ActionMenuItem, ActionMenuVolume } from '../ui/ActionMenu'
import { ProfileAvatar } from '../ui/ProfileAvatar'

export const ParticipantContextMenu = ({
  participant,
  voice,
  point,
  onClose,
  onMicrophoneToggle,
  onCameraToggle,
  onScreenToggle,
  sharingScreen,
  onSettingsOpen,
}: {
  participant: ParticipantMedia
  voice?: RemoteVoice
  point: ContextMenuPoint
  onClose: () => void
  onMicrophoneToggle: () => void
  onCameraToggle: () => void
  onScreenToggle: () => void
  sharingScreen: boolean
  onSettingsOpen: () => void
}) => {
  const [volume, setVolume] = useParticipantVolume(participant.id, 'voice')
  const audibleVolume = useRef(volume || 1)
  if (volume > 0) audibleVolume.current = volume
  const toggleMute = () => setVolume(volume > 0 ? 0 : audibleVolume.current)
  const run = (action: () => void) => () => {
    onClose()
    action()
  }

  const subtitle = participant.isLocal
    ? 'Você'
    : !voice?.track ? 'Sem microfone' : participant.microphoneMuted ? 'Microfone desligado' : 'Na call'

  return (
    <ActionMenu
      label={`Opções de ${participant.name}`}
      leading={<ProfileAvatar avatarDataUrl={participant.avatarDataUrl} className="action-menu__avatar" name={participant.name} />}
      onClose={onClose}
      point={point}
      subtitle={subtitle}
      title={participant.name}
    >
      {participant.isLocal ? (
        <>
          <ActionMenuItem
            icon={participant.microphoneMuted ? 'micOff' : 'mic'}
            label={participant.microphoneMuted ? 'Ligar microfone' : 'Desligar microfone'}
            onClick={run(onMicrophoneToggle)}
          />
          <ActionMenuItem
            icon={participant.cameraEnabled ? 'camera' : 'cameraOff'}
            label={participant.cameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
            onClick={run(onCameraToggle)}
          />
          <ActionMenuItem icon="screen" label={sharingScreen ? 'Parar de transmitir' : 'Transmitir tela'} onClick={run(onScreenToggle)} />
          <ActionMenuItem icon="settings" label="Ajustes de áudio e vídeo" onClick={run(onSettingsOpen)} />
        </>
      ) : (
        <>
          <ActionMenuVolume
            label={`Volume do microfone de ${participant.name}`}
            muted={volume === 0}
            onChange={setVolume}
            onMuteToggle={toggleMute}
            value={volume}
          />
          <hr />
          <ActionMenuItem
            active={volume === 0}
            icon={volume === 0 ? 'audio' : 'volumeOff'}
            label={volume === 0 ? 'Voltar a ouvir' : 'Silenciar só para mim'}
            onClick={toggleMute}
          />
        </>
      )}
    </ActionMenu>
  )
}
