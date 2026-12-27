// The assistant on the open note (notes-assistant D3): offered only where the server
// assistant can run; the passage commands need a selection in that note; each turn
// names the note, carries the passage as pasted material and asks for review.
import { afterEach, describe, expect, it } from 'vitest'
import { resetAssistantStatus, setAssistantStatus, takeAssistantPrefill, type AssistantStatus } from '../../lib/assistantStatus'
import { recordNoteSelection } from '../../lib/noteSelection'
import { LABELS_PROMPT, noteAssistantCommands, PASSAGE_PROMPTS, TASKS_PROMPT, TIDY_PROMPT, tidyOffered, tidyVoiceNote } from './noteAssistant'

const on: AssistantStatus = {
  available: true, enabled: true, reason: '', provider: 'gemini', provider_label: 'Google Gemini', model: 'm', consented: true,
  disclosure_version: 2, fields: [], allow_member_keys: false, own_key_set: false, operator_key_set: true, images: true,
}
afterEach(() => { resetAssistantStatus(); recordNoteSelection('note', 'n1', ''); takeAssistantPrefill() })
const ids = (noteId: string) => noteAssistantCommands(noteId).map((c) => c.id)

describe('note commands', () => {
  it('offers Propose labels, and the passage commands only with a selection in the open note', () => {
    setAssistantStatus(on)
    expect(ids('n1')).toEqual(['note:propose-labels', 'note:to-tasks'])
    recordNoteSelection('note', 'n2', 'elsewhere')
    expect(ids('n1')).toEqual(['note:propose-labels', 'note:to-tasks'])
    recordNoteSelection('note', 'n1', 'A long paragraph')
    expect(ids('n1')).toEqual(['note:propose-labels', 'note:to-tasks', 'note:shorten', 'note:rephrase', 'note:extend'])
    recordNoteSelection('note', 'n1', '')
    expect(ids('n1')).toEqual(['note:propose-labels', 'note:to-tasks'])
  })

  it('sends one reviewed turn about the note, the passage as pasted material', () => {
    setAssistantStatus(on)
    recordNoteSelection('note', 'n1', 'A long paragraph')
    noteAssistantCommands('n1').find((c) => c.id === 'note:shorten')!.run()
    expect(takeAssistantPrefill()).toEqual({ text: PASSAGE_PROMPTS.shorten, note: 'n1', send: true, review: true, pasted: 'A long paragraph' })
    noteAssistantCommands('n1')[0].run()
    expect(takeAssistantPrefill()).toEqual({ text: LABELS_PROMPT, note: 'n1', send: true, review: true })
  })

  it('Turn this note into tasks: the capture skill on the note, reviewed, the note left as it is (capture-everywhere D5)', () => {
    setAssistantStatus(on)
    noteAssistantCommands('n1').find((c) => c.id === 'note:to-tasks')!.run()
    expect(takeAssistantPrefill()).toEqual({ text: TASKS_PROMPT, skill: 'capture', note: 'n1', send: true, review: true })
    expect(TASKS_PROMPT).toContain('Leave the note as it is')
  })

  it('offers nothing without consent or where the assistant runs on the device', () => {
    setAssistantStatus({ ...on, consented: false })
    expect(ids('n1')).toEqual([])
    setAssistantStatus({ ...on, mode: 'device' })
    expect(ids('n1')).toEqual([])
  })

  it('Tidy the words: one reviewed turn about the voice note, keeping its recording (voice-notes-tidy)', () => {
    expect(tidyOffered()).toBe(false)
    setAssistantStatus(on)
    expect(tidyOffered()).toBe(true)
    tidyVoiceNote('n1')
    expect(takeAssistantPrefill()).toEqual({ text: TIDY_PROMPT, note: 'n1', send: true, review: true })
    expect(TIDY_PROMPT).toContain('Keep each recording line')
  })
})
