// The Views page (`g v`, custom-views), its own chunk: the view mark and menu it shares with the
// sidebar and the view headers stay in ViewsView, which the shell loads.
import { useMemo, useState } from 'react'
import { evaluateViews, isDashboard } from '../lib/views'
import { BUILTIN_VIEWS, isFavourite, setFavourite } from '../lib/favourites'
import { BUILTIN_VIEW_ICON, builtinViewName, useBuiltinCounts } from './builtinViews'
import { NewBoardDialog } from './NewBoardDialog'
import { navigate } from './router'
import { useViewData } from './useViews'
import { ActionMenu, Button, DESKTOP_HEADER_QUERY, Icon, IconButton, ListGroupHeader, MenuItem, PageBody, PageHeader, Tooltip, useMediaQuery } from '../ui'
import { objectMenu } from './menus/objectMenu'
import { useMembershipMap, useUserPrefsRow } from '../lib/localData'
import { pinItem } from './menus/pinItem'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { useSharing } from '../lib/sharingFeature'
import type { View } from '../lib/types'
import { ViewMark, ViewMenu } from './ViewsView'

export function ViewsView() {
  const { views, ctx } = useViewData()
  const summaries = useMemo(() => evaluateViews(views, ctx, 0), [views, ctx])
  const [creating, setCreating] = useState(false)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  // Every saved view in its order (custom-views "Pinned views in the sidebar"); a pin only adds it to Favourites.
  const filters = views.filter((v) => !isDashboard(v))
  const dashboards = views.filter(isDashboard)
  // The built-in views (fewer-destinations D2); Assigned to me only where tasks can be assigned: when the account shares a project.
  const prefs = useUserPrefsRow()
  const sharing = useSharing().anywhere
  const shared = useMembershipMap().size > 0 && sharing
  const builtins = BUILTIN_VIEWS.filter((id) => id !== 'assigned' || shared)
  const builtinCounts = useBuiltinCounts()
  const builtinRow = (id: (typeof BUILTIN_VIEWS)[number]) => {
    const name = builtinViewName(id)
    const pinned = isFavourite(prefs, 'list', id)
    const n = builtinCounts?.[id]
    // The saved views' row: mark, name, count and a menu, whose one item is Pin to sidebar (menus-one-order: no Pin button on a row).
    return (
      <li key={id} data-builtin-view={id} className="group flex items-center gap-2 rounded-control hover:bg-sunken dark:hover:bg-raised">
        <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-start text-body" onClick={() => navigate({ view: id })}>
          <span className="flex w-5 justify-center text-faint"><Icon name={BUILTIN_VIEW_ICON[id]} size="sm" /></span>
          <span className="truncate font-medium">{name}</span>
          <span className="flex-1" />
          {n !== undefined && <span className="text-meta text-faint" data-builtin-count>{n}</span>}
        </button>
        <ActionMenu label={t('Menu for view {name}', { name })} title={name} align="end"
          groups={objectMenu({ head: [pinItem(pinned, () => act(setFavourite('list', id, !pinned)))] })}
          triggerClassName="touch-target rounded-control px-1.5 py-0.5 text-faint hover:bg-sunken dark:hover:bg-raised" />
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
          <span className="flex-1" />
          {s && (s.ok ? <span className="text-meta text-faint">{s.count}</span> : <Tooltip label={s.error}><span className="text-meta text-danger">{t('error')}</span></Tooltip>)}
        </button>
        {/* Pin to sidebar is in the menu, as for a project or a label (menus-one-order). */}
        <ViewMenu view={v} />
      </li>
    )
  }

  return (
    <PageBody width="form">
      {/* A phone has one add in its bar and New dashboard in the menu, never a button row under the title (header-diet). */}
      <PageHeader title={t('Views')} help="filters" barActions={!desktop}
        actions={desktop ? <>
          <Button variant="secondary" size="sm" icon="plus" onClick={() => navigate({ view: 'filter' })}>{t('New view')}</Button>
          <Button variant="primary" size="sm" icon="plus" onClick={() => setCreating(true)}>{t('New dashboard')}</Button>
        </> : <IconButton icon="plus" size="sm" label={t('New view')} className="touch-target" onClick={() => navigate({ view: 'filter' })} />}
        overflow={desktop ? undefined : <MenuItem label={t('New dashboard')} icon="table" onSelect={() => setCreating(true)} />} />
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
