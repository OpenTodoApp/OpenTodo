// New habit, Make it a habit and Edit (OpenSpec changes habits-home D9 and
// habits-polish D4): a side drawer with title, frequency, amount, minimum on hard
// days, routine trigger, visual part-of-day picker, reminders and colour.
import { useState, type FormEvent } from 'react'
import { createHabit, habitRuleProblem, makeHabit, MAX_REMIND_ALSO, proposedRule, remindAlsoOf, remindTimeOf, type HabitInput } from '../../lib/habitActions'
import { isAvoidHabit, type HabitMode } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { useTask, useLoadedReminderRows } from '../../lib/localData'
import type { Reminder, Task } from '../../lib/types'
import { TimeField } from '../datetime/TimeField'
import { Button, Dialog, Field, HUES, hueFor, Icon, type IconName, Checkbox, IconButton, Input } from '../../ui'
import { hueName } from '../../lib/colourNames'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { closeHabitForm, useHabitForm, type HabitFormRequest } from './habitFormStore'
import { DAY_LABEL, DAYS, oftenOf, partOf, type Often, type Part } from './habitRule'

const PART_TILES: { id: Part; label: () => string; icon: IconName }[] = [
  { id: 'morning', label: () => t('Morning'), icon: 'sunrise' },
  { id: 'afternoon', label: () => t('Afternoon'), icon: 'sun' },
  { id: 'evening', label: () => t('Evening'), icon: 'moon' },
  { id: 'any', label: () => t('Any time'), icon: 'clock' },
]

