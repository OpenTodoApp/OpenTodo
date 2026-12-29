// One row of the Notes page (OpenSpec change notes-foglio, design D1): the kind icon, the
// title with its markers and the relative time of the last change on the first line; two
// lines of the note's text as plain text (while searching, the matched passage with its words
// highlighted) under it; then where the note lives and its labels. A note with attachments
// shows a paperclip and their number after its title (GitHub issue 1477); a standalone note's
// menu holds Pin, Turn into task and Delete (no swipe actions), and a long press opens it.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { SnippetSegment } from '../../lib/noteSearch'
import type { NoteEntry } from '../../lib/noteList'
import { firstLineOf } from '../../lib/noteCapture'
import { withoutDrawn } from '../../lib/notePreview'
import { stripMarkdown } from '../../lib/noteSearch'
import type { Label, Project } from '../../lib/types'
import { Icon, LabelChips, Menu, MenuGroup, MenuItem, type IconName } from '../../ui'
import { t } from '../../lib/i18n'
import { ProjectMark } from '../ProjectMark'
import { useAttachmentCount, useNoteAttachmentCount } from '../useCommentCounts'

export const SOURCE_ICON: Record<NoteEntry['source'], IconName> = { note: 'notebook-pen', task: 'circle-check-big', project: 'folder' }
const SOURCE_NAME: Record<NoteEntry['source'], () => string> = { note: () => t('Note'), task: () => t('Task note'), project: () => t('Project note') }

/** The snippet's segments, the matched ones in <mark>: text only, never HTML from the note. */
export function Snippet({ segments }: { segments: readonly SnippetSegment[] }) {
  return <>{segments.map((s, i) => (s.mark ? <mark key={i} className="rounded-chip bg-highlight px-0.5 text-on-highlight">{s.text}</mark> : <span key={i}>{s.text}</span>))}</>
}

export interface NoteRowProps {
  entry: NoteEntry
  /** While searching: the snippet after the title. */
  snippet?: readonly SnippetSegment[]
  project?: Pick<Project, 'name' | 'color' | 'icon'>
  labels: readonly Pick<Label, 'id' | 'name' | 'color'>[]
  /** "5 min ago", from the page's relative-time helper. */
  updated: string
  /** The absolute time, for the tooltip and assistive technology. */
  updatedTitle?: string
  /** The note open in the panel. */
  current?: boolean
  /** Under the list cursor while the search field holds text (notes-home D3): Enter opens it. */
  cursor?: boolean
  onOpen: () => void
  /** A standalone note the user may change: its menu. */
  menu?: ReactNode
  /** A note that can be ticked (notes-bulk-actions D1): its state, whether checkboxes show, and the tick (a range with Shift). */
  tick?: { ticked: boolean; shown: boolean; onTick: (range: boolean) => void }
}

/**
 * A right-click on a note row opens its menu at the pointer, as a task row's does
 * (action-menus "Right-click opens the row's menu"; issue 3965): the row holds the point,
 * and its NoteMenu places the panel there instead of at the row's More button.
 */
const NoteMenuPoint = createContext<{ anchor: RefObject<HTMLElement | null>; at: boolean; clear: () => void } | null>(null)

/** The start of a note's text as plain text, enough for two lines; `skipFirst` drops the line the title came from. */
export function previewOf(text: string, skipFirst = false): string {
  let s = withoutDrawn(text.slice(0, 1200)).slice(0, 600) // formulas and diagrams only read drawn (notes-atlas D5)
  if (skipFirst) s = s.replace(/^[^\n]*\n?/, '')
  // A callout's marker (note-callouts) is not text.
  s = s.replace(/^(\s*>\s*)\[![A-Za-z]+\][+-]?/gm, '$1')
  return stripMarkdown(s).replace(/\s+/g, ' ').trim().slice(0, 240)
}

