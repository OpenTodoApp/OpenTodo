// Push categories (OpenSpec change push-categories): one switch per delivery
// channel event type, stored with this device's push subscription.
import { SettingRow, Switch } from '../ui'
import type { PushNotify } from '../lib/types'
import { CHANNEL_EVENTS, type ChannelEvent } from '../lib/notificationChannels'
import { eventName } from './NotificationChannelEditor'

/**
 * The switches in the delivery channels' order. A native shell leaves
 * Reminders out (`skip`): its own alarms show them whatever push carries.
 */
export function PushCategories({ notify, busy, onNotify, skip = [] }: {
  notify: PushNotify
  busy: boolean
  onNotify: (notify: PushNotify) => void
  skip?: readonly ChannelEvent[]
}) {
  return CHANNEL_EVENTS.filter((e) => !skip.includes(e)).map((e) => (
    <SettingRow key={e} label={eventName(e)}
      control={<Switch checked={notify[e]} disabled={busy} onChange={(on) => onNotify({ ...notify, [e]: on })} label={eventName(e)} hideLabel />} />
  ))
}
