// parse(line, ctx): the quick-add grammar. Pure and deterministic: the result depends
// only on the line, the reference date, time and day start, the languages, the project list and
// the dismissed spans. No network, no clock reads, no randomness.
import type { Due, Priority } from '../types'
import { addDaysISO } from '../dateParts'
import { foldName, matchDuration, matchEnergy, matchLabel, matchMember, matchPerson, matchPriority, matchProject, matchSpent, memberQuery, projectMiss, type MemberRef, type PersonRef, type ProjectRef } from './attributes'
import { compatibleRule, firstOccurrence } from '../recurrence'
import { matchByTimeAt, matchDateAt, matchDeadlineAt, matchStartAt, matchTimeAt, ordinalOutOfRangeAt, partWordAt, sectorPhraseAt, wordsAt, type DateContext, type DateMatch, type TimeMatch } from './dates'
import { resolvePhrase, type SectorWord } from '../sectors'
import { matchRecurrenceAt, type RecurrenceMatch } from './recurrence'
import { matchReminderAt, type ReminderMatch, type ReminderPhrase } from './reminders'
import { findLinks, keptLinks, type LinkHit } from './links'
import { stripSpans, tokenize, type Span, type Token } from './tokenize'
import { activeLanguages, vocabulariesFor, type DayMonthOrder } from './vocab'
import { segmenterFor } from './segment'

export type AttributeKind = 'due' | 'deadline' | 'start' | 'someday' | 'sector' | 'evening' | 'daypart' | 'project' | 'label' | 'priority' | 'estimate' | 'spent' | 'recurrence' | 'reminder' | 'energy' | 'link' | 'assignee' | 'person'

/** One recognised attribute; drives a preview chip. `spans` are removed from the title. */
export interface Chip {
  kind: AttributeKind
  /** Stable within one parse: kind plus the first span start. */
  key: string
  spans: Span[]
  /** Resolved value: Due, deadline date, project id, label name, priority, minutes, true (evening), the part (daypart), the canonical rule, a reminder, the energy, the URL (link) or the member (assignee). */
  value: Due | string | number | boolean | ReminderPhrase | MemberRef | PersonRef
}

export interface ParseContext {
  /** Internal: a second reading that only asks which words a pair of quotes keeps from being read. */
  probe?: boolean
  /** Reference local date, YYYY-MM-DD (the viewer's logical today, `logicalToday()`). */
  today: string
  /** Reference local wall-clock time, HH:MM; used by "in N hours" and by a time already past today. */
  now?: string
  /** The day start in minutes after midnight (`currentDayStart()`, day-boundary); `now` before it is the calendar day after `today`. */
  dayStart?: number
  /**
   * A time without a date already past today means a later day (default true). Routine runs turn
   * it off: a run can be late (the tick, catch-up, a device run hours later) and reads times on the run's day.
   */
  rollPastTime?: boolean
  /** The day a time alone falls on, YYYY-MM-DD (the calendar's "Add a task on <day>"); it is not moved to a later day. */
  day?: string
  /** Preferred languages (BCP 47 tags); filtered to bundled ones, English appended. */
  languages: readonly string[]
  projects: readonly ProjectRef[]
  /** The account's labels, for a spoken "label urgent" (quick-add-spoken-tokens); without them the phrase stays text. */
  labels?: readonly { name: string; deleted_at?: number | null }[]
  /** Spans the user rejected; skipped while the line still has the same text there. */
  dismissed?: readonly Span[]
  /** Numeric date order; defaults to the first active language's order. */
  dayMonthOrder?: DayMonthOrder
  /** First day of the week, 0 = Sunday … 6 = Saturday (date-time-preferences D5); Monday when absent. */
  weekStart?: number
  /** The account uses day parts (day-parts D5): the part phrases are read. */
  dayParts?: boolean
  /** The account offers energy (task-energy D3): the `~deep` tokens are read. */
  energy?: boolean
  /** The person's name for the level below Low (own-energy-level D3): `~name` reads as minimal, only with `energy`. */
  energyOwn?: string
  /** The account uses time sectors (time-sectors D8): "this week", "sometime next month" are read. */
  sectors?: boolean
  /** Read http(s) URLs as link attachments (quick-add-links D1), for the callers that attach them. */
  links?: boolean
  /** The project the field adds to when the line names none (the list's project): an `&name` resolves among its members then (quick-add-assignee D2). */
  projectId?: string | null
  /** The people the field may assign, per project, only for the projects it offers (quick-add-assignee D2). */
  members?: readonly MemberRef[]
  /** The user's people (people-in-quick-add D1), only while People is on: an `&name` no member answers to names one of them. */
  persons?: readonly PersonRef[]
  /** The words of a recognised due date stay in the title (quick-add setting "Keep dates in the title", #3432). */
  keepDates?: boolean
}

