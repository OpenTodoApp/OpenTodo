// The project menu, whole (OpenSpec change sidebar-project-menu): one hook builds it for
// the project header and for the project's sidebar row, so both offer the same items with
// the same handlers and dialogs (labels-and-menus D1). The page adds its own items around
// the panels group (Show completed tasks, Print…) and its layout's groups. A sidebar row
// passes `active` only while its menu is open, so a long sidebar keeps no live queries
// for menus nobody opened.
import { type ReactNode, Suspense, useMemo, useState } from 'react'
import { preloadable } from '../../lib/lazy'
import { Skeleton, type ActionGroup, type ActionItem } from '../../ui'
import { useMembership, useProjects, useUserPrefsRow } from '../../lib/localData'
import { anytimeDecidedBy } from '../../lib/anytimeProjects'
import { billingOn } from '../../lib/billing'
import { useProjectPrefsRow } from '../../lib/liveData'
import { setFavourite } from '../../lib/favourites'
import { t } from '../../lib/i18n'
import { canEditProject, canManageMembers } from '../../lib/sharing'
import { useSharing } from '../../lib/sharingFeature'
import { useMethodMode } from '../../lib/method/mode'
import { keysOf } from '../../lib/shortcuts'
import { openAssistantWith, useAssistantStatus } from '../../lib/assistantStatus'
import type { Project } from '../../lib/types'
import { DEFAULT_DISPLAY_OPTIONS } from '../display/displayOptions'
import { closePanel, openPanel, usePanelOccupantKey } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { pinnedListItems } from './pinnedListItem'
import { moveTargets, projectMenuGroups } from './projectMenu'
import { navigate, useRoute } from '../router'
import { openConnections, useConnected } from '../signals'
import { useIsFavourite } from '../useFavourites'
import { useOtherWorkspaces } from '../workspaceNav'
import { PanelBoundary } from '../PanelBoundary'

// The menu's dialogs and the Activity and History panels are not on the first load.
const FieldsDialog = preloadable(() => import('../FieldsDialog').then((m) => ({ default: m.FieldsDialog })))
const DeskDialog = preloadable(() => import('../desk/DeskDialog').then((m) => ({ default: m.DeskDialog })))
const ProjectActivity = preloadable(() => import('../ProjectActivity').then((m) => ({ default: m.ProjectActivity })))
const HistoryPanel = preloadable(() => import('../HistoryPanel').then((m) => ({ default: m.HistoryPanel })))
const ShareDialog = preloadable(() => import('../ShareDialog').then((m) => ({ default: m.ShareDialog })))
const DuplicateProjectDialog = preloadable(() => import('../TemplateDialogs').then((m) => ({ default: m.DuplicateProjectDialog })))
const SaveTemplateDialog = preloadable(() => import('../TemplateDialogs').then((m) => ({ default: m.SaveTemplateDialog })))
/** Fetches them ahead (the shell, once idle). */
export const preloadProjectMenu = () => Promise.all([FieldsDialog.preload(), ProjectActivity.preload(), HistoryPanel.preload(), ShareDialog.preload(), DuplicateProjectDialog.preload(), SaveTemplateDialog.preload()])

const ACTIVITY_PANEL = 'project-activity'
const HISTORY_PANEL = 'project-history'

export interface ProjectMenuPage {
  /** Items the page puts last in the panels group (Print…). */
  after?: ActionItem[]
  /** The layout's groups (a board's Colour by, calendar-clarity D3). */
  extra?: ActionGroup[]
  /** The open tasks the page already counts; the confirmations read it themselves without. */
  openTasks?: number
  /** The Public badge's count, which the share dialog updates (public-links). */
  onPublicLinks?: (n: number) => void
}

