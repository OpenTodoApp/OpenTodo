// Per-language vocabulary for the quick-add date and time grammar.
//
// Every entry is matched against tokens after `normalize()` (lower case, diacritics
// stripped, "ß" → "ss"), so vocabularies may be written with their natural spelling.
// Multi-word phrases are written with single spaces and matched across tokens.
// Abbreviations that end in "." only match tokens that also end in "." (German "Mi."),
// which keeps two-letter abbreviations from swallowing ordinary words ("do", "so").

export type DayMonthOrder = 'DM' | 'MD'

export interface MonthVocab {
  /** Full names; alone (without a day) they resolve to the first of the month. */
  names: string[]
  /** Abbreviations; only recognised next to a day number (design D4). */
  abbr: string[]
}

import type { SectorWord } from '../../sectors'

export interface Vocabulary {
  /** BCP 47 primary language subtag. */
  code: string
  /** Default interpretation of an ambiguous numeric date such as 12/11. */
  dayMonthOrder: DayMonthOrder
  /** Relative day phrases → offset in days from today (never negative). */
  dayWords: Record<string, number>
  /** Index 0 = Monday … 6 = Sunday; names and abbreviations. */
  weekdays: string[][]
  /** Index 0 = January … 11 = December. */
  months: MonthVocab[]
  /** Words that may precede a date phrase and are swallowed with it ("on", "am", "le"). */
  before: string[]
  /** Words directly before a date phrase that make it the deadline (OpenSpec change deadlines, D7). */
  deadlineWords: string[]
  /**
   * "by" words, also in `before` (OpenSpec change quick-add-by-deadline): directly
   * before a date phrase they make it the deadline, unless a time follows the date;
   * before a time, or a date with a time, they are swallowed with the due date.
   */
  byWords: string[]
  /**
   * Words directly before a date or time phrase that make it the task's start, with
   * its time if one follows (OpenSpec change quick-add-start): "start friday 9am".
   * Kept apart from `startWords`, which only give a rule its first date.
   */
  startOnWords: string[]
  /** Words that park a task when the line has no date (someday-and-evening D6). */
  somedayWords: string[]
  /**
   * Time sector phrases by the sector they mean (OpenSpec change time-sectors, D8),
   * read only while the account's switch is on and only on a line without a date:
   * "this week", "sometime next month". "next week" and "next month" alone keep
   * their date meaning, so they are only here with their "sometime" word.
   */
  sectorPhrases: Record<SectorWord, string[]>
  /** Words that make a task due today and for This Evening ("tonight"). */
  eveningWords: string[]
  /**
   * Words for the current minute (OpenSpec change quick-add-now): only as the last word
   * of the title they make a task due now, today; anywhere else they stay text.
   */
  nowWords: string[]
  /**
   * Spoken attribute words (OpenSpec change quick-add-spoken-tokens): "project Home" reads
   * as `#Home` and "label urgent" as `@urgent`, only when the name is an existing project
   * or label and the phrase ends the title, so dictation apps that cannot type # or @ work.
   */
  projectWords: string[]
  labelWords: string[]
  /**
   * Day parts (OpenSpec change day-parts, D5), only while the account uses them:
   * "this morning" and "this afternoon" make a task due today with that part, and a
   * part word directly after a date phrase ("tomorrow morning") gives that date the
   * part. A part word anywhere else stays in the title ("Morning run").
   */
  morningWords: string[]
  afternoonWords: string[]
  partWords: { morning: string[]; afternoon: string[]; evening: string[] }
  /** "next" placed before the noun ("next Wed", "nächsten Mittwoch"). */
  nextBefore: string[]
  /** "next" placed after the noun ("mardi prochain", "martes que viene"). */
  nextAfter: string[]
  /** "this" placed before the noun; resolves like the bare weekday. */
  thisBefore: string[]
  /** "in" for "in N days" ("in", "dans", "tra", "en", "em"). */
  inWords: string[]
  /** Words meaning one, for "in a week". */
  oneWords: string[]
  /** Counts written as words, two to twelve ("in two weeks", "dans deux semaines", #3625); a language without them reads digits only. */
  countWords: Record<string, number>
  /** Singular units that imply one directly after a relative-date prefix ("через тиждень"). */
  implicitOneUnits?: string[]
  /** Units for "in N <unit>" and "next <unit>"; minute and year only in reminder and recurrence phrases. */
  units: { minute: string[]; hour: string[]; day: string[]; week: string[]; month: string[]; year: string[] }
  /** "of" between day and month ("3 of February", "3 de febrero"). */
  ofWords: string[]
  /** "at" before a time ("at", "um", "à", "alle", "a las", "às"). */
  atWords: string[]
  /** Hour marker after a number ("15 Uhr", "15 heures"). */
  hourWords: string[]
  /** Whether a bare "15h" / "15h30" token is a time in this language. */
  hourSuffixH: boolean
  /** Named times of day → "HH:MM". */
  timeWords: Record<string, string>
  am: string[]
  pm: string[]
  /** "half" before an hour: half an hour before it, Dutch "om half 4" = 03:30 (more-languages D3). */
  halfWords: string[]
  /**
   * Weekday abbreviations that are also ordinary words (Dutch "ma", "zo"): a weekday
   * only after a before, every, next or this word, or before a day and month, a
   * numeric date or a time (more-languages D3).
   */
  guardedAbbreviations: string[]
  // ---- recurrence phrases (OpenSpec change quick-add-recurrence, design D2) ----
  /** Words that start a recurrence phrase ("every", "jeden", "tous les"). */
  every: string[]
  /** One-word recurrence forms → the English pattern after "every" ("daily" → "day"). */
  everyOne: Record<string, string>
  /** The collective weekday word ("weekday", "werktags", "jours ouvrés"). */
  weekdayAll: string[]
  /** Ordinal words → 1–4, or -1 for last. */
  ordinals: Record<string, number>
  /** Articles before an ordinal weekday ("the", "den"); the Romance ones are `before` words. */
  ordinalArticles: string[]
  /** "of" between an ordinal weekday and a month ("of", "im", "de", "di"). */
  ordinalOf: string[]
  /** "of the month" after an ordinal weekday or a monthly rule; changes nothing (quick-add-nth-weekday D2). */
  ofMonthWords: string[]
  /** Weekday names that are also ordinals, only directly before a weekday (Portuguese "segunda"). */
  ordinalsBeforeWeekday: Record<string, number>
  /** "and" between weekdays. */
  andWords: string[]
  /** "after completion". */
  afterCompletion: string[]
  /** "until" before a date phrase. */
  untilWords: string[]
  /** "for N times": words before and after the count. */
  timesWords: { before: string[]; after: string[] }
  /**
   * "every other" before a unit or a weekday ("every other week", "jeden zweiten
   * Freitag", "ogni due venerdì"): a repeat every 2 of that unit, every 2 weeks from
   * the weekday for a weekday (OpenSpec change quick-add-month-and-every-other, D3).
   */
  everyOther: string[]
  /** "every other" around the unit or weekday: French "un vendredi sur deux". */
  everyOtherAround: { before: string[]; after: string[] }
  // ---- around a recurrence phrase (OpenSpec change quick-add-weekday-recurrence) ----
  /** "on" between a week count and weekdays: "every 2 weeks on Saturday" (D1). */
  weekOnWords: string[]
  /** Latvian-style ordinal intervals: "katru 2. nedēļu" means every 2 weeks. */
  dottedIntervalCounts?: boolean
  /** Allow a day-part suffix after a clock-cued dotted time, e.g. kl. 9.30 om aftenen. */
  dottedClockMeridiem?: boolean
  /** A weekday may directly follow a week interval, without an "on" word. */
  bareWeekdaysAfterWeeks?: boolean
  /** Languages that write recurring days of the month as bare cardinals ("chaque 15", "todo dia 15"). */
  cardinalMonthDays?: boolean
  /** Words directly following a day-of-month number ("15-го числа", "15. datumā"). */
  monthDayAfter?: string[]
  /**
   * Connectors directly before a recurrence phrase, removed with it ("and repeat",
   * "repeating", "and then", D4). Read only when a rule follows: "Repeat the test" keeps its words.
   */
  repeatWords: string[]
  /**
   * Words before a date next to a recurrence phrase that start the series there
   * ("starting tomorrow", "from Monday", D3); the first occurrence is the rule's
   * first date on or after it. Elsewhere they stay in the title ("Work from home").
   */
  startWords: string[]
  // ---- bare months (quick-add-month-and-every-other, D2) ----
  /** Single words after which a month name alone stays text ("from September", "seit März"). */
  monthTextBefore: string[]
  // ---- reminder phrases (quick-add-recurrence, design D3) ----
  /** "remind me", "erinnere mich", "rappelle-moi". */
  remindWords: string[]
  /** "before" / "after" after a reminder offset. */
  beforeWords: string[]
  afterWords: string[]
  /**
   * The due-time phrase after a reminder word ("at due time", "zur
   * fälligkeit"): one relative reminder with offset 0 (quick-add-at-due-time, D1).
   */
  dueTimeWords: string[]
}
