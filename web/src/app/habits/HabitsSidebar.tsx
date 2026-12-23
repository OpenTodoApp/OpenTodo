// The sidebar's Habits space (OpenSpec change habits-space, design D5): under Habits
// (drawn by the sidebar itself), one group per part of the day with an open habit, then
// the folded Graduated group, grouped as the Habits screen groups them. Each row is the
// habit's colour, its title and today's mark, named with the mark's meaning; no row
// menu, a habit's actions are on its page. A lazy chunk, local data only: right offline,
// and a check-in from another device shows after sync.
import { useState } from 'react'
import { dayStateOf } from '../../lib/habitDay'
import { shownState, type HabitOptions } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { type HueName, SidebarGroup, SidebarItem } from '../../ui'
import type { Route } from '../router'
import { useToday } from '../useViews'
import { openHabit } from './HabitRow'
import { GROUP_TITLE, useHabitsModel } from './useHabitsModel'

export type TodayMark = 'done' | 'due' | null

/** Today's mark (D5): done or the tiny version, due and not yet kept, or nothing when today has no occurrence. */
export function todayMarkOf(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions): TodayMark {
  const s = shownState({ date: today, state: dayStateOf(series, rows, today, today, opts) }, today)
  return s === 'done' || s === 'tiny' ? 'done' : s === 'pending' || s === 'partial' ? 'due' : null
}

function HabitItem({ habit, mark, hue, active, collapsed }: { habit: Task; mark: TodayMark; hue: HueName; active: boolean; collapsed: boolean }) {
  const title = habit.title || t('Untitled')
  const name = mark === 'done' ? t('{habit}, done today', { habit: title }) : mark === 'due' ? t('{habit}, due today', { habit: title }) : title
  return (
    <SidebarItem data-space-habit={habit.id} data-hue={hue} label={title} aria-label={name} active={active} collapsed={collapsed}
      leading={<span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" aria-hidden="true" />}
      badge={mark && <span data-today-mark={mark} aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 rounded-full border-2 border-hue-solid ${mark === 'done' ? 'bg-hue-solid' : ''}`} />}
      onClick={() => openHabit(habit.id)} />
  )
}

export function HabitsSidebar({ route, collapsed }: { route: Route; collapsed: boolean }) {
  const today = useToday()
  const model = useHabitsModel(today, today)
  const [graduatedOpen, setGraduatedOpen] = useState(false)
  const openId = route.view === 'habits' ? route.id : undefined
  const row = (x: Task) => (
    <div key={x.id}><HabitItem habit={x} mark={todayMarkOf(x, model.rowsOf(x), today, model.opts)} hue={model.hue(x)} active={openId === x.id} collapsed={collapsed} /></div>
  )
  return (
    <div data-sidebar-habits>
      {model.groups.map(({ g, items }) => (
        <SidebarGroup key={g} title={GROUP_TITLE[g]()} collapsed={collapsed} testId={`sidebar-habits-${g}`}>{items.map(row)}</SidebarGroup>
      ))}
      {model.graduated.length > 0 && (
        <SidebarGroup title={t('Graduated')} collapsible open={graduatedOpen} onToggle={() => setGraduatedOpen(!graduatedOpen)} count={model.graduated.length}
          collapsed={collapsed} testId="sidebar-habits-graduated">{model.graduated.map(row)}</SidebarGroup>
      )}
    </div>
  )
}
