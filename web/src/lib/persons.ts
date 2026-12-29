// The people a user keeps and what is open with each (OpenSpec change people,
// design D2, D3). Pure rules over local rows, so they work offline and on an
// encrypted account. A task's assignees are in people.ts.
import { t } from './i18n'
import { taskPeople, waitingOn } from './people'
import type { Person, PersonDetail, PersonLink, PersonWay, Task } from './types'

/** `lent` is something of the user's they have, `borrowed` something of theirs (people-loans D1). */
export type PersonRole = 'waiting' | 'talk' | 'about' | 'lent' | 'borrowed'
export const PERSON_ROLES: readonly PersonRole[] = ['waiting', 'talk', 'about', 'lent', 'borrowed']
const isRole = (role: string | undefined): role is PersonRole => (PERSON_ROLES as readonly (string | undefined)[]).includes(role)

/** The open tasks with one person, by group. */
export type OpenWith = Record<PersonRole, Task[]>
export const nothingOpen = (): OpenWith => ({ waiting: [], talk: [], about: [], lent: [], borrowed: [] })

/** A name as names are compared: trimmed, whatever its case. */
export const personKey = (name: string | null | undefined): string => (name ?? '').trim().toLocaleLowerCase()

/** The ways to reach a person; none while this device cannot read them. */
export const waysOf = (p: Pick<Person, 'ways'>): PersonWay[] => (Array.isArray(p.ways) ? p.ways : [])

/** The user's own lines about a person; none while this device cannot read them. */
export const detailsOf = (p: Pick<Person, 'details'>): PersonDetail[] => (Array.isArray(p.details) ? p.details : [])

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

/** The saved people by name; a deleted one, or one whose name never arrived, is not listed. */
export function livePeople(rows: readonly Person[]): Person[] {
  return rows.filter((p) => !p.deleted_at && !!p.name).sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1))
}

/** Those not archived: whom the lists show and a task can be given to. */
export const currentPeople = (people: readonly Person[]): Person[] => people.filter((p) => !p.archived)

/** The saved people a link can name: those whose name this device can read (people-in-notes D2). */
export const namedPeople = (rows: readonly Person[]): Person[] => livePeople(rows).filter((p) => !p._e2ee?.raw?.name)

/** Whose name is this: the one person with that name or nickname, null when nobody or several have it. */
function byName(people: readonly Person[]): Map<string, Person | null> {
  const out = new Map<string, Person | null>()
  for (const p of people) {
    if (p._e2ee?.raw?.name) continue
    for (const key of new Set([personKey(p.name), p._e2ee?.raw?.nickname ? '' : personKey(p.nickname)])) {
      if (key) out.set(key, out.has(key) ? null : p)
    }
  }
  return out
}

/** The person of an id: themselves, or the one they were merged into (people-merge D3). `people` are live rows. */
export const personOf = (people: readonly Person[], id: string): Person | undefined => people.find((p) => p.id === id) ?? people.find((p) => p.merged_ids?.includes(id))

/** Somebody a calendar names in an event. */
export interface MeetingGuest {
  name: string
  email: string
}

const WORD = /[\p{L}\p{N}\p{M}]/u

/** Whether the words stand in the text on their own, in the same case. */
function hasWords(text: string, words: string): boolean {
  for (let at = text.indexOf(words); at >= 0; at = text.indexOf(words, at + 1)) {
    const before = [...text.slice(Math.max(0, at - 2), at)].pop() ?? ''
    const after = [...text.slice(at + words.length, at + words.length + 2)][0] ?? ''
    if (!WORD.test(before) && !WORD.test(after)) return true
  }
  return false
}

/** "Marta", or "Marta +1": the row's words for the people a task is with (task-shows-its-people D1). */
export const peopleWords = (people: readonly Pick<Person, 'name'>[]): string | null =>
  people.length === 0 ? null : people.length > 1 ? `${people[0].name} +${people.length - 1}` : people[0].name

/** Says who a task waits on and what is open with whom, over one set of rows. */
export class Persons {
  readonly people: Person[]
  private readonly byId: Map<string, Person>
  private readonly names: Map<string, Person | null>
  private readonly links = new Map<string, PersonLink[]>()

