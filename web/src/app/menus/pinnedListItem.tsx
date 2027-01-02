// The Android app confirms the choice against its latest widget publication. Pass an
// identifier only, never a task list, a name or an address to open.
import { t } from '../../lib/i18n'
import { pinList, canPinList } from '../../lib/shell'
import { MenuItem, type ActionItem } from '../../ui'

export function pinnedListItems(list: string): ActionItem[] {
  return canPinList() ? [{ kind: 'action', id: 'pin-list', label: t('Pin as notification…'), icon: 'bell', onSelect: () => pinList({ list }) }] : []
}

export function PinnedListItem({ list }: { list: string }) {
  const [item] = pinnedListItems(list)
  return item?.kind === 'action' ? <MenuItem icon={item.icon} label={item.label} onSelect={item.onSelect} /> : null
}
