// Billable tasks and billing text (OpenSpec change billable-tasks). A task is
// billable by its own flag or its project's (design D2); the Billing switch
// (`user_prefs.billing`) only decides whether the interface offers billing
// (D3). Snippets are the person's reusable lines (D6); suggestions read the
// snippets and the billing texts the device holds (D5).
import { db } from './db'
import { mutate, updateProject } from './ops'
import type { Project, Task, UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

/** Text for comparison: no case, no accents. */
function foldSearch(s: string): string {
  return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
}

/** Limits the clients keep (design D1); the server checks the kind only. */
export const MAX_BILLING_TEXT = 5000
export const MAX_SNIPPETS = 100
export const MAX_SNIPPET_CHARS = 200
/** Lines of other billing texts collected for suggestions (design, Risks). */
const MAX_HISTORY_LINES = 500
/** Suggestions shown at once (D5). */
export const MAX_SUGGESTIONS = 5

/** Whether the person has Billing on; '' and unknown values read as off. */
export function billingOn(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.billing === 'on'
}

/** Turns Billing on or off for the account: one synced op, offline included. */
export function setBilling(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { billing: on ? 'on' : 'off' })
}

/** Whether the task is billable: its own flag, or its project's (D2). */
export function isBillable(task: Pick<Task, 'billable'>, project: Pick<Project, 'billable'> | null | undefined): boolean {
  return task.billable === true || project?.billable === true
}

/** Sets a task's own billable flag: one op, undoable like any edit. */
export function setTaskBillable(taskId: string, on: boolean): Promise<void> {
  return mutate('task', taskId, { billable: on })
}

/** Writes a task's billing text, cut to the limit. */
export function setBillingText(taskId: string, text: string): Promise<void> {
  return mutate('task', taskId, { billing_text: text.slice(0, MAX_BILLING_TEXT) })
}

/** Sets a project's billable flag (the project menu's Billable tasks). */
export function setProjectBillable(projectId: string, on: boolean): Promise<void> {
  return updateProject(projectId, { billable: on })
}

/** A text's lines, trimmed, without blank ones. */
function linesOf(text: string | null | undefined): string[] {
  return (text ?? '').split('\n').map((l) => l.trim()).filter((l) => l !== '')
}

/** The person's snippets: one per line, blanks and duplicates dropped, within the limits. */
export function parseSnippets(text: string | null | undefined): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of linesOf(text)) {
    const s = line.slice(0, MAX_SNIPPET_CHARS)
    const key = foldSearch(s)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(s)
    if (out.length === MAX_SNIPPETS) break
  }
  return out
}

/** The snippets of the person's preferences. */
export function snippetsOf(row: Partial<UserPrefs> | null | undefined): string[] {
  return parseSnippets(row?.billing_snippets)
}

/** Writes the snippets as typed, normalised (D6); one op. */
export function setSnippets(text: string): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { billing_snippets: parseSnippets(text).join('\n') })
}

/**
 * The text with the chosen snippets appended, one line each, in the snippet
 * list's order, skipping a line the text already holds (Add snippets, D4).
 */
export function appendSnippets(text: string, chosen: readonly string[], order: readonly string[]): string {
  const have = new Set(linesOf(text).map(foldSearch))
  const rank = new Map(order.map((s, i) => [s, i]))
  const add = [...chosen].sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity))
    .filter((s) => {
      const key = foldSearch(s)
      if (have.has(key)) return false
      have.add(key)
      return true
    })
  if (add.length === 0) return text
  const base = text.replace(/\s+$/, '')
  return (base ? `${base}\n` : '') + add.join('\n')
}

/** Lines used in other billing texts, most used first (ties by first seen), for suggestions. */
export function historyLines(tasks: readonly (Pick<Task, 'id' | 'billing_text'> & { deleted_at?: number | null })[], exceptId?: string): string[] {
  const counts = new Map<string, { line: string; n: number; first: number }>()
  let i = 0
  for (const t of tasks) {
    if (t.id === exceptId || t.deleted_at || !t.billing_text) continue
    for (const line of linesOf(t.billing_text)) {
      const key = foldSearch(line)
      const hit = counts.get(key)
      if (hit) hit.n++
      else counts.set(key, { line, n: 1, first: i++ })
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.first - b.first).slice(0, MAX_HISTORY_LINES).map((e) => e.line)
}

/** The history lines of every task the device holds but one, read now (the field's focus). */
export async function billingHistory(exceptId: string): Promise<string[]> {
  return historyLines(await db.tasks.toArray(), exceptId)
}

/** The line the caret is on: its text and where it starts and ends. */
export function currentLine(text: string, caret: number): { start: number; end: number; text: string } {
  const start = text.lastIndexOf('\n', caret - 1) + 1
  const nl = text.indexOf('\n', caret)
  const end = nl === -1 ? text.length : nl
  return { start, end, text: text.slice(start, end) }
}

/**
 * Up to five lines containing the typed text, ignoring case and accents:
 * snippets first, then history, without duplicates and without the line itself (D5).
 */
export function suggest(typed: string, snippets: readonly string[], history: readonly string[]): string[] {
  const q = foldSearch(typed.trim())
  if (q.length < 2) return []
  const seen = new Set<string>([q])
  const out: string[] = []
  for (const line of [...snippets, ...history]) {
    const key = foldSearch(line)
    if (seen.has(key) || !key.includes(q)) continue
    seen.add(key)
    out.push(line)
    if (out.length === MAX_SUGGESTIONS) break
  }
  return out
}

/** The text with the line at the caret replaced by `line`, and the caret after it. */
export function replaceLine(text: string, caret: number, line: string): { text: string; caret: number } {
  const cur = currentLine(text, caret)
  return { text: text.slice(0, cur.start) + line + text.slice(cur.end), caret: cur.start + line.length }
}
