import { startAudioDiagnostics, exportAudioDiagnostics } from '../../services/audioDiagnostics'
import { observe, reportFailure } from '../../services/observability'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RoomEvent, type Room } from '@gunns-dev/control-tower-client'
import { useAudioDevices } from '../../hooks/useAudioDevices'
import { useAppUpdater } from '../../hooks/useAppUpdater'
import { useCallShortcuts } from '../../hooks/useCallShortcuts'
import { useDesktopGameOverlay } from '../../hooks/useDesktopGameOverlay'
import { useDesktopPerformanceMode } from '../../hooks/useDesktopPerformanceMode'
import { useMiniWindow } from '../../hooks/useMiniWindow'
import { useMicrophoneMonitor } from '../../hooks/useMicrophoneMonitor'
import { useRoomSnapshot } from '../../hooks/useRoomSnapshot'
import { microphoneCaptureOptions, useMicrophoneProcessing } from '../../hooks/useMicrophoneProcessing'
import { useParticipantProfiles } from '../../hooks/useParticipantProfiles'
import { useRoomChat } from '../../hooks/useRoomChat'
import { useScreenShare } from '../../hooks/useScreenShare'
import { playCallSound, primeCallSounds } from '../../services/callSounds'
import { formatShortcutBinding } from '../../services/shortcuts'
import { isStreamQualityAllowed } from '../../services/livekit'
import {
  getCallSoundsEnabled,
  getGameOverlayEnabled,
  getGalleryLayout,
  getStreamQuality,
  saveCallSoundsEnabled,
  saveGameOverlayEnabled,
  saveGalleryLayout,
  saveMicrophoneMuted,
  saveStreamQuality,
} from '../../storage/preferences'
import type {
  ChannelSummary,
  ConnectionStatus,
  ContextMenuPoint,
  GalleryLayoutMode,
  SocialOverview,
  StreamQualityId,
} from '../../types'
import { ChannelMenu, type ChannelActions, type ChannelMenuPage } from '../Channels/ChannelMenu'
import { ChatPanel } from '../Chat/ChatPanel'
import { ParticipantAudioLayer } from '../Participants/ParticipantAudioLayer'
import { ParticipantContextMenu } from '../Participants/ParticipantContextMenu'
import { GalleryLayoutMenu } from '../Participants/GalleryLayoutMenu'
import { ParticipantList } from '../Participants/ParticipantList'
import { ScreenShareMenu } from '../ScreenShare/ScreenShareMenu'
import { ScreenShareStage } from '../ScreenShare/ScreenShareStage'
import { SettingsModal } from '../Settings/SettingsModal'
import { BrandMark } from '../ui/BrandMark'
import { CallMiniBar } from './CallMiniBar'
import { CallMoreMenu } from './CallMoreMenu'
import { ActionMenuItem } from '../ui/ActionMenu'
import { Icon, type IconName } from '../ui/Icon'

type ChannelMenuTarget = { channelId: string; point: ContextMenuPoint; page?: ChannelMenuPage }

interface CallScreenProps {
  room: Room
  roomCode: string
  channelId: string
  channels: ChannelSummary[]
  social: SocialOverview
  channelActions: ChannelActions
  /** Also opened by the channel list, which lives outside this screen. */
  channelMenu: ChannelMenuTarget | null
  onChannelMenuChange: (target: ChannelMenuTarget | null) => void
  localAvatarDataUrl?: string
  maxScreenShareQuality?: StreamQualityId
  status: ConnectionStatus
  microphoneError: string
  microphoneStarting: boolean
  onMicrophoneErrorChange: (message: string) => void
  /** The call runs in a small window while the rest of the app is in use. */
  minimized?: boolean
  onMinimize?: () => void
  onRestore?: () => void
  onLeave: () => Promise<void>
  onLogout: () => Promise<void>
  sidebarVisible?: boolean
  fullscreen?: boolean
  onToggleSidebar?: () => void
  onToggleFullscreen?: () => void
}

interface ControlButtonProps {
  icon: IconName
  label: string
  detail: string
  shortcut?: string
  expanded?: boolean
  active?: boolean
  muted?: boolean
  danger?: boolean
  disabled?: boolean
  error?: boolean
  onClick: () => void
}

