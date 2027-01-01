// The command registry (OpenSpec change search-and-command-palette, design D5):
// every command the palette can run, each listed only when it applies and each
// running through the same function as the button, key or menu item it stands for.
// Object commands (project, saved view, label, section) are built from the menus'
// own item lists, so the two cannot drift; a guard test checks it.
import { openTaskDialog } from '../task-detail/taskDialogs'
import { openHabitForm } from '../habits/habitFormStore'
import { logicalToday } from '../../lib/dates'
import { createLabel } from '../../lib/labels'
import { createProject, detachOccurrence } from '../../lib/ops'
import { reorderLabel, updateLabel } from '../../lib/labels'
import { renameSection, reorderSection } from '../../lib/sections'
import { syncNow } from '../../lib/sync'
import type { Label, Project, ProjectRole, Section, Task, User, View, Workspace } from '../../lib/types'
import { createView, deleteView, reorderView, setStartView, updateView } from '../../lib/views'
import { setFavourite } from '../../lib/favourites'
import { setProjectAgentAccess } from '../../lib/agentAccess'
import { HUES, flatItems, withEllipsis, type ActionGroup } from '../../ui'
import type { IconName } from '../../ui'
import { labelMenuGroups } from '../LabelsView'
import type { ListState } from '../listActions'
import { startFocusOn } from '../focus/startFocus'
import { projectMenuGroups, type MoveTarget } from '../ProjectHeader'
import { navigate, type Route } from '../router'
import { openStartView } from '../startView'
import { sectionMenuGroups } from '../Sections'
import { projectFlowPicker } from '../menus/flowMenu'
import { reviewEveryPicker, setMaintenance, setNoNextAction } from '../menus/reviewMenu'
import { inMaintenance } from '../../lib/reviewCadence'
import { requestTemplateDialog } from '../TemplateDialogHost'
import { visibleSections } from '../settingsSections'
import { renameProject, setProjectColour } from '../menus/projectAppearance'
import { blockedByFocus, deadlineFocus, deferFocus, estimateFocus, locationFocus, logWinRequest, openReplan, placeInDay, sidebarFind } from '../signals'
import { setVimEnabled } from '../vim/prefs'
import { requestNewWorkspace } from '../NewWorkspaceDialog'
import { requestAway } from '../away/AwayMenu'
import { switchWorkspace, workspaceLabel } from '../workspaceNav'
import { ALL_WORKSPACES } from '../../lib/workspaces'
import { viewMenuGroups } from '../ViewsView'
import type { Entry, Step } from './entries'
import { runBulk } from '../bulk/BulkActions'
import { deleteWithUndo, moveWithUndo, parkWithUndo, unparkWithUndo, withUndoToast } from '../undoable'
import { keysOf } from '../../lib/shortcuts'
import { runGroupDue } from '../task-list/EarlierActions'
import { hueName } from '../../lib/colourNames'
import { t, msg, translatedList } from '../../lib/i18n'
import { customPriorityName, isNoPriority } from '../../lib/priority'
import { DAY_PARTS, dayPartName, dayPartOf } from '../../lib/dayParts'
import { dayPartUndoable, archiveSectionUndoable, deleteSectionUndoable, eveningUndoable, priorityUndoable, sectionToTaskUndoable, sectorUndoable, skipOccurrence } from '../../lib/undoActions'
import { sectorChoices } from '../../lib/sectorNames'
import { runGiveBackSlot, runTakeSlot, type SlotState } from '../task-list/slotActions'
import { runFocusPress, type FocusMenuState } from '../focus/focusRequest'
import { requestFrames } from '../calendar/framesRequest'
import { newSlotNow } from '../calendar/slotActions'
import { act, reportActionError } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { redoToast, undoToast } from '../bulk/UndoToast'
import type { History } from '../../lib/undoHistory'
import { assistantStatus, openAssistantWith } from '../../lib/assistantStatus'
import { connectedNow } from '../../lib/noteLinks'
import { openConnections } from '../signals'
import { openNoteComposer } from '../notes/noteComposer'
import { openVoiceNote } from '../notes/voiceNote'
import { canRecord } from '../../lib/voice/support'
import { noteAssistantCommands } from '../notes/noteAssistant'
import { FEATURES, featureName, type FeatureId } from '../../lib/features'
import type { Sharing } from '../../lib/sharingFeature'
import { ROUTE_FEATURES } from '../screens'

/** What the registry needs to know about the screen the palette was opened on. */
export interface PaletteContext {
  route: Route
  user: User | null
  today: string
  /** The list on screen (selected task, open panel, pickers), or null. */
  list: ListState | null
  /** The selected (or open) task, when the list has one. */
  task?: Task
  /** The project, saved view or label of the current route, and the selected task's section. */
  project?: { row: Project; role: ProjectRole; shared: boolean; targets: MoveTarget[]; subCount: number; shownSubs?: number; openTasks: number; pinned?: boolean; keptAway?: boolean; reviewEvery?: string; anytimeDecidedBy?: Project }
  view?: { row: View; peers: View[]; isStart: boolean }
  label?: { row: Label; labels: Label[]; pinned?: boolean }
  /** The standalone note open on the Notes page (notes-home D4): Pin note or Unpin note. */
  note?: { id: string; pinned: boolean }
  section?: { row: Section; first: boolean; last: boolean; layout: 'list' | 'board'; count: number }
  /** The Filter view's current valid query, on the Filter view. */
  filterQuery: string | null
  /** What is typed in the box. */
  query: string
  vimEnabled: boolean
  /** The account's workspaces and the device's current one (workspaces D6); absent in older tests. */
  workspaces?: { list: Workspace[]; current: string; all?: boolean }
  showShortcuts: () => void
  /** Focus quick add on this screen; false when it has none. */
  focusQuickAdd: () => boolean
  /** The tasks of Today's Earlier group (page-rhythm D6); its two commands are offered while it is not empty. */
  earlier?: readonly string[]
  /** The account groups Today by part of the day (day-parts D4): the part commands are offered. */
  dayParts?: boolean
  /** The account's Time sectors switch (time-sectors D6): "Set time sector…" is offered while it is on. */
  timeSectors?: boolean
  /** Habits is on (habits-home D2): Go to Habits, New habit and Make it a habit are offered. */
  habits?: boolean
  /** People is on: Go to People is offered. */
  people?: boolean
  /** Daily notes is on (daily-notes D5): Open today's note is offered. */
  dailyNotes?: boolean
  /** The selected task's slot command on Today with a limit (today-closed-list D3). */
  slot?: SlotState
  /** The selected task's today's-focus command (fewer-destinations D5). */
  todayFocus?: FocusMenuState
  /** Today's missed blocks (replan-the-day D4): "Re-plan the rest of the day" is offered while there are any. */
  missedBlocks?: number
  /** The undo and redo this device can do (multi-step undo/redo, #1488): the Undo/Redo commands when each is possible. */
  history?: History
  /** The current workspace's feature switches (workspace-feature-switches D4); absent reads as every feature on. */
  features?: (id: FeatureId | null | undefined) => boolean
  /** Where sharing is offered (sharing-switch D3); absent reads as everywhere. */
  sharing?: Sharing
}

