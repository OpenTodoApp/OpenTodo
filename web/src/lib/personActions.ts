// What a person writes about the people they keep (OpenSpec change people, design
// D1 to D3): each action is one step of undo history, written locally first, so it
// works offline. Loaded with the People screens or the first pick of a saved person.
import { isPictureURL } from './personPictureUrl'
import { followDays } from './dayReminders'
import { db } from './db'
import { t } from './i18n'
import { formatList } from './i18n/catalog'
import { planNewTasks, type Change } from './ops'
import { taskPeople, WAITING_NAME_MAX } from './people'
import { nameId, uuid } from './ids'
import { linkChange } from './personLinks'
import { dayTouchId, historyOf, lineChanges, MAX_WHAT, meetingTouchId, noLineChanges, type Line } from './personHistory'
import { detailsOf, loanTitle, personKey, Persons, waysOf, type PersonRole } from './persons'
import { canEditTask, membershipMap } from './sharing'
import { tieKind } from './ties'
import { datesOf, isAway, readDay, readDied } from './touch'
import type { CalendarEvent, Membership, Person, PersonDate, PersonDetail, PersonWay, Task } from './types'
import { apply, NOT_WAITING, plainEditUndoable, waitingOnUndoable, type UndoableResult } from './undoActions'
import { formatDate, logicalToday } from './dates'
import { applyBatch } from './undo'

/** Limits the server holds too (internal/sync/persons.go). */
export const MAX_WAYS = 30
export const MAX_WAY_LABEL = 40
export const MAX_WAY_VALUE = 500
export const MAX_DATES = 20
export const MAX_PLACE = 120
export const MAX_DETAILS = 30
/** About and To remember: well under the size of one stored value, also in other alphabets and encrypted. */
export const MAX_TEXT = 10_000

export interface PersonInput {
  name: string
  nickname: string
  ways: PersonWay[]
  about: string
  remember: string
  /** The rest is left as it is when it is not given (people-in-touch D1). */
  dates?: PersonDate[]
  gifts?: string
  heard_on?: string | null
  lives_in?: string
  timezone?: string
  details?: PersonDetail[]
  /** "" while they live (people-archive D1). */
  died_on?: string
  /** Their photo and top picture, "" for none (person-pictures D1). */
  photo?: string
  cover?: string
}

const cut = (s: string, max: number) => [...s.trim()].slice(0, max).join('').trim()

/** Ways as they are stored: without empty ones and repeats, within the limits. */
export function cleanWays(ways: readonly PersonWay[]): PersonWay[] {
  const seen = new Set<string>()
  const out: PersonWay[] = []
  for (const w of ways) {
    const value = cut(w.value, MAX_WAY_VALUE)
    const key = `${w.kind}:${personKey(value)}`
    if (!value || seen.has(key)) continue
    seen.add(key)
    out.push({ kind: w.kind, label: cut(w.label.replace(/\s+/g, ' '), MAX_WAY_LABEL), value })
  }
  return out.slice(0, MAX_WAYS)
}

/** Days as they are stored: real ones, each once, and a label unless it is the birthday. */
export function cleanDates(dates: readonly PersonDate[]): PersonDate[] {
  const seen = new Set<string>()
  const out: PersonDate[] = []
  for (const d of dates) {
    const label = d.kind === 'birthday' ? '' : cut(d.label.replace(/\s+/g, ' '), MAX_WAY_LABEL)
    const key = `${label}:${d.date}`
    if (!readDay(d.date) || (d.kind === 'other' && !label) || seen.has(key)) continue
    seen.add(key)
    out.push({ kind: d.kind, label, date: d.date })
  }
  return out.slice(0, MAX_DATES)
}

/** Details as they are stored: a label and what it says, without empty ones (people-orbit D1). */
export const cleanDetails = (details: readonly PersonDetail[]): PersonDetail[] =>
  details.map((d) => ({ label: cut(d.label.replace(/\s+/g, ' '), MAX_WAY_LABEL), value: cut(d.value, MAX_WAY_VALUE) })).filter((d) => d.label && d.value).slice(0, MAX_DETAILS)

