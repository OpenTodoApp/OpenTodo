// Two saved people who are one (OpenSpec change people-merge): who may be the same (D1), and
// what the one kept holds afterwards (D2). The twin of internal/persons/merge.go: both read
// persons.vectors.json. Nothing merges alone.
import { detailsOf, livePeople, waysOf } from './persons'
import { datesOf } from './touch'
import type { Person, PersonDate, PersonDetail, PersonWay } from './types'

/** Limits of a merged person, those of one saved by hand (personActions.ts, internal/sync/persons.go). */
const MOST = { ways: 30, dates: 20, details: 30, text: 10_000, ids: 50, card: 32_000 }
/** An address or number on more people than this is a shared one. */
const SHARED = 4
/** How many pairs are looked for: a list of one name repeated would otherwise be every person with every other. */
const MAX_PAIRS = 500

/** The words of a name without case, accents and punctuation. */
export const wordsOf = (name: string): string[] => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** A phone's last nine digits, so that a number with and without its prefix is one; '' for what is too short. */
function phoneKey(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits.length < 7 ? '' : digits.slice(-9)
}

/** A way to reach somebody as it is compared: a number whatever its prefix. */
export const wayKey = (w: PersonWay): string => `${w.kind}:${(w.kind === 'phone' && phoneKey(w.value)) || w.value.trim().toLowerCase()}`

/** Whether two words are one with a letter typed wrong, missing or too many. */
function nearly(a: string, b: string): boolean {
  if (a.length > b.length) [a, b] = [b, a]
  if (a.length < 4 || b.length - a.length > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1) : a.slice(i) === b.slice(i + 1)
}

/** Whether two names may be one person's when they also share a number. */
export const alike = (a: string[], b: string[]): boolean => a[0] === b[0] || a.every((w) => b.includes(w)) || b.every((w) => a.includes(w))

/** Whether this device reads the person whole: what it cannot read it neither compares nor merges. */
export const readable = (p: Person): boolean => !Object.keys(p._e2ee?.raw ?? {}).length

/** The pairs that may be one person, by name; the one saved first comes first in a pair (D1). */
export function maybeSame(rows: readonly Person[]): [Person, Person][] {
  const people = livePeople(rows).filter((p) => !p.archived && readable(p))
  const names = new Map(people.map((p) => [p.id, wordsOf(p.name)]))
  const at = new Map(people.map((p, i) => [p.id, i]))
  const groups = new Map<string, Person[]>()
  const put = (key: string, p: Person) => {
    const list = groups.get(key)
    if (!list) groups.set(key, [p])
    else if (!list.includes(p)) list.push(p)
  }
  for (const p of people) {
    const name = names.get(p.id)!
    if (!name.length) continue
    put(`name:${[...name].sort().join(' ')}`, p)
    const nick = wordsOf(p.nickname ?? '').sort().join(' ')
    if (nick) put(`name:${nick}`, p)
    if (name.length > 1) put(`first:${name[0]}`, p)
    for (const w of waysOf(p)) if (w.kind === 'email' || (w.kind === 'phone' && phoneKey(w.value))) put(wayKey(w), p)
  }
  const pairs = new Map<string, [Person, Person]>()
  for (const [key, list] of groups) {
    const kind = key.slice(0, key.indexOf(':'))
    if (kind !== 'name' && kind !== 'first' && list.length > SHARED) continue
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && pairs.size < MAX_PAIRS; j++) {
      const [a, b] = [list[i], list[j]]
      const [x, y] = [names.get(a.id)!, names.get(b.id)!]
      if (kind === 'first' && !(x.length === y.length && x.slice(0, -1).join(' ') === y.slice(0, -1).join(' ') && nearly(x.at(-1)!, y.at(-1)!))) continue
      if (kind === 'phone' && !alike(x, y)) continue
      if (a.distinct_ids?.includes(b.id) || b.distinct_ids?.includes(a.id)) continue
      const older = (a.created_at ?? 0) - (b.created_at ?? 0) || (a.id < b.id ? -1 : 1)
      pairs.set(`${a.id} ${b.id}`, older < 0 ? [a, b] : [b, a])
    }
  }
  const first = (pair: [Person, Person]) => Math.min(...pair.map((p) => at.get(p.id)!))
  const second = (pair: [Person, Person]) => Math.max(...pair.map((p) => at.get(p.id)!))
  return [...pairs.values()].sort((p, q) => first(p) - first(q) || second(p) - second(q))
}

const later = (a?: string | null, b?: string | null): string | null => ((a ?? '') > (b ?? '') ? a : b) || null
const both = (a: string, b: string): string => (!b || a.includes(b) ? a : a ? `${a}\n\n${b}` : b)
const same = (a: string, b: string): boolean => wordsOf(a).join(' ') === wordsOf(b).join(' ')
function unique<T>(list: readonly T[], key: (x: T) => string): T[] {
  const seen = new Set<string>()
  return list.filter((x) => !seen.has(key(x)) && !!seen.add(key(x)))
}

