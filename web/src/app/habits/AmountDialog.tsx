// Set amount (OpenSpec change habit-targets, design D2): the day's exact amount of
// an amount habit. The device writes its own tally as the amount minus what the
// other devices counted, never below zero, and the check-in follows the amount.
// A habit that asks how much (habit-ask-amount D1) opens it to add to the day
// instead, prefilled with the step, as Add N does, so two devices offline add up.
import { useState, type FormEvent } from 'react'
import { changeAmount } from '../../lib/habitActions'
import { habitStep } from '../../lib/habits'
import { formatDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { Button, Dialog, DialogFooter, Field, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { useToday } from '../useViews'
import { amountTarget } from './amountStore'

export function AmountHost() {
  const target = amountTarget.use()
  return target ? <AmountDialog seriesId={target.seriesId} date={target.date} add={target.add} onClose={() => amountTarget.set(null)} /> : null
}

export function AmountDialog({ seriesId, date, add = false, onClose }: { seriesId: string; date: string; add?: boolean; onClose: () => void }) {
  const series = useLiveTasks()?.find((x) => x.id === seriesId)
  const today = useToday()
  const [value, setValue] = useState<string | null>(null)
  if (!series) return null
  const shown = value ?? (add ? String(habitStep(series)) : '')
  const n = Number(shown)
  const valid = shown !== '' && (add ? n > 0 : n >= 0)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    act(changeAmount(seriesId, add ? { add: n } : { exact: n }, { date }).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id); onClose() }))
  }
  return (
    <Dialog title={`${series.title || t('Untitled')} · ${formatDate(date, 'full', undefined, today)}`} onClose={onClose} testId="habit-amount">
      <form className="space-y-4" onSubmit={submit}>
        <Field label={series.habit_unit ? t('Amount ({unit})', { unit: series.habit_unit }) : t('Amount')}>
          <Input autoFocus onFocus={(e) => e.currentTarget.select()} type="number" inputMode="decimal" min={0} value={shown} onChange={(e) => setValue(e.target.value)} placeholder={String(series.habit_amount ?? '')} data-habit-set-amount />
        </Field>
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!valid} data-habit-amount-save>{add ? t('Add') : t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
