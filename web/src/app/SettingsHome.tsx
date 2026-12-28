// Settings home on wide screens (OpenSpec change settings-rethink, design D8;
// settings-navigation "Settings overview" & "Settings home needs attention"):
// a "Needs attention" strip (online only, hidden when empty) and one group
// section per visible group listing its sections.
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useHosted } from '../lib/hosted'
import { t } from '../lib/i18n'
import { useOnline } from '../lib/online'
import type { User } from '../lib/types'
import { Icon } from '../ui'
import { followLink } from './settingsLinks'
import { openSetting } from './settingsIndex'
import { routePath, type SettingsSectionId } from './router'
import { groupedSections } from './settingsSections'
import { TrySomethingNew } from './TrySomethingNew'

export interface AttentionItem {
  id: 'backups' | 'outgoing-email' | 'mfa' | 'push'
  label: string
  section: SettingsSectionId
  page: string
  anchor?: string
  tone: 'warning' | 'danger'
}

export interface HomeState {
  backupUnrun?: boolean
  outgoingEmailOff?: boolean
  mfaOff?: boolean
  pushOff?: boolean
}

/** Derives the "Needs attention" items from session state (settings-navigation "Settings home needs attention"). */
export function buildAttentionItems(state: HomeState, isOwner: boolean, hosted: boolean): AttentionItem[] {
  const items: AttentionItem[] = []
  if (isOwner && !hosted && state.backupUnrun) {
    items.push({ id: 'backups', label: t('No backup has run yet'), section: 'server', page: 'backups', anchor: 'backups-heading', tone: 'warning' })
  }
  if (isOwner && !hosted && state.outgoingEmailOff) {
    items.push({ id: 'outgoing-email', label: t('Outgoing email is not configured'), section: 'server', page: 'outgoing-email', anchor: 'outgoing-email-heading', tone: 'warning' })
  }
  if (state.mfaOff) {
    items.push({ id: 'mfa', label: t('Two-factor authentication is off'), section: 'account', page: 'security', anchor: 'mfa-heading', tone: 'warning' })
  }
  if (state.pushOff) {
    items.push({ id: 'push', label: t('Push notifications are off for this device'), section: 'notifications', page: 'push', anchor: 'notifications-heading', tone: 'warning' })
  }
  return items
}

function useHomeState(user: User, online: boolean, hosted: boolean, override?: HomeState): HomeState {
  const [state, setState] = useState<HomeState>(override ?? {})
  useEffect(() => {
    if (override) { setState(override); return }
    if (!online) { setState({}); return }
    let live = true
    const isOwner = user.role === 'owner'
    const fetchAll = async () => {
      const next: HomeState = {}
      const jobs: Promise<void>[] = [
        api.mfaStatus().then((d) => { next.mfaOff = !d.mfa?.enrolled }).catch(() => {}),
      ]
      if (isOwner && !hosted) {
        jobs.push(
          api.smtpSettings().then((d) => { next.outgoingEmailOff = !d.configured }).catch(() => {}),
          api.backupStatus().then((d) => { next.backupUnrun = !!d.enabled && !d.lastRun }).catch(() => {}),
        )
      }
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        next.pushOff = true
      }
      await Promise.all(jobs)
      if (live) setState(next)
    }
    void fetchAll()
    return () => { live = false }
  }, [user.role, online, hosted, override])
  return override ?? state
}

export function SettingsHome({ user, stateOverride, onlineOverride }: { user: User; stateOverride?: HomeState; onlineOverride?: boolean }) {
  const netOnline = useOnline()
  const online = onlineOverride ?? netOnline
  const hosted = useHosted()
  const state = useHomeState(user, online, hosted, stateOverride)
  const attention = online ? buildAttentionItems(state, user.role === 'owner', hosted) : []

  return (
    <div className="space-y-8" data-settings-home>
      <div data-settings-page-head>
        <p aria-hidden="true" className="text-h1 text-strong">{t('Settings')}</p>
        <p className="mt-2 max-w-[72ch] text-body text-muted" data-settings-lead>
          {t('Your account, how the app behaves, your data and this server.')}
        </p>
      </div>

      {attention.length > 0 && (
        <section aria-labelledby="settings-needs-attention" className="space-y-2" data-settings-attention>
          <h2 id="settings-needs-attention" className="text-h3 font-semibold text-strong">{t('Needs attention')}</h2>
          <ul className="divide-y divide-(--ot-border) border-y border-soft">
            {attention.map((item) => (
              <li key={item.id}>
                <a href={routePath({ view: 'settings', section: item.section, page: item.page })}
                  data-attention-item={item.id}
                  className="-mx-3 flex min-h-11 items-center gap-3 rounded-control px-3 py-2.5 text-body text-default hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                  onClick={(e) => {
                    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                    e.preventDefault()
                    openSetting(user, { section: item.section, page: item.page, anchor: item.anchor })
                  }}>
                  <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${item.tone === 'danger' ? 'bg-danger' : 'bg-warn'}`} />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  <span className="ms-auto text-faint"><Icon name="chevron-right" size="xs" /></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <TrySomethingNew />

      <div className="grid gap-6 sm:grid-cols-2" data-settings-home-groups>
        {groupedSections(user).map(({ group, sections }) => (
          <section key={group.id} aria-labelledby={`home-group-${group.id}`} className="space-y-2" data-settings-home-group={group.id}>
            <h2 id={`home-group-${group.id}`} className="text-h3 font-semibold text-strong">{group.label}</h2>
            <ul className="divide-y divide-(--ot-border) border-y border-soft">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={routePath({ view: 'settings', section: s.id })}
                    data-settings-home-link={s.id}
                    className="-mx-3 flex min-h-11 items-center gap-3 rounded-control px-3 py-2.5 text-body text-default hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                    onClick={(e) => followLink(e, { view: 'settings', section: s.id })}>
                    <span className="text-muted"><Icon name={s.icon} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-strong">{s.label}</span>
                      <span className="block truncate text-meta text-muted">{s.description(user)}</span>
                    </span>
                    <span className="text-faint"><Icon name="chevron-right" size="xs" /></span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
