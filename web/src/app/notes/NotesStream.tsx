// The Stream (OpenSpec change notes-stream): the Notes page's third view, for
// writing many short notes and reading them back like a journal. A composer sits at
// the top where a task list keeps its quick add; under it the standalone notes show
// as entries grouped by the day they were written, newest first, each with its text
// (8 lines, then Show more), its time, project and labels. An entry opens like a row
// of the List (docked beside on a computer, its own page on a phone); its open
// button is the entry's `[data-note-open]`, so `j`/`k`, Enter and `p` work as in the List.
import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { noteParent } from '../../lib/attachments'
import { readString, writeString } from '../../lib/deviceStorage'
import { t } from '../../lib/i18n'
import { firstLineOf, readCapture, type CaptureChip } from '../../lib/noteCapture'
import type { NoteEntry } from '../../lib/noteList'
import { keysOf } from '../../lib/shortcuts'
import type { Label, Project } from '../../lib/types'
import { Button, Icon, IconButton, LabelChips, ListGroupHeader, Tooltip } from '../../ui'
import { canRecord } from '../../lib/voice/support'
import { openVoiceNote } from './voiceNote'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { loadQuickAddSettings, onQuickAddSettingsChange } from '../../lib/nlp'
import { VoiceButton, VoiceNotice } from '../quickadd/VoiceParts'
import { useDictation } from '../useDictation'
import { Markdown } from '../Markdown'
import { ProjectMark } from '../ProjectMark'

/** The composer's draft on this device, kept when the field is left (Esc) or the page closes. */
export const STREAM_DRAFT_KEY = 'opentodo.notes.stream-draft'

/** Lines an entry shows before Show more. */
const ENTRY_LINES = 8

/** The local calendar day of an instant, as YYYY-MM-DD. */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Entries grouped by the day they were written, newest day and newest entry first. */
export function streamGroups(entries: readonly NoteEntry[]): { day: string; entries: NoteEntry[] }[] {
  const at = (e: NoteEntry) => e.created || e.updated
  const sorted = [...entries].sort((a, b) => at(b) - at(a) || (a.id < b.id ? -1 : 1))
  const out: { day: string; entries: NoteEntry[] }[] = []
  for (const e of sorted) {
    const day = dayKey(at(e))
    if (out.at(-1)?.day !== day) out.push({ day, entries: [] })
    out.at(-1)!.entries.push(e)
  }
  return out
}

export interface StreamComposerProps {
  projects: readonly Project[]
  labels: readonly Label[]
  /** Projects the user may write in: a `#name` for any other stays text. */
  writable: (projectId: string) => boolean
  /** Saves the note; resolves when it is written (the Undo toast is the caller's). */
  onSave: (fields: { description: string; project_id: string | null; labels: string[] }) => Promise<unknown>
  inputRef?: RefObject<HTMLTextAreaElement | null>
  /** Esc: instead of leaving the field (the dialog closes). The draft stays either way. */
  onEscape?: () => void
  /** After a save, instead of keeping the field for the next thought. */
  onSaved?: () => void
  autoFocus?: boolean
  /** Inside a dialog, which is the frame: no border of its own. */
  bare?: boolean
}

