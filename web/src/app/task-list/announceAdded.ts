// A new task out of sight is announced (OpenSpec change add-position, design D5):
// after an add from a list page's quick add or a section's add row, when the new
// row is not inside the visible part of the scroll area, a toast says where it went
// with Show, which selects the task (the list scrolls a selected row into view). A new
// row in sight is tinted for a moment instead, and a toast offers Undo (add-row-c D6).
import { t } from '../../lib/i18n'
import type { Placement } from '../../lib/ops'
import { ACTION_TOAST_MS, showBulkToast } from '../bulk/toastStore'
import { pinnedBottom, scrollParent } from './revealRow'

/** Whether `row` is fully inside the visible part of its scroller, below whatever is pinned at the top. */
export function rowInSight(row: HTMLElement): boolean {
  const scroller = scrollParent(row)
  const r = row.getBoundingClientRect()
  const top = scroller ? pinnedBottom(scroller, row) : 0
  const bottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight
  return r.top >= top - 1 && r.bottom <= bottom + 1
}

/**
 * The rendered row of a task, as soon as the list shows it; null when it does not
 * appear here within `timeout` ms. A time, not a number of frames: the write, the
 * live query and the render take about seven frames on a fast machine, more on a busy one.
 */
function renderedRow(id: string, root: ParentNode, timeout = 3000): Promise<HTMLElement | null> {
  const find = () => root.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`)
  return new Promise((resolve) => {
    const done = (row: HTMLElement | null) => { observer.disconnect(); clearTimeout(timer); resolve(row) }
    const observer = new MutationObserver(() => { const row = find(); if (row) done(row) })
    const timer = setTimeout(() => done(find()), timeout)
    observer.observe(root as Node, { childList: true, subtree: true })
    const row = find()
    if (row) done(row)
  })
}

/**
 * Shows "Added to the bottom/top of {list}" (manual lists) or "Added to {name}" (lists
 * with their own sort) with Show when the new row is out of sight. Returns whether it
 * announced, so a caller's other note can take its turn otherwise.
 */
export async function announceIfOutOfSight(id: string, opts: {
  list: string
  /** The placement used; undefined when the list sorts by its own rule. */
  placement?: Placement
  root?: ParentNode | null
  select: (id: string) => void
  inSight?: (row: HTMLElement) => boolean
  /** How long to wait for the row to show (ms). */
  wait?: number
  /** The task went to another list (a date, a project): the caller says where (GitHub issue #2432). */
  elsewhere?: () => void
}): Promise<boolean> {
  const row = await renderedRow(id, opts.root ?? document, opts.wait)
  if (!row) {
    if (!opts.elsewhere) return false
    opts.elsewhere()
    return true
  }
  if ((opts.inSight ?? rowInSight)(row)) {
    // The new row is tinted for a moment, and the add can be undone (add-row-c D6).
    row.setAttribute('data-just-added', '')
    setTimeout(() => row.setAttribute('data-just-added', 'out'), 1200)
    setTimeout(() => row.removeAttribute('data-just-added'), 1600)
    showBulkToast(t('Task added'), null, { ttl: ACTION_TOAST_MS, action: { label: t('Undo'), run: () => { void import('../../lib/ops').then((m) => m.deleteTask(id)) } } })
    return false // in sight: the caller may still offer more (the Inbox's move to a workspace)
  }
  const label = opts.placement === 'top' ? t('Added to the top of {list}', { list: opts.list })
    : opts.placement === 'bottom' ? t('Added to the bottom of {list}', { list: opts.list })
    : t('Added to {name}', { name: opts.list })
  showBulkToast(label, null, { ttl: ACTION_TOAST_MS, action: { label: t('Show'), run: () => opts.select(id) } })
  return true
}
