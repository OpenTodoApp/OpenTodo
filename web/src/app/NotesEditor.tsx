// The rich-text notes editor (OpenSpec changes `collaborative-rich-text` and
// `editor-everywhere`). This module is loaded with React.lazy from TaskDetail and
// ProjectNote, so ProseMirror and Yjs are a separate chunk fetched when a note is
// first opened.
import { PresenceAvatars, peopleIn, presenceExtraRem, presencePlugin } from './notePresenceView'
import { noteCommentsPlugin, useWritingTogether } from './noteCommentsView'
import { makePlanCommand } from './notePlanCommand'
import { scanInto } from './noteScanCommand'
import { canRecord } from '../lib/voice/support'
import { recordingFile } from '../lib/voice/recorder'
import { openVoiceNote } from './notes/voiceNote'
import { recordNoteSelection } from '../lib/noteSelection'
import { Fragment, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { closeHistory, undoDepth } from 'prosemirror-history'
import { Selection, TextSelection, type Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import * as Y from 'yjs'
import { noteParent, queueFiles, isImage } from '../lib/attachments'
import { byteLength, MAX_PLAINTEXT_BYTES } from '../lib/crypto'
import { DocTooLargeError, MAX_DOC_CHARS_ENCRYPTED, MAX_TEXT_VALUE } from '../lib/docfields'
import { encryptionSnapshot } from '../lib/e2ee'
import { checkLinesIn, linesToLinks, mentionIds, sameIds } from '../lib/editorNotes'
import { planLineHabits, planLineTasks, type NoteTaskHome } from '../lib/noteTasks'
import { foldNote, mutateMany, saveNote, type Change, type PushTiming } from '../lib/ops'
import { activeBody, activeBodyName, decodeDoc, docBytes, encodeDoc, MAX_DOC_CHARS, renderMarkdown, toModel, WARN_DOC_CHARS } from '../lib/richtext'
import { appLinkStops, applyBody, createState, insertBlocks, linkHrefAt, linkSpaceKey, pastedText, pmToModel, remoteKey, schema, writeBody, type EditorHooks } from '../lib/richtextEditor'
import { pushPendingNotes } from '../lib/sync'
import { useMe } from '../lib/timeEntries'
import type { Suggest } from '../lib/editorSuggest'
import { suggestKey } from '../lib/editorSuggest'
import { linkCandidates, MAX_LINK_ROWS, type LinkCandidate } from '../lib/linkPicker'
import { dayOfQuery } from '../lib/dayLinks'
import { dailyTitle, ensureDailyNote } from '../lib/dailyNotes'
import { dailyNoteId } from '../lib/dailyNoteId'
import { loadQuickAddSettings, resolveLanguages } from '../lib/nlp'
import { habitRowsOf, habitStats } from '../lib/habits'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { useMembershipMap, usePersonRows, useProjects, useUserPrefsRow } from '../lib/localData'
import { usePeopleEnabled } from '../lib/peoplePrefs'
import { namedPeople } from '../lib/persons'
import { NO_TASKS, useLiveTasks } from '../lib/liveTasks'
import { hrefOf, refOf } from '../lib/noteLinks'
import { linkTaps } from '../lib/linkTap'
import { checkBoxAt, checkTaps, toggleCheck } from './checkTaps'
import { safeHref } from '../lib/markdown'
import { APP_HREF, isAppLink, openAppLink } from '../lib/appLinks'
import { planNote } from '../lib/noteOps'
import { useNoteRows } from '../lib/noteRows'
import type { Clock, Task } from '../lib/types'
import { logicalToday, parseClock } from '../lib/dates'
import { EditorToolbar, openCellMenu, useEditorChrome } from './EditorChrome'
import { useNotesRowTop } from './notesRowTop'
import { FormattingToggle, useFormattingToggle } from './FormattingToggle'
import { InsertButton } from './editor/InsertBar'
import type { CommandEnv, LinkPickerEnv } from './editorCommands'
import { codeViews } from './editorCode'
import { imageViews } from './editorImage'
import { refViews } from './editorRef'
import { openRef } from './RefChip'
import { LinkDialog } from './LinkDialog'
import { Markdown } from './Markdown'
import { useMentionTargets } from './useMentionTargets'
import { filesFrom } from '../lib/pastedFiles'
import type { OutlinePlace } from './editor/NoteOutline'
import { headingStops, useNoteOutline } from './editor/useNoteOutline'
import { useSourceMode } from './editor/useSourceMode'
import { DESKTOP_HEADER_QUERY, ErrorText, IconButton, useCopy, useMediaQuery } from '../ui'
import type { ReactNode } from 'react'
import { preferredLanguages, t } from '../lib/i18n'
import { keysOf } from '../lib/shortcuts'
import { messageOf } from '../lib/errorText'

/**
 * Debounce between the last keystroke and saving the note on the device (design D3).
 * The timed save is pushed after the note's pause (notes-save-cadence D2); leaving
 * the editor pushes at once.
 */
const SAVE_MS = 400
const NO_TARGETS: ReturnType<typeof useMentionTargets> = []
const LOCAL = 'local'
const REMOTE = 'remote'
/**
 * The size of a note not measured yet: measuring encodes the document and renders its
 * Markdown, which opening a note did twice before it could paint (note-references, issue
 * #2326); the input cap measures it on the first keystroke instead.
 */
const UNKNOWN = -1

/**
 * How full the note is, scaled to MAX_DOC_CHARS (the unit the editor's input cap
 * uses): the larger of the encoded document against its cap and the Markdown
 * projection against the cap of an ordinary text value. Both are lower for an
 * account with end-to-end encryption.
 */
function usage(doc: Y.Doc, pm: import('prosemirror-model').Node): number {
  const encrypted = encryptionSnapshot().enabled
  const docCap = encrypted ? MAX_DOC_CHARS_ENCRYPTED : MAX_DOC_CHARS
  const textCap = encrypted ? MAX_PLAINTEXT_BYTES : MAX_TEXT_VALUE
  const text = byteLength(JSON.stringify(renderMarkdown(pmToModel(pm))))
  return Math.ceil(Math.max(encodeDoc(doc).length / docCap, text / textCap) * MAX_DOC_CHARS)
}

/**
 * Whose note the editor edits: a task's, a project's (OpenSpec change project-notes,
 * D3) or a standalone note's (notes-overview D7: no mentions or Make subtask; images since note-attachments).
 */
export interface NoteTarget {
  entity: 'task' | 'project' | 'note'
  id: string
  notes_doc?: string
  description?: string
  /** A task's project (members to mention) and the members its note mentions (editor-everywhere D7). */
  project_id?: string | null
  note_mentions?: string[]
  /** A standalone note's workspace: Make tasks puts tasks without a project in its Inbox (note-checklist-tasks). */
  workspace_id?: string | null
  _clock?: Clock
}

/** The editor behind a notes element (tests and scripts drive it like a person would). */
const views = new WeakMap<Element, EditorView>()
/** @internal */
export function noteViewOf(el: Element): EditorView | undefined {
  return views.get(el)
}

/**
 * Make subtask in a task's note, Make tasks in a project or standalone note (design D6,
 * note-checklist-tasks D1 to D3): each check-list line of the selection becomes a link
 * to its new task; `save` writes the tasks and the note in one batch and remembers the
 * history depth for Undo. More than 50 lines: the first 50, and the editor says so.
 */
function makeTasksCommand(o: { enabled: boolean; habits?: boolean; home: () => NoteTaskHome; notify: (m: string) => void; save: (changes: Change[], ids: string[], depth: number) => Promise<void> }): Command {
  return (state, dispatch, v) => {
    const { lines, more } = checkLinesIn(state)
    if (!o.enabled || lines.length === 0) return false
    if (!dispatch || !v) return true
    void (async () => {
      const home = o.home()
      // Make habits (habit-notes D5): the habit preset; a completion-relative line stays a plain task, named after the write.
      const habits = o.habits && !('subtasksOf' in home) ? await planLineHabits(lines, home) : null
      const planned = habits ? habits.planned : await planLineTasks(lines, home)
      // The lines as they are now (a remote merge may have moved them meanwhile).
      const now = checkLinesIn(v.state).lines
      if (v.isDestroyed || now.length !== lines.length || now.some((l, i) => l.title !== lines[i].title)) return
      v.dispatch(closeHistory(linesToLinks(v.state, now, planned.map((p) => p.id), planned.map((p) => String(p.change.patch.title)))))
      await o.save(planned.map((p) => p.change), planned.map((p) => p.id), undoDepth(v.state))
      if (habits?.plain.length) o.notify(t('Repeats after completion, so made a task, not a habit: {titles}', { titles: habits.plain.join(', ') }))
      if (more) o.notify(t('{n, plural, one {# line was left: at most 50 at once.} other {# lines were left: at most 50 at once.}}', { n: more }))
    })()
    return true
  }
}

/** A link node in place of the typed `[[text`, then a space (note-links D3). */
function insertLink(view: EditorView, s: Suggest, kind: LinkCandidate['kind'], id: string, title: string) {
  if (s.embed && kind === 'note') return insertEmbed(view, s, id, title)
  const node = schema.nodes.ref.create({ href: hrefOf(kind, id), label: title })
  // The space after the link: punctuation typed next takes its place (linkSpacePlugin).
  return view.state.tr.replaceWith(s.from, s.to, [node, schema.text(' ')]).setMeta(linkSpaceKey, s.from + node.nodeSize).scrollIntoView()
}

/**
 * A note shown in place of the typed `![[text` (note-embeds D4): on a line of its own,
 * the rest of the line moving below it, the caret on the line after it.
 */
function insertEmbed(view: EditorView, s: Suggest, id: string, title: string) {
  const embed = schema.nodes.paragraph.create(null, schema.nodes.ref.create({ href: hrefOf('note', id), label: title, embed: '' }))
  const tr = view.state.tr.delete(s.from, s.to)
  const $at = tr.doc.resolve(s.from)
  const line = $at.parent
  if (line.type === schema.nodes.paragraph && line.childCount === 0) {
    // An empty line becomes the embed, with an empty line after it to go on writing.
    tr.replaceWith($at.before(), $at.after(), [embed, schema.nodes.paragraph.create()])
    return tr.setSelection(TextSelection.create(tr.doc, $at.before() + embed.nodeSize + 1)).scrollIntoView()
  }
  // Otherwise the line splits at the caret and the embed goes between its two halves.
  tr.split(s.from)
  const between = s.from + 1
  tr.insert(between, embed)
  return tr.setSelection(TextSelection.create(tr.doc, between + embed.nodeSize + 1)).scrollIntoView()
}

/** Make habits next to Make tasks in a project or standalone note, only while Habits is on (habit-notes D5). */
function useMakeHabits(offered: boolean, o: Omit<Parameters<typeof makeTasksCommand>[0], 'enabled' | 'habits'>): Command | undefined {
  const on = useHabitsEnabled()
  return offered && on ? makeTasksCommand({ ...o, enabled: true, habits: true }) : undefined
}

/** A habit in the picker while Habits is on (habit-notes D4): the habit mark and its kept measure, for the few rows shown. */
function withHabits(rows: LinkCandidate[], tasks: readonly Task[], on: boolean): LinkCandidate[] {
  if (!on) return rows
  let rowsOf: ((series: Task) => readonly Task[]) | undefined
  const today = logicalToday()
  return rows.map((c) => {
    const task = c.kind === 'task' ? tasks.find((x) => x.id === c.id) : undefined
    if (!task?.habit || task.completed_at) return c
    rowsOf ??= habitRowsOf(tasks)
    const stats = habitStats(task, rowsOf(task), today)
    return { ...c, habit: { measure: stats ? t('{kept} of {of}', { kept: stats.kept, of: stats.keptOf }) : null } }
  })
}

/**
 * The `[[` picker over the current workspace's rows (D3): only the project's items
 * in a note of a shared project; New note creates the note and the link in one
 * batch (`save`), which one Undo of the editor reverts.
 */
/**
 * The day a `[[` query names, as a candidate for that day's note (note-journal D3), first in the list;
 * only while Daily notes is on. The note is written when the link is made, if it does not exist yet.
 */
function dayCandidate(query: string, me: string | null, on: boolean): LinkCandidate | null {
  if (!on || !me) return null
  const settings = loadQuickAddSettings()
  const day = dayOfQuery(query, { ...parseClock(), languages: resolveLanguages(settings, preferredLanguages()) }, { today: t('Today'), tomorrow: t('Tomorrow'), yesterday: t('Yesterday') })
  return day ? { kind: 'note', id: dailyNoteId(me, day), title: dailyTitle(day), secondary: t('Daily note'), done: false, day } : null
}

function useLinkPicker(o: { self: string; projectId: string | null; enabled: boolean; save: (change: Change, id: string, depth: number) => Promise<void> }): LinkPickerEnv | undefined {
  const tasks = useLiveTasks() ?? NO_TASKS
  const projects = useProjects()
  const notes = useNoteRows()
  const peopleOn = usePeopleEnabled()
  const saved = usePersonRows(peopleOn && o.enabled)
  const people = useMemo(() => namedPeople(saved ?? []), [saved])
  const memberships = useMembershipMap()
  const scope = o.projectId && memberships.has(o.projectId) ? o.projectId : null
  const habits = useHabitsEnabled()
  const me = useMe()
  const prefs = useUserPrefsRow()
  const daily = prefs?.daily_notes === true
  if (!o.enabled) return undefined
  return {
    candidates: (query) => {
      const rows = withHabits(linkCandidates(query, { tasks, projects, notes, people, scope, self: o.self, untitled: t('Untitled note') }), tasks, habits)
      const day = dayCandidate(query, me, daily)
      return day && `note:${day.id}` !== o.self ? [day, ...rows.filter((r) => r.id !== day.id)].slice(0, MAX_LINK_ROWS) : rows
    },
    insert: (view, s, item) => {
      if (!item.day) {
        view.dispatch(insertLink(view, s, item.kind, item.id, item.title))
        view.focus()
        return
      }
      // A day's note (note-journal D3): written first when the day has none, then linked.
      const day = item.day
      void (async () => {
        const id = await ensureDailyNote(day, prefs)
        const cur = suggestKey.getState(view.state)?.active
        if (!id || view.isDestroyed || !cur || cur.kind !== 'link') return
        view.dispatch(insertLink(view, cur, 'note', id, item.title))
        view.focus()
      })()
    },
    create: (view, _s, title) => {
      void (async () => {
        const change = await planNote({ title, project_id: o.projectId })
        // The typed text as it is now (a remote merge may have moved it meanwhile).
        const s = suggestKey.getState(view.state)?.active
        if (view.isDestroyed || !s || s.kind !== 'link') return
        view.dispatch(closeHistory(insertLink(view, s, 'note', change.entityId, title.trim())))
        view.focus()
        await o.save(change, change.entityId, undoDepth(view.state))
      })()
    },
  }
}

/** The hidden file field behind the Image command. */
function ImagePicker({ picker, onFiles }: { picker: RefObject<HTMLInputElement | null>; onFiles: (files: File[]) => void }) {
  return (
    <input ref={picker} type="file" accept="image/*" multiple hidden aria-label={t('Choose an image for the note')}
      onChange={(e) => {
        const files = Array.from(e.target.files ?? [])
        e.target.value = ''
        onFiles(files)
      }} />
  )
}

/** A pasted or dropped image is attached to the task and shown in the note. */
function imageHandlers(taskId: string) {
  const take = (view: EditorView, data: DataTransfer | null) => {
    const files = filesFrom(data).filter((f) => isImage(f.type))
    if (files.length === 0) return false
    void embedImages(view, taskId, files)
    return true
  }
  return {
    handlePaste: (view: EditorView, event: ClipboardEvent) => take(view, event.clipboardData),
    handleDrop: (view: EditorView, event: DragEvent) => take(view, event.dataTransfer),
  }
}

/** Attach image files to the task and embed them at the selection, as one change (design D5). */
async function embedImages(view: EditorView, taskId: string, files: File[]): Promise<void> {
  const images = files.filter((f) => isImage(f.type))
  if (images.length === 0) return
  const ids = await queueFiles(taskId, images)
  if (view.isDestroyed) return
  const nodes = ids.map((id, i) => schema.nodes.image.create({ id, alt: images[i].name.replace(/\.[a-z0-9]+$/i, '') }))
  view.dispatch(insertBlocks(view.state, nodes).scrollIntoView())
  view.focus()
}

/** Record in the `/` menu (voice-notes-capture D1): the sheet records, then the file and the words heard go in at the selection, as one change. */
function recordInto(view: { readonly current: EditorView | null }, parent: string | null, readOnly: boolean | undefined): (() => void) | undefined {
  if (!parent || readOnly || !canRecord()) return undefined
  return () => openVoiceNote({
    insert: async (rec, paragraphs) => {
      const [id] = await queueFiles(parent, [recordingFile(rec.blob, t('Voice note'))])
      const v = view.current
      if (!v || v.isDestroyed) return
      const nodes = [schema.nodes.image.create({ id, alt: t('Voice note') }), ...paragraphs.map((p) => schema.nodes.paragraph.create(null, schema.text(p)))]
      v.dispatch(insertBlocks(v.state, nodes).scrollIntoView())
      v.focus()
    },
  })
}

/** A ref that always holds the latest value (read by callbacks made once). */
function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value)
  ref.current = value
  return ref
}

