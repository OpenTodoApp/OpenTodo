import type { Meta, StoryObj } from '@storybook/react-vite'
import { useMemo, useState, type ReactNode } from 'react'
import { Icon, NumberInput, SegmentedControl, WordButton } from '../ui'
import { firstOccurrence, parseRule, previewOccurrences } from '../lib/recurrence'
import { ruleWords } from '../lib/recurrenceWords'

// Design proposal for OpenSpec change repeat-rule-pickers (Factory OT-1472; docs/design-system.md
// "Proposing a design"): Custom… in the Repeat segment builds a rule with choices instead of typed
// words. Three alternatives over the same choices; each writes the stored rule typing would write,
// read back with the app's own parser, words and next dates, so what the shots show is real.
// Fixture: a task due Thursday 7 January 2027. Deleted when the change is archived.

const DUE = '2027-01-07'
type Unit = 'day' | 'week' | 'month' | 'year'
type MonthMode = 'days' | 'nth'
type End = 'never' | 'until' | 'count'

interface Pick {
  every: number
  unit: Unit
  after: boolean
  weekdays: number[] // 1 Monday … 7 Sunday
  monthMode: MonthMode
  monthDays: number[] // 1–31, 0 the last day
  ordinal: number // 1–4, -1 last
  ordDay: number // 1–7, 0 a working day
  yearMode: 'date' | 'nth'
  month: number // 1–12
  end: End
  until: string
  count: number
}

const START: Pick = {
  every: 1, unit: 'month', after: false, weekdays: [4], monthMode: 'days', monthDays: [1, 10], ordinal: 2, ordDay: 4,
  yearMode: 'date', month: 12, end: 'never', until: '2027-06-30', count: 10,
}

const DAY_NAMES = ['', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ORDINALS = [[1, 'first'], [2, 'second'], [3, 'third'], [4, 'fourth'], [-1, 'last']] as const
const suffix = (n: number) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th')
const nth = (o: number) => (o < 0 ? 'last' : `${o}${suffix(o)}`)
const day = (iso: string, wd = true) => new Date(`${iso}T12:00`).toLocaleDateString('en-GB', wd ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
const unitWord = (u: Unit, n: number) => (n === 1 ? u : `${n} ${u}s`)

/** The rule typing would write for these choices (the grammar of docs/recurrence.md). */
function toRule(p: Pick): string {
  const n = p.every
  let s: string
  if (p.after || p.unit === 'day') s = `every ${unitWord(p.unit, n)}`
  else if (p.unit === 'week') {
    const days = [...p.weekdays].sort()
    if (!days.length) s = `every ${unitWord('week', n)}`
    else if (n === 1 && days.join() === '1,2,3,4,5') s = 'every weekday'
    else s = `every ${n > 1 ? `${n} weeks on ` : ''}${days.map((d) => DAY_NAMES[d]).join(', ')}`
  } else if (p.unit === 'month') {
    const lead = n > 1 ? `${n} months on the ` : ''
    if (p.monthMode === 'nth') s = `every ${lead}${nth(p.ordinal)} ${p.ordDay ? DAY_NAMES[p.ordDay] : 'weekday'}`
    else if (p.monthDays.length === 1 && p.monthDays[0] === 0) s = `every ${lead}last day`
    else s = `every ${n > 1 ? `${n} months on the ` : ''}${[...p.monthDays].sort((a, b) => (a || 99) - (b || 99)).map((d) => (d ? `${d}${suffix(d)}` : 'last day')).join(', ')}`
  } else s = p.yearMode === 'nth' ? `every ${nth(p.ordinal)} ${p.ordDay ? DAY_NAMES[p.ordDay] : 'weekday'} of ${MONTHS[p.month].toLowerCase()}` : `every ${unitWord('year', n)}`
  if (p.after) s += ' after completion'
  if (p.end === 'until') s += ` until ${p.until}`
  if (p.end === 'count') s += ` for ${p.count} times`
  return s
}

function useRule(p: Pick) {
  return useMemo(() => {
    const rule = toRule(p)
    const parsed = parseRule(rule)
    if (!parsed.ok) return { rule, ok: false as const, words: '', next: [] as string[] }
    const first = parsed.rule.afterCompletion ? DUE : firstOccurrence(parsed.rule, DUE)
    const next = [first, ...previewOccurrences(parsed.rule, first, DUE, 0, 2)].slice(0, 3)
    return { rule: parsed.canonical, ok: true as const, words: ruleWords(parsed.canonical), next }
  }, [p])
}

// ------------------------------------------------------------ shared pieces

/** The Repeat segment as it opens: a popover on a computer, a sheet from the bottom on a phone. */
function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="flex min-h-[760px] items-start justify-center bg-canvas p-8 max-sm:items-end max-sm:p-0">
      <section aria-label={label} className="w-[400px] rounded-[14px] border border-soft bg-surface p-4 text-default shadow-lg max-sm:w-full max-sm:rounded-b-none max-sm:p-5 max-sm:pb-8">
        <div className="mb-3 flex items-center gap-2">
          <Icon name="repeat" size="sm" className="text-muted" />
          <h2 className="text-body font-semibold text-strong">Repeat</h2>
          <span className="flex-1" />
          <span className="text-meta text-muted">Due Thu 7 Jan</span>
        </div>
        {children}
      </section>
    </div>
  )
}

