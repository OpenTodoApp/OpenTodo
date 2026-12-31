// The `task` and `undo` intents of a native surface (OpenSpec change native-today-android,
// design D2): each action through the function the web app's own row or menu calls, so the
// writes, the Undo entry and the toast's words are the web app's. The answer carries the
// Undo token and the message; the surface draws its own toast. Offline, the writes go to
// the outbox as every write does, and the answer says `queued`.
import type { ShellChannelErrorCode, ShellIntentResult, ShellTaskIntent, ShellUndo } from '../../generated/bridge'
import { applyBulk } from '../bulk'
import { db } from '../db'
import { duplicateTask } from '../duplicate'
import { canEditTask, membershipMap } from '../sharing'
import { encryptionSnapshot } from '../e2ee'
import { taskIndexOf } from '../liveTasks'
import type { Priority, Task } from '../types'
import { completeUndoable, plainEditUndoable, recurrenceUndoable, titleUndoable, trashUndoable, type UndoableResult } from '../undoActions'
import { createSubtask } from '../ops'
import { addReminder, deleteReminder } from '../reminders'
import { t } from '../i18n'
import { undoBatch } from '../undo'
import { setTodayEventsShown, setUpcomingEventsShown, USER_PREFS_ID } from '../userPrefs'
import { requestPageMenu, requestSection } from '../surfaceRequests'

type Answer = ShellIntentResult | { error: ShellChannelErrorCode; message?: string }

/** What an intent needs from the list on screen: its tasks, and the day order's rows a reorder moves among. */
export interface IntentContext {
  /** Every live task (the shared snapshot), to tell a gone task from a known one. */
  tasks: () => readonly Task[]
  /** The tasks the day order places, in their order (day-manual-order): a reorder moves among them. */
  dayOrder: () => readonly Task[]
  /** A drag's drop in the `list` view of `route` (native-list-reorder): written as that list's drop; null when it writes nothing. */
  reorder: (route: string, id: string, above?: string, below?: string, section?: string) => Promise<UndoableResult | null>
  /** Ticked rows dragged together in the `list` view of `route` (native-list-select): written as the web list's drag of ticked rows; null when it writes nothing. */
  gather?: (route: string, ids: readonly string[], above?: string, below?: string, section?: string) => Promise<UndoableResult | null>
  /** A drag's drop in another group of Today (native-list-move); undefined when it stayed in its own group, null when refused. */
  todayMove?: (id: string, section: string, above?: string, below?: string) => Promise<UndoableResult | null | undefined>
  /** Move up (-1) or Move down (1) in the row's section of the list `route` names (absent: Today), as the web row menu's Reorder (native-row-menu); null at the edge. */
  step: (route: string | undefined, id: string, step: -1 | 1) => Promise<UndoableResult | null>
  /** Apply a swipe through the same date choices as the web row. */
  quickSchedule: (task: Task, choice: 'today' | 'tomorrow' | 'next-week') => Promise<UndoableResult>
  /** Opens the web row menu of task `id` over the native screen (native-row-menu). */
  rowMenu: (id: string) => void
  /** Opens a web sheet over the native screen: the date sheet, the move picker, the display options or selection. */
  openSheet: (sheet: NonNullable<ShellTaskIntent['sheet']>, ids: readonly string[], view?: string) => void
  /** Folds or opens a list's section where that list stores the fold (native-lists-android D3): false when the list or the section is unknown. */
  fold: (route: string | undefined, section: string, open: boolean) => boolean
  /** Folds (false) or opens (true) a row's subtasks where every list keeps row folds (native-lists-polish D2). */
  foldRow: (id: string, open: boolean) => void
  /** Saves the layout of the project a route names, as the web menu does (native-lists-polish D5): false when it names none. */
  layout: (route: string, layout: string) => boolean
  /** Opens a web page over the native screen (native-task-page D2): the task page's parts that stay web. */
  openPage?: (route: string) => void
}

const status = (): ShellIntentResult['status'] => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'queued' : 'applied')

function answer(label: string, undo: string | null | undefined): ShellIntentResult {
  return { status: status(), ...(undo ? { undo } : {}), ...(label ? { message: label } : {}) }
}

