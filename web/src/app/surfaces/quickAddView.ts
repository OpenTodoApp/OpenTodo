// The `quick-add` view (native-quick-add D1): what the web phone sheet shows for a line,
// for the native sheet to draw. The same parse, the same chip words (SheetBar's), the same
// dashed date chips and the same tokens a tool starts, worded in the person's language; the
// native sheet only puts an option's text where it says. Pure: the host gives it the parse
// context and the person's projects and labels.
import type { ShellQuickAddChip, ShellQuickAddLine, ShellQuickAddOption, ShellQuickAddPreview, ShellQuickAddRange, ShellQuickAddTool } from '../../generated/bridge'
import { distinctChoices, quickChoices, type ResolvedDateTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { labelToken, projectToken, PRIORITY_SUGGESTIONS } from '../../lib/nlp/suggest'
import { parse, type Chip, type LabelRef, type ParseContext, type Span } from '../../lib/nlp'
import type { ParseResult } from '../../lib/nlp/parse'
import { duePhrase, withDue } from '../../lib/nlp/lineDue'
import { reminderWord, withReminder } from '../../lib/nlp/lineReminder'
import { priorityName } from '../../lib/priority'
import { CHIP_HUE, missText } from '../ParseChips'
import { HUES } from '../../ui'
import { FIELD_NAME } from '../quickadd/FieldRows'
import { fieldOf, type QuickAddProject } from '../quickadd/fields'
import { chipWords } from '../quickadd/SheetBar'
import { customLabel, reminderChoices } from '../quickadd/reminderChoices'

/** The dates a line without one offers in one tap (SheetBar's DATE_CHIPS). */
const DATE_CHIPS = new Set(['today', 'tomorrow', 'next-week'])
const HEX = /^#[0-9a-f]{6}$/i
/** The contract version whose shells know the `reminder` tool: an older one refuses a tool id it does not know. */
export const REMINDER_TOOL_SINCE = 2

export interface QuickAddInput {
  line: ShellQuickAddLine
  /** The parse options of a line typed now (QuickAdd's), or null while parsing is off on this device. */
  context: Omit<ParseContext, 'dismissed'> | null
  projects: readonly QuickAddProject[]
  labels: readonly LabelRef[]
  today: string
  dateTime: ResolvedDateTime
  locked: boolean
  /** The words of each date choice, kept by the host between keystrokes; worked out each time without it. */
  phrases?: Map<string, string>
  /** The shell draws the `reminder` tool (contract version REMINDER_TOOL_SINCE or later). */
  reminder?: boolean
}

export const quickAddWords = () => ({
  placeholder: t('Add a task…'), send: t('Add task'), more: t('More options'), understood: t('Understood'), tools: t('Add details'), close: t('Close'), undo: t('Undo'),
})

const HUE_HEX = new Map(HUES.map((h) => [h.name, h.hex]))
const hueOf = (kind: Chip['kind']): { color?: string } => {
  const hex = HUE_HEX.get(CHIP_HUE[kind])
  return hex ? { color: hex } : {}
}

/** The dismissed parts of the line as the parser takes them: with their text, so an edit there lets them go. */
export function dismissedSpans(line: ShellQuickAddLine): Span[] {
  return (line.dismissed ?? []).filter((r) => r.start >= 0 && r.end <= line.text.length && r.start < r.end).map((r) => ({ start: r.start, end: r.end, text: line.text.slice(r.start, r.end) }))
}

/** The line's parse, as the web sheet makes it; null while parsing is off. */
export function parseLine(line: ShellQuickAddLine, context: QuickAddInput['context']): ParseResult | null {
  return context ? parse(line.text, { ...context, dismissed: dismissedSpans(line) }) : null
}

export function quickAddPreview(input: QuickAddInput): ShellQuickAddPreview {
  const words = quickAddWords()
  const none = { spans: [], chips: [], unmatched: [], dates: [], tools: [], words }
  if (input.locked) return { ...none, parsing: false, locked: true }
  const r = parseLine(input.line, input.context)
  if (!r || !input.context) return { ...none, parsing: false, locked: false }
  const text = input.line.text
  const line = { due: r.due, datedByPhrase: r.chips.some((c) => c.kind === 'due') }
  const chips: ShellQuickAddChip[] = r.chips.map((c) => {
    const project = c.kind === 'project' ? input.projects.find((p) => p.id === c.value) : undefined
    return {
      key: c.key, kind: c.kind, text: chipWords(c, input.projects, input.labels, line), field: FIELD_NAME[fieldOf(c.kind)],
      spans: c.spans.map(range), dismiss: t('Keep “{source}” as text', { source: c.spans.map((s) => s.text).join(' … ') }),
      ...(project?.color && HEX.test(project.color) ? { color: project.color } : {}),
    }
  })
  const whenSpans = r.chips.filter((c) => fieldOf(c.kind) === 'when').flatMap((c) => c.spans)
  // A date's words read the same whatever the projects are (only a `#` token names one), and
  // each choice reads its words back through the parser: without them, that stays cheap, and
  // the host keeps the words between keystrokes (`phrases`).
  const ctx = { ...input.context, projects: [] }
  const phraseOf = (date: string) => {
    const key = `${ctx.today}|${ctx.languages.join(',')}|${ctx.weekStart}|${date}`
    let w = input.phrases?.get(key)
    if (w === undefined) {
      w = duePhrase({ date }, ctx)
      input.phrases?.set(key, w)
    }
    return w
  }
  // The line without its date, as withDue leaves it; on a line with nothing but the date, the
  // caret goes before the new one, so the title is typed in front (useLineDate).
  const rest = withDue(text, whenSpans, null, ctx)
  const dated = (id: string, label: string, date: string | null): ShellQuickAddOption => {
    const next = date ? `${rest}${rest ? ' ' : ''}${phraseOf(date)}` : rest
    return { id, label, line: next, caret: rest ? next.length : 0 }
  }
  const choices = distinctChoices(quickChoices('due', input.today, input.dateTime)).filter((c): c is typeof c & { date: string } => typeof c.date === 'string' && c.date !== 'someday')
  const hasWhen = whenSpans.length > 0
  const dates = hasWhen ? [] : choices.filter((c) => DATE_CHIPS.has(c.id)).map((c) => dated(c.id, c.label, c.date))
  const dateTool: ShellQuickAddTool = {
    id: 'date', label: FIELD_NAME.when,
    options: [...choices.map((c) => dated(c.id, c.label, c.date)), ...(r.due ? [dated('none', t('No date'), null)] : [])],
  }
  const at = (kind: Chip['kind']): ShellQuickAddRange => {
    const c = r.chips.find((x) => x.kind === kind)
    return c ? range({ start: Math.min(...c.spans.map((s) => s.start)), end: Math.max(...c.spans.map((s) => s.end)) }) : { start: text.length, end: text.length }
  }
  const tool = (id: ShellQuickAddTool['id'], label: string, where: ShellQuickAddRange, options: { id: string; label: string; token: string; color?: string }[]): ShellQuickAddTool => ({
    id, label, range: where, options: options.map((o) => ({ id: o.id, label: o.label, insert: spaced(text, where, o.token), ...(o.color && HEX.test(o.color) ? { color: o.color } : {}) })),
  })
  const projects = input.projects.filter((p) => !p.archived && !p.deleted_at)
  const onLine = new Set(r.labels.map((n) => n.toLowerCase()))
  // The bell's presets (quick-add-reminder D3): each option carries the line with its words.
  const end = (next: string): ShellQuickAddOption['caret'] => (text.trim() ? next.length : 0)
  const reminderTool: ShellQuickAddTool = {
    id: 'reminder', label: FIELD_NAME.reminder,
    options: [
      ...reminderChoices(!!r.due, input.today, input.dateTime).map((c) => {
        const next = withReminder(text, r.reminders, c.reminder, ctx)
        return { id: c.id, label: c.label, line: next, caret: end(next) }
      }),
      { id: 'custom', label: customLabel(), line: `${text.trimEnd()}${text.trim() ? ' ' : ''}${reminderWord(ctx)} ` },
    ],
  }
  const tools = [
    dateTool,
    ...(input.reminder ? [reminderTool] : []),
    tool('priority', FIELD_NAME.priority, at('priority'), PRIORITY_SUGGESTIONS.map((p) => ({ id: `p${p.level}`, label: priorityName(p.level), token: p.token }))),
    tool('project', FIELD_NAME.project, at('project'), projects.map((p) => ({ id: p.id, label: p.name, token: tokensOf(input.projects).get(p.id)!, color: p.color }))),
    tool('label', FIELD_NAME.label, { start: text.length, end: text.length }, input.labels.filter((l) => !l.deleted_at && !onLine.has(l.name.toLowerCase())).map((l) => ({ id: l.id, label: l.name, token: labelToken(l), color: l.color }))),
  ]
  return {
    parsing: true, locked: false,
    // Each in its chip's hue, as the web field tints it (QuickAddTint; native-lists-polish D7).
    spans: r.chips.flatMap((c) => c.spans.map((s) => ({ ...range(s), kind: c.kind, ...hueOf(c.kind) }))).slice(0, 60),
    chips: chips.slice(0, 30),
    unmatched: r.unmatched.slice(0, 20).map((m) => ({ ...range(m.span), text: missText(m) })),
    dates, tools, words,
    // SheetBar's dashed chips while the line names no project or no label: each opens its tool (D7).
    placeholders: (['project', 'label'] as const).filter((k) => !r.chips.some((c) => fieldOf(c.kind) === k)).map((k) => ({ tool: k, label: FIELD_NAME[k] })),
  }
}

/**
 * Each live project's token, worked out once per project list: a token looks the whole list
 * over, and the list is the same between keystrokes.
 */
const TOKENS = new WeakMap<readonly QuickAddProject[], Map<string, string>>()
function tokensOf(all: readonly QuickAddProject[]): Map<string, string> {
  let tokens = TOKENS.get(all)
  if (!tokens) {
    const live = all.filter((p) => !p.archived && !p.deleted_at)
    tokens = new Map(live.map((p) => [p.id, projectToken(p, live)]))
    TOKENS.set(all, tokens)
  }
  return tokens
}

const range = (s: { start: number; end: number }): ShellQuickAddRange => ({ start: s.start, end: s.end })

/** The token with the spaces it needs where it goes: one before after a word, one after before a word. */
function spaced(text: string, where: ShellQuickAddRange, token: string): string {
  const before = where.start > 0 && !/\s/.test(text[where.start - 1]) ? ' ' : ''
  const after = where.end < text.length && !/\s/.test(text[where.end]) ? ' ' : ''
  return `${before}${token}${after}`
}
