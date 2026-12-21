import { Suspense, useState } from 'react'
import { Button, ConfirmDialog, Field, HUES, hueFor, Icon, Input, ListRow, MenuItem, Notice, Select, SettingRow, SettingsSection, Switch, Dialog, DialogFooter, Menu, StatusIndicator, toneForHue } from '../ui'
import { api, isNetworkError, isUnreachable } from '../lib/api'
import { refreshAfterChange } from '../lib/calendarFeeds'
import { ago } from '../lib/dates'
import { cachedCalendarSubscriptions, useWorkspaceMembers, useWorkspaceState } from '../lib/localData'
import { useEncryption } from '../lib/e2ee'
import { useOnline } from '../lib/online'
import { errorText } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { type Loaded, useLoaded } from '../lib/useLoaded'
import type { CalendarFeed, CalendarSubscription } from '../lib/types'
import { SecretReveal } from './TokensSection'
import { lazy } from '../lib/lazy'
import { deviceCalendarsAvailable } from '../lib/deviceCalendars'
import { shell } from '../lib/shell'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import { useSettingsPending } from './settingsPending'
import { workspaceLabel } from '../lib/workspaces'

// Settings → Integrations → Calendar feeds (OpenSpec change calendar-feeds, design
// D9): the owner's switch, the user's subscribed calendars, and the private task
// feed URL. The pure CalendarFeedsView renders every state; CalendarFeedsPanel
// loads and acts. Server data: offline, the last loaded state stays visible with
// actions disabled.

export interface SubscriptionDraft {
  id?: string
  url: string
  name: string
  color: string
  /** The workspace it is shared with, '' for nobody. */
  workspaceId: string
  /** A device calendar: its address is the device's, not editable. */
  device?: boolean
}

export interface CalendarFeedsViewProps {
  isOwner: boolean
  /** null while unknown (offline before the first load). */
  enabled: boolean | null
  connected: boolean
  encrypted: boolean
  subscriptions: CalendarSubscription[] | null
  /** The workspaces with someone else in them, by name (workspace-calendars). */
  workspaces: readonly { id: string; name: string }[]
  feed: CalendarFeed | null | undefined
  busy: boolean
  error: string | null
  draft: SubscriptionDraft | null
  /** The feed URL just created or rotated; shown once. */
  feedUrl: string | null
  now?: number
  onToggle: (on: boolean) => void
  onDraftChange: (d: SubscriptionDraft | null) => void
  onSave: () => void
  onRefresh: (s: CalendarSubscription) => void
  onSetEnabled: (s: CalendarSubscription, enabled: boolean) => void
  onDelete: (s: CalendarSubscription) => Promise<void> | void
  onCreateFeed: () => void
  onRotateFeed: () => Promise<void> | void
  onRevokeFeed: () => Promise<void> | void
  onSetFeedHabits: (on: boolean) => void
  onDismissUrl: () => void
  /** In a shell that reads the device's calendars (device-calendars D9): the add action's label. */
  addFromDevice?: string
  onAddFromDevice?: () => void
  children?: React.ReactNode
}

const DeviceCalendarsDialog = lazy(() => import('./DeviceCalendarsDialog'))

/** A stored fetch reason as words where the code alone does not say what to do. */
function feedErrorText(reason: string): string {
  if (reason === 'too_large') return t('the calendar is larger than {size} MB; connect it with calendar sync instead', { size: 32 })
  return reason
}

/** One line of status for a subscription row. */
export function subscriptionStatus(s: CalendarSubscription, now = Date.now()): string {
  if (s.source === 'device') return deviceStatus(s, now)
  const last = s.lastSuccessAt ? t('last success {ago}', { ago: ago(s.lastSuccessAt, now) }) : t('never refreshed')
  if (!s.enabled) return s.stoppedReason ? t('Stopped: {reason}', { reason: s.stoppedReason }) : t('Disabled')
  if (s.lastError) return t('Failed: {error} · {last}', { error: feedErrorText(s.lastError), last })
  return s.lastSuccessAt ? t('Refreshed {ago}', { ago: ago(s.lastSuccessAt, now) }) : t('Waiting for the first refresh')
}

