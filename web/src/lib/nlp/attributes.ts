// Language-independent attribute tokens: #project, @label, p1–p4 and durations.
import type { Priority } from '../types'
import { normalize } from './vocab'

/** The slice of a project the matcher needs; archived and deleted projects are ignored. */
export interface ProjectRef {
  id: string
  name: string
  archived?: boolean
  deleted_at?: number | null
  /** Parent project for nested projects; used only to break ties between equal names. */
  parent_id?: string | null
}

/** Upper bound for an estimate: one week, mirrors `MaxPositiveInt` on the server. */
export const MAX_ESTIMATE_MINUTES = 10080

/** Fold a project name or a #token for comparison: no case, diacritics or spaces. */
export function foldName(s: string): string {
  return normalize(s).replace(/[\s_-]+/g, '')
}

/**
 * Depth of a project in the visible tree: 0 at the top level. A parent that is
 * missing, archived or deleted ends the walk (the sidebar shows such a child at the
 * top level), and a parent cycle is cut, so this always terminates.
 */
function depthOf(p: ProjectRef, byId: Map<string, ProjectRef>): number {
  let depth = 0
  const seen = new Set([p.id])
  let cur = p
  while (cur.parent_id) {
    const parent = byId.get(cur.parent_id)
    if (!parent || seen.has(parent.id)) break
    seen.add(parent.id)
    depth++
    cur = parent
  }
  return depth
}

/**
 * Resolve a `#name` token against every live project, nested ones included: exact
 * (folded) match first, then a unique prefix. Several projects with exactly the same
 * name resolve to the shallowest one in the tree (then the smallest id), so
 * `#docs` means a top-level "Docs" over "Work › Docs". An ambiguous prefix, or no
 * match, returns null and the token stays in the title. The project list may arrive
 * in any order; the result is the same.
 */
export function matchProject(token: string, projects: readonly ProjectRef[]): ProjectRef | null {
  if (!token.startsWith('#') || token.length < 2) return null
  if (token.includes('/')) return matchProjectPath(token, projects)
  const want = foldName(token.slice(1))
  if (!want) return null
  const live = projects.filter((p) => !p.archived && !p.deleted_at)
  const exact = live.filter((p) => foldName(p.name) === want)
  if (exact.length === 1) return exact[0]
  if (exact.length > 1) {
    const byId = new Map(live.map((p) => [p.id, p]))
    const ranked = exact.map((p) => ({ p, depth: depthOf(p, byId) }))
    ranked.sort((a, b) => a.depth - b.depth || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0))
    return ranked[0].p
  }
  const prefix = live.filter((p) => foldName(p.name).startsWith(want))
  return prefix.length === 1 ? prefix[0] : null
}

/**
 * A `#Parent/Child` path (smart-title-tokens D2): every segment matches a project name
 * exactly (folded) and each is the parent of the next, so two projects with the same
 * name under different parents are told apart. No prefix matching; null otherwise.
 */
export function matchProjectPath(token: string, projects: readonly ProjectRef[]): ProjectRef | null {
  const parts = token.slice(1).split('/').map(foldName)
  if (parts.length < 2 || parts.some((x) => !x)) return null
  const live = projects.filter((p) => !p.archived && !p.deleted_at)
  const byId = new Map(live.map((p) => [p.id, p]))
  const fits = (p: ProjectRef): boolean => {
    let cur: ProjectRef | undefined = p
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!cur || foldName(cur.name) !== parts[i]) return false
      cur = i > 0 ? (cur.parent_id ? byId.get(cur.parent_id) : undefined) : cur
    }
    return true
  }
  const found = live.filter(fits)
  if (!found.length) return null
  found.sort((a, b) => depthOf(a, byId) - depthOf(b, byId) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return found[0]
}

/** A project's section, for a `#Project/Section` token (GitHub issue #3784). */
export interface SectionRef {
  id: string
  name: string
  project_id: string
  deleted_at?: number | null
  archived?: boolean
}

/**
 * `#Project/Section` when no project is named so: the path before the last "/" names a
 * project and the last part one of its sections, exactly (folded); null otherwise.
 */
export function matchSection(token: string, projects: readonly ProjectRef[], sections: readonly SectionRef[]): { project: ProjectRef; section: SectionRef } | null {
  const i = token.lastIndexOf('/')
  if (!sections.length || i < 2 || i === token.length - 1) return null
  const project = matchProject(token.slice(0, i), projects)
  const want = foldName(token.slice(i + 1))
  if (!project || !want) return null
  const found = sections.filter((x) => x.project_id === project.id && !x.deleted_at && !x.archived && foldName(x.name) === want)
  return found.length === 1 ? { project, section: found[0] } : null
}

