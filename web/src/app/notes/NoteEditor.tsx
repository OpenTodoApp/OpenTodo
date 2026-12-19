// A standalone note open for editing (OpenSpec change notes-overview, design D7):
// the title, the note editor (entity `note`: every command but mentions, images and
// Make subtask; the Formatting toggle on a computer, the touch formatting row on
// phones), then Project and Labels. In the docked panel on a computer (/notes/<id>),
// as a page on a phone. A viewer of a shared project gets it read-only, without
// conversions. The title saves on the note editor's cadence (notes-save-cadence):
// a timed save pushed later, leaving the field pushes at once.
import { Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { lazy } from '../../lib/lazy'
import { useLabels, useMembershipMap, useProjects, useUserPrefsRow } from '../../lib/localData'
import { createLabel } from '../../lib/labels'
import { useNoteRow } from '../../lib/noteRows'
import { setNoteProject, toggleNoteLabel } from '../../lib/noteOps'
import { mutate } from '../../lib/ops'
import { canEditTasks, roleOf, useMe } from '../../lib/sharing'
import { noteParent } from '../../lib/attachments'
import { requestAttach } from '../task-detail/attachRequest'
import { pushPendingNotes } from '../../lib/sync'
import type { Label, Note } from '../../lib/types'
import { resettable } from '../../lib/moduleState'
import { useResetOnChange } from '../../lib/useResetOnChange'
import { Button, ComboboxPanel, hueFor, Icon, LabelChip, PageBody, PageHeader, Popover, Tooltip } from '../../ui'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { LinkedRefs, Markdown } from '../Markdown'
import { PanelFrame } from '../PanelFrame'
import { applyPanelWidth, NOTE_PANEL_WIDTH } from '../panel'
import { PanelResizeHandle } from '../sidePanel'
import { ProjectPickerField } from '../ProjectPickerField'
import { ProjectMark } from '../ProjectMark'
import { relativeLabel } from '../task-detail/RelativeTime'
import { updatedOf } from '../../lib/noteList'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { navigate } from '../router'
import { isFavourite, setFavourite } from '../../lib/favourites'
import { deleteNote, makeTask, turnNoteIntoTask } from './noteActions'
import { NoteMenu } from './NoteRow'
import { downloadNote, printNote } from './noteExport'
import { canPrint } from '../menus/printItem'
import { shelveTickedNotes } from './NoteBulkActions'
import { NoteTasks } from './NoteTasks'
import { NoteTabs } from './NoteTabs'
import { NearbyNotes } from './NearbyNotes'
import { openConnections, useConnected } from '../signals'
import { useRules } from '../../lib/rules/store'
import { useOnline } from '../../lib/online'
import { knownNotePage, subscribeTaskPages, taskPagesVersion } from '../../lib/taskPages'
import { attachmentsRowChunk, notesEditorChunk } from './noteEditorChunks'
import { composing } from '../../lib/composeKey'
import { readString, writeString } from '../../lib/deviceStorage'
import type { DetailsPlace } from './NoteDetails'

// The editor and a standalone note's files (note-attachments D5) load with chunks of their
// own; once in, the form renders them without suspending (noteEditorChunks.ts, issue 1580).
const LazyNotesEditor = lazy(() => notesEditorChunk.load().then((c) => ({ default: c })))
const LazyAttachmentsRow = lazy(() => attachmentsRowChunk.load().then((c) => ({ default: c })))
// Publishing a note page (note-public-links): loaded when the dialog opens.
const NotePageDialog = lazy(() => import('./NotePageDialog'))
// A note's versions (note-versions): loaded when they are asked for.
const NoteVersionsDialog = lazy(() => import('./NoteVersionsDialog'))
// A note's Details (notes-studio D3): loaded when they are first shown.
const NoteDetails = lazy(() => import('./NoteDetails'))

/** Whether the docked note shows its Details on this device (notes-studio D3). */
const DETAILS_KEY = 'opentodo.note.details'
const detailsListeners = new Set<() => void>()
let detailsShown: boolean | null = null
resettable('noteDetails', () => { detailsShown = null })
const readDetails = () => (detailsShown ??= readString(DETAILS_KEY) === '1')
function setDetailsShown(on: boolean) {
  detailsShown = on
  writeString(DETAILS_KEY, on ? '1' : null)
  for (const l of detailsListeners) l()
}
function useDetailsShown(): boolean {
  return useSyncExternalStore((l) => { detailsListeners.add(l); return () => { detailsListeners.delete(l) } }, readDetails)
}
/** The docked panel's width from which Details sit beside the note rather than over it (px). */
const DETAILS_COLUMN_PX = 720

/** One-time focus for a new note: its title, or its body when it already has a title. */
let openingFocus: { id: string; field: 'title' | 'body' } | null = null
resettable('noteBodyFocus', () => { openingFocus = null })
export function focusBodyOnOpen(id: string): void {
  openingFocus = { id, field: 'body' }
}
export function focusTitleOnOpen(id: string): void {
  openingFocus = { id, field: 'title' }
}
function takeFocusOnOpen(id: string): 'title' | 'body' | null {
  if (openingFocus?.id !== id) return null
  const { field } = openingFocus
  openingFocus = null
  return field
}

/** What a daily note's draft was typed before the note existed (daily-notes D3): applied once its editor opens. */
let pendingInput: { id: string; text: string } | null = null
resettable('notePendingInput', () => { pendingInput = null })
export function typeOnOpen(id: string, text: string): void {
  pendingInput = { id, text }
  focusBodyOnOpen(id)
}
function takePendingInput(id: string): string | undefined {
  if (pendingInput?.id !== id) return undefined
  const { text } = pendingInput
  pendingInput = null
  return text
}

/** Debounce of the title's timed save, as the note editor's (NotesEditor SAVE_MS). */
const TITLE_SAVE_MS = 400

/** Whether the signed-in account may change this note (not a viewer of its shared project). */
export function useNoteEditable(note: Pick<Note, 'project_id'> | null | undefined): boolean {
  const memberships = useMembershipMap()
  return !!note && canEditTasks(roleOf(note.project_id, memberships))
}

function TitleInput({ note, readOnly, autoFocus }: { note: Note; readOnly: boolean; autoFocus: boolean }) {
  const [value, setValue] = useState(note.title)
  const focused = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirty = useRef(false)
  // Another device's title arrives while the field is not being edited. The
  // title this field saved comes back trimmed: keep the typed text, or a space
  // typed before the pause would vanish and the next word stick to the last (#2429).
  useResetOnChange([note.id, note.title], () => {
    if (note.title === value.trim()) return
    if (!focused.current || !dirty.current) setValue(note.title)
  })
  const save = (push: 'now' | 'deferred') => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (!dirty.current) return void (push === 'now' && pushPendingNotes())
    dirty.current = false
    act(mutate('note', note.id, { title: value.trim() }, { push }))
  }
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => () => saveRef.current('now'), [note.id])
  if (readOnly) return <h2 className="user-text text-h1 text-strong" data-note-title-field>{note.title.trim() || t('Untitled note')}</h2>
  return (
    // A textarea one line tall that grows with the title, so a long title wraps instead of scrolling (notes-foglio D2).
    <textarea rows={1} className="user-text block w-full min-w-0 resize-none overflow-hidden rounded-control bg-transparent px-1 py-1 text-h1 font-semibold text-strong [field-sizing:content] placeholder:text-faint focus-visible:outline-2 focus-visible:outline-focus"
      aria-label={t('Title')} placeholder={t('Untitled note')} value={value} maxLength={500} autoFocus={autoFocus} data-note-title-field
      onFocus={() => { focused.current = true }}
      onChange={(e) => {
        setValue(e.target.value.replace(/[\r\n]+/g, ' '))
        dirty.current = true
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => saveRef.current('deferred'), TITLE_SAVE_MS)
      }}
      onKeyDown={(e) => {
        if (composing(e)) return
        // Enter moves on to the note, as a title does.
        if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget.closest('[data-note-form]')?.querySelector('.notes-editor') as HTMLElement | null)?.focus() }
      }}
      onBlur={() => { focused.current = false; save('now') }} />
  )
}

