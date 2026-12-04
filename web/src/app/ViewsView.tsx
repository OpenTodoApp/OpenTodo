// Views overview (`g v`) and the per-view menu shared with the sidebar and the view
// headers (OpenSpec `custom-views`). Every action is an op through lib/views, except
// the start view, which is a per-device preference in local meta.
import { useMemo, useState } from 'react'
import type { View } from '../lib/types'
import { deleteView, evaluateViews, isDashboard, reorderView, setStartView, updateView } from '../lib/views'
import { BUILTIN_VIEWS, favouriteEdges, isFavourite, moveFavourite, setFavourite } from '../lib/favourites'
import { useFavourites } from './useFavourites'
import { BUILTIN_VIEW_ICON, builtinViewName, useBuiltinCounts } from './builtinViews'
import { NamePrompt } from './NamePrompt'
import { NewBoardDialog } from './NewBoardDialog'
import { navigate } from './router'
import { DEFAULT_DISPLAY_OPTIONS } from './display/displayOptions'
import { useStartView, useViewData, useViews } from './useViews'
import { Button, CatalogueIcon, Icon, type IconName, type IconSize, IconPicker, ListGroupHeader, PageBody, PageHeader, ActionMenu, type ActionGroup, type ActionItem } from '../ui'
import { iconPickerSpec } from './menus/stylePickers'
import { Tooltip } from '../ui'
import { openRoutineDraft } from './routines/routineNav'
import { useLabels, useMembershipMap, useProjects, useUserPrefsRow } from '../lib/localData'
import { ruleDraftFromView } from './rules/convertDraft'
import { pinItem } from './menus/pinItem'
import { printItems } from './menus/printItem'
import { t } from '../lib/i18n'
import { act } from './actionError'

// The rule editor is its own chunk with the Rules page (automation-rules D11).

/** The default icon of a view's kind, shown while it has no icon of its own. */
export const viewIcon = (v: View): IconName => (isDashboard(v) ? 'table' : 'list')

/**
 * A view's mark (sidebar-polish D4, custom-views "View icon"): its catalogue icon, or
 * the default icon of its kind for none, while the catalogue loads, and for a name
 * this device does not know (written by a newer client, kept unchanged).
 */
export function ViewMark({ view, size = 'sm', className }: { view: Pick<View, 'kind' | 'icon'>; size?: IconSize; className?: string }) {
  const fallback = <Icon name={viewIcon(view as View)} size={size} className={className} />
  return <span className="inline-flex" data-view-mark={view.icon || undefined}>{view.icon ? <CatalogueIcon name={view.icon} size={size} className={className} fallback={fallback} /> : fallback}</span>
}

export interface ViewMenuActions {
  rename: () => void
  move: (delta: -1 | 1) => unknown
  pin: (pinned: boolean) => unknown
  startView: () => unknown
  remove: () => unknown
  /** Opens the view in display mode (display-mode); offered for list views only. */
  display?: () => unknown
  /** Opens the rule editor prefilled from the view (automation-rules); list views only. */
  rule?: () => unknown
  /** Sets the view's catalogue icon, null for the default (sidebar-polish D4). */
  icon?: (name: string | null) => unknown
}

/**
 * The view menu as data (labels-and-menus D1): every call site (sidebar, views
 * overview, view header, dashboard) renders these groups, so they cannot drift.
 * `peers` are the views it is ordered among (every saved view, in order); `edges`
 * replaces them when the menu is opened from the Favourites group (sidebar-favourites D3).
 */
