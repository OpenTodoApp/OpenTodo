// App icon badge (OpenSpec changes `app-icon-badge`, `badge-overdue`): the signed-in
// app keeps the badge current, and Settings → Notifications has the per-device choice
// of what it counts (Today, Earlier, Off), shown only where the browser can badge the
// installed app or the iPhone app does (ios-app-icon-badge D3). The badge itself is kept by AppBadgeSync (its own module, so the
// first load does not carry the settings copy).
import { useEffect, useState } from 'react'
import { BADGE_MODES, badgeSupported, setBadgeMode, useBadgeMode, type BadgeMode } from '../lib/appBadge'
import { has } from '../lib/shell'
import { shellNotificationsEnabled } from '../lib/shellPublish'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import { Notice, SegmentedControl, SettingRow, SettingsSection } from '../ui'

const MODE_LABEL: Record<BadgeMode, () => string> = { today: () => t('Today'), overdue: () => t('Earlier'), off: () => t('Off') }

export function AppBadgeView({ mode, permission, onChange }: { mode: BadgeMode; permission: NotificationPermission | 'unsupported'; onChange: (mode: BadgeMode) => void }) {
  const row = rowCopy('app-badge', 'count')
  return (
    <SettingsSection {...cardCopy('app-badge')}>
      <SettingRow {...row} id="app-badge"
        control={<SegmentedControl<BadgeMode> label={row.label} value={mode} onChange={onChange}
          options={BADGE_MODES.map((m) => ({ value: m, label: MODE_LABEL[m]() }))} data-app-badge-mode />} />
      {mode !== 'off' && permission !== 'granted' && <Notice>{noticeCopy('app-badge', 'permission')}</Notice>}
    </SettingsSection>
  )
}

/** Settings → Notifications → App icon badge; nothing where badges are not supported. */
export function AppBadgeSection() {
  const mode = useBadgeMode()
  // The iPhone app badges its own icon (ios-app-icon-badge D3); the web view has no Badging API.
  const inShell = !badgeSupported() && has('badge')
  // In the iPhone app the badge follows the device's notifications switch, which a refusal turns off (D2).
  const [shellOn, setShellOn] = useState(true)
  useEffect(() => { if (inShell) void shellNotificationsEnabled().then(setShellOn, () => undefined) }, [inShell])
  if (!badgeSupported() && !inShell) return null
  const permission = inShell ? (shellOn ? 'granted' : 'denied') : typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  return <AppBadgeView mode={mode} permission={permission} onChange={setBadgeMode} />
}