/** A device calendar's row (device-calendars D7, D8): the device, and its last upload or why it stopped. */
function deviceStatus(s: CalendarSubscription, now: number): string {
  const device = s.deviceName || t('a device')
  if (s.stoppedReason === 'device_access') return t('{device} no longer allows reading calendars', { device })
  if (s.stoppedReason === 'device_calendar_gone') return t('The calendar is no longer on {device}', { device })
  if (!s.enabled) return t('Disabled')
  return s.lastSuccessAt ? t('From {device} · {ago}', { device, ago: ago(s.lastSuccessAt, now) }) : t('Waiting for {device}', { device })
}

const emptyDraft = (): SubscriptionDraft => ({ url: '', name: '', color: HUES[7].hex, workspaceId: '' })
const hueLabel = (n: string) => n[0].toUpperCase() + n.slice(1)

export function CalendarFeedsView(p: CalendarFeedsViewProps) {
  const [deleting, setDeleting] = useState<CalendarSubscription | null>(null)
  const [confirmFeed, setConfirmFeed] = useState<'rotate' | 'revoke' | null>(null)
  const disabled = !p.connected || p.busy
  const now = p.now ?? Date.now()
  const on = p.enabled === true
  const subs = p.subscriptions ?? []
  const sharedWith = (s: CalendarSubscription) => p.workspaces.find((w) => w.id === s.workspaceId)?.name
  return (
    <SettingsSection {...cardCopy('calendar-feeds')} testId="calendar-feeds-panel">
      {!p.connected && <Notice>{noticeCopy('calendar-feeds', 'offline')}</Notice>}
      {p.enabled !== null && (
        <SettingRow label={rowCopy('calendar-feeds', 'server', { variant: 'owner' }).label} scope={p.isOwner ? 'server' : undefined}
          description={p.isOwner || !on ? rowCopy('calendar-feeds', 'server', { variant: p.isOwner ? 'owner' : 'member' }).description : undefined}
          status={<StatusIndicator tone={toneForHue(on ? 'green' : 'slate')}>{on ? t('On') : t('Off')}</StatusIndicator>}
          control={p.isOwner && <Switch checked={on} disabled={disabled} onChange={p.onToggle} label={t('Allow calendar feeds on this server')} hideLabel />} />
      )}
      {p.error && <Notice tone="danger">{p.error}</Notice>}

      {on && (
        <>
          <div className="space-y-2 py-3" data-testid="calendar-subscriptions">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-body font-medium text-default">{t('Other calendars')}</h3>
                <p className="text-meta text-muted">{t('Read-only events next to your tasks in Day and Week. Paste a calendar\'s iCal (.ics) address.')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.addFromDevice && <Button size="sm" disabled={disabled} onClick={p.onAddFromDevice}>{p.addFromDevice}</Button>}
                <Button size="sm" icon="plus" disabled={disabled} onClick={() => p.onDraftChange(emptyDraft())}>{t('Add calendar')}</Button>
              </div>
            </div>
            {p.encrypted && <Notice>{noticeCopy('calendar-feeds', 'eventsPlain')}</Notice>}
            {p.subscriptions && subs.length === 0 && <p className="py-2 text-meta text-faint">{t('No calendars yet.')}</p>}
            <div className="-mx-3">
              {subs.map((s) => (
                <ListRow key={s.id}
                  leading={<span className="mx-1 block h-3 w-3 rounded-full bg-hue-solid" data-hue={hueFor(s.color)} aria-hidden />}
                  label={s.name}
                  meta={s.mine === false ? sharedWith(s) : (
                    <span data-subscription-status={s.id}>
                      {[subscriptionStatus(s, now), sharedWith(s)].filter(Boolean).join(' · ')}
                      {s.warnings?.length ? <span className="block text-faint">{s.warnings.join(' · ')}</span> : null}
                    </span>
                  )}
                  badges={s.mine === false ? undefined : s.stoppedReason && s.source === 'device' ? <StatusIndicator tone="danger">{t('Stopped')}</StatusIndicator> : s.lastError && s.enabled ? <StatusIndicator tone="danger">{t('Failing')}</StatusIndicator> : !s.enabled ? <StatusIndicator tone="off">{t('Off')}</StatusIndicator> : undefined}
                  menu={s.mine === false ? undefined : (
                    <Menu label={t('Actions for {name}', { name: s.name })} trigger={<Icon name="ellipsis" />} kind="menu" triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon">
                      <MenuItem label={t('Edit')} icon="pencil" disabled={disabled} onSelect={() => p.onDraftChange({ id: s.id, url: s.url ?? '', name: s.name, color: s.color, workspaceId: s.workspaceId ?? '', device: s.source === 'device' })} />
                      {s.source !== 'device' && <MenuItem label={t('Refresh now')} icon="rotate-ccw" disabled={disabled || !s.enabled} onSelect={() => p.onRefresh(s)} />}
                      <MenuItem label={s.enabled ? t('Disable') : t('Enable')} icon={s.enabled ? 'eye-off' : 'eye'} disabled={disabled} onSelect={() => p.onSetEnabled(s, !s.enabled)} />
                      <MenuItem label={t('Delete')} icon="trash-2" danger disabled={disabled} onSelect={() => setDeleting(s)} />
                    </Menu>
                  )} />
              ))}
            </div>
          </div>

          <div className="space-y-2 py-3" data-testid="calendar-task-feed">
            <h3 className="text-body font-medium text-default">{t('Your tasks as a calendar')}</h3>
            <p className="text-meta text-muted">{t('A private, read-only address that calendar apps can subscribe to. Anyone with the address can read your open dated tasks.')}</p>
            {p.encrypted && <Notice>{noticeCopy('calendar-feeds', 'titlesEncrypted')}</Notice>}
            {p.feed === undefined ? null : p.feed === null ? (
              <Button size="sm" icon="link" disabled={disabled} onClick={p.onCreateFeed}>{t('Create feed URL')}</Button>
            ) : (<div className="divide-y divide-soft">
              <SettingRow {...rowCopy('calendar-feeds', 'feed')}
                status={<span className="text-muted">{p.feed.lastUsedAt ? t('Created {ago} · last used {used}', { ago: ago(p.feed.createdAt, now), used: ago(p.feed.lastUsedAt, now) }) : t('Created {ago} · never used', { ago: ago(p.feed.createdAt, now) })}</span>}
                control={<>
                  <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setConfirmFeed('rotate')}>{t('Rotate')}</Button>
                  <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setConfirmFeed('revoke')}>{t('Revoke')}</Button>
                </>} />
              <SettingRow {...rowCopy('calendar-feeds', 'habits')}
                control={<Switch checked={p.feed.includeHabits !== false} disabled={disabled} onChange={p.onSetFeedHabits} label={rowCopy('calendar-feeds', 'habits').label} hideLabel />} />
            </div>)}
          </div>
        </>
      )}

      {p.draft && (
        <Dialog title={p.draft.id ? t('Edit calendar') : t('Add calendar')} onClose={() => p.onDraftChange(null)} size="md">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); p.onSave() }}>
            {!p.draft.device && (
              <Field label={t('Address')} description={t('The calendar\'s secret or public iCal address (https, ending in .ics on most services).')}>
                <Input aria-label={t('Calendar address')} type="url" required placeholder={t('https://…/basic.ics')} value={p.draft.url}
                  onChange={(e) => p.onDraftChange({ ...p.draft!, url: e.target.value })} data-autofocus />
              </Field>
            )}
            <Field label={t('Name')} description={t('Optional; the calendar\'s own name is used otherwise.')}>
              <Input aria-label={t('Calendar name')} value={p.draft.name} maxLength={100} onChange={(e) => p.onDraftChange({ ...p.draft!, name: e.target.value })} />
            </Field>
            <Field label={t('Colour')}>
              <Select aria-label={t('Calendar colour')} value={hueFor(p.draft.color)}
                onChange={(e) => p.onDraftChange({ ...p.draft!, color: HUES.find((h) => h.name === e.target.value)?.hex ?? p.draft!.color })}>
                {HUES.map((h) => <option key={h.name} value={h.name}>{hueLabel(h.name)}</option>)}
              </Select>
            </Field>
            {p.workspaces.length > 0 && (
              <Field label={t('Share with')}>
                <Select aria-label={t('Share with')} value={p.draft.workspaceId} onChange={(e) => p.onDraftChange({ ...p.draft!, workspaceId: e.target.value })}>
                  <option value="">{t('Nobody')}</option>
                  {p.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
            )}
            {p.error && <Notice tone="danger">{p.error}</Notice>}
            <DialogFooter>
              <Button variant="ghost" onClick={() => p.onDraftChange(null)}>{t('Cancel')}</Button>
              <Button variant="primary" type="submit" busy={p.busy} disabled={!p.connected}>{p.draft.id ? t('Save') : t('Add calendar')}</Button>
            </DialogFooter>
          </form>
        </Dialog>
      )}

      {p.feedUrl && (
        <Dialog title={t('Your task feed URL')} onClose={p.onDismissUrl} size="md">
          <div className="space-y-4" data-testid="calendar-feed-url">
            <SecretReveal what={t('address')} secret={p.feedUrl} />
            <ul className="list-disc space-y-1 ps-5 text-meta text-muted">
              <li>{t.rich('<strong>Google Calendar</strong>: Other calendars → From URL.', { strong: (chunks) => <strong className="text-default">{chunks}</strong> })}</li>
              <li>{t.rich('<strong>Outlook</strong>: Add calendar → Subscribe from web.', { strong: (chunks) => <strong className="text-default">{chunks}</strong> })}</li>
              <li>{t.rich('<strong>Apple Calendar</strong>: File → New Calendar Subscription.', { strong: (chunks) => <strong className="text-default">{chunks}</strong> })}</li>
            </ul>
            <p className="text-meta text-faint">{t('Calendar apps refresh subscriptions on their own schedule, from every few minutes to once a day.')}</p>
            <div className="flex justify-end"><Button variant="primary" onClick={p.onDismissUrl}>{t('Done')}</Button></div>
          </div>
        </Dialog>
      )}

      {deleting && (
        <ConfirmDialog title={t('Delete {name}?', { name: deleting.name })} confirmLabel={t('Delete')}
          consequence={t('Its events disappear from Day and Week on every device. The calendar itself is not changed.')}
          onConfirm={async () => { await p.onDelete(deleting); setDeleting(null) }} onCancel={() => setDeleting(null)} />
      )}
      {confirmFeed && (
        <ConfirmDialog title={confirmFeed === 'rotate' ? t('Rotate the feed URL?') : t('Revoke the feed URL?')}
          confirmLabel={confirmFeed === 'rotate' ? t('Rotate') : t('Revoke')}
          consequence={confirmFeed === 'rotate'
            ? t('The current address stops working at once. Calendar apps subscribed to it need the new one.')
            : t('The address stops working at once and calendar apps stop showing your tasks.')}
          onConfirm={async () => { await (confirmFeed === 'rotate' ? p.onRotateFeed() : p.onRevokeFeed()); setConfirmFeed(null) }}
          onCancel={() => setConfirmFeed(null)} />
      )}
      {p.children}
    </SettingsSection>
  )
}

