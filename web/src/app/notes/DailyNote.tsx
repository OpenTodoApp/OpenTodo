// A daily note (OpenSpec change daily-notes): the note of one day, opened at
// /notes/day/<day>. A day with a note shows it as any note, with ‹ and › (and
// [ and ] outside text fields) to the previous and next day. A day without one
// shows its draft, the filled template, and writes the note only at the first
// change (D3): the key typed or the text pasted is applied once the editor opens.
import { Suspense, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { dailyDraft, dailyNoteId, dailyTemplateOf, dailyTitle, ensureDailyNote, shiftDay, type DailyDraft } from '../../lib/dailyNotes'
import { t } from '../../lib/i18n'
import { useUserPrefsRow } from '../../lib/localData'
import { useNoteRow, useNoteRows } from '../../lib/noteRows'
import { useMe } from '../../lib/sharing'
import { useAction } from '../../lib/useAction'
import { useLoaded } from '../../lib/useLoaded'
import { Button, IconButton, PageBody, PageHeader, Popover } from '../../ui'
import { lazy } from '../../lib/lazy'
import { act } from '../actionError'
import { Markdown } from '../Markdown'
import { navigate } from '../router'
import { useShortcutScope } from '../shortcuts'
import { NoteActions, NoteForm, NoteSheetPage, typeOnOpen } from './NoteEditor'
import { useNoteEditable } from './NoteTitleInput'

const toList = () => navigate({ view: 'notes' })
const goDay = (day: string) => navigate({ view: 'notes', day }, { replace: true })

/** [ and ] outside text fields: the previous and the next day. */
function useDayKeys(day: string) {
  useShortcutScope('view', {
    'notes.day-prev': () => goDay(shiftDay(day, -1)),
    'notes.day-next': () => goDay(shiftDay(day, 1)),
  }, { view: 'notes' })
}

// The month of the journal (note-journal D2): its own chunk, loaded on the first open.
const JournalMonth = lazy(() => import('./Journal').then((m) => ({ default: m.JournalMonth })))

/** The month to jump to another day, its days with a note marked, and the way to the journal (note-journal D2). */
function DayPicker({ day }: { day: string }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <IconButton ref={anchor} size="sm" icon="calendar-days" label={t('Choose a day')} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-daily-pick />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Choose a day')} width="sm:w-72" className="space-y-2 p-3">
        <Suspense fallback={null}><JournalMonth value={day} onPick={(d) => { setOpen(false); goDay(d) }} /></Suspense>
        <Button variant="ghost" size="sm" icon="book-open" className="w-full" onClick={() => { setOpen(false); navigate({ view: 'notes', journal: true }) }} data-daily-journal>{t('Journal')}</Button>
      </Popover>
    </>
  )
}

/** The month, ‹ and › in the note's header. */
function DayNav({ day }: { day: string }) {
  return (
    <span className="inline-flex items-center" data-daily-nav>
      <DayPicker day={day} />
      <IconButton size="sm" icon="chevron-left" label={t('Previous day')} shortcut="[" onClick={() => goDay(shiftDay(day, -1))} data-daily-prev />
      <IconButton size="sm" icon="chevron-right" label={t('Next day')} shortcut="]" onClick={() => goDay(shiftDay(day, 1))} data-daily-next />
    </span>
  )
}

/** The day's note, or its draft, with the note id once the account is known. */
function useDaily(day: string) {
  const me = useMe()
  const prefs = useUserPrefsRow()
  const notes = useNoteRows()
  const id = me ? dailyNoteId(me, day) : null
  const note = useNoteRow(id, true) // One note per day for the account, whichever workspace it was written in (#3190).
  const template = dailyTemplateOf(prefs, notes)
  const key = JSON.stringify(template)
  const { data: draft } = useLoaded<DailyDraft | null>(() => dailyDraft(day, template), [day, key], { initial: null }) // eslint-disable-line react-hooks/exhaustive-deps -- the template by its content
  const live = note && !note.deleted_at ? note : null
  return { id, note: live, loading: note === undefined, draft, prefs }
}

