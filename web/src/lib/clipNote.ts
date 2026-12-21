// Clip to note (OpenSpec change clip-to-note): what a page clipped as a note reads like,
// and the note that already gathers clips from the same page. The selection becomes a
// quote and the page a source link at the end (D1); a later clip from that page adds its
// quote to the same note as a pending append, so every device folds it in (D2).
import { db } from './db'
import { uuid } from './ids'
import { mutate } from './ops'
import { noteChanged } from './resurface'
import type { SharePayload } from './share'
import type { Note } from './types'

/** The text as a Markdown quote, line by line; blank lines stay inside the quote. */
export function quoteOf(text: string): string {
  return text.trim() ? text.trim().split('\n').map((l) => (l.trim() ? `> ${l.trimEnd()}` : '>')).join('\n') : ''
}

/** The source line: a link to the page named after its title, else its host. */
export function sourceOf(p: SharePayload): string {
  if (!p.url) return ''
  const name = (p.title || new URL(p.url).host).replace(/[[\]]/g, '')
  return `[${name}](${p.url})`
}

/** A clip as note text (D1): the shared text as a quote, then the source link. */
export function clipText(p: SharePayload): string {
  return [quoteOf(p.text), sourceOf(p)].filter(Boolean).join('\n\n')
}

/** The text a later clip adds to the page's note (D2): what was typed, less the source line the note already has. */
export function clipAddition(text: string, p: SharePayload): string {
  const source = sourceOf(p)
  const out = source && text.trimEnd().endsWith(source) ? text.trimEnd().slice(0, -source.length) : text
  return out.trim()
}

/** The live note, last changed first, whose text links to the page `url`: the one earlier clips went to (D2). */
export async function clippedNoteFor(url: string): Promise<Note | null> {
  const needle = `](${url})`
  const notes = await db.notes.filter((n) => !n.deleted_at && !n.template && (n.description ?? '').includes(needle)).toArray()
  notes.sort((a, b) => noteChanged(b) - noteChanged(a))
  return notes[0] ?? null
}

/** Adds the text at the end of the note as a pending append, folded by every device that opens it (D2). */
export async function addClip(noteId: string, text: string): Promise<void> {
  await mutate('note', noteId, { [`appends.${uuid()}`]: text })
}