/** Calls `save` when the page is hidden or unloaded; returns the cleanup. */
function onLeave(save: () => void): () => void {
  const onHide = () => { if (document.visibilityState === 'hidden') save() }
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', save)
  window.addEventListener('beforeunload', save)
  return () => {
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', save)
    window.removeEventListener('beforeunload', save)
  }
}

/** A document this device cannot read: its plain text instead. */
function UnreadableNote({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      <p role="note" className="text-meta text-warning">
        {t('This note\'s formatting could not be read on this device; its text is shown instead.')}
      </p>
      <div className="rounded-control border border-default p-3 text-body">
        <Markdown source={text} />
      </div>
    </div>
  )
}

/** Focuses the editor, typing `input` at the end when it is text. */
function focusAt(v: EditorView, input: true | string, point?: { left: number; top: number }) {
  if (point) {
    const hit = v.posAtCoords(point)
    if (hit) v.dispatch(v.state.tr.setSelection(Selection.near(v.state.doc.resolve(hit.pos))))
  }
  v.focus()
  if (typeof input !== 'string') return
  const tr = v.state.tr.setSelection(TextSelection.atEnd(v.state.doc))
  v.dispatch(input ? tr.insertText(input) : tr)
}

/** The inline review restores the body's scroll position before focusing the clicked text. */
export interface InitialNoteView {
  scroller: HTMLElement
  scrollTop: number
  point?: { left: number; top: number }
}

