import { useCallback, useEffect, useRef, useState } from 'react'
import { observe, reportFailure, measure } from '../services/observability'
import { AudioPresets, RoomEvent, Track, type Room } from '@gunns-dev/control-tower-client'
import { streamQualityPresets } from '../services/livekit'
import type { StreamQualityId } from '../types'

interface WindowAudioDisplayMediaOptions extends DisplayMediaStreamOptions {
  windowAudio?: 'exclude' | 'window' | 'system'
  audioSelection?: 'preferred'
}

const preferIsolatedWindowAudio = () => {
  const mediaDevices = navigator.mediaDevices
  const originalGetDisplayMedia = mediaDevices.getDisplayMedia
  let installed = false

  const restore = () => {
    if (!installed || mediaDevices.getDisplayMedia !== wrappedGetDisplayMedia) return
    mediaDevices.getDisplayMedia = originalGetDisplayMedia
    installed = false
  }

  const wrappedGetDisplayMedia: typeof mediaDevices.getDisplayMedia = (options) => {
    restore()
    const enhancedOptions: WindowAudioDisplayMediaOptions = {
      ...options,
      windowAudio: 'window',
      audioSelection: 'preferred',
    }
    return originalGetDisplayMedia.call(mediaDevices, enhancedOptions)
  }

  try {
    mediaDevices.getDisplayMedia = wrappedGetDisplayMedia
    installed = mediaDevices.getDisplayMedia === wrappedGetDisplayMedia
  } catch {
    // Some browsers expose getDisplayMedia as read-only. The regular LiveKit
    // capture path remains available without the newer window-audio hint.
  }

  return restore
}

