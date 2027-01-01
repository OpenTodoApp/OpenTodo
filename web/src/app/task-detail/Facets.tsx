// The properties of the task panel as facet lines (OpenSpec change
// task-panel-facets): Where, When, How, Labels (task-panel-timeline D5) and Who, each a short sentence of parts in the
// list row's words. A part opens its editor as a popover anchored to it (a bottom
// sheet on phones) with Clear and Done; the When parts share one popover that shows
// one segment at a time. The Add menu offers what is not set, grouped by facet.
// Every editor writes exactly the operation its chip wrote (usePropertiesModel).
import { useFeature } from '../../lib/features'
import { useSharing } from '../../lib/sharingFeature'
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { lazy } from '../../lib/lazy'
import { facetsOf, type FacetId, type FacetPart, type WhenSegmentId } from '../../lib/facets'
import { removeLabel } from '../../lib/labels'
import { isNoPriority, priorityAccessibleName, priorityShort } from '../../lib/priority'
import { createProject } from '../../lib/ops'
import { INBOX_KEY, itemKeywords, NONE_KEY, sectionSource, type PickerItem } from '../../lib/pickerSources'
import { keysOf } from '../../lib/shortcuts'
import { originAtFoot, originOf } from '../../lib/taskOrigin'
import { openOrigin, originLink } from '../../lib/originOpen'
import { useAppLinkSchemes } from '../../lib/appLinks'
import { copyText } from '../../lib/clipboard'
import type { Label, Priority, Project, Task } from '../../lib/types'
import { isZoned, zoneCity } from '../../lib/dates'
import { ComboboxPanel, ErrorText, Icon, type IconName, Menu, MenuGroup, MenuItem, MenuSeparator } from '../../ui'
import { AssigneeEditor } from './AssigneeEditor'
import { RotationLine } from './RotationLine'
import { EventLine } from './EventLine'
import { useWithOffered, WithLine } from './WithLine'
import { withPick } from '../signals'
import { addNextBlock, TimeBlocksLine } from './TimeBlocksLine'
import { hasTimeBlocks } from '../../lib/timeBlocks'
import { canAddBlock } from '../../lib/timeBlockEdits'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { EstimateField } from '../EstimateField'
import { LabelChip, LabelPicker } from '../LabelPicker'
import { originText, originTip } from '../OriginChip'
import { ProjectMark } from '../ProjectMark'
import { LocationPreview } from '../locations/LocationPreview'
import { setTaskLocation, locationLabel, useShownLocation } from '../../lib/locations'
import { requestAttach } from './attachRequest'
import { FacetEditor } from './FacetEditor'
import { FacetLine } from './FacetLine'
import { usePropertiesModel, type PropertiesModel } from './usePropertiesModel'
import type { Optional } from './usePropertyEditing'
import { t } from '../../lib/i18n'
import { act, reportActionError } from '../actionError'
import { energyLevelsOn, energyOf, setTaskEnergy } from '../../lib/energy'
import { useUserPrefsRow } from '../../lib/localData'
import { estimateUndoable, eveningUndoable, priorityUndoable } from '../../lib/undoActions'
import { assigneeWithUndo, sectionMoveWithUndo } from '../undoable'
import { EnergyChoice } from './EnergyChoice'
import { RequestStatusChoice } from '../desk/RequestStatusChoice'
import { requesterOf, requestStatusName, requestStatusOf } from '../../lib/requests'
import { useTaskTracked, useTaskTrackedWithSubtasks } from '../../lib/timeEntries'
import { formatMinutes } from '../../lib/duration'
import { trackedOver, trackedText } from '../../lib/time'
import { showTaskDialog } from './taskDialogs'
import { CustomiseFieldsItem } from './CustomiseFields'
import { alwaysParts, type FieldLayout, offeredPart, rankOfPart, sortParts, useTaskFields } from '../../lib/taskFields'
import { taskPeople, waitingOn } from '../../lib/people'
import type { Origin } from '../../lib/types'
import { openNoteOrigin } from '../noteOrigin'

