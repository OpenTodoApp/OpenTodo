// The docked task (OpenSpec change ux-overhaul, web-app "Task panel layout"): the
// task beside a list in the shell's panel slot, on a page that keeps a split (the
// Inbox, task-full-page D3), or in a centred dialog over the page (task-dialog). Everywhere
// else a task opens as its page (TaskPageView);
// both read the same model (useTaskDetail) and the same parts.
import { FeatureScopeProvider } from '../../lib/features'
import { useWorkspaceIdOfTask } from '../../lib/allWorkspaces'
import { useEffect, useLayoutEffect, useRef, useState, Suspense } from 'react'
import { roleOf } from '../../lib/sharing'
import type { Label, Project, Task } from '../../lib/types'
import { focusInto, IconButton, overlayDepth, playExit, useMediaQuery } from '../../ui'
import { useTabletUi } from '../tablet'
import { navigate } from '../router'
import { ProjectMark } from '../ProjectMark'
import { panelTaskId, setPanelCovering } from '../panel'
import { PanelResizeHandle } from '../sidePanel'
import { SampleNotice } from '../SampleNotice'
import { isSample } from '../../lib/sampleTasks'
import { t } from '../../lib/i18n'
import { AttachmentsRow } from './AttachmentsRow'
import { TaskTimeline } from './TaskTimeline'
import { Facets } from './Facets'
import { FieldsGroup } from './FieldsGroup'
import { BillingSlot } from './BillingSlot'
import { CompletionHistory } from './CompletionHistory'
import { Subtasks } from './Subtasks'
import { TaskActionsMenu } from './TaskActionsMenu'
import { startFocusOn } from '../focus/startFocus'
import { act } from '../actionError'
import { ReadOnlyNote, TaskHead, TaskRelations } from './TaskHead'
import { useFollowing, useOccurrenceView } from './occurrenceView'
import { TaskNotes } from './TaskNotes'
import { originAtFoot, originOf } from '../../lib/taskOrigin'
import { originText } from '../OriginChip'
import { lazy } from '../../lib/lazy'
import { TaskPath } from './TaskPath'
import { useTaskDetail } from './useTaskDetail'

// Publishing a task page is rare: its dialog is not on the first load.
const TaskPageDialog = lazy(() => import('./TaskPageDialog').then((m) => ({ default: m.TaskPageDialog })))

export { AddSubtask } from './Subtasks'
// The habit's page and a day's note show a task note too (habit-notes): from here, so it stays in this chunk.
export { TaskNotes }

export interface TaskDetailProps {
  taskId: string
  /** The task as already read, shown until the detail's own read arrives (no empty first frame). */
  initial?: Task
  /** The panel was closed before this task opened: it slides in (web-app "Overlay motion"). */
  entering?: boolean
  /** Signed-in account; enables the assignee row (task-assignment). */
  userId?: string
  /** Viewer of the task's shared project: values read as text, no Complete or Delete. */
  readOnly?: boolean
  projects: Project[]
  labelMap: Map<string, Label>
  onClose: () => void
  /** The header's Close, when it does more than close (the side panel stays closed, task-side-panel D4); defaults to onClose. */
  onDismiss?: () => void
  /** Open another task (a subtask or the parent). */
  onOpen?: (id: string) => void
  /** Complete / reopen through the list so the "complete parent too" prompt can follow. */
  onToggleComplete?: (task: Task) => void
  /** `dialog`: inside the centred dialog's frame (task-dialog), which owns the motion, focus and the page's inertness. */
  variant?: 'panel' | 'dialog'
}

/** The panel; in All workspaces, under its task's own workspace's feature switches (all-workspaces D5). */
export function TaskDetail(props: TaskDetailProps) {
  return <FeatureScopeProvider value={useWorkspaceIdOfTask(props.taskId)}><TaskDetailBody {...props} /></FeatureScopeProvider>
}