export interface ParseResult {
  title: string
  due: Due | null
  /** The due came from a time alone: no date phrase, no time with its own date (`in 2 hours`), no recurrence, no deadline of today. A title edit then keeps a later date the task has (#2378). */
  dueTimeOnly: boolean
  /** "YYYY-MM-DD" from a deadline phrase ("deadline friday"), or null. */
  deadline: string | null
  /** "someday" from a someday phrase on a line without a date (someday-and-evening), or null. */
  start: 'someday' | null
  /** "YYYY-MM-DD" from a start phrase ("start friday", quick-add-start), or null. */
  startDate: string | null
  /** "HH:MM" after that start phrase ("start friday 9am"), or null. */
  startTime: string | null
  /** The time sector from a sector phrase on a line without a date (time-sectors D8), only with `sectors`; null otherwise. */
  sector: string | null
  /** Set by "tonight" / "this evening" (the task is also due today), or by "evening" after a date with day parts on. */
  evening: boolean
  /** Morning or Afternoon from a part phrase (day-parts D5), only with `dayParts`; null otherwise. */
  dayPart: 'morning' | 'afternoon' | null
  projectId: string | null
  labels: string[]
  priority: Priority | null
  /** Deep, Medium or Low from a `~` token (task-energy D4), only with `energy`; the last one wins. */
  energy: 'deep' | 'medium' | 'low' | 'minimal' | null
  estimateMinutes: number | null
  /** Minutes already spent from a `30m/2h` token (time-tracking D10): one closed time entry ending at creation. */
  spentMinutes: number | null
  /** The canonical recurrence rule ("every monday"), or null (quick-add-recurrence). */
  recurrence: string | null
  /** Reminders as typed; createTask resolves them against the final due (quick-add-recurrence D3). */
  reminders: ReminderPhrase[]
  /** The URLs to attach, in line order (quick-add-links); empty without `links`. */
  links: string[]
  /** The member an `&name` named in the line's target project (quick-add-assignee), or null. */
  assigneeId: string | null
  /** The person of People an `&name` named, the new task linked to them (people-in-quick-add), or null. */
  personId: string | null
  /** One chip per attribute in line order (one per label and per reminder). */
  chips: Chip[]
  /** `#tokens` that name no project, or several, in line order; they stay in the title. */
  unmatched: Unmatched[]
}

/** A `#token` that resolved to no project (smart-title-tokens D4), or an `&name` to no member of a shared target (`of: 'member'`, quick-add-assignee D4). */
export type Unmatched = ({ span: Span; reason: 'none' } | { span: Span; reason: 'ambiguous'; count: number }) & { of?: 'member' | 'person' }

/** The line's tokens; Chinese is written without spaces, so its segmenter splits the words it knows (#3288). */
function lineTokens(line: string, ctx: ParseContext): { tokens: Token[]; quoteSpans: Span[]; segmented: boolean } {
  const split = tokenize(line)
  const segmenter = segmenterFor(activeLanguages(ctx.languages))
  return { tokens: segmenter ? segmenter(split.tokens, { today: ctx.today }) : split.tokens, quoteSpans: split.quoteSpans, segmented: !!segmenter }
}

const CJK_CHAR = /[\u3400-\u9fff\uf900-\ufaff]/

/** The title of a line read with a segmenter: a phrase cut from between two Chinese characters leaves no space ("买明天牛奶" → "买牛奶"). */
function joinedTitle(line: string, remove: readonly Span[], drop: readonly Span[]): string {
  const glued = remove.filter((s) => CJK_CHAR.test(line[s.start - 1] ?? '') && CJK_CHAR.test(line[s.end] ?? ''))
  const spaced = remove.filter((s) => !glued.includes(s))
  return stripSpans(line, spaced, [...drop, ...glued])
}

function spanOf(line: string, tokens: readonly Token[], from: number, to: number): Span {
  const start = tokens[from].start
  const end = tokens[to - 1].end
  return { start, end, text: line.slice(start, end) }
}

/** A dismissed span still applies while the line has exactly the same text there. */
export function liveDismissals(line: string, dismissed: readonly Span[] = []): Span[] {
  return dismissed.filter((d) => d.end <= line.length && line.slice(d.start, d.end) === d.text)
}

function overlaps(a: Span, list: readonly Span[]): boolean {
  return list.some((b) => a.start < b.end && b.start < a.end)
}