/** The note's labels as chips under the title, then Label to add one (notes-foglio D2). */
function LabelsField({ note, readOnly, labels }: { note: Note; readOnly: boolean; labels: readonly Label[] }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const byId = new Map(labels.map((l) => [l.id, l]))
  const chosen = (note.labels ?? []).map((id) => byId.get(id)).filter((l): l is Label => !!l && !l.deleted_at)
  return (
    <>
      {chosen.map((l) => <span key={l.id} data-note-labels><LabelChip name={l.name} color={l.color} onRemove={readOnly ? undefined : () => act(toggleNoteLabel(note.id, l.id))} /></span>)}
      {!readOnly && (
        <>
          <button ref={anchor} type="button" className="note-chip note-chip--add" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-note-add-label>
            <Icon name="plus" size="xs" />{t('Label')}
          </button>
          <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Labels')} align="start" width="sm:w-72" className="p-2">
            <ComboboxPanel<Label> label={t('Labels')} placeholder={t('Add label…')} emptyText={t('No labels yet. Type a name and press Enter.')}
              source={labels.filter((l) => !l.deleted_at)} getKey={(l) => l.id} getLabel={(l) => l.name} multiple selected={note.labels ?? []} rankContext="label"
              renderLeading={(l) => <span aria-hidden="true" className="h-2 w-2 rounded-full bg-hue-solid" data-hue={hueFor(l.color)} />}
              onPick={(l) => act(toggleNoteLabel(note.id, l.id))}
              onCreate={(name) => act((async () => toggleNoteLabel(note.id, await createLabel({ name })))())}
              onClose={() => setOpen(false)} />
          </Popover>
        </>
      )}
    </>
  )
}

