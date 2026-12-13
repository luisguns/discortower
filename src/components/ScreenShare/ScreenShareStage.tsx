import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { LocalVideoTrack, RemoteVideoTrack } from '@gunns-dev/control-tower-client'
import { useParticipantVolume } from '../../hooks/useParticipantVolume'
import { useStreamPlayer } from '../../hooks/useStreamPlayer'
import type {
  ContextMenuPoint,
  GalleryLayoutMode,
  ParticipantMedia,
  ScreenShareLive,
} from '../../types'
import { RemoteAudioRenderer } from '../AudioControls/RemoteAudioRenderer'
import { VolumeControl } from '../AudioControls/VolumeControl'
import { ParticipantGallery } from '../Participants/ParticipantGallery'
import { ActionMenu, ActionMenuItem, ActionMenuVolume } from '../ui/ActionMenu'
import { Icon } from '../ui/Icon'
import { observeVideo } from '../../services/rtcObservability'
import { observe, reportFailure } from '../../services/observability'

const VideoRenderer = ({
  track,
  videoRef,
  publicationId,
  local,
}: {
  track: LocalVideoTrack | RemoteVideoTrack
  videoRef: RefObject<HTMLVideoElement | null>
  publicationId?: string
  local: boolean
}) => {
  useEffect(() => {
    const element = videoRef.current
    if (!element) return
    track.attach(element)
    const stopObserving = observeVideo(element, track.mediaStreamTrack, track.source, { publication_id: publicationId, local })
    return () => {
      stopObserving()
      track.detach(element)
      element.pause()
      element.srcObject = null
      element.removeAttribute('src')
      element.load()
    }
  }, [track, videoRef, publicationId, local])

  return <video autoPlay muted playsInline ref={videoRef} />
}

interface LiveControlsProps {
  live: ScreenShareLive
  deafened: boolean
  screenOutputId: string
  open: boolean
  point: ContextMenuPoint | null
  onClose: () => void
  onPictureInPicture: () => void
  onPopout: () => void
  onFullscreen: () => void
  onWatchingChange: (watching: boolean) => void
  pipActive: boolean
  popoutActive: boolean
  fullscreenActive: boolean
  pipSupported: boolean
  theater: boolean
  onTheaterToggle: () => void
  onCallMenu: (point: ContextMenuPoint) => void
  watching: boolean
  mutedLocally: boolean
  onMuteToggle: () => void
}

const LiveAudioControls = ({
  live,
  deafened,
  screenOutputId,
  open,
  point,
  onClose,
  onPictureInPicture,
  onPopout,
  onFullscreen,
  onWatchingChange,
  pipActive,
  popoutActive,
  fullscreenActive,
  pipSupported,
  theater,
  onTheaterToggle,
  onCallMenu,
  watching,
  mutedLocally,
  onMuteToggle,
}: LiveControlsProps) => {
  const [volume, setVolume] = useParticipantVolume(live.participantIdentity, 'screen')
  const run = (action: () => void) => () => {
    onClose()
    action()
  }

  return (
    <>
      {!live.isLocal && watching && (
        <RemoteAudioRenderer
          deafened={deafened}
          muted={mutedLocally || live.muted}
          outputDeviceId={screenOutputId}
          track={live.audioTrack}
          volume={volume}
        />
      )}

      {open && point && (
        <ActionMenu
          label={`Opções da transmissão de ${live.participantName}`}
          leading={<span className="action-menu__avatar"><Icon name="screen" /></span>}
          onClose={onClose}
          point={point}
          subtitle={watching ? (live.hasAudio ? 'Transmitindo com áudio' : 'Transmitindo sem áudio') : 'Você parou de assistir'}
          title={live.isLocal ? 'Sua tela' : live.participantName}
        >
          {!live.isLocal && watching && live.hasAudio && (
            <>
              <ActionMenuVolume
                label={`Volume da transmissão de ${live.participantName}`}
                muted={mutedLocally || live.muted}
                onChange={(next) => {
                  if (mutedLocally) onMuteToggle()
                  setVolume(next)
                }}
                onMuteToggle={onMuteToggle}
                value={volume}
              />
              <hr />
            </>
          )}
          {watching && live.videoTrack && (
            <>
              <ActionMenuItem hint="2 cliques" icon={fullscreenActive ? 'collapse' : 'expand'} label={fullscreenActive ? 'Sair da tela cheia' : 'Tela cheia'} onClick={run(onFullscreen)} />
              {!fullscreenActive && <ActionMenuItem active={theater} icon="theater" label={theater ? 'Sair do modo cinema' : 'Modo cinema'} onClick={run(onTheaterToggle)} />}
              {pipSupported && <ActionMenuItem active={pipActive} icon="pip" label={pipActive ? 'Fechar miniatura' : 'Miniatura flutuante'} onClick={run(onPictureInPicture)} />}
              <ActionMenuItem active={popoutActive} icon="popout" label={popoutActive ? 'Fechar janela separada' : 'Janela separada'} onClick={run(onPopout)} />
            </>
          )}
          {!live.isLocal && (
            <>
              {watching && live.videoTrack && <hr />}
              <ActionMenuItem
                detail={watching ? 'Economiza sua internet' : undefined}
                icon={watching ? 'eyeOff' : 'eye'}
                label={watching ? 'Parar de assistir' : 'Assistir transmissão'}
                onClick={run(() => onWatchingChange(!watching))}
              />
            </>
          )}
          <hr />
          <ActionMenuItem detail="Convidar, transmitir tela e mais" icon="more" label="Opções da call" onClick={run(() => onCallMenu(point))} />
        </ActionMenu>
      )}
    </>
  )
}

