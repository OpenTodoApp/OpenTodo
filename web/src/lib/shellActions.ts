// Addresses a native shell opens the app at (OpenSpec change native-shells, design
// D4 and D6): `/?reminder=<id>&action=snooze|dismiss` from a notification's buttons,
// written as the same reminder operations the push worker writes, and `/?add=<text>`
// from the quick-add widget, which prefills quick add without saving anything. Every
// reminder notification offers `done` (location-reminders D2, reminder-done-action),
// which completes the reminder's task; the push worker opens the same address for
// Done when no window of the app is open. A shell with `focus` opens
// `/focus?action=pause|resume` from its Live Activity or ongoing notification
// (focus-live-activity D4), applied as Space applies it. The Android Today widget's
// completion circle opens `/?complete=<taskId>` in a background run
// (android-widget-list D2), applied only there, never in the visible app; an entry
// `<taskId>@<YYYY-MM-DD>` names the occurrence ticked (android-upcoming-calendar-widgets D6).
// The Android quick-add notification's reply opens `/?add=<text>&id=<id>` in a background
// run, which saves the task with that id (android-quick-add-notification D4); the
// visible app only ever prefills. A task's address with `complete`, `/task/<id>?complete`
// (complete-link: an NFC tag, a shortcut), asks in the visible app whether to complete it.
import { localDueOf, logicalToday } from './dates'
import { db } from './db'
import { completeTask } from './ops'
import { lineageRows } from './lineageRows'
import { pauseSession, resumeSession } from './focus/session'
import { dismissReminder, snoozeReminder } from './reminders'
import { resettable } from './moduleState'
import type { Span } from './nlp'
import { has } from './shell'
import { seriesRule } from './recurring'
import { deadlineFireAt, relativeFireAt } from './reminderTime'
import type { Reminder, Task } from './types'
import { onSyncStatus, syncSnapshot } from './sync'
import { createStore } from './store'

/** The task a complete link asks about (complete-link D2), answered by the app's CompleteLinkConfirm. */
export const pendingCompleteLink = createStore<string | null>('pendingCompleteLink', null)

export type ReminderAction = 'snooze' | 'dismiss' | 'done'
export type FocusAction = 'pause' | 'resume'
export type HabitActionOp = 'check' | 'tiny' | 'uncheck'

export interface HabitUrlEntry {
  id: string
  date: string
  op: HabitActionOp
  amount?: number
}

export type ShellUrlAction =
  | { kind: 'reminder'; id: string; action: ReminderAction; at?: number }
  | { kind: 'complete'; ids: string[]; on?: Record<string, string>; habits?: HabitUrlEntry[] }
  | { kind: 'habit'; entries: HabitUrlEntry[] }
  | { kind: 'add'; text: string; id?: string }
  | { kind: 'focus'; action: FocusAction }
  | { kind: 'ask-complete'; id: string }
  | null

/** Reads the action a shell put in the address, or null. */
export function shellUrlAction(search: string, pathname = '/'): ShellUrlAction {
  const p = new URLSearchParams(search)
  // A task's own address with `complete` (complete-link D1): a tag or a shortcut asks the
  // signed-in app to complete it; the visible app asks first, so no link completes on its own.
  const task = TASK_PATH.exec(pathname)
  if (task && p.has('complete')) {
    try { return { kind: 'ask-complete', id: decodeURIComponent(task[1]) } } catch { return null }
  }
  const id = p.get('reminder')
  const action = p.get('action')
  if (id && (action === 'snooze' || action === 'dismiss' || action === 'done')) {
    // The firing the notification showed (#2183); the Android app adds it, a location reminder's is the crossing.
    const at = Number(p.get('at'))
    return Number.isSafeInteger(at) && at > 0 ? { kind: 'reminder', id, action, at } : { kind: 'reminder', id, action }
  }
  // One run carries every tick queued since the last one: `?complete=a&complete=b`;
  // `a@2026-10-23` is the occurrence due that day (android-upcoming-calendar-widgets D6).
  const ids: string[] = []
  const on: Record<string, string> = {}
  for (const entry of p.getAll('complete')) {
    const m = OCCURRENCE.exec(entry)
    const id = m ? m[1] : entry
    if (!id || ids.includes(id) || ids.length >= 50) continue
    ids.push(id)
    if (m) on[id] = m[2]
  }
  // Habit widget toggles (android-habit-widget D3): `?habit=<id>@<YYYY-MM-DD>:check|uncheck`.
  const habits: HabitUrlEntry[] = []
  const seenHabit = new Set<string>()
  for (const entry of p.getAll('habit')) {
    const m = HABIT_ENTRY.exec(entry)
    if (!m || habits.length >= 50) continue
    const key = `${m[1]}@${m[2]}`
    const parsed: HabitUrlEntry = { id: m[1], date: m[2], op: m[3] as HabitActionOp }
    if (m[4]) {
      const amount = Number(m[4])
      if (!Number.isFinite(amount) || amount < 0) continue
      parsed.amount = amount
    }
    if (seenHabit.has(key)) {
      const idx = habits.findIndex((h) => h.id === parsed.id && h.date === parsed.date)
      if (idx >= 0) habits[idx] = parsed
    } else {
      seenHabit.add(key)
      habits.push(parsed)
    }
  }
  if (ids.length) {
    return {
      kind: 'complete',
      ids,
      ...(Object.keys(on).length ? { on } : {}),
      ...(habits.length ? { habits } : {}),
    }
  }
  if (habits.length) return { kind: 'habit', entries: habits }
  if (pathname === '/focus' && !id && (action === 'pause' || action === 'resume')) return { kind: 'focus', action }
  // `add` may be empty: the widget's button opens quick add (Android widgets hold no text field).
  const add = p.get('add')
  // A quick-add notification's reply also names the task's id (android-quick-add-notification D4).
  const addId = p.get('id')
  if (add != null) return { kind: 'add', text: add.slice(0, 500), ...(addId ? { id: addId } : {}) }
  return null
}