/** A person's fields as they are stored. */
export const cleanPerson = (input: PersonInput) => ({
  name: input.name.trim(), nickname: input.nickname.trim(), ways: cleanWays(input.ways), about: input.about.trim(), remember: input.remember.trim(),
  ...(input.dates && { dates: cleanDates(input.dates) }),
  ...(input.gifts !== undefined && { gifts: input.gifts.trim() }),
  ...(input.lives_in !== undefined && { lives_in: cut(input.lives_in.replace(/\s+/g, ' '), MAX_PLACE) }),
  ...(input.timezone !== undefined && { timezone: input.timezone }),
  ...(input.details && { details: cleanDetails(input.details) }),
  ...(input.died_on !== undefined && { died_on: readDied(input.died_on) ? input.died_on : '' }),
  ...(input.heard_on !== undefined && { heard_on: input.heard_on || null }),
  ...(input.photo !== undefined && { photo: isPictureURL(input.photo) ? input.photo : '' }),
  ...(input.cover !== undefined && { cover: isPictureURL(input.cover) ? input.cover : '' }),
})

/** The change that creates a person: only what is filled in, so an address book is few ops. */
function newPerson(input: PersonInput, now = Date.now()): Change {
  const filled = Object.fromEntries(Object.entries(cleanPerson(input)).filter(([, v]) => !!v?.length))
  return { entity: 'person', entityId: uuid(), patch: { ...filled, position: now, created_at: now } }
}

export async function createPerson(input: PersonInput): Promise<{ id: string; result: UndoableResult }> {
  const change = newPerson(input)
  return { id: change.entityId, result: await apply([change], t('{name} added', { name: input.name.trim() })) }
}

/** The change to a saved person: only what differs, with the tasks of their days; none when nothing does. */
async function editPerson(person: Person, input: PersonInput): Promise<Change[]> {
  const next: Record<string, unknown> = cleanPerson(input)
  // Ways this device cannot read are none in the form: they are compared as they were shown, never erased.
  const row: Record<string, unknown> = { ...person, ways: waysOf(person), dates: datesOf(person), gifts: person.gifts ?? '', heard_on: person.heard_on ?? null, lives_in: person.lives_in ?? '', timezone: person.timezone ?? '', details: detailsOf(person), died_on: person.died_on ?? '', photo: person.photo ?? '', cover: person.cover ?? '' }
  const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(row[k])))
  if (!Object.keys(patch).length) return []
  return [{ entity: 'person', entityId: person.id, patch }, ...await followDays(person, patch)]
}

/** An import, and who it added without a circle. */
export type Imported = UndoableResult & { added: readonly string[] }

/** Adds the people chosen from contacts and takes over what changed for those already here (people-update), as one step. */
export async function importPeople(chosen: readonly PersonInput[], changed: readonly { person: Person; input: PersonInput }[] = []): Promise<Imported> {
  const now = Date.now()
  const edits = (await Promise.all(changed.map((c) => editPerson(c.person, c.input)))).flat()
  const label = [
    chosen.length > 0 && t('{n, plural, one {# person added} other {# people added}}', { n: chosen.length }),
    changed.length > 0 && t('{n, plural, one {# person updated} other {# people updated}}', { n: changed.length }),
  ].filter(Boolean).join(' · ')
  const added = chosen.map((input) => ({ ...newPerson(input, now), create: true }))
  const entry = await applyBatch([...added, ...edits], { source: 'bulk', label })
  return { entry, label, added: added.map((c) => c.entityId) }
}

/** Saves what changed; nothing changed records nothing. */
export async function updatePerson(person: Person, input: PersonInput): Promise<UndoableResult> {
  const changes = await editPerson(person, input)
  return changes.length ? apply(changes, t('{name} updated', { name: input.name.trim() })) : { entry: null, label: '' }
}

export const pinPerson = (person: Person, pinned: boolean): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { pinned } }], pinned ? t('{name} pinned', { name: person.name }) : t('{name} unpinned', { name: person.name }))

/** Takes the person out of the lists, with everything kept about them, or brings them back (people-archive D1). */
export const archivePerson = async (person: Person, archived: boolean): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { archived } }, ...await followDays(person, { archived })], archived ? t('{name} archived', { name: person.name }) : t('{name} back in People', { name: person.name }))

/** Keeps the person out of every AI app's answers, even while the user lets them see people (D8). */
export const hidePersonFromAi = (person: Person, hidden: boolean): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { private: hidden } }], hidden ? t('{name} hidden from AI apps', { name: person.name }) : t('AI apps can see {name}', { name: person.name }))

/** Deletes the person; their tasks stay, a waiting one with the name it was given, but not those of their days. */
export const deletePerson = async (person: Person): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { deleted_at: Date.now() } }, ...await followDays(person, { archived: true })], t('{name} deleted', { name: person.name }))

const touchesOf = (person: Person) => db.personTouches.where('person_id').equals(person.id).toArray()
const heardLabel = (people: readonly Person[]) => t('In touch with {name}', { name: formatList(people.map((p) => p.name)) })
/** A day in touch as it is stored: one short line, by a way the app knows. */
const cleanLine = (l: Omit<Line, 'id' | 'bare'>) => ({ on: l.on, how: l.how, what: cut(l.what.replace(/\s+/g, ' '), MAX_WHAT) })

