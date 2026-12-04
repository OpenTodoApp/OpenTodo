import { ActionMenu, Button, EmptyState, ErrorText, Icon, MenuItem, PageBody, PageHeader, TruncatedText } from '../ui'
import { keysOf } from '../lib/shortcuts'
import { navigate } from './router'
import { Fragment, use, useEffect, useMemo, useState } from 'react'
import { useAllProjects, useDeletedTasks, useMembershipMap, useMeta } from '../lib/localData'
import { mutate, restoreProject, restoreTask } from '../lib/ops'
import { useNoteRows } from '../lib/noteRows'
import { canDeleteProject, canEditTasks, roleOf } from '../lib/sharing'
import { emptyTrash, PENDING_PURGES_KEY, purgeItems, remainingDays, RETENTION_KEY, trashItems, type PurgeRequest, type TrashItem } from '../lib/trash'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'
import { messageOf } from '../lib/errorText'
import { ProjectMark } from './ProjectMark'
import { ItemRowDrawContext } from './task-list/rowDraw'

const NO_PURGES: PurgeRequest[] = []

/**
 * The Trash (OpenSpec `trash-and-history`): deleted tasks, projects and standalone notes (notes-overview D10) from local
 * data, newest first. Restore works offline; permanent deletion asks the server
 * and shows as pending while offline. Keys: j/k select, r restore, Delete purge.
 */