function HabitModeField({ mode, onChange }: { mode: HabitMode; onChange: (m: HabitMode) => void }) {
  return (
    <Field label={t('Habit type')}>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t('Habit type')} data-habit-mode>
        {([
          { id: '' as HabitMode, label: t('Build') },
          { id: 'avoid' as HabitMode, label: t('Avoid') },
        ]).map((opt) => {
          const active = mode === opt.id
          return (
            <button
              key={opt.id || 'build'}
              type="button"
              role="radio"
              aria-checked={active}
              data-habit-mode-option={opt.id || 'build'}
              onClick={() => onChange(opt.id)}
              className={`rounded-control border px-3 py-2 text-start text-body transition-colors ${active ? 'border-accent bg-selected font-medium text-strong' : 'border-default bg-surface text-default hover:bg-hover'}`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </Field>
  )
}

/** A number with its unit and quick picks: times per week or month, or the days of Every few days (habit-gap D4). */
function CountRow({ value, onChange, max, label, unit, picks, suffix = '', data }: {
  value: string; onChange: (v: string) => void; max: number; label: string; unit: string; picks: number[]; suffix?: string; data: 'times' | 'gap'
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-control border border-default bg-surface p-2.5">
      <Input type="number" inputMode="numeric" min={1} max={max} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="w-20"
        {...{ [`data-habit-${data}`]: '' }} />
      <span className="text-body text-muted">{unit}</span>
      <div className="ms-auto flex gap-1">
        {picks.map((n) => (
          <button key={n} type="button" onClick={() => onChange(String(n))}
            className={`rounded-control px-2 py-1 text-meta tabular-nums transition-colors ${Number(value) === n ? 'bg-selected font-medium text-strong' : 'text-muted hover:bg-hover'}`}>
            {n}{suffix}
          </button>
        ))}
      </div>
    </div>
  )
}

export function HabitFormDialog({ req, task, reminders = [] }: { req: HabitFormRequest; task: Task | null; reminders?: readonly Reminder[] }) {
  const start = proposedRule(task)
  const first = oftenOf(start)
  const [title, setTitle] = useState(task?.title ?? req.title ?? '')
  const [mode, setMode] = useState<HabitMode>(isAvoidHabit(task) ? 'avoid' : '')
  const avoid = mode === 'avoid'
  const [often, setOften] = useState<Often>(!avoid && task?.habit_target && (task.habit_period === 'week' || task.habit_period === 'month') ? task.habit_period : first.often)
  const [days, setDays] = useState<string[]>(first.days.length ? first.days : ['mon', 'wed', 'fri'])
  const [other, setOther] = useState(first.often === 'other' ? start : '')
  const [gap, setGap] = useState(String(first.gap ?? 2))
  const [tiny, setTiny] = useState(task?.habit_tiny ?? '')
  const [anchor, setAnchor] = useState(task?.habit_anchor ?? '')
  const [part, setPart] = useState<Part>(partOf(task))
  const [color, setColor] = useState(task?.habit_color ?? '')
  const [times, setTimes] = useState(String(task?.habit_target || 3))
  const [goal, setGoal] = useState(task?.habit_amount ? String(task.habit_amount) : '')
  const [unit, setUnit] = useState(task?.habit_unit ?? '')
  const [step, setStep] = useState(String(task?.habit_step || 1))
  const [ask, setAsk] = useState(!!task?.habit_ask)
  const [askNote, setAskNote] = useState(!!task?.habit_ask_note)
  const shownRemind = remindTimeOf(task, reminders.filter((r) => r.task_id === task?.id))
  const [remind, setRemind] = useState<string | null>(shownRemind || null)
  const shownAlso = remindAlsoOf(task, reminders.filter((r) => r.task_id === task?.id))
  const [also, setAlso] = useState<(string | null)[]>(shownAlso)
  const [tried, setTried] = useState(habitRuleProblem(start, avoid) === 'after-completion')
  const periodic = !avoid && (often === 'week' || often === 'month')
  const gapped = !avoid && often === 'gap'
  const gapDays = Number(gap)
  const rule = often === 'daily' || periodic ? 'every day' : often === 'days' ? `every ${DAYS.filter((d) => days.includes(d)).join(', ')}` : gapped ? `every ${gapDays} days after completion` : other
  const count = Number(times)
  const problem = (often === 'days' && days.length === 0) || (periodic && !(count >= 1 && count <= (often === 'week' ? 7 : 31))) || (gapped && !(Number.isInteger(gapDays) && gapDays >= 1 && gapDays <= 365)) ? 'invalid' : habitRuleProblem(rule, avoid)
  const ruleError = !tried || !problem ? undefined
    : problem === 'after-completion' ? t('A habit repeats on the calendar. Choose a rule such as every day.')
      : periodic ? t('Choose how many times, from 1 to {max}.', { max: often === 'week' ? 7 : 31 })
        : gapped ? t('Choose how many days, from 1 to {max}.', { max: 365 }) : t('Type a rule such as every weekday.')
  const making = !!req.taskId
  const editing = making && !!task?.habit

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!title.trim() || problem) return
    const amount = Number(goal)
    const input: HabitInput = {
      title, rule, mode, tiny: avoid ? '' : tiny, anchor, part: part === 'any' ? null : part, color, askNote,
      target: periodic ? { count, period: often } : null,
      amount: !avoid && !periodic && !gapped && amount > 0 ? { goal: amount, unit, step: Number(step) > 0 ? Number(step) : 1, ask } : null,
      ...remindInput(remind, also, shownRemind, shownAlso),
    }
    act((async () => {
      const r = making && task ? await makeHabit(task.id, input) : await createHabit(input)
      if (r?.entry) showUndoToast(r.label, r.entry.id)
      closeHabitForm()
    })())
  }

  const freqOptions: { id: Often; label: string }[] = avoid ? [
    { id: 'daily', label: t('Every day') },
    { id: 'days', label: t('Specific days') },
  ] : [
    { id: 'daily', label: t('Every day') },
    { id: 'days', label: t('Specific days') },
    { id: 'week', label: t('Times per week') },
    { id: 'month', label: t('Times per month') },
    { id: 'gap', label: t('Every few days') },
  ]

  return (
    <Dialog
      placement="side"
      size="md"
      title={editing ? t('Edit habit') : making ? t('Make it a habit') : t('New habit')}
      onClose={closeHabitForm}
      testId="habit-form"
      footer={(
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={closeHabitForm}>{t('Cancel')}</Button>
          <Button type="submit" form="habit-drawer-form" variant="primary" size="sm" disabled={!title.trim()} data-habit-save>
            {editing ? t('Save') : making ? t('Make it a habit') : t('Create habit')}
          </Button>
        </div>
      )}
    >
      <form id="habit-drawer-form" className="space-y-5 pb-6" onSubmit={submit} data-habit-form>
        <Field label={t('Title')}>
          <Input autoFocus value={title} maxLength={500} placeholder={avoid ? t('e.g. No soda') : t('e.g. Read 10 minutes')} onChange={(e) => setTitle(e.target.value)} data-habit-title />
        </Field>

        <HabitModeField mode={mode} onChange={(m) => { setMode(m); if (m === 'avoid' && (often === 'week' || often === 'month' || often === 'gap')) setOften('daily') }} />

        <Field label={t('How often')} error={ruleError}>
          <div className="space-y-3" data-habit-often>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t('How often')}>
              {freqOptions.map((opt) => {
                const active = often === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setOften(opt.id)}
                    data-habit-often-option={opt.id}
                    className={`${opt.id === 'gap' ? 'col-span-2 ' : ''}rounded-control border px-3 py-2 text-start text-body transition-colors ${active ? 'border-accent bg-selected font-medium text-strong' : 'border-default bg-surface text-default hover:bg-hover'}`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {often === 'days' && (
              <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t('Days of the week')}>
                {DAYS.map((d) => {
                  const active = days.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={active}
                      data-habit-day={d}
                      onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                      className={`flex h-9 items-center justify-center rounded-full border text-meta font-medium transition-colors ${active ? 'border-accent bg-accent text-surface' : 'border-default bg-surface text-muted hover:bg-hover hover:text-default'}`}
                    >
                      {DAY_LABEL[d]()}
                    </button>
                  )
                })}
              </div>
            )}

            {periodic && (
              <CountRow value={times} onChange={setTimes} max={often === 'week' ? 7 : 31} label={often === 'week' ? t('Times per week') : t('Times per month')}
                unit={often === 'week' ? t('times per week') : t('times per month')} picks={often === 'week' ? [2, 3, 4, 5] : [4, 8, 12, 20]} suffix="×" data="times" />
            )}

            {gapped && (
              <CountRow value={gap} onChange={setGap} max={365} label={t('Every few days')} unit={t('days after the last time')} picks={[2, 3, 4, 7]} data="gap" />
            )}

            {often === 'other' ? (
              <Input value={other} onChange={(e) => setOther(e.target.value)} placeholder="every weekday" aria-label={t('Repeat rule')} data-habit-rule />
            ) : (
              <button type="button" onClick={() => setOften('other')} className="text-meta text-muted underline-offset-2 hover:text-default hover:underline">
                {t('Use a custom repeat rule…')}
              </button>
            )}
          </div>
        </Field>

        {!avoid && !periodic && !gapped && (
          <Field label={t('Daily target (optional)')} hint={t('Leave blank for a simple yes/no check-in.')}>
            <div className="space-y-2" data-habit-amount>
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" inputMode="decimal" min={0} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="8" aria-label={t('Amount per day')} data-habit-goal />
                <Input value={unit} maxLength={40} onChange={(e) => setUnit(e.target.value)} placeholder={t('glasses')} aria-label={t('Unit')} data-habit-unit />
              </div>
              {Number(goal) > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-meta text-muted">{t('Each check-in adds')}</span>
                  <Input type="number" inputMode="decimal" min={0} value={step} onChange={(e) => setStep(e.target.value)} aria-label={t('Each check adds')} placeholder="1" className="w-24" data-habit-step />
                </div>
              )}
              {Number(goal) > 0 && <Checkbox label={t('Ask how much at each check-in')} checked={ask} onChange={(e) => setAsk(e.target.checked)} data-habit-ask />}
            </div>
          </Field>
        )}

        <Field label={t('Part of the day')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('Part of the day')} data-habit-part>
            {PART_TILES.map((tile) => {
              const active = part === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPart(tile.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-card border px-2 py-3 text-meta transition-colors ${active ? 'border-accent bg-selected font-medium text-strong' : 'border-default bg-surface text-muted hover:bg-hover hover:text-default'}`}
                >
                  <Icon name={tile.icon} size="sm" />
                  <span>{tile.label()}</span>
                </button>
              )
            })}
          </div>
        </Field>

        <Field
          label={t('Routine trigger (habit stacking)')}
          hint={t('Tie this habit to something you already do every day so you remember automatically.')}
        >
          <Input value={anchor} maxLength={200} onChange={(e) => setAnchor(e.target.value)} placeholder={t('After morning coffee')} data-habit-anchor />
        </Field>

        {!avoid && (
          <Field
            label={t('Minimum on hard days (tiny version)')}
            hint={t('A 2-minute fallback that still counts and keeps your streak alive when energy is low.')}
          >
            <Input value={tiny} maxLength={200} onChange={(e) => setTiny(e.target.value)} placeholder={t('Just 2 minutes')} data-habit-tiny />
          </Field>
        )}

        <Checkbox label={t('Ask how it went after each check-in')} checked={askNote} onChange={(e) => setAskNote(e.target.checked)} data-habit-ask-note />

        <Field label={t('Remind me')}>
          <div className="space-y-1.5" data-habit-remind>
            <TimeField label={t('Remind me')} hideLabel value={remind} onChange={setRemind} />
            {remind && also.map((time, i) => (
              <div key={i} className="flex items-center gap-1" data-habit-remind-also>
                <TimeField label={t('Also at')} hideLabel value={time} onChange={(v) => setAlso((cur) => cur.map((x, j) => (j === i ? v : x)))} />
                <IconButton icon="x" size="sm" label={t('Remove this time')} onClick={() => setAlso((cur) => cur.filter((_, j) => j !== i))} />
              </div>
            ))}
            {remind && also.length < MAX_REMIND_ALSO && (
              <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setAlso((cur) => [...cur, null])} data-habit-remind-add>{t('Another time')}</Button>
            )}
          </div>
        </Field>

        <HabitColours value={color} onPick={setColor} />
      </form>
    </Dialog>
  )
}

/**
 * Remind me's part of the form's input (habits-complete D6, #2459): every time set, the
 * earliest as Remind me and the others after it, each left out while unchanged.
 */
function remindInput(remind: string | null, also: readonly (string | null)[], shownRemind: string, shownAlso: readonly string[]): Pick<HabitInput, 'remindAt' | 'remindAlso'> {
  const all = [...new Set([remind, ...also].filter((x): x is string => !!x))].sort()
  if (!remind || all.length === 0) return shownRemind ? { remindAt: null } : {}
  const [first, ...rest] = all
  return {
    ...(first !== shownRemind ? { remindAt: first } : {}),
    ...(rest.join() !== shownAlso.join() || first !== shownRemind ? { remindAlso: rest } : {}),
  }
}

/** Automatic and the 12 palette colours as one radio group (habits-polish D5). */
function HabitColours({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const current = value ? hueFor(value) : null
  const ring = 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
  return (
    <div className="space-y-1.5">
      <p className="text-body font-medium text-default" id="habit-colour-label">{t('Colour')}</p>
      <div role="radiogroup" aria-labelledby="habit-colour-label" className="flex flex-wrap gap-1" data-habit-colours>
        <button type="button" role="radio" aria-checked={current === null} aria-label={t('Automatic')} data-habit-colour=""
          className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick('')}>
          <span className={`block h-5 w-5 rounded-full border border-dashed border-strong ${current === null ? ring : ''}`} />
        </button>
        {HUES.map((h) => (
          <button key={h.name} type="button" role="radio" aria-checked={h.name === current} aria-label={hueName(h.name)} data-habit-colour={h.hex}
            className="touch-target inline-flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" onClick={() => onPick(h.hex)}>
            <span data-hue={h.name} className={`block h-5 w-5 rounded-full bg-hue-solid ${h.name === current ? ring : ''}`} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** The open form, if any: mounted by the shell, loaded on first use. */
export default function HabitFormHost() {
  const req = useHabitForm()
  const task = useTask(req?.taskId ?? null)
  const taskId = req?.taskId ?? null
  const reminders = useLoadedReminderRows(taskId)
  if (!req || (req.taskId && (task === undefined || reminders?.taskId !== taskId))) return null
  return <HabitFormDialog key={req.taskId ?? req.title ?? ''} req={req} task={task ?? null} reminders={reminders?.rows ?? []} />
}
