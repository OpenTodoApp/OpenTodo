// The Notes page (OpenSpec change notes-overview, design D3, D4 and D7): every task
// note, project note and standalone note of the workspace, from local data only,
// newest change first, 50 at a time with Show more. One row under the tool head:
// the search field, then Source, Project and Label (behind one Filters button on a
// phone). Search runs on the device over the decrypted text of the filtered list.
// The notes space (notes-space D5 to D7): filter tokens in the search field replace
// the Source, Project and Label pickers; the rows are one line; the header keeps a
// slot for the view switch of notes-graph-page.
// Graph mode (notes-graph-page): List | Graph in that slot, the graph in place of the
// list under the same header, the search field finding notes in it and the chips its topic.
// Keys: `q` new note and `/` the search (registry entries notes.new, notes.search),
// `j`/`k` (or the arrows) move between rows and Enter opens, Escape in the search
// returns to the list. A lazy route chunk: the shell loads it on first visit.
// The home of notes (notes-home): with no search and no filter, pinned notes come
// first under Pinned, the others under Recent (D4); typed text offers New note
// "<text>" as the first row, under the cursor when no note matches (D3); Source
// gains Unlinked, read from the note-links index (D5); `p` pins the focused note.
import { composing } from '../../lib/composeKey'
import { canRecord } from '../../lib/voice/support'
import { openVoiceNote } from './voiceNote'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { lazy } from '../../lib/lazy'
import { encryptionSnapshot, onEncryptionChange } from '../../lib/e2ee'
import { currentLanguage } from '../../lib/i18n/catalog'
import { isFavourite, pinnedNoteIds, setFavourite } from '../../lib/favourites'
import { useLabels, useMembershipMap, useProjects, useUserPrefsRow } from '../../lib/localData'
import { useLinkedTargets, useLinkIndex } from '../../lib/noteLinks'
import { useLiveTasks, NO_TASKS } from '../../lib/liveTasks'
import { homeGroups, NO_NOTE_FILTERS, NOTES_PAGE, NoteIndex, noteEntries, sameEntries, type NoteEntry, type NoteFilters } from '../../lib/noteList'
import { openTasksByNote } from '../../lib/noteOrigins'
import { filterByTokens, listedByKind, onShelf, parseStoredTokens, replaceTyping, tokensFromFilters, typingOf, type NoteToken, type TokenWorld } from '../../lib/noteQuery'
import { createNote } from '../../lib/noteOps'
import { NOTE_SORTS, pickNoteSort, readNoteSort, sortNotes, writeNoteSort, type NoteSort, type NoteSortBy } from '../../lib/noteSort'
import { useNoteRows } from '../../lib/noteRows'
import type { SnippetSegment } from '../../lib/noteSearch'
import type { Label, Membership, Project, Task } from '../../lib/types'
import { readJSON, readString, writeJSON, writeString } from '../../lib/deviceStorage'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { keysOf } from '../../lib/shortcuts'
import { useAction } from '../../lib/useAction'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Icon, IconButton, ListGroupHeader, Menu, MenuGroup, MenuItem, MenuSeparator, PageBody, PageHeader, Tooltip, useMediaQuery } from '../../ui'
import type { ReactNode, RefObject } from 'react'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { contextForRowMenu, holdForRowMenu } from '../rowMenuHold'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { navigate, NOTES_VIEW_KEY, NOTES_VIEW_LIST, routePath, useRoute, type Route } from '../router'
import { useShortcutScope } from '../shortcuts'
import { relativeLabel } from '../task-detail/RelativeTime'
import { NoteSearchField } from './NoteSearchField'
import { focusBodyOnOpen, focusTitleOnOpen, NotePage } from './NoteEditor'
// A daily note (daily-notes): its own chunk, loaded when one is opened.
const DailyNotePage = lazy(() => import('./DailyNote').then((m) => ({ default: m.DailyNotePage })))
// The journal (note-journal D1): its own chunk too.
const Journal = lazy(() => import('./Journal'))
import { createNoteWithUndo, deleteNote, makeTask, turnNoteIntoTask } from './noteActions'
import { NoteMenu, NoteRow } from './NoteRow'
import { NoteSheet, sheetToward, useWall } from './NoteSheet'
import { ProjectChips } from './ProjectChips'
import { StreamComposer, StreamView, StreamEntry, useMounted } from './NotesStream'
import { TemplatePicker, makeFromTemplate } from './TemplatePicker'
import { widgetTemplate } from '../../lib/noteTemplates'
import { mutate } from '../../lib/ops'
import { shelveTickedNotes, useNoteBulk } from './NoteBulkActions'
import { NoteTasks, TodayCard, useTodayNoteId } from './NotesHome'
import { COLLECTION_EVENT, noteCollections, NOTE_TOKENS_KEY, takeCollectionParam } from './noteCollections'
import { openNote } from './openNote'
import { LIST_READY, perfMark, SEARCH_RESULTS } from '../../lib/perfMarks'
import { loadLinkedReferences } from '../linkedRefsChunk'
import { loadNoteFormChunks } from './noteEditorChunks'
import { graphShow } from '../../lib/notesGraphPrefs'
import type { GraphHandle } from '../notes-graph/GraphView'

// The Graph mode (notes-graph-page), its own chunk: loaded when the mode is first shown.
const NotesGraph = lazy(() => import('../notes-graph/NotesGraph'))

/** The page's filters on this device as an earlier version stored them (never synced; read once, left in place). */
export const NOTE_FILTERS_KEY = 'opentodo.notes.filters'
/** The search field's chips on this device (never synced, notes-space D6); the words are not kept. */
export { NOTE_TOKENS_KEY }

/** The stored chips, else the stored filters of an earlier version as chips. */
export function readNoteTokens(): NoteToken[] {
  const asked = takeCollectionParam() // /notes?project=<id> (project-notes-native D2)
  if (asked) return asked
  const stored = readJSON<NoteToken[] | null>(NOTE_TOKENS_KEY, null, parseStoredTokens)
  return stored ?? tokensFromFilters(readNoteFilters(), { projects: [], labels: [], notes: [] })
}

