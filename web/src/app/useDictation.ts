import { type RefObject, useLayoutEffect, useRef } from 'react'
import { type LabelRef, type ProjectRef, resolveLanguages, type QuickAddSettings } from '../lib/nlp'
import type { DictationView } from '../lib/voice/dictation'
import { recognitionLanguage, recognitionTag, saveVoiceSettings } from '../lib/voice/settings'
import { useVoiceEngine, useVoiceRecognizer } from '../lib/voice/useVoice'
import { useShortcutScope } from './shortcuts'
import { preferredLanguages } from '../lib/i18n'

function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag
  } catch {
    return tag
  }
}

const IDLE: DictationView = { status: 'idle', announcement: '', message: null }

/**
 * Voice dictation for one quick-add input (OpenSpec `voice-capture`). Off unless the
 * per-device setting is on and the browser has speech recognition. The transcript is
 * written through `setText`, the same path as typing, so parsing and chips apply;
 * nothing is ever submitted from here.
 */
export function useDictation(opts: {
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>
  getText: () => string
  setText: (next: string) => void
  settings: QuickAddSettings
  projects: readonly ProjectRef[]
  labels: readonly LabelRef[]
  /** Listen for the global Shift+V shortcut (only the main quick add of a view). */
  shortcut?: boolean
}) {
  const { voice, server, enabled, offer, host } = useVoiceRecognizer()
  const latest = useRef(opts)
  latest.current = opts
  const voiceRef = useRef(voice)
  voiceRef.current = voice
  const caret = useRef<number | null>(null)
  const { view, controller: dictation } = useVoiceEngine(enabled, server, IDLE, ({ createDictation, normalizeSpoken, startServerRecognition }, update) => createDictation({
    getValue: () => latest.current.getText(),
    getSelection: () => {
      const el = latest.current.inputRef.current
      const len = latest.current.getText().length
      return { start: el?.selectionStart ?? len, end: el?.selectionEnd ?? len }
    },
    setValue: (value, at) => {
      caret.current = at
      latest.current.setText(value)
    },
    normalize: (text) => {
      const o = latest.current
      const langs = resolveLanguages(o.settings, preferredLanguages())
      return normalizeSpoken(text, [recognitionLanguage(voiceRef.current, langs), ...langs], { projects: o.projects, labels: o.labels })
    },
    lang: () => {
      const langs = resolveLanguages(latest.current.settings, preferredLanguages())
      return recognitionTag(recognitionLanguage(voiceRef.current, langs), preferredLanguages())
    },
    languageName,
    update,
  }, server ? startServerRecognition : undefined))

  // Keep the caret where the dictation put it after React re-renders the input.
  useLayoutEffect(() => {
    if (caret.current === null) return
    const el = opts.inputRef.current
    if (el) {
      el.focus()
      el.setSelectionRange(caret.current, caret.current)
    }
    caret.current = null
  })

  const active = view.status !== 'idle'

  // Escape stops listening before any other Escape behaviour (closing panels, blurring): a capturing frame.
  useShortcutScope('list', { 'list.dictate-stop': () => { dictation.current?.stop() } }, { capture: true, enabled: active })

  // Shift+V outside text fields starts dictation into this quick add.
  useShortcutScope('list', { 'list.dictate': () => { start() } }, { enabled: enabled && !!opts.shortcut })

  function start() {
    const el = latest.current.inputRef.current
    if (el && document.activeElement !== el) {
      el.focus()
      const end = el.value.length
      el.setSelectionRange(end, end)
    }
    dictation.current?.start()
  }

  // After the statement on the microphone's first press: start as soon as the engine chunk is loaded.
  function startSoon(tries = 60) {
    if (dictation.current) start()
    else if (tries > 0) setTimeout(() => startSoon(tries - 1), 50)
  }

  return {
    enabled,
    /** Before the person answered on this device: the recogniser the microphone offers, after its statement. */
    offer,
    host,
    accept: () => {
      if (!offer) return
      saveVoiceSettings({ ...voiceRef.current, enabled: true, decided: true, recognizer: offer })
      startSoon()
    },
    view,
    listening: active,
    toggle: () => (active ? dictation.current?.stop() : start()),
    dismissMessage: () => dictation.current?.dismissMessage(),
  }
}
