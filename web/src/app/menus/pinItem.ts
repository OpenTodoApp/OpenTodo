// The one pin item (sidebar-favourites D3, menus-one-order), shared by the project,
// label, view and pinned-note menus, so the words and the icon cannot drift: "Pin to
// sidebar" or "Unpin from sidebar", always with the pin, never a check mark.
import { t } from '../../lib/i18n'
import type { ActionItem } from '../../ui'

export function pinItem(pinned: boolean, onSelect: () => unknown): ActionItem {
  return { kind: 'action', id: 'pin', label: pinned ? t('Unpin from sidebar') : t('Pin to sidebar'), icon: 'pin', onSelect }
}
