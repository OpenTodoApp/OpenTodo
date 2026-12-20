// A project's timeline layout (OpenSpec change month-and-timeline-views,
// project-timeline spec): the list's rows with a bar from start, due and deadline
// on a day or week axis, dependency arrows, and date moves by drag and keyboard.
// Selection and opening stay with the list (j / k / Enter); this view adds the
// axis, the bars and the date edits, each one batch of ordinary field ops.
// physical-file: a time axis drawn from computed left offsets, kept left to right in a dir="ltr" box (arabic-rtl D8).
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, DESKTOP_HEADER_QUERY, Icon, IconButton, ReadAs, useMediaQuery } from '../ui'
import { addDaysISO, daysBetweenISO, formatDate, viewedTask, formatDateRange, monthName } from '../lib/dates'
import { isBlocked } from '../lib/dependencies'
import { getTask } from '../lib/localData'
import { beginDrag, dropTargetAt, edgeStep } from '../lib/dnd'
import { calendarEditUndoable } from '../lib/undoActions'
import { calendarEditWithUndo } from './undoable'
import { axis, dayOffset, edges, shiftDates, spanOf, touchGrab, type Span, type Zoom } from '../lib/timeline'
import type { Label, Project, Section, Task } from '../lib/types'
import { requestQuickAddSheet } from './QuickAddSheet'
import { SectionQuickAdd } from './Sections'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { useShortcutScope } from './shortcuts'
import { t } from '../lib/i18n'
import { act, reportActionError } from './actionError'
import { useTimelineZoom } from './timelineZoom'

// The list's comfortable row (precision-boards-timeline D5); bars are 24 px inside it.
// The axis, the group bars and the lane a bar sits in keep this height everywhere.
const ROW_PX = 36
/** The names beside the grid: 40% of the window, at most 256 px. Below 768 px they sit above their bars instead. */
const NAMES = 'min(40vw, 16rem)'

/**
 * A task row's height, the middle of its bar from the row's top, and the height of a row
 * without a bar (phone-timeline-rows): below 768 px the name is a line above the bar
 * across the grid's width, so the row is 56 px with the bar's lane at its foot, and an
 * unscheduled row is the name alone; beside the grid a row is 44 px on touch and the
 * list's 36 px with a mouse, the lane centred.
 */
export function rowMetrics(stacked: boolean, coarse: boolean): { row: number; mid: number; later: number } {
  const later = coarse ? 44 : ROW_PX
  const row = stacked ? 56 : later
  return { row, mid: stacked ? row - ROW_PX / 2 : row / 2, later }
}
/** A bar at least this wide carries its title (D6). */
const LABEL_MIN_PX = 96

export interface TimelineGroup {
  key: string
  heading: string | null
  /** A project's section group (`section:<id>`, "No section" without one): its heading offers "+". */
  section?: Section | null
  rows: { task: Task; depth: number }[]
}

/** What a section heading's "+" adds into (timeline-add-task): the project and the quick add's pickers. */
export interface TimelineAdd {
  project: Project
  projects: Project[]
  labels: Label[]
}

interface Line {
  task: Task
  depth: number
  span: Span | null
  /** Task rows and group bars drawn above this line, for the arrows. */
  rowsAbove: number
  headsAbove: number
}

/** The deadline step of Shift+Left / Shift+Right: from the deadline, else from the due day. */
export function deadlineStep(task: Pick<Task, 'due' | 'deadline'>, days: number, zone?: string): string | null {
  const base = task.deadline ?? (task.due ? viewedTask({ due: task.due } as Task, zone).due?.date : undefined)
  return base ? addDaysISO(base, days) : null
}

/** Mark the day column under a point as the drop target, as the drag does when the pointer moves. */
function markDay(x: number, y: number): void {
  const key = dropTargetAt(x, y)
  for (const el of document.querySelectorAll('[data-drop-active]')) {
    if (el.getAttribute('data-drop-target') !== key) el.removeAttribute('data-drop-active')
  }
  if (key?.startsWith('tl:')) document.querySelector(`[data-drop-target="${key}"]`)?.setAttribute('data-drop-active', '')
}

