// Two rings, mine and my partner's (habit-partners, chosen as "Two rings"): apart while
// one is still to do, joined with a check where they meet once both are done. And the
// week of the two, where a day both kept is one shape.
import { shownState, type DayCell, type DayState } from '../../../lib/habits'
import type { HabitPartner, SharedHabit } from '../../../lib/habitPartners'
import { weekdayLabel } from '../../../lib/dates'
import { t } from '../../../lib/i18n'
import { Avatar, Icon } from '../../../ui'
import { STATE_TEXT, threadDayLabel } from '../habitText'
import { personName, personPicture } from './usePartners'

export const isKept = (s: DayState | undefined) => s === 'done' || s === 'tiny'

/**
 * Drawn at 44 px in a card and 104 px on the partner's page; decorative, the button around it is named.
 * My ring holds a check, theirs their picture, so it is plain which one I press.
 */
export function TwoRings({ mine, theirs, p, size = 44 }: { mine: boolean; theirs: boolean; p: HabitPartner; size?: number }) {
  const both = mine && theirs
  const inset = both ? size * 0.18 : 0
  const ring = (on: boolean) => `absolute top-0 flex items-center justify-center rounded-full border-2 transition-all duration-(--duration-moment) ease-calm motion-reduce:transition-none ${both ? 'border-transparent bg-hue-solid/70' : `border-hue-solid ${on ? 'bg-hue-solid' : ''}`}`
  return (
    <span aria-hidden data-two-rings={both ? 'joined' : 'apart'} className="relative block shrink-0" style={{ width: size * 1.7, height: size }}>
      <span className={ring(theirs)} style={{ width: size, height: size, insetInlineEnd: inset }}>
        {!both && <Avatar id={p.person.id ?? p.id} name={personName(p)} size={size > 60 ? 'lg' : 'sm'} src={personPicture(p)} />}
      </span>
      <span className={ring(mine)} style={{ width: size, height: size, insetInlineStart: inset }}>
        {!both && <Icon name="check" size={size > 60 ? 'md' : 'sm'} className={mine ? 'text-surface' : 'text-hue'} />}
      </span>
      {both && <span className="absolute inset-0 flex items-center justify-center text-surface"><Icon name="check" size="md" /></span>}
    </span>
  )
}

/** One day's mark: kept fills it, the tiny version half; a day not kept is an empty mark, never red. */
function Mark({ state, size }: { state: DayState; size: number }) {
  const look = state === 'done' ? 'bg-hue-solid'
    : state === 'tiny' ? 'border-2 border-hue-solid bg-[linear-gradient(90deg,var(--hue-solid)_50%,transparent_50%)]'
      : state === 'pending' || state === 'partial' ? 'border-2 border-hue-solid'
        : state === 'blank' || state === 'upcoming' || state === 'rest' ? 'scale-[0.35] bg-(--border-color-strong)' : 'border-[1.5px] border-strong'
  return <span aria-hidden className={`block shrink-0 rounded-full ${look}`} style={{ width: size, height: size }} />
}

/** A partner's last seven days, read day by day: a small row, or across the page under their weekdays. */
export function PartnerDays({ habit, name, wide = false }: { habit: SharedHabit; name: string; wide?: boolean }) {
  if (wide) {
    return (
      <ul aria-label={t('{name}, last seven days', { name })} className="grid grid-cols-7 justify-items-center" data-partner-days>
        {habit.days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5">
            <span className="sr-only">{threadDayLabel(d.date, d.state)}</span>
            <Weekday date={d.date} today={habit.today} />
            <Mark state={d.state} size={24} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul aria-label={t('{name}, last seven days', { name })} className="flex items-center gap-1.5" data-partner-days>
      {habit.days.map((d) => <li key={d.date}><span className="sr-only">{threadDayLabel(d.date, d.state)}</span><Mark state={d.state} size={10} /></li>)}
    </ul>
  )
}

const Weekday = ({ date, today }: { date: string; today: string }) => <span aria-hidden className={`text-hint ${date === today ? 'font-semibold text-strong' : 'text-muted'}`}>{weekdayLabel(date)}</span>

/** My last seven days over my partner's, each row led by whose it is. */
export function PairWeek({ days, habit, today, p }: { days: readonly DayCell[]; habit: SharedHabit; today: string; p: HabitPartner }) {
  const name = personName(p)
  const theirs = new Map(habit.days.map((d) => [d.date, d.state]))
  return (
    <div className="flex items-end gap-2">
      <span aria-hidden className="flex h-[42px] shrink-0 flex-col items-start justify-between text-hint leading-5 text-muted"><span>{t('You')}</span><Avatar id={p.person.id ?? p.id} name={name} className="size-5" src={personPicture(p)} /></span>
      <ul aria-label={t('Last seven days, you and {name}', { name })} className="grid min-w-0 flex-1 grid-cols-7 justify-items-center" data-pair-week>
      {days.map((d) => {
        const mine = shownState(d, today)
        // Their day may still be yesterday, or already tomorrow: a date they have not reached is blank.
        const their = theirs.get(d.date) ?? 'blank'
        const both = isKept(mine) && isKept(their)
        return (
          <li key={d.date} className="flex flex-col items-center gap-1" data-both={both || undefined}>
            <span className="sr-only">{t('{day}. {name}: {state}', { day: threadDayLabel(d.date, mine), name, state: STATE_TEXT[their] })}</span>
            <Weekday date={d.date} today={today} />
            {both
              ? <span aria-hidden className="flex h-[42px] w-6 items-center justify-center rounded-full bg-hue-solid text-surface"><Icon name="check" size="xs" /></span>
              : <span aria-hidden className="flex h-[42px] flex-col gap-0.5"><Mark state={mine} size={20} /><Mark state={their} size={20} /></span>}
          </li>
        )
      })}
      </ul>
    </div>
  )
}