/** The rule in words and the next three dates, under every alternative. */
function Outcome({ p, typed }: { p: Pick; typed?: boolean }) {
  const r = useRule(p)
  return (
    <div className="mt-4 space-y-1 border-t border-soft pt-3" data-outcome>
      {r.ok ? (
        <>
          {!typed && <p className="text-body font-medium text-strong">{r.words}</p>}
          <p className="text-meta text-muted">Next: {r.next.map((d) => day(d)).join(' · ')}</p>
        </>
      ) : <p className="text-meta text-muted">This combination can't repeat yet.</p>}
      <button type="button" className="flex min-h-8 items-center gap-1.5 text-meta text-muted underline-offset-4 hover:underline">
        <Icon name="keyboard" size="xs" />Type a rule instead
      </button>
    </div>
  )
}

function Toggle({ on, onClick, children, label, round, wide }: { on: boolean; onClick: () => void; children: ReactNode; label?: string; round?: boolean; wide?: boolean }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick}
      className={`flex items-center justify-center text-meta font-medium ${round ? 'size-10 rounded-full max-sm:size-11' : `h-9 rounded-control px-2 ${wide ? '' : 'min-w-9'}`} ${
        on ? 'bg-accent text-on-accent' : 'bg-sunken text-default hover:bg-raised dark:bg-raised dark:hover:bg-sunken'}`}>
      {children}
    </button>
  )
}

const toggle = (list: number[], v: number, keepOne = true) => (list.includes(v) ? (keepOne && list.length === 1 ? list : list.filter((x) => x !== v)) : [...list, v])

function WeekdayRow({ p, set }: { p: Pick; set: (q: Partial<Pick>) => void }) {
  return (
    <div role="group" aria-label="On" className="flex justify-between gap-1">
      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
        <Toggle key={d} round on={p.weekdays.includes(d)} label={DAY_NAMES[d]} onClick={() => set({ weekdays: toggle(p.weekdays, d, false) })}>{SHORT[d].slice(0, 2)}</Toggle>
      ))}
    </div>
  )
}

function DayGrid({ p, set }: { p: Pick; set: (q: Partial<Pick>) => void }) {
  return (
    <div role="group" aria-label="Days of the month" className="grid grid-cols-7 gap-1">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
        <Toggle key={d} on={p.monthDays.includes(d)} onClick={() => set({ monthDays: toggle(p.monthDays.filter((x) => x !== 0), d) })}>{d}</Toggle>
      ))}
      <span className="col-span-3 flex">
        <Toggle wide on={p.monthDays.includes(0)} onClick={() => set({ monthDays: [0] })}><span className="w-full">Last day</span></Toggle>
      </span>
    </div>
  )
}

function Select<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <select aria-label={label} className="ui-input w-auto py-1" value={String(value)}
      onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
      {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
    </select>
  )
}

const ORD_DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [7, 'Sunday'], [0, 'working day']] as const
const MONTH_OPTS = MONTHS.slice(1).map((m, i) => [i + 1, m] as const)

function NthRow({ p, set }: { p: Pick; set: (q: Partial<Pick>) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-body">
      <span>The</span>
      <Select label="Which" value={p.ordinal} options={ORDINALS} onChange={(ordinal) => set({ ordinal })} />
      <Select label="Day" value={p.ordDay} options={ORD_DAYS} onChange={(ordDay) => set({ ordDay })} />
      {p.unit === 'year' && <><span>of</span><Select label="Month" value={p.month} options={MONTH_OPTS} onChange={(month) => set({ month })} /></>}
    </div>
  )
}