/** When the note last changed, under its title. */
function Edited({ note }: { note: Note }) {
  const dt = useDateTimeFormat()
  const ts = updatedOf(note._clock, NOTE_CHANGE_FIELDS) || note.created_at || 0
  if (!ts) return null
  return <span className="text-meta text-faint" data-note-edited>{t('Edited {when}', { when: relativeLabel(ts, Date.now(), (ms) => dt.formatInstant(ms, 'date')) })}</span>
}
const NOTE_CHANGE_FIELDS = ['title', 'notes_doc', 'description', 'labels', 'project_id']

/** The note's fields: title, editor, Project, Labels. */
export function NoteForm({ note, readOnly, outline = 'auto' }: { note: Note; readOnly: boolean; /** 'menu' while the Details column shows the outline (notes-studio D3). */ outline?: 'auto' | 'menu' }) {
  const projects = useProjects()
  const labels = useLabels()
  const project = projects.find((p) => p.id === note.project_id)
  const [focus] = useState(() => takeFocusOnOpen(note.id))
  const [initialInput] = useState(() => takePendingInput(note.id))
  const [copied, setCopied] = useState(false)
  const form = useRef<HTMLDivElement>(null)
  const me = useMe()
  const role = roleOf(note.project_id, useMembershipMap())
  // Chosen once per form: a form first drawn with the lazy component keeps it, since a
  // switch to the kept one later would be another component type and remount the editor
  // (the caret or a composition in progress would be lost).
  const [NotesEditor] = useState(() => notesEditorChunk.loaded() ?? LazyNotesEditor)
  const [AttachmentsRow] = useState(() => attachmentsRowChunk.loaded() ?? LazyAttachmentsRow)
  return (
    <div ref={form} className="space-y-4" data-note-form={note.id}>
      <div className="space-y-2">
        <TitleInput note={note} readOnly={readOnly} autoFocus={focus === 'title'} />
        {/* Project and labels as chips under the title (notes-foglio D2), then when it changed. */}
        <div className="flex flex-wrap items-center gap-1.5 px-1" data-note-meta>
          {readOnly
            ? <span className="note-chip" data-note-project>{project ? <ProjectMark project={project} size="xs" /> : <Icon name="circle" size="xs" />}{project?.name ?? t('No project')}</span>
            : <span data-note-project><ProjectPickerField look="chip" label={t('Project')} projects={projects} value={note.project_id ?? null} inbox={false} noneLabel={t('No project')} rankContext="note.project"
                onChange={(id) => act(setNoteProject(note.id, id).then((next) => { if (next !== note.id) navigate({ view: 'notes', id: next }, { replace: true }) }))} /></span>}
          <LabelsField note={note} readOnly={readOnly} labels={labels} />
          <Edited note={note} />
        </div>
      </div>
      {/* The rendered body sits in a frame of its own while the editor loads, so its text takes the same room the
          editor's frame gives the corner; a code block's Copy button stays at the block's own corner. */}
      <Suspense fallback={<div className="notes-frame"><div className="notes-host" aria-busy="true"><div className="notes-editor">{note.description ? <Markdown source={note.description} taskId={noteParent(note.id)} /> : <p className="text-faint">{t('Add notes…')}</p>}</div></div></div>}>
        <NotesEditor key={note.id} note={{ ...note, entity: 'note' }} readOnly={readOnly} autoFocus={initialInput ?? (focus === 'body')} outline={outline} insert copied={copied} onCopied={() => setCopied(true)} />
      </Suspense>
      {/* Viewers attach too (note-attachments D2); nothing shows until the note has a file. */}
      <Suspense fallback={null}><AttachmentsRow taskId={noteParent(note.id)} note={note} userId={me ?? undefined} role={role} dropTarget={form} /></Suspense>
      <LinkedRefs kind="note" id={note.id} />
      <NoteTasks noteId={note.id} readOnly={readOnly} />
      <NearbyNotes noteId={note.id} />
    </div>
  )
}

