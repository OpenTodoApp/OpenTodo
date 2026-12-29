// A reminder of a day of somebody's (OpenSpec change people-day-reminders): a task that repeats
// every year on the day, with a reminder some days before. A task reaches every device the user
// has, offline and encrypted, and can be snoozed, moved and done like any other.
import { useLiveQuery } from 'dexie-react-hooks'
import { planTrash, readTicked } from './bulk'
import { db } from './db'
import { logicalToday } from './dates'
import { t } from './i18n'
import { uuid } from './ids'
import { planTask, type Change } from './ops'
import { linkChange } from './personLinks'
import { relativeFireAt } from './reminderTime'
import { datesOf, nextDates } from './touch'
import type { Person, PersonDate, PersonLink, Reminder, Task } from './types'
import { apply, type UndoableResult } from './undoActions'

const DAY = 1440
/** The choices, in days before. */
export const DAYS_BEFORE: readonly number[] = [0, 1, 7, 14]

/** Which day of a person's a link is about: "" is their birthday (D1). */
const dayKey = (d: Pick<PersonDate, 'kind' | 'label'>): string => (d.kind === 'birthday' ? '' : d.label)

const title = (name: string, d: Pick<PersonDate, 'kind' | 'label'>): string => (d.kind === 'birthday' ? t('{name}’s birthday', { name }) : `${name}: ${d.label}`)

interface DayTask { link: PersonLink; task: Task }

/** The live tasks made for a person's days. */
async function dayTasks(personId: string): Promise<DayTask[]> {
  const links = await db.personLinks.where('person_id').equals(personId).filter((l) => l.role === 'day' && !l.deleted_at && !!l.task_id).toArray()
  const tasks = await db.tasks.bulkGet(links.map((l) => l.task_id!))
  return links.flatMap((link, i) => { const task = tasks[i]; return task && !task.deleted_at && !task.completed_at ? [{ link, task }] : [] })
}

const relativeOf = async (taskId: string): Promise<Reminder | undefined> =>
  (await db.reminders.where('task_id').equals(taskId).filter((r) => !r.deleted_at && r.kind === 'relative').toArray())[0]

/** The task of a day, and how many days before it its reminder comes; undefined when the user took that off the task. */
export interface DayReminder { taskId: string; days?: number }

/** The tasks of a person's days, by the day's label ("" for the birthday). */
export function useDayReminders(personId: string): ReadonlyMap<string, DayReminder> | undefined {
  return useLiveQuery(async () => {
    const out = new Map<string, DayReminder>()
    for (const { link, task } of await dayTasks(personId)) {
      const r = await relativeOf(task.id)
      out.set(link.name ?? '', { taskId: task.id, days: r && Math.round(-(r.offset_minutes ?? 0) / DAY) })
    }
    return out
  }, [personId])
}

export const daysBefore = (reminders: ReadonlyMap<string, DayReminder>, d: PersonDate): number | undefined => reminders.get(dayKey(d))?.days

/** The reminder of a task. One whose moment has passed waits for next year: it is not due the minute it is set. */
function reminderChange(taskId: string, due: Task['due'], days: number, now: number, had?: Reminder): Change {
  const fire = relativeFireAt(due, -days * DAY)
  const passed = fire !== null && fire <= now ? now : null
  const patch = { kind: 'relative', offset_minutes: -days * DAY, fire_at: fire, delivered_at: passed, dismissed_at: passed } as const
  return { entity: 'reminder', entityId: had?.id ?? uuid(), patch: had ? patch : { task_id: taskId, ...patch, created_at: now, deleted_at: null } }
}

const trash = async (tasks: readonly Task[], now: number): Promise<Change[]> => (tasks.length ? planTrash(tasks, (await readTicked([])).all, now) : [])

/** Sets the reminder of a day to so many days before, or with null takes it and its task away. */
export async function setDayReminder(person: Person, date: PersonDate, days: number | null, now = Date.now()): Promise<UndoableResult> {
  const mine = (await dayTasks(person.id)).filter((x) => (x.link.name ?? '') === dayKey(date))
  const name = title(person.name, date)
  if (days === null) return apply(await trash(mine.map((x) => x.task), now), t('{name} deleted', { name }))
  if (mine.length) {
    const changes = await Promise.all(mine.map(async ({ task }) => reminderChange(task.id, task.due, days, now, await relativeOf(task.id))))
    return apply(changes, t('{name} updated', { name }))
  }
  const next = nextDates({ dates: [date] }, logicalToday())[0]
  if (!next) return { entry: null, label: '' }
  const due = { date: next.on }
  // Where the user keeps the others: they may have moved them out of the Inbox.
  const others = await db.personLinks.filter((l) => l.role === 'day' && !l.deleted_at).toArray()
  const kept = (await db.tasks.bulkGet(others.map((l) => l.task_id ?? ''))).filter((x): x is Task => !!x && !x.deleted_at && !!x.project_id).sort((a, b) => b.created_at - a.created_at)[0]
  const { id, change } = await planTask({ title: name, due, recurrence: 'every year', project_id: kept?.project_id, description: `[${person.name.replace(/[[\]\\]/g, '\\$&')}](?person=${person.id})` })
  return apply([change, reminderChange(id, due, days, now), linkChange(person.id, id, 'day', dayKey(date), now)], t('{name} added', { name }))
}

/**
 * What a change of the person means for these tasks (D3): a day that moved moves its task, one
 * taken away takes it along, as archiving somebody or noting that they died does; a new name goes
 * into a title nobody changed.
 */
export async function followDays(person: Person, patch: Readonly<Record<string, unknown>>, now = Date.now()): Promise<Change[]> {
  if (!('dates' in patch) && !('name' in patch) && !patch.died_on && !patch.archived) return []
  const mine = await dayTasks(person.id)
  if (!mine.length) return []
  if (patch.died_on || patch.archived) return trash(mine.map((x) => x.task), now)
  const next = { ...person, ...patch } as Person
  const was = new Map(datesOf(person).map((d) => [dayKey(d), d]))
  const days = new Map(nextDates(next, logicalToday()).map((d) => [dayKey(d), d]))
  const out: Change[] = []
  const gone: Task[] = []
  for (const { link, task } of mine) {
    const day = days.get(link.name ?? '')
    const before = was.get(link.name ?? '')
    if (!day) { gone.push(task); continue }
    const fields: Record<string, unknown> = {}
    if (before?.date !== day.date) fields.due = { ...task.due, date: day.on }
    if (next.name !== person.name && task.title === title(person.name, day)) fields.title = title(next.name, day)
    if (Object.keys(fields).length) out.push({ entity: 'task', entityId: task.id, patch: fields })
  }
  return [...out, ...await trash(gone, now)]
}
