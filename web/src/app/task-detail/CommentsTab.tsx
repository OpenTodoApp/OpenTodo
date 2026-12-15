// Comments tab of the task panel (OpenSpec task-detail-redesign D5; comments
// "Comment thread in the client", "Readable comment presentation", "Composer
// behaviour"): threads oldest first, chat style, with the composer after the
// newest one. Built from local storage, so it reads and writes offline. Viewers
// may comment, so it ignores the panel's read-only mode.
import { forwardRef, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAttachmentLimits } from '../../lib/attachments'
import {
  canDeleteComment, canEditComment, createComment, deleteComment, editComment, type MentionTarget, type ReactionName, type Thread, threadOrder,
  threadVisible, toggleReaction,
} from '../../lib/comments'
import { useCommentAttachments, useCommentRows, useMembershipMap, useProjects } from '../../lib/localData'
import { isRequest } from '../../lib/requests'
import { useDemo } from '../../lib/demo'
import { memberName, roleOf, useMe } from '../../lib/sharing'
import type { Attachment, Comment, ProjectRole, Task } from '../../lib/types'
import { mentionChipsOf, useMentionTargets } from '../useMentionTargets'
import { PersonAvatar } from '../PersonAvatar'
import { Button, ErrorText, Icon, IconButton, Menu, MenuItem, SegmentedControl } from '../../ui'
import { ConfirmDialog } from '../../ui'
import { useTaskPublished } from './taskPageStatus'
import { Markdown } from '../Markdown'
import { CommentAttachments } from './AttachmentsRow'
import { afterTap } from './afterTap'
import { Composer, readDraft, type ComposedExtras } from './Composer'
import { ReactionBar, ReactionMenuItems } from './ReactionBar'
import { RelativeTime } from './RelativeTime'
import { t } from '../../lib/i18n'
import { messageOf } from '../../lib/errorText'
import { useAction } from '../../lib/useAction'
import { useResetOnChange } from '../../lib/useResetOnChange'

/** One empty list for comments without files, so their live query is not restarted on every render. */
const NO_ATTACHMENTS: Attachment[] = []

/** True on touch screens: comment actions are always shown there instead of on hover. */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (typeof matchMedia === 'undefined') return () => {}
      const mq = matchMedia('(pointer: coarse)')
      mq.addEventListener?.('change', cb)
      return () => mq.removeEventListener?.('change', cb)
    },
    () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
    () => false,
  )
}

export interface CommentsViewProps {
  taskId: string
  threads: Thread[]
  me: string | null
  role: ProjectRole
  /** Who can be mentioned: the project's members, then its workspace's groups (group-mentions D4). */
  members: MentionTarget[]
  name: (id: string) => string
  /** Resolve true when stored; `extras.public` writes a reply to a desk request's requester. */
  onCreate: (body: string, mentions: string[], parentId: string | null, files: File[], extras?: ComposedExtras & { public?: boolean }) => Promise<boolean>
  /** The task is a desk request (desk-forms D6): the composer offers Internal note and Reply to requester, and public replies are marked. */
  request?: boolean
  /** Attachments by comment id (OpenSpec attachments), shown under each comment. */
  attachments?: Map<string, Attachment[]>
  /** Offer the composer's attach button. */
  canAttach?: boolean
  onEdit: (id: string, body: string, mentions: string[]) => Promise<boolean>
  onDelete: (id: string) => Promise<unknown>
  /** Toggle the viewer's reaction (editor-everywhere D8); no reactions without it. */
  onReact?: (id: string, reaction: ReactionName) => void
  error?: string | null
  /** Comment to scroll to and highlight (from the Activity tab). */
  focusComment?: string | null
  /** Fixed "now" for stories and tests. */
  now?: number
  /** Where the composer renders when pinned to the panel's bottom (ux-overhaul); inline when absent. */
  composerHost?: HTMLElement | null
  /** Changes when Shift+C asks for the composer: it expands and takes focus. */
  expand?: number
  /** The composer's field: the rich editor (default) or the plain text field (stories with fixed baselines). */
  richComposer?: boolean
  /**
   * Lays out the threads among other entries (the task timeline, task-panel-timeline D1):
   * given the function that draws one thread as a list item, it returns the list.
   * Without it the threads are the list.
   */
  layout?: (thread: (entry: Thread) => ReactNode) => ReactNode
}

