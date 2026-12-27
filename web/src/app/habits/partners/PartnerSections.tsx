// What the Habits screen shows of partners (habit-partners): invitations to answer, the
// habits done together as cards with two rings, and the habits of the people I cheer
// for. Shared by the desktop screen and the phone's.
import { useState } from 'react'
import { habitGoal, habitStats, threadDays, type HabitOptions } from '../../../lib/habits'
import { acceptHabitPartner, endHabitPartner, sendHabitCheer, type HabitPartner } from '../../../lib/habitPartners'
import { setHabitsOn, useHabitsChoice } from '../../../lib/habitPrefs'
import { t } from '../../../lib/i18n'
import { useOnline } from '../../../lib/online'
import { requestSync } from '../../../lib/sync'
import type { Task } from '../../../lib/types'
import { useAction } from '../../../lib/useAction'
import { ActionMenu, Avatar, Button, ErrorText, Field, Icon, ListGroupHeader, Select, type HueName } from '../../../ui'
import { act } from '../../actionError'
import { navigate } from '../../router'
import { CheckInNote } from '../CheckInNote'
import { checkStateOf, habitActionItems, onCheck } from '../HabitRow'
import { addStepName, measureText } from '../habitText'
import { oftenSummary } from '../habitRule'
import { isKept, PairWeek, PartnerDays, TwoRings } from './TwoRings'
import { partnerHue, personName, personPicture, useOwnHabits, type PartnerView } from './usePartners'

export const openPartner = (id: string) => navigate({ view: 'habits', partner: id })

/** "Every day", or "3 times a week", of a habit that is not on this device. */
export function sharedOften(h: { rule: string; target?: number; period?: 'week' | 'month' }): string {
  return oftenSummary({ recurrence: h.rule, habit_target: h.target, habit_period: h.period } as Task)
}