const ControlButton = ({
  icon,
  label,
  detail,
  shortcut,
  expanded,
  active,
  muted,
  danger,
  disabled,
  error,
  onClick,
}: ControlButtonProps) => (
  <button
    aria-expanded={expanded}
    aria-label={`${label}: ${detail}`}
    className={`call-control ${active ? 'call-control--active' : ''} ${muted ? 'call-control--muted' : ''} ${danger ? 'call-control--danger' : ''} ${error ? 'call-control--error' : ''}`}
    data-tip={expanded ? undefined : shortcut ? `${detail} · ${formatShortcutBinding(shortcut)}` : detail}
    disabled={disabled}
    onClick={onClick}
    type="button"
  >
    <span className="call-control__icon"><Icon name={icon} /></span>
    <strong>{label}</strong>
  </button>
)

const Notice = ({
  children,
  warning = false,
  actionLabel,
  onAction,
  onClose,
}: {
  children: React.ReactNode
  warning?: boolean
  actionLabel?: string
  onAction?: () => void
  onClose: () => void
}) => (
  <div className={`notice ${warning ? 'notice--warning' : ''}`} role={warning ? 'alert' : 'status'}>
    <Icon name={warning ? 'warning' : 'check'} />
    <span>{children}</span>
    {actionLabel && onAction && (
      <button className="notice__action" onClick={onAction} type="button">{actionLabel}</button>
    )}
    <button aria-label="Fechar aviso" onClick={onClose} title="Fechar aviso" type="button">
      <Icon name="x" />
    </button>
  </div>
)

// The side panel only opens by itself when the stream still gets enough room.
const hasRoomForPanel = () => window.innerWidth >= 1180

const connectionLabel: Record<ConnectionStatus, string> = {
  connecting: 'Conectando',
  connected: 'Conectado',
  reconnecting: 'Reconectando',
  disconnected: 'Desconectado',
  error: 'Erro',
}

