// A project's Calendar layout (OpenSpec change calendar-clarity, design D5): the
// Calendar in the mode last used (Day, Week, Month, Quarter, Plan or Year), narrowed to the project
// and its sub-projects, inside the project page. The project header stays, with the
// calendar's range controls among its actions and its options in a menu beside them;
// the range is the page's own state, so moving through weeks never leaves the project.
// Loaded only when a project shows this layout.
import { Suspense, useMemo, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { readCalendarMode, type CalendarMode } from '../../lib/calendarMode'
import { t } from '../../lib/i18n'
import { useProjects } from '../../lib/localData'
import { descendants } from '../../lib/tree'
import type { Project } from '../../lib/types'
import { DESKTOP_HEADER_QUERY, Menu, MenuGroup, MenuItem, MenuSeparator, useMediaQuery } from '../../ui'
import type { ProjectViewMode } from '../../lib/sections'
import { LAYOUT_LABEL, LAYOUTS, LayoutTrigger } from '../task-list/ListChrome'
import { CalendarView } from '../CalendarView'
import { ProjectHeader } from '../ProjectHeader'
import { useShortcutScope } from '../shortcuts'
import { CalendarScopeProvider, type CalendarHeaderParts, type CalendarScope } from './scope'

const PlanView = lazy(() => import('../PlanView').then((m) => ({ default: m.PlanView })))
const MonthView = lazy(() => import('../MonthView').then((m) => ({ default: m.MonthView })))
const QuarterView = lazy(() => import('../QuarterView'))

export default function ProjectCalendar({ project, userId, onCycle, onChoose }: {
  project: Project
  userId?: string
  /** `v`: the next layout. */
  onCycle: () => void
  /** A layout chosen from the display menu. */
  onChoose: (m: ProjectViewMode) => void
}) {
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [range, setRange] = useState<{ mode: CalendarMode; date?: string }>(() => ({ mode: readCalendarMode() }))
  const projects = useProjects()
  const ids = useMemo(() => new Set([project.id, ...descendants(project.id, projects)]), [project.id, projects])
  // `v` cycles the layouts here too: the list's keys are not mounted under this layout.
  useShortcutScope('view', { 'project.view-mode': () => onCycle() }, { view: 'project' })
  const scope = useMemo<CalendarScope>(() => ({
    projectId: project.id,
    projectIds: ids,
    go: (mode, date) => setRange({ mode, date }),
    header: (parts: CalendarHeaderParts) => {
      // One display button, "Calendar ▾": the layouts, then the calendar's own options (header-diet).
      const display = (
        <Menu kind="menu" label={t('Display options')} namedByContent align="end" width="sm:w-64" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target"
          triggerProps={{ 'data-calendar-options': '', 'data-display-trigger': '' }} trigger={<LayoutTrigger mode="calendar" />}>
          <MenuGroup label={t('Layout')}>
            {LAYOUTS.map((m) => <MenuItem key={m} label={LAYOUT_LABEL[m]} checked={m === 'calendar'} radio data-layout={m} onSelect={() => onChoose(m)} />)}
          </MenuGroup>
          <MenuSeparator />
          {parts.overflow}
        </Menu>
      )
      // A phone's bar holds the same actions as the other layouts: the display button, then the project menu (Share among its items).
      // The range ("December 2026", "12 – 18 May") after the navigation on a wide screen, where the
      // subtitle is not drawn; a phone's bar shows it under the project's name (#4241).
      const secondary = desktop
        ? <>{parts.actions}<h2 className="min-w-0 truncate text-body font-semibold text-strong" data-calendar-range>{parts.title}</h2></>
        : parts.actions
      return <ProjectHeader project={project} userId={userId} display={display} subtitle={parts.title} lead={parts.meta}
        phone={desktop ? undefined : { slots: display, groups: [] }} secondary={secondary} />
    },
  }), [project, userId, ids, desktop, onChoose])
  const { mode, date } = range
  return (
    <CalendarScopeProvider scope={scope}>
      <div data-project-calendar={project.id} className="contents">
        {mode === 'month' ? <Suspense fallback={null}><MonthView date={date} /></Suspense>
          : mode === 'quarter' ? <Suspense fallback={null}><QuarterView date={date} /></Suspense>
          : mode === 'plan' ? <Suspense fallback={null}><PlanView date={date} /></Suspense>
          : <CalendarView mode={mode} date={date} />}
      </div>
    </CalendarScopeProvider>
  )
}
