// Per-goal dashboard (OpenSpec change goals): progress, pace, inline SVG chart
// against the on-pace line, weighted item breakdown, metric history + log form,
// sub-goals, and period switcher (week, month, quarter, year, whole goal); the
// chart's x axis spans the chosen period. Metric entries can be corrected or removed.
import { useState, type FormEvent } from 'react'
import { deleteGoal, logGoalMetric, removeGoalLink, removeGoalMetric, setGoalLink, updateGoal, updateGoalMetric } from '../../lib/goalActions'
import type { GoalPeriod } from '../../lib/goals'
import type { GoalMetricEntry } from '../../lib/types'
import { isOpenHabit } from '../../lib/habits'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { Button, EmptyState, Input, PageBody, PageHeader, SegmentedControl, Select } from '../../ui'
import { act } from '../actionError'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { GoalForm } from './GoalForm'
import { useGoalsModel } from './useGoalsModel'

const PERIODS: { id: GoalPeriod; label: () => string }[] = [
  { id: 'week', label: () => t('Week') },
  { id: 'month', label: () => t('Month') },
  { id: 'quarter', label: () => t('Quarter') },
  { id: 'year', label: () => t('Year') },
  { id: 'whole', label: () => t('Whole goal') },
]

export function GoalPage({ id }: { id: string }) {
  const today = useToday()
  const model = useGoalsModel(today)
  const goal = model.goals.find((g) => g.id === id)
  const [period, setPeriod] = useState<GoalPeriod>('whole')
  const [editing, setEditing] = useState(false)
  const [metricVal, setMetricVal] = useState('')
  const [metricNote, setMetricNote] = useState('')
  const [metricDate, setMetricDate] = useState(today)
  const [editingEntry, setEditingEntry] = useState<string | null>(null)
  const [linkKind, setLinkKind] = useState<'habit' | 'project' | 'label'>('habit')
  const [linkTarget, setLinkTarget] = useState('')
  const [linkWeight, setLinkWeight] = useState('1')

  if (!goal) {
    return (
      <PageBody width="form" data-goal-missing>
        <PageHeader title={t('Goal')} />
        <EmptyState title={t('Goal not found')} control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'goals' })}>{t('Back to Goals')}</Button>} />
      </PageBody>
    )
  }

  const ev = model.evaluate(goal, period)
  const pct = Math.round(ev.progress * 100)
  const expPct = Math.round(ev.expectedPace * 100)
  const entries = model.entries.filter((e) => !e.deleted_at && e.goal_id === goal.id).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  const subGoals = model.goals.filter((g) => g.parent_id === goal.id)

  const submitMetric = (e: FormEvent) => {
    e.preventDefault()
    if (metricVal === '' || Number.isNaN(Number(metricVal))) return
    act((async () => {
      await logGoalMetric(goal.id, metricDate || today, Number(metricVal), metricNote.trim())
      setMetricVal('')
      setMetricNote('')
    })())
  }

  const w = 320
  const h = 100
  const pts = ev.series
  // The x axis is the whole window (the chosen period), so a week or month in progress fills part of it.
  const span = Math.max(1, dayIndex(ev.windowStart, ev.windowEnd))
  const at = (date: string, v: number) => `${((dayIndex(ev.windowStart, date) / span) * w).toFixed(1)},${(h - v * (h - 12) - 6).toFixed(1)}`
  const progressLine = pts.map((p) => at(p.date, p.progress)).join(' ')
  const paceLine = `${at(ev.windowStart, 0)} ${at(ev.windowEnd, 1)}`

  return (
    <PageBody width="wide" data-goal-page={goal.id}>
      <PageHeader
        title={goal.title}
        meta={`${goal.start_date ?? '–'} → ${goal.target_date ?? t('Ongoing')}`}
        actions={(
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>{t('Edit')}</Button>
            <Button size="sm" variant="ghost" onClick={() => act(updateGoal(goal.id, { done_at: goal.done_at ? 0 : Date.now() }))}>
              {goal.done_at ? t('Reopen') : t('Mark done')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => act(deleteGoal(goal.id).then(() => navigate({ view: 'goals' })))}>{t('Delete')}</Button>
          </div>
        )}
      />

      <div className="mb-4">
        <SegmentedControl label={t('Period')} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.id, label: p.label() }))} />
      </div>

      <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="surface-card p-3">
          <dt className="text-meta text-muted">{t('Progress')}</dt>
          <dd className="text-display tabular-nums text-strong" data-goal-progress>{pct}%</dd>
        </div>
        <div className="surface-card p-3">
          <dt className="text-meta text-muted">{t('Pace')}</dt>
          <dd className="text-display text-strong" data-goal-pace>{ev.onPace ? t('On pace') : t('Behind pace')}</dd>
          <span className="text-meta text-muted">{t('Expected {n}%', { n: expPct })}</span>
        </div>
        <div className="surface-card p-3">
          <dt className="text-meta text-muted">{t('Linked items')}</dt>
          <dd className="text-display tabular-nums text-strong">{ev.items.length}</dd>
        </div>
      </dl>

      {pts.length >= 2 && (
        <section className="surface-card mb-6 p-4" aria-label={t('Progress over time')}>
          <h2 className="mb-2 text-meta font-medium text-muted">{t('Progress vs pace')}</h2>
          <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full" role="img" aria-label={t('Progress {pct}% against expected {exp}%', { pct, exp: expPct })}>
            <polyline fill="none" stroke="currentColor" strokeDasharray="4 4" strokeWidth="1.5" className="text-muted" points={paceLine} />
            <polyline fill="none" stroke="currentColor" strokeWidth="2.5" className="text-accent" points={progressLine} />
          </svg>
        </section>
      )}

      <section className="mb-6" aria-label={t('Breakdown')}>
        <h2 className="mb-2 text-meta font-medium text-muted">{t('Breakdown')}</h2>
        {ev.items.length > 0 && (
          <ul className="mb-3 space-y-2">
            {ev.items.map((item) => (
              <li key={item.id} className="surface-card flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <span className="block truncate text-body text-default">{item.label}</span>
                  <span className="text-meta text-muted">{item.kind} · {item.detail} · {t('weight {w}', { w: item.weight })}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-body font-medium tabular-nums text-strong">{Math.round(item.score * 100)}%</span>
                  {(item.kind === 'habit' || item.kind === 'project' || item.kind === 'label') && (
                    <Button size="sm" variant="ghost" onClick={() => act(removeGoalLink(item.id))}>{t('Remove')}</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!linkTarget) return
            const wNum = Number(linkWeight) > 0 ? Number(linkWeight) : 1
            act((async () => {
              await setGoalLink(goal.id, linkKind, linkTarget, wNum)
              setLinkTarget('')
              setLinkWeight('1')
            })())
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <Select value={linkKind} onChange={(e) => { setLinkKind(e.target.value as 'habit' | 'project' | 'label'); setLinkTarget('') }} className="w-28" aria-label={t('Link type')}>
            <option value="habit">{t('Habit')}</option>
            <option value="project">{t('Project')}</option>
            <option value="label">{t('Label')}</option>
          </Select>
          <Select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)} className="w-52" aria-label={t('Target')}>
            <option value="">{t('Choose…')}</option>
            {linkKind === 'habit' && model.ctx.tasks.filter((x) => isOpenHabit(x) && !x.deleted_at).map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
            {linkKind === 'project' && model.ctx.projects.filter((p) => !p.deleted_at).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {linkKind === 'label' && model.ctx.labels.filter((l) => !l.deleted_at).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
          <Input type="number" min={1} step={1} value={linkWeight} onChange={(e) => setLinkWeight(e.target.value)} className="w-20" aria-label={t('Weight')} />
          <Button type="submit" size="sm" variant="secondary" disabled={!linkTarget}>{t('Link')}</Button>
        </form>
      </section>

      {goal.metric_kind && (
        <section className="mb-6" aria-label={t('Metric history')}>
          <h2 className="mb-2 text-meta font-medium text-muted">{t('Metric history')}</h2>
          <form onSubmit={submitMetric} className="mb-3 flex flex-wrap items-center gap-2">
            <Input type="date" value={metricDate} max={today} onChange={(e) => setMetricDate(e.target.value)} className="w-40" aria-label={t('Date')} />
            <Input type="number" step="any" value={metricVal} onChange={(e) => setMetricVal(e.target.value)} placeholder={goal.metric_unit || t('Value')} className="w-28" />
            <Input value={metricNote} onChange={(e) => setMetricNote(e.target.value)} placeholder={t('Note (optional)')} className="w-56" />
            <Button type="submit" size="sm" variant="primary">{t('Log entry')}</Button>
          </form>
          <ul className="space-y-1">
            {entries.map((e) => (
              <li key={e.id} data-goal-entry={e.id}>
                {editingEntry === e.id
                  ? <MetricEntryEdit entry={e} today={today} unit={goal.metric_unit} onDone={() => setEditingEntry(null)} />
                  : (
                    <button type="button" onClick={() => setEditingEntry(e.id)} className="flex w-full items-center justify-between gap-3 rounded-control px-2 py-1 text-start text-meta hover:bg-hover">
                      <span className="tabular-nums text-muted">{e.date}</span>
                      <span className="font-medium tabular-nums text-default">{e.value} {goal.metric_unit}</span>
                      <span className="truncate text-muted">{e.note}</span>
                    </button>
                  )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {subGoals.length > 0 && (
        <section aria-label={t('Sub-goals')}>
          <h2 className="mb-2 text-meta font-medium text-muted">{t('Sub-goals')}</h2>
          <ul className="space-y-1.5">
            {subGoals.map((sg) => {
              const sev = model.evaluate(sg, period)
              return (
                <li key={sg.id}>
                  <button type="button" onClick={() => navigate({ view: 'goals', id: sg.id })} className="surface-card flex w-full items-center justify-between px-3 py-2 text-start hover:bg-hover">
                    <span className="truncate text-body text-default">{sg.title}</span>
                    <span className="text-meta tabular-nums text-muted">{Math.round(sev.progress * 100)}%</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {editing && <GoalForm goal={goal} goals={model.goals} today={today} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}

function dayIndex(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** One metric entry being corrected in place: its date, value and note, or removed. */
function MetricEntryEdit({ entry, today, unit, onDone }: { entry: GoalMetricEntry; today: string; unit: string; onDone: () => void }) {
  const [date, setDate] = useState(entry.date ?? today)
  const [value, setValue] = useState(String(entry.value))
  const [note, setNote] = useState(entry.note)
  const valid = value !== '' && !Number.isNaN(Number(value)) && date !== ''
  return (
    <form
      className="flex flex-wrap items-center gap-2 px-2 py-1"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        act(updateGoalMetric(entry.id, { date, value: Number(value), note: note.trim() }).then(onDone))
      }}
      onKeyDown={(e) => {
        if (composing(e)) return
        if (e.key === 'Escape') { e.stopPropagation(); onDone() }
      }}
    >
      <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="w-40" aria-label={t('Date')} />
      <Input autoFocus type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder={unit || t('Value')} className="w-28" aria-label={t('Value')} />
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Note (optional)')} className="w-56" />
      <Button type="submit" size="sm" variant="primary" disabled={!valid}>{t('Save')}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => act(removeGoalMetric(entry.id).then(onDone))}>{t('Remove')}</Button>
    </form>
  )
}