/** The composer: one line that grows as you type; Cmd/Ctrl+Enter saves and keeps the field for the next thought. */
export function StreamComposer({ projects, labels, writable, onSave, inputRef, onEscape, onSaved, autoFocus, bare }: StreamComposerProps) {
  const own = useRef<HTMLTextAreaElement>(null)
  const field = inputRef ?? own
  const [text, setText] = useState(() => readString(STREAM_DRAFT_KEY) ?? '')
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set())
  const [focused, setFocused] = useState(false)
  const [saving, setSaving] = useState(false)
  const placeable = useMemo(() => projects.filter((p) => writable(p.id)), [projects, writable])
  const capture = useMemo(() => readCapture(text, placeable, labels, dismissed), [text, placeable, labels, dismissed])
  const empty = !capture.body.trim()
  // Dictation where quick add offers it (capture-to-note D4): words go in at the caret, line breaks kept.
  const latest = useRef(text)
  latest.current = text
  const [settings, setSettings] = useState(loadQuickAddSettings)
  useEffect(() => onQuickAddSettingsChange(() => setSettings(loadQuickAddSettings())), [])
  const voice = useDictation({ inputRef: field, getText: () => latest.current, setText, settings, projects: placeable, labels })
  // The draft survives leaving the page; storage refused, it holds for the visit.
  useEffect(() => { writeString(STREAM_DRAFT_KEY, text || null) }, [text])
  // The field is as tall as its text: the page scrolls, never the field.
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, field])

  const save = async () => {
    if (empty || saving) return
    setSaving(true)
    try {
      await onSave({ description: capture.body, project_id: capture.projectId, labels: capture.labelIds })
      setText('')
      setDismissed(new Set())
      if (onSaved) onSaved()
      else field.current?.focus()
    } finally {
      setSaving(false)
    }
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); return }
    // Esc leaves the field; the draft stays on the device.
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (onEscape) onEscape(); else e.currentTarget.blur() }
  }
  const open = focused || !!text || voice.listening
  // A voice note from the Stream (voice-notes-capture D2); the sheet saves it as a note of its own.
  const recordable = useMemo(() => canRecord(), [])
  return (
    <div className={bare ? '' : 'rounded-card border border-input bg-surface focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/30'} data-composer-frame={bare ? undefined : ''} data-stream-composer>
      <textarea ref={field} rows={1} autoFocus={autoFocus} data-stream-composer-field value={text} placeholder={t('New note')} aria-label={t('New note')}
        onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        className="user-text block w-full resize-none overflow-hidden bg-transparent px-3 py-2 text-prose text-default placeholder:text-faint focus:outline-none" data-stream-field />
      {open && (
        <div className="flex min-h-10 flex-wrap items-center gap-1.5 px-2 pb-2" data-stream-tools>
          {capture.chips.map((c) => (
            <ChipTag key={`${c.kind}:${c.start}`} chip={c} project={c.kind === 'project' ? projects.find((p) => p.id === c.id) : undefined}
              label={c.kind === 'label' ? labels.find((l) => l.id === c.id) : undefined}
              onDismiss={() => setDismissed((s) => new Set(s).add(c.token))} />
          ))}
          <span className="min-w-0 flex-1" />
          {recordable && (
            <Tooltip label={t('New voice note')} shortcut={keysOf('notes.record')}>
              <button type="button" className="shrink-0 rounded-full p-1.5 text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised" aria-label={t('New voice note')}
                onMouseDown={(e) => e.preventDefault()} onClick={() => openVoiceNote()} data-stream-record>
                <Icon name="audio-lines" />
              </button>
            </Tooltip>
          )}
          {voice.enabled && <VoiceButton voice={voice} label={t('Dictate a note')} />}
          <Button size="sm" className="ms-auto" variant={empty ? 'ghost' : 'primary'} disabled={empty || saving} onMouseDown={(e) => e.preventDefault()} onClick={() => void save()}
            data-stream-save>{t('Save')}</Button>
        </div>
      )}
      {voice.enabled && <VoiceNotice voice={voice} />}
    </div>
  )
}

/** A project or label the composer read, with Dismiss turning it back into text. */
function ChipTag({ chip, project, label, onDismiss }: { chip: CaptureChip; project?: Project; label?: Label; onDismiss: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-chip bg-sunken py-0.5 ps-1.5 pe-0.5 text-meta text-default dark:bg-raised" data-stream-chip={chip.kind}>
      {project ? <ProjectMark project={project} size="xs" /> : label ? <LabelChips labels={[label]} /> : null}
      {project && <span className="user-text truncate">{chip.name}</span>}
      <IconButton size="sm" icon="x" label={t('Dismiss')} onMouseDown={(e) => e.preventDefault()} onClick={onDismiss} data-stream-chip-dismiss />
    </span>
  )
}

export interface StreamEntryProps {
  entry: NoteEntry
  project?: Project
  labels: readonly Label[]
  pinned: boolean
  current: boolean
  onOpen: () => void
  menu?: ReactNode
  onPin?: () => void
  /** Make task (note-tasks): absent for a viewer. */
  onMakeTask?: () => void
  /** The open tasks made from the note (note-tasks D4). */
  tasks?: number
}

