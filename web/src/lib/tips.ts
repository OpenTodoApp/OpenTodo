// One-time suggestions (OpenSpec change start-guide-discovery, design D3, D4): a
// feature offered at the moment it would help, as the second control of a toast the
// person's own action already shows. Each tip is offered at most once per account:
// its id goes into user_prefs.tips (comma-separated, unknown ids kept) when offered.
import { db } from './db'
import { getDemo } from './demoState'
import { featureOn, combinedRow } from './features'
import { habitRule, habitsChoice, isGraduated } from './habits'
import { resettable } from './moduleState'
import { mutate } from './ops'
import { isRecordOf } from './recurring'
import type { Task, UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'
import { readWorkspaceState } from './workspaces'

/**
 * habit and repeat are suggestions; features is the sidebar's More features row, hidden (D6);
 * `seen:<feature>` records a new feature as offered in that row's sheet (new-features-come-back).
 */
export type TipId = 'habit' | 'repeat' | 'features' | `seen:${string}`

/** The tip ids already offered on any device of the account, unknown ones included. */
export function offeredTips(row: Partial<Pick<UserPrefs, 'tips'>> | null | undefined): string[] {
  return (row?.tips ?? '').split(',').map((s) => s.trim()).filter(Boolean)
}

/** Whether a tip may still be offered: never on a demo instance, and once per account. */
async function canOffer(id: TipId): Promise<boolean> {
  if (getDemo()) return false
  return !offeredTips(await db.userPrefs.get(USER_PREFS_ID)).includes(id)
}

/** Records a tip as offered: one ordinary op that keeps every id already there (D4). */
export function markTipOffered(id: TipId): Promise<void> {
  return markTipsOffered([id])
}

/** One write at a time, so two quick calls (the sheet opening, then Hide) never drop each other's ids. */
let writing: Promise<void> = Promise.resolve()
resettable('tips', () => { writing = Promise.resolve() })

/** Records several tips as offered in one op; nothing is written when all are there already. */
export function markTipsOffered(add: readonly TipId[]): Promise<void> {
  const run = writing.then(async () => {
    const ids = offeredTips(await db.userPrefs.get(USER_PREFS_ID))
    const next = [...ids, ...add.filter((id, i) => !ids.includes(id) && add.indexOf(id) === i)]
    if (next.length === ids.length) return
    await mutate('user_prefs', USER_PREFS_ID, { tips: next.join(',') })
  })
  writing = run.catch(() => {})
  return run
}

/** Completions of a series it takes before Track as a habit is offered. */
export const HABIT_TIP_RUNS = 3

/**
 * Whether completing `seriesId` should offer Track as a habit (D3): a series with a
 * calendar rule, not a habit and not graduated, with at least three completed
 * occurrences, while the workspace allows Habits and the person has not turned them off.
 */
export async function habitTipFor(seriesId: string): Promise<Task | null> {
  if (!(await canOffer('habit'))) return null
  const series = await db.tasks.get(seriesId)
  if (!series || series.deleted_at || series.habit || isGraduated(series) || !habitRule(series)) return null
  if (habitsChoice(await db.userPrefs.get(USER_PREFS_ID)) === 'off') return null
  const ws = await readWorkspaceState()
  const row = ws.all ? combinedRow(ws) : ws.list.find((w) => w.id === ws.current)
  if (!featureOn(row, 'habits')) return null
  const records = await db.tasks.where('series_id').equals(seriesId).toArray()
  const done = records.filter((r) => !r.deleted_at && r.completed_at && !r.skipped && isRecordOf(seriesId, r)).length
  return done >= HABIT_TIP_RUNS ? series : null
}

/** How far back a repeated title counts, in days. */
export const REPEAT_TIP_DAYS = 35
const DAY = 86_400_000

const sameTitle = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * The rule to offer for a task just added (D3), or null: a top-level task with no
 * rule and no date whose title matches at least two top-level, non-repeating tasks
 * completed in the last 35 days. The median gap between their completions picks
 * every day (two days or less) or every week.
 */
export async function repeatTipFor(task: Pick<Task, 'id' | 'title' | 'parent_id' | 'recurrence' | 'due' | 'series_id'>, now = Date.now()): Promise<'every day' | 'every week' | null> {
  if (task.parent_id || task.recurrence || task.due || task.series_id || !task.title.trim()) return null
  if (!(await canOffer('repeat'))) return null
  const since = now - REPEAT_TIP_DAYS * DAY
  const done = await db.tasks.where('completed_at').above(since).toArray()
  const times = done
    .filter((d) => d.id !== task.id && !d.deleted_at && !d.parent_id && !d.recurrence && !d.series_id && !d.sample && sameTitle(d.title, task.title))
    .map((d) => d.completed_at as number)
    .sort((a, b) => a - b)
  if (times.length < 2) return null
  return repeatRule(times)
}

/** The rule a set of completion times suggests: the median gap, two days or less is daily. */
export function repeatRule(times: readonly number[]): 'every day' | 'every week' {
  const gaps = times.slice(1).map((t, i) => (t - times[i]) / DAY).sort((a, b) => a - b)
  const mid = gaps.length % 2 ? gaps[(gaps.length - 1) / 2] : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2
  return mid <= 2 ? 'every day' : 'every week'
}
