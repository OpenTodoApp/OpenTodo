import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatShort, formatTime } from '../../lib/dates'
import { clockOf, frameSourceRequest, frameTarget } from '../../lib/frames'
import { t } from '../../lib/i18n'
import { useLabels } from '../../lib/localData'
import type { Task } from '../../lib/types'
import { Button, ComboboxPanel, EmptyState, hueFor, Icon, Kbd, Popover, useMediaQuery, type IconName } from '../../ui'
import { applyPanelWidth, closePanel, openPanel, panelOccupant, panelPage, PLAN_PANEL_WIDTH, SPLIT_QUERY, usePanelOccupantKey, watchPanelTaskId } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { PanelResizeHandle } from '../sidePanel'
import { useViewData } from '../useViews'
import { planContext, planSearchTasks, planSourceGroups, planSources, planSourceTasks, readTray, resolveSource, saveTray, SECTORS_SOURCE, type PlanSource, type PlanSourceKind } from './planSource'
import { useTimeSectors } from '../../lib/sectorPrefs'
import { PlanGroups, PlanRow, SectorGroups } from './SectorGroups'
import { readString, writeString } from '../../lib/deviceStorage'
import { useTapToPlace } from './tapPlace'
import { composing } from '../../lib/composeKey'

const KIND_ICON: Record<PlanSourceKind, IconName> = { list: 'inbox', project: 'folder', label: 'tag', view: 'filter' }
const LIST_ICON: Record<string, IconName> = { inbox: 'inbox', nodate: 'calendar-days', overdue: 'hourglass', [SECTORS_SOURCE]: 'calendar-range' }
const iconOf = (s: PlanSource): IconName => (s.kind === 'list' ? LIST_ICON[s.key] ?? 'inbox' : KIND_ICON[s.kind])

export const PLAN_PANEL = 'calendar-plan'

export interface PlanActions {
  onPointerDown: (e: React.PointerEvent, id: string) => void
  onPlace: (id: string) => void
  onOpen: (id: string) => void
  /** A tap on a list task where the list covers the calendar (plan-list-tap-to-place D1); absent elsewhere. */
  onTap?: (id: string) => void
  /** Escape while a task from the list is being placed: cancel the placement, not the list (GitHub issue 352). */
  onEscape?: () => boolean
}

/**
 * The calendar view on screen registers its actions while mounted, so the open list
 * keeps working when the user switches Day, Week, Month or Plan (GitHub issue 350): the
 * panel outlives the view that opened it.
 */
let mounted: React.RefObject<PlanActions> | null = null
export function usePlanActions(actions: React.RefObject<PlanActions>): void {
  useEffect(() => {
    mounted = actions
    return () => { if (mounted === actions) mounted = null }
  }, [actions])
}
const current = (): PlanActions | null => mounted?.current ?? null

/**
 * The calendar's half of the page the list draws into where the list and the grid share
 * a phone screen (phone-split-planning D1): the list stays the slot's occupant, only its
 * place changes. Null while no calendar view offers one: the list is the usual sheet.
 */
let splitHost: HTMLElement | null = null
const splitListeners = new Set<() => void>()
function setPlanSplitHost(el: HTMLElement | null): void {
  if (splitHost === el) return
  splitHost = el
  splitListeners.forEach((fn) => fn())
}
function usePlanSplitHost(): HTMLElement | null {
  return useSyncExternalStore((fn) => { splitListeners.add(fn); return () => { splitListeners.delete(fn) } }, () => splitHost, () => null)
}

/**
 * The calendar's content under its header: while the list is open below 900 px in a view
 * with a time grid, the list's half and then `children` (the grid and its tap bar), stacked
 * in portrait and side by side in landscape (phone-split-planning D2); `children` alone otherwise.
 */
export function PlanSplit({ gridShown, children }: { gridShown: boolean; children: ReactNode }) {
  const shared = useTapToPlace(gridShown), open = usePanelOccupantKey() === PLAN_PANEL
  const split = shared && open
  return (
    <div className={split ? 'flex min-h-0 min-w-0 flex-1 flex-col landscape:flex-row' : 'contents'}>
      {split && <div ref={setPlanSplitHost} data-plan-split className="flex min-h-0 min-w-0 flex-1 basis-0 border-y border-default landscape:border-y-0 landscape:border-e" />}
      <div className="flex min-h-0 min-w-0 flex-1 basis-0 flex-col">{children}</div>
    </div>
  )
}

/** Whether the planning list was left open on this device (plan-list-remembered D1). */
export const PLAN_OPEN_KEY = 'opentodo.calendarPlan.open'
function readPlanOpen(): boolean {
  return readString(PLAN_OPEN_KEY) === '1'
}
function savePlanOpen(open: boolean): void {
  writeString(PLAN_OPEN_KEY, open ? '1' : null) // storage unavailable: the list just is not remembered
}