export function viewMenuGroups(view: View, peers: View[], isStart: boolean, a: ViewMenuActions, edges?: { first: boolean; last: boolean }): ActionGroup[] {
  const i = peers.findIndex((v) => v.id === view.id)
  const first = edges ? edges.first : i <= 0
  const last = edges ? edges.last : i < 0 || i === peers.length - 1
  return [
    { items: [
      { kind: 'action', id: 'rename', label: t('Rename'), icon: 'pencil', onSelect: a.rename },
      // The project menu's icon picker (sidebar-polish D4), inside the same overlay; a Combobox in the palette.
      ...(a.icon ? [iconStep(view, a.icon)] : []),
    ] },
    { items: [
      pinItem(view.pinned, () => a.pin(!view.pinned)),
      { kind: 'check', id: 'start', label: t('Start view on this device'), icon: 'house', checked: isStart, disabled: isStart,
        reason: t('This view opens when the app starts'), onSelect: a.startView },
    ] },
    ...(a.display && !isDashboard(view) ? [{ items: [{ kind: 'action' as const, id: 'display', label: t('Display mode'), icon: 'monitor' as const, onSelect: a.display }] }] : []),
    ...(a.rule && !isDashboard(view) ? [{ items: [{ kind: 'action' as const, id: 'rule', label: t('Make an automation rule'), icon: 'zap' as const, onSelect: a.rule }] }] : []),
    { items: [
      { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: first, reason: t('Already first'), onSelect: () => a.move(-1) },
      { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: last, reason: t('Already last'), onSelect: () => a.move(1) },
    ] },
    { items: [{ kind: 'confirm', id: 'delete', label: t('Delete view'), icon: 'trash-2', tone: 'danger', confirm: {
      title: t('Delete view “{name}”?', { name: view.name }),
      body: t('The view is removed on all your devices. Your tasks are not affected.'),
      confirmLabel: t('Delete view'),
      onConfirm: a.remove,
    } }] },
  ]
}

function iconStep(view: View, pick: (name: string | null) => unknown): ActionItem {
  return { kind: 'step', id: 'icon', label: t('Icon'), icon: 'image', step: {
    title: t('Icon'),
    render: (done, back) => (
      <IconPicker value={view.icon ?? null} onClose={back} noneMark={<Icon name={viewIcon(view)} />}
        onPick={(name) => { act(Promise.resolve(pick(name))); done() }} />
    ),
    palette: iconPickerSpec(view.icon, (name) => act(Promise.resolve(pick(name)))),
  } }
}

/**
 * The view menu shared by every call site; "Rename" opens a NamePrompt owned by the menu.
 * Opened from the Favourites group (`within`), Move up and Move down reorder the favourites.
 */
export function ViewMenu({ view, align = 'end', className = '', within, print }: { view: View; align?: 'start' | 'end'; className?: string; within?: 'favourites'; /** The view's own page offers Print… (print-lists). */ print?: boolean }) {
  const start = useStartView()
  const views = useViews()
  const favourites = useFavourites()
  const isStart = start === `view:${view.id}`
  const [renaming, setRenaming] = useState(false)
  const labels = useLabels()
  const projects = useProjects()
  const inFavourites = within === 'favourites'
  const groups = viewMenuGroups(view, views, isStart, {
    rename: () => setRenaming(true),
    move: (d) => (inFavourites ? moveFavourite('view', view.id, d) : reorderView(view.id, d)),
    pin: (p) => setFavourite('view', view.id, p),
    startView: () => setStartView(`view:${view.id}`),
    remove: () => deleteView(view.id),
    display: () => navigate({ view: 'display', target: { kind: 'view', id: view.id }, options: { ...DEFAULT_DISPLAY_OPTIONS } }),
    rule: () => openRoutineDraft(ruleDraftFromView(view, { labels, projects })),
    icon: (icon) => updateView(view.id, { icon }),
  }, inFavourites ? favouriteEdges(favourites, 'view', view.id) : undefined)
  return (
    <>
      <ActionMenu label={t('Menu for view {name}', { name: view.name })} title={view.name} groups={print ? [...groups, { items: printItems() }] : groups} align={align}
        triggerClassName={`touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised ${className}`} />
      {renaming && (
        <NamePrompt title={t('Rename view')} label={t('View name')} initial={view.name} onCancel={() => setRenaming(false)}
          onSubmit={async (name) => { await updateView(view.id, { name }); setRenaming(false) }} />
      )}
    </>
  )
}