interface NotesEditorProps {
  note: NoteTarget
  readOnly: boolean; copied?: boolean
  onCopied?: () => void
  /** A note page's place for the formatting bar, Insert first, at the foot of the page (notes-sheets D6); null until it is drawn. */
  bar?: HTMLElement | null
  /** The outline (note-outline D2): 'auto' for a column when the `[data-outline-room]` around the note is wide; else the menu. */
  outline?: OutlinePlace
  /** Focus the editor when it mounts (the project note opens in place); a string puts the caret at the end and types it there (a daily note's first keystrokes, daily-notes D3). */
  autoFocus?: boolean | string
  /** Called on Escape after the editor lost focus (the project note returns to its rendered view). */
  onEscape?: () => void
  /** Inline review: keep the corner controls out of the note's text flow. */
  reviewTools?: HTMLDivElement | null
  initialView?: InitialNoteView
}

export default function NotesEditor({ note, readOnly, autoFocus = false, onEscape, outline: outlinePlace = 'menu', copied, onCopied, bar, reviewTools, initialView }: NotesEditorProps) {
  const task = note
  const host = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const ydoc = useRef<Y.Doc | null>(null)
  const bodyName = useRef('')
  const size = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirty = useRef(false)
  const taskId = note.id
  const entity = note.entity
  const [unreadable, setUnreadable] = useState(false)
  const [sizeNote, setSizeNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // While focused the notes read as an editor; at rest a quiet block of text, or one placeholder line (ux-overhaul).
  const [editing, setEditing] = useState(false)
  // Mod-k asks for the address in the app's link dialog; the editor applies the answer.
  const [linkAsk, setLinkAsk] = useState<{ current: string; answer: (href: string | null) => void } | null>(null)
  const askLink = (current: string) => new Promise<string | null>((answer) => setLinkAsk({ current, answer }))
  const isTask = entity === 'task'
  const imageParent = imageParentOf(entity, taskId)
  // People, then the workspace's groups (group-mentions D4); a standalone note has nobody to notify.
  const targets = useMentionTargets(isTask ? note.project_id : null)
  const members = entity === 'note' ? NO_TARGETS : targets
  const me = useMe()
  const picker = useRef<HTMLInputElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const insert = bar !== undefined // a note page: its bar in place of the row and its toggle
  const formatting = useFormattingToggle('notes', !readOnly) // on a computer (notes-toolbar-desktop D1-D4); the row needs the view
  const inReview = reviewTools !== undefined
  const [reviewFormatting, setReviewFormatting] = useState(false)
  const rowId = `${useId()}-formatting`
  const [, setMounted] = useState(0)
  const [mentioned, projectId, workspace] = [useLatest(note.note_mentions), useLatest(note.project_id ?? null), useLatest(note.workspace_id ?? null)]
  // The subtask Make subtask created (or the note New note created), undone with the note's next undo of that step.
  const pendingSubtask = useRef<{ entity: 'task' | 'note' | 'project'; ids: string[]; depth: number } | null>(null)
  // One batch: the new subtasks, tasks or note and the note that links to them.
  const saveCreated = (kind: 'task' | 'note' | 'project') => async (changes: Change[], ids: string[], depth: number) => {
    pendingSubtask.current = { entity: kind, ids, depth }
    if (timer.current) clearTimeout(timer.current)
    dirty.current = false
    await mutateMany([...changes, { entity, entityId: taskId, patch: notePatch() }])
  }
  const makeSubtask = makeTasksCommand({ enabled: !readOnly, notify: (m) => chrome.notify(m), save: saveCreated('task'), home: () => (isTask ? { subtasksOf: taskId, projectId: projectId.current } : { projectId: entity === 'project' ? taskId : projectId.current, workspaceId: workspace.current }) })
  const linkTo = useLinkPicker({ self: `${entity}:${taskId}`, projectId: entity === 'project' ? taskId : note.project_id ?? null, enabled: !readOnly, save: (change, id, depth) => saveCreated('note')([change], [id], depth) })
  const source = useSourceMode(view, readOnly, () => onEscapeRef.current?.())
  const coarse = useMediaQuery('(pointer: coarse)')
  const rowTop = useNotesRowTop(frame, !readOnly && !insert) // a task's row sticks under the page's sticky header (#2014)
  const { others, comments } = useWritingTogether(view, frame, entity === 'note' ? taskId : null, readOnly, note.project_id)
  const env: CommandEnv = {
    notes: isTask, members: members.length > 0, askLink, notify: (m) => chrome.notify(m),
    pickImage: imageParent && !readOnly ? () => picker.current?.click() : undefined, record: recordInto(view, imageParent, readOnly), scan: entity === 'note' ? scanInto(view, { noteId: taskId, parent: imageParent, readOnly, notify: (m) => chrome.notify(m) }) : undefined, makeSubtask: readOnly ? undefined : makeSubtask, linkTo, source: () => sourceRef.current.toggle(), comment: comments.enabled ? comments.start : undefined, plan: entity === 'note' && !readOnly ? makePlanCommand({ noteId: taskId, workspaceId: () => workspace.current, notify: (m) => chrome.notify(m), save: saveCreated('project') }) : undefined, makeHabits: useMakeHabits(!isTask && !readOnly, { notify: (m) => chrome.notify(m), save: saveCreated('task'), home: () => ({ projectId: entity === 'project' ? taskId : projectId.current, workspaceId: workspace.current }) }),
  }
  const chrome = useEditorChrome({ id: `${useId()}-notes`, env, members, me })
  const envRef = useLatest(env)
  const outline = useNoteOutline({ view, frame, readOnly, place: outlinePlace })
  const outlineRef = useLatest(outline)
  const sourceRef = useLatest(source)

  // Lazy upgrade of a legacy note and folding of plain-text writes (REST, older
  // clients) happen when the note is opened, and again whenever its text changes
  // without a matching document (design D2).
  const descClock = task._clock?.description
  const docClock = task._clock?.notes_doc
  useEffect(() => {
    if (readOnly) return
    void foldNote(entity, taskId)
  }, [entity, taskId, readOnly, descClock?.ts, descClock?.device, docClock?.ts, docClock?.device])

  const onEscapeRef = useLatest(onEscape)
  // The note, and for a task the members it mentions, in one mutation (design D7).
  const notePatch = (): Record<string, unknown> => {
    const d = ydoc.current as Y.Doc
    const patch: Record<string, unknown> = { notes_doc: encodeDoc(d) }
    if (entity === 'task') {
      const ids = mentionIds(toModel(activeBody(d)))
      if (!sameIds(mentioned.current, ids)) patch.note_mentions = ids
    }
    return patch
  }
  // 'now' when the editor is left (blur, hide, unload, unmount): also pushes an earlier timed save.
  const flush = useRef<(push: PushTiming) => void>(() => {})
  flush.current = (push) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (!dirty.current || !ydoc.current) return void (push === 'now' && pushPendingNotes())
    dirty.current = false
    saveNote(entity, taskId, notePatch(), { push }).then(
      () => setError(null),
      (err) => setError(err instanceof DocTooLargeError ? err.message : t('Could not save the note: {reason}', { reason: messageOf(err) })),
    )
  }

  // Create the editor once per task.
  useEffect(() => {
    const doc = decodeDoc(task.notes_doc ?? '')
    if (!doc) {
      setUnreadable(true)
      return
    }
    setUnreadable(false)
    ydoc.current = doc
    bodyName.current = activeBodyName(doc)
    size.current = 0
    const hooks: EditorHooks = {
      askLink: (current) => envRef.current.askLink(current),
      onEscape: () => { view.current?.dom.blur(); onEscapeRef.current?.() },
      size: () => Math.max(0, size.current === UNKNOWN && ydoc.current && view.current ? (size.current = usage(ydoc.current, view.current.state.doc)) : size.current),
      placeholder: readOnly ? '' : t('Add notes…'),
      suggest: chrome.bridge,
      notify: (m) => envRef.current.notify(m),
      makeSubtask: (s, d, pv) => envRef.current.makeSubtask?.(s, d, pv) ?? false,
      onUndo: (depthBefore) => {
        const p = pendingSubtask.current
        if (!p || depthBefore !== p.depth) return
        pendingSubtask.current = null
        void mutateMany(p.ids.map((id) => ({ entity: p.entity, entityId: id, patch: { deleted_at: Date.now() } })))
      },
      outline: () => outlineRef.current.open(),
      source: () => { sourceRef.current.toggle(); return true },
    }
    const v = new EditorView(host.current as HTMLDivElement, {
      state: createState(toModel(activeBody(doc)), hooks),
      editable: () => !readOnly,
      // A read-only note's headings take focus from the outline (note-outline D3).
      decorations: (state) => (readOnly ? readOnlyStops(state.doc) : null),
      attributes: { 'aria-label': t('Notes'), 'aria-multiline': 'true', role: 'textbox', class: 'notes-editor' },
      nodeViews: { ...imageViews(imageParent), ...refViews, ...codeViews },
      clipboardTextParser: (text, _context, plain) => pastedText(text, plain),
      ...(imageParent && !readOnly ? imageHandlers(imageParent) : {}),
      handleClickOn: (_view, _pos, node, nodePos, event) => {
        // A click on a check item's box (before its text, at the line's start edge) toggles it.
        if (node.type.name !== 'list_item' || node.attrs.checked === null || readOnly) return false
        if (checkBoxAt(v, event.target, event.clientX) !== nodePos) return false
        toggleCheck(v, nodePos)
        return true
      },
      handleDOMEvents: { ...linkClicks(),
        contextmenu: (pv, event) => !readOnly && openCellMenu(pv, event, chrome.openTableMenu),
        focus: () => {
          setEditing(true)
          return false
        },
        blur: (_view, event) => {
          flush.current('now')
          setEditing(ontoBar(event))
          return false
        },
      },
      dispatchTransaction(tr) {
        const next = v.state.apply(tr)
        v.updateState(next)
        // Local and remote edits alike (D1).
        if (tr.docChanged) outlineRef.current.onState(next)
        // What a note command from the palette works on (notes-assistant D3).
        if (tr.selectionSet || tr.docChanged) recordNoteSelection(note.entity, note.id, next.selection.empty ? '' : next.doc.textBetween(next.selection.from, next.selection.to, '\n'))
        if (!tr.docChanged || tr.getMeta(remoteKey) || !ydoc.current) return
        const d = ydoc.current
        d.transact(() => writeBody(activeBody(d), next.doc), LOCAL)
        size.current = usage(d, next.doc)
        setSizeNote(size.current >= WARN_DOC_CHARS ? t('This note is {percent}% of the size limit.', { percent: Math.round((size.current / MAX_DOC_CHARS) * 100) }) : null)
        dirty.current = true
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => flush.current('deferred'), SAVE_MS)
      },
    })
    v.updateState(v.state.reconfigure({ plugins: [...v.state.plugins, presencePlugin, noteCommentsPlugin] }))
    view.current = v
    views.set(v.dom, v)
    setMounted((n) => n + 1)
    outlineRef.current.onState(v.state)
    size.current = UNKNOWN
    if (initialView) initialView.scroller.scrollTop = initialView.scrollTop
    if (autoFocus !== false && !readOnly) focusAt(v, autoFocus, initialView?.point)
    const unwatch = onLeave(() => flush.current('now'))
    const unlistenTaps = listenLinkTaps(v)
    return () => {
      unlistenTaps()
      sourceRef.current.leave() // eslint-disable-line react-hooks/exhaustive-deps -- the source mode as it is when the note closes
      flush.current('now')
      unwatch()
      v.destroy()
      view.current = null
      ydoc.current = null
    }
    // The editor is created per task; later values arrive through the merge effect below.
  }, [taskId, unreadable]) // eslint-disable-line react-hooks/exhaustive-deps -- one editor per task; later notes_doc/readOnly values arrive through the merge effect

  useEffect(() => {
    view.current?.setProps({ editable: () => !readOnly, decorations: (state) => (readOnly ? readOnlyStops(state.doc) : null) })
  }, [readOnly])

  // A newer stored document (a remote merge, or our own save coming back) is
  // merged into the editor's document and applied in place (design D6).
  useEffect(() => {
    const d = ydoc.current
    const v = view.current
    if (!d || !v) {
      if (unreadable && decodeDoc(task.notes_doc ?? '')) setUnreadable(false)
      return
    }
    const bytes = docBytes(task.notes_doc ?? '')
    if (!bytes) return
    // In the source mode, what was typed goes into the document first, so both edits merge (note-markdown-source D3).
    sourceRef.current.beforeRemote()
    try {
      Y.applyUpdate(d, bytes, REMOTE)
    } catch {
      return
    }
    const name = activeBodyName(d)
    if (name !== bodyName.current) {
      // A plain-text write was folded in: the note was replaced as a whole.
      bodyName.current = name
    }
    const tr = applyBody(v.state, activeBody(d))
    if (tr) v.dispatch(tr)
    sourceRef.current.afterRemote()
    size.current = UNKNOWN
  }, [task.notes_doc, unreadable, sourceRef])

  if (unreadable) return <UnreadableNote text={task.description ?? ''} />
  return (
    <NotesCorner frame={frame} rowTop={inReview ? 0 : rowTop} extra={presenceExtraRem(peopleIn(others).length)} formatting={(formatting.offered && !insert) || undefined} outlinePlace={outline.place} source={source.on} cornerTarget={reviewTools} buttons={[
      others.length > 0 && <PresenceAvatars key="presence" others={others} />,
      readOnly && <CopyNoteButton key="copy" copied={!!copied} onCopied={onCopied} text={note.description ?? ''} />, outline.place === 'menu' && <Fragment key="outline">{outline.element}</Fragment>, !coarse && <SourceButton key="source" on={source.on} onToggle={source.toggle} />, (formatting.offered || inReview && coarse) && !source.on && !insert && <FormattingToggle key="formatting" className="ui-reveal" pressed={inReview ? reviewFormatting : formatting.pressed} onToggle={inReview ? setReviewFormatting : formatting.set} controls={rowId} data-notes-formatting="" />,
    ]}>
      {outline.place === 'column' && !source.on && outline.element}
      {!readOnly && !source.on && !insert && <EditorToolbar id={rowId} view={view.current} env={env} visible={!inReview && (editing || menuOpen)} onMenu={setMenuOpen} always={inReview ? reviewFormatting : formatting.open} />}
      {!readOnly && !source.on && bar && <NoteBar slot={bar} id={rowId} view={view.current} env={env} writing={editing || menuOpen} onMenu={setMenuOpen} onLeave={() => setEditing(false)} />}
      <div ref={host} className="notes-host" data-notes-editing={editing || undefined} hidden={source.on} />
      {source.element}
      {chrome.overlays}
      {imageParent && !readOnly && <ImagePicker picker={picker} onFiles={(files) => { if (view.current) void embedImages(view.current, imageParent, files) }} />}
      <NoteStatus size={sizeNote} error={error} />
      {comments.button}{comments.section}
      {linkAsk && <LinkAsk ask={linkAsk} onDone={() => setLinkAsk(null)} />}
    </NotesCorner>
  )
}

