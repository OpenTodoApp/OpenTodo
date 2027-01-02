// Settings → Notifications inside a native shell (OpenSpec change native-shells,
// reminders "Notification settings"): the same per-device switch, but reminders are
// handed to the shell and shown by the system without a push subscription; the test
// shows a notification through the shell and reports what the shell answered.
import { useEffect, useState } from 'react'
import { Badge, Button, Notice, SettingRow, SettingsSection, Switch } from '../ui'
import { useEncryption } from '../lib/e2ee'
import { t } from '../lib/i18n'
import { batteryRestricted, has, openAlarmSettings, openBatterySettings, shell, testNotification, type ShellPermission } from '../lib/shell'
import { publishReminders, setShellNotifications, setShellOnTime, shellNotificationsEnabled, shellOnTimeEnabled } from '../lib/shellPublish'
import { applePushView, disableApplePush, enableApplePush, setApplePushNotify, type ApplePushReason, type ApplePushView } from '../lib/applePush'
import { disableShellPush, enableShellPush, setShellPushNotify, shellPushState, type ShellPushReason, type ShellPushView } from '../lib/shellPush'
import { setShellTitles, shellTitles } from '../lib/shellTitles'
import { CHANNEL_EVENTS } from '../lib/notificationChannels'
import type { PushNotify } from '../lib/types'
import { cardCopy, noticeCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'
import { relayLine } from './IphonePushCard'
import { useAction } from '../lib/useAction'

export interface ShellNotificationsState {
  enabled: boolean
  includeContent: boolean
  /** The account is end-to-end encrypted: `includeContent` is its own switch (encrypted-reminder-titles). */
  encrypted: boolean
  permission: ShellPermission | null
  /** android-reminders-alarm-clock: every reminder armed as an alarm clock (Android only). */
  onTime?: boolean
}

/** Why push delivery stayed off, in words; nothing for a choice the user cancelled (shell-push). */
export function shellPushErrorText(reason: ShellPushReason): string | null {
  if (reason === 'cancelled') return null
  if (reason === 'offline') return t('The server could not be reached.')
  if (reason === 'no-distributor') return noticeCopy('notifications', 'noUnifiedPush')
  if (reason === 'action-required') return t('Your UnifiedPush app needs attention. Open it, then try again.')
  return t('The UnifiedPush app could not register this device.')
}

/** Why the iPhone's delivery through the relay stayed off, in words (ios-push-relay). */
export function applePushErrorText(reason: ApplePushReason): string {
  switch (reason) {
    case 'denied': return t('The app could not show a notification. Allow notifications for OpenTodo in the iPhone\'s Settings.')
    case 'offline': return t('The server could not be reached.')
    case 'relay-off': return t('Your server\'s owner has turned this off.')
    case 'relay-unreachable': return t('The server could not reach the relay. Try again later.')
    case 'busy': return t('Too many attempts. Try again later.')
    default: return t('Apple could not register this iPhone. Try again later.')
  }
}

export function ShellNotifications() {
  const [state, setState] = useState<ShellNotificationsState | null>(null)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)
  // A shell call that fails ends the wait and says so in the card's message.
  const { busy, run } = useAction({
    onStart: () => setMessage(null),
    describe: () => null,
    onError: () => setMessage({ kind: 'error', text: t('The change could not be saved.') }),
  })
  // Delivery through UnifiedPush (shell-push): only where the shell lists `push`.
  const [push, setPush] = useState<ShellPushView | null>(null)
  const readPush = () => (has('push') ? shellPushState().then(setPush, () => undefined) : Promise.resolve())
  // Delivery through the relay (ios-push-relay): only where the shell lists `apple-push`.
  const [apple, setApple] = useState<ApplePushView | null>(null)
  const readApple = () => (has('apple-push') ? applePushView().then(setApple, () => undefined) : Promise.resolve())
  // android-reminders-on-time: whether Android holds the app back in the background, read again on return.
  const [battery, setBattery] = useState(false)
  const readBattery = () => void batteryRestricted().then(setBattery)

  // Encryption turned on or off while the card is open changes which titles switch the account has.
  const { enabled: encrypted } = useEncryption()

  useEffect(() => {
    let live = true
    // What the phone allows now (shell-reminders-on D3): the notice shows while exact alarms are refused,
    // and goes once the user allowed them and came back.
    const read = () => void Promise.all([publishReminders().catch(() => null), shellNotificationsEnabled(), shellTitles(), shellOnTimeEnabled()])
      .then(([permission, enabled, titles, onTime]) => { if (live) setState({ enabled, includeContent: titles.on, encrypted: titles.encrypted, permission: enabled ? permission : null, onTime }) })
    read()
    void readPush()
    void readApple()
    readBattery()
    const onVisible = () => { if (document.visibilityState === 'visible') { read(); void readPush(); void readApple(); readBattery() } }
    document.addEventListener('visibilitychange', onVisible)
    return () => { live = false; document.removeEventListener('visibilitychange', onVisible) }
  }, [encrypted])
  const ios = shell()?.platform === 'ios'

  const enable = (on: boolean) => state && run(async () => {
    const permission = await setShellNotifications(on)
    const enabled = on && permission !== 'denied'
    setState({ ...state, enabled, permission })
    if (on && enabled) setMessage({ kind: 'info', text: t('Notifications enabled on this device.') })
    // Turning notifications off turns push delivery off too.
    await Promise.all([readPush(), readApple()])
  })
  const deliverByPush = (on: boolean) => run(async () => {
    if (on) {
      const res = await enableShellPush()
      const text = res.ok ? null : shellPushErrorText(res.reason)
      if (text) setMessage({ kind: 'error', text })
    } else {
      await disableShellPush()
    }
    await readPush()
  })
  const deliverByRelay = (on: boolean) => run(async () => {
    if (on) {
      const res = await enableApplePush()
      if (!res.ok) setMessage({ kind: 'error', text: applePushErrorText(res.reason) })
    } else {
      await disableApplePush()
    }
    await readApple()
  })
  // The kinds this device gets by push (android-push-kinds D1); a failure shows what the server holds.
  const notify = (n: PushNotify) => run(async () => {
    try {
      await setShellPushNotify(n)
    } finally {
      await readPush()
    }
  })
  // The same kinds on an iPhone, through the relay (iphone-notices).
  const appleNotify = (n: PushNotify) => run(async () => {
    try {
      await setApplePushNotify(n)
    } finally {
      await readApple()
    }
  })
  const includeContent = (on: boolean) => state && run(async () => {
    await setShellTitles({ encrypted: state.encrypted, on })
    setState({ ...state, includeContent: on })
  })
  const onTime = (on: boolean) => state && run(async () => {
    await setShellOnTime(on)
    setState({ ...state, onTime: on })
  })
  const test = () => run(async () => {
    // A shell that fails to answer did not show one either.
    const shown = await testNotification().catch(() => false)
    setMessage(shown
      ? { kind: 'info', text: t('The app showed a test notification on this device.') }
      : { kind: 'error', text: ios
        ? t('The app could not show a notification. Allow notifications for OpenTodo in the iPhone\'s Settings.')
        : t('The app could not show a notification. Allow notifications for OpenTodo in Android\'s settings.') })
  })
  return <ShellNotificationsView state={state} busy={busy} message={message} ios={ios} push={push} apple={apple} onApple={(on) => void deliverByRelay(on)} onPush={(on) => void deliverByPush(on)} onNotify={(n) => void notify(n)} onAppleNotify={(n) => void appleNotify(n)} onAllowAlarms={has('alarm-settings') ? () => void openAlarmSettings() : undefined}
    batteryRestricted={battery} onAllowBattery={() => void openBatterySettings()}
    onEnable={(on) => void enable(on)} onIncludeContent={(on) => void includeContent(on)} onOnTime={ios ? undefined : (on) => void onTime(on)} onTest={() => void test()} />
}

