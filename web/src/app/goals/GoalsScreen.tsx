// The Goals screen (OpenSpec change goals): lists active goals with progress,
// dates and on-pace status, plus a folded Completed group; /goals/<id> opens GoalPage.
import { useState } from 'react'
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, ListGroupHeader, PageBody, PageHeader } from '../../ui'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { GoalForm } from './GoalForm'
import { GoalPage } from './GoalPage'
import { useGoalsModel } from './useGoalsModel'

export function GoalsOff() {
  return (
    <PageBody width="form" data-goals-off>
      <PageHeader title={t('Goals')} />
      <EmptyState title={t('Goals is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'features', page: 'all', anchor: 'goals' })}>{t('Manage features')}</Button>} />
    </PageBody>
  )
}

export default function GoalsScreen({ id }: { id?: string } = {}) {
  const on = useGoalsEnabled()
  const today = useToday()
  const model = useGoalsModel(today)
  const [creating, setCreating] = useState(false)
  const [completedOpen, setCompletedOpen] = useState(false)

  if (!on) return <GoalsOff />
  if (id) return <GoalPage key={id} id={id} />

  return (
    <PageBody width="wide" data-goals-page>
      <PageHeader
        title={t('Goals')}
        help="goals"
        actions={<Button variant="primary" size="sm" icon="plus" onClick={() => setCreating(true)} data-new-goal>{t('New goal')}</Button>}
      />

      {model.open.length === 0 && model.completed.length === 0 && (
        <EmptyState
          title={t('Set a dated target')}
          control={<Button size="sm" variant="primary" onClick={() => setCreating(true)}>{t('New goal')}</Button>}
        />
      )}

      {model.open.length > 0 && (
        <ul className="mb-6 space-y-2" data-goals-list>
          {model.open.map((g) => {
            const ev = model.evaluate(g, 'whole')
            const pct = Math.round(ev.progress * 100)
            return (
              <li key={g.id} data-goal-row={g.id}>
                <button
                  type="button"
                  onClick={() => navigate({ view: 'goals', id: g.id })}
                  className="surface-card flex w-full items-center justify-between gap-4 px-4 py-3 text-start transition-colors hover:bg-hover"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-body font-medium text-default">{g.title}</span>
                    <span className="text-meta text-muted">{g.start_date ?? '–'} → {g.target_date ?? t('Ongoing')}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-meta text-muted">{ev.onPace ? t('On pace') : t('Behind pace')}</span>
                    <span className="text-body font-medium tabular-nums text-strong">{pct}%</span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {model.completed.length > 0 && (
        <section aria-label={t('Completed')}>
          <ListGroupHeader
            title={t('Completed')}
            count={model.completed.length}
            collapsed={!completedOpen}
            onToggle={() => setCompletedOpen((v) => !v)}
          />
          {completedOpen && (
            <ul className="space-y-1.5">
              {model.completed.map((g) => (
                <li key={g.id}>
                  <button type="button" onClick={() => navigate({ view: 'goals', id: g.id })} className="flex w-full items-center justify-between rounded-control px-3 py-2 text-start text-muted hover:bg-hover">
                    <span className="truncate text-body">{g.title}</span>
                    <span className="text-meta">100%</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {creating && <GoalForm goals={model.goals} today={today} onClose={() => setCreating(false)} />}
    </PageBody>
  )
}