function TaskDetailBody({ taskId, initial, userId, projects, labelMap, onClose, onDismiss, onOpen, onToggleComplete, readOnly: viewer = false, entering = false, variant = 'panel' }: TaskDetailProps) {
  const docked = variant === 'panel'
  const panel = useRef<HTMLElement>(null)
  const m = useTaskDetail({ taskId, initial, readOnly: viewer, projects, labelMap, onClose, onOpen, onToggleComplete, scope: panel })
  // On This occurrence a series' values show without editing them: an edit there
  // goes to the occurrence's record (series-exceptions D5).
  const occurrence = useOccurrenceView(m.task)
  const readOnly = viewer || !!occurrence
  // Under This and following only the series' own fields are edited: the first edit splits it (series-split D6).
  const following = useFollowing(m.task)
  const locked = readOnly || !!following
  // Closing the panel (not switching its task) slides it out on a copy (motion-v2 D5).
  useLayoutEffect(() => {
    const el = panel.current
    return () => { if (docked && panelTaskId() === null) playExit(el, { className: 'panel-exit' }) }
  }, [docked])
  // Below 48 rem the panel is as wide as the page, a sheet over the list (tablet-layouts): while
  // it is on screen the page behind it is inert (setPanelCovering), so focus moves into the
  // panel; closing it puts focus back where it was when the panel opened (panel.ts).
  const covers = !useMediaQuery('(min-width: 48rem)') && docked
  // On a touch tablet the panel floats over the trailing side; a tap outside it closes it (calm-mobile).
  const floating = useTabletUi() && docked
  const shown = !!m.task
  useEffect(() => {
    const el = panel.current
    if (!covers || !shown || !el) return
    setPanelCovering(true, el)
    // A picker or menu opened from the panel keeps focus (a window narrowed with it open).
    if (overlayDepth() === 0) focusInto(el)
    return () => setPanelCovering(false)
  }, [covers, shown])
  // A tap outside a picker or menu opened from the floating panel only closes that
  // picker: overlays close on the press (document, capture), so the depth is read
  // earlier, on the window, and the click that follows on the scrim is let go.
  const pickerOpenAtPress = useRef(false)
  useEffect(() => {
    if (!floating) return
    const onPress = () => { pickerOpenAtPress.current = overlayDepth() > 0 }
    window.addEventListener('pointerdown', onPress, true)
    return () => window.removeEventListener('pointerdown', onPress, true)
  }, [floating])
  // The pinned bottom of the panel: the comment composer renders here while the
  // Comments tab is shown, so it is in view without scrolling (ux-overhaul).
  const [footer, setFooter] = useState<HTMLDivElement | null>(null)
  const { task } = m
  if (!task) return null
  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : undefined
  const open = (id: string) => (onOpen ? onOpen(id) : navigate({ view: 'task', id }))

  return (
    <>
    {floating && <div aria-hidden data-panel-scrim className="fixed inset-0 z-panel" onClick={() => { if (!pickerOpenAtPress.current) onClose() }} />}
    <aside ref={panel} data-detail-for={task.id} data-detail-variant={variant} data-floating={floating || undefined}
      className={!docked ? 'flex min-h-0 w-full flex-1 flex-col bg-surface' : floating
        ? `fixed inset-y-[max(0.75rem,var(--safe-top))] inset-e-[calc(0.75rem+var(--safe-end))] z-panel flex w-[min(30rem,calc(100%-7rem))] flex-col overflow-hidden rounded-surface border border-default bg-surface shadow-3 ${entering ? 'panel-enter' : ''}`
        : `fixed inset-y-0 inset-e-0 z-panel flex w-full flex-col border-s border-default bg-surface pb-safe max-[56.25rem]:pe-safe shadow-3 md:max-w-md min-[56.25rem]:relative min-[56.25rem]:z-auto min-[56.25rem]:w-(--panel-w) min-[56.25rem]:max-w-none min-[56.25rem]:shadow-none ${entering ? 'panel-enter' : ''}`}>
      {docked && !floating && <PanelResizeHandle />}
      {/* Sticky header (ux-overhaul, web-app "Task panel layout"): the checkbox, the title, the menu, Close. */}
      <div data-panel-header className="border-b border-default pt-safe">
        {m.parents.length > 0 && (
          <div className="px-3 pt-2">
            <TaskPath compact
              project={project
                ? { label: project.name, onClick: () => navigate({ view: 'project', id: project.id }), mark: <ProjectMark project={project} /> }
                : { label: t('Inbox'), onClick: () => navigate({ view: 'inbox' }) }}
              parents={m.parents.map((p) => ({ id: p.id, title: p.title }))}
              current={task.title || t('Untitled')}
              onOpen={open}
            />
          </div>
        )}
        {/* px-4: the checkbox shares its left edge with the facet lines' icons below it (sidebar-brand-and-row-grid D5),
            and the path above starts on it too (px-3 and its crumbs' own 4 px).
            py-3: the title's first line, and the checkbox and the actions centred on it, sit in the
            middle of the header; under a path 8 px above, as much as the path has above it. */}
        <div className={`flex items-start gap-2 px-4 pb-3 ${m.parents.length > 0 ? 'pt-2' : 'pt-3'}`}>
        <TaskHead m={m} readOnly={readOnly} completeLocked={locked} projects={projects} size="panel" />
        {/* The actions are 32 px with 20 px icons, as the menu (interface guide: 20 px in headers), and stand
            in a box of the title's first line, as the checkbox does, so they stay on that line however many
            lines the title takes. -me-1.5: the last icon's 20 px box ends on the padding's edge, as the
            checkbox starts on it; the button's own padding hangs into the padding (12 px of a 44 px
            touch target on a coarse pointer). */}
        <div className="-me-1.5 pointer-coarse:-me-3 flex h-(--text-title--line-height) shrink-0 items-center gap-1 self-start" data-panel-actions>
          {/* Start focus in one tap (focus-everywhere D2): beside the menu, for an open task the user can edit. */}
          {!locked && !task.completed_at && !task.deleted_at && (
            <IconButton icon="clock" label={t('Start focus')} size="sm" iconSize="md" onClick={() => act(startFocusOn(task.id))} data-panel-focus className="touch-target" />
          )}
          <TaskActionsMenu m={m} page={false} readOnly={locked} onOpen={onOpen} />
          <IconButton icon="x" label={t('Close')} size="sm" iconSize="md" onClick={onDismiss ?? onClose} data-overlay-close className="touch-target" />
        </div>
        </div>
      </div>
      {viewer && <ReadOnlyNote />}
      {isSample(task) && !readOnly && <SampleNotice />}
      {/* Relative, so absolutely placed descendants (screen-reader labels) scroll and clip
          with the body instead of hanging below the window and scrolling the whole page
          (GitHub issue 395). */}
      <div className="ui-scroller relative min-w-0 flex-1 overflow-y-auto" data-panel-body>
        {/* A docked panel at least 30 rem wide keeps the facts in a column on its right (calm-precise-desktop D2,
            web-app "Task panel layout"); narrower, they come first, above the rest (index.css, data-panel-columns). */}
        <div className="grid min-w-0 gap-4 p-4" data-panel-columns={docked && !floating ? '' : undefined}>
          <div className="min-w-0 empty:hidden" data-panel-relations><TaskRelations m={m} onOpen={onOpen} readOnly={viewer} /></div>
          {/* The properties first and the notes in full after the attachments, so long notes
              never push the facts out of view (task-panel-notes-below, GitHub issue 444). */}
          <div className="min-w-0" data-panel-facts>
            <Facets task={task} userId={userId} readOnly={readOnly} projects={projects} labelMap={labelMap}
              parent={m.parent ?? undefined} childCount={m.children.length} onOpen={onOpen} />
          </div>
          <div className="min-w-0 space-y-4" data-panel-main>
          {/* Custom field values of the task's project (custom-fields). */}
          <FieldsGroup task={task} readOnly={locked} />
          {/* Billable and the billing text, for people with Billing on (billable-tasks). */}
          <BillingSlot task={task} readOnly={locked} />
          <Subtasks task={task} items={m.children} progress={m.progress} readOnly={locked} onToggle={m.toggle} onOpen={onOpen} />
          {/* When a repeating task was done (completion-history). */}
          <CompletionHistory task={task} />
          <AttachmentsRow taskId={task.id} userId={userId} role={roleOf(task.project_id, m.memberships ?? new Map())} dropTarget={panel} />
          <TaskNotes task={task} readOnly={locked} />
          {/* An import's origin without a link, quietly at the foot (import-origin-quiet D1); Remove origin is in the header menu. */}
          {originAtFoot(originOf(task)) && <p className="text-meta text-faint" data-origin-foot>{originText(originOf(task)!)}</p>}
          </div>
        </div>
        <TaskTimeline task={task} userId={userId} readOnly={readOnly} onOpen={onOpen} composerHost={footer} />
      </div>
      <div ref={setFooter} data-panel-footer className="shrink-0 border-t border-default bg-surface px-4 py-3 empty:hidden" />
      {m.pageDialog && <Suspense fallback={null}><TaskPageDialog task={task} status={m.pageStatus ?? null} onClose={() => m.setPageDialog(false)} /></Suspense>}
    </aside>
    </>
  )
}
