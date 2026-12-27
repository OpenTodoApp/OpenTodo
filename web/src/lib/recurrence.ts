import { t } from './i18n'
// Recurrence rules (OpenSpec change recurring-tasks): parser, canonical form and
// next-occurrence calculator. Mirrors internal/recurrence/recurrence.go; both are
// checked against recurrence.vectors.json, so change them together.
//
// Dates are floating YYYY-MM-DD strings. All arithmetic runs on proleptic
// Gregorian day numbers, never on `Date`, so results do not depend on the
// device's time zone or on daylight saving changes. See docs/recurrence.md.

export const MAX_RULE_LENGTH = 200
const MAX_INTERVAL = 999
const MAX_COUNT = 10000

type Unit = 'day' | 'week' | 'month' | 'year'

export type Rule =
  | Ends & { kind: 'interval'; interval: number; unit: Unit; afterCompletion: boolean }
  | Ends & { kind: 'weekday'; days: number; afterCompletion: false }
  /** `every mon, wed`; with `interval` > 1 `every 2 weeks on saturday` (quick-add-weekday-recurrence D1). */
  | Ends & { kind: 'weekdays'; days: number; interval: number; afterCompletion: false }
  /** `every 15th`; `every 1st, 15th` (month-days-list): the days, 1–31, ascending and distinct. */
  | Ends & { kind: 'monthDay'; monthDays: number[]; afterCompletion: false }
  /** With `interval` > 1 every that many months, `every 6 months on the last day` (GitHub issue #3219). */
  | Ends & { kind: 'lastDay'; interval?: number; afterCompletion: false }
  /**
   * The ordinal-th Monday-to-Friday day of the month (1–4, or -1 for the last);
   * with `interval` > 1 every that many months, `every 6 months on the last weekday` (month-interval-weekdays).
   */
  | Ends & { kind: 'workday'; ordinal: number; interval?: number; afterCompletion: false }
  /**
   * With `month` (1–12) a yearly rule, `every last sunday of march` (yearly-weekday-of-month); without, monthly,
   * or with `interval` > 1 every that many months.
   */
  | Ends & { kind: 'nthWeekday'; ordinal: number; weekday: number; month?: number; interval?: number; afterCompletion: false }

interface Ends {
  /** YYYY-MM-DD or null. */
  until: string | null
  /** `for N times`, 0 when absent. */
  count: number
}

export type ParseResult = { ok: true; rule: Rule; canonical: string } | { ok: false; error: string }

const WEEKDAY_NAMES = ['', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const WEEKDAY_ALIASES: Record<string, number> = {
  monday: 1, mon: 1, tuesday: 2, tue: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7,
}
const WORD_ORDINALS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, last: -1 }
const MONTH_NAMES = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTH_ALIASES: Record<string, number> = { sept: 9 }
MONTH_NAMES.forEach((name, m) => {
  if (m) MONTH_ALIASES[name] = MONTH_ALIASES[name.slice(0, 3)] = m
})
const UNITS: Unit[] = ['day', 'week', 'month', 'year']

export function ordinalSuffix(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th'
  return n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
}

function numericOrdinal(tok: string): number | null {
  const m = /^([1-9][0-9]?)(st|nd|rd|th)$/.exec(tok)
  if (!m) return null
  const n = Number(m[1])
  return n <= 31 && m[2] === ordinalSuffix(n) ? n : null
}

function positiveInt(tok: string | undefined, max: number): number | null {
  if (!tok || !/^[1-9][0-9]*$/.test(tok)) return null
  const n = Number(tok)
  return n <= max ? n : null
}

const has = (o: Record<string, number>, k: string | undefined): k is string => k !== undefined && Object.prototype.hasOwnProperty.call(o, k)

class RuleError extends Error {}

/** Parse a rule; on success `canonical` is the form to store. */
export function parseRule(input: string): ParseResult {
  try {
    const rule = parseOrThrow(input)
    return { ok: true, rule, canonical: canonicalOf(rule) }
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message }
    throw e
  }
}