/** The note a `note` origin names, which opens in the app (note-tasks D2). */
const noteOriginId = (origin: Origin | null | undefined) => (origin?.kind === 'note' && origin.id ? origin.id : undefined)

export const PRIORITIES: { p: Priority; cls: string }[] = [
  // Priority colours come from the p1–p4 tokens (borders, 3:1); the labels use the
  // matching palette hue's text step so they stay readable (4.5:1) in both themes.
  { p: 1, cls: 'text-(--ot-hue-red-text) border-p1' },
  { p: 2, cls: 'text-(--ot-hue-orange-text) border-p2' },
  { p: 3, cls: 'text-(--ot-hue-blue-text) border-p3' },
  { p: 4, cls: 'text-muted border-p4' },
]

export interface PropertiesProps {
  task: Task
  userId?: string
  readOnly: boolean
  projects: Project[]
  labelMap: Map<string, Label>
  /** The live parent task, when the task has one. */
  parent?: Task
  /** Number of live subtasks (moving the task moves them too). */
  childCount: number
  /** Follow a copy after a move into another sharing scope, or open another task. */
  onOpen?: (id: string) => void
}

const itemKey = (i: PickerItem) => i.key
const itemLabel = (i: PickerItem) => i.label
const itemPath = (i: PickerItem) => i.path
const itemMeta = (i: PickerItem) => i.meta

/** The parts that are optional (revealed by Add, removed when left empty); the rest are fixed. */
export const OPTIONAL = new Set<string>(['deadline', 'when', 'evening', 'reminders', 'estimate', 'repeat', 'labels', 'assignee', 'blocked-by', 'parent', 'section', 'location', 'energy'])
/** The When segment a part opens on. */
const SEGMENT_OF: Record<string, WhenSegmentId> = { due: 'due', evening: 'due', repeat: 'repeat', deadline: 'deadline', when: 'start', sector: 'sector', reminders: 'reminders' }
/** The When popover, loaded on first use: the When editor stays out of the first load (when-picker). */
const WhenEditor = lazy(() => import('./WhenEditor'))
/** The Location editor, loaded on first use (task-locations). */
const LocationEditor = lazy(() => import('../locations/LocationEditor').then((m) => ({ default: m.LocationEditor })))
/** The Completed editor, loaded on first use (completed-at-edit). */
const CompletedAtField = lazy(() => import('./CompletedAtField').then((m) => ({ default: m.CompletedAtField })))

/** The facet parts of a task in the list row's words; `revealed` adds empty parts for unset properties. */
export function useFacetParts(props: PropertiesProps, m: PropertiesModel, revealed: Set<string>) {
  const { task, parent } = props
  const dt = useDateTimeFormat()
  const origin = originOf(task)
  useAppLinkSchemes() // an app link origin opens for this viewer's list (app-links D5)
  const shownLocation = useShownLocation(task)
  // A desk request's status and requester (desk-forms D2), while the project is a desk.
  const request = m.project?.desk ? requestStatusOf(task) : null
  // Tracked time joins How while Time tracking is on and the task has time or a running entry (task-panel-timeline D5).
  const tracking = useFeature('time-tracking')
  // With its subtasks' time when they have some (#4243), as the row shows it.
  const own = useTaskTracked(task.id)
  const tree = useTaskTrackedWithSubtasks(task.id)
  const tracked = tree ?? own
  const facets = facetsOf(task, {
    local: m.local,
    zoneCity: isZoned(task.due) ? zoneCity(task.due.tz) : null,
    projectName: m.project?.name ?? m.projectName(task),
    projectArchived: !!m.project?.archived,
    sectionName: m.shownSection ? m.sectionMap.get(m.shownSection)?.name || t('Untitled section') : null,
    parentTitle: task.parent_id ? (parent?.title ?? '') : null,
    originText: origin ? originText(origin) : null,
    // An origin the device will not open (a shell without Obsidian links) copies its link instead (obsidian-origin).
    originTitle: origin ? (originLink(origin) ? originTip(origin) : origin.url ? t('Copy link') : origin.title) ?? null : null,
    // A note of this app opens in the app (note-tasks D2), like the row's note icon.
    originLinked: !!origin?.url || !!noteOriginId(origin),
    locationText: shownLocation ? locationLabel(shownLocation) || t('Location') : null,
    labels: m.labels,
    reminders: m.reminders,
    blockerTitles: m.blockers.map((b) => b.title),
    blocks: m.blocks.length,
    assigneeName: taskPeople(task).length || waitingOn(task) ? m.assigneeName : null,
    trackedText: tracking && tracked !== undefined ? (tree !== undefined ? t('{tracked} with subtasks', { tracked: formatMinutes(tracked) }) : trackedText(tracked, null)) : null,
    trackedOver: tracking && trackedOver(tracked, task.estimate_minutes),
    requestStatus: request ? requestStatusName(request) : null,
    requesterName: request ? requesterOf(task)?.name ?? null : null,
    revealed,
    dateTime: dt.resolved,
  })
  return { facets, origin, shownLocation, tracked: tracking ? tracked : undefined }
}