/** A dragged bar scrolls the grid at a quarter of the lists' pace: at most 4 px a frame, about a week a second on the day axis. */
export const edgeStepX = (x: number, left: number, right: number): number => {
  const step = edgeStep(x, left, right)
  return Math.sign(step) * Math.ceil(Math.abs(step) / 4)
}

/**
 * The grid scrolls sideways under a lifted drag that rests near its left or right edge
 * (phone-timeline D3), faster nearer the edge, so a bar reaches a day off screen. The
 * timeline's own, beside the lists' vertical edge scroll in lib/dnd: `inset` is the
 * width of the names column, which covers the grid's left edge from 768 px.
 */
function edgeScrollX(grid: () => HTMLElement | null, inset: () => number): { at: (x: number, y: number) => void; stop: () => void } {
  let frame = 0, x = 0, y = 0, scrolled = false
  const tick = () => {
    frame = 0
    const el = grid()
    if (!el) return
    const r = el.getBoundingClientRect()
    const step = y < r.top || y > r.bottom ? 0 : edgeStepX(x, r.left + inset(), r.right)
    if (!step) return
    const before = el.scrollLeft
    el.scrollLeft = before + step
    if (el.scrollLeft === before) return
    scrolled = true
    markDay(x, y)
    frame = requestAnimationFrame(tick)
  }
  return {
    at: (px, py) => {
      x = px
      y = py
      // The drag's own mark is from before the grid moved: after a scroll this one is right.
      if (scrolled) markDay(x, y)
      if (!frame) frame = requestAnimationFrame(tick)
    },
    stop: () => { cancelAnimationFrame(frame); frame = 0 },
  }
}

