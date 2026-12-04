// A day's things as marks (OpenSpec changes calendar-quarter-and-plan-polish D2 and
// phone-month-glance D1): each in its Colour by hue, solid for a task and dashed for a
// repeating occurrence, dimmed when past or done, with its title where the cell is wide
// enough and a short bar where it is not, then "+N". Decoration: the cell names the day.
import { t } from '../../lib/i18n'
import type { HueName } from '../../ui'

export interface DayMark {
  hue: HueName | undefined
  projected: boolean
  dim: boolean
  title: string
}

export function DayMarks({ marks, rest, view, className = '' }: {
  marks: readonly DayMark[]
  /** The things past the marks, shown as "+N". */
  rest: number
  /** Names the data attributes the view's tests and scripts read: `data-quarter-mark` and `-more`, or `data-month-mark` and `-marks-more` (Month's `data-month-more` is its desktop control). */
  view: 'quarter' | 'month'
  /** Month's phone cell insets the marks to its date number. */
  className?: string
}) {
  const more = view === 'quarter' ? 'data-quarter-more' : 'data-month-marks-more'
  if (marks.length === 0 && rest <= 0) return null
  return (
    <div aria-hidden className={`@container/day-marks flex min-w-0 flex-col gap-0.5 ${className}`}>
      {marks.map((m, i) => (
        <span key={i} {...{ [`data-${view}-mark`]: m.projected ? 'projected' : 'task' }} data-hue={m.hue}
          className={`ui-block ui-block--row ui-day-mark ${m.projected ? 'ui-block--projected' : ''} ${m.dim && !m.projected ? 'ui-block--past' : ''}`}>
          <span>{m.title || t('Untitled')}</span>
        </span>
      ))}
      {rest > 0 && <span {...{ [more]: rest }} className="text-hint leading-none text-muted tabular-nums">{t('+{n}', { n: rest })}</span>}
    </div>
  )
}