export function TrashView() {
  const dt = useDateTimeFormat()
  const tasks = useDeletedTasks()
  const projects = useAllProjects()
  const noteRows = useNoteRows()
  const notes = useMemo(() => noteRows.filter((n) => !!n.deleted_at), [noteRows])
  const retention = useMeta<number>(RETENTION_KEY, 30)
  const pending = useMeta<PurgeRequest[]>(PENDING_PURGES_KEY, NO_PURGES)
  const items = useMemo(() => trashItems(tasks, projects, notes), [tasks, projects, notes])
  const memberMap = useMembershipMap()
  const pendingKeys = useMemo(() => new Set(pending.map((p) => `${p.entity}:${p.id}`)), [pending])
  const taskById = useMemo(() => new Map(tasks.map((tk) => [tk.id, tk])), [tasks])
  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  // No row is the cursor until the keyboard or a click picks one (rows-one-system D6).
  const [selected, setSelected] = useState<number | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const drawItem = use(ItemRowDrawContext)
  const [confirm, setConfirm] = useState<TrashItem | 'all' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const now = Date.now()

  const allowed = (it: TrashItem): boolean => {
    if (it.entity === 'project') return canDeleteProject(roleOf(it.id, memberMap))
    if (it.entity === 'note') return canEditTasks(roleOf(noteById.get(it.id)?.project_id, memberMap))
    return canEditTasks(roleOf(taskById.get(it.id)?.project_id, memberMap))
  }

  async function restore(it: TrashItem) {
    setError(null)
    try {
      if (it.entity === 'task') await restoreTask(it.id)
      else if (it.entity === 'note') await mutate('note', it.id, { deleted_at: null })
      else await restoreProject(it.id)
    } catch (err) {
      setError(messageOf(err))
    }
  }

  async function purge(target: TrashItem | 'all') {
    setConfirm(null)
    setError(null)
    try {
      if (target === 'all') await emptyTrash()
      else await purgeItems([{ entity: target.entity, id: target.id }])
    } catch (err) {
      setError(messageOf(err))
    }
  }

  useEffect(() => {
    if (selected !== null && selected >= items.length && items.length > 0) setSelected(items.length - 1)
  }, [items.length, selected])

  // The Trash's `view` scope: j / k select, r restores, Delete asks, Enter confirms, Esc cancels.
  const it = selected === null ? undefined : items[selected]
  useShortcutScope('view', {
    'trash.down': () => { if (confirm) return false; setSelected((i) => (i === null ? 0 : Math.min(i + 1, items.length - 1))) },
    'trash.up': () => { if (confirm) return false; setSelected((i) => (i === null ? 0 : Math.max(i - 1, 0))) },
    'trash.restore': () => { if (confirm || !it || !allowed(it)) return false; void restore(it) },
    'trash.purge': () => { if (confirm || !it || !allowed(it)) return false; setConfirm(it) },
    'trash.confirm': () => { if (!confirm) return false; void purge(confirm) },
    'trash.escape': () => { if (!confirm) return false; setConfirm(null) },
  }, { view: 'trash' })

  return (
    <PageBody width="list">
      <PageHeader title={t('Trash')} help="trash"
        meta={retention > 0 ? t('Deleted permanently after {retention} days', { retention }) : t('Kept until you delete them permanently')}
        overflow={items.length > 0 ? <MenuItem label={t('Empty Trash')} icon="trash-2" danger onSelect={() => setConfirm('all')} /> : undefined} />
      {error && <ErrorText size="body" className="mb-3">{error}</ErrorText>}
      {confirm && (
        <div role="alertdialog" aria-label={t('Confirm permanent deletion')} className="mb-3 flex flex-wrap items-center gap-2 rounded-control border border-danger bg-danger-soft px-3 py-2 text-body text-on-danger-soft">
          <span className="flex-1">
            {confirm === 'all' ? t('{n, plural, one {Permanently delete # item? This cannot be undone.} other {Permanently delete all # items? This cannot be undone.}}', { n: items.length }) : confirm.entity === 'project' ? t('Permanently delete “{title}” and its tasks? This cannot be undone.', { title: confirm.title }) : t('Permanently delete “{title}”? This cannot be undone.', { title: confirm.title })}
          </span>
          <Button variant="danger" size="sm" className="border border-current text-meta hover:bg-surface active:bg-surface" autoFocus onClick={() => void purge(confirm)}>{t('Delete permanently')}</Button>
          <Button variant="ghost" size="sm" className="text-meta" onClick={() => setConfirm(null)}>{t('Cancel')}</Button>
        </div>
      )}
      {items.length === 0 ? (
        <div data-empty-state="trash">
          <EmptyState illustration="trash-empty" title={t('The Trash is empty.')} action={{ label: t('Open Inbox'), onClick: () => navigate({ view: 'inbox' }), shortcut: keysOf('go.inbox') }} />
        </div>
      ) : (
        <ul aria-label={t('Deleted items')} data-phone-rows={drawItem ? '' : undefined}>
          {items.map((it, i) => {
            const days = remainingDays(it.deletedAt, retention, now)
            const isPending = pendingKeys.has(`${it.entity}:${it.id}`)
            const key = `${it.entity}:${it.id}`
            const line = [
              it.entity === 'project' ? t('Project') : it.entity === 'note' ? [t('Note'), it.projectName].filter(Boolean).join(' · ') : it.projectName,
              t('deleted {instant}', { instant: dt.formatInstant(it.deletedAt, 'datetime') }),
              isPending ? t('pending permanent deletion') : days !== null ? t('{n, plural, one {# day left} other {# days left}}', { n: days }) : '',
            ].filter(Boolean).join(' · ')
            // A deleted task has no check: its mark says what it was (rows-one-system D6).
            const mark = it.project ? <ProjectMark project={it.project} /> : <Icon name={it.entity === 'note' ? 'notebook-pen' : 'list-checks'} size="sm" />
            const menu = allowed(it) ? (
              <ActionMenu label={t('Actions for {name}', { name: it.title })} title={it.title} width="sm:w-56"
                open={menuFor === key} onOpenChange={(open) => setMenuFor(open ? key : null)} groups={[
                  { items: [{ kind: 'action', id: 'restore', label: t('Restore'), icon: 'rotate-ccw', shortcut: keysOf('trash.restore'), onSelect: () => restore(it) }] },
                  { items: [{ kind: 'action', id: 'purge', label: t('Delete permanently'), icon: 'trash-2', tone: 'danger', shortcut: keysOf('trash.purge'), disabled: isPending, reason: t('pending permanent deletion'), onSelect: () => setConfirm(it) }] },
                ]} triggerClassName={drawItem
                  ? 'touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted'
                  : 'hover-reveal touch-target flex h-6 w-6 shrink-0 items-center justify-center rounded-control text-faint hover:bg-hover hover:text-default'} />
            ) : null
            if (drawItem) return <Fragment key={key}>{drawItem({ id: key, title: it.title, line, mark, end: menu, selected: i === selected, onHold: menu ? () => setMenuFor(key) : undefined, attrs: { 'data-trash-id': it.id } })}</Fragment>
            return (
              // The list's row (rows-one-system D6): the mark in the checkbox's place, the title and one
              // muted line, Restore and Delete permanently in the row's menu, shown on hover or focus.
              <li key={key} data-trash-id={it.id} onClick={() => setSelected(i)} aria-current={i === selected || undefined}
                className={`group relative flex items-start gap-2 rounded-control px-2 row-pad text-body ${i === selected ? 'row-selected' : 'row-hover'}`}>
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-faint" aria-hidden>{mark}</span>
                <span className="min-w-0 flex-1">
                  <TruncatedText className="block" text={it.title} />
                  <span className="block truncate text-meta text-muted">{line}</span>
                </span>
                {menu}
              </li>
            )
          })}
        </ul>
      )}
    </PageBody>
  )
}