export function TimelineView({ groups, today, zone, editable, selectedId, onSelect, onOpen, byId, hue, add }: {
  groups: readonly TimelineGroup[]
  today: string
  zone?: string
  editable: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onOpen: (id: string) => void
  /** Every live task, for the blocked state of a row. */
  byId: ReadonlyMap<string, Task>
  /** The project's hue for the bars (surfaces-v2 D1); undefined draws them in the neutral hue. */
  hue?: string
  /** Set when the user may add tasks: each section heading gets the list's "+" (timeline-add-task). */
  add?: TimelineAdd
}) {
  const { resolved } = useDateTimeFormat()
  const zoom = useTimelineZoom()
  const [anchor, setAnchor] = useState(today)
  const [dragging, setDragging] = useState(false)
  // The section whose quick add is open under its heading, by group key (timeline-add-task).
  const [addingTo, setAddingTo] = useState<string | null>(null)
  // Below 768 px a name sits above its bar; on touch a tap on a name opens the task.
  const stacked = !useMediaQuery(DESKTOP_HEADER_QUERY)
  const coarse = useMediaQuery('(pointer: coarse)')
  const { row: rowPx, mid, later: laterPx } = rowMetrics(stacked, coarse)
  // The axis holds the range buttons on its top edge: 44 px on touch, so their targets fit it.
  const axisPx = coarse ? 44 : ROW_PX
  const names = stacked ? '0px' : NAMES
  const scroller = useRef<HTMLDivElement>(null)
  const axisRef = useRef<HTMLDivElement>(null)
  const ax = useMemo(() => axis(anchor, zoom, resolved.weekStart), [anchor, zoom, resolved.weekStart])
  const px = ax.pxPerDay
  const totalDays = dayOffset(ax.from, ax.to) + 1
  const width = totalDays * px
  const days = useMemo(() => Array.from({ length: totalDays }, (_, i) => addDaysISO(ax.from, i)), [ax.from, totalDays])

  // Scheduled rows keep the list's grouping; tasks without dates wait under "Unscheduled".
  const { sections, unscheduled, lines } = useMemo(() => {
    let rowsAbove = 0, headsAbove = 0
    const all: Line[] = []
    const sections: { key: string; heading: string | null; section?: Section | null; lines: Line[] }[] = []
    const later: Line[] = []
    for (const g of groups) {
      const mine: Line[] = []
      if (g.heading) headsAbove++
      for (const r of g.rows) {
        const span = spanOf(r.task, today, zone)
        if (!span) { later.push({ task: r.task, depth: 0, span: null, rowsAbove: -1, headsAbove: -1 }); continue }
        const line = { task: r.task, depth: r.depth, span, rowsAbove: rowsAbove++, headsAbove }
        mine.push(line)
        all.push(line)
      }
      if (mine.length) sections.push({ key: g.key, heading: g.heading, section: g.section, lines: mine })
      else if (g.heading) headsAbove--
    }
    if (later.length) headsAbove++
    for (const l of later) { l.rowsAbove = rowsAbove++; l.headsAbove = headsAbove; all.push(l) }
    return { sections, unscheduled: later, lines: all }
  }, [groups, today, zone])
  const lineOf = useMemo(() => new Map(lines.map((l) => [l.task.id, l])), [lines])
  const arrows = useMemo(() => edges(lines.filter((l) => l.span).map((l) => l.task))
    .map((e) => ({ ...e, a: lineOf.get(e.from)!, b: lineOf.get(e.to)! })), [lines, lineOf])
  const headCount = sections.filter((s) => s.heading).length + (unscheduled.length ? 1 : 0)
  const rowCount = lines.length + headCount
  const scheduled = lines.length - unscheduled.length
  /** The middle of a line's bar, from the top of the rows. */
  const barY = (l: Line) => l.headsAbove * ROW_PX + l.rowsAbove * rowPx + mid

  // The day the range is on stays in view: today at first, then where Earlier, Later or their keys moved it (it went back to today each time, so they seemed to do nothing).
  useLayoutEffect(() => {
    const el = scroller.current
    // Below 768 px the range buttons lie over the axis's start: the day sits at the middle, clear of them (header-diet).
    if (el) el.scrollLeft = Math.max(0, dayOffset(ax.from, anchor) * px - el.clientWidth / (stacked ? 2 : 3))
  }, [ax.from, px, anchor, stacked])

  const x = (iso: string) => dayOffset(ax.from, iso) * px
  /** The axis day under a pointer position. */
  const dayAt = useCallback((clientX: number) => {
    const r = axisRef.current?.getBoundingClientRect()
    return r ? addDaysISO(ax.from, Math.floor((clientX - r.left) / px)) : today
  }, [ax.from, px, today])

  const write = useCallback((id: string, patch: Partial<Task>) => {
    if (Object.keys(patch).length) act(calendarEditWithUndo(id, patch))
  }, [])
  // Keyboard edits run one after another on the freshest row, so three quick
  // presses move a task three days even before the view has re-rendered.
  const queue = useRef<Promise<void>>(Promise.resolve())
  const edit = useCallback((id: string, fn: (tk: Task) => Partial<Task> | null) => {
    queue.current = queue.current.then(async () => {
      const item = await getTask(id)
      if (!item || item.deleted_at) return
      const patch = fn(item)
      // One step of undo history, no toast, as for the other single keyboard edits (undo-calendar-moves).
      if (patch && Object.keys(patch).length) await calendarEditUndoable(id, patch)
    }).catch(reportActionError)
  }, [])

  // Keyboard date moves on the selected row, as the `timeline` scope of the
  // shortcut registry (keyboard-shortcuts "One shortcut registry with scopes"):
  // it sits above the list's, so here the arrows move dates instead of folding
  // subtasks, and [ ] t move the range instead of the sidebar. Without a selected
  // bar the arrows fall through to the list.
  const rangeStep = zoom === 'week' ? 28 : 7
  const selectedLine = selectedId ? lineOf.get(selectedId) : undefined
  const dateKey = (fn: (task: Task, dir: number) => Partial<Task> | null, needsSpan = false) => (e: KeyboardEvent) => {
    if (!selectedLine) return false
    // A read-only project or an undated row: the key is the timeline's but changes nothing.
    if (!editable || (needsSpan && !selectedLine.span)) return
    const dir = e.key === 'ArrowLeft' ? -1 : 1
    edit(selectedLine.task.id, (task) => fn(task, dir))
  }
  useShortcutScope('timeline', {
    'timeline.range-prev': () => setAnchor((a) => addDaysISO(a, -rangeStep)),
    'timeline.range-next': () => setAnchor((a) => addDaysISO(a, rangeStep)),
    'timeline.today': () => setAnchor(today),
    'timeline.shift': dateKey((task, dir) => shiftDates(task, dir, zone), true),
    'timeline.deadline': dateKey((task, dir) => { const deadline = deadlineStep(task, dir, zone); return deadline ? { deadline } : null }),
  })

  /** Drag a bar (shift), one of its edges (start / deadline), or an unscheduled row (due). */
  const startDrag = (e: React.PointerEvent, task: Task, kind: 'move' | 'start' | 'end' | 'place') => {
    if (!editable || e.button !== 0) return
    e.stopPropagation()
    const grab = dayAt(e.clientX)
    const edge = edgeScrollX(() => scroller.current, () => axisRef.current?.offsetLeft ?? 0)
    beginDrag(e, {
      label: task.title,
      onStart: () => setDragging(true),
      onMove: (_day, px, py) => edge.at(px, py),
      onEnd: () => { edge.stop(); setDragging(false) },
      onDrop: (key) => {
        if (!key.startsWith('tl:')) return
        const day = key.slice(3)
        const fresh = byId.get(task.id) ?? task
        if (kind === 'move') write(task.id, shiftDates(fresh, dayOffset(grab, day), zone))
        else if (kind === 'start') write(task.id, { start: day })
        else if (kind === 'end') write(task.id, { deadline: day })
        else write(task.id, { due: fresh.due ? { ...fresh.due, date: day } : { date: day } })
        onSelect(task.id)
      },
    })
  }

  const barProps = { from: ax.from, totalDays, px, today, hue, editable, dragging, coarse, onDrag: startDrag, onSelect, onOpen }
  const label = (l: Line) => {
    const blocked = isBlocked(l.task, byId)
    const blockers = arrows.filter((a) => a.to === l.task.id).map((a) => a.a.task.title || t('Untitled'))
    const selected = selectedId === l.task.id
    const title = l.task.title || t('Untitled')
    const name = {
      type: 'button' as const, tabIndex: -1,
      'aria-label': blockers.length ? t('{title}, waits for {blockers}', { title, blockers: blockers.join(', ') }) : title,
      // A tap opens the task, as a row of the list does; with a mouse a click selects and a double click opens.
      onClick: () => (coarse ? onOpen : onSelect)(l.task.id), onDoubleClick: () => onOpen(l.task.id),
    }
    const place = !l.span ? (e: React.PointerEvent) => startDrag(e, l.task, 'place') : undefined
    const row = { role: 'row', 'aria-selected': selected, 'data-timeline-row': l.task.id, 'data-blocked': blocked || undefined }
    const text = <>{blocked && <Icon name="lock" size="xs" className="me-1 inline" />}{title}</>
    if (stacked) {
      // The whole row is the name's button, under the bar; the name's text stays at the
      // grid's left edge while the days scroll, and covers the today line where they meet.
      const indent = l.depth * 14
      const height = l.span ? rowPx : laterPx
      return (
        <div key={l.task.id} {...row} className={`relative border-b border-default ${selected ? 'bg-selected-row' : ''}`} style={{ height, width }}>
          <div role="rowheader" className="absolute inset-0">
            <button data-drag-id="timeline-unscheduled" {...name} className="absolute inset-0" onPointerDown={place} />
            <span aria-hidden data-timeline-name className={`pointer-events-none sticky inset-s-0 z-sticky block w-fit truncate px-2 text-body leading-5 ${blocked ? 'text-muted' : 'text-default'} ${selected ? 'bg-selected-row' : 'bg-canvas'}`}
              style={{ marginLeft: indent, marginTop: l.span ? 4 : (height - 20) / 2, maxWidth: `calc(100cqw - ${indent}px)` }}>{text}</span>
          </div>
          <div role="gridcell" className="pointer-events-none absolute bottom-0 inset-s-0" style={{ width, height: ROW_PX }}>
            {l.span && <TimelineBar task={l.task} s={l.span} selected={selected} {...barProps} />}
          </div>
        </div>
      )
    }
    return (
      <div key={l.task.id} {...row} className={`flex border-b border-default ${selected ? 'bg-selected-row' : ''}`} style={{ height: rowPx }}>
        <div role="rowheader" className={`sticky inset-s-0 z-raised flex w-[40vw] max-w-64 shrink-0 items-center gap-1 border-e border-default px-2 sm:w-64 ${selected ? 'bg-selected-row' : 'bg-surface'}`}
          style={{ paddingLeft: 8 + l.depth * 14 }}>
          <button data-drag-id="timeline-unscheduled" {...name} className={`min-w-0 flex-1 truncate text-start text-body ${blocked ? 'text-muted' : 'text-default'}`} onPointerDown={place}>{text}</button>
        </div>
        <div role="gridcell" className="relative shrink-0" style={{ width, marginTop: (rowPx - ROW_PX) / 2 }}>
          {l.span && <TimelineBar task={l.task} s={l.span} selected={selected} {...barProps} />}
        </div>
      </div>
    )
  }

  // A section heading is the list's group bar (D5): sentence case, the name and its number of rows,
  // and a section's "+" as in the list: a quick add under it on a desktop, the add sheet on a phone (timeline-add-task).
  const heading = (key: string, text: string, count: number, section?: Section | null) => (
    <div key={`h:${key}`} role="row" data-timeline-group={key} className="flex border-b border-default bg-raised" style={{ height: ROW_PX }}>
      <div role="rowheader" className={`sticky inset-s-0 z-raised flex shrink-0 items-center gap-1.5 bg-raised px-2 ${stacked ? 'max-w-[100cqw]' : 'w-[40vw] max-w-64 border-e border-default sm:w-64'}`}>
        <span className="min-w-0 truncate text-meta font-medium text-default">{text}</span>
        <span className="text-meta tabular-nums text-faint" data-group-count><ReadAs label={t('{n, plural, one {# open task} other {# open tasks}}', { n: count })}>{count}</ReadAs></span>
        {add && key.startsWith('section:') && (
          <IconButton icon="plus" size="sm" className="ms-auto" label={t('Add a task to {title}', { title: text })} data-timeline-add={key} onClick={(e) => {
            if (stacked && requestQuickAddSheet({ projectId: add.project.id, sectionId: section?.id ?? null, sectionName: text, trigger: e.currentTarget })) return
            setAddingTo(key)
          }} />
        )}
      </div>
      {/* The rest of the row, and no wider: below 768 px the name is part of the axis' width, so the grid ends where the axis does. */}
      <div data-group-rest className="min-w-0 flex-1" />
    </div>
  )

  // The open quick add, a row of its own under the heading, held to the visible width and over the today line.
  // The arrows, drawn from the rows' fixed heights, hide while it is open.
  const addRow = (s: { key: string; heading: string | null; section?: Section | null }) => (add && addingTo === s.key && s.heading ? (
    <div key={`add:${s.key}`} role="row" data-timeline-adding={s.key} className="relative z-sticky border-b border-default bg-surface">
      <div role="gridcell" className="sticky inset-s-0 w-[100cqw] max-w-3xl">
        <SectionQuickAdd project={add.project} sectionId={s.section?.id ?? null} sectionName={s.heading} projects={add.projects} labels={add.labels} onClose={() => setAddingTo(null)} />
      </div>
    </div>
  ) : null)

  const headerRows = 1
  return (
    <div data-timeline dir="ltr" className="relative min-w-0">
      <div ref={scroller} role="grid" aria-label={t('Project timeline')} aria-rowcount={rowCount + headerRows} tabIndex={0} data-scroll-x
        className="@container relative max-w-full overflow-x-auto rounded-card border border-default outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus">
        <div className="relative" style={{ width: `calc(${names} + ${width}px)` }}>
          {/* Axis */}
          <div role="row" className="sticky top-0 z-sticky flex border-b border-default bg-surface" style={{ height: axisPx }}>
            <div role="columnheader" className={stacked ? 'sr-only' : 'sticky inset-s-0 z-raised w-[40vw] max-w-64 shrink-0 border-e border-default bg-surface sm:w-64'}><span className="sr-only">{t('Task')}</span></div>
            <div ref={axisRef} className="relative shrink-0" style={{ width }}>
              <AxisColumns columns={ax.columns} zoom={zoom} px={px} from={ax.from} today={today} />
            </div>
          </div>
          {/* Day columns: the drop targets, under the rows. */}
          <div className="pointer-events-auto absolute bottom-0 flex" style={{ top: axisPx, left: names, width }} aria-hidden>
            {days.map((d) => (
              <div key={d} data-drop-target={`tl:${d}`} className={`h-full shrink-0 data-[drop-active]:bg-accent-soft ${d === today ? 'bg-accent-soft/40' : ''}`} style={{ width: px }} />
            ))}
          </div>
          {/* Rows */}
          <div className={`relative ${dragging ? 'pointer-events-none' : ''}`}>
            {sections.map((s) => [s.heading ? heading(s.key, s.heading, s.lines.length, s.section) : null, addRow(s), ...s.lines.map(label)])}
            {unscheduled.length > 0 && [heading('unscheduled', t('Unscheduled'), unscheduled.length), ...unscheduled.map(label)]}
            {lines.length === 0 && <p className="px-3 py-6 text-meta text-faint">{t('No open tasks in this project.')}</p>}
          </div>
          {/* Today line and dependency arrows */}
          {dayOffset(ax.from, today) >= 0 && dayOffset(ax.from, today) < totalDays && (
            <div data-today-line className="pointer-events-none absolute bottom-0 z-raised w-0.5 -translate-x-1/2 bg-accent" style={{ top: axisPx, left: `calc(${names} + ${(dayOffset(ax.from, today) + 0.5) * px}px)` }} />
          )}
          {arrows.length > 0 && !addingTo && (
            <TimelineArrows top={axisPx} left={names} width={width} height={headCount * ROW_PX + scheduled * rowPx + unscheduled.length * laterPx}
              arrows={arrows.map(({ from, to, a, b }) => ({ key: `${from}>${to}`, x1: x(a.span!.to) + px, y1: barY(a), x2: x(b.span!.from), y2: barY(b) }))} />
          )}
        </div>
      </div>
      {/* The range moves by its keys ([ ] t) and by these, laid over the grid's top edge where the names' heading was, after the grid so they draw above its sticky axis (header-diet): a phone has no keys. */}
      <span className={`absolute top-px z-sticky flex items-center bg-surface px-1 inset-s-px rounded-ss-card ${stacked ? 'border-e border-default' : ''}`} style={{ height: axisPx - 1 }}
        role="group" aria-label={t('Range')} data-timeline-range>
        <Button variant="ghost" size="sm" icon="chevron-left" aria-label={t('Earlier')} onClick={() => setAnchor((a) => addDaysISO(a, -rangeStep))} />
        <Button variant="ghost" size="sm" onClick={() => setAnchor(today)}>{t('Today')}</Button>
        <Button variant="ghost" size="sm" icon="chevron-right" aria-label={t('Later')} onClick={() => setAnchor((a) => addDaysISO(a, rangeStep))} />
      </span>
    </div>
  )
}

