// Feature detection only, kept apart from the recognition engine so the main bundle
// can decide whether to show voice capture without loading it (OpenSpec `voice-capture`).
import type { SpeechRecognitionCtor } from './recognition'

type Win = { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor; opentodoShell?: { platform?: unknown } }

/**
 * The engine's constructor, standard or prefixed, or null (Firefox, old browsers, tests).
 * Null in the Android app too: Android's web view names the constructor but has no
 * recogniser behind it, and starting one there reloaded the page instead of listening
 * (GitHub issue 2469). The app dictates through the server's speech service.
 */
export function recognitionConstructor(win: unknown = globalThis): SpeechRecognitionCtor | null {
  const w = win as Win | undefined
  if (w?.opentodoShell?.platform === 'android') return null
  return w?.SpeechRecognition ?? w?.webkitSpeechRecognition ?? null
}

export function isSupported(win: unknown = globalThis): boolean {
  return recognitionConstructor(win) !== null
}

/** Whether this browser can record a voice note (voice-notes D4): a recorder and a microphone to ask for. */
export function canRecord(win: unknown = globalThis): boolean {
  const w = win as { MediaRecorder?: unknown; navigator?: Navigator } | undefined
  return !!(w?.MediaRecorder && w.navigator?.mediaDevices?.getUserMedia)
}
