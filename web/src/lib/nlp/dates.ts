// Date and time phrase grammar and resolver for quick add. Pure: the result depends
// only on the tokens, the reference date/time and the vocabularies passed in.
import { addDaysISO, daysInMonth, todayISO } from '../dateParts'
import { nthWeekdayDate } from '../recurrence'
import type { Token } from './tokenize'
import type { SectorWord } from '../sectors'
import { normalize, type DayMonthOrder, type Vocabulary } from './vocab'

export interface DateContext {
  /** Reference local calendar date, YYYY-MM-DD. */
  today: string
  /** Reference wall-clock time, HH:MM; only "in N hours" needs it. */
  now?: string
  vocabs: readonly Vocabulary[]
  dayMonthOrder: DayMonthOrder
  /** The token right after a date phrase, where a dotted time ("today 17.00") needs no "at" word (#3870); -1 or absent elsewhere. */
  dottedAt?: number
  /** First day of the week, 0 = Sunday … 6 = Saturday (date-time-preferences D5); Monday when absent. */
  weekStart?: number
  /**
   * A quick-add line, where "3-4 tomatoes" is a quantity range (dash-ranges D1): month
   * first, a dashed day and month without a year is then a date only right after a word
   * that introduces one ("on 3-4", "by 4-15", "until 12-31"). Off for fields that only
   * take a date (the when-picker), which read it as a date as before.
   */
  dashRanges?: boolean
}

/** A phrase match over the token range [from, to). */
export interface DateMatch {
  date: string
  from: number
  to: number
  /** A month name alone ("September"): a later complete date phrase replaces it (quick-add-month-and-every-other D1). */
  bare?: true
}

export interface TimeMatch {
  time: string
  /** Set when the phrase also fixes the day ("in 3 hours" past midnight). */
  date?: string
  /** The length of a time range ("15:00-16:30"), which becomes the estimate (quick-add-time-ranges D1). */
  minutes?: number
  from: number
  to: number
}

// ---------- calendar helpers (local, string based, deterministic) ----------

export function toISO(y: number, m: number, d: number): string {
  // The Date constructor normalises overflow (Feb 30 → Mar 2), which is what the
  // relative arithmetic wants; callers that need validation use isValidDate.
  return todayISO(new Date(y, m - 1, d))
}

export function fromISO(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return [y, m, d]
}

