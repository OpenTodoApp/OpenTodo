// The Sheets (OpenSpec change notes-sheets, design D2): the Notes page's first view, a
// wall of small pages that can be read without opening them. A sheet shows its picture
// across the top, its title and the start of the note drawn as the note draws it
// (a checklist, a table, a formula, a quote), then where it lives and when it changed.
// The wall keeps the notes in the list's order, each placed in the shortest column.
import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { isAudio, noteParent } from '../../lib/attachments'
import { useEmbeddedImage } from '../../lib/embeds'
import { t } from '../../lib/i18n'
import { firstLineOf } from '../../lib/noteCapture'
import type { NoteEntry } from '../../lib/noteList'
import { sheetOf } from '../../lib/noteSheet'
import type { SnippetSegment } from '../../lib/noteSearch'
import type { Project } from '../../lib/types'
import { hueFor, Icon } from '../../ui'
import { Markdown } from '../Markdown'
import { ProjectMark } from '../ProjectMark'
import { NoteFileCount, Snippet } from './NoteRow'

/** The wall's grid: one row's height and the gap between sheets, in px (`.notes-wall` in index.css). */
const ROW = 4
const GAP = 16

/** Gives each child of the wall the rows its content takes, before it is painted, and again when it changes. */
export function useWall(list: RefObject<HTMLUListElement | null>) {
  const seen = useRef(new WeakSet<Element>())
  const observer = useRef<ResizeObserver | null>(null)
  useLayoutEffect(() => () => { observer.current?.disconnect(); observer.current = null; seen.current = new WeakSet() }, [])
  // Every render: a sheet may be new.
  useLayoutEffect(() => {
    if (!list.current?.hasAttribute('data-notes-wall') || typeof ResizeObserver === 'undefined') return
    observer.current ??= new ResizeObserver((all) => {
      for (const { target } of all) {
        const cell = target.parentElement
        if (cell) cell.style.gridRowEnd = `span ${Math.ceil(((target as HTMLElement).offsetHeight + GAP) / ROW)}`
      }
    })
    for (const cell of list.current.children) {
      const content = cell.firstElementChild
      if (!content || seen.current.has(content)) continue
      seen.current.add(content)
      observer.current.observe(content)
    }
  })
}

/** The sheet an arrow points at from the one in focus: the nearest one that way, sideways ones level with it first. */
export function sheetToward(all: readonly HTMLElement[], at: number, key: string): HTMLElement | null {
  const dir = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[key]
  if (!dir) return null
  const from = all[at].getBoundingClientRect()
  let best: { el: HTMLElement; far: number } | null = null
  for (const el of all) {
    const r = el.getBoundingClientRect()
    const across = dir[0] ? (r.left + r.width / 2 - from.left - from.width / 2) * dir[0] : (r.top - from.top) * dir[1]
    if (across <= 1) continue
    const beside = dir[0] ? Math.abs(r.top - from.top) : Math.abs(r.left - from.left)
    const far = across + beside * 3
    if (!best || far < best.far) best = { el, far }
  }
  return best?.el ?? null
}

export interface NoteSheetProps {
  entry: NoteEntry
  project?: Pick<Project, 'name' | 'color' | 'icon'>
  /** While searching: the matched passage in place of the note's start. */
  snippet?: readonly SnippetSegment[]
  updated: string
  updatedTitle?: string
  pinned?: boolean
  /** Under the list cursor while the search field holds text. */
  cursor?: boolean
  onOpen: () => void
  menu?: ReactNode
  tick?: { ticked: boolean; shown: boolean; onTick: (range: boolean) => void }
}