export function readNoteFilters(): NoteFilters {
  try {
    const v = JSON.parse(readString(NOTE_FILTERS_KEY) ?? 'null') as Partial<NoteFilters> | null
    if (!v || typeof v !== 'object') return NO_NOTE_FILTERS
    const source = (['all', 'task', 'project', 'note', 'unlinked'] as const).find((s) => s === v.source) ?? 'all'
    return { source, projectId: typeof v.projectId === 'string' ? v.projectId : null, labelId: typeof v.labelId === 'string' ? v.labelId : null }
  } catch {
    return NO_NOTE_FILTERS
  }
}

/** The empty page: one sentence and New note (task-list-presentation "Empty views"). */
export function NotesEmpty({ onNew }: { onNew: () => void }) {
  return (
    <div data-empty-state="notes">
      <EmptyState title={t('Notes you write, and the notes of your tasks and projects, are listed here.')}
        action={{ label: t('New note'), onClick: onNew, shortcut: keysOf('notes.new') }} />
    </div>
  )
}

interface Row { entry: NoteEntry; snippet?: SnippetSegment[] }

/** The longest title a note takes (the title field's limit), in characters. */
const TITLE_MAX = 500

/** The New note "<text>" row while the search field holds text (notes-home D3). */
export function NewNoteRow({ text, cursor, onCreate }: { text: string; cursor: boolean; onCreate: () => void }) {
  return (
    <li className={`group relative flex min-h-12 items-center rounded-control md:min-h-(--size-row) ${cursor ? 'bg-sunken dark:bg-raised' : 'hover:bg-sunken dark:hover:bg-raised'}`}
      data-note-new-row data-cursor={cursor || undefined}>
      <button type="button" data-note-open data-note-create onClick={onCreate}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-accent"><Icon name="notebook-pen" /></span>
        <span className="user-text min-w-0 flex-1 truncate text-body text-default">{t('New note "{title}"', { title: text })}</span>
      </button>
    </li>
  )
}

/** A quiet heading over Pinned or Recent, with the number of notes beneath it. */
export function GroupHeading({ title, count, testId }: { title: string; count: number; testId: string }) {
  return (
    <li data-notes-group={testId}>
      <ListGroupHeader title={title} count={count} bar={false} countLabel={(n) => t('{n, plural, one {# note} other {# notes}}', { n })} />
    </li>
  )
}

/** How long one slice of warming the index may run before the page gets the thread back (ms). */
const WARM_SLICE_MS = 8

/**
 * Runs `step` in short slices while it returns true; returns the cancel. Not in idle
 * periods: just after a first sync (the activity log written, every list catching up)
 * a phone had too few of them, and a search typed then prepared most of 2,500 notes
 * on its first keystroke (perf: notes-search). A slice of WARM_SLICE_MS leaves a
 * keystroke waiting at most that long.
 */
function warmSoon(step: () => boolean): () => void {
  let stopped = false
  let handle = 0
  const run = () => {
    if (stopped) return
    const until = performance.now() + WARM_SLICE_MS
    let more = step()
    while (more && performance.now() < until) more = step()
    if (more) handle = window.setTimeout(run, 0)
  }
  handle = window.setTimeout(run, 0)
  return () => {
    stopped = true
    clearTimeout(handle)
  }
}

/** The entries, kept as the same array while they show the same notes (sameEntries). */
function useStableEntries(next: NoteEntry[]): NoteEntry[] {
  const kept = useRef(next)
  if (!sameEntries(kept.current, next)) kept.current = next
  return kept.current
}

/** The page's measurement points (performance-10k D4): the list on screen, and the results of each search keystroke. */
function useNotesMarks(listed: boolean, query: string, rows: unknown) {
  useEffect(() => { if (listed) perfMark(LIST_READY, { view: 'notes' }) }, [listed])
  useEffect(() => { if (query.trim()) perfMark(SEARCH_RESULTS, { view: 'notes' }) }, [query, rows])
}

type NotesMode = 'sheets' | 'list' | 'stream' | 'graph'
const MODES: readonly NotesMode[] = ['sheets', 'list', 'stream', 'graph']

/** The heading over the sorted notes: the order's name (notes-sort D3). */
export function sortHeading(sort: NoteSort): string {
  if (sort.by === 'created') return sort.reversed ? t('Oldest') : t('Newest')
  if (sort.by === 'title') return sort.reversed ? t('Z–A') : t('A–Z')
  return sort.reversed ? t('Oldest changed') : t('Recent')
}

/** The list's order on this device (notes-sort D3), and picking one; storage refused, it holds for the visit. */
function useNoteSort(): [NoteSort, (by: NoteSortBy) => void] {
  const [sort, setSort] = useState<NoteSort>(readNoteSort)
  const pick = (by: NoteSortBy) => {
    const next = pickNoteSort(sort, by)
    setSort(next)
    writeNoteSort(next)
  }
  return [sort, pick]
}

/** Sort in the header's menu (notes-sort D1): three orders, the checked one with its direction's arrow. */
export function NotesSortItems({ sort, onSort }: { sort: NoteSort; onSort: (by: NoteSortBy) => void }) {
  const label: Record<NoteSortBy, string> = { changed: t('Last changed'), created: t('Created'), title: t('Title') }
  return (
    <MenuGroup label={t('Sort')}>
      {NOTE_SORTS.map((by) => (
        <MenuItem key={by} label={label[by]} radio checked={sort.by === by} onSelect={() => onSort(by)} data-notes-sort={by}
          marker={sort.by === by ? <span className="text-muted" data-notes-sort-arrow={sort.reversed ? 'up' : 'down'}><Icon name={sort.reversed ? 'arrow-up' : 'arrow-down'} /></span> : undefined} />
      ))}
    </MenuGroup>
  )
}

/**
 * The page's mode (notes-stream D1): the address's, else the Sheets (notes-sheets D1),
 * else, on a phone that last showed it, the Stream.
 */
function modeOf(route: Route, wide: boolean, stored: string | null): NotesMode {
  if (route.view !== 'notes') return 'sheets'
  if (route.graph) return 'graph'
  if (route.stream) return 'stream'
  if (route.list) return 'list'
  if (route.graph === false || route.stream === false) return 'sheets'
  return !wide && stored === 'stream' ? 'stream' : 'sheets'
}

const storedModeChanged = new Set<() => void>()
const subscribeStoredMode = (fn: () => void) => { storedModeChanged.add(fn); return () => { storedModeChanged.delete(fn) } }
const storedMode = () => readString(NOTES_VIEW_KEY)