/** Why a `#token` names no project: none starts with it, or several do (smart-title-tokens D4). */
export function projectMiss(token: string, projects: readonly ProjectRef[]): { reason: 'none' } | { reason: 'ambiguous'; count: number } | null {
  if (!token.startsWith('#') || token.length < 2 || matchProject(token, projects)) return null
  const want = foldName(token.slice(1).split('/').pop() ?? '')
  if (!want) return null
  const n = projects.filter((p) => !p.archived && !p.deleted_at && foldName(p.name).startsWith(want)).length
  return n > 1 && !token.includes('/') ? { reason: 'ambiguous', count: n } : { reason: 'none' }
}

/** `@name` → `name`, exactly as typed (trailing comma dropped); null otherwise. */
export function matchLabel(token: string): string | null {
  if (!token.startsWith('@') || token.length < 2) return null
  const name = token.slice(1).replace(/[,;]+$/, '')
  return name.length > 0 && !/\s/.test(name) ? name : null
}

/** `p1`–`p4` (any case) → priority. */
export function matchPriority(token: string): Priority | null {
  const m = /^p([1-4])$/i.exec(token.replace(/[,;]+$/, ''))
  return m ? (Number(m[1]) as Priority) : null
}

/**
 * `~deep`, `~medium`, `~low`, `~minimal` or any shorter prefix (`~d`, `~me`), any case, a
 * trailing comma dropped → the energy (task-energy D4), then the person's own name for
 * minimal, folded like a project's (own-energy-level D3); null otherwise, so `~6` stays text.
 */
export function matchEnergy(token: string, own = ''): 'deep' | 'medium' | 'low' | 'minimal' | null {
  const text = token.replace(/[,;]+$/, '').slice(1)
  if (token[0] !== '~' || !text) return null
  const w = text.toLowerCase()
  for (const e of ['deep', 'medium', 'low', 'minimal'] as const) if (e.startsWith(w)) return e
  const folded = foldName(text)
  return folded && foldName(own).startsWith(folded) ? 'minimal' : null
}

const SPENT_PART = '(\\d+(?:[.,]\\d+)?h(?:\\d{1,2}(?:m|min)?)?|\\d+(?:m|min|mins|minutes))'
const SPENT = new RegExp(`^${SPENT_PART}/${SPENT_PART}$`)

/** One part of a spent token in minutes, or null (both parts carry a unit). */
function spentPart(s: string): number | null {
  let m = /^(\d+(?:[.,]\d+)?)h(?:(\d{1,2})(?:m|min)?)?$/.exec(s)
  let v: number | null = null
  if (m) {
    const mins = m[2] ? Number(m[2]) : 0
    if (mins > 59) return null
    v = Math.round(Number(m[1].replace(',', '.')) * 60 + mins)
  } else if ((m = /^(\d+)(?:m|min|mins|minutes)$/.exec(s))) v = Number(m[1])
  return v !== null && v >= 1 && v <= MAX_ESTIMATE_MINUTES ? v : null
}

/**
 * Time already spent and an estimate, `<spent>/<estimate>` (OpenSpec time-tracking,
 * design D10): `30m/2h`, `1h/1h30`, `45min/2h`. Both parts need a unit, so a
 * day-month date such as `30/12` never matches, and there is no `+`. Mirrors
 * matchSpent in internal/quickadd.
 */
export function matchSpent(token: string): { spent: number; estimate: number } | null {
  const m = SPENT.exec(token.replace(/[,;]+$/, '').toLowerCase())
  if (!m) return null
  const spent = spentPart(m[1])
  const estimate = spentPart(m[2])
  return spent !== null && estimate !== null ? { spent, estimate } : null
}

/**
 * Durations. With a leading `+` any of `+30`, `+30m`, `+45min`, `+2h`, `+1.5h`,
 * `+1h30`, `+1h30m` is an estimate in minutes. Without the `+`, `45min` and `2h`
 * are accepted too, except that `2h` is left alone when `bareHourIsTime` is set
 * (an active language writes clock times as "15h"). Out-of-range values do not match.
 */
