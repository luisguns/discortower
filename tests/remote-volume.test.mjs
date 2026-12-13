import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RemoteAudioTrack } from '@gunns-dev/control-tower-client'
import { applyRemoteVolume } from '../src/services/remoteVolume.ts'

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

const trackWith = (element) => {
  const track = Object.create(RemoteAudioTrack.prototype)
  track._attachedElements = new Set([element])
  return track
}

test('a saved volume above 100% does not break a Control Tower call', () => {
  const element = mediaElement()
  const track = trackWith(element)
  assert.throws(() => track.setVolume(2), { name: 'IndexSizeError' })
  applyRemoteVolume(track, 0.3)
  assert.equal(element.volume, 0.3)
  for (const volume of [1.01, 2, 4]) {
    applyRemoteVolume(track, volume)
    assert.equal(element.volume, 1)
  }
  applyRemoteVolume(track, 0)
  assert.equal(element.volume, 0)
})

test('providers that support boost still receive it', () => {
  const calls = []
  applyRemoteVolume({ setVolume: (value) => calls.push(value) }, 2.5)
  assert.deepEqual(calls, [2.5])
})
