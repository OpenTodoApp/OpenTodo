// "Add calendars from this iPhone" (device-calendars D9): the device's calendars grouped
// by account, each with a checkbox and a Busy only switch. Saving creates, enables or
// disables this device's subscriptions and uploads at once. Loaded only in a shell that
// lists `device-calendars`.
import { useEffect, useState } from 'react'
import { Button, Checkbox, Dialog, DialogFooter, hueFor, Notice, Switch } from '../ui'
import { deviceChoices, readDeviceCalendars, saveChoices, uploadWindow, type DeviceCalendarChoice } from '../lib/deviceCalendars'
import { errorText } from '../lib/errorText'
import { t } from '../lib/i18n'
import type { CalendarSubscription } from '../lib/types'
import type { ShellCalendarAccess } from '../generated/bridge'

export interface DeviceCalendarsDialogViewProps {
  title: string
  /** undefined while the device answers. */
  access?: ShellCalendarAccess
  choices: DeviceCalendarChoice[]
  encrypted: boolean
  busy: boolean
  error: string | null
  onChange: (id: string, change: Partial<Pick<DeviceCalendarChoice, 'chosen' | 'busyOnly'>>) => void
  onSave: () => void
  onClose: () => void
}

export function DeviceCalendarsDialogView(p: DeviceCalendarsDialogViewProps) {
  const groups = new Map<string, DeviceCalendarChoice[]>()
  for (const c of p.choices) groups.set(c.account, [...(groups.get(c.account) ?? []), c])
  const blocked = p.access !== undefined && p.access !== 'full'
  return (
    <Dialog title={p.title} onClose={p.onClose} size="md">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); p.onSave() }} data-testid="device-calendars-dialog">
        {blocked && <Notice tone="warning">{t('OpenTodo can\'t read the calendars on this device. Allow full access in Settings → OpenTodo → Calendars.')}</Notice>}
        {!blocked && p.encrypted && <Notice>{t('Titles of calendars that are not busy only are stored on your server unencrypted.')}</Notice>}
        {p.access === 'full' && p.choices.length === 0 && <p className="text-meta text-faint">{t('No calendars on this device.')}</p>}
        {[...groups].map(([account, list]) => (
          <fieldset key={account} className="space-y-1">
            <legend className="text-meta font-medium text-muted">{account || t('Other')}</legend>
            {list.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-1" data-device-calendar={c.id}>
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden className="block h-3 w-3 shrink-0 rounded-full bg-hue-solid" data-hue={hueFor(c.color)} />
                  <Checkbox className="pointer-coarse:items-center" label={c.title} checked={c.chosen} onChange={(e) => p.onChange(c.id, { chosen: e.target.checked })} />
                </span>
                {c.chosen && <Switch label={t('Busy only')} checked={c.busyOnly} onChange={(on) => p.onChange(c.id, { busyOnly: on })} />}
              </div>
            ))}
          </fieldset>
        ))}
        {p.error && <Notice tone="danger">{p.error}</Notice>}
        <DialogFooter>
          <Button variant="ghost" onClick={p.onClose}>{t('Cancel')}</Button>
          <Button variant="primary" type="submit" busy={p.busy} disabled={p.access !== 'full'}>{t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}

export default function DeviceCalendarsDialog({ title, deviceName, subscriptions, encrypted, onSaved, onClose }: {
  title: string
  deviceName: string
  subscriptions: readonly CalendarSubscription[]
  encrypted: boolean
  onSaved: (saved: CalendarSubscription[]) => void
  onClose: () => void
}) {
  const [access, setAccess] = useState<ShellCalendarAccess>()
  const [storeId, setStoreId] = useState('')
  const [choices, setChoices] = useState<DeviceCalendarChoice[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    const { from } = uploadWindow()
    // Opening the dialog is the one place the app asks for Calendar access (D5).
    void readDeviceCalendars({ requestAccess: true, from, to: from, calendarIds: [] }).then((read) => {
      if (!live) return
      setAccess(read.access)
      setStoreId(read.storeId)
      // An encrypted account starts busy only (D4).
      setChoices(deviceChoices(read, subscriptions, encrypted))
    })
    return () => { live = false }
  }, [subscriptions, encrypted])

  return (
    <DeviceCalendarsDialogView title={title} access={access} choices={choices} encrypted={encrypted} busy={busy} error={error}
      onChange={(id, change) => setChoices((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)))}
      onClose={onClose}
      onSave={() => {
        setBusy(true)
        setError(null)
        void saveChoices(choices, storeId, deviceName).then(({ saved, error: err }) => {
          setBusy(false)
          onSaved(saved)
          if (err) setError(errorText(err))
          else onClose()
        })
      }} />
  )
}