/** The user was in touch with them that day, today unless said: a line in their history, unless the day has one (people-history D2). */
export async function heardFrom(person: Person, on = logicalToday()): Promise<UndoableResult> {
  const rows = await touchesOf(person)
  if (historyOf(person, rows).some((l) => l.on === on)) return { entry: null, label: '' }
  return apply(lineChanges(person, rows, { id: dayTouchId(person.id, on), on, how: '', what: '' }), heardLabel([person]))
}

/**
 * The one person a task just done was with, when the user was not yet in touch with them today:
 * the completion offers to say so (people-circle-task-extras D1). Never written by itself.
 */
export async function personToHearFrom(taskId: string, today = logicalToday()): Promise<Person | null> {
  const links = (await db.personLinks.where('task_id').equals(taskId).toArray()).filter((l) => !l.deleted_at)
  const ids = [...new Set(links.map((l) => l.person_id))]
  const [only] = ids
  if (ids.length !== 1 || !only) return null
  const person = await db.people.get(only)
  if (!person || person.deleted_at || isAway(person)) return null
  return historyOf(person, await touchesOf(person)).some((l) => l.on === today) ? null : person
}

/** Saves a day in touch: the line it was, or without one a new line. */
export async function saveLine(person: Person, was: Line | null, line: Omit<Line, 'id' | 'bare'>): Promise<UndoableResult> {
  const changes = lineChanges(person, await touchesOf(person), { id: was?.id ?? uuid(), ...cleanLine(line) })
  return changes.length ? apply(changes, was ? t('{name} updated', { name: person.name }) : heardLabel([person])) : { entry: null, label: '' }
}

/** Takes a day in touch away; the one before is the last again. */
export const removeLine = async (person: Person, id: string): Promise<UndoableResult> =>
  apply(noLineChanges(person, await touchesOf(person), id), t('{name} updated', { name: person.name }))

/** The user met these people in an event: a line for each, as one step (people-history D3). */
export async function metIn(ev: Pick<CalendarEvent, 'id'>, people: readonly Person[], line: Omit<Line, 'id' | 'bare'>): Promise<UndoableResult> {
  const changes = await Promise.all(people.map(async (p) => lineChanges(p, await touchesOf(p), { id: meetingTouchId(p.id, ev.id), ...cleanLine(line) })))
  return apply(changes.flat(), heardLabel(people))
}

/** Asks no more about an event: its rows are there, and deleted. */
export const notMetIn = (ev: Pick<CalendarEvent, 'id'>, people: readonly Person[], now = Date.now()): Promise<UndoableResult> =>
  apply(people.map((p) => ({ entity: 'person_touch', entityId: meetingTouchId(p.id, ev.id), patch: { person_id: p.id, created_at: now, deleted_at: now } })), t('Not noted'))

/** Until that day nothing says it is time to hear from them; null ends the pause (people-rhythm D2). */
export const pausePerson = (person: Person, until: string | null): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { quiet_until: until } }], until ? t('{name} paused until {day}', { name: person.name, day: formatDate(until, 'compact') }) : t('{name} no longer paused', { name: person.name }))

/** How often to hear from them, in days: 0 for never, null for as their circles (people-rhythm D1). */
export const setRhythm = (person: Person, every: number | null): Promise<UndoableResult> =>
  apply([{ entity: 'person', entityId: person.id, patch: { every } }], t('{name} updated', { name: person.name }))

/** The person's name as a task holds it (waitingOnUndoable). */
const heldName = (person: Person) => person.name.trim().slice(0, WAITING_NAME_MAX)

/** The task waits on this person: their link, and any earlier pick for the task taken back. */
async function waitingLinks(person: Person, taskId: string): Promise<Change[]> {
  const mine = linkChange(person.id, taskId, 'waiting', heldName(person))
  const others = await db.personLinks.where('task_id').equals(taskId).filter((l) => l.role === 'waiting' && !l.deleted_at && l.id !== mine.entityId).toArray()
  return [...others.map((l): Change => ({ entity: 'person_link', entityId: l.id, patch: { deleted_at: Date.now() } })), mine]
}