export const CallScreen = ({
  room,
  roomCode,
  channelId,
  channels,
  social,
  channelActions,
  channelMenu,
  onChannelMenuChange,
  localAvatarDataUrl,
  maxScreenShareQuality = '720p30',
  status,
  microphoneError,
  microphoneStarting,
  onMicrophoneErrorChange,
  minimized = false,
  onMinimize,
  onRestore,
  onLeave,
  onLogout,
  sidebarVisible = true,
  fullscreen = false,
  onToggleSidebar,
  onToggleFullscreen,
}: CallScreenProps) => {
  useEffect(() => startAudioDiagnostics(room), [room])
  const snapshot = useRoomSnapshot(room)
  // Avatars arrive over the RTC data channel (not the token), so overlay them
  // onto the snapshot/chat by participant identity as they land.
  const avatars = useParticipantProfiles(room, localAvatarDataUrl)
  useDesktopPerformanceMode(room)
  const devices = useAudioDevices(room)
  const microphoneProcessing = useMicrophoneProcessing(room)
  const microphoneMonitor = useMicrophoneMonitor(
    room,
    devices.preferences.voiceOutputId,
    devices.selectedInput,
  )
  const chat = useRoomChat(room)
  const [deafened, setDeafened] = useState(false)
  const [callSoundsEnabled, setCallSoundsEnabled] = useState(getCallSoundsEnabled)
  const [gameOverlayEnabled, setGameOverlayEnabled] = useState(getGameOverlayEnabled)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [quality, setQuality] = useState<StreamQualityId>(getStreamQuality)
  const [galleryLayout, setGalleryLayout] = useState<GalleryLayoutMode>(getGalleryLayout)
  const [layoutMenuPoint, setLayoutMenuPoint] = useState<ContextMenuPoint | null>(null)
  const [micBusy, setMicBusy] = useState(false)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [callLimitNotice, setCallLimitNotice] = useState('')
  const [doneNotice, setDoneNotice] = useState('')
  const [shareMenu, setShareMenu] = useState<{ point: ContextMenuPoint; above?: boolean } | null>(null)
  const shareRef = useRef<HTMLDivElement>(null)
  const [audioBlocked, setAudioBlocked] = useState(!room.canPlaybackAudio)
  const [participantsOpen, setParticipantsOpen] = useState(hasRoomForPanel)
  const [morePoint, setMorePoint] = useState<ContextMenuPoint | null>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const [theater, setTheater] = useState(false)
  const beforeTheater = useRef({ sidebar: false, participants: false })
  const [chatOpen, setChatOpen] = useState(false)
  const chatVisible = chatOpen && !minimized
  const mini = useMiniWindow(minimized)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const lastSeenMessageId = useRef('')
  const [participantMenu, setParticipantMenu] = useState<{
    participantId: string
    point: ContextMenuPoint
  } | null>(null)
  const effectiveQuality = isStreamQualityAllowed(quality, maxScreenShareQuality) ? quality : maxScreenShareQuality
  const screenShare = useScreenShare(room, effectiveQuality)
  const updater = useAppUpdater()
  const micEnabled = room.localParticipant.isMicrophoneEnabled
  const cameraEnabled = room.localParticipant.isCameraEnabled
  useEffect(() => { setParticipantsOpen(hasRoomForPanel()) }, [room])
  useDesktopGameOverlay(room, gameOverlayEnabled, avatars, localAvatarDataUrl)

  const participantMedia = useMemo(
    () =>
      snapshot.participantMedia.map((participant) => ({
        ...participant,
        avatarDataUrl:
          (participant.isLocal ? localAvatarDataUrl : avatars.get(participant.id)) ??
          participant.avatarDataUrl,
      })),
    [snapshot.participantMedia, avatars, localAvatarDataUrl],
  )

  const chatMessages = useMemo(
    () =>
      chat.messages.map((message) => ({
        ...message,
        senderAvatarUrl:
          (message.isLocal ? localAvatarDataUrl : avatars.get(message.senderIdentity)) ??
          message.senderAvatarUrl,
      })),
    [chat.messages, avatars, localAvatarDataUrl],
  )

  useEffect(() => {
    if (snapshot.participants.length > 1 && callLimitNotice.includes('sozinho')) setCallLimitNotice('')
  }, [callLimitNotice, snapshot.participants.length])

  useEffect(() => {
    const handleSystemMessage = (payload: Uint8Array, _participant: unknown, _kind: unknown, topic?: string) => {
      if (topic !== 'system.call-limit') return
      try {
        const message = JSON.parse(new TextDecoder().decode(payload)) as { type?: string; disconnectAt?: string }
        if (message.type === 'solo_timeout_warning') setCallLimitNotice('Você está sozinho nesta call. Se ninguém entrar, a conexão será encerrada em um minuto.')
        if (message.type === 'max_duration_warning') setCallLimitNotice('Esta call atingirá o limite de seis horas em breve.')
      } catch { /* ignore malformed system packets */ }
    }
    room.on(RoomEvent.DataReceived, handleSystemMessage as never)
    return () => { room.off(RoomEvent.DataReceived, handleSystemMessage as never) }
  }, [room])

  useEffect(() => {
    const handleParticipantConnected = () => playCallSound('join')
    const handleParticipantDisconnected = () => playCallSound('leave')

    room.on(RoomEvent.ParticipantConnected, handleParticipantConnected)
    room.on(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected)
    playCallSound('join')

    return () => {
      room.off(RoomEvent.ParticipantConnected, handleParticipantConnected)
      room.off(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected)
    }
  }, [room])

  useEffect(() => {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return

    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Sala ${roomCode}`,
      artist: 'splotys',
      album: 'Call em andamento',
    })
    try {
      navigator.mediaSession.playbackState = 'playing'
    } catch {
      // Some mobile browsers expose Media Session without a writable state.
    }

    return () => {
      navigator.mediaSession.metadata = null
      try {
        navigator.mediaSession.playbackState = 'none'
      } catch {
        // The call teardown still disconnects every LiveKit track.
      }
    }
  }, [roomCode])

  useEffect(() => {
    const previousIndex = lastSeenMessageId.current
      ? chat.messages.findIndex((message) => message.id === lastSeenMessageId.current)
      : -1
    const added = chat.messages.slice(previousIndex + 1)
    if (!chatVisible) {
      setUnreadMessages((current) => current + added.filter((message) => !message.isLocal).length)
    }
    lastSeenMessageId.current = chat.messages.at(-1)?.id ?? ''
  }, [chat.messages, chatVisible])

  useEffect(() => { if (chatVisible) setUnreadMessages(0) }, [chatVisible])

  // Anything open belongs to the full screen; it would float over the next page.
  useEffect(() => {
    if (!minimized) return
    setParticipantMenu(null)
    setLayoutMenuPoint(null)
    setShareMenu(null)
    setMorePoint(null)
    setSettingsOpen(false)
  }, [minimized])

  useEffect(() => {
    const handlePlayback = (playing: boolean) => setAudioBlocked(!playing)
    room.on(RoomEvent.AudioPlaybackStatusChanged, handlePlayback)
    setAudioBlocked(!room.canPlaybackAudio)
    return () => {
      room.off(RoomEvent.AudioPlaybackStatusChanged, handlePlayback)
    }
  }, [room])

  const toggleMicrophone = useCallback(async () => {
    if (micBusy || microphoneStarting || status === 'reconnecting') return
    setMicBusy(true)
    try {
      const enabling = !room.localParticipant.isMicrophoneEnabled
      await room.localParticipant.setMicrophoneEnabled(
        enabling,
        microphoneCaptureOptions(),
      )
      observe('microphone.toggled', { enabled: enabling })
      saveMicrophoneMuted(!enabling)
      onMicrophoneErrorChange('')
      playCallSound(enabling ? 'unmute' : 'mute')
    } catch (error) {
      reportFailure('microphone.toggle', error)
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        onMicrophoneErrorChange(
          window.splotysDesktop?.platform === 'win32'
            ? 'Permissão do microfone negada. Libere o acesso no Windows e tente novamente.'
            : 'Permissão do microfone negada. Libere o acesso no navegador.',
        )
      } else {
        onMicrophoneErrorChange('Não foi possível alterar o estado do microfone.')
      }
    } finally {
      setMicBusy(false)
    }
  }, [micBusy, microphoneStarting, onMicrophoneErrorChange, room, status])

  const toggleCamera = useCallback(async () => {
    if (cameraBusy || status === 'reconnecting') return
    setCameraBusy(true)
    setCameraError('')
    try {
      await room.localParticipant.setCameraEnabled(!room.localParticipant.isCameraEnabled)
      observe('camera.toggled', { enabled: room.localParticipant.isCameraEnabled })
    } catch (error) {
      reportFailure('camera.toggle', error)
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        setCameraError('Permissão da câmera negada. Libere o acesso no navegador.')
      } else if (error instanceof DOMException && error.name === 'NotFoundError') {
        setCameraError('Nenhuma câmera foi encontrada neste dispositivo.')
      } else {
        setCameraError('Não foi possível alterar o estado da câmera.')
      }
    } finally {
      setCameraBusy(false)
    }
  }, [cameraBusy, room, status])

  const changeQuality = (nextQuality: StreamQualityId) => {
    const allowedQuality = isStreamQualityAllowed(nextQuality, maxScreenShareQuality) ? nextQuality : maxScreenShareQuality
    setQuality(allowedQuality)
    saveStreamQuality(allowedQuality)
  }

  const changeCallSounds = (enabled: boolean) => {
    if (!enabled) playCallSound('mute')
    saveCallSoundsEnabled(enabled)
    setCallSoundsEnabled(enabled)
    if (enabled) {
      primeCallSounds()
      playCallSound('unmute')
    }
  }

  const changeGameOverlay = (enabled: boolean) => {
    saveGameOverlayEnabled(enabled)
    setGameOverlayEnabled(enabled)
  }

  const toggleDeafen = useCallback(() => {
    setDeafened((current) => {
      const next = !current
      playCallSound(next ? 'deafen' : 'undeafen')
      return next
    })
  }, [])

  // The resolution is picked first; without support, start() explains why.
  const toggleScreenShare = (point: ContextMenuPoint, above = false) => {
    if (screenShare.isStarting || status === 'reconnecting') return
    if (screenShare.isSharing) void screenShare.stop()
    else if (screenShare.isSupported) setShareMenu({ point, above })
    else void screenShare.start()
  }

  const startScreenShare = (nextQuality: StreamQualityId) => {
    changeQuality(nextQuality)
    void screenShare.start(nextQuality)
  }

  const currentChannel = channels.find((channel) => channel.id === channelId)
  const menuChannel = channelMenu ? channels.find((channel) => channel.id === channelMenu.channelId) : undefined
  const openCallMenu = (point: ContextMenuPoint) => onChannelMenuChange({ channelId, point })
  const closeChannelMenu = () => onChannelMenuChange(null)
  const runFromMenu = (action: () => void) => () => {
    closeChannelMenu()
    action()
  }

  // Right-click anywhere that has no menu of its own.
  const handleCallContextMenu = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (event.defaultPrevented || !currentChannel || !event.currentTarget.contains(target)) return
    if (target.closest('input, textarea, .chat-panel, [role="dialog"]')) return
    event.preventDefault()
    openCallMenu({ x: event.clientX, y: event.clientY })
  }

  useEffect(() => {
    if (!doneNotice) return
    const timer = window.setTimeout(() => setDoneNotice(''), 4200)
    return () => window.clearTimeout(timer)
  }, [doneNotice])

  const enableAudio = async () => {
    try {
      await room.startAudio()
      setAudioBlocked(false)
    } catch (error) {
      reportFailure('audio.unlock', error)
      setAudioBlocked(true)
    }
  }

  const leaveCall = useCallback(async () => {
    // Disconnect owns all media cleanup; never wait for the capture/SFU first.
    await onLeave()
  }, [onLeave])

  const shortcuts = useCallShortcuts({
    microphone: () => void toggleMicrophone(),
    deafen: toggleDeafen,
    camera: () => void toggleCamera(),
    screenShare: () => {
      if (screenShare.isStarting || status === 'reconnecting') return
      void (screenShare.isSharing ? screenShare.stop() : screenShare.start())
    },
    leave: () => void leaveCall(),
  }, !settingsOpen)

  const shortcutHint = (action: keyof typeof shortcuts.bindings) =>
    shortcuts.bindings[action] ? formatShortcutBinding(shortcuts.bindings[action]) : undefined

  const openParticipantMenu = (participantId: string, point: ContextMenuPoint) => {
    setLayoutMenuPoint(null)
    setParticipantMenu({ participantId, point })
  }

  const changeGalleryLayout = (layout: GalleryLayoutMode) => {
    setGalleryLayout(layout)
    saveGalleryLayout(layout)
  }

  const changeTheater = (next: boolean) => {
    if (next) {
      beforeTheater.current = { sidebar: sidebarVisible, participants: participantsOpen }
      if (sidebarVisible) onToggleSidebar?.()
      setParticipantsOpen(false)
      setChatOpen(false)
    } else {
      if (beforeTheater.current.sidebar && !sidebarVisible) onToggleSidebar?.()
      if (!chatOpen) setParticipantsOpen(beforeTheater.current.participants)
    }
    setTheater(next)
  }
  const hasLive = snapshot.lives.length > 0
  // Cinema mode ends with the last stream, giving the channels and people back.
  const leaveTheater = useRef(changeTheater)
  leaveTheater.current = changeTheater
  useEffect(() => {
    if (theater && !hasLive) leaveTheater.current(false)
  }, [hasLive, theater])

  const selectedParticipant = participantMenu
    ? participantMedia.find((participant) => participant.id === participantMenu.participantId)
    : undefined
  const selectedVoice = participantMenu
    ? snapshot.remoteVoices.find((voice) => voice.id === participantMenu.participantId)
    : undefined

  return (
    <main
      aria-label={minimized ? 'Call em miniatura' : undefined}
      className={minimized ? `call-shell call-mini call-mini--${mini.corner}` : `call-shell ${chatOpen ? 'call-shell--chat-open' : ''} ${participantsOpen ? 'call-shell--participants-open' : ''} ${theater ? 'call-shell--theater' : ''}`}
      onContextMenu={handleCallContextMenu}
      {...mini.handlers}
    >
      <header className="call-header">
        <div className="call-header__room">
          {onToggleSidebar && (
            <button
              aria-label={sidebarVisible ? 'Esconder canais' : 'Mostrar canais'}
              className="header-button header-button--sidebar"
              data-tip={sidebarVisible ? 'Esconder canais' : 'Mostrar canais'}
              onClick={onToggleSidebar}
              type="button"
            >
              <Icon name="sidebar" />
            </button>
          )}
          {!sidebarVisible && <BrandMark />}
          <div className="call-header__title">
            <h1>{roomCode}</h1>
            <p className={`call-status call-status--${status}`}><i /> {connectionLabel[status]}</p>
          </div>
        </div>

        <div className="call-header__actions">
          {currentChannel && (
            <button
              aria-expanded={channelMenu?.page === 'invite'}
              className="header-button header-button--invite"
              data-tip="Convidar para o canal"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                onChannelMenuChange({ channelId, page: 'invite', point: { x: rect.right - 300, y: rect.bottom + 8 } })
              }}
              type="button"
            >
              <Icon name="userPlus" />
              <span>Convidar</span>
            </button>
          )}
          {!hasLive && (
            <button
              aria-label={`Organizar câmeras: ${galleryLayout === 'cinema' ? 'Priorizar 16:9' : 'Preencher'}`}
              className={`header-button ${layoutMenuPoint ? 'is-active' : ''}`}
              data-tip="Organizar câmeras"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                setParticipantMenu(null)
                setLayoutMenuPoint((current) => current ? null : { x: rect.right - 310, y: rect.bottom + 8 })
              }}
              type="button"
            >
              <Icon name="layout" />
            </button>
          )}
          {onMinimize && (
            <button
              aria-label="Minimizar call"
              className="header-button"
              data-tip="Minimizar call"
              onClick={onMinimize}
              type="button"
            >
              <Icon name="pip" />
            </button>
          )}
          {onToggleFullscreen && (
            <button
              aria-label={fullscreen ? 'Sair da tela cheia' : 'App em tela cheia'}
              className="header-button header-button--fullscreen"
              data-tip={fullscreen ? 'Sair da tela cheia' : 'App em tela cheia'}
              onClick={onToggleFullscreen}
              type="button"
            >
              <Icon name={fullscreen ? 'collapse' : 'expand'} />
            </button>
          )}
          <button
            aria-expanded={participantsOpen}
            aria-label={`Pessoas, ${snapshot.participants.length} na call`}
            className={`header-button ${participantsOpen ? 'is-active' : ''}`}
            data-tip="Pessoas"
            onClick={() => {
              setLayoutMenuPoint(null)
              setChatOpen(false)
              setParticipantsOpen((current) => !current)
            }}
            type="button"
          >
            <Icon name="users" />
            <span>{snapshot.participants.length}</span>
          </button>
          <button
            aria-expanded={chatOpen}
            aria-label={`Chat${unreadMessages ? `, ${unreadMessages} novas mensagens` : ''}`}
            className={`header-button header-button--last ${chatOpen ? 'is-active' : ''}`}
            data-tip="Chat"
            onClick={() => {
              setLayoutMenuPoint(null)
              setParticipantsOpen(false)
              setChatOpen((current) => !current)
              setUnreadMessages(0)
            }}
            type="button"
          >
            <Icon name="chat" />
            {unreadMessages > 0 && <b>{Math.min(unreadMessages, 99)}</b>}
          </button>
        </div>
      </header>

      {audioBlocked && (
        <button className="audio-gate" onClick={() => void enableAudio()} type="button">
          <Icon name="audio" />
          <span><strong>Clique para ativar o áudio da call</strong>O navegador bloqueou a reprodução automática.</span>
          <Icon name="chevron" />
        </button>
      )}

      {status === 'reconnecting' && (
        <div className="reconnect-banner" role="status">
          <span className="spinner" /> Sinal instável. Tentando reconectar sem sair da sala…
        </div>
      )}

      <div className="call-workspace">
        <ScreenShareStage
          activeSpeakerIds={snapshot.activeSpeakerIds}
          deafened={deafened}
          galleryLayout={galleryLayout}
          lives={snapshot.lives}
          minimized={minimized}
          onCallMenu={openCallMenu}
          onParticipantMenu={openParticipantMenu}
          onTheaterToggle={() => changeTheater(!theater)}
          participants={participantMedia}
          screenOutputId={devices.preferences.screenOutputId}
          theater={theater}
        />
      </div>

      {minimized && (
        <CallMiniBar
          detail={status === 'reconnecting' ? 'Reconectando…' : `${hasLive ? 'Ao vivo · ' : ''}${snapshot.participants.length} na call`}
          live={hasLive}
          micDisabled={micBusy || microphoneStarting || status === 'reconnecting'}
          micEnabled={micEnabled}
          onLeave={() => void leaveCall()}
          onMicrophoneToggle={() => void toggleMicrophone()}
          onReturn={() => onRestore?.()}
          title={roomCode}
        />
      )}

      {participantsOpen && (
        <button
          aria-label="Fechar participantes"
          className="participant-drawer-backdrop"
          onClick={() => setParticipantsOpen(false)}
          type="button"
        />
      )}
      <ParticipantList
        activeSpeakerIds={snapshot.activeSpeakerIds}
        avatars={avatars}
        localAvatarDataUrl={localAvatarDataUrl}
        onClose={() => setParticipantsOpen(false)}
        onParticipantMenu={openParticipantMenu}
        open={participantsOpen && !minimized}
        participants={snapshot.participants}
        remoteVoices={snapshot.remoteVoices}
        room={room}
      />

      <ParticipantAudioLayer
        deafened={deafened}
        outputDeviceId={devices.preferences.voiceOutputId}
        voices={snapshot.remoteVoices}
      />

      {layoutMenuPoint && (
        <GalleryLayoutMenu
          layout={galleryLayout}
          onChange={changeGalleryLayout}
          onClose={() => setLayoutMenuPoint(null)}
          point={layoutMenuPoint}
        />
      )}

      {selectedParticipant && participantMenu && (
        <ParticipantContextMenu
          onCameraToggle={() => void toggleCamera()}
          onClose={() => setParticipantMenu(null)}
          onMicrophoneToggle={() => void toggleMicrophone()}
          onScreenToggle={() => toggleScreenShare(participantMenu.point)}
          onSettingsOpen={() => setSettingsOpen(true)}
          sharingScreen={screenShare.isSharing}
          participant={selectedParticipant}
          point={participantMenu.point}
          voice={selectedVoice}
        />
      )}

      {menuChannel && channelMenu && (
        <ChannelMenu
          actions={channelActions}
          channel={menuChannel}
          footer={menuChannel.id === channelId && (
            <ActionMenuItem danger hint={shortcutHint('leave')} icon="leave" label="Sair da call" onClick={runFromMenu(() => void leaveCall())} />
          )}
          initialPage={channelMenu.page}
          key={`${channelMenu.channelId}:${channelMenu.point.x}:${channelMenu.point.y}`}
          onClose={closeChannelMenu}
          onDone={setDoneNotice}
          point={channelMenu.point}
          social={social}
          subtitle={menuChannel.id === channelId ? 'Você está neste canal' : 'Você está em outra call'}
        >
          {menuChannel.id === channelId && (
            <>
              <ActionMenuItem
                disabled={screenShare.isStarting || status === 'reconnecting'}
                hint={shortcutHint('screenShare')}
                icon="screen"
                label={screenShare.isSharing ? 'Parar de transmitir' : 'Transmitir tela'}
                onClick={runFromMenu(() => toggleScreenShare(channelMenu.point))}
              />
              <ActionMenuItem
                disabled={micBusy || microphoneStarting || status === 'reconnecting'}
                hint={shortcutHint('microphone')}
                icon={micEnabled ? 'mic' : 'micOff'}
                label={micEnabled ? 'Desligar microfone' : 'Ligar microfone'}
                onClick={runFromMenu(() => void toggleMicrophone())}
              />
              <ActionMenuItem
                disabled={cameraBusy || status === 'reconnecting'}
                hint={shortcutHint('camera')}
                icon={cameraEnabled ? 'camera' : 'cameraOff'}
                label={cameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
                onClick={runFromMenu(() => void toggleCamera())}
              />
              <ActionMenuItem
                hint={shortcutHint('deafen')}
                icon={deafened ? 'deafen' : 'headphones'}
                label={deafened ? 'Voltar a ouvir a call' : 'Parar de ouvir a call'}
                onClick={runFromMenu(toggleDeafen)}
              />
            </>
          )}
        </ChannelMenu>
      )}

      {shareMenu && (
        <ScreenShareMenu
          above={shareMenu.above}
          maxQuality={maxScreenShareQuality}
          onClose={() => setShareMenu(null)}
          onStart={startScreenShare}
          point={shareMenu.point}
          quality={effectiveQuality}
        />
      )}

      <ChatPanel
        error={chat.error}
        messages={chatMessages}
        onClose={() => setChatOpen(false)}
        onErrorClose={chat.clearError}
        onSendImage={chat.sendImage}
        onSendText={chat.sendText}
        open={chatVisible}
      />

      <div className="call-notices" aria-live="polite">
        {doneNotice && <Notice onClose={() => setDoneNotice('')}>{doneNotice}</Notice>}
        {callLimitNotice && <Notice onClose={() => setCallLimitNotice('')} warning>{callLimitNotice}</Notice>}
        {microphoneError && (
          <Notice
            actionLabel={
              window.splotysDesktop?.platform === 'win32' &&
              microphoneError.includes('Permissão')
                ? 'Abrir permissões'
                : undefined
            }
            onAction={
              microphoneError.includes('Permissão')
                ? window.splotysDesktop?.openMicrophoneSettings
                : undefined
            }
            onClose={() => onMicrophoneErrorChange('')}
            warning
          >
            {microphoneError}
          </Notice>
        )}
        {cameraError && (
          <Notice onClose={() => setCameraError('')} warning>{cameraError}</Notice>
        )}
        {microphoneProcessing.error && (
          <Notice onClose={microphoneProcessing.clearError} warning>{microphoneProcessing.error}</Notice>
        )}
        {microphoneMonitor.error && (
          <Notice onClose={microphoneMonitor.clearError} warning>{microphoneMonitor.error}</Notice>
        )}
        {screenShare.error && (
          <Notice onClose={screenShare.clearError} warning>{screenShare.error}</Notice>
        )}
      </div>

      <footer className="call-dock">
        <div className="call-dock__group">
          <ControlButton
            detail={micBusy || microphoneStarting ? 'Aguarde' : micEnabled ? 'Desligar microfone' : 'Ligar microfone'}
            disabled={micBusy || microphoneStarting || status === 'reconnecting'}
            error={Boolean(microphoneError)}
            icon={micEnabled ? 'mic' : 'micOff'}
            label="Mic"
            muted={!micEnabled}
            onClick={() => void toggleMicrophone()}
            shortcut={shortcuts.bindings.microphone}
          />
          <ControlButton
            active={cameraEnabled}
            detail={cameraBusy ? 'Aguarde' : cameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
            disabled={cameraBusy || status === 'reconnecting'}
            error={Boolean(cameraError)}
            icon={cameraEnabled ? 'camera' : 'cameraOff'}
            label="Câmera"
            onClick={() => void toggleCamera()}
            shortcut={shortcuts.bindings.camera}
          />
          <ControlButton
            detail={deafened ? 'Voltar a ouvir a call' : 'Parar de ouvir a call'}
            icon={deafened ? 'deafen' : 'headphones'}
            label="Som"
            muted={deafened}
            onClick={toggleDeafen}
            shortcut={shortcuts.bindings.deafen}
          />
        </div>

        <div className="call-dock__group call-dock__group--center">
          <div className="call-more" ref={shareRef}>
            <ControlButton
              active={screenShare.isSharing}
              detail={
                screenShare.isStarting
                  ? 'Aguarde'
                  : screenShare.isSharing
                    ? 'Parar de transmitir'
                    : screenShare.isSupported ? 'Transmitir tela' : 'Indisponível neste navegador'
              }
              disabled={screenShare.isStarting || status === 'reconnecting'}
              expanded={shareMenu?.above === true}
              icon="screen"
              label={screenShare.isSharing ? 'Parar' : 'Tela'}
              onClick={() => {
                const rect = shareRef.current?.getBoundingClientRect()
                if (rect) toggleScreenShare({ x: rect.left + rect.width / 2, y: rect.top - 10 }, true)
              }}
              shortcut={shortcuts.bindings.screenShare}
            />
          </div>
          <ControlButton
            detail="Áudio, qualidade e atalhos"
            icon="settings"
            label="Ajustes"
            onClick={() => setSettingsOpen(true)}
          />
          <div className="call-more" ref={moreRef}>
            <ControlButton
              detail="Mais opções"
              expanded={Boolean(morePoint)}
              icon="more"
              label="Mais"
              onClick={() => {
                const rect = moreRef.current?.getBoundingClientRect()
                if (rect) setMorePoint({ x: rect.left + rect.width / 2, y: rect.top - 10 })
              }}
            />
            {morePoint && (
              <CallMoreMenu
                onClose={() => setMorePoint(null)}
                onExportDiagnostics={exportAudioDiagnostics}
                onLogout={() => void onLogout()}
                point={morePoint}
              />
            )}
          </div>
        </div>

        <div className="call-dock__group call-dock__group--end">
          <ControlButton
            danger
            detail="Sair da call"
            icon="leave"
            label="Sair"
            onClick={() => void leaveCall()}
            shortcut={shortcuts.bindings.leave}
          />
        </div>
      </footer>

      {settingsOpen && (
        <SettingsModal
          callSoundsEnabled={callSoundsEnabled}
          devices={devices}
          gameOverlayEnabled={gameOverlayEnabled}
          microphoneMonitor={microphoneMonitor}
          microphoneProcessing={microphoneProcessing}
          onCallSoundsChange={changeCallSounds}
          onClose={() => setSettingsOpen(false)}
          onGameOverlayChange={changeGameOverlay}
          onQualityChange={changeQuality}
          quality={effectiveQuality}
          maxScreenShareQuality={maxScreenShareQuality}
          shortcuts={shortcuts}
          updater={updater}
        />
      )}
    </main>
  )
}
