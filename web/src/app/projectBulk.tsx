// Archive several projects at once (OpenSpec change archive-several-projects, GitHub
// issue 1661): the All projects table's selection, on the model of the task lists and
// the Notes page (Ctrl or ⌘+click and Space tick a row, Shift extends, "Select projects"
// shows the boxes on touch), and its bar: the count, Archive and Clear. Archive asks
// first, as archiving one project does, and writes one batch with one Undo. The bar also
// moves the ticked projects to the Trash, and on the Archived tab restores them
// (trash-several-projects, GitHub issue 2727).
import { useState, type KeyboardEvent } from 'react'
import { archiveProjectsUndoable } from '../lib/undoActions'
import { restoreProjectsUndoable, trashPlan, trashProjectsUndoable } from '../lib/projectsTrash'
import { t } from '../lib/i18n'
import { MenuItem } from '../ui'
import { act } from './actionError'
import { askBulkConfirm, SelectionBar } from './bulk/BulkActions'
import { showUndoToast } from './bulk/toastStore'
import { useSelection } from './selection'

const projectsWord = (n: number) => t('{n, plural, one {# project} other {# projects}}', { n })

/** Asks, then archives `ids` with their sub-projects as one batch with Undo; `onDone` clears the selection. */
function archiveTickedProjects(ids: readonly string[], onDone: () => void): void {
  if (ids.length === 0) return
  askBulkConfirm({
    title: t('Archive {projects}?', { projects: projectsWord(ids.length) }),
    body: t('They leave the sidebar with their sub-projects. You can unarchive them from Settings → Data.'),
    // Archiving is undone from Settings → Data: the neutral tone, as for one project.
    confirmLabel: t('Archive'), tone: 'default',
    onConfirm: () => act(archiveProjectsUndoable(ids).then((r) => {
      onDone()
      if (r.entry) showUndoToast(r.label, r.entry.id)
    })),
  })
}

/** Asks with the number of open tasks, then moves `ids` with their sub-projects to the Trash as one batch with Undo. */
function trashTickedProjects(ids: readonly string[], onDone: () => void): void {
  if (ids.length === 0) return
  let plan: Awaited<ReturnType<typeof trashPlan>> | null = null
  askBulkConfirm({
    title: t('Move {projects} to the Trash?', { projects: projectsWord(ids.length) }),
    body: async () => {
      plan = await trashPlan(ids)
      return t('{n, plural, one {They go to the Trash with their sub-projects and # open task. You can restore them from the Trash.} other {They go to the Trash with their sub-projects and # open tasks. You can restore them from the Trash.}}', { n: plan.open })
    },
    confirmLabel: t('Move to Trash'), tone: 'danger',
    onConfirm: () => act((async () => {
      const r = await trashProjectsUndoable(plan ?? await trashPlan(ids), ids.length)
      onDone()
      if (r.entry) showUndoToast(r.label, r.entry.id)
    })()),
  })
}

/** A row's tick: its state, whether the boxes show, and the tick (a range with Shift). */
export interface ProjectTick { ticked: boolean; shown: boolean; onTick: (range: boolean) => void }

/**
 * The selection of the All projects table, or of the Archived tab (`archived`): `ids`
 * are the listed rows in order; only projects the user may archive or restore
 * (`tickable`) are ticked. Move to Trash is offered while every ticked project may go
 * (`trashable`). Returns each row's tick, the keys, the bar and "Select projects" and
 * "Select all" for the page's menu.
 */
export function useProjectBulk(ids: readonly string[], tickable: (id: string) => boolean, trashable: (id: string) => boolean, archived = false) {
  const selection = useSelection(ids, (id) => !tickable(id))
  const [selectMode, setSelectMode] = useState(false)
  const ticked = ids.filter((id) => selection.ticked.has(id))
  const showing = selectMode || ticked.length > 0
  const clear = () => { selection.clear(); setSelectMode(false) }

  const tickOf = (id: string): ProjectTick | undefined => (tickable(id) ? {
    ticked: selection.ticked.has(id), shown: showing,
    onTick: (range) => { if (range) selection.extendTo(id); else selection.toggle(id) },
  } : undefined)

  /** A key on the row of project `id`: true when the selection took it; `move` moves the focus by one row. */
  const onKey = (e: KeyboardEvent, id: string): { handled: boolean; move?: number } => {
    const mod = e.ctrlKey || e.metaKey
    if ((e.key === ' ' || e.key === 'x') && !mod && !e.altKey && !e.shiftKey) {
      if (tickable(id)) selection.toggle(id)
      return { handled: true }
    }
    if (e.shiftKey && !mod && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const next = ids[ids.indexOf(id) + (e.key === 'ArrowDown' ? 1 : -1)]
      if (!next) return { handled: true }
      if (ticked.length === 0 && tickable(id)) selection.toggle(id)
      selection.extendTo(next)
      return { handled: true, move: e.key === 'ArrowDown' ? 1 : -1 }
    }
    if (ticked.length === 0) return { handled: false }
    if (mod && e.key.toLowerCase() === 'a') { selection.selectAll(); return { handled: true } }
    if (mod || e.altKey) return { handled: false }
    if (e.key === 'Escape') { clear(); return { handled: true } }
    return { handled: false }
  }

  const bar = showing ? (
    <SelectionBar ids={ticked} onClear={clear} menuOpen={false} onMenuOpenChange={() => {}} onDone={selectMode ? clear : undefined}
      menu={(_, cls) => <>
        {archived
          ? <button type="button" className={cls} onClick={() => { selection.clear(); act(restoreProjectsUndoable(ticked).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) })) }} data-projects-restore>{t('Restore')}</button>
          : <button type="button" className={cls} onClick={() => archiveTickedProjects(ticked, selection.clear)} data-projects-archive>{t('Archive')}</button>}
        {ticked.every(trashable) && <button type="button" className={cls} onClick={() => trashTickedProjects(ticked, selection.clear)} data-projects-trash>{t('Move to Trash')}</button>}
      </>} />
  ) : null
  const selectItem = <MenuItem label={t('Select projects')} icon="list-checks" onSelect={() => setSelectMode(true)} data-projects-select />
  const selectAllItem = <MenuItem label={t('Select all')} icon="list-checks" onSelect={() => { setSelectMode(true); selection.selectAll() }} data-projects-select-all />
  return { tickOf, onKey, bar, selectItem, selectAllItem, ticked, clear }
}
