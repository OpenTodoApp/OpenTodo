// Settings → Account → Security → App lock (OpenSpec change android-app-lock): in the
// Android app that lists `app-lock`, the phone's switch, off by default. The shell keeps
// it (D1) and asks for a fingerprint or the screen lock before it turns on.
import { useEffect, useState } from 'react'
import { SettingRow, SettingsSection, Switch } from '../ui'
import { appLock, has } from '../lib/shell'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { useAction } from '../lib/useAction'

type State = 'on' | 'off'

export function AppLockSection() {
  const [state, setState] = useState<State | null>(null)
  const { busy, run } = useAction()
  const offered = has('app-lock')
  useEffect(() => {
    // A bridge that does not answer leaves the switch off and usable.
    if (offered) void appLock().then((s) => setState(s ?? 'off'), () => setState('off'))
  }, [offered])
  if (!offered) return null
  const toggle = (on: boolean) => run(async () => {
    const next = await appLock(on ? 'on' : 'off').catch(() => appLock().catch(() => 'off' as const))
    setState(next ?? 'off')
  })
  return <AppLockView state={state} busy={busy} onToggle={(on) => void toggle(on)} />
}

/** Presentational part, rendered without effects for tests and stories. */
export function AppLockView({ state, busy, onToggle }: { state: State | null; busy: boolean; onToggle: (on: boolean) => void }) {
  const row = rowCopy('app-lock', 'phone')
  return (
    <SettingsSection {...cardCopy('app-lock')} testId="app-lock">
      <SettingRow {...row} control={<Switch checked={state === 'on'} disabled={busy || state == null} onChange={onToggle} label={row.label} hideLabel />} />
    </SettingsSection>
  )
}
