// The journal (OpenSpec change note-journal): the daily notes read one after the
// other, newest first, with a month at the top whose days with a note carry a dot
// (D1, D2). A day's title opens its note; a day without one opens from the month.
// Nothing here writes. Its own chunk, loaded when the journal is opened.
import { useMemo, useState, type MouseEvent } from 'react'
import { dailyTitle } from '../../lib/dailyNotes'
import { dailyNoteId } from '../../lib/dailyNoteId'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useNoteRows } from '../../lib/noteRows'
import { useMe } from '../../lib/sharing'
import type { Note } from '../../lib/types'
import { Button, PageBody, PageHeader } from '../../ui'
import { CalendarGrid } from '../datetime/DateField'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { Markdown } from '../Markdown'
import { PanelFrame } from '../PanelFrame'
import { navigate, routePath } from '../router'

/** Days shown at first and added by Show more. */
const PAGE = 10

const toList = () => navigate({ view: 'notes' })
const openDay = (day: string) => navigate({ view: 'notes', day })

/** The account's live daily notes, newest day first: only the note whose id is the day's own (daily-notes D1). */
function dailyOf(notes: readonly Note[], me: string | null): Note[] {
  if (!me) return []
  return notes.filter((n) => n.day && !n.deleted_at && n.id === dailyNoteId(me, n.day)).sort((a, b) => (a.day! < b.day! ? 1 : -1))
}

/** The days that have a daily note, for the month's dots. */
export function useNotedDays(): ReadonlySet<string> {
  const me = useMe()
  const notes = useNoteRows()
  return useMemo(() => new Set(dailyOf(notes, me).map((n) => n.day!)), [notes, me])
}

/** The month with a dot on each day that has a note; a pick opens that day. */
export function JournalMonth({ value, onPick = openDay }: { value: string | null; onPick?: (day: string) => void }) {
  const { resolved } = useDateTimeFormat()
  const days = useNotedDays()
  return <CalendarGrid value={value} prefs={resolved} onPick={onPick} compact noted={{ days, label: t('Has a note') }} />
}

function DayEntry({ note, today }: { note: Note; today: string }) {
  const day = note.day!
  const open = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    openDay(day)
  }
  return (
    <section className="space-y-1" data-journal-day={day} aria-labelledby={`journal-${day}`}>
      <h2 id={`journal-${day}`} className="flex items-baseline gap-2 text-h3 font-semibold text-strong">
        <a href={routePath({ view: 'notes', day })} onClick={open} className="hover:underline">{dailyTitle(day)}</a>
        {day === today && <span className="text-meta font-medium text-accent">{t('Today')}</span>}
      </h2>
      {note.description?.trim()
        ? <div className="user-text text-body text-default"><Markdown source={note.description} /></div>
        : <p className="text-body text-faint">{t('Empty')}</p>}
    </section>
  )
}

function JournalBody() {
  const me = useMe()
  const notes = useNoteRows()
  const today = logicalToday()
  const days = useMemo(() => dailyOf(notes, me), [notes, me])
  const [shown, setShown] = useState(PAGE)
  const wroteToday = days.some((n) => n.day === today)
  return (
    <div className="space-y-8" data-journal>
      <div className="max-w-80"><JournalMonth value={null} /></div>
      {!wroteToday && <Button variant="secondary" icon="calendar-days" onClick={() => openDay(today)} data-journal-today>{t('Today\'s note')}</Button>}
      {days.slice(0, shown).map((n) => <DayEntry key={n.id} note={n} today={today} />)}
      {days.length > shown && <Button variant="ghost" onClick={() => setShown((s) => s + PAGE)} data-journal-more>{t('Show more')}</Button>}
    </div>
  )
}

/** The journal: in the docked panel on a computer, a page on a phone. */
export default function Journal({ docked = false }: { docked?: boolean }) {
  if (!docked) return (
    <PageBody width="form" data-journal-page>
      <PageHeader title={t('Journal')} back={{ label: t('Notes'), onClick: toList }} />
      <JournalBody />
    </PageBody>
  )
  return (
    <PanelFrame title={t('Journal')} testId="journal" onClose={toList}>
      <div className="note-column px-2 pt-2 pb-12 lg:px-4" data-note-column>
        <JournalBody />
      </div>
    </PanelFrame>
  )
}