function parseOrThrow(input: string): Rule {
  if (input.length > MAX_RULE_LENGTH) throw new RuleError(t('longer than {n} characters', { n: MAX_RULE_LENGTH }))
  const toks = input.toLowerCase().replaceAll(',', ' , ').split(/\s+/).filter(Boolean)
  if (toks[0] !== 'every') throw new RuleError(t('must start with "every"'))
  let i = 1
  const peek = (k = 0) => toks[i + k]
  const ends: Ends = { until: null, count: 0 }
  let rule: Rule
  /** `name ((, | and | , and) name)*` from token i: the weekday mask. */
  const weekdayList = (): number => {
    let days = 0
    for (;;) {
      const item = peek()
      if (!has(WEEKDAY_ALIASES, item)) throw new RuleError(t('expected a weekday, got "{word}"', { word: item }))
      days |= 1 << WEEKDAY_ALIASES[item]
      i++
      let j = i
      if (toks[j] === ',') j++
      if (toks[j] === 'and') j++
      if (j === i) return days
      if (j >= toks.length) throw new RuleError(t('expected a weekday after the list separator'))
      i = j
    }
  }
  /** `[the] <ordinal> weekday | <weekday>` after `every N months on` (month-interval-weekdays D1); n ≤ 1 is every month. */
  const monthOn = (n: number): Rule => {
    if (peek() === 'the') i++
    const ord = numericOrdinal(peek() ?? '') ?? (has(WORD_ORDINALS, peek()) ? WORD_ORDINALS[peek()] : null)
    if (ord === null) throw new RuleError(t('expected a weekday after "{word}"', { word: 'on' }))
    if (ord > 4) throw new RuleError(t('weekday ordinal must be 1st to 4th or last'))
    const what = peek(1)
    const interval = n > 1 ? { interval: n } : {}
    let r: Rule
    if (what === 'weekday') r = { kind: 'workday', ordinal: ord, ...interval, afterCompletion: false, ...ends }
    // every 6 months on the last day (GitHub issue #3219); a numbered day is `every 15th`.
    else if (what === 'day' && ord === -1) r = { kind: 'lastDay', ...interval, afterCompletion: false, ...ends }
    else if (has(WEEKDAY_ALIASES, what)) r = { kind: 'nthWeekday', ordinal: ord, weekday: WEEKDAY_ALIASES[what], ...interval, afterCompletion: false, ...ends }
    else throw new RuleError(t('expected a weekday after "{word}"', { word: peek() }))
    i += 2
    return r
  }
  /** `1st ((, | and | , and) 15th)*` from token i (month-days-list D1): the days, ascending. */
  const monthDayList = (): number[] => {
    const days = new Set<number>()
    for (;;) {
      const d = numericOrdinal(peek() ?? '')
      if (d === null) throw new RuleError(t('unexpected "{word}"', { word: toks[i] }))
      days.add(d)
      i++
      let j = i
      if (toks[j] === ',') j++
      if (toks[j] === 'and') j++
      if (j === i) return [...days].sort((a, b) => a - b)
      if (j >= toks.length) throw new RuleError(t('unexpected "{word}"', { word: toks[i] }))
      i = j
    }
  }
  const tok = peek()
  if (tok === undefined) throw new RuleError(t('missing pattern after "every"'))
  if (tok === 'day' || tok === 'week' || tok === 'month' || tok === 'year') {
    rule = { kind: 'interval', interval: 1, unit: tok, afterCompletion: false, ...ends }
    i++
    if (tok === 'month' && peek() === 'on') {
      i++
      rule = monthOn(1)
    }
    if (tok === 'week' && peek() === 'on') {
      i++
      rule = { kind: 'weekdays', days: weekdayList(), interval: 1, afterCompletion: false, ...ends }
    }
  } else if (tok === 'weekday' || tok === 'weekdays') {
    rule = { kind: 'weekday', days: 0b00111110, afterCompletion: false, ...ends }
    i++
  } else if (/^[0-9]+$/.test(tok)) {
    const n = positiveInt(tok, MAX_INTERVAL)
    if (n === null) throw new RuleError(t('interval must be from 1 to {n}', { n: MAX_INTERVAL }))
    const singular = (peek(1) ?? '').replace(/s$/, '')
    if (!(UNITS as string[]).includes(singular)) throw new RuleError(t('expected day(s), week(s), month(s) or year(s) after {word}', { word: tok }))
    rule = { kind: 'interval', interval: n, unit: singular as Unit, afterCompletion: false, ...ends }
    i += 2
    if (singular === 'month' && peek() === 'on') {
      i++
      rule = monthOn(n)
    }
    // every N weeks on <weekdays> (quick-add-weekday-recurrence D1).
    if (singular === 'week' && peek() === 'on') {
      i++
      rule = { kind: 'weekdays', days: weekdayList(), interval: n, afterCompletion: false, ...ends }
    }
  } else if (tok === 'last' && (peek(1) === 'day' || peek(1) === 'weekday')) {
    rule = peek(1) === 'day' ? { kind: 'lastDay', afterCompletion: false, ...ends } : { kind: 'workday', ordinal: -1, afterCompletion: false, ...ends }
    i += 2
  } else if (has(WEEKDAY_ALIASES, tok)) {
    rule = { kind: 'weekdays', days: weekdayList(), interval: 1, afterCompletion: false, ...ends }
  } else {
    const word = has(WORD_ORDINALS, tok) ? WORD_ORDINALS[tok] : null
    const num = numericOrdinal(tok)
    if (word === null && num === null) throw new RuleError(t('unknown pattern "{word}"', { word: tok }))
    const next = peek(1)
    if (next === 'weekday') {
      const ordinal = num ?? word ?? 0
      if (ordinal > 4) throw new RuleError(t('weekday ordinal must be 1st to 4th or last'))
      rule = { kind: 'workday', ordinal, afterCompletion: false, ...ends }
      i += 2
    } else if (has(WEEKDAY_ALIASES, next)) {
      // One of the two is set (checked above).
      const ordinal = num ?? word ?? 0
      if (ordinal > 4) throw new RuleError(t('weekday ordinal must be 1st to 4th or last'))
      rule = { kind: 'nthWeekday', ordinal, weekday: WEEKDAY_ALIASES[next], afterCompletion: false, ...ends }
      i += 2
      // `of <month>` (or `in <month>`) makes it yearly (yearly-weekday-of-month D1).
      const monthWord = peek(1) ?? ''
      if ((peek() === 'of' || peek() === 'in') && has(MONTH_ALIASES, monthWord)) {
        rule.month = MONTH_ALIASES[monthWord]
        i += 2
      }
    } else {
      if (num === null) throw new RuleError(t('expected a weekday after "{word}"', { word: tok }))
      rule = { kind: 'monthDay', monthDays: monthDayList(), afterCompletion: false, ...ends }
    }
  }
  if (peek() === 'after') {
    if (peek(1) !== 'completion') throw new RuleError(t('expected "completion" after "after"'))
    if (rule.kind !== 'interval') throw new RuleError(t('"after completion" only applies to day, week, month and year intervals'))
    rule.afterCompletion = true
    i += 2
  }
  if (peek() === 'until') {
    const d = peek(1)
    if (d === undefined || dayNumber(d) === null) throw new RuleError(t('until needs a date YYYY-MM-DD'))
    rule.until = d
    i += 2
  } else if (peek() === 'for') {
    const n = positiveInt(peek(1), MAX_COUNT)
    if (n === null || (peek(2) !== 'times' && peek(2) !== 'time')) throw new RuleError(t('expected "for N times" with N from 1 to {n}', { n: MAX_COUNT }))
    rule.count = n
    i += 3
  }
  if (i < toks.length) throw new RuleError(t('unexpected "{word}"', { word: toks[i] }))
  return rule
}

