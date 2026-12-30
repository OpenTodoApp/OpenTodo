// Settings → Notifications → Delivery channels → iPhone app (OpenSpec change
// ios-push-relay, design D8): the owner's opt-in to the push relay, off until they
// turn it on, and the relay's address while it is on. Members do not see it, and
// neither does a server without push, which has no such route.
import { useEffect, useState } from 'react'
import { SettingRow, SettingsSection, Notice, StatusIndicator, Switch, toneForHue } from '../ui'
import { api, ApiError } from '../lib/api'
import { errorText } from '../lib/errorText'
import { t } from '../lib/i18n'
import { useOnline } from '../lib/online'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import type { AppleRelaySetting } from '../lib/types'
import { useAction } from '../lib/useAction'
import { useSettingsPending } from './settingsPending'

export function IphonePushView({ setting: s, connected, busy, error, onToggle }: {
  setting: AppleRelaySetting | null
  connected: boolean
  busy: boolean
  error: string | null
  onToggle: (on: boolean) => void
}) {
  const row = rowCopy('iphone-push', 'relay')
  return (
    <SettingsSection {...cardCopy('iphone-push')} testId="iphone-push">
      {!connected && <Notice>{noticeCopy('iphone-push', 'offline')}</Notice>}
      {s && (
        <SettingRow {...row} scope="server"
          status={(
            <span className="flex flex-wrap items-center gap-2">
              <StatusIndicator tone={toneForHue(s.enabled ? 'green' : 'slate')}>{s.enabled ? t('On') : t('Off')}</StatusIndicator>
              {s.enabled && <span className="user-text text-muted" data-relay-address>{s.url}</span>}
            </span>
          )}
          control={<Switch checked={s.enabled} disabled={!connected || busy} onChange={onToggle} label={row.label} hideLabel />} />
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </SettingsSection>
  )
}

export function IphonePushCard({ isOwner }: { isOwner: boolean }) {
  return isOwner ? <OwnerCard /> : null
}

function OwnerCard() {
  const online = useOnline()
  // undefined while unknown, null on a server without the setting.
  const [setting, setSetting] = useState<AppleRelaySetting | null | undefined>(undefined)
  const { busy, error, setError, run } = useAction()
  useSettingsPending(setting === undefined && online)
  useEffect(() => {
    if (!online) return
    let live = true
    api.appleRelaySwitch.get().then(
      (s) => { if (live) setSetting(s) },
      (err: unknown) => {
        if (!live) return
        if (err instanceof ApiError && err.status === 404) setSetting(null)
        else setError(errorText(err))
      },
    )
    return () => { live = false }
  }, [online, setError])
  if (setting === null) return null
  return <IphonePushView setting={setting ?? null} connected={online} busy={busy} error={error}
    onToggle={(on) => void run(async () => setSetting(await api.appleRelaySwitch.put(on)))} />
}