export function isValidDate(y: number, m: number, d: number): boolean {
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

/** Same day N months later, clamped to the end of the target month. */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = fromISO(iso)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return toISO(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(iso: string): number {
  const [y, m, d] = fromISO(iso)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}

/** The next occurrence of a weekday strictly after today. */
export function nextWeekday(today: string, wd: number): string {
  const delta = (wd - weekdayIndex(today) + 7) % 7 || 7
  return addDaysISO(today, delta)
}

/**
 * Days since the first day of the week containing `iso`; `weekStart` is the
 * user's first day (0 = Sunday … 6 = Saturday, date-time-preferences D5), Monday
 * by default.
 */
export function daysIntoWeek(iso: string, weekStart = 1): number {
  const [y, m, d] = fromISO(iso)
  return (new Date(y, m - 1, d).getDay() - weekStart + 7) % 7
}

/**
 * "next <weekday>": the bare weekday, unless that still falls in the current
 * week (starting on `weekStart`, Monday by default), in which case the one a week
 * later (design D2).
 */
export function nextNextWeekday(today: string, wd: number, weekStart = 1): string {
  const bare = nextWeekday(today, wd)
  const lastDay = addDaysISO(today, 6 - daysIntoWeek(today, weekStart))
  return bare <= lastDay ? addDaysISO(bare, 7) : bare
}

/** First day of the following week (Monday unless `weekStart` says otherwise). */
export function startOfNextWeek(today: string, weekStart = 1): string {
  return addDaysISO(today, 7 - daysIntoWeek(today, weekStart))
}

/** First day of the following month. */
export function startOfNextMonth(today: string): string {
  const [y, m] = fromISO(today)
  return toISO(y, m + 1, 1)
}

/** The first date on or after today with this month and day (Feb 29 skips to a leap year). */
export function nextOccurrence(today: string, month: number, day: number): string | null {
  const [y] = fromISO(today)
  for (let year = y; year <= y + 8; year++) {
    if (!isValidDate(year, month, day)) continue
    const iso = toISO(year, month, day)
    if (iso >= today) return iso
  }
  return null
}

function clock(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// ---------- phrase matching ----------

const normalizedPhrases = new Map<string, string[][]>()

/** Normalised word lists for a vocabulary phrase list, memoised per list identity. */
function phrases(list: readonly string[], key: string): string[][] {
  let cached = normalizedPhrases.get(key)
  if (!cached) {
    cached = list.map((p) => normalize(p).split(' ').filter(Boolean))
    normalizedPhrases.set(key, cached)
  }
  return cached
}

function wordMatches(token: Token | undefined, word: string): boolean {
  if (!token || token.quoted) return false
  if (token.norm === word) return true
  // "wed." matches "wed"; but "mi" never matches "mi." (two-letter German abbreviations).
  return !word.endsWith('.') && token.norm.endsWith('.') && token.norm.slice(0, -1) === word
}

/**
 * Number of tokens at `i` consumed by the longest phrase in `list`, or 0. The
 * `key` identifies the list for the normalisation cache (vocab code + field).
 */
export function phraseAt(tokens: readonly Token[], i: number, list: readonly string[], key: string): number {
  let best = 0
  for (const words of phrases(list, key)) {
    if (words.length <= best || words.length === 0) continue
    let ok = true
    for (let k = 0; k < words.length; k++) {
      if (!wordMatches(tokens[i + k], words[k])) {
        ok = false
        break
      }
    }
    if (ok) best = words.length
  }
  return best
}

/** Longest-matching entry of a phrase → value map, with the value. */
export function lookupAt<T>(tokens: readonly Token[], i: number, map: Record<string, T>, key: string): { n: number; value: T } | null {
  let best: { n: number; value: T } | null = null
  for (const [phrase, value] of Object.entries(map)) {
    const n = phraseAt(tokens, i, [phrase], `${key}:${phrase}`)
    if (n > (best?.n ?? 0)) best = { n, value }
  }
  return best
}

export function weekdayAt(tokens: readonly Token[], i: number, v: Vocabulary): number {
  for (let wd = 0; wd < 7; wd++) {
    if (phraseAt(tokens, i, v.weekdays[wd], `${v.code}:wd${wd}`) > 0) return guardedAt(tokens, i, v) ? -1 : wd
  }
  return -1
}

/**
 * A guarded weekday abbreviation (Dutch "ma", "zo", OpenSpec change more-languages
 * D3) without a date context: it is a weekday only after a word such as "op",
 * "elke" or "volgende", or before a day and month ("ma 3 mrt"), a numeric date or
 * a time ("ma om 9 uur", "ma 9:00"), so "Bel ma" stays a title.
 */
function guardedAt(tokens: readonly Token[], i: number, v: Vocabulary): boolean {
  const t = tokens[i]
  if (!v.guardedAbbreviations.length || !phraseAt(tokens, i, v.guardedAbbreviations, `${v.code}:guard`)) return false
  const lead = [...v.before, ...v.every, ...v.nextBefore, ...v.thisBefore]
  if (i > 0 && phraseAt(tokens, i - 1, lead, `${v.code}:guardlead`) === 1) return false
  // The next weekday of a list: "elke ma en wo", "op ma, wo".
  if (i > 0 && /,$/.test(tokens[i - 1].text) && weekdayAt(tokens, i - 1, v) >= 0) return false
  if (i > 1 && phraseAt(tokens, i - 1, v.andWords, `${v.code}:and`) === 1 && weekdayAt(tokens, i - 2, v) >= 0) return false
  const next = tokens[i + 1]
  if (!next || next.quoted || /[,;]$/.test(t.text)) return true
  if (dayNumber(next) && monthAt(tokens, i + 2, v, true)) return false
  if (NUMERIC_RE.test(next.norm) || HM_RE.test(next.norm)) return false
  const at = phraseAt(tokens, i + 1, v.atWords, `${v.code}:at`)
  if (!at) return true
  const k = i + 1 + at + phraseAt(tokens, i + 1 + at, v.halfWords, `${v.code}:half`)
  return !/^\d{1,2}([:.]\d{2})?$/.test(tokens[k]?.norm ?? '')
}

/** Month index (1–12) of a token; abbreviations only when `allowAbbr`. */
export function monthAt(tokens: readonly Token[], i: number, v: Vocabulary, allowAbbr: boolean): number {
  for (let m = 0; m < 12; m++) {
    const mv = v.months[m]
    if (phraseAt(tokens, i, mv.names, `${v.code}:mn${m}`) > 0) return m + 1
    if (allowAbbr && phraseAt(tokens, i, mv.abbr, `${v.code}:ma${m}`) > 0) return m + 1
  }
  return 0
}

const DAY_RE = /^(\d{1,2})(?:st|nd|rd|th|er|o|a|º|°|ª|\.)?$/
const ORDINAL_DAY_RE = /^(\d{1,2})(?:st|nd|rd|th|er|re|eme|e|de|ste|o|a|º|°|ª|\.|-(?:го|его|ьего|е|ое|ье)|'(?:s?[iıu](?:nd[ae])?))$/
const YEAR_RE = /^(\d{4})$/

export function dayNumber(token: Token | undefined): number {
  if (!token || token.quoted) return 0
  const m = DAY_RE.exec(token.norm)
  if (!m) return 0
  const d = Number(m[1])
  return d >= 1 && d <= 31 ? d : 0
}

/** A day number (1–31) with an explicit ordinal or locative day suffix ("15th", "15e", "15de", "15.", "15-го", "15'inde"). */
export function dayOrdinal(token: Token | undefined): number {
  if (!token || token.quoted) return 0
  const m = ORDINAL_DAY_RE.exec(token.norm)
  if (!m) return 0
  const d = Number(m[1])
  return d >= 1 && d <= 31 ? d : 0
}

function yearAt(token: Token | undefined): number {
  if (!token || token.quoted) return 0
  const m = YEAR_RE.exec(token.norm)
  return m ? Number(m[1]) : 0
}

export function countAt(tokens: readonly Token[], i: number, v: Vocabulary): { n: number; count: number } | null {
  const t = tokens[i]
  if (!t || t.quoted) return null
  if (/^\d{1,3}$/.test(t.norm)) return { n: 1, count: Number(t.norm) }
  const spoken = v.countWords && lookupAt(tokens, i, v.countWords, `${v.code}:count`)
  if (spoken && spoken.value > 0) return { n: spoken.n, count: spoken.value }
  const one = phraseAt(tokens, i, v.oneWords, `${v.code}:one`)
  if (one) return { n: one, count: 1 }
  for (const [word, count] of Object.entries(v.countWords)) if (normalize(word) === t.norm) return { n: 1, count }
  return null
}

/** Some languages omit the numeral one after a relative-date prefix. */
function relativeCountAt(tokens: readonly Token[], i: number, v: Vocabulary): { n: number; count: number } | null {
  return countAt(tokens, i, v) ?? (v.implicitOneUnits && phraseAt(tokens, i, v.implicitOneUnits, `${v.code}:implicitOne`) ? { n: 0, count: 1 } : null)
}

type Unit = 'hour' | 'day' | 'week' | 'month'

function unitAt(tokens: readonly Token[], i: number, v: Vocabulary): { n: number; unit: Unit } | null {
  for (const unit of ['hour', 'day', 'week', 'month'] as const) {
    const n = phraseAt(tokens, i, v.units[unit], `${v.code}:unit:${unit}`)
    if (n) return { n, unit }
  }
  return null
}

// ---------- dates ----------

/**
 * Longest date phrase starting at token `i`, across every active vocabulary.
 * Ties go to the earlier vocabulary (the user's preferred language).
 */
/** Tokens at `i` consumed by the longest phrase of a vocabulary word list in any active language, or 0. */
export function wordsAt(tokens: readonly Token[], i: number, ctx: DateContext, field: 'somedayWords' | 'eveningWords' | 'nowWords' | 'projectWords' | 'labelWords' | 'morningWords' | 'afternoonWords'): number {
  if (!tokens[i] || tokens[i].quoted) return 0
  let best = 0
  for (const v of ctx.vocabs) best = Math.max(best, phraseAt(tokens, i, v[field], `${v.code}:${field}`))
  return best
}

/** A time sector phrase at `i` (time-sectors D8): the longest in any active language, with the sector word it means, or null. */
export function sectorPhraseAt(tokens: readonly Token[], i: number, ctx: DateContext): { n: number; word: SectorWord } | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: { n: number; word: SectorWord } | null = null
  for (const v of ctx.vocabs) {
    for (const [word, list] of Object.entries(v.sectorPhrases) as [SectorWord, string[]][]) {
      const n = phraseAt(tokens, i, list, `${v.code}:sector:${word}`)
      if (n && (!best || n > best.n)) best = { n, word }
    }
  }
  return best
}

/** A part word at `i` ("morning" after "tomorrow", day-parts D5): the longest in any active language, or null. */
export function partWordAt(tokens: readonly Token[], i: number, ctx: DateContext): { n: number; part: 'morning' | 'afternoon' | 'evening' } | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: { n: number; part: 'morning' | 'afternoon' | 'evening' } | null = null
  for (const v of ctx.vocabs) {
    for (const part of ['morning', 'afternoon', 'evening'] as const) {
      const n = phraseAt(tokens, i, v.partWords[part], `${v.code}:part:${part}`)
      if (n > (best?.n ?? 0)) best = { n, part }
    }
  }
  return best
}

/**
 * A deadline phrase at `i`: a deadline word ("deadline", "Frist", "fecha límite")
 * directly followed by a date phrase (OpenSpec change deadlines, design D7), or a
 * "by" word ("by", "bis", "entro") followed by a date phrase with no time after it
 * (quick-add-by-deadline D1, D2).
 */
export function matchDeadlineAt(tokens: readonly Token[], i: number, ctx: DateContext): DateMatch | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: DateMatch | null = null
  for (const v of ctx.vocabs) {
    for (const by of [false, true]) {
      const n = by ? phraseAt(tokens, i, v.byWords, `${v.code}:by`) : phraseAt(tokens, i, v.deadlineWords, `${v.code}:deadline`)
      if (!n) continue
      const dm = matchDateAt(tokens, i + n, ctx)
      // "by friday 5pm" has a time a deadline cannot hold: it stays a due date.
      if (!dm || (by && matchTimeAt(tokens, dm.to, ctx))) continue
      if (!best || dm.to > best.to) best = { date: dm.date, from: i, to: dm.to }
    }
  }
  return best
}

/** A start phrase: the day it names and the time after it, if any. */
export interface StartMatch { date: string; time?: string; from: number; to: number }

/**
 * A start phrase at `i` (OpenSpec change quick-add-start, D1): a start word ("start",
 * "Beginn", "inicio") directly followed by a date phrase and an optional time
 * ("start friday 9am"), or by a time alone, which starts today ("start at 9am").
 */
export function matchStartAt(tokens: readonly Token[], i: number, ctx: DateContext): StartMatch | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: StartMatch | null = null
  for (const v of ctx.vocabs) {
    const n = phraseAt(tokens, i, v.startOnWords, `${v.code}:starton`)
    if (!n) continue
    const dm = matchDateAt(tokens, i + n, ctx)
    const tm = matchTimeAt(tokens, dm ? dm.to : i + n, ctx)
    const m: StartMatch | null = dm
      ? { date: dm.date, ...(tm ? { time: tm.time } : {}), from: i, to: tm?.to ?? dm.to }
      : tm ? { date: tm.date ?? ctx.today, time: tm.time, from: i, to: tm.to } : null
    if (m && (!best || m.to > best.to)) best = m
  }
  return best
}