/** Show notes as (the header's switch): the Sheets have no address of their own (/notes), so the choice is remembered first, or a phone would open its Stream. */
export function showNotesAs(m: NotesMode, id?: string) {
  writeString(NOTES_VIEW_KEY, m === 'list' ? NOTES_VIEW_LIST : m)
  // A phone's Stream and its Sheets share /notes: the address does not change, so the page is told.
  storedModeChanged.forEach((fn) => fn())
  navigate({ view: 'notes', ...(id ? { id } : {}), graph: m === 'graph', stream: m === 'stream', list: m === 'list' })
}

/** Sheets | List | Stream | Graph in the header (notes-graph-page D1, notes-sheets D1): four buttons on a computer, a menu of the four on a phone. */
export function NotesModeSwitch({ mode, onChange, compact }: { mode: NotesMode; onChange: (m: NotesMode) => void; compact: boolean }) {
  const label = { sheets: t('Sheets'), list: t('List'), stream: t('Stream'), graph: t('Graph') }
  const icon = { sheets: 'layout-grid', list: 'list', stream: 'rows-3', graph: 'waypoints' } as const
  if (compact) {
    return (
      <Menu kind="menu" label={t('Show notes as')} trigger={<Icon name={icon[mode]} size="md" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5"
        triggerProps={{ 'data-notes-mode': mode }}>
        {MODES.map((m) => <MenuItem key={m} label={label[m]} icon={icon[m]} radio checked={mode === m} onSelect={() => onChange(m)} data-notes-mode-option={m} />)}
      </Menu>
    )
  }
  return (
    <span className="flex rounded-control border border-default text-meta" role="group" aria-label={t('Show notes as')} data-notes-mode={mode}>
      {MODES.map((m, i) => (
        <Tooltip key={m} label={label[m]} shortcut={keysOf('notes.view-mode')}>
          <button type="button" aria-pressed={mode === m} onClick={() => onChange(m)} data-notes-mode-option={m}
            className={`${i === 0 ? 'rounded-s-control' : i === MODES.length - 1 ? 'rounded-e-control' : ''} touch-target flex items-center gap-1.5 px-2 py-1 ${mode === m ? 'bg-sunken font-medium dark:bg-raised' : 'text-muted hover:bg-sunken dark:hover:bg-raised'}`}>
            <Icon name={icon[m]} size="sm" /><span className={mode === m ? 'max-lg:sr-only' : 'sr-only'}>{label[m]}</span>
          </button>
        </Tooltip>
      ))}
    </span>
  )
}

/**
 * The Notes page's header (notes-space D7): the title, the note count, New note and
 * Help, and the search row under them. `viewSwitch` is the place for the List | Graph
 * toggle of notes-graph-page, among the actions; `overflow` holds the graph's display choices.
 */
export function NotesHeader({ count, desktop, onNew, onFromTemplate, templateAnchor, viewSwitch, overflow, children, composerOwnsNew }: {
  count: number; desktop: boolean; onNew: () => void
  /** The Stream's composer is the page's New note (notes-stream D2): the header leaves it out. */
  composerOwnsNew?: boolean
  /** The split part of New note: From template… (note-templates). */
  onFromTemplate?: () => void; templateAnchor?: RefObject<HTMLElement | null>
  viewSwitch?: ReactNode; overflow?: ReactNode; children: ReactNode
}) {
  const newNote = desktop && !composerOwnsNew && (
    <span className="inline-flex items-center" data-note-new-split>
      <Button size="sm" variant="ghost" onClick={onNew} data-note-new><Icon name="plus" />{t('New note')}</Button>
      {onFromTemplate && <IconButton ref={templateAnchor as RefObject<HTMLButtonElement | null>} size="sm" icon="chevron-down" label={t('From template…')} shortcut={keysOf('notes.from-template')}
        aria-haspopup="dialog" onClick={onFromTemplate} data-note-from-template />}
    </span>
  )
  return (
    <PageHeader title={t('Notes')} help="notes" barActions
      meta={t('{n, plural, one {# note} other {# notes}}', { n: count })}
      // On a phone the floating + starts a note (the one add of the screen); the header keeps the title, count and Help.
      actions={desktop || viewSwitch ? <>{viewSwitch}{newNote}</> : undefined}
      overflow={overflow}>
      {/* Without the split button (below 768 px) the template list opens from the menu and docks under the search row from 640 px (phone-rest D5). */}
      {desktop ? children : <div ref={templateAnchor as RefObject<HTMLDivElement | null>}>{children}</div>}
    </PageHeader>
  )
}

/**
 * The Stream keeps one field under the header, its composer (notes-stream D2), and the
 * Sheets on a phone their projects (notes-sheets D3): the search row shows on request,
 * or while it holds words or chips.
 */
function useFoldedSearch(search: RefObject<HTMLInputElement | null>) {
  const [searchShown, setSearchShown] = useState(false)
  const composer = useRef<HTMLTextAreaElement>(null)
  const openSearch = () => { setSearchShown(true); requestAnimationFrame(() => search.current?.focus()) }
  return { searchShown, setSearchShown, openSearch, composer }
}

/** Under the notes: the sentence when no note matches (while typing, New note "<text>" is the answer), and Show more with the count. */
function NotesListFoot({ none, more, shown, total, onMore }: { none: boolean; more: boolean; shown: number; total: number; onMore: () => void }) {
  return (
    <>
      {none && <p className="py-6 text-body text-muted" role="status" data-notes-none>{t('No note matches these filters.')}</p>}
      {more && (
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" variant="ghost" onClick={onMore} data-notes-more>{t('Show more')}</Button>
          <span className="text-meta text-muted" data-notes-count>{t('{shown} of {total}', { shown, total })}</span>
        </div>
      )}
    </>
  )
}

/** A focused row's own keys for a note the user may edit: `t` makes a task (note-tasks), `e` shelves (notes-shelve); true when one acted. */
function noteRowKey(e: KeyboardEvent, rowKey: string, entries: readonly NoteEntry[], memberships: Map<string, Membership>): boolean {
  const id = rowKey.startsWith('note:') ? rowKey.slice(5) : ''
  if ((e.key !== 't' && e.key !== 'e') || !id || !entries.some((x) => x.source === 'note' && x.id === id && canEditTasks(roleOf(x.projectId, memberships)))) return false
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 't') void makeTask(id)
  else shelveOne(entries, id)
  return true
}

