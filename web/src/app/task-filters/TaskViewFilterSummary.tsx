// Active query conditions of the Unfinished and In Progress views (OpenSpec change
// unfinished-inprogress-filters): shown at the top of the page while any condition
// narrows the list, with the live result count and Clear filters. The value of each
// selected id is read from local rows so the chips keep their names across sync.
import { useMemo } from 'react'
import { useAllLabels, useLiveSections, useMembershipMap, useProjects } from '../../lib/localData'
import { t, msg, translatedMap } from '../../lib/i18n'
import type { OverdueBucket, DeadlineWindow, TaskViewFilterState, TaskViewKind } from '../../lib/taskViewFilters'
import { Button } from '../../ui'

const OVERDUE_LABEL = translatedMap<OverdueBucket>({ '1-7': msg('1–7 days'), '8-30': msg('8–30 days'), 'over-30': msg('Over 30 days') })
const WINDOW_LABEL = translatedMap<DeadlineWindow>({
  today: msg('Due today'), week: msg('Due within 7 days'), month: msg('Due this month'), later: msg('Later'), none: msg('No deadline'),
})

export function TaskViewFilterSummary({ view, value, resultCount, onClear }: {
  view: TaskViewKind
  value: TaskViewFilterState
  /** The rows the list shows after the conditions. */
  resultCount: number
  onClear: () => void
}) {
  const projects = useProjects()
  const sections = useLiveSections()
  const labels = useAllLabels()
  const memberships = useMembershipMap()

  const parts = useMemo(() => {
    const out: string[] = []
    if (value.query.trim()) out.push(t('Keyword: {query}', { query: value.query.trim() }))
    if (value.projects.length) {
      const names = value.projects.map((id) => id === '' ? t('No project') : projects.find((p) => p.id === id)?.name ?? t('Project'))
      out.push(t('Projects: {names}', { names: names.join(', ') }))
    }
    if (value.sections.length) {
      const names = value.sections.map((id) => id === '' ? t('No section') : sections.find((s) => s.id === id)?.name ?? t('Section'))
      out.push(t('Sections: {names}', { names: names.join(', ') }))
    }
    if (value.assignees.length) {
      const byId = new Map<string, string>()
      for (const m of memberships.values()) for (const member of m.members ?? []) if (!byId.has(member.userId)) byId.set(member.userId, member.name || member.email)
      const names = value.assignees.map((id) => id === '' ? t('Unassigned') : byId.get(id) ?? t('Member'))
      out.push(t('Assignee: {names}', { names: names.join(', ') }))
    }
    if (value.labelTypes.length || value.labelSides.length || value.labels.length) {
      const labelNames = value.labels.map((id) => labels.find((l) => l.id === id)?.name).filter((x): x is string => !!x)
      const groups = [
        value.labelTypes.length ? t('Type: {values}', { values: value.labelTypes.join(', ') }) : '',
        value.labelSides.length ? t('Side: {values}', { values: value.labelSides.join(', ') }) : '',
        ...labelNames,
      ].filter(Boolean)
      out.push(t('Labels: {names}', { names: groups.join(' · ') }))
    }
    if (value.deadlineFrom || value.deadlineTo) {
      const from = value.deadlineFrom || '…'
      const to = value.deadlineTo || '…'
      out.push(t('Required completion date: {range}', { range: `${from} – ${to}` }))
    }
    if (view === 'unfinished' && value.overdue.length) {
      out.push(t('Days overdue: {values}', { values: value.overdue.map((x) => OVERDUE_LABEL[x]).join(', ') }))
    }
    if (view === 'in-progress' && value.deadlineWindows.length) {
      out.push(t('Due: {values}', { values: value.deadlineWindows.map((x) => WINDOW_LABEL[x]).join(', ') }))
    }
    return out
  }, [view, value, projects, sections, labels, memberships])

  return (
    <div data-task-filter-summary data-task-view-filter={view} role="region" aria-label={t('Active filters')}
      className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control border border-default bg-surface px-2 py-1.5 text-meta">
      <span className="text-muted">{t('Filters:')}</span>
      {parts.map((part, i) => <span key={i} data-filter-chip className="max-w-full truncate rounded-chip bg-sunken px-2 py-0.5 text-default" title={part}>{part}</span>)}
      <span data-result-count className="ms-auto shrink-0 text-muted">{t('{n, plural, one {# task} other {# tasks}}', { n: resultCount })}</span>
      <Button variant="ghost" size="sm" className="shrink-0" onClick={onClear} data-clear-task-view-filters>{t('Clear filters')}</Button>
    </div>
  )
}