/** A "by" word followed by a time ("by 5pm"): a due time, the word removed with it (quick-add-by-deadline D2). */
export function matchByTimeAt(tokens: readonly Token[], i: number, ctx: DateContext): TimeMatch | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: TimeMatch | null = null
  for (const v of ctx.vocabs) {
    const n = phraseAt(tokens, i, v.byWords, `${v.code}:by`)
    const tm = n ? matchTimeAt(tokens, i + n, ctx) : null
    if (tm && (!best || tm.to > best.to)) best = { ...tm, from: i }
  }
  return best
}

export function matchDateAt(tokens: readonly Token[], i: number, ctx: DateContext): DateMatch | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: DateMatch | null = null
  const consider = (m: DateMatch | null) => {
    if (m && (!best || m.to > best.to)) best = m
  }
  for (const v of ctx.vocabs) {
    consider(dayWordAt(tokens, i, v, ctx))
    // Optional leading preposition / article ("on", "am", "le"), only with a phrase after it.
    const pre = phraseAt(tokens, i, v.before, `${v.code}:before`)
    for (const j of pre ? [i + pre, i] : [i]) {
      const wrap = (m: { date: string; n: number } | null, skip = 0): DateMatch | null => (m ? { date: m.date, from: i, to: j + skip + m.n } : null)
      const wdp = weekdayPhraseAt(tokens, j, v, ctx)
      consider(wrap(wdp))
      // A weekday alone before a full date names that date ("ma 1 mrt", "Monday, March 3").
      if (wdp?.n === 1) consider(wrap(fullDateAt(tokens, j + 1, v, ctx), 1))
      consider(wrap(ordinalWeekdayAt(tokens, j, v, ctx)))
      consider(wrap(nextPeriodAt(tokens, j, v, ctx)))
      consider(wrap(inPeriodAt(tokens, j, v, ctx)))
      const md = monthDayAt(tokens, j, v, ctx)
      // A month name alone is a weak date, and none at all right after "from",
      // "since", "of", "for" ("invoices from September", D2).
      if (md && md.n === 1 && !(j === i && monthTextBefore(tokens, i, ctx))) consider({ ...wrap(md)!, bare: true })
      else if (md && md.n > 1) consider(wrap(md))
      consider(wrap(numericDateAt(tokens, j, ctx)))
    }
  }
  return best
}

