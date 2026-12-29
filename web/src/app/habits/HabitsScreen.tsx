// The Habits screen (OpenSpec change habits-home, design D9): every open habit by
// part of the day (Morning, Afternoon, This Evening, then Any time), ordered by time
// and title, then a folded Graduated group; /habits/<id> is a habit's page (habits-polish D3). One title row of chrome; rendered from
// the device's rows only, offline too. While Habits is not on, the address says so.
import { useState } from 'react'
import { habitStats, keptDays } from '../../lib/habits'
import { resume } from '../../lib/habitActions'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { t } from '../../lib/i18n'
import { Button, EmptyState, Icon, type IconName, ListGroupHeader, PageBody, PageHeader, useMediaQuery, type HueName } from '../../ui'
import { HabitBoard } from './HabitBoard'
import { HabitsOverview } from './HabitsOverview'
import { GoalTrackerStrip } from '../goals/GoalTrackers'
import type { Task } from '../../lib/types'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { openHabitForm } from './habitFormStore'
import { HabitPage } from './HabitPage'
import { HabitRow } from './HabitRow'
import { PartnerPage } from './partners/PartnerPage'
import { CheeringSection, InvitationsSection, TogetherSection, togetherIds } from './partners/PartnerSections'
import { usePartners } from './partners/usePartners'
import { DayNoteHost } from './DayNoteDialog'
import { AmountHost } from './AmountDialog'
import { GROUP_TITLE, progressText, useHabitsModel } from './useHabitsModel'

export const STARTERS = [() => t('Drink water'), () => t('Read 10 minutes'), () => t('Walk after lunch')]

const STARTER_CARDS: { title: () => string; meta: () => string; icon: IconName; hue: HueName }[] = [
  { title: () => t('Drink water'), meta: () => t('Every day · 8 glasses'), icon: 'sparkles', hue: 'blue' },
  { title: () => t('Read 10 minutes'), meta: () => t('Evening · 1 page on hard days'), icon: 'book-open', hue: 'indigo' },
  { title: () => t('Walk after lunch'), meta: () => t('Afternoon · After lunch'), icon: 'activity', hue: 'green' },
  { title: () => t('Morning stretch'), meta: () => t('Morning · 2 min fallback'), icon: 'sunrise', hue: 'yellow' },
  { title: () => t('Workout'), meta: () => t('3 times a week · Strength'), icon: 'dumbbell', hue: 'pink' },
  { title: () => t('Evening journal'), meta: () => t('Evening · 1 line before bed'), icon: 'moon', hue: 'violet' },
]