interface Command {
  id: string
  label: string
  icon?: IconName
  shortcut?: string
  /** Extra words that find the command ("todo", "done"). */
  keywords?: string
  /** The menu item this command stands for (guard test), when it comes from a menu. */
  menuLabel?: string
  run: () => unknown
}

/** Go to start view (start-view-key-next-date D2): opened as a launch and the Tasks space open it. */
const goStart = (): Command => ({ id: 'go:start', label: t('Go to start view'), icon: 'house', shortcut: keysOf('go.start'), keywords: 'start home launch default view', run: () => openStartView() })

// The "Go to" commands; their shortcut column is the registry's `go.*` rows (keyboard-shortcuts "Registry drives the guide and the palette").
type RouteCommand = { label: string; route: Route; icon: IconName; shortcut?: string; keywords?: string }
const ROUTES: RouteCommand[] = translatedList<RouteCommand, 'label'>([
  { label: msg('Go to Inbox'), route: { view: 'inbox' }, icon: 'inbox', shortcut: keysOf('go.inbox') },
  { label: msg('Go to Today'), route: { view: 'today' }, icon: 'calendar-check', shortcut: keysOf('go.today') },
  { label: msg('Go to Upcoming'), route: { view: 'upcoming' }, icon: 'calendar-days', shortcut: keysOf('go.upcoming') },
  { label: msg('Go to Anytime'), route: { view: 'anytime' }, icon: 'coffee', shortcut: keysOf('go.anytime') },
  // The list once called Next (fewer-destinations D1): Anytime's First task per project.
  { label: msg('Go to next actions'), route: { view: 'anytime', first: true }, icon: 'arrow-right', keywords: 'next actions first task per project contexts open loops' },
  { label: msg('Go to Someday'), route: { view: 'someday' }, icon: 'archive', shortcut: keysOf('go.someday') },
  { label: msg('Go to Assigned to me'), route: { view: 'assigned' }, icon: 'user-check', shortcut: keysOf('go.assigned') },
  { label: msg('Go to Calendar (Day)'), route: { view: 'day' }, icon: 'clock', shortcut: keysOf('go.day'), keywords: 'day calendar' },
  { label: msg('Go to Calendar (Week)'), route: { view: 'week' }, icon: 'calendar-range', shortcut: keysOf('go.week'), keywords: 'week calendar' },
  { label: msg('Go to Calendar (Quarter)'), route: { view: 'quarter' }, icon: 'calendar-range', shortcut: keysOf('go.quarter'), keywords: 'quarter three months overview calendar' },
  { label: msg('Go to Calendar (Plan)'), route: { view: 'plan' }, icon: 'calendar-range', shortcut: keysOf('go.plan'), keywords: 'plan next two weeks capacity calendar' },
  { label: msg('Go to Completed'), route: { view: 'completed' }, icon: 'circle-check-big', shortcut: keysOf('go.completed') },
  { label: msg('Go to Projects'), route: { view: 'projects' }, icon: 'folder', shortcut: keysOf('go.projects'), keywords: 'all projects archived tree' },
  { label: msg('Go to Labels'), route: { view: 'labels' }, icon: 'tag', shortcut: keysOf('go.labels') },
  { label: msg('New view'), route: { view: 'filter' }, icon: 'filter', shortcut: keysOf('go.filter'), keywords: 'filter query' },
  { label: msg('Go to Views'), route: { view: 'views' }, icon: 'rows-3', shortcut: keysOf('go.views'), keywords: 'filters saved views dashboards waiting someday assigned' },
  { label: msg('Go to Trash'), route: { view: 'trash' }, icon: 'trash-2', shortcut: keysOf('go.trash') },
  // Saved locations (task-locations D7): a command without a default key.
  { label: msg('Go to Locations'), route: { view: 'places' }, icon: 'map-pin', keywords: 'places map addresses' },
  { label: msg('Go to Nearby'), route: { view: 'nearby' }, icon: 'locate-fixed', keywords: 'near here around position errands distance' },
  { label: msg('Go to Routines'), route: { view: 'rules' }, icon: 'zap', keywords: 'rules automations automation triggers' },
  { label: msg('New routine'), route: { view: 'rules', create: true }, icon: 'zap', keywords: 'rule automation create' },
  { label: msg('Go to Updates'), route: { view: 'feed' }, icon: 'newspaper', shortcut: keysOf('go.feed'), keywords: 'activity feed changes' },
  { label: msg('Go to Assistant'), route: { view: 'ask' }, icon: 'message-circle', shortcut: keysOf('go.ask') },
  { label: msg('Open Help'), route: { view: 'help' }, icon: 'list', shortcut: keysOf('go.help') },
  { label: msg('Go to Review'), route: { view: 'review' }, icon: 'clipboard-check', shortcut: keysOf('go.review'), keywords: 'weekly review' },
  { label: msg('Close the day'), route: { view: 'review', step: 'close' }, icon: 'moon', shortcut: keysOf('go.close'), keywords: 'end of day evening tomorrow carry over' },
  { label: msg('Go to Waiting'), route: { view: 'waiting' }, icon: 'hourglass', shortcut: keysOf('go.waiting'), keywords: 'waiting for delegated blocked open loops' },
  { label: msg('Go to Focus'), route: { view: 'focus' }, icon: 'clock', shortcut: keysOf('go.focus'), keywords: 'focus timer pomodoro flowtime countdown session' },
  // Notes (notes-overview D5); New note is a command (capture-to-note D2).
  { label: msg('Go to Notes'), route: { view: 'notes' }, icon: 'notebook-pen', shortcut: keysOf('go.notes'), keywords: 'notes notebook memo standalone' },
  { label: msg('Resurface'), route: { view: 'notes', resurface: true }, icon: 'history', shortcut: keysOf('go.resurface'), keywords: 'resurface notes review older remember bring back' },
  { label: msg('Go to Statistics'), route: { view: 'stats' }, icon: 'chart-column', shortcut: keysOf('go.stats'), keywords: 'stats productivity completed' },
  { label: msg('Import data'), route: { view: 'import' }, icon: 'upload', shortcut: keysOf('go.import') },
  { label: msg('Go to Settings'), route: { view: 'settings' }, icon: 'settings', shortcut: keysOf('go.settings') },
], 'label')

