// One step of a guided review (OpenSpec changes review-guided-stepper D1 and
// close-the-day D2): the card with its position, a title that takes focus and a
// badge, the step's content, and Back / Next below it. The weekly review and
// Close the day render the same markup, so the review screens keep one look
// (close-the-day-wizard D2); Close the day puts Back / Next in the card's footer,
// with its secondary "Close the day" before Next, and Undo in the card's header.
import type { ReactNode, RefObject } from 'react'
import { Button, Card, Icon, type IconName } from '../../ui'
import { t } from '../../lib/i18n'

export interface StepNext {
  label: string
  onClick: () => void
  /** The last step's action: a check instead of the chevron, `data-review-finish` instead of `data-review-next`. */
  finish?: boolean
}

export function StepCard({ step, position, title, titleRef, titleId = 'review-step-title', icon, badge, onBack, next, secondary, navInside = false, children, ...hooks }: {
  step: string
  /** "Step 2 of 3 · Close the day". */
  position: string
  title: string
  titleRef: RefObject<HTMLHeadingElement | null>
  /** The title's id, which names the card (scripts and the docs screenshots look for it). */
  titleId?: string
  icon: IconName
  /** The header's end: a status badge, or a control for the step (Close the day's Undo). */
  badge?: ReactNode
  onBack: (() => void) | null
  next: StepNext
  /** A secondary action before Next (Close the day's "Close the day" on its first two steps). */
  secondary?: ReactNode
  /** Back and Next in the card's footer instead of a row below it. */
  navInside?: boolean
  children: ReactNode
  /** Test and script hooks on the card (`data-close-step`). */
  [hook: `data-${string}`]: string | boolean | undefined
}) {
  const nav = (
    <div className={`flex items-center justify-between gap-2 ${navInside ? 'border-t border-default px-4 py-3 sm:px-6' : 'mt-4'}`} data-review-nav>
      {onBack ? <Button variant="ghost" icon="chevron-left" onClick={onBack} data-review-back>{t('Back')}</Button> : <span />}
      <div className="flex min-w-0 items-center justify-end gap-2 max-sm:flex-1">
        {secondary}
        {next.finish
          ? <Button variant="primary" className="max-sm:flex-1" icon="check" onClick={next.onClick} data-review-finish>{next.label}</Button>
          : <Button variant="primary" className="max-sm:flex-1" iconEnd="chevron-right" onClick={next.onClick} data-review-next>{next.label}</Button>}
      </div>
    </div>
  )
  return (
    <>
      <Card as="section" padding="none" aria-labelledby={titleId} data-review-step={step} {...hooks}>
        <header className="flex items-start gap-3 border-b border-default px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-raised text-muted">
            <Icon name={icon} size="lg" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-hint font-semibold uppercase tracking-wide text-faint" data-review-position>{position}</p>
            {/* Focused from code on each step so a screen reader reads it; not a stop for Tab, so no ring (precision-polish D6). */}
            <h2 id={titleId} ref={titleRef} tabIndex={-1} className="mt-0.5 text-h2 font-semibold text-strong outline-none">
              {title}
            </h2>
          </div>
          {badge}
        </header>
        <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6">{children}</div>
        {navInside && nav}
      </Card>
      {!navInside && nav}
    </>
  )
}