/** A time sector phrase read on a line: the sector it means on the line's day, its span and its length in tokens. */
type SectorHit = { value: string; span: Span; n: number }

/** A time sector phrase at token `i` that no dismissal covers (time-sectors D8). */
function sectorAt(line: string, tokens: readonly Token[], i: number, ctx: ParseContext, dctx: DateContext, dismissed: readonly Span[]): SectorHit | null {
  const sp: { n: number; word: SectorWord } | null = sectorPhraseAt(tokens, i, dctx)
  const span = sp ? spanOf(line, tokens, i, i + sp.n) : null
  if (!sp || !span || overlaps(span, dismissed)) return null
  return { value: resolvePhrase(sp.word, ctx.today, ctx.weekStart ?? 1)!, span, n: sp.n }
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/**
 * How many days after the logical today a time without a date falls: the first day on
 * which it is still ahead of now (quick-add-past-time-tomorrow D1). `now` before the day
 * start belongs to the calendar day after `today`, so a time between midnight and now
 * then needs two days. Exactly now is not past.
 */
function daysAhead(time: string, ctx: ParseContext): number {
  if (!ctx.now || ctx.rollPastTime === false) return 0
  const now = minutesOf(ctx.now) + (minutesOf(ctx.now) < (ctx.dayStart ?? 0) ? 1440 : 0)
  const t = minutesOf(time)
  return t >= now ? 0 : t + 1440 >= now ? 1 : 2
}

/**
 * The due date a line sets. A rule without a date phrase starts on its first date on or
 * after today or its start phrase; a date phrase is the first occurrence even off the
 * rule's weekday (quick-add-weekday-recurrence D2, D3). A time without a date or start
 * phrase that is already past today counts from the first day it is still ahead, unless
 * a deadline of today names the day (quick-add-past-time-tomorrow).
 * The rule is then stored in the form a 1.0 client reads when one means the same thing
 * (recurrence-1-0-compatible).
 */
function lineDue(
  date: { value: string } | null, time: { value: string; date?: string } | null, recurrence: { value: string; start?: string } | null,
  deadline: string | undefined, ctx: ParseContext,
): Due | null {
  if (!date && !time && !recurrence) return null
  // A deadline of today names the day as well (`9am by today`): the due date stays on it.
  const alone = !date && time && !time.date && !recurrence?.start && deadline !== ctx.today ? time : null
  // On a dialog for one day, a time alone is that time on the day (#3116).
  const days = alone && !ctx.day ? daysAhead(alone.value, ctx) : 0
  const from = alone && ctx.day && !recurrence ? ctx.day : days ? addDaysISO(ctx.today, days) : ctx.today
  const due: Due = { date: date?.value ?? (recurrence ? firstOccurrence(recurrence.value, recurrence.start ?? from) : time?.date ?? from) }
  if (time) due.time = time.value
  if (recurrence) recurrence.value = compatibleRule(recurrence.value, due.date)
  return due
}

type DatedWord = { kind: 'deadline'; value: string; span: Span; to: number } | { kind: 'start'; value: Due; span: Span; to: number }

/**
 * A deadline phrase (deadlines D7) or a start phrase (quick-add-start D1) at token `i`,
 * outside a live dismissal; `to` is where reading goes on. A deadline has no time, so
 * a time right after it is skipped and stays in the title.
 */
function datedWordAt(line: string, tokens: readonly Token[], i: number, dctx: DateContext, dismissed: readonly Span[], deadline: boolean, start: boolean): DatedWord | null {
  const dl = deadline ? matchDeadlineAt(tokens, i, dctx) : null
  if (dl) {
    const span = spanOf(line, tokens, dl.from, dl.to)
    if (span && !overlaps(span, dismissed)) return { kind: 'deadline', value: dl.date, span, to: matchTimeAt(tokens, dl.to, dctx)?.to ?? dl.to }
  }
  const sm = start ? matchStartAt(tokens, i, dctx) : null
  const span = sm ? spanOf(line, tokens, sm.from, sm.to) : null
  if (!sm || !span || overlaps(span, dismissed)) return null
  return { kind: 'start', value: { date: sm.date, ...(sm.time ? { time: sm.time } : {}) }, span, to: sm.to }
}

/**
 * The first `&name` naming a member of the target project (the line's #project, else the
 * field's) is the assignee (quick-add-assignee D3); a name no member answers to stays
 * text and is added to `unmatched` (D4). Such a name, or any `&name` where nobody can be
 * assigned, may name someone in People instead: the first one is linked (people-in-quick-add
 * D1), and a name several people share stays text with its own chip.
 */
function resolveAssignee(people: readonly { q: string; span: Span }[], target: string | null | undefined, members: readonly MemberRef[] | undefined, persons: readonly PersonRef[] | undefined, unmatched: Unmatched[]) {
  let assignee: { member: MemberRef; span: Span } | null = null
  let person: { person: PersonRef; span: Span } | null = null
  for (const p of people) {
    const m = matchMember(p.q, target, members)
    if (m && 'member' in m) { if (assignee) continue; assignee = { member: m.member, span: p.span }; continue }
    if (m?.reason === 'ambiguous') { unmatched.push({ span: p.span, ...m, of: 'member' }); continue }
    const k = matchPerson(p.q, persons)
    if (k && 'person' in k) { if (!person) person = { person: k.person, span: p.span } }
    else if (k?.reason === 'ambiguous') unmatched.push({ span: p.span, ...k, of: 'person' })
    else if (m) unmatched.push({ span: p.span, ...m, of: 'member' })
  }
  unmatched.sort((a, b) => a.span.start - b.span.start)
  return { assignee, person }
}

/** What a line recognised, for its chips: `someday` and `sector` only when they count. */
interface LineAttributes {
  due: Due | null
  dueSpans: (Span | undefined)[]
  recurrence: { value: string; span: Span } | null
  reminders: { value: ReminderPhrase; span: Span }[]
  evening: Span | null
  dayPart: { value: 'morning' | 'afternoon'; span: Span } | null
  someday: Span | null
  sector: SectorHit | null
  deadline: { value: string; span: Span } | null
  start: { value: Due; span: Span } | null
  project: { id: string; span: Span } | null
  labels: { value: string; span: Span }[]
  priority: { value: Priority; span: Span } | null
  energies: { value: 'deep' | 'medium' | 'low' | 'minimal'; span: Span }[]
  estimate: { value: number; span: Span } | null
  spent: number | null
  assignee: { member: MemberRef; span: Span } | null
  person: { person: PersonRef; span: Span } | null
}

/** One chip per recognised attribute but links, in the order the preview builds them. */
function attributeChips(chip: (kind: AttributeKind, spans: Span[], value: Chip['value']) => void, a: LineAttributes) {
  const dueSpans = [...new Set(a.dueSpans.filter((s): s is Span => !!s))].sort((x, y) => x.start - y.start)
  if (a.due && dueSpans.length) chip('due', dueSpans, a.due)
  if (a.recurrence) chip('recurrence', [a.recurrence.span], a.recurrence.value)
  for (const r of a.reminders) chip('reminder', [r.span], r.value)
  if (a.evening) chip('evening', [a.evening], true)
  if (a.dayPart) chip('daypart', [a.dayPart.span], a.dayPart.value)
  if (a.someday) chip('someday', [a.someday], 'someday')
  if (a.sector) chip('sector', [a.sector.span], a.sector.value)
  if (a.deadline) chip('deadline', [a.deadline.span], a.deadline.value)
  if (a.start) chip('start', [a.start.span], a.start.value)
  if (a.project) chip('project', [a.project.span], a.project.id)
  for (const l of a.labels) chip('label', [l.span], l.value)
  if (a.priority) chip('priority', [a.priority.span], a.priority.value)
  if (a.energies.length) chip('energy', a.energies.map((e) => e.span), a.energies[a.energies.length - 1].value)
  if (a.estimate) chip('estimate', [a.estimate.span], a.estimate.value)
  // The spent chip shares the token's span: dismissing either keeps the whole token as text.
  if (a.estimate && a.spent !== null) chip('spent', [a.estimate.span], a.spent)
  if (a.assignee) chip('assignee', [a.assignee.span], a.assignee.member)
  if (a.person) chip('person', [a.person.span], a.person.person)
}

/** A now word at token `i` outside a live dismissal (quick-add-now), or null. */
function nowWordAt(line: string, tokens: readonly Token[], i: number, dctx: DateContext, dismissed: readonly Span[]): { span: Span; from: number; to: number } | null {
  const n = wordsAt(tokens, i, dctx, 'nowWords')
  const span = n ? spanOf(line, tokens, i, i + n) : null
  return span && !overlaps(span, dismissed) ? { span, from: i, to: i + n } : null
}

/** The current minute on the calendar day of now (`now` before the day start is the day after `today`, quick-add-now). */
function nowTime(span: Span, ctx: ParseContext): { value: string; date: string; span: Span } | null {
  if (!ctx.now) return null
  return { value: ctx.now, date: minutesOf(ctx.now) < (ctx.dayStart ?? 0) ? addDaysISO(ctx.today, 1) : ctx.today, span }
}

/** The longest name a spoken attribute can have, in words. */
const SPOKEN_NAME_WORDS = 6

/** A spoken name's tokens folded like a project name, closing punctuation dropped ("Home." → "home"). */
function foldedWords(tokens: readonly Token[], from: number, to: number): string | null {
  let out = ''
  for (let k = from; k < to; k++) {
    if (tokens[k].quoted) return null
    out += foldName(tokens[k].text.replace(/[.,;:!?]+$/, ''))
  }
  return out || null
}

/** A spoken project or label at token `i`: a project or label word, then the longest existing name (quick-add-spoken-tokens). */
type SpokenHit = { kind: 'project'; id: string; span: Span; from: number; to: number } | { kind: 'label'; name: string; span: Span; from: number; to: number }

function spokenAt(line: string, tokens: readonly Token[], i: number, dctx: DateContext, ctx: ParseContext, dismissed: readonly Span[]): SpokenHit | null {
  for (const kind of ['project', 'label'] as const) {
    const n = wordsAt(tokens, i, dctx, kind === 'project' ? 'projectWords' : 'labelWords')
    if (!n) continue
    for (let len = Math.min(SPOKEN_NAME_WORDS, tokens.length - i - n); len >= 1; len--) {
      const want = foldedWords(tokens, i + n, i + n + len)
      if (!want) continue
      const span = spanOf(line, tokens, i, i + n + len)
      if (overlaps(span, dismissed)) continue
      if (kind === 'project') {
        // The same ranking as `#name`, but the whole name: a spoken prefix is not guessed.
        const p = matchProject(`#${want}`, ctx.projects)
        if (p && foldName(p.name) === want) return { kind, id: p.id, span, from: i, to: i + n + len }
      } else {
        const l = ctx.labels?.find((x) => !x.deleted_at && foldName(x.name) === want)
        if (l) return { kind, name: l.name, span, from: i, to: i + n + len }
      }
    }
  }
  return null
}

/**
 * The spoken attributes after the last title word (quick-add-spoken-tokens): a `#project` or an earlier
 * spoken one wins, a label already typed is not added twice, and the rest stay text. Returns the project.
 */
function keptSpoken(spoken: readonly SpokenHit[], titleEnd: number, project: { id: string; span: Span } | null, labels: { value: string; span: Span }[]): { id: string; span: Span } | null {
  for (const h of spoken) {
    if (h.from < titleEnd) continue
    if (h.kind === 'project') project ??= { id: h.id, span: h.span }
    else if (!labels.some((l) => foldName(l.value) === foldName(h.name))) labels.push({ value: h.name, span: h.span })
  }
  return project
}

/**
 * The quote pairs that keep something from being read (quick-add "Never parse some text"):
 * the line read again without a pair's quotes gives a chip inside them. The others are
 * ordinary characters of the title (#4069). Pairs come in order, opening then closing.
 */
function protectingQuotes(line: string, quoteSpans: readonly Span[], ctx: ParseContext): Span[] {
  const out: Span[] = []
  for (let k = 0; k + 1 < quoteSpans.length; k += 2) {
    const open = quoteSpans[k], close = quoteSpans[k + 1]
    const probe = line.slice(0, open.start) + ' ' + line.slice(open.end, close.start) + ' ' + line.slice(close.end)
    const inside = parse(probe, { ...ctx, probe: true }).chips.some((c) => c.spans.some((sp) => sp.start >= open.start && sp.end <= close.end))
    if (inside) out.push(open, close)
  }
  return out
}

export function parse(line: string, ctx: ParseContext): ParseResult {
  const vocabs = vocabulariesFor(ctx.languages)
  const dctx: DateContext = {
    today: ctx.today,
    now: ctx.now,
    vocabs,
    dayMonthOrder: ctx.dayMonthOrder ?? vocabs[0].dayMonthOrder,
    weekStart: ctx.weekStart,
    dashRanges: true,
  }
  const bareHourIsTime = vocabs.some((v) => v.hourSuffixH)
  const dismissed = liveDismissals(line, ctx.dismissed)
  const { tokens, quoteSpans, segmented } = lineTokens(line, ctx)
  const links = ctx.links ? findLinks(line, tokens, dismissed) : new Map<number, LinkHit>()

  // A bare month ("September") is replaced by a later complete date phrase (quick-add-month-and-every-other D1).
  let date: { value: string; span: Span; bare?: true } | null = null
  let time: { value: string; date?: string; minutes?: number; span: Span } | null = null
  let dateEnd = -1 // the token after the date phrase: a dotted time there needs no "at" word (#3870)
  let project: { id: string; span: Span } | null = null
  let priority: { value: Priority; span: Span } | null = null
  let estimate: { value: number; span: Span } | null = null
  let spent: number | null = null
  let deadline: { value: string; span: Span } | null = null
  let start: { value: Due; span: Span } | null = null
  let evening: Span | null = null
  let dayPart: { value: 'morning' | 'afternoon'; span: Span } | null = null
  // A part phrase sets one part: the evening flag or a day part, never both.
  const partFree = () => !evening && !dayPart
  /** A part word directly after a date phrase ending at token `to` (day-parts D5); returns where reading goes on. */
  const partAfter = (to: number): number => {
    if (!ctx.dayParts || !partFree()) return to
    const pw = partWordAt(tokens, to, dctx)
    const span = pw ? spanOf(line, tokens, to, to + pw.n) : null
    if (!pw || !span || overlaps(span, dismissed)) return to
    if (pw.part === 'evening') evening = span
    else dayPart = { value: pw.part, span }
    return to + pw.n
  }
  let someday: Span | null = null, sector: SectorHit | null = null
  let recurrence: { value: string; span: Span; start?: string } | null = null
  const reminders: { value: ReminderPhrase; span: Span }[] = []
  const labels: { value: string; span: Span }[] = []
  // Every energy token leaves the title; the last one is the value (task-energy D4).
  const energies: { value: 'deep' | 'medium' | 'low' | 'minimal'; span: Span }[] = []
  const unmatched: Unmatched[] = []
  const people: { q: string; span: Span }[] = [] // `&name` tokens, resolved once the line's #project is known (quick-add-assignee D3)
  // A now word counts only as the last word of the title (quick-add-now): `titleEnd` is the last token left as text.
  let nowHit: { span: Span; from: number } | null = null, titleEnd = -1
  // Spoken "project Home" / "label urgent" (quick-add-spoken-tokens): read like a now word, only after the last title word.
  const spoken: SpokenHit[] = []

  let i = 0
  while (i < tokens.length) {
    const tok = tokens[i]
    if (tok.quoted || links.has(i)) { if (tok.quoted) titleEnd = i; i++; continue }
    const one = spanOf(line, tokens, i, i + 1)
    const free = !overlaps(one, dismissed)

    // Attribute tokens are single tokens and language independent.
    if (free) {
      if (!project && tok.text.startsWith('#')) {
        const p = matchProject(tok.text, ctx.projects)
        if (p) {
          project = { id: p.id, span: one }
          i++
          continue
        }
        // A #token that names no project stays in the title; the preview says why (smart-title-tokens D4).
        const miss = projectMiss(tok.text, ctx.projects)
        if (miss) unmatched.push({ span: one, ...miss })
      }
      const q = memberQuery(tok.text)
      if (q !== null) { people.push({ q, span: one }); i++; continue }
      const label = matchLabel(tok.text)
      if (label !== null) { labels.push({ value: label, span: one }); i++; continue }
      const energy = ctx.energy ? matchEnergy(tok.text, ctx.energyOwn) : null
      if (energy) {
        energies.push({ value: energy, span: one })
        i++
        continue
      }
      if (!priority) {
        const p = matchPriority(tok.text)
        if (p) {
          priority = { value: p, span: one }
          i++
          continue
        }
      }
      if (!estimate) {
        const s = matchSpent(tok.text)
        if (s) {
          estimate = { value: s.estimate, span: one }
          spent = s.spent
          i++
          continue
        }
        const m = matchDuration(tok.text, { bareHourIsTime })
        if (m !== null) {
          estimate = { value: m, span: one }
          i++
          continue
        }
      }
    }

    const sp = spokenAt(line, tokens, i, dctx, ctx, dismissed)
    if (sp) { spoken.push(sp); i = sp.to; continue }
    // A deadline or start word directly before a date phrase: the first of each wins (deadlines D7, quick-add-start D1).
    const dw = datedWordAt(line, tokens, i, dctx, dismissed, !deadline, !start)
    if (dw?.kind === 'deadline') { deadline = dw; i = dw.to; continue }
    if (dw?.kind === 'start') { start = dw; i = dw.to; continue }

    // "tonight" / "this evening": due today (unless a date came first) and the
    // evening flag (someday-and-evening D6). Checked before the day words.
    if (!evening) {
      const n = wordsAt(tokens, i, dctx, 'eveningWords')
      const span = n ? spanOf(line, tokens, i, i + n) : null
      if (span && !overlaps(span, dismissed)) {
        evening = span
        if (!date || date.bare) date = { value: ctx.today, span }
        i += n
        continue
      }
    }

    // "this morning" / "this afternoon" (day-parts D5): like "tonight", only with day parts on.
    if (ctx.dayParts && partFree()) {
      let matched = false
      for (const [field, part] of [['morningWords', 'morning'], ['afternoonWords', 'afternoon']] as const) {
        const n = wordsAt(tokens, i, dctx, field)
        const span = n ? spanOf(line, tokens, i, i + n) : null
        if (span && !overlaps(span, dismissed)) {
          dayPart = { value: part, span }
          if (!date || date.bare) date = { value: ctx.today, span }
          i += n
          matched = true
          break
        }
      }
      if (matched) continue
    }

    // Date, time, recurrence and reminder phrases: the longest wins; on a tie a rule
    // ("last friday of every month"), then a date. The first date, time and rule win; reminders
    // accumulate. A match whose range overlaps a live dismissal is ignored.
    let dm: DateMatch | null = date && !date.bare ? null : matchDateAt(tokens, i, dctx)
    // After a bare month only a complete date phrase counts; another bare month stays text.
    if (date && dm?.bare) dm = null
    dctx.dottedAt = date && !date.bare && i === dateEnd ? i : -1
    let tm: TimeMatch | null = time ? null : matchTimeAt(tokens, i, dctx) ?? matchByTimeAt(tokens, i, dctx)
    let rm: RecurrenceMatch | null = matchRecurrenceAt(tokens, i, dctx)
    // After the first rule only a literal match still counts (it keeps "cada 2 lunes" whole).
    if (recurrence && rm && !rm.literal) rm = null
    if (!rm) {
      const n = ordinalOutOfRangeAt(tokens, i, dctx)
      if (n) rm = { rule: '', from: i, to: i + n, literal: true }
    }
    let mm: ReminderMatch | null = matchReminderAt(tokens, i, dctx)
    const dSpan: Span | null = dm ? spanOf(line, tokens, dm.from, dm.to) : null
    const tSpan: Span | null = tm ? spanOf(line, tokens, tm.from, tm.to) : null
    const rSpan: Span | null = rm ? spanOf(line, tokens, rm.from, rm.to) : null
    const mSpan: Span | null = mm ? spanOf(line, tokens, mm.from, mm.to) : null
    if (tSpan && overlaps(tSpan, dismissed)) tm = null
    if (rSpan && overlaps(rSpan, dismissed)) rm = null
    if (dSpan && (overlaps(dSpan, dismissed) || (rm && !rm.literal && dm?.to === rm.to))) dm = null
    if (mSpan && overlaps(mSpan, dismissed)) mm = null
    const phraseEnd = Math.max(rm?.to ?? 0, mm?.to ?? 0)
    if (phraseEnd > Math.max(dm?.to ?? 0, tm?.to ?? 0)) {
      if (rm && rSpan && rm.to === phraseEnd) {
        // A literal match (quick-add-nth-weekday D3) is skipped as a unit and stays in the title.
        if (!rm.literal) recurrence = { value: rm.rule, span: rSpan, start: rm.start }
        i = rm.to
      } else if (mm && mSpan) {
        reminders.push({ value: mm.reminder, span: mSpan })
        i = mm.to
      }
    } else if (dm && dSpan && (!tm || dm.to >= tm.to)) {
      date = { value: dm.date, span: dSpan, bare: dm.bare }
      i = partAfter(dm.to)
      dateEnd = i
    } else if (tm && tSpan) {
      time = { value: tm.time, date: tm.date, minutes: tm.minutes, span: tSpan }
      i = tm.to
    } else {
      const nw: { span: Span; from: number; to: number } | null = !nowHit && ctx.now ? nowWordAt(line, tokens, i, dctx, dismissed) : null
      if (nw) { nowHit = nw; i = nw.to; continue }
      const sm: SectorHit | null = ctx.sectors && !sector ? sectorAt(line, tokens, i, ctx, dctx, dismissed) : null
      // A sector or someday phrase stays text on a line with a time, so it counts as a title word for a now word.
      if (sm) { sector = sm; titleEnd = i; i += sm.n; continue }
      // A someday phrase counts only if the line ends up without a date (below).
      const n: number = someday ? 0 : wordsAt(tokens, i, dctx, 'somedayWords')
      const span: Span | null = n ? spanOf(line, tokens, i, i + n) : null
      titleEnd = i
      if (span && !overlaps(span, dismissed)) {
        someday = span
        i += n
      } else {
        i++
      }
    }
  }
  // A now word as the last title word, on a line with no other date, time or rule: the current
  // minute on the calendar day of now, which no rule moves (quick-add-now).
  if (nowHit && !date && !time && !recurrence && titleEnd < nowHit.from) time = nowTime(nowHit.span, ctx)
  project = keptSpoken(spoken, titleEnd, project, labels)
  // A time range's length is the estimate unless the line types one (quick-add-time-ranges D1).
  if (!estimate && time?.minutes) estimate = { value: time.minutes, span: time.span }
  // A sector phrase, like a someday phrase, counts only if the line ends up without a date (time-sectors D8).
  const sectored = !!sector && !date && !time && !recurrence, parked = !!someday && !sectored && !date && !time && !deadline && !recurrence && !start

  const due = lineDue(date, time, recurrence, deadline?.value, ctx)

  const { assignee, person } = resolveAssignee(people, project?.id ?? ctx.projectId, ctx.members, ctx.persons, unmatched)
  const chips: Chip[] = []
  const chip = (kind: AttributeKind, spans: Span[], value: Chip['value']) => chips.push({ kind, key: `${kind}:${spans[0].start}`, spans, value })
  attributeChips(chip, { due, dueSpans: [date?.span, time?.span], recurrence, reminders, evening, dayPart, someday: parked ? someday : null, sector: sectored ? sector : null, deadline, start, project, labels, priority, energies, estimate, spent, assignee, person })
  // Quotes stay in the title when they keep nothing from being read (#4069): "Fix the "Save" button" keeps them.
  const quotes = ctx.probe ? quoteSpans : protectingQuotes(line, quoteSpans, ctx)
  const kept = keptLinks(line, chips.flatMap((c) => c.spans), quotes, links)
  for (const l of kept) chip('link', [l.span], l.url)
  chips.sort((a, b) => a.spans[0].start - b.spans[0].start)

  // With "Keep dates in the title" the due date's words are not cut from the title (#3432).
  const cut = chips.filter((c) => !(ctx.keepDates && c.kind === 'due')).flatMap((c) => c.spans)
  return {
    title: segmented ? joinedTitle(line, cut, quotes) : stripSpans(line, cut, quotes),
    due,
    dueTimeOnly: !!due && !date && !!time && !time.date && !recurrence && deadline?.value !== ctx.today,
    deadline: deadline?.value ?? null,
    start: parked ? 'someday' : null,
    startDate: start?.value.date ?? null,
    startTime: start?.value.time ?? null,
    sector: sectored && sector ? sector.value : null,
    evening: !!evening,
    dayPart: dayPart?.value ?? null,
    projectId: project?.id ?? null,
    labels: labels.map((l) => l.value),
    priority: priority?.value ?? null,
    energy: energies.length ? energies[energies.length - 1].value : null,
    estimateMinutes: estimate?.value ?? null,
    spentMinutes: spent,
    recurrence: recurrence?.value ?? null,
    reminders: reminders.map((r) => r.value),
    links: kept.map((l) => l.url),
    assigneeId: assignee?.member.id ?? null,
    personId: person?.person.id ?? null,
    chips,
    unmatched,
  }
}

/**
 * Keep dismissed spans attached to their text while the line is edited: the edit
 * is the region between the common prefix and the common suffix of the two lines.
 * Spans entirely before it stay, spans entirely after it shift by the length
 * change, and spans the edit touches are dropped (their text changed).
 */
export function rebaseDismissed(prev: string, next: string, dismissed: readonly Span[]): Span[] {
  if (prev === next) return [...dismissed]
  let p = 0
  const max = Math.min(prev.length, next.length)
  while (p < max && prev[p] === next[p]) p++
  let s = 0
  while (s < max - p && prev[prev.length - 1 - s] === next[next.length - 1 - s]) s++
  const editStart = p
  const editEndPrev = prev.length - s
  const delta = next.length - prev.length
  const out: Span[] = []
  for (const d of dismissed) {
    if (d.end <= editStart) out.push(d)
    else if (d.start >= editEndPrev) out.push({ start: d.start + delta, end: d.end + delta, text: d.text })
  }
  // The span must still be the same whole words: "may" → "mayo" is a new word.
  const boundary = (ch: string | undefined) => ch === undefined || /[\s"]/.test(ch)
  return out.filter((d) => next.slice(d.start, d.end) === d.text && boundary(next[d.start - 1]) && boundary(next[d.end]))
}