/** The user closed the list (its Close, Escape, the menu): remembered closed (D2). */
function closePlan(): void {
  savePlanOpen(false)
  closePanel()
}

/**
 * The calendar views' planning list (GitHub issue 384): the menu item's toggle, and on
 * arrival from 1024 px the list opens again when it was left open and the slot is empty
 * (D3). Only the user's own open and close are remembered (D2).
 */
export function usePlanPanel(): { planOpen: boolean; togglePlan: () => void } {
  const planOpen = usePanelOccupantKey() === PLAN_PANEL
  const wide = useMediaQuery(SPLIT_QUERY)
  useEffect(() => {
    if (wide && readPlanOpen() && !panelOccupant()) openPanel(PLAN_PANEL, () => <PlanPanel />)
  }, [wide])
  // A task that took the list's place in the slot gives it back when it closes on this page (calendar-side-panel D3).
  useEffect(() => {
    if (!wide) return
    const page = panelPage(location.pathname)
    return watchPanelTaskId((id, was) => {
      if (!id && was && !panelOccupant() && readPlanOpen() && panelPage(location.pathname) === page) openPanel(PLAN_PANEL, () => <PlanPanel />)
    })
  }, [wide])
  const togglePlan = () => {
    if (planOpen) return closePlan()
    openPlanPanel()
  }
  return { planOpen, togglePlan }
}

/** Opens the planning list (remembered open), unless it is open already. */
export function openPlanPanel(): void {
  savePlanOpen(true)
  const o = panelOccupant()
  if (o?.kind !== 'custom' || o.key !== PLAN_PANEL) openPanel(PLAN_PANEL, () => <PlanPanel />)
}

/**
 * While the list is docked, the slot takes the planning list's width: the one kept on this
 * device with its handle, else the docked panel's default (plan-list-resizable). Before
 * paint, so the list opens at its width.
 */
function usePlanWidth(docked: boolean) {
  useLayoutEffect(() => {
    if (!docked) return
    const root = document.documentElement
    root.setAttribute('data-plan-docked', '')
    applyPanelWidth(PLAN_PANEL_WIDTH)
    return () => root.removeAttribute('data-plan-docked')
  }, [docked])
}

/**
 * The planning list in the shell's panel slot (time-blocking "Day and Week calendar
 * views"): the open tasks of one source (Inbox, no date, overdue, a project, a label or
 * a saved view; plan-list-sources), chosen with the Combobox, to drag onto a time or place with `s`.
 */