/** Shelve or unshelve one note (notes-shelve D4), from its menu or `e`. */
function shelveOne(entries: readonly NoteEntry[], noteId: string) {
  const shelved = entries.some((x) => x.source === 'note' && x.id === noteId && x.shelved)
  shelveTickedNotes([noteId], shelved ? new Set([noteId]) : undefined)
}

/** A standalone note's menu in the List and the Stream: Pin, Template, Turn into task, Delete. */
function NoteRowMenu({ entry, pinned, editable, onPin }: { entry: NoteEntry; pinned: boolean; editable: boolean; onPin: (noteId: string) => void }) {
  return <NoteMenu pinned={pinned} onPin={() => onPin(entry.id)} pinKey={keysOf('notes.pin')}
    template={!!entry.template} onTemplate={editable ? () => act(mutate('note', entry.id, { template: !entry.template })) : undefined}
    onMakeTask={editable ? () => void makeTask(entry.id) : undefined} makeTaskKey={keysOf('notes.make-task')}
    shelved={!!entry.shelved} onShelve={editable ? () => shelveOne([entry], entry.id) : undefined} shelveKey={keysOf('notes.shelve')}
    onTurnIntoTask={editable ? () => void turnNoteIntoTask(entry.id) : undefined} onDelete={editable ? () => void deleteNote(entry.id) : undefined} />
}

/**
 * Notes narrowed to one project: how many open tasks it has, as a link to its page
 * (project-notes-together D3). Not drawn for several projects or none open.
 */
export function ProjectTasksLink({ tokens, tasks, projectById }: { tokens: readonly NoteToken[]; tasks: readonly Task[]; projectById: Map<string, Project> }) {
  const ins = tokens.filter((x) => x.key === 'in')
  const project = ins.length === 1 && ins[0].key === 'in' ? projectById.get(ins[0].id) : undefined
  const open = project ? tasks.filter((x) => x.project_id === project.id && !x.deleted_at && !x.completed_at && !x.habit).length : 0
  if (!project || open === 0) return null
  return (
    <a href={routePath({ view: 'project', id: project.id })} className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-meta text-muted hover:text-strong focus-visible:outline-2 focus-visible:outline-focus"
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate({ view: 'project', id: project.id }) }} data-notes-project-tasks={project.id}>
      <Icon name="circle-check-big" size="sm" />{t('{n, plural, one {# open task} other {# open tasks}}', { n: open })}<Icon name="arrow-right" size="xs" />
    </a>
  )
}

/** One row of the List: a standalone note gets its menu, a task's note none. */
function NotesListRow({ entry, snippet, cursored, openId, pinned, editable, projectById, labelById, now, tick, onPin }: {
  entry: NoteEntry; snippet?: SnippetSegment[]; cursored: boolean; openId?: string; pinned: boolean; editable: boolean
  projectById: Map<string, Project>; labelById: Map<string, Label>; now: number; tick: ReturnType<ReturnType<typeof useNoteBulk>['tickOf']>; onPin: (noteId: string) => void
}) {
  const dt = useDateTimeFormat()
  const standalone = entry.source === 'note'
  return (
    <NoteRow entry={entry} snippet={snippet} current={standalone && entry.id === openId} cursor={cursored}
      project={entry.projectId ? projectById.get(entry.projectId) : undefined}
      labels={entry.labels.map((l) => labelById.get(l)).filter((l): l is Label => !!l && !l.deleted_at)}
      updated={entry.updated ? relativeLabel(entry.updated, now, (ms) => dt.formatInstant(ms, 'date')) : ''}
      updatedTitle={entry.updated ? dt.formatInstant(entry.updated, 'datetime') : undefined}
      onOpen={() => openNote(entry)} tick={tick}
      menu={standalone ? <NoteRowMenu entry={entry} pinned={pinned} editable={editable} onPin={onPin} /> : undefined} />
  )
}

/** One note on the wall (notes-sheets D2): a standalone note gets the List's menu. */
function WallSheet({ entry, snippet, cursor, pinned, editable, project, now, tick, onPin }: {
  entry: NoteEntry; snippet?: SnippetSegment[]; cursor: boolean; pinned: boolean; editable: boolean; project?: Project; now: number
  tick: ReturnType<ReturnType<typeof useNoteBulk>['tickOf']>; onPin: (noteId: string) => void
}) {
  const dt = useDateTimeFormat()
  return <NoteSheet entry={entry} snippet={snippet} cursor={cursor} pinned={pinned} project={project} onOpen={() => openNote(entry)} tick={tick}
    updated={entry.updated ? relativeLabel(entry.updated, now, (ms) => dt.formatInstant(ms, 'date')) : ''} updatedTitle={entry.updated ? dt.formatInstant(entry.updated, 'datetime') : undefined}
    menu={entry.source === 'note' ? <NoteRowMenu entry={entry} pinned={pinned} editable={editable} onPin={onPin} /> : undefined} />
}

/** One note in the Stream, with the row menu of the List (notes-stream D3). */
function NotesStreamEntry({ entry, openId, pinned, editable, projectById, labelById, onPin, tasks }: {
  entry: NoteEntry; openId?: string; pinned: boolean; editable: boolean
  projectById: Map<string, Project>; labelById: Map<string, Label>; onPin: (noteId: string) => void; tasks: number
}) {
  return <StreamEntry entry={entry} current={entry.id === openId} pinned={pinned} tasks={tasks} onMakeTask={editable ? () => void makeTask(entry.id) : undefined}
    project={entry.projectId ? projectById.get(entry.projectId) : undefined}
    labels={entry.labels.map((l) => labelById.get(l)).filter((l): l is Label => !!l && !l.deleted_at)}
    onOpen={() => openNote(entry)} onPin={() => onPin(entry.id)}
    menu={<NoteRowMenu entry={entry} pinned={pinned} editable={editable} onPin={onPin} />} />
}

/** The page lies on the canvas while the wall shows (notes-sheets D2). An attribute on the root: a `:has()` on the page's frame costs every style pass. */
function useCanvas(on: boolean) {
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-notes-canvas', on)
    return () => document.documentElement.removeAttribute('data-notes-canvas')
  }, [on])
  return on
}

