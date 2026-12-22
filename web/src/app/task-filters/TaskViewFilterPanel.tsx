// The Unfinished and In Progress views' filter panel (OpenSpec change
// unfinished-inprogress-filters): the common conditions, then the view's own time
// condition. Same controls as the Completed panel; a small section at a time.
import { useMemo, type ReactNode } from 'react'
import { useAllLabels, useLiveSections, useMembershipMap, useProjects } from '../../lib/localData'
import { useMe } from '../../lib/sharing'
import { INBOX_KEY, NONE_KEY, itemKeywords, projectSource, type PickerItem } from '../../lib/pickerSources'
import {
  DEADLINE_WINDOWS, OVERDUE_BUCKETS, SIDE_VALUES, TYPE_VALUES,
  isFixedGroupLabel, type DeadlineWindow, type OverdueBucket, type SideValue, type TaskViewFilterState, type TaskViewKind, type TypeValue,
} from '../../lib/taskViewFilters'
import { msg, t, translatedMap } from '../../lib/i18n'
import { Button, Combobox, Icon, Input } from '../../ui'

const OVERDUE_LABEL = translatedMap<OverdueBucket>({ '1-7': msg('1–7 days'), '8-30': msg('8–30 days'), 'over-30': msg('Over 30 days') })
const WINDOW_LABEL = translatedMap<DeadlineWindow>({
  today: msg('Due today'), week: msg('Due within 7 days'), month: msg('Due this month'), later: msg('Later'), none: msg('No deadline'),
})

const CHIP = 'touch-target rounded-chip border px-2.5 py-1'
const ON = 'border-strong bg-raised text-strong'
const OFF = 'border-soft text-faint hover:text-muted'

const toggle = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value])

