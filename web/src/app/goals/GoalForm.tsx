// Create / edit goal dialog (OpenSpec change goals): title, start & target dates,
// parent goal + counts_towards_parent and its weight, pinned_to_today, and optional metric config.
import { useState, type FormEvent } from 'react'
import { createGoal, updateGoal } from '../../lib/goalActions'
import { t } from '../../lib/i18n'
import type { Goal } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, Select, Switch } from '../../ui'
import { act } from '../actionError'

export function GoalForm({ goal, goals, today, onClose }: { goal?: Goal | null; goals: readonly Goal[]; today: string; onClose: () => void }) {
  const [title, setTitle] = useState(goal?.title ?? '')
  const [startDate, setStartDate] = useState(goal?.start_date ?? today)
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '')
  const [parentId, setParentId] = useState(goal?.parent_id ?? '')
  const [countsTowardsParent, setCountsTowardsParent] = useState(goal?.counts_towards_parent ?? false)
  const [weight, setWeight] = useState(String(goal && goal.weight > 0 ? goal.weight : 1))
  const [pinnedToToday, setPinnedToToday] = useState(goal?.pinned_to_today ?? false)
  const [metricKind, setMetricKind] = useState(goal?.metric_kind ?? '')
  const [metricStart, setMetricStart] = useState(goal?.metric_start != null ? String(goal.metric_start) : '')
  const [metricTarget, setMetricTarget] = useState(goal?.metric_target != null ? String(goal.metric_target) : '')
  const [metricUnit, setMetricUnit] = useState(goal?.metric_unit ?? '')
  const [error, setError] = useState<string | undefined>()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    if (startDate && targetDate && targetDate < startDate) {
      setError(t('Target date must be on or after start date.'))
      return
    }
    const payload = {
      title: title.trim(),
      start_date: startDate || null,
      target_date: targetDate || null,
      parent_id: parentId || null,
      counts_towards_parent: parentId ? countsTowardsParent : false,
      weight: Number(weight) > 0 ? Number(weight) : 1,
      pinned_to_today: pinnedToToday,
      metric_kind: metricKind,
      metric_start: metricKind && metricStart !== '' ? Number(metricStart) : null,
      metric_target: metricKind && metricTarget !== '' ? Number(metricTarget) : null,
      metric_unit: metricKind ? metricUnit : '',
    }
    act((async () => {
      if (goal) await updateGoal(goal.id, payload)
      else await createGoal(payload)
      onClose()
    })())
  }

  const parents = goals.filter((g) => !g.deleted_at && g.id !== goal?.id)

  return (
    <Dialog title={goal ? t('Edit goal') : t('New goal')} onClose={onClose} testId="goal-form">
      <form className="space-y-4" onSubmit={submit} data-goal-form>
        <Field label={t('Title')}><Input autoFocus value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} data-goal-title /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Start date')}><Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setError(undefined) }} data-goal-start /></Field>
          <Field label={t('Target date')} error={error}><Input type="date" value={targetDate} onChange={(e) => { setTargetDate(e.target.value); setError(undefined) }} data-goal-target /></Field>
        </div>
        {parents.length > 0 && (
          <Field label={t('Parent goal')}>
            <Select value={parentId} onChange={(e) => setParentId(e.target.value)} data-goal-parent>
              <option value="">{t('None')}</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </Select>
          </Field>
        )}
        {parentId && (
          <Switch checked={countsTowardsParent} onChange={setCountsTowardsParent} label={t('Counts towards parent')} />
        )}
        {parentId && countsTowardsParent && (
          <Field label={t('Weight')}><Input type="number" min={1} step={1} value={weight} onChange={(e) => setWeight(e.target.value)} className="w-20" data-goal-weight /></Field>
        )}
        <Switch checked={pinnedToToday} onChange={setPinnedToToday} label={t('Pin tracker to Today')} />
        <Field label={t('Manual metric')}>
          <Select value={metricKind} onChange={(e) => setMetricKind(e.target.value)} data-goal-metric-kind>
            <option value="">{t('None (derived from linked items)')}</option>
            <option value="total">{t('Total (adds up)')}</option>
            <option value="latest">{t('Latest value')}</option>
            <option value="running_average">{t('Running average')}</option>
          </Select>
        </Field>
        {metricKind && (
          <div className="grid grid-cols-3 gap-2">
            <Field label={t('Start')}><Input type="number" step="any" value={metricStart} onChange={(e) => setMetricStart(e.target.value)} /></Field>
            <Field label={t('Target')}><Input type="number" step="any" value={metricTarget} onChange={(e) => setMetricTarget(e.target.value)} /></Field>
            <Field label={t('Unit')}><Input value={metricUnit} maxLength={40} onChange={(e) => setMetricUnit(e.target.value)} placeholder="kg" /></Field>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim()} data-goal-save>{goal ? t('Save') : t('Create goal')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
