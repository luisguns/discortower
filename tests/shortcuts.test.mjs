import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findShortcutAction } from '../src/services/shortcuts.ts'

const unassigned = { microphone: '', deafen: '', camera: '', screenShare: '', leave: '' }
const press = (key, modifiers = {}) => ({ key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...modifiers })

test('keys that are not shortcuts never trigger an unassigned action', () => {
  const events = [
    press('Alt', { altKey: true }), press('Shift', { shiftKey: true }),
    press('Control', { ctrlKey: true }), press('Meta', { metaKey: true }),
    press('Tab'), press('Enter'), press('Escape'), press('a'), press(' '),
  ]
  for (const event of events) {
    assert.equal(findShortcutAction(unassigned, event), undefined, event.key)
    assert.equal(findShortcutAction({ ...unassigned, microphone: 'Control+M' }, event), undefined, event.key)
  }
})

test('assigned shortcuts still trigger only their own action', () => {
  const bindings = { ...unassigned, microphone: 'Control+M', deafen: 'F8' }
  assert.equal(findShortcutAction(bindings, press('m', { ctrlKey: true })), 'microphone')
  assert.equal(findShortcutAction(bindings, press('F8')), 'deafen')
  assert.equal(findShortcutAction(bindings, press('m', { altKey: true })), undefined)
})
