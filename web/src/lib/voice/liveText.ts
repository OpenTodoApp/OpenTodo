// The words of a voice note while it is recorded (OpenSpec change
// voice-notes-live-text): the browser's continuous recognition beside the
// recorder, split into paragraphs at pauses, and the note's title from the
// first sentence. Text only: no audio goes anywhere from here.
import { join } from './recognition'

/** A pause this long between phrases starts a new paragraph. */
export const PARAGRAPH_GAP_MS = 2000
/** Longest title taken from the transcript. */
export const TITLE_CHARS = 60

/**
 * Paragraphs of a growing transcript. `push` takes the recogniser's settled text
 * and the recording time; where the text grew after a pause of
 * `PARAGRAPH_GAP_MS` or more, the new words start a paragraph. `breakHere`
 * forces one (after Pause).
 */
export function createParagraphs(gap = PARAGRAPH_GAP_MS) {
  let done: string[] = []
  let current = ''
  let base = ''
  let lastGrowth = -Infinity
  let forced = false
  return {
    /** `final` is everything the current session settled; `at` the recording time. */
    push(final: string, at: number): void {
      const text = final.trim()
      if (!text.startsWith(base) || text.length <= base.length) {
        if (!text.startsWith(base)) { base = ''; current = text }
        return
      }
      const added = text.slice(base.length).trim()
      if (current && (forced || at - lastGrowth >= gap)) {
        done.push(current)
        current = added
      } else current = join([current, added])
      forced = false
      base = text
      lastGrowth = at
    },
    /** A new recognition session: its text starts empty, and the next words begin a paragraph. */
    newSession(): void {
      base = ''
      forced = true
    },
    paragraphs(): string[] {
      return [...done, current].map((p) => p.trim()).filter(Boolean)
    },
    reset(): void {
      done = []
      current = ''
      base = ''
      lastGrowth = -Infinity
      forced = false
    },
  }
}

/** The note's title: the transcript's first sentence, cut at a word within 60 characters. */
export function titleFrom(text: string, max = TITLE_CHARS): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return ''
  const sentence = (/^.*?[.!?…](?=\s|$)/.exec(flat)?.[0] ?? flat).replace(/[.…]$/, '')
  if (sentence.length <= max) return sentence
  const cut = sentence.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[,;:]$/, '')}…`
}