/** The calendar settings as the server answered them; a field not answered yet is absent (feed: undefined while unknown). */
type FeedsAnswer = { enabled?: boolean; subscriptions?: CalendarSubscription[]; feed?: CalendarFeed | null }

export function CalendarFeedsPanel({ isOwner }: { isOwner: boolean }) {
  const online = useOnline()
  const { enabled: encrypted } = useEncryption()
  const { busy, error, setError, run, act } = useAction({ onError: (err) => { if (isNetworkError(err)) loaded.setError(err) } })
  const [draft, setDraft] = useState<SubscriptionDraft | null>(null)
  const [feedUrl, setFeedUrl] = useState<string | null>(null)
  const [fromDevice, setFromDevice] = useState(false)
  const ios = shell()?.platform === 'ios'

  // Offline: the subscriptions the device cached with the last event refresh.
  const cached = useLoaded(() => cachedCalendarSubscriptions(), [], { initial: [] }).data
  const loaded: Loaded<FeedsAnswer> = useLoaded<FeedsAnswer>(async () => {
    // A failure other than an unreachable server shows its text; the switch stays fresh when only the lists fail.
    const report = (err: unknown) => {
      if (isNetworkError(err)) throw err
      setError(errorText(err))
    }
    const { enabled: on } = await api.calendarFeedsSwitch.get().catch((err: unknown) => { report(err); throw err })
    if (!on) return { ...loaded.data, enabled: false }
    const both = await Promise.all([api.calendarSubscriptions(), api.calendarFeed()]).catch(report)
    return both ? { enabled: true, subscriptions: both[0].subscriptions, feed: both[1].feed } : { ...loaded.data, enabled: true }
  }, [setError], { initial: {}, when: online })
  const { data, setData } = loaded
  const enabled = data.enabled ?? (cached.length ? true : null)
  const subscriptions = data.subscriptions ?? (cached.length ? cached : null)
  useSettingsPending(enabled === null || subscriptions === null)
  const connected = online && !isUnreachable(loaded.error)
  // Sharing is offered where someone would see it: workspaces with more than one person.
  const members = useWorkspaceMembers()
  const state = useWorkspaceState()
  const workspaces = (state?.list ?? []).filter((w) => members.filter((m) => m.workspaceId === w.id).length > 1)
    .map((w) => ({ id: w.id, name: workspaceLabel(w.name, w.default) }))

  const setSubscriptions = (next: (list: CalendarSubscription[]) => CalendarSubscription[]) => setData((d) => ({ ...d, subscriptions: next(d.subscriptions ?? subscriptions ?? []) }))
  const setFeed = (feed: CalendarFeed | null) => setData((d) => ({ ...d, feed }))
  const upsert = (s: CalendarSubscription) => setSubscriptions((list) => (list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s]))
  // Day and Week read the device cache: refresh it after every change.
  const changed = () => void refreshAfterChange()

  return (
    <CalendarFeedsView isOwner={isOwner} enabled={enabled} connected={connected} encrypted={encrypted}
      subscriptions={subscriptions} workspaces={workspaces} feed={data.feed} busy={busy} error={error} draft={draft} feedUrl={feedUrl}
      onToggle={(on) => void run(async () => {
        await api.calendarFeedsSwitch.put(on)
        setData((d) => ({ ...d, enabled: on }))
        if (on) await loaded.reload()
      })}
      onDraftChange={(d) => { setDraft(d); setError(null) }}
      onSave={() => void run(async () => {
        if (!draft) return
        const shared = workspaces.length > 0 && { workspaceId: draft.workspaceId || null }
        const body = { ...(draft.device ? {} : { url: draft.url.trim() }), name: draft.name.trim() || undefined, color: draft.color, ...shared }
        const res = draft.id ? await api.updateCalendarSubscription(draft.id, body) : await api.createCalendarSubscription({ ...body, url: body.url ?? '' })
        upsert(res.subscription)
        setDraft(null)
        changed()
      })}
      onRefresh={(s) => void run(async () => { upsert((await api.refreshCalendarSubscription(s.id)).subscription); changed() })}
      onSetEnabled={(s, on) => void run(async () => { upsert((await api.updateCalendarSubscription(s.id, { enabled: on })).subscription); changed() })}
      onDelete={(s) => act(async () => {
        await api.deleteCalendarSubscription(s.id)
        setSubscriptions((list) => list.filter((x) => x.id !== s.id))
        changed()
      })}
      onCreateFeed={() => void run(async () => { const r = await api.rotateCalendarFeed(); setFeed(r.feed); setFeedUrl(r.url) })}
      onRotateFeed={() => act(async () => { const r = await api.rotateCalendarFeed(); setFeed(r.feed); setFeedUrl(r.url) })}
      onRevokeFeed={() => act(async () => { await api.revokeCalendarFeed(); setFeed(null) })}
      onSetFeedHabits={(on) => void run(async () => setFeed((await api.setCalendarFeedHabits(on)).feed))}
      onDismissUrl={() => setFeedUrl(null)}
      addFromDevice={deviceCalendarsAvailable() ? (ios ? t('Add calendars from this iPhone') : t('Add calendars from this device')) : undefined}
      onAddFromDevice={() => setFromDevice(true)}>
      {fromDevice && (
        <Suspense fallback={null}>
          <DeviceCalendarsDialog title={ios ? t('Calendars on this iPhone') : t('Calendars on this device')} deviceName={ios ? t('iPhone') : t('Phone')}
            subscriptions={subscriptions ?? []} encrypted={encrypted}
            onSaved={(saved) => { if (!saved.length) return; void loaded.reload(); changed() }} onClose={() => setFromDevice(false)} />
        </Suspense>
      )}
    </CalendarFeedsView>
  )
}
