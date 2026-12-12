// New voice note (OpenSpec change voice-notes, D4; voice-notes-capture D1): whether
// the recording sheet is open, and where the recording goes: a new note, or the
// note being edited (Record in its `/` menu). Tiny, on the first load; the sheet
// and the recorder are lazy.
import { createStore } from '../../lib/store'
import type { VoiceRecording } from '../../lib/voice/recorder'

export interface VoiceTarget {
  /** Puts the recording and its words into the note being edited, instead of a new note. */
  insert?: (rec: VoiceRecording, paragraphs: readonly string[]) => Promise<void>
}

const open = createStore<VoiceTarget | null>('voice note', null)

export function openVoiceNote(target: VoiceTarget = {}): void {
  open.set(target)
}

export function closeVoiceNote(): void {
  open.set(null)
}

/** Where the open sheet's recording goes. */
export const voiceTarget = (): VoiceTarget | null => open.get()

export const useVoiceNote = (): boolean => open.use() !== null

/** An installed app's "New voice note" shortcut opens the app with `?record=1` (D4). */
export function takeRecordLaunch(loc: Pick<Location, 'search' | 'pathname' | 'hash'> = location, hist: Pick<History, 'replaceState' | 'state'> = history): void {
  const q = new URLSearchParams(loc.search)
  if (q.get('record') !== '1') return
  q.delete('record')
  const rest = q.toString()
  hist.replaceState(hist.state, '', `${loc.pathname}${rest ? `?${rest}` : ''}${loc.hash}`)
  openVoiceNote()
}
