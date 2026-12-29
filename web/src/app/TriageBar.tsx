// The decisions of Process the Inbox as a toolbar (OpenSpec changes inbox-triage,
// phone-triage and triage-decision-groups). From 768 px: every decision a button with its
// key, in four groups by the question they answer (When, Where, Done, then the walk
// through the queue last), apart by a wider gap, wrapping by group under the card. Below 768 px (phone-triage D1, D2): two rows pinned on the tab bar,
// always in the same place under the thumb: Today, Schedule, Move, Complete and More,
// then Back and Skip; More holds Delegate, Labels, Someday, Open and Trash. Both shapes
// call the same functions as the keys, so a decision is written one way.
import { useLayoutEffect, useRef } from 'react'
import { Button, Icon, Kbd, Menu, MenuItem, MenuSeparator, type IconName } from '../ui'
import { t } from '../lib/i18n'

/** The question a decision answers (triage-decision-groups D1); `walk` moves through the queue and decides nothing. */
export type DecisionGroup = 'when' | 'where' | 'done' | 'walk'

export interface Decision {
  key: string
  group: DecisionGroup
  hint: string
  label: string
  run: () => void
  disabled?: boolean
}

const ICONS: Record<string, IconName> = {
  today: 'sun', schedule: 'calendar-days', move: 'folder-input', complete: 'check',
  delegate: 'user-round', labels: 'tag', someday: 'archive', trash: 'trash-2',
}
/** The first row on a phone; More holds the rest but Back and Skip, which are the second row. */
const FIRST = ['today', 'schedule', 'move', 'complete']
/** The rest of the decisions in the phone's More menu, before Open and Trash. */
const MORE = ['delegate', 'labels', 'someday']
/** The wide row's groups in order, named for assistive technology only (D1). */
const GROUPS: readonly DecisionGroup[] = ['when', 'where', 'done', 'walk']
const GROUP_NAME: Record<Exclude<DecisionGroup, 'walk'>, () => string> = { when: () => t('When'), where: () => t('Where'), done: () => t('Done') }

/** One target of the first row: 48 px, the icon over its word. */
const TARGET = 'flex min-h-12! min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-control text-hint press-selected focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:text-faint'

/**
 * While the bar is pinned, a toast shows above it (phone-triage D3): the lift the
 * selection bar uses, measured from where the bar's top really is, so a tab bar or the
 * app's own chrome under it never leaves the toast over the next card's decisions (#3486).
 */
export function useToastAbove(bar: { current: HTMLElement | null }, on: boolean): void {
  useLayoutEffect(() => {
    const el = bar.current
    if (!on || !el) return
    const root = document.documentElement.style
    const publish = () => {
      const above = Math.max(0, window.innerHeight - el.getBoundingClientRect().top)
      // The region's bottom adds the toast lift, the safe area and the keyboard: the lift is what is left to clear the bar, plus a gap.
      root.setProperty('--selection-lift', `max(0px, calc(${above}px + 0.5rem - var(--toast-lift, 0px) - max(1rem, var(--safe-bottom, 0px)) - var(--vv-bottom, 0px)))`)
    }
    publish()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    observer?.observe(el)
    window.addEventListener('resize', publish)
    return () => { observer?.disconnect(); window.removeEventListener('resize', publish); root.removeProperty('--selection-lift') }
  }, [bar, on])
}

