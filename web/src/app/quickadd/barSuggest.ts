// Suggestions over the add bar at the bottom (OpenSpec change bottom-bar, design D4).
// Pure and on the device: the line's words are compared with the open tasks this device
// holds, and the words for "with" and "waiting for" come from the table below, one entry
// per language the quick add parser knows. Nothing here is applied on its own: the bar
// shows these as pills, and a click or Tab takes one.
import { foldName, type PersonRef, type ProjectRef } from '../../lib/nlp/attributes'
import { normalize } from '../../lib/nlp/vocab'
import type { LabelRef } from '../../lib/nlp/quickadd'
import { labelToken, projectToken } from '../../lib/nlp/suggest'
import { WAITING_NAME_MAX } from '../../lib/people'

/** The words that bring someone along, and those for waiting on someone, by language (bottom-bar D4). */
export const BAR_WORDS: Record<string, { with: string[]; waiting: string[] }> = {
  en: { with: ['with'], waiting: ['waiting for', 'waiting on', 'wait for'] },
  it: { with: ['con', 'insieme a'], waiting: ['in attesa di', 'aspettare', 'aspetto'] },
  de: { with: ['mit'], waiting: ['warte auf', 'warten auf'] },
  fr: { with: ['avec'], waiting: ['en attente de', 'attendre', 'attends'] },
  es: { with: ['con'], waiting: ['esperando a', 'esperar a', 'espero a'] },
  pt: { with: ['com'], waiting: ['esperando por', 'aguardando', 'aguardo'] },
  nl: { with: ['met'], waiting: ['wachten op', 'wacht op'] },
  ca: { with: ['amb'], waiting: ['esperant', 'espero'] },
  sv: { with: ['med'], waiting: ['väntar på', 'vänta på'] },
  da: { with: ['med'], waiting: ['venter på', 'vent på'] },
  pl: { with: ['ze', 'z'], waiting: ['czekać na', 'czekam na'] },
  ru: { with: ['со', 'с'], waiting: ['ждать', 'жду'] },
  uk: { with: ['із', 'з'], waiting: ['чекати на', 'чекаю на', 'чекаю'] },
  lv: { with: ['ar'], waiting: ['gaidīt', 'gaidu'] },
  tr: { with: ['ile'], waiting: ['bekliyorum'] },
}

/** Short words that say nothing about where a task belongs, in the parser's languages. */
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'about', 'this', 'that', 'into', 'per', 'con', 'una', 'uno', 'del', 'della', 'dei', 'les', 'des', 'une', 'und', 'der', 'die', 'das', 'ein', 'eine', 'para', 'por', 'com', 'que', 'het', 'een', 'van'])

/** At most this many pills over the bar. */
export const MAX_BAR_SUGGESTIONS = 3

export interface BarTask {
  title: string
  project_id: string | null
  labels: readonly string[]
  due?: { date: string } | null
}

export type BarSuggestion =
  | { kind: 'project' | 'label' | 'day'; key: string; label: string; token: string }
  | { kind: 'with' | 'waiting'; key: string; label: string; person: PersonRef | null; name: string }

export interface BarContext {
  tasks: readonly BarTask[]
  projects: readonly (ProjectRef & { name: string })[]
  labels: readonly LabelRef[]
  persons: readonly PersonRef[]
  /** The app's language (its primary subtag). */
  language: string
  /** What the line already sets: no suggestion for those. */
  has: { project: boolean; labels: readonly string[]; due: boolean }
  /** The weekday names the parser reads, Monday first (the app language's when its vocabulary is loaded). */
  weekdays: readonly string[]
  /** Today's weekday, Monday 0, and the word for today: a day that is today's weekday is offered as today. */
  today?: { weekday: number; word: string }
  /** People already taken as a pill: not offered again. */
  taken?: readonly string[]
}

