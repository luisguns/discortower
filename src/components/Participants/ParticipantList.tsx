import { useRef } from 'react'
import { Track, type Participant, type Room } from '@gunns-dev/control-tower-client'
import type { ContextMenuPoint, ProfileNameStyle, RemoteVoice } from '../../types'
import { useParticipantVolume } from '../../hooks/useParticipantVolume'
import { useSwipeDown } from '../../hooks/useSwipeDown'
import { DEFAULT_VOICE_VOLUME } from '../../storage/preferences'
import { participantAvatarFromMetadata, participantNameStyleFromMetadata } from '../../services/profile'
import { Icon } from '../ui/Icon'
import { ProfileAvatar } from '../ui/ProfileAvatar'
import { StyledProfileName } from '../ui/StyledProfileName'

interface ParticipantListProps {
  room: Room
  participants: Participant[]
  remoteVoices: RemoteVoice[]
  activeSpeakerIds: Set<string>
  avatars: Map<string, string>
  localAvatarDataUrl?: string
  open: boolean
  onClose: () => void
  onParticipantMenu: (participantId: string, point: ContextMenuPoint) => void
}

const menuPoint = (element: HTMLElement): ContextMenuPoint => {
  const rect = element.getBoundingClientRect()
  return { x: rect.left - 312, y: rect.top }
}

const ParticipantRow = ({
  id,
  name,
  avatarDataUrl,
  nameStyle,
  detail,
  muted,
  speaking,
  isLocal = false,
  onParticipantMenu,
}: {
  id: string
  name: string
  avatarDataUrl?: string
  nameStyle?: ProfileNameStyle
  detail: string
  muted: boolean
  speaking: boolean
  isLocal?: boolean
  onParticipantMenu: (participantId: string, point: ContextMenuPoint) => void
}) => {
  const [volume, setVolume] = useParticipantVolume(id, 'voice')
  const audibleVolume = useRef(volume || 1)
  if (volume > 0) audibleVolume.current = volume
  const silenced = !isLocal && volume === 0
  const percentage = Math.round(volume * 100)
  const status = silenced ? 'Silenciado para você' : speaking ? 'Falando agora' : detail

  return (
    <li className={`participant ${speaking ? 'participant--speaking' : ''}`}>
      <button
        className="participant__summary"
        onClick={(event) => onParticipantMenu(id, menuPoint(event.currentTarget))}
        onContextMenu={(event) => {
          event.preventDefault()
          onParticipantMenu(id, { x: event.clientX, y: event.clientY })
        }}
        title={isLocal ? undefined : `Ajustar volume de ${name}`}
        type="button"
      >
        <ProfileAvatar avatarDataUrl={avatarDataUrl} className="participant__avatar" name={name} />
        <span className="participant__identity">
          <StyledProfileName style={nameStyle}>{name}</StyledProfileName>
          <small>{status}{!isLocal && !silenced && volume !== DEFAULT_VOICE_VOLUME ? ` · ${percentage}%` : ''}</small>
        </span>
        {muted && <span aria-label="Microfone desligado" className="participant__mic participant__mic--muted" role="img"><Icon name="micOff" /></span>}
      </button>
      {!isLocal && (
        <button
          aria-label={silenced ? `Voltar a ouvir ${name}` : `Silenciar ${name} só para mim`}
          aria-pressed={silenced}
          className={`participant__quick-mute ${silenced ? 'is-active' : ''}`}
          data-tip={silenced ? 'Voltar a ouvir' : 'Silenciar só para mim'}
          onClick={() => setVolume(silenced ? audibleVolume.current : 0)}
          type="button"
        >
          <Icon name={silenced ? 'volumeOff' : 'audio'} />
        </button>
      )}
    </li>
  )
}

export const ParticipantList = ({
  room,
  participants,
  remoteVoices,
  activeSpeakerIds,
  avatars,
  localAvatarDataUrl,
  open,
  onClose,
  onParticipantMenu,
}: ParticipantListProps) => {
  const swipe = useSwipeDown(onClose)
  const local = room.localParticipant
  const localName = local.name || local.identity
  const localPublication = local.getTrackPublication(Track.Source.Microphone)
  const localMuted = !local.isMicrophoneEnabled || localPublication?.isMuted === true

  return (
    <aside aria-hidden={!open} aria-label="Participantes da call" className={`participants-panel ${open ? 'is-open' : ''}`}>
      <div className="panel-heading" {...swipe}>
        <span><Icon name="users" /> Pessoas na call</span>
        <div><b>{participants.length}</b><button aria-label="Fechar participantes" className="icon-button" onClick={onClose} type="button"><Icon name="x" /></button></div>
      </div>

      <ul className="participants-list">
        <ParticipantRow
          detail="Você"
          avatarDataUrl={localAvatarDataUrl ?? avatars.get(local.identity) ?? participantAvatarFromMetadata(local.metadata)}
          nameStyle={participantNameStyleFromMetadata(local.metadata)}
          id={local.identity}
          isLocal
          muted={localMuted}
          name={localName}
          onParticipantMenu={onParticipantMenu}
          speaking={activeSpeakerIds.has(local.identity)}
        />
        {remoteVoices.map((voice) => {
          const name = voice.participant.name || voice.participant.identity
          return (
            <ParticipantRow
              detail={voice.track ? 'Na call' : 'Sem microfone'}
              avatarDataUrl={avatars.get(voice.participant.identity) ?? participantAvatarFromMetadata(voice.participant.metadata)}
              nameStyle={participantNameStyleFromMetadata(voice.participant.metadata)}
              id={voice.participant.identity}
              key={voice.id}
              muted={voice.muted}
              name={name}
              onParticipantMenu={onParticipantMenu}
              speaking={activeSpeakerIds.has(voice.participant.identity)}
            />
          )
        })}
      </ul>

      {participants.length === 1 && (
        <div className="participants-empty"><span className="signal-bars" aria-hidden="true"><i /><i /><i /></span><p>Só você por enquanto.</p><small>Use “Convidar”, no topo, para chamar alguém.</small></div>
      )}
    </aside>
  )
}