/** From the text to its bar with Tab: the bar stays (notes-sheets D6). */
const ontoBar = (e: Event) => !!((e as FocusEvent).relatedTarget as Element | null)?.closest?.('[data-note-bar]')

/**
 * A note page's bar (notes-sheets D6): Insert, then the formatting, drawn at the foot of the
 * page. On a phone it shows while one writes, over the keyboard; the tab bar has the rest.
 */
function NoteBar({ slot, id, view, env, writing, onMenu, onLeave }: {
  slot: HTMLElement; id: string; view: EditorView | null; env: CommandEnv; writing: boolean; onMenu: (open: boolean) => void; onLeave: () => void
}) {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  if (!desktop && !writing) return null
  return createPortal(
    <EditorToolbar id={id} view={view} env={env} visible onMenu={onMenu} always onLeave={onLeave} insert={(i) => <InsertButton view={view} env={env} tabIndex={i} onOpen={onMenu} />} />, slot)
}

/**
 * The note's frame with its top corner (notes-toolbar-desktop D2, note-outline D2,
 * note-markdown-source D4): the Outline button, Markdown and Formatting in one row at
 * the top end, over end padding of the first block so text never runs under them.
 */
function NotesCorner({ frame, rowTop = 0, extra = 0, formatting, outlinePlace, source, buttons, children, cornerTarget }: {
  frame: RefObject<HTMLDivElement | null>; rowTop?: number; extra?: number; formatting?: boolean; outlinePlace?: 'column' | 'menu'; source: boolean; buttons: ReactNode[]; children: ReactNode; cornerTarget?: HTMLDivElement | null
}) {
  const shown = buttons.filter(Boolean)
  const style = {
    ...(shown.length && cornerTarget === undefined ? { '--notes-corner': `${shown.length * 2.25 + extra}rem` } : {}),
    ...(rowTop !== 0 ? { '--notes-row-top': `${rowTop}px` } : {}),
  } as React.CSSProperties
  return (
    // In review, only visible children get a gap. The picker and empty error
    // element still exist in the DOM; sibling margins would add space below the
    // editor even when both are hidden and push the review decisions down.
    <div ref={frame} className={`notes-frame ${cornerTarget === undefined ? 'space-y-1' : 'flex flex-col gap-1'}`} data-formatting={formatting} data-outline={outlinePlace} data-source={source || undefined}
      data-corner={cornerTarget === undefined ? shown.length || undefined : undefined} style={style}>
      {shown.length > 0 && (cornerTarget === undefined
        ? <div className="notes-corner">{shown}</div>
        : cornerTarget && createPortal(shown, cornerTarget))}
      {children}
    </div>
  )
}

