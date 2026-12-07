// Comments on the client (OpenSpec `comments-and-activity`). A comment is an
// ordinary synced entity: writing one is a mutate() (applied locally, queued,
// works offline). The server enforces authorship and roles per op; the helpers
// below mirror those rules so the UI only offers what will be accepted.
import { db } from './db'
import { mutate, mutateMany } from './ops'
import { commitFiles, planFiles, type PlannedFile } from './attachments'
import { embeddedIds } from './markdown'
import { currentUserId } from './sharing'
import type { Comment, Membership, ProjectMember, ProjectRole, WorkspaceGroup } from './types'
import { t } from './i18n'
import { uuid } from './ids'

/**
 * Create a comment on a task (optionally replying to another). Returns its id.
 * Files become attachments of the comment, written in the same batch
 * (OpenSpec attachments); a comment with files may have no text.
 */
export async function createComment(input: {
  taskId: string; body: string; parentId?: string | null; mentions?: string[]; files?: File[]
  /** The id the composer planned images under (editor-everywhere D5), with those images. */
  id?: string; embeds?: PlannedFile[]
  /**
   * A reply to a desk request's requester (desk-forms D6): written `public`, once.
   * A member's first one moves a new request to open in the same batch (D2).
   */
  public?: boolean
}): Promise<string> {
  const body = input.body.trim()
  const files = input.files ?? []
  if (!body && files.length === 0) throw new Error(t('a comment needs some text'))
  const author = await currentUserId()
  if (!author) throw new Error(t('sign in to comment'))
  const id = input.id ?? uuid()
  // Images embedded in the body are written with the comment; ones deleted from the text are dropped.
  const used = new Set(embeddedIds(body))
  const embeds = (input.embeds ?? []).filter((e) => used.has(e.blob.id))
  // task_id and author_id first: they place and authorize the comment.
  const patch = {
    task_id: input.taskId, author_id: author, body, parent_id: input.parentId ?? null,
    mentions: [...new Set(input.mentions ?? [])], created_at: Date.now(), edited_at: null, deleted_at: null,
    ...(input.public ? { visibility: 'public' } : {}),
  }
  const task = input.public ? await db.tasks.get(input.taskId) : undefined
  const opened = task && task.request_status === 'new' ? [{ entity: 'task' as const, entityId: input.taskId, patch: { request_status: 'open' } }] : []
  if (files.length === 0 && embeds.length === 0) {
    if (opened.length) await mutateMany([{ entity: 'comment', entityId: id, patch }, ...opened])
    else await mutate('comment', id, patch)
    return id
  }
  // Limits are checked before anything is written.
  const planned = [...embeds, ...(files.length ? await planFiles(input.taskId, files, { commentId: id }) : [])]
  await commitFiles(planned, [{ entity: 'comment', entityId: id, patch }, ...opened])
  return id
}

/** Replace a comment's body (author only) and mark it edited. */
export async function editComment(id: string, body: string, mentions?: string[]): Promise<void> {
  const text = body.trim()
  if (!text) throw new Error(t('a comment needs some text'))
  const patch: Record<string, unknown> = { body: text, edited_at: Date.now() }
  if (mentions) patch.mentions = [...new Set(mentions)]
  await mutate('comment', id, patch)
}

/** Delete a comment: it keeps its place in the thread as a placeholder. */
export async function deleteComment(id: string): Promise<void> {
  await mutate('comment', id, { deleted_at: Date.now() })
}

/** Only the author edits a comment (the server refuses anyone else with `forbidden`). */
export function canEditComment(c: Pick<Comment, 'author_id' | 'deleted_at'>, me: string | null): boolean {
  return !!me && c.author_id === me && !c.deleted_at
}

/** The author, project admins and the owner may delete (personal tasks: the user is the owner). */
export function canDeleteComment(c: Pick<Comment, 'author_id' | 'deleted_at'>, me: string | null, role: ProjectRole): boolean {
  if (c.deleted_at || !me) return false
  return c.author_id === me || role === 'owner' || role === 'admin'
}

export interface Thread {
  root: Comment
  replies: Comment[]
}