  constructor(people: readonly Person[], links: readonly PersonLink[]) {
    this.people = livePeople(people)
    this.byId = new Map(this.people.map((p) => [p.id, p]))
    this.names = byName(this.people)
    for (const l of links) {
      if (l.deleted_at || !l.task_id || !this.byId.has(l.person_id ?? '')) continue
      const list = this.links.get(l.task_id)
      if (list) list.push(l)
      else this.links.set(l.task_id, [l])
    }
    // The link made last comes first: two devices may each have picked a namesake.
    for (const list of this.links.values()) list.sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0) || (a.id < b.id ? -1 : 1))
  }

  /**
   * The saved person a task waits on (D2): the one picked for the name it holds now,
   * else the one person with that name or nickname; null for nobody or several.
   */
  waitingFor(task: Task): Person | null {
    const name = taskPeople(task).length ? null : waitingOn(task)
    if (!name) return null
    const key = personKey(name)
    const link = this.links.get(task.id)?.find((l) => l.role === 'waiting' && personKey(l.name) === key)
    return link ? this.byId.get(link.person_id!)! : this.names.get(key) ?? null
  }

  /** The people a task is linked to, each with the group it is in. */
  of(task: Task): Map<string, PersonRole> {
    const out = new Map<string, PersonRole>()
    for (const l of this.links.get(task.id) ?? []) if (isRole(l.role) && l.role !== 'waiting') out.set(l.person_id!, l.role)
    // Waiting says more than a link: a task is in one group of a person.
    const waiting = this.waitingFor(task)
    if (waiting) out.set(waiting.id, 'waiting')
    return out
  }

  /**
   * The people a task shows it is with (task-shows-its-people D1): those linked to it
   * in a group of their page, the link made last first. The person it waits on is
   * left out, since the task already names them; so is anyone archived, who has died,
   * or whose name this device cannot read.
   */
  with(task: Task): Person[] {
    const out: Person[] = []
    for (const [id, role] of this.of(task)) {
      const p = this.byId.get(id)
      if (role !== 'waiting' && p && !p.archived && !p.died_on && !p._e2ee?.raw?.name) out.push(p)
    }
    return out
  }

  /**
   * Whom a typed `&name` may name (people-in-quick-add D1): everyone current and alive whose
   * name this device can read, with the nickname when it can read that too.
   */
  refs(): { id: string; name: string; nickname?: string }[] {
    return this.people.flatMap((p) => (p.archived || p.died_on || p._e2ee?.raw?.name ? [] : [{ id: p.id, name: p.name, ...(p.nickname && !p._e2ee?.raw?.nickname ? { nickname: p.nickname } : {}) }]))
  }

  /**
   * The people in a calendar event (people-in-meetings D3): a guest by address, else by name;
   * an event without guests by the names in its title. What fits two people fits nobody.
   */
  in(title: string, guests: readonly MeetingGuest[]): Person[] {
    const found = new Set<Person | null | undefined>()
    if (guests.length) {
      const byEmail = new Map<string, Person | null>()
      for (const p of this.people) for (const e of new Set(emailsOf(p))) byEmail.set(e, byEmail.has(e) ? null : p)
      for (const g of guests) found.add(byEmail.get(personKey(g.email)) ?? this.names.get(personKey(g.name)))
    } else {
      const all = this.people.flatMap((p) => namesOf(p).filter((text) => hasWords(title, text)).map((text) => ({ p, text })))
      for (const { p, text } of all) {
        // The longest name wins: "Marco Bianchi" is not also the Marco who has no surname.
        const longer = all.some((o) => o.text.length > text.length && hasWords(o.text, text))
        if (!longer && this.names.get(personKey(text)) === p) found.add(p)
      }
    }
    return this.people.filter((p) => found.has(p))
  }

  /** What is open with each person (D3): the longest wait first, the rest in list order. */
  open(tasks: Iterable<Task>): Map<string, OpenWith> {
    const out = new Map<string, OpenWith>()
    if (this.people.length === 0) return out
    for (const task of tasks) {
      if (task.completed_at || task.deleted_at || (!task.waiting_on && !this.links.has(task.id))) continue
      for (const [id, role] of this.of(task)) {
        const mine = out.get(id) ?? nothingOpen()
        mine[role].push(task)
        out.set(id, mine)
      }
    }
    const position = (a: Task, b: Task) => a.position - b.position || (a.id < b.id ? -1 : 1)
    for (const mine of out.values()) {
      mine.waiting.sort((a, b) => (a.waiting_since ?? '9').localeCompare(b.waiting_since ?? '9') || position(a, b))
      for (const role of PERSON_ROLES) if (role !== 'waiting') mine[role].sort(position)
    }
    return out
  }
}

/** A person's names and email addresses, those this device can read. */
const namesOf = (p: Person): string[] => (['name', 'nickname'] as const).flatMap((f) => (p._e2ee?.raw?.[f] ? [] : (p[f] ?? '').trim() || []))
const emailsOf = (p: Person): string[] => waysOf(p).flatMap((w) => (w.kind === 'email' ? personKey(w.value) || [] : []))

/** Whether a meeting may be with a person: a quick look before `Persons.in` decides. */
export function mayMeet(p: Person): (title: string, guests: readonly MeetingGuest[]) => boolean {
  const names = namesOf(p), keys = new Set([...names.map(personKey), ...emailsOf(p)])
  return (title, guests) => (guests.length ? guests.some((g) => keys.has(personKey(g.email)) || keys.has(personKey(g.name))) : names.some((n) => title.includes(n)))
}

/** What a loan's task is called wherever it stands: "Bosch drill, back from Marta" (people-loans D1). */
export function loanTitle(role: 'lent' | 'borrowed', what: string, name: string): string {
  const words = { what, name: name.trim() }
  return role === 'lent' ? t('{what}, back from {name}', words) : t('{what}, back to {name}', words)
}

/** On the person's own page, only what it is; a title in other words stays whole. */
export function shortLoanTitle(name: string): (title: string) => string {
  const ends = (['lent', 'borrowed'] as const).map((role) => loanTitle(role, '\n', name).split('\n'))
  return (title) => {
    for (const [before, after = ''] of ends) if (after && title.length > before.length + after.length && title.startsWith(before) && title.endsWith(after)) return title.slice(before.length, title.length - after.length)
    return title
  }
}

export const openCount = (open: OpenWith | undefined): number => (open ? PERSON_ROLES.reduce((n, role) => n + open[role].length, 0) : 0)

/** The people whose name, nickname or a way to reach them holds the words. */
export function findPeople(people: readonly Person[], query: string): Person[] {
  const q = personKey(query)
  if (!q) return [...people]
  return people.filter((p) => [p.name, p.nickname, ...waysOf(p).map((w) => w.value)].some((s) => personKey(s).includes(q)))
}