/**
 * A viewer's way to take the note's Markdown (copy-code-block D4): the rendered body is
 * read-only, so this hidden control is its keyboard-reachable copy action. Hidden from
 * the eye (the corner has no room for another visible button) but in the Tab order,
 * with its name in the tooltip.
 */
function CopyNoteButton({ text, copied, onCopied }: { text: string; copied: boolean; onCopied?: () => void }) {
  // The refusal is only knowable here; a success is the note's to report (`onCopied` → `copied`).
  const { copy, failed } = useCopy({ resetMs: 2000 })
  return (
    <>
      <IconButton icon={failed ? 'x' : 'copy'} size="sm" className="note-copy-action touch-target" data-notes-copy=""
        label={failed ? t('Could not copy') : t('Copy note')} onClick={() => void copy(text).then((ok) => ok && onCopied?.())} />
      <span className="sr-only" aria-live="polite">{copied ? t('Copied') : failed ? t('Could not copy') : ''}</span>
    </>
  )
}

/** The size warning and a failed save under the note. */
function NoteStatus({ size, error }: { size: string | null; error: string | null }) {
  return (
    <>
      {size && <p role="status" className="text-meta text-warning">{size}</p>}
      {error && <ErrorText>{error}</ErrorText>}
    </>
  )
}

/**
 * What a tap on a link does (touch-note-links): a link to a note, task or project
 * opens it in the app, a web or mail address in a new tab (in the apps, the system
 * browser); any other address does nothing, as it renders as no link.
 */
