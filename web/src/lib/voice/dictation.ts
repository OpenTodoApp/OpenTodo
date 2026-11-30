// Dictation state machine for quick add (OpenSpec `voice-capture`, D2 and error
// handling). Framework-free so it can be unit tested: the host gives access to the
// input's text and caret, and receives view updates. The transcript only ever
// becomes input text; saving stays the quick-add Enter handler.
import { startRecognition } from './recognition'
import { createVoiceController, MESSAGES, type Recognizer, type VoiceController, type VoiceView } from './controller'
import { resettable } from '../moduleState'

export type DictationView = VoiceView
export type Dictation = VoiceController

export interface DictationHost {
  getValue(): string
  getSelection(): { start: number; end: number }
  /** Replace the input text (through the normal change path) and put the caret at `caret`. */
  setValue(value: string, caret: number): void
  /** Spoken-token normalisation for the final transcript. */
  normalize(text: string): string
  /** BCP 47 recognition language, or undefined for the browser default. */
  lang(): string | undefined
  /** Human name of a language tag for the fallback notice ("Italian"). */
  languageName?(tag: string): string
  update(view: DictationView): void
}

/** Tags the engine rejected this session; the fallback notice is shown once per tag. */
const unsupportedTags = new Set<string>()

/** For tests. */
export function resetLanguageFallbacks(): void {
  unsupportedTags.clear()
}
resettable('dictation', resetLanguageFallbacks)

/** Insert `text` between `prefix` and `suffix` with single spaces; the caret goes right after it. */
export function insertTranscript(prefix: string, text: string, suffix: string): { value: string; caret: number } {
  if (!text) return { value: prefix + suffix, caret: prefix.length }
  const before = prefix && !/\s$/.test(prefix) ? `${prefix} ` : prefix
  const after = suffix && !/^\s/.test(suffix) ? ` ${suffix}` : suffix
  return { value: before + text + after, caret: before.length + text.length }
}

export function createDictation(host: DictationHost, recognize: Recognizer = startRecognition, allow?: () => Promise<boolean>): Dictation {
  return createVoiceController<DictationView>({
    view: { status: 'idle', announcement: '', message: null },
    update: (v) => host.update(v),
    recognize,
    allow,
    round: (scope, retried) => {
      const original = host.getValue()
      const sel = host.getSelection()
      const prefix = original.slice(0, sel.start)
      const suffix = original.slice(sel.end)
      const wanted = retried ? undefined : host.lang()
      const lang = wanted && unsupportedTags.has(wanted) ? undefined : wanted
      let final = ''
      let touched = false
      return {
        lang,
        // A language fallback notice stays visible through the retried session.
        starting: { message: retried ? scope.view.message : null },
        onResult: (r) => {
          final = r.final
          const { value, caret } = insertTranscript(prefix, [r.final, r.interim].filter(Boolean).join(' '), suffix)
          touched = true
          host.setValue(value, caret)
        },
        end: (error) => {
          if (final) {
            const { value, caret } = insertTranscript(prefix, host.normalize(final), suffix)
            host.setValue(value, caret)
          } else if (touched) {
            // Only interim words were heard: put the line back as it was.
            host.setValue(original, sel.end)
          }
          if (error?.kind === 'language' && lang && !scope.disposed) {
            unsupportedTags.add(lang)
            scope.set({ message: MESSAGES.language(host.languageName?.(lang) ?? lang) })
            scope.retry()
            return false
          }
          // no-speech and aborted stop quietly; the input text is never cleared.
          return retried ? scope.view.message : null
        },
      }
    },
  })
}
