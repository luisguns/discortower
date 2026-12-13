import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStreamHealth } from '../src/services/streamHealth.ts'

const ADDRESS = '203.0.113.7'
const report = (rows) => new Map(rows.map(row => [row.id, { ...row }]))

// Five-second samples of a 30 FPS stream; overrides describe one interval.
const setup = () => {
  const events = []
  let now = 0
  const total = {}
  const add = (key, value) => (total[key] = (total[key] ?? 0) + value)
  const health = createStreamHealth((event, fields, level = 'info') => events.push({ event, level, ...fields }), () => now)
  const tick = ({ captured = 150, encoded = 150, cpu = 0, bandwidth = 0, lost = 0, received = 150, decoded = received, freezes = 0, dropped = 0,
    downLost = 0, encodeMs = 5, context = {} } = {}) => {
    now += 5000
    events.length = 0
    add('captured', captured); add('encoded', encoded); add('cpu', cpu); add('bandwidth', bandwidth); add('lost', lost); add('sent', 1000)
    add('received', received); add('decoded', decoded); add('freezes', freezes); add('dropped', dropped); add('downLost', downLost); add('got', 1000)
    add('encodeTime', encoded * encodeMs / 1000); add('probe', 96)
    const route = [
      { id: 'T', type: 'transport', selectedCandidatePairId: 'P' },
      { id: 'P', type: 'candidate-pair', localCandidateId: 'L', currentRoundTripTime: 0.04, availableOutgoingBitrate: 9e6 },
      { id: 'L', type: 'local-candidate', candidateType: 'host', protocol: 'udp', address: ADDRESS },
    ]
    health.sample({
      send: report([...route,
        { id: 'S', type: 'media-source', kind: 'video', trackIdentifier: 'mine', frames: total.captured },
        { id: 'q', type: 'outbound-rtp', kind: 'video', mediaSourceId: 'S', frameWidth: 480, framesEncoded: total.encoded, packetsSent: total.sent, totalEncodeTime: total.encodeTime, qualityLimitationDurations: { cpu: 0, bandwidth: 0 } },
        { id: 'f', type: 'outbound-rtp', kind: 'video', mediaSourceId: 'S', frameWidth: 1920, framesEncoded: total.encoded, packetsSent: total.sent, totalEncodeTime: total.encodeTime,
          encoderImplementation: 'NVENC', powerEfficientEncoder: true, qualityLimitationReason: cpu ? 'cpu' : 'none', qualityLimitationDurations: { cpu: total.cpu, bandwidth: total.bandwidth } },
        { id: 'R', type: 'remote-inbound-rtp', kind: 'video', localId: 'f', packetsLost: total.lost },
      ]),
      recv: report([...route,
        { id: 'probe', type: 'inbound-rtp', kind: 'video', mid: 'probator', framesDecoded: 0, packetsLost: total.probe, freezeCount: 0 },
        { id: 'in', type: 'inbound-rtp', kind: 'video', trackIdentifier: 'theirs', frameWidth: 1920, framesReceived: total.received, framesDecoded: total.decoded,
          framesDropped: total.dropped, freezeCount: total.freezes, totalFreezesDuration: total.freezes * 0.3, packetsReceived: total.got, packetsLost: total.downLost, jitter: 0.003 },
      ]),
    }, {
      tracks: new Map([
        ['mine', { publication_id: 'producer-a', source: 'screen_share', target_fps: 30, surface: 'window' }],
        ['theirs', { publication_id: 'producer-b', source: 'screen_share' }],
      ]),
      hidden: false, cpuPressure: 'critical', mainThreadBlockedMs: 0, ...context,
    })
    return events.map(event => ({ ...event }))
  }
  return { tick }
}
const find = (events, name) => events.find(({ event }) => event === name)

test('reports why a publisher is sending fewer frames', () => {
  const { tick } = setup()
  assert.deepEqual(tick(), [])
  tick()
  const cpu = find(tick({ encoded: 90, cpu: 4, encodeMs: 40 }), 'stream.send.degraded')
  assert.equal(cpu.level, 'warn')
  assert.equal(cpu.cause, 'cpu-encoder_behind')
  assert.deepEqual([cpu.capture_fps, cpu.encoded_fps, cpu.limited_cpu_ms, cpu.cpu_pressure, cpu.encoder, cpu.hardware_encoder, cpu.publication_id, cpu.rtt_ms],
    [30, 18, 4000, 'critical', 'NVENC', true, 'producer-a', 40])
  assert.equal(find(tick({ encoded: 90, cpu: 4 }), 'stream.send.degraded'), undefined)
  const recovered = find(tick(), 'stream.send.recovered')
  assert.deepEqual([recovered.cause, recovered.duration_ms], ['cpu-encoder_behind', 10_000])
  assert.equal(find(tick({ bandwidth: 3 }), 'stream.send.degraded').cause, 'upload_bandwidth')
  assert.equal(find(tick({ lost: 100 }), 'stream.send.degraded').cause, 'upload_network')
  tick()
  // A still window is recorded, but not as a warning.
  const still = find(tick({ captured: 10, encoded: 10 }), 'stream.send.degraded')
  assert.deepEqual([still.level, still.cause], ['info', 'capture_slow_or_static'])
})

test('places a viewer freeze on the download, the computer or the publisher', () => {
  const { tick } = setup()
  tick(); tick(); tick()
  const cause = (sample) => { const freeze = find(tick({ freezes: 2, ...sample }), 'stream.freeze'); tick(); return freeze }
  const upstream = cause({ received: 100 })
  assert.deepEqual([upstream.cause, upstream.level, upstream.freezes, upstream.freeze_ms, upstream.packets_lost], ['fewer_frames_from_publisher', 'warn', 2, 600, 0])
  assert.equal(cause({}).cause, 'short_gap')
  assert.equal(cause({ downLost: 50 }).cause, 'download_loss')
  assert.equal(cause({ decoded: 100, dropped: 50 }).cause, 'decoder')
  assert.equal(cause({ context: { mainThreadBlockedMs: 900 } }).cause, 'page_blocked')
  assert.equal(cause({ context: { hidden: true } }).cause, 'background')
})

test('keeps volume low and never emits addresses or probe streams', () => {
  const { tick } = setup()
  const all = Array.from({ length: 13 }, () => tick()).flat()
  assert.deepEqual([all.filter(e => e.event === 'stream.send').length, all.filter(e => e.event === 'stream.receive').length], [4, 4])
  assert.equal(all.some(event => event.level === 'warn' || event.packets_lost > 0), false)
  assert.equal(JSON.stringify(all).includes(ADDRESS), false)
})