export const CommentsView = forwardRef<HTMLElement | null, CommentsViewProps>(function CommentsView(
  { taskId, threads, me, role, members, name, onCreate, onEdit, onDelete, onReact, error, focusComment, now, attachments, canAttach = false, composerHost, expand = 0, richComposer, request = false, layout }, composerRef,
) {
  // On a request a comment is an internal note unless written as a reply to the requester (desk-forms D6);
  // every comment starts internal, so nothing reaches the requester by accident.
  const [audience, setAudience] = useState<'internal' | 'public'>('internal')
  useResetOnChange([taskId], () => setAudience('internal'))
  const toRequester = request && audience === 'public'
  // Mention tokens of the members and groups, shown as chips in the bodies.
  const { names: mentionChips, groups: groupChips } = mentionChipsOf(members)
  const coarse = useCoarsePointer()
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    setReplyTo(null)
    setEditing(null)
    setDeleting(null)
  }, [taskId])

  // Once per comment asked for, as soon as it is drawn: a link opens the task before its threads load (#2928).
  const focused = useRef<string | null>(null)
  useEffect(() => {
    if (!focusComment) { focused.current = null; return }
    if (focused.current === focusComment) return
    const el = document.getElementById(`comment-${focusComment}`)
    if (!el) return
    focused.current = focusComment
    el.scrollIntoView?.({ block: 'center' })
    el.focus({ preventScroll: true })
  }, [focusComment, threads])

  const replyTarget = replyTo ? threads.find((item) => item.root.id === replyTo)?.root : undefined

  // A comment just posted comes into view above the composer (comments "Readable comment presentation").
  const posted = useRef(false)
  // The overlay root the composer's own menu or dialog last took focus in (#2030).
  const ownOverlay = useRef<Element | null>(null)
  useEffect(() => {
    if (!posted.current || !me) return
    let newest: Comment | undefined
    for (const th of threads) for (const c of [th.root, ...th.replies]) if (c.author_id === me && (!newest || c.created_at > newest.created_at)) newest = c
    if (!newest) return
    posted.current = false
    document.getElementById(`comment-${newest.id}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [threads, me])
  // The pinned composer rests as one line (web-app "Task panel comment composer"): it
  // expands on click or focus, with a draft, with a reply target or on Shift+C, and
  // collapses again when left empty.
  const [open, setOpen] = useState(() => !!readDraft(taskId))
  useResetOnChange([taskId], () => setOpen(!!readDraft(taskId)))
  // A published task's comments appear on its page (task-pages, "Composer notice").
  const published = useTaskPublished(taskId)
  const focusComposer = () => requestAnimationFrame(() => (typeof composerRef === 'object' ? composerRef?.current : null)?.focus())
  useEffect(() => { if (expand) { setOpen(true); focusComposer() } }, [expand]) // eslint-disable-line react-hooks/exhaustive-deps -- reacts to the request only
  const resting = !!composerHost && !open && !replyTarget

  const startReply = (id: string) => {
    setOpen(true)
    setReplyTo(id)
    requestAnimationFrame(() => {
      const el = typeof composerRef === 'object' ? composerRef?.current : null
      el?.focus()
    })
  }

  // Reply, Edit and Delete take no space at rest (task-panel-polish D6): at the end of the
  // header line, shown on hover and focus with a fine pointer; one "More actions" menu on touch.
  const actions = (c: Comment, isReply: boolean) => {
    const reply = !isReply
    const edit = canEditComment(c, me)
    const del = canDeleteComment(c, me, role)
    const react = !!onReact && !!me
    if (!reply && !edit && !del && !(coarse && react)) return null
    if (coarse) {
      return (
        <span className="absolute -top-1 inset-e-0" data-comment-actions>
          <Menu kind="menu" label={t('More actions for this comment')} trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2">
            {reply && <MenuItem label={t('Reply')} icon="corner-down-right" onSelect={() => startReply(c.id)} />}
            {edit && <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(c.id)} />}
            {del && <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => setDeleting(c.id)} />}
            {react && <ReactionMenuItems comment={c} me={me} name={name} onReact={onReact} />}
          </Menu>
        </span>
      )
    }
    return (
      <span className="hover-reveal absolute -top-1 inset-e-0 flex gap-0.5 rounded-control bg-surface" data-comment-actions>
        {reply && <Button variant="ghost" size="sm" onClick={() => startReply(c.id)}>{t('Reply')}</Button>}
        {edit && <Button variant="ghost" size="sm" onClick={() => setEditing(c.id)}>{t('Edit')}</Button>}
        {del && <Button variant="danger" size="sm" onClick={() => setDeleting(c.id)}>{t('Delete')}</Button>}
      </span>
    )
  }

  const renderComment = (c: Comment, isReply: boolean) => {
    if (c.deleted_at) return <p className="py-1 text-meta italic text-faint" data-comment-deleted>{t('Comment deleted')}</p>
    // A guest's reply through a task page (task-pages): the name they typed, marked as a guest.
    const author = c.guest_name ? t('{name} (guest)', { name: c.guest_name }) : name(c.author_id)
    return (
      <article className="group relative flex gap-3" aria-label={t('Comment by {author}', { author })} data-guest-comment={c.guest_name ? '' : undefined}>
        <PersonAvatar id={c.guest_name ? `guest:${c.guest_name}` : c.author_id || 'unknown'} name={c.guest_name || author} size={isReply ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-body font-semibold text-default">{author}</span>
            {c.guest_name && (
              <span className="inline-flex items-center gap-1 text-meta text-faint"><Icon name="globe" size="xs" />{t('through the task page')}</span>
            )}
            {request && !c.guest_name && c.visibility === 'public' && (
              <span className="inline-flex items-center gap-1 text-meta text-accent" data-comment-public><Icon name="send" size="xs" />{t('Sent to the requester')}</span>
            )}
            <RelativeTime ts={c.created_at} now={now} className="text-meta" />
            {c.edited_at && <span className="text-meta text-faint">{t('edited')}</span>}
            {editing !== c.id && actions(c, isReply)}
          </div>
          {editing === c.id ? (
            <div className="mt-1">
              <Composer id={`edit-${c.id}`} rich={richComposer} initial={c.body} members={members} me={me} autoFocus submitLabel={t('Save')} label={t('Edit comment')}
                onCancel={() => setEditing(null)}
                onSubmit={(body, mentions) => {
                  // Submitted unchanged: nothing to write (comments "Unchanged edit is byte-identical").
                  if (body === c.body) {
                    setEditing(null)
                    return Promise.resolve(true)
                  }
                  return onEdit(c.id, body, mentions).then((ok) => { if (ok) setEditing(null); return ok })
                }} />
            </div>
          ) : (
            <>
              {c.body && <Markdown source={c.body} taskId={taskId} mentions={mentionChips} mentionGroups={groupChips} className="user-text mt-0.5 max-w-prose text-body leading-relaxed text-default" />}
              <CommentAttachments list={attachments?.get(c.id) ?? NO_ATTACHMENTS} />
              {onReact && <ReactionBar comment={c} me={me} name={name} onReact={onReact} coarse={coarse} />}
            </>
          )}
        </div>
      </article>
    )
  }

  // The composer: pinned to the panel's bottom when a host is given, so it is in
  // view without scrolling past the thread.
  const composer = me && resting ? (
    <button type="button" className="ui-input flex w-full items-center text-start text-muted" data-composer-resting
      onClick={() => { setOpen(true); focusComposer() }} onFocus={() => { setOpen(true); focusComposer() }}>
      {t('Write a comment…')}
    </button>
  ) : me ? (
    <div className={composerHost ? 'space-y-1.5' : 'space-y-1.5 border-t border-default pt-3'} data-composer-block
      onFocusCapture={(e) => {
        // Focus in a portal the composer rendered (More formatting, the table menu, the link
        // dialog): React brings it here, so that overlay is the composer's own (#2030).
        if (!e.currentTarget.contains(e.target)) ownOverlay.current = e.target.closest('[data-overlay-root]')
      }}
      onBlur={(e) => {
        // Leaving an empty composer (no draft, no reply) puts it back to rest; moving into
        // one of its own overlays does not, any other overlay (Spotlight, a dialog) does.
        const block = e.currentTarget
        const inside = (node: Node | null) => !!node && (block.contains(node) || !!ownOverlay.current?.contains(node))
        if (!composerHost || (e.relatedTarget && block.contains(e.relatedTarget)) || replyTarget) return
        // A frame on: the focus that follows this blur has said whose overlay it is in.
        afterTap(() => requestAnimationFrame(() => { if (!inside(document.activeElement) && !readDraft(taskId).trim()) setOpen(false) }))
      }}>
      {request && (
        <SegmentedControl label={t('Who sees it')} value={audience} onChange={setAudience} data-comment-audience
          options={[{ value: 'internal', label: t('Internal note') }, { value: 'public', label: t('Reply to requester') }]} />
      )}
      {published && !request && <p className="text-meta text-muted" data-page-composer-notice><Icon name="globe" size="xs" /> {t('This task is published: comments you write from now on are visible on its page.')}</p>}
      {replyTarget && (
        <div className="flex items-center gap-1 text-meta text-muted" data-reply-target>
          <span className="min-w-0 truncate">{t.rich('Replying to <strong>{name}</strong>', { name: name(replyTarget.author_id), strong: (chunks) => <strong className="font-medium text-default">{chunks}</strong> })}</span>
          <IconButton icon="x" size="sm" label={t('Cancel reply')} onClick={() => setReplyTo(null)} />
        </div>
      )}
      <Composer ref={composerRef} id="comment-composer" rich={richComposer} draftTaskId={taskId} members={members} me={me}
        submitLabel={toRequester ? t('Send to the requester') : replyTarget ? t('Reply') : t('Comment')}
        label={toRequester ? t('Write to the requester') : request ? t('Write an internal note') : replyTarget ? t('Write a reply') : t('Write a comment')} attach={canAttach}
        taskId={taskId} onSubmit={(body, mentions, files, extras) => onCreate(body, mentions, replyTarget?.id ?? null, files, toRequester ? { ...extras, public: true } : extras)
          .then((ok) => { if (ok) { setReplyTo(null); setAudience('internal'); posted.current = true } return ok })} />
    </div>
  ) : (
    <p className="text-meta text-faint">{t('Sign in to comment.')}</p>
  )

  const renderThread = (entry: Thread) => (
    <li key={entry.root.id} id={`comment-${entry.root.id}`} tabIndex={-1} data-thread={entry.root.id}
      className={`rounded-control focus-visible:outline-2 focus-visible:outline-focus ${focusComment === entry.root.id ? 'bg-accent-soft' : ''}`}>
      {renderComment(entry.root, false)}
      {entry.replies.length > 0 && (
        <ol className="ms-4 mt-3 space-y-3 border-s-2 border-default ps-4 sm:ms-[1.125rem]" aria-label={t('Replies')}>
          {entry.replies.map((r) => (
            <li key={r.id} id={`comment-${r.id}`} tabIndex={-1} data-reply={r.id}>{renderComment(r, true)}</li>
          ))}
        </ol>
      )}
    </li>
  )

  return (
    <div className="space-y-4">
      {layout ? layout(renderThread) : threads.length === 0 ? (
        <p className="text-meta text-faint" data-comments-empty>{t('No comments yet.')}</p>
      ) : (
        <ol className="space-y-4" aria-label={t('Comments')}>
          {threads.map(renderThread)}
        </ol>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {composerHost ? createPortal(composer, composerHost) : composer}
      {deleting && (
        <ConfirmDialog title={t('Delete this comment?')} confirmLabel={t('Delete comment')}
          consequence={t('Everyone on the task sees “Comment deleted” in its place. Replies stay.')}
          onConfirm={() => onDelete(deleting)} onClose={() => setDeleting(null)} />
      )}
    </div>
  )
})

export interface CommentsTabProps {
  task: Task
  userId?: string
  focusComment?: string | null
  composerHost?: HTMLElement | null
  expand?: number
  /** Lays the threads out among the timeline's other entries (CommentsViewProps.layout); gets the shown threads. */
  layout?: (threads: Thread[], thread: (entry: Thread) => ReactNode) => ReactNode
}

/** Container: reads comments, members and the signed-in user from local storage. */
export const CommentsTab = forwardRef<HTMLElement | null, CommentsTabProps>(function CommentsTab({ task, userId, focusComment, composerHost, expand, layout }, composerRef) {
  const storedMe = useMe()
  const me = userId ?? storedMe
  const memberships = useMembershipMap()
  const comments = useCommentRows(task.id)
  // Comment attachments (OpenSpec attachments): a deleted comment's are hidden with it.
  const attachments = useCommentAttachments(task.id)
  const demo = useDemo()
  const limits = useAttachmentLimits()
  const { error, setError, run: attempt } = useAction({ describe: messageOf, concurrent: true })
  useResetOnChange([task.id], () => setError(null))

  const name = useCallback((id: string) => (id && id === me ? t('You') : memberName(id, memberships) ?? t('Someone')), [me, memberships])
  const targets = useMentionTargets(task.project_id, me)
  // A desk's request (desk-forms D6): internal notes and replies to the requester.
  const deskProject = useProjects().find((p) => p.id === task.project_id)
  const isDeskRequest = !!deskProject?.desk && isRequest(task)
  // Resolves whether the change was made, so an editor closes only on success.
  const run = async (fn: () => Promise<unknown>) => (await attempt(async () => { await fn(); return true })) ?? false

  const threads = threadOrder(comments).filter(threadVisible)
  return (
    <CommentsView ref={composerRef} taskId={task.id} threads={threads} me={me} layout={layout && ((thread) => layout(threads, thread))}
      role={roleOf(task.project_id, memberships)} members={targets} name={name} error={error}
      focusComment={focusComment} attachments={attachments} canAttach={!demo && limits?.enabled !== false} composerHost={composerHost} expand={expand}
      request={isDeskRequest}
      onCreate={(body, mentions, parentId, files, extras) => run(() => createComment({ taskId: task.id, body, mentions, parentId, files, id: extras?.id, embeds: extras?.embeds, public: extras?.public }))}
      onEdit={(id, body, mentions) => run(() => editComment(id, body, mentions))}
      onDelete={(id) => deleteComment(id)}
      onReact={(id, reaction) => void run(() => toggleReaction(id, reaction))} />
  )
})