/**
 * The one open part editor: the parts' buttons by id (a popover anchors to the part
 * that opened it), the When segment it starts on, and opening, toggling and closing.
 */
export function usePartEditor(m: PropertiesModel, task: Task) {
  const ed = m.editing
  const anchors = useRef(new Map<string, HTMLButtonElement>())
  const editingRef = useRef<string | null>(ed.editing)
  editingRef.current = ed.editing
  // The anchor of the open editor: the part that opened it, read when the popover places itself.
  const anchor = useMemo<RefObject<HTMLElement | null>>(() => ({ get current() { return anchors.current.get(editingRef.current ?? '') ?? null } }), [])
  const [segment, setSegment] = useState<WhenSegmentId>('due')
  useEffect(() => { const s = SEGMENT_OF[ed.editing ?? '']; if (s) setSegment(s) }, [ed.editing])
  const setEditing = (id: string, on: boolean) => (OPTIONAL.has(id) ? ed.chipProps(id as Optional) : ed.fixedChip(id)).onEditingChange(on)
  const close = () => { if (ed.editing) setEditing(ed.editing, false) }
  const activate = (id: string) => {
    // The origin opens its source (task-origin), or copies a link the device will not
    // open (obsidian-origin); removing it is in the header menu.
    if (id === 'origin') {
      const origin = originOf(task)
      const noteId = noteOriginId(origin)
      if (noteId) { void openNoteOrigin(noteId); return }
      if (origin?.url) { if (originLink(origin)) openOrigin(origin); else act(copyText(origin.url)) }
      return
    }
    // Tracked time opens Time entries (task-panel-timeline D5).
    if (id === 'tracked') { showTaskDialog(task.id, 'time'); return }
    // A second activation of the open part closes its editor (task-panel-polish "Popover triggers toggle").
    if (ed.editing === id) { close(); return }
    if (ed.editing) setEditing(ed.editing, false)
    setEditing(id, true)
  }
  const partRef = (id: string, el: HTMLButtonElement | null) => { if (el) anchors.current.set(id, el); else anchors.current.delete(id) }
  return { open: ed.editing, anchor, segment, setSegment, activate, close, partRef }
}