/**
 * The draft: the filled template, ready to type; nothing is written until the
 * draft is opened for editing (D3): a tap or the first key. Focus alone (Tab)
 * writes nothing.
 * `onCreating` says while the note is being written: the draft stays until its
 * document is built, so the note's editor opens once, with every key typed
 * meanwhile (GitHub issue #3021).
 *
 * The tap matters as much as the key: a plain div with only a key handler is
 * not a text field, so nothing focuses it — on touch devices no keyboard opens
 * and no key ever arrives, and the day looks uneditable. Opening on
 * a tap too hands it to the real editor, which is a contentEditable
 * the keyboard attaches to (the same reason an existing note edits fine).
 */
export function DraftBody({ day, draft, onCreating }: { day: string; draft: DailyDraft; onCreating?: (busy: boolean) => void }) {
  const prefs = useUserPrefsRow()
  const creating = useAction()
  const typed = useRef<string | null>(null)
  const start = (text: string) => {
    if (typed.current !== null) {
      typed.current += text
      return
    }
    typed.current = text
    onCreating?.(true)
    act(creating.act(async () => {
      let written = 0
      try {
        const id = await ensureDailyNote(day, prefs, Date.now(), () => typed.current ?? '', (n) => { written = n })
        // The caret goes to the end, after any key typed while the note was written.
        if (id) typeOnOpen(id, (typed.current ?? '').slice(written))
      } finally {
        typed.current = null
        onCreating?.(false)
      }
    }))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key.length === 1 || e.key === 'Enter') {
      e.preventDefault()
      start(e.key === 'Enter' ? '' : e.key)
    }
  }
  const onPaste = (e: ClipboardEvent) => {
    e.preventDefault()
    start(e.clipboardData.getData('text/plain'))
  }
  // A tap opens the note even before a key lands: on touch there may
  // never be a keydown to start from. Keys typed while it is written still
  // accumulate in `typed` and are applied by typeOnOpen above.
  const onOpen = () => start('')
  return (
    <div className="notes-host" data-daily-draft={day}>
      <div className="notes-editor" role="textbox" aria-multiline="true" aria-label={t('Notes')} aria-busy={creating.busy || undefined} tabIndex={0} onKeyDown={onKeyDown} onPaste={onPaste} onPointerDown={onOpen}>
        {draft.description ? <Markdown source={draft.description} /> : <p className="text-faint">{t('Add notes…')}</p>}
      </div>
    </div>
  )
}

function DailyContent({ day }: { day: string }) {
  const { note, loading, draft } = useDaily(day)
  const editable = useNoteEditable(note)
  const [creating, setCreating] = useState(false)
  if (note && !(creating && draft)) return <NoteForm note={note} readOnly={!editable} />
  if (loading || !draft) return null
  return (
    <div className="note-form" data-daily-day={day}>
      <h2 className="note-title user-text">{draft.title}</h2>
      <DraftBody day={day} draft={draft} onCreating={setCreating} />
    </div>
  )
}

function DailyActions({ day }: { day: string }) {
  const { note } = useDaily(day)
  const editable = useNoteEditable(note)
  return <><DayNav day={day} />{note && <NoteActions note={note} editable={editable} />}</>
}

/** The daily note as a page, at every width (notes-atlas D1). */
export function DailyNotePage({ day }: { day: string }) {
  useDayKeys(day)
  return (
    <PageBody width="wide" className="note-page-body" data-daily-note={day}>
      <PageHeader title={dailyTitle(day)} titleInBody back={{ label: t('Notes'), onClick: toList }} menu={<DailyActions day={day} />} />
      <NoteSheetPage><DailyContent day={day} /></NoteSheetPage>
    </PageBody>
  )
}