function EndRow({ p, set }: { p: Pick; set: (q: Partial<Pick>) => void }) {
  return (
    <div className="space-y-2">
      <SegmentedControl label="Ends" fill value={p.end} onChange={(end) => set({ end })}
        options={[{ id: 'never', label: 'Never' }, { id: 'until', label: 'On a date' }, { id: 'count', label: 'After' }]} />
      {p.end === 'until' && <input type="date" aria-label="Last date" className="ui-input w-auto" value={p.until} onChange={(e) => set({ until: e.target.value })} />}
      {p.end === 'count' && <NumberInput label="Times" hideLabel unit="times" min={1} max={10000} value={p.count} onChange={(count) => set({ count: count ?? 1 })} className="w-40" />}
    </div>
  )
}

const UNITS = [{ id: 'day', label: 'Days' }, { id: 'week', label: 'Weeks' }, { id: 'month', label: 'Months' }, { id: 'year', label: 'Years' }] as const

function usePick(start: Partial<Pick> = {}) {
  const [p, setP] = useState<Pick>({ ...START, ...start })
  return [p, (q: Partial<Pick>) => setP((old) => ({ ...old, ...q }))] as const
}

// ------------------------------------------------------------ A · Form

/**
 * A · Form: every choice in sight, top to bottom. How often (a number and Days / Weeks /
 * Months / Years), then the part that unit needs (weekday circles; a day grid or "the second
 * Thursday"; a month), then Ends. Nothing hidden, more on screen.
 */
function Form({ start }: { start?: Partial<Pick> }) {
  const [p, set] = usePick(start)
  return (
    <Frame label="A · Form">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-body">Every</span>
          <NumberInput label="How many" hideLabel min={1} max={999} value={p.every} onChange={(every) => set({ every: every ?? 1 })} className="w-20" />
          <SegmentedControl label="Unit" fill className="flex-1" value={p.unit} onChange={(unit) => set({ unit })} options={UNITS} />
        </div>
        {p.unit === 'week' && !p.after && <WeekdayRow p={p} set={set} />}
        {p.unit === 'month' && !p.after && (
          <div className="space-y-3">
            <SegmentedControl label="On" fill value={p.monthMode} onChange={(monthMode) => set({ monthMode })}
              options={[{ id: 'days', label: 'Days of the month' }, { id: 'nth', label: 'A weekday' }]} />
            {p.monthMode === 'days' ? <DayGrid p={p} set={set} /> : <NthRow p={p} set={set} />}
          </div>
        )}
        {p.unit === 'year' && !p.after && (
          <div className="space-y-3">
            <SegmentedControl label="On" fill value={p.yearMode} onChange={(yearMode) => set({ yearMode })}
              options={[{ id: 'date', label: 'On 7 January' }, { id: 'nth', label: 'A weekday' }]} />
            {p.yearMode === 'nth' && <NthRow p={p} set={set} />}
          </div>
        )}
        <label className="flex min-h-8 items-center gap-2 text-body">
          <input type="checkbox" checked={p.after} onChange={(e) => set({ after: e.target.checked })} />
          Count from when I complete it
        </label>
        <EndRow p={p} set={set} />
      </div>
      <Outcome p={p} />
    </Frame>
  )
}

// ------------------------------------------------------------ B · Sentence

type Word = 'every' | 'on' | 'end' | null

/**
 * B · Sentence: the rule is one sentence in your language, and each part is a word you tap
 * ("Every **month** on **the 1st and 10th**, **forever**"), the same pattern as the routine
 * editor. The tapped word opens its choices under the sentence; the rest stays a sentence.
 */