/** The projects over the wall are its chips (notes-sheets D3): the one chosen is the field's `in:` chip, drawn there instead. */
function useProjectChip(on: boolean, notes: Parameters<typeof noteCollections>[0], projects: Project[], tokens: NoteToken[], change: (next: NoteToken[]) => void) {
  const collections = useMemo(() => (on ? noteCollections(notes, projects) : []), [on, notes, projects])
  const chosen = tokens.filter((x): x is Extract<NoteToken, { key: 'in' }> => x.key === 'in')
  const others = tokens.filter((x) => x.key !== 'in')
  const shown = chosen.length === 1 && collections.some(({ p }) => p.id === chosen[0].id) ? chosen[0].id : null
  return {
    collections, shown, all: chosen.length === 0,
    fieldTokens: shown ? others : tokens,
    changeFieldTokens: (next: NoteToken[]) => change(shown ? [...chosen, ...next] : next),
    pick: (p: Project | null) => change([...others, ...(p ? [{ key: 'in' as const, id: p.id, name: p.name }] : [])]),
  }
}

/** Where a new note goes: the project of the first `in:` chip the user may write in, and the labels of the label chips (notes-space D6). */
function placeFrom(tokens: readonly NoteToken[], projects: readonly Project[], labels: readonly Label[], memberships: Map<string, Membership>) {
  const project = tokens.find((x): x is Extract<NoteToken, { key: 'in' }> => x.key === 'in' && canEditTasks(roleOf(x.id, memberships)) && projects.some((p) => p.id === x.id && !p.deleted_at))
  const live = new Set(labels.filter((l) => !l.deleted_at).map((l) => l.id))
  return { project_id: project?.id ?? null, labels: tokens.flatMap((x) => (x.key === 'label' && live.has(x.id) ? [x.id] : [])) }
}

/** `j`, `k` and the arrows move between the notes. On the wall the arrows go where they point; `j` and `k` keep the notes' order (notes-sheets D2). */
function moveInRows(e: KeyboardEvent, all: readonly HTMLButtonElement[], at: number, wall: boolean) {
  const step = e.key === 'j' || e.key === 'ArrowDown' ? 1 : e.key === 'k' || e.key === 'ArrowUp' ? -1 : 0
  const to = (wall && sheetToward(all, at, e.key)) || (step ? all[Math.max(0, Math.min(all.length - 1, at + step))] : null)
  if (!to) return
  e.preventDefault()
  e.stopPropagation()
  to.focus()
}

/** The search field's keys in Graph mode (notes-graph-page D4): Enter and the arrows fly to the next or previous match, Escape returns to the graph; true when one acted. */
function graphFieldKey(e: KeyboardEvent, typed: string, graph: RefObject<GraphHandle | null>): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey) return false
  const step = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (step && typed) {
    e.preventDefault()
    graph.current?.find(step)
    return true
  }
  if (e.key !== 'Escape') return false
  e.preventDefault()
  e.stopPropagation()
  document.querySelector<HTMLElement>('[data-notes-graph-area]')?.focus()
  return true
}

/** `r` on the Notes page (voice-notes-capture D2), where the browser can record. */
const recordVoiceNote = () => { if (canRecord()) openVoiceNote() }