/** One entry: the note's text, then one meta line; the whole entry opens the note. */
export function StreamEntry({ entry, project, labels, pinned, current, onOpen, menu, onPin, onMakeTask, tasks = 0 }: StreamEntryProps) {
  const dt = useDateTimeFormat()
  const body = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [long, setLong] = useState(false)
  const name = entry.title.trim() || firstLineOf(entry.text) || t('Untitled note')
  // Whether the text runs past 8 lines, measured once it is drawn.
  useLayoutEffect(() => {
    const el = body.current
    if (el && !expanded) setLong(el.scrollHeight > el.clientHeight + 1)
  }, [entry.text, expanded])
  const at = entry.created || entry.updated
  return (
    <li className={`stream-entry group relative ${current ? 'bg-selected-row' : ''}`} data-note-key={entry.key} data-stream-entry
      onContextMenu={menu ? (e) => {
        const trigger = e.currentTarget.querySelector<HTMLButtonElement>('[data-note-menu]')
        if (!trigger || (e.target as Element).closest('[data-note-menu]')) return
        e.preventDefault()
        trigger.click()
      } : undefined}>
      {/* The entry's open control covers it; links and buttons inside sit above it. */}
      <button type="button" data-note-open aria-current={current || undefined} aria-label={name} onClick={onOpen}
        className="absolute inset-0 rounded-card focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus" />
      <div className="pointer-events-none relative">
        {entry.title.trim() && <p className="user-text text-prose font-semibold text-strong" data-stream-title>{entry.title}</p>}
        {/* Cut after 8 lines, the last one fading out so a cut block never reads as broken. */}
        <div ref={body} className={`stream-text user-text max-w-[42rem] text-prose text-default [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_pre]:pointer-events-auto [&_[data-voice-player]]:pointer-events-auto ${expanded ? '' : 'overflow-hidden'}`}
          style={expanded ? undefined : { maxHeight: `${ENTRY_LINES * 1.5}rem`, ...(long ? { maskImage: 'linear-gradient(to bottom, black calc(100% - 1.5rem), transparent)' } : {}) }} data-stream-text>
          {entry.text.trim() ? <Markdown source={entry.text} taskId={noteParent(entry.id)} /> : !entry.title.trim() && <p className="text-faint">{t('Untitled note')}</p>}
        </div>
        {(long || expanded) && (
          <button type="button" className="pointer-events-auto mt-1 text-meta text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-focus" onClick={() => setExpanded((x) => !x)} data-stream-more>
            {expanded ? t('Show less') : t('Show more')}
          </button>
        )}
        <div className="mt-1 flex min-h-7 items-center gap-2 text-meta text-muted" data-stream-meta>
          {/* One line: the place and the labels give way before the actions. */}
          <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap">
            <time className="shrink-0 tabular-nums" dateTime={at ? new Date(at).toISOString() : undefined}>{at ? dt.formatInstant(at, 'time') : ''}</time>
            {entry.shelved && <span className="shrink-0" data-note-shelved>{t('Shelved')}</span>}
            {pinned && <Icon name="pin" size="xs" className="shrink-0 text-accent" label={t('Pinned')} />}
            {project && <span className="inline-flex min-w-0 items-center gap-1"><ProjectMark project={project} size="xs" /><span className="user-text truncate">{project.name}</span></span>}
            {tasks > 0 && <span className="shrink-0" data-stream-tasks>{t('{n, plural, one {# task} other {# tasks}}', { n: tasks })}</span>}
            {labels.length > 0 && <span className="min-w-0 shrink overflow-hidden"><LabelChips labels={labels} /></span>}
          </span>
          <span className="hover-reveal pointer-events-auto flex shrink-0 items-center gap-0.5">
            {/* On touch the long press and the menu hold Pin: one button, not two, on every entry. */}
            {onPin && <IconButton size="sm" icon={pinned ? 'pin-off' : 'pin'} label={pinned ? t('Unpin') : t('Pin')} shortcut={keysOf('notes.pin')} onClick={onPin} className="[@media(hover:none)]:hidden" data-stream-pin />}
            {onMakeTask && <IconButton size="sm" icon="circle-check-big" label={t('Make task')} shortcut={keysOf('notes.make-task')} onClick={onMakeTask} className="[@media(hover:none)]:hidden" data-stream-make-task />}
            {menu}
          </span>
        </div>
      </div>
    </li>
  )
}