export default function TaskViewFilterPanel({ view, value, onChange, onClear }: {
  view: TaskViewKind
  value: TaskViewFilterState
  onChange: (patch: Partial<TaskViewFilterState>) => void
  onClear: () => void
}) {
  const projects = useProjects()
  const sections = useLiveSections()
  const labels = useAllLabels()
  const memberships = useMembershipMap()
  const me = useMe()

  const liveProjects = useMemo(() => projects.filter((p) => !p.deleted_at), [projects])
  const projectItems = useMemo<PickerItem[]>(() => projectSource(liveProjects, { inbox: true })
    .map((i) => (i.key === INBOX_KEY ? { ...i, label: t('No project') } : i)), [liveProjects])
  const projectName = useMemo(() => new Map(liveProjects.map((p) => [p.id, p.name])), [liveProjects])

  // Sections offered follow the chosen projects; with none chosen, every live section.
  const sectionItems = useMemo<PickerItem[]>(() => {
    const pool = value.projects.length ? sections.filter((s) => value.projects.includes(s.project_id)) : sections
    const sorted = [...pool].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    return [
      { key: NONE_KEY, value: null, label: t('No section'), path: [] },
      ...sorted.map((s) => ({ key: s.id, value: s.id, label: s.name, path: [projectName.get(s.project_id) ?? t('No project')] })),
    ]
  }, [sections, value.projects, projectName])

  const assignees = useMemo(() => {
    const byId = new Map<string, string>()
    for (const m of memberships.values()) {
      for (const member of m.members ?? []) if (!byId.has(member.userId)) byId.set(member.userId, member.name || member.email)
    }
    if (me && !byId.has(me)) byId.set(me, t('You'))
    return [...byId.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [memberships, me])
  const assigneeItems = useMemo<PickerItem[]>(() => [
    { key: NONE_KEY, value: null, label: t('Unassigned'), path: [] },
    ...assignees.map((p) => ({ key: p.id, value: p.id, label: p.name, path: [] })),
  ], [assignees])

  const liveLabels = useMemo(() => labels.filter((l) => !l.deleted_at), [labels])
  const otherLabels = useMemo(() => liveLabels.filter((l) => !isFixedGroupLabel(l.name)), [liveLabels])

  const toggleProject = (item: PickerItem) => {
    const id = item.key === INBOX_KEY ? '' : item.value ?? ''
    const projectsNext = toggle(value.projects, id)
    const pool = projectsNext.length ? sections.filter((s) => projectsNext.includes(s.project_id)) : sections
    const valid = new Set(['', ...pool.map((s) => s.id)])
    onChange({ projects: projectsNext, sections: value.sections.filter((s) => valid.has(s)) })
  }
  const toggleSection = (item: PickerItem) => onChange({ sections: toggle(value.sections, item.key === NONE_KEY ? '' : item.value ?? '') })
  const toggleAssignee = (item: PickerItem) => onChange({ assignees: toggle(value.assignees, item.key === NONE_KEY ? '' : item.value ?? '') })

  const projectSelected = value.projects.map((id) => (id === '' ? INBOX_KEY : id))
  const sectionSelected = value.sections.map((id) => (id === '' ? NONE_KEY : id))
  const assigneeSelected = value.assignees.map((id) => (id === '' ? NONE_KEY : id))

  return (
    <div data-display-panel data-task-view-filter-panel data-task-view-filter={view} className="text-meta">
      <div className="space-y-3 p-3">
        <div data-filter-group="projects">
          <p className="mb-1.5 text-muted">{t('Projects')}</p>
          <Combobox<PickerItem>
            label={t('Projects')} placeholder={t('Add a project…')} emptyText={t('No project matches.')}
            source={projectItems} getKey={(i) => i.key} getLabel={(i) => i.label} getPath={(i) => i.path} getKeywords={itemKeywords}
            multiple selected={projectSelected} pinned={[INBOX_KEY]}
            renderLeading={(i) => <span className="flex h-6 w-6 items-center justify-center text-faint">
              {i.project ? <span className="size-2.5 rounded-full" style={{ background: i.project.color }} /> : <Icon name={i.key === INBOX_KEY ? 'inbox' : 'circle'} />}
            </span>}
            onPick={toggleProject}
          />
          {value.projects.length > 0 && <div className="pt-1"><Button variant="ghost" size="sm" onClick={() => onChange({ projects: [], sections: [] })} data-filter-clear-projects>{t('All projects')}</Button></div>}
        </div>

        <div data-filter-group="sections">
          <p className="mb-1.5 text-muted">{t('Sections')}</p>
          <Combobox<PickerItem>
            label={t('Sections')} placeholder={t('Add a section…')} emptyText={t('No section matches.')}
            source={sectionItems} getKey={(i) => i.key} getLabel={(i) => i.label} getPath={(i) => i.path}
            multiple selected={sectionSelected} pinned={[NONE_KEY]}
            onPick={toggleSection}
          />
        </div>

        <div data-filter-group="assignees">
          <p className="mb-1.5 text-muted">{t('Assignee')}</p>
          <Combobox<PickerItem>
            label={t('Assignee')} placeholder={t('Add an assignee…')} emptyText={t('No member matches.')}
            source={assigneeItems} getKey={(i) => i.key} getLabel={(i) => i.label} getPath={(i) => i.path}
            multiple selected={assigneeSelected} pinned={[NONE_KEY]}
            onPick={toggleAssignee}
          />
        </div>

        <div data-filter-group="labels">
          <p className="mb-1.5 text-muted">{t('Labels')}</p>
          <LabelGroup title={t('Type')} group="type">
            {TYPE_VALUES.map((v) => {
              const on = value.labelTypes.includes(v)
              return <button key={v} type="button" aria-pressed={on} data-label-type={v} onClick={() => onChange({ labelTypes: toggle(value.labelTypes, v as TypeValue) })}
                className={`${CHIP} ${on ? ON : OFF}`}>{v}</button>
            })}
          </LabelGroup>
          <LabelGroup title={t('Side')} group="side">
            {SIDE_VALUES.map((v) => {
              const on = value.labelSides.includes(v)
              return <button key={v} type="button" aria-pressed={on} data-label-side={v} onClick={() => onChange({ labelSides: toggle(value.labelSides, v as SideValue) })}
                className={`${CHIP} ${on ? ON : OFF}`}>{v}</button>
            })}
          </LabelGroup>
          {otherLabels.length > 0 && (
            <LabelGroup title={t('Other labels')} group="other">
              {otherLabels.map((l) => {
                const on = value.labels.includes(l.id)
                return <button key={l.id} type="button" aria-pressed={on} data-label-other={l.id} onClick={() => onChange({ labels: toggle(value.labels, l.id) })}
                  className={`${CHIP} ${on ? ON : OFF}`}>{l.name}</button>
              })}
            </LabelGroup>
          )}
        </div>

        <div data-filter-group="deadline">
          <p className="mb-1.5 text-muted">{t('Required completion date')}</p>
          <div className="flex items-center gap-2">
            <Input type="date" value={value.deadlineFrom} max={value.deadlineTo || undefined} aria-label={t('Deadline from')} data-deadline-from
              className="w-full py-1 text-meta" onChange={(e) => onChange({ deadlineFrom: e.target.value })} />
            <span className="text-faint">–</span>
            <Input type="date" value={value.deadlineTo} min={value.deadlineFrom || undefined} aria-label={t('Deadline to')} data-deadline-to
              className="w-full py-1 text-meta" onChange={(e) => onChange({ deadlineTo: e.target.value })} />
          </div>
        </div>

        {view === 'unfinished' ? (
          <div data-filter-group="overdue">
            <p className="mb-1.5 text-muted">{t('Days overdue')}</p>
            <div role="group" aria-label={t('Days overdue')} className="flex flex-wrap gap-1.5">
              {OVERDUE_BUCKETS.map((b) => {
                const on = value.overdue.includes(b)
                return <button key={b} type="button" aria-pressed={on} data-overdue-bucket={b} onClick={() => onChange({ overdue: toggle(value.overdue, b) })}
                  className={`${CHIP} ${on ? ON : OFF}`}>{OVERDUE_LABEL[b]}</button>
              })}
            </div>
          </div>
        ) : (
          <div data-filter-group="deadline-window">
            <p className="mb-1.5 text-muted">{t('Due')}</p>
            <div role="group" aria-label={t('Due')} className="flex flex-wrap gap-1.5">
              {DEADLINE_WINDOWS.map((w) => {
                const on = value.deadlineWindows.includes(w)
                return <button key={w} type="button" aria-pressed={on} data-deadline-window={w} onClick={() => onChange({ deadlineWindows: toggle(value.deadlineWindows, w) })}
                  className={`${CHIP} ${on ? ON : OFF}`}>{WINDOW_LABEL[w]}</button>
              })}
            </div>
          </div>
        )}
      </div>
      <div className="flex justify-end border-t border-soft p-2">
        <Button variant="ghost" size="sm" onClick={onClear} data-task-view-clear>{t('Clear filters')}</Button>
      </div>
    </div>
  )
}

function LabelGroup({ title, group, children }: { title: string; group: string; children: ReactNode }) {
  return (
    <div className="mb-1.5" data-label-group={group}>
      <span className="mb-1 block text-hint text-faint">{title}</span>
      <div role="group" aria-label={title} className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}
