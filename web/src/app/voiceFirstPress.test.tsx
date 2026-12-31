// @vitest-environment happy-dom
// The microphone's first press (OpenSpec `voice-capture`, "Opt-in per device"): before the
// person answered on this device, quick add offers the microphone; its first press shows the
// statement, and only Turn on starts listening. Cancel leaves it off and offered.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../lib/db'
import { FakeRecognition } from '../lib/voice/fakeRecognition'
import { loadVoiceSettings } from '../lib/voice/settings'
import { click, render, waitFor } from '../ui/test-utils'
import { QuickAdd } from './QuickAdd'

const g = globalThis as Record<string, unknown>
let n = 0
beforeEach(() => {
  localStorage.clear()
  useDatabase(`voice-first-${Date.now()}-${n++}`)
  FakeRecognition.instances = []
  g.SpeechRecognition = FakeRecognition
})
afterEach(() => { delete g.SpeechRecognition })

const mic = () => document.querySelector<HTMLButtonElement>('[data-voice-button]')
const statement = () => document.querySelector('[data-testid="voice-statement"]')

describe('the microphone before voice capture is on', () => {
  it('asks first, and listens only after Turn on', async () => {
    await render(<QuickAdd placeholder="Add a task" bar onAdd={vi.fn()} />)
    expect(mic()).not.toBeNull()
    await click(mic()!)
    await waitFor(() => !!statement(), 'statement shown')
    expect(FakeRecognition.instances.some((r) => r.started)).toBe(false)
    expect(loadVoiceSettings().enabled).toBe(false)
    await click(document.querySelector<HTMLButtonElement>('[data-voice-confirm]')!)
    expect(loadVoiceSettings()).toMatchObject({ enabled: true, decided: true, recognizer: 'browser' })
    await waitFor(() => FakeRecognition.instances.some((r) => r.started), 'listening')
  })

  it('stays off after Cancel', async () => {
    await render(<QuickAdd placeholder="Add a task" bar onAdd={vi.fn()} />)
    await click(mic()!)
    await waitFor(() => !!statement(), 'statement shown')
    await click([...document.querySelectorAll<HTMLButtonElement>('[data-testid="voice-statement"] button')].find((b) => b.textContent === 'Cancel')!)
    await waitFor(() => !statement(), 'statement closed')
    expect(loadVoiceSettings().enabled).toBe(false)
    expect(mic()).not.toBeNull()
  })
})