/**
 * The editor's touch handlers: a tap on a link opens it; the caret and the keyboard
 * stay away. Listeners of their own on the editor, not handleDOMEvents: ProseMirror
 * listens to touchend passively, where preventDefault does nothing. Returns the
 * removal.
 */
function listenLinkTaps(pv: EditorView): () => void {
  const taps = linkTaps()
  const checks = checkTaps()
  const start = (event: TouchEvent) => { if (pv.editable) { taps.start(event); checks.start(pv, event) } }
  const end = (event: TouchEvent) => {
    // A tap on a check item's box ticks it before the editor takes focus (#2621).
    if (!pv.editable || checks.end(pv, event)) return
    const a = taps.end(event)
    if (!a) return
    event.preventDefault()
    openTapped(pv, a)
  }
  pv.dom.addEventListener('touchstart', start, { passive: true })
  pv.dom.addEventListener('touchend', end)
  return () => {
    pv.dom.removeEventListener('touchstart', start)
    pv.dom.removeEventListener('touchend', end)
  }
}

/** What takes focus in a read-only note: its headings (the outline) and the app links the viewer may open. */
function readOnlyStops(doc: import('prosemirror-model').Node) {
  return headingStops(doc).add(doc, appLinkStops(doc))
}

/**
 * Clicks on links: Ctrl/Cmd-click opens one. A plain click opens it too while the
 * note is not being written in (GitHub issue #2956): the press on the link takes no
 * focus and places no caret, so a note read in a task's panel opens its links as a
 * page does; once the caret is in the note, a plain click places the caret. An app
 * link has no href to follow (app-links D3): in a read-only note a plain click opens
 * it, and a middle click, or Enter on one with focus, asks first as a click does. Its
 * address is read from the note, never from the page (linkHrefAt), and whether the
 * note is read-only from the view as it is now.
 */