/**
 * Palette commands that belong to a workspace feature beyond its Go to commands,
 * which follow their route (workspace-feature-switches D4). A command not listed
 * here and not on a gated route is always offered.
 */
export const COMMAND_FEATURES: Readonly<Record<string, FeatureId>> = {
  'go:daily-note': 'notes', 'new:note': 'notes', 'new:voice-note': 'notes',
  'new:frame': 'calendar', 'new:slot': 'calendar', 'replan:day': 'calendar',
  'go:habits': 'habits', 'habit:new': 'habits',
  'task:focus': 'focus',
  'routine:run': 'routines', 'routine:describe': 'routines', 'routine:describe-setup': 'routines', 'note:run-routine': 'routines',
  'task:location': 'locations',
}

/** Habits and People, each while it is on. */
function ownPageCommands(ctx: PaletteContext): Command[] {
  return [
    ...(ctx.habits ? [
      { id: 'go:habits', label: t('Go to Habits'), icon: 'leaf' as const, shortcut: keysOf('go.habits'), keywords: 'habits streak routine daily tracker', run: () => navigate({ view: 'habits' }) },
      { id: 'habit:new', label: t('New habit'), icon: 'leaf' as const, keywords: 'habit create start tracker daily', run: () => openHabitForm() },
    ] : []),
    ...(ctx.people ? [{ id: 'go:people', label: t('Go to People'), icon: 'users' as const, shortcut: keysOf('go.people'), keywords: 'people person contacts friends family birthdays', run: () => navigate({ view: 'people' }) }] : []),
  ]
}

/** New note from anywhere (capture-to-note D2), and today's daily note where daily notes are on. */
function noteCommands(ctx: PaletteContext): Command[] {
  return [
    { id: 'new:note', label: t('New note'), icon: 'notebook-pen', keywords: 'note create add write memo', run: () => openNoteComposer() },
    ...(canRecord() ? [{ id: 'new:voice-note', label: t('New voice note'), icon: 'mic' as const, keywords: 'voice record audio memo speak', run: () => openVoiceNote() }] : []),
    ...(ctx.dailyNotes ? [
      { id: 'go:daily-note', label: t('Open today\'s note'), icon: 'notebook-pen' as const, shortcut: keysOf('go.dailyNote'), keywords: 'daily note journal today diary', run: () => navigate({ view: 'notes', day: logicalToday() }) },
    ] : []),
  ]
}

const prompt = (title: string, label: string, initial: string, onSubmit: (v: string) => unknown): Step => ({ kind: 'prompt', title, label, initial, onSubmit })

/**
 * Take a slot / Give back the slot (today-closed-list D3) and Add to / Remove from today’s
 * focus (fewer-destinations D5), as `f` and the task menus do: personal, so also for a viewer's task.
 */
function todayCommands(ctx: PaletteContext, tk: Task, title: string): Command[] {
  const out: Command[] = []
  if (ctx.slot === 'waiting') out.push({ id: 'task:take-slot', label: t('Take a slot for {title}', { title }), icon: 'arrow-up', keywords: 'today limit slot waiting', run: () => runTakeSlot(tk.id) })
  if (ctx.todayFocus) {
    const remove = ctx.todayFocus === 'remove'
    out.push({ id: 'task:today-focus', label: remove ? t('Remove {title} from today’s focus', { title }) : t('Add {title} to today’s focus', { title }), icon: remove ? 'x' : 'sun',
      shortcut: ctx.route.view === 'today' ? keysOf('today.focus') : undefined, keywords: 'today focus three tasks bento pin', run: () => runFocusPress(tk.id) })
  }
  if (ctx.slot === 'taken') out.push({ id: 'task:give-back-slot', label: t('Give back the slot of {title}', { title }), icon: 'undo-2', keywords: 'today limit slot', run: () => runGiveBackSlot(tk.id) })
  return out
}

/** "Needs a next action" or "Doesn’t need a next action" for a project (loop-next-structure D3): owner and admins, in every mode. */
function nextActionCommand(row: Project): Command {
  const name = row.name
  const noNext = !!row.no_next_action
  return {
    id: noNext ? 'project:needs-next-action' : 'project:no-next-action', icon: 'arrow-right',
    label: noNext ? t('Project “{name}”: Needs a next action', { name }) : t('Project “{name}”: Doesn’t need a next action', { name }),
    // The menu's check item keeps one label whatever its state; the palette's label says what choosing it does.
    menuLabel: t('Needs a next action'), keywords: 'next action stalled place optional mute', run: () => setNoNextAction(row, !noNext),
  }
}

/** Reschedule… for Earlier as a palette picker: the bulk Date choices except "Pick a date". */
function rescheduleEarlierStep(ids: readonly string[]): Step {
  type Choice = { id: 'today' | 'tomorrow' | 'next-week'; label: string }
  const source: Choice[] = [{ id: 'today', label: t('Today') }, { id: 'tomorrow', label: t('Tomorrow') }, { id: 'next-week', label: t('Next week') }]
  return { kind: 'picker', picker: {
    title: t('Reschedule earlier tasks…'), placeholder: t('Pick a date…'), source,
    getKey: (c: Choice) => c.id, getLabel: (c: Choice) => c.label,
    onPick: (c: Choice) => { void runGroupDue(ids, c.id) },
  } }
}

