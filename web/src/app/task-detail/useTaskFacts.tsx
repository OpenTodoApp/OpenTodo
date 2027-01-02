// The facts of a task, in words (OpenSpec change task-full-page, design D1; shared
// with the phone task page by phone-ui-trial, design D4, D5): the task's properties
// as labelled facts under Schedule, Details and Project, each with its value in the
// list row's words or null when unset, and the one open part editor. The desktop
// facts column (TaskFacts) and the phone task page (PhoneTaskPage) both draw from
// this hook, so a fact is worded and ordered in one place. A fact is a row only with
// a value or while its editor is open; the others are the Add menu's offers
// (task-facts-set-only).
import { hasTimeBlocks } from '../../lib/timeBlocks'
import { canAddBlock } from '../../lib/timeBlockEdits'
import { addNextBlock } from './TimeBlocksLine'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFeature } from '../../lib/features'
import { taskPeople } from '../../lib/people'
import { useSharing } from '../../lib/sharingFeature'
import type { FacetPart } from '../../lib/facets'
import { t } from '../../lib/i18n'
import { ReadAs, type IconName } from '../../ui'
import { ProjectMark } from '../ProjectMark'
import { TrackedPair } from '../TrackedPair'
import { trackedLabel } from '../../lib/time'
import { OPTIONAL, type PropertiesProps, useFacetParts, usePartEditor } from './Facets'
import type { FactOffer } from './AddFactMenu'
import type { Optional } from './usePropertyEditing'
import { usePropertiesModel } from './usePropertiesModel'
import { useWithOffered } from './WithLine'
import { withPick } from '../signals'
import { dayPartOf, dayPartWord } from '../../lib/dayParts'
import { energyLevelsOn } from '../../lib/energy'
import { requesterOf, requestStatusName, requestStatusOf } from '../../lib/requests'
import { useTimeSectors } from '../../lib/sectorPrefs'
import { useUserPrefsRow } from '../../lib/localData'
import { formatInstant } from '../../lib/dates'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { isNoPriority, priorityAccessibleName, priorityName } from '../../lib/priority'
import { alwaysParts, offeredPart, sortParts, useTaskFields } from '../../lib/taskFields'

const TONE: Record<string, string> = {
  overdue: 'text-danger',
  today: 'text-accent',
  warning: 'text-(--ot-hue-orange-text)',
}

/** The priority ring beside "Priority 2": the p1–p4 border tokens. */
const RING: Record<number, string> = { 1: 'border-p1', 2: 'border-p2', 3: 'border-p3', 4: 'border-p4' }

export interface Fact {
  id: string
  label: string
  icon: IconName
  /** The value in the row's words, or null when unset. */
  value: ReactNode | null
  /** The quiet action shown while unset. */
  empty: string
  tone?: string
  /** Shown only with a value (Blocks, the origin). */
  onlySet?: boolean
  /** Read-only: no editor (the requester). */
  fixed?: boolean
}