export function useProjectMenu(project: Project, o: { userId?: string; rename: () => void; active?: boolean; page?: ProjectMenuPage; /** A sidebar row's Move up and Move down. */ moves?: ActionItem[] }) {
  const active = o.active ?? true
  const membership = useMembership(project.id)
  const role = membership?.role ?? 'owner'
  const editable = canEditProject(role)
  // Whether Share is offered (sharing-switch D3); a public link or a waiting invite link is the header's to add.
  const shares = useSharing().inProject(project.id)
  const [sharing, setSharing] = useState<false | true | 'public'>(false)
  const [dialog, setDialog] = useState<'duplicate' | 'template' | 'fields' | 'desk' | null>(null)
  const projects = useProjects()
  const targets = useMemo(() => (active ? moveTargets(project, projects) : []), [active, projects, project])
  const subCount = useMemo(() => projects.filter((p) => p.parent_id === project.id && !p.deleted_at).length, [projects, project.id])
  // The sub-projects a sort orders: live and not archived (sort-projects-by-name).
  const shownSubs = useMemo(() => projects.filter((p) => p.parent_id === project.id && !p.deleted_at && !p.archived).length, [projects, project.id])
  const decidedBy = useMemo(() => (active ? anytimeDecidedBy(project, projects) : undefined), [active, projects, project])
  const pinned = useIsFavourite('project', project.id)
  const otherWorkspaces = useOtherWorkspaces()
  const mode = useMethodMode()
  const prefs = useUserPrefsRow()
  const projectPrefs = useProjectPrefsRow(active ? project.id : null)
  const reviewEvery = projectPrefs?.review_every
  const connected = useConnected('project', active ? project.id : undefined)
  const assistantAvailable = !!useAssistantStatus()?.available
  const occupant = usePanelOccupantKey()
  const route = useRoute()
  // Archiving or deleting the project on screen goes to the Inbox; from another page the page stays.
  const left = () => { if (route.view === 'project' && route.id === project.id) navigate({ view: 'inbox' }) }

  // Activity and History are occupants of the shell's panel slot (app-shell "The panel slot has an address").
  const showActivity = () => (occupant === ACTIVITY_PANEL ? closePanel() : openPanel(ACTIVITY_PANEL, () => <PanelFrame title={t('Activity')} testId="project-activity"><Suspense fallback={<Skeleton shape="row" count={4} />}><ProjectActivity project={project} /></Suspense></PanelFrame>))
  const showHistory = () => (occupant === HISTORY_PANEL ? closePanel() : openPanel(HISTORY_PANEL, () => <PanelFrame title={t('History')} testId="project-history"><Suspense fallback={<Skeleton shape="row" count={4} />}><HistoryPanel entity="project" id={project.id} readOnly={!editable} embedded /></Suspense></PanelFrame>))

  const panels: ActionGroup = { items: [
    { kind: 'action', id: 'activity', label: t('Activity'), icon: 'history', shortcut: keysOf('project.activity'), onSelect: showActivity },
    { kind: 'action', id: 'history', label: t('History'), icon: 'rotate-ccw', onSelect: showHistory },
    // What links with the project (notes-graph D3), offered while something does.
    ...(connected ? [{ kind: 'action' as const, id: 'connections', label: t('Show connections'), icon: 'waypoints' as const, onSelect: () => openConnections('project', project.id) }] : []),
    // The project's routines on the Routines page (routines-shared D12).
    { kind: 'action', id: 'routines', label: t('Routines'), icon: 'zap', onSelect: () => navigate({ view: 'rules', project: project.id }) },
    // What's next? (assistant-in-context): the project-next skill on this project, while the assistant is available.
    ...(assistantAvailable ? [{ kind: 'action' as const, id: 'assistant-next', label: t('What’s next?'), icon: 'sparkles' as const,
      onSelect: () => openAssistantWith({ skill: 'project-next', text: t.plain('What’s next in “{name}”?', { name: project.name }), send: true }) }] : []),
    // Display mode (display-mode D6): the project in large type, without the shell.
    { kind: 'action', id: 'display', label: t('Show on a display'), icon: 'monitor', onSelect: () => navigate({ view: 'display', target: { kind: 'project', id: project.id }, options: { ...DEFAULT_DISPLAY_OPTIONS } }) },
    ...(project.archived ? [] : pinnedListItems(`project:${project.id}`)),
    ...(o.page?.after ?? []),
  ] }
  // Every role gets the copies (project-templates D6); editing items follow the role inside projectMenuGroups.
  const groups: ActionGroup[] = projectMenuGroups(project, { role, shared: !!membership, notifyChanges: !!projectPrefs?.notify_changes, targets, subCount, shownSubs, openTasks: o.page?.openTasks, pinned, workspaces: otherWorkspaces, mode, reviewEvery, anytimeDecidedBy: decidedBy, billing: billingOn(prefs), moves: o.moves, groups: [...(o.page?.extra ?? []), panels] },
    { rename: o.rename, duplicate: () => setDialog('duplicate'), saveTemplate: () => setDialog('template'), fields: () => setDialog('fields'), desk: () => setDialog('desk'), pin: () => setFavourite('project', project.id, !pinned), left })
  const dialogs: ReactNode = <PanelBoundary><Suspense fallback={null}>
    {sharing && <ShareDialog project={project} userId={o.userId ?? ''} cached={membership ?? undefined} section={sharing === 'public' ? 'public' : undefined}
      onPublicLinks={o.page?.onPublicLinks} onClose={() => setSharing(false)} />}
    {dialog === 'duplicate' && <DuplicateProjectDialog project={project} shared={!!membership} onClose={() => setDialog(null)} />}
    {dialog === 'template' && <SaveTemplateDialog project={project} onClose={() => setDialog(null)} />}
    {dialog === 'fields' && <FieldsDialog project={project} onClose={() => setDialog(null)} />}
    {dialog === 'desk' && <DeskDialog project={project} role={role} onClose={() => setDialog(null)} />}
  </Suspense></PanelBoundary>
  // Share project, or Members for a role that only sees them: the header's button, as a menu item (#1905).
  const shareItem: ActionItem = { kind: 'action', id: 'share', label: canManageMembers(role) ? t('Share project…') : t('Members'), icon: 'users', onSelect: () => setSharing(true) }
  return { groups, dialogs, membership, role, editable, shares, shareItem, share: (section?: 'public') => setSharing(section ?? true), fields: () => setDialog('fields'), activity: showActivity }
}
