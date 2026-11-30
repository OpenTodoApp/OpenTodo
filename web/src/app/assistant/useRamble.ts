// The assistant composer's microphone (OpenSpec change voice-ramble, design D2):
// long dictation with the recogniser this device chose for voice capture, offered
// only when voice capture is on and that recogniser can run here. The transcript
// goes into the composer's field as editable text; nothing is sent until the
// person sends. The engine is loaded lazily, with quick add's dictation engine.
import { type RefObject, useRef } from 'react'
import { loadQuickAddSettings, resolveLanguages } from '../../lib/nlp'
import { preferredLanguages, t } from '../../lib/i18n'
import type { Ramble, RambleView } from '../../lib/voice/ramble'
import { loadVoiceSettings, recognitionLanguage, recognitionTag } from '../../lib/voice/settings'
import { useVoiceEngine, useVoiceRecognizer } from '../../lib/voice/useVoice'
import { useShortcutScope } from '../shortcuts'

const IDLE: RambleView = { status: 'idle', elapsedMs: 0, announcement: '', message: null }

/** The latest ramble, so the panel's Escape stops it before closing anything (idle once disposed). */
const current: { ramble: Ramble | null } = { ramble: null }

/** Stops a listening ramble; reports whether one was listening. */
export function stopActiveRamble(): boolean {
  const r = current.ramble
  if (!r || r.status === 'idle') return false
  r.stop()
  return true
}

export interface RambleControl {
  /** Voice capture is on and its recogniser can run on this device. */
  enabled: boolean
  view: RambleView
  listening: boolean
  toggle: () => void
  start: () => void
  stop: () => void
  dismissMessage: () => void
}

export function useRamble(opts: { getText: () => string; setText: (s: string) => void; fieldRef: RefObject<HTMLTextAreaElement | null>; offered: boolean }): RambleControl {
  const { enabled: available, server } = useVoiceRecognizer()
  const enabled = opts.offered && available
  const latest = useRef(opts)
  latest.current = opts
  const queued = useRef(false)
  const { view, setView, controller: ramble } = useVoiceEngine(enabled, server, IDLE, ({ createRamble, startLongRecognition, startServerPieces }, update) => {
    const r = current.ramble = createRamble({
      getValue: () => latest.current.getText(),
      setValue: (v) => latest.current.setText(v),
      lang: () => {
        const langs = resolveLanguages(loadQuickAddSettings(), preferredLanguages())
        return recognitionTag(recognitionLanguage(loadVoiceSettings(), langs), preferredLanguages())
      },
      update: (v) => {
        update(v)
        if (v.status === 'idle') {
          // Focus back in the field with the caret at the end.
          const el = latest.current.fieldRef.current
          if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) }
        }
      },
    }, server ? (o) => startServerPieces(o) : (o) => startLongRecognition(o))
    if (queued.current) { queued.current = false; r.start() }
    return r
  })

  const listening = view.status !== 'idle'
  // Escape stops listening before any other Escape behaviour (as quick add's dictation).
  useShortcutScope('list', { 'list.dictate-stop': () => { ramble.current?.stop() } }, { capture: true, enabled: listening })

  const start = () => {
    if (!enabled) return
    if (ramble.current) ramble.current.start()
    else queued.current = true // the engine is still loading
  }
  return {
    enabled, view, listening, start,
    toggle: () => (listening ? ramble.current?.stop() : start()),
    stop: () => ramble.current?.stop(),
    dismissMessage: () => setView((v) => ({ ...v, message: null })),
  }
}

/** The announcement in the reader's language. */
export function rambleAnnouncement(v: RambleView): string {
  return v.announcement === 'Listening' ? t('Listening') : v.announcement === 'Stopped' ? t('Stopped') : v.announcement
}