export function useTaskFacts(props: PropertiesProps) {
  const { task, userId } = props
  const m = usePropertiesModel(props)
  const pe = usePartEditor(m, task)
  // Every optional part is asked for, so each fact can read its value (the empty ones are ignored).
  const all = useMemo(() => new Set(OPTIONAL), [])
  const { facets, shownLocation, tracked } = useFacetParts(props, m, all)
  const parts = new Map<string, FacetPart>()
  for (const p of [...facets.where, ...facets.when, ...facets.how, ...facets.labels, ...facets.who]) if (!p.empty) parts.set(p.id, p)
  const text = (id: string) => parts.get(id)?.text ?? null
  const tone = (id: string) => TONE[parts.get(id)?.tone ?? ''] ?? undefined

  // Energy is offered while unset only with Energy levels on; a value is always shown (task-energy D3).
  const energyOn = energyLevelsOn(useUserPrefsRow())
  // Locations off in the current workspace: a set location still shows, none is offered (workspace-feature-switches D4).
  const locationsOn = useFeature('locations')
  const sharing = useSharing().inProject(task.project_id)
  const sectorsOn = useTimeSectors()
  const dt = useDateTimeFormat()
  const due = text('due')
  const partWord = dayPartWord(dayPartOf(task))
  const schedule: Fact[] = [
    { id: 'due', label: t('Do'), icon: 'sun', value: due && partWord ? `${due} · ${partWord}` : due ?? partWord, empty: t('Set a date'), tone: tone('due') },
    // The time sector (time-sectors D6): offered while unset only with the switch on; a value always shows.
    { id: 'sector', label: t('Time sector'), icon: 'calendar-range', value: text('sector'), empty: t('Set a time sector'), onlySet: !sectorsOn || !!task.recurrence },
    { id: 'when', label: t('Start'), icon: 'calendar-range', value: text('when'), empty: t('Set a start') },
    { id: 'deadline', label: t('Deadline'), icon: 'hourglass', value: text('deadline'), empty: t('Set a deadline'), tone: tone('deadline') },
    { id: 'reminders', label: t('Reminder'), icon: 'alarm-clock', value: text('reminders'), empty: t('Add a reminder') },
    { id: 'repeat', label: t('Repeat'), icon: 'repeat', value: text('repeat'), empty: t('Doesn’t repeat') },
    // When a completed task was completed, changeable (completed-at-edit).
    { id: 'completed', label: t('Completed'), icon: 'check', value: task.completed_at ? formatInstant(task.completed_at, 'long', dt.resolved) : null, empty: '', onlySet: true },
  ]
  // A desk request's status and requester (desk-forms D2), first among the details while the project is a desk.
  const status = m.project?.desk ? requestStatusOf(task) : null
  const requester = status ? requesterOf(task) : null
  const details: Fact[] = [
    ...(status ? [{ id: 'request', label: t('Request'), icon: 'inbox' as const, value: requestStatusName(status), empty: '', onlySet: true }] : []),
    ...(requester ? [{ id: 'requester', label: t('Requester'), icon: 'user-round' as const, value: `${requester.name} · ${requester.email}`, empty: '', onlySet: true, fixed: true }] : []),
    { id: 'priority', label: t('Priority'), icon: 'flag', empty: t('Set a priority'),
      value: isNoPriority(task.priority) ? null : <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`h-3 w-3 rounded-full border-2 ${RING[task.priority] ?? 'border-p4'}`} /><ReadAs label={priorityAccessibleName(task.priority)}>{priorityName(task.priority)}</ReadAs></span> },
    { id: 'estimate', label: t('Estimate'), icon: 'clock', value: tracked !== undefined && task.estimate_minutes ? <ReadAs label={trackedLabel(tracked, task.estimate_minutes)}><TrackedPair tracked={tracked} estimate={task.estimate_minutes} /></ReadAs> : text('estimate'), empty: t('Add an estimate') },
    { id: 'energy', label: t('Energy'), icon: 'zap', value: text('energy'), empty: t('Set energy'), onlySet: !energyOn },
    // Sharing off on a personal task: who it waits on, not whom it is assigned to (sharing-switch D3).
    ...(userId ? [m.solo && !sharing && !taskPeople(task).length
      ? { id: 'assignee', label: t('Waiting on'), icon: 'user-round' as const, value: text('assignee'), empty: t('Waiting on someone') }
      : { id: 'assignee', label: t('Assignee'), icon: 'user-check' as const, value: text('assignee'), empty: m.solo ? t('Assign to me') : t('Assign') }] : []),
    { id: 'blocked-by', label: t('Blocked by'), icon: 'lock', value: text('blocked-by'), empty: t('Add a blocker') },
    { id: 'blocks', label: t('Blocks'), icon: 'arrow-right', value: text('blocks'), empty: '', onlySet: true },
    { id: 'location', label: t('Location'), icon: 'map-pin', value: text('location'), empty: t('Add a place'), onlySet: !locationsOn },
  ]
  const where: Fact[] = [
    // A task outside the Inbox without a project has none (inbox-means-unplaced): Add offers it, it is not a row.
    { id: 'project', label: t('Project'), icon: 'folder', empty: t('Choose a project'),
      value: !task.project_id && text('project') === t('No project') ? null
        : <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 align-bottom">{m.project && <ProjectMark project={m.project} />}<span className="min-w-0 truncate">{text('project')}</span></span> },
    ...(m.offerSection || m.shownSection ? [{ id: 'section', label: t('Section'), icon: 'kanban' as const, value: text('section'), empty: t('No section') }] : []),
    { id: 'parent', label: t('Parent task'), icon: 'corner-down-right', value: task.parent_id ? (props.parent?.title || t('Untitled')) : null, empty: t('Set a parent task') },
    { id: 'origin', label: t('Origin'), icon: 'link', value: text('origin'), empty: '', onlySet: true },
  ]

  const { readOnly } = props
  const ed = m.editing
  // The person's layout (task-fields D4): with one stored, its Always fields are rows
  // on every task they may change, its Hidden ones are not offered, and the order is theirs.
  const layout = useTaskFields()
  const withOffered = useWithOffered(task)
  const pinned = layout.chosen ? alwaysParts(layout) : new Set<string>()
  /** A row: a fact with a value, one whose editor is open (from Add or a list key), or an Always one that applies. */
  const shows = (f: Fact) => f.value !== null || (!readOnly && (pe.open === f.id || (OPTIONAL.has(f.id) && ed.revealed(f.id as Optional)) || (pinned.has(f.id) && !f.onlySet)))
  const offer = (fs: Fact[]): FactOffer[] => readOnly ? [] : fs.filter((f) => !f.onlySet && !shows(f) && offeredPart(layout, f.id)).map(({ id, label, icon }) => ({ id, label, icon }))
  const labelsShown = m.labels.length > 0 || (!readOnly && (pe.open === 'labels' || ed.revealed('labels') || pinned.has('labels')))
  const offers = [
    // A second block of the same work (task-time-blocks D6); with several, the facts list them.
    { title: t('Schedule'), offers: [...offer(schedule), ...(!readOnly && canAddBlock(task) && !hasTimeBlocks(task) ? [{ id: 'time-block', label: t('Time block'), icon: 'calendar-clock' as const }] : [])] },
    { title: t('Details'), offers: [...offer(details), ...(readOnly || labelsShown || !offeredPart(layout, 'labels') ? [] : [{ id: 'labels', label: t('Labels'), icon: 'tag' as const }]),
      // People linked to the task (#4236): the With line's picker, while nobody is linked yet.
      ...(readOnly || !withOffered ? [] : [{ id: 'with', label: t('With'), icon: 'user-round' as const }])] },
    { title: t('Project'), offers: offer(where) },
  ]
  /** With a stored layout, the shown facts in the person's order, Labels in its place (`null` without one). */
  const ordered = layout.chosen
    ? sortParts(layout, [...schedule, ...details, ...(labelsShown ? ['labels' as const] : []), ...where].filter((f) => f === 'labels' || shows(f)), (f) => (f === 'labels' ? f : f.id))
    : null
  /** Add › a fact: its row appears with its editor open; an optional one leaves again if closed empty. */
  const add = (id: string) => (id === 'with' ? withPick.request(task.id) : id === 'time-block' ? addNextBlock(task) : OPTIONAL.has(id) ? ed.reveal(id as Optional) : pe.activate(id))
  // When an editor closes without a value its row goes; if focus went with it (a fact
  // that is not optional, such as Do or Priority, has no reveal to settle it), it goes back to Add.
  const last = useRef(pe.open)
  useEffect(() => {
    const prev = last.current
    last.current = pe.open
    if (!prev || prev === pe.open) return
    const timer = window.setTimeout(() => {
      const section = m.section.current
      const lost = !document.activeElement || document.activeElement === document.body
      if (section && lost && !section.querySelector(`[data-part="${prev}"]`)) section.querySelector<HTMLElement>('[data-add-property] button[aria-haspopup]')?.focus()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [pe.open, m.section])

  return { m, pe, parts, schedule, details, where, shownLocation, shows, labelsShown, offers, add, ordered }
}
