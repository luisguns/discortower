import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RemoteAudioTrack } from '@gunns-dev/control-tower-client'
import { createRemoteVolume } from '../src/services/remoteVolume.ts'

// Same contract as HTMLMediaElement.volume.
const mediaElement = () => {
  let current = 1
  return {
    get volume() { return current },
    set volume(value) {
      if (value < 0 || value > 1) throw new DOMException('out of range', 'IndexSizeError')
      current = value
    },
  }
}

const setup = () => {
  const element = mediaElement()
  const track = new RemoteAudioTrack({}, 'microphone')
  track._attachedElements.add(element)
  const state = { playing: false, gain: null, sinkId: null, created: 0, disposed: 0, notify: null }
  const volume = createRemoteVolume(track, (_track, gain, sinkId, notify) => {
    Object.assign(state, { gain, sinkId, notify, created: state.created + 1 })
    return {
      isPlaying: () => state.playing,
      setGain: (value) => { state.gain = value },
      setSinkId: async (id) => { state.sinkId = id },
      dispose: () => { state.disposed += 1 },
    }
  })
  return { element, track, state, volume }
}

test('volumes up to 100% never create a boost', () => {
  const { element, state, volume } = setup()
  for (const level of [0, 0.3, 1]) { volume.setVolume(level); assert.equal(element.volume, level) }
  assert.equal(state.created, 0)
})

test('above 100% the boost takes over without silence or doubled audio', async () => {
  const { element, state, volume } = setup()
  await volume.setSinkId('headset')
  volume.setVolume(2)
  assert.deepEqual([state.gain, state.sinkId, element.volume], [2, 'headset', 1])
  state.playing = true; state.notify()
  assert.equal(element.volume, 0)
  volume.setVolume(4)
  assert.deepEqual([state.gain, state.created, element.volume], [4, 1, 0])
  volume.setVolume(0.5)
  assert.deepEqual([state.gain, element.volume], [0.5, 0])
  volume.setVolume(0)
  assert.deepEqual([state.gain, element.volume], [0, 0])
  volume.setVolume(3); state.playing = false; state.notify()
  assert.equal(element.volume, 1)
  volume.dispose()
  assert.equal(state.disposed, 1)
})

test('a boost that cannot start keeps the call alive at 100%', () => {
  const element = mediaElement()
  const track = new RemoteAudioTrack({}, 'microphone')
  track._attachedElements.add(element)
  for (const create of [() => null, () => { throw new Error('unsupported') }]) {
    createRemoteVolume(track, create).setVolume(4)
    assert.equal(element.volume, 1)
  }
})

test('providers that support boost still receive it directly', () => {
  const calls = []
  const volume = createRemoteVolume({ mediaStreamTrack: {}, setVolume: (value) => calls.push(value) }, () => assert.fail('unexpected boost'))
  volume.setVolume(2.5)
  assert.deepEqual(calls, [2.5])
})