/** The paperclip of a note with files, and how many (a row of the List, a sheet). */
export function NoteFileCount({ entry }: { entry: Pick<NoteEntry, 'source' | 'id'> }) {
  const noteFiles = useNoteAttachmentCount(entry.source === 'note' ? entry.id : '')
  const taskFiles = useAttachmentCount(entry.source === 'task' ? entry.id : '')
  const files = entry.source === 'note' ? noteFiles : entry.source === 'task' ? taskFiles : 0
  if (files === 0) return null
  return (
    <span className="flex shrink-0 items-center gap-0.5 self-center text-meta text-faint" data-note-attachments={files}>
      <Icon name="paperclip" size="xs" label={t('{n, plural, one {# attachment} other {# attachments}}', { n: files })} /><span aria-hidden>{files}</span>
    </span>
  )
}

export function NoteRow({ entry, snippet, project, labels, updated, updatedTitle, current, cursor, onOpen, menu, tick }: NoteRowProps) {
  // A note without a title goes by its first line (notes-stream D6).
  const title = entry.title.trim() || (entry.source === 'note' ? firstLineOf(entry.text) || t('Untitled note') : t('Untitled'))
  // Where the note lives: its project (a task's, or the project of a project note); a task without one is in the Inbox.
  const place = project ? project.name : entry.source === 'task' ? t('Inbox') : ''
  // Two lines of the text as plain text (notes-foglio D1); a note named by its first line starts after it.
  const preview = previewOf(entry.text, !entry.title.trim() && entry.source === 'note')
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  const pointRef = useRef<HTMLSpanElement>(null)
  const rowRef = useRef<HTMLLIElement>(null)
  const opened = useRef(false)
  // The menu closed from the point: the focus goes back to the row's open button, as for a task row.
  useEffect(() => {
    if (point) { opened.current = true; return }
    if (!opened.current) return
    opened.current = false
    const active = document.activeElement
    if (active && active !== document.body) return
    rowRef.current?.querySelector<HTMLElement>('[data-note-open]')?.focus({ preventScroll: true })
  }, [point])
  return (
    <li ref={rowRef} className={`group relative flex min-h-12 items-start gap-1 rounded-control @container/note md:min-h-(--size-row) ${tick?.ticked ? 'bg-accent-soft' : current ? 'bg-selected-row' : cursor ? 'bg-sunken dark:bg-raised' : 'hover:bg-sunken dark:hover:bg-raised'}`}
      data-note-key={entry.key} data-note-source={entry.source} data-cursor={cursor || undefined} data-ticked={tick?.ticked || undefined}
      // A long press (a right click on a computer) opens the row's menu (notes-home D6).
      onContextMenu={menu ? (e) => {
        const trigger = e.currentTarget.querySelector<HTMLButtonElement>('[data-note-menu]')
        if (!trigger || (e.target as Element).closest('[data-note-menu]')) return
        e.preventDefault()
        // A touch long press keeps the menu where it is (a sheet on a phone); a mouse puts it at the pointer.
        if ((e.nativeEvent as PointerEvent).pointerType !== 'touch') setPoint({ x: e.clientX, y: e.clientY })
        // The point's anchor renders first, so the menu opens there.
        requestAnimationFrame(() => trigger.click())
      } : undefined}>
      <button type="button" data-note-open aria-current={current || undefined} aria-pressed={tick?.shown ? tick.ticked : undefined}
        onClick={(e) => {
          // While checkboxes show, or with Ctrl/⌘ or Shift, a click ticks (bulk-actions "Select with a pointer").
          if (tick && (tick.shown || e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); tick.onTick(e.shiftKey); return }
          onOpen()
        }}
        className="grid min-w-0 flex-1 grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 rounded-control px-2 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
        {/* The checkbox takes the kind icon's 20 px slot, so the row does not move (D2). */}
        {tick?.shown
          ? <span aria-hidden className={`mt-0.5 flex h-4 w-4 items-center justify-center justify-self-center rounded-[4px] border ${tick.ticked ? 'border-accent bg-accent text-on-accent' : 'border-strong'}`} data-note-tick>{tick.ticked && <Icon name="check" size={12} />}</span>
          : <span className="flex h-5 w-5 items-center justify-center text-muted"><Icon name={SOURCE_ICON[entry.source]} label={SOURCE_NAME[entry.source]()} /></span>}
        {/* Line 1 (notes-foglio D1): the title, its markers, and when it changed at the end. */}
        <span className="flex min-w-0 items-baseline gap-x-2" data-note-line>
          <span className={`user-text title-phone min-w-0 text-body flex-1 font-medium ${entry.title.trim() ? 'text-strong' : 'text-muted'}`} data-note-title>{title}</span>
          {entry.template && <span className="shrink-0 text-meta text-faint" data-note-template>{t('Template')}</span>}
          {entry.shelved && <span className="shrink-0 text-meta text-faint" data-note-shelved>{t('Shelved')}</span>}
          {entry.marker && <span className="shrink-0 text-meta text-faint" data-note-marker={entry.marker}>{entry.marker === 'completed' ? t('Completed') : t('Archived')}</span>}
          <NoteFileCount entry={entry} />
          <time className="shrink-0 text-meta whitespace-nowrap text-faint tabular-nums" aria-label={updatedTitle}
            dateTime={entry.updated ? new Date(entry.updated).toISOString() : undefined}>{updated}</time>
        </span>
        {/* Line 2: up to two lines of the text, or while searching the matched passage. */}
        {snippet?.length
          ? <span className="user-text col-start-2 line-clamp-2 text-meta text-muted" data-note-snippet><Snippet segments={snippet} /></span>
          : preview ? <span className="user-text col-start-2 line-clamp-2 text-meta text-muted" data-note-preview>{preview}</span> : null}
        {/* Line 3: where the note lives and its labels. */}
        {(place || labels.length > 0) && (
          <span className="col-start-2 flex min-w-0 items-center gap-2 text-meta text-faint">
            {place && <span className="flex min-w-0 items-center gap-1" data-note-place>{project && <ProjectMark project={project} size="xs" />}<span className="truncate">{place}</span></span>}
            {labels.length > 0 && <span className="flex min-w-0 overflow-hidden" data-note-labels><LabelChips labels={labels} /></span>}
          </span>
        )}
      </button>
      {/* Revealed on hover or focus with a mouse, always shown on touch (.hover-reveal). */}
      {/* The slot is kept on rows without a menu too, so every row's time lines up. */}
      {menu ? <div className="hover-reveal flex w-11 shrink-0 justify-end pe-1">
        <NoteMenuPoint.Provider value={{ anchor: pointRef, at: !!point, clear: () => setPoint(null) }}>{menu}</NoteMenuPoint.Provider>
      </div> : <div aria-hidden className="w-11 shrink-0" />}
      {/* physical: the pointer's place on the screen */}
      {point && <span ref={pointRef} aria-hidden data-note-menu-point style={{ position: 'fixed', left: point.x, top: point.y, width: 0, height: 0 }} />}
    </li>
  )
}