function linkClicks() {
  // The link a plain press landed on while the note was not being written in.
  let pressed: Element | null = null
  const plain = (event: MouseEvent) => event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  const appLink = (pv: EditorView, event: Event) => {
    const a = (event.target as HTMLElement).closest?.(`a[${APP_HREF}]`)
    return a ? linkHrefAt(pv, a) : ''
  }
  const open = (event: Event, href: string) => { event.preventDefault(); openAppLink(href); return true }
  // A press that opens the link: a plain one while the note is not being written in, or Ctrl/Cmd.
  const press = (pv: EditorView, event: MouseEvent) => {
    const a = (event.target as HTMLElement).closest?.('a')
    pressed = a && pv.editable && event.button === 0 && ((!pv.hasFocus() && plain(event)) || event.metaKey || event.ctrlKey) ? a : null
    if (!pressed) return false
    event.preventDefault()
    return true
  }
  return {
    // Taken at the pointer's press, before the mouse events: a browser that restyles a link
    // when it is pressed (Vivaldi's "Allow Text Selection in Links") makes the editor redraw
    // it, and the press and the click then miss it (GitHub issue #3711). Cancelling the press
    // also keeps the caret out and the focus where it was. A finger has its own taps.
    pointerdown: (pv: EditorView, event: PointerEvent) => event.pointerType !== 'touch' && press(pv, event),
    mousedown: press,
    click: (pv: EditorView, event: MouseEvent) => {
      const a = (event.target as HTMLElement).closest('a')
      const away = !!a && a === pressed && plain(event)
      pressed = null
      if (!a) return false
      // As a tap does: a note, task or project opens in the app (touch-note-links).
      if (away) { event.preventDefault(); openTapped(pv, a as HTMLAnchorElement); return true }
      const app = a.hasAttribute(APP_HREF)
      const href = app ? linkHrefAt(pv, a) : a.getAttribute('href') ?? ''
      if (!href || !(event.metaKey || event.ctrlKey || (app && !pv.editable))) return false
      event.preventDefault()
      openHref(href)
      return true
    },
    auxclick: (pv: EditorView, event: MouseEvent) => { const href = appLink(pv, event); return event.button === 1 && !!href && open(event, href) },
    keydown: (pv: EditorView, event: KeyboardEvent) => { const href = !pv.editable && event.key === 'Enter' ? appLink(pv, event) : ''; return !!href && open(event, href) },
  }
}