/** The task waits on somebody new, saved in People at once (#3911): the person, their link and the name, as one step. */
export async function waitOnNewPerson(taskId: string, name: string): Promise<UndoableResult> {
  const task = await db.tasks.get(taskId)
  const shown = name.trim().slice(0, WAITING_NAME_MAX)
  if (!task || !shown || !canWait(task, await membershipMap())) return { entry: null, label: '' }
  const person = newPerson({ name: shown, nickname: '', ways: [], about: '', remember: '' })
  return waitingOnUndoable(taskId, shown, logicalToday(), [person, ...await waitingLinks({ id: person.entityId, name: shown } as Person, taskId)])
}

/** Whether a task can wait on somebody outside: not one that takes turns, nor one this person only views. */
export const canWait = (task: Task, memberships: Map<string, Membership>): boolean => !task.rotation?.length && canEditTask(task, memberships)

/** Puts a task in a person's group, or with null takes it off them, as one step. */
export async function setPersonRole(taskId: string, person: Person, role: PersonRole | null): Promise<UndoableResult> {
  const task = await db.tasks.get(taskId)
  if (!task || (role === 'waiting' && !canWait(task, await membershipMap()))) return { entry: null, label: '' }
  if (role === 'waiting') return waitingOnUndoable(taskId, person.name, logicalToday(), await waitingLinks(person, taskId))
  const waits = !taskPeople(task).length && new Persons(await db.people.toArray(), await db.personLinks.where('task_id').equals(taskId).toArray()).waitingFor(task)?.id === person.id
  const link = linkChange(person.id, taskId, role ?? 'about')
  const change: Change = role ? link : { ...link, patch: { deleted_at: Date.now() } }
  if (waits && !canEditTask(task, await membershipMap())) return { entry: null, label: '' }
  // A task that waits on them only by its name has no link to take back.
  const also = role || await db.personLinks.get(link.entityId) ? [change] : []
  const label = role ? t('Linked to {name}', { name: person.name }) : t('No longer linked to {name}', { name: person.name })
  return plainEditUndoable(taskId, waits ? NOT_WAITING : {}, label, also)
}

/** Adds a task with this person to the Inbox, in the given group. */
export async function addTaskWith(person: Person, role: PersonRole, title: string): Promise<UndoableResult> {
  const { ids, changes } = await planNewTasks([{ title }])
  if (role === 'waiting') Object.assign(changes[0].patch, { waiting_on: heldName(person), waiting_since: logicalToday() })
  return apply([...changes, linkChange(person.id, ids[0], role, heldName(person))], t('{n, plural, one {# task added} other {# tasks added}}', { n: 1 }))
}

/**
 * One task for several people at once (people-circle-task D1): the task in the Inbox with the
 * day chosen, and under it an undated subtask for each of them (they follow it), named after them
 * and linked under To do, in their order. One step of Undo. Nobody archived or who has died gets one.
 */
export async function addTaskForPeople(people: readonly Person[], title: string, due: string | null): Promise<UndoableResult> {
  const them = people.filter((p) => !isAway(p))
  const parent = await planNewTasks([{ title, due: due ? { date: due } : null }])
  const parentId = parent.ids[0]
  const subs = await planNewTasks(them.map((p) => ({ title: p.name, parent_id: parentId })))
  const links = them.map((p, i) => linkChange(p.id, subs.ids[i], 'about'))
  return apply([...parent.changes, ...subs.changes, ...links], t('{n, plural, one {# task added} other {# tasks added}}', { n: 1 + them.length }))
}

/** Something lent to them or borrowed from them, as a task that says so wherever it shows: done once it is back (people-loans D1). */
export async function addLoan(person: Person, role: 'lent' | 'borrowed', what: string, back: string | null): Promise<UndoableResult> {
  const { ids, changes } = await planNewTasks([{ title: loanTitle(role, what, person.name), due: back ? { date: back } : null }])
  return apply([...changes, linkChange(person.id, ids[0], role)], t('{n, plural, one {# task added} other {# tasks added}}', { n: 1 }))
}

/** The change that makes `other` the kind of `person`, or with "" takes the tie away: one row for the two of them. */
export function tieChange(person: string, other: string, kind: string, now = Date.now()): Change {
  const [a, b] = person < other ? [person, other] : [other, person]
  const patch = tieKind(kind) ? { person_id: person, other_id: other, kind: tieKind(kind), created_at: now, deleted_at: null } : { deleted_at: now }
  return { entity: 'person_tie', entityId: nameId('person-tie', `${a}:${b}`), patch }
}

/** Says what another person is to this one, or with "" takes the tie away; two people have one (people-orbit D1). */
export function tiePeople(person: Person, other: Person, kind: string): Promise<UndoableResult> {
  const names = { a: person.name, b: other.name }
  return apply([tieChange(person.id, other.id, kind)], kind ? t('{a} and {b} tied', names) : t('{a} and {b} no longer tied', names))
}