/** The canonical text of a parsed rule (Go: Rule.Canonical). */
export function canonicalOf(r: Rule): string {
  let s = 'every '
  switch (r.kind) {
    case 'interval':
      s += r.interval === 1 ? r.unit : `${r.interval} ${r.unit}s`
      break
    case 'weekday':
      s += 'weekday'
      break
    case 'weekdays':
      if (r.interval > 1) s += `${r.interval} weeks on `
      s += WEEKDAY_NAMES.filter((_, wd) => wd > 0 && r.days & (1 << wd)).join(', ')
      break
    case 'monthDay':
      s += r.monthDays.map((d) => `${d}${ordinalSuffix(d)}`).join(', ')
      break
    case 'lastDay':
      if (monthPhased(r)) s += `${r.interval} months on the `
      s += 'last day'
      break
    case 'workday':
      if (monthPhased(r)) s += `${r.interval} months on the `
      s += `${r.ordinal < 0 ? 'last' : `${r.ordinal}${ordinalSuffix(r.ordinal)}`} weekday`
      break
    case 'nthWeekday':
      if (monthPhased(r)) s += `${r.interval} months on the `
      s += `${r.ordinal < 0 ? 'last' : `${r.ordinal}${ordinalSuffix(r.ordinal)}`} ${WEEKDAY_NAMES[r.weekday]}`
      if (r.month) s += ` of ${MONTH_NAMES[r.month]}`
      break
  }
  if (r.afterCompletion) s += ' after completion'
  if (r.until) s += ` until ${r.until}`
  if (r.count === 1) s += ' for 1 time'
  else if (r.count > 1) s += ` for ${r.count} times`
  return s
}

