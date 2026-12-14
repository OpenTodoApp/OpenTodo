// Archived projects (OpenSpec `unarchive-projects`; on the All projects page since
// `sidebar-favourites`, linked from Settings → Data): every archived project with a Restore button. Restore is one op through `mutate()`
// (archive.ts), so it applies at once offline and converges like any edit.
import { useMemo, useRef, type KeyboardEvent } from 'react'
import { archivedProjects, unarchiveProject, type ArchivedProject } from '../lib/archive'
import { useMembershipMap, useProjects, useTaskRowsOfProjects } from '../lib/localData'
import { Button, Icon } from '../ui'
import { EmptyState } from '../ui'
import { ListRow } from '../ui'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { ProjectMark } from './ProjectMark'
import type { ProjectTick } from './projectBulk'

/** The Archived tab's selection (trash-several-projects): a row's tick, and the selection's keys on a row. */
export interface ArchivedSelection {
  tick?: (id: string) => ProjectTick | undefined
  onSelectKey?: (e: KeyboardEvent, id: string) => { handled: boolean; move?: number }
}

/** `bare`: inside a disclosure that already names the list, so no heading of its own. */
export function ArchivedProjectsSection({ bare = false, tick, onSelectKey }: { bare?: boolean } & ArchivedSelection = {}) {
  const projects = useProjects()
  const ids = useMemo(() => projects.filter((p) => p.archived).map((p) => p.id), [projects])
  // Open counts need only the archived projects' tasks.
  const tasks = useTaskRowsOfProjects(ids)
  const memberMap = useMembershipMap()
  const rows = useMemo(() => archivedProjects(projects, tasks, memberMap), [projects, tasks, memberMap])
  const listRef = useRef<HTMLUListElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  async function restore(id: string, index: number) {
    await unarchiveProject(id)
    // Keep the keyboard user's place: the next row's button, else the previous one, else the heading.
    requestAnimationFrame(() => {
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-restore]:not([disabled])')
      const next = buttons?.[Math.min(index, (buttons?.length ?? 1) - 1)]
      if (next) next.focus()
      else (headingRef.current ?? document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'))?.focus()
    })
  }

  return <ArchivedProjectsList rows={rows} onRestore={(id, i) => act(restore(id, i))} listRef={listRef} headingRef={bare ? undefined : headingRef} bare={bare} tick={tick} onSelectKey={onSelectKey} />
}

export interface ArchivedProjectsListProps extends ArchivedSelection {
  rows: ArchivedProject[]
  onRestore: (id: string, index: number) => void
  listRef?: React.Ref<HTMLUListElement>
  headingRef?: React.Ref<HTMLHeadingElement>
  /** No heading (the disclosure's summary names the list). */
  bare?: boolean
}

/** The list itself, without data access, so it can be rendered in tests. */
export function ArchivedProjectsList({ rows, onRestore, listRef, headingRef, bare = false, tick, onSelectKey }: ArchivedProjectsListProps) {
  // Ctrl or ⌘+click and Shift+click tick a row, as on the Active tab; while the boxes show, a click ticks it.
  const onRowClick = (e: React.MouseEvent, id: string) => {
    const tk = tick?.(id)
    if (tk && (tk.shown || e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); tk.onTick(e.shiftKey) }
  }
  const onRowKey = (e: KeyboardEvent<HTMLDivElement>, id: string) => {
    const sel = onSelectKey?.(e, id)
    if (!sel?.handled) return
    e.preventDefault()
    e.stopPropagation()
    if (sel.move) (sel.move > 0 ? e.currentTarget.closest('li')?.nextElementSibling : e.currentTarget.closest('li')?.previousElementSibling)?.querySelector<HTMLElement>('[role="group"]')?.focus()
  }
  return (
    <div className="space-y-2" data-testid="archived-projects">
      {!bare && <h3 id="archived-projects" ref={headingRef} tabIndex={-1} className="text-body font-medium text-default outline-none">{t('Archived projects')}</h3>}
      {rows.length === 0 ? (
        <EmptyState icon="folder" title={t('No archived projects')} body={t('Archive one from its Project menu; it comes back here with one click.')} />
      ) : (
        <ul ref={listRef} className="-mx-3">
          {rows.map((r, i) => {
            const tk = tick?.(r.project.id)
            return (
            <li key={r.project.id} data-archived-row={r.project.id} data-ticked={tk?.ticked || undefined}>
              <ListRow
                className={tk?.ticked ? 'bg-accent-soft' : undefined}
                onClick={tick ? (e) => onRowClick(e, r.project.id) : undefined}
                onKeyDown={onSelectKey ? (e) => onRowKey(e, r.project.id) : undefined}
                leading={tk?.shown
                  ? <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-[4px] border ${tk.ticked ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`} data-project-tick>{tk.ticked && <Icon name="check" size={12} />}</span>
                  : <ProjectMark project={r.project} />}
                label={r.project.name}
                meta={[r.parentName ? t('In {name}', { name: r.parentName }) : '', t('{n, plural, one {# open task} other {# open tasks}}', { n: r.open }), r.canRestore ? '' : t('Only the owner or an admin can restore it')].filter(Boolean).join(' · ')}
                menu={(
                  <Button size="sm" icon="rotate-ccw" data-restore aria-label={t('Restore {name}', { name: r.project.name })} disabled={!r.canRestore} onClick={() => onRestore(r.project.id, i)}>{t('Restore')}</Button>
                )}
              />
            </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
