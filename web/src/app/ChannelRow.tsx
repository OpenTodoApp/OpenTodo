// Settings → About in a shell with native surfaces (bridge-contract task 3.6): the version 2
// channel's state and the messages it dropped, on this device only.
import { Badge, SettingRow } from '../ui'
import { t } from '../lib/i18n'
import type { ChannelState } from '../lib/shellChannelState'

export function ChannelRow({ state }: { state: ChannelState | null }) {
  if (!state) return null
  const dropped = Object.entries(state.dropped).filter(([, n]) => n > 0).map(([reason, n]) => `${reason} ${n}`).join(', ')
  return (
    <SettingRow id="about-channel" label={t('Native channel')}
      description={dropped && <span data-about-channel-dropped>{t('Dropped messages: {list}', { list: dropped })}</span>}
      status={<Badge hue={state.open ? 'green' : 'slate'}>{state.open ? `${t('On')} · ${state.schema}` : t('Off')}</Badge>} />
  )
}