function Sentence({ start, open: initial = 'on' }: { start?: Partial<Pick>; open?: Word }) {
  const [p, set] = usePick(start)
  const [open, setOpen] = useState<Word>(initial)
  const flip = (w: Word) => setOpen(open === w ? null : w)
  const everyText = p.every === 1 ? p.unit : `${p.every} ${p.unit}s`
  const onText = p.unit === 'day' || p.after ? null
    : p.unit === 'week' ? (p.weekdays.length ? [...p.weekdays].sort().map((d) => SHORT[d]).join(', ') : 'any day')
    : p.unit === 'month' ? (p.monthMode === 'nth' ? `the ${ORDINALS.find(([o]) => o === p.ordinal)![1]} ${ORD_DAYS.find(([d]) => d === p.ordDay)![1]}` : `the ${[...p.monthDays].sort((a, b) => (a || 99) - (b || 99)).map((d) => (d ? `${d}${suffix(d)}` : 'last day')).join(' and ')}`)
    : p.yearMode === 'nth' ? `the ${ORDINALS.find(([o]) => o === p.ordinal)![1]} ${ORD_DAYS.find(([d]) => d === p.ordDay)![1]} of ${MONTHS[p.month]}` : '7 January'
  const endText = p.end === 'never' ? 'forever' : p.end === 'until' ? `until ${day(p.until, false)}` : `${p.count} times`
  return (
    <Frame label="B · Sentence">
      <p data-word-group className="text-[18px] leading-9 text-default">
        Every <WordButton label="How often" value={everyText} placeholder="choose" action="change" haspopup="dialog" expanded={open === 'every'} onClick={() => flip('every')} />
        {onText && <> on <WordButton label="On" value={onText} placeholder="choose" action="change" haspopup="dialog" expanded={open === 'on'} onClick={() => flip('on')} /></>}
        {p.after && ' after I complete it'},{' '}<WordButton label="Ends" value={endText} placeholder="choose" action="change" haspopup="dialog" expanded={open === 'end'} onClick={() => flip('end')} />
      </p>
      {open && (
        <div className="mt-3 rounded-[10px] border border-soft p-3" data-word-choices>
          {open === 'every' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <NumberInput label="How many" hideLabel min={1} max={999} value={p.every} onChange={(every) => set({ every: every ?? 1 })} className="w-20" />
                <SegmentedControl label="Unit" fill className="flex-1" value={p.unit} onChange={(unit) => set({ unit })} options={UNITS} />
              </div>
              <label className="flex min-h-8 items-center gap-2 text-body">
                <input type="checkbox" checked={p.after} onChange={(e) => set({ after: e.target.checked })} />
                Count from when I complete it
              </label>
            </div>
          )}
          {open === 'on' && p.unit === 'week' && <WeekdayRow p={p} set={set} />}
          {open === 'on' && p.unit === 'month' && (
            <div className="space-y-3">
              <SegmentedControl label="On" fill value={p.monthMode} onChange={(monthMode) => set({ monthMode })}
                options={[{ id: 'days', label: 'Days of the month' }, { id: 'nth', label: 'A weekday' }]} />
              {p.monthMode === 'days' ? <DayGrid p={p} set={set} /> : <NthRow p={p} set={set} />}
            </div>
          )}
          {open === 'on' && p.unit === 'year' && (
            <div className="space-y-3">
              <SegmentedControl label="On" fill value={p.yearMode} onChange={(yearMode) => set({ yearMode })}
                options={[{ id: 'date', label: 'On 7 January' }, { id: 'nth', label: 'A weekday' }]} />
              {p.yearMode === 'nth' && <NthRow p={p} set={set} />}
            </div>
          )}
          {open === 'end' && <EndRow p={p} set={set} />}
        </div>
      )}
      <Outcome p={p} typed />
    </Frame>
  )
}

// ------------------------------------------------------------ C · Steps

type Step = 'rhythm' | 'days' | 'end'

/**
 * C · Steps: three short questions, one open at a time. How often (big tiles, "after I
 * complete it" among them), on which days, until when. An answered step folds to one line
 * you can tap to change it. The most guided; one more tap per rule.
 */
