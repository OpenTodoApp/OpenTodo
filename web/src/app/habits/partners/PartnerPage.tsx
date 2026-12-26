// A habit partner at /habits/with/<id> (habit-partners): the habit we do together with
// its two rings, or the one I cheer for, or mine that someone watches, then what we said
// to each other. An invitation not answered yet is answered here, also while Habits is off.
import { habitRowsOf, threadDays } from '../../../lib/habits'
import { endHabitPartner } from '../../../lib/habitPartners'
import { t } from '../../../lib/i18n'
import { useLiveTasks } from '../../../lib/liveTasks'
import { ActionMenu, PageBody, PageHeader, Skeleton } from '../../../ui'
import { navigate } from '../../router'
import { useToday } from '../../useViews'
import { AmountHost } from '../AmountDialog'
import { habitHue } from '../habitText'
import { checkStateOf } from '../HabitRow'
import { useHabitOptions } from '../useHabitOptions'
import { CheerBar, PartnerMessages } from './PartnerMessages'
import { InvitationCard, pairStatus, RingsButton, sharedOften } from './PartnerSections'
import { isKept, PairWeek, PartnerDays } from './TwoRings'
import { partnerHue, personName, usePartners } from './usePartners'

export function PartnerPage({ id }: { id: string }) {
  const views = usePartners()
  const tasks = useLiveTasks()
  const today = useToday()
  const opts = useHabitOptions()
  const back = { label: t('Habits'), onClick: () => navigate({ view: 'habits' }) }
  if (!views || !tasks) return <PageBody width="form"><div className="py-6"><Skeleton shape="line" count={4} label={t('Loading habit')} /></div></PageBody>
  const view = views.find((v) => v.p.id === id && v.p.status !== 'sent')
  if (!view) {
    return (
      <PageBody width="form">
        <PageHeader title={t('Habits')} back={back} />
        <p className="py-6 text-body text-muted" data-partner-missing>{t('You are not partners any more.')}</p>
      </PageBody>
    )
  }
  const { p, mine } = view
  if (p.status === 'received') return <PageBody width="form"><PageHeader title={t('Habits')} back={back} /><div className="py-2"><InvitationCard p={p} /></div></PageBody>
  const name = personName(p)
  const rows = mine ? habitRowsOf(tasks)(mine) : []
  const title = (mine ? mine.title : p.habit?.title) || t('Untitled')
  const kept = !!mine && checkStateOf(mine, rows, today, opts) === 'kept'
  const meta = p.mode === 'together' ? t('With {name}', { name }) : mine ? t('{name} cheers for you', { name }) : p.habit ? `${name} · ${sharedOften(p.habit)}` : name
  return (
    <PageBody width="form" data-partner-page={p.id}>
      <PageHeader title={title} back={back} meta={meta}
        menu={<ActionMenu label={t('Habit actions')} groups={[{ items: [
          ...(mine ? [{ kind: 'action' as const, id: 'open', label: t('Open'), icon: 'panel-right' as const, onSelect: () => navigate({ view: 'habits', id: mine.id }) }] : []),
          { kind: 'confirm', id: 'stop', label: t('Stop being partners'), icon: 'x', tone: 'danger',
            confirm: { title: t('Stop being partners'), body: t('You and {name} no longer see each other’s habit here, and your messages are deleted. The habits stay.', { name }), confirmLabel: t('Stop'),
              onConfirm: async () => { await endHabitPartner(p.id); navigate({ view: 'habits' }) } } },
        ] }]} />} />
      <div data-hue={mine ? habitHue(mine) : partnerHue(p)} className="space-y-6 px-1 pb-8">
        {mine && p.mode === 'together' && p.habit && (
          <>
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <RingsButton task={mine} rows={rows} p={p} today={today} opts={opts} size={104} />
              {p.days_together > 0 && <p className="text-display tabular-nums text-strong" data-days-together={p.days_together}>{t('{n, plural, one {# day together} other {# days together}}', { n: p.days_together })}</p>}
              {(kept || isKept(p.habit.today_state)) && <p className={p.days_together > 0 ? 'text-meta text-muted' : 'text-heading text-strong'}>{pairStatus(kept, p)}</p>}
            </div>
            <PairWeek days={threadDays(mine, rows, today, opts)} habit={p.habit} today={today} p={p} />
          </>
        )}
        {!mine && p.habit && <div className="py-4"><PartnerDays habit={p.habit} name={name} wide /></div>}
        {!p.habit && (p.mode === 'together' || !mine) && <p className="text-body text-muted" data-partner-hidden>{t('{name}’s habit is not shared right now.', { name })}</p>}
        {p.habit && <CheerBar p={p} />}
        <PartnerMessages p={p} />
      </div>
      <AmountHost />
    </PageBody>
  )
}