/** A task's page: `/task/<id>`. */
const TASK_PATH = /^\/task\/([^/]+)\/?$/

/** A widget tick naming its occurrence: `<taskId>@<YYYY-MM-DD>`. */
const OCCURRENCE = /^(.+)@(\d{4}-\d{2}-\d{2})$/
/** A Habit widget toggle: `<habitId>@<YYYY-MM-DD>:check|tiny|uncheck`. */
const HABIT_ENTRY = /^(.+)@(\d{4}-\d{2}-\d{2}):(check|tiny|uncheck)(?:~([\d.eE+-]+))?$/

/**
 * Writes a notification button's operation: Snooze 10 min or Dismiss, as `push-sw.js`
 * does, or Done, which completes the reminder's task through completeTask (a repeating
 * task moves to its next occurrence); completing disarms every reminder of the task.
 * A repeating task whose relative or deadline reminder, computed here from the task's
 * current due or deadline, fires more than an hour from now has already moved past the
 * firing the notification showed (completed on another device): Done leaves it alone
 * rather than complete the next occurrence too, and only when the stored `fire_at` is
 * that far ahead as well: a snooze set elsewhere, a server clock ahead or a firing
 * written in another time zone does not stop a Done; a series moves by at least a day. Absolute
 * and location reminders have no occurrence to compare with; for them, and for every reminder
 * whose address names the firing shown ([at], #2183), Done leaves a series alone when one of
 * its occurrences was completed at or after that firing: a repeated run, or another device,
 * already answered it. False when Done found neither the reminder nor its task on the device,
 * so the shell tries it again later; true when it wrote its operation or had nothing left to do.
 */
export async function applyReminderAction(id: string, action: ReminderAction, now = Date.now(), at?: number): Promise<boolean> {
  if (action === 'snooze') await snoozeReminder(id, '10m', now)
  else if (action === 'dismiss') await dismissReminder(id, now)
  else {
    const r = await db.reminders.get(id)
    const task = r ? await db.tasks.get(r.task_id) : undefined
    if (!r || !task) return false
    if (task.deleted_at || task.completed_at) return true
    if (seriesRule(task) && (movedOn(r, task, now) || (at !== undefined && await answeredSince(task.id, at)))) return true
    // A habit's Done is its check-in: one step of a daily amount, or the day done (GitHub issue #2459).
    if (task.habit) await (await import('./habitActions')).checkIn(task.id, false, { now })
    else await completeTask(task.id, { now })
  }
  return true
}

/** Whether an occurrence of the series was completed at or after `at`, the firing a notification showed. */
async function answeredSince(seriesId: string, at: number): Promise<boolean> {
  return (await lineageRows(seriesId)).some((tk) => tk.completed_at != null && tk.completed_at >= at)
}

/** A series moves by at least a day; within this margin a firing is still the one shown. */
const MOVED_ON_MARGIN_MS = 60 * 60_000

/**
 * Whether the reminder of a series now fires for a later occurrence than the one due by
 * `now`: both its firing computed here and its stored `fire_at` (which the shells schedule
 * from; a writer in another zone may differ) are more than the margin away.
 */
function movedOn(r: Reminder, task: Task, now: number): boolean {
  const at = r.kind === 'relative' ? relativeFireAt(task.due, r.offset_minutes)
    : r.kind === 'deadline' ? deadlineFireAt(task.deadline, r.offset_minutes)
    : null
  const later = (t: number) => t > now + MOVED_ON_MARGIN_MS
  return at != null && later(at) && (r.fire_at == null || later(r.fire_at))
}

