// A note's Details (OpenSpec change notes-studio, design D3): what the note holds and
// where it stands, in one place. Outline (its headings; a pick scrolls to one),
// Connections (what it links to and what links to it), Versions (from the server's
// history; a pick opens the versions dialog there) and Info (words, tasks, dates).
// A column beside the note on a wide computer panel, over the note's end on a narrow one,
// a sheet on a phone. Lazy chunk, loaded when Details is first shown.
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import { t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { projectName, useLinkIndex, type Reference } from '../../lib/noteLinks'
import { noteText, updatedOf } from '../../lib/noteList'
import { tasksFromNote } from '../../lib/noteOrigins'
import type { Note } from '../../lib/types'
import { Dialog, Icon, SegmentedControl, Skeleton } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { ReferenceRow } from '../LinkedReferences'
import { useNoteVersions, useVersionAuthor } from './NoteVersionsDialog'

const NoteVersionsDialog = lazy(() => import('./NoteVersionsDialog'))

type Tab = 'outline' | 'links' | 'versions' | 'info'
export type DetailsPlace = 'column' | 'over' | 'sheet' | 'margin'

/** The headings of the note's Markdown, levels 1 to 3, outside code fences. */
export function headingsOf(markdown: string): { level: 1 | 2 | 3; text: string }[] {
  const out: { level: 1 | 2 | 3; text: string }[] = []
  let fence = false
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue }
    if (fence) continue
    const m = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
    if (m) out.push({ level: m[1].length as 1 | 2 | 3, text: m[2].replace(/[*_`~]/g, '') })
  }
  return out
}

/** Words in the note's text, Markdown marks and link addresses left out. */
export function wordsIn(markdown: string): number {
  const plain = markdown.replace(/\]\([^)]*\)/g, ']').replace(/[#>*_`~[\]!|-]/g, ' ')
  return plain.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

/** Scrolls the open note to its n-th heading and puts the caret there. */
function goToHeading(noteId: string, n: number) {
  const form = document.querySelector(`[data-note-form="${CSS.escape(noteId)}"]`)
  const el = form?.querySelectorAll<HTMLElement>('.notes-editor :is(h1, h2, h3)')[n]
  el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}

const INDENT = { 1: 'ps-2', 2: 'ps-5', 3: 'ps-8' } as const

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1.5 text-meta text-muted">{children}</p>
}

function Group({ heading, rows, bare = false }: { heading: string; rows: readonly Reference[]; /** The margin leaves out each row's project, for room (notes-atlas D3). */ bare?: boolean }) {
  if (rows.length === 0) return null
  return (
    <section aria-label={heading} className="space-y-1">
      <h3 className="linked-refs__head">{heading}<span className="text-faint tabular-nums">{rows.length}</span></h3>
      <ul className="space-y-0.5">{rows.map((r) => <ReferenceRow key={`${r.kind}:${r.id}`} r={r} project={r.kind === 'project' || bare ? null : projectName(r.projectId)} />)}</ul>
    </section>
  )
}

function Versions({ note, editable }: { note: Note; editable: boolean }) {
  const dt = useDateTimeFormat()
  const { state, versions } = useNoteVersions(note.id)
  const who = useVersionAuthor()
  const [open, setOpen] = useState<string | null>(null)
  if (state === 'loading') return <Skeleton shape="line" count={3} label={t('Loading history')} />
  if (state === 'offline') return <Empty>{t('History needs a connection to the server.')}</Empty>
  if (state === 'error') return <Empty>{t('History could not be loaded.')}</Empty>
  if (versions.length === 0) return <Empty>{t('No earlier versions yet.')}</Empty>
  return (
    <>
      <ol aria-label={t('Versions')} className="space-y-0.5">
        {versions.map((v) => (
          <li key={v.id}>
            <button type="button" className="w-full rounded-control px-2 py-1.5 text-start hover:bg-hover" onClick={() => setOpen(v.id)} data-details-version={v.id}>
              <span className="block text-body text-strong">{dt.formatInstant(v.ts, 'datetime')}</span>
              <span className="block truncate text-meta text-muted">{who(v)}</span>
            </button>
          </li>
        ))}
      </ol>
      {open && <Suspense fallback={null}><NoteVersionsDialog note={note} editable={editable} start={open} onClose={() => setOpen(null)} /></Suspense>}
    </>
  )
}

function Info({ note }: { note: Note }) {
  const dt = useDateTimeFormat()
  const all = useLiveTasks()
  const tasks = useMemo(() => (all ? tasksFromNote(all, note.id) : []), [all, note.id])
  const text = noteText(note)
  const edited = updatedOf(note._clock, ['title', 'notes_doc', 'description']) || 0
  const rows: [string, string][] = [
    [t('Words'), String(wordsIn(text))],
    [t('Tasks'), String(tasks.length)],
  ]
  if (note.created_at) rows.push([t('Created'), dt.formatInstant(note.created_at, 'datetime')])
  if (edited) rows.push([t('Last changed'), dt.formatInstant(edited, 'datetime')])
  return (
    <dl className="space-y-0.5" data-details-info>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 rounded-control px-2 py-1.5">
          <dt className="text-meta text-muted">{k}</dt><dd className="text-body tabular-nums text-strong">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Body({ note, editable }: { note: Note; editable: boolean }) {
  const [tab, setTab] = useState<Tab>('outline')
  const headings = useMemo(() => headingsOf(note.description ?? ''), [note.description])
  const live = useLinkIndex()
  const version = live?.version
  const links = useMemo(() => {
    void version
    return live ? { to: live.index.links('note', note.id), from: live.index.references('note', note.id) } : null
  }, [live, version, note.id])
  const linkCount = links ? links.to.length + links.from.length : undefined
  return (
    <div className="space-y-3" data-note-details={note.id}>
      <SegmentedControl<Tab> label={t('Details')} value={tab} onChange={setTab} fill className="w-full" options={[
        { id: 'outline', label: t('Outline'), count: headings.length || undefined },
        { id: 'links', label: t('Connections'), count: linkCount || undefined },
        { id: 'versions', label: t('Versions') },
        { id: 'info', label: t('Info') },
      ]} data-details-tabs />
      <div data-details-tab={tab}>
        {tab === 'outline' && (headings.length === 0 ? <Empty>{t('Nothing here yet.')}</Empty> : (
          <ol aria-label={t('Outline')} className="space-y-0.5">
            {headings.map((h, i) => (
              <li key={i}>
                <button type="button" onClick={() => goToHeading(note.id, i)}
                  className={`w-full truncate rounded-control py-1.5 pe-2 text-start hover:bg-hover ${INDENT[h.level]} ${h.level === 1 ? 'text-body text-strong' : 'text-body text-muted'}`}>
                  {h.text || t('Untitled heading')}
                </button>
              </li>
            ))}
          </ol>
        ))}
        {tab === 'links' && (!links ? <Skeleton shape="line" count={2} label={t('Connections')} />
          : linkCount === 0 ? <Empty>{t('Nothing here yet.')}</Empty>
            : <div className="space-y-4"><Group heading={t('Links')} rows={links.to} /><Group heading={t('Linked from')} rows={links.from} /></div>)}
        {tab === 'versions' && <Versions note={note} editable={editable} />}
        {tab === 'info' && <Info note={note} />}
      </div>
    </div>
  )
}

/**
 * The note page's margin (notes-atlas D3): what the Details tabs hold, stacked and
 * always in view beside the text, each part under a small heading: On this page,
 * Connected, History.
 */
/** The margin asks the server for versions only when the user does (notes-atlas D3): one button opens the versions dialog. */
function MarginVersions({ note, editable }: { note: Note; editable: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-label={t('Versions')}>
      <button type="button" className="flex w-full items-center gap-2 rounded-control py-1 text-start text-muted hover:text-strong" onClick={() => setOpen(true)} data-margin-versions>
        <Icon name="history" size="sm" />{t('Version history')}
      </button>
      {open && <Suspense fallback={null}><NoteVersionsDialog note={note} editable={editable} onClose={() => setOpen(false)} /></Suspense>}
    </section>
  )
}

function Margin({ note, editable }: { note: Note; editable: boolean }) {
  const headings = useMemo(() => headingsOf(note.description ?? ''), [note.description])
  const live = useLinkIndex()
  const version = live?.version
  const links = useMemo(() => {
    void version
    return live ? { to: live.index.links('note', note.id), from: live.index.references('note', note.id) } : null
  }, [live, version, note.id])
  return (
    <aside aria-label={t('Details')} className="note-margin" data-details-place="margin" data-note-details={note.id}>
      {headings.length > 0 && (
        <section aria-label={t('On this page')} className="space-y-1">
          <h3 className="note-margin__head">{t('On this page')}</h3>
          <ol className="note-margin__outline">
            {headings.map((h, i) => (
              <li key={i}><button type="button" onClick={() => goToHeading(note.id, i)} className={`w-full truncate py-1 text-start hover:text-strong ${INDENT[h.level]}`}>{h.text || t('Untitled heading')}</button></li>
            ))}
          </ol>
        </section>
      )}
      {links && links.to.length + links.from.length > 0 && (
        <section aria-label={t('Connections')} className="space-y-3">
          <h3 className="note-margin__head">{t('Connections')}</h3>
          <Group heading={t('Links')} rows={links.to} bare />
          <Group heading={t('Linked from')} rows={links.from} bare />
        </section>
      )}
      <MarginVersions note={note} editable={editable} />
      <section aria-label={t('Info')} className="space-y-1">
        <h3 className="note-margin__head">{t('Info')}</h3>
        <Info note={note} />
      </section>
    </aside>
  )
}

export default function NoteDetails({ note, editable, place, onClose }: { note: Note; editable: boolean; place: DetailsPlace; onClose: () => void }) {
  if (place === 'margin') return <Margin note={note} editable={editable} />
  if (place === 'column') {
    return (
      <aside aria-label={t('Details')} className="note-details" data-details-place="column">
        <Body note={note} editable={editable} />
      </aside>
    )
  }
  if (place === 'over') {
    // Over the note's end, without a scrim: the note stays in reach; Escape closes it.
    return (
      <div className="note-details-over">
        <aside aria-label={t('Details')} className="note-details" data-details-place="over"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
          <Body note={note} editable={editable} />
        </aside>
      </div>
    )
  }
  return (
    <Dialog title={t('Details')} placement="sheet" onClose={onClose} testId="note-details">
      <Body note={note} editable={editable} />
    </Dialog>
  )
}
