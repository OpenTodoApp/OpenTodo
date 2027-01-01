import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FakeRecognition } from '../lib/voice/fakeRecognition'
import { QuickAdd } from './QuickAdd'
import { VoiceSettingsSection } from './VoiceSettings'

const store = new Map<string, string>()
const g = globalThis as Record<string, unknown>

beforeEach(() => {
  store.clear()
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
})
afterEach(() => {
  delete g.localStorage
  delete g.SpeechRecognition
})

const quickAdd = () => renderToStaticMarkup(<QuickAdd placeholder="Add a task" onAdd={() => undefined} voiceShortcut />)

describe('voice capture UI', () => {
  it('offers the microphone before it is turned on, where recognition exists (spec "Opt-in per device")', () => {
    g.SpeechRecognition = FakeRecognition
    expect(quickAdd()).toContain('data-voice-button')
  })

  it('shows no microphone once it was turned off on this device, or where recognition is missing', () => {
    expect(quickAdd()).not.toContain('data-voice-button')
    g.SpeechRecognition = FakeRecognition
    store.set('opentodo.voice', JSON.stringify({ enabled: false, decided: true, lang: null }))
    expect(quickAdd()).not.toContain('data-voice-button')
  })

  it('shows the microphone button once enabled on a supporting browser', () => {
    g.SpeechRecognition = FakeRecognition
    store.set('opentodo.voice', JSON.stringify({ enabled: true, lang: null }))
    const html = quickAdd()
    expect(html).toContain('data-voice-button')
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('aria-label="Dictate a task"')
    expect(html).toContain('data-voice-status')
  })

  it('hides the button when the browser has no recognition, whatever the setting', () => {
    store.set('opentodo.voice', JSON.stringify({ enabled: true, lang: null }))
    expect(quickAdd()).not.toContain('data-voice-button')
  })

  // GitHub issue 2469: the Android app's web view names the constructor but cannot recognise.
  it('hides the button in the Android app with the browser recogniser chosen', () => {
    g.SpeechRecognition = FakeRecognition
    g.opentodoShell = { bridge: 1, platform: 'android', app: '1.0.0', capabilities: ['microphone'] }
    store.set('opentodo.voice', JSON.stringify({ enabled: true, lang: null }))
    try {
      expect(quickAdd()).not.toContain('data-voice-button')
    } finally {
      delete g.opentodoShell
    }
  })

  it('disables the switch with an explanation when the browser has no recognition', () => {
    const html = renderToStaticMarkup(<VoiceSettingsSection />)
    expect(html).toMatch(/<button[^>]*role="switch"[^>]*disabled=""/)
    expect(html).toContain('This browser has no speech recognition')
  })

  it('offers the switch, off, where recognition exists', () => {
    g.SpeechRecognition = FakeRecognition
    const html = renderToStaticMarkup(<VoiceSettingsSection />)
    expect(html).not.toMatch(/disabled=""/)
    expect(html).not.toMatch(/checked=""/)
    expect(html).toContain('Shift+V')
  })
})