/**
 * A standalone note's menu (the row and the panel): Pin or Unpin (notes-home D4,
 * personal, so a viewer of a shared project has it too), then Turn into task and
 * Delete for a note the user may change.
 */
export function NoteMenu({ onAttach, pinned, onPin, shelved, onShelve, shelveKey, onConnections, onMakeTask, makeTaskKey, onTurnIntoTask, onDelete, routines, onRunRoutine, offline, template, onTemplate, onPublish, published, onPrint, onDownload, pinKey, label = t('Note actions') }: {
  pinned: boolean; onPin: () => void; onTurnIntoTask?: () => void; onDelete?: () => void
  /** Make task (note-tasks): a task from the note, which stays; absent for a viewer. `makeTaskKey` is the row's `t`. */
  onMakeTask?: () => void; makeTaskKey?: string
  /** Shelve / Unshelve (notes-shelve): absent for a viewer. */
  shelved?: boolean; onShelve?: () => void; shelveKey?: string
  /** Attach files or a link (note-attachments D5): the open note's menu only. */
  onAttach?: (kind: 'files' | 'link') => void
  /** Whether the note is a template, and Use as template / Stop using as template (note-templates); absent for a viewer. */
  template?: boolean
  onTemplate?: () => void
  /** The manual routines that run on a note (notes-in-routines): Run routine… lists them. */
  routines?: readonly { id: string; name: string }[]
  onRunRoutine?: (id: string) => void
  /** Running a routine needs a connection: the list says so. */
  offline?: boolean
  /** Publish note page… (note-public-links): for whoever may publish; needs a connection. */
  onPublish?: () => void
  /** The note has an active page: the item opens its status. */
  published?: boolean
  /** Print… and Download as Markdown (note-callouts D3): the open note's menu only; Print is left out where the window cannot print. */
  onPrint?: () => void
  onDownload?: () => void
  /** Show connections (notes-graph D3): passed while the note links with something. */
  onConnections?: () => void
  /** The list row's key for Pin (`p` on a focused row); the panel's menu has none. */
  pinKey?: string
  label?: string
}) {
  const point = useContext(NoteMenuPoint)
  return (
    <Menu kind="menu" label={label} trigger={<Icon name="ellipsis" size="md" />}
      anchor={point?.at ? point.anchor : undefined} align={point?.at ? 'start' : 'end'} onOpenChange={(v) => { if (!v) point?.clear() }} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5" width="sm:w-56"
      triggerProps={{ 'data-note-menu': '' }}>
      <MenuItem label={pinned ? t('Unpin') : t('Pin')} icon={pinned ? 'pin-off' : 'pin'} shortcut={pinKey} onSelect={onPin} data-note-pin={pinned ? 'unpin' : 'pin'} />
      {onAttach && <MenuItem label={t('Attach files…')} icon="paperclip" description={t('Or paste or drop files on the note')} onSelect={() => onAttach('files')} data-note-attach />}
      {onAttach && <MenuItem label={t('Add a link…')} icon="link" onSelect={() => onAttach('link')} data-note-attach-link />}
      {onConnections && <MenuItem label={t('Show connections')} icon="waypoints" onSelect={onConnections} data-show-connections />}
      {onPublish && <MenuItem label={published ? t('Note page…') : t('Publish note page…')} icon="globe"
        description={offline ? t('Note pages need a connection') : t('A read-only page anyone with the link can open')}
        disabled={offline} onSelect={onPublish} data-publish-note-page />}
      {onPrint && <MenuItem label={t('Print…')} icon="printer" onSelect={onPrint} data-note-print />}
      {onDownload && <MenuItem label={t('Download as Markdown')} icon="download" onSelect={onDownload} data-note-download />}
      {onTemplate && <MenuItem label={template ? t('Stop using as template') : t('Use as template')} icon="copy" onSelect={onTemplate} data-note-template-toggle={template ? 'off' : 'on'} />}
      {onMakeTask && <MenuItem label={t('Make task')} icon="circle-check-big" shortcut={makeTaskKey} description={t('The note stays; the task links back to it')} onSelect={onMakeTask} data-note-make-task />}
      {onTurnIntoTask && <MenuItem label={t('Turn into task')} icon="arrow-right" description={t('The note goes to the Trash; Undo brings it back')} onSelect={onTurnIntoTask} data-note-to-task />}
      {onRunRoutine && !!routines?.length && (
        <MenuGroup label={t('Run routine…')}>
          {offline
            ? <MenuItem label={t('Running a routine needs a connection.')} disabled onSelect={() => {}} data-note-run-offline />
            : routines.map((r) => <MenuItem key={r.id} label={r.name || t('Untitled routine')} icon="zap" onSelect={() => onRunRoutine(r.id)} data-note-run-routine={r.id} />)}
        </MenuGroup>
      )}
      {onShelve && <MenuItem label={shelved ? t('Unshelve') : t('Shelve')} icon="archive" shortcut={shelveKey} onSelect={onShelve} data-note-shelve={shelved ? 'off' : 'on'} />}
      {onDelete && <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={onDelete} data-note-delete />}
    </Menu>
  )
}
