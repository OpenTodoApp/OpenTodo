// Compact goal trackers for Today (pinned_to_today) and the Habits overview
// (habit-linked goals when both Habits and Goals are on).
import { useGoalsEnabled } from '../../lib/goalPrefs'
import { t } from '../../lib/i18n'
import { navigate } from '../router'
import { useGoalsModel } from './useGoalsModel'

/** Renders nothing, and reads no goal data, while Goals is off (spec: zero footprint). */
export function GoalTrackerStrip({ today, scope }: { today: string; scope: 'today' | 'habits' }) {
  const on = useGoalsEnabled()
  return on ? <GoalTrackerList today={today} scope={scope} /> : null
}

function GoalTrackerList({ today, scope }: { today: string; scope: 'today' | 'habits' }) {
  const model = useGoalsModel(today)
  const list = scope === 'today' ? model.pinnedToToday : model.habitLinked
  if (list.length === 0) return null

  return (
    <section aria-label={t('Goals')} className="mb-4 px-2 max-md:px-0" data-goal-trackers={scope}>
      <button type="button" onClick={() => navigate({ view: 'goals' })} className="mb-1.5 rounded-control text-meta font-medium text-muted hover:text-default">
        {t('Goals')}
      </button>
      <ul className="flex flex-wrap gap-2">
        {list.map((g) => {
          const ev = model.evaluate(g, 'whole')
          const pct = Math.round(ev.progress * 100)
          return (
            <li key={g.id} data-goal-tracker={g.id}>
              <button
                type="button"
                onClick={() => navigate({ view: 'goals', id: g.id })}
                className="surface-card flex items-center gap-2.5 rounded-control px-3 py-2 text-start transition-colors hover:bg-hover"
              >
                <span className="max-w-44 truncate text-body font-medium text-default">{g.title}</span>
                <span className="text-meta tabular-nums text-muted">{pct}%</span>
                <span role="img" className={`h-2 w-2 rounded-full ${ev.onPace ? 'bg-accent' : 'bg-warning'}`} aria-label={ev.onPace ? t('On pace') : t('Behind pace')} />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