export function ViewsView() {
  const { views, ctx } = useViewData()
  const summaries = useMemo(() => evaluateViews(views, ctx, 0), [views, ctx])
  const [creating, setCreating] = useState(false)
  // Every saved view in its order (custom-views "Pinned views in the sidebar"); a pin only adds it to Favourites.
  const filters = views.filter((v) => !isDashboard(v))
  const dashboards = views.filter(isDashboard)
  // The built-in views (fewer-destinations D2); Assigned to me only where tasks can be assigned: when the account shares a project.
  const prefs = useUserPrefsRow()
  const shared = useMembershipMap().size > 0
  const builtins = BUILTIN_VIEWS.filter((id) => id !== 'assigned' || shared)
  const builtinCounts = useBuiltinCounts()
  const builtinRow = (id: (typeof BUILTIN_VIEWS)[number]) => {
    const name = builtinViewName(id)
    const pinned = isFavourite(prefs, 'list', id)
    const n = builtinCounts?.[id]
    // The saved views' slots (count, Pin, menu) so the Pin buttons line up; a built-in view has no menu.
    return (
      <li key={id} data-builtin-view={id} className="group flex items-center gap-2 rounded-control hover:bg-sunken dark:hover:bg-raised">
        <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-start text-body" onClick={() => navigate({ view: id })}>
          <span className="flex w-5 justify-center text-faint"><Icon name={BUILTIN_VIEW_ICON[id]} size="sm" /></span>
          <span className="truncate font-medium">{name}</span>
          <span className="flex-1" />
          {n !== undefined && <span className="text-meta text-faint" data-builtin-count>{n}</span>}
        </button>
        <Button variant="ghost" size="sm" className="px-2 py-1 text-meta" onClick={() => act(setFavourite('list', id, !pinned))} aria-label={pinned ? t('Unpin {name}', { name }) : t('Pin {name}', { name })}>
          {pinned ? t('Unpin') : t('Pin')}
        </Button>
        <span aria-hidden="true" className="invisible touch-target inline-flex rounded-control px-1.5 py-0.5" data-menu-slot><Icon name="ellipsis" /></span>
      </li>
    )
  }

  const row = (v: View) => {
    const s = summaries.get(v.id)
    return (
      <li key={v.id} className="group flex items-center gap-2 rounded-control hover:bg-sunken dark:hover:bg-raised">
        <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-start text-body" onClick={() => navigate({ view: 'view', id: v.id })}>
          <span className="flex w-5 justify-center text-faint"><ViewMark view={v} /></span>
          <span className="truncate font-medium">{v.name}</span>
          <code className="hidden truncate text-meta text-faint sm:inline">{isDashboard(v) ? t('{n, plural, one {# panel} other {# panels}}', { n: v.panels.length }) : v.query}</code>
          <span className="flex-1" />
          {s && (s.ok ? <span className="text-meta text-faint">{s.count}</span> : <Tooltip label={s.error}><span className="text-meta text-danger">{t('error')}</span></Tooltip>)}
        </button>
        <Button variant="ghost" size="sm" className="px-2 py-1 text-meta" onClick={() => act(setFavourite('view', v.id, !v.pinned))} aria-label={v.pinned ? t('Unpin {name}', { name: v.name }) : t('Pin {name}', { name: v.name })}>
          {v.pinned ? t('Unpin') : t('Pin')}
        </Button>
        <ViewMenu view={v} />
      </li>
    )
  }

  return (
    <PageBody width="form">
      <PageHeader title={t('Views')} help="filters"
        actions={<>
          <Button variant="secondary" size="sm" icon="plus" onClick={() => navigate({ view: 'filter' })}>{t('New view')}</Button>
          <Button variant="primary" size="sm" icon="plus" onClick={() => setCreating(true)}>{t('New dashboard')}</Button>
        </>} />
      <ListGroupHeader title={t('Built-in views')} count={builtins.length} />
      <ul className="mb-5 space-y-0.5">{builtins.map(builtinRow)}</ul>
      {/* Saved views and dashboards (custom-views "Pinned views in the sidebar"), in their order. */}
      <ListGroupHeader title={t('Saved views')} count={filters.length} />
      <ul className="mb-5 space-y-0.5">{filters.map(row)}</ul>
      {filters.length === 0 && <p className="mb-5 px-2 text-body text-faint">{t('None yet. Make one with New view.')}</p>}
      <ListGroupHeader title={t('Dashboards')} count={dashboards.length} />
      <ul className="space-y-0.5">{dashboards.map(row)}</ul>
      {dashboards.length === 0 && <p className="px-2 text-body text-faint">{t('None yet.')}</p>}
      {creating && <NewBoardDialog onCancel={() => setCreating(false)} onCreated={(id) => { setCreating(false); navigate({ view: 'view', id }) }} />}
    </PageBody>
  )
}
