// Turns raw WebRTC counters into "why did the stream stutter?" events.
// Reads reports locally and emits only numbers and fixed names: no addresses.
type Fields = Record<string, string | number | boolean | undefined>
type Emit = (event: string, fields: Fields, level?: 'info' | 'warn') => void
type Row = { id: string; type: string } & Record<string, unknown>
export type StatsReport = { values: () => Iterable<unknown> }

export interface StreamContext {
  /** Keyed by MediaStreamTrack id, which WebRTC repeats as trackIdentifier. */
  tracks: Map<string, { publication_id: string; source: string; target_fps?: number; surface?: string }>
  hidden: boolean
  cpuPressure?: string
  mainThreadBlockedMs: number
}

// Fewer events than samples: details every third sample, freezes immediately.
const DETAIL_EVERY = 3

const num = (row: Row | undefined, key: string) => (typeof row?.[key] === 'number' ? (row[key] as number) : 0)
const text = (row: Row | undefined, key: string) =>
  typeof row?.[key] === 'string' && row[key] ? String(row[key]).slice(0, 64) : undefined
const round = (value: number) => Math.round(value * 10) / 10

export function createStreamHealth(emit: Emit, now = () => performance.now()) {
  let previous = new Map<string, Row>()
  let sampledAt = 0
  let samples = 0
  const causesBySender = new Map<string, { causes: string; since: number }>()
  const receivedFps = new Map<string, number>()

  const indexReport = (report?: StatsReport) => {
    const rows = new Map<string, Row>()
    for (const value of report?.values() ?? []) rows.set((value as Row).id, value as Row)
    return rows
  }
  // Counters restart with a new stream, so the first sample is only a baseline.
  const delta = (key: string, row: Row, field: string) => Math.max(0, num(row, field) - num(previous.get(key + row.id), field))

  const route = (rows: Map<string, Row>): Fields => {
    const all = [...rows.values()]
    const selected = text(all.find((row) => row.type === 'transport'), 'selectedCandidatePairId')
    const pair = (selected && rows.get(selected)) || all.find((row) => row.type === 'candidate-pair' && row.nominated && row.state === 'succeeded')
    const local = pair ? rows.get(String(pair.localCandidateId)) : undefined
    return {
      rtt_ms: pair ? Math.round(num(pair, 'currentRoundTripTime') * 1000) : undefined,
      available_kbps: num(pair, 'availableOutgoingBitrate') ? Math.round(num(pair, 'availableOutgoingBitrate') / 1000) : undefined,
      // "relay" means TURN; relay_protocol tells whether it fell back to TCP/TLS.
      path_type: text(local, 'candidateType'),
      protocol: text(local, 'protocol'),
      relay_protocol: text(local, 'relayProtocol'),
    }
  }

  const inspectSend = (rows: Map<string, Row>, context: StreamContext, seconds: number, detail: boolean, live: Set<string>) => {
    const network = route(rows)
    const groups = new Map<string, Row[]>()
    for (const row of rows.values()) {
      if (row.type !== 'outbound-rtp' || row.kind !== 'video') continue
      const key = String(row.mediaSourceId ?? '')
      groups.set(key, [...(groups.get(key) ?? []), row])
    }
    for (const [sourceId, layers] of groups) {
      const source = rows.get(sourceId)
      const track = context.tracks.get(String(source?.trackIdentifier ?? ''))
      if (!source || !track || !previous.has(`s:${source.id}`) || !layers.every((row) => previous.has(`s:${row.id}`))) continue
      live.add(track.publication_id)
      const sum = (field: string) => layers.reduce((total, row) => total + delta('s:', row, field), 0)
      const active = layers.filter((row) => row.active !== false && delta('s:', row, 'framesEncoded') > 0)
      const top = [...active].sort((a, b) => num(b, 'frameWidth') - num(a, 'frameWidth'))[0] ?? layers.at(-1)!
      const frames = sum('framesEncoded')
      const limited = (reason: string) => Math.max(0, ...layers.map((row) => {
        const read = (value: unknown) => num(value as Row, reason)
        return read(row.qualityLimitationDurations) - read(previous.get(`s:${row.id}`)?.qualityLimitationDurations)
      })) * 1000
      const remote = [...rows.values()].filter((row) => row.type === 'remote-inbound-rtp' && layers.some((layer) => layer.id === row.localId))
      const lost = remote.reduce((total, row) => total + delta('s:', row, 'packetsLost'), 0)
      const packets = sum('packetsSent')
      const captureFps = (source.frames === undefined ? num(source, 'framesPerSecond') * seconds : delta('s:', source, 'frames')) / seconds
      const encodedFps = delta('s:', top, 'framesEncoded') / seconds
      const limitedCpu = limited('cpu'), limitedBandwidth = limited('bandwidth')
      const lossPercent = packets ? (lost / packets) * 100 : 0

      const causes: string[] = []
      if (limitedCpu > seconds * 200) causes.push('cpu')
      if (limitedBandwidth > seconds * 200) causes.push('upload_bandwidth')
      if (lossPercent >= 2 || Number(network.rtt_ms ?? 0) >= 300) causes.push('upload_network')
      if (captureFps >= 10 && encodedFps < captureFps * 0.8) causes.push('encoder_behind')
      // A still window legitimately produces fewer frames, so this alone is not a warning.
      if (track.target_fps && captureFps < track.target_fps * 0.7) causes.push('capture_slow_or_static')

      const fields: Fields = {
        publication_id: track.publication_id, source: track.source, surface: track.surface,
        cause: causes.join('-') || 'none',
        target_fps: track.target_fps, capture_fps: round(captureFps), encoded_fps: round(encodedFps),
        width: num(top, 'frameWidth'), height: num(top, 'frameHeight'), layers: active.length,
        sent_kbps: Math.round((sum('bytesSent') * 8) / seconds / 1000),
        top_layer_kbps: Math.round((delta('s:', top, 'bytesSent') * 8) / seconds / 1000),
        target_kbps: Math.round(num(top, 'targetBitrate') / 1000),
        limitation: text(top, 'qualityLimitationReason'),
        limited_cpu_ms: Math.round(limitedCpu), limited_bandwidth_ms: Math.round(limitedBandwidth),
        encode_ms: frames ? round((sum('totalEncodeTime') * 1000) / frames) : 0,
        // Above 100% the encoders need more than one core/GPU queue to keep up.
        encode_load_percent: Math.round((sum('totalEncodeTime') / seconds) * 100),
        encoder: text(top, 'encoderImplementation'),
        hardware_encoder: typeof top.powerEfficientEncoder === 'boolean' ? top.powerEfficientEncoder : undefined,
        loss_percent: round(lossPercent), nacks: sum('nackCount'), plis: sum('pliCount'), keyframes: sum('keyFramesEncoded'),
        retransmitted_kbps: Math.round((sum('retransmittedBytesSent') * 8) / seconds / 1000),
        send_delay_ms: packets ? round((sum('totalPacketSendDelay') * 1000) / packets) : 0,
        ...network, cpu_pressure: context.cpuPressure, hidden: context.hidden,
        main_thread_blocked_ms: Math.round(context.mainThreadBlockedMs), interval_ms: Math.round(seconds * 1000),
      }
      const incident = causesBySender.get(track.publication_id)
      const joined = causes.join('-')
      if (joined !== (incident?.causes ?? '')) {
        if (joined) {
          causesBySender.set(track.publication_id, { causes: joined, since: incident?.since ?? now() })
          emit('stream.send.degraded', fields, joined === 'capture_slow_or_static' ? 'info' : 'warn')
        } else {
          causesBySender.delete(track.publication_id)
          emit('stream.send.recovered', { ...fields, cause: incident!.causes, duration_ms: Math.round(now() - incident!.since) })
        }
      } else if (detail) emit('stream.send', fields)
    }
  }

  const inspectReceive = (rows: Map<string, Row>, context: StreamContext, seconds: number, detail: boolean, live: Set<string>) => {
    const network = route(rows)
    for (const row of rows.values()) {
      if (row.type !== 'inbound-rtp' || row.kind !== 'video') continue
      // Bandwidth probes are a separate stream without a publication; their "loss" is not real.
      const track = context.tracks.get(String(row.trackIdentifier ?? ''))
      if (!track) continue
      live.add(track.publication_id)
      if (!previous.has(`r:${row.id}`)) continue
      const change = (field: string) => delta('r:', row, field)
      const received = change('framesReceived') / seconds
      const decoded = change('framesDecoded')
      const dropped = change('framesDropped'), freezes = change('freezeCount')
      const lost = change('packetsLost'), packets = change('packetsReceived')
      const lossPercent = packets + lost ? (lost / (packets + lost)) * 100 : 0
      const emitted = change('jitterBufferEmittedCount')
      const bufferMs = emitted ? (change('jitterBufferDelay') * 1000) / emitted : 0
      const decodeMs = decoded ? (change('totalDecodeTime') * 1000) / decoded : 0
      const usualFps = receivedFps.get(track.publication_id) ?? received

      const causes: string[] = []
      if (context.hidden) causes.push('background')
      if (lossPercent >= 1 || change('nackCount') >= 10) causes.push('download_loss')
      if (Number(network.rtt_ms ?? 0) >= 300 || num(row, 'jitter') >= 0.05) causes.push('download_latency')
      if (dropped > received * seconds * 0.1 || (received > 0 && decodeMs > 800 / received)) causes.push('decoder')
      if (context.mainThreadBlockedMs >= 500) causes.push('page_blocked')
      // Nothing wrong on this side and fewer frames than usual: look at the publisher.
      if (!causes.length) causes.push(received < usualFps * 0.85 ? 'fewer_frames_from_publisher' : 'short_gap')

      const fields: Fields = {
        publication_id: track.publication_id, source: track.source,
        freezes, freeze_ms: Math.round(change('totalFreezesDuration') * 1000), pauses: change('pauseCount'),
        received_fps: round(received), decoded_fps: round(decoded / seconds), usual_fps: round(usualFps), dropped,
        received_kbps: Math.round((change('bytesReceived') * 8) / seconds / 1000),
        width: num(row, 'frameWidth'), height: num(row, 'frameHeight'),
        packets_lost: lost, loss_percent: round(lossPercent), nacks: change('nackCount'), plis: change('pliCount'), keyframes: change('keyFramesDecoded'),
        jitter_ms: round(num(row, 'jitter') * 1000), buffer_ms: Math.round(bufferMs), decode_ms: round(decodeMs),
        decoder: text(row, 'decoderImplementation'),
        hardware_decoder: typeof row.powerEfficientDecoder === 'boolean' ? row.powerEfficientDecoder : undefined,
        ...network, cpu_pressure: context.cpuPressure, hidden: context.hidden,
        main_thread_blocked_ms: Math.round(context.mainThreadBlockedMs), interval_ms: Math.round(seconds * 1000),
      }
      if (freezes > 0) emit('stream.freeze', { ...fields, cause: causes.join('-') }, 'warn')
      else if (detail) emit('stream.receive', fields)
      // Slow average, so a dip is compared with the recent past and not with itself.
      receivedFps.set(track.publication_id, usualFps * 0.8 + received * 0.2)
    }
  }

  return {
    sample(reports: { send?: StatsReport; recv?: StatsReport }, context: StreamContext) {
      const send = indexReport(reports.send), recv = indexReport(reports.recv)
      const at = now(), seconds = (at - sampledAt) / 1000
      const live = new Set<string>()
      const detail = samples++ % DETAIL_EVERY === 0
      if (previous.size && seconds > 0.5) {
        inspectSend(send, context, seconds, detail, live)
        inspectReceive(recv, context, seconds, detail, live)
      }
      for (const key of causesBySender.keys()) if (!live.has(key)) causesBySender.delete(key)
      for (const key of receivedFps.keys()) if (!live.has(key)) receivedFps.delete(key)
      previous = new Map([...[...send].map(([id, row]) => [`s:${id}`, row] as const), ...[...recv].map(([id, row]) => [`r:${id}`, row] as const)])
      sampledAt = at
    },
  }
}