export const useScreenShare = (room: Room, defaultQuality: StreamQualityId) => {
  const isSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  const [isSharing, setIsSharing] = useState(room.localParticipant.isScreenShareEnabled)
  const [isStarting, setIsStarting] = useState(false)
  const [hasAudio, setHasAudio] = useState(
    Boolean(room.localParticipant.getTrackPublication(Track.Source.ScreenShareAudio)),
  )
  const [error, setError] = useState('')
  const requestRef = useRef(0)
  const pendingRef = useRef(false)

  const syncState = useCallback(() => {
    setIsSharing(room.localParticipant.isScreenShareEnabled)
    setHasAudio(
      Boolean(room.localParticipant.getTrackPublication(Track.Source.ScreenShareAudio)),
    )
  }, [room])

  useEffect(() => {
    const stoppedByServer = (source: string) => {
      if (source !== Track.Source.ScreenShare && source !== Track.Source.ScreenShareAudio) return
      syncState()
      setError('O servidor encerrou esta transmissão. Confira a qualidade autorizada antes de compartilhar novamente.')
      observe('screen.stopped_by_server', { source }, 'warn')
    }
    room.on('localTrackStoppedByServer', stoppedByServer)
    room.on(RoomEvent.LocalTrackPublished, syncState)
    room.on(RoomEvent.LocalTrackUnpublished, syncState)
    return () => {
      room.off('localTrackStoppedByServer', stoppedByServer)
      room.off(RoomEvent.LocalTrackPublished, syncState)
      room.off(RoomEvent.LocalTrackUnpublished, syncState)
    }
  }, [room, syncState])

  useEffect(
    () => () => {
      requestRef.current += 1
      if (room.localParticipant.isScreenShareEnabled) {
        void room.localParticipant.setScreenShareEnabled(false).catch(error => reportFailure('screen.unmount_cleanup', error))
      }
    },
    [room],
  )

  const clearError = useCallback(() => setError(''), [])

  const start = useCallback(async (quality: StreamQualityId = defaultQuality) => {
    if (!isSupported) {
      observe('screen.start.unsupported', {}, 'warn')
      setError('Este navegador móvel não oferece compartilhamento de tela para páginas web. Você ainda pode assistir às transmissões e usar a câmera.')
      return
    }

    if (pendingRef.current) {
      observe('screen.start.already_pending', {}, 'warn')
      setIsStarting(false)
      setError('O seletor de tela anterior ainda está aberto. Feche-o ou pressione Esc antes de tentar novamente.')
      return
    }

    const requestId = ++requestRef.current
    const startedAt = performance.now()
    observe('screen.start.requested', { request_id: requestId, quality })
    pendingRef.current = true
    setIsStarting(true)
    setError('')
    const { preset } = streamQualityPresets[quality]
    const isDesktopApp = Boolean(window.splotysDesktop)
    const restoreDisplayMedia = isDesktopApp
      ? () => undefined
      : preferIsolatedWindowAudio()
    const shareOperation = room.localParticipant.setScreenShareEnabled(
      true,
      {
        audio: {
          restrictOwnAudio: true,
        },
        video: {
          displaySurface: 'window',
          width: { ideal: preset.resolution.width, max: preset.resolution.width },
          height: { ideal: preset.resolution.height, max: preset.resolution.height },
          frameRate: { ideal: preset.encoding.maxFramerate, max: preset.encoding.maxFramerate },
        },
        resolution: preset.resolution,
        // Games first: keeps frames flowing when the encoder is under pressure.
        contentHint: 'motion',
        surfaceSwitching: 'include',
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
      },
      {
        screenShareEncoding: preset.encoding,
        // The default 1 Mbps start left viewers on a blurry layer for ~9 seconds.
        // Only a first guess: congestion control still lowers it on slow uploads.
        startBitrateKbps: Math.min(6_000, Math.max(3_000, Math.round(preset.encoding.maxBitrate * 0.9 / 1_000))),
        audioPreset: AudioPresets.musicHighQualityStereo,
        dtx: false,
        forceStereo: true,
        simulcast: true,
      },
    )

    let timeoutId = 0
    const outcome = await Promise.race([
      shareOperation.then(
        () => ({ kind: 'success' as const }),
        (shareError: unknown) => ({ kind: 'error' as const, shareError }),
      ),
      new Promise<{ kind: 'timeout' }>((resolve) => {
        timeoutId = window.setTimeout(
          () => resolve({ kind: 'timeout' }),
          isDesktopApp ? 120_000 : 15_000,
        )
      }),
    ])
    restoreDisplayMedia()

    if (outcome.kind === 'timeout') {
      observe('screen.start.timeout', { request_id: requestId, quality }, 'warn')
      setIsStarting(false)
      setError(
        isDesktopApp
          ? 'O seletor do splotys não concluiu a captura. Feche a janela de seleção e tente novamente.'
          : 'O Chrome não concluiu o seletor de tela. Feche a janela de seleção ou pressione Esc; o botão já foi liberado.',
      )

      // Browsers do not expose a way to cancel a getDisplayMedia prompt. If it
      // eventually resolves, immediately unpublish it so a timed-out request
      // never starts sharing as a surprise.
      void shareOperation
        .then(async () => {
          if (room.localParticipant.isScreenShareEnabled) {
            await room.localParticipant.setScreenShareEnabled(false)
          }
        })
        .catch(error => reportFailure('screen.late_start_cleanup', error, { request_id: requestId }))
        .finally(() => {
          pendingRef.current = false
          if (requestRef.current === requestId) syncState()
        })
      return
    }

    window.clearTimeout(timeoutId)
    pendingRef.current = false
    if (requestRef.current !== requestId) {
      if (outcome.kind === 'success') {
        await room.localParticipant.setScreenShareEnabled(false).catch(error => reportFailure('screen.superseded_cleanup', error, { request_id: requestId }))
      }
      return
    }

    if (outcome.kind === 'success') {
      console.info('RTC_SCREEN_SHARE_STARTED')
      observe('screen.start.completed', { request_id: requestId, quality, duration_ms: Math.round(performance.now() - startedAt) })
      measure('screen.start.duration', performance.now() - startedAt)
      syncState()
    } else {
      const { shareError } = outcome
      // Keep the original error in the local console for diagnosis (the desktop
      // file logger stores only RTC event codes, never arbitrary console text).
      console.warn('RTC_SCREEN_SHARE_FAILED', shareError)
      if (shareError instanceof DOMException && shareError.name === 'NotAllowedError') observe('screen.start.cancelled_or_denied', { request_id: requestId, quality }, 'warn')
      else reportFailure('screen.start', shareError, { request_id: requestId, quality })
      if (shareError instanceof DOMException && shareError.name === 'NotAllowedError') {
        setError('Compartilhamento cancelado ou bloqueado pelo navegador.')
      } else if (shareError instanceof DOMException && shareError.name === 'NotFoundError') {
        setError('Este dispositivo não ofereceu nenhuma tela para compartilhar. Em celulares, essa função depende do navegador e do sistema.')
      } else if (shareError instanceof TypeError) {
        setError('O navegador não conseguiu iniciar a captura de tela neste dispositivo.')
      } else {
        setError('Não foi possível iniciar a transmissão de tela.')
      }
    }

    setIsStarting(false)
  }, [defaultQuality, isSupported, room, syncState])

  const stop = useCallback(async () => {
    const startedAt = performance.now()
    observe('screen.stop.requested')
    if (pendingRef.current) {
      observe('screen.stop.already_pending', {}, 'warn')
      setIsStarting(false)
      setError('Feche o seletor de tela que ainda está aberto antes de encerrar ou iniciar outra transmissão.')
      return
    }

    const requestId = ++requestRef.current
    pendingRef.current = true
    setIsStarting(true)
    setError('')
    const stopOperation = room.localParticipant.setScreenShareEnabled(false)
    let timeoutId = 0
    const outcome = await Promise.race([
      stopOperation.then(
        () => ({ kind: 'success' as const }),
        (error: unknown) => ({ kind: 'error' as const, error }),
      ),
      new Promise<{ kind: 'timeout' }>((resolve) => {
        timeoutId = window.setTimeout(() => resolve({ kind: 'timeout' }), 8_000)
      }),
    ])

    if (outcome.kind === 'timeout') {
      observe('screen.stop.timeout', { request_id: requestId, duration_ms: Math.round(performance.now() - startedAt) }, 'warn')
      setError('O navegador demorou para encerrar a transmissão. O controle foi liberado para você tentar novamente.')
      void stopOperation
        .then(() => observe('screen.stop.late_completion', { request_id: requestId, duration_ms: Math.round(performance.now() - startedAt) }))
        .catch(error => reportFailure('screen.stop.late_failure', error, { request_id: requestId }))
        .finally(() => {
          pendingRef.current = false
          if (requestRef.current === requestId) syncState()
        })
    } else {
      window.clearTimeout(timeoutId)
      pendingRef.current = false
      if (outcome.kind === 'success') {
        console.info('RTC_SCREEN_SHARE_STOPPED')
        observe('screen.stop.completed', { request_id: requestId, duration_ms: Math.round(performance.now() - startedAt) })
        syncState()
      } else {
        setError('Não foi possível encerrar a transmissão.')
        reportFailure('screen.stop', outcome.error, { request_id: requestId })
      }
    }

    if (requestRef.current === requestId) {
      syncState()
      setIsStarting(false)
    }
  }, [room, syncState])

  return {
    isSharing,
    isStarting,
    hasAudio,
    isSupported,
    error,
    clearError,
    start,
    stop,
  }
}