/** Back to the list, which closes the panel or leaves the phone's note page. */
const toList = () => navigate({ view: 'notes' })

/** The note's menu: Pin or Unpin always (a pin is personal), the conversions when the note may change. */
export function NoteActions({ note, editable, details }: { note: Note; editable: boolean; /** The Details toggle (notes-studio D3), in place of the Versions button. */ details?: { on: boolean; toggle: () => void } }) {
  const pinned = isFavourite(useUserPrefsRow(), 'note', note.id)
  const me = useMe()
  const connected = useConnected('note', note.id)
  // Run routine…: the manual routines that run on a note (notes-in-routines).
  const rules = useRules().filter((r) => r.trigger?.kind === 'manual' && r.trigger.on === 'note')
  const online = useOnline()
  const run = (id: string) => {
    const rule = rules.find((r) => r.id === id)
    if (rule) void import('../palette/routineCommand').then((m) => m.runRoutineNow(rule, undefined, note.id))
  }
  const routines = rules.map((r) => ({ id: r.id, name: r.name }))
  // A note page (note-public-links D3): the author of a personal note, the owner or an
  // admin of a shared project; pages are server data, so offline there is no marker.
  const role = roleOf(note.project_id, useMembershipMap())
  const canPublish = role === 'owner' || role === 'admin'
  useSyncExternalStore(subscribeTaskPages, taskPagesVersion)
  const page = canPublish && online ? knownNotePage(note.id) : null
  const [pageDialog, setPageDialog] = useState(false)
  const [versions, setVersions] = useState(false)
  // An open template shows the word Template and Use template first (note-templates).
  const applyTemplate = () => void import('./TemplatePicker').then((m) => m.makeFromTemplate({ kind: 'note', note })).then((id) => { if (id) { focusBodyOnOpen(id); navigate({ view: 'notes', id }) } })
  return (
    <>
    {page && (
      <Tooltip label={t('This note has a page anyone with its link can read')}>
        <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-meta" onClick={() => setPageDialog(true)} data-page-marker>
          <Icon name="globe" size="xs" />{t('Published')}
        </Button>
      </Tooltip>
    )}
    {note.shelved_at && <span className="text-meta text-faint" data-note-shelved>{t('Shelved')}</span>}
    {note.template && (
      <>
        <span className="text-meta text-faint" data-note-template>{t('Template')}</span>
        <Button size="sm" variant="primary" onClick={applyTemplate} data-note-use-template>{t('Use template')}</Button>
      </>
    )}
    {details
      ? (
        <Tooltip label={t('Details')}>
          <Button variant="ghost" size="sm" className="touch-target px-2 py-1.5" aria-label={t('Details')} aria-pressed={details.on} onClick={details.toggle} data-note-details-toggle>
            <Icon name="panel-right" size="md" />
          </Button>
        </Tooltip>
      )
      : (
        <Tooltip label={t('Versions')}>
          <Button variant="ghost" size="sm" className="touch-target px-2 py-1.5" aria-label={t('Versions')} onClick={() => setVersions(true)} data-note-versions>
            <Icon name="history" size="md" />
          </Button>
        </Tooltip>
      )}
    <NoteMenu onAttach={me ? (kind) => requestAttach(noteParent(note.id), kind) : undefined} template={!!note.template} onTemplate={editable ? () => act(mutate('note', note.id, { template: !note.template })) : undefined} pinned={pinned} onPin={() => act(setFavourite('note', note.id, !pinned))} routines={routines} onRunRoutine={run} offline={!online}
      onConnections={connected ? () => openConnections('note', note.id) : undefined}
      onMakeTask={editable ? () => void makeTask(note.id) : undefined}
      shelved={!!note.shelved_at} onShelve={editable ? () => shelveTickedNotes([note.id], note.shelved_at ? new Set([note.id]) : undefined) : undefined}
      onTurnIntoTask={editable ? () => void turnNoteIntoTask(note.id).then((id) => { if (id) toList() }) : undefined}
      onPublish={canPublish ? () => setPageDialog(true) : undefined} published={!!page}
      onPrint={canPrint() ? () => printNote(note) : undefined} onDownload={() => downloadNote(note)}
      onDelete={editable ? () => { toList(); void deleteNote(note.id) } : undefined} />
    {pageDialog && <Suspense fallback={null}><NotePageDialog note={note} status={page} onClose={() => setPageDialog(false)} /></Suspense>}
    {versions && <Suspense fallback={null}><NoteVersionsDialog note={note} editable={editable} onClose={() => setVersions(false)} /></Suspense>}
    </>
  )
}