export function NotesPage({ id, day, journal = false }: { id?: string; day?: string; journal?: boolean }) {
  const route = useRoute()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const mode = modeOf(route, desktop, useSyncExternalStore(subscribeStoredMode, storedMode, storedMode))
  const graphMode = mode === 'graph'
  const streamMode = mode === 'stream'
  const sheetsMode = mode === 'sheets'
  const graph = useRef<GraphHandle>(null)
  const show = graphShow.use()
  const liveTasks = useLiveTasks()
  const tasks = liveTasks ?? NO_TASKS
  const projects = useProjects()
  const labels = useLabels()
  const notes = useNoteRows()
  const prefs = useUserPrefsRow()
  const memberships = useMembershipMap()
  const [tokens, setTokens] = useState<NoteToken[]>(readNoteTokens)
  const [text, setText] = useState('')
  const [limit, setLimit] = useState(NOTES_PAGE)
  const [sort, pickSort] = useNoteSort()
  // The list cursor while the search field holds words: an index over the rows, New note first; null is the default (D3).
  const [cursor, setCursor] = useState<number | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const { searchShown, setSearchShown, openSearch, composer } = useFoldedSearch(search)
  const list = useRef<HTMLUListElement>(null)
  const index = useRef<NoteIndex | null>(null)

  // A note opened from here paints its form and Linked references without waiting on their
  // chunks, so no fallback holds back the reveal (linkedRefsChunk.ts, noteEditorChunks.ts).
  useEffect(() => { void loadLinkedReferences(); void loadNoteFormChunks() }, [])
  // Notes as pages (notes-atlas D1): an open note, a day or the journal takes the page, on every width.
  const phonePage = !!id || !!day || journal

  const noteTasks = useMemo(() => openTasksByNote(tasks), [tasks]) // the Stream's task count (note-tasks D4)
  const entries = useStableEntries(useMemo(() => noteEntries(tasks, projects, notes), [tasks, projects, notes]))
  const world = useMemo<TokenWorld>(() => ({ projects, labels, notes }), [projects, labels, notes])
  const pinnedIds = useMemo(() => pinnedNoteIds(prefs?.favourites), [prefs?.favourites])
  // The link index is read only for a chip that needs it.
  const linked = useLinkedTargets(tokens.some((x) => x.key === 'orphan'))
  const links = useLinkIndex(tokens.some((x) => x.key === 'linked'))
  // Task notes only with a kind: chip (notes-page-own-notes); the Graph keeps every node, it draws links.
  const listed = useMemo(() => listedByKind(entries, tokens), [entries, tokens])
  const filtered = useMemo(() => filterByTokens(listed, tokens, {
    projects, pinnedIds, linked, now: Date.now(),
    linkedWith: (noteId) => (links ? new Set([...links.index.references('note', noteId), ...links.index.links('note', noteId)].map((r) => `${r.kind}:${r.id}`)) : null),
  }), [listed, tokens, projects, pinnedIds, linked, links])
  const pending = filtered === null
  // The token being typed is not a word yet: the search waits for it (D6).
  const typing = typingOf(text)
  const query = typing?.kind === 'value' ? replaceTyping(text, typing, '') : text
  const kept = useMemo(() => onShelf(filtered ?? [], tokens, query), [filtered, tokens, query]) // shelved notes only with words or the chip (notes-shelve D2)
  // The list without words in the chosen order; search results keep their ranking (notes-sort D3).
  const sorted = useMemo(() => (sort.by === 'changed' && !sort.reversed ? kept : sortNotes(kept, sort, currentLanguage())), [kept, sort])
  // The search index is built in short slices once the page is open (or on the first
  // search, if that comes first) and forgets notes no longer listed.
  useEffect(() => { index.current?.prune(entries) }, [entries])
  useEffect(() => warmSoon(() => (index.current ??= new NoteIndex(currentLanguage())).warm(entries, 8)), [entries])
  // Dropped when the account locks (D4).
  useEffect(() => onEncryptionChange(() => { const s = encryptionSnapshot(); if (s.enabled && !s.unlocked) index.current?.clear() }), [])
  const rows = useMemo<Row[]>(() => {
    if (!query.trim()) return sorted.map((entry) => ({ entry }))
    index.current ??= new NoteIndex(currentLanguage())
    // Snippets for the rows shown (list-rendering-at-scale: one per hit took most of a keystroke).
    return index.current.search(kept, query, undefined, limit).map((r) => ({ entry: r.note, snippet: r.snippet }))
  }, [kept, sorted, query, limit])
  const typed = query.trim()
  // With no words and no chip, pinned notes come first (notes-home D4), and the Sheets open on Today and From your notes (notes-sheets D2).
  const home = !typed && tokens.length === 0
  const todayNote = useTodayNoteId()
  const groups = useMemo(() => {
    if (!home || graphMode) return { pinned: [], recent: [] }
    return homeGroups(sheetsMode && todayNote ? sorted.filter((e) => e.id !== todayNote) : sorted, pinnedIds)
  }, [home, graphMode, sheetsMode, todayNote, sorted, pinnedIds])
  const pinnedRows = useMemo<Row[]>(() => groups.pinned.map((entry) => ({ entry })), [groups])
  // The heading names the order once it is not the default, or under Pinned.
  const sortNamed = !typed && (pinnedRows.length > 0 || sort.by !== 'changed' || sort.reversed)
  const recent = useMemo<Row[]>(() => (home && !graphMode ? groups.recent.map((entry) => ({ entry })) : rows), [home, graphMode, groups, rows])
  const recentShown = recent.slice(0, limit)
  const shown = [...pinnedRows, ...recentShown]
  // Ticking standalone notes the user may write (notes-bulk-actions D1, D2); none in Graph mode.
  const bulk = useNoteBulk({ rows: shown.map((r) => r.entry), enabled: mode === 'list' || sheetsMode, projects, labels, memberships, favourites: prefs?.favourites })
  // The cursor starts on the first match, else on New note; the arrows in the field move it.
  const at = typed ? Math.min(cursor ?? (shown.length > 0 ? 1 : 0), shown.length) : -1
  useNotesMarks(entries.length > 0, query, rows)
  useEffect(() => { writeString(NOTES_VIEW_KEY, mode === 'list' ? NOTES_VIEW_LIST : mode) }, [mode]) // the last mode shown is where Notes opens next (D1)
  const graphEntries = useMemo(() => onShelf(entries, tokens, ''), [entries, tokens]) // Graph: chips are the topic, words find (D4, D5); no shelved node
  const matches = useMemo(() => (graphMode && typed ? rows.map((r) => r.entry.key) : null), [graphMode, typed, rows])
  const topic = useMemo(() => (graphMode && tokens.length > 0 && filtered ? new Set(filtered.map((e) => e.key)) : null), [graphMode, tokens.length, filtered])
  const switchMode = (m: NotesMode) => showNotesAs(m, id)
  // The Sheets (notes-sheets D2): the page lies on the canvas, a few sheets a frame, each in the shortest column.
  const wall = useCanvas(sheetsMode && !phonePage)
  const mountedSheets = useMounted(wall ? shown.length : 0, typed ? 'matches' : 'sheets')
  useWall(list)

  const changeTokens = (next: NoteToken[]) => {
    setTokens(next)
    setCursor(null)
    setLimit(NOTES_PAGE)
    writeJSON(NOTE_TOKENS_KEY, next) // storage refused: the chips hold for this visit
  }
  const chips = useProjectChip(sheetsMode, notes, projects, tokens, changeTokens)
  useCollectionOpened((next) => { changeTokens(next); setText('') }) // a collection opened from the sidebar (notes-atlas D3)
  const changeText = (next: string) => { setText(next); setLimit(NOTES_PAGE); setCursor(null) }
  const changeSort = (by: NoteSortBy) => { pickSort(by); setLimit(NOTES_PAGE) }

  // A new note takes the project of the first `in:` chip the user may write in, and the labels of the label chips (D6).
  const placeOfNew = () => placeFrom(tokens, projects, labels, memberships)
  const newNote = () => act(createNote(placeOfNew()).then((id) => {
    if (!desktop) focusTitleOnOpen(id)
    navigate({ view: 'notes', id })
  }))
  const fromTemplate = useFromTemplate(() => placeOfNew().project_id)
  // New note "<text>": titled with the words, in the chips' project and labels (D3), one Undo, the caret in its body; a second Enter while it runs creates nothing.
  const creating = useAction()
  const createFromSearch = () => creating.act(async () => {
    const title = [...typed].slice(0, TITLE_MAX).join('')
    if (!title) return
    const created = await createNoteWithUndo({ title, ...placeOfNew() })
    if (!created) return
    setText('')
    setCursor(null)
    focusBodyOnOpen(created)
    navigate({ view: 'notes', id: created })
  })
  const togglePin = (noteId: string) => act(setFavourite('note', noteId, !isFavourite(prefs, 'note', noteId)))
  useNewNoteAddress(graphMode, streamMode, composer, placeOfNew, newNote)

  useShortcutScope('view', {
    // In the Stream, New note is the composer (notes-stream D2).
    'notes.new': () => (streamMode ? composer.current?.focus() : newNote()),
    'notes.from-template': fromTemplate.open, 'notes.record': recordVoiceNote,
    'notes.search': openSearch,
    'notes.view-mode': () => switchMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]),
  }, { view: 'notes', enabled: !phonePage })

  if (phonePage) return journal ? <Suspense fallback={null}><Journal /></Suspense> : day ? <Suspense fallback={null}><DailyNotePage day={day} /></Suspense> : <NotePage id={id as string} />

  const searchRow = (!streamMode && (desktop || !sheetsMode)) || searchShown || !!text || chips.fieldTokens.length > 0
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const labelById = new Map(labels.map((l) => [l.id, l]))
  const now = Date.now()
  const rowsOf = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('[data-note-open]') ?? [])]
  const focusRow = (i: number) => rowsOf()[i]?.focus()
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const all = rowsOf()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    if (at < 0) return
    // The selection's keys first (notes-bulk-actions D3).
    if (bulk.onListKey(e, all, at)) return
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); all[at].click(); return }
    const rowKey = all[at].closest('[data-note-key]')?.getAttribute('data-note-key') ?? ''
    if (e.key === 'p' && rowKey.startsWith('note:')) { e.preventDefault(); e.stopPropagation(); togglePin(rowKey.slice(5)); return }
    if (noteRowKey(e, rowKey, entries, memberships)) return
    moveInRows(e, all, at, sheetsMode)
  }
  // The field's own keys come first (chips, suggestions); these move the list's cursor.
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // Graph mode (D4): Enter and the arrows fly to the next or previous match, Escape returns to the graph.
    if (composing(e)) return
    if (graphMode && graphFieldKey(e, typed, graph)) return
    if (typed && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setCursor(Math.max(0, Math.min(shown.length, at + (e.key === 'ArrowDown' ? 1 : -1))))
      return
    }
    if (typed && e.key === 'Enter') {
      e.preventDefault()
      rowsOf()[at]?.click()
      return
    }
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    // An empty search row in the Stream folds away again, back to the composer; so it does over a phone's Sheets.
    if (streamMode && !text && tokens.length === 0) { setSearchShown(false); composer.current?.focus(); return }
    if (sheetsMode && !text) setSearchShown(false)
    const all = rowsOf()
    const current = all.findIndex((b) => b.getAttribute('aria-current') === 'true')
    // Back to the list: the open note's row, else the first note (New note "<text>" only when nothing matched).
    const first = all.findIndex((b) => !b.hasAttribute('data-note-create'))
    if (all.length) focusRow(current >= 0 ? current : Math.max(0, first))
    else e.currentTarget.blur()
  }

  const renderRow = ({ entry, snippet }: Row, cursored: boolean) => {
    const standalone = entry.source === 'note'
    return <NotesListRow key={entry.key} entry={entry} snippet={snippet} cursored={cursored} openId={id} pinned={standalone && pinnedIds.includes(entry.id)}
      editable={standalone && canEditTasks(roleOf(entry.projectId, memberships))} projectById={projectById} labelById={labelById} now={now} tick={bulk.tickOf(entry.key)} onPin={togglePin} />
  }

  // The header's menu: Sort in the Sheets and the List, the graph's display choices (D2) in Graph mode, which ignores the order.
  const templateItem = !desktop && <FromTemplateItem onOpen={fromTemplate.open} />
  const [shelf, toggleShelf] = shelfOf(tokens, changeTokens) // the shelf (notes-shelve D2): its count, no composer, no per-row word
  const overflow = mode === 'list' || sheetsMode ? <>{templateItem}{bulk.selectItem}<ShelfItem on={shelf} onToggle={toggleShelf} /><MenuSeparator /><NotesSortItems sort={sort} onSort={changeSort} /></> : streamMode ? <>{templateItem}<ShelfItem on={shelf} onToggle={toggleShelf} /></> : <>{templateItem}<GraphShowItems show={show} /></>

  return (
    <PageBody width={sheetsMode ? 'wide' : 'list'} data-page="notes" flush={graphMode} className={graphMode ? 'page-fill flex flex-col' : undefined} data-notes-mode={mode} data-shelf={shelf || undefined}>
      <NotesHeader count={listed.filter((e) => !e.shelved === !shelf).length} desktop={desktop} onNew={newNote} composerOwnsNew={streamMode} onFromTemplate={fromTemplate.open} templateAnchor={fromTemplate.anchor}
        viewSwitch={<>{!searchRow && <IconButton icon="search" label={t('Search notes')} shortcut={keysOf('notes.search')} onClick={openSearch} data-notes-search-open />}<NotesModeSwitch mode={mode} onChange={switchMode} compact={!desktop} /></>} overflow={overflow}>
        {sheetsMode && (desktop || !searchRow) && <ProjectChips collections={chips.collections} chosen={chips.shown} all={chips.all} onPick={chips.pick} />}
        {searchRow ? <NoteSearchField text={text} onText={changeText} tokens={chips.fieldTokens} onTokens={chips.changeFieldTokens} projects={projects} labels={labels} world={world}
          inputRef={search} onListKey={onFieldKey} label={graphMode ? t('Find a note') : t('Search notes')} shortcut={keysOf('notes.search')} /> : null}
      </NotesHeader>
      {!graphMode && <ProjectTasksLink tokens={tokens} tasks={tasks} projectById={projectById} />}{fromTemplate.picker}
      {streamMode ? (
        <StreamView composer={shelf ? null : <StreamComposer projects={projects} labels={labels} writable={(pid) => canEditTasks(roleOf(pid, memberships))} inputRef={composer}
          onSave={(f) => createNoteWithUndo({ ...placeOfNew(), ...f, project_id: f.project_id ?? placeOfNew().project_id, labels: f.labels.length ? f.labels : placeOfNew().labels })} />}
          pending={pending} empty={listed.length === 0 && !typed && tokens.length === 0}
          rows={typed ? shown.map((r) => r.entry) : null} entries={kept} limit={limit} onMore={() => setLimit((n) => n + NOTES_PAGE)}
          list={list} onListKey={onListKey} renderEntry={(entry) => <NotesStreamEntry key={entry.key} entry={entry} openId={id} pinned={pinnedIds.includes(entry.id)}
            editable={canEditTasks(roleOf(entry.projectId, memberships))} projectById={projectById} labelById={labelById} onPin={togglePin} tasks={noteTasks.get(entry.id) ?? 0} />} />
      ) : listed.length === 0 && !typed && tokens.length === 0 ? <NotesEmpty onNew={newNote} /> : graphMode ? (
        <Suspense fallback={<div className="notes-graph" data-notes-graph />}>
          <NotesGraph entries={graphEntries} topic={topic} topicKey={JSON.stringify(tokens)} matches={matches} openId={id} handle={graph} />
        </Suspense>
      ) : pending || (sheetsMode && (!liveTasks || prefs === undefined)) ? null /* what leads the wall comes with the tasks and the pins: once shown, nothing moves */ : sheetsMode ? (
        <>
          <ul ref={list} className="notes-wall" aria-label={t('Notes')} onKeyDown={onListKey} onPointerDown={holdForRowMenu} onContextMenu={contextForRowMenu} data-notes-list data-notes-wall>
            {typed && <NewNoteRow text={typed} cursor={at === 0} onCreate={() => act(createFromSearch())} />}
            {home && <TodayCard />}
            {home && <NoteTasks />}
            {shown.slice(0, mountedSheets).map((r, i) => <WallSheet key={r.entry.key} entry={r.entry} snippet={r.snippet} cursor={typed ? i + 1 === at : false} pinned={r.entry.source === 'note' && pinnedIds.includes(r.entry.id)}
              editable={canEditTasks(roleOf(r.entry.projectId, memberships))} project={r.entry.projectId ? projectById.get(r.entry.projectId) : undefined} now={now} tick={bulk.tickOf(r.entry.key)} onPin={togglePin} />)}
          </ul>
          <NotesListFoot none={shown.length === 0 && !typed} more={recent.length > recentShown.length} shown={shown.length} total={pinnedRows.length + recent.length} onMore={() => setLimit((n) => n + NOTES_PAGE)} />
        </>
      ) : (
        <>
          <ul ref={list} className="space-y-px" aria-label={t('Notes')} onKeyDown={onListKey} data-notes-list>
            {typed && <NewNoteRow text={typed} cursor={at === 0} onCreate={() => act(createFromSearch())} />}
            {pinnedRows.length > 0 && <GroupHeading title={t('Pinned')} count={pinnedRows.length} testId="pinned" />}
            {pinnedRows.map((r) => renderRow(r, false))}
            {sortNamed && <GroupHeading title={sortHeading(sort)} count={recent.length} testId="recent" />}
            {recentShown.map((r, i) => renderRow(r, typed ? i + 1 === at : false))}
          </ul>
          <NotesListFoot none={shown.length === 0 && !typed} more={recent.length > recentShown.length} shown={shown.length} total={pinnedRows.length + recent.length} onMore={() => setLimit((n) => n + NOTES_PAGE)} />
        </>
      )}
      {(mode === 'list' || sheetsMode) && bulk.bar}
    </PageBody>
  )
}

