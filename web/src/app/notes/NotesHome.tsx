// The first sheets of the wall (OpenSpec changes notes-atlas D2, notes-sheets D2): what
// matters now. Today: the day's note, with a field that adds a line to it (only while
// Daily notes is on). From your notes: the open tasks made from notes, each opening
// its task. Local data only.
import { useMemo, useState, type FormEvent } from 'react'
import { ensureDailyNote } from '../../lib/dailyNotes'
import { dailyNoteId } from '../../lib/dailyNoteId'
import { formatDate, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { uuid } from '../../lib/ids'
import { useLiveTasks } from '../../lib/liveTasks'
import { useUserPrefsRow } from '../../lib/localData'
import { noteText } from '../../lib/noteList'
import { noteOf } from '../../lib/noteOrigins'
import { useNoteRows } from '../../lib/noteRows'
import { mutate } from '../../lib/ops'
import { useMe } from '../../lib/sharing'
import { act } from '../actionError'
import { openTaskPanel } from '../panel'
import { navigate } from '../router'
import { previewOf } from './NoteRow'

/** How many open tasks From your notes lists. */
export const HOME_TASKS = 5
/** How many of the day's lines Today shows. */
const DAY_LINES = 4

/** The last lines written in a day's note: its headings and empty boxes, the template's, are left out. */
function linesOfDay(text: string): string[] {
  return text.split('\n').filter((l) => !/^\s*#{1,6}\s/.test(l)).map((l) => previewOf(l.replace(/^(\s*[-*+]\s+)\[[ xX]\]/, '$1'))).filter((l) => /[\p{L}\p{N}]/u.test(l)).slice(-DAY_LINES)
}

/** Today's daily note, while Daily notes is on: the Today sheet shows it, so the wall does not repeat it. */
export function useTodayNoteId(): string | null {
  const prefs = useUserPrefsRow()
  const me = useMe()
  return me && prefs?.daily_notes === true ? dailyNoteId(me, logicalToday()) : null
}

/** Today (D2): the day's note in two lines, and a field that adds a line to it. */
export function TodayCard() {
  const prefs = useUserPrefsRow()
  const me = useMe()
  const notes = useNoteRows()
  const day = logicalToday()
  const note = me ? notes.find((n) => n.id === dailyNoteId(me, day) && !n.deleted_at) : undefined
  const lines = useMemo(() => (note ? linesOfDay(noteText(note)) : []), [note])
  const [text, setText] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    const line = text.trim()
    if (!line) return
    setText('')
    act((async () => {
      const id = await ensureDailyNote(day, prefs)
      if (id) await mutate('note', id, { [`appends.${uuid()}`]: line })
    })())
  }
  if (prefs?.daily_notes !== true) return null
  return (
    <li>
      <section aria-label={t('Today')} className="note-sheet note-sheet--today" data-notes-today>
        <button type="button" className="note-sheet__title" onClick={() => navigate({ view: 'notes', day })}>{formatDate(day, 'heading')}</button>
        {lines.length > 0 && <div className="user-text space-y-1 text-body">{lines.map((l, i) => <p key={i} className="line-clamp-3">{l}</p>)}</div>}
        <form onSubmit={add} className="flex">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Add to today…')} aria-label={t('Add to today…')}
            className="note-sheet__add" data-notes-today-add />
        </form>
      </section>
    </li>
  )
}

/** From your notes (D2): the open tasks made from notes, newest first; each opens its task. */
export function NoteTasks() {
  const tasks = useLiveTasks()
  const notes = useNoteRows()
  const rows = useMemo(() => {
    const title = new Map(notes.map((n) => [n.id, n.title.trim()]))
    return (tasks ?? []).filter((x) => !x.deleted_at && !x.completed_at && noteOf(x))
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
      .slice(0, HOME_TASKS)
      .map((x) => ({ task: x, from: title.get(noteOf(x) as string) || t('Untitled note') }))
  }, [tasks, notes])
  if (rows.length === 0) return null
  return (
    <li><section aria-labelledby="notes-home-tasks" className="note-sheet note-sheet--tasks" data-notes-home-tasks>
      <h2 id="notes-home-tasks" className="note-sheet__title">{t('From your notes')}</h2>
      <ul className="space-y-0.5">
        {rows.map(({ task, from }) => (
          <li key={task.id}>
            <button type="button" className="flex w-full items-center gap-2.5 rounded-control px-1 py-1.5 text-start hover:bg-hover" onClick={() => openTaskPanel(task.id)}>
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border-2 border-input" />
              <span className="user-text min-w-0 flex-1 truncate text-body text-default">{task.title}</span>
              <span className="sr-only">{from}</span>
            </button>
          </li>
        ))}
      </ul>
    </section></li>
  )
}