/** The token before `i` is a word after which a month name alone stays text, in any active language. */
function monthTextBefore(tokens: readonly Token[], i: number, ctx: DateContext): boolean {
  const prev = tokens[i - 1]
  return !!prev && !prev.quoted && ctx.vocabs.some((v) => phraseAt(tokens, i - 1, v.monthTextBefore, `${v.code}:mtb`) === 1)
}

function dayWordAt(tokens: readonly Token[], i: number, v: Vocabulary, ctx: DateContext): DateMatch | null {
  const hit = lookupAt(tokens, i, v.dayWords, `${v.code}:day`)
  return hit ? { date: addDaysISO(ctx.today, hit.value), from: i, to: i + hit.n } : null
}

function weekdayPhraseAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  let k = j
  let qualifier: 'next' | 'this' | null = null
  const nb = phraseAt(tokens, k, v.nextBefore, `${v.code}:nb`)
  const tb = nb ? 0 : phraseAt(tokens, k, v.thisBefore, `${v.code}:tb`)
  if (nb) {
    qualifier = 'next'
    k += nb
  } else if (tb) {
    qualifier = 'this'
    k += tb
  }
  const wd = weekdayAt(tokens, k, v)
  if (wd < 0) return null
  k += 1
  if (!qualifier) {
    const na = phraseAt(tokens, k, v.nextAfter, `${v.code}:na`)
    if (na) {
      qualifier = 'next'
      k += na
    }
  }
  const date = qualifier === 'next' ? nextNextWeekday(ctx.today, wd, ctx.weekStart) : nextWeekday(ctx.today, wd)
  return { date, n: k - j }
}

// ---------- ordinal weekdays (quick-add-nth-weekday D1, D3) ----------

/**
 * A number from 1 to 4 with an ordinal suffix: `DAY_RE`'s suffixes plus the French
 * `e`, `ème` and `re`. Used only before a weekday, so "2e" is a day number nowhere else.
 * A bare number is a count, never an ordinal.
 */
const ORDINAL_RE = /^([1-4])(?:st|nd|rd|th|er|re|eme|e|de|ste|o|a|º|°|ª|\.)$/

