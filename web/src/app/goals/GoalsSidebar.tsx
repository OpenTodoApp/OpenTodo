// The sidebar's Goals space (OpenSpec change goals): lists open goals with
// their progress percentage; lazy-loaded like HabitsSidebar.
import { t } from '../../lib/i18n'
import { SidebarGroup, SidebarItem } from '../../ui'
import { navigate, type Route } from '../router'
import { useToday } from '../useViews'
import { useGoalsModel } from './useGoalsModel'

export function GoalsSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const openId = route.view === 'goals' ? route.id : undefined

  return (
    <div data-sidebar-goals>
      {model.open.length > 0 && (
        <SidebarGroup title={t('Active goals')} collapsed={collapsed} testId="sidebar-goals-active">
          {model.open.map((g) => {
            const ev = model.evaluate(g, 'whole')
            const pct = `${Math.round(ev.progress * 100)}%`
            return (
              <div key={g.id}>
                <SidebarItem
                  data-space-goal={g.id}
                  label={g.title || t('Untitled')}
                  active={openId === g.id}
                  collapsed={collapsed}
                  badge={<span className="text-meta tabular-nums text-muted">{pct}</span>}
                  onClick={() => navigate({ view: 'goals', id: g.id })}
                />
              </div>
            )
          })}
        </SidebarGroup>
      )}
    </div>
  )
}
