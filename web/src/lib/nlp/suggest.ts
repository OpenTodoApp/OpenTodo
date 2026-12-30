// Suggestions for `#project` and `@label` while typing (OpenSpec change
// smart-title-tokens, design D1 and D2): which token the caret is in, the projects or
// labels that match it on any word of their name, and the token that picking one
// inserts, which the parser resolves to exactly that item. Pure. A lone `p` after a
// space lists the four priority levels (priority-names D4): the names teach the
// tokens, and only the numeric token is ever inserted or parsed. A whole `p1` is
// already a chip, so Enter saves the task instead of picking a suggestion.
import { foldName, matchEnergy, matchMember, matchPerson, matchProject, memberQuery, type MemberRef, type PersonRef, type ProjectRef } from './attributes'
import { findLabel, type LabelRef } from './quickadd'

/** The `#`, `@`, `~`, `&` or `p` token the caret is in, with the text typed after the symbol. */
export interface TokenAtCaret { kind: 'project' | 'label' | 'energy' | 'priority' | 'member'; start: number; end: number; query: string }

/**
 * The token at the caret, or null (no symbol at the word's start, or inside double
 * quotes). A `~` token counts only with `energy` (task-energy D3, D4), an `&` token
 * only with `members`: someone to assign (quick-add-assignee D5).
 */