/** Calls back with the chips of a collection opened from the sidebar while this page is open (notes-atlas D3). */
function useCollectionOpened(apply: (tokens: NoteToken[]) => void) {
  const latest = useRef(apply)
  latest.current = apply
  useEffect(() => {
    const on = (e: Event) => latest.current((e as CustomEvent<NoteToken[]>).detail)
    window.addEventListener(COLLECTION_EVENT, on)
    return () => window.removeEventListener(COLLECTION_EVENT, on)
  }, [])
}

/**
 * /notes?new=1 (the palette's New note): create one, open it, drop the parameters.
 * `template=<id>` starts from that template as From template… does (android-note-widget D3).
 */
function useNewNoteAddress(
  graphMode: boolean,
  streamMode: boolean,
  composer: RefObject<HTMLTextAreaElement | null>,
  placeOfNew: () => { project_id: string | null },
  newNote: () => void,
): void {
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('new') !== '1') return
    const templateId = params.get('template')
    history.replaceState(history.state, '', graphMode ? '/notes?view=graph' : streamMode ? '/notes?view=stream' : '/notes')
    if (templateId) {
      void widgetTemplate(templateId).then((src) => {
        if (!src) { if (streamMode) composer.current?.focus(); else newNote(); return }
        void makeFromTemplate(src, placeOfNew().project_id).then((created) => { if (created) { focusBodyOnOpen(created); navigate({ view: 'notes', id: created }) } })
      })
      return
    }
    // In the Stream the add button writes in the composer (notes-stream D2).
    if (streamMode) composer.current?.focus()
    else newNote()
  })
}

