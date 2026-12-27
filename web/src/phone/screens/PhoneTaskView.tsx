// The task page on a phone, as a drawing (OpenSpec change phone-ui-trial, "Phone
// task page"): the title and the note first, because that is the task; then what
// the task has, as cards of rows, the last row Add for what it could have. Everything
// comes in as props, so the screen (fed by the hooks the desktop page runs on) and
// the stories draw the same thing.
import type { ReactNode, RefObject } from 'react'
import { PRIORITY_RING } from '../../lib/priority'
import { t } from '../../lib/i18n'
import { Icon } from '../../ui'
import { FactCard, FactRow, type FactAnchor, type FactModel } from '../components/FactRow'
import { PhoneHeader } from '../components/PhoneHeader'

export interface PhoneTaskViewProps {
  /** The title: the screen passes its field, a story a heading. */
  title: ReactNode
  done: boolean
  /** Closed as Won't do (wont-do D4): a dash instead of the check. */
  wontDo?: boolean
  priority: 1 | 2 | 3 | 4
  /** A task the person may not change: the check is off. */
  readOnly?: boolean
  /** The list the task was opened from ("Today"); without one, Back alone. */
  backLabel: string
  /** The facts the task has, in cards: when, then where and what. */
  schedule: FactModel[]
  details: FactModel[]
  /** The last row of the cards: the Add menu of the facts it does not have, and Attach. */
  add?: ReactNode
  /** The facts' container (where focus goes back to Add when a fact added empty leaves). */
  factsRef?: RefObject<HTMLElement | null>
  /** The fact whose sheet is open. */
  openFact?: string | null
  factAnchor?: FactAnchor
  /** Lines above the title (a reader's note, the sample notice). */
  notice?: ReactNode
  /** Under the title: the parent and the repeating task it belongs to. */
  relations?: ReactNode
  notes: ReactNode
  /** Under the cards: a rotation's line, the location's map. */
  extra?: ReactNode
  /** Subtasks, custom fields, attachments and the conversation, drawn by the screen. */
  rest?: ReactNode
  menu?: ReactNode
  /** Previous and next task in the bar, before the menu, while this device keeps them there (phone-task-bar-arrows D1). */
  steps?: ReactNode
  onBack: () => void
  onToggle: () => void
  onFact: (id: string) => void
}

export function PhoneTaskView(p: PhoneTaskViewProps) {
  // Add ends the last card; a task with no fact to show has a card of Add alone.
  const add = !p.readOnly && p.add ? <li data-fact-add>{p.add}</li> : null
  const cards = [
    { id: 'schedule', label: t('Schedule'), facts: p.schedule },
    { id: 'details', label: t('Details'), facts: p.details },
  ].filter((c) => c.facts.length > 0)
  if (!cards.length && add) cards.push({ id: 'details', label: t('Details'), facts: [] })
  return (
    // The conversation's tab bar pins just under the bar: it reads the bar's height here, as on the desktop page.
    <div data-phone-screen="task" className="min-h-full bg-canvas [--panel-header-h:calc(3rem+max(0.25rem,var(--safe-top)))]">
      {/* Back and the menu (phone-calm D2): the next and previous task are in the menu, or beside it when this device asks (phone-task-bar-arrows D1). */}
      <PhoneHeader shown title=""
        lead={(
          <button type="button" onClick={p.onBack} aria-label={p.backLabel ? undefined : t('Back to the list')} data-page-back
            className="flex min-h-11 min-w-11 items-center gap-0.5 rounded-control ps-1 pe-2 text-prose text-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
            <Icon name="chevron-left" size="md" /><span className="max-w-[8rem] truncate">{p.backLabel}</span>
          </button>
        )}
        trailing={<>{p.steps}{p.menu}</>} />

      <div className="flex flex-col gap-5 px-4 pb-8 pt-3">
        {p.notice}
        <div className="flex items-start gap-1">
          <button type="button" aria-pressed={p.done} disabled={p.readOnly} aria-label={p.wontDo ? t("Reopen task, marked Won't do") : p.done ? t('Reopen task') : t('Complete task')} onClick={p.onToggle} data-phone-check
            className="-ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-focus">
            <span aria-hidden className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${p.done ? 'border-transparent bg-faint text-on-accent' : PRIORITY_RING[p.priority]}`}>
              {p.done && <Icon name={p.wontDo ? 'minus' : 'check'} size="sm" />}
            </span>
          </button>
          <div className="min-w-0 flex-1 pt-1.5" data-task-content>
            {p.title}
            <div className="mt-2 text-prose text-default" data-phone-notes>{p.notes}</div>
          </div>
        </div>
        {/* The whole width, not the title's column: a repeating task's scope control needs it in a long language at 360 px. */}
        {p.relations}

        <div ref={p.factsRef as RefObject<HTMLDivElement | null> | undefined} className="contents" data-facts>
        {cards.map((c, i) => (
          <FactCard key={c.id} label={c.label}>
            {c.facts.map((f) => <FactRow key={f.id} fact={f} open={p.openFact === f.id} anchor={p.factAnchor} onOpen={p.onFact} />)}
            {i === cards.length - 1 && add}
          </FactCard>
        ))}
        {p.extra}
        </div>
        {p.rest}
      </div>
    </div>
  )
}