export function matchDuration(token: string, opts: { bareHourIsTime: boolean }): number | null {
  const t = token.replace(/[,;]+$/, '').toLowerCase()
  const plus = t.startsWith('+')
  const body = plus ? t.slice(1) : t
  if (!body) return null
  let minutes: number | null = null
  let m: RegExpExecArray | null
  if ((m = /^(\d+(?:[.,]\d+)?)h(?:(\d{1,2})(?:m|min)?)?$/.exec(body))) {
    // 2h, 1.5h, 1h30, 1h30m
    const hours = Number(m[1].replace(',', '.'))
    const mins = m[2] ? Number(m[2]) : 0
    if (mins > 59) return null
    if (!plus && (opts.bareHourIsTime || m[2] !== undefined)) return null
    minutes = Math.round(hours * 60 + mins)
  } else if ((m = /^(\d+)(m|min|mins|minutes)$/.exec(body))) {
    if (!plus && m[2] === 'm') return null // bare "30m" could be metres
    minutes = Number(m[1])
  } else if (plus && (m = /^(\d+)$/.exec(body))) {
    minutes = Number(m[1])
  }
  if (minutes === null || !Number.isInteger(minutes) || minutes < 1 || minutes > MAX_ESTIMATE_MINUTES) return null
  return minutes
}

/**
 * A person a task in a shared project may be assigned to (quick-add-assignee D2): the
 * caller lists the members of the projects the field offers, and only those, so a
 * name from another workspace can never match. Member in internal/quickadd.
 */
export interface MemberRef {
  projectId: string
  /** The account id. */
  id: string
  name: string
  email?: string
}

/** The folded name an `&name` token asks for (letters, digits and `. _ - '`, a trailing comma dropped), or null. */
export function memberQuery(token: string): string | null {
  if (!token.startsWith('&')) return null
  const name = token.slice(1).replace(/[,;]+$/, '')
  return /^[\p{L}\p{N}._'-]+$/u.test(name) ? foldName(name) : null
}

/** The folded names a member answers to: the whole name, its first word and the email's name. */
function memberKeys(m: MemberRef): string[] {
  const name = m.name.trim()
  const keys = [foldName(name)]
  const space = name.indexOf(' ')
  if (space >= 0) keys.push(foldName(name.slice(0, space)))
  const email = m.email ?? ''
  if (email.indexOf('@') > 0) keys.push(foldName(email.slice(0, email.indexOf('@'))))
  return keys.filter(Boolean)
}

/**
 * Someone the user keeps in People (people-in-quick-add D1): an `&name` that names no
 * member of the target project names one of them, and the new task is linked to them.
 * The caller lists only people who are neither archived nor dead and whose name it can read.
 */
export interface PersonRef {
  id: string
  name: string
  nickname?: string
}

/** The folded names a person answers to: the whole name, its first word and the nickname. */
function personKeys(p: PersonRef): string[] {
  const name = p.name.trim()
  const space = name.indexOf(' ')
  return [foldName(name), space >= 0 ? foldName(name.slice(0, space)) : '', foldName(p.nickname ?? '')].filter(Boolean)
}

/** What an `&name` token found in People: the person, or why it found none. */
export type PersonMatch = { person: PersonRef } | { reason: 'none' } | { reason: 'ambiguous'; count: number }

/** One person whose name, first name or nickname is the query, else the one whose keys start with it; null without a query or people. */
export function matchPerson(q: string | null, people: readonly PersonRef[] = []): PersonMatch | null {
  if (!q || !people.length) return null
  const exact = people.filter((p) => personKeys(p).includes(q))
  if (exact.length === 1) return { person: exact[0] }
  const prefix = people.filter((p) => personKeys(p).some((k) => k.startsWith(q)))
  if (!exact.length && prefix.length === 1) return { person: prefix[0] }
  const count = exact.length || prefix.length
  return count > 1 ? { reason: 'ambiguous', count } : { reason: 'none' }
}

/** What an `&name` token resolved to: the member, or why it named none (the preview says it). */
export type MemberMatch = { member: MemberRef } | { reason: 'none' } | { reason: 'ambiguous'; count: number }

/**
 * Resolve a folded `&name` query among the members of `projectId` (quick-add-assignee
 * D3): one member whose name, first name or email name is the query, else the one
 * member whose name or email name starts with it. Null when there is no query, no
 * target project or no member listed for it (a personal project): the token is text.
 */
export function matchMember(q: string | null, projectId: string | null | undefined, members: readonly MemberRef[] = []): MemberMatch | null {
  if (!q || !projectId) return null
  const pool = members.filter((m) => m.projectId === projectId && m.id)
  if (!pool.length) return null
  const exact = pool.filter((m) => memberKeys(m).includes(q))
  if (exact.length === 1) return { member: exact[0] }
  const prefix = pool.filter((m) => memberKeys(m).some((k) => k.startsWith(q)))
  if (!exact.length && prefix.length === 1) return { member: prefix[0] }
  const count = exact.length || prefix.length
  return count > 1 ? { reason: 'ambiguous', count } : { reason: 'none' }
}
