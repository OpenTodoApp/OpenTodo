// The home of notes (OpenSpec change notes-atlas, design D2): above All notes, what
// matters now. Today: the day's note, with a field that adds a line to it (only while
// Daily notes is on). From your notes: the open tasks made from notes, each opening
// its task. Pinned: the pinned notes as cards that say what they hold (their checklist's
// progress, and formulas, diagrams, tables, callouts, embeds). Local data only.
import { useMemo, useState, type FormEvent } from 'react'
import { ensureDailyNote, dailyTitle } from '../../lib/dailyNotes'
import { dailyNoteId } from '../../lib/dailyNoteId'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { uuid } from '../../lib/ids'
import { useLiveTasks } from '../../lib/liveTasks'
import { useUserPrefsRow } from '../../lib/localData'
import type { NoteEntry } from '../../lib/noteList'
import { noteText } from '../../lib/noteList'
import { noteOf } from '../../lib/noteOrigins'
import { useNoteRows } from '../../lib/noteRows'
import { mutate } from '../../lib/ops'
import { useMe } from '../../lib/sharing'
import type { Project } from '../../lib/types'
import { hueFor, Icon, type IconName } from '../../ui'
import { act } from '../actionError'
import { openTaskPanel } from '../panel'
import { navigate } from '../router'
import { previewOf } from './NoteRow'
import { openNote } from './openNote'

/** How many open tasks From your notes lists. */
export const HOME_TASKS = 5

/** What a note holds, read from its Markdown (D2): the chips on its card. */
export function noteHolds(text: string): { checked: number; boxes: number; kinds: ('formula' | 'diagram' | 'table' | 'callout' | 'embed')[] } {
  let checked = 0
  let boxes = 0
  for (const m of text.matchAll(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/gm)) {
    boxes++
    if (m[1] !== ' ') checked++
  }
  const kinds: ReturnType<typeof noteHolds>['kinds'] = []
  if (/^ {0,3}(```+|~~~+)\s*math\b|\$\$/m.test(text)) kinds.push('formula')
  if (/^ {0,3}(```+|~~~+)\s*mermaid\b/m.test(text)) kinds.push('diagram')
  if (/^\s*\|?\s*:?-{3,}:?\s*\|/m.test(text)) kinds.push('table')
  if (/^ {0,3}>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/im.test(text)) kinds.push('callout')
  if (/^ {0,3}!\[[^\]]*\]\(\?note=/m.test(text)) kinds.push('embed')
  return { checked, boxes, kinds }
}

const KIND: Record<ReturnType<typeof noteHolds>['kinds'][number], { icon: IconName; label: () => string }> = {
  formula: { icon: 'sigma', label: () => t('Formula') },
  diagram: { icon: 'workflow', label: () => t('Diagram') },
  table: { icon: 'table', label: () => t('Table') },
  callout: { icon: 'info', label: () => t('Callout') },
  embed: { icon: 'notebook-pen', label: () => t('Note') },
}

export function NotesHome({ pinned, projectById, updatedLabel }: { pinned: readonly NoteEntry[]; projectById: ReadonlyMap<string, Project>; updatedLabel: (entry: NoteEntry) => string }) {
  const prefs = useUserPrefsRow()
  const daily = prefs?.daily_notes === true
  return (
    <div className="notes-home" data-notes-home>
      <div className="notes-home__now">
        {daily && <TodayCard />}
        <NoteTasks />
      </div>
      {pinned.length > 0 && (
        <section aria-labelledby="notes-home-pinned" className="space-y-3">
          <h2 id="notes-home-pinned" className="notes-home__title">{t('Pinned')}</h2>
          <ul className="notes-home__cards" data-notes-pinned-cards>
            {pinned.map((e) => <li key={e.key}><PinnedCard entry={e} project={e.projectId ? projectById.get(e.projectId) ?? null : null} updated={updatedLabel(e)} /></li>)}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Today (D2): the day's note in two lines, and a field that adds a line to it. */
function TodayCard() {
  const prefs = useUserPrefsRow()
  const me = useMe()
  const notes = useNoteRows()
  const day = logicalToday()
  const note = me ? notes.find((n) => n.id === dailyNoteId(me, day) && !n.deleted_at) : undefined
  const lines = note ? previewOf(noteText(note)).slice(0, 180) : ''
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
  return (
    <section aria-label={t('Today')} className="notes-home__today" data-notes-today>
      <button type="button" className="flex items-center gap-2 text-body font-semibold text-accent" onClick={() => navigate({ view: 'notes', day })}>
        <Icon name="calendar-days" size="sm" />{t('Today')}<span className="font-normal text-muted">{dailyTitle(day)}</span>
      </button>
      {lines && <p className="user-text line-clamp-2 text-prose text-default">{lines}</p>}
      <form onSubmit={add} className="flex">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Add to today…')} aria-label={t('Add to today…')}
          className="notes-home__add" data-notes-today-add />
      </form>
    </section>
  )
}

/** From your notes (D2): the open tasks made from notes, newest first; each opens its task. */
function NoteTasks() {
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
    <section aria-labelledby="notes-home-tasks" className="notes-home__tasks" data-notes-home-tasks>
      <h2 id="notes-home-tasks" className="text-meta font-semibold text-faint">{t('From your notes')}</h2>
      <ul className="space-y-0.5">
        {rows.map(({ task, from }) => (
          <li key={task.id}>
            <button type="button" className="flex w-full items-center gap-2.5 rounded-control px-1 py-1.5 text-start hover:bg-hover" onClick={() => openTaskPanel(task.id)}>
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border-2 border-input" />
              <span className="user-text min-w-0 flex-1 truncate text-body text-default">{task.title}</span>
              <span className="user-text max-w-[40%] shrink-0 truncate text-meta text-faint">{from}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A pinned note as a card (D2): its collection, title, first words and what it holds. */
function PinnedCard({ entry, project, updated }: { entry: NoteEntry; project: Project | null; updated: string }) {
  const holds = useMemo(() => noteHolds(entry.text), [entry.text])
  const words = useMemo(() => previewOf(entry.text).slice(0, 160), [entry.text])
  const pct = holds.boxes ? Math.round((100 * holds.checked) / holds.boxes) : 0
  return (
    <button type="button" className="notes-card" onClick={() => openNote({ source: entry.source, id: entry.id })} data-note-card={entry.key}>
      <span className="flex items-center gap-2 text-meta text-muted">
        {project && <><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(project.color)} /><span className="user-text truncate">{project.name}</span></>}
        <span className="ms-auto shrink-0 text-faint">{updated}</span>
      </span>
      <span className="user-text line-clamp-2 text-h3 font-semibold text-strong">{entry.title.trim() || t('Untitled note')}</span>
      {words && <span className="user-text line-clamp-3 text-body text-muted">{words}</span>}
      {(holds.boxes > 0 || holds.kinds.length > 0) && (
        <span className="mt-auto flex flex-col gap-2 pt-1">
          {holds.boxes > 0 && (
            <span className="flex items-center gap-2 text-meta text-muted" data-note-card-progress>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken dark:bg-raised"><span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></span>
              <span className="tabular-nums">{t('{done} of {total}', { done: holds.checked, total: holds.boxes })}</span>
            </span>
          )}
          {holds.kinds.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              {holds.kinds.map((k) => <span key={k} className="notes-card__chip"><Icon name={KIND[k].icon} size="xs" />{KIND[k].label()}</span>)}
            </span>
          )}
        </span>
      )}
    </button>
  )
}
