// The sidebar's Goals space (OpenSpec change goals): lists open goals with
// their progress percentage, sub-goals under their parent, which folds on this
// device ("Sub-goals in the sidebar"); lazy-loaded like HabitsSidebar.
import { useMemo, type KeyboardEvent } from 'react'
import { t } from '../../lib/i18n'
import { useMeta } from '../../lib/localData'
import { Icon, SidebarGroup, SidebarItem } from '../../ui'
import { navigate, type Route } from '../router'
import { useToday } from '../useViews'
import { FOLDED_GOALS_KEY, goalTreeRows, toggleFoldedGoal } from '../../lib/goalTree'
import { useGoalsModel } from './useGoalsModel'

const NONE: string[] = []
/** The project tree's indentation and cap, so both trees read alike. */
const INDENT_REM = 1
const MAX_INDENT = 3

export function GoalsSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const openId = route.view === 'goals' ? route.id : undefined
  const stored = useMeta<string[]>(FOLDED_GOALS_KEY, NONE)
  const rows = useMemo(() => goalTreeRows(model.open, new Set(stored), openId), [model.open, stored, openId])

  /** Left folds, Right unfolds, as in the project tree. */
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, id: string, parent: boolean, folded: boolean) => {
    if (!parent || e.altKey || e.metaKey || e.ctrlKey) return
    const fold = e.key === 'ArrowLeft' ? true : e.key === 'ArrowRight' ? false : null
    if (fold === null || fold === folded) return
    e.preventDefault()
    void toggleFoldedGoal(id, fold)
  }

  return (
    <div data-sidebar-goals>
      {rows.length > 0 && (
        <SidebarGroup title={t('Active goals')} collapsed={collapsed} testId="sidebar-goals-active">
          <ul role="tree" aria-label={t('Active goals')}>
            {rows.map(({ goal: g, depth, parent, folded }) => {
              const ev = model.evaluate(g, 'whole')
              const pct = `${Math.round(ev.progress * 100)}%`
              const name = g.title || t('Untitled')
              const levels = collapsed ? 0 : Math.min(depth, MAX_INDENT)
              return (
                <li key={g.id} role="treeitem" aria-level={depth + 1} aria-expanded={parent ? !folded : undefined} data-goal-row={g.id}
                  className="flex items-center" style={{ paddingInlineStart: `${levels * INDENT_REM}rem` }}>
                  {!collapsed && (
                    <span className="flex h-6 w-4 shrink-0 items-center justify-center pointer-coarse:w-9">
                      {parent && (
                        <button type="button" tabIndex={-1} aria-label={folded ? t('Expand {name}', { name }) : t('Collapse {name}', { name })}
                          data-goal-fold={g.id} onClick={() => void toggleFoldedGoal(g.id)}
                          className="flex h-5 w-4 items-center justify-center rounded-chip text-meta text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised pointer-fine:-mx-1 pointer-fine:h-6 pointer-fine:w-6 pointer-coarse:-mx-1 pointer-coarse:-my-2.5 pointer-coarse:h-11 pointer-coarse:w-11">
                          <Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${folded ? '' : 'rotate-90'}`} />
                        </button>
                      )}
                    </span>
                  )}
                  <SidebarItem
                    data-space-goal={g.id}
                    label={name}
                    depth={depth}
                    active={openId === g.id}
                    collapsed={collapsed}
                    badge={<span className="text-meta tabular-nums text-muted">{pct}</span>}
                    onClick={() => navigate({ view: 'goals', id: g.id })}
                    onKeyDown={(e) => onKey(e, g.id, parent, folded)}
                  />
                </li>
              )
            })}
          </ul>
        </SidebarGroup>
      )}
    </div>
  )
}