interface ScreenShareStageProps {
  lives: ScreenShareLive[]
  participants: ParticipantMedia[]
  activeSpeakerIds: Set<string>
  deafened: boolean
  screenOutputId: string
  galleryLayout: GalleryLayoutMode
  /** Only the stream itself, for the small window in the corner. */
  minimized?: boolean
  onParticipantMenu: (participantId: string, point: ContextMenuPoint) => void
  theater: boolean
  onTheaterToggle: () => void
  onCallMenu: (point: ContextMenuPoint) => void
}

export const ScreenShareStage = ({
  lives,
  participants,
  activeSpeakerIds,
  deafened,
  screenOutputId,
  galleryLayout,
  minimized = false,
  onParticipantMenu,
  theater,
  onTheaterToggle,
  onCallMenu,
}: ScreenShareStageProps) => {
  const [selectedId, setSelectedId] = useState('')
  const [controlsOpen, setControlsOpen] = useState(false)
  const [controlsPoint, setControlsPoint] = useState<ContextMenuPoint | null>(null)
  const knownIds = useRef<Set<string>>(new Set())
  const qualityRequests = useRef({ since: 0, count: 0 })
  const stageRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const popoutWindowRef = useRef<Window | null>(null)
  const popoutVideoRef = useRef<HTMLVideoElement | null>(null)
  const popoutTrackRef = useRef<LocalVideoTrack | RemoteVideoTrack | null>(null)
  const [pipActive, setPipActive] = useState(false)
  const [popoutActive, setPopoutActive] = useState(false)
  const [fullscreenActive, setFullscreenActive] = useState(false)
  const [stageError, setStageError] = useState('')
  const [mutedIds, setMutedIds] = useState<Set<string>>(new Set())

  const openControlsAt = (x: number, y: number) => {
    setControlsPoint({ x, y })
    setControlsOpen(true)
  }

  const pipSupported =
    typeof document !== 'undefined' &&
    document.pictureInPictureEnabled &&
    'requestPictureInPicture' in HTMLVideoElement.prototype

  useEffect(() => {
    const currentIds = new Set(lives.map((live) => live.id))
    const newest = [...lives].reverse().find((live) => !knownIds.current.has(live.id))
    if (newest) setSelectedId(newest.id)
    else if (!currentIds.has(selectedId)) setSelectedId(lives.at(-1)?.id ?? '')
    knownIds.current = currentIds
  }, [lives, selectedId])

  const selectedLive = lives.find((live) => live.id === selectedId) ?? lives.at(-1)
  const watchingSelectedLive = Boolean(
    selectedLive && (selectedLive.isLocal || selectedLive.subscribed),
  )

  useEffect(() => {
    for (const live of lives) {
      if (!live.isLocal && live.videoPublication) {
        const requests = qualityRequests.current
        if (performance.now() - requests.since > 10_000) { requests.since = performance.now(); requests.count = 0 }
        if (++requests.count === 20) observe('screen.quality_request_burst', { requests: requests.count, interval_ms: Math.round(performance.now() - requests.since), streams: lives.length }, 'warn')
        void Promise.resolve(live.videoPublication.setVideoQuality(live.id === selectedLive?.id ? 2 : 0))
          .catch(error => { reportFailure('screen.quality', error); setStageError('Não foi possível ajustar a qualidade da transmissão.') })
      }
    }
  }, [lives, selectedLive?.id])

  useEffect(() => {
    for (const live of lives) {
      if (!live.isLocal && live.videoPublication?.isDesired === false && live.audioPublication?.isDesired) {
        void Promise.resolve(live.audioPublication.setSubscribed(false))
          .catch(error => { reportFailure('screen.audio.pause', error); setStageError('Não foi possível pausar o áudio da transmissão.') })
      }
    }
  }, [lives])

  const [volume, setVolume] = useParticipantVolume(selectedLive?.participantIdentity ?? '', 'screen')
  const mutedLocally = Boolean(selectedLive && mutedIds.has(selectedLive.id))
  const toggleLocalMute = () => {
    if (!selectedLive) return
    setMutedIds((current) => {
      const next = new Set(current)
      if (!next.delete(selectedLive.id)) next.add(selectedLive.id)
      return next
    })
  }

  const closePopout = useCallback((shouldCloseWindow = true) => {
    const popup = popoutWindowRef.current
    const video = popoutVideoRef.current
    const track = popoutTrackRef.current

    popoutWindowRef.current = null
    popoutVideoRef.current = null
    popoutTrackRef.current = null

    if (track && video) track.detach(video)
    if (video) {
      video.pause()
      video.srcObject = null
      video.removeAttribute('src')
      video.remove()
    }

    setPopoutActive(false)
    if (shouldCloseWindow && popup && !popup.closed) popup.close()
  }, [])

  const changeWatching = useCallback((watching: boolean) => {
    observe('screen.watching.changed', { watching })
    if (!selectedLive || selectedLive.isLocal) return

    if (!watching) {
      if (document.pictureInPictureElement) {
        void document.exitPictureInPicture().catch(() => undefined)
      }
      closePopout()
    }

    setStageError('')
    void Promise.all([
      selectedLive.videoPublication?.setSubscribed(watching),
      selectedLive.audioPublication?.setSubscribed(watching),
    ]).catch(error => { reportFailure('screen.subscription', error); setStageError('Não foi possível atualizar a transmissão. Tente novamente.') })
  }, [closePopout, selectedLive])

  useEffect(() => {
    setControlsOpen(false)
    const video = videoRef.current
    if (!video) return
    const handleEnter = () => setPipActive(true)
    const handleLeave = () => setPipActive(false)
    video.addEventListener('enterpictureinpicture', handleEnter)
    video.addEventListener('leavepictureinpicture', handleLeave)
    return () => {
      video.removeEventListener('enterpictureinpicture', handleEnter)
      video.removeEventListener('leavepictureinpicture', handleLeave)
    }
  }, [selectedLive?.id])

  useEffect(() => {
    const handleFullscreenChange = () => {
      setFullscreenActive(document.fullscreenElement === stageRef.current)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    handleFullscreenChange()
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  useEffect(
    () => () => {
      closePopout()
    },
    [closePopout, selectedLive?.id],
  )

  const togglePictureInPicture = async () => {
    const video = videoRef.current
    if (!video || !pipSupported) return
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture()
      else await video.requestPictureInPicture()
    } catch (error) {
      reportFailure('screen.picture_in_picture', error)
      setPipActive(false)
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await stageRef.current?.requestFullscreen()
      setStageError('')
    } catch (error) {
      reportFailure('screen.fullscreen', error)
      setStageError('O navegador não conseguiu alterar o modo de tela cheia.')
    }
  }

  const togglePopout = () => {
    if (!selectedLive?.videoTrack) return
    if (popoutWindowRef.current && !popoutWindowRef.current.closed) {
      closePopout()
      return
    }

    const popup = window.open(
      '',
      `ford-kall-stream-${selectedLive.id}`,
      'popup=yes,width=1120,height=720,resizable=yes,scrollbars=no',
    )
    if (!popup) {
      observe('screen.popout_blocked', {}, 'warn')
      setStageError('O navegador bloqueou a janela da transmissão. Libere pop-ups para este site e tente novamente.')
      return
    }

    const style = popup.document.createElement('style')
    style.textContent = `
      :root { color-scheme: dark; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #030403; }
      * { box-sizing: border-box; }
      html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #030403; }
      body { display: grid; grid-template-rows: 42px minmax(0, 1fr); }
      .bar { display: flex; align-items: center; gap: 9px; padding: 0 14px; border-bottom: 1px solid #252b26; background: #0d100e; color: #dce2dc; font-size: 12px; }
      .bar i { width: 7px; height: 7px; border-radius: 50%; background: #ff5a5f; box-shadow: 0 0 8px rgba(255,90,95,.72); }
      video { display: block; width: 100%; height: 100%; object-fit: contain; background: #000; }
    `
    const bar = popup.document.createElement('div')
    bar.className = 'bar'
    const dot = popup.document.createElement('i')
    const title = popup.document.createElement('span')
    title.textContent = `${selectedLive.participantName} · transmissão`
    bar.append(dot, title)

    // Creating the video in the opener keeps it in the same JS realm expected
    // by the LiveKit track, then the popup adopts it when appended.
    const popupVideo = document.createElement('video')
    popupVideo.autoplay = true
    popupVideo.muted = true
    popupVideo.playsInline = true

    popup.document.title = `${selectedLive.participantName} · splotys`
    popup.document.head.replaceChildren(style)
    popup.document.body.replaceChildren(bar, popupVideo)

    popoutWindowRef.current = popup
    popoutVideoRef.current = popupVideo
    popoutTrackRef.current = selectedLive.videoTrack

    try {
      selectedLive.videoTrack.attach(popupVideo)
      popup.addEventListener('pagehide', () => closePopout(false), { once: true })
      popup.focus()
      setPopoutActive(true)
      setStageError('')
    } catch (error) {
      reportFailure('screen.popout', error)
      closePopout()
      setStageError('Não foi possível mover a transmissão para uma janela separada.')
    }
  }

  const canAdjustVolume = Boolean(
    selectedLive && !selectedLive.isLocal && watchingSelectedLive && selectedLive.hasAudio,
  )
  const player = useStreamPlayer({
    canAdjustVolume,
    muted: mutedLocally,
    onFullscreen: () => {
      if (watchingSelectedLive && selectedLive?.videoTrack) void toggleFullscreen()
    },
    onUnmute: toggleLocalMute,
    onVolumeChange: setVolume,
    volume,
  })

  if (!selectedLive) {
    return minimized ? null : (
      <ParticipantGallery
        activeSpeakerIds={activeSpeakerIds}
        layoutMode={galleryLayout}
        onParticipantMenu={onParticipantMenu}
        participants={participants}
      />
    )
  }

  return (
    <section className="stream-stage" ref={stageRef}>
      {stageError && (
        <div className="stream-stage__message" role="alert">
          <Icon name="warning" />
          <span>{stageError}</span>
          <button aria-label="Fechar aviso" onClick={() => setStageError('')} type="button"><Icon name="x" /></button>
        </div>
      )}

      <LiveAudioControls
        key={selectedLive.id}
        deafened={deafened}
        live={selectedLive}
        mutedLocally={mutedLocally}
        onMuteToggle={toggleLocalMute}
        onClose={() => setControlsOpen(false)}
        onFullscreen={() => void toggleFullscreen()}
        onPictureInPicture={() => void togglePictureInPicture()}
        onPopout={togglePopout}
        onWatchingChange={changeWatching}
        open={controlsOpen}
        point={controlsPoint}
        fullscreenActive={fullscreenActive}
        pipActive={pipActive}
        pipSupported={pipSupported}
        popoutActive={popoutActive}
        onCallMenu={onCallMenu}
        onTheaterToggle={onTheaterToggle}
        theater={theater}
        screenOutputId={screenOutputId}
        watching={watchingSelectedLive}
      />

      <div className="stream-stage__content">
        <div
          className={`stream-stage__video ${player.visible || controlsOpen || !watchingSelectedLive ? 'is-active' : ''}`}
          onContextMenu={(event) => {
            event.preventDefault()
            openControlsAt(event.clientX, event.clientY)
          }}
          {...player.handlers}
        >
          {watchingSelectedLive && selectedLive.videoTrack ? (
            <VideoRenderer track={selectedLive.videoTrack} videoRef={videoRef} local={selectedLive.isLocal} publicationId={selectedLive.videoPublication?.trackSid} />
          ) : watchingSelectedLive ? (
            <div className="stream-stage__subscription-state" role="status">
              <span className="spinner" />
              <strong>Conectando à transmissão</strong>
              <small>Buscando vídeo e áudio…</small>
            </div>
          ) : (
            <div className="stream-stage__subscription-state stream-stage__subscription-state--paused">
              <span><Icon name="eyeOff" /></span>
              <strong>Transmissão desconectada</strong>
              <small>Você continua na call, mas não recebe vídeo nem áudio desta live.</small>
              <button onClick={() => changeWatching(true)} type="button"><Icon name="eye" /> Assistir transmissão</button>
            </div>
          )}

          <div className="stream-player__top">
            {lives.length > 1 ? (
              <div aria-label="Escolher transmissão" className="stream-player__switcher" role="group">
                {lives.map((live) => (
                  <button
                    aria-pressed={live.id === selectedLive.id}
                    className={`${live.id === selectedLive.id ? 'is-active' : ''} ${!live.isLocal && !live.subscribed ? 'is-paused' : ''}`}
                    key={live.id}
                    onClick={() => setSelectedId(live.id)}
                    type="button"
                  >
                    <i /> {live.isLocal ? 'Sua tela' : live.participantName}{!live.isLocal && !live.subscribed ? ' · pausada' : ''}
                  </button>
                ))}
              </div>
            ) : (
              <div className="stream-player__identity">
                <span className="live-badge"><i /> Ao vivo</span>
                <strong>{selectedLive.isLocal ? 'Sua tela' : selectedLive.participantName}</strong>
              </div>
            )}
          </div>

          {player.hud && (
            <output className="stream-player__hud">
              <Icon name={volume === 0 ? 'volumeOff' : 'audio'} /> {Math.round(volume * 100)}%
            </output>
          )}

          {watchingSelectedLive && (
            <div className="stream-player__bar">
              {canAdjustVolume ? (
                <VolumeControl
                  label={`Volume da transmissão de ${selectedLive.participantName}`}
                  muted={mutedLocally || selectedLive.muted}
                  onChange={(next) => {
                    if (mutedLocally) toggleLocalMute()
                    setVolume(next)
                  }}
                  onMuteToggle={toggleLocalMute}
                  value={volume}
                />
              ) : (
                <span className="stream-player__note">
                  <Icon name={selectedLive.hasAudio ? 'audio' : 'volumeOff'} />
                  {selectedLive.hasAudio ? 'Áudio da tela no ar' : 'Sem áudio da tela'}
                </span>
              )}
              <div className="stream-player__actions">
                {!selectedLive.isLocal && (
                  <button aria-label="Parar de assistir" data-tip="Parar de assistir" onClick={() => changeWatching(false)} type="button">
                    <Icon name="eyeOff" />
                  </button>
                )}
                {selectedLive.videoTrack && (
                  <>
                    {pipSupported && (
                      <button
                        aria-label={pipActive ? 'Fechar miniatura' : 'Assistir em miniatura'}
                        className="stream-player__wide"
                        data-tip={pipActive ? 'Fechar miniatura' : 'Miniatura'}
                        onClick={() => void togglePictureInPicture()}
                        type="button"
                      >
                        <Icon name="pip" />
                      </button>
                    )}
                    <button
                      aria-label={popoutActive ? 'Fechar janela separada' : 'Abrir em janela separada'}
                      className="stream-player__wide"
                      data-tip={popoutActive ? 'Fechar janela' : 'Janela separada'}
                      onClick={togglePopout}
                      type="button"
                    >
                      <Icon name="popout" />
                    </button>
                    {!fullscreenActive && (
                      <button
                        aria-label="Modo cinema"
                        aria-pressed={theater}
                        className="stream-player__wide"
                        data-tip={theater ? 'Sair do modo cinema' : 'Modo cinema'}
                        onClick={onTheaterToggle}
                        type="button"
                      >
                        <Icon name="theater" />
                      </button>
                    )}
                    <button
                      aria-label={fullscreenActive ? 'Sair da tela cheia' : 'Tela cheia'}
                      data-tip={fullscreenActive ? 'Sair da tela cheia' : 'Tela cheia'}
                      onClick={() => void toggleFullscreen()}
                      type="button"
                    >
                      <Icon name={fullscreenActive ? 'collapse' : 'expand'} />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {!minimized && <ParticipantGallery
          activeSpeakerIds={activeSpeakerIds}
          compact
          onParticipantMenu={onParticipantMenu}
          participants={participants}
        />}
      </div>
    </section>
  )
}