function Steps({ start, step: initial = 'days' }: { start?: Partial<Pick>; step?: Step }) {
  const [p, set] = usePick(start)
  const [step, setStep] = useState<Step>(initial)
  const r = useRule(p)
  const rhythm = `${p.after ? 'After I complete it, every' : 'Every'} ${p.every === 1 ? p.unit : `${p.every} ${p.unit}s`}`
  const daysLine = r.ok ? r.words : '—'
  const endLine = p.end === 'never' ? 'Forever' : p.end === 'until' ? `Until ${day(p.until, false)}` : `${p.count} times`
  const head = (id: Step, n: number, title: string, summary: string) => (
    <button type="button" aria-expanded={step === id} onClick={() => setStep(id)}
      className="flex min-h-11 w-full items-center gap-3 text-start">
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-hint font-semibold ${step === id ? 'bg-accent text-on-accent' : 'bg-sunken text-muted dark:bg-raised'}`}>{n}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-meta text-muted">{title}</span>
        {step !== id && <span className="block truncate text-body font-medium text-strong">{summary}</span>}
      </span>
      {step !== id && <Icon name="pencil" size="xs" className="text-faint" />}
    </button>
  )
  return (
    <Frame label="C · Steps">
      <ol className="divide-y divide-soft">
        <li className="py-1">
          {head('rhythm', 1, 'How often', rhythm)}
          {step === 'rhythm' && (
            <div className="space-y-3 pb-3 ps-9">
              <div className="grid grid-cols-2 gap-2">
                {UNITS.map((u) => (
                  <button key={u.id} type="button" aria-pressed={!p.after && p.unit === u.id} onClick={() => { set({ unit: u.id, after: false }); setStep(u.id === 'day' ? 'end' : 'days') }}
                    className={`flex h-14 items-center justify-center rounded-[10px] text-body font-medium ${!p.after && p.unit === u.id ? 'bg-accent text-on-accent' : 'bg-sunken hover:bg-raised dark:bg-raised'}`}>{`Every ${u.id}`}</button>
                ))}
                <button type="button" aria-pressed={p.after} onClick={() => set({ after: true, unit: 'day', every: 3 })}
                  className={`col-span-2 flex h-14 items-center justify-center gap-2 rounded-[10px] text-body font-medium ${p.after ? 'bg-accent text-on-accent' : 'bg-sunken hover:bg-raised dark:bg-raised'}`}>
                  <Icon name="circle-check-big" size="sm" />Some time after I complete it
                </button>
              </div>
              <div className="flex items-center gap-2 text-body">
                <span>Every</span>
                <NumberInput label="How many" hideLabel min={1} max={999} value={p.every} onChange={(every) => set({ every: every ?? 1 })} className="w-20" />
                <span>{p.every === 1 ? p.unit : `${p.unit}s`}</span>
              </div>
            </div>
          )}
        </li>
        {p.unit !== 'day' && !p.after && (
          <li className="py-1">
            {head('days', 2, 'On which days', daysLine)}
            {step === 'days' && (
              <div className="space-y-3 pb-3 ps-9">
                {p.unit === 'week' && <WeekdayRow p={p} set={set} />}
                {p.unit === 'month' && (
                  <>
                    <SegmentedControl label="On" fill value={p.monthMode} onChange={(monthMode) => set({ monthMode })}
                      options={[{ id: 'days', label: 'Dates' }, { id: 'nth', label: 'A weekday' }]} />
                    {p.monthMode === 'days' ? <DayGrid p={p} set={set} /> : <NthRow p={p} set={set} />}
                  </>
                )}
                {p.unit === 'year' && (
                  <>
                    <SegmentedControl label="On" fill value={p.yearMode} onChange={(yearMode) => set({ yearMode })}
                      options={[{ id: 'date', label: 'On 7 January' }, { id: 'nth', label: 'A weekday' }]} />
                    {p.yearMode === 'nth' && <NthRow p={p} set={set} />}
                  </>
                )}
                <button type="button" onClick={() => setStep('end')} className="flex h-9 items-center gap-1 rounded-control bg-accent px-3 text-meta font-medium text-on-accent">
                  Next<Icon name="chevron-right" size="xs" />
                </button>
              </div>
            )}
          </li>
        )}
        <li className="py-1">
          {head('end', p.unit === 'day' || p.after ? 2 : 3, 'Until when', endLine)}
          {step === 'end' && <div className="pb-3 ps-9"><EndRow p={p} set={set} /></div>}
        </li>
      </ol>
      <Outcome p={p} />
    </Frame>
  )
}

const meta: Meta = { title: 'Proposals/repeat-rule-pickers', tags: ['no-visual', '!autodocs'] }
export default meta
export const AForm: StoryObj = { name: 'A: Form', render: () => <Form /> }
export const BSentence: StoryObj = { name: 'B: Sentence', render: () => <Sentence /> }
export const CSteps: StoryObj = { name: 'C: Steps', render: () => <Steps /> }
// The same three on a weekly rule, "every 2 weeks on Monday and Thursday, 10 times".
const WEEKLY: Partial<Pick> = { unit: 'week', every: 2, weekdays: [1, 4], end: 'count' }
export const AFormWeekly: StoryObj = { name: 'A: Form, weekly', render: () => <Form start={WEEKLY} /> }
export const BSentenceWeekly: StoryObj = { name: 'B: Sentence, weekly', render: () => <Sentence start={WEEKLY} open="end" /> }
export const CStepsWeekly: StoryObj = { name: 'C: Steps, weekly', render: () => <Steps start={WEEKLY} step="end" /> }