/**
 * An ordinal directly before a weekday at token i: an ordinal word, a word of
 * `ordinalsBeforeWeekday` (Portuguese "segunda", not when a list separator
 * follows it), or a suffixed number from 1 to 4. The value is 1–4, or -1 for last.
 * The weekday itself is not consumed.
 */
export function weekdayOrdinalAt(
  tokens: readonly Token[], i: number, v: Vocabulary, isWeekday: (k: number) => boolean,
): { n: number; value: number } | null {
  const t = tokens[i]
  if (!t || t.quoted) return null
  // "segunda, quarta" and "3rd, Friday" are lists, not ordinal weekdays.
  const direct = (n: number) => !/[,;]$/.test(tokens[i + n - 1].text) && isWeekday(i + n)
  const num = ORDINAL_RE.exec(t.norm)
  if (num) return direct(1) ? { n: 1, value: Number(num[1]) } : null
  const word = lookupAt(tokens, i, v.ordinals, `${v.code}:ord`)
  if (word && direct(word.n)) return word
  const pre = lookupAt(tokens, i, v.ordinalsBeforeWeekday, `${v.code}:ordwd`)
  return pre && direct(pre.n) ? pre : null
}

/**
 * A suffixed number above four directly before a weekday ("5th Friday"): no fifth
 * weekday is offered, so parse() keeps the two tokens literal as a unit instead of
 * reading the weekday alone (quick-add-nth-weekday D1). Returns the token count, or 0.
 */
export function ordinalOutOfRangeAt(tokens: readonly Token[], i: number, ctx: DateContext): number {
  const t = tokens[i]
  if (!t || t.quoted || dayOrdinal(t) <= 4 || /[,;]$/.test(t.text)) return 0
  return ctx.vocabs.some((v) => weekdayAt(tokens, i + 1, v) >= 0) ? 2 : 0
}

/** Tokens at k of an "of the month" phrase in any active language, or 0. */
export function ofMonthAt(tokens: readonly Token[], k: number, ctx: DateContext): number {
  let n = 0
  for (const w of ctx.vocabs) n = Math.max(n, phraseAt(tokens, k, w.ofMonthWords, `${w.code}:ofmonth`))
  return n
}

/**
 * [article] ordinal weekday [of MONTH [YEAR] | of the month]: that weekday of this
 * month, or of the next once it has passed; with a month, this year or the next;
 * with a year, that year only.
 */
function ordinalWeekdayAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  let k = j + phraseAt(tokens, j, v.ordinalArticles, `${v.code}:ordart`)
  const ord = weekdayOrdinalAt(tokens, k, v, (w) => weekdayAt(tokens, w, v) >= 0)
  if (!ord) return null
  k += ord.n
  const wd = weekdayAt(tokens, k, v) + 1
  k += 1
  const [ty, tm] = fromISO(ctx.today)
  const of = phraseAt(tokens, k, v.ordinalOf, `${v.code}:ordof`)
  const month = of ? monthAt(tokens, k + of, v, true) : 0
  if (month) {
    k += of + 1
    const year = yearAt(tokens[k])
    if (year) return { date: nthWeekdayDate(year, month, ord.value, wd), n: k + 1 - j }
    const date = nthWeekdayDate(ty, month, ord.value, wd)
    return { date: date >= ctx.today ? date : nthWeekdayDate(ty + 1, month, ord.value, wd), n: k - j }
  }
  k += ofMonthAt(tokens, k, ctx)
  const date = nthWeekdayDate(ty, tm, ord.value, wd)
  if (date >= ctx.today) return { date, n: k - j }
  return { date: tm === 12 ? nthWeekdayDate(ty + 1, 1, ord.value, wd) : nthWeekdayDate(ty, tm + 1, ord.value, wd), n: k - j }
}

function nextPeriodAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  let k = j
  const nb = phraseAt(tokens, k, v.nextBefore, `${v.code}:nb`)
  k += nb
  const unit = unitAt(tokens, k, v)
  if (!unit || (unit.unit !== 'week' && unit.unit !== 'month')) return null
  k += unit.n
  if (!nb) {
    const na = phraseAt(tokens, k, v.nextAfter, `${v.code}:na`)
    if (!na) return null
    k += na
  }
  return { date: unit.unit === 'week' ? startOfNextWeek(ctx.today, ctx.weekStart) : startOfNextMonth(ctx.today), n: k - j }
}

function inPeriodAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  const inN = phraseAt(tokens, j, v.inWords, `${v.code}:in`)
  if (!inN) return null
  const count = relativeCountAt(tokens, j + inN, v)
  if (!count) return null
  const unit = unitAt(tokens, j + inN + count.n, v)
  if (!unit || unit.unit === 'hour') return null
  const n = inN + count.n + unit.n
  switch (unit.unit) {
    case 'day':
      return { date: addDaysISO(ctx.today, count.count), n }
    case 'week':
      return { date: addDaysISO(ctx.today, 7 * count.count), n }
    case 'month':
      return { date: addMonths(ctx.today, count.count), n }
  }
}

function monthDayAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  // D [of] MONTH [YEAR]
  const d1 = dayNumber(tokens[j])
  if (d1) {
    let k = j + 1
    k += phraseAt(tokens, k, v.ofWords, `${v.code}:of`)
    const m = monthAt(tokens, k, v, true)
    if (m) {
      k += 1
      const y = yearAt(tokens[k])
      if (y) k += 1
      const date = resolveMonthDay(ctx.today, y, m, d1)
      return date ? { date, n: k - j } : null
    }
  }
  // MONTH D [YEAR]  |  MONTH (full name alone → the 1st)
  const mAbbr = monthAt(tokens, j, v, true)
  if (mAbbr) {
    const d2 = dayNumber(tokens[j + 1])
    if (d2) {
      let k = j + 2
      const y = yearAt(tokens[k])
      if (y) k += 1
      const date = resolveMonthDay(ctx.today, y, mAbbr, d2)
      return date ? { date, n: k - j } : null
    }
    const mFull = monthAt(tokens, j, v, false)
    if (mFull) {
      const date = resolveMonthDay(ctx.today, 0, mFull, 1)
      return date ? { date, n: 1 } : null
    }
  }
  return null
}

/** A day and month ("1 mrt", "March 3", with a year or not) or a numeric date at j; a month alone is not one. */
function fullDateAt(tokens: readonly Token[], j: number, v: Vocabulary, ctx: DateContext): { date: string; n: number } | null {
  const md = monthDayAt(tokens, j, v, ctx)
  return md && md.n > 1 ? md : numericDateAt(tokens, j, ctx)
}

function resolveMonthDay(today: string, year: number, month: number, day: number): string | null {
  if (year) return isValidDate(year, month, day) ? toISO(year, month, day) : null
  return nextOccurrence(today, month, day)
}

/** A phrase that introduces a date ("on", "by", "until", "bis zum") ends right before token j. */
function dateWordBefore(tokens: readonly Token[], j: number, ctx: DateContext): boolean {
  for (const v of ctx.vocabs) {
    for (const [list, key] of [[v.before, 'before'], [v.byWords, 'by'], [v.untilWords, 'untilWords']] as const) {
      for (let n = 1; n <= 3 && n <= j; n++) if (phraseAt(tokens, j - n, list, `${v.code}:${key}`) === n) return true
    }
  }
  return false
}

const NUMERIC_RE = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{2}|\d{4}))?\.?$/
const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/