/** An invitation to answer: who, what, and for one to do together which habit of mine it is. */
export function InvitationCard({ p }: { p: HabitPartner }) {
  const online = useOnline()
  const choice = useHabitsChoice()
  const own = useOwnHabits()
  const [choosing, setChoosing] = useState(false)
  const [habit, setHabit] = useState('')
  const { busy, error, run } = useAction()
  if (!p.invited) return null
  const name = personName(p)
  const together = p.mode === 'together'
  const accept = () => run(async () => {
    await acceptHabitPartner(p.id, together && habit ? habit : undefined)
    if (choice !== 'on') await setHabitsOn(true)
    requestSync(0)
    openPartner(p.id)
  })
  return (
    <article data-hue={partnerHue(p)} data-partner-invitation={p.id} className="surface-card space-y-3 p-4">
      <div className="flex items-center gap-3">
        <Avatar id={p.person.id ?? p.id} name={name} size="lg" src={personPicture(p)} />
        <div className="user-text min-w-0 flex-1">
          <p className="text-body text-default">{together
            ? t.rich('<b>{name}</b> invites you to do <b2>{habit}</b2> together', { name, habit: p.invited.title, b: (c) => <strong>{c}</strong>, b2: (c) => <strong>{c}</strong> })
            : t.rich('<b>{name}</b> invites you to cheer for <b2>{habit}</b2>', { name, habit: p.invited.title, b: (c) => <strong>{c}</strong>, b2: (c) => <strong>{c}</strong> })}</p>
          <p className="text-meta text-muted">{sharedOften(p.invited)}</p>
        </div>
      </div>
      {choosing && (
        <Field label={t('Your habit')}>
          <Select autoFocus value={habit} onChange={(e) => setHabit(e.target.value)} data-partner-habit>
            <option value="">{t('New: {title}', { title: p.invited.title })}</option>
            {own.map((x) => <option key={x.id} value={x.id}>{x.title || t('Untitled')}</option>)}
          </Select>
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" disabled={busy || !online} onClick={accept} data-partner-accept>{t('Accept')}</Button>
        <Button size="sm" variant="ghost" disabled={busy || !online} onClick={() => run(async () => { await endHabitPartner(p.id); navigate({ view: 'habits' }) })} data-partner-decline>{t('Decline')}</Button>
        {together && own.length > 0 && !choosing && <Button size="sm" variant="ghost" disabled={busy || !online} onClick={() => setChoosing(true)} data-partner-use-mine>{t('Use one of mine')}</Button>}
      </div>
      {!online && <p className="text-meta text-muted">{t('Answering needs a connection to your server.')}</p>}
      {error && <ErrorText>{error}</ErrorText>}
    </article>
  )
}

/** The two rings as my check button; its name says what the rings show. */
export function RingsButton({ task, rows, p, today, opts, size }: { task: Task; rows: readonly Task[]; p: HabitPartner; today: string; opts?: HabitOptions; size?: number }) {
  const state = checkStateOf(task, rows, today, opts)
  const title = task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  const name = amount ? addStepName(task.habit_step || 1, task.habit_unit, title, task.habit_ask) : t('Check in {title}', { title })
  return (
    <button type="button" onClick={() => act(onCheck(task, state))} aria-label={name} aria-pressed={amount ? undefined : state === 'kept'} data-check-in={task.id} data-kept={state === 'kept' || undefined}
      className="press-selected touch-target shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
      <TwoRings mine={state === 'kept'} theirs={isKept(p.habit?.today_state)} p={p} size={size} />
    </button>
  )
}

/** Where the two of us stand today. */
export function pairStatus(mine: boolean, p: HabitPartner): string {
  const theirs = isKept(p.habit?.today_state)
  const name = personName(p)
  return mine && theirs ? t('Both done today') : theirs ? t('{name} is done', { name }) : mine ? t('You are done today') : t('With {name}', { name })
}

interface Mine { rowsOf: (x: Task) => readonly Task[]; hue: (x: Task) => HueName; today: string; opts?: HabitOptions }

/** One habit done together: my check-in, and a week with each partner. */
function TogetherCard({ task, partners, rowsOf, hue, today, opts }: { task: Task; partners: HabitPartner[] } & Mine) {
  const rows = rowsOf(task)
  const title = task.title || t('Untitled')
  const [first] = partners
  const state = checkStateOf(task, rows, today, opts)
  const measure = habitGoal(task) > 0 ? measureText(habitStats(task, rows, today, opts), task.habit_unit) : null
  return (
    <li data-hue={hue(task)} data-habit-row={task.id} data-together={task.id} className="surface-card min-w-0 p-4">
      <div className="flex items-center gap-3">
        <RingsButton task={task} rows={rows} p={first} today={today} opts={opts} />
        <button type="button" onClick={() => openPartner(first.id)} data-partner-open={first.id}
          className="min-w-0 flex-1 rounded-control text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <span className="line-clamp-2 text-title text-strong" data-habit-title>{title}</span>
          <span className="block truncate text-meta text-muted">{measure ?? pairStatus(state === 'kept', first)}</span>
        </button>
        <ActionMenu label={t('More ways to check in {title}', { title })} align="end" width="sm:w-56" groups={[{ items: habitActionItems(task, state, today) }]}
          trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1 text-muted" />
      </div>
      {partners.map((p) => p.habit && (
        <div key={p.id} className="mt-4 space-y-2" data-pair={p.id}>
          <button type="button" onClick={() => openPartner(p.id)} className="flex w-full items-center gap-2 rounded-control text-start text-meta text-muted focus-visible:outline-2 focus-visible:outline-focus">
            <span className="min-w-0 flex-1 truncate">{personName(p)}</span>
            {/* Before the first day both kept there is nothing to count. */}
            {p.days_together > 0 && <span className="tabular-nums" data-days-together={p.days_together}>{t('{n, plural, one {# day together} other {# days together}}', { n: p.days_together })}</span>}
          </button>
          <PairWeek days={threadDays(task, rows, today, opts)} habit={p.habit} today={today} p={p} />
        </div>
      ))}
      <CheckInNote seriesId={task.id} title={title} className="mt-2" />
    </li>
  )
}

/** Wave while their day is still to do, cheer once it is done. */
export function WaveButton({ p }: { p: HabitPartner }) {
  const online = useOnline()
  const todo = p.habit?.today_state === 'pending' || p.habit?.today_state === 'partial'
  if (!todo) return null
  return (
    <Button size="sm" variant="secondary" icon={p.waved_today ? 'check' : undefined} disabled={!online || p.waved_today} data-wave={p.id}
      aria-label={p.waved_today ? undefined : t('Wave to {name}', { name: personName(p) })}
      onClick={() => { const sent = sendHabitCheer(p.id, { kind: 'wave' }); act(sent); return sent.catch(() => undefined) }}>
      {p.waved_today ? t('Waved') : t('Wave')}
    </Button>
  )
}

function CheeringRow({ p }: { p: HabitPartner }) {
  const h = p.habit
  if (!h) return null
  const name = personName(p)
  return (
    // Wraps, so with large text on a phone Wave goes under the name instead of past the edge (nightly a11y, #3660).
    <li data-hue={partnerHue(p)} data-cheering={p.id} className="surface-card flex flex-wrap items-center justify-end gap-3 p-4">
      <button type="button" onClick={() => openPartner(p.id)} data-partner-open={p.id}
        className="flex min-w-[12rem] flex-1 items-center gap-3 rounded-control text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <Avatar id={p.person.id ?? p.id} name={name} size="lg" src={personPicture(p)} />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block truncate text-title text-strong">{h.title || t('Untitled')}</span>
          <span className="block truncate text-meta text-muted">{isKept(h.today_state) ? t('{name} is done', { name }) : name}</span>
          <PartnerDays habit={h} name={name} />
        </span>
      </button>
      <WaveButton p={p} />
    </li>
  )
}

const CARDS = 'grid items-start gap-3 @[40rem]:grid-cols-2'

/** My habits done together: shown as cards, and left out of the groups below. */
export function togetherIds(views: readonly PartnerView[] | undefined, open: readonly Task[]): Set<string> {
  const mine = new Set(open.map((x) => x.id))
  return new Set((views ?? []).filter((v) => v.p.status === 'active' && v.p.mode === 'together' && v.p.habit && v.mine && mine.has(v.mine.id)).map((v) => v.mine!.id))
}

/** The invitations to answer, above everything else. */
export function InvitationsSection({ views }: { views: readonly PartnerView[] }) {
  const invitations = views.filter((v) => v.p.status === 'received' && v.p.invited)
  if (invitations.length === 0) return null
  return <div className="@container mb-4 max-w-[60rem]"><div className={CARDS}>{invitations.map((v) => <InvitationCard key={v.p.id} p={v.p} />)}</div></div>
}

export function TogetherSection({ views, together, ...mine }: { views: readonly PartnerView[]; together: ReadonlySet<string> } & Mine) {
  const tasks = [...new Map(views.filter((v) => v.mine && together.has(v.mine.id)).map((v) => [v.mine!.id, v.mine!])).values()]
  if (tasks.length === 0) return null
  return (
    <section aria-label={t('Together')} data-habit-group="together" className="@container mb-4 max-w-[60rem]">
      <ListGroupHeader title={t('Together')} bar={false} />
      <ul className={CARDS}>
        {tasks.map((x) => <TogetherCard key={x.id} task={x} partners={views.filter((v) => v.mine?.id === x.id && v.p.status === 'active' && v.p.habit).map((v) => v.p)} {...mine} />)}
      </ul>
    </section>
  )
}

export function CheeringSection({ views }: { views: readonly PartnerView[] }) {
  const watching = views.filter((v) => v.p.status === 'active' && !v.p.habit_id && v.p.habit)
  if (watching.length === 0) return null
  return (
    <section aria-label={t('Cheering for')} data-habit-group="cheering" className="@container mt-4 max-w-[60rem]">
      <ListGroupHeader title={t('Cheering for')} bar={false} />
      <ul className={CARDS}>{watching.map((v) => <CheeringRow key={v.p.id} p={v.p} />)}</ul>
    </section>
  )
}
