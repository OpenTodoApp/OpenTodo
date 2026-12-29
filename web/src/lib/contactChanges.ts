// Contacts imported again (OpenSpec change people-update): whose they are (D1) and what they say
// that the saved person does not (D2). The twin of internal/persons/changes.go: both read
// contactChanges.vectors.json. Nothing changes until the user chooses it.
import { cleanWays, MAX_TEXT, MAX_WAYS, type PersonInput } from './personActions'
import { alike, readable, wayKey, wordsOf } from './peopleMerge'
import { personKey, waysOf } from './persons'
import { datesOf } from './touch'
import type { Person, PersonWay } from './types'

export interface ContactChange {
  field: PersonWay['kind'] | 'name' | 'nickname' | 'birthday' | 'about' | 'remember'
  /** The label of a way to reach them. */
  label: string
  /** What it takes the place of, '' for what is added. */
  from: string
  to: string
}

export interface ContactOf<P> {
  person: P
  /** Not known by a number or email, only by a name nobody else has: it may be another person. */
  byName: boolean
  changes: ContactChange[]
}

type Contact = Pick<PersonInput, 'name' | 'nickname' | 'ways' | 'about' | 'remember' | 'dates'>
type Saved = Pick<Person, 'name' | 'nickname' | 'ways' | 'about' | 'remember' | 'dates' | '_e2ee'>

const nameKey = (name: string) => wordsOf(name).sort().join(' ') || personKey(name)
const reach = (ways: readonly PersonWay[]) => ways.filter((w) => w.kind === 'phone' || w.kind === 'email').map(wayKey)

function group<T>(items: readonly T[], keys: (x: T) => string[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  items.forEach((x, i) => {
    for (const k of new Set(keys(x))) out.set(k, [...(out.get(k) ?? []), i])
  })
  return out
}

/** The saved person of each contact by their place in `people`, null for somebody new (D1). */
function whose(people: readonly Saved[], contacts: readonly Contact[]): ({ at: number; byName: boolean } | null)[] {
  const out: ({ at: number; byName: boolean } | null)[] = contacts.map(() => null)
  const taken = new Set<number>()
  const names = people.map((p) => nameKey(p.name))
  const byWay = group(people, (p) => reach(waysOf(p)))
  const sharing = (c: Contact) => [...new Set(reach(c.ways).flatMap((k) => byWay.get(k) ?? []))].sort((a, b) => a - b)
  const give = (i: number, at: number, byName: boolean) => { out[i] = { at, byName }; taken.add(at) }

  contacts.forEach((c, i) => {
    const at = sharing(c).find((x) => names[x] === nameKey(c.name))
    if (at !== undefined) give(i, at, false)
  })
  const byName = group(people.map((_, x) => x), (x) => (taken.has(x) ? [] : [names[x]]))
  const left = group(contacts.map((_, i) => i), (i) => (out[i] ? [] : [nameKey(contacts[i].name)]))
  for (const [name, [i, another]] of left) {
    const same = byName.get(name)
    if (name && another === undefined && same?.length === 1) give(i, same[0], true)
  }
  contacts.forEach((c, i) => {
    if (out[i]) return
    const words = wordsOf(c.name)
    const fit = sharing(c).filter((x) => words.length > 0 && (alike(wordsOf(people[x].name), words) || isNickname(people[x], c.name)))
    if (fit.length === 1 && !taken.has(fit[0])) give(i, fit[0], false)
  })
  return out
}

const isNickname = (p: Saved, name: string) => !!p.nickname && nameKey(p.nickname) === nameKey(name)

/** What the contact says that the person does not; `known` are the ways of all their contacts. */
function changesOf(p: Saved, c: Contact, known: ReadonlySet<string>): ContactChange[] {
  if (!readable(p as Person)) return []
  const out: ContactChange[] = []
  const say = (field: ContactChange['field'], from: string, to: string, label = '') => out.push({ field, label, from, to })
  if (c.name !== p.name && !isNickname(p, c.name)) say('name', p.name, c.name)
  if (c.nickname && c.nickname !== (p.nickname ?? '')) say('nickname', p.nickname ?? '', c.nickname)

  const mine = waysOf(p)
  const seen = new Set(mine.map(wayKey))
  const fresh = cleanWays(c.ways).filter((w) => !seen.has(wayKey(w)) && !!seen.add(wayKey(w)))
  const kind = (w: PersonWay) => `${w.kind}:${personKey(w.label)}`
  const gone = mine.filter((w) => !known.has(wayKey(w)))
  let room = MAX_WAYS - mine.length
  for (const w of fresh) {
    const before = gone.filter((x) => kind(x) === kind(w))
    const from = before.length === 1 && fresh.filter((x) => kind(x) === kind(w)).length === 1 ? before[0].value : ''
    if (from || room-- > 0) say(w.kind, from, w.value, w.label)
  }

  const born = c.dates?.find((d) => d.kind === 'birthday')?.date
  const had = datesOf(p).find((d) => d.kind === 'birthday')?.date ?? ''
  if (born && born !== had && !(born.startsWith('--') && had.endsWith(born.slice(1)))) say('birthday', had, born)

  const about = p.about ?? ''
  if (c.about && !about.includes(c.about)) say('about', about.includes('\n') ? '' : about, c.about)
  if (c.remember && !p.remember) say('remember', '', c.remember)
  return out
}

/** Each contact's saved person with what changed, null for somebody new. */
export function contactsHere<P extends Saved>(people: readonly P[], contacts: readonly Contact[]): (ContactOf<P> | null)[] {
  const at = whose(people, contacts)
  const known = new Map<number, Set<string>>()
  at.forEach((m, i) => {
    if (m) known.set(m.at, new Set([...(known.get(m.at) ?? []), ...cleanWays(contacts[i].ways).map(wayKey)]))
  })
  return at.map((m, i) => m && { person: people[m.at], byName: m.byName, changes: changesOf(people[m.at], contacts[i], known.get(m.at)!) })
}

/** The person's fields once the changes are taken over. */
export function withChanges(p: Saved, changes: readonly ContactChange[]): Pick<PersonInput, 'name' | 'nickname' | 'ways' | 'about' | 'remember' | 'dates'> {
  const out = { name: p.name, nickname: p.nickname ?? '', ways: [...waysOf(p)], about: p.about ?? '', remember: p.remember ?? '', dates: datesOf(p) }
  for (const { field, label, from, to } of changes) {
    if (field === 'name' || field === 'nickname' || field === 'remember') out[field] = to
    else if (field === 'about') out.about = from || !out.about ? to : [...`${out.about}\n\n${to}`].slice(0, MAX_TEXT).join('')
    else if (field === 'birthday') out.dates = [{ kind: 'birthday', label: '', date: to }, ...out.dates.filter((d) => d.kind !== 'birthday')]
    else {
      const i = from ? out.ways.findIndex((w) => w.kind === field && w.value === from) : -1
      out.ways.splice(i < 0 ? out.ways.length : i, i < 0 ? 0 : 1, { kind: field, label, value: to })
    }
  }
  return out
}