export function HabitsOff() {
  return (
    <PageBody width="form" data-habits-off>
      <PageHeader title={t('Habits')} />
      <EmptyState icon="leaf" title={t('Habits is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'account', page: 'profile', anchor: 'how-you-work' })}>{t('How you work')}</Button>} />
    </PageBody>
  )
}

export default function HabitsScreen({ id, partner }: { id?: string; partner?: string } = {}) {
  const on = useHabitsEnabled()
  const today = useToday()
  const model = useHabitsModel(today, today)
  const opts = model.opts
  // From 640 px the habits are a week board under the week's tiles (habits-board D1); below, the rows.
  const board = useMediaQuery('(min-width: 40rem)')
  const views = usePartners() ?? []
  // An invitation is answered here while Habits is still off (habit-partners).
  if (partner) return <PartnerPage key={partner} id={partner} />
  if (!on) return model.loaded ? <HabitsOff /> : null
  if (id) return <HabitPage key={id} id={id} />
  const hue = model.hue
  const together = togetherIds(views, model.open)
  const groups = model.groups.map(({ g, items }) => ({ g, items: items.filter((x) => !together.has(x.id)) })).filter((x) => x.items.length > 0)
  return (
    <PageBody width={board ? 'wide' : 'form'} data-habits-page>
      <PageHeader title={t('Habits')} help="habits" meta={progressText(model.progress, true)}
        actions={<Button variant="primary" size="sm" icon="plus" onClick={() => openHabitForm()} data-new-habit>{t('New habit')}</Button>} />
      {model.count === 0 && model.graduated.length === 0 && views.length === 0 && (
        <section className="py-8" data-habit-starters>
          <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-heading font-semibold text-strong">{t('Start with something small')}</h2>
              <p className="mt-1 text-body text-muted">{t('Pick a starter to pre-fill the drawer, or create your own habit.')}</p>
            </div>
            <Button variant="primary" size="sm" icon="plus" onClick={() => openHabitForm()}>{t('Create custom')}</Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {STARTER_CARDS.map((card) => {
              const title = card.title()
              return (
                <button
                  key={title}
                  type="button"
                  data-hue={card.hue}
                  onClick={() => openHabitForm({ title })}
                  className="surface-card group flex items-start gap-3 rounded-card p-4 text-start transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-hue-soft text-hue-solid">
                    <Icon name={card.icon} size="sm" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium text-strong group-hover:text-accent">{title}</span>
                    <span className="mt-0.5 block text-meta text-muted">{card.meta()}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      {board && model.count > 0 && <HabitsOverview habits={model.open} rowsOf={model.rowsOf} today={today} opts={opts} progress={model.progress} />}
      <GoalTrackerStrip today={today} scope="habits" />
      <InvitationsSection views={views} />
      {!board && <TogetherSection views={views} together={together} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} />}
      {board ? groups.length > 0 && <HabitBoard groups={groups} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} move={model.move} /> : groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_TITLE[g]()} data-habit-group={g}>
          <ListGroupHeader title={GROUP_TITLE[g]()} />
          <ul className="space-y-0.5">
            {items.map((x) => {
              const rows = model.rowsOf(x)
              return <HabitRow key={x.id} series={x} rows={rows} stats={habitStats(x, rows, today, opts)} hue={hue(x)} today={today} opts={opts}
                place={{ part: items.map((y) => y.id), move: model.move }} />
            })}
          </ul>
        </section>
      ))}
      {/* The board's days stay under the week's tiles; the cards follow it. */}
      {board && <TogetherSection views={views} together={together} rowsOf={model.rowsOf} hue={hue} today={today} opts={opts} />}
      <CheeringSection views={views} />
      <GraduatedGroup habits={model.graduated} rowsOf={model.rowsOf} hue={hue} />
      <DayNoteHost />
      <AmountHost />
    </PageBody>
  )
}

/** Graduated habits, folded, with how long each was kept and Resume (habits-home D7); shared with the phone screen. */
export function GraduatedGroup({ habits, rowsOf, hue }: { habits: readonly Task[]; rowsOf: (t: Task) => readonly Task[]; hue: (t: Task) => HueName }) {
  const [graduatedOpen, setGraduatedOpen] = useState(false)
  const today = useToday()
  const model = { graduated: habits, rowsOf }
  return (
    <>
      {habits.length > 0 && (
        <section aria-label={t('Graduated')} data-habit-group="graduated">
          <ListGroupHeader title={t('Graduated')} count={model.graduated.length} countLabel={(n) => t('{n, plural, one {# graduated habit} other {# graduated habits}}', { n })}
            collapsed={!graduatedOpen} onToggle={() => setGraduatedOpen((v) => !v)} />
          {graduatedOpen && (
            <ul className="space-y-0.5">
              {model.graduated.map((x) => (
                <li key={x.id} data-hue={hue(x)} data-graduated={x.id} className="flex min-h-11 items-center gap-3 rounded-control px-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-soft ring-1 ring-hue-solid" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-default">{x.title || t('Untitled')}</span>
                    <span className="block text-meta text-muted" data-kept-for>{t('{n, plural, one {Kept for # day} other {Kept for # days}}', { n: keptDays(x, model.rowsOf(x), undefined, today) })}</span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => act(resume(x.id).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) }))} data-resume>{t('Resume')}</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
