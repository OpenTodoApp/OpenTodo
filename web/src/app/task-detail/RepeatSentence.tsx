import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Checkbox, ErrorText, NumberInput, SegmentedControl, Select, WordButton } from '../../ui'
import { formatDate, weekdayName, monthName } from '../../lib/dates'
import { formatList, stripIsolates, t } from '../../lib/i18n'
import { parseRule } from '../../lib/recurrence'
import { ruleWords } from '../../lib/recurrenceWords'
import { pickOf, ruleOfPick, ruleText, type PickEnd, type PickUnit, type RepeatPick } from '../../lib/repeatPick'

/**
 * Custom… as a sentence of words to tap (OpenSpec change repeat-rule-pickers, design B,
 * chosen in Factory OT-1478): "Every **month** on **days 1 and 10**, **forever**". A word
 * opens its choices under the sentence, the routine editor's pattern. Every choice writes
 * the rule typing it would write; a combination the grammar cannot store is not written.
 */
type Word = 'often' | 'days' | 'end'

const MARK = '\u0001'
const ORDINAL_KEYS: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', [-1]: 'last' }
const WD_KEYS = ['work', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
/** ISO weekday's name (1 Monday … 7 Sunday). */
const dayName = (wd: number, style: 'long' | 'short' | 'narrow' = 'long') => weekdayName(wd % 7, style)


/** The days part of the sentence, with its preposition ("on Monday and Thursday", "on the last day"). */
function whenWord(p: RepeatPick, due: string): string | null {
  if (p.unit === 'day' || p.after) return null
  if (p.unit === 'week') return t('on {days}', { days: formatList([...p.weekdays].sort((a, b) => a - b).map((d) => dayName(d))) })
  if (p.mode === 'nth') {
    const values = { ordinal: ORDINAL_KEYS[p.ordinal], wd: WD_KEYS[p.ordDay] }
    return p.unit === 'year'
      ? t('on the {ordinal, select, first {first} second {second} third {third} fourth {fourth} other {last}} {wd, select, mon {Monday} tue {Tuesday} wed {Wednesday} thu {Thursday} fri {Friday} sat {Saturday} sun {Sunday} other {working day}} of {month}', { ...values, month: monthName(`2026-${String(p.month).padStart(2, '0')}-01`) })
      : t('on the {ordinal, select, first {first} second {second} third {third} fourth {fourth} other {last}} {wd, select, mon {Monday} tue {Tuesday} wed {Wednesday} thu {Thursday} fri {Friday} sat {Saturday} sun {Sunday} other {working day}}', values)
  }
  if (p.unit === 'year') return t('on {date}', { date: formatDate(due, 'compact') })
  if (p.monthDays.includes(0)) return t('on the last day')
  return t('on days {days}', { days: formatList([...p.monthDays].sort((a, b) => a - b).map(String)) })
}

function oftenWord(p: RepeatPick): string {
  return ruleWords(`every ${p.every === 1 ? p.unit : `${p.every} ${p.unit}s`}${p.after ? ' after completion' : ''}`)
}

function endWord(p: RepeatPick): string {
  if (p.end === 'until') return t('until {date}', { date: formatDate(p.until, 'compact') })
  if (p.end === 'count') return t('{n, plural, one {# time} other {# times}}', { n: p.count })
  return t('forever')
}

function Toggle({ on, onClick, children, label, round }: { on: boolean; onClick: () => void; children: ReactNode; label?: string; round?: boolean }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick}
      className={`flex items-center justify-center text-meta font-medium ${round ? 'size-9 rounded-full' : 'h-9 min-w-9 rounded-control px-2'} ${
        on ? 'bg-accent text-on-accent' : 'bg-sunken text-default hover:bg-raised dark:bg-raised dark:hover:bg-sunken'}`}>
      {children}
    </button>
  )
}

const toggled = (list: number[], v: number) => (list.includes(v) ? (list.length === 1 ? list : list.filter((x) => x !== v)) : [...list, v])