/**
 * Set time sector… (time-sectors D6): This week to Next quarter, then None, as one
 * batch with one Undo; repeating tasks keep their date and the toast counts them.
 */
export function sectorStep(ids: readonly string[], today: string): Step {
  type Choice = { id: string; label: string; detail?: string }
  const source: Choice[] = [
    ...sectorChoices(today).map((c) => ({ id: c.sector, label: c.name, detail: c.detail })),
    { id: '', label: t('No time sector') },
  ]
  return { kind: 'picker', picker: {
    title: t('Set time sector…'), placeholder: t('Pick a time sector…'), source,
    getKey: (c: Choice) => c.id || 'none', getLabel: (c: Choice) => c.label, getSecondary: (c: Choice) => c.detail ?? '',
    onPick: (c: Choice) => { void runSector(ids, c.id, c.label) },
  } }
}

/** Plans the tasks for a sector with an Undo toast that says how many repeating tasks it skipped. */
export async function runSector(ids: readonly string[], sector: string, name: string): Promise<void> {
  try {
    const r = await sectorUndoable(ids, sector, name)
    const skipped = r.skipped ? t('{n, plural, one {# repeating task skipped} other {# repeating tasks skipped}}', { n: r.skipped }) : ''
    if (r.entry) showUndoToast(skipped ? `${r.label}. ${skipped}` : r.label, r.entry.id)
    else if (skipped) showUndoToast(skipped, null)
  } catch (err) {
    reportActionError(err)
  }
}

/** Commands from an object menu: every enabled item, run as the menu runs it. */
function fromMenu(prefix: string, groups: ActionGroup[], idPrefix: string): Command[] {
  // A step (the icon grid, the colour swatches) runs here as its Combobox form; one without it is not listed.
  // A submenu's items are listed in its place.
  return flatItems(groups).filter((i) => !i.disabled && (i.kind !== 'step' || i.step.palette)).map((i): Command => ({
    id: `${idPrefix}:${i.id}`, label: t('{object}: {action}', { object: prefix, action: i.label.replace(/…$/, '') }), icon: i.icon, shortcut: i.shortcut, menuLabel: i.kind === 'action' || i.kind === 'check' ? i.label : withEllipsis(i.label),
    run: () => (i.kind === 'picker' ? { kind: 'picker', picker: i.picker } as Step
      : i.kind === 'step' ? { kind: 'picker', picker: i.step.palette! } as Step
        : i.kind === 'confirm' ? { kind: 'confirm', confirm: i.confirm } as Step : i.onSelect()),
  }))
}

/** Show connections of an open item (notes-graph D3); `title` names a task or project, a note is the open one. */
function connectionsCommand(kind: 'task' | 'project' | 'note', id: string, title: string | null): Command {
  return { id: `${kind}:connections`, label: title ? t('Show connections of {title}', { title }) : t('Show connections'), icon: 'waypoints',
    keywords: 'connections graph links linked references map', run: () => openConnections(kind, id) }
}

/** Every command available in this context, in registry order. */
/** "Switch to All workspaces" (all-workspaces D8): with two or more workspaces, while not in it; no key. */
function allWorkspacesCommand(ctx: PaletteContext): Command[] {
  if ((ctx.workspaces?.list.length ?? 0) < 2 || ctx.workspaces?.all) return []
  return [{ id: 'workspace:switch:all', label: t('Switch to All workspaces'), icon: 'layers', keywords: 'workspace all combined every', run: () => switchWorkspace(ALL_WORKSPACES, ctx.route, true) }]
}