export function Facets(props: PropertiesProps) {
  const { task, readOnly, userId } = props
  const m = usePropertiesModel(props)
  const ed = m.editing
  const pe = usePartEditor(m, task)
  // The person's layout (task-fields D4): Always fields that apply are parts (the
  // faint placeholder while unset), in their order, the lines by their first field.
  const layout = useTaskFields()
  const applies = useApplies(props, m)
  const revealed = useMemo(() => {
    const ids = new Set<string>()
    for (const id of OPTIONAL) if (ed.visible(id as Optional)) ids.add(id)
    if (layout.chosen && !readOnly) for (const id of alwaysParts(layout)) if (OPTIONAL.has(id) && applies(id)) ids.add(id)
    return ids
  }, [ed, layout, readOnly, applies])
  const { facets, origin, shownLocation } = useFacetParts(props, m, revealed)
  // An import's origin without a link sits at the panel's foot (import-origin-quiet D1).
  const where = originAtFoot(origin) ? facets.where.filter((p) => p.id !== 'origin') : facets.where
  const line = (facet: FacetId, icon: IconName, name: string, parts: FacetPart[]) => (
    <FacetLine key={facet} facet={facet} icon={icon} name={name} parts={layout.chosen ? sortParts(layout, parts, (p) => p.id) : parts} readOnly={readOnly} open={pe.open}
      onPart={(part) => pe.activate(part.id)} partRef={pe.partRef} />
  )
  const lines: { id: FacetId; node: ReactNode; parts: FacetPart[] }[] = [
    { id: 'where', parts: where, node: line('where', 'folder', t('Where'), where) },
    { id: 'when', parts: facets.when, node: <Fragment key="when">{line('when', 'calendar-days', t('When'), facets.when)}<EventLine task={task} readOnly={readOnly} /></Fragment> },
    { id: 'how', parts: facets.how, node: line('how', 'flag', t('How'), facets.how) },
    ...(facets.labels.length > 0 ? [{ id: 'labels' as const, parts: facets.labels, node: line('labels', 'tag', t('Labels'), facets.labels) }] : []),
    ...(facets.who.length > 0 ? [{ id: 'who' as const, parts: facets.who, node: line('who', 'users', t('Who'), facets.who) }] : []),
  ]
  const first = (parts: FacetPart[]) => Math.min(...parts.map((p) => rankOfPart(layout, p.id)).filter((r) => r >= 0), Infinity)
  const placed = layout.chosen ? lines.map((l, i) => ({ l, i, r: first(l.parts) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.l) : lines

  return (
    <section ref={m.section} aria-label={t('Properties')} className="space-y-0.5" data-facets>
      {placed.map((l) => l.node)}
      <RotationLine task={task} userId={userId} />
      <WithLine task={task} readOnly={readOnly} />
      <TimeBlocksLine task={task} readOnly={readOnly} />
      <LocationPreview shown={shownLocation} />
      {!readOnly && <AddMenu task={task} userId={userId} m={m} layout={layout} />}
      {!readOnly && pe.open && (
        <PartEditor id={pe.open} props={props} m={m} anchor={pe.anchor} segment={pe.segment} onSegment={pe.setSegment} onClose={pe.close} />
      )}
    </section>
  )
}

/** The popover of the open part: its editor, its title and what Clear does. */
export function PartEditor({ id, props, m, anchor, segment, onSegment, onClose }: {
  id: string
  props: PropertiesProps
  m: PropertiesModel
  anchor: RefObject<HTMLElement | null>
  segment: WhenSegmentId
  onSegment: (s: WhenSegmentId) => void
  onClose: () => void
}) {
  const { task, readOnly, userId, childCount, onOpen } = props
  const frame = (icon: IconName, title: string, body: ReactNode, onClear?: () => void, extra: { header?: ReactNode; width?: string } = {}) => (
    <FacetEditor anchor={anchor} icon={icon} title={title} onClose={onClose} onClear={onClear} {...extra}>{body}</FacetEditor>
  )

  if (SEGMENT_OF[id]) {
    return (
      <Suspense fallback={null}>
        <WhenEditor task={task} readOnly={readOnly} anchor={anchor} segment={segment} onSegment={onSegment} onClose={onClose}
          onOpen={onOpen} onAddLocation={() => m.editing.reveal('location')} />
      </Suspense>
    )
  }

  switch (id) {
    case 'project':
      return frame('folder', t('Project'), (
        <div className="space-y-2">
          {childCount > 0 && <p className="text-meta text-muted">{t('{n, plural, one {Moving this task moves its subtask too.} other {Moving this task moves its subtasks too.}}', { n: childCount })}</p>}
          <ComboboxPanel<PickerItem> label={t('Project')} placeholder={t('Find or create a project…')} source={m.projectItems}
            getKey={itemKey} getLabel={itemLabel} getPath={itemPath} getSecondary={itemMeta} getKeywords={itemKeywords} getGroup={(i) => i.group}
            pinned={m.projectPins} selected={[m.currentProject?.key ?? INBOX_KEY]} rankContext="task.project"
            renderLeading={(i) => (i.project ? <ProjectMark project={i.project} /> : <Icon name="inbox" className="text-faint" />)}
            onPick={async (i) => { await m.moveTo(i.value, i.workspace); onClose() }}
            onCreate={async (name) => { const pid = await createProject({ name: name.trim() }); await m.moveTo(pid); onClose() }}
            onClose={onClose} />
        </div>
      ))
    case 'section':
      return frame('kanban', t('Section'), m.followsParent
        ? <p className="text-meta text-muted">{t('Subtasks follow their parent task’s section.')}</p>
        : (
          <ComboboxPanel<PickerItem> label={t('Section')} placeholder={t('Find a section…')} source={sectionSource(m.sections, m.projectId ?? '')}
            getKey={itemKey} getLabel={itemLabel} pinned={[NONE_KEY]} selected={[m.sectionId ?? NONE_KEY]} rankContext="task.section"
            onPick={async (i) => { if ((i.value ?? null) !== (m.sectionId ?? null)) await sectionMoveWithUndo(task.id, i.value, i.label).catch(reportActionError); onClose() }} onClose={onClose} />
        ))
    case 'parent':
      return frame('corner-down-right', t('Parent task'), (
        <div className="space-y-2">
          <ComboboxPanel<PickerItem> label={t('Parent task')} placeholder={t('Find a task…')} source={m.parentItems}
            getKey={itemKey} getLabel={itemLabel} getPath={itemPath} getSecondary={itemMeta}
            pinned={[...m.parentItems.filter((i) => i.marker).map((i) => i.key), NONE_KEY]} selected={[task.parent_id ?? NONE_KEY]} rankContext="task.parent"
            emptyText={t('No open task matches.')} onPick={async (i) => { await m.changeParent(i.value); onClose() }} onClose={onClose} />
          {m.parentError && <ErrorText>{m.parentError}</ErrorText>}
        </div>
      ), task.parent_id ? () => void m.changeParent(null) : undefined)
    case 'location':
      return frame('map-pin', t('Location'), <Suspense fallback={null}><LocationEditor task={task} onClose={onClose} /></Suspense>,
        task.location != null ? () => act(setTaskLocation(task.id, null)) : undefined, { width: 'sm:w-[26rem]' })
    case 'priority':
      return frame('flag', t('Priority'), (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Priority')}>
          {PRIORITIES.map(({ p, cls }) => (
            <button key={p} type="button" aria-pressed={task.priority === p} aria-label={priorityAccessibleName(p)}
              className={`min-w-11 max-w-full truncate rounded-control border px-2.5 py-1 text-meta ${cls} ${task.priority === p ? 'bg-sunken font-semibold dark:bg-raised' : 'border-dashed hover:bg-sunken dark:hover:bg-raised'}`}
              onClick={() => { act(priorityUndoable(task.id, p)); onClose() }}>{priorityShort(p)}</button>
          ))}
        </div>
      ), !isNoPriority(task.priority) ? () => act(priorityUndoable(task.id, 4)) : undefined)
    case 'estimate':
      return frame('clock', t('Estimate'), <EstimateField task={task} />, task.estimate_minutes !== null ? () => act(estimateUndoable(task.id, null)) : undefined)
    case 'completed':
      return frame('check', t('Completed'), <Suspense fallback={null}><CompletedAtField task={task} onDone={onClose} /></Suspense>)
    case 'request':
      return frame('inbox', t('Request status'), <RequestStatusChoice task={task} onChosen={onClose} />)
    case 'energy':
      return frame('zap', t('Energy'), <EnergyChoice task={task} onChosen={onClose} />, energyOf(task) ? () => act(setTaskEnergy(task.id, null)) : undefined)
    case 'labels':
      return frame('tag', t('Labels'), (
        <div className="space-y-2">
          {m.labels.length > 0 && <div className="flex flex-wrap gap-1">{m.labels.map((l) => <LabelChip key={l.id} label={l} onRemove={() => act(removeLabel(task.id, l.id))} />)}</div>}
          <LabelPicker taskId={task.id} onClose={onClose} />
        </div>
      ))
    case 'assignee':
      return <AssigneeEditor task={task} userId={userId} solo={m.solo} readOnly={readOnly} anchor={anchor} onClose={onClose} />
    case 'blocked-by':
      return frame('lock', t('Blocked by'), (
        <div className="space-y-2">
          {/* Each blocker opens with one click, as Blocks does (#4151). */}
          {m.blockers.length > 0 && onOpen && (
            <ul className="flex min-w-0 flex-col gap-0.5" aria-label={t('Tasks this one waits for')}>
              {m.blockers.map((tk) => (
                <li key={tk.id} className="min-w-0">
                  <button type="button" className="max-w-full truncate text-start text-meta text-accent hover:underline" onClick={() => { onClose(); onOpen(tk.id) }}>{tk.title || t('Untitled')}</button>
                </li>
              ))}
            </ul>
          )}
          <ComboboxPanel<Task> label={t('Blocked by')} placeholder={t('Find a task this one waits for…')} source={m.blockerItems}
            getKey={(tk) => tk.id} getLabel={(tk) => tk.title || t('Untitled')} getPath={(tk) => [m.projectName(tk)]} multiple selected={task.blocked_by ?? []}
            rankContext="task.blocked-by" emptyText={t('No open task can block this one.')}
            onPick={(tk) => m.toggleBlocker(tk.id)} onCreate={(title) => m.createBlocker(title)} onClose={onClose} />
          {m.blockError && <ErrorText>{m.blockError}</ErrorText>}
        </div>
      ))
    case 'blocks':
      return frame('arrow-right', t('Blocks'), (
        <ul className="flex min-w-0 flex-col gap-0.5" aria-label={t('Tasks waiting for this one')}>
          {m.blocks.map((tk) => (
            <li key={tk.id} className="min-w-0">
              <button type="button" className="max-w-full truncate text-start text-meta text-accent hover:underline" onClick={() => { onClose(); onOpen?.(tk.id) }}>{tk.title || t('Untitled')}</button>
            </li>
          ))}
        </ul>
      ))
    default:
      return null
  }
}

/** The Add menu (task-panel-facets D5): what is not set, grouped by facet, then Attach. */
function AddMenu({ task, userId, m, layout }: { task: Task; userId?: string; m: PropertiesModel; layout: FieldLayout }) {
  const { solo, offerSection, editing: ed } = m
  // With Sharing off a personal task offers only who it waits on (sharing-switch D3).
  const sharing = useSharing().inProject(task.project_id)
  // Energy is offered only while the account has Energy levels on (task-energy D3).
  const energyOn = energyLevelsOn(useUserPrefsRow())
  // A location is offered only while the current workspace has Locations on (workspace-feature-switches D4).
  const locationsOn = useFeature('locations')
  const withOffered = useWithOffered(task)
  type Offer = { id: Optional | 'time-block' | 'with'; label: string; icon: IconName; shortcut?: string; when?: boolean; run?: () => void }
  const groups: { title: string; offers: Offer[] }[] = [
    { title: t('Where'), offers: [
      { id: 'section', label: t('Section'), icon: 'kanban', when: offerSection },
      { id: 'parent', label: t('Parent task'), icon: 'corner-down-right' },
      { id: 'location', label: t('Location'), icon: 'map-pin', when: locationsOn },
    ] },
    { title: t('When'), offers: [
      { id: 'deadline', label: t('Deadline'), icon: 'hourglass', shortcut: keysOf('list.deadline') },
      { id: 'when', label: t('Start'), icon: 'calendar-range', shortcut: keysOf('list.defer') },
      { id: 'evening', label: t('This Evening'), icon: 'moon', shortcut: keysOf('list.evening'), run: () => act(eveningUndoable(task.id, true)) },
      { id: 'reminders', label: t('Reminder'), icon: 'alarm-clock' },
      { id: 'repeat', label: t('Repeat'), icon: 'repeat' },
      // A second block of the same work (task-time-blocks D6); with several, the panel lists them.
      { id: 'time-block', label: t('Time block'), icon: 'calendar-clock', when: canAddBlock(task) && !hasTimeBlocks(task), run: () => addNextBlock(task) },
    ] },
    { title: t('How'), offers: [
      { id: 'estimate', label: t('Estimate'), icon: 'clock', shortcut: keysOf('list.estimate') },
      { id: 'energy', label: t('Energy'), icon: 'zap', when: energyOn },
      { id: 'labels', label: t('Labels'), icon: 'tag', shortcut: keysOf('list.labels') },
    ] },
    { title: t('Who'), offers: [
      { id: 'assignee', label: solo ? t('Show in Assigned to me') : t('Assignee'), icon: 'user-check', shortcut: solo ? undefined : keysOf('list.assign'), when: !!userId && (!solo || sharing), run: solo && userId ? () => act(assigneeWithUndo(task.id, userId)) : undefined },
      // A personal task's other person: someone outside the app it waits on (people-outside-the-app D2).
      { id: 'assignee', label: t('Waiting on someone'), icon: 'user-round', when: !!userId && solo },
      { id: 'blocked-by', label: t('Blocked by'), icon: 'lock', shortcut: keysOf('list.blocked-by') },
      // People linked to the task (#4236): the With line's picker, while People is on and nobody is linked yet.
      { id: 'with', label: t('With'), icon: 'user-round', when: withOffered, run: () => withPick.request(task.id) },
    ] },
  ]
  const shown = groups.map((g) => ({ ...g, offers: g.offers.filter((o) => (o.when ?? true) && (o.id === 'time-block' || o.id === 'with' || (!ed.visible(o.id) && !(revealedByLayout(layout, o.id)) && offeredPart(layout, o.id)))) })).filter((g) => g.offers.length > 0)
  return (
    <div className="ps-7" data-add-property>
      <Menu kind="menu" label={t('Add a property')} title={t('Add')} width="sm:w-64" align="start"
        trigger={<span className="inline-flex items-center gap-1 text-meta"><Icon name="plus" size="xs" />{t('Add')}</span>}
        triggerClassName="inline-flex min-h-8 items-center rounded-control px-1 text-muted pointer-coarse:min-h-11 hover:bg-sunken hover:text-default dark:hover:bg-raised">
        {shown.map((g) => (
          <MenuGroup key={g.title} label={g.title}>
            {g.offers.map((o) => <MenuItem key={`${o.id}:${o.label}`} label={o.label} icon={o.icon} shortcut={o.shortcut} onSelect={() => (o.run ? o.run() : ed.reveal(o.id as Optional))} />)}
          </MenuGroup>
        ))}
        {shown.length > 0 && <MenuSeparator />}
        <MenuItem label={t('Choose files…')} icon="paperclip" description={t('Or paste or drop files on the task')} onSelect={() => requestAttach(task.id)} />
        <MenuItem label={t('Add a link…')} icon="link" onSelect={() => requestAttach(task.id, 'link')} />
        <MenuSeparator />
        <CustomiseFieldsItem />
      </Menu>
    </div>
  )
}

/** Whether an Always field applies to this task here (task-fields D4): the same conditions Add has. */
function useApplies(props: PropertiesProps, m: PropertiesModel): (id: string) => boolean {
  const energyOn = energyLevelsOn(useUserPrefsRow())
  const locationsOn = useFeature('locations')
  const { userId } = props
  const { offerSection } = m
  return useCallback((id: string) => {
    if (id === 'energy') return energyOn
    if (id === 'location') return locationsOn
    if (id === 'section') return offerSection
    if (id === 'assignee') return !!userId
    return true
  }, [energyOn, locationsOn, offerSection, userId])
}

/** An Always field is already a part: Add does not offer it. */
function revealedByLayout(layout: FieldLayout, id: string): boolean {
  return layout.chosen && alwaysParts(layout).has(id)
}
