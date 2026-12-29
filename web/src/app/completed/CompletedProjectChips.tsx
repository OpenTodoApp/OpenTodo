// Completed's quick project chips (OpenSpec change completed-by-day-and-project, issue #3303):
// one chip per project with completions, turning it off and on for this device. They write
// the same narrowing as Display options' project list; loaded with the view, offline too.
import { useMemo } from 'react'
import { setCompletedDisplay, toggleCompletedProject, type CompletedDisplay } from '../../lib/completedDisplay'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'

export default function CompletedProjectChips({ tasks, projects, value }: { tasks: readonly Task[]; projects: readonly Project[]; value: CompletedDisplay }) {
  const present = useMemo(() => {
    const seen = new Set<string>()
    for (const tk of tasks) if (tk.completed_at !== null && !tk.deleted_at) seen.add(tk.project_id ?? '')
    const order = new Map(projects.map((p, i) => [p.id, i]))
    return [...seen].filter((k) => k === '' || order.has(k)).sort((a, b) => (a === '' ? 1 : b === '' ? -1 : order.get(a)! - order.get(b)!))
  }, [tasks, projects])
  if (present.length < 2) return null
  const byId = new Map(projects.map((p) => [p.id, p]))
  const on = (k: string) => value.projects.length === 0 || value.projects.includes(k)
  return (
    <div role="group" aria-label={t('Projects')} className="mb-2 flex flex-wrap gap-1.5" data-completed-chips>
      {present.map((k) => {
        const p = byId.get(k)
        return (
          <button key={k || 'inbox'} type="button" aria-pressed={on(k)} data-completed-chip={k || 'inbox'}
            onClick={() => setCompletedDisplay({ projects: toggleCompletedProject(value, k, present) })}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-meta ${on(k) ? 'border-strong bg-raised text-strong' : 'border-default text-muted'}`}>
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: p?.color ?? 'currentColor' }} />
            {p?.name ?? t('No project')}
          </button>
        )
      })}
    </div>
  )
}