/** Presentational part, rendered without effects for tests and stories. */
export function ShellNotificationsView({ state: s, busy, message, ios = false, push = null, onPush, apple = null, onApple, onNotify, onAppleNotify, onAllowAlarms, batteryRestricted: restricted = false, onAllowBattery, onEnable, onIncludeContent, onOnTime, onTest }: {
  state: ShellNotificationsState | null
  busy: boolean
  message: { kind: 'error' | 'info'; text: string } | null
  /** The app runs on an iPhone or iPad: the explanations name its Settings. */
  ios?: boolean
  /** Delivery through UnifiedPush (shell-push); the row shows only when it is offered. */
  push?: ShellPushView | null
  onPush?: (on: boolean) => void
  /** The iPhone's delivery through the relay (ios-push-relay); the row shows only while the owner's switch is on. */
  apple?: ApplePushView | null
  onApple?: (on: boolean) => void
  /** Changes the kinds this device gets by push (android-push-kinds); reminders stay on. */
  onNotify?: (notify: PushNotify) => void
  /** The same for an iPhone through the relay (iphone-notices). */
  onAppleNotify?: (notify: PushNotify) => void
  /** Opens the system page for exact alarms; absent in a shell that cannot. */
  onAllowAlarms?: () => void
  /** android-reminders-on-time: Android restricts the app in the background (only a shell with `battery-settings` says so). */
  batteryRestricted?: boolean
  /** Opens the app's system page, where it can run unrestricted. */
  onAllowBattery?: () => void
  onEnable: (on: boolean) => void
  onIncludeContent: (on: boolean) => void
  /** Ring on time (android-reminders-alarm-clock); absent on the iPhone. */
  onOnTime?: (on: boolean) => void
  onTest: () => void
}) {
  // An account has one titles switch, an encrypted one its own (encrypted-reminder-titles D2).
  const titles = rowCopy('notifications', s?.encrypted ? 'shellEncryptedTitles' : 'shellTitles')
  return (
    <SettingsSection {...cardCopy('notifications')}>
      {!s ? (
        <p className="py-2 text-meta text-faint">{t('Checking…')}</p>
      ) : (
        <>
          <SettingRow {...rowCopy('notifications', 'shell')}
            status={<Badge hue={s.enabled ? 'green' : 'slate'}>{s.enabled ? t('On') : t('Off')}</Badge>}
            control={<Switch checked={s.enabled} disabled={busy} onChange={onEnable} label={t('Enable notifications on this device')} hideLabel />} />
          {s.permission === 'denied' && (
            <Notice tone="warning">{ios
              ? t('Notifications are not allowed for OpenTodo. Allow them in the iPhone\'s Settings (Notifications → OpenTodo); reminders still appear inside the app.')
              : t('Android refused notifications for OpenTodo. Allow them in Android\'s settings (Apps → OpenTodo → Notifications); reminders still appear inside the app.')}</Notice>
          )}
          {s.permission === 'exact-denied' && (
            <Notice tone="warning">
              {t('Exact alarms are not allowed for OpenTodo, so reminders may arrive a few minutes late. Allow "Alarms & reminders" for the app in Android\'s settings.')}
              {onAllowAlarms && <div className="pt-2"><Button size="sm" onClick={onAllowAlarms}>{t('Allow')}</Button></div>}
            </Notice>
          )}
          {restricted && s.enabled && !push?.enabled && (
            <Notice tone="warning">
              {t('Android may hold OpenTodo back in the background, so reminders set on other devices can arrive late. Set OpenTodo\'s battery use to Unrestricted.')}
              {onAllowBattery && <div className="pt-2"><Button size="sm" onClick={onAllowBattery}>{t('Allow')}</Button></div>}
            </Notice>
          )}
          {shell()?.openNotificationActions && <SettingRow label={t('Actions')}
            control={<Button size="sm" onClick={() => shell()?.openNotificationActions?.()}>{t('Edit')}</Button>} />}
          <SettingRow {...titles}
            control={<Switch checked={s.includeContent} disabled={busy} onChange={onIncludeContent} label={titles.label} hideLabel />} />
          {onOnTime && (
            <SettingRow {...rowCopy('notifications', 'shellOnTime')}
              control={<Switch checked={!!s.onTime} disabled={busy || !s.enabled} onChange={onOnTime} label={rowCopy('notifications', 'shellOnTime').label} hideLabel />} />
          )}
          {push?.offered && (push.available
            ? <SettingRow {...rowCopy('notifications', 'shellPush')}
                control={<Switch checked={push.enabled} disabled={busy || !s.enabled} onChange={(on) => onPush?.(on)} label={rowCopy('notifications', 'shellPush').label} hideLabel />} />
            : <SettingRow {...rowCopy('notifications', 'shellPush')} description={noticeCopy('notifications', 'noUnifiedPush')} />)}
          {apple?.offered && (
            <SettingRow {...rowCopy('notifications', 'applePush')} description={relayLine(SETTINGS_COPY.notifications.rows.applePush.description as string)}
              control={<Switch checked={apple.enabled} disabled={busy || !s.enabled} onChange={(on) => onApple?.(on)} label={rowCopy('notifications', 'applePush').label} hideLabel />} />
          )}
          {push?.enabled && push.notify && onNotify && <KindRows kinds={push.notify} busy={busy} onChange={onNotify} />}
          {apple?.offered && apple.enabled && apple.notify && onAppleNotify && <KindRows kinds={apple.notify} busy={busy} onChange={onAppleNotify} />}
          <div className="py-3">
            <Button size="sm" disabled={busy || !s.enabled} onClick={onTest}>{t('Send a test notification')}</Button>
          </div>
        </>
      )}
      {message && <Notice tone={message.kind === 'error' ? 'danger' : 'success'}>{message.text}</Notice>}
    </SettingsSection>
  )
}

/** The kinds a device gets besides reminders, one switch each (android-push-kinds, iphone-notices). */
function KindRows({ kinds, busy, onChange }: { kinds: PushNotify; busy: boolean; onChange: (notify: PushNotify) => void }) {
  return <>{CHANNEL_EVENTS.filter((c) => c !== 'reminder').map((c) => {
    const copy = rowCopy('notifications', c)
    return <SettingRow key={c} {...copy}
      control={<Switch checked={kinds[c]} disabled={busy} onChange={(on) => onChange({ ...kinds, [c]: on })} label={copy.label} hideLabel />} />
  })}</>
}