export function RepeatSentence({ rule, due, onRule }: { rule: string | null; due: string; onRule: (rule: string) => void }) {
  const [pick, setPick] = useState<RepeatPick>(() => pickOf(rule, due) ?? pickOf(null, due)!)
  const [open, setOpen] = useState<Word | null>(null)
  // Rules these choices wrote: one of them coming back (late, or as its 1.0-readable form) is no outside change.
  const wrote = useRef(new Set<string>())
  // A rule changed elsewhere (another device, the typed field, a preset) reopens as its choices.
  useEffect(() => {
    if (rule && wrote.current.has(rule)) return
    const stored = rule ? parseRule(rule) : null
    if (stored?.ok ? stored.canonical !== ruleOfPick(pick) : !!rule) setPick(pickOf(rule, due) ?? pickOf(null, due)!)
  }, [rule, due]) // eslint-disable-line react-hooks/exhaustive-deps -- only an outside change resets the choices
  const written = useMemo(() => ruleOfPick(pick), [pick])
  const set = (q: Partial<RepeatPick>) => {
    const next = { ...pick, ...q }
    setPick(next)
    const r = ruleOfPick(next)
    if (r && r !== rule) {
      wrote.current.add(r)
      onRule(r)
    }
  }

  const when = whenWord(pick, due)
  const slot = (name: string) => MARK + name + MARK
  const template = when ? t('{often} {when}, {end}', { often: slot('often'), when: slot('days'), end: slot('end') }) : t('{often}, {end}', { often: slot('often'), end: slot('end') })
  const words: Record<Word, { label: string; value: string }> = {
    often: { label: t('How often'), value: oftenWord(pick) },
    days: { label: t('Days'), value: when ?? '' },
    end: { label: t('Ends'), value: endWord(pick) },
  }
  const parts = stripIsolates(template).split(MARK)
  const unit = (u: PickUnit) => set({ unit: u, after: u === pick.unit ? pick.after : false, mode: u === 'year' ? 'date' : 'days' })

  return (
    <div className="space-y-3" data-repeat-sentence data-rule={ruleText(pick)}>
      <p data-word-group className="text-prose leading-9 text-default">
        {parts.map((chunk, i) => (i % 2 === 1 && chunk in words
          ? <WordButton key={i} label={words[chunk as Word].label} value={words[chunk as Word].value} placeholder="" action={t('change')}
              haspopup="dialog" expanded={open === chunk} onClick={() => setOpen(open === chunk ? null : chunk as Word)} />
          : <span key={i}>{chunk}</span>))}
      </p>
      {open && (
        <div className="space-y-3 rounded-[10px] border border-soft p-3" data-word-choices={open}>
          {open === 'often' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <NumberInput label={t('How often')} hideLabel min={1} max={999} value={pick.every} onChange={(every) => set({ every: every ?? 1 })} className="w-20" />
                <SegmentedControl label={t('Unit')} fill className="min-w-0 flex-1" value={pick.unit} onChange={unit}
                  options={[{ id: 'day', label: t('Days') }, { id: 'week', label: t('Weeks') }, { id: 'month', label: t('Months') }, { id: 'year', label: t('Years') }]} />
              </div>
              <Checkbox label={t('Count from when I complete it')} checked={pick.after} onChange={(e) => set({ after: e.target.checked })} data-repeat-after />
            </>
          )}
          {open === 'days' && pick.unit === 'week' && (
            <div role="group" aria-label={t('Days')} className="flex justify-between gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <Toggle key={d} round on={pick.weekdays.includes(d)} label={dayName(d)} onClick={() => set({ weekdays: toggled(pick.weekdays, d) })}>{dayName(d, 'narrow')}</Toggle>
              ))}
            </div>
          )}
          {open === 'days' && pick.unit !== 'week' && (
            <>
              <SegmentedControl label={t('Days')} fill value={pick.mode} onChange={(mode) => set({ mode })}
                options={pick.unit === 'month'
                  ? [{ id: 'days', label: t('Days of the month') }, { id: 'nth', label: t('A weekday') }]
                  : [{ id: 'date', label: t('On {date}', { date: formatDate(due, 'compact') }) }, { id: 'nth', label: t('A weekday') }]} />
              {pick.unit === 'month' && pick.mode === 'days' && (
                <div role="group" aria-label={t('Days of the month')} className="grid grid-cols-7 gap-1" data-month-days>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <Toggle key={d} on={pick.monthDays.includes(d)} onClick={() => set({ monthDays: toggled(pick.monthDays.filter((x) => x !== 0), d) })}>{d}</Toggle>
                  ))}
                  <span className="col-span-3 flex"><Toggle on={pick.monthDays.includes(0)} onClick={() => set({ monthDays: [0] })}>{t('Last day')}</Toggle></span>
                </div>
              )}
              {pick.mode === 'nth' && (
                <div className="flex flex-wrap items-center gap-2">
                  <Select data-pick="which" aria-label={t('Which')} className="w-auto py-1" value={pick.ordinal} onChange={(e) => set({ ordinal: Number(e.target.value) })}>
                    {[1, 2, 3, 4, -1].map((o) => <option key={o} value={o}>{t('{ordinal, select, first {First} second {Second} third {Third} fourth {Fourth} other {Last}}', { ordinal: ORDINAL_KEYS[o] })}</option>)}
                  </Select>
                  <Select data-pick="day" aria-label={t('Day')} className="w-auto py-1" value={pick.ordDay} onChange={(e) => set({ ordDay: Number(e.target.value) })}>
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
                    {pick.unit === 'month' && <option value={0}>{t('Working day')}</option>}
                  </Select>
                  {pick.unit === 'year' && (
                    <Select data-pick="month" aria-label={t('Month')} className="w-auto py-1" value={pick.month} onChange={(e) => set({ month: Number(e.target.value) })}>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{monthName(`2026-${String(m).padStart(2, '0')}-01`)}</option>)}
                    </Select>
                  )}
                </div>
              )}
            </>
          )}
          {open === 'end' && (
            <>
              <SegmentedControl<PickEnd> label={t('Ends')} fill value={pick.end} onChange={(end) => set({ end })}
                options={[{ id: 'never', label: t('Never') }, { id: 'until', label: t('On a date') }, { id: 'count', label: t('After') }]} />
              {pick.end === 'until' && <input type="date" aria-label={t('On a date')} className="ui-input w-auto" value={pick.until} min={due} onChange={(e) => { if (e.target.value) set({ until: e.target.value }) }} />}
              {pick.end === 'count' && <NumberInput label={t('Times')} hideLabel min={1} max={10000} value={pick.count} onChange={(count) => set({ count: count ?? 1 })} className="w-28" />}
            </>
          )}
        </div>
      )}
      {!written && <ErrorText>{t("Can't repeat like this yet")}</ErrorText>}
    </div>
  )
}
