// A day of a person's in their form (OpenSpec change people-in-touch): the day and month,
// and the year when it is known, which the browser's own date field cannot leave out.
import { useState } from 'react'
import { currentDateTime, monthName } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { MAX_WAY_LABEL } from '../../lib/personActions'
import { readDay } from '../../lib/touch'
import type { PersonDate } from '../../lib/types'
import { ErrorText, IconButton, Input, Select } from '../../ui'

const two = (n: string) => n.padStart(2, '0')

/** Whether a line can be saved: a day of the year, and what it is; an empty one is left out. */
export const dateReady = (d: PersonDate): boolean => !d.date || (!!readDay(d.date) && (d.kind === 'birthday' || !!d.label.trim()))

/** The day somebody died (people-archive D1): all of it, only the year, or nothing when it is not known. */
export function DiedLine({ died, onChange }: { died: string; onChange: (next: string) => void }) {
  const [at, setAt] = useState(() => {
    const [year, month, day] = died === 'yes' ? [] : died.split('-')
    return { day: day ? String(Number(day)) : '', month: month ? String(Number(month)) : '', year: year ?? '' }
  })
  const set = (patch: Partial<typeof at>) => {
    const next = { ...at, ...patch }
    setAt(next)
    onChange(next.day || next.month ? `${next.year}-${two(next.month)}-${two(next.day)}` : next.year || 'yes')
  }
  const day = <Input key="day" aria-label={t('Day')} placeholder={t('Day')} inputMode="numeric" value={at.day} maxLength={2} onChange={(e) => set({ day: e.target.value.replace(/\D/g, '') })} className="w-16 shrink-0 @max-xs:w-13" />
  const month = (
    <Select key="month" aria-label={t('Month')} value={at.month} onChange={(e) => set({ month: e.target.value })} className="min-w-0 flex-1">
      <option value="">{t('Month')}</option>
      {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(`2000-${two(String(i + 1))}-01`)}</option>)}
    </Select>
  )
  return (
    <div role="group" aria-label={t('Died')} data-person-died-line>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-body text-default">{t('Died')}</span>
        <IconButton icon="x" size="sm" label={t('Remove {name}', { name: t('Died') })} onClick={() => onChange('')} />
      </div>
      <div className="mt-1.5 flex items-center gap-2 pe-10 max-md:pe-13 @max-xs:gap-1.5 @max-xs:pe-0">
        {currentDateTime().order === 'DM' ? [day, month] : [month, day]}
        <Input autoFocus={died === 'yes'} aria-label={t('Year')} placeholder={t('Year')} inputMode="numeric" value={at.year} maxLength={4} onChange={(e) => set({ year: e.target.value.replace(/\D/g, '') })} className="w-20 shrink-0 @max-xs:w-16" data-died-year />
      </div>
    </div>
  )
}

export function DateLine({ date, onChange, onRemove }: { date: PersonDate; onChange: (next: PersonDate) => void; onRemove: () => void }) {
  const [at, setAt] = useState(() => {
    const d = readDay(date.date)
    return { day: d ? String(d.day) : '', month: d ? String(d.month) : '1', year: d?.year ? String(d.year) : '' }
  })
  const [typing, setTyping] = useState(false)
  const set = (patch: Partial<typeof at>) => {
    const next = { ...at, ...patch }
    setAt(next)
    // A day half typed stands as it is, and Save waits for it; without a day there is none.
    onChange({ ...date, date: next.day && `${next.year || '-'}-${two(next.month)}-${two(next.day)}` })
  }
  const name = date.kind === 'birthday' ? t('Birthday') : date.label
  const day = <Input key="day" aria-label={t('Day')} placeholder={t('Day')} inputMode="numeric" value={at.day} maxLength={2} onChange={(e) => set({ day: e.target.value.replace(/\D/g, '') })} className="w-16 shrink-0 @max-xs:w-13" data-date-day />
  const month = (
    <Select key="month" aria-label={t('Month')} value={at.month} onChange={(e) => set({ month: e.target.value })} className="min-w-0 flex-1" data-date-month>
      {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(`2000-${two(String(i + 1))}-01`)}</option>)}
    </Select>
  )
  const wrong = !typing && !!date.date && !dateReady(date)
  return (
    <div role="group" aria-label={name || t('Another date')} data-person-date>
      <div className="flex items-center gap-2">
        {date.kind === 'birthday'
          ? <span className="min-w-0 flex-1 text-body text-default">{name}</span>
          : <Input autoFocus={!date.label} aria-label={t('What the day is')} placeholder={t('What the day is')} value={date.label} maxLength={MAX_WAY_LABEL} onChange={(e) => onChange({ ...date, label: e.target.value })} className="min-w-0 flex-1" data-date-label />}
        <IconButton icon="x" size="sm" label={t('Remove {name}', { name: name || t('Another date') })} onClick={onRemove} />
      </div>
      <div className="mt-1.5 flex items-center gap-2 pe-10 max-md:pe-13 @max-xs:gap-1.5 @max-xs:pe-0">
        {currentDateTime().order === 'DM' ? [day, month] : [month, day]}
        <Input aria-label={t('Year')} placeholder={t('Year')} inputMode="numeric" value={at.year} maxLength={4} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onChange={(e) => set({ year: e.target.value.replace(/\D/g, '') })} className="w-20 shrink-0 @max-xs:w-16" data-date-year />
      </div>
      {wrong && <ErrorText>{readDay(date.date) ? t('Say what the day is.') : t('There is no such day.')}</ErrorText>}
    </div>
  )
}
