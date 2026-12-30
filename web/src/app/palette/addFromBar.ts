// Adding a task from the command bar (OpenSpec change moments-and-onboarding, design
// D7; command-palette "Add mode", "Add as a task from Search"): the defaults of the
// screen the bar was opened from (a list view's own: today's date in Today, the
// project in a project; the Inbox's elsewhere), the same local-first createTask as the
// list's line, and one "Added to …" toast with Open.
import { currentDateTime, logicalToday, parseClock } from '../../lib/dates'
import { loadQuickAddSettings, parse, resolveDayMonthOrder, resolveLanguages, toTaskInput, type LabelRef, type ProjectRef } from '../../lib/nlp'
import { getProject, getTask } from '../../lib/localData'
import { preferredLanguages, t } from '../../lib/i18n'
import { createTaskThenSuggest } from '../../lib/assistantSuggest'
import { createTask } from '../../lib/ops'
import { addTasksUndoable } from '../../lib/pasteTasks'
import { preferredPlacement } from '../../lib/userPrefs'
import { canEditTasks, currentUserId, membershipMap, roleOf } from '../../lib/sharing'
import { dayPartsPreferred } from '../../lib/dayParts'
import { timeSectorsPreferred } from '../../lib/sectorPrefs'
import { energyLevelsPreferred, ownEnergy } from '../../lib/energy'
import { VIEW_SCOPES } from '../../lib/shortcuts'
import { addedWhere } from '../addedWhere'
import { ACTION_TOAST_MS, showBulkToast } from '../bulk/toastStore'
import { taskDefaults } from '../listActions'
import { createLabelByName, type QuickAddInput } from '../QuickAdd'
import { navigate, routePath, type Route } from '../router'
import { selectTask } from '../signals'
import { openTaskPage } from '../taskTrail'
import { addManyToList, addToList } from '../reuseAdd'

/** The route whose defaults a task added from the bar takes: a list screen's own, else the Inbox's. */
export function defaultsRoute(route: Route): Route {
  return VIEW_SCOPES[route.view]?.includes('list') && route.view !== 'completed' ? route : { view: 'inbox' }
}

/**
 * Creates the task and shows where it went; returns its id. With `open` (Shift+Enter in
 * Add mode, palette-quick-add D3) it opens the task where it went instead of the toast.
 */
/** A line's input with the defaults of the screen the bar was opened from. */
function barInput({ labels: typed, ...rest }: QuickAddInput, route: Route, today: string, userId?: string) {
  const { labels: viewLabels, ...defaults } = taskDefaults(defaultsRoute(route), today, userId)
  if (rest.due || rest.deadline) delete defaults.start
  // A typed start without a due starts the task then, not on the view's day (quick-add-start D3).
  if (rest.start && rest.start !== 'someday' && !rest.due) defaults.due = null
  return { ...defaults, ...rest, labels: [...new Set([...viewLabels, ...(typed ?? [])])] }
}

export async function addFromBar(input: QuickAddInput, route: Route, userId?: string, open = false): Promise<string> {
  const today = logicalToday()
  // Top or bottom of the list it lands in (add-position D3).
  // A reusable list reopens or points at an item it has, with its own toast (reusable-lists D3).
  let created = false
  const planned = { ...barInput(input, route, today, userId), placement: await preferredPlacement() }
  const id = await addToList(planned, (x) => { created = true; return createTaskThenSuggest(x) })
  if (!created) {
    if (open && planned.project_id) openAt(id, { view: 'project', id: planned.project_id })
    return id
  }
  const task = await getTask(id)
  const project = task?.project_id ? await getProject(task.project_id) : undefined
  const where = task ? addedWhere(task, today, currentDateTime()) : null
  const label = where?.label ?? (project ? t('Added to {project}', { project: project.name }) : t('Added to Inbox'))
  const target: Route = where ? { view: where.view } : project ? { view: 'project', id: project.id } : { view: 'inbox' }
  const show = () => { selectTask.set(id); navigate(target) }
  if (open) openAt(id, target)
  else showBulkToast(label, null, { ttl: ACTION_TOAST_MS, action: { label: t('Open'), run: show } })
  return id
}

/**
 * Log a win (today-closed-list D6): a task created already completed, now, by the user,
 * in one batch. A win never repeats or reminds; its project is the typed one, else the
 * current project when the user may add to it, else the Inbox. No view defaults (a win
 * from Today is not "due today" unless a date was typed).
 */
export async function logWinFromBar(input: QuickAddInput, route: Route, open = false): Promise<string> {
  const { recurrence: _repeat, reminders: _remind, ...rest } = input
  void _repeat
  void _remind
  const here = route.view === 'project' ? route.id : null
  const project = rest.project_id ?? (here && canEditTasks(roleOf(here, await membershipMap())) ? here : null)
  const id = await createTask({ ...rest, project_id: project, completed: true })
  const target: Route = { view: 'today' }
  if (open) openAt(id, target)
  else showBulkToast(t('Logged as done'), null, { ttl: ACTION_TOAST_MS, action: { label: t('Open'), run: () => { selectTask.set(id); navigate(target) } } })
  return id
}

/** A pasted list from the bar (paste-to-tasks D3): every line with the screen's defaults, one batch and one toast with Undo. */
export async function addManyFromBar(inputs: QuickAddInput[], route: Route, userId?: string): Promise<string[]> {
  const today = logicalToday()
  const placement = await preferredPlacement()
  let ids: string[] = []
  await addManyToList(inputs.map((input) => barInput(input, route, today, userId)), async (fresh) => {
    const added = await addTasksUndoable(fresh, { placement })
    showBulkToast(added.label, added.undoId)
    ids = added.ids
  })
  return ids
}

/** Opens the new task as its page; Esc goes to the list it went to (task-full-page). */
function openAt(id: string, target: Route) {
  openTaskPage(id, { from: routePath(target) })
}

/** One line read like the quick add reads it (Search's "Add as a task"); the plain line when parsing is off or leaves no title. */
export async function lineToInput(line: string, projects: readonly ProjectRef[], labels: readonly LabelRef[]): Promise<QuickAddInput> {
  const settings = loadQuickAddSettings()
  if (!settings.enabled) return { title: line }
  const langs = preferredLanguages()
  const parsed = parse(line, {
    ...parseClock(), languages: resolveLanguages(settings, langs), dayMonthOrder: resolveDayMonthOrder(settings, langs, null),
    weekStart: currentDateTime().weekStart, projects, labels, dismissed: [],
    // Part phrases only while the account uses day parts (day-parts D5).
    dayParts: await dayPartsPreferred(),
    // The `~deep` tokens only while the account offers energy (task-energy D3).
    energy: await energyLevelsPreferred(), energyOwn: ownEnergy(),
    // Sector phrases only while the account uses time sectors (time-sectors D8).
    sectors: await timeSectorsPreferred(),
    // Links become link attachments, as in quick add (quick-add-links), once signed in.
    links: !!(await currentUserId()),
    keepDates: settings.keepDates,
  })
  return parsed.title ? toTaskInput(parsed, { labels, createLabel: createLabelByName }) : { title: line }
}