export function PlanPanel() {
  const { views, projects, tasks, ctx } = useViewData()
  const labels = useLabels()
  const [source, setSource] = useState<string>(readTray)
  const [picking, setPicking] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const sectors = useTimeSectors()
  const sources = useMemo(() => planSources({ projects, labels, views }, { sectors }), [projects, labels, views, sectors])
  const chosen = resolveSource(source, sources)
  const list = useMemo(() => planSourceTasks(chosen, { projects, labels, views, tasks, today: ctx.today, ctx }), [chosen, projects, labels, views, tasks, ctx])
  // A project keeps its sections and order, a saved view its grouping (plan-list-sections D1).
  const groups = useMemo(() => planSourceGroups(chosen, { projects, labels, views, tasks, today: ctx.today, ctx, sections: ctx.sections }), [chosen, projects, labels, views, tasks, ctx])
  // Where each task comes from, under its title (#3890).
  const contextOf = useMemo(() => {
    const byProject = new Map(projects.map((p) => [p.id, p]))
    const byTask = new Map(tasks.map((x) => [x.id, x]))
    return (task: Task, nested = false, source: PlanSource = chosen) => planContext(task, { projects: byProject, tasks: byTask, source, nested })
  }, [projects, tasks, chosen])
  // Find a task anywhere, whatever the source (#3439).
  const [query, setQuery] = useState('')
  const found = useMemo(() => (query.trim() ? planSearchTasks(query, { projects, tasks }) : null), [query, projects, tasks])
  const searchSource = useMemo<PlanSource>(() => ({ kind: 'list', key: 'search', label: '' }), [])
  const group: Record<PlanSourceKind, string> = { list: t('Lists'), project: t('Projects'), label: t('Labels'), view: t('Saved views') }
  // Plan from this frame (calendar-frames D4): the frame's source when it exists, the
  // current one otherwise; the frame's occurrence is the placement target while open.
  const request = frameSourceRequest.use()
  const applied = useRef(0)
  useEffect(() => {
    if (!request || request.n === applied.current || !sources.some((s) => s.key === request.key)) return
    applied.current = request.n
    setSource(request.key)
    saveTray(request.key)
  }, [request, sources])
  useEffect(() => () => { frameTarget.set(null); frameSourceRequest.set(null) }, [])
  const target = frameTarget.use()
  const host = usePlanSplitHost()
  usePlanWidth(!host)
  const frame = (
    <PanelFrame title={t('Plan')} testId="calendar-plan" inline={!!host} onClose={closePlan} onEscape={() => current()?.onEscape?.() ?? false}
      // Docked, its own width with its own handle (plan-list-resizable, GitHub issue #3234); drawn in place on a phone, none.
      edge={host ? undefined : <PanelResizeHandle store={PLAN_PANEL_WIDTH} label={t('Resize the planning list')} />}
      actions={(
        <>
          {/* The source picker is the Combobox (plan-list-sources D2): type to find a project, a label or a saved view. */}
          <button ref={anchor} type="button" aria-label={t('Plan from')} aria-haspopup="dialog" aria-expanded={picking} data-plan-source={chosen.key}
            onClick={() => setPicking(true)}
            className="inline-flex min-h-8 min-w-0 max-w-48 items-center gap-1 rounded-control border border-default px-2.5 py-1 text-meta text-muted hover:bg-sunken dark:hover:bg-raised">
            <Icon name={iconOf(chosen)} size="xs" /><span className="min-w-0 truncate">{chosen.label}</span><Icon name="chevron-down" size="xs" />
          </button>
          <Popover open={picking} onClose={() => setPicking(false)} anchor={anchor} label={t('Plan from')} align="end" width="sm:w-80" className="p-2">
            <ComboboxPanel<PlanSource>
              label={t('Plan from')}
              placeholder={t('Find a project, label or view…')}
              emptyText={t('Nothing matches.')}
              source={sources}
              getKey={(s) => s.key}
              getLabel={(s) => s.label}
              getGroup={(s) => group[s.kind]}
              selected={[chosen.key]}
              renderLeading={(s) => (
                <span aria-hidden className="flex h-6 w-6 items-center justify-center text-faint" data-hue={s.color ? hueFor(s.color) : undefined}>
                  <Icon name={iconOf(s)} className={s.color ? 'text-hue-solid' : undefined} />
                </span>
              )}
              onPick={(s) => { setSource(s.key); saveTray(s.key) }}
              onClose={() => setPicking(false)}
            />
          </Popover>
        </>
      )}>
      <p className="mb-2 text-meta text-faint" data-kbd-keep>{t.rich('Drag a task onto a time, or focus one and press {key}.', { key: <Kbd k="s" /> })}</p>
      {target && (
        <p className="mb-2 flex items-center gap-1 text-meta text-muted" data-frame-target={target.frameId}>
          <span className="min-w-0 flex-1">{t('Placing into the frame on {date}, {from}–{to}', { date: formatShort(target.date), from: formatTime(clockOf(target.start)), to: formatTime(clockOf(target.end)) })}</span>
          <Button variant="ghost" size="sm" icon="x" aria-label={t('Stop placing into the frame')} onClick={() => frameTarget.set(null)} />
        </p>
      )}
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Find a task')} placeholder={t('Find a task')} data-plan-search
        onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') } }}
        className="mb-2 min-h-9 w-full rounded-control border border-default bg-surface px-2.5 text-body text-strong placeholder:text-faint focus-visible:outline-2 focus-visible:outline-focus" />
      {found ? (
        <ul className="space-y-0.5" aria-label={t('Tasks found')} data-plan-found>
          {found.length === 0 && <li><EmptyState compact title={t('No open task matches.')} /></li>}
          {found.map((task) => <li key={task.id}><PlanRow task={task} actions={current} context={contextOf(task, false, searchSource)} /></li>)}
        </ul>
      ) : chosen.key === SECTORS_SOURCE ? <SectorGroups tasks={tasks} projects={projects} sections={ctx.sections ?? []} today={ctx.today} actions={current} /> : groups ? (
        <PlanGroups groups={groups} actions={current} contextOf={contextOf} />
      ) : (
        <ul className="space-y-0.5" aria-label={t('Tasks to plan')}>
          {/* The empty-state pattern with the sentence the panel needs (ux-audit-three-widths F2, F13). */}
          {list.length === 0 && <li><EmptyState compact title={t('Every task of these days is placed.')} /></li>}
          {list.map((task) => <li key={task.id}><PlanRow task={task} actions={current} context={contextOf(task)} /></li>)}
        </ul>
      )}
    </PanelFrame>
  )
  return host ? createPortal(frame, host) : frame
}
