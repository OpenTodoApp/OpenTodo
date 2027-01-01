// Reads and brings in what the standalone OpenTodo People exports as JSON (OpenSpec change
// people-import, design D1, D2), and through monicaFile.ts what Monica does, on the device. Nothing in the file is trusted: a value of
// another type is as if it were not there, and a text is cut to what its field holds here.
import { isKnownZone, logicalToday } from './dates'
import { db } from './db'
import { t } from './i18n'
import { nameId, uuid } from './ids'
import { planNewTasks, type Change } from './ops'
import { MAX_CIRCLE_NAME } from './circleActions'
import { cleanPerson, MAX_DETAILS, MAX_TEXT, MAX_WAY_VALUE, tieChange, type Imported, type PersonInput } from './personActions'
import { readMonica } from './monicaFile'
import { linkChange } from './personLinks'
import { personKey, type PersonRole } from './persons'
import { WAITING_NAME_MAX } from './people'
import { liveCircles, readDay, readDied } from './touch'
import type { PersonDate, PersonDetail, PersonWay } from './types'
import type { ProposedChange } from './assistantTypes'
import { applyBatch } from './undo'
import { HUES } from '../ui/tokens/palette'

export const NAME_MAX = 80
export const TITLE_MAX = 500
const MAX_EVERY = 3650
const SLATE = HUES.find((h) => h.name === 'slate')!

/** Something open with a person: a task here. `task` is the id it already has in OpenTodo. */
export interface OpenItem { role: PersonRole; title: string; day: string | null; task: string; rule?: string; note?: string }

/** A person of the file, with what a form does not hold. */
export interface FilePerson extends PersonInput {
  /** The id they get here, the same for the same file on every device (D2). */
  id: string
  pinned: boolean
  archived: boolean
  private: boolean
  quiet_until: string | null
  /** The names of their circles, and a rhythm of their own in days that is shorter than theirs, 0 for none. */
  circles: string[]
  every: number
  /** Who is what to them, by id. */
  ties: { other: string; kind: string }[]
  open: OpenItem[]
  /** Some of what the file says about them is longer than fits. */
  cut: boolean
}

export interface PeopleFile {
  from: 'people' | 'monica'
  people: FilePerson[]
  /** By name as names are compared. */
  circles: ReadonlyMap<string, { name: string; every: number; color: string }>
  /** The file also has a history or photos, which OpenTodo does not keep. */
  more: boolean
}

export type Raw = Record<string, unknown>
export const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)
export const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : [])
export const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
export const line = (v: unknown): string => text(v).replace(/\s+/g, ' ')
export const cut = (s: string, max: number) => [...s].slice(0, max).join('').trim()
export const days = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? Math.min(v, MAX_EVERY) : 0)
const day = (v: unknown): string | null => (readDay(text(v))?.year ? text(v) : null)
const lines = (...all: (string | false)[]) => all.filter(Boolean).join('\n')
/** The three long texts of a person, each cut to what it holds, and whether one was. */
export function saidOf(about: string[], remember: string[], gifts: string[]) {
  const all = [about, remember, gifts].map((x) => lines(...x).trim())
  const [a, r, g] = all.map((s) => cut(s, MAX_TEXT))
  return { about: a, remember: r, gifts: g, cut: all.some((s) => [...s].length > MAX_TEXT) }
}
const two = (n: unknown) => String(Number(n) || 0).padStart(2, '0')

function dateOf(d: Raw): PersonDate[] {
  const year = Number(d.year) || 0
  const date = `${year ? String(year).padStart(4, '0') : '-'}-${two(d.month)}-${two(d.day)}`
  if (!readDay(date)) return []
  return d.kind === 'birthday' ? [{ kind: 'birthday', label: '', date }] : [{ kind: 'other', label: line(d.label) || (d.kind === 'anniversary' ? t('Anniversary') : t('Date')), date }]
}

const WAYS: ReadonlySet<unknown> = new Set(['phone', 'email', 'address', 'link'])

