// Comments that follow a task into another sharing scope (#4111). A move across
// scopes copies the task under a new id and trashes the original (copyTasks in
// ops.ts), so without this the comments stay on the trashed original and the moved
// task shows none. The server lets an account create only its own comments, so the
// mover's own comments go with the copy; other people's stay with the original.
import { db } from './db'
import { uuid } from './ids'
import { currentUserId } from './sharing'
import type { Comment } from './types'

interface Copied { entity: string; entityId: string; copyOf?: string; patch: Record<string, unknown> }

/** Whether a comment is one this device may write again on the copy. */
function copyable(c: Comment, me: string): boolean {
  return !c.deleted_at && c.author_id === me && !c.guest_name && !c.page_id && !c.note_id
}

/** The batch with the mover's comments of every copied task written again on its copy, oldest first, replies under their copied parent. */
export async function withCommentCopies<C extends Copied>(changes: C[]): Promise<(C | Copied & { create?: boolean })[]> {
  const copies = new Map(changes.flatMap((c) => (c.entity === 'task' && c.copyOf ? [[c.copyOf, c.entityId]] : [])))
  if (!copies.size) return changes
  const me = await currentUserId()
  if (!me) return changes
  const comments = (await db.comments.where('task_id').anyOf([...copies.keys()]).toArray())
    .filter((c) => copyable(c, me))
    .sort((a, b) => a.created_at - b.created_at)
  if (!comments.length) return changes
  const ids = new Map(comments.map((c) => [c.id, uuid()]))
  return [
    ...changes,
    ...comments.map((c) => ({
      entity: 'comment', entityId: ids.get(c.id)!, create: true,
      // task_id and author_id first: they place and authorize the comment (comments.ts createComment).
      patch: {
        task_id: copies.get(c.task_id)!, author_id: me, body: c.body, parent_id: (c.parent_id && ids.get(c.parent_id)) ?? null,
        mentions: c.mentions ?? [], created_at: c.created_at, edited_at: c.edited_at ?? null, deleted_at: null,
      },
    })),
  ]
}
