// New voice note (OpenSpec change voice-notes, D4): whether the recording sheet is
// open. Tiny, on the first load; the sheet and the recorder are lazy.
import { createStore } from '../../lib/store'

const open = createStore('voice note', false)

export function openVoiceNote(): void {
  open.set(true)
}

export function closeVoiceNote(): void {
  open.set(false)
}

export const useVoiceNote = (): boolean => open.use()