export function tokenAtCaret(value: string, caret: number, opts: { energy?: boolean; members?: boolean } = {}): TokenAtCaret | null {
  if (caret < 1 || caret > value.length) return null
  let start = caret
  while (start > 0 && !/\s/.test(value[start - 1])) start--
  const sym = value[start]
  let end = caret
  while (end < value.length && !/\s/.test(value[end])) end++
  const priority = start > 0 && /^p$/i.test(value.slice(start, end))
  if (sym !== '#' && sym !== '@' && !(sym === '~' && opts.energy) && !(sym === '&' && opts.members) && !priority) return null
  // An odd number of quotes before the token: it is quoted text.
  if ((value.slice(0, start).match(/"/g)?.length ?? 0) % 2 === 1) return null
  if (priority) return { kind: 'priority', start, end, query: value.slice(start + 1, caret) }
  return { kind: sym === '#' ? 'project' : sym === '@' ? 'label' : sym === '&' ? 'member' : 'energy', start, end, query: value.slice(start + 1, caret) }
}

/**
 * The energy levels a `~` query starts (task-energy D4), in menu order; none for anything else (`~6`).
 * The own level (own-energy-level D3) is listed once it has a name, by that name, and inserts it
 * unless it would read as another level.
 */
export function energySuggestions(query: string, own = ''): { level: 'deep' | 'medium' | 'low' | 'minimal'; token: string }[] {
  const q = query.toLowerCase()
  const out: ReturnType<typeof energySuggestions> = (['deep', 'medium', 'low'] as const).filter((e) => e.startsWith(q)).map((level) => ({ level, token: `~${level}` }))
  const name = foldName(own)
  if (own && ('minimal'.startsWith(q) || (foldName(query) && name.startsWith(foldName(query))))) {
    out.push({ level: 'minimal', token: matchEnergy(`~${name}`, own) === 'minimal' ? `~${name}` : '~minimal' })
  }
  return out
}

/** The four priority levels a lone `p` suggests (priority-names D4), in order, each with the token picking it inserts. */
export const PRIORITY_SUGGESTIONS = ([1, 2, 3, 4] as const).map((level) => ({ level, token: `p${level}` }))

/** A project to suggest: its path of ancestor names, and the token picking it inserts. */
export interface ProjectSuggestion { project: ProjectRef; path: string[]; token: string }
export interface LabelSuggestion { label: LabelRef; token: string }

const MAX = 8

/** 0 for an exact match, 1 for a name prefix, 2 for a word prefix, 3 for an ancestor's, -1 for none. */
function rank(name: string, ancestors: string[], q: string): number {
  if (!q) return 2
  const folded = foldName(name)
  if (folded === q) return 0
  if (folded.startsWith(q)) return 1
  if (name.split(/[\s_-]+/).some((w) => foldName(w).startsWith(q))) return 2
  if (ancestors.some((a) => foldName(a).startsWith(q))) return 3
  return -1
}

function pathOf(p: ProjectRef, byId: Map<string, ProjectRef>): ProjectRef[] {
  const out: ProjectRef[] = []
  const seen = new Set([p.id])
  let cur = p.parent_id ? byId.get(p.parent_id) : undefined
  while (cur && !seen.has(cur.id)) { out.unshift(cur); seen.add(cur.id); cur = cur.parent_id ? byId.get(cur.parent_id) : undefined }
  return out
}

/** The token for a project: its name without spaces, or `#Parent/Child` when that alone would pick another. */
export function projectToken(p: ProjectRef, projects: readonly ProjectRef[]): string {
  const plain = `#${p.name.replace(/\s+/g, '')}`
  const live = projects.filter((x) => !x.archived && !x.deleted_at)
  // A name shared with another project always gets its path, so the pick does not hang on a tie-break.
  const shared = live.some((x) => x.id !== p.id && foldName(x.name) === foldName(p.name))
  if (!shared && matchProject(plain, projects)?.id === p.id) return plain
  const byId = new Map(live.map((x) => [x.id, x]))
  return `#${[...pathOf(p, byId), p].map((x) => x.name.replace(/\s+/g, '')).join('/')}`
}

/** Projects matching `query`, best first: exact, name prefix, any word, an ancestor's name. */
export function projectSuggestions(query: string, projects: readonly ProjectRef[]): ProjectSuggestion[] {
  const q = foldName(query)
  const live = projects.filter((p) => !p.archived && !p.deleted_at)
  const byId = new Map(live.map((p) => [p.id, p]))
  return live
    .map((p) => { const path = pathOf(p, byId); return { p, path, r: rank(p.name, path.map((a) => a.name), q) } })
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.path.length - b.path.length || a.p.name.localeCompare(b.p.name) || (a.p.id < b.p.id ? -1 : 1))
    .slice(0, MAX)
    .map(({ p, path }) => ({ project: p, path: path.map((a) => a.name), token: projectToken(p, projects) }))
}

/** The token for a label: its name with spaces as dashes, which `findLabel` folds back. */
export function labelToken(l: LabelRef): string {
  return `@${l.name.trim().replace(/\s+/g, '-')}`
}

/** Labels matching `query`, best first. */
export function labelSuggestions(query: string, labels: readonly LabelRef[]): LabelSuggestion[] {
  const q = foldName(query)
  return labels
    .filter((l) => !l.deleted_at)
    .map((l) => ({ l, r: rank(l.name, [], q) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.l.name.localeCompare(b.l.name))
    .slice(0, MAX)
    .map(({ l }) => ({ label: l, token: labelToken(l) }))
}

/**
 * The token for a member (quick-add-assignee D5): the first name when it names only
 * them among `members` (one project's), else the whole name, else the email's name,
 * without spaces; null when none of them does (two people with the same name and no email).
 */
export function memberToken(m: MemberRef, members: readonly MemberRef[]): string | null {
  const name = m.name.trim()
  const email = m.email ?? ''
  const tries = [name.split(/\s+/)[0], name.replace(/\s+/g, ''), email.slice(0, Math.max(0, email.indexOf('@')))]
  for (const word of tries) {
    const token = `&${word}`
    const hit = word ? matchMember(memberQuery(token), m.projectId, members) : null
    if (hit && 'member' in hit && hit.member.id === m.id) return token
  }
  return null
}

/** One project's members matching `query`, best first, each with the token picking them inserts. */
export function memberSuggestions(query: string, members: readonly MemberRef[]): { member: MemberRef; token: string }[] {
  const q = foldName(query)
  return members
    .map((m) => ({ m, r: Math.min(...[m.name, m.email?.split('@')[0] ?? ''].filter(Boolean).map((n) => rank(n, [], q)).map((r) => (r < 0 ? 9 : r))), token: memberToken(m, members) }))
    .filter((x): x is { m: MemberRef; r: number; token: string } => x.r < 9 && x.token !== null)
    .sort((a, b) => a.r - b.r || a.m.name.localeCompare(b.m.name))
    .slice(0, MAX)
    .map(({ m, token }) => ({ member: m, token }))
}

/**
 * The `&` token that names this person of People (people-in-quick-add D3): their first name,
 * else the whole name, else the nickname, without spaces; null when none names only them,
 * or when a member of the line's project answers to it first.
 */
export function personToken(p: PersonRef, persons: readonly PersonRef[], members: readonly MemberRef[] = []): string | null {
  const name = p.name.trim()
  for (const word of [name.split(/\s+/)[0], name.replace(/\s+/g, ''), (p.nickname ?? '').replace(/\s+/g, '')]) {
    const token = `&${word}`
    const q = word ? memberQuery(token) : null
    const member = q && members.length ? matchMember(q, members[0].projectId, members) : null
    if (!q || (member && !('reason' in member && member.reason === 'none'))) continue
    const hit = matchPerson(q, persons)
    if (hit && 'person' in hit && hit.person.id === p.id) return token
  }
  return null
}

/** The people of People matching `query`, after the members, each with the token picking them inserts. */
export function personSuggestions(query: string, persons: readonly PersonRef[], members: readonly MemberRef[] = []): { person: PersonRef; token: string }[] {
  const q = foldName(query)
  return persons
    .map((p) => ({ p, r: Math.min(...[p.name, p.nickname ?? ''].filter(Boolean).map((n) => rank(n, [], q)).map((r) => (r < 0 ? 9 : r))), token: personToken(p, persons, members) }))
    .filter((x): x is { p: PersonRef; r: number; token: string } => x.r < 9 && x.token !== null)
    .sort((a, b) => a.r - b.r || a.p.name.localeCompare(b.p.name))
    .slice(0, MAX)
    .map(({ p, token }) => ({ person: p, token }))
}

/** Whether the typed name is exactly an existing item (so no Create entry is offered). */
export function hasExact(kind: 'project' | 'label', query: string, projects: readonly ProjectRef[], labels: readonly LabelRef[]): boolean {
  if (!query.trim()) return true
  if (kind === 'label') return !!findLabel(query, labels)
  const q = foldName(query)
  return projects.some((p) => !p.archived && !p.deleted_at && foldName(p.name) === q)
}

/** Replaces the token with `token` and a space; returns the new value and the caret after it. */
export function insertToken(value: string, at: TokenAtCaret, token: string): { value: string; caret: number } {
  const after = value.slice(at.end).replace(/^\s*/, '')
  const next = `${value.slice(0, at.start)}${token} ${after}`
  return { value: next, caret: at.start + token.length + 1 }
}
