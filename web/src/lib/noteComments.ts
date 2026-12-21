// Comments on a passage of a standalone note (OpenSpec change note-passage-comments).
// They are ordinary synced comments with `note_id` in place of `task_id`: the
// thread's first comment keeps the commented passage (`anchor`), replies name it
// as their parent, and `resolved_at` on the first comment closes the thread for
// everyone. Lazy chunk only (the notes editor's).
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { mutate } from './ops'
import { currentUserId } from './sharing'
import { threadOrder, threadVisible, type Thread } from './comments'
import type { Comment } from './types'
import { t } from './i18n'
import { uuid } from './ids'

/** The commented passage, and a little of the text either side to find it again. */
export interface Anchor {
  quote: string
  before: string
  after: string
}

/** How much text either side of the passage is kept. */
export const ANCHOR_CONTEXT = 24
/** The longest passage kept; a longer selection keeps its start. */
export const MAX_QUOTE = 500

const NONE: Comment[] = []

/** The comments on a note, live. */
export function useNoteComments(noteId: string): Comment[] {
  return useLiveQuery(() => db.comments.where('note_id').equals(noteId).toArray(), [noteId], NONE)
}

/** The note's threads that still show (one comment at least not deleted), oldest first. */
export function noteThreads(comments: Comment[]): Thread[] {
  return threadOrder(comments).filter(threadVisible)
}

/** The passage a thread is about, or null when it has none or it cannot be read. */
export function anchorOf(c: Pick<Comment, 'anchor'>): Anchor | null {
  if (!c.anchor) return null
  try {
    const a = JSON.parse(c.anchor) as Partial<Anchor>
    return typeof a.quote === 'string' && a.quote ? { quote: a.quote, before: a.before ?? '', after: a.after ?? '' } : null
  } catch {
    return null
  }
}

/** The anchor of the text between `from` and `to` (offsets in the note's plain text). */
export function anchorIn(text: string, from: number, to: number): Anchor {
  const end = Math.min(to, from + MAX_QUOTE)
  return { quote: text.slice(from, end), before: text.slice(Math.max(0, from - ANCHOR_CONTEXT), from), after: text.slice(end, end + ANCHOR_CONTEXT) }
}

/**
 * Where a passage is in the note's text now: the occurrence of its words whose
 * surroundings match best, the full context first, then either side, then the
 * words alone when they occur once. Null when the words are gone.
 */
export function findAnchor(text: string, a: Anchor): { from: number; to: number } | null {
  const hits: number[] = []
  for (let at = text.indexOf(a.quote); at !== -1; at = text.indexOf(a.quote, at + 1)) hits.push(at)
  if (hits.length === 0) return null
  const score = (at: number) => {
    const before = text.slice(Math.max(0, at - a.before.length), at)
    const after = text.slice(at + a.quote.length, at + a.quote.length + a.after.length)
    return (before === a.before ? 2 : sharedEnd(before, a.before) / 100) + (after === a.after ? 2 : sharedStart(after, a.after) / 100)
  }
  let best = hits[0]
  for (const at of hits) if (score(at) > score(best)) best = at
  return { from: best, to: best + a.quote.length }
}

const sharedEnd = (x: string, y: string) => { let n = 0; while (n < x.length && n < y.length && x[x.length - 1 - n] === y[y.length - 1 - n]) n++; return n }
const sharedStart = (x: string, y: string) => { let n = 0; while (n < x.length && n < y.length && x[n] === y[n]) n++; return n }

/** Start a thread on a passage, or reply to one (`parentId`). Returns the comment's id. */
export async function commentOnNote(input: { noteId: string; body: string; anchor?: Anchor; parentId?: string }): Promise<string> {
  const body = input.body.trim()
  if (!body) throw new Error(t('a comment needs some text'))
  const author = await currentUserId()
  if (!author) throw new Error(t('sign in to comment'))
  const id = uuid()
  // note_id and author_id first: they place and authorize the comment.
  await mutate('comment', id, {
    note_id: input.noteId, author_id: author, body, parent_id: input.parentId ?? null,
    ...(input.anchor && !input.parentId ? { anchor: JSON.stringify(input.anchor) } : {}),
    mentions: [], created_at: Date.now(), edited_at: null, deleted_at: null,
  })
  return id
}

/** Resolve a thread, or open it again. */
export async function resolveThread(rootId: string, resolved: boolean): Promise<void> {
  await mutate('comment', rootId, { resolved_at: resolved ? Date.now() : null })
}