/** Done from an address waits at most this long for the page's first sync. */
const DONE_SYNC_MS = 30_000
/** ...and this long for a sync that never starts (signed out, a login wall). */
const DONE_NO_SYNC_MS = 10_000

type SyncView = { state: string; lastSyncedAt: number | null }

/**
 * Resolves once the page's first sync exchange has ended, or cannot run (offline, an
 * error, signed out, locked), or after the limits. Done from an address applies after
 * it: a page just opened by a notification (a background run, a cold start) may hold a
 * repeating task several occurrences behind the server, and completing that copy would
 * write the occurrence already done elsewhere and move the series back (#2183).
 */
export function afterFirstSync(read: () => SyncView = syncSnapshot, listen: (fn: () => void) => () => void = onSyncStatus, limitMs = DONE_SYNC_MS, noSyncMs = DONE_NO_SYNC_MS): Promise<void> {
  return new Promise((resolve) => {
    let noSyncPassed = false
    const timers: ReturnType<typeof setTimeout>[] = []
    let off = () => {}
    const finish = () => { off(); timers.forEach(clearTimeout); resolve() }
    const check = () => {
      const s = read()
      if (s.state === 'syncing' || s.state === 'reseeding') return
      if (s.lastSyncedAt != null || s.state !== 'idle' || noSyncPassed) finish()
    }
    off = listen(check)
    timers.push(setTimeout(() => { noSyncPassed = true; check() }, noSyncMs), setTimeout(finish, limitMs))
    check()
  })
}

/**
 * The widget's completion circle (android-widget-list D2): completes an open task
 * through completeTask, as a tap in the list does (a repeating task moves to its
 * next occurrence). A task already completed, deleted or unknown is left alone, and
 * so is one no longer due on `on`, the day of the occurrence ticked: a repeating task
 * another run or device already advanced is not advanced twice
 * (android-upcoming-calendar-widgets D6).
 */
export async function applyWidgetComplete(id: string, now = Date.now(), on?: string): Promise<void> {
  const task = await db.tasks.get(id)
  if (!task || task.deleted_at || task.completed_at) return
  if (on !== undefined && (task.due ? localDueOf(task.due).date : null) !== on) return
  await completeTask(task.id, { now })
}

/**
 * The Habit widget's toggle (android-habit-widget D3): checks in or takes back today's check-in
 * through habitActions (op log), applying each check-in to its stored logical date. Idempotent when the habit is already in the requested state.
 */
export async function applyWidgetHabit(id: string, date: string, op: HabitActionOp, now = Date.now(), amount?: number): Promise<void> {
  const today = logicalToday(undefined, now)
  if (date > today) return
  const series = await db.tasks.get(id)
  if (!series) throw new Error('The habit has not synced to this device yet')
  if (!series.habit || series.deleted_at || series.completed_at) return
  const [{ editableDay, habitDays, habitGoal }, { lineageOf }, { changeAmount, checkIn, uncheckToday, setPastDay }] = await Promise.all([
    import('./habits'),
    import('./lineage'),
    import('./habitActions'),
  ])
  const rows = await lineageRows(id)
  const ids = lineageOf(series, rows).map((p) => p.task.id)
  const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
  const [day] = habitDays(series, rows, date, date, today, { tallies })
  if (!day || day.date !== date) return
  const kept = day.state === 'done' || day.state === 'tiny'
  const goal = habitGoal(series)
  if (date < today && date !== series.due?.date && !editableDay(day, today)) return
  if (amount != null && goal > 0) {
    if (op === 'check' && (day.amount ?? 0) < amount) await changeAmount(id, { exact: amount }, { now, today, date })
    return
  }
  if (date < today) {
    if (goal > 0) {
      await changeAmount(id, op === 'uncheck' ? { exact: 0 } : { add: series.habit_step || 1 }, { now, today, date })
    } else if (op === 'uncheck') {
      if (kept) await setPastDay(id, date, 'clear', now, today)
    } else {
      const choice = op === 'tiny' ? 'tiny' : 'done'
      if (day.state === choice) return
      // A delayed tap belongs to the logical day on the widget when the person tapped it.
      if (date === series.due?.date && !kept) await checkIn(id, op === 'tiny', { now, today: date })
      else await setPastDay(id, date, choice, now, today)
    }
    return
  }
  if (op === 'tiny') {
    if (goal > 0) return
    if (day?.state === 'done') await uncheckToday(id, now, today)
    if (day?.state !== 'tiny') await checkIn(id, true, { now, today })
  } else if (op === 'check') {
    if (goal > 0) {
      await checkIn(id, false, { now, today })
    } else {
      if (day?.state === 'tiny') await uncheckToday(id, now, today)
      if (day?.state !== 'done') await checkIn(id, false, { now, today })
    }
  } else if (goal > 0) {
    if (kept || (day?.amount ?? 0) > 0) await changeAmount(id, { exact: 0 }, { now, today })
  } else if (kept) {
    await uncheckToday(id, now, today)
  }
}