/** A day's bar over its entries: Today, Yesterday, then the date. */
export function StreamDay({ day, count }: { day: string; count: number }) {
  const dt = useDateTimeFormat()
  const today = dayKey(Date.now())
  const yesterday = dayKey(Date.now() - 86_400_000)
  const [y, m, d] = day.split('-').map(Number)
  const title = day === today ? t('Today') : day === yesterday ? t('Yesterday') : dt.formatInstant(new Date(y, m - 1, d).getTime(), 'date')
  return (
    <li data-stream-day={day}>
      <ListGroupHeader title={title} count={count} countLabel={(n) => t('{n, plural, one {# note} other {# notes}}', { n })} />
    </li>
  )
}

export interface StreamViewProps {
  composer: ReactNode
  /** The filters are still being read: nothing under the composer yet. */
  pending: boolean
  /** No note at all, no search and no filter. */
  empty: boolean
  /** While searching: the matches in their ranking, without day bars; null otherwise. */
  rows: readonly NoteEntry[] | null
  /** The filtered notes (any source); the Stream shows the standalone ones. */
  entries: readonly NoteEntry[]
  limit: number
  onMore: () => void
  list: RefObject<HTMLUListElement | null>
  onListKey: (e: KeyboardEvent<HTMLUListElement>) => void
  renderEntry: (entry: NoteEntry) => ReactNode
}

/** Entries a new list mounts in its first frame, about a phone screen of them; the rest follow, this many a frame. */
const STREAM_BATCH = 4

/**
 * How many of `total` entries to mount. Each entry renders its note's text, so 50 at
 * once held a phone for most of a second when the first letter typed in the search
 * swapped the day groups for the matches (nightly #2326, perf: notes-search). A new
 * list (`kind`) paints its first entries at once and grows by a batch a frame, in a
 * transition, so a keystroke meanwhile goes first.
 */
export function useMounted(total: number, kind: string): number {
  const [state, setState] = useState({ kind, n: STREAM_BATCH })
  const n = state.kind === kind ? state.n : STREAM_BATCH
  if (state.kind !== kind) setState({ kind, n })
  useEffect(() => {
    if (n >= total) return
    const frame = requestAnimationFrame(() => startTransition(() => setState({ kind, n: n + STREAM_BATCH })))
    return () => cancelAnimationFrame(frame)
  }, [kind, n, total])
  return Math.min(n, total)
}

/** The composer, then the entries by day (or the matches while searching), 50 at a time. */
export function StreamView({ composer, pending, empty, rows, entries, limit, onMore, list, onListKey, renderEntry }: StreamViewProps) {
  const notes = useMemo(() => (rows ?? entries).filter((e) => e.source === 'note'), [rows, entries])
  const wanted = Math.min(limit, notes.length)
  const mounted = useMounted(wanted, rows ? 'matches' : 'days')
  const shown = notes.slice(0, mounted)
  const groups = useMemo(() => (rows ? null : streamGroups(notes).map((g) => ({ ...g, all: g.entries.length }))), [rows, notes])
  // The groups cut at the limit, so Show more adds to the last day shown.
  let left = mounted
  const visible = groups?.flatMap((g) => {
    if (left <= 0) return []
    const part = g.entries.slice(0, left)
    left -= part.length
    return [{ day: g.day, all: g.all, entries: part }]
  })
  return (
    <div className="space-y-3" data-notes-stream>
      {composer}
      {pending ? null : empty ? null : (
        <>
          <ul ref={list} aria-label={t('Notes')} onKeyDown={onListKey} className="stream-list" data-notes-list>
            {visible
              ? visible.flatMap((g) => [<StreamDay key={`d:${g.day}`} day={g.day} count={g.all} />, ...g.entries.map(renderEntry)])
              : shown.map(renderEntry)}
          </ul>
          {notes.length === 0 && <p className="py-6 text-body text-muted" role="status" data-notes-none>{t('No note matches these filters.')}</p>}
          {notes.length > limit && mounted === wanted && (
            <div className="flex items-center gap-3">
              <Button size="sm" variant="ghost" onClick={onMore} data-notes-more>{t('Show more')}</Button>
              <span className="text-meta text-muted" data-notes-count>{t('{shown} of {total}', { shown: mounted, total: notes.length })}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
