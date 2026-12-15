// What moves (OpenSpec change close-the-day-redesign, design D3): every unfinished
// task of the day on one list, a row each with its title, its project and why it is
// in Today, and a three-way choice: Tomorrow (the default), Later (a day from the
// date dialog, which the row then shows) and Someday. The row's menu holds Keep in
// Today and Done already, a small menu beside its button on every width, sized to
// its two items (close-the-day-wizard D5). A row the user may not edit keeps its place. Nothing here
// writes: the decisions are device state until the day is closed (D5).
import { localDueOf } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { decisionOf, type CarryDecision, type CarryTask } from '../../lib/closeDay'
import type { Project } from '../../lib/types'
import { Icon, Menu, MenuItem, SegmentedControl, TruncatedText, useFinePointer, useMediaQuery } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'

export type Kind = CarryDecision['kind']
type Choice = 'tomorrow' | 'day' | 'someday'

/** Why the task is on the list: due that day, open since an earlier day, started, or unticked on the Done step (close-the-day-wizard D4). */
function useReason() {
  const dt = useDateTimeFormat()
  return (x: CarryTask, day: string) => {
    const due = x.task.due ? localDueOf(x.task.due) : null
    if (due && due.date === day) return due.time ? t('Due today at {time}', { time: dt.formatTime(due.time) }) : t('Due today')
    if (due && due.date < day) return t('Open since {date}', { date: dt.formatDate(due.date, 'compact') })
    if (x.task.start && x.task.start !== 'someday' && x.task.start <= day) return t('Started')
    return t('Reopened')
  }
}

export function MovesList({ rows, day, decisions, projects, cursor, onCursor, onChoose, onMenu }: {
  rows: CarryTask[]
  day: string
  decisions: ReadonlyMap<string, CarryDecision>
  projects: ReadonlyMap<string, Project>
  /** The row the keys act on. */
  cursor: string | null
  onCursor: (id: string) => void
  onChoose: (x: CarryTask, kind: Kind) => void
  /** A row menu opened or closed (the screen's keys pause meanwhile). */
  onMenu: (open: boolean) => void
}) {
  const reason = useReason()
  // The keys in the menu only where there is a keyboard to press them (a fine pointer).
  const fine = useFinePointer()
  // Below 640 px each choice is as wide as its word plus a share of the row, so "Когда-нибудь" fits whole.
  const wide = useMediaQuery('(min-width: 40rem)')
  const dt = useDateTimeFormat()
  const choices: { value: Choice; label: string }[] = [
    { value: 'tomorrow', label: t('Tomorrow') },
    { value: 'day', label: t('Later') },
    { value: 'someday', label: t('Someday') },
  ]
  return (
    <ul className="-mx-2 sm:-mx-3" aria-label={t('What moves')} data-carry-list>
      {rows.map((x) => {
        const d = decisionOf(decisions, x)
        const project = x.task.project_id ? projects.get(x.task.project_id) : undefined
        const current = x.task.id === cursor
        const title = x.task.title || t('Untitled')
        return (
          <li key={x.task.id} data-carry-row={x.task.id} data-carry-decision={d.kind} aria-current={current ? 'true' : undefined}
            onClick={() => onCursor(x.task.id)} onFocusCapture={() => onCursor(x.task.id)}
            className={`flex flex-wrap items-center gap-x-2 gap-y-2 rounded-control px-2 py-2.5 transition-colors duration-(--duration-ui) sm:flex-nowrap sm:gap-x-4 sm:px-3 ${current ? 'bg-selected-row' : ''}`}>
            <div className="min-w-0 flex-1">
              <TruncatedText as="p" wrap="phone" text={title} className={`user-text text-body ${d.kind === 'done' ? 'text-muted line-through decoration-faint' : 'text-strong'}`} data-carry-title="" />
              <p className="flex min-w-0 flex-wrap gap-x-1.5 text-meta text-muted">
                {project && <span className="truncate">{project.name}</span>}
                {project && <span aria-hidden="true">·</span>}
                <span data-carry-reason>{reason(x, day)}</span>
                {d.kind === 'day' && <>
                  <span aria-hidden="true">·</span>
                  <button type="button" className="cursor-pointer text-accent hover:underline" onClick={() => onChoose(x, 'day')} data-carry-day>
                    {t('Moves to {date}', { date: dt.formatDate(d.date, 'compact') })}
                  </button>
                </>}
                {d.kind === 'keep' && x.editable && <><span aria-hidden="true">·</span><span className="text-default" data-carry-note>{x.reopened ? t('Keeps its place') : t('Stays in Today')}</span></>}
                {d.kind === 'done' && <><span aria-hidden="true">·</span><span className="text-default" data-carry-note>{t('Done already')}</span></>}
              </p>
            </div>
            {/* Below 640 px the menu stays on the title's line and the choice takes the next line, as wide
                as the row and never wider (a long word truncates), so nothing scrolls sideways at 360 px. */}
            {x.editable ? (
              <>
                <SegmentedControl<Choice> options={choices} label={t('What happens to {title}', { title })} data-carry-choices
                  fill={!wide} className="max-sm:order-last sm:shrink-0"
                  value={d.kind === 'tomorrow' || d.kind === 'day' || d.kind === 'someday' ? d.kind : ('' as Choice)}
                  onChange={(c) => onChoose(x, c)} />
                <Menu kind="menu" label={t('More for {title}', { title })} trigger={<Icon name="ellipsis" />} onOpenChange={onMenu} anchored width="w-max"
                  triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon touch-target shrink-0" triggerProps={{ 'data-carry-menu': x.task.id }}>
                  <MenuItem label={x.reopened ? t('Leave as it is') : t('Keep in Today')} icon="calendar-check" shortcut={fine ? 'h' : undefined} checked={d.kind === 'keep'} onSelect={() => onChoose(x, 'keep')} data-carry-choice="keep" />
                  <MenuItem label={t('Done already')} icon="circle-check-big" shortcut={fine ? 'd' : undefined} checked={d.kind === 'done'} onSelect={() => onChoose(x, 'done')} data-carry-choice="done" />
                </Menu>
              </>
            ) : (
              <p className="shrink-0 text-meta text-faint" data-carry-readonly>{t('Keeps its place')}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