/**
 * The axis' columns (D9): a day's number, the month's name on its first day, a week's range
 * such as "20–26 Oct" in the user's locale. The column today is in carries the today mark:
 * its own label on the accent. Each label is one line cut to its column: a "Today" mark over
 * the labels covered two of them, and "Dec 1" wrapped in a 32 px column, its "1" over the first row.
 */
function AxisColumns({ columns, zoom, px, from, today }: { columns: string[]; zoom: Zoom; px: number; from: string; today: string }) {
  const span = zoom === 'week' ? 7 : 1
  return columns.map((c) => {
    const label = zoom === 'week' ? formatDateRange(c, addDaysISO(c, 6), { month: 'short', day: 'numeric' }) : c.endsWith('-01') ? monthName(c, 'short') : Number(c.slice(8))
    const now = dayOffset(c, today) >= 0 && dayOffset(c, today) < span
    return (
      <span key={c} role="columnheader" aria-current={now ? 'date' : undefined} className="absolute top-0 h-full overflow-hidden whitespace-nowrap border-s border-default px-0.5 text-hint leading-8 text-muted" style={{ left: dayOffset(from, c) * px, width: span * px }}>
        {now ? <span data-today-mark className="inline-block rounded-chip bg-accent px-1 align-middle font-medium leading-5 text-on-accent">{label}</span> : label}
      </span>
    )
  })
}

