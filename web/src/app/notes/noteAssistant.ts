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

/** Tidy the words of a voice note (voice-notes-tidy D1). */
export const TIDY_PROMPT = 'The open note is a voice note: a recording, then the words heard, written down as spoken. Tidy those words: fix punctuation and capitals, drop filler words, repetitions and false starts, join broken sentences, and start a paragraph where the topic changes. Keep every fact and name, the speaker\'s wording where it is clear, and the language. Keep each recording line (![…](attachment:…)) exactly where it is. Then propose update_note with the note\'s whole text. Change nothing else.'

interface NoteCommand { id: string; label: string; icon: IconName; keywords: string; run: () => void }

/** Whether a note command can run: the assistant on the server, enabled, available and consented (not on the device). */
function offered(): boolean {
  const s = assistantStatus()
  return !!s && s.mode !== 'device' && s.reason !== 'demo' && s.enabled && s.available && s.consented
}

/** Whether Tidy is offered on a recording in this note (voice-notes-tidy D1). */
export const tidyOffered = offered

/** Tidy the words of the voice note: one reviewed turn about it. */
export function tidyVoiceNote(noteId: string): void {
  openAssistantWith({ text: TIDY_PROMPT, note: noteId, send: true, review: true })
}

/** Turn the open note into tasks (capture-everywhere D5): the capture skill on the note's words, a voice note's included. */
export const TASKS_PROMPT = 'Turn the open note into tasks: one task per action it mentions, in its words and language, with a date, project or priority only where the note says so. Leave the note as it is.'

export function noteAssistantCommands(noteId: string): NoteCommand[] {
  if (!offered()) return []
  const ask = (text: string, pasted?: string) => () => openAssistantWith({ text, note: noteId, send: true, review: true, ...(pasted ? { pasted } : {}) })
  const out: NoteCommand[] = [
    { id: 'note:propose-labels', label: t('Propose labels'), icon: 'tag', keywords: 'assistant ai labels tags suggest note', run: ask(LABELS_PROMPT) },
    { id: 'note:to-tasks', label: t('Turn this into tasks'), icon: 'list-checks', keywords: 'assistant ai tasks actions voice note capture extract todo',
      run: () => openAssistantWith({ text: TASKS_PROMPT, skill: 'capture', note: noteId, send: true, review: true }) },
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

/** Whether the week's summary is offered in the review's Notes step (week-in-notes D3). */
export const weekOffered = offered

/** The turn about the week's notes (week-in-notes D2); `title` and `questions` are in the app language. */
export function weekPrompt(o: { from: string; to: string; title: string; questions: string }): string {
  return `The pasted text holds the notes I wrote or changed from ${o.from} to ${o.to}, each under a line "## title (?note=id)". Read them, then propose:
1. create_note titled "${o.title}": what the notes were about, in at most five bullets, each ending with links to the notes it draws on written as [title](?note=id); then, only when there are any, a heading "${o.questions}" listing the questions the notes leave open.
2. create_tasks for at most seven things the notes say I should do that are not tasks yet (check with search_tasks), each titled as a next action.
Write in the language of the notes. Change nothing else.`
}

/** Sum up the week's notes: one reviewed turn with the notes as pasted (untrusted) material. */
export function sumUpWeek(o: { from: string; to: string; title: string; questions: string; pasted: string }): void {
  openAssistantWith({ text: weekPrompt(o), pasted: o.pasted, send: true, review: true })
}
