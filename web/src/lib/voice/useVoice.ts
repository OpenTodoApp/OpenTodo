// The React side of voice capture (OpenSpec `voice-capture`, D7 and D10): whether
// this device's recogniser can run here, and the engine chunk, loaded only while it
// can, with one controller that is disposed on unmount.
import { useEffect, useRef, useState } from 'react'
import type { VoiceController, VoiceView } from './controller'
import { loadVoiceSettings, onVoiceSettingsChange, type Recognizer } from './settings'
import { canRecord, useSpeechService } from './speechService'
import { isSupported } from './support'

type Engine = typeof import('./engine')

/** The device's voice settings; `enabled` when voice capture is on and its recogniser can run here. */
export function useVoiceRecognizer() {
  const [voice, setVoice] = useState(loadVoiceSettings)
  useEffect(() => onVoiceSettingsChange(() => setVoice(loadVoiceSettings())), [])
  // Only a device that chose the server's service asks the server about it.
  const undecided = !voice.enabled && !voice.decided
  // Before the person answered, the server's service is offered only when this app already knows it is connected: no request for it.
  const service = useSpeechService(voice.enabled && voice.recognizer === 'server')
  // The server's service needs a connected service and a recorder; the browser's needs recognition.
  const server = voice.recognizer === 'server' && service.connected && canRecord()
  // What the microphone offers before the person answered: the browser's recogniser first, as Settings does.
  const offer: Recognizer | null = !undecided ? null : isSupported() ? 'browser' : service.connected && canRecord() ? 'server' : null
  return { voice, server, enabled: voice.enabled && (server || (voice.recognizer === 'browser' && isSupported())), offer, host: service.host ?? '' }
}

/** One controller from the engine while `enabled`, made again when the recogniser changes. */
export function useVoiceEngine<V extends VoiceView>(enabled: boolean, server: boolean, idle: V, create: (engine: Engine, update: (view: V) => void) => VoiceController) {
  const [view, setView] = useState<V>(idle)
  const controller = useRef<VoiceController | null>(null)
  const make = useRef(create)
  make.current = create
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let c: VoiceController | null = null
    // The engine is a separate chunk, loaded only when voice capture is on (D7).
    void import('./engine').then((engine) => {
      if (!cancelled) controller.current = c = make.current(engine, setView)
    })
    return () => {
      cancelled = true
      c?.dispose()
      controller.current = null
      setView(idle)
    }
  }, [enabled, server, idle])
  return { view, setView, controller }
}