/** From template… (note-templates): the split part of New note, and Shift+Q; the new note opens with the caret in its body. */
function useFromTemplate(projectOf: () => string | null | undefined) {
  const anchor = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const created = (id: string) => { focusBodyOnOpen(id); navigate({ view: 'notes', id }) }
  const picker = <TemplatePicker open={open} anchor={anchor} projectId={projectOf() ?? null} onClose={() => setOpen(false)} onCreated={created} />
  return { anchor, open: () => setOpen(true), picker }
}

/** Whether the `shelved` chip is on, and the toggle that adds or removes it. */
function shelfOf(tokens: readonly NoteToken[], change: (next: NoteToken[]) => void): [boolean, () => void] {
  const on = tokens.some((x) => x.key === 'shelved')
  return [on, () => change(on ? tokens.filter((x) => x.key !== 'shelved') : [...tokens, { key: 'shelved' }])]
}

/** The shelf in the page menu (notes-shelve D2): the same `shelved` chip as typing it, so the shelf has a way in. */
function ShelfItem({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return <><MenuSeparator /><MenuItem label={t('Shelved notes')} icon="archive" checked={on} onSelect={onToggle} data-notes-shelf /></>
}

/** Below 768 px New note's split part is not shown (the add button starts a blank note), so From template… is the page menu's first item (phone-rest D5). */
function FromTemplateItem({ onOpen }: { onOpen: () => void }) {
  return <><MenuItem label={t('From template…')} icon="copy" onSelect={onOpen} data-note-from-template-item /><MenuSeparator /></>
}

/** The graph's display choices (notes-graph D2), in the header's menu in Graph mode. */
function GraphShowItems({ show }: { show: ReturnType<typeof graphShow.use> }) {
  return (
    <>
      <MenuItem label={t('Notes without links')} checked={show.orphans} onSelect={() => graphShow.set({ ...show, orphans: !show.orphans })} data-notes-graph-show="orphans" />
      <MenuItem label={t('Tasks and projects without notes')} checked={show.secondary} onSelect={() => graphShow.set({ ...show, secondary: !show.secondary })} data-notes-graph-show="secondary" />
    </>
  )
}
