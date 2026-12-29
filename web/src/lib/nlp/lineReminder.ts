// Quick add's reminder tool writes into the line (OpenSpec change quick-add-reminder, D2):
// a picked reminder becomes words the parser reads back as exactly that reminder ("remind
// me 1 hour before", "erinnere mich 1 Stunde davor"), so the chip, the preview and the
// saved task come from parsing as typed words do. As the date tool's words (lineDue), each
// worded form is kept only when parsing it gives the picked reminder back, in the line's
// first language that has one; English, always active, is the last resort.
import { duePhrase } from './lineDue'
import { parse, type ParseContext } from './parse'
import { describeOffset, type ReminderPhrase } from './reminders'
import { VOCABULARIES, vocabularyLanguages } from './vocab'
import type { Vocabulary } from './vocab'

type Context = Omit<ParseContext, 'dismissed'>

const UNITS = [['day', 1440], ['hour', 60], ['minute', 1]] as const
// Languages that write nouns with a capital ("1 Stunde davor").
const CAPITALISED = new Set(['de'])
// The unit's form after a count where the vocabulary's first forms are not it, by the count's
// plural category: a case after the count ("15 minut", "1 godzinę") or no plural (Turkish "15 dakika").
const FORM: Record<string, string> = {
  'ru:minute:one': 'минуту', 'ru:minute:many': 'минут', 'ru:minute:few': 'минуты',
  'pl:minute:many': 'minut', 'pl:minute:one': 'minutę', 'pl:hour:one': 'godzinę', 'pl:day:one': 'dzień',
  'lv:minute:zero': 'minūtes', 'lv:minute:other': 'minūtes', 'lv:minute:one': 'minūti', 'lv:hour:one': 'stundu', 'lv:day:one': 'dienu',
  'tr:minute:other': 'dakika', 'tr:hour:other': 'saat', 'tr:day:other': 'gün',
}

export function sameReminder(a: ReminderPhrase, b: ReminderPhrase): boolean {
  if (a.kind === 'offset') return b.kind === 'offset' && a.minutes === b.minutes
  return b.kind === 'moment' && a.date === b.date && a.time === b.time
}

/** The bodies a reminder may be worded with in `v`, preferred first (without the reminder word). */
function bodies(r: ReminderPhrase, v: Vocabulary, ctx: Context): string[] {
  if (r.kind === 'moment') return [r.date ? duePhrase({ date: r.date, time: r.time }, ctx) : r.time]
  if (r.minutes === 0) return v.dueTimeWords
  const a = Math.abs(r.minutes)
  const [unit, size] = UNITS.find(([, m]) => a % m === 0)!
  const n = a / size
  const forms = v.units[unit]
  // The plural first for more than one ("15 minutes"); the chip's words in the interface language last.
  const form = FORM[`${v.code}:${unit}:${new Intl.PluralRules(v.code).select(n)}`]
  const ordered = [...(form ? [form] : []), ...(n === 1 ? forms : [...forms.slice(1), forms[0]])]
  const cap = (s: string) => (CAPITALISED.has(v.code) ? s.charAt(0).toUpperCase() + s.slice(1) : s)
  const words = r.minutes < 0 ? v.beforeWords : v.afterWords
  return [...words.flatMap((w) => ordered.map((u) => `${n} ${cap(u)} ${w}`)), describeOffset(r.minutes)]
}

/** The words, reminder word included, that the parser reads back as `r`; null when no language has them. */
export function reminderPhrase(r: ReminderPhrase, ctx: Context): string | null {
  // The same few presets are worded on every keystroke of the native sheet: keep their words.
  const key = `${ctx.today}|${ctx.languages.join(',')}|${ctx.weekStart}|${JSON.stringify(r)}`
  if (PHRASES.has(key)) return PHRASES.get(key)!
  if (PHRASES.size > 200) PHRASES.clear()
  const phrase = findPhrase(r, ctx)
  PHRASES.set(key, phrase)
  return phrase
}

const PHRASES = new Map<string, string | null>()

function findPhrase(r: ReminderPhrase, ctx: Context): string | null {
  const reads = (phrase: string) => {
    const p = parse(`x ${phrase}`, { ...ctx, dismissed: [] })
    return p.title === 'x' && p.reminders.length === 1 && sameReminder(p.reminders[0], r)
  }
  for (const code of vocabularyLanguages(ctx.languages)) {
    const v = VOCABULARIES[code]
    for (const body of bodies(r, v, ctx)) {
      for (const word of v.remindWords) {
        const phrase = `${word} ${body}`
        if (reads(phrase)) return phrase
      }
    }
  }
  return null
}

/** The reminder word that starts a phrase typed by hand (Custom…), in the line's first language. */
export function reminderWord(ctx: Context): string {
  return VOCABULARIES[vocabularyLanguages(ctx.languages)[0]].remindWords[0]
}

/**
 * The line with `r` worded at its end, after one space; the line as it is when it already
 * has that reminder (`existing`, the line's reminders) or when no words read back as it.
 */
export function withReminder(line: string, existing: readonly ReminderPhrase[], r: ReminderPhrase, ctx: Context): string {
  if (existing.some((e) => sameReminder(e, r))) return line
  const phrase = reminderPhrase(r, ctx)
  if (!phrase) return line
  const rest = line.trimEnd()
  return `${rest}${rest ? ' ' : ''}${phrase}`
}
