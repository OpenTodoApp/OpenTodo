// The assistant on the open note (OpenSpec change notes-assistant, D3): Propose
// labels, and on selected text Shorten, Rephrase and Extend. Each is one bounded
// turn about the open note; the passage goes as pasted (untrusted) material, and
// the answer is a change set always shown for review. The instructions are not
// translated on purpose: they are for the model, which answers in the note's language.
import { assistantStatus, openAssistantWith } from '../../lib/assistantStatus'
import { t } from '../../lib/i18n'
import { noteSelectionOf } from '../../lib/noteSelection'
import type { IconName } from '../../ui'

export const LABELS_PROMPT = 'Propose up to three labels for the open note: existing labels first (list_labels), a new one only when none fits. Change nothing else.'

const passage = (verb: string) => `${verb} the passage in the pasted text, which is part of the open note, keeping its meaning, Markdown and language. Then propose update_note with the note's whole text changed only in that passage. Change nothing else.`
export const PASSAGE_PROMPTS = {
  shorten: passage('Shorten'),
  rephrase: passage('Rephrase, more clearly,'),
  extend: passage('Extend, adding only what follows from it,'),
} as const

interface NoteCommand { id: string; label: string; icon: IconName; keywords: string; run: () => void }

/** Whether a note command can run: the assistant on the server, enabled, available and consented (not on the device). */
function offered(): boolean {
  const s = assistantStatus()
  return !!s && s.mode !== 'device' && s.reason !== 'demo' && s.enabled && s.available && s.consented
}

export function noteAssistantCommands(noteId: string): NoteCommand[] {
  if (!offered()) return []
  const ask = (text: string, pasted?: string) => () => openAssistantWith({ text, note: noteId, send: true, review: true, ...(pasted ? { pasted } : {}) })
  const out: NoteCommand[] = [
    { id: 'note:propose-labels', label: t('Propose labels'), icon: 'tag', keywords: 'assistant ai labels tags suggest note', run: ask(LABELS_PROMPT) },
  ]
  const selected = noteSelectionOf(noteId)
  if (selected) {
    out.push(
      { id: 'note:shorten', label: t('Shorten selection'), icon: 'sparkles', keywords: 'assistant ai shorter condense summarize note', run: ask(PASSAGE_PROMPTS.shorten, selected) },
      { id: 'note:rephrase', label: t('Rephrase selection'), icon: 'sparkles', keywords: 'assistant ai rewrite clearer note', run: ask(PASSAGE_PROMPTS.rephrase, selected) },
      { id: 'note:extend', label: t('Extend selection'), icon: 'sparkles', keywords: 'assistant ai longer expand elaborate note', run: ask(PASSAGE_PROMPTS.extend, selected) },
    )
  }
  return out
}