/** Applies one `task` intent, or answers why it cannot: the account is locked, or a task is gone. */
export async function runTaskIntent(args: ShellTaskIntent, ctx: IntentContext): Promise<Answer> {
  const enc = encryptionSnapshot()
  if (enc.enabled && !enc.unlocked) return { error: 'locked' }
  const known = taskIndexOf(ctx.tasks())
  const ids = args.ids.filter((id) => { const x = known.get(id); return !!x && !x.deleted_at })
  if (args.action === 'fold') {
    if (!args.section || args.open === undefined) return { error: 'invalid', message: 'fold needs a section and open' }
    return ctx.fold(args.route, args.section, args.open) ? { status: status() } : { error: 'not-found' }
  }
  if (args.action === 'layout') {
    if (!args.route || !args.layout) return { error: 'invalid', message: 'layout needs a route and a layout' }
    return ctx.layout(args.route, args.layout) ? { status: 'applied' } : { error: 'invalid', message: 'not a project layout' }
  }
  if (args.action === 'events') {
    // The menu's "Show calendar events" of Today or Upcoming (today-agenda), as the web menu writes it.
    if (args.open === undefined || (args.view !== 'today' && args.view !== 'upcoming')) return { error: 'invalid', message: 'events needs a view (today, upcoming) and open' }
    await (args.view === 'today' ? setTodayEventsShown(args.open) : setUpcomingEventsShown(args.open))
    return { status: status() }
  }
  // The web list's menus over the native screen (native-list-menus): the page's menu, a section's, a new section's name.
  if (args.action === 'menu') { requestPageMenu(); return { status: 'applied' } }
  if (args.action === 'section-menu' || args.action === 'add-section') {
    if (!args.section) return { error: 'invalid', message: `${args.action} needs a section` }
    requestSection(args.section, args.action === 'add-section' ? 'add' : 'menu')
    return { status: 'applied' }
  }
  // A part of the task page that stays web (native-task-page D2): its route, over the native screen.
  if (args.action === 'page') {
    if (!args.route || !ctx.openPage) return { error: 'invalid', message: 'page needs a route' }
    ctx.openPage(args.route)
    return { status: 'applied' }
  }
  if (ids.length === 0 && args.action !== 'sheet') return { error: 'not-found' }
  const picker = args.action === 'sheet' && (args.sheet === 'edit-title' || args.sheet === 'priority' || args.sheet === 'labels' || args.sheet === 'move' || args.sheet === 'date')
  const single = picker || args.action === 'duplicate' || args.action.startsWith('swipe-')
  if (single && args.ids.length !== 1) return { error: 'invalid' }
  if (single && !ids.length) return { error: 'not-found' }
  // An old row may outlive its account, its edit permission or the task itself.
  const account = db
  if (ids.length && !['row-menu', 'fold-row'].includes(args.action) && ids.some(id => known.get(id)?.project_id)) {
    const memberships = await membershipMap()
    const current = encryptionSnapshot()
    if (account !== db || (current.enabled && !current.unlocked)) return { error: 'locked' }
    if (ids.some(id => !canEditTask(known.get(id)!, memberships))) return { error: 'forbidden' }
  }
  switch (args.action) {
    case 'swipe-today':
    case 'swipe-tomorrow':
    case 'swipe-next-week': {
      const task = known.get(ids[0])!
      if (task.completed_at) return { error: 'invalid' }
      const choice = args.action === 'swipe-today' ? 'today' : args.action === 'swipe-tomorrow' ? 'tomorrow' : 'next-week'
      const r = await ctx.quickSchedule(task, choice)
      return answer(r.label, r.entry?.id)
    }
    case 'duplicate':
      await duplicateTask(ids[0])
      return { status: status() }
    case 'complete':
    case 'reopen': {
      // One task: the row's own completion, which moves a repeating task to its next occurrence.
      if (ids.length === 1) {
        const r = await completeUndoable(ids[0], args.action === 'complete')
        return answer(r.toast ?? r.label, r.entry?.id)
      }
      const r = await applyBulk(ids, { kind: 'complete' })
      return answer(r.label, r.undoId)
    }
    case 'reschedule':
    case 'clear-date': {
      if (args.action === 'reschedule' && !args.date) return { error: 'invalid', message: 'reschedule needs a date' }
      const r = await applyBulk(ids, { kind: 'due', pick: args.action === 'reschedule' ? args.date! : null })
      return answer(r.label, r.undoId)
    }
    case 'rename': {
      // The task sheet's title (native-task-sheet D2): as the task page saves it, with its Undo.
      const title = args.title?.trim()
      if (!title || ids.length !== 1) return { error: 'invalid', message: 'rename needs one task and a title' }
      const r = await titleUndoable(ids[0], title)
      return answer(r.label, r.entry?.id)
    }
    case 'notes': {
      // The native task page's plain notes field (native-task-page D2), written as the web page's plain field writes them.
      if (args.notes === undefined || ids.length !== 1) return { error: 'invalid', message: 'notes needs one task and its notes' }
      const r = await plainEditUndoable(ids[0], { description: args.notes }, t('Task updated'))
      return answer(r.label, r.entry?.id)
    }
    case 'add-subtask': {
      const title = args.title?.trim()
      if (!title || ids.length !== 1) return { error: 'invalid', message: 'add-subtask needs one task and a title' }
      await createSubtask(ids[0], title)
      return { status: status() }
    }
    case 'repeat': {
      // The task page's Repeat menu (native-repeat D2): as the task panel's presets write it, with its Undo; no rule stops it.
      if (ids.length !== 1) return { error: 'invalid', message: 'repeat needs one task' }
      const r = await recurrenceUndoable(ids[0], args.rule ?? null)
      if (!r.ok) return { error: 'invalid', message: r.error }
      return 'entry' in r ? answer(r.label, r.entry?.id) : answer(t('Task updated'), null)
    }
    case 'remind': {
      // The task page's Reminder menu (native-reminders D2): a preset, as the task panel adds it.
      const offset = args.offset
      if (ids.length !== 1 || offset === undefined || !Number.isInteger(offset) || Math.abs(offset) > 10080) return { error: 'invalid', message: 'remind needs one task and an offset' }
      await addReminder(ids[0], { kind: args.from === 'deadline' ? 'deadline' : 'relative', offset_minutes: offset })
      return answer('', null)
    }
    case 'unremind': {
      // A checked preset picked again: that reminder goes, as Delete reminder in the task panel.
      const r = args.reminder ? await db.reminders.get(args.reminder) : undefined
      if (!r || r.deleted_at || !ids.includes(r.task_id)) return { error: 'not-found', message: 'no such reminder' }
      await deleteReminder(r.id)
      return answer('', null)
    }
    case 'priority': {
      const p = args.priority
      if (p === undefined || p < 1 || p > 4) return { error: 'invalid', message: 'priority is 1 to 4' }
      const r = await applyBulk(ids, { kind: 'priority', priority: p as Priority })
      return answer(r.label, r.undoId)
    }
    case 'delete': {
      if (ids.length === 1) {
        const r = await trashUndoable(ids[0])
        return answer(r.label, r.entry?.id)
      }
      const r = await applyBulk(ids, { kind: 'trash' })
      return answer(r.label, r.undoId)
    }
    case 'reorder': {
      // Ticked rows carried together (native-list-select): every one that is still there, in the list's order.
      if (args.ids.length > 1) {
        if (args.route === undefined || !ctx.gather || (!args.before && !args.after && !args.section)) return { error: 'invalid', message: 'the list does not drag ticked rows together' }
        const r = await ctx.gather(args.route, ids, args.before, args.after, args.section)
        return r ? answer(r.label, r.entry?.id) : { error: 'invalid', message: 'the list does not place the tasks there' }
      }
      if (args.route !== undefined) {
        if (ids.length !== 1 || (!args.before && !args.after && !args.section)) return { error: 'invalid', message: 'reorder needs one placed task and a neighbour' }
        const r = await ctx.reorder(args.route, ids[0], args.before, args.after, args.section)
        return r ? answer(r.label, r.entry?.id) : { error: 'invalid', message: 'the list does not place the task there' }
      }
      // Into another group of Today (native-list-move): another part of the day, another project's group.
      const moved = ids.length === 1 && args.section ? await ctx.todayMove?.(ids[0], args.section, args.before, args.after) : undefined
      if (moved !== undefined) return moved ? answer(moved.label, moved.entry?.id) : { error: 'invalid', message: 'the list does not place the task there' }
      const at = args.before ? { after: args.before } : args.after ? { before: args.after } : null
      const order = ctx.dayOrder()
      if (!at || ids.length !== 1 || !order.some((x) => x.id === ids[0])) return { error: 'invalid', message: 'reorder needs one placed task and a neighbour' }
      const { moveInViewOrder } = await import('../viewOrderMove')
      const r = await moveInViewOrder({ entity: 'user_prefs', id: USER_PREFS_ID, page: 'today' }, order, ids[0], at)
      return answer(r?.label ?? '', r?.entry?.id)
    }
    case 'move-up':
    case 'move-down': {
      if (ids.length !== 1) return { error: 'invalid', message: `${args.action} needs one task` }
      const r = await ctx.step(args.route, ids[0], args.action === 'move-up' ? -1 : 1)
      return r ? answer(r.label, r.entry?.id) : { error: 'invalid', message: 'the task is at the edge of its section' }
    }
    case 'row-menu':
      if (ids.length !== 1) return { error: 'invalid', message: 'row-menu needs one task' }
      ctx.rowMenu(ids[0])
      return { status: 'applied' }
    case 'fold-row':
      if (args.open === undefined || ids.length !== 1) return { error: 'invalid', message: 'fold-row needs one task and open' }
      ctx.foldRow(ids[0], args.open)
      return { status: 'applied' }
    case 'sheet':
      if (!args.sheet) return { error: 'invalid', message: 'sheet needs its kind' }
      ctx.openSheet(args.sheet, ids, args.view)
      return { status: 'applied' }
    default:
      return { error: 'invalid', message: `unknown action ${args.action}` }
  }
}

/** The `undo` intent: the entry an answer named, undone as the toast's Undo does. */
export async function runUndo(args: ShellUndo): Promise<Answer> {
  const r = await undoBatch(args.token)
  // Nothing reversed: the entry is gone, or was undone already.
  return r.id ? { status: status() } : { error: 'not-found' }
}