export function NoteSheet({ entry, project, snippet, updated, updatedTitle, pinned, cursor, onOpen, menu, tick }: NoteSheetProps) {
  const titleId = useId()
  const untitled = !entry.title.trim()
  const title = entry.title.trim() || (entry.source === 'note' ? firstLineOf(entry.text) || t('Untitled note') : t('Untitled'))
  const state = entry.template ? t('Template') : entry.shelved ? t('Shelved') : entry.marker === 'completed' ? t('Completed') : entry.marker === 'archived' ? t('Archived') : ''
  const place = project?.name ?? (entry.source === 'task' ? t('Inbox') : '')
  return (
    <li data-note-key={entry.key} data-note-source={entry.source} data-cursor={cursor || undefined} data-ticked={tick?.ticked || undefined} data-pinned={pinned || undefined} data-menu-row={menu ? '' : undefined}>
      <div className="note-sheet group" data-hue={project?.color ? hueFor(project.color) : undefined}>
        {/* The sheet's open control covers it: what the note draws sits under it, out of reach. */}
        <button type="button" data-note-open aria-labelledby={titleId} aria-pressed={tick?.shown ? tick.ticked : undefined} className="note-sheet__open"
          onClick={(e) => {
            if (tick && (tick.shown || e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); tick.onTick(e.shiftKey); return }
            onOpen()
          }} />
        <SheetContent text={entry.text} parent={noteParent(entry.id)} own={entry.source === 'note'} untitled={untitled} snippet={snippet?.length ? snippet : undefined}
          title={<span id={titleId} className="note-sheet__title user-text" data-note-title>{title}</span>} />
        <div className="note-sheet__foot">
          {project ? <ProjectMark project={project} size="xs" /> : null}
          {place && <span className="user-text truncate" data-note-place>{place}</span>}
          {state && <span className="shrink-0" data-note-state>{state}</span>}
          <span className="note-sheet__when ms-auto flex shrink-0 items-center gap-1.5">
            <NoteFileCount entry={entry} />
            {pinned && <Icon name="pin" size="xs" label={t('Pinned')} />}
            <time className="tabular-nums" aria-label={updatedTitle} dateTime={entry.updated ? new Date(entry.updated).toISOString() : undefined}>{updated}</time>
          </span>
        </div>
        {tick?.shown
          ? <span aria-hidden className="note-sheet__tick" data-on={tick.ticked || undefined} data-note-tick>{tick.ticked && <Icon name="check" size={12} />}</span>
          : menu && <div className="note-sheet__menu hover-reveal">{menu}</div>}
      </div>
    </li>
  )
}

function SheetContent({ text, parent, own, untitled, snippet, title }: { text: string; parent: string; own: boolean; untitled: boolean; snippet?: readonly SnippetSegment[]; title: ReactNode }) {
  const { file, body, quote } = useMemo(() => sheetOf(text, untitled && own), [text, untitled, own])
  return (
    <>
      {file && own && !snippet && <SheetFile id={file} parent={parent} />}
      <div className="note-sheet__text">
        {title}
        {snippet ? <p className="note-sheet__snippet user-text" data-note-snippet><Snippet segments={snippet} /></p>
          : body && <Miniature body={body} quote={quote} />}
      </div>
    </>
  )
}

/** The note's first file: a picture across the top of the sheet, or that it holds a recording. */
function SheetFile({ id, parent }: { id: string; parent: string }) {
  const state = useEmbeddedImage(id, parent)
  const [failed, setFailed] = useState(false)
  if (state.kind !== 'ready' || failed) return null
  if (isAudio(state.mime)) return <span className="note-sheet__recording" data-note-recording><Icon name="audio-lines" size="sm" label={t('Recording')} /></span>
  return <img src={state.src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} className="note-sheet__picture" data-note-picture={id} />
}

/** The start of the note, drawn small. Inert: its links and boxes belong to the open note. */
const Miniature = memo(function Miniature({ body, quote }: { body: string; quote: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  // Cut at the foot of the sheet: the last line fades, so a cut note never reads as broken.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const mark = () => { el.toggleAttribute('data-cut', el.scrollHeight > el.clientHeight + 1) }
    const ro = new ResizeObserver(mark)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [])
  return <div ref={box} inert className="note-sheet__mini" data-quote={quote || undefined} data-note-preview><Markdown source={body} /></div>
})