/** The words of a line that can point at a project, label or day: at least three letters, no tokens, no stop words. */
export function lineWords(text: string): string[] {
  return normalize(text).split(/\s+/)
    .filter((w) => !/^[#@&~]/.test(w))
    .flatMap((w) => w.split(/[^\p{L}\p{N}]+/u))
    .filter((w) => w.length >= 3 && !STOP.has(w))
}

/** The one key with the highest weight, when it is at least `min` and no other key ties it. */
function best(tally: Map<string, { weight: number; tasks: number }>, min: number): string | null {
  const ranked = [...tally].sort((a, b) => b[1].weight - a[1].weight)
  const [top, next] = ranked
  if (!top || top[1].weight < min || top[1].tasks < 2) return null
  return next && next[1].weight === top[1].weight ? null : top[0]
}

/** "with Ma", "aspetto Marco": the person after the language's words, by name, first name or nickname. */
function peopleAfter(line: string, kind: 'with' | 'waiting', ctx: BarContext): BarSuggestion | null {
  const words = BAR_WORDS[ctx.language]?.[kind] ?? []
  const lower = line.toLocaleLowerCase()
  for (const phrase of words) {
    const re = new RegExp(`(?:^|[\\s,;:(])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+([\\p{L}][\\p{L}'’-]+)`, 'gu')
    for (const m of lower.matchAll(re)) {
      const start = (m.index ?? 0) + m[0].length - m[1].length
      const typed = line.slice(start, start + m[1].length)
      const q = foldName(typed)
      if (q.length < 2) continue
      const live = ctx.persons.filter((p) => !ctx.taken?.includes(p.id))
      const keys = (p: PersonRef) => [p.name, p.name.split(/\s+/)[0], p.nickname ?? ''].map(foldName).filter(Boolean)
      const person = live.find((p) => keys(p).includes(q)) ?? live.find((p) => keys(p).some((k) => k.startsWith(q))) ?? null
      // Waiting on someone outside the app needs a capitalised name of three letters or more.
      if (!person && (kind === 'with' || typed.length < 3 || typed[0] === typed[0].toLocaleLowerCase())) continue
      const name = (person?.name ?? typed).slice(0, WAITING_NAME_MAX)
      return { kind, key: `${kind}:${person?.id ?? foldName(typed)}`, label: name, person, name }
    }
  }
  return null
}

/** What the bar offers for `line`, best first, at most MAX_BAR_SUGGESTIONS. */
export function barSuggestions(line: string, ctx: BarContext): BarSuggestion[] {
  const out: BarSuggestion[] = []
  const waiting = peopleAfter(line, 'waiting', ctx)
  if (waiting) out.push(waiting)
  const withPerson = peopleAfter(line, 'with', ctx)
  if (withPerson && withPerson.key.slice(5) !== waiting?.key.slice(8)) out.push(withPerson)
  const words = new Set(lineWords(line))
  if (words.size) {
    const projects = new Map<string, { weight: number; tasks: number }>()
    const labels = new Map<string, { weight: number; tasks: number }>()
    const days = new Map<string, { weight: number; tasks: number }>()
    let dated = 0
    for (const task of ctx.tasks) {
      const shared = new Set(lineWords(task.title).filter((w) => words.has(w))).size
      if (!shared) continue
      const add = (m: Map<string, { weight: number; tasks: number }>, key: string) => { const v = m.get(key) ?? { weight: 0, tasks: 0 }; m.set(key, { weight: v.weight + shared, tasks: v.tasks + 1 }) }
      if (task.project_id) add(projects, task.project_id)
      for (const l of task.labels) add(labels, l)
      if (task.due?.date) { dated++; add(days, String((new Date(`${task.due.date}T12:00:00Z`).getUTCDay() + 6) % 7)) }
    }
    const project = ctx.has.project ? null : best(projects, 2)
    const p = project ? ctx.projects.find((x) => x.id === project && !x.archived && !x.deleted_at) : undefined
    if (p) out.push({ kind: 'project', key: `project:${p.id}`, label: p.name, token: projectToken(p, ctx.projects) })
    const labelId = best(new Map([...labels].filter(([id]) => !ctx.has.labels.includes(id))), 2)
    const l = labelId ? ctx.labels.find((x) => x.id === labelId && !x.deleted_at) : undefined
    if (l) out.push({ kind: 'label', key: `label:${l.id}`, label: l.name, token: labelToken(l) })
    const day = ctx.has.due ? null : best(days, 2)
    // A weekday only when most of the similar tasks with a date fall on it.
    if (day !== null && days.get(day)!.tasks * 2 > dated && ctx.weekdays[Number(day)]) {
      const name = ctx.today && ctx.today.weekday === Number(day) ? ctx.today.word : ctx.weekdays[Number(day)]
      out.push({ kind: 'day', key: `day:${day}`, label: name[0].toLocaleUpperCase() + name.slice(1), token: name })
    }
  }
  return out.slice(0, MAX_BAR_SUGGESTIONS)
}