export function commands(ctx: PaletteContext): Command[] {
  const out: Command[] = []
  // A feature the current workspace has off offers none of its commands (workspace-feature-switches D4).
  const on = ctx.features ?? (() => true)
  // With tasks ticked, the task commands act on the selection (bulk-edit 6.3).
  const ticked = ctx.list?.ticked?.() ?? []
  if (ticked.length > 0 && ctx.list) {
    const list = ctx.list
    const n = t('{n, plural, one {# task} other {# tasks}}', { n: ticked.length })
    out.push(
      { id: 'sel:complete', label: t('Complete {tasks}', { tasks: n }), icon: 'check', shortcut: keysOf('list.complete'), run: () => runBulk(ticked, { kind: 'complete' }) },
      ...([1, 2, 3, 4] as const).map((p): Command => ({ id: `sel:p${p}`, label: isNoPriority(p) ? t('Remove the priority of {title}', { title: n }) : t('Set priority {p} on {tasks}', { p: customPriorityName(p) || p, tasks: n }), keywords: `p${p} priority ${p}${p === 4 ? ' none clear' : ''}`, icon: 'flag', shortcut: String(p), run: () => runBulk(ticked, { kind: 'priority', priority: p }) })),
      { id: 'sel:today', label: t('Reschedule {tasks} to today', { tasks: n }), icon: 'calendar-check', run: () => runBulk(ticked, { kind: 'due', pick: 'today' }) },
      { id: 'sel:tomorrow', label: t('Reschedule {tasks} to tomorrow', { tasks: n }), icon: 'calendar-days', run: () => runBulk(ticked, { kind: 'due', pick: 'tomorrow' }) },
      { id: 'sel:next-week', label: t('Reschedule {tasks} to next week', { tasks: n }), icon: 'calendar-range', run: () => runBulk(ticked, { kind: 'due', pick: 'next-week' }) },
      { id: 'sel:no-date', label: t('Remove the date from {tasks}', { tasks: n }), icon: 'x', run: () => runBulk(ticked, { kind: 'due', pick: null }) },
      ...(ctx.timeSectors ? [{ id: 'sel:sector', label: t('Set time sector for {tasks}…', { tasks: n }), icon: 'calendar-range' as const, keywords: 'sector this week next week month quarter plan', run: () => sectorStep(ticked, ctx.today) }] : []),
      ...(list.openActions ? [
        { id: 'sel:labels', label: t('Labels for {tasks}', { tasks: n }), icon: 'tag' as const, shortcut: keysOf('list.labels'), run: () => list.openActions!('labels') },
        { id: 'sel:move', label: t('Move {tasks} to a project', { tasks: n }), icon: 'folder-input' as const, run: () => list.openActions!('move') },
        ...(ctx.sharing?.anywhere ?? true ? [{ id: 'sel:assign', label: t('Assign {tasks}', { tasks: n }), icon: 'user-check' as const, shortcut: keysOf('list.assign'), run: () => list.openActions!('assign') }] : []),
      ] : []),
      { id: 'sel:trash', label: t('Move {tasks} to the Trash', { tasks: n }), icon: 'trash-2', shortcut: keysOf('list.delete'), run: () => runBulk(ticked, { kind: 'trash' }) },
    )
  }
  const tk = ticked.length > 0 ? undefined : ctx.task
  const writable = !!tk && !!ctx.list && !ctx.list.readOnly(tk)
  if (tk && ctx.list) {
    const title = `“${tk.title || t('Untitled')}”`
    const list = ctx.list
    out.push({ id: 'task:open', label: t('Open {title}', { title }), icon: 'chevron-right', shortcut: keysOf('list.open'), run: () => list.open(tk.id) })
    // Show connections (notes-graph D3): while the task links with something.
    if (connectedNow('task', tk.id)) out.push(connectionsCommand('task', tk.id, title))
    // Version history (task-panel-timeline D4): the task opens with the dialog over it, for viewers too.
    out.push({ id: 'task:history', label: t('Version history of {title}', { title }), icon: 'history', keywords: 'history versions restore undo changes', run: () => openTaskDialog(tk.id, 'history') })
    out.push(...todayCommands(ctx, tk, title))
    if (writable) {
      out.push(
        { id: 'task:complete', label: tk.completed_at ? t('Reopen {title}', { title }) : t('Complete {title}', { title }), icon: 'check', shortcut: keysOf('list.complete'), keywords: 'done finish', run: () => list.toggleComplete(tk.id, !tk.completed_at) },
        ...([1, 2, 3, 4] as const).map((p): Command => ({ id: `task:p${p}`, label: isNoPriority(p) ? t('Remove the priority of {title}', { title }) : t('Set priority {p} on {title}', { p: customPriorityName(p) || p, title }), keywords: `p${p} priority ${p}${p === 4 ? ' none clear' : ''}`, icon: 'flag', shortcut: String(p), run: () => priorityUndoable(tk.id, p) })),
        { id: 'task:estimate', label: t('Edit the estimate of {title}', { title }), icon: 'clock', shortcut: keysOf('list.estimate'), run: () => { estimateFocus.request(tk.id); list.open(tk.id) } },
        { id: 'task:deadline', label: t('Set the deadline of {title}', { title }), icon: 'hourglass', shortcut: keysOf('list.deadline'), run: () => { deadlineFocus.request(tk.id); list.open(tk.id) } },
        { id: 'task:blocked-by', label: t('Choose what {title} waits for', { title }), icon: 'lock', shortcut: keysOf('list.blocked-by'), keywords: 'blocked by depends dependency', run: () => { blockedByFocus.request(tk.id); list.open(tk.id) } },
        { id: 'task:location', label: t('Set the location of {title}', { title }), icon: 'map-pin', keywords: 'place address map where', run: () => { locationFocus.request(tk.id); list.open(tk.id) } },
        { id: 'task:defer', label: t('Defer {title}', { title }), icon: 'calendar-days', shortcut: keysOf('list.defer'), keywords: 'start later', run: () => { deferFocus.request(tk.id); list.open(tk.id) } },
        tk.start === 'someday'
          ? { id: 'task:unpark', label: t('Bring back {title} from Someday', { title }), icon: 'archive', shortcut: keysOf('list.park'), run: () => unparkWithUndo(tk.id) }
          : { id: 'task:park', label: t('Park {title} in Someday', { title }), icon: 'archive', shortcut: keysOf('list.park'), run: () => parkWithUndo(tk.id) },
        { id: 'task:evening', label: tk.evening ? t('Remove {title} from This Evening', { title }) : t('Mark {title} for This Evening', { title }), icon: 'moon', shortcut: keysOf('list.evening'), run: () => eveningUndoable(tk.id, !tk.evening) },
        // Day parts (day-parts D4): the parts the task is not in, while the account uses them.
        ...(ctx.dayParts ? ([...DAY_PARTS, null] as const).filter((part) => dayPartOf(tk) !== part).map((part): Command => ({
          id: `task:part:${part ?? 'none'}`, label: part ? t('Move {title} to {part}', { title, part: dayPartName(part) }) : t('Move {title} to Any time', { title }),
          icon: part === 'evening' ? 'moon' : 'sun', keywords: 'day part morning afternoon evening', run: () => dayPartUndoable([tk.id], part).then(() => {}),
        })) : []),
        ...(ctx.timeSectors && !tk.recurrence ? [{ id: 'task:sector', label: t('Set time sector for {title}…', { title }), icon: 'calendar-range' as const, keywords: 'sector this week next week month quarter plan', run: () => sectorStep([tk.id], ctx.today) }] : []),
        { id: 'task:schedule', label: t('Schedule {title} in the Day view', { title }), icon: 'clock', shortcut: keysOf('list.schedule'), run: () => placeInDay(tk, ctx.today) },
      )
      // A task without a project moves to another workspace's Inbox (workspaces "Move an Inbox task").
      if (!tk.project_id && !tk.parent_id) {
        for (const w of (ctx.workspaces?.list ?? []).filter((x) => x.id !== ctx.workspaces?.current)) {
          out.push({ id: `task:workspace:${w.id}`, label: t('Move {title} to workspace {name}', { title, name: workspaceLabel(w.name, w.default) }), icon: 'layers',
            keywords: 'workspace', run: () => moveWithUndo(tk.id, null, workspaceLabel(w.name, w.default), w.id).then(() => {}) })
        }
      }
      if (list.openLabels) { const open = list.openLabels; out.push({ id: 'task:labels', label: t('Add labels to {title}', { title }), icon: 'tag', shortcut: keysOf('list.labels'), run: () => open(tk.id) }) }
      if (list.openAssignee && (ctx.sharing?.inProject(tk.project_id) ?? true)) { const open = list.openAssignee; out.push({ id: 'task:assign', label: t('Assign {title}', { title }), icon: 'user-check', shortcut: keysOf('list.assign'), run: () => open(tk.id) }) }
      if (tk.recurrence) {
        out.push(
          { id: 'task:skip', label: t('Skip this occurrence of {title}', { title }), icon: 'repeat', shortcut: keysOf('list.skip'), run: () => skipOccurrence(tk.id) },
          { id: 'task:detach', label: t('This occurrence only: {title}', { title }), icon: 'repeat', shortcut: keysOf('list.detach'), run: () => detachOccurrence(tk.id) },
        )
      }
      // Start focus (focus-everywhere D2): the same as the Actions menu's item.
      if (!tk.completed_at && !tk.deleted_at) out.push({ id: 'task:focus', label: t('Start focus on {title}', { title }), icon: 'clock', keywords: 'focus timer pomodoro session start', run: () => startFocusOn(tk.id) })
      out.push({ id: 'task:trash', label: t('Move {title} to the Trash', { title }), icon: 'trash-2', shortcut: keysOf('list.delete'), keywords: 'delete remove', run: () => deleteWithUndo(tk.id) })
    }
  }

  if (ctx.project) {
    const p = ctx.project
    const name = p.row.name
    out.push(...fromMenu(t('Project “{name}”', { name }), projectMenuGroups(p.row, p, {
      rename: () => prompt(t('Rename project'), t('Project name'), name, (v) => renameProject(p.row, v)),
      pin: () => setFavourite('project', p.row.id, !p.pinned),
    }), 'project'))
    if (p.role !== 'viewer') {
      out.push(...HUES.map((h): Command => ({ id: `project:colour:${h.name}`, label: t('Project “{name}”: Colour {colour}', { name, colour: hueName(h.name) }), icon: 'palette', menuLabel: t('Colour {name}', { name: hueName(h.name) }), run: () => setProjectColour(p.row, h.hex) })))
    }
    // Set project flow (project-flow-modes D7): in every mode, for the owner and admins.
    if (p.role === 'owner' || p.role === 'admin') {
      out.push({ id: 'project:flow', icon: 'list-ordered', label: t('Project “{name}”: Set project flow…', { name }), menuLabel: t('Flow'),
        keywords: 'flow sequential parallel area steps', run: () => ({ kind: 'picker', picker: projectFlowPicker(p.row) }) as Step })
    }
    // Review every… (personal) and maintenance (owner and admins), project-review-cadence D6: in every mode.
    if (p.role !== 'viewer') {
      out.push({ id: 'project:review-every', icon: 'calendar-sync', label: t('Project “{name}”: Review every…', { name }), menuLabel: t('Review every'),
        keywords: 'review interval weekly monthly quarterly paused cadence', run: () => ({ kind: 'picker', picker: reviewEveryPicker(p.row.id, p.reviewEvery) }) as Step })
    }
    if (p.role === 'owner' || p.role === 'admin') {
      const on = inMaintenance(p.row)
      out.push({ id: on ? 'project:maintenance-end' : 'project:maintenance-start', icon: 'wrench',
        label: on ? t('Project “{name}”: End maintenance', { name }) : t('Project “{name}”: Put in maintenance', { name }),
        menuLabel: on ? t('End maintenance') : t('Put in maintenance'), keywords: 'maintenance low burn status health mute', run: () => setMaintenance(p.row, !on) })
    }
    if (p.role === 'owner' || p.role === 'admin') out.push(nextActionCommand(p.row))
    // Keep away from AI assistants (agent-planning-fields D9): owner and admins.
    if (p.role === 'owner' || p.role === 'admin') {
      const keep = !p.keptAway
      out.push({
        id: keep ? 'project:agents-keep-away' : 'project:agents-allow', icon: keep ? 'eye-off' : 'eye',
        label: keep ? t('Project “{name}”: Keep away from AI assistants', { name }) : t('Project “{name}”: Allow AI assistants', { name }),
        keywords: 'assistant mcp agent ai privacy',
        run: () => ({ kind: 'confirm', confirm: {
          title: keep ? t('Keep “{project}” away from AI assistants?', { project: name }) : t('Allow AI assistants in “{project}”?', { project: name }),
          body: keep ? t('No member’s assistant will see this project, its sub-projects or their tasks, and assistants cannot change them. The app, sync and calendar apps are not affected.')
            : t('Every member’s assistants can see and, where allowed, change this project again.'),
          confirmLabel: keep ? t('Keep away') : t('Allow'), tone: 'default',
          onConfirm: () => setProjectAgentAccess(p.row.id, keep),
        } }) as Step,
      })
    }
  }
  if (ctx.project && connectedNow('project', ctx.project.row.id)) out.push(connectionsCommand('project', ctx.project.row.id, `“${ctx.project.row.name}”`))
  if (ctx.view) {
    const v = ctx.view
    out.push(...fromMenu(t('View “{name}”', { name: v.row.name }), viewMenuGroups(v.row, v.peers, v.isStart, {
      rename: () => prompt(t('Rename view'), t('View name'), v.row.name, (n) => updateView(v.row.id, { name: n })),
      move: (d) => reorderView(v.row.id, d),
      pin: (pinned) => setFavourite('view', v.row.id, pinned),
      startView: () => setStartView(`view:${v.row.id}`),
      remove: () => deleteView(v.row.id).then(() => navigate({ view: 'views' })),
    }), 'view'))
  }
  if (ctx.label) {
    const l = ctx.label
    out.push(...fromMenu(t('Label “{name}”', { name: l.row.name }), labelMenuGroups(l.row, l.labels, {
      rename: () => prompt(t('Rename label'), t('Label name'), l.row.name, (n) => updateLabel(l.row.id, { name: n })),
      move: (to) => reorderLabel(l.row.id, to),
      pin: { checked: !!l.pinned, toggle: () => setFavourite('label', l.row.id, !l.pinned) },
    }), 'label'))
  }
  if (ctx.note) {
    const n = ctx.note
    out.push({ id: n.pinned ? 'note:unpin' : 'note:pin', label: n.pinned ? t('Unpin note') : t('Pin note'), icon: n.pinned ? 'pin-off' : 'pin',
      keywords: 'pin favourite favorite sidebar notes', run: () => setFavourite('note', n.id, !n.pinned) })
    if (connectedNow('note', n.id)) out.push(connectionsCommand('note', n.id, null))
    // Run routine… on the open note (notes-in-routines): the manual routines that take a note.
    out.push({ id: 'note:run-routine', label: t('Run routine on this note…'), icon: 'zap', keywords: 'routine rule automation run now note',
      run: async () => (await import('./routineCommand')).runRoutineOnNoteStep(n.id) })
    out.push(...noteAssistantCommands(n.id)) // the assistant on the open note (notes-assistant D3)
  }
  if (ctx.section) {
    const s = ctx.section
    out.push(...fromMenu(t('Section “{name}”', { name: s.row.name }), sectionMenuGroups(s.row.name, s, {
      section: s.row,
      rename: () => prompt(t('Rename section'), t('Section name'), s.row.name, (n) => renameSection(s.row.id, n)),
      move: (d) => reorderSection(s.row.id, d),
      remove: () => withUndoToast(deleteSectionUndoable(s.row.id)), toTask: () => withUndoToast(sectionToTaskUndoable(s.row.id)), archive: s.row.project_id ? (on) => withUndoToast(archiveSectionUndoable(s.row.id, on)) : undefined,
    }), 'section'))
  }

  // Today's Earlier group (page-rhythm D6): the header's two actions, without keys.
  if (ctx.earlier && ctx.earlier.length > 0) {
    const ids = ctx.earlier
    out.push(
      { id: 'earlier:today', label: t('Move earlier tasks to today'), icon: 'calendar-check', keywords: 'earlier overdue late reschedule', run: () => runGroupDue(ids, 'today') },
      { id: 'earlier:reschedule', label: t('Reschedule earlier tasks…'), icon: 'calendar-days', keywords: 'earlier overdue late tomorrow next week', run: () => rescheduleEarlierStep(ids) },
    )
  }

  // Re-plan the rest of the day (replan-the-day D4): no key; in place on Day and Week, else on the Day view.
  if (ctx.missedBlocks && ctx.missedBlocks > 0) {
    out.push({ id: 'replan:day', label: t('Re-plan the rest of the day'), icon: 'calendar-clock', keywords: 'replan reschedule behind missed blocks time blocking afternoon',
      run: () => openReplan(ctx.route.view === 'day' || ctx.route.view === 'week') })
  }

  if (ctx.route.view === 'filter' && ctx.filterQuery) {
    const q = ctx.filterQuery
    out.push({ id: 'filter:save', label: t('Save as view'), icon: 'filter', shortcut: keysOf('filter.save'), run: () => prompt(t('Save view'), t('View name'), '', async (name) => {
      const id = await createView({ name, query: q })
      navigate({ view: 'view', id })
    }) })
  }

  out.push(
    { id: 'new:task', label: t('Quick add a task'), icon: 'plus', shortcut: keysOf('list.quick-add'), keywords: 'new task add create', run: () => { if (!ctx.focusQuickAdd()) navigate({ view: 'inbox' }) } },
    { id: 'new:project', label: t('New project'), icon: 'plus', keywords: 'add create', run: () => prompt(t('New project'), t('Project name'), '', async (name) => navigate({ view: 'project', id: await createProject({ name }) })) },
    { id: 'new:from-template', label: t('New project from a template'), icon: 'copy', keywords: t('template library add create'), run: () => requestTemplateDialog() },
    { id: 'new:label', label: t('New label'), icon: 'tag', keywords: 'add create', run: () => prompt(t('New label'), t('Label name'), '', async (name) => navigate({ view: 'label', id: await createLabel({ name }) })) },
    { id: 'new:dashboard', label: t('New dashboard'), icon: 'table', keywords: 'add create', run: () => prompt(t('New dashboard'), t('Dashboard name'), '', async (name) => navigate({ view: 'view', id: await createView({ name, kind: 'dashboard' }) })) },
    // Frames (calendar-frames D5): the form of the Frames dialog; no default key.
    { id: 'new:frame', label: t('New frame'), icon: 'rows-2', keywords: 'frame calendar time block window deep work focus add create', run: () => requestFrames({ mode: 'new' }) },
    // Slots (calendar-slots "Create slots"): today at the next free quarter hour; no default key.
    // Routines (routines-engine "Run a routine from the palette"): the open task goes along.
    { id: 'routine:run', label: t('Run routine…'), icon: 'zap', keywords: 'routine rule automation run now', run: async () => (await import('./routineCommand')).runRoutineStep(ctx.task) },
    { id: 'new:slot', label: t('New slot'), icon: 'layers', keywords: 'slot calendar batch small tasks admin errands checklist add create', run: () => act(newSlotNow()) },
    ...ROUTES.filter((r) => on(ROUTE_FEATURES[r.route.view]) && (r.route.view !== 'assigned' || (ctx.sharing?.anywhere ?? true))).map((r): Command => ({ id: `go:${r.route.view}${'step' in r.route && r.route.step ? `:${r.route.step}` : ''}`, label: r.label, icon: r.icon, shortcut: r.shortcut, keywords: r.keywords, run: () => navigate(r.route) })),
    ...(ctx.user ? visibleSections(ctx.user) : []).map((s): Command => ({ id: `go:settings:${s.id}`, label: t('Open Settings: {section}', { section: s.label }), icon: s.icon, run: () => navigate({ view: 'settings', section: s.id }) })),
    // Workspaces (workspaces D6): one switch command per other workspace and New workspace; no keys.
    ...(ctx.workspaces?.list ?? []).filter((w) => ctx.workspaces?.all || w.id !== ctx.workspaces?.current).map((w): Command => ({
      id: `workspace:switch:${w.id}`, label: t('Switch to workspace: {name}', { name: workspaceLabel(w.name, w.default) }), icon: 'layers', keywords: 'workspace',
      run: () => switchWorkspace(w.id, ctx.route, true),
    })),
    ...allWorkspacesCommand(ctx),
    { id: 'workspace:new', label: t('New workspace'), icon: 'plus', keywords: 'workspace add create', run: () => requestNewWorkspace() },
    // Away (away-periods D4): opens the dialog on Today, where its line and End now live.
    { id: 'away:set', label: t('Away…'), icon: 'plane', keywords: 'away holiday vacation ill sick pause skip repeating habits reminders',
      run: () => { if (ctx.route.view !== 'today') navigate({ view: 'today' }); requestAway() } },
    { id: 'app:sync', label: t('Sync now'), icon: 'rotate-ccw', run: () => syncNow() },
    // Undo and Redo (multi-step undo/redo, #1488): offered when the device has history, named for the step.
    ...(ctx.history?.undo ? [{ id: 'app:undo', label: ctx.history.undo.label ? t('Undo: {step}', { step: ctx.history.undo.label }) : t('Undo the last change'), icon: 'undo-2' as const, shortcut: keysOf('global.undo'), keywords: 'undo revert back mistake', run: () => undoToast(ctx.history!.undo!.id, { latest: true }) }] : []),
    ...(ctx.history?.redo ? [{ id: 'app:redo', label: ctx.history.redo.label ? t('Redo: {step}', { step: ctx.history.redo.label }) : t('Redo the change undone last'), icon: 'redo-2' as const, shortcut: keysOf('global.redo'), keywords: 'redo again forward repeat', run: () => redoToast(ctx.history!.redo!.id, { latest: true }) }] : []),
    { id: 'app:shortcuts', label: t('Keyboard shortcuts'), icon: 'list', shortcut: keysOf('global.help'), run: () => ctx.showShortcuts() },
    { id: 'app:sidebar-find', label: t('Find in the sidebar'), icon: 'search', shortcut: keysOf('go.find'), keywords: t('project label view'), run: () => sidebarFind.request('open') },
    { id: 'app:vim', label: ctx.vimEnabled ? t('Turn off Vim keybindings') : t('Turn on Vim keybindings'), icon: 'settings', run: () => setVimEnabled(!ctx.vimEnabled) },
    goStart(), ...noteCommands(ctx),
    ...ownPageCommands(ctx),
    // Today's closed list (today-closed-list D5, D6): no default keys.
    { id: 'today:log-win', label: t('Log a win'), icon: 'party-popper', keywords: 'done today completed logged win record unplanned',
      // After the box has closed, so the bar opens again in Add with "Log as done" on.
      run: () => { setTimeout(() => logWinRequest.request('palette'), 0) } },
    { id: 'today:limit', label: t('Limit Today…'), icon: 'list-checks', keywords: 'today limit slots closed list wip cap',
      run: () => navigate({ view: 'settings', section: 'today', anchor: 'today-limit' }) },
  )
  // Talk it into tasks (voice-ramble D1, talk-it-into-tasks): the assistant with the capture skill and the microphone; no default key.
  if (assistantStatus()?.available) {
    out.push({ id: 'assistant:ramble', label: t('Talk it into tasks'), icon: 'mic', keywords: 'voice speak talk ramble dictate brain dump photo whiteboard notes capture assistant',
      run: () => openAssistantWith({ skill: 'capture', listen: true }) })
  }
  // Describe it (routines-describe-it D1): offered when the person can make an assistant turn; otherwise a
  // search for "describe" says how to set the assistant up.
  const st = assistantStatus()
  const canDescribe = !!st && st.reason !== 'demo' && (st.mode === 'device' ? !!st.device?.consented_provider : st.available && st.consented)
  if (canDescribe) {
    out.push({ id: 'routine:describe', label: t('Describe a routine'), icon: 'message-circle', keywords: 'routine automation describe draft ai assistant sentence',
      run: () => navigate({ view: 'rules', describe: true }) })
  } else if (st && st.reason !== 'demo' && /describ/i.test(ctx.query)) {
    out.push({ id: 'routine:describe-setup', label: t('Set up the assistant to describe a routine'), icon: 'settings', keywords: 'routine describe draft ai assistant',
      run: () => navigate({ view: 'settings', section: 'ai', page: 'assistant' }) })
  }
  if (ctx.query.trim()) {
    const q = ctx.query.trim()
    out.push({ id: 'app:help-search', label: t('Search Help for “{query}”', { query: q }), icon: 'search', run: () => navigate({ view: 'help', q }) })
  }
  out.push(...turnOnCommands(on))
  return out.filter((c) => on(COMMAND_FEATURES[c.id]))
}