/** A remark, by its kind: words to remember, a gift idea, or something open. A private one hides the person (D1). */
function remarks(p: Raw) {
  const remember: string[] = []
  const gifts: string[] = []
  const open: OpenItem[] = []
  for (const n of list(p.notes)) {
    const said = text(n.text)
    if (!said) continue
    const topic = line(n.topic)
    const whole = [said, text(n.url)].filter(Boolean).join(' ')
    const done = typeof n.done === 'string'
    if (n.kind === 'gift') {
      const what = topic ? `${whole} (${topic})` : whole
      if (n.who === 'them') remember.push(t('Gift from them: {what}', { what }))
      else if (done) remember.push(t('Gift given: {what}', { what }))
      else gifts.push(what)
    } else if (n.kind === 'next' || n.kind === 'promise') {
      if (done) continue
      // A task can be read by AI apps, so a private one stays with the person, who is hidden from them.
      if (n.private === true && !text(n.task)) { remember.push(whole); continue }
      open.push({ role: n.kind === 'next' ? 'talk' : n.who === 'them' ? 'waiting' : 'about', title: cut(line(whole), TITLE_MAX), day: day(n.day), task: text(n.task) })
    } else remember.push(topic ? `${topic}: ${whole}` : whole)
  }
  return { remember, gifts, open, private: list(p.notes).some((n) => n.private === true) }
}

/** What the file says in fields of its own or the user's, as details; one too long for a detail is left to remember. */
function facts(p: Raw, fields: ReadonlyMap<string, Raw>): { details: PersonDetail[]; long: string[] } {
  const own = isRaw(p.fields) ? Object.entries(p.fields) : []
  const all: [string, string][] = [
    [t('Pronouns'), line(p.pronouns)],
    [t('Interests'), Array.isArray(p.interests) ? p.interests.map(line).filter(Boolean).join(', ') : ''],
    [t('How you met'), [text(p.howMet), line(p.metOn)].filter(Boolean).join(', ')],
    ...own.map(([id, v]): [string, string] => {
      const f = fields.get(id)
      const value = text(v)
      return [line(f?.name), f?.kind === 'yesno' ? (value === 'yes' ? t('Yes') : value && t('No')) : value]
    }),
    ...list(p.ways).filter((w) => !WAYS.has(w.kind)).map((w): [string, string] => [line(w.label) || t('Username'), text(w.value)]),
  ]
  const details: PersonDetail[] = []
  const long: string[] = []
  for (const [label, value] of all) {
    if (!label || !value) continue
    if ([...value].length > MAX_WAY_VALUE || details.length >= MAX_DETAILS) long.push(`${label}: ${value}`)
    else details.push({ label, value })
  }
  return { details, long }
}

/**
 * The people of an export of OpenTodo People or Monica, or null when the text is something else.
 * `me` is the account: on a server many use, each gets people of their own.
 */
export function readPeopleFile(json: string, me: string, today = logicalToday()): PeopleFile | null {
  let file: unknown
  try { file = JSON.parse(json) } catch { return null }
  if (isRaw(file) && file.app === undefined) return readMonica(file, me, today)
  if (!isRaw(file) || file.app !== 'OpenTodo People' || !Array.isArray(file.people)) return null
  const cards = isRaw(file.cards) ? file.cards : {}
  const fields = new Map(list(file.fields).map((f) => [String(f.id), f]))
  const circles = new Map<string, { name: string; every: number; color: string }>()
  const circleName = new Map<unknown, string>()
  for (const c of list(file.circles)) {
    const name = cut(line(c.name), MAX_CIRCLE_NAME)
    if (!name) continue
    circleName.set(c.id, name)
    if (!circles.has(personKey(name))) circles.set(personKey(name), { name, every: days(c.rhythm), color: (HUES.find((h) => h.name === c.hue) ?? SLATE).hex })
  }
  const rows = list(file.people).filter((p) => line(p.name))
  // Without its card a person is known again by their place in the file and their name.
  const ids = new Map(rows.map((p) => [p.id, nameId('people-import', `${me}:${text(cards[String(p.id)]) || `${String(p.id)}:${line(p.name)}`}`)]))
  const people = rows.map((p): FilePerson => {
    const died = line(p.diedOn)
    const dates = list(p.dates).flatMap(dateOf)
    const said = remarks(p)
    const fact = facts(p, fields)
    const mine = !Array.isArray(p.circles) ? [] : [...new Set(p.circles.flatMap((id) => circleName.get(id) ?? []))]
    const least = Math.min(...mine.map((name) => circles.get(personKey(name))!.every).filter(Boolean))
    const own = days(p.rhythm)
    const last = day(p.last)
    const ways = list(p.ways).filter((w) => WAYS.has(w.kind)).map((w) => ({ kind: w.kind as PersonWay['kind'], label: line(w.label), value: text(w.value) }))
    return {
      id: ids.get(p.id)!, name: cut(line(p.name), NAME_MAX), nickname: cut(line(p.nickname), NAME_MAX), ways,
      ...saidOf([[line(p.role), line(p.work)].filter(Boolean).join(', '), text(p.about)], [...said.remember, ...fact.long], said.gifts),
      dates, died_on: died && !readDied(died) ? 'yes' : died, heard_on: last && last <= today ? last : null,
      lives_in: line(p.place), timezone: text(p.timezone) && isKnownZone(text(p.timezone)) ? text(p.timezone) : '', details: fact.details,
      pinned: p.starred === true, archived: p.archived === true, private: p.private === true || said.private, quiet_until: day(p.restUntil),
      circles: mine, every: own && !(least <= own) ? own : 0,
      ties: list(p.ties).flatMap((x) => { const other = ids.get(x.person); return other && line(x.kind) ? [{ other, kind: line(x.kind) }] : [] }),
      open: said.open,
    }
  })
  return { from: 'people', people, circles, more: list(file.moments).length > 0 || rows.some((p) => text(p.photo) !== '') }
}