/**
 * While the note is docked, the root says so and carries the width this device chose
 * for it (note-pane-width D1): `:root[data-note-split]` sizes the slot from it, apart
 * from the docked task's width. Before paint, so the pane opens at its width.
 */
function useNoteSplit() {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-note-split', '')
    applyPanelWidth(NOTE_PANEL_WIDTH)
    return () => root.removeAttribute('data-note-split')
  }, [])
}

/**
 * The docked panel on a computer: a non-task occupant of the shell's panel slot, resized
 * by its left edge like the docked task (D1). The text keeps a readable column, centred
 * when the pane is wide (D2).
 */
export function NotePanel({ id }: { id: string }) {
  const note = useNoteRow(id)
  const editable = useNoteEditable(note)
  useNoteSplit()
  const details = useDetailsShown()
  // Beside the note when the panel has room for both, else a sheet over its end (D3).
  const room = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(true)
  useLayoutEffect(() => {
    const el = room.current
    if (!el) return
    const measure = () => setWide(el.getBoundingClientRect().width >= DETAILS_COLUMN_PX)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [note?.id])
  // A note that is gone (deleted here or on another device) leaves the slot.
  useEffect(() => { if (note === null || note?.deleted_at) toList() }, [note])
  if (!note || note.deleted_at) return null
  const place: DetailsPlace = wide ? 'column' : 'over'
  return (
    <PanelFrame title={t('Note')} head={<NoteTabs current={note.id} />} testId="note" onClose={toList}
      actions={<NoteActions note={note} editable={editable} details={{ on: details, toggle: () => setDetailsShown(!details) }} />}
      edge={<PanelResizeHandle store={NOTE_PANEL_WIDTH} label={t('Resize the note')} />}>
      <div ref={room} className="relative flex items-start">
        <div className="min-w-0 flex-1" data-outline-room>
          <div className="note-column px-2 pt-2 pb-12 lg:px-4" data-note-column>
            <NoteForm note={note} readOnly={!editable} outline={details && place === 'column' ? 'menu' : 'auto'} />
          </div>
        </div>
        {details && <Suspense fallback={null}><NoteDetails note={note} editable={editable} place={place} onClose={() => setDetailsShown(false)} /></Suspense>}
      </div>
    </PanelFrame>
  )
}

/** The note as a page on a phone. */
export function NotePage({ id }: { id: string }) {
  const note = useNoteRow(id)
  const editable = useNoteEditable(note)
  const [details, setDetails] = useState(false)
  if (note === undefined) return null
  if (!note || note.deleted_at) {
    return (
      <PageBody width="form">
        <PageHeader title={t('Note')} back={{ label: t('Notes'), onClick: toList }} />
        <p className="py-6 text-body text-muted">{t('This note no longer exists.')}</p>
      </PageBody>
    )
  }
  return (
    <PageBody width="form" data-note-page={id}>
      <PageHeader title={note.title.trim() || t('Untitled note')} titleInBody back={{ label: t('Notes'), onClick: toList }} menu={<NoteActions note={note} editable={editable} details={{ on: details, toggle: () => setDetails(!details) }} />} />
      <NoteForm note={note} readOnly={!editable} />
      {details && <Suspense fallback={null}><NoteDetails note={note} editable={editable} place="sheet" onClose={() => setDetails(false)} /></Suspense>}
    </PageBody>
  )
}
