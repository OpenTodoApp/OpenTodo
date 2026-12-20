// Links to a day's note (OpenSpec change note-journal, D3): what the `[[` picker
// reads as a day. "today", "tomorrow" and "yesterday" (in the app's language or in
// English, from two letters), or any date quick add reads ("friday", "25 dec",
// "2026-12-25", in the quick-add languages). The link is made to that day's
// daily note, so it keeps pointing at the same day: a relative word is read once,
// when the link is made. Lazy chunk only (the notes editor).
import { addDaysISO } from './dates'
import { normalizeText } from './noteSearch'
import { parse, type ParseContext } from './nlp'

export interface DayWords {
  today: string
  tomorrow: string
  yesterday: string
}

const ENGLISH: DayWords = { today: 'today', tomorrow: 'tomorrow', yesterday: 'yesterday' }
const OFFSET: Record<keyof DayWords, number> = { today: 0, tomorrow: 1, yesterday: -1 }

/** The day a `[[` query names, YYYY-MM-DD, or null when it names none. */
export function dayOfQuery(query: string, ctx: Omit<ParseContext, 'dismissed' | 'projects'>, words: DayWords = ENGLISH): string | null {
  const q = normalizeText(query.trim())
  if (q.length < 2) return null
  for (const key of Object.keys(OFFSET) as (keyof DayWords)[]) {
    if ([words[key], ENGLISH[key]].some((w) => normalizeText(w).startsWith(q))) return addDaysISO(ctx.today, OFFSET[key])
  }
  const r = parse(query.trim(), { ...ctx, projects: [], dismissed: [] })
  return r.due?.date && !r.title.trim() && !r.recurrence ? r.due.date : null
}