const byCreation = (a: Comment, b: Comment) => a.created_at - b.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Thread order (mirrors sync.ThreadOrder on the server): top-level comments by
 * creation time, each with every reply in its thread (a reply to a reply
 * attaches to the same thread) in creation time. A comment whose parent is
 * unknown, on another task or part of a cycle starts its own thread. Deleted
 * comments stay in place so the UI can show a placeholder.
 */
export function threadOrder(comments: Comment[]): Thread[] {
  const byId = new Map(comments.map((c) => [c.id, c]))
  const rootOf = (c: Comment): string => {
    const seen = new Set([c.id])
    let cur = c
    for (;;) {
      const p = cur.parent_id ? byId.get(cur.parent_id) : undefined
      if (p && seen.has(p.id)) return c.id // a cycle: the comment starts its own thread
      if (!p || p.task_id !== c.task_id) return cur.id
      seen.add(p.id)
      cur = p
    }
  }
  const threads = new Map<string, Thread>()
  const replies: Comment[] = []
  for (const c of comments) {
    if (rootOf(c) === c.id) threads.set(c.id, { root: c, replies: [] })
    else replies.push(c)
  }
  for (const r of replies) threads.get(rootOf(r))?.replies.push(r)
  const out = [...threads.values()].sort((a, b) => byCreation(a.root, b.root))
  for (const item of out) item.replies.sort(byCreation)
  return out
}

/** A thread is shown unless every comment in it is deleted. */
export const threadVisible = (item: Thread) => !item.root.deleted_at || item.replies.some((r) => !r.deleted_at)

/** Number of live comments per task id (the indicator on task rows). */
export async function commentCounts(): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  await db.comments.each((c) => {
    if (!c.deleted_at) out.set(c.task_id, (out.get(c.task_id) ?? 0) + 1)
  })
  return out
}

// ---- reactions (editor-everywhere D8) ----

/** The closed set of reactions, in display order (same list as sync.ReactionNames). */
export const REACTION_NAMES = ['thumbs_up', 'heart', 'check', 'eyes', 'party', 'question'] as const
export type ReactionName = (typeof REACTION_NAMES)[number]

/** One reaction under a comment: its name and who chose it, in account id order. */
export interface ReactionCount {
  name: ReactionName
  accounts: string[]
}

/** The reactions on a comment by name, only those someone chose, in REACTION_NAMES order. */
export function reactionCounts(c: Pick<Comment, 'reactions'>): ReactionCount[] {
  const byName = new Map<ReactionName, string[]>()
  for (const [account, names] of Object.entries(c.reactions ?? {})) {
    for (const name of Array.isArray(names) ? names : []) {
      if (!(REACTION_NAMES as readonly string[]).includes(name)) continue
      const list = byName.get(name as ReactionName) ?? []
      list.push(account)
      byName.set(name as ReactionName, list)
    }
  }
  return REACTION_NAMES.filter((n) => byName.has(n)).map((name) => ({ name, accounts: byName.get(name)!.sort() }))
}

/** The account's own reactions on a comment. */
export function myReactions(c: Pick<Comment, 'reactions'>, me: string | null): ReactionName[] {
  const mine = me ? c.reactions?.[me] : undefined
  return (Array.isArray(mine) ? mine : []).filter((n): n is ReactionName => (REACTION_NAMES as readonly string[]).includes(n))
}

/**
 * Replace the account's own reactions on a comment: one `reactions.<account>` op,
 * applied locally and queued, so it works offline and never touches another
 * account's reactions. An unchanged list writes nothing.
 */
export async function setMyReactions(commentId: string, names: ReactionName[]): Promise<void> {
  const me = await currentUserId()
  if (!me) throw new Error(t('sign in to react'))
  const c = await db.comments.get(commentId)
  if (!c || c.deleted_at) return
  const next = REACTION_NAMES.filter((n) => names.includes(n))
  const before = myReactions(c, me)
  if (before.length === next.length && before.every((n, i) => n === next[i])) return
  await mutate('comment', commentId, { [`reactions.${me}`]: next })
}

