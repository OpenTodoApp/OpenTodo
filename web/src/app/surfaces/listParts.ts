// The parts every native list's view is made of (native-today-android D1, native-lists-android
// D1): a row as the phone row draws it, the hold menu's actions with their `task` intents ready,
// a group as a section with its fold, and the words no part carries. The `today` and `list`
// views both build from these, so a row reads the same in every native list.
import { plannedMinutes } from '../../lib/timeBlocks'
import type { ShellListSection, ShellListSelect, ShellListWords, ShellRowAction, ShellRowFact, ShellRowView, ShellSwipeAction, ShellSwipeSide, ShellTaskIntent } from '../../generated/bridge'
import { dateOfPick } from '../../lib/bulk'
import type { ResolvedDateTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { EMPTY_SECTIONS, type ListGroup, type ListRow } from '../../lib/listGroups'
import { priorityName } from '../../lib/priority'
import type { Progress } from '../../lib/subtasks'
import type { Label, Membership, Project, RowProperty, Task } from '../../lib/types'
import { formatMinutes } from '../../lib/duration'
import { energyChipLabel, energyName, energyOf } from '../../lib/energy'
import { notesPreview } from '../../lib/notesPreview'
import { originText } from '../../lib/originText'
import type { RowLayout } from '../../lib/rowLayout'
import { spanOf } from '../../lib/span'
import { startWords } from '../../lib/startWords'
import { originOf, rowOrigin } from '../../lib/taskOrigin'
import { HUES, hueFor } from '../../ui'
import { factsOf, shownTitle } from '../../phone/rowModel'
import { groupFold, type FoldContext } from '../task-list/groupFold'
import { routePath } from '../router'
import { swipeName, type SwipeChoice } from '../swipeSettings'
import { canEditTask } from '../../lib/sharing'
import type { FlowView } from '../../lib/useFlow'

/** Rows a section sends at most; the rest are counted in `more` (native-today-android, risks: large Todays). */
export const SECTION_PAGE = 200

/** Sections a view sends at most (the contract's 60): a longer Upcoming ends there. */
export const SECTIONS_MAX = 60

/** What a row is drawn from: the list model's maps and the person's settings. */
export interface RowInput {
  today: string
  zone?: string
  dateTime?: ResolvedDateTime
  projectMap: ReadonlyMap<string, Project>
  labelMap: ReadonlyMap<string, Label>
  progress: ReadonlyMap<string, Progress>
  hidden?: readonly RowProperty[]
  /** The account shows deadlines as dates (deadline-dates). */
  deadlineDates?: boolean
  /** The account shows task titles in full (full-task-titles): rows carry `fullTitle`. */
  fullTitles?: boolean
  /** The rows carry no write (a project the person only views): open is their one action. */
  readOnly?: boolean
  memberships?: Map<string, Membership>
  swipes?: { left: readonly SwipeChoice[]; right: readonly SwipeChoice[] }
  /** The row names its project (not in a project's own list, a label's or the Inbox, as the phone list). */
  showProject?: boolean
  /** A project's list with Include sub-projects on (project-include-subprojects D2): rows of its sub-projects name theirs. */
  subProjectsOf?: string
  /** The label whose list this is: its rows leave its name out. */
  omitLabel?: string
  /** The list nests subtasks foldably (the list model's tree): a parent row carries its fold (native-lists-polish D2). */
  folds?: boolean
  /** The `list` view's route, which a row's Move up and Move down name (absent: Today). */
  route?: string
  /** The shell lists `row-details` (native-row-details): the rest of Show on rows, the layout and the notes. */
  details?: RowDetails
  /** Steps waiting in sequence (project-flow-modes D6): their rows are dimmed and say "After <step>", as the web row (#4049). */
  flow?: FlowView
}

/** What a shell that lists `row-details` gets beyond the phone row's facts (native-row-details D1). */
export interface RowDetails {
  /** The list's row layout: Detailed shows every fact and the notes. */
  layout: RowLayout
  /** The assignee's name as the web row says it ("You", a member's name), or null when the row shows none. */
  assignee: (task: Task) => string | null
  /** Whom of People the task is with, "Marta" or "Marta +1" (task-shows-its-people D3); absent while People is off. */
  people?: (task: Task) => string | null
}

/** The facts the web row shows and the phone row does not (native-row-details D1), each under Show on rows, in the web row's order. */
export function detailFacts(task: Task, input: RowInput, assignee: string | null, people: string | null = null): (ShellRowFact & { label?: string })[] {
  const hides = (p: RowProperty) => !!input.hidden?.includes(p)
  const done = !!task.completed_at
  const out: (ShellRowFact & { label?: string })[] = []
  const start = task.start ?? null
  const startText = done || !start || hides('start') || !input.dateTime ? null : startWords(start, task.start_time ?? null, spanOf(task), input.dateTime)
  if (startText) out.push({ kind: 'start', text: startText })
  if (plannedMinutes(task) && !hides('estimate')) {
    const minutes = formatMinutes(plannedMinutes(task)!)
    out.push({ kind: 'estimate', text: minutes, label: t('Estimate {minutes}', { minutes }) })
  }
  const energy = hides('energy') ? null : energyOf(task)
  if (energy) out.push({ kind: 'energy', text: energyName(energy), label: energyChipLabel(energy) })
  if (assignee && !hides('assignee')) out.push({ kind: 'assignee', text: assignee })
  if (people && !hides('assignee')) out.push({ kind: 'people', text: people, label: t('With {names}', { names: people }) })
  const origin = hides('origin') ? null : rowOrigin(originOf(task))
  if (origin) out.push({ kind: 'origin', text: originText(origin) })
  return out
}

/** The plain-text start of a Detailed row's notes (detailed-row-notes D1); none for notes this device cannot decrypt. */
export function rowNotes(task: Task, hidden: readonly RowProperty[] | undefined): string | undefined {
  if (hidden?.includes('notes') || task._e2ee?.raw?.description) return undefined
  return notesPreview(task.description) || undefined
}

/** What a section is drawn from: rows, folds, and which groups take a reorder. */
export interface SectionInput extends RowInput {
  /** The list's folds (groupFold), without the writes: the view reads them, the fold intent writes. */
  fold: Omit<FoldContext, 'onToggleSection' | 'toggleCollapsed'>
  reorderable: (group: ListGroup) => boolean
  /** The sections a row of another such section is dragged into (native-list-move); absent: none. */
  across?: (group: ListGroup) => boolean
  /** The sections where ticked rows are dragged together while the list selects (native-list-select); absent: none. */
  together?: (group: ListGroup) => boolean
  /** Earlier's Reschedule (Today, and Upcoming when it starts with Today). */
  earlierActions: boolean
  /** Done today's Log a win (Today). */
  logWin?: boolean
  /** A section's heading takes an add (a project's or the Inbox's sections, while the person can edit; native-lists-polish D4). */
  sectionAdd?: boolean
  /** A day's calendar events, while shown (Upcoming). */
  eventsFor?: (key: string) => readonly { title: string; when: string }[] | undefined
}

export const intent = (action: ShellTaskIntent['action'], ids: string[], extra: Partial<ShellTaskIntent> = {}): ShellTaskIntent => ({ action, ids, ...extra })

/** The phone menu's "Show calendar events" (today-agenda), for Today or Upcoming: offered while the option is (`shown` defined), as the web menu does. */
export function eventsItem(view: 'today' | 'upcoming', shown: boolean | undefined): ShellRowAction[] {
  if (shown === undefined) return []
  return [{ id: 'events', label: shown ? t('Hide calendar events') : t('Show calendar events'), icon: 'calendar-range', task: intent('events', [], { view, open: !shown }) }]
}

/** A project's or a label's colour as the light and the row's dot draw it. */
export const hueHex = (color: string | null | undefined): string | undefined => {
  if (!color) return undefined
  const name = hueFor(color)
  return HUES.find((h) => h.name === name)?.hex
}

/** Where a row stands, for the actions that depend on it (native-row-menu). */
export interface RowPlace {
  /** The day, for the quick dates. */
  today?: string
  /** Its section takes a reorder: Move up and Move down. */
  reorderable?: boolean
  /** The `list` view's route those name (absent: Today). */
  route?: string
}

/**
 * The hold menu's and the swipes' actions (native-today-android D3): `complete` swipes right,
 * `schedule` left. Today and Tomorrow, Move up and Move down where the section reorders, and
 * More actions, which opens the web row menu itself for everything else (native-row-menu).
 * At most 12, the contract's bound: Next week and No date are in Schedule…, Duplicate in More.
 */
export function rowActions(task: Task, place: RowPlace = {}): ShellRowAction[] {
  const id = task.id, done = !!task.completed_at
  const actions: ShellRowAction[] = [
    done
      ? { id: 'complete', label: t('Reopen'), icon: 'rotate-ccw', task: intent('reopen', [id]) }
      : { id: 'complete', label: t('Complete'), icon: 'check', task: intent('complete', [id]) },
  ]
  // The ellipsis says it opens more (#3492): Move to section, Day part and the rest of the web row menu.
  const more: ShellRowAction = { id: 'more', label: t('More actions…'), icon: 'more-horizontal', task: intent('row-menu', [id]) }
  if (done) return [...actions, more, { id: 'delete', label: t('Move to Trash'), icon: 'trash', destructive: true, task: intent('delete', [id]) }]
  const due = task.due?.date
  actions.push({ id: 'schedule', label: t('Schedule…'), icon: 'calendar-days', task: intent('sheet', [id], { sheet: 'date' }) })
  if (place.today) {
    const day = (pick: 'today' | 'tomorrow') => dateOfPick(pick, place.today!)
    if (due !== day('today')) actions.push({ id: 'today', label: t('Today'), icon: 'calendar-check', task: intent('reschedule', [id], { date: day('today') }) })
    if (due !== day('tomorrow')) actions.push({ id: 'tomorrow', label: t('Tomorrow'), icon: 'sunrise', task: intent('reschedule', [id], { date: day('tomorrow') }) })
  }
  for (const p of [1, 2, 3, 4] as const) {
    if (p !== task.priority) actions.push({ id: `priority:${p}`, label: priorityName(p), icon: 'flag', task: intent('priority', [id], { priority: p }) })
  }
  // The web row menu's Reorder (accessibility-aa D3): a step in the section, for whoever does not drag.
  if (place.reorderable) {
    const route = place.route !== undefined ? { route: place.route } : {}
    actions.push({ id: 'move-up', label: t('Move up'), icon: 'arrow-up', task: intent('move-up', [id], route) })
    actions.push({ id: 'move-down', label: t('Move down'), icon: 'arrow-down', task: intent('move-down', [id], route) })
  }
  // The row menu's project picker, over the list (native-lists-android D4).
  actions.push({ id: 'move', label: t('Move to project'), icon: 'folder-input', task: intent('sheet', [id], { sheet: 'move' }) })
  actions.push(more)
  actions.push({ id: 'delete', label: t('Move to Trash'), icon: 'trash', destructive: true, task: intent('delete', [id]) })
  return actions
}

/** The primary stays in its own slot even when the row cannot offer it. */
function swipeSide(choices: readonly SwipeChoice[], task: Task, menu: ShellRowAction[]): ShellSwipeSide {
  function action(id: SwipeChoice): ShellSwipeAction | undefined {
    switch (id) {
      case 'complete': case 'delete': case 'schedule': case 'move': {
        const a = menu.find(a => a.id === id)
        if (!a) return
        return { id, label: a.label, action: a.task.action, ...(a.task.sheet ? { sheet: a.task.sheet } : {}), ...(a.destructive ? { destructive: true } : {}) }
      }
      case 'today': case 'tomorrow': case 'next-week':
        return task.completed_at ? undefined : { id, label: swipeName(id), action: `swipe-${id}` }
      case 'duplicate':
        return { id, label: swipeName(id), action: 'duplicate' }
      default:
        return { id, label: swipeName(id), action: 'sheet', sheet: id }
    }
  }
  const primary = choices[0] && action(choices[0])
  const more = choices.slice(1).map(action).filter(a => a !== undefined)
  return { ...(primary ? { primary } : {}), more }
}

export function rowView(r: ListRow, input: RowInput, reorderable = false): ShellRowView {
  const task = r.task
  const project = task.project_id ? input.projectMap.get(task.project_id) : undefined
  const labels = (task.labels ?? []).map((id) => input.labelMap.get(id)).filter((l): l is Label => !!l)
  const color = hueHex(project?.color)
  const facts = factsOf(task, r.implied, {
    today: input.today, zone: input.zone, dateTime: input.dateTime, project: input.showProject === false && !(input.subProjectsOf && task.project_id !== input.subProjectsOf) ? undefined : project, progress: input.progress.get(task.id), labels, omitLabel: input.omitLabel, hidden: input.hidden, deadlineDates: input.deadlineDates, all: input.details?.layout === 'detailed',
  })
  const shellFacts: ShellRowFact[] = facts.map((f) => ({
    kind: f.id, text: f.text,
    ...(f.tone === 'danger' || f.tone === 'accent' ? { tone: f.tone } : {}),
    ...(f.id === 'project' && color ? { color } : {}),
  }))
  // A shell that lists `row-details` gets the rest of Show on rows after the phone row's facts, and the layout (native-row-details D1, D2).
  const details = input.details
  const extra = details ? detailFacts(task, input, details.assignee(task), details.people?.(task) ?? null) : []
  const detailed = details?.layout === 'detailed'
  const notes = detailed ? rowNotes(task, input.hidden) : undefined
  const priority = task.priority >= 1 && task.priority <= 4 ? task.priority : 4
  const title = shownTitle(task)
  // A step waiting in sequence (project-flow-modes D6): dimmed, "After <step>" its first fact, as the web row's marker (#4049).
  const waitsFor = task.completed_at ? null : input.flow?.waitsFor(task.id) ?? null
  if (waitsFor) shellFacts.unshift({ kind: 'waits', text: t('After {title}', { title: waitsFor }) })
  const a11y = [title, waitsFor ? t('Waits for the previous step: {title}', { title: waitsFor }) : '', ...facts.map((f) => f.label ?? f.text), ...extra.map((f) => f.label ?? f.text), priority < 4 ? priorityName(priority) : '', task.completed_at ? (task.skipped ? t("Won't do") : t('Completed')) : ''].filter(Boolean).join(', ')
  const editable = !input.readOnly && !r.contextual && (!input.memberships || canEditTask(task, input.memberships))
  const actions = editable ? rowActions(task, { today: input.today, reorderable: reorderable && !r.contextual, ...(input.route !== undefined ? { route: input.route } : {}) }) : []
  const swipes = editable && input.swipes
  return {
    id: task.id, title, done: !!task.completed_at, ...(task.completed_at && task.skipped ? { wontDo: true } : {}), ...(waitsFor ? { waiting: true } : {}), priority, facts: [...shellFacts, ...extra.map(({ kind, text }) => ({ kind, text }))], actions,
    ...(swipes ? { swipeLeft: swipeSide(swipes.left, task, actions), swipeRight: swipeSide(swipes.right, task, actions) } : {}),
    ...(detailed ? { detailed: true } : {}), ...(input.fullTitles ? { fullTitle: true } : {}), ...(notes ? { notes } : {}),
    route: routePath({ view: 'task', id: task.id }), a11y,
    ...(r.depth ? { depth: r.depth } : {}), ...(r.contextual ? { contextual: true } : {}),
    ...(input.folds && r.hasChildren ? { fold: { open: !r.collapsed, collapse: t('Collapse subtasks'), expand: t('Expand subtasks') } } : {}),
  }
}

/** Earlier's Reschedule, as the phone's pill offers it (phone-calm D5): Today first. */
function earlierActions(ids: string[], today: string): ShellRowAction[] {
  return [
    { id: 'today', label: t('Today'), icon: 'calendar-check', task: intent('reschedule', ids, { date: dateOfPick('today', today) }) },
    { id: 'tomorrow', label: t('Tomorrow'), icon: 'calendar-days', task: intent('reschedule', ids, { date: dateOfPick('tomorrow', today) }) },
    { id: 'next-week', label: t('Next week'), icon: 'calendar-range', task: intent('reschedule', ids, { date: dateOfPick('next-week', today) }) },
  ]
}

const noFoldWrites = { onToggleSection: () => {}, toggleCollapsed: () => {} }

/** A heading as the web heading reads (ListGroupHeader): its title, then its count in words. */
export const headingA11y = (title: string, count: number, counted = t('{n, plural, one {# open task} other {# open tasks}}', { n: count })): string => `${title}, ${counted}`

export function sectionOf(g: ListGroup, input: SectionInput): ShellListSection {
  const reorderable = !input.readOnly && input.reorderable(g)
  const rows = g.rows.slice(0, SECTION_PAGE).map((r) => rowView(r, input, reorderable))
  const count = g.count ?? g.rows.filter((r) => !r.task.completed_at && !r.contextual).length
  const earlier = g.key === 'earlier' && input.earlierActions
  const fold = groupFold(g, { ...input.fold, ...noFoldWrites })
  const events = input.eventsFor?.(g.key)?.slice(0, 6)
  // Completed by day, then project: a native list has one heading level, so the first block of a day names both.
  const title = g.over && g.heading ? `${g.over} · ${g.heading}` : g.heading ?? (g.section !== undefined && input.fold.sectioned ? t('No section') : undefined)
  return {
    id: g.key, rows, reorderable,
    ...(!input.readOnly && input.across?.(g) ? { across: true } : {}),
    ...(!input.readOnly && input.together?.(g) ? { together: true } : {}),
    // The "n empty sections" line (hide-empty-sections) names its own number: no count beside it.
    ...(title ? (g.key === EMPTY_SECTIONS ? { title, a11y: title } : { title, count, a11y: headingA11y(title, count) }) : {}),
    ...(g.rows.length > SECTION_PAGE ? { more: g.rows.length - SECTION_PAGE } : {}),
    ...(fold.collapsed ? { folded: true } : {}),
    ...(earlier && !input.readOnly ? { tone: 'danger' as const, actionsLabel: t('Reschedule'), actions: earlierActions(g.rows.filter((r) => !r.contextual).map((r) => r.task.id), input.today) } : {}),
    ...(g.key === 'done' && input.logWin ? { actions: [{ id: 'win', label: t('Log a win'), icon: 'plus', task: intent('sheet', [], { sheet: 'win' }) }] } : {}),
    ...(g.hint ? { hint: g.hint } : {}),
    ...(events?.length ? { events: events.map((e) => ({ title: e.title, when: e.when })) } : {}),
    ...(input.sectionAdd && !input.readOnly && g.section !== undefined && title ? { add: t('Add a task to {title}', { title }) } : {}),
    // A section's own menu, the web heading's, over the list (native-list-menus D2).
    ...(input.sectionAdd && !input.readOnly && g.section && title ? { menu: { id: 'section-menu', label: t('Section menu for {title}', { title }), icon: 'ellipsis', task: intent('section-menu', [], { section: g.section.id }) } } : {}),
  }
}

/**
 * The list's selection on the native screen (native-list-select), for a shell that lists `list-select`:
 * the header's count and Done, and the bar's Complete, More actions (the web list's selection with the
 * same ticks, for every other bulk action) and Move to Trash. The shell sends each with the ticked ids.
 */
export function selectOf(view: string): ShellListSelect {
  return {
    title: t('{count} selected', { count: '{count}' }),
    done: t('Done'),
    actions: [
      { id: 'complete', label: t('Complete'), icon: 'check', task: intent('complete', []) },
      { id: 'more', label: t('More actions…'), icon: 'more-horizontal', task: intent('sheet', [], { sheet: 'select', view }) },
      { id: 'delete', label: t('Move to Trash'), icon: 'trash', destructive: true, task: intent('delete', []) },
    ],
  }
}

/** The last item of a native list's menu (native-list-menus D1): the web list's own menu over the native screen, so none of its items is out of reach. */
export const moreItem = (): ShellRowAction => ({ id: 'more', label: t('More options'), icon: 'ellipsis', task: intent('menu', []) })

/** The words a native list draws that no part carries (ShellListWords). */
export const listWords = (): ShellListWords => ({ undo: t('Undo'), menu: t('More actions'), more: t('{n} more', { n: '{count}' }), syncing: t('Syncing…'), drawer: t('Open menu'), nothing: t('Nothing planned') })