/**
 * Adds the people chosen from the file with their circles, ties and open tasks, as one
 * step (D1, D2).
 */
export async function importPeopleFile(file: PeopleFile, picked: readonly FilePerson[]): Promise<Imported> {
  const now = Date.now()
  const changes: ProposedChange[] = []
  const circleIds = new Map(liveCircles(await db.circles.toArray()).map((c) => [personKey(c.name), c.id]))
  const circle = (name: string, every: number, color: string): string => {
    const key = personKey(name)
    const has = circleIds.get(key)
    if (has) return has
    const id = uuid()
    circleIds.set(key, id)
    changes.push({ entity: 'circle', entityId: id, patch: { name, color, every, position: now + circleIds.size, created_at: now }, create: true })
    return id
  }
  const rows = await db.people.bulkGet(picked.map((p) => p.id))
  // Whoever is here keeps what was changed since; the file never writes over them.
  const chosen = picked.filter((_, i) => !rows[i] || rows[i]!.deleted_at)
  const was = new Set(rows.flatMap((r) => r?.id ?? []))
  const here = new Set(chosen.map((p) => p.id))
  for (const p of await db.people.toArray()) if (!p.deleted_at) here.add(p.id)
  for (const [i, p] of chosen.entries()) {
    const circle_ids = p.circles.map((name) => { const c = file.circles.get(personKey(name))!; return circle(c.name, c.every, c.color) })
    const all: Record<string, unknown> = { ...cleanPerson(p), pinned: p.pinned, archived: p.archived, private: p.private, quiet_until: p.quiet_until, every: p.every || null, circle_ids }
    // Only what is filled in, so a book is few changes; over a deleted row everything, or what it held would come back.
    const patch = was.has(p.id) ? { ...all, deleted_at: null } : Object.fromEntries(Object.entries(all).filter(([, v]) => (Array.isArray(v) ? v.length : v)))
    changes.push({ entity: 'person', entityId: p.id, patch: { ...patch, position: now + i, created_at: now }, create: true })
  }
  const tied = new Set<string>()
  for (const p of chosen) for (const { other, kind } of p.ties) {
    const tie = tieChange(p.id, other, kind, now)
    if (other === p.id || !here.has(other) || tied.has(tie.entityId)) continue
    tied.add(tie.entityId)
    changes.push({ ...tie, create: true })
  }
  const open = chosen.flatMap((p) => p.open.map((x) => ({ p, ...x })))
  const known = await db.tasks.bulkGet(open.map((x) => x.task))
  const made = open.filter((_, i) => !known[i] || known[i]!.deleted_at)
  const planned = await planNewTasks(made.map((x) => ({ title: x.title, ...(x.day && { due: { date: x.day } }), ...(x.rule && { recurrence: x.rule }), ...(x.note && { description: x.note }) })))
  const plan = new Map(planned.changes.filter((c) => c.entity === 'task').map((c): [string, Change] => [c.entityId, c]))
  for (const [i, x] of made.entries()) {
    const id = planned.ids[i]
    const held = cut(x.p.name, WAITING_NAME_MAX)
    if (x.role === 'waiting') Object.assign(plan.get(id)!.patch, { waiting_on: held, waiting_since: logicalToday() })
    changes.push({ ...linkChange(x.p.id, id, x.role, held, now), create: true })
  }
  changes.push(...planned.changes.map((c) => ({ ...c, create: true })))
  // A task that is here already keeps what it says; it only gets its person.
  for (const [i, x] of open.entries()) {
    if (known[i] && !known[i]!.deleted_at && !known[i]!.completed_at) changes.push({ ...linkChange(x.p.id, x.task, x.role === 'waiting' ? 'about' : x.role, '', now), create: true })
  }
  const label = t('{n, plural, one {# person added} other {# people added}}', { n: chosen.length })
  return { entry: await applyBatch(changes, { source: 'bulk', label }), label, added: chosen.filter((p) => !p.circles.length && !p.archived && !p.died_on).map((p) => p.id) }
}