/** Add or remove one of the account's reactions on a comment. */
export async function toggleReaction(commentId: string, name: ReactionName): Promise<void> {
  const me = await currentUserId()
  const c = await db.comments.get(commentId)
  if (!c) return
  const mine = myReactions(c, me)
  await setMyReactions(commentId, mine.includes(name) ? mine.filter((n) => n !== name) : [...mine, name])
}

// ---- mentions ----

/** The @word being typed at the caret, or null: `{ query, start }` with start at the `@`. */
export function mentionAt(text: string, caret: number): { query: string; start: number } | null {
  const before = text.slice(0, caret)
  const m = /(^|\s)@([\p{L}\p{N}._-]*)$/u.exec(before)
  if (!m) return null
  return { query: m[2], start: caret - m[2].length - 1 }
}

/**
 * Something an @mention can name: a project member, or a workspace group
 * (OpenSpec change group-mentions, D4) whose `userId` is `group:<group id>`, with
 * no email and the number of people it reaches.
 */
export interface MentionTarget extends Pick<ProjectMember, 'userId' | 'name' | 'email'> {
  group?: { size: number }
}

/** The prefix of a group in a mention list (the server's sync.GroupMentionPrefix). */
export const GROUP_MENTION_PREFIX = 'group:'

/** People whose name or email starts with (or contains) the query, best matches first, then groups (group-mentions D4). */
export function mentionCandidates<T extends MentionTarget>(targets: readonly T[], query: string, me?: string | null): T[] {
  const q = query.toLowerCase()
  const rank = (list: T[], limit: number) => list
    .map((m) => {
      const name = (m.name || m.email).toLowerCase()
      const score = name.startsWith(q) ? 0 : m.email.toLowerCase().startsWith(q) && m.email ? 1 : name.includes(q) ? 2 : -1
      return { m, score }
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || (a.m.name || a.m.email).localeCompare(b.m.name || b.m.email))
    .slice(0, limit)
    .map((x) => x.m)
  const people = targets.filter((m) => !m.group && m.userId !== me)
  const groups = targets.filter((m) => !!m.group)
  return [...rank(people, 6), ...rank(groups, 3)]
}

/**
 * Who a comment or note on a task of `projectId` may mention: the members of its
 * shared project, then the groups of the project's workspace that reach at least
 * one other member (group-mentions D4). None for a personal task.
 */
export function mentionTargets(
  projectId: string | null | undefined, memberships: Map<string, Membership>, groups: readonly WorkspaceGroup[],
  workspaceOfProject: (id: string) => string, me: string | null,
): MentionTarget[] {
  const members = mentionableMembers(projectId, memberships)
  if (!projectId || members.length === 0) return members
  const ws = workspaceOfProject(projectId)
  const onProject = new Set(members.map((m) => m.userId))
  const out: MentionTarget[] = [...members]
  for (const g of groups) {
    if (g.workspaceId !== ws) continue
    const size = g.members.filter((id) => onProject.has(id)).length
    if (g.members.some((id) => id !== me && onProject.has(id))) out.push({ userId: GROUP_MENTION_PREFIX + g.id, name: g.name, email: '', group: { size } })
  }
  return out
}

/** The token inserted for a member or a group: the name without spaces, else the email's local part. */
export function mentionToken(m: Pick<ProjectMember, 'name' | 'email'>): string {
  const base = (m.name || m.email.split('@')[0]).replace(/\s+/g, '')
  return base || m.email
}

/** The picked members still mentioned in the final body (a removed `@token` drops its mention). */
export function mentionsInBody(body: string, picked: Map<string, string>): string[] {
  const out: string[] = []
  for (const [userId, token] of picked) {
    const re = new RegExp(`(^|\\s)@${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_-])`, 'u')
    if (re.test(body)) out.push(userId)
  }
  return out
}

/** The members a comment on a task may mention: those of its shared project, none for a personal task. */
export function mentionableMembers(projectId: string | null | undefined, memberships: Map<string, Membership>): ProjectMember[] {
  const m = projectId ? memberships.get(projectId) : undefined
  return m ? m.members : []
}