function openTapped(pv: EditorView, a: HTMLAnchorElement): void {
  const href = a.hasAttribute(APP_HREF) ? linkHrefAt(pv, a) : a.getAttribute('href') ?? ''
  const ref = refOf(href)
  if (ref) return openRef(ref.kind, ref.id)
  const web = safeHref(href)
  if (web) window.open(web, '_blank', 'noopener,noreferrer')
  else if (isAppLink(href)) openAppLink(href)
}

/** A Ctrl/Cmd-clicked link: an app link through its confirmation (app-links), anything else in a new tab. */
function openHref(href: string): void {
  if (isAppLink(href)) openAppLink(href)
  else window.open(href, '_blank', 'noopener,noreferrer')
}

/** The link dialog of Mod-k, answering the editor's question. */
function LinkAsk({ ask, onDone }: { ask: { current: string; answer: (href: string | null) => void }; onDone: () => void }) {
  return <LinkDialog current={ask.current} onSubmit={(href) => { ask.answer(href); onDone() }} onCancel={() => { ask.answer(null); onDone() }} />
}

/** Markdown beside the Formatting toggle on a fine pointer (note-markdown-source D4): the source, or back to rich text. */
function SourceButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return <IconButton icon="code" size="sm" label={t('Show Markdown source')} aria-pressed={on} shortcut={keysOf('editor.source')} className="ui-reveal source-toggle" onClick={onToggle} data-notes-source-toggle="" />
}

/** Images belong to the task or the standalone note (note-attachments); a project's notes have none. */
function imageParentOf(entity: 'task' | 'project' | 'note', id: string): string | null {
  return entity === 'task' ? id : entity === 'note' ? noteParent(id) : null
}