/** The days of both. One birthday stays: the same day with its year, else the kept person's, and the other is returned. */
function mergeDates(a: readonly PersonDate[], b: readonly PersonDate[]): { dates: PersonDate[]; other: string } {
  const mine = a.find((d) => d.kind === 'birthday')
  const theirs = b.find((d) => d.kind === 'birthday')
  const sameDay = !!mine && !!theirs && mine.date.slice(-5) === theirs.date.slice(-5)
  const born = sameDay && mine.date.startsWith('--') ? theirs : mine ?? theirs
  const rest = unique([...a, ...b].filter((d) => d.kind !== 'birthday'), (d) => `${d.label.toLowerCase()}:${d.date}`)
  const lost = mine && theirs && (!sameDay || (!mine.date.startsWith('--') && !theirs.date.startsWith('--') && mine.date !== theirs.date))
  return { dates: born ? [born, ...rest] : rest, other: lost ? theirs.date : '' }
}

interface Card { name: string; uid: string; lines: string[] }
function cardOf(text: string): Card {
  try {
    const c = JSON.parse(text) as Partial<Card>
    return { name: String(c.name ?? ''), uid: String(c.uid ?? ''), lines: Array.isArray(c.lines) ? c.lines.map(String) : [] }
  } catch {
    return { name: '', uid: '', lines: [] }
  }
}

/** The kept person's contacts card with the lines of both that fit; the other's groups get a letter, so no label moves (card.go). */
function mergeCards(keep = '', other = ''): string {
  const from = cardOf(other).lines
  if (!from.length) return keep
  const { name, uid, lines } = cardOf(keep)
  const all = unique([...lines, ...from.map((l) => (/^[^.:;]+\./.test(l) ? `m${l}` : l))], String)
  const text = () => JSON.stringify({ name, uid, lines: all })
  while (all.length && new TextEncoder().encode(text()).length > MOST.card) all.pop()
  return text()
}

export interface MergedPerson {
  nickname: string
  ways: PersonWay[]
  about: string
  remember: string
  gifts: string
  dates: PersonDate[]
  details: PersonDetail[]
  lives_in: string
  timezone: string
  circle_ids: string[]
  heard_on: string | null
  quiet_until: string | null
  every: number | null
  pinned: boolean
  archived: boolean
  died_on: string
  card: string
  photo: string
  cover: string
  private: boolean
  merged_ids: string[]
  distinct_ids: string[]
}

/**
 * What `keep` holds once `other` is part of it (D2): nothing of either is lost. What has no
 * second place, such as another name or town, is a line of To remember. Null when the two
 * together are more than one person holds.
 */
export function mergedPerson(keep: Person, other: Person): MergedPerson | null {
  const nickname = keep.nickname || other.nickname || (same(keep.name, other.name) ? '' : other.name)
  const lives_in = keep.lives_in || other.lives_in || ''
  const { dates, other: day } = mergeDates(datesOf(keep), datesOf(other))
  const known = [keep.name, nickname, lives_in]
  const left = [other.name, other.nickname ?? '', other.lives_in ?? '', day].filter((s, i, all) => s && !known.some((k) => same(k, s)) && all.indexOf(s) === i)
  const out: MergedPerson = {
    nickname, lives_in, dates,
    ways: unique([...waysOf(keep), ...waysOf(other)], wayKey),
    about: both(keep.about ?? '', other.about ?? ''),
    remember: both(both(keep.remember ?? '', other.remember ?? ''), left.join(' · ')),
    gifts: both(keep.gifts ?? '', other.gifts ?? ''),
    details: unique([...detailsOf(keep), ...detailsOf(other)], (d) => `${d.label}\n${d.value}`.toLowerCase()),
    timezone: keep.timezone || (same(lives_in, other.lives_in ?? '') ? other.timezone ?? '' : ''),
    circle_ids: unique([...(keep.circle_ids ?? []), ...(other.circle_ids ?? [])], String),
    heard_on: later(keep.heard_on, other.heard_on), quiet_until: later(keep.quiet_until, other.quiet_until), every: keep.every ?? other.every ?? null,
    pinned: !!(keep.pinned || other.pinned), archived: !!(keep.archived && other.archived), died_on: keep.died_on || other.died_on || '', card: mergeCards(keep.card, other.card), photo: keep.photo || other.photo || '', cover: keep.cover || other.cover || '', private: !!(keep.private || other.private),
    merged_ids: unique([...(keep.merged_ids ?? []), other.id, ...(other.merged_ids ?? [])], String),
    distinct_ids: unique([...(keep.distinct_ids ?? []), ...(other.distinct_ids ?? [])], String).filter((id) => id !== keep.id && id !== other.id).slice(-MOST.ids),
  }
  const full = out.ways.length > MOST.ways || out.dates.length > MOST.dates || out.details.length > MOST.details || out.merged_ids.length > MOST.ids || out.circle_ids.length > MOST.ids
    || [out.about, out.remember, out.gifts].some((s) => [...s].length > MOST.text)
  return full ? null : out
}