function PhoneBar({ decisions, onOpen, noDelegates, pinned }: { decisions: readonly Decision[]; onOpen: () => void; noDelegates: boolean; pinned: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  useToastAbove(bar, pinned)
  const by = new Map(decisions.map((d) => [d.key, d]))
  const rest = MORE.map((k) => by.get(k)).filter((d): d is Decision => !!d)
  const [back, skip, trash] = [by.get('back'), by.get('skip'), by.get('trash')]
  return (
    <>
    {/* What is left of the screen under a short card, and the gap a long one keeps above the bar. */}
    {pinned && <div aria-hidden className="min-h-4 flex-1" />}
    <div ref={bar} role="toolbar" aria-label={t('Decisions')} data-triage-bar="phone"
      className={pinned ? 'sticky bottom-0 z-5 -mx-page-gutter border-t border-soft bg-canvas px-1 pt-1' : 'mt-4'}>
      <div className="flex">
        {FIRST.map((k) => by.get(k)).filter((d): d is Decision => !!d).map((d) => (
          <button key={d.key} type="button" disabled={d.disabled} onClick={d.run} data-decision={d.key}
            className={`${TARGET} ${d.key === 'today' ? 'font-semibold text-accent' : 'text-default'}`}>
            <Icon name={ICONS[d.key]} size="md" /><span className="max-w-full truncate">{d.label}</span>
          </button>
        ))}
        <Menu kind="menu" label={t('More')} namedByContent triggerClassName={`${TARGET} text-default`} triggerProps={{ 'data-triage-more': true }}
          trigger={<><Icon name="ellipsis" size="md" /><span className="max-w-full truncate">{t('More')}</span></>}>
          {rest.map((d) => (
            <MenuItem key={d.key} label={d.label} icon={ICONS[d.key]} disabled={d.disabled} onSelect={d.run} data-decision={d.key}
              description={d.key === 'delegate' && noDelegates ? t('Delegating needs a project you share with someone.') : undefined} />
          ))}
          <MenuItem label={t('Open')} icon="arrow-right" onSelect={onOpen} data-decision="open" />
          {trash && <><MenuSeparator /><MenuItem label={trash.label} icon={ICONS.trash} danger onSelect={trash.run} data-decision="trash" /></>}
        </Menu>
      </div>
      <div className="flex justify-between">
        {back && <Button variant="ghost" size="lg" className="min-h-12!" icon="chevron-left" disabled={back.disabled} onClick={back.run} data-decision="back">{back.label}</Button>}
        {skip && <Button variant="ghost" size="lg" className="min-h-12!" iconEnd="chevron-right" disabled={skip.disabled} onClick={skip.run} data-decision="skip">{skip.label}</Button>}
      </div>
    </div>
    </>
  )
}

export function TriageBar({ decisions, onOpen, noDelegates, phone, pinned }: {
  decisions: readonly Decision[]
  onOpen: () => void
  noDelegates: boolean
  /** Below 768 px: the two rows and the menu. */
  phone: boolean
  /** On a phone, pinned at the end of the page (the screen); the card inside Clarify keeps it in the page. */
  pinned: boolean
}) {
  if (phone) return <PhoneBar decisions={decisions} onOpen={onOpen} noDelegates={noDelegates} pinned={pinned} />
  const button = (b: Decision) => (
    <Button key={b.key} size="sm" variant={b.key === 'today' ? 'primary' : 'secondary'} disabled={b.disabled} onClick={b.run}
      aria-keyshortcuts={b.hint === 'Del' ? 'Delete' : b.hint} data-decision={b.key}>
      {b.label} <Kbd k={b.hint} only className="ms-1" />
    </Button>
  )
  // Groups are told apart by a wider gap than the buttons inside them; a group wraps whole (D2).
  return (
    <>
      <div role="toolbar" aria-label={t('Decisions')} className="mt-4 flex flex-wrap gap-x-6 gap-y-2" data-triage-bar>
        {GROUPS.map((g) => {
          const own = decisions.filter((d) => d.group === g)
          if (g === 'walk') {
            return (
              <div key={g} className="flex gap-2" data-decision-group={g}>
                {own.map(button)}
                <Button size="sm" variant="secondary" onClick={onOpen} data-decision="open">{t('Open')} <Kbd k="Enter" only className="ms-1" /></Button>
              </div>
            )
          }
          return own.length > 0 && (
            <div key={g} role="group" aria-label={GROUP_NAME[g]()} className="flex gap-2" data-decision-group={g}>
              {own.map(button)}
            </div>
          )
        })}
      </div>
      {noDelegates && <p className="mt-2 text-meta text-faint">{t('Delegating needs a project you share with someone.')}</p>}
    </>
  )
}