// ---- calendar arithmetic on day numbers (days since 1970-01-01) ----

function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const doy = Math.floor((153 * (m > 2 ? m - 3 : m + 9) + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

function civilFromDays(z: number): [number, number, number] {
  z += 719468
  const era = Math.floor(z / 146097)
  const doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const m = mp < 10 ? mp + 3 : mp - 9
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d]
}

const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)

function monthLen(y: number, m: number): number {
  if (m === 2) return isLeap(y) ? 29 : 28
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31
}

/** ISO weekday, 1 = Monday … 7 = Sunday; day 0 (1970-01-01) was a Thursday. */
const isoWeekday = (z: number) => ((((z % 7) + 7 + 3) % 7) + 1)

/** Day number of a valid YYYY-MM-DD date, or null. */
function dayNumber(s: string): number | null {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(s)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > monthLen(y, mo)) return null
  return daysFromCivil(y, mo, d)
}

function formatDate(z: number): string {
  const [y, m, d] = civilFromDays(z)
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function mustDate(s: string, what: string): number {
  const z = dayNumber(s)
  if (z === null) throw new Error(`recurrence: ${what} "${s}" is not a valid YYYY-MM-DD date`)
  return z
}

function addMonths(z: number, n: number): number {
  const [y, m, d] = civilFromDays(z)
  const idx = y * 12 + (m - 1) + n
  const ny = Math.floor(idx / 12)
  const nm = idx - ny * 12 + 1
  return daysFromCivil(ny, nm, Math.min(d, monthLen(ny, nm)))
}

function step(r: Rule & { kind: 'interval' }, anchor: number, k: number): number {
  switch (r.unit) {
    case 'week': return anchor + 7 * r.interval * k
    case 'month': return addMonths(anchor, r.interval * k)
    case 'year': return addMonths(anchor, 12 * r.interval * k)
    default: return anchor + r.interval * k
  }
}

/** The `ordinal`-th Monday-to-Friday day of month m (1–4, or -1 for the last); weekends are not counted. */
function workdayOf(y: number, m: number, ordinal: number): number {
  if (ordinal < 0) {
    let z = daysFromCivil(y, m, monthLen(y, m))
    while (isoWeekday(z) > 5) z--
    return z
  }
  let z = daysFromCivil(y, m, 1) - 1
  for (let n = 0; n < ordinal; ) {
    z++
    if (isoWeekday(z) <= 5) n++
  }
  return z
}

function nthWeekdayOf(y: number, m: number, ordinal: number, wd: number): number {
  if (ordinal < 0) {
    const z = daysFromCivil(y, m, monthLen(y, m))
    return z - ((isoWeekday(z) - wd + 7) % 7)
  }
  const first = daysFromCivil(y, m, 1)
  return first + ((wd - isoWeekday(first) + 7) % 7) + 7 * (ordinal - 1)
}

/**
 * The date of the `ordinal`-th `weekday` (1 = Monday … 7 = Sunday) of month `m`
 * of year `y`, as YYYY-MM-DD; `ordinal` is 1–4, or -1 for the last. Quick add
 * resolves one-off ordinal weekdays with it ("second Monday", quick-add-nth-weekday
 * D1), so they always agree with the first occurrence of the matching rule.
 */
export function nthWeekdayDate(y: number, m: number, ordinal: number, weekday: number): string {
  return formatDate(nthWeekdayOf(y, m, ordinal, weekday))
}

function inMonth(r: Rule, y: number, m: number): number {
  switch (r.kind) {
    case 'monthDay': return daysFromCivil(y, m, Math.min(r.monthDays[0], monthLen(y, m)))
    case 'lastDay': return daysFromCivil(y, m, monthLen(y, m))
    case 'workday': return workdayOf(y, m, r.ordinal)
    case 'nthWeekday': return nthWeekdayOf(y, m, r.ordinal, r.weekday)
    default: throw new Error('recurrence: not a month pattern')
  }
}

/** The Monday of z's ISO week. */
const weekStart = (z: number): number => z - (isoWeekday(z) - 1)

/**
 * For `every N weeks on <days>`: the first of its days strictly after z in a week
 * a multiple of N weeks from anchor's ISO week (Monday to Sunday, an RRULE with
 * WKST=MO and DTSTART = anchor). The anchor is the current due date, so a due date
 * on another weekday is an occurrence of its own and the next ones follow the rule
 * (quick-add-weekday-recurrence D2). Go: Rule.inPhaseAfter.
 */
function inPhaseAfter(r: Rule & { kind: 'weekdays' }, anchor: number, z: number): number {
  const a = weekStart(anchor)
  for (let x = z + 1; ; ) {
    const rem = ((Math.floor((weekStart(x) - a) / 7) % r.interval) + r.interval) % r.interval
    if (rem !== 0) {
      x = weekStart(x) + 7 * (r.interval - rem)
      continue
    }
    if (r.days & (1 << isoWeekday(x))) return x
    x++
  }
}

/** Whether z's month is one of an `every N months on …` rule's months, with `anchor` (the due date) setting them; true for any other rule. */
export function monthlyInPhase(r: Rule, anchor: number, z: number): boolean {
  if (!monthPhased(r)) return true
  const [ay, am] = civilFromDays(anchor)
  const [y, m] = civilFromDays(z)
  return ((((y * 12 + m) - (ay * 12 + am)) % r.interval) + r.interval) % r.interval === 0
}

/** Whether `every N weeks on <days>` schedules day z, with `anchor` (the due date) setting the week phase. */
export function weeklyInPhase(r: Rule & { kind: 'weekdays' }, anchor: number, z: number): boolean {
  if (!(r.days & (1 << isoWeekday(z)))) return false
  if (r.interval <= 1) return true
  return ((Math.floor((weekStart(z) - weekStart(anchor)) / 7) % r.interval) + r.interval) % r.interval === 0
}

type MonthPhased = Rule & { kind: 'lastDay' | 'workday' | 'nthWeekday'; interval: number }

/** A last-day or weekday-of-month rule that repeats every N > 1 months. Go: Rule.monthPhased. */
function monthPhased(r: Rule): r is MonthPhased {
  return (r.kind === 'lastDay' || r.kind === 'workday' || (r.kind === 'nthWeekday' && !r.month)) && (r.interval ?? 0) > 1
}

/**
 * For `every N months on the <ordinal> weekday`: the first of its days strictly
 * after z in a month a multiple of N months from anchor's month (an RRULE with
 * FREQ=MONTHLY;INTERVAL=N and DTSTART = anchor; month-interval-weekdays D2).
 * Go: Rule.monthInPhaseAfter.
 */
function monthInPhaseAfter(r: MonthPhased, anchor: number, z: number): number {
  const [ay, am] = civilFromDays(anchor)
  const [y, m] = civilFromDays(z)
  const a = ay * 12 + am - 1
  const n = r.interval
  let idx = y * 12 + m - 1
  idx += (((a - idx) % n) + n) % n
  for (;;) {
    const iy = Math.floor(idx / 12)
    const c = inMonth(r, iy, idx - iy * 12 + 1)
    if (c > z) return c
    idx += n
  }
}

/** First date matching the pattern strictly after day z. */
function firstAfter(r: Rule, z: number): number {
  if (monthPhased(r)) return monthInPhaseAfter(r, z, z)
  switch (r.kind) {
    case 'interval':
      return step(r, z, 1)
    case 'weekday':
    case 'weekdays':
      if (r.kind === 'weekdays' && r.interval > 1) return inPhaseAfter(r, z, z)
      for (let i = 1; i <= 7; i++) if (r.days & (1 << isoWeekday(z + i))) return z + i
      return z + 7
    default: {
      const [y, m] = civilFromDays(z)
      if (r.kind === 'nthWeekday' && r.month) {
        const c = nthWeekdayOf(y, r.month, r.ordinal, r.weekday)
        return c > z ? c : nthWeekdayOf(y + 1, r.month, r.ordinal, r.weekday)
      }
      if (r.kind === 'monthDay') {
        // Several days: the first of them, clamped, after z in z's month (month-days-list D2).
        for (const d of r.monthDays) {
          const c = daysFromCivil(y, m, Math.min(d, monthLen(y, m)))
          if (c > z) return c
        }
      } else {
        const c = inMonth(r, y, m)
        if (c > z) return c
      }
      return m === 12 ? inMonth(r, y + 1, 1) : inMonth(r, y, m + 1)
    }
  }
}

function asRule(rule: Rule | string): Rule {
  if (typeof rule !== 'string') return rule
  const p = parseRule(rule)
  if (!p.ok) throw new Error(`recurrence: ${p.error}`)
  return p.rule
}

/**
 * Next occurrence of a calendar rule: the first match strictly after `due`, or,
 * when that is already before `today`, the first match strictly after today
 * (catch-up). Interval rules keep their phase while catching up. No due = today.
 */
export function nextCalendar(rule: Rule | string, due: string | null, today: string): string {
  const r = asRule(rule)
  const item = mustDate(today, 'today')
  const d = due ? mustDate(due, 'due') : item
  let c = firstAfter(r, d)
  if (c >= item) return formatDate(c)
  if (r.kind === 'weekdays' && r.interval > 1) return formatDate(inPhaseAfter(r, d, item))
  if (monthPhased(r)) return formatDate(monthInPhaseAfter(r, d, item))
  if (r.kind !== 'interval') return formatDate(firstAfter(r, item))
  if (r.unit === 'day' || r.unit === 'week') {
    const size = r.unit === 'week' ? 7 * r.interval : r.interval
    return formatDate(d + size * (Math.floor((item - d) / size) + 1))
  }
  for (let k = 2; ; k++) {
    c = step(r, d, k)
    if (c > item) return formatDate(c)
  }
}

/**
 * The last occurrence of a calendar rule strictly after `due` and on or before
 * `target`, bounded by `until`, or null (OpenSpec change missed-occurrence-reminders,
 * design D2). Unlike nextCalendar it never catches up: it finds the occurrence days
 * a series passed while it stayed open. Interval rules count from `due`; rules
 * repeating after completion have none. Go: recurrence.Rule.Latest ("latest" vectors).
 */
export function latestOccurrence(rule: Rule | string, due: string, target: string): string | null {
  const r = asRule(rule)
  const d = dayNumber(due)
  let t = dayNumber(target)
  if (d === null || t === null || r.afterCompletion) return null
  if (r.until) {
    const u = dayNumber(r.until)
    if (u !== null && u < t) t = u
  }
  if (t <= d) return null
  if (r.kind === 'interval') {
    let k: number
    if (r.unit === 'day' || r.unit === 'week') {
      k = Math.floor((t - d) / (r.unit === 'week' ? 7 * r.interval : r.interval))
    } else {
      const [yd, md] = civilFromDays(d)
      const [yt, mt] = civilFromDays(t)
      k = Math.floor(((yt * 12 + mt) - (yd * 12 + md)) / (r.unit === 'year' ? 12 * r.interval : r.interval)) + 1
      while (k >= 1 && step(r, d, k) > t) k--
    }
    return k < 1 ? null : formatDate(step(r, d, k))
  }
  const phased = r.kind === 'weekdays' && r.interval > 1
  const months = monthPhased(r) ? r : null
  const look = phased ? 7 * r.interval + 7 : r.kind === 'weekday' || r.kind === 'weekdays' ? 8 : months ? 31 * months.interval + 31 : r.kind === 'nthWeekday' && r.month ? 370 : 32
  const next = (x: number) => (phased ? inPhaseAfter(r, d, x) : months ? monthInPhaseAfter(months, d, x) : firstAfter(r, x))
  let last = -1
  for (let c = next(Math.max(d, t - look)); c <= t; c = next(c)) last = c
  return last < 0 ? null : formatDate(last)
}

/** Next occurrence of an interval rule counted from the local completion date. */
export function nextAfterCompletion(rule: Rule | string, completedOn: string): string {
  const r = asRule(rule)
  if (r.kind !== 'interval') throw new Error('recurrence: only interval rules are completion-relative')
  return formatDate(step(r, mustDate(completedOn, 'completedOn'), 1))
}

/**
 * What completing the current occurrence does: the next due date, or null when
 * the end condition is reached and the series completes like a plain task.
 * `done` is the number of completed occurrence records already in the series.
 */
export function followingOccurrence(rule: Rule | string, due: string | null, today: string, completedOn: string, done = 0): string | null {
  const r = asRule(rule)
  const next = r.afterCompletion ? nextAfterCompletion(r, completedOn) : nextCalendar(r, due, today)
  if (r.count > 0 && done + 1 >= r.count) return null
  if (r.until && next > r.until) return null
  return next
}

/** First occurrence on or after `from`: the due date given to an undated task that gets a rule. */
export function firstOccurrence(rule: Rule | string, from: string): string {
  const r = asRule(rule)
  const z = mustDate(from, 'from')
  if (r.kind === 'interval') return from
  // `every 2 weeks on saturday`: the nearest Saturday, which then sets the week phase (and months likewise).
  return formatDate(firstAfter(r.kind === 'weekdays' || monthPhased(r) ? { ...r, interval: 1 } : r, z - 1))
}

/**
 * The rule a writer stores for a task due on `due` (the due date at write time):
 * the form a 1.0 client reads when one means the same thing (OpenSpec change
 * recurrence-1-0-compatible). 1.0 cannot parse `every N weeks on <weekdays>`, and
 * completing such a task there ends the series, so `every N weeks on <day>` whose
 * due date falls on that day is stored as `every N weeks`, which the due date
 * anchors. Several weekdays, a due date on another weekday or no due date keep the
 * new form, the only correct one. A rule that does not parse is returned as given.
 * Go: recurrence.Compatible; both run the "compatible" vectors.
 */
export function compatibleRule(rule: string, due: string | null | undefined): string {
  const p = parseRule(rule)
  if (!p.ok) return rule
  const r = p.rule
  const z = due ? dayNumber(due) : null
  if (r.kind !== 'weekdays' || r.interval <= 1 || z === null || r.days !== 1 << isoWeekday(z)) return p.canonical
  return canonicalOf({ kind: 'interval', interval: r.interval, unit: 'week', afterCompletion: false, until: r.until, count: r.count })
}

/**
 * Up to n occurrences that would follow the current one if each were completed on
 * time (calendar rules), or today and then on each due date (completion-relative),
 * stopping at the end condition. Drives the detail panel preview.
 */
export function previewOccurrences(rule: Rule | string, due: string | null, today: string, done = 0, n = 3): string[] {
  const r = asRule(rule)
  const out: string[] = []
  let cur = due
  for (let i = 1; i <= n; i++) {
    const completedOn = r.afterCompletion && i > 1 && cur ? cur : today
    const next = followingOccurrence(r, cur, today, completedOn, done + i - 1)
    if (next === null) break
    out.push(next)
    cur = next
  }
  return out
}

/** Example rules offered as suggestions in the detail panel (all documented in docs/recurrence.md). */
export const RULE_SUGGESTIONS = [
  'every day', 'every weekday', 'every week', 'every 2 weeks', 'every month', 'every 3 months', 'every year',
  'every monday', 'every mon, wed, fri', 'every 15th', 'every last day', 'every first weekday', 'every last weekday',
  'every 2nd tuesday', 'every last friday', 'every 3 days after completion', 'every week for 10 times',
]