/** A feature the workspace has off is still found by name (simple-core, #2746): Turn on opens its switch. */
function turnOnCommands(on: (id: FeatureId) => boolean): Command[] {
  return FEATURES.filter((id) => !on(id)).map((id) => ({
    id: `feature:on:${id}`, label: t('Turn on {feature}', { feature: featureName(id) }), icon: 'sliders-horizontal' as const,
    keywords: `${id} ${featureName(id)} feature enable add`, run: () => navigate({ view: 'settings', section: 'features', page: 'all' }),
  }))
}

/** Commands as palette entries. */
export function commandEntries(ctx: PaletteContext): Entry[] {
  return commands(ctx).filter((c) => c.id !== 'app:help-search').map(toEntry)
}

function toEntry(c: Command): Entry {
  return { kind: 'command', key: `cmd:${c.id}`, label: c.label, icon: c.icon, shortcut: c.shortcut, keywords: c.keywords, run: c.run }
}

/** "Search Help for …", listed after every match. */
export function trailingEntries(ctx: PaletteContext): Entry[] {
  return commands(ctx).filter((c) => c.id === 'app:help-search').map(toEntry)
}

/** Commands that act on the screen (selected task, current project, view, label or filter): listed first in an empty box. */
export function contextEntries(ctx: PaletteContext): Entry[] {
  return commandEntries(ctx).filter((e) => /^cmd:(sel|task|project|view|label|section|filter):/.test(e.key))
}