function numericDateAt(tokens: readonly Token[], j: number, ctx: DateContext): { date: string; n: number } | null {
  const t = tokens[j]
  if (!t || t.quoted) return null
  const iso = ISO_RE.exec(t.norm)
  if (iso) {
    const [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    return isValidDate(y, m, d) ? { date: toISO(y, m, d), n: 1 } : null
  }
  const m = NUMERIC_RE.exec(t.norm)
  if (!m) return null
  const dotted = m[2] === '.'
  // "3-4 tomatoes" is a range in a quick-add line: month first, a dashed day and month
  // without a year is a date only after "on", "by", "until" and the like ("3/4" and
  // "3-4-2027" always are). Day-first languages write "3-3" for a date (dash-ranges D1).
  if (m[2] === '-' && !m[4] && ctx.dashRanges && ctx.dayMonthOrder !== 'DM' && !dateWordBefore(tokens, j, ctx)) return null
  // A trailing dot only belongs to the German "12.11." form.
  if (t.norm.endsWith('.') && !dotted) return null
  // "9.30" is a time or a number in month/day locales; dotted dates are D.M only.
  if (dotted && ctx.dayMonthOrder !== 'DM') return null
  const a = Number(m[1])
  const b = Number(m[3])
  let year = m[4] ? Number(m[4]) : 0
  if (year && year < 100) year += 2000
  let [day, month] = ctx.dayMonthOrder === 'DM' ? [a, b] : [b, a]
  const probeYear = year || fromISO(ctx.today)[0]
  // "25/12" in a M/D locale can only mean 25 December; dotted forms are never swapped.
  if (!dotted && !isValidDate(probeYear, month, day) && isValidDate(probeYear, day, month)) [day, month] = [month, day]
  const date = resolveMonthDay(ctx.today, year, month, day)
  return date ? { date, n: 1 } : null
}

// ---------- times ----------

/**
 * Longest time phrase at token `i`: an optional "at" word followed by a clock time
 * in 24-hour ("16:30", "15h30", "15 Uhr", "at 3"), 12-hour ("3pm", "3:30 pm") or
 * named ("noon") form, or "in N hours" relative to `now`.
 */
export function matchTimeAt(tokens: readonly Token[], i: number, ctx: DateContext): TimeMatch | null {
  if (!tokens[i] || tokens[i].quoted) return null
  let best: TimeMatch | null = null
  const consider = (m: TimeMatch | null) => {
    if (m && (!best || m.to > best.to)) best = m
  }
  const anyHourSuffix = ctx.vocabs.some((v) => v.hourSuffixH)
  for (const v of ctx.vocabs) {
    consider(inTimeAt(tokens, i, v, ctx))
    const at = phraseAt(tokens, i, v.atWords, `${v.code}:at`)
    const j = i + at
    const named = lookupAt(tokens, j, v.timeWords, `${v.code}:tw`)
    if (named) consider({ time: named.value, from: i, to: j + named.n })
    const c = clockAt(tokens, j, v, { afterAt: at > 0, hourSuffix: anyHourSuffix, dotted: j === ctx.dottedAt })
    if (c) consider({ time: c.time, from: i, to: j + c.n })
    const r = rangeAt(tokens, j, at > 0)
    if (r) consider({ time: r.time, minutes: r.minutes, from: i, to: j + r.n })
  }
  return best
}

const RANGE_RE = /^(\d{1,2})(?::(\d{2}))?(am|pm|a\.m\.|p\.m\.)?[-–](\d{1,2})(?::(\d{2}))?(am|pm|a\.m\.|p\.m\.)?$/
const DASH_RE = /^[-–]/
const MERIDIEM_RE = /^(am|pm|a\.m\.|p\.m\.)$/

/**
 * A time range at token j (quick-add-time-ranges D1): "15:00-16:30", "15-16",
 * "3-4pm", "3pm-4:30pm", "9:30–11", with a hyphen or an en dash and spaces or
 * not. Up to five tokens read as one; a token joins only next to the dash or as
 * an am/pm word, so "1 3-4pm" is not "13-4pm". Two bare hours are a range only
 * after an "at" word or when the end is 13 or later ("3-4 tomatoes" stays text).
 * The range must end after it starts: one past midnight is not a range.
 */
function rangeAt(tokens: readonly Token[], j: number, afterAt: boolean): { time: string; minutes: number; n: number } | null {
  let best: { time: string; minutes: number; n: number } | null = null
  let joined = ''
  for (let n = 1; n <= 5 && j + n <= tokens.length; n++) {
    const t = tokens[j + n - 1]
    if (t.quoted) break
    if (n > 1 && !DASH_RE.test(t.norm) && !/[-–]$/.test(joined) && !MERIDIEM_RE.test(t.norm)) break
    joined += t.norm
    const r = readRange(joined, afterAt)
    if (r) best = { ...r, n }
  }
  return best
}

function readRange(s: string, afterAt: boolean): { time: string; minutes: number } | null {
  const m = RANGE_RE.exec(s)
  if (!m) return null
  const [sh, eh] = [Number(m[1]), Number(m[4])]
  const [sm, em] = [m[2] ? Number(m[2]) : 0, m[5] ? Number(m[5]) : 0]
  const [sp, ep] = [m[3]?.startsWith('p'), m[6]?.startsWith('p')]
  if (sm > 59 || em > 59) return null
  if (!m[2] && !m[3] && !m[5] && !m[6] && !afterAt && eh < 13) return null
  const hour = (h: number, pm: boolean | undefined) => (pm === undefined ? (h > 23 ? -1 : h) : h < 1 || h > 12 ? -1 : to24(h, pm))
  const [h0, h1] = [hour(sh, sp), hour(eh, ep)]
  if (h0 < 0 || h1 < 0) return null
  let start = h0 * 60 + sm
  let end = h1 * 60 + em
  // An am or pm on one end reaches the other when it keeps the start before the end ("3-4pm" is 15:00).
  if (sp === undefined && ep !== undefined && sh >= 1 && sh <= 12 && to24(sh, ep) * 60 + sm < end) start = to24(sh, ep) * 60 + sm
  if (ep === undefined && sp !== undefined && eh >= 1 && eh <= 12 && to24(eh, sp) * 60 + em > start) end = to24(eh, sp) * 60 + em
  if (end <= start) return null
  return { time: clock(Math.floor(start / 60), start % 60), minutes: end - start }
}

/** "in N hours" and "in N minutes": that clock time from now, rolling past midnight into the following days. */
function inTimeAt(tokens: readonly Token[], i: number, v: Vocabulary, ctx: DateContext): TimeMatch | null {
  if (!ctx.now) return null
  const inN = phraseAt(tokens, i, v.inWords, `${v.code}:in`)
  if (!inN) return null
  const count = relativeCountAt(tokens, i + inN, v)
  if (!count) return null
  const k = i + inN + count.n
  const unit = unitAt(tokens, k, v)
  let n: number
  let minutes: number
  if (unit && unit.unit === 'hour') {
    n = unit.n
    minutes = 60
  } else {
    n = phraseAt(tokens, k, v.units.minute, `${v.code}:unit:minute`)
    if (!n) return null
    minutes = 1
  }
  const [h, m] = ctx.now.split(':').map(Number)
  const total = h * 60 + m + count.count * minutes
  return { time: clock(Math.floor(total / 60) % 24, total % 60), date: addDaysISO(ctx.today, Math.floor(total / (24 * 60))), from: i, to: k + n }
}

const HM_RE = /^(\d{1,2}):(\d{2})(am|pm|a\.m\.|p\.m\.)?$/
const HDOTM_RE = /^(\d{1,2})\.(\d{2})$/
const H12_RE = /^(\d{1,2})(am|pm|a\.m\.|p\.m\.)$/
const HH_RE = /^(\d{1,2})h(\d{2})?$/
const H_RE = /^(\d{1,2})$/
const MIN_RE = /^[0-5]\d$/

function meridiem(tokens: readonly Token[], k: number, v: Vocabulary): { n: number; pm: boolean } | null {
  const pm = phraseAt(tokens, k, v.pm, `${v.code}:pm`)
  if (pm) return { n: pm, pm: true }
  const am = phraseAt(tokens, k, v.am, `${v.code}:am`)
  return am ? { n: am, pm: false } : null
}

/**
 * "half 4" (Dutch "om half 4", more-languages D3): half an hour before the hour,
 * 03:30, or 15:30 with a pm word after it ("'s middags"). Only after an "at"
 * word or before an am or pm word.
 */
function halfAt(tokens: readonly Token[], j: number, v: Vocabulary, afterAt: boolean): { time: string; n: number } | null {
  const half = phraseAt(tokens, j, v.halfWords, `${v.code}:half`)
  const t = tokens[j + half]
  if (!half || !t || t.quoted || !H_RE.test(t.norm)) return null
  const h = Number(t.norm)
  const ampm = meridiem(tokens, j + half + 1, v)
  if (ampm) {
    if (h < 1 || h > 12) return null
    return { time: clock(to24(h === 1 ? 12 : h - 1, ampm.pm), 30), n: half + 1 + ampm.n }
  }
  if (!afterAt || h < 1 || h > 24) return null
  return { time: clock(h - 1, 30), n: half + 1 }
}

function to24(h: number, pm: boolean): number {
  if (h === 12) return pm ? 12 : 0
  return pm ? h + 12 : h
}

/**
 * "14 h 30" or "14 h" after an "at" word: "14h30" written with spaces, as French
 * typography has it. Without the "at" word it may be a duration ("Courir 1 h 30").
 */
function spacedHourAt(tokens: readonly Token[], j: number): { time: string; n: number } | null {
  const [hour, suffix, min] = [tokens[j], tokens[j + 1], tokens[j + 2]]
  if (!suffix || suffix.quoted || suffix.norm !== 'h' || !H_RE.test(hour.norm) || Number(hour.norm) > 23) return null
  const minutes = !!min && !min.quoted && MIN_RE.test(min.norm)
  return { time: clock(Number(hour.norm), minutes ? Number(min.norm) : 0), n: minutes ? 3 : 2 }
}

function clockAt(tokens: readonly Token[], j: number, v: Vocabulary, o: { afterAt: boolean; hourSuffix: boolean; dotted?: boolean }): { time: string; n: number } | null {
  const t = tokens[j]
  if (!t || t.quoted) return null
  const half = halfAt(tokens, j, v, o.afterAt)
  if (half) return half
  const spaced = o.afterAt ? spacedHourAt(tokens, j) : null
  if (spaced) return spaced
  const s = t.norm
  let m: RegExpExecArray | null
  const hourWord = (k: number) => phraseAt(tokens, k, v.hourWords, `${v.code}:hw`)
  if ((m = HM_RE.exec(s))) {
    const h = Number(m[1])
    const min = Number(m[2])
    if (min > 59) return null
    const ampm = m[3] ? { n: 0, pm: m[3].startsWith('p') } : meridiem(tokens, j + 1, v)
    if (ampm) {
      if (h < 1 || h > 12) return null
      return { time: clock(to24(h, ampm.pm), min), n: 1 + ampm.n }
    }
    if (h > 23) return null
    return { time: clock(h, min), n: 1 + hourWord(j + 1) }
  }
  if ((m = HDOTM_RE.exec(s))) {
    const h = Number(m[1])
    const min = Number(m[2])
    const hw = hourWord(j + 1)
    if ((!o.afterAt && !o.dotted && !hw) || h > 23 || min > 59) return null
    const suffix = v.dottedClockMeridiem && meridiem(tokens, j + 1 + hw, v)
    if (suffix && h >= 1 && h <= 12) return { time: clock(to24(h, suffix.pm), min), n: 1 + hw + suffix.n }
    return { time: clock(h, min), n: 1 + hw }
  }
  if ((m = H12_RE.exec(s))) {
    const h = Number(m[1])
    if (h < 1 || h > 12) return null
    return { time: clock(to24(h, m[2].startsWith('p')), 0), n: 1 }
  }
  if ((m = HH_RE.exec(s))) {
    const h = Number(m[1])
    const min = m[2] ? Number(m[2]) : 0
    if (h > 23 || min > 59) return null
    if (!m[2] && !o.afterAt && !o.hourSuffix) return null
    return { time: clock(h, min), n: 1 }
  }
  if ((m = H_RE.exec(s))) {
    const h = Number(m[1])
    const ampm = meridiem(tokens, j + 1, v)
    if (ampm) {
      if (h < 1 || h > 12) return null
      return { time: clock(to24(h, ampm.pm), 0), n: 1 + ampm.n }
    }
    const hw = hourWord(j + 1)
    // "3 uur 's middags": an am or pm word after the hour word.
    const late = hw ? meridiem(tokens, j + 1 + hw, v) : null
    if (late && h >= 1 && h <= 12) return { time: clock(to24(h, late.pm), 0), n: 1 + hw + late.n }
    if ((!o.afterAt && !hw) || h > 23) return null
    return { time: clock(h, 0), n: 1 + hw }
  }
  return null
}