/** The dependency arrows (D4): from the end of the blocker's bar to the start of the dependent's, over the rows. */
function TimelineArrows({ arrows, top, left, width, height }: {
  top: number
  arrows: { key: string; x1: number; y1: number; x2: number; y2: number }[]
  left: string
  width: number
  height: number
}) {
  return (
    <svg data-arrows className="pointer-events-none absolute z-raised overflow-visible" style={{ top, left, width, height }} aria-hidden>
      {arrows.map((a) => {
        const x1 = Math.min(width, Math.max(0, a.x1)), x2 = Math.min(width, Math.max(0, a.x2))
        const mid = Math.max(x1 + 6, (x1 + x2) / 2)
        const d = `M${x1},${a.y1} H${mid} V${a.y2} H${x2}`
        return (
          <g key={a.key} data-arrow={a.key}>
            <path d={d} fill="none" stroke="var(--color-surface)" strokeWidth={4} />
            <path d={d} fill="none" stroke="currentColor" className="text-muted" strokeWidth={1.5} markerEnd="url(#tl-arrow)" />
          </g>
        )
      })}
      <defs>
        <marker id="tl-arrow" viewBox="0 0 6 6" refX="6" refY="3" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="currentColor" className="text-muted" />
        </marker>
      </defs>
    </svg>
  )
}