/**
 * Pause or Resume from the shell, through the same transitions as Space; a session
 * already in that state (a stale notification) is left alone and nothing is written.
 */
export async function applyFocusAction(action: FocusAction, now?: number): Promise<void> {
  if (action === 'pause') await pauseSession(now)
  else await resumeSession(now)
}

let pendingAdd: { text: string; dismissed: readonly Span[] } | null = null
let applied = 0
let failed = 0
let stopped = false
let added: string[] = []
let storedHabits: HabitUrlEntry[] = []
resettable('shellActions', () => { added = []; storedHabits = []; stopped = false })

/** The dated check-ins stored by this page, including exact amount targets. */
export function widgetHabitsStored(): readonly HabitUrlEntry[] {
  return storedHabits
}

async function storeWidgetHabits(entries: HabitUrlEntry[]): Promise<boolean> {
  let ok = true
  for (const entry of entries) {
    try {
      await applyWidgetHabit(entry.id, entry.date, entry.op, Date.now(), entry.amount)
      storedHabits.push(entry)
    } catch { ok = false }
  }
  return ok
}

/** How many notification and widget actions this page has written; a background run waits for its own (shell-reminders-on D4). */
export function reminderActionsApplied(): number {
  return applied
}

/** How many it could not write (it threw, or Done found nothing to complete): the shell tries those again (#2183). */
export function reminderActionsFailed(): number {
  return failed
}

/**
 * The background run told the shell its action did not apply, so the shell runs it again: a
 * Done still waiting for the sync stops rather than write as well (#2183).
 */
export function stopShellActions(): void {
  stopped = true
}

/** Runs one shell action and counts it as applied only when it was (#2183). */
async function counted(run: () => Promise<boolean>): Promise<void> {
  let ok = false
  try { ok = await run() } finally { if (ok) applied++; else failed++ }
}

/** The tasks this page saved from quick-add notification replies, for `backgroundDone` (android-quick-add-notification D4). */
export function notificationAddsSaved(): readonly string[] {
  return added
}

/** Text for the next quick-add sheet: a native sheet's More options (native-quick-add D3). */
export function setQuickAddPrefill(text: string, dismissed: readonly Span[] = []): void {
  pendingAdd = { text, dismissed }
}

/** The line, and the parts of it kept as words, for the next quick-add sheet; read once. */
export function takeQuickAddDraft(): { text: string; dismissed: readonly Span[] } | null {
  const draft = pendingAdd
  pendingAdd = null
  return draft
}

/** Handles the shell's address action, if any, and removes it from the address. Returns what it did. */
export async function handleShellUrl(openQuickAdd: () => boolean, loc: Location = location, hist: History = history, synced: () => Promise<void> = afterFirstSync): Promise<ShellUrlAction> {
  const action = shellUrlAction(loc.search, loc.pathname)
  if (!action) return null
  const p = new URLSearchParams(loc.search)
  for (const k of ['reminder', 'action', 'add', 'complete', 'habit']) p.delete(k)
  if (action.kind === 'reminder') p.delete('at')
  if (action.kind === 'add') p.delete('id')
  const query = p.toString()
  hist.replaceState(hist.state, '', `${loc.pathname}${query ? `?${query}` : ''}${loc.hash}`)
  if (action.kind === 'reminder') {
    await counted(async () => {
      if (action.action === 'done') {
        await synced()
        if (stopped) return false
      }
      return applyReminderAction(action.id, action.action, Date.now(), action.at)
    })
  }
  else if (action.kind === 'complete') {
    // Only in a background run: any app can open the visible app at an address (D2).
    if (has('background')) {
      await counted(async () => {
        let ok = true
        for (const id of action.ids) await applyWidgetComplete(id, Date.now(), action.on?.[id]).catch(() => { ok = false })
        return await storeWidgetHabits(action.habits ?? []) && ok
      })
    }
  }
  else if (action.kind === 'habit') {
    // Only in a background run: any app can open the visible app at an address (android-habit-widget D3).
    if (has('background')) {
      await counted(() => storeWidgetHabits(action.entries))
    }
  }
  else if (action.kind === 'focus') await applyFocusAction(action.action)
  else if (action.kind === 'ask-complete') {
    // The visible app only, once the task can be on the device; a background run never completes from it.
    if (!has('background')) {
      await synced()
      pendingCompleteLink.set(action.id)
    }
  }
  else if (has('background')) {
    if (action.text.trim()) {
      await counted(async () => {
        const id = await (await import('./shellQuickAdd')).applyNotificationAdd(action.text, action.id)
        if (id) added = [...added, id]
        return true
      })
    }
  }
  else {
    pendingAdd = { text: action.text, dismissed: [] }
    if (!openQuickAdd()) pendingAdd = null
  }
  return action
}