/** A rough width for a note in the 12 px meta size, enough to keep it clear of the today line and the axis end. */
const noteWidth = (text: string) => Math.ceil(text.length * 6.5) + 4

/**
 * Where the note beside a bar goes (precision-polish D4): 8 px after the bar, unless it would cross the
 * today line (then just past the line) or run off the axis (then just before the bar, ending 8 px from it).
 * Returns the note's left edge in pixels from the axis start.
 */
export function notePlacement(barLeft: number, barRight: number, width: number, todayX: number | null, axisEnd: number): number {
  let left = barRight + 8
  if (todayX !== null && left < todayX + 4 && left + width > todayX - 4) left = todayX + 8
  if (left + width > axisEnd) left = Math.max(0, barLeft - 8 - width)
  return left
}

/** One task's bar (precision-boards-timeline D6–D8): its block, markers and the label after it. */
function TimelineBar({ task, s, selected, from, totalDays, px, today, hue, editable, dragging, coarse, onDrag, onSelect, onOpen }: {
  task: Task
  s: Span
  selected: boolean
  /** The axis' first day. */
  from: string
  totalDays: number
  px: number
  today: string
  hue?: string
  editable: boolean
  dragging: boolean
  /** A touch screen: a tap on the bar opens the task, as a tap on its name does. */
  coarse: boolean
  onDrag: (e: React.PointerEvent, task: Task, kind: 'move' | 'start' | 'end') => void
  onSelect: (id: string) => void
  onOpen: (id: string) => void
}) {
  const { resolved } = useDateTimeFormat()
  const first = Math.max(0, dayOffset(from, s.from))
  const to = Math.min(totalDays - 1, dayOffset(from, s.to))
  if (to < 0 || first > totalDays - 1) {
    // Entirely outside the window: a marker at the near edge.
    const before = dayOffset(from, s.to) < 0
    return <span data-beyond={before ? 'before' : 'after'} className={`absolute top-2.5 text-muted ${before ? 'inset-s-1' : 'inset-e-1'}`} aria-hidden><Icon name={before ? 'chevron-left' : 'chevron-right'} size="xs" /></span>
  }
  const clippedLeft = dayOffset(from, s.from) < 0
  const clippedRight = dayOffset(from, s.to) > totalDays - 1
  // The part before today is dimmed (surfaces-v2 D3): the whole bar when it ended, a second segment when it crosses today.
  const allPast = !s.late && s.to < today
  const pastDays = !s.late && !allPast && s.from < today ? Math.min(to + 1, dayOffset(from, today)) - first : 0
  const barPx = Math.max(px, (to - first + 1) * px)
  const titled = barPx >= LABEL_MIN_PX
  const todayIn = dayOffset(from, today) >= 0 && dayOffset(from, today) <= totalDays - 1
  const deadlineIn = !!s.deadlineAt && dayOffset(from, s.deadlineAt) >= 0 && dayOffset(from, s.deadlineAt) <= totalDays - 1
  // After the bar (D6, D8): how late it is, else its length when the title does not fit, else the deadline at its end.
  const after = s.late ? { tone: 'text-danger', text: t('{n, plural, one {# day late} other {# days late}}', { n: s.lateBy }) }
    : !titled ? { tone: 'text-faint', text: t('{n, plural, one {# day} other {# days}}', { n: daysBetweenISO(s.from, s.to) + 1 }) }
    : deadlineIn && s.deadlineAt === s.to ? { tone: 'text-warning', text: t('Deadline {date}', { date: formatDate(s.deadlineAt, 'compact', resolved) }) }
    : null
  return (
    <>
    <div data-drag-id="timeline-bar" data-bar={task.id} data-late={s.late || undefined} data-hue={hue}
      // A finger takes an end from a zone it can hit, by where it pressed (phone-timeline D2); a mouse or a pen takes the 6 px handles.
      onPointerDown={(e) => onDrag(e, task, e.pointerType === 'touch' ? touchGrab(e.clientX - e.currentTarget.getBoundingClientRect().left, barPx, { start: !clippedLeft, end: !clippedRight }) : 'move')}
      onClick={() => (coarse ? onOpen : onSelect)(task.id)} onDoubleClick={() => onOpen(task.id)}
      className={`ui-block ui-block--row absolute top-1.5 flex h-6 items-center ${s.late ? 'ui-block--late' : ''} ${allPast ? 'ui-block--past' : ''} ${selected ? 'ring-2 ring-accent' : ''} ${editable ? 'cursor-grab touch-manipulation' : ''} ${dragging ? 'pointer-events-none' : 'pointer-events-auto'}`}
      style={{ left: first * px, width: barPx }}>
      {pastDays > 0 && <span data-bar-past aria-hidden className="ui-block ui-block--row ui-block--past pointer-events-none absolute inset-y-0 rounded-e-none" style={{ insetInlineStart: -3, width: pastDays * px }} />}
      {clippedLeft && <Icon name="chevron-left" size="xs" className="relative text-muted" />}
      {/* Below 768 px the name already stands above the bar (phone-timeline-rows). */}
      {titled && <span data-bar-title aria-hidden className="user-text pointer-events-none relative min-w-0 flex-1 truncate px-1.5 text-meta font-medium max-md:hidden">{task.title || t('Untitled')}</span>}
      {editable && !clippedLeft && <span data-drag-id="timeline-bar-start" data-bar-edge="start" className="absolute inset-y-0 inset-s-0 w-1.5 cursor-ew-resize" onPointerDown={(e) => { if (e.pointerType !== 'touch') onDrag(e, task, 'start') }} />}
      {s.dueAt && s.dueAt !== s.from && s.dueAt !== s.to && dayOffset(from, s.dueAt) >= 0 && (
        <span data-due-marker className="absolute top-1.5 h-3 w-0.5 rounded-full bg-accent" style={{ left: (dayOffset(from, s.dueAt) - first + 0.5) * px }} aria-hidden />
      )}
      {deadlineIn && (
        // The deadline diamond (D8): a 10 px square turned 45 degrees, centred on its day.
        <span data-deadline-marker className={`absolute top-1/2 size-2.5 -translate-y-1/2 rotate-45 rounded-[2px] ${s.late ? 'bg-danger' : 'bg-warning'}`} style={{ left: (dayOffset(from, s.deadlineAt!) - first + 0.5) * px - 5 }} aria-hidden />
      )}
      {clippedRight && <Icon name="chevron-right" size="xs" className="relative ms-auto text-muted" />}
      {editable && !clippedRight && <span data-drag-id="timeline-bar-end" data-bar-edge="end" className="absolute inset-y-0 inset-e-0 w-1.5 cursor-ew-resize" onPointerDown={(e) => { if (e.pointerType !== 'touch') onDrag(e, task, 'end') }} />}
    </div>
    {after && !clippedRight && (
      <span data-bar-after className={`pointer-events-none absolute top-1.5 flex h-6 items-center whitespace-nowrap text-meta tabular-nums ${after.tone}`} style={{ left: notePlacement(first * px, first * px + barPx, noteWidth(after.text), todayIn ? (dayOffset(from, today) + 0.5) * px : null, totalDays * px) }}>{after.text}</span>
    )}
    </>
  )
}
